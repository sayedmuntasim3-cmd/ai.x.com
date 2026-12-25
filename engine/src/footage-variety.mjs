/**
 * One piece of footage never carries a film: the repeat rule, and the builder that keeps it.
 *
 * The critic (render/critic.mjs) measures the finished film: one file at most `limit` times, and
 * not again inside `windowSeconds` (more than `windowMax` such returns blocks). Those numbers live
 * here, once, and the critic imports them, so the timeline builder and the critic can never drift.
 *
 * Film dee52fd7 (4 Dec 2026): 112 shots, one clip 57 times, one picture 30 times. The picture
 * step could only name 19 distinct pictures for 97 shots and filled the other 78 by "holding the
 * nearest strong pick"; nothing after it ever checked the rule until the critic looked at the
 * finished film. `enforceVariety` is that check, at the moment the timeline is built.
 *
 * Pure (browser + Node): no disk, no network. The renderer's graphics are asked through a callback
 * (`fillGraphic`), because the motion kit lives in render/.
 */
import { wearRecord } from "./credit-chips.mjs";
import { stillMoves } from "./motion.mjs";
import { eraOfYear, yearOfShot } from "./era.mjs";

/**
 * The one repeat rule. `limit`: uses of one file in a film. `windowSeconds`: it may not return inside this, unless nothing else is free.
 * `floorSeconds`: the hard floor — a picture is never shown again this soon, whatever the pressure (film-proof's repeatsWithin60, T6).
 * `windowMax`: returns the critic tolerates.
 */
export const REPEAT_RULE = Object.freeze({ limit: 3, windowSeconds: 600, floorSeconds: 60, windowMax: 3 });

/**
 * F1: pictures shown again inside the floor (60 s by default), the number film-proof measures (`repeatsWithin60`).
 * A picture counts once per return: the third showing of one file inside the window is two returns.
 * @param {{ start?: number, url?: string | null, contiguous?: boolean }[]} video @param {number} [seconds]
 */
export function repeatsWithin(video, seconds = REPEAT_RULE.floorSeconds ?? 60) {
  /** @type {Map<string, number>} */
  const last = new Map();
  let again = 0;
  const shown = (video ?? []).filter((v) => v && v.url && Number.isFinite(Number(v.start)));
  const timed = [...shown].sort((a, b) => Number(a.start) - Number(b.start));
  for (const [i, v] of timed.entries()) {
    const at = Number(v.start);
    // A held picture (a card or a beat that keeps the picture of the shot beside it, `contiguous`) is that shot going
    // on, not a return: run 50845485678 counted 100 "returns" and held ~109 shots this way.
    if (v.contiguous && [timed[i - 1], timed[i + 1]].some((n) => n && String(n.url) === String(v.url))) continue;
    const before = last.get(String(v.url));
    if (before !== undefined && at - before < seconds) again += 1;
    last.set(String(v.url), at);
  }
  return again;
}

/** The share of a film's picture shots that a graphic (motion kit) may fill; the rest must be real material. */
export const GRAPHIC_SHARE = 0.25;

/**
 * Which strong pick a shot with nothing of its own holds. Not "the nearest" (that gave one clip 49 of 97 shots, film dee52fd7):
 * a pick the repeat rule allows here comes first (not at its use limit, not inside its window), then the least used, then the nearest.
 * @template {{ id: string, start: number }} R
 * @param {R[]} strong the shots that have a strong pick @param {number} at the film time of the shot to fill
 * @param {{ uses: (id: string) => number, blocked: (id: string, at: number) => boolean }} o
 * @returns {R | undefined}
 */
