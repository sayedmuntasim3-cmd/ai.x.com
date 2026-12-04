/**
 * Media search optimizer: generates niche-specific search queries
 * for each free media source. Maximizes relevant footage retrieval
 * for the Engineering Disasters & Megaprojects niche.
 *
 * Pure: takes a topic and niche, returns optimized search queries per source.
 */

/** Niche-specific search terms for engineering disasters & megaprojects. */
const NICHE_TERMS = Object.freeze({
  "engineering-disasters-megaprojects": [
    "bridge collapse", "dam failure", "tunnel construction", "skyscraper",
    "infrastructure", "engineering failure", "megaproject", "construction",
    "collapse", "disaster", "rescue", "emergency", "structural failure",
    "earthquake damage", "flood damage", "building collapse",
  ],
});

/** Source-specific query templates. */
const SOURCE_TEMPLATES = Object.freeze({
  nasa: ["construction site", "engineering", "infrastructure", "space launch", "rocket", "satellite"],
  dvids: ["construction", "bridge", "dam", "engineering", "infrastructure", "military construction", "base construction"],
  wikimedia: ["construction", "engineering", "infrastructure", "bridge", "dam", "tunnel", "skyscraper", "collapse"],
  "internet-archive": ["construction", "engineering", "infrastructure", "industrial", "documentary"],
  loc: ["construction", "engineering", "infrastructure", "bridge", "dam", "building"],
  nasa_images: ["engineering", "construction", "space", "launch", "satellite", "rocket"],
});

/**
 * Generate optimized search queries for a given topic and source.
 * @param {string} topic
 * @param {string} sourceId
 * @param {string} [niche]
 * @returns {string[]}
 */
export function optimizeQuery(topic, sourceId, niche = "engineering-disasters-megaprojects") {
  const terms = /** @type {Record<string, string[]>} */ (NICHE_TERMS)[niche] ?? NICHE_TERMS["engineering-disasters-megaprojects"];
  const templates = /** @type {Record<string, string[]>} */ (SOURCE_TEMPLATES)[sourceId] ?? [];
  const topicWords = String(topic ?? "").toLowerCase().split(/\W+/).filter((w) => w.length > 3);

  const queries = new Set();

  // Direct topic match.
  if (topicWords.length > 0) queries.add(topicWords.slice(0, 3).join(" "));

  // Niche terms that overlap with topic.
  for (const term of terms) {
    if (topicWords.some((w) => term.includes(w) || w.includes(term.split(" ")[0]))) {
      queries.add(term);
    }
  }

  // Source-specific templates.
  for (const t of templates) {
    queries.add(t);
  }

  // Fallback: generic engineering terms.
  if (queries.size === 0) {
    queries.add("engineering construction");
    queries.add("infrastructure");
  }

  return [...queries].slice(0, 8);
}

/**
 * Score a media result's relevance to the topic.
 * @param {{ title?: string, description?: string }} result
 * @param {string} topic
 * @returns {number} 0-100
 */
export function relevanceScore(result, topic) {
  const text = `${result.title ?? ""} ${result.description ?? ""}`.toLowerCase();
  const topicWords = String(topic ?? "").toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  if (!topicWords.length) return 50;

  let hits = 0;
  for (const w of topicWords) {
    if (text.includes(w)) hits++;
  }
  const base = Math.round((hits / topicWords.length) * 60);

  // Bonus for engineering terms.
  const engTerms = ["construction", "engineering", "bridge", "dam", "tunnel", "infrastructure", "collapse", "failure"];
  const engHits = engTerms.filter((t) => text.includes(t)).length;
  const bonus = Math.min(40, engHits * 5);

  return Math.min(100, base + bonus);
}

/**
 * Rank media results by relevance.
 * @param {{ title?: string, description?: string }[]} results
 * @param {string} topic
 * @returns {{ result: any, score: number }[]}
 */
export function rankMedia(results, topic) {
  const list = Array.isArray(results) ? results : [];
  return list
    .map((r) => ({ result: r, score: relevanceScore(r, topic) }))
    .sort((a, b) => b.score - a.score);
}
