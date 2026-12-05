import registry from "../data/sources/registry.json" with { type: "json" };

export const SOURCE_REGISTRY = registry;
export const ALL_SOURCES = registry.sources ?? [];
export const SOURCE_COUNT = ALL_SOURCES.length;

/** @param {any} s */
export function isLive(s) { return s?.status === "live"; }

/** @param {any} s */
export function liveSourcesFilter(s) { return s?.status === "live"; }

export function liveSources() {
  return ALL_SOURCES.filter(liveSourcesFilter);
}

/** @param {string} kind */
export function sourcesByKind(kind) {
  return ALL_SOURCES.filter((s) => s.kind === kind);
}

/** @param {string} niche */
export function sourcesByNiche(niche) {
  return ALL_SOURCES.filter((s) => s.niche === niche || s.niche === "general");
}

/** @param {string} id */
export function sourceById(id) {
  return ALL_SOURCES.find((s) => s.id === id) ?? null;
}

/** @param {any} s */
export function needsKey(s) {
  return !!(s && s.auth && s.auth !== "none");
}

export function sourceSummary() {
  /** @type {Record<string, number>} */ const byStatus = {};
  /** @type {Record<string, number>} */ const byKind = {};
  for (const s of ALL_SOURCES) {
    byStatus[s.status] = (byStatus[s.status] ?? 0) + 1;
    byKind[s.kind] = (byKind[s.kind] ?? 0) + 1;
  }
  return { total: ALL_SOURCES.length, byStatus, byKind };
}