// Topic packs index loader (BIG-14 Part 1). Data lives in engine/data/topic-packs/index.json;
// the engine (browser + Node) cannot import ../data, so the same data is mirrored here as a module.
// Regenerate with: node scripts/build-topic-packs-index.mjs (or sync).
import { TOPIC_PACKS_INDEX_DATA } from "./topic-packs-data.mjs";

export const TOPIC_PACKS_VERSION = 1;

/** @returns {any[]} */
export function topicPackIndex() {
  const d = TOPIC_PACKS_INDEX_DATA;
  if (Array.isArray(d)) return d;
  if (Array.isArray(d?.topics)) return d.topics;
  return [];
}

/** @param {string} slugOrName */
export function topicPackBySlug(slugOrName) {
  const key = String(slugOrName ?? "").toLowerCase().trim();
  if (!key) return null;
  for (const t of topicPackIndex()) {
    if (String(t?.slug ?? "").toLowerCase() === key) return t;
    if (String(t?.name ?? "").toLowerCase() === key) return t;
  }
  return null;
}

/** @param {string} text */
export function topicPackForQuery(text) {
  const t = String(text ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!t) return null;
  let best = null, bestScore = 0;
  for (const topic of topicPackIndex()) {
    const names = [topic?.slug, topic?.name, ...(topic?.aliases ?? [])].filter(Boolean).map((n) => String(n).toLowerCase());
    let score = 0;
    for (const name of names) {
      if (name && t.includes(name)) score = Math.max(score, name.length);
    }
    if (score > bestScore) { best = topic; bestScore = score; }
  }
  return best;
}

/** @param {number} [n] */
export function topTopicPacks(n = 10) {
  return topicPackIndex().slice().sort((a, b) => (b?.demand ?? 0) - (a?.demand ?? 0)).slice(0, Math.max(1, n));
}

/** Pure helpers for Part 4 learning: extend a pack's known-bad / known-good lists without duplicating picture memory. */
/** @param {any} pack @param {any} urls */
export function markKnownBad(pack, urls) {
  if (!pack || !Array.isArray(urls)) return pack;
  const set = new Set(pack.knownBad ?? []);
  for (const u of urls) if (u) set.add(String(u));
  return { ...pack, knownBad: [...set] };
}
/** @param {any} pack @param {any} urls */
export function markKnownGood(pack, urls) {
  if (!pack || !Array.isArray(urls)) return pack;
  const set = new Set(pack.knownGood ?? []);
  for (const u of urls) if (u) set.add(String(u));
  return { ...pack, knownGood: [...set] };
}
