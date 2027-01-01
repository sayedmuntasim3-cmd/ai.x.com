/**
 * Retention proxy: estimates viewer retention based on scene complexity,
 * pacing, and engagement factors. Since actual YouTube retention data is
 * private, this provides a proxy score for each scene, and (BIG-8 part 3) the
 * predicted holding curve every 5 s for the whole film.
 *
 * Pure: takes scene metadata, returns retention estimates.
 */
import { DESIGNED_TYPES } from "./shot-plan.mjs";
import { WATCH_MEASURED } from "./watch-measured.mjs";


/**
 * Score a scene's retention potential (0-100).
 * @param {{ start: number, end: number, type?: string, hasDesigned?: boolean, hasNumber?: boolean, hasQuestion?: boolean, wordCount?: number }} scene
 * @param {{ index?: number, totalScenes?: number }} [ctx]
 * @returns {number}
 */
export function sceneRetention(scene, ctx = {}) {
  let score = 50; // baseline
  const duration = (scene.end ?? 0) - (scene.start ?? 0);

  // Shorter scenes retain better (under 8s is ideal for docs).
  if (duration <= 5) score += 15;
  else if (duration <= 8) score += 10;
  else if (duration <= 12) score += 0;
  else if (duration <= 20) score -= 10;
  else score -= 20;

  // Designed moments boost retention.
  if (scene.hasDesigned) score += 15;

  // Numbers and questions boost curiosity.
  if (scene.hasNumber) score += 10;
  if (scene.hasQuestion) score += 10;

  // High word density = information overload = lower retention.
  const wpm = duration > 0 ? (scene.wordCount ?? 0) / (duration / 60) : 0;
  if (wpm > 200) score -= 10;
  else if (wpm > 150) score -= 5;

  // First 30 seconds: hook bonus.
  if ((scene.start ?? 0) < 30) score += 10;

  // Re-hook every 3 min.
  const threeMinMark = Math.floor((scene.start ?? 0) / 180);
  if ((scene.start ?? 0) % 180 < 10 && (scene.start ?? 0) > 0) score += 5;

  // Last scene: ending boost.
  if (ctx.index === (ctx.totalScenes ?? 1) - 1) score += 5;

  return Math.max(0, Math.min(100, score));
}

/**
 * Estimate overall retention curve for a film.
 * @param {{ start: number, end: number, type?: string, hasDesigned?: boolean, hasNumber?: boolean, hasQuestion?: boolean, wordCount?: number }[]} scenes
 * @returns {{ avgRetention: number, minRetention: number, dropPoints: number[], totalScore: number }}
 */
export function retentionCurve(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  if (!list.length) return { avgRetention: 0, minRetention: 0, dropPoints: [], totalScore: 0 };

  const scores = list.map((s, i) => sceneRetention(s, { index: i, totalScenes: list.length }));
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  const min = Math.min(...scores);
  const dropPoints = scores.map((s, i) => s < 40 ? i : -1).filter((i) => i >= 0);
  const total = Math.round(avg);

  return { avgRetention: Math.round(avg), minRetention: min, dropPoints, totalScore: total };
}

/**
 * Identify retention risk scenes (score < 40).
 * @param {{ start: number, end: number, type?: string, hasDesigned?: boolean, hasNumber?: boolean, hasQuestion?: boolean, wordCount?: number }[]} scenes
 * @returns {{ index: number, score: number, suggestion: string }[]}
 */
export function retentionRisks(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  /** @type {{ index: number, score: number, suggestion: string }[]} */
  const risks = [];
  list.forEach((s, i) => {
    const score = sceneRetention(s, { index: i, totalScenes: list.length });
    if (score < 40) {
      let suggestion = "Shorten scene or add a designed moment";
      if (s.end - s.start > 15) suggestion = "Scene too long — split or add visual variety";
      if (!s.hasDesigned) suggestion += "; add a designed card (quote, diagram, timeline)";
      if (!s.hasNumber && !s.hasQuestion) suggestion += "; add a number or question for curiosity";
      risks.push({ index: i, score, suggestion });
    }
  });
  return risks;
}

/* ---- BIG-8 part 3: the predicted holding curve, every 5 s, on this same module ---- */

/**
 * The hold test a film must pass before release, as a share still watching. The top films' real curves are
 * private (YouTube Analytics), so these are the HOUSE standard, written down rather than guessed: the first
 * 30 s must keep seven in ten, the middle of a short film half. A longer film's midpoint floor follows its length
 * (midpointFloor: never above this one). Real retention later replaces them per channel (BIG-4 part 3).
 */
export const HOLD_STANDARD = Object.freeze({ first30: 70, midpoint: 50, windowSeconds: 5 });

