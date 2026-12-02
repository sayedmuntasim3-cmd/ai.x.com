/**
 * Voice quality scorer: measures a voice against world-class documentary
 * standards and identifies specific improvements needed. Based on analysis
 * of top documentary narrators (David Attenborough, Morgan Freeman, etc.).
 *
 * Pure: takes voice analysis metrics, returns a quality score and action items.
 */

/**
 * World-class documentary voice benchmarks.
 */
const BENCHMARKS = Object.freeze({
  snrDb: 45,          // Signal-to-noise ratio (dB) — world-class: 45+
  lufs: -14,           // Integrated loudness (LUFS) — broadcast standard
  truePeakDb: -1,      // True peak (dBTP) — broadcast standard
  lra: 6,              // Loudness range (LU) — documentary: 4-8
  sibilanceDb: -15,    // Sibilance (dB) — should be below -10
  crestDb: 12,         // Crest factor (dB) — natural voice: 10-14
  noiseFloorDb: -60,   // Noise floor (dBFS) — should be below -50
  paceWpm: 150,        // Words per minute — documentary: 140-160
  pauseMedianSeconds: 0.4, // Median pause (s) — natural: 0.3-0.5
  sustainedShare: 0.15, // Sustained notes share — should be < 0.2
});

/**
 * Score voice quality against world-class benchmarks.
 * @param {{
 *   snrDb?: number, lufs?: number, truePeakDb?: number, lra?: number,
 *   sibilanceDb?: number, crestDb?: number, noiseFloorDb?: number,
 *   paceWpm?: number, pauseMedianSeconds?: number, sustainedShare?: number,
 * }} metrics
 * @returns {{ score: number, grade: string, problems: string[], improvements: string[] }}
 */
