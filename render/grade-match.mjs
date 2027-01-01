/**
 * The colourist's last pass (31 Dec 2026): every picture shot is matched to the film's own grade AFTER its look is on, measured
 * the way the critic measures the master (render/film-agents.mjs), so what is fixed here is what the critic and the finish card judge.
 *
 * Why after the look: white balance (render/white-balance.mjs) and the exposure fix (render/look.mjs exposureFixForLuma) work on
 * each picture alone, before its grade, toward fixed house numbers. The critic reads the finished shot against its neighbours and
 * against the median of the film, and the look itself moves both (navy shadows make a dark shot cooler, warm highlights a bright one
 * warmer; a night picture is only nudged). Three real films still carried what that leaves:
 *   Key Bridge 52627899324: 6 casts 0.38 "warmer/redder", 7 harsh brightness jumps at cuts, 1 posterised picture;
 *   Johnstown 52797326835: 1 cast 0.36, 1 jump of 85 levels;
 *   Challenger 52811123447: 4 casts 0.5 "cooler/greener" (one blocking), 10 jumps (SC0022-2 -> SC0023-1: 87 levels), 3 posterised.
 * And every film's finish card (engine/src/finish-report.mjs, the grade score) counted cuts still 18 levels apart after the match.
 *
 * What is done, on the drawn segments of this render (a part sees its own shots and the one before them):
 *   exposure  one mid-tone curve per shot (black stays black, white stays white), chosen for the whole run of shots at once so no cut
 *             jumps past the critic's limit and as few as possible past the finish card's 18 levels, a night shot moving least;
 *             a white page (a drawing, a plan) between photographs has its white taken down instead (toneFilter);
 *   colour    a shot whose cast sits far from the median of the others (the critic's own grouping: archive stills against archive
 *             stills) is taken back toward it by channel gains (white-balance.mjs matchFilter); the owner's own pictures only by
 *             what stands out beyond the critic's limit;
 *   banding   a posterised picture (the critic's measure, with a margin) is debanded.
 * The corrected shot is a new file beside the drawn one (the drawn one stays, cached), and it is measured again: the numbers
 * reported are the result, never the plan. Nothing in the critic is loosened. ZUPONA_GRADE_MATCH=off turns the pass off.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { AGENT_LIMITS, castOf, isDesigned, lumaStats } from "./film-agents.mjs";
import { EXPOSURE } from "./look.mjs";
import { matchFilter } from "./white-balance.mjs";
import { isCommentCard } from "./comment-cards.mjs";
import { gradeAsArchive } from "../engine/src/picture-craft.mjs";

export const GRADE_MATCH = Object.freeze({
  /** A cut's edge frames (the critic's last frame before, first clear frame after) must end under this: the critic's limit less a margin. */
  hard: AGENT_LIMITS.gradeLumaJump - 10,
  /** The finish card's jump between two pictures' mean light (look.mjs EXPOSURE.jump) less a margin. */
  soft: EXPOSURE.jump - 2,
  /**
   * The price of a cut past `hard` (per squared level: it must go), of each level past `soft` (linear, so the one picture that stands
   * out is the one moved, not every neighbour pulled toward it), and of moving a shot's light (per squared level, so moves stay small).
   */
  hardWeight: 50,
  softWeight: 12,
  moveCost: 0.2,
  /** The most a shot's mean moves (levels); a night or a paper-white picture moves less (look.mjs MATCH keeps them too). */
  most: 31,
  held: 14,
  night: 56,
  bright: 191,
  /**
   * A drawn shot this light is a white page (a report's drawing, a plan): lifting mid-tones cannot bring it to the photographs
   * around it, so its white is taken down instead (Hyatt 53094018907: drawings at 175-195 cut against photographs at 112-135,
   * 18 jumps left). `pageMin` is the most it is toned (white 235 to about 160); toning a glaring page is cheaper than moving a photograph.
   */
  page: 150,
  pageMin: 0.65,
  pageMoveCost: 0.08,
  /** The mid-tone curve's range, as exposureFixForLuma's. */
  gammaMin: 0.7,
  gammaMax: 1.4,
  /** Under this many levels a shot is left as drawn (not worth a second encode). */
  minShift: 3,
  /** A cast this far from the film's grade is taken back to `castGoal`; the owner's own picture only past `ownTrigger`, to `ownGoal`. */
  castTrigger: AGENT_LIMITS.castFromFilm - 0.07,
  castGoal: 0.2,
  ownTrigger: AGENT_LIMITS.castFromFilm - 0.05,
  ownGoal: AGENT_LIMITS.castFromFilm - 0.08,
  /** The critic's banding test (contrast, few levels), three levels wider so a picture at the edge is mended too. */
  posterSd: 25,
  posterLevels: AGENT_LIMITS.posterLevels + 3,
});

