/**
 * One generic harvester driven by a registry entry (BIG-16 Part 2).
 * A source is searched, normalised to the shared candidate shape, and cached.
 * Network is injected via `fetcher` so the module stays pure and testable.
 */

export const CANDIDATE_KEYS = ["id", "source", "mediaType", "title", "mediaUrl", "sourcePageUrl", "licence", "event", "place", "date", "kind"];

/** @param {any} raw @param {any} source */
export function normaliseCandidate(raw, source) {
  const r = raw ?? {};
  return {
    id: String(r.id ?? r.mediaId ?? `${source.id}:${Math.random().toString(36).slice(2)}`),
    source: source.id,
    sourceName: source.name,
    mediaType: r.mediaType ?? (source.kind === "footage" ? "video" : "image"),
    title: String(r.title ?? "").trim(),
    mediaUrl: String(r.mediaUrl ?? r.url ?? "").trim(),
    sourcePageUrl: String(r.sourcePageUrl ?? r.pageUrl ?? "").trim(),
    licence: String(r.licence ?? source.licence ?? "").trim(),
    event: String(r.event ?? r.title ?? "").trim(),
    place: String(r.place ?? "").trim(),
    date: String(r.date ?? "").trim(),
    kind: source.kind,
    country: source.country,
  };
}

/** @param {string} sourceId @param {any} query */
export function cacheKey(sourceId, query) {
  return `${sourceId}::${String(query ?? "").trim().toLowerCase()}`;
}

export class HarvestCache {
  constructor() { this.map = new Map(); }
  /** @param {any} key */
  get(key) { return this.map.get(key); }
  /** @param {any} key @param {any} value */
  set(key, value) { this.map.set(key, value); return value; }
  /** @param {any} key */
  has(key) { return this.map.has(key); }
  size() { return this.map.size; }
}

/**
 * @param {any} source @param {any} query @param {any} opts
 */
export async function harvest(source, query, opts = {}) {
  const { fetcher, cache, maxResults = 20 } = opts || {};
  if (!source) return [];
  const key = cacheKey(source.id, query);
  if (cache && cache.has(key)) return cache.get(key);
  let raw = [];
  if (typeof fetcher === "function") {
    try { raw = await fetcher(source, query); } catch (e) { raw = []; }
  }
  const items = Array.isArray(raw) ? raw : (raw?.items ?? raw?.results ?? []);
  const out = items.slice(0, maxResults).map((/** @type {any} */ r) => normaliseCandidate(r, source));
  if (cache) cache.set(key, out);
  return out;
}

/**
 * @param {any[]} sources @param {any} query @param {any} opts
 */
export async function harvestAll(sources, query, opts = {}) {
  const list = Array.isArray(sources) ? sources : [];
  const results = await Promise.all(list.map((s) => harvest(s, query, opts)));
  return results.flat();
}

/** @param {any[]} candidates */
export function harvestSummary(candidates) {
  /** @type {Record<string, number>} */ const bySource = {};
  for (const c of candidates ?? []) bySource[c.source] = (bySource[c.source] ?? 0) + 1;
  const top = Object.entries(bySource).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return {
    total: (candidates ?? []).length,
    distinctSources: Object.keys(bySource).length,
    topSources: top.map(([s, n]) => `${s}:${n}`),
  };
}