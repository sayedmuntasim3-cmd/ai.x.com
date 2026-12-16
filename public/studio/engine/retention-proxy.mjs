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
  // Seen on the rendered film (timelineHoldEvents), house rule: footage that moves holds more than a still with a move;
  // words over a picture hold a little; a plain word card holds almost nothing, and the same dark card again loses viewers.
  motion: 0.6, "still-move": 0.3, "word-over-picture": 0.5, "word-card": 0.2, "repeat-card": -3.0, // another plain card is nearly a window with nothing new to see (the slow zone, -3.4); only its words change
});

/** Footage that moves on its own (render types). */
const FOOTAGE = new Set(["clip", "live-video", "archival-video"]);

/**
 * Phase 3 (16 Dec 2026): the hold events of the film as RENDERED, not as planned. The plan's curve counts every planned
 * card as a designed moment (+1.4) and every shot as a new picture, so the 16 Dec film (run 49814109695: 110 of 130 shots
 * plain text cards, 0 pictures) was predicted to keep 91 of 100 at 0:30 and its hook was scored 10/10 while the critic
 * blocked its first second. Here a shot earns what is really on screen: footage, a still with a move, a drawn graphic,
 * words over a picture, or a plain word card; a run of plain cards in a row costs viewers.
 * @param {any[]} video the renderer's timeline
 * @returns {{ at: number, kind: string, weight: number }[]}
 */