/** Smooths the steps of a banded picture into the gradient it had (ffmpeg deband), then the house's light fixed grain. */
export const DEBAND = "deband=1thr=0.03:2thr=0.03:3thr=0.03:4thr=0.03:range=24:blur=1,noise=alls=3:allf=u";

const clamp = (/** @type {number} */ n, /** @type {number} */ lo, /** @type {number} */ hi) => Math.min(hi, Math.max(lo, n));
const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;
const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
/** @param {number[]} xs */
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/**
 * A mean light (0-255) after the mid-tone curve the renderer uses (look.mjs exposureFilter): video black 16 and white 235 stay. Pure.
 * @param {number} y @param {number} gamma
 */
export function curved(y, gamma) {
  if (gamma === 1 || !(y > 16 && y < 235)) return y;
  return 16 + 219 * Math.pow((y - 16) / 219, gamma);
}

/** The ffmpeg filter of a mid-tone curve ("" for none). @param {number} gamma */
export function curveFilter(gamma) {
  return Math.abs(gamma - 1) < 0.005 ? "" : `lutyuv=y='if(between(val,16,235),16+219*pow((val-16)/219,${r3(gamma)}),val)'`;
}

/** A mean light (0-255) after a page's white is taken down to `k` of itself (toneFilter). Pure. @param {number} y @param {number} k */
export const toned = (y, k) => y * k;

/** The ffmpeg filter that takes a page's white down, black staying black ("" for none). @param {number} k */
export function toneFilter(k) {
  return k > 0.995 ? "" : `lutyuv=y='clip(16+(val-16)*${r3(k)},16,235)'`;
}

/** Whether a shot is a white page, and its light after its one setting `p` (a page's tone, else the mid-tone curve). */
const isPage = (/** @type {{ mid: number }} */ s) => s.mid > GRADE_MATCH.page;
export const lit = (/** @type {{ mid: number }} */ s, /** @type {number} */ y, /** @type {number} */ p) => (isPage(s) ? toned(y, p) : curved(y, p));

/**
 * The frames of a shot the critic reads, as frame numbers inside the shot: the first clear one (after a flash, a leak, a glitch or
 * a fade in has passed), the middle one (its cast, banding, light) and the last one before the cut. Pure.
 * @param {any} v @param {number} fps
 */
export function samplesOf(v, fps) {
  const frames = Math.max(1, Math.round(Number(v.frames) || 1));
  const settle = Math.max(["flash", "leak", "glitch"].includes(v.transition) ? 0.3 : 0, Number(v.fadeIn) || 0);
  const k = (/** @type {number} */ n) => clamp(Math.round(n), 0, frames - 1);
  return { first: k((Math.max(0.15, settle) + 0.25) * fps), mid: k((frames - 1) / 2), last: k(frames - 1 - 0.4 * fps) };
}

/** Whether a cut into a shot is judged as a cut: a dip (the shot before fades out) is meant to change the light. @param {any} before */
const isDip = (before) => Number(before?.fadeOut) > 0.15;

/**
 * @typedef {{ at: number, first: number, mid: number, last: number, reading?: number | null, fixed?: boolean, dipIn?: boolean }} LightShot
 * `at` is the shot's place in the film; `first`/`mid`/`last` its measured mean light at the critic's frames; `reading` its light as
 * the finish card counts it (look.mjs exposureJumps: luma + brightness), when there is one; `fixed` a shot this render may not change;
 * `dipIn` the cut into it is a dip through black.
 */

/**
 * One mid-tone curve per shot for a run of shots in film order, chosen together (coordinate descent over a grid of curves), so that
 * no judged cut jumps past GRADE_MATCH.hard at its edge frames, the jumps past GRADE_MATCH.soft in mean light shrink (the picture
 * that stands out moves first), and every shot moves as little as that allows. Deterministic and pure: the same readings give the same curves on any machine.
 * @param {LightShot[]} shots @returns {number[]} each shot's setting: a page's tone, else its gamma (1 = untouched)
 */
