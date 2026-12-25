/**
 * No second of a clip is shown twice: a later shot of the same file takes another piece of it, or the clip does not return.
 *
 * Saved films of 25 Dec 2026: 8 of 29 moving shots of Deepwater (run 51662354523) and 23 of 115 of Teton (run 51591905593) replayed
 * seconds already shown, mostly because every pass gives a clip the same in-point. This is the last pass that reads in-points, so it sees
 * what is really on screen. In this order: another piece of the same file; a spare or bank picture that fits the words at least as well as
 * the clip did and has not been shown (a weak still is no gain); the clip itself once more, when its first showing is at least three
 * minutes back; the shot beside it runs on. With none of these the shot stays and is named: an empty or a wrong picture is worse.
 */
import { offeredTo } from "./bank-lines.mjs";
import { offItsLine } from "./after-event.mjs";
import { fillMove, spokenOver } from "./blank-shots.mjs";
import { SPLIT_OVER, isVideoUrl, quotedComment } from "./split-shots.mjs";
import { WEAK_JOIN } from "./weak-joins.mjs";
import { wearRecord } from "./credit-chips.mjs";
import { pictureKeys } from "./picture-identity.mjs";
import { WINDOW_GAP } from "./footage-variety.mjs";

/** Overlap below this is a cut on the same frame, not a replay. */
const SLACK = 0.1;
/** A clip with no unshown piece may be seen a second time, once, this long after it was first seen. */
export const RETURN_AFTER = 180;
const fileOf = (/** @type {any} */ url) => String(url ?? "").replace(/[?#].*$/, "");
export const movingShot = (/** @type {any} */ v) => Boolean(v && v.type === "clip" && v.url && !v.still && isVideoUrl(v.url));
const seconds = (/** @type {any} */ v) => Number(v.end) - Number(v.start);
const rate = (/** @type {any} */ v) => (Number(v.speed) > 0 && Number(v.speed) < 1 ? Number(v.speed) : 1);
const inOf = (/** @type {any} */ v) => Math.max(0, Number(v.sourceIn) || 0);
const rangeOf = (/** @type {any} */ v) => [inOf(v), inOf(v) + seconds(v) * rate(v)];
const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;
/** A shot chosen for itself keeps its picture and its place. */
const fixed = (/** @type {any} */ v) => Boolean(v.owner || v.locked || v.coldOpen || v.fileHash || quotedComment(v));
const ownWork = (/** @type {any} */ v) => Boolean(v.chapterTitle || v.title || v.text || v.graphic || v.map || v.chart || v.split || v.counter || v.dateStamp || v.coldOpen || v.highlight);

/** The bank pictures looked at and paired with the words under this shot (local/bank-lines.mjs), best first. */
function lineStills(/** @type {any} */ v, /** @type {any} */ o) {
  const by = new Map((o.bank ?? []).map((/** @type {any} */ e) => [String(e?.url ?? e?.mediaUrl ?? ""), e]));
  const a = Number(v.start), b = Number(v.end);
  const words = spokenOver(o.captions, a, b);
  return (o.lines ?? []).filter((/** @type {any} */ l) => Math.min(b, l.end) - Math.max(a, l.start) >= Math.min(b - a, l.end - l.start) / 2)
    .flatMap((/** @type {any} */ l) => l.options).sort((/** @type {any} */ x, /** @type {any} */ y) => y.score - x.score)
    .map((/** @type {any} */ x) => by.get(String(x.url)))
    .filter((/** @type {any} */ e) => e && e.document !== true && !e.aiGenerated && e.origin !== "owner-library" && offeredTo(e, words) && !offItsLine(e, words))
    .map((/** @type {any} */ e) => ({ ...e, url: String(e.url ?? e.mediaUrl), still: true }));
}

/** The shots that show seconds of a file an earlier shot already showed. @param {any[]} video */
export function replayedShots(video) {
  /** @type {Map<string, number[][]>} */
  const used = new Map();
  /** @type {string[]} */
  const out = [];
  for (const v of video ?? []) {
    if (!movingShot(v)) continue;
    const [a, b] = rangeOf(v), list = used.get(fileOf(v.url)) ?? [];
    if (list.some(([x, y]) => Math.min(b, y) - Math.max(a, x) > SLACK)) out.push(String(v.id));
    used.set(fileOf(v.url), [...list, [a, b]]);
  }
  return out;
}

/**
 * @param {any[]} video the shots in time order (not changed)
 * @param {{ duration: (url: string) => Promise<number | null>, firstSecond?: (url: string, length: number) => number, fps?: number, keep?: string[],
 *   refuse?: (url: string) => boolean, onSpare?: (v: any, spare: any) => void }} o
 * @returns {Promise<{ video: any[], changed: { id: string, how: "piece" | "spare" | "return" | "before" | "after", from: string, to: string }[], left: string[] }>}
 */
export async function ownSeconds(video, o) {
  const fps = o.fps ?? 30;
  const frame = (/** @type {number} */ t) => Math.round(t * fps);
  const out = (video ?? []).map((v) => ({ ...v }));
  const keep = new Set(o.keep ?? []);
  const moves = out.filter((v) => v.move).map((v) => v.move);
  /** @type {Map<string, number[][]>} seconds of each file already on screen */
  const used = new Map();
  const namesOf = (/** @type {any} */ c) => [fileOf(c.url ?? c.mediaUrl), ...pictureKeys({ url: c.url ?? c.mediaUrl, sourcePageUrl: c.sourcePageUrl })];
  const onScreen = new Set(out.filter((v) => v.url).flatMap(namesOf));
  /** @type {Map<string, number>} when each file is first on screen */
  const first = new Map();
  for (const v of out) if (movingShot(v) && !first.has(fileOf(v.url))) first.set(fileOf(v.url), Number(v.start));
  /** @type {Set<string>} files that have had their one return */
  const returned = new Set();
  const free = (/** @type {string} */ url, /** @type {number} */ a, /** @type {number} */ b, gap = 0) => !(used.get(fileOf(url)) ?? []).some(([x, y]) => Math.min(b + gap, y) - Math.max(a - gap, x) > SLACK);
  const take = (/** @type {any} */ v) => { const k = fileOf(v.url); used.set(k, [...(used.get(k) ?? []), rangeOf(v)]); };
  /** A piece of `need` seconds not yet shown, well apart from the others if there is one; null: there is none. */
  const piece = async (/** @type {string} */ url, /** @type {number} */ need) => {
    const length = Number(await o.duration(url)) || 0;
    const open = length ? o.firstSecond?.(url, length) ?? 0 : 0;
    for (const gap of [WINDOW_GAP, 0]) {
      for (let t = open; t + need <= length + 0.001; t = r2(t + 0.5)) if (free(url, t, t + need, gap)) return t;
    }
    return null;
  };
  /** @type {{ id: string, how: "piece" | "spare" | "return" | "before" | "after", from: string, to: string }[]} */
  const changed = [];
  /** @type {string[]} */
  const left = [];
  const note = (/** @type {any} */ v, /** @type {"piece" | "spare" | "return" | "before" | "after"} */ how, /** @type {string} */ from, /** @type {string} */ to) => changed.push({ id: String(v.id), how, from, to });

  for (let i = 0; i < out.length; i += 1) {
    const v = out[i];
    if (!movingShot(v)) continue;
    const [a, b] = rangeOf(v), url = String(v.url), need = b - a;
    if (free(url, a, b) || fixed(v) || keep.has(String(v.id))) { take(v); continue; }
    const before = out[i - 1], after = out[i + 1];
    // Carried on from the shot just before (two beats of one take): it goes on where that one stopped.
    const carried = before && before.url === v.url && movingShot(before) ? r2(rangeOf(before)[1]) : null;
    const length = Number(await o.duration(url)) || 0;
    const at = carried !== null && carried + need <= length + 0.001 && free(url, carried, carried + need) ? carried : await piece(url, need);
    if (at !== null) { v.sourceIn = at; v.playsOn = true; take(v); note(v, "piece", url, url); continue; }
    let done = false;
    for (const s of [...(v.spares ?? []), ...lineStills(v, o)]) {
      const next = String(s?.url ?? "");
      if (!next || o.refuse?.(next)) continue;
      // Only what fits the words at least as well as the clip did; with no score on either side there is nothing to say it does.
      if (!(Number.isFinite(s.relevance) && Number.isFinite(v.relevance) && s.relevance >= v.relevance)) continue;
      const still = s.still === true || !isVideoUrl(next);
      // A still not shown anywhere in the film; another clip only by a piece not shown.
      if (still && namesOf(s).some((k) => onScreen.has(k))) continue;
      const start = still ? 0 : await piece(next, need);
      if (start === null) continue;
      v.url = next;
      wearRecord(v, s);
      v.sourceIn = start;
      for (const k of ["playsOn", "still", "move", "frame", "focus", "relevance", "eyes", "speed", "held", "bankLine"]) delete v[k];
      v.relevance = s.relevance;
      if (still) { v.still = true; fillMove(v, moves); } else { v.playsOn = true; v.motion = "none"; take(v); }
      for (const k of namesOf(s)) onScreen.add(k);
      note(v, "spare", url, next);
      done = true;
      break;
    }
    if (done) continue;
    const file = fileOf(url);
    if (!returned.has(file) && Number(v.start) - (first.get(file) ?? Number(v.start)) >= RETURN_AFTER) {
      returned.add(file);
      v.playsOn = true;
      take(v);
      note(v, "return", url, url);
      continue;
    }
    // The shot before runs on over these seconds, the shot after starts that much earlier, or they share them: a still never past
    // the split limit, a clip only over seconds its file has and the film has not shown.
    const joins = (/** @type {any} */ p, /** @type {any} */ edge) => p && p.type === "clip" && p.url && !ownWork(p) && !quotedComment(p) && !p.counter && Math.abs(edge) < 0.05 && !v.chapterTitle && !v.title && !v.coldOpen;
    /** How many of these seconds `p` can take on that side. */
    const room = async (/** @type {any} */ p, /** @type {"before" | "after"} */ side) => {
      const most = Math.min(seconds(v), (p.still ? SPLIT_OVER : WEAK_JOIN.runSeconds) - seconds(p));
      if (most <= 0 || p.still) return Math.max(0, most);
      const [x, y] = rangeOf(p), end = side === "before" ? Number(await o.duration(String(p.url))) || 0 : 0;
      for (let t = most; t > 0.2; t -= 0.5) {
        const more = t * rate(p);
        if (side === "before" ? y + more <= end + 0.001 && free(String(p.url), y, y + more) : x - more >= -0.001 && free(String(p.url), Math.max(0, x - more), x)) return t;
      }
      return 0;
    };
    const left1 = joins(before, Number(v.start) - Number(before?.end)) && !v.fadeOut ? await room(before, "before") : 0;
    const right1 = joins(after, Number(after?.start) - Number(v.end)) && !v.fadeIn ? await room(after, "after") : 0;
    if (left1 + right1 >= seconds(v) - 0.001) {
      const give = Math.min(left1, seconds(v)), cut = frame(Number(v.start) + give) / fps;
      if (give > 0.001) {
        const [x, y] = rangeOf(before);
        if (movingShot(before)) { used.get(fileOf(before.url))?.push([y, y + give * rate(before)]); before.playsOn = true; before.sourceIn = x; }
        before.end = cut >= Number(v.end) - 0.001 ? v.end : cut;
        before.frames = frame(before.end) - frame(before.start);
      }
      const rest = Number(v.end) - (give > 0.001 ? before.end : Number(v.start));
      if (rest > 0.001) {
        const x = inOf(after);
        if (movingShot(after)) { after.sourceIn = r2(Math.max(0, x - rest * rate(after))); used.get(fileOf(after.url))?.push([after.sourceIn, x]); after.playsOn = true; }
        after.start = Number(v.end) - rest;
        after.frames = frame(after.end) - frame(after.start);
        if (give <= 0.001 && v.transition) after.transition = v.transition; else delete after.transition;
        after.punchIns = []; after.shakes = [];
      }
      out.splice(i, 1); i -= 1;
      note(v, give > 0.001 ? "before" : "after", url, String(give > 0.001 ? before.url : after.url));
      continue;
    }
    left.push(String(v.id));
    take(v);
  }
  // A file on screen twice keeps its planned in-point: the renderer's "best window" must not slide one piece onto another.
  const times = new Map();
  for (const v of out) if (movingShot(v)) times.set(fileOf(v.url), (times.get(fileOf(v.url)) ?? 0) + 1);
  for (const v of out) if (movingShot(v) && times.get(fileOf(v.url)) > 1) v.playsOn = true;
  return { video: out, changed, left };
}