export function heldFrom(strong, at, o) {
  // BIG-13 Part 1: a picture may be held only while its USE COUNT is under the hard cap (REPEAT_RULE.limit).
  // The repeat window is a preference, not a refusal: a repeat inside the window still beats a card, but
  // the release gate counts it (critic.repeatWindow). Once every strong pick is at the use limit there is
  // no allowed pick, so return undefined and let the caller fall down the ladder (designed card, topic-bank
  // picture, pre-eyes pick) instead of looping one clip onto the rest of the film.
  const allowed = (strong ?? []).filter((/** @type {R} */ r) => !(o.uses(r.id) >= REPEAT_RULE.limit));
  if (!allowed.length) return undefined;
  const score = (/** @type {R} */ r) => [o.blocked(r.id, at) ? 1 : 0, o.uses(r.id), Math.abs(r.start - at)];
  return [...allowed].sort((a, b) => { const x = score(a), y = score(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; })[0];
}

/**
 * heldFrom over rerank's strong picks ({ s: the shot, pick: its ranked pick }), returning the strong pick itself. heldFrom hands back
 * the wrapper it was given ({ id, start, x }); rerank read `.s.pick` off the wrapper and crashed ("Cannot read properties of
 * undefined (reading 'pick')", Hyatt run 48648667489), so the eyes' whole pass was lost whenever a shot reached this last step.
 * @param {{ s: any, pick: any }[]} strong @param {number} at @param {{ uses: (id: string) => number, blocked: (id: string, at: number) => boolean }} o
 * @returns {{ s: any, pick: any } | undefined}
 */
export function heldStrong(strong, at, o) {
  const hit = heldFrom((strong ?? []).map((x) => ({ id: String(x.s?.pick?.id), start: Number(x.s?.start), x })), at, o);
  return /** @type {any} */ (hit)?.x;
}

/** The stretch of its source a moving shot plays, in the source's own seconds; null for a still. @param {any} v */
export function sourceWindow(v) {
  if (!v || v.still || v.type === "card") return null;
  const a = Number(v.sourceIn ?? 0), len = (Number(v.end) - Number(v.start)) * (Number(v.speed) > 0 ? Number(v.speed) : 1);
  return Number.isFinite(a) && Number.isFinite(len) && len > 0 ? [a, a + len] : null;
}

/** Seconds of a long clip that must lie between two of its windows for them to read as different footage. */
export const WINDOW_GAP = 3;

/**
 * Do two shots show the same footage? The same file, and (for a moving clip) stretches of it that overlap or sit within
 * WINDOW_GAP s of each other. Two separate windows of one long clip are different footage to a viewer, the way B-roll is
 * cut from one long take; a still, or a clip with no known window, is the same picture every time.
 * @param {any} a @param {any} b
 */
export function sameFootage(a, b) {
  const key = (/** @type {any} */ v) => String(v?.url ?? "").replace(/[?#].*$/, "");
  if (!key(a) || key(a) !== key(b)) return false;
  const wa = sourceWindow(a), wb = sourceWindow(b);
  if (!wa || !wb) return true;
  return !(wa[1] + WINDOW_GAP <= wb[0] || wb[1] + WINDOW_GAP <= wa[0]);
}

/** Two adjacent planned windows can be one uninterrupted moving take, not
 * repeated footage. Actual Old River opening: the two source-timed pieces of
 * one ten-second route animation were treated as a repeat, so its second
 * half became a static "100 years" card. Only accept real source adjacency
 * within frame rounding, not stills, restarted/overlapping windows or a gap.
 * @param {any} a @param {any} b @param {number} [fps] */
export function continuousSource(a,b,fps=30) {
  if(!a||!b||a.type!=="clip"||b.type!=="clip"||a.still||b.still||!a.url||a.url!==b.url||
     !Number.isFinite(a.sourceIn)||!Number.isFinite(b.sourceIn)||a.fadeOut||b.fadeIn||b.transition)return false;
  if(Math.abs(Number(a.end)-Number(b.start))>1/fps+.012||Number(a.speed??1)!==Number(b.speed??1))return false;
  const wa=sourceWindow(a),wb=sourceWindow(b);
  return Boolean(wa&&wb&&Math.abs(wa[1]-wb[0])<=1/fps+.016&&wb[1]>wa[1]);
}

/** The shot a beat belongs to: "SC0008-1.2" is the second beat of "SC0008-1". @param {any} v */
export function parentOf(v) { return String(v?.id ?? "").replace(/\.\d+$/, ""); }

/**
 * The returns the viewer sees: a shot showing the same footage (sameFootage) as an earlier shot of another parent that
 * started less than `seconds` before it. One count per returning shot. The beats of one shot are one take, never a return, and so
 * is a picture that simply stays on over the next shot (a hold, `held` or `contiguous`, with the same footage just before it): of
 * the 69 "returns" of Deepwater run 51534959760, 62 were such holds, which the viewer never saw leave.
 * @param {any[]} video @param {number} [seconds]
 * @returns {{ count: number, shots: string[] }}
 */
export function footageReturns(video, seconds = REPEAT_RULE.windowSeconds) {
  const clips = (video ?? []).filter((v) => v && v.url && Number.isFinite(Number(v.start))).sort((a, b) => Number(a.start) - Number(b.start));
  /** @type {Map<string, any[]>} */
  const byFile = new Map();
  const shots = [];
  for (const [i, v] of clips.entries()) {
    const key = String(v.url).replace(/[?#].*$/, "");
    const earlier = byFile.get(key) ?? [];
    const own = (/** @type {any} */ x) => String(x?.id ?? x?.scene ?? "").replace(/\.\d+$/, "");
    const before = clips[i - 1];
    const stays = continuousSource(before,v) || (v.held || v.contiguous) && before && sameFootage(before, v) && !(Number(v.start) - Number(before.end) > 0.1);
    if (!stays && earlier.some((e) => (!own(e) || own(e) !== own(v)) && Number(v.start) - Number(e.start) < seconds && sameFootage(e, v))) shots.push(String(v.id ?? v.scene ?? ""));
    byFile.set(key, [...earlier, v]);
  }
  return { count: shots.length, shots };
}

/**
 * What the critic would count in these segments, with the critic's own numbers.
 * @param {any[]} video
 */
export function footageUse(video) {
  /** @type {Map<string, number[]>} */
  const starts = new Map();
  const clips = (video ?? []).filter((v) => v && v.url);
  for (let k=0;k<clips.length;k++) {const v=clips[k];if(!continuousSource(clips[k-1],v))starts.set(String(v.url), [...(starts.get(String(v.url)) ?? []), Number(v.start)]);}
  const within = footageReturns(clips).count;
  let adjacent = 0;
  for (let k = 1; k < clips.length; k += 1) if (clips[k].url === clips[k - 1].url && parentOf(clips[k]) !== parentOf(clips[k - 1]) && !continuousSource(clips[k-1],clips[k])) adjacent += 1;
  const counts = [...starts.values()].map((s) => s.length);
  // Box 8 (BIG-17 Part 1): what the viewer sees, by seconds. Footage moves; a still photo is still (a "still made to move" is
  // counted as a still: its movement is a camera move, not the event); a designed graphic or a card is neither.
  const secs = (/** @type {any} */ v) => { const n = Number(v?.end) - Number(v?.start); return Number.isFinite(n) && n > 0 ? n : 0; };
  let movingSeconds = 0, stillSeconds = 0, graphicSeconds = 0, cardSeconds = 0;
  // T2: the owner's own number is a share of SHOTS ("share of shots that are moving footage"), not of seconds, so
  // both are counted here and both are printed by clipsLine.
  let movingShots = 0, stillShots = 0;
  /** @type {number[]} */ const movingClips = [];
  for (const v of video ?? []) {
    if (!v) continue;
    const t = secs(v);
    if (v.type === "card" || v.type === "black") { if (designed(v)) graphicSeconds += t; else cardSeconds += t; }
    else if (designed(v)) graphicSeconds += t;
    else if (v.still === true || v.kind === "image") { stillSeconds += t; stillShots += 1; }
    else if (v.url) { movingSeconds += t; movingClips.push(t); movingShots += 1; }
  }
  const pictureSeconds = movingSeconds + stillSeconds;
  const totalSeconds = pictureSeconds + graphicSeconds + cardSeconds;
  const sortedClips = [...movingClips].sort((a, b) => a - b);
  const pct = (/** @type {number} */ x) => (totalSeconds ? Math.round((x / totalSeconds) * 1000) / 10 : null);
  const lastEnd = Math.max(0, ...(video ?? []).map((v) => Number(v?.end) || 0));
  return {
    movingSeconds: Math.round(movingSeconds * 10) / 10,
    stillSeconds: Math.round(stillSeconds * 10) / 10,
    graphicSeconds: Math.round(graphicSeconds * 10) / 10,
    cardSeconds: Math.round(cardSeconds * 10) / 10,
    movingShare: pictureSeconds ? Math.round((movingSeconds / pictureSeconds) * 1000) / 10 : null,
    movingShots, stillShots,
    movingShotShare: movingShots + stillShots ? Math.round((movingShots / (movingShots + stillShots)) * 1000) / 10 : null,
    movingPct: pct(movingSeconds), stillPct: pct(stillSeconds), graphicPct: pct(graphicSeconds + cardSeconds),
    medianClipSeconds: sortedClips.length ? Math.round(sortedClips[Math.floor(sortedClips.length / 2)] * 10) / 10 : null,
    cutsPerMinute: lastEnd > 0 ? Math.round(((video ?? []).length / (lastEnd / 60)) * 10) / 10 : null,
    segments: (video ?? []).length,
    pictures: clips.length,
    distinct: starts.size,
    maxUses: counts.length ? Math.max(...counts) : 0,
    overLimit: counts.filter((n) => n > REPEAT_RULE.limit).length,
    returnsInWindow: within,
    backToBack: adjacent,
    cards: (video ?? []).filter((v) => v && v.type === "card").length,
  };
}

/**
 * A free-licence picture that fills a shot: what the picture step stores as `pick`.
 * @typedef {{ id?: string, kind?: string, mediaUrl: string, sourcePageUrl?: string | null, licence?: any, durationSeconds?: number | null, title?: string, source?: string }} Pick
 */

/**
 * The picks the picture step kept besides its choice (candidates-C1.json: per shot, the best few in rank order),
 * as a per-shot map and one chapter-wide list.
 * @param {any} candidates candidates-C1.json
 * @param {(pick: any) => boolean} [refuse] true when a pick must not be offered (a broadcaster's logo ...)
 * @returns {{ byShot: Map<string, Pick[]>, pool: Pick[] }}
 */
export function poolFromCandidates(candidates, refuse = () => false) {
  /** @type {Map<string, Pick[]>} */
  const byShot = new Map();
  /** @type {Map<string, Pick>} */
  const pool = new Map();
  for (const s of candidates?.shots ?? []) {
    const picks = (s?.ranked ?? []).map((/** @type {any} */ r) => r?.pick).filter((/** @type {any} */ p) => p?.mediaUrl && !refuse(p));
    if (s?.id) byShot.set(String(s.id), picks);
    // A picture of another named place (elsewhere, engine/src/topic-gate.mjs) belongs to its own line only, never to the film's shared pool.
    for (const p of picks) if (!pool.has(p.mediaUrl) && !(/** @type {any} */ (p).elsewhere)) pool.set(p.mediaUrl, p);
  }
  return { byShot, pool: [...pool.values()] };
}

const isStill = (/** @type {any} */ p) => p?.kind === "image" || (!p?.kind && /\.(jpe?g|png|webp|gif|tiff?|bmp)(\?|$)/i.test(String(p?.mediaUrl ?? "")));

/** Camera moves for a still that stands in for a repeat: never the same one twice in a row. */
const KEN_BURNS = [
  { kind: "push", amount: 0.06, dir: 1 },
  { kind: "pan", amount: 0.07, dir: 1 },
  { kind: "pull", amount: 0.06, dir: 1 },
  { kind: "drift", amount: 0.05, dir: -1 },
  { kind: "pan", amount: 0.07, dir: -1 },
];

/**
 * The shots that carry a designed moment keep their look: a card is never made from them.
 * @param {any} v
 */
const designed = (v) => Boolean(v.counter || v.map || v.chart || v.graphic || v.kinetic || v.split || v.moment || v.highlight || v.chapterTitle || v.title);

/**
 * Make a finished list of segments obey the repeat rule. Walks the film in order; a picture shot whose footage is
 * used up (more than `limit` uses), came back inside the window, or sits next to itself is given other real material:
 *   1. another picture the picture step kept for this very shot;
 *   2. a different, non-overlapping part of its own long clip (a few per film, never a loop);
 *   3. an archive still with a slow camera move, from this shot's list, then the chapter's;
 *   4. a motion-kit graphic, only where the line supports one (`fillGraphic` says so), at most GRAPHIC_SHARE of the picture shots;
 *   5. any other picture of the chapter that is free;
 *   6. the long window is relaxed, but never the 60 s floor (`floorSeconds`), the use limit or back to back;
 *   7. only when the film truly holds fewer distinct pictures than its shots need: the uses are spread as evenly as they can be (the
 *      picture farthest from its last use first — never one still inside the floor while another is outside it), never back to back;
 *      the report counts these as `spread`, and a picture that must return inside the floor comes back from another window of the
 *      clip or another framing of the still (`reframe`), never the same frame. `windowRepeats` carries the 60 s number before and after.
 * A shot nothing can help (no picture known at all, or only the one it already shows) is listed in `unresolved`; nothing here lowers a gate.
 * @param {any[]} video the segments (type clip/card/black, url, start, end, frames ...)
 * @param {{ fps?: number, captions?: { start: number, end: number, text: string }[], byShot?: Map<string, Pick[]>, pool?: Pick[], durations?: Map<string, number>, fillGraphic?: ((text: string, seg: any) => { template: string, data: any, preset?: string } | null) | null, motionProfile?: import("./motion.mjs").MotionProfile, motionLevel?: import("./motion.mjs").MotionLevel, rule?: typeof REPEAT_RULE }} [o]
 */
export function enforceVariety(video, o = {}) {
  const fps = o.fps ?? 30;
  const rule = o.rule ?? REPEAT_RULE;
  const byShot = o.byShot ?? new Map();
  const pool = o.pool ?? [];
  const captions = o.captions ?? [];
  const before = footageUse(video);
  const out = video.map((v) => ({ ...v }));
  const pictured = out.filter((v) => v.type === "clip" && v.url);
  const graphicCap = Math.max(1, Math.floor(pictured.length * GRAPHIC_SHARE));

  /** @type {Map<string, { starts: { at: number, parent: string }[], ranges: [number, number][] }>} */
  const uses = new Map();
  const use = (/** @type {string} */ url) => { let u = uses.get(url); if (!u) { u = { starts: [], ranges: [] }; uses.set(url, u); } return u; };
  /** Footage every shot's own pick will still use: the repairs prefer pictures nobody has asked for. */
  const wanted = new Set(pictured.map((v) => String(v.url)));
  /** Every picture the film already shows, as a pick: the last step spreads the uses over these when nothing else is left. @type {Map<string, Pick>} */
  const known = new Map(pictured.map((v) => [String(v.url), { mediaUrl: String(v.url), kind: v.still ? "image" : "video", sourcePageUrl: v.sourcePageUrl ?? null, licence: v.licence ?? null, durationSeconds: o.durations?.get(String(v.url)) ?? null }]));
  const report = { replaced: { own: 0, part: 0, moving: 0, still: 0, graphic: 0, pool: 0, relaxed: 0, spread: 0, reframe: 0 }, stillMotion: 0, unresolved: /** @type {string[]} */ ([]), changes: /** @type {{ id: string, from: string | null, to: string | null, how: string, choice?: string }[]} */ ([]) };
  // Another window of a long clip is different footage (sameFootage), so the critic no longer counts it: no small budget.
  let partBudget = Infinity;
  let graphics = 0;
  let move = 0;
  /** The camera move each picture was last shown with: a picture that has to come back is never framed the same way twice. @type {Map<string, string>} */
  const lastMove = new Map();
  /** @type {any} */
  let last = null;
  const sayAt = (/** @type {number} */ a, /** @type {number} */ b) => captions.filter((c) => c.start < b && c.end > a).map((c) => c.text).join(" ");

  /**
   * Why this url cannot go on this segment now ("" = it can). The 60 s floor is checked first and holds even when the
   * longer window is relaxed: a relaxed pass may only bring back a picture that has been off screen for `floorSeconds`.
   * @param {string} url @param {any} v @param {boolean} relaxed
   */
  const refusal = (url, v, relaxed) => {
    const u = uses.get(url);
    if (!u) return "";
    if (u.starts.length >= rule.limit) return "limit";
    const parent = parentOf(v);
    if (last && last.url === url && parentOf(last) !== parent) return "back-to-back";
    const seen = (/** @type {number} */ gap) => u.starts.some((s) => s.parent !== parent && Math.abs(s.at - Number(v.start)) < gap);
    if (seen(rule.floorSeconds ?? 60)) return relaxed ? "floor" : "window";
    if (!relaxed && seen(rule.windowSeconds)) return "window";
    return "";
  };
  const take = (/** @type {string} */ url, /** @type {any} */ v, /** @type {[number, number] | null} */ range) => {
    const u = use(url);
    u.starts.push({ at: Number(v.start), parent: parentOf(v) });
    if (range) u.ranges.push(range);
  };
  /** Prefer footage nobody has used or asked for, then the least used. @param {Pick[]} list */
  const ranked = (list) => [...list].sort((a, b) => (wanted.has(a.mediaUrl) ? 1 : 0) - (wanted.has(b.mediaUrl) ? 1 : 0) || (isStill(a) ? 1 : 0) - (isStill(b) ? 1 : 0) || (uses.get(a.mediaUrl)?.starts.length ?? 0) - (uses.get(b.mediaUrl)?.starts.length ?? 0));
  /** A moving clip that is shorter than the shot would loop: never. @param {Pick} p @param {number} seconds */
  const fits = (p, seconds) => isStill(p) || !(Number(p.durationSeconds) > 0) || Number(p.durationSeconds) + 0.5 >= seconds;

  /** @param {any} v @param {Pick} p @param {string} how @param {number | null} [at] the window of the clip it starts at (F1 reframe) */
  const put = (v, p, how, at = null) => {
    const from = v.url ?? null;
    const still = isStill(p);
    v.url = p.mediaUrl;
    wearRecord(v, p);
    v.type = "clip";
    delete v.relevance; delete v.held; delete v.illustration;
    if (still) {
      v.still = true; v.sourceIn = 0; delete v.speed; v.motion = "push";
      let k = KEN_BURNS[move % KEN_BURNS.length]; move += 1;
      // F1: a picture that comes back is shown from a different framing, never the move it had last time.
      if (lastMove.get(p.mediaUrl) === k.kind) { k = KEN_BURNS[move % KEN_BURNS.length]; move += 1; }
      lastMove.set(p.mediaUrl, k.kind);
      v.move = { ...k, ease: "inOut", why: `a still stands in for footage that would repeat (${how})` };
    } else {
      delete v.still; delete v.move; v.sourceIn = at ?? 0; v.motion = "none";
    }
    v.varied = how;
    take(p.mediaUrl, v, still ? null : [Number(v.sourceIn ?? 0), Number(v.sourceIn ?? 0) + Number(v.frames) / fps]);
    report.changes.push({ id: String(v.id), from, to: p.mediaUrl, how, choice: still ? "still" : "next clip" });
  };

  for (const v of out) {
    if (v.type !== "clip" || !v.url) { last = v; continue; }
    const seconds = Number(v.frames) / fps;
    const parent = parentOf(v);
    const url = String(v.url);
    // Preserve an actual continuous source window across an opening scene
    // boundary. Its source range is extended, not counted as a fresh use.
    // Limit this exception to a short opening take; it cannot license an
    // entire repeated shot/loop or an arbitrarily long opening hold.
    const prior=uses.get(url),range=sourceWindow(v),prevRange=prior?.ranges.at(-1);
    if(Number(v.start)<90&&continuousSource(last,v,fps)&&range&&prevRange&&range[1]-prevRange[0]<=12+.02){
      prevRange[1]=range[1];v.contiguous=true;last=v;continue;
    }
    const why = refusal(url, v, false);
    if (!why) { take(url, v, v.still ? null : [Number(v.sourceIn ?? 0), Number(v.sourceIn ?? 0) + seconds * (v.speed > 0 ? v.speed : 1)]); last = v; continue; }
    const own = byShot.get(parent) ?? byShot.get(String(v.id)) ?? [];
    const free = (/** @type {Pick[]} */ list, relaxed = false) => ranked(list.filter((p) => p?.mediaUrl && fits(p, seconds) && !refusal(p.mediaUrl, v, relaxed)));
    /** @type {Pick | undefined} */
    let pick;
    let how = "";
    // Box 8 (BIG-17 Part 3): before a still stands in, try (1) the shot's next-ranked video, (2) another window of the same
    // long clip, and only then (3) a Ken Burns still (the repeat rule counts a clip that returns inside the window, so another window
    // of a clip used nearby comes after the next clip, not before it). Each choice is named in report.changes (choice: "other window" | "next clip" | "still").
    // 1. the shot's own next-ranked video
    if (!pick && (pick = free(own.filter((/** @type {Pick} */ p) => !isStill(p)))[0])) how = "own";
    // 2. a different, non-overlapping part of the same long clip, when the clip merely returned inside the window (a clip over its use limit is never reused)
    if (!pick && why === "window" && partBudget > 0 && !v.still) {
      const u = uses.get(url);
      const total = Number(o.durations?.get(url) ?? 0);
      if (u && total >= seconds * 2 + 3) {
        for (let t = 0; t + seconds <= total - 0.1; t += 1) {
          if (u.ranges.every(([a, b]) => t >= b + 3 || t + seconds <= a - 3)) {
            v.sourceIn = t; v.varied = "part"; take(url, v, [t, t + seconds]);
            partBudget -= 1; report.replaced.part += 1; report.changes.push({ id: String(v.id), from: url, to: url, how: "part", choice: "other window" });
            how = "part"; break;
          }
        }
        if (how === "part") { last = v; continue; }
      }
    }
    // 2b. T2, moving before still: an archive still the shot asked for itself is the better match, so it goes first;
    // when the shot has none, a real moving clip the chapter already found beats a chapter still, because a still
    // only stands in for footage and every still lowers the film's moving share (CLIPS-STUDY.md, gap 3).
    if (!pick && (pick = free(own.filter(isStill))[0])) how = "still";
    if (!pick && (pick = free(pool.filter((/** @type {Pick} */ p) => !isStill(p)))[0])) how = "moving";
    // 3. an archive still with motion from the chapter, when no footage of the chapter is free
    if (!pick && (pick = free(pool.filter(isStill))[0])) how = "still";
    // 4. a motion-kit graphic, where the line supports one
    if (!pick && o.fillGraphic && graphics < graphicCap && seconds <= 6 && !designed(v) && !(last && last.type === "card")) {
      const g = o.fillGraphic(sayAt(Number(v.start), Number(v.end)), v);
      if (g) {
        v.type = "card"; v.url = null; v.sourcePageUrl = null; v.licence = null; v.motion = "none"; v.text = ""; v.graphic = { template: g.template, data: g.data, ...(g.preset ? { preset: g.preset } : {}) };
        delete v.still; delete v.move; delete v.relevance; delete v.held; delete v.sourceIn; delete v.speed; v.varied = "graphic";
        graphics += 1; report.replaced.graphic += 1; report.changes.push({ id: String(v.id), from: url, to: null, how: "graphic" });
        last = v;
        continue;
      }
    }
    // 5. any other free picture of the chapter
    if (!pick && (pick = free([...own, ...pool])[0])) how = "pool";
    // 6. last resort: the long window relaxed, the 60 s floor, the use limit and back-to-back kept
    if (!pick && (pick = free([...own, ...pool], true)[0])) how = "relaxed";
    // 7. fewer distinct pictures than shots: spread the uses evenly instead of letting one picture carry the film —
    //    and still prefer a picture last shown 60 s ago over one that was on screen a moment ago.
    if (!pick) {
      const near = (/** @type {string} */ u) => Math.min(...(uses.get(u)?.starts ?? []).map((s) => Math.abs(s.at - Number(v.start))), Infinity);
      const soon = (/** @type {string} */ u) => (uses.get(u)?.starts.some((s) => Math.abs(s.at - Number(v.start)) < (rule.floorSeconds ?? 60)) ? 1 : 0);
      const all = [...new Map([...own, ...pool, ...known.values()].filter((p) => p?.mediaUrl).map((p) => [p.mediaUrl, p])).values()]
        .filter((p) => fits(p, seconds) && !(last && last.url === p.mediaUrl && parentOf(last) !== parent));
      all.sort((a, b) => soon(a.mediaUrl) - soon(b.mediaUrl) || (uses.get(a.mediaUrl)?.starts.length ?? 0) - (uses.get(b.mediaUrl)?.starts.length ?? 0) || near(b.mediaUrl) - near(a.mediaUrl));
      if (all[0]) { pick = all[0]; how = "spread"; }
    }
    // F1: when the film truly has nothing else, the picture comes back — but from another window of the clip or, for a
    // still, from another framing (put() rotates the camera move), so the viewer never sees the same frame twice.
    let reframed = false;
    /** The window of the clip this showing must start at (null: the first frames are free, or a still). @type {number | null} */
    let reframeAt = null;
    if (pick && how === "spread" && (uses.get(pick.mediaUrl)?.starts ?? []).some((s) => Math.abs(s.at - Number(v.start)) < (rule.floorSeconds ?? 60))) {
      const total = Number(o.durations?.get(pick.mediaUrl) ?? 0);
      if (!isStill(pick) && total >= seconds * 2 + 3) {
        const u = uses.get(pick.mediaUrl);
        for (let t = 0; t + seconds <= total - 0.1; t += 1) {
          if (!u || u.ranges.every(([a, b]) => t >= b + 3 || t + seconds <= a - 3)) { reframeAt = t; reframed = true; report.replaced.reframe += 1; break; }
        }
      } else reframed = true;
    }
    if (pick) {
      put(v, pick, how, reframeAt);
      if (reframeAt !== null) v.reframed = true;
      if (reframed) v.varied = "reframe";
      report.replaced[/** @type {"own" | "moving" | "still" | "pool" | "relaxed" | "spread"} */ (how)] += 1;
    } else {
      // Nothing is free: the shot keeps its picture, and the report says so (the critic will too).
      report.unresolved.push(String(v.id));
      take(url, v, null);
    }
    last = v;
  }
  // T2, "stills that remain must move": this pass can put a still on a shot after the timeline decided the film's
  // moves (a Ken Burns stand-in, a pool still), so the guarantee is kept here, on the finished list, by motion.mjs.
  report.stillMotion = stillMoves(out, { fps, profile: o.motionProfile, level: o.motionLevel }).added;
  const after = footageUse(out);
  const windowRepeats = { seconds: rule.floorSeconds ?? 60, before: repeatsWithin(video, rule.floorSeconds ?? 60), after: repeatsWithin(out, rule.floorSeconds ?? 60) };
  return { video: out, report: { ...report, before, after, windowRepeats } };
}

/** @typedef {ReturnType<typeof enforceVariety>["report"]} VarietyReport */

/**
 * The film's clips line (Box 8): "clips: moving X% still Y% graphic Z%, median clip 4.2 s, 13 picture changes/min".
 * @param {ReturnType<typeof footageUse>} u
 */
export function clipsLine(u) {
  const f = (/** @type {number | null} */ n, /** @type {string} */ unit = "") => (n === null ? "n/a" : `${n}${unit}`);
  const shots = u.movingShotShare === null || u.movingShotShare === undefined ? "" : ` (${u.movingShotShare}% of ${u.movingShots + u.stillShots} picture shots are moving footage)`;
  return `clips: moving ${f(u.movingPct, "%")} still ${f(u.stillPct, "%")} graphic ${f(u.graphicPct, "%")} of picture seconds${shots}, median clip ${f(u.medianClipSeconds, " s")}, ${f(u.cutsPerMinute)} picture changes/min`;
}

/**
 * W8, no same-look runs: the look a viewer actually sees on one shot. A designed graphic is its template; a picture is
 * still or moving under its grade (the era look of its own date, or the house grade). The plan's TYPE is not the
 * picture: in a voice film a still often keeps the plan's "live-video" (docs/missions/proof/pr144: 15 of 19 shots
 * typed live-video, 9 of them stills), so a run measured on the TYPE counts the plan, not the screen. The plan's TYPE
 * is used only for a shot that carries nothing else. Null for black and for a shot that says nothing about its look.
 * `gradeOf` lets the renderer pass its own grade decision (render/look.mjs lookForShot); the default reads the date.
 * @param {any} v @param {{ gradeOf?: (v: any) => string | null | undefined }} [o]
 * @returns {string | null}
 */
export function shotLook(v, o = {}) {
  if (!v || v.type === "black") return null;
  const drawn = v.type === "card" || (v.type === "clip" && (v.graphic || v.chart || v.map)) || (v.type !== "clip" && (v.graphic || v.chart || v.map || v.counter || v.kinetic || v.chapterTitle));
  if (drawn) return `graphic · ${String(v.graphic?.template ?? (v.map ? "map" : v.chart ? "chart" : v.counter ? "counter" : v.chapterTitle ? "chapter" : v.shotType ?? "card"))}`;
  if (v.url) {
    const era = o.gradeOf ? o.gradeOf(v) : (() => { const year = yearOfShot(v); const e = year === null ? null : eraOfYear(year); return !e || e === "clean" ? "house" : e; })();
    return `${v.still ? "still" : "moving"} · ${era || "house"}`;
  }
  return v.shotType ? String(v.shotType) : null;
}

/**
 * Runs of one look in a row (W8): the longest, and the shots past `limit` in every run (the ones a different picture
 * can break). The parts of one held picture (`contiguous`) are one picture to the viewer: they neither count nor break
 * a run (as engine/src/visual-editor.mjs runExcess). A shot with no known look breaks the run.
 * @param {any[]} video @param {{ limit?: number, gradeOf?: (v: any) => string | null | undefined }} [o]
 */
export function sameLookRuns(video, o = {}) {
  const limit = o.limit ?? Infinity;
  /** @type {string[]} */
  const over = [];
  let longest = 0, look = "", run = 0, previous = /** @type {string | null} */ (null), known = 0;
  for (const v of video ?? []) {
    if (v?.contiguous) continue;
    const k = shotLook(v, o);
    if (k) known += 1;
    run = k && k === previous ? run + 1 : k ? 1 : 0;
    previous = k;
    if (k && run > longest) { longest = run; look = k; }
    if (k && run > limit) over.push(String(v.id ?? ""));
  }
  return { longest, look, over, known };
}