export function planExposure(shots) {
  const G = GRADE_MATCH;
  /** @type {number[]} */
  const grid = [];
  for (let g = G.gammaMin; g <= G.gammaMax + 1e-9; g += 0.01) grid.push(r2(g));
  const options = shots.map((s) => {
    if (s.fixed) return [1];
    if (isPage(s)) return Array.from({ length: Math.round((1 - G.pageMin) * 100) + 1 }, (_, i) => r2(1 - i / 100));
    const limit = s.mid < G.night || s.mid > G.bright ? G.held : G.most;
    const ok = grid.filter((g) => Math.abs(curved(s.mid, g) - s.mid) <= limit);
    return ok.includes(1) ? ok : [...ok, 1];
  });
  const gamma = shots.map(() => 1);
  const judged = (/** @type {number} */ k) => k > 0 && shots[k].at - shots[k - 1].at === 1 && !shots[k].dipIn;
  const shift = (/** @type {number} */ k, /** @type {number} */ g) => lit(shots[k], shots[k].mid, g) - shots[k].mid;
  const moved = (/** @type {number} */ k, /** @type {number} */ g) => (isPage(shots[k]) ? G.pageMoveCost : G.moveCost) * shift(k, g) ** 2;
  const counted = (/** @type {number} */ k, /** @type {number} */ g) => (Number.isFinite(shots[k].reading) ? Number(shots[k].reading) : shots[k].mid) + shift(k, g);
  /** The price of the cut into shot k (k > 0, judged) with these two curves. @param {number} k @param {number} ga @param {number} gb */
  const cut = (k, ga, gb) => {
    const edge = Math.abs(lit(shots[k - 1], shots[k - 1].last, ga) - lit(shots[k], shots[k].first, gb));
    const mean = Math.abs(counted(k - 1, ga) - counted(k, gb));
    return G.hardWeight * Math.max(0, edge - G.hard) ** 2 + G.softWeight * Math.max(0, mean - G.soft);
  };
  const price = (/** @type {number} */ k, /** @type {number} */ g) => moved(k, g)
    + (judged(k) ? cut(k, gamma[k - 1], g) : 0) + (k + 1 < shots.length && judged(k + 1) ? cut(k + 1, g, gamma[k + 1]) : 0);
  /** The price of the shots a..b and of every cut that touches them. */
  const span = (/** @type {number} */ a, /** @type {number} */ b) => {
    let sum = 0;
    for (let k = a; k <= b; k += 1) sum += moved(k, gamma[k]);
    for (let k = a; k <= b + 1 && k < shots.length; k += 1) if (judged(k)) sum += cut(k, gamma[k - 1], gamma[k]);
    return sum;
  };
  const blocks = () => {
    let changed = false;
    for (let size = 2; size <= 4; size += 1) for (let a = 0; a + size <= shots.length; a += 1) {
      const was = gamma.slice(a, a + size);
      let best = was, cost = span(a, a + size - 1);
      for (let step = -40; step <= 40; step += 1) {
        const next = was.map((g, i) => r2(g + step / 100));
        if (!step || next.some((g, i) => !options[a + i].includes(g))) continue;
        gamma.splice(a, size, ...next);
        const c = span(a, a + size - 1);
        if (c < cost - 1e-9) { cost = c; best = next; }
      }
      gamma.splice(a, size, ...best);
      if (best !== was) changed = true;
    }
    return changed;
  };
  for (let sweep = 0; sweep < 40; sweep += 1) {
    let changed = false;
    const order = sweep % 2 ? shots.map((_, k) => shots.length - 1 - k) : shots.map((_, k) => k);
    for (const k of order) {
      if (options[k].length === 1) continue;
      let best = gamma[k], cost = price(k, gamma[k]);
      for (const g of options[k]) { const c = price(k, g); if (c < cost - 1e-9) { cost = c; best = g; } }
      if (best !== gamma[k]) { gamma[k] = best; changed = true; }
    }
    // One shot at a time stops short where a run has to move together (a night shot between two day ones: its neighbour cannot
    // move without opening its own other cut). So a settled run of two to four shots is then tried with the same step on each.
    if (!changed) changed = blocks();
    if (!changed) break;
  }
  // A move under minShift is not worth a second encode, unless it is what keeps a cut under the critic's limit.
  return gamma.map((g, k) => {
    if (Math.abs(shift(k, g)) >= G.minShift) return g;
    const keeps = (judged(k) && Math.abs(lit(shots[k - 1], shots[k - 1].last, gamma[k - 1]) - lit(shots[k], shots[k].first, g)) <= G.hard && Math.abs(lit(shots[k - 1], shots[k - 1].last, gamma[k - 1]) - shots[k].first) > G.hard)
      || (k + 1 < shots.length && judged(k + 1) && Math.abs(lit(shots[k], shots[k].last, g) - lit(shots[k + 1], shots[k + 1].first, gamma[k + 1])) <= G.hard && Math.abs(shots[k].last - lit(shots[k + 1], shots[k + 1].first, gamma[k + 1])) > G.hard);
    return keeps ? g : 1;
  });
}