export function scoreVoiceQuality(metrics = {}) {
  const problems = [];
  const improvements = [];
  let totalScore = 0;
  let maxScore = 0;

  // SNR
  maxScore += 15;
  const snr = metrics.snrDb ?? 0;
  if (snr >= BENCHMARKS.snrDb) totalScore += 15;
  else if (snr >= 35) { totalScore += 10; problems.push(`SNR ${snr} dB (target: ${BENCHMARKS.snrDb}+)`); improvements.push("Improve recording environment or noise reduction"); }
  else { totalScore += 5; problems.push(`SNR ${snr} dB — too low (target: ${BENCHMARKS.snrDb}+)`); improvements.push("Re-record in quieter environment or use better mic"); }

  // Loudness
  maxScore += 10;
  const lufs = metrics.lufs ?? -20;
  if (Math.abs(lufs - BENCHMARKS.lufs) <= 0.5) totalScore += 10;
  else { totalScore += 5; problems.push(`Loudness ${lufs} LUFS (target: ${BENCHMARKS.lufs})`); improvements.push("Adjust gain staging"); }

  // True peak
  maxScore += 10;
  const tp = metrics.truePeakDb ?? 0;
  if (tp <= BENCHMARKS.truePeakDb) totalScore += 10;
  else { totalScore += 3; problems.push(`True peak ${tp} dBTP (target: <= ${BENCHMARKS.truePeakDb})`); improvements.push("Apply limiter"); }

  // Loudness range
  maxScore += 10;
  const lra = metrics.lra ?? 0;
  if (lra >= 4 && lra <= 8) totalScore += 10;
  else if (lra < 4) { totalScore += 5; problems.push(`LRA ${lra} LU — too compressed (target: 4-8)`); improvements.push("Reduce compression, add dynamic variation"); }
  else { totalScore += 5; problems.push(`LRA ${lra} LU — too wide (target: 4-8)`); improvements.push("Apply gentle compression"); }

  // Sibilance
  maxScore += 10;
  const sib = metrics.sibilanceDb ?? -20;
  if (sib <= BENCHMARKS.sibilanceDb) totalScore += 10;
  else { totalScore += 4; problems.push(`Sibilance ${sib} dB (target: <= ${BENCHMARKS.sibilanceDb})`); improvements.push("Apply de-esser"); }

  // Crest factor
  maxScore += 10;
  const crest = metrics.crestDb ?? 0;
  if (crest >= 10 && crest <= 14) totalScore += 10;
  else if (crest < 10) { totalScore += 5; problems.push(`Crest ${crest} dB — over-compressed (target: 10-14)`); improvements.push("Reduce compression ratio"); }
  else { totalScore += 5; problems.push(`Crest ${crest} dB — under-compressed (target: 10-14)`); improvements.push("Apply gentle compression"); }

  // Noise floor
  maxScore += 10;
  const nf = metrics.noiseFloorDb ?? -40;
  if (nf <= BENCHMARKS.noiseFloorDb) totalScore += 10;
  else { totalScore += 4; problems.push(`Noise floor ${nf} dBFS (target: <= ${BENCHMARKS.noiseFloorDb})`); improvements.push("Improve noise reduction or recording environment"); }

  // Pace
  maxScore += 10;
  const pace = metrics.paceWpm ?? 0;
  if (pace >= 140 && pace <= 160) totalScore += 10;
  else if (pace > 0) { totalScore += 5; problems.push(`Pace ${pace} WPM (target: 140-160)`); improvements.push(pace > 160 ? "Slow down narration" : "Speed up narration"); }

  // Pause median
  maxScore += 10;
  const pause = metrics.pauseMedianSeconds ?? 0;
  if (pause >= 0.3 && pause <= 0.5) totalScore += 10;
  else if (pause > 0) { totalScore += 5; problems.push(`Pause median ${pause}s (target: 0.3-0.5)`); improvements.push(pause < 0.3 ? "Add more pauses for emphasis" : "Reduce pause length"); }

  // Sustained share
  maxScore += 5;
  const sustained = metrics.sustainedShare ?? 0;
  if (sustained <= BENCHMARKS.sustainedShare) totalScore += 5;
  else { totalScore += 2; problems.push(`Sustained notes ${Math.round(sustained * 100)}% (target: < ${Math.round(BENCHMARKS.sustainedShare * 100)}%)`); improvements.push("Add more pitch variation"); }

  const score = Math.round((totalScore / maxScore) * 100);
  const grade = score >= 90 ? "A+" : score >= 80 ? "A" : score >= 70 ? "B" : score >= 60 ? "C" : "D";

  return { score, grade, problems, improvements };
}

/**
 * Check voice consistency across a film (scene-by-scene).
 * @param {{ snrDb?: number, lufs?: number, paceWpm?: number }[]} scenes
 * @returns {{ consistent: boolean, variance: { snr: number, lufs: number, pace: number }, issues: string[] }}
 */
export function voiceConsistency(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  if (list.length < 2) return { consistent: true, variance: { snr: 0, lufs: 0, pace: 0 }, issues: [] };

  const snrs = list.map((s) => s.snrDb ?? 0);
  const lufss = list.map((s) => s.lufs ?? -14);
  const paces = list.map((s) => s.paceWpm ?? 150);

  const snrVar = Math.max(...snrs) - Math.min(...snrs);
  const lufsVar = Math.max(...lufss) - Math.min(...lufss);
  const paceVar = Math.max(...paces) - Math.min(...paces);

  const issues = [];
  if (snrVar > 5) issues.push(`SNR varies by ${snrVar} dB across scenes`);
  if (lufsVar > 2) issues.push(`Loudness varies by ${lufsVar} LUFS across scenes`);
  if (paceVar > 20) issues.push(`Pace varies by ${paceVar} WPM across scenes`);

  return {
    consistent: issues.length === 0,
    variance: { snr: snrVar, lufs: lufsVar, pace: paceVar },
    issues,
  };
}

/**
 * Identify the top 3 improvements needed to reach world-class voice.
 * @param {{ score: number, problems: string[], improvements: string[] }} quality
 * @returns {string[]}
 */
export function topImprovements(quality) {
  return quality.improvements.slice(0, 3);
}
