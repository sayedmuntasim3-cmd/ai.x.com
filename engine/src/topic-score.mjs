/**
 * Topic selection engine: scores a topic for documentary potential.
 * A good documentary topic has conflict, stakes, visual richness, search
 * demand, and a clear angle. This module scores each dimension.
 *
 * Pure: takes a topic and optional context, returns a score and breakdown.
 */

/** Words that signal conflict or tension. */
const CONFLICT = /\b(failed|collapse|disaster|crash|explosion|fraud|scandal|cover.?up|hidden|secret|mystery|betrayal|lie|lied|misread|wrong|broken|sank|fell|fire|flood|storm|war|battle|fight|death|killed|died|survive|survived)\b/i;

/** Words that signal high stakes. */
const STAKES = /\b(billions?|millions?|trillions?|crores?|lakhs?|thousands?|lives|deaths|dollars?|rupees?|euros?|pounds?|percent|%|years?|decades?|century|historic|first|last|never|only|worst|biggest|largest|deadliest|costliest)\b/i;

/** Words that signal visual richness. */
const VISUAL = /\b(bridge|dam|tower|building|ship|plane|rocket|submarine|rig|well|mine|tunnel|factory|city|ocean|space|launch|explosion|fire|flood|collapse|crash|wreckage|ruins|site|scene|photo|footage|video)\b/i;

/** Words that signal search demand (people look for this). */
const SEARCH = /\b(how|why|what|when|who|explained|documentary|story|true|real|actually|happened|behind|untold|inside|secret)\b/i;

/**
 * Score a topic for documentary potential.
 * @param {{ topic?: string, description?: string, existingTitles?: string[] }} [o]
 * @returns {{ score: number, breakdown: { conflict: number, stakes: number, visual: number, search: number, uniqueness: number }, problems: string[], ok: boolean }}
 */
export function scoreTopic(o = {}) {
  const topic = String(o.topic ?? "").trim();
  const desc = String(o.description ?? "").trim();
  const text = `${topic} ${desc}`.trim();
  const problems = [];

  if (!topic) {
    return { score: 0, breakdown: { conflict: 0, stakes: 0, visual: 0, search: 0, uniqueness: 0 }, problems: ["no topic"], ok: false };
  }

  // Conflict score (0-25).
  const conflictHits = (text.match(CONFLICT) ?? []).length;
  const conflict = Math.min(25, conflictHits * 8 + (conflictHits > 0 ? 5 : 0));

  // Stakes score (0-25).
  const stakesHits = (text.match(STAKES) ?? []).length;
  const stakes = Math.min(25, stakesHits * 5 + (stakesHits > 0 ? 5 : 0));

  // Visual score (0-20).
  const visualHits = (text.match(VISUAL) ?? []).length;
  const visual = Math.min(20, visualHits * 5 + (visualHits > 0 ? 5 : 0));

  // Search score (0-20).
  const searchHits = (text.match(SEARCH) ?? []).length;
  const search = Math.min(20, searchHits * 4 + (searchHits > 0 ? 4 : 0));

  // Uniqueness score (0-10): not too close to existing titles.
  let uniqueness = 10;
  const words = new Set(text.toLowerCase().split(/\W+/).filter((w) => w.length > 3));
  for (const existing of o.existingTitles ?? []) {
    const eWords = new Set(String(existing).toLowerCase().split(/\W+/).filter((w) => w.length > 3));
    const shared = [...words].filter((w) => eWords.has(w)).length;
    const jaccard = shared / Math.max(1, new Set([...words, ...eWords]).size);
    if (jaccard > 0.4) { uniqueness = Math.max(0, uniqueness - 5); }
  }

  const score = conflict + stakes + visual + search + uniqueness;

  if (score < 40) problems.push("low documentary potential (score under 40)");
  if (conflict === 0) problems.push("no conflict or tension");
  if (stakes === 0) problems.push("no stakes");
  if (visual === 0) problems.push("no visual richness");

  return {
    score,
    breakdown: { conflict, stakes, visual, search, uniqueness },
    problems,
    ok: problems.length === 0,
  };
}

/**
 * Rank a list of topics by documentary potential.
 * @param {{ topic: string, description?: string }[]} topics
 * @param {{ existingTitles?: string[] }} [ctx]
 * @returns {{ topic: string, score: number, breakdown: ReturnType<typeof scoreTopic>["breakdown"], problems: string[] }[]}
 */
export function rankTopics(topics, ctx = {}) {
  const list = Array.isArray(topics) ? topics : [];
  return list
    .map((t) => {
      const r = scoreTopic({ topic: t.topic, description: t.description, existingTitles: ctx.existingTitles });
      return { topic: t.topic, score: r.score, breakdown: r.breakdown, problems: r.problems };
    })
    .sort((a, b) => b.score - a.score);
}