/**
 * The cast fix of each shot against the film's grade (castsAway), the owner's own picture only past the critic's limit. Pure.
 * @param {{ at: number, cast: { rg: number, bg: number } | null, archive?: boolean, own?: boolean }[]} shots
 * @returns {Map<number, { filter: string, away: number, base: { rg: number, bg: number } }>}
 */
export function planCasts(shots) {
  /** @type {Map<number, { filter: string, away: number, base: { rg: number, bg: number } }>} */
  const out = new Map();
  for (const [at, { away, base }] of castsAway(shots)) {
    const s = /** @type {any} */ (shots.find((x) => x.at === at));
    if (away <= (s.own ? GRADE_MATCH.ownTrigger : GRADE_MATCH.castTrigger)) continue;
    const filter = matchFilter(s.cast, base, s.own ? GRADE_MATCH.ownGoal : GRADE_MATCH.castGoal);
    if (filter) out.set(at, { filter, away: r2(away), base: { rg: r2(base.rg), bg: r2(base.bg) } });
  }
  return out;
}

/**
 * How far each shot's cast sits from the film's grade and which grade that is, read as the critic reads the master
 * (render/film-agents.mjs agentsOfFrames): the median cast of the picture shots, archive stills against the other archive stills
 * when there are two or more, nothing under four measured casts. Pure.
 * @param {{ at: number, cast: { rg: number, bg: number } | null, archive?: boolean }[]} shots
 * @returns {Map<number, { away: number, base: { rg: number, bg: number } }>}
 */
export function castsAway(shots) {
  /** @type {Map<number, { away: number, base: { rg: number, bg: number } }>} */
  const out = new Map();
  const known = shots.filter((s) => s.cast);
  if (known.length < 4) return out;
  const mid = (/** @type {typeof shots} */ xs) => ({ rg: median(xs.map((s) => /** @type {any} */ (s.cast).rg)), bg: median(xs.map((s) => /** @type {any} */ (s.cast).bg)) });
  const film = mid(known);
  const archives = known.filter((s) => s.archive);
  const archiveFilm = archives.length >= 2 ? mid(archives) : null;
  for (const s of known) {
    const c = /** @type {{ rg: number, bg: number }} */ (s.cast);
    const base = archiveFilm && s.archive ? archiveFilm : film;
    out.set(s.at, { away: Math.hypot(c.rg - base.rg, c.bg - base.bg), base });
  }
  return out;
}

/** Whether a frame's light reads as banded the critic's way, with GRADE_MATCH's margin. @param {{ sd: number, levels: number }} st */
export const banded = (st) => st.sd > GRADE_MATCH.posterSd && st.levels < GRADE_MATCH.posterLevels;

/** @param {string} bin @param {string[]} args @returns {Promise<Buffer>} */
const bytes = (bin, args) => new Promise((ok, fail) => execFile(bin, args, { encoding: "buffer", maxBuffer: 1 << 24, timeout: 180e3 }, (e, out) => (e ? fail(e) : ok(out))));

const W = 96, H = 54;

/**
 * The critic's three frames of a drawn shot (96x54, the size measureAgents reads the master at), measured the critic's way.
 * @param {string} file @param {{ first: number, mid: number, last: number }} at @param {string} [ffmpeg]
 * @returns {Promise<{ first: number, mid: number, last: number, stats: ReturnType<typeof lumaStats>, cast: { rg: number, bg: number } | null }>}
 */
