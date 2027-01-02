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
  const [city, ...rest] = String(name ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!city) return null;
  const region = rest.join(" ").toLowerCase();
  const named = await geocodeHits(city, o);
  const inRegion = region ? named.filter((h) => [h.admin1, h.admin2, h.country].some((x) => String(x ?? "").toLowerCase() === region)) : [];
  // A region that no hit matches is a wrong place ("North End, Boston" is not North End, Georgia): better no point than that one.
  if (region && !inRegion.length) return null;
  const pool = region ? inRegion : named;
  const best = [...pool].sort((a, b) => Number(b.population ?? 0) - Number(a.population ?? 0))[0];
  return best ? toPoint(best, city) : null;
}

/** Every hit the free geocoder has for one name (up to 30: a common name like Salem has its small namesakes past the first 10), with a coordinate. @param {string} name @param {{ fetch?: typeof fetch, count?: number }} [o] @returns {Promise<any[]>} */
export async function geocodeHits(name, o = {}) {
  const f = o.fetch ?? fetch;
  const res = await f(`${GEOCODER}?name=${encodeURIComponent(String(name ?? "").trim())}&count=${o.count ?? 30}&language=en&format=json`, { headers: { "user-agent": "ZuponaStudio/1.0 (documentary research; public-domain geodata)" } });
  if (!res.ok) return [];
  /** @type {any[]} */
  const hits = (await res.json())?.results ?? [];
  return hits.filter((h) => Number.isFinite(h.latitude) && Number.isFinite(h.longitude));
}

/** @param {any} best @param {string} said */
const toPoint = (best, said) => ({ label: [best.name, best.admin1].filter(Boolean).join(", "), lat: Math.round(best.latitude * 1e4) / 1e4, lon: Math.round(best.longitude * 1e4) / 1e4, source: "GeoNames via Open-Meteo geocoding (CC BY 4.0)", name: String(best.name ?? said), population: Number(best.population) || 0, feature: String(best.feature_code ?? ""), admin1: String(best.admin1 ?? "") });

/** Wikipedia's own coordinate API: the exact spot of a named structure (a dam, a bridge, a lake), which the town geocoder lacks. */
export const WIKI_COORDS = "https://en.wikipedia.org/w/api.php";
/** A name that is a structure or a water body with one spot: worth asking Wikipedia for its coordinate. Rivers and canals are lines, not spots. */
export const SPOT_WORDS = /\b(Dam|Reservoir|Lake|Falls|Bridge|Tunnel|Tower|Building|Plant|Station|Mine|Canyon|Gorge|Levee|Spillway|Stadium|Airport|Harbou?r|Port|Island|Volcano|Mountain|Mount|Peak|Glacier)$/;

/**
 * The coordinate Wikipedia gives a page whose title is exactly the name said (a redirect counts when it lands on a page that
 * keeps the said name, e.g. "Teton Dam" -> "Teton Dam"). No coordinate, no point. Coordinates are facts; the source is named.
 * @param {string} name @param {{ fetch?: typeof fetch, retryMs?: number, onMiss?: (why: string) => void }} [o]
 * @returns {Promise<{ label: string, lat: number, lon: number, source: string, name: string, population: number, feature: string, admin1: string } | null>}
 */
