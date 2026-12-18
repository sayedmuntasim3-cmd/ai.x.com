/**
 * The open archives the studio's own providers do not cover yet: ESA/Hubble, ESA/Webb, ESO,
 * NOIRLab, NASA's visualisation studio, Cleveland, Rijksmuseum, SMK, Mia, Wellcome, Internet
 * Archive, DigitalNZ, Swedish heritage, Digital Commonwealth, iNaturalist, Flickr Creative Commons,
 * WordPress photos and Wikipedia lead images (plus Europeana, NYPL, the National Archives and
 * Unsplash once their free keys are set). One provider, one search across all of them, ranked for
 * resolution, relevance and 16:9 fit. Built from ai.x.com's src/media (open-archives-lib.mjs).
 *
 * Only CC0, public domain and CC BY results come back: the same rule the studio applies to every
 * source (share-alike, non-commercial and no-derivatives are refused).
 */
import { SOURCES, searchMedia } from "./open-archives-lib.mjs";
import { ALL_SOURCES } from "./source-registry.mjs";
import { ENGINEERING_RECIPES, GENERAL_RECIPES, searchRecipes } from "./open-archives-recipes.mjs";

/** Sources the studio already searches with its own providers (film-media.mjs). */
const COVERED = new Set(["wikimedia-commons", "nasa", "loc", "smithsonian", "met", "artic", "openverse", "pixabay"]);

/**
 * Box 7 (BIG-16 wiring): the 217-source registry decides which of the open archives are searched. A source the registry
 * knows and marks not live (sources-check.yml) is skipped; one it does not know stays (the old list is the fallback), and
 * so does the whole list if the registry would empty it. Pure.
 * @param {string[]} ids @param {{ id: string, status?: string }[]} [registry]
 */
export function registryFilter(ids, registry = ALL_SOURCES) {
  const status = new Map(registry.map((s) => [s.id, s.status]));
  const live = ids.filter((id) => !status.has(id) || status.get(id) === "live");
  return live.length ? live : ids;
}

/** What the open archives did this run: sources asked, sources that returned something. */
const tally = { searched: /** @type {Set<string>} */ (new Set()), returned: /** @type {Set<string>} */ (new Set()) };
export function archiveTally() { return { searched: tally.searched.size, returned: tally.returned.size }; }

/**
 * The film's log line for the registry sources (Box 7): "sources: N searched, M returned, K used from S sources".
 * @param {{ searched: number, returned: number }} t @param {any[]} picks the pictures the film used
 */
export function sourcesLine(t, picks) {
  const used = (picks ?? []).filter((p) => p?.archiveSource);
  return `sources: ${t.searched} searched, ${t.returned} returned, ${used.length} used from ${new Set(used.map((p) => p.archiveSource)).size} sources`;
}

/** @param {string} code @param {string} label @param {string | undefined} url */
function licenceText(code, label, url) {
  if (code === "cc0") return { license: "CC0", licenseUrl: url ?? "https://creativecommons.org/publicdomain/zero/1.0/" };
  if (code === "cc-by") return { license: label, licenseUrl: url ?? "https://creativecommons.org/licenses/by/4.0/" };
  if (code === "pdm") return { license: "Public Domain Mark", licenseUrl: url ?? "https://creativecommons.org/publicdomain/mark/1.0/" };
  if (code === "unsplash") return { license: "Unsplash License", licenseUrl: "https://unsplash.com/license" };
  // public-domain, us-government, no-known-restrictions: the archive's own statement.
  return { license: label, licenseUrl: url ?? null };
}

/** Sources whose terms forbid caching their results (NARA: "Please do not cache or store any content returned by the API"). */
export const NO_STORE_SOURCES = Object.freeze(new Set(["nara"]));

/**
 * The archive keys a run may pass to the open archives: only names the archives
 * themselves ask for (EUROPEANA_API_KEY, NARA_API_KEY, DVIDS_API_KEY, ...), never the whole environment.
 * @param {Record<string, string | undefined>} env
 * @returns {Record<string, string>}
 */
export function archiveKeys(env = {}) {
  /** @type {Record<string, string>} */
  const out = {};
  // Required keys and optional ones (FLICKR_API_KEY, DIGITALNZ_API_KEY: the live search works without them, better with them).
  for (const s of SOURCES) for (const k of [.../** @type {any} */ (s).keys ?? [], .../** @type {any} */ (s).optionalKeys ?? []]) if (typeof env[k] === "string" && env[k].trim()) out[k] = env[k].trim();
  return out;
}

/** One archive record as the studio's candidate (the licence text, the rights fields, the noStore flag). @param {any} r */
const toCandidate = (/** @type {any} */ r) => ({
        id: `open-archives:${r.id}`,
        source: "open-archives",
        archiveSource: String(/** @type {any} */ (r).source ?? ""),
        mediaType: /** @type {"image"} */ ("image"),
        title: r.title,
        previewUrl: r.thumbnailUrl,
        mediaUrl: r.fullUrl,
        sourcePageUrl: r.pageUrl,
        creator: r.creator ?? r.collection ?? r.sourceName ?? null,
        ...licenceText(r.license.code, r.license.label, r.license.url),
        durationSeconds: null,
        width: r.width ?? null,
        height: r.height ?? null,
        attributionRequired: r.license.attribution,
        restrictions: null,
        ...(NO_STORE_SOURCES.has(String(/** @type {any} */ (r).source)) ? { noStore: true } : {}),
  });

