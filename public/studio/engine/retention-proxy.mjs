/**
 * Retention proxy: estimates viewer retention based on scene complexity,
 * pacing, and engagement factors. Since actual YouTube retention data is
 * private, this provides a proxy score for each scene, and (BIG-8 part 3) the
 * predicted holding curve every 5 s for the whole film.
 *
 * Pure: takes scene metadata, returns retention estimates.
 */
import { DESIGNED_TYPES } from "./shot-plan.mjs";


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
 * 30 s must keep seven in ten, the middle half. Real retention later replaces them per channel (BIG-4 part 3).
 */
export const HOLD_STANDARD = Object.freeze({ first30: 70, midpoint: 50, windowSeconds: 5 });

/** The weight one picture event adds to the predicted hold in its 5 s window. */
const EVENT_WEIGHT = Object.freeze({
  "new-picture": 0.2, designed: 1.4, map: 1.0, sound: 0.8, "flash-forward": 1.5, "hold-loop": 1.5,
  "hold-clock": 1.2, "hold-chapter": 1.5, "hold-fact": 1.2, "hold-promise": 1.0, ending: 0.6,
});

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
 * The predicted holding curve for the whole film, one point every 5 s: the share still watching, and what moved
 * it. A film that opens on a promise, keeps a fact and a cut in every window, marks its loops and lands a
 * chapter card holds near 100; a long quiet stretch bleeds viewers, as the real curves do.
 * @param {{ shots: any[], durationSeconds: number, firstHold?: number, windowSeconds?: number }} o
 * @returns {{ windowSeconds: number, points: { at: number, hold: number, delta: number, events: string[] }[], first30: number, midpoint: number, end: number, min: number, minimum: { at: number, hold: number } }}
 */
export function holdingCurve(o) {
  const win = Number(o.windowSeconds) || HOLD_STANDARD.windowSeconds;
  const duration = Number(o.durationSeconds) || 0;
  const events = holdEvents(o.shots);
  /** @type {{ at: number, hold: number, delta: number, events: string[] }[]} */
  const points = [];
  let hold = Number.isFinite(Number(o.firstHold)) ? Number(o.firstHold) : 100;
  const steps = Math.max(0, Math.ceil(duration / win));
  for (let i = 0; i < steps; i += 1) {
    const from = i * win, to = Math.min(duration, from + win);
    const here = events.filter((e) => e.at >= from && e.at < to);
    // A window always bleeds a little (the viewer's own drift); a window with nothing new on screen bleeds
    // much faster, which is the "slow zone" the real curves punish.
    let delta = -2.6;
    for (const e of here) delta += e.weight;
    if (!here.length) delta -= 3.4;
    hold = clamp(hold + delta, 5, 100);
    points.push({ at: to, hold: Math.round(hold * 10) / 10, delta: Math.round(delta * 100) / 100, events: here.map((e) => e.kind) });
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
 * the reason (the release gate prints it in English and Bengali).
 * @param {ReturnType<typeof holdingCurve>} curve
 * @param {{ first30?: number, midpoint?: number }} [standard]
 * @returns {{ ok: boolean, first30: number, midpoint: number, target: { first30: number, midpoint: number }, below: number[], reason: { code: string, params: Record<string, any> } }}
 */
export function holdingVerdict(curve, standard = {}) {
  const target = { first30: Number(standard.first30 ?? HOLD_STANDARD.first30), midpoint: Number(standard.midpoint ?? HOLD_STANDARD.midpoint) };
  const ok = curve.first30 >= target.first30 && curve.midpoint >= target.midpoint;
  const below = curve.points.filter((p) => p.delta < -1).map((p) => p.at);
  return {
    ok, first30: curve.first30, midpoint: curve.midpoint, target, below,
    reason: { code: ok ? "hold.pass" : "hold.below", params: { first30: curve.first30, first30Target: target.first30, midpoint: curve.midpoint, midpointTarget: target.midpoint } },
  };
}

/**
 * The windows that lose the most, as findings the Boss's round can act on (one curve, one decision): the 12 s
 * around the worst drop, mapped to the scene it falls in.
 * @param {ReturnType<typeof holdingCurve>} curve @param {{ sc: string, start: number, end: number }[]} scenes @param {number} [limit]
 */
export function holdFindings(curve, scenes, limit = 3) {
  const worst = [...curve.points].filter((p) => p.delta < -1).sort((a, b) => a.delta - b.delta).slice(0, limit);
  return worst.map((p) => {
    const scene = (scenes ?? []).find((s) => Number(s.start) <= p.at && Number(s.end) > p.at) ?? (scenes ?? [])[0];
    return { scene: scene?.sc ?? "", code: "holding-gap", detail: `predicted hold falls to ${p.hold} at ${Math.floor(p.at / 60)}:${String(Math.round(p.at % 60)).padStart(2, "0")} (${p.delta}); a stronger picture, a shorter cut or a sound hit here` };
  }).filter((f) => f.scene);
}