export async function measureShot(file, at, ffmpeg = "ffmpeg") {
  const want = [...new Set([at.first, at.mid, at.last])].sort((a, b) => a - b);
  const pick = want.map((n) => `eq(n\\,${n})`).join("+");
  const buf = await bytes(ffmpeg, ["-v", "error", "-i", file, "-an", "-vf", `select='${pick}',scale=${W}:${H}:flags=area,format=rgb24`, "-fps_mode", "passthrough", "-f", "rawvideo", "-"]);
  const size = W * H * 3;
  const got = Math.floor(buf.length / size);
  if (!got) throw new Error("no frame read");
  const frame = (/** @type {number} */ n) => { const k = Math.min(got - 1, Math.max(0, want.indexOf(n))); return new Uint8Array(buf.buffer, buf.byteOffset + k * size, size); };
  const stats = lumaStats(frame(at.mid));
  return { first: r2(lumaStats(frame(at.first)).mean), mid: r2(stats.mean), last: r2(lumaStats(frame(at.last)).mean), stats: { ...stats, mean: r2(stats.mean), sd: r2(stats.sd) }, cast: castOf(frame(at.mid)) };
}

/**
 * @param {any[]} items @param {number} limit @param {(item: any, i: number) => Promise<void>} fn
 */
async function pool(items, limit, fn) {
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next; next += 1; await fn(items[i], i); } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
}

/**
 * A shot that is a picture: a clip with kinetic words or a counter laid over it is still one (the finish card counts its light,
 * finish-report.mjs, so the match moves it too; the curve leaves the white words white). A photograph laid on a paper page is a
 * picture too. A drawing, a map, a designed graphic or a viewer's comment card is drawn, and keeps the light it was designed with. @param {any} v
 */
export const isPicture = (v) => !isCommentCard(v) && !isDesigned({ ...v, kinetic: false, counter: false, ...(v.style === "paper" ? { style: "" } : {}) });

/**
 * The pass itself, on this render's drawn segments. `segments[i]` is replaced by the matched file where a shot was changed.
 * Measurements are kept beside the exposure notes (`noteDir`), keyed by the segment's own content-hashed name, so a re-render (a fix
 * round, a part drawn again) reads them instead of decoding every shot again.
 * @param {{ video: any[], segments: string[], from: number, to: number, own?: number, fps: number, enc: string[], ffmpeg?: string,
 *   noteDir?: string, concurrency?: number, ownColour?: (v: any) => boolean,
 *   log?: (line: string) => void }} o
 *   `from`..`to` the shots drawn here; shots before `own` are neighbours this render may read but not change (a part's lead-in).
 */