/**
 * @param {{ env?: Record<string, string | undefined>, fetch?: import("./film-media.mjs").FetchLike, perSource?: number, limit?: number, recipes?: boolean, recipeFamilies?: string[] }} [o]
 * @returns {import("./documentary-media-fetch.mjs").MediaProvider}
 */
export function openArchivesProvider(o = {}) {
  const env = o.env ?? {};
  // Commons categories are left to the Wikimedia provider (which already searches Commons) and the engineering archives: 15 of the 28 recipe
  // requests went to the one shared host that answers 429 under a burst, and a question took ~60 s on the runner (run 50336211212: 15 asked in 146 s).
  const families = new Set(o.recipeFamilies ?? ["loc", "internet-archive"]);
  return {
    id: "open-archives", layer: 1, kinds: ["image"], cacheTtlSeconds: 86_400, rate: { capacity: 30, windowSeconds: 60 },
    async search(query, kind) {
      if (kind !== "image") return [];
      const sources = registryFilter(SOURCES.map((s) => s.id).filter((id) => !COVERED.has(id)));
      const res = await searchMedia({ query, sources, rights: "attribution", minSize: 1280, orientation: "landscape", perSource: o.perSource ?? 6, limit: o.limit ?? 24, timeoutMs: 6000 }, env, { fetch: o.fetch });
      // T1: the keyless recipe sources (LoC collections, Internet Archive collections, Commons categories) join the same search.
      const doFetch = o.fetch ?? globalThis.fetch;
      const recipeHits = o.recipes === false || !doFetch ? [] : await searchRecipes(query, async (/** @type {string} */ u) => { const r = await doFetch(u, { headers: { "User-Agent": "ZuponaStudio/1.0 (documentary research)" } }); if (!r.ok) throw new Error(String(r.status)); return r.json(); }, GENERAL_RECIPES.filter((r) => families.has(r.family) && registryFilter([r.id]).length));
      for (const h of recipeHits) { tally.searched.add(h.id); if (h.count > 0) tally.returned.add(h.id); }
      const recipeResults = recipeHits.flatMap((h) => h.results).map((c) => ({ id: c.source + ":" + c.id, title: c.title, thumbnailUrl: c.thumb, fullUrl: c.full, pageUrl: c.page, creator: c.creator, collection: null, sourceName: c.source, width: c.width, height: c.height, source: c.source, license: { code: c.licence.code, label: c.licence.label, url: c.licence.url ?? null, attribution: c.licence.code === "cc-by" } }));
      for (const r of /** @type {any} */ (res).sources ?? []) { tally.searched.add(String(r.id)); if (r.count > 0) tally.returned.add(String(r.id)); }
      return [...res.results, ...recipeResults].map(toCandidate);
    },
  };
}

/**
 * The US federal engineering archives as their own provider (public domain, no key): the Historic American Engineering Record,
 * Buildings Survey and Landscapes Survey (Library of Congress and Commons), the Bureau of Reclamation, the Army Corps of
 * Engineers, the Tennessee Valley Authority, USGS, the NOAA Photo Library, FEMA and the NTSB. The records are marked
 * source "open-archives" (the rights check reads the archive's own statement) with archiveSource naming the recipe.
 * @param {{ fetch?: import("./film-media.mjs").FetchLike }} [o]
 * @returns {import("./documentary-media-fetch.mjs").MediaProvider}
 */
export function engineeringArchivesProvider(o = {}) {
  return {
    id: "engineering-archives", layer: 1, kinds: ["image"], cacheTtlSeconds: 86_400, rate: { capacity: 30, windowSeconds: 60 },
    async search(query, kind, signal) {
      if (kind !== "image") return [];
      const doFetch = o.fetch ?? globalThis.fetch;
      if (!doFetch) return [];
      const hits = await searchRecipes(query, async (/** @type {string} */ u) => { const r = await doFetch(u, { headers: { "User-Agent": "ZuponaStudio/1.0 (documentary research)" }, signal }); if (!r.ok) throw new Error(String(r.status)); return r.json(); }, /** @type {any} */ (ENGINEERING_RECIPES.filter((r) => !r.when || r.when.test(query))), 3);
      for (const h of hits) { tally.searched.add(h.id); if (h.count > 0) tally.returned.add(h.id); }
      return hits.flatMap((h) => h.results).map((c) => toCandidate({ id: c.source + ":" + c.id, title: c.title, thumbnailUrl: c.thumb, fullUrl: c.full, pageUrl: c.page, creator: c.creator, collection: null, sourceName: c.source, width: c.width, height: c.height, source: c.source, license: { code: c.licence.code, label: c.licence.label, url: c.licence.url ?? null, attribution: c.licence.code === "cc-by" } }))
        .map((c) => ({ ...c, id: c.id.replace(/^open-archives:/, "engineering-archives:") }));
    },
  };
}
