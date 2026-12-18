import { namedPlaces } from "./place-guard.mjs";
// A place name to a point on the map, from free data: Open-Meteo's geocoding (GeoNames, CC BY 4.0, no key). Cached in
// engine/data/gazetteer-cache.json by the caller so a name is asked once. Never invents a point: a name nobody knows is null.

export const GEOCODER = "https://geocoding-api.open-meteo.com/v1/search";

/**
 * @param {string} name "Kansas City", "Kansas City, Missouri" or "Surfside, Florida"
 * @param {{ fetch?: typeof fetch }} [o]
 * @returns {Promise<{ label: string, lat: number, lon: number, source: string, name?: string, population?: number, feature?: string } | null>}
 */
export async function geocode(name, o = {}) {
  const f = o.fetch ?? fetch;
  const [city, ...rest] = String(name ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!city) return null;
  const region = rest.join(" ").toLowerCase();
  const res = await f(`${GEOCODER}?name=${encodeURIComponent(city)}&count=10&language=en&format=json`, { headers: { "user-agent": "ZuponaStudio/1.0 (documentary research; public-domain geodata)" } });
  if (!res.ok) return null;
  /** @type {any[]} */
  const hits = (await res.json())?.results ?? [];
  const named = hits.filter((h) => Number.isFinite(h.latitude) && Number.isFinite(h.longitude));
  const inRegion = region ? named.filter((h) => [h.admin1, h.admin2, h.country].some((x) => String(x ?? "").toLowerCase() === region)) : [];
  // A region that no hit matches is a wrong place ("North End, Boston" is not North End, Georgia): better no point than that one.
  if (region && !inRegion.length) return null;
  const pool = region ? inRegion : named;
  const best = [...pool].sort((a, b) => Number(b.population ?? 0) - Number(a.population ?? 0))[0];
  if (!best) return null;
  return { label: [best.name, best.admin1].filter(Boolean).join(", "), lat: Math.round(best.latitude * 1e4) / 1e4, lon: Math.round(best.longitude * 1e4) / 1e4, source: "GeoNames via Open-Meteo geocoding (CC BY 4.0)", name: String(best.name ?? city), population: Number(best.population) || 0, feature: String(best.feature_code ?? "") };
}

/** Words that start a capital-letter run but never name a place. */
const NOT_PLACE = new Set(["The", "This", "That", "These", "Those", "It", "Its", "In", "At", "From", "To", "Near", "Across", "Over", "A", "An", "And", "But", "Then", "When", "Where", "While", "After", "Before", "During", "Today", "Imagine", "Look", "Engineers", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);

/**
 * The places a narration names, for maps: the unambiguous gazetteer names (engine/src/place-guard.mjs), plus a capitalised
 * name right after "in", "at", "from", "near", "across", "over" or "to" ("in Jeddah", "across Saudi Arabia"), plus the
 * topic lock's own places. Pure; nothing is looked up. Most-said first.
 * @param {string} text @param {string[]} [extra]
 * @returns {string[]}
 */
export function placeCandidates(text, extra = []) {
  const t = String(text ?? "");
  /** @type {Map<string, number>} */
  const seen = new Map();
  const add = (/** @type {string} */ n, w = 1) => { const k = n.replace(/\s+/g, " ").trim(); if (k.length >= 3) seen.set(k, (seen.get(k) ?? 0) + w); };
  for (const p of namedPlaces(t)) add(p.replace(/\b\w/g, (c) => c.toUpperCase()), 2);
  for (const m of t.matchAll(/\b(?:in|at|from|near|across|over|to)\s+((?:[A-Z][a-z]+)(?:\s+[A-Z][a-z]+){0,2})/g)) {
    const words = m[1].split(/\s+/);
    while (words.length && NOT_PLACE.has(words[0])) words.shift();
    if (words.length) add(words.join(" "));
  }
  for (const p of extra ?? []) add(String(p), 3);
  return [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

/** A hit big enough to be the place a documentary means: a country or first-level region, or a city of 100,000 or more. @param {any} hit */
export const mappable = (hit) => Boolean(hit) && (/^(PCL|ADM1)/.test(String(hit.feature ?? "")) || Number(hit.population ?? 0) >= 100_000);

/**
 * Map points for the places a film names: each name asked once (o.cache), only a mappable hit kept, two names for one spot
 * kept once, at most `max`. A lookup that fails is skipped; the film never waits on it.
 * @param {string[]} names @param {{ fetch?: typeof fetch, cache?: Map<string, any>, max?: number }} [o]
 * @returns {Promise<{ name: string, label: string, lat: number, lon: number, source: string }[]>}
 */
export async function mapPointsFor(names, o = {}) {
  const max = o.max ?? 8;
  /** @type {{ name: string, label: string, lat: number, lon: number, source: string }[]} */
  const out = [];
  for (const name of names ?? []) {
    if (out.length >= max) break;
    let hit = o.cache?.get(name);
    if (hit === undefined) {
      try { hit = await geocode(name, { fetch: o.fetch }); } catch { hit = null; }
      o.cache?.set(name, hit);
    }
    if (!mappable(hit)) continue;
    // The place found must be the place said: "American" is not Americana, Brazil (film 2dfa4afb, Dec 18).
    if (String(hit.name ?? "").toLowerCase() !== String(name).toLowerCase()) continue;
    if (out.some((p) => Math.abs(p.lat - hit.lat) < 0.05 && Math.abs(p.lon - hit.lon) < 0.05)) continue;
    out.push({ name, label: String(hit.name ?? name), lat: hit.lat, lon: hit.lon, source: hit.source });
  }
  return out;
}
