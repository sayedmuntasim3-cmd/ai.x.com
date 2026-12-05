/**
 * Retention proxy: estimates viewer retention based on scene complexity,
 * pacing, and engagement factors. Since actual YouTube retention data is
 * private, this provides a proxy score for each scene.
 *
 * Pure: takes scene metadata, returns retention estimates.
 */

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
