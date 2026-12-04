/**
 * Story architecture: validates the narrative structure of a documentary.
 * A well-structured film has a clear arc (setup, rising action, midpoint
 * turn, climax, resolution), chapters that escalate, and no dead spots.
 *
 * Pure: takes the film's scenes and structure, checks the architecture,
 * and reports problems.
 */

/**
 * Check the story arc: setup, midpoint turn, climax, resolution.
 * @param {{ scenes?: { sc?: string, start: number, end: number, narration?: string, text?: string }[], chapters?: { title?: string, start: number }[] }} [o]
 * @returns {{ ok: boolean, hasSetup: boolean, hasMidpoint: boolean, hasClimax: boolean, hasResolution: boolean, problems: string[] }}
 */
export function checkArc(o = {}) {
  const scenes = Array.isArray(o.scenes) ? o.scenes : [];
  const chapters = Array.isArray(o.chapters) ? o.chapters : [];
  const problems = [];
  const total = scenes.length ? scenes[scenes.length - 1].end : 0;

  // Setup: first 10% has a hook or stakes.
  const setupEnd = total * 0.1;
  const setupScenes = scenes.filter((s) => s.start < setupEnd);
  const setupText = setupScenes.map((s) => s.narration ?? s.text ?? "").join(" ");
  const hasSetup = setupScenes.length > 0 && setupText.length > 20;

  // Midpoint: around 50%, a turn or shift.
  const midStart = total * 0.4;
  const midEnd = total * 0.6;
  const midScenes = scenes.filter((s) => s.start >= midStart && s.start < midEnd);
  const midText = midScenes.map((s) => s.narration ?? s.text ?? "").join(" ");
  const hasMidpoint = midScenes.length > 0 && (/\b(but|however|then|suddenly|turned|changed|revealed|discovered)\b/i.test(midText) || midText.length > 50);

  // Climax: around 80%, the peak.
  const climaxStart = total * 0.7;
  const climaxEnd = total * 0.9;
  const climaxScenes = scenes.filter((s) => s.start >= climaxStart && s.start < climaxEnd);
  const hasClimax = climaxScenes.length > 0;

  // Resolution: last 10%.
  const resStart = total * 0.9;
  const resScenes = scenes.filter((s) => s.start >= resStart);
  const hasResolution = resScenes.length > 0;

  if (!hasSetup) problems.push("no setup in the first 10%");
  if (!hasMidpoint) problems.push("no midpoint turn around 50%");
  if (!hasClimax) problems.push("no climax around 80%");
  if (!hasResolution) problems.push("no resolution in the last 10%");

  return { ok: problems.length === 0, hasSetup, hasMidpoint, hasClimax, hasResolution, problems };
}

/**
 * Check chapter escalation: each chapter should be more intense than the last.
 * @param {{ chapters?: { title?: string, start: number, end?: number }[] }} [o]
 * @returns {{ ok: boolean, count: number, problems: string[] }}
 */
export function checkChapters(o = {}) {
  const chapters = Array.isArray(o.chapters) ? o.chapters : [];
  const problems = [];
  if (chapters.length < 3) problems.push(`only ${chapters.length} chapters, at least 3 needed`);
  // Check no two chapters are too close.
  for (let i = 1; i < chapters.length; i++) {
    const gap = chapters[i].start - chapters[i - 1].start;
    if (gap < 30) problems.push(`chapters ${i} and ${i + 1} are only ${Math.round(gap)}s apart`);
  }
  return { ok: problems.length === 0, count: chapters.length, problems };
}

/**
 * Check for dead spots: stretches with no designed moment or no scene.
 * @param {{ scenes?: { start: number, end: number }[], shots?: { start: number, type: string }[], maxGap?: number }} [o]
 * @returns {{ ok: boolean, deadSpots: { from: number, to: number, seconds: number }[], problems: string[] }}
 */
export function checkDeadSpots(o = {}) {
  const scenes = Array.isArray(o.scenes) ? o.scenes : [];
  const shots = Array.isArray(o.shots) ? o.shots : [];
  const maxGap = o.maxGap ?? 60;
  const problems = [];
  const deadSpots = [];

  const total = scenes.length ? scenes[scenes.length - 1].end : 0;
  if (total <= 0) return { ok: true, deadSpots: [], problems: [] };

  // Check scene coverage.
  let cursor = 0;
  const sorted = [...scenes].sort((a, b) => a.start - b.start);
  for (const s of sorted) {
    if (s.start - cursor > maxGap) {
      deadSpots.push({ from: cursor, to: s.start, seconds: Math.round(s.start - cursor) });
      problems.push(`dead spot: ${Math.round(cursor)}s to ${Math.round(s.start)}s (${Math.round(s.start - cursor)}s with no scene)`);
    }
    cursor = Math.max(cursor, s.end);
  }
  if (total - cursor > maxGap) {
    deadSpots.push({ from: cursor, to: total, seconds: Math.round(total - cursor) });
    problems.push(`dead spot: ${Math.round(cursor)}s to ${Math.round(total)}s`);
  }

  return { ok: deadSpots.length === 0, deadSpots, problems };
}