export async function wikiSpot(name, o = {}) {
  const f = o.fetch ?? fetch;
  const said = String(name ?? "").trim();
  if (!said) return null;
  const url = `${WIKI_COORDS}?${new URLSearchParams({ action: "query", prop: "coordinates", titles: said, redirects: "1", format: "json", formatversion: "2" })}`;
  const ask = () => f(url, { headers: { "user-agent": "ZuponaStudio/1.0 (documentary research; https://github.com/sayedmuntasim3-cmd/ai.x.com)" } });
  let res = await ask();
  // Wikipedia slows a burst of asks (429): one wait and one more ask, then no point.
  if (res.status === 429 || res.status >= 500) { await new Promise((r) => setTimeout(r, o.retryMs ?? 1500)); res = await ask(); }
  if (!res.ok) { o.onMiss?.(`HTTP ${res.status}`); return null; }
  /** @type {any} */
  const j = await res.json();
  const page = (j?.query?.pages ?? []).find((/** @type {any} */ pg) => Array.isArray(pg?.coordinates) && pg.coordinates.length);
  if (!page) return null;
  // The page must be the thing said: "Teton Dam" may land on "Teton Dam" or "Teton Dam (Idaho)", never on "Teton County".
  if (!String(page.title ?? "").toLowerCase().startsWith(said.toLowerCase())) return null;
  const c = page.coordinates[0];
  if (!Number.isFinite(c?.lat) || !Number.isFinite(c?.lon)) return null;
  return { label: said, lat: Math.round(c.lat * 1e4) / 1e4, lon: Math.round(c.lon * 1e4) / 1e4, source: "Wikipedia coordinates", name: said, population: 0, feature: "SPOT", admin1: "" };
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
  const trim = (/** @type {string} */ run) => { const words = run.split(/\s+/); while (words.length && NOT_PLACE.has(words[0])) words.shift(); return words.join(" "); };
  for (const p of namedPlaces(t)) add(p.replace(/\b\w/g, (c) => c.toUpperCase()), 2);
  // After a place word, also at the start of a sentence ("In Rexburg, logs ..."), and a list of stops ("then Sugar City, then Salem").
  for (const m of t.matchAll(/\b(?:[Ii]n|[Aa]t|[Ff]rom|[Nn]ear|[Aa]cross|[Oo]ver|to|into|through|[Tt]hen|[Bb]elow|[Aa]bove|[Bb]eyond)\s+((?:[A-Z][a-z]+)(?:\s+[A-Z][a-z]+){0,2})/g)) {
    const k = trim(m[1]);
    if (k) add(k);
  }
  // "the town of Rexburg", "the city of Idaho Falls".
  for (const m of t.matchAll(/\b(?:town|city|village|hamlet|community|settlement|county|state|province)\s+of\s+((?:[A-Z][a-z]+)(?:\s+[A-Z][a-z]+){0,2})/g)) add(m[1], 2);
  // A structure or a water body named in full anywhere: "The Teton Dam was ...", "Jackson Lake", "American Falls".
  for (const m of t.matchAll(/\b((?:[A-Z][a-z]+\s+){1,3}(?:Dam|Reservoir|Lake|Falls|Bridge|Tunnel|Canyon|Gorge|Levee|River))\b/g)) {
    const k = trim(m[1]);
    if (k.includes(" ")) add(k, 2);
  }
  for (const p of extra ?? []) add(String(p), 3);
  // "Teton" said alone is the dam or the river named in full elsewhere, not a second place: the full name keeps its count.
  for (const k of [...seen.keys()]) {
    // Only a structure word ("Teton Dam"); "Idaho Falls" and "American Falls" are towns of their own, and "Idaho" stays a region.
    const full = [...seen.keys()].filter((x) => x !== k && /^\S+\s(Dam|Reservoir|Lake|River|Bridge|Tunnel|Canyon)$/.test(x) && x.startsWith(`${k} `)).sort((a, b) => (seen.get(b) ?? 0) - (seen.get(a) ?? 0))[0];
    if (full) { seen.set(full, (seen.get(full) ?? 0) + (seen.get(k) ?? 0)); seen.delete(k); }
  }
  return [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

/** A hit big enough to be the place a documentary means: a country or first-level region, or a city of 100,000 or more. @param {any} hit */
export const mappable = (hit) => Boolean(hit) && (/^(PCL|ADM1)/.test(String(hit.feature ?? "")) || Number(hit.population ?? 0) >= 100_000);

/** Great-circle distance in km. @param {{ lat: number, lon: number }} a @param {{ lat: number, lon: number }} b */
export function km(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** How far from the film's own region a small place or a structure may lie and still be the one meant. */
export const STORY_KM = 400;

/**
 * The film's own subject as place names ("Teton Dam"): the anchor that keeps far namesakes off the map. Read from the topic as
 * typed and from the topic lock; a topic with no pack has no lock (run 51111684763: no anchor, so "Salem" was Tamil Nadu).
 * @param {(string | null | undefined)[]} typed @param {{ place?: string[], entities?: string[], placeText?: string } | null} [lock]
 * @returns {string[]}
 */
export function topicPlacesFor(typed, lock = null) {
  const text = [...typed, ...(lock?.entities ?? []), lock?.placeText].filter(Boolean).map(String).join(". ");
  return [...(lock?.place ?? []), ...placeCandidates(text).filter((n) => SPOT_WORDS.test(n))];
}

/**
 * Map points for the places a film names: each name asked once (o.cache), two names for one spot kept once, at most `max`.
 * A lookup that fails is skipped; the film never waits on it.
 *
 * The exact spot (pictures, Dec 21): the story's own region is found first, from the first-level regions the film names
 * ("Idaho", "Wyoming") and its topic (`o.topic`, e.g. "Teton Dam"). Inside that region a small town counts ("Wilford",
 * "Sugar City", both under 1,000 people) and a same-named town there beats a bigger one elsewhere (Salem, Idaho, not Salem,
 * Oregon). A structure ("Teton Dam", "Jackson Lake") gets Wikipedia's coordinate when it lies within STORY_KM of the region.
 * With no region, only a big place counts, as before.
 * @param {string[]} names @param {{ fetch?: typeof fetch, cache?: Map<string, any>, max?: number, topic?: string[], anchor?: { lat: number, lon: number } | null, region?: string, log?: (line: string) => void }} [o] anchor: the event's own spot, region: its state or province, when known
 * @returns {Promise<{ name: string, label: string, lat: number, lon: number, source: string, context?: string }[]>}
 */
export async function mapPointsFor(names, o = {}) {
  const max = o.max ?? 8;
  const cache = o.cache ?? new Map();
  const list = [...new Set([...(o.topic ?? []), ...(names ?? [])].map((n) => String(n).trim()).filter(Boolean))];
  /** @param {string} name @returns {Promise<any[]>} */
  const hitsOf = async (name) => {
    const k = `hits:${name}`;
    let hits = cache.get(k);
    if (hits === undefined) {
      try { hits = await geocodeHits(name, { fetch: o.fetch }); } catch { hits = []; }
      cache.set(k, hits);
    }
    return (hits ?? []).filter((/** @type {any} */ h) => String(h.name ?? "").toLowerCase() === name.toLowerCase());
  };
  /** @param {string} name */
  const spotOf = async (name) => {
    const k = `wiki:${name}`;
    let spot = cache.get(k);
    if (spot === undefined) {
      try { spot = SPOT_WORDS.test(name) ? await wikiSpot(name, { fetch: o.fetch, onMiss: (why) => o.log?.(`maps: no Wikipedia spot for ${name} (${why})`) }) : null; } catch (e) { o.log?.(`maps: no Wikipedia spot for ${name} (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 80)})`); spot = null; }
      cache.set(k, spot);
    }
    return spot;
  };
  // The story's region: the first-level regions named, then the topic's own spot.
  /** @type {{ lat: number, lon: number, admin1: string }[]} */
  const anchors = o.anchor && Number.isFinite(Number(o.anchor.lat)) && Number.isFinite(Number(o.anchor.lon)) ? [{ lat: Number(o.anchor.lat), lon: Number(o.anchor.lon), admin1: "" }] : [];
  for (const name of list) {
    const region = (await hitsOf(name)).find((h) => /^ADM1/.test(String(h.feature_code ?? "")));
    if (region) anchors.push({ lat: region.latitude, lon: region.longitude, admin1: String(region.name) });
  }
  for (const name of o.topic ?? []) {
    const spot = await spotOf(String(name));
    if (spot) anchors.push({ lat: spot.lat, lon: spot.lon, admin1: "" });
  }
  // The story's own state settles a name with no other anchor: "Man", West Virginia, was drawn as Man, Ivory Coast (run 53099089402).
  const regions = new Set([...anchors.map((a) => a.admin1), o.region ?? ""].map((r) => r.toLowerCase()).filter(Boolean));
  const near = (/** @type {{ lat: number, lon: number }} */ p) => anchors.some((a) => km(a, p) <= STORY_KM);
  /** @type {{ name: string, label: string, lat: number, lon: number, source: string, context?: string }[]} */
  const out = [];
  for (const name of list) {
    if (out.length >= max) break;
    // With the spot itself known, the loose words of the lock ("island", "west") are no places of their own.
    if ((o.anchor || o.region) && /^[a-z]/.test(name)) continue;
    const hits = await hitsOf(name);
    // Local: in a region the story names, or within STORY_KM of its anchors (Open-Meteo has no US states, so the topic's
    // own spot is often the only anchor: Rexburg and Wilford are 25 km from the Teton Dam).
    const local = hits.filter((h) => regions.has(String(h.admin1 ?? "").toLowerCase()) || (/^ADM1/.test(String(h.feature_code ?? "")) && regions.has(String(h.name).toLowerCase())) || (anchors.length > 0 && near({ lat: h.latitude, lon: h.longitude })));
    // Far from a story that has a region, only a country or a first-level region still counts: "Salem" in an Idaho film is
    // never Salem, Tamil Nadu (Teton run 0578 drew that).
    const big = [...hits].sort((a, b) => Number(b.population ?? 0) - Number(a.population ?? 0)).find((h) => mappable(toPoint(h, name)) && (!(anchors.length || regions.size) || /^(PCL|ADM1)/.test(String(h.feature_code ?? ""))));
    // A same-named place inside the story's region wins; then a big place anywhere; then the structure's own spot near the story.
    let point = local.length ? toPoint([...local].sort((a, b) => Number(b.population ?? 0) - Number(a.population ?? 0))[0], name) : big ? toPoint(big, name) : null;
    // A structure's own page has its exact spot; the geocoder's namesakes ("Jackson Lake Dam", 10 of them in Arkansas) do not.
    if (SPOT_WORDS.test(name) || !local.length) {
      const spot = await spotOf(name);
      if (spot && (anchors.length ? near(spot) : (o.topic ?? []).includes(name))) point = spot;
    }
    if (!point) continue;
    if (out.some((p) => Math.abs(p.lat - point.lat) < 0.05 && Math.abs(p.lon - point.lon) < 0.05)) continue;
    const context = point.admin1 && point.admin1.toLowerCase() !== name.toLowerCase() ? point.admin1 : undefined;
    out.push({ name, label: String(point.name ?? name), lat: point.lat, lon: point.lon, source: point.source, ...(context ? { context } : {}) });
  }
  return out;
}