export async function matchGrades(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const own = o.own ?? o.from;
  /** @type {number[]} */
  const picked = [];
  for (let i = Math.max(0, o.from); i < Math.min(o.to, o.video.length); i += 1) {
    const v = o.video[i];
    if (v && v.type === "clip" && v.url && isPicture(v) && Number(v.frames) > 0 && o.segments[i] && existsSync(o.segments[i])) picked.push(i);
  }
  /** @type {Map<number, Awaited<ReturnType<typeof measureShot>>>} */
  const before = new Map();
  const noteOf = (/** @type {string} */ file) => (o.noteDir ? join(o.noteDir, basename(file).replace(/\.mp4$/i, ".grade.json")) : "");
  const measure = async (/** @type {number} */ i, /** @type {string} */ file) => {
    const note = noteOf(file);
    if (note && existsSync(note)) { try { return JSON.parse(readFileSync(note, "utf8")); } catch { /* read again */ } }
    const m = await measureShot(file, samplesOf(o.video[i], o.fps), ffmpeg);
    if (note) { try { writeFileSync(note, JSON.stringify(m)); } catch { /* kept in memory only */ } }
    return m;
  };
  await pool(picked, o.concurrency ?? 3, async (i) => { try { before.set(i, await measure(i, o.segments[i])); } catch { /* an unreadable shot is not matched */ } });
  const list = picked.filter((i) => before.has(i));
  const light = list.map((i) => {
    const m = /** @type {any} */ (before.get(i));
    return { at: i, first: m.first, mid: m.mid, last: m.last, fixed: i < own, dipIn: isDip(o.video[i - 1]) };
  });
  const gammas = planExposure(light);
  const casts = planCasts(list.map((i) => ({ at: i, cast: /** @type {any} */ (before.get(i)).cast, archive: gradeAsArchive(o.video[i]), own: Boolean(o.ownColour?.(o.video[i])) })));
  /** @type {Map<number, { filter: string, file: string, gamma: number, cast: string, deband: boolean }>} */
  const plan = new Map();
  list.forEach((i, k) => {
    if (i < own) return;
    const m = /** @type {any} */ (before.get(i));
    const deband = banded(m.stats);
    const cast = casts.get(i)?.filter ?? "";
    const curve = isPage(m) ? toneFilter(gammas[k]) : curveFilter(gammas[k]);
    const filter = [deband ? DEBAND : "", cast, curve].filter(Boolean).join(",");
    if (!filter) return;
    const file = join(dirname(o.segments[i]), `${String(i).padStart(5, "0")}-${createHash("sha256").update(JSON.stringify({ graded: basename(o.segments[i]), filter })).digest("hex").slice(0, 16)}.mp4`);
    plan.set(i, { filter: `${filter},format=yuv420p`, file, gamma: gammas[k], cast, deband });
  });
  /** @type {Map<number, Awaited<ReturnType<typeof measureShot>>>} */
  const after = new Map(before);
  /** @type {string[]} */
  const failed = [];
  await pool([...plan.keys()], o.concurrency ?? 3, async (i) => {
    const p = /** @type {any} */ (plan.get(i));
    try {
      if (!existsSync(p.file)) {
        await bytes(ffmpeg, ["-v", "error", "-y", "-i", o.segments[i], "-an", "-vf", p.filter, "-frames:v", String(o.video[i].frames), "-threads", "2", ...o.enc, p.file + ".part.mp4"]);
        renameSync(p.file + ".part.mp4", p.file);
      }
      after.set(i, await measure(i, p.file));
      o.segments[i] = p.file;
    } catch (error) {
      plan.delete(i);
      failed.push(`${o.video[i]?.id}: ${String(error instanceof Error ? error.message : error).slice(0, 120)}`);
    }
  });
  // The result, measured: cuts past the critic's limit, means past the finish card's, casts past the critic's, banded pictures.
  const count = (/** @type {Map<number, any>} */ m) => {
    let hard = 0, soft = 0, banding = 0, cast = 0;
    for (let k = 1; k < list.length; k += 1) {
      const a = list[k - 1], b = list[k];
      if (b < own || b - a !== 1 || isDip(o.video[a])) continue;
      if (Math.abs(m.get(a).last - m.get(b).first) >= AGENT_LIMITS.gradeLumaJump) hard += 1;
      if (Math.abs(m.get(a).mid - m.get(b).mid) >= EXPOSURE.jump) soft += 1;
    }
    for (const i of list.filter((x) => x >= own)) if (m.get(i).stats.sd > 25 && m.get(i).stats.levels < AGENT_LIMITS.posterLevels) banding += 1;
    for (const [at, { away }] of castsAway(list.map((i) => ({ at: i, cast: m.get(i).cast, archive: gradeAsArchive(o.video[i]) })))) if (at >= own && away > AGENT_LIMITS.castFromFilm) cast += 1;
    return { hard, soft, cast, banding };
  };
  /** @type {Map<number, number>} the measured move of each changed shot's mean light, in levels */
  const shifts = new Map([...plan.keys()].map((i) => [i, r2(/** @type {any} */ (after.get(i)).mid - /** @type {any} */ (before.get(i)).mid)]));
  const report = {
    measured: list.length,
    changed: plan.size,
    exposure: [...plan.values()].filter((p) => p.gamma !== 1).length,
    cast: [...plan.values()].filter((p) => p.cast).length,
    debanded: [...plan.values()].filter((p) => p.deband).length,
    before: count(before),
    after: count(after),
    ...(failed.length ? { failed } : {}),
  };
  o.log?.(`grade match: ${report.measured} shot(s) measured, ${report.changed} matched (${report.exposure} light, ${report.cast} colour, ${report.debanded} debanded); cuts over ${AGENT_LIMITS.gradeLumaJump} levels ${report.before.hard} -> ${report.after.hard}, over ${EXPOSURE.jump} ${report.before.soft} -> ${report.after.soft}; casts ${report.before.cast} -> ${report.after.cast}; banded ${report.before.banding} -> ${report.after.banding}`);
  // Every measured shot's light as it now stands on screen: the finish card judges these.
  const levels = new Map([...after].map(([i, m]) => [i, m.mid]));
  return { report, shifts, levels };
}
