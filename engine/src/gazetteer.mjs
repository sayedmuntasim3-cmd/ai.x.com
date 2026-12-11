// A place name to a point on the map, from free data: Open-Meteo's geocoding (GeoNames, CC BY 4.0, no key). Cached in
// engine/data/gazetteer-cache.json by the caller so a name is asked once. Never invents a point: a name nobody knows is null.

export const GEOCODER = "https://geocoding-api.open-meteo.com/v1/search";

/**
 * @param {string} name "Kansas City", "Kansas City, Missouri" or "Surfside, Florida"
 * @param {{ fetch?: typeof fetch }} [o]
 * @returns {Promise<{ label: string, lat: number, lon: number, source: string } | null>}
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
  return { label: [best.name, best.admin1].filter(Boolean).join(", "), lat: Math.round(best.latitude * 1e4) / 1e4, lon: Math.round(best.longitude * 1e4) / 1e4, source: "GeoNames via Open-Meteo geocoding (CC BY 4.0)" };
}