/**
 * How fast viewers leave, as a proportional (multiplicative) decay calibrated per minute. Each window keeps
 * exp(-pace x the base rate over that window) of the people still watching, where the base rate per minute is
 * bodyPerMinute + openPerMinute x e^(-minutes / openMinutes) and pace is the window's own: below 1 when it carries
 * changes, designed moments, sound hits, chapter cards or loop markers, 3 or more when nothing new is on screen.
 *
 * HOUSE ASSUMPTION, NOT A MEASUREMENT. The repo holds no measured retention number: docs/YOUTUBE_BENCHMARKS.md and
 * engine/data/craft-ledger.json carry lengths, views and chapters only (the craft ledger's 30 top films: median
 * 23 min, a chapter every 2.2 min), and YouTube's own guidance (docs/research/REFERENCE_STANDARD.md) says only that
 * curves "generally taper off" after the 30 s intro. The numbers below are chosen, not fitted, so that:
 * - a plain film (one new picture in every 5 s window and nothing else) keeps about 74 of 100 at 0:30; the opening
 *   loses fastest, as every real curve does, and that early loss is nearly over by the second minute;
 * - after that a plain window loses about 2.8% of those still watching per minute;
 * - the reference edit (a cut every 3-4 s, a designed moment every ~30 s, a sound hit every ~40 s, a chapter card
 *   every ~2.5 min) keeps about 78 at 0:30, about half at the middle of a 23-minute film and about two in five at
 *   the middle of a 45-minute film: the house's expectation of a well-made long documentary;
 * - a slow zone compounds: each further empty window in a row loses one more multiple, so a film with long dead
 *   stretches falls well below a plain one.
 * The old model added a fixed -2.6 per window (about -28 points a minute), so every film longer than a few minutes
 * hit its floor of 5 by the middle, however well it was cut. The channel's own curves replace these (BIG-4 part 3).
 */
export const HOLD_DECAY = Object.freeze({
  /** The share of those still watching who leave per minute in a plain window, once the opening is over. */
  bodyPerMinute: 0.028,
  /** The extra leaving rate at second zero (the people the title brought who are not the audience), fading over openMinutes. */
  openPerMinute: 0.9,
  openMinutes: 0.5,
  /** A window with nothing new on screen runs at this pace, one more for each further empty window in a row, up to emptyMax. */
  empty: 3,
  emptyMax: 6,
  /** A window with something new: pace = maxPace - perWeight x its events' weight, never below minPace (one plain cut is 1.0). */
  maxPace: 1.1,
  minPace: 0.35,
  perWeight: 0.5,
  /** A window at or above this pace is a slow window: named in the verdict and sent to the Boss's round. */
  slowPace: 2,
  /** The midpoint floor of a longer film: this share of what a plain film of the same length keeps at its middle. */
  floorShareOfPlain: 0.9,
});

/** The weight one picture event adds to the predicted hold in its 5 s window (it slows the leaving: HOLD_DECAY.perWeight). */
const EVENT_WEIGHT = Object.freeze({
  "new-picture": 0.2, designed: 1.4, map: 1.0, sound: 0.8, "flash-forward": 1.5, "hold-loop": 1.5,
  "hold-clock": 1.2, "hold-chapter": 1.5, "hold-fact": 1.2, "hold-promise": 1.0, ending: 0.6,
  // Seen on the rendered film (timelineHoldEvents), house rule: footage that moves holds more than a still with a move;
  // words over a picture hold a little; a plain word card holds almost nothing, and the same dark card again loses viewers.
  motion: 0.6, "still-move": 0.3, "word-over-picture": 0.5, "word-card": 0.2, "repeat-card": -3.0, // another plain card is nearly a window with nothing new to see (the slow zone, -3.4); only its words change
});

/** Footage that moves on its own (render types). */
const FOOTAGE = new Set(["clip", "live-video", "archival-video"]);

/** A negative source-specific visual verdict is evidence AGAINST attention
 * credit, not a reason to count the change merely because pixels move.
 * Optional independent actual-frame reviews must bind to the same shot,
 * source URL and exact timeline interval; stale or anonymous notes do not
 * override a new edit. A positive model verdict is not human verification.
 * @param {any[]} video @param {any[]} [reviews]
 */
function rejectedPictures(video,reviews=[]){
  const result=new Map();
  for(const v of video??[]){
    const source=String(v?.url??v?.backdrop??"");
    if(!source||!Number.isFinite(Number(v?.start))||!(Number(v?.end)>Number(v?.start)))continue;
    const exact=(reviews??[]).find(r=>r?.verdict==="rejected"&&typeof r.reason==="string"&&r.reason.trim()&&
      typeof v.id==="string"&&v.id===r.id&&r.source===source&&Number.isFinite(r.start)&&Number.isFinite(r.end)&&
      Math.abs(r.start-Number(v.start))<0.001&&Math.abs(r.end-Number(v.end))<0.001);
    if(exact||v.eyes?.fits===false)result.set(v,{id:String(v.id??""),source,start:Number(v.start),end:Number(v.end),basis:exact?"independent-frame-review":"recorded-visual-verdict",
      reason:exact?String(exact.reason).slice(0,240):"the recorded visual check rejected this source for its own line"});
  }
  return result;
}

