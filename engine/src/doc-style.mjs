/**
 * Documentary style analysis: measures the techniques that make a
 * documentary world-class (Wendover-style). Checks pacing, information
 * density, visual variety, retention hooks, and more.
 *
 * Pure: takes the shot plan and voice scenes, measures each dimension,
 * and returns a score with breakdown.
 */

/**
 * Measure shots per minute (pacing).
 * @param {any[]} shots @param {number} totalSeconds
 * @returns {number}
 */
export function shotsPerMinute(shots, totalSeconds) {
  const list = Array.isArray(shots) ? shots : [];
  if (totalSeconds <= 0) return 0;
  return Math.round((list.length / totalSeconds) * 60 * 10) / 10;
}

/**
 * Measure visual variety: how many distinct shot types are used.
 * @param {any[]} shots
 * @returns {{ types: string[], count: number, ratio: number }}
 */
export function visualVariety(shots) {
  const list = Array.isArray(shots) ? shots : [];
  const types = [...new Set(list.map((s) => s.type).filter(Boolean))];
  return { types, count: types.length, ratio: list.length ? types.length / list.length : 0 };
}

/**
 * Measure information density: words per minute of narration.
 * @param {{ start: number, end: number, narration?: string, text?: string }[]} scenes
 * @returns {number}
 */
export function infoDensity(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  const totalSeconds = list.length ? list[list.length - 1].end : 0;
  if (totalSeconds <= 0) return 0;
  const words = list.reduce((n, s) => n + String(s.narration ?? s.text ?? "").split(/\s+/).filter(Boolean).length, 0);
  return Math.round((words / totalSeconds) * 60);
}

/**
 * Measure designed moment frequency: designed cards per minute.
 * @param {any[]} shots @param {number} totalSeconds
 * @returns {number}
 */
export function designedFrequency(shots, totalSeconds) {
  const list = Array.isArray(shots) ? shots : [];
  const designed = list.filter((s) => ["title", "kinetic-type", "quote", "document", "timeline", "diagram"].includes(s.type)).length;
  if (totalSeconds <= 0) return 0;
  return Math.round((designed / totalSeconds) * 60 * 10) / 10;
}

/**
 * Measure average shot duration.
 * @param {any[]} shots
 * @returns {number}
 */
export function avgShotDuration(shots) {
  const list = Array.isArray(shots) ? shots : [];
  if (!list.length) return 0;
  const total = list.reduce((n, s) => n + (s.seconds ?? (s.end - s.start)), 0);
  return Math.round((total / list.length) * 10) / 10;
}

/**
 * Full style analysis.
 * @param {{ shots?: any[], scenes?: { start: number, end: number, narration?: string, text?: string }[] }} [o]
 * @returns {{ score: number, breakdown: { pacing: number, variety: number, density: number, designedFreq: number, avgDuration: number }, problems: string[] }}
 */
export function analyzeStyle(o = {}) {
  const shots = Array.isArray(o.shots) ? o.shots : [];
  const scenes = Array.isArray(o.scenes) ? o.scenes : [];
  const totalSeconds = scenes.length ? scenes[scenes.length - 1].end : 0;
  const problems = [];

  const spm = shotsPerMinute(shots, totalSeconds);
  const vv = visualVariety(shots);
  const density = infoDensity(scenes);
  const df = designedFrequency(shots, totalSeconds);
  const asd = avgShotDuration(shots);

  // Score each dimension (0-20 each, total 100).
  // Pacing: Wendover uses ~15-25 shots/min for docs.
  const pacingScore = spm >= 12 && spm <= 30 ? 20 : spm >= 8 ? 10 : 0;
  if (pacingScore === 0) problems.push(`pacing ${spm} shots/min is outside the 12-30 range`);

  // Variety: at least 4 distinct types.
  const varietyScore = vv.count >= 4 ? 20 : vv.count >= 3 ? 10 : 0;
  if (varietyScore === 0) problems.push(`only ${vv.count} shot types, need at least 4`);

  // Density: 120-180 words/min is typical for docs.
  const densityScore = density >= 120 && density <= 180 ? 20 : density >= 90 ? 10 : 0;
  if (densityScore === 0) problems.push(`information density ${density} words/min is outside 120-180`);

  // Designed frequency: at least 1 per minute.
  const designedScore = df >= 1 ? 20 : df >= 0.5 ? 10 : 0;
  if (designedScore === 0) problems.push(`designed moments ${df}/min, need at least 1`);

  // Avg duration: 3-6s is typical.
  const durationScore = asd >= 3 && asd <= 6 ? 20 : asd >= 2 ? 10 : 0;
  if (durationScore === 0) problems.push(`avg shot duration ${asd}s is outside 3-6s`);

  const score = pacingScore + varietyScore + densityScore + designedScore + durationScore;

  return {
    score,
    breakdown: { pacing: pacingScore, variety: varietyScore, density: densityScore, designedFreq: designedScore, avgDuration: durationScore },
    problems,
  };
}