export function timelineHoldEvents(video) {
  /** @type {{ at: number, kind: string, weight: number }[]} */
  const out = [];
  const push = (/** @type {number} */ at, /** @type {string} */ kind) => {
    const weight = /** @type {Record<string, number>} */ (EVENT_WEIGHT)[kind];
    if (Number.isFinite(at) && weight) out.push({ at, kind, weight });
  };
  let run = 0;
  for (const v of video ?? []) {
    const at = Number(v?.start);
    if (!Number.isFinite(at)) continue;
    const type = String(v.type ?? "");
    const drawn = Boolean((v.graphic && !v.graphic.alpha) || v.chart || v.counter || v.map || v.chapterTitle || v.moment);
    const picture = type !== "card" && type !== "title" && Boolean(v.url);
    if (drawn) {
      run = 0;
      push(at, v.chapterTitle ? "hold-chapter" : v.map ? "map" : "designed");
    } else if (picture) {
      run = 0;
      push(at, "new-picture");
      push(at, FOOTAGE.has(type) ? "motion" : "still-move");
    } else if (type === "card" && v.backdrop) {
      run = 0;
      push(at, "word-over-picture");
    } else {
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
 * The predicted holding curve for the whole film, one point every 5 s: the share still watching, and what moved
 * it. A film that opens on a promise, keeps a fact and a cut in every window, marks its loops and lands a
 * chapter card holds near 100; a long quiet stretch bleeds viewers, as the real curves do.
 * @param {{ shots?: any[], events?: { at: number, kind: string, weight: number }[], durationSeconds: number, firstHold?: number, windowSeconds?: number }} o events: already measured (timelineHoldEvents) in place of the plan's shots
 * @returns {{ windowSeconds: number, points: { at: number, hold: number, delta: number, events: string[] }[], first30: number, midpoint: number, end: number, min: number, minimum: { at: number, hold: number } }}
 */
export function holdingCurve(o) {
  const win = Number(o.windowSeconds) || HOLD_STANDARD.windowSeconds;
  const duration = Number(o.durationSeconds) || 0;
  const events = Array.isArray(o.events) ? o.events : holdEvents(o.shots ?? []);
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

/**
 * The attention curve of one film, in 5-second windows.
 * Each window scores 0-5: a picture change in it, a new figure on screen, movement in the frame, a sound
 * event, and an open question the voice has raised and not yet paid.
 * @param {{ video?: any[], sfx?: any[], loops?: any[], hook?: any, disasterAt?: number | null, firstNumberAt?: number | null, targets?: any, durationSeconds?: number }} o
 */
export function attentionCurve(o = {}) {
  const video = (Array.isArray(o.video) ? o.video : []).filter((v) => v && Number.isFinite(Number(v.start)));
  const sfx = Array.isArray(o.sfx) ? o.sfx : [];
  const loops = Array.isArray(o.loops) ? o.loops : [];
  const duration = Number(o.durationSeconds) || video.reduce((m, v) => Math.max(m, Number(v.end ?? v.start) || 0), 0);
  if (!(duration > 0)) return { windows: [], weak: [], score: 0, findings: [], gaps: [], curve: [] };
  const changes = video.map((v) => Number(v.start)).sort((a, b) => a - b);
  const designed = video.filter((v) => v.chart || v.counter || v.kinetic || v.map || v.chapterTitle || String(v.type) === "card" || v.moment);
  const figures = [...designed.filter((v) => hasFigure(v.text ?? v.counter?.text ?? v.subject)), ...video.filter((v) => hasFigure(v.text))]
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
    if (video.some((v) => Number(v.start) < end && Number(v.end ?? v.start) > start && (v.move || v.still === false || v.type === "clip")) && !changed) reasons.push("movement");
    if (sfx.some((s) => Number(s.start) >= start && Number(s.start) < end)) reasons.push("a sound event");
    if (loops.some((l) => Number(l.openAt ?? l.start) <= start && (l.paidAt === null || l.paidAt === undefined || Number(l.paidAt) >= end))) reasons.push("an open question");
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
  const first30 = {
    changes: hookChanges,
    needed: hookNeeded,
    ok: hookChanges >= hookNeeded,
    // Number(null) is 0, so a film that never shows a number must not be read as showing one at second zero.
    disasterAt: o.disasterAt === null || o.disasterAt === undefined || !Number.isFinite(Number(o.disasterAt)) ? null : Number(o.disasterAt),
    firstNumberAt: o.firstNumberAt === null || o.firstNumberAt === undefined || !Number.isFinite(Number(o.firstNumberAt)) ? null : Number(o.firstNumberAt),
  };
  /** @type {any[]} */
  const findings = [];
  if (!first30.ok) findings.push({ shot: "film", code: "attention.hookCuts", severity: /** @type {const} */ ("warn"), reason: `${hookChanges} picture changes in the first ${ATTENTION.hookSeconds} s (the best films cut every ${ATTENTION.hookEvery} s: ${hookNeeded} needed)` });
  if (first30.disasterAt === null) findings.push({ shot: "film", code: "attention.disaster", severity: /** @type {const} */ ("warn"), reason: `the disaster is not named in the first ${ATTENTION.disasterBy} s` });
  else if (first30.disasterAt > ATTENTION.disasterBy) findings.push({ shot: "film", code: "attention.disaster", severity: /** @type {const} */ ("warn"), reason: `the disaster is first seen at ${first30.disasterAt} s (needed by ${ATTENTION.disasterBy} s)` });
  if (first30.firstNumberAt === null || first30.firstNumberAt > ATTENTION.numberBy) findings.push({ shot: "film", code: "attention.number", severity: /** @type {const} */ ("warn"), reason: first30.firstNumberAt === null ? `no concrete number in the first ${ATTENTION.numberBy} s` : `the first number lands at ${first30.firstNumberAt} s (needed by ${ATTENTION.numberBy} s)` });
  for (const g of gaps) findings.push({ shot: "film", code: "attention.gap", severity: /** @type {const} */ ("warn"), reason: `nothing changes between ${g.from} s and ${g.to} s (${g.seconds} s; limit ${ATTENTION.maxGapSeconds} s)` });
  const weak = windows.filter((w) => w.points < ATTENTION.weakBelow || !w.changed).map((w) => ({ ...w, fix: "re-plan with a stronger picture, a mechanism animation or a designed card (the Boss round)" }));
  const changedShare = windows.length ? Math.round((windows.filter((w) => w.changed).length / windows.length) * 100) / 100 : 0;
  const score = windows.length ? Math.round((windows.reduce((n, w) => n + w.points, 0) / (windows.length * 5)) * 100) : 0;
  return {
    windowSeconds: step,
    windows,
    weak,
    gaps,
    first30,
    changedShare,
    score,
    curve: windows.map((w) => ({ at: w.start, points: w.points })),
    findings,
    pass: !gaps.length && first30.ok && changedShare >= ATTENTION.changeShare,
  };
}
