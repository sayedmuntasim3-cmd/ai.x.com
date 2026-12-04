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
