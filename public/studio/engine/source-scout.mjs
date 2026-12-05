/**
 * The scout: proposes new open-licence collections (BIG-16 Part 3).
 * Pure: it turns whatever a search returns into proposal rows; it never mutates the registry.
 */

export const SCOUT_SOURCES = Object.freeze([
  { id: "wikidata", name: "Wikidata (collection + open licence)", url: "https://www.wikidata.org/" },
  { id: "openverse-providers", name: "Openverse provider list", url: "https://api.openverse.org/v1/providers/" },
  { id: "dpla-hubs", name: "DPLA hubs", url: "https://api.dp.la/v2/hubs" },
  { id: "re3data", name: "re3data", url: "https://www.re3data.org/" },
]);

/**
 * @param {any} raw @param {string} [origin]
 */
export function proposeSource(raw, origin) {
  const r = raw ?? {};
  return {
    id: String(r.id ?? r.slug ?? "").trim(),
    name: String(r.name ?? r.title ?? "").trim(),
    country: String(r.country ?? "").trim(),
    kind: String(r.kind ?? "photo").trim(),
    searchUrl: String(r.searchUrl ?? r.url ?? "").trim(),
    auth: String(r.auth ?? "none").trim() || "none",
    licence: String(r.licence ?? "per item").trim(),
    niche: String(r.niche ?? "general").trim(),
    origin: origin ?? "scout",
    status: "proposed",
  };
}

/**
 * @param {any[]} raws @param {string} [origin]
 */
export function proposeMany(raws, origin) {
  return (raws ?? []).map((r) => proposeSource(r, origin)).filter((/** @type {any} */ p) => p.id && p.name);
}

/**
 * @param {any[]} proposals
 */
export function scoutSummary(proposals) {
  const list = proposals ?? [];
  return {
    proposed: list.length,
    distinctOrigins: new Set(list.map((/** @type {any} */ p) => p.origin)).size,
  };
}