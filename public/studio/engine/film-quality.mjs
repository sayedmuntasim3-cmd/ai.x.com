/**
 * Film quality aggregator: combines all quality scores (voice, story, hook,
 * retention, packaging, accessibility, license) into a single 10/10 film
 * quality assessment. Identifies which dimensions are below 10 and what
 * to fix.
 *
 * Pure: takes individual quality scores, returns an aggregate assessment.
 */

/**
 * A quality dimension.
 * @typedef {{ name: string, score: number, maxScore: number, weight: number, problems: string[], improvements: string[] }} Dimension
 */

/**
 * Aggregate individual quality scores into a single film quality assessment.
 * @param {{
 *   voice?: { score: number, problems?: string[], improvements?: string[] },
 *   story?: { score: number, problems?: string[], improvements?: string[] },
 *   hook?: { score: number, problems?: string[], improvements?: string[] },
 *   retention?: { score: number, problems?: string[], improvements?: string[] },
 *   packaging?: { score: number, problems?: string[], improvements?: string[] },
 *   accessibility?: { score: number, problems?: string[], improvements?: string[] },
 *   license?: { score: number, problems?: string[], improvements?: string[] },
 *   style?: { score: number, problems?: string[], improvements?: string[] },
 * }} scores
 * @returns {{
 *   overallScore: number,
 *   grade: string,
 *   dimensions: Dimension[],
 *   blockers: string[],
 *   topImprovements: string[],
 *   readyForRelease: boolean,
 * }}
 */
export function aggregateQuality(scores = {}) {
  const weights = {
    voice: 0.20,
    story: 0.15,
    hook: 0.10,
    retention: 0.15,
    packaging: 0.10,
    accessibility: 0.10,
    license: 0.10,
    style: 0.10,
  };

  const dimensionDefs = [
    { key: "voice", name: "Voice Quality", weight: weights.voice },
    { key: "story", name: "Story Architecture", weight: weights.story },
    { key: "hook", name: "Opening Hook (3s)", weight: weights.hook },
    { key: "retention", name: "Viewer Retention", weight: weights.retention },
    { key: "packaging", name: "Packaging (Title/Thumb/Desc)", weight: weights.packaging },
    { key: "accessibility", name: "Accessibility", weight: weights.accessibility },
    { key: "license", name: "License Safety", weight: weights.license },
    { key: "style", name: "Documentary Style", weight: weights.style },
  ];

  const dimensions = dimensionDefs.map((d) => {
    const s = /** @type {any} */ (scores)[d.key] ?? { score: 0, problems: [], improvements: [] };
    return {
      name: d.name,
      score: s.score ?? 0,
      maxScore: 100,
      weight: d.weight,
      problems: s.problems ?? [],
      improvements: s.improvements ?? [],
    };
  });

  // Weighted average.
  let weightedSum = 0;
  let totalWeight = 0;
  for (const d of dimensions) {
    weightedSum += d.score * d.weight;
    totalWeight += d.weight;
  }
  const overallScore = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;

  const grade = overallScore >= 95 ? "S" : overallScore >= 90 ? "A+" : overallScore >= 80 ? "A" : overallScore >= 70 ? "B" : overallScore >= 60 ? "C" : "D";

  // Blockers: any dimension below 60.
  const blockers = dimensions.filter((d) => d.score < 60).map((d) => `${d.name}: ${d.score}/100`);

  // Top improvements: from the lowest-scoring dimensions.
  const sorted = [...dimensions].sort((a, b) => a.score - b.score);
  const topImprovements = [];
  for (const d of sorted) {
    if (topImprovements.length >= 5) break;
    for (const imp of d.improvements) {
      if (topImprovements.length >= 5) break;
      topImprovements.push(`[${d.name}] ${imp}`);
    }
  }

  const readyForRelease = blockers.length === 0 && overallScore >= 80;

  return { overallScore, grade, dimensions, blockers, topImprovements, readyForRelease };
}

/**
 * Check if a film meets the 10/10 standard.
 * @param {{ overallScore: number }} quality
 * @returns {{ is10: boolean, gap: number, message: string }}
 */
export function isWorldClass(quality) {
  const gap = 100 - quality.overallScore;
  if (gap <= 0) return { is10: true, gap: 0, message: "World-class (10/10)!" };
  if (gap <= 5) return { is10: false, gap, message: `Almost there — ${gap} points from 10/10` };
  if (gap <= 15) return { is10: false, gap, message: `${gap} points from 10/10 — fix top improvements` };
  return { is10: false, gap, message: `${gap} points from 10/10 — significant work needed` };
}
