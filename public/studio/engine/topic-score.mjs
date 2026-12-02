import { topicLean } from "./reference-prior.mjs";

/**
 * Topic selection engine: scores a topic for documentary potential.
 * A good documentary topic has conflict, stakes, visual richness, search
 * demand, and a clear angle. This module scores each dimension.
 *
 * Pure: takes a topic (string or candidate object) and optional context,
 * returns a score and breakdown.
 */

/** Words that signal conflict or tension. */
const CONFLICT = /\b(failed|collapse|disaster|crash|explosion|fraud|scandal|cover.?up|hidden|secret|mystery|betrayal|lie|lied|misread|wrong|broken|sank|fell|fire|flood|storm|war|battle|fight|death|killed|died|survive|survived)\b/i;

/** Words that signal high stakes. */
const STAKES = /\b(billions?|millions?|trillions?|crores?|lakhs?|thousands?|lives|deaths|dollars?|rupees?|euros?|pounds?|percent|%|years?|decades?|century|historic|first|last|never|only|worst|biggest|largest|deadliest|costliest)\b/i;

/** Words that signal visual richness. */
const VISUAL = /\b(bridge|dam|tower|building|ship|plane|rocket|submarine|rig|well|mine|tunnel|factory|city|ocean|space|launch|explosion|fire|flood|collapse|crash|wreckage|ruins|site|scene|photo|footage|video)\b/i;

/** Words that signal search demand (people look for this). */
const SEARCH = /\b(how|why|what|when|who|explained|documentary|story|true|real|actually|happened|behind|untold|inside|secret)\b/i;

/** @param {any} input */
function extractTopic(input) {
  if (typeof input === "string") return input;
  if (input && typeof input === "object") {
    return input.topic ?? input.title ?? "";
  }
  return "";
}

/**
 * Score a topic for documentary potential.
 * @param {any} topicOrCandidate
 * @param {{ prior?: any, existingTitles?: string[], description?: string }} [ctx]
 * @returns {any}
 */
export function scoreTopic(topicOrCandidate, ctx = {}) {
  const topic = extractTopic(topicOrCandidate);
  const desc = (topicOrCandidate && typeof topicOrCandidate === "object" ? topicOrCandidate.description : ctx.description) ?? "";
  const existingTitles = (topicOrCandidate && typeof topicOrCandidate === "object" ? topicOrCandidate.existingTitles : ctx.existingTitles) ?? ctx.existingTitles ?? [];
  const prior = ctx.prior ?? (topicOrCandidate && typeof topicOrCandidate === "object" ? topicOrCandidate.prior : undefined);
  const text = `${topic} ${desc}`.trim();
  const problems = [];

  if (!topic) {
    const result = { score: 0, breakdown: { conflict: 0, stakes: 0, visual: 0, search: 0, uniqueness: 0 }, problems: ["no topic"], ok: false, total: 0 };
    return result;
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
  for (const existing of existingTitles) {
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

  // Prior lean (nudge from reference data).
  let priorLean = undefined;
  if (prior) {
    priorLean = topicLean(prior, { title: topic, tags: (topicOrCandidate && typeof topicOrCandidate === "object" ? topicOrCandidate.tags : []) ?? [] });
  }

  const points = priorLean ? priorLean.points : 0;
  const total = Math.round((score + points) * 10) / 10;

  const result = /** @type {any} */ ({
    score,
    breakdown: { conflict, stakes, visual, search, uniqueness },
    problems,
    ok: problems.length === 0,
    total,
    priorLean,
  });
  return result;
}

/**
 * Rank a list of topics by documentary potential.
 * @param {any[]} topics
 * @param {{ existingTitles?: string[], prior?: any }} [ctx]
 * @returns {any[]}
 */
export function rankTopics(topics, ctx = {}) {
  const list = Array.isArray(topics) ? topics : [];
  return list
    .map((t) => {
      const r = scoreTopic(t, ctx);
      return { topic: typeof t === "string" ? t : t.topic ?? t.title, score: r.score, breakdown: r.breakdown, problems: r.problems, total: r.total, priorLean: r.priorLean };
    })
    .sort((a, b) => b.score - a.score);
}