/**
 * Phase 3 (16 Dec 2026): the hold events of the film as RENDERED, not as planned. The plan's curve counts every planned
 * card as a designed moment (+1.4) and every shot as a new picture, so the 16 Dec film (run 49814109695: 110 of 130 shots
 * plain text cards, 0 pictures) was predicted to keep 91 of 100 at 0:30 and its hook was scored 10/10 while the critic
 * blocked its first second. Here a shot earns what is really on screen: footage, a still with a move, a drawn graphic,
 * words over a picture, or a plain word card; a run of plain cards in a row costs viewers.
 * @param {any[]} video the renderer's timeline
 * @param {any[]} [visualReviews] exact independent negative source reviews
 * @returns {{ at: number, kind: string, weight: number }[]}
 */
export function timelineHoldEvents(video, visualReviews=[]) {
  /** @type {{ at: number, kind: string, weight: number }[]} */
  const out = [];
  const push = (/** @type {number} */ at, /** @type {string} */ kind) => {
    const weight = /** @type {Record<string, number>} */ (EVENT_WEIGHT)[kind];
    if (Number.isFinite(at) && weight) out.push({ at, kind, weight });
  };
  let run = 0;
  let previousPicture="";
  const rejected=rejectedPictures(video,visualReviews);
  for (const v of video ?? []) {
    const at = Number(v?.start);
    if (!Number.isFinite(at)) continue;
    const type = String(v.type ?? "");
    const drawn = Boolean((v.graphic && !v.graphic.alpha) || v.chart || v.counter || v.map || v.chapterTitle || v.moment);
    const picture = type !== "card" && type !== "title" && Boolean(v.url);
    if(rejected.has(v)){
      // The soundtrack/real narrative can still contribute separately.
      run=0; previousPicture=String(v.url??v.backdrop??"");
    } else if (drawn) {
      run = 0; previousPicture="";
      push(at, v.chapterTitle ? "hold-chapter" : v.map ? "map" : "designed");
    } else if (picture) {
      run = 0;
      // The canonical renderer uses type=clip for photographs too. Actual
      // Teton 727 had 197 still clips rewarded as motion. A repeated or
      // split source is not a new visual just because the shot ID changed.
      const url=String(v.url);
      const still=v.still===true||/\.(?:jpe?g|png|webp|avif|gif)(?:[?#]|$)/i.test(url);
      if(url!==previousPicture){
        push(at, "new-picture");
        push(at, !still&&FOOTAGE.has(type) ? "motion" : "still-move");
      }
      previousPicture=url;
    } else if (type === "card" && v.backdrop) {
      run = 0;
      push(at, "word-over-picture");
      previousPicture=String(v.backdrop);
    } else {
      previousPicture="";
      run += 1;
      push(at, run === 1 ? "word-card" : "repeat-card");
    }
    if (v.sound) push(at, "sound");
    for (const kind of ["flash-forward", "hold-loop", "hold-clock", "hold-fact", "hold-promise"]) if (v.boss === kind) push(at, kind);
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * The picture events the curve reads, from the plan the render will use (the same shots hold-rules.json
 * records). No second plan and no second curve: the events are the holding rules' own changes plus the
 * designed moments and sound cues the edit already has.
 * @param {any[]} shots
 * @returns {{ at: number, kind: string, weight: number }[]}
 */
export function holdEvents(shots) {
  /** @type {{ at: number, kind: string, weight: number }[]} */
  const out = [];
  const push = (/** @type {number} */ at, /** @type {string} */ kind) => {
    const weight = /** @type {Record<string, number>} */ (EVENT_WEIGHT)[kind];
    if (Number.isFinite(at) && weight) out.push({ at, kind, weight });
  };
  for (const s of shots ?? []) {
    if (!Number.isFinite(Number(s?.start))) continue;
    push(Number(s.start), "new-picture");
    if (DESIGNED_TYPES.includes(s.type)) push(Number(s.start), "designed");
    if (s.type === "map") push(Number(s.start), "map");
    if (s.sound) push(Number(s.start), "sound");
    for (const kind of ["flash-forward", "hold-loop", "hold-clock", "hold-chapter", "hold-fact", "hold-promise", "ending"]) if (s.boss === kind || (kind === "ending" && s.ending)) push(Number(s.start), kind);
  }
  return out.sort((a, b) => a.at - b.at);
}

/** @param {number} v @param {number} lo @param {number} hi */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * The base leaving between two moments of the film (seconds), at pace 1: the integral of the per-minute rate.
 * @param {number} from @param {number} to
 */
function baseLoss(from, to) {
  const d = HOLD_DECAY, a = Math.max(0, from) / 60, b = Math.max(0, to) / 60;
  return d.bodyPerMinute * (b - a) + d.openPerMinute * d.openMinutes * (Math.exp(-a / d.openMinutes) - Math.exp(-b / d.openMinutes));
}

/**
 * What a plain film (one new picture in every window, nothing else) keeps at this second, out of 100.
 * @param {number} seconds
 */
export function plainHold(seconds) {
  return 100 * Math.exp(-baseLoss(0, Math.max(0, Number(seconds) || 0)));
}

/**
 * The midpoint floor for a film of this length: the house's 50 for a short film, and for a longer one 90% of what
 * a plain film of the same length keeps at its middle (never above 50). The bar is the same edit at every length:
 * a film must hold at least nine tenths of what one plain cut in every window would hold, so a long film is not
 * failed for being long, and a slow film is failed at any length.
 * @param {number} durationSeconds
 * @returns {number}
 */
export function midpointFloor(durationSeconds) {
  const d = Number(durationSeconds) || 0;
  if (!(d > 0)) return HOLD_STANDARD.midpoint;
  return Math.min(HOLD_STANDARD.midpoint, Math.round(HOLD_DECAY.floorShareOfPlain * plainHold(d / 2)));
}

/**
 * The pace of each point of a curve (1 = a plain window, 3 or more = nothing new on screen), read back from its
 * own numbers so the verdict and the findings judge the same windows the curve drew.
 * @param {{ at: number, hold: number, delta: number }[]} points
 * @returns {number[]}
 */
function paces(points) {
  return points.map((p, i) => {
    const from = i ? points[i - 1].at : 0;
    const base = baseLoss(from, p.at);
    const before = p.hold - p.delta;
    if (!(base > 0) || !(before > 0) || !(p.hold > 0)) return p.delta < 0 ? HOLD_DECAY.emptyMax : 0;
    return -Math.log(p.hold / before) / base;
  });
}

/**
 * The predicted holding curve for the whole film, one point every 5 s: the share still watching, and what moved
 * it. Viewers leave in proportion to those still watching: fastest in the opening, then slowly; a window with a
 * cut, a designed moment, a sound hit, a chapter card or a loop marker slows the leaving, and a window with nothing
 * new on screen speeds it (more the longer the slow zone lasts), as the real curves do. HOLD_DECAY sets the rates.
 * @param {{ shots?: any[], events?: { at: number, kind: string, weight: number }[], durationSeconds: number, firstHold?: number, windowSeconds?: number }} o events: already measured (timelineHoldEvents) in place of the plan's shots
 * @returns {{ windowSeconds: number, points: { at: number, hold: number, delta: number, events: string[] }[], first30: number, midpoint: number, end: number, min: number, minimum: { at: number, hold: number } }}
 */
export function holdingCurve(o) {
  const win = Number(o.windowSeconds) || HOLD_STANDARD.windowSeconds;
  const duration = Number(o.durationSeconds) || 0;
  const events = Array.isArray(o.events) ? o.events : holdEvents(o.shots ?? []);
  const d = HOLD_DECAY;
  /** @type {{ at: number, hold: number, delta: number, events: string[] }[]} */
  const points = [];
  let hold = Number.isFinite(Number(o.firstHold)) ? clamp(Number(o.firstHold), 0, 100) : 100;
  let emptyRun = 0;
  const steps = Math.max(0, Math.ceil(duration / win));
  for (let i = 0; i < steps; i += 1) {
    const from = i * win, to = Math.min(duration, from + win);
    const here = events.filter((e) => e.at >= from && e.at < to);
    // The window's pace: something new on screen slows the leaving (more for a designed moment, a sound hit or a
    // chapter card than for a plain cut); a window with nothing new runs at 3x, and a slow zone compounds.
    let pace;
    // A window whose only events take viewers away (the same word card again) has nothing new on screen either.
    if (here.length && here.reduce((n, e) => n + e.weight, 0) > 0) {
      emptyRun = 0;
      pace = clamp(d.maxPace - d.perWeight * here.reduce((n, e) => n + e.weight, 0), d.minPace, d.maxPace);
    } else {
      emptyRun += 1;
      pace = Math.min(d.emptyMax, d.empty + emptyRun - 1);
    }
    const next = clamp(hold * Math.exp(-pace * baseLoss(from, to)), 0, 100);
    const delta = next - hold;
    hold = next;
    points.push({ at: to, hold: Math.round(hold * 10) / 10, delta: Math.round(delta * 1000) / 1000, events: here.map((e) => e.kind) });
  }
  const at = (/** @type {number} */ t) => {
    const p = points.find((x) => x.at >= t) ?? points[points.length - 1] ?? { hold: 0 };
    return p.hold;
  };
  const minimum = points.reduce((a, b) => (b.hold < a.hold ? b : a), { at: 0, hold: 100 });
  return {
    windowSeconds: win,
    points,
    first30: at(30),
    midpoint: at(duration / 2),
    end: at(Math.max(0, duration - win)),
    min: points.length ? minimum.hold : 0,
    minimum: { at: minimum.at, hold: minimum.hold },
  };
}

/**
 * The curve against the standard. A film below the first-30 s or the midpoint hold fails, with the numbers in
 * the reason (the release gate prints it in English and Bengali). The midpoint floor follows the film's length
 * (midpointFloor) unless the caller gives one; `below` names the slow windows (nothing new on screen).
 * @param {ReturnType<typeof holdingCurve>} curve
 * @param {{ first30?: number, midpoint?: number }} [standard]
 * @returns {{ ok: boolean, first30: number, midpoint: number, target: { first30: number, midpoint: number }, below: number[], reason: { code: string, params: Record<string, any> } }}
 */
export function holdingVerdict(curve, standard = {}) {
  const duration = curve.points.length ? curve.points[curve.points.length - 1].at : 0;
  const target = { first30: Number(standard.first30 ?? HOLD_STANDARD.first30), midpoint: Number(standard.midpoint ?? midpointFloor(duration)) };
  const ok = curve.first30 >= target.first30 && curve.midpoint >= target.midpoint;
  const pace = paces(curve.points);
  const below = curve.points.filter((_p, i) => pace[i] >= HOLD_DECAY.slowPace).map((p) => p.at);
  return {
    ok, first30: curve.first30, midpoint: curve.midpoint, target, below,
    reason: { code: ok ? "hold.pass" : "hold.below", params: { first30: curve.first30, first30Target: target.first30, midpoint: curve.midpoint, midpointTarget: target.midpoint } },
  };
}

/**
 * The windows that lose the most, as findings the Boss's round can act on (one curve, one decision): the slow
 * windows at the deepest point of each slow zone (the fastest pace first), mapped to the scene they fall in.
 * @param {ReturnType<typeof holdingCurve>} curve @param {{ sc: string, start: number, end: number }[]} scenes @param {number} [limit]
 */
export function holdFindings(curve, scenes, limit = 3) {
  const pace = paces(curve.points);
  const worst = curve.points.map((p, i) => ({ p, pace: pace[i] })).filter((x) => x.pace >= HOLD_DECAY.slowPace).sort((a, b) => b.pace - a.pace || a.p.delta - b.p.delta).slice(0, limit).map((x) => x.p);
  return worst.map((p) => {
    const scene = (scenes ?? []).find((s) => Number(s.start) <= p.at && Number(s.end) > p.at) ?? (scenes ?? [])[0];
    return { scene: scene?.sc ?? "", code: "holding-gap", detail: `predicted hold falls to ${p.hold} at ${Math.floor(p.at / 60)}:${String(Math.round(p.at % 60)).padStart(2, "0")} (${p.delta}); a stronger picture, a shorter cut or a sound hit here` };
  }).filter((f) => f.scene);
}

// --------------------------------------------------------------------------------- attention, every 5 seconds
// BIG-5 part 4: the top channels change something every few seconds. This measures the film in 5-second
// windows over its own timeline and returns the weak ones for the Boss round to re-plan (a stronger picture,
// an animation, a card), plus the first-30-seconds rules and the 15-second no-change rule.

/** The house's attention rules (BIG-5 part 4). Never loosened by a caller. */
export const ATTENTION = Object.freeze({
  windowSeconds: 5,
  /** No stretch this long without a change. */
  maxGapSeconds: 15,
  /** The first 30 s: a picture change every 2-3 s. */
  hookSeconds: 30,
  hookEvery: 3,
  /** The disaster named by this second, a concrete number by this one. */
  disasterBy: 10,
  numberBy: 20,
  /** A re-hook every 2-3 minutes. */
  rehookEvery: 180,
  /** A window with fewer than this many attention points is weak. */
  weakBelow: 2,
  /** The share of windows that must carry a change. */
  changeShare: 0.8,
});

/** @param {string} text */
const hasFigure = (text) => /\d/.test(String(text ?? ""));

/** Legacy compatibility constant. Unpaid loops no longer earn attention credit. */
export const LOOP_HOLD_SECONDS = 120;
/** When a loop opened: the ledger's openedAt, or an older caller's openAt/start/time. @param {any} l */
const loopOpenAt = (l) => Number(l?.openedAt ?? l?.openAt ?? l?.start ?? l?.time ?? NaN);
/** Drawn kit graphics animate on their own. */
const ANIMATED = new Set(["mechanism", "geomap", "datachart", "callout", "counter", "chapter", "kinetic", "explainScene"]);
/**
 * True when the shot moves on screen: footage, a camera move other than a hold, or a drawn animation. The plan
 * marks footage as type "clip"; the rendered timeline marks every shot "clip" and names footage in shotType.
 * @param {any} v
 */
function moves(v) {
  if (v.move && v.move.kind && v.move.kind !== "hold") return true;
  if (v.still === false) return true;
  if (FOOTAGE.has(String(v.shotType ?? "")) && v.still !== true && !/\.(?:jpe?g|png|webp|avif|gif)(?:[?#]|$)/i.test(String(v.url ?? ""))) return true;
  if (v.graphic && ANIMATED.has(String(v.graphic.template ?? ""))) return true;
  if (v.counter || v.chart || v.map) return true;
  return v.type === "clip" && !v.shotType && v.still !== true && !/\.(?:jpe?g|png|webp|avif|gif)(?:[?#]|$)/i.test(String(v.url ?? ""));
}

/**
 * The attention curve of one film, in 5-second windows.
 * Each window scores 0-5: a picture change in it, a new figure on screen, movement in the frame, a sound
 * event, and an open question the voice has raised and not yet paid.
 * @param {{ video?: any[], sfx?: any[], loops?: any[], hook?: any, disasterAt?: number | null, firstNumberAt?: number | null, targets?: any, durationSeconds?: number, visualReviews?: any[] }} o
 */
export function attentionCurve(o = {}) {
  const video = (Array.isArray(o.video) ? o.video : []).filter((v) => v && Number.isFinite(Number(v.start)));
  const sfx = Array.isArray(o.sfx) ? o.sfx : [];
  const loops = Array.isArray(o.loops) ? o.loops : [];
  const duration = Number(o.durationSeconds) || video.reduce((m, v) => Math.max(m, Number(v.end ?? v.start) || 0), 0);
  if (!(duration > 0)) return { windows: [], weak: [], score: 0, findings: [], gaps: [], curve: [] };
  // A split shot, a black frame, or an unreadable flash is not a new
  // meaningful picture. On a plan the subject is merely a search brief;
  // repeat detection is conservative, never pixel or audience evidence.
  const ordered=video.filter(v=>Number(v.start)>=0&&Number(v.start)<duration&&Number(v.end??duration)>Number(v.start)).sort((a,b)=>Number(a.start)-Number(b.start));
  const planOnly=ordered.some(v=>typeof v.move==="string"&&typeof v.subject==="string"&&!v.url);
  const visualKey=(/** @type {any} */ v)=>v.url&&!v.graphic&&!v.map&&!v.chart&&!v.counter?`source:${v.url}`:planOnly&&v.subject?`brief:${String(v.subject).trim().toLowerCase()}`:"";
  const rejected=rejectedPictures(ordered,o.visualReviews);
  const eligibleVideo=video.filter(v=>!rejected.has(v));
  const visualReview={basis:"known-rejections-only-not-complete-visual-audit",rejected:[...rejected.values()],rejectedCount:rejected.size,
    rejectedSeconds:Math.round([...rejected.values()].reduce((n,r)=>n+r.end-r.start,0)*10)/10,hold:rejected.size>0};
  let previous="",playedFrom=NaN,playedTo=NaN;
  /** @type {number[]} */
  const changes=[];
  for(const v of ordered){
    if(v.type==="black"||Number(v.end??duration)-Number(v.start)<0.5)continue;
    const k=visualKey(v);
    // Another moment of one long film is another picture (Johnstown 808 opens on three scenes of one archive film, minutes apart in it);
    // the same clip playing on, or its next second, is not. The same distance as the shot caps' (render/shot-caps.mjs `apart`).
    const from=v.sourceIn!=null&&v.still!==true?Number(v.sourceIn):NaN;
    const moment=k===previous&&Number.isFinite(from)&&Number.isFinite(playedTo)&&Math.abs(from-playedTo)>1&&Math.abs(from-playedFrom)>1;
    if(!rejected.has(v)&&(!k||k!==previous||moment))changes.push(Number(v.start));
    previous=k;
    playedFrom=from;playedTo=from+(Number(v.end)-Number(v.start))*(Number(v.speed)>0&&Number(v.speed)<1?Number(v.speed):1);
  }
  const validLoops=loops.filter(l=>{
    const at=loopOpenAt(l),until=l?.paidAt;
    return l?.paid!==false&&Number.isFinite(at)&&at>=0&&typeof until==="number"&&Number.isFinite(until)&&until>at;
  });
  // Keep unrendered movement/sound requests separate. The actual old
  // plan uses string moves and sound labels; none prove media exists.
  const plannedIntents=planOnly?{
    motionRequests:ordered.filter(v=>typeof v.move==="string"&&/push|pull|pan|drift|zoom/i.test(v.move)).length,
    designRequests:ordered.filter(v=>v.move==="graphic").length,
    soundRequests:ordered.filter(v=>typeof v.sound==="string"&&v.sound.trim()&&v.sound!=="none").length,
  }:null;
  const designed = eligibleVideo.filter((v) => v.chart || v.counter || v.kinetic || v.map || v.chapterTitle || String(v.type) === "card" || v.moment);
  // A line drawn over a picture (the shot's `title`, render-film.mjs lower-third) with a figure in it is a figure on screen.
  const figures = [...designed.filter((v) => hasFigure(v.text ?? v.counter?.text ?? v.subject)), ...eligibleVideo.filter((v) => hasFigure(v.text) || (v.type === "clip" && hasFigure(v.title)))]
    .map((v) => Number(v.start))
    .filter((n) => Number.isFinite(n));
  /** @type {{ start: number, end: number, points: number, reasons: string[], changed: boolean }[]} */
  const windows = [];
  const step = ATTENTION.windowSeconds;
  for (let start = 0; start < duration; start += step) {
    const end = Math.min(duration, start + step);
    /** @type {string[]} */
    const reasons = [];
    const changed = changes.some((c) => c >= start && c < end);
    if (changed) reasons.push("picture change");
    if (figures.some((f) => f >= start && f < end)) reasons.push("a figure");
    // Movement is what the eye sees move in the window, with or without a cut in it: footage, a camera move, a drawn
    // animation (a cut onto a frozen still is a change, not movement).
    if (eligibleVideo.some((v) => Number(v.start) < end && Number(v.end ?? v.start) > start && moves(v))) reasons.push("movement");
    // A sound EVENT is a hit; an ambience bed under the scene is not one.
    if (sfx.some((s) => s?.kind !== "bed" && Number(s.start) >= start && Number(s.start) < end)) reasons.push("a sound event");
    // The ledger writes openedAt (engine/src/open-loops.mjs); an unpaid question holds a viewer for LOOP_HOLD_SECONDS at most.
    if (validLoops.some(l=>loopOpenAt(l)<=start&&l.paidAt>=end&&l.paidAt<=duration)) reasons.push("an open question");
    windows.push({ start: Math.round(start * 10) / 10, end: Math.round(end * 10) / 10, points: reasons.length, reasons, changed });
  }
  // Gaps between changes: the film must not sit on one picture for 15 s.
  /** @type {{ from: number, to: number, seconds: number }[]} */
  const gaps = [];
  const edges = [0, ...changes, duration];
  for (let i = 1; i < edges.length; i += 1) {
    const seconds = Math.round((edges[i] - edges[i - 1]) * 10) / 10;
    if (seconds > ATTENTION.maxGapSeconds) gaps.push({ from: edges[i - 1], to: edges[i], seconds });
  }
  const hookChanges = changes.filter((c) => c < ATTENTION.hookSeconds).length;
  const hookNeeded = Math.max(1, Math.ceil(ATTENTION.hookSeconds / ATTENTION.hookEvery) - 1);
  const hookEdges=[0,...changes.filter(c=>c<ATTENTION.hookSeconds),Math.min(duration,ATTENTION.hookSeconds)];
  const maxOpeningGap=Math.max(0,...hookEdges.slice(1).map((end,i)=>end-hookEdges[i]));
  const first30 = {
    changes: hookChanges,
    needed: hookNeeded,
    ok: hookChanges >= hookNeeded && maxOpeningGap<=ATTENTION.hookEvery+0.4,
    maxGap:Math.round(maxOpeningGap*10)/10,
    // Number(null) is 0, so a film that never shows a number must not be read as showing one at second zero.
    disasterAt: o.disasterAt === null || o.disasterAt === undefined || !Number.isFinite(Number(o.disasterAt)) ? null : Number(o.disasterAt),
    firstNumberAt: o.firstNumberAt === null || o.firstNumberAt === undefined || !Number.isFinite(Number(o.firstNumberAt)) ? null : Number(o.firstNumberAt),
  };
  /** @type {any[]} */
  const findings = [];
  for(const r of visualReview.rejected)findings.push({shot:r.id||"film",code:"attention.rejectedPicture",severity:"warn",reason:`${r.start.toFixed(2)}–${r.end.toFixed(2)}s: ${r.reason}`});
  if (!first30.ok) findings.push({ shot: "film", code: "attention.hookCuts", severity: /** @type {const} */ ("warn"), reason: `${hookChanges} picture changes in the first ${ATTENTION.hookSeconds} s (the best films cut every ${ATTENTION.hookEvery} s: ${hookNeeded} needed); longest opening gap ${first30.maxGap}s` });
  if (first30.disasterAt === null) findings.push({ shot: "film", code: "attention.disaster", severity: /** @type {const} */ ("warn"), reason: `the disaster is not named in the first ${ATTENTION.disasterBy} s` });
  else if (first30.disasterAt > ATTENTION.disasterBy) findings.push({ shot: "film", code: "attention.disaster", severity: /** @type {const} */ ("warn"), reason: `the disaster is first seen at ${first30.disasterAt} s (needed by ${ATTENTION.disasterBy} s)` });
  if (first30.firstNumberAt === null || first30.firstNumberAt > ATTENTION.numberBy) findings.push({ shot: "film", code: "attention.number", severity: /** @type {const} */ ("warn"), reason: first30.firstNumberAt === null ? `no concrete number in the first ${ATTENTION.numberBy} s` : `the first number lands at ${first30.firstNumberAt} s (needed by ${ATTENTION.numberBy} s)` });
  for (const g of gaps) findings.push({ shot: "film", code: "attention.gap", severity: /** @type {const} */ ("warn"), reason: `nothing changes between ${g.from} s and ${g.to} s (${g.seconds} s; limit ${ATTENTION.maxGapSeconds} s)` });
  const weak = windows.filter((w) => w.points < ATTENTION.weakBelow || !w.changed).map((w) => ({ ...w, fix: "re-plan with a stronger picture, a mechanism animation or a designed card (the Boss round)" }));
  const changedShare = windows.length ? Math.round((windows.filter((w) => w.changed).length / windows.length) * 100) / 100 : 0;
  const score = windows.length ? Math.round((windows.reduce((n, w) => n + w.points, 0) / (windows.length * 5)) * 100) : 0;
  return {
    windowSeconds: step,
    basis:planOnly?"planned-brief-proxy":"timeline-proxy",
    plannedIntents,
    visualReview,
    windows,
    weak,
    gaps,
    first30,
    changedShare,
    score,
    curve: windows.map((w) => ({ at: w.start, points: w.points })),
    findings,
    pass: !visualReview.hold && !gaps.length && first30.ok && changedShare >= ATTENTION.changeShare,
  };
}

// --------------------------------------------------------------------------------- attention against the winners
// 18 Dec 2026: the scorecard read the plan's attention (before the retention beats, the sound hits and the loop
// ledger were applied) on a 0-100 scale no real film reaches (a window cannot hold every signal at once). Here the
// same curve is read on the film AS RENDERED, and 10/10 is what the winners' own measured numbers give on it.

/**
 * The winners' film on the attention scale, built from their measured numbers (engine/src/watch-measured.mjs:
 * shot length, first number, first stake, chapter and reveal spacing) and the house sound rule (3-10 hits a minute,
 * the middle). Two parts are house assumptions, named so they can be replaced by measurement: every winner shot
 * moves (footage, a camera move or an animation; top engineering channels hold no frozen frame), and a figure is on
 * screen once a minute after the first one.
 * @param {typeof WATCH_MEASURED} [measured]
 */
export function winnerAttention(measured = WATCH_MEASURED) {
  const s = measured?.summary ?? {};
  const duration = 600;
  const shot = Number(s.shotSeconds?.median) || 4.5;
  const hitEvery = 60 / 6.5;
  const video = [];
  for (let t = 0; t < duration; t += shot) video.push({ start: t, end: Math.min(duration, t + shot), type: "clip", shotType: "live-video", text: "" });
  const firstNumber = Number(s.firstNumberAtSec) || 12;
  for (let t = firstNumber; t < duration; t += 60) {
    const v = video.find((x) => x.start <= t && x.end > t);
    if (v) v.text = "1";
  }
  const sfx = [];
  for (let t = 2; t < duration; t += hitEvery) sfx.push({ start: t, kind: "hit" });
  const stake = Number(s.firstStakeAtSec) || 42;
  const chapter = Number(s.chapterGapSeconds) || 280;
  const reveal = Number(s.revealGapSeconds) || 380;
  const loops = [];
  for (let t = stake; t < duration; t += chapter) loops.push({ openedAt: t, paidAt: Math.min(duration,t + reveal) });
  return attentionCurve({ video, sfx, loops, durationSeconds: duration });
}

/** The share of windows carrying each signal. @param {ReturnType<typeof attentionCurve>} curve */
export function signalShares(curve) {
  const n = curve.windows.length || 1;
  const of = (/** @type {string} */ r) => Math.round((curve.windows.filter((w) => w.reasons.includes(r)).length / n) * 100) / 100;
  return { change: of("picture change"), figure: of("a figure"), movement: of("movement"), sound: of("a sound event"), question: of("an open question") };
}

/**
 * The attention of the film as rendered, against the winners: score 0-10 (the winners' level is 10), each signal's
 * share beside theirs, and the boring stretches (two or more weak windows in a row) with their times, so the editor
 * knows exactly where a viewer would leave.
 * @param {{ video?: any[], sfx?: any[], loops?: any[], questionsUnread?: boolean, durationSeconds?: number, visualReviews?: any[] }} t the rendered timeline (and the loop ledger)
 */
export function renderedAttention(t) {
  const full = attentionCurve({ video: t.video ?? [], sfx: t.sfx ?? [], loops: t.loops ?? [], durationSeconds: t.durationSeconds, visualReviews:t.visualReviews });
  // Questions nobody could read (no free brain answered) are not a zero: that part leaves both films, and the card says so.
  const unread = t.questionsUnread === true;
  const without = (/** @type {any} */ c) => {
    const windows = c.windows.map((/** @type {any} */ w) => { const reasons = w.reasons.filter((/** @type {string} */ r) => r !== "an open question"); return { ...w, reasons, points: reasons.length }; });
    return { ...c, windows, curve: windows.map((/** @type {any} */ w) => ({ at: w.start, points: w.points })), score: windows.length ? Math.round((windows.reduce((/** @type {number} */ n, /** @type {any} */ w) => n + w.points, 0) / (windows.length * 4)) * 100) : 0 };
  };
  const curve = unread ? without(full) : full;
  const win = unread ? without(winnerAttention()) : winnerAttention();
  const ours = signalShares(curve);
  const theirs = signalShares(win);
  const outOf10 = win.score > 0 ? Math.min(10, Math.round((100 * curve.score) / win.score) / 10) : 0;
  const lacking = /** @type {(keyof typeof ours)[]} */ (Object.keys(ours)).filter((k) => !(unread && k === "question") && ours[k] + 0.1 < theirs[k]).sort((a, b) => (ours[a] - theirs[a]) - (ours[b] - theirs[b]));
  /** @type {{ from: number, to: number, seconds: number }[]} */
  const boring = [];
  let run = /** @type {any[]} */ ([]);
  const flush = () => { if (run.length >= 2) boring.push({ from: run[0].start, to: run[run.length - 1].end, seconds: Math.round((run[run.length - 1].end - run[0].start) * 10) / 10 }); run = []; };
  for (const w of curve.windows) { if (w.points < ATTENTION.weakBelow) run.push(w); else flush(); }
  flush();
  boring.sort((a, b) => b.seconds - a.seconds);
  return { seen: true, ...(unread ? { unmeasured: ["open question"] } : {}), basis:"timeline-proxy", visualReview:curve.visualReview??null, pass:curve.pass??false, referenceBasis:"synthetic-house-reference-not-viewer-data", score: curve.score, winner: win.score, outOf10, signals: ours, winnerSignals: theirs, lacking, boring: boring.slice(0, 12), boringSeconds: Math.round(boring.reduce((n, b) => n + b.seconds, 0)), changedShare: curve.changedShare, gaps: curve.gaps, curve: curve.curve };
}
