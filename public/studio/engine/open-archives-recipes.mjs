/**
 * T1 (road to 8): query recipes for free archives that need no key. A recipe is data: a search URL template ({q} is the
 * query), where the result list sits (itemsPath), how to read one result (map), and the licence. One small engine runs all of
 * them, so adding a source means adding a line. Three families, all verified live on 6 Dec 2026:
 *   - Library of Congress collections (loc.gov/collections/<slug>/?fo=json)
 *   - Internet Archive collections and subjects (advancedsearch + iiif.archive.org)
 *   - Wikimedia Commons categories (deepcat: search)
 * Only public-domain / CC0 / CC BY files are returned. Pure except for the fetch the caller passes.
 */

/** @typedef {{ id: string, name: string, family: string, group?: string, when?: RegExp, url: string, itemsPath: string, topics: string[], licence: any, map: (item: any, q: string) => any }} Recipe */

const enc = encodeURIComponent;
const get = (/** @type {any} */ o, /** @type {string} */ path) => path.split(".").reduce((a, k) => (a == null ? a : a[/^\d+$/.test(k) ? Number(k) : k]), o);
const text = (/** @type {any} */ v, max = 160) => String(Array.isArray(v) ? v[0] ?? "" : v ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const https = (/** @type {string} */ u) => String(u ?? "").replace(/^http:/, "https:");

const LOC_LICENCE = { code: "no-known-restrictions", label: "No known restrictions (LoC)" };
const PD = { code: "public-domain", label: "Public domain" };

/** @param {string} slug @param {string} name */
function locRecipe(slug, name, group = "") {
  return /** @type {Recipe} */ ({
    id: `loc-${slug}`, name: `Library of Congress: ${name}`, family: "loc", ...(group ? { group } : {}),
    url: `https://www.loc.gov/collections/${slug}/?q={q}&fo=json&c=12&at=results`, itemsPath: "results", topics: ["history", "engineering"],
    licence: LOC_LICENCE,
    map(r) {
      if (r.access_restricted || !Array.isArray(r.image_url)) return null;
      const rights = [r.item?.rights_advisory, r.item?.rights_information, r.rights_information].flat().filter(Boolean).join(" ");
      if (rights && !/no known restrictions|public domain/i.test(rights)) return null;
      const sized = r.image_url.map((/** @type {string} */ u) => { const m = u.match(/#h=(\d+)&w=(\d+)/); return { url: u.replace(/#.*$/, ""), w: m ? Number(m[2]) : 0, h: m ? Number(m[1]) : 0 }; })
        .filter((/** @type {any} */ s) => /\.(jpe?g|png)$/i.test(s.url)).sort((/** @type {any} */ a, /** @type {any} */ b) => b.w * b.h - a.w * a.h);
      if (!sized[0]) return null;
      return { id: String(r.id), title: text(r.title), page: https(r.url || r.id), thumb: https((sized.find((/** @type {any} */ s) => s.w && s.w <= 700) ?? sized[0]).url), full: https(sized[0].url), width: sized[0].w || null, height: sized[0].h || null, creator: text(r.contributor) || null };
    },
  });
}

/** @param {string} id @param {string} name @param {string} filter Lucene filter added to the query */
function iaRecipe(id, name, filter) {
  return /** @type {Recipe} */ ({
    id: `ia-${id}`, name: `Internet Archive: ${name}`, family: "internet-archive",
    url: `https://archive.org/advancedsearch.php?q=({q})%20AND%20mediatype:image%20AND%20${enc(filter)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=licenseurl&rows=12&output=json`,
    itemsPath: "response.docs", topics: ["history", "science", "engineering"], licence: PD,
    map(d) {
      const lic = String(d.licenseurl ?? "");
      if (lic && !/publicdomain|licenses\/by\/|zero/i.test(lic)) return null;
      const base = `https://iiif.archive.org/iiif/${enc(d.identifier)}`;
      return { id: d.identifier, title: text(d.title) || d.identifier, page: `https://archive.org/details/${enc(d.identifier)}`, thumb: `${base}/full/!600,600/0/default.jpg`, full: `${base}/full/!1600,1600/0/default.jpg`, width: null, height: null, creator: text(d.creator) || null };
    },
  });
}

/** @param {string} id @param {string} category Commons category name (no "Category:") @param {string} [group] @param {RegExp} [when] asked only when the query matches */
function commonsRecipe(id, category, group = "", when) {
  return /** @type {Recipe} */ ({
    id: `commons-${id}`, name: `Wikimedia Commons: ${category}`, family: "commons", ...(group ? { group } : {}), ...(when ? { when } : {}),
    url: `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=search&gsrnamespace=6&gsrlimit=12&gsrsearch=${enc(`QQQQ deepcat:"${category}" filetype:bitmap`).replace("QQQQ", "{q}")}&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1920&iiextmetadatafilter=LicenseShortName|Artist`,
    itemsPath: "query.pages", topics: ["history", "engineering"], licence: PD,
    map(p) {
      const i = p.imageinfo?.[0]; if (!i) return null;
      const lic = text(i.extmetadata?.LicenseShortName?.value, 60);
      if (!/^(public domain|pd|cc0|cc[ -]by( |-)?(\d|$))/i.test(lic) || /sa|nc|nd/i.test(lic.replace(/public domain/i, ""))) return null;
      return { id: String(p.pageid), title: text(String(p.title).replace(/^File:/, "")), page: i.descriptionurl, thumb: i.thumburl, full: i.thumburl || i.url, width: i.thumbwidth ?? i.width ?? null, height: i.thumbheight ?? i.height ?? null, creator: text(i.extmetadata?.Artist?.value, 80) || null, licence: { code: /cc[ -]by/i.test(lic) ? "cc-by" : "public-domain", label: lic } };
    },
  });
}

/**
 * The US federal engineering archives (all public domain, no key), verified live on 18 Dec 2026: the Historic American
 * Engineering Record / Buildings Survey / Landscapes Survey photographs and measured drawings (Library of Congress, and the same
 * records on Commons: 11,653 files match "bridge"), the Bureau of Reclamation, the Army Corps of Engineers, the Tennessee Valley
 * Authority, USGS, the NOAA Photo Library, FEMA and the NTSB's own photographs. They run as their own provider
 * (open-archives.mjs engineeringArchivesProvider), not in the general fan-out, so a shot about a dam reaches them first.
 */
const ENGINEERING_COMMONS = [
  // Always asked: the engineering records themselves, the dams and the Corps' works.
  ["haer", "Historic American Engineering Record"], ["habs", "Historic American Buildings Survey"],
  ["usbr", "United States Bureau of Reclamation", /dam|reservoir|canal|irrigat|hoover|spillway|water|power|powerhouse|tunnel|penstock|turbine|aqueduct/i],
  ["usace", "United States Army Corps of Engineers", /dam|levee|flood|lock|canal|river|harbou?r|dredg|bridge|port|waterway|hurricane|katrina|spillway/i],
  // Asked only when the shot's own words point there (each is one more request to a shared host).
  ["hals", "Historic American Landscapes Survey", /landscape|garden|park|parkway|canal|plaza/i],
  ["tva", "Tennessee Valley Authority", /tennessee|valley|tva|dam|power|powerhouse|turbine|norris|reservoir/i],
  ["usgs", "Photographs by the United States Geological Survey", /earthquake|landslide|volcano|geolog|fault|quake|seism|erosion|subsidence/i],
  ["noaa", "Files from the NOAA Photo Library Flickr stream", /storm|hurricane|ocean|coast|tsunami|surge|sea|ship|tide|weather/i],
  ["fema", "Images from FEMA", /flood|hurricane|earthquake|disaster|damage|collapse|tornado|rescue|rubble|fire|katrina/i],
  ["ntsb", "Files from National Transportation Safety Board Photo Flickr stream", /crash|accident|derail|aircraft|plane|collapse|investigat|train|wreck|pipeline|explosion/i],
];

/** The 30 recipes (plus the engineering ones above). */
export const RECIPES = Object.freeze([
  locRecipe("historic-american-buildings-landscapes-and-engineering-records", "HABS/HAER engineering records", "engineering"),
  locRecipe("fsa-owi-black-and-white-negatives", "FSA/OWI photographs"),
  locRecipe("detroit-publishing-company", "Detroit Publishing Co."),
  locRecipe("carol-m-highsmith", "Carol M. Highsmith"),
  locRecipe("panoramic-photographs", "panoramic photographs"),
  locRecipe("bain", "Bain News Service"),
  locRecipe("prokudin-gorskii", "Prokudin-Gorskii"),
  iaRecipe("nasa", "NASA", "collection:nasa"),
  iaRecipe("flickr-commons", "Flickr Commons", "collection:flickrcommons"),
  iaRecipe("brooklyn-museum", "Brooklyn Museum", "collection:brooklynmuseum"),
  iaRecipe("disaster-subject", "disasters and accidents", "subject:(disaster OR accident OR collapse OR explosion OR flood)"),
  iaRecipe("engineering-subject", "engineering and construction", "subject:(bridge OR dam OR tunnel OR railroad OR construction OR engineering)"),
  iaRecipe("aviation-ships-subject", "aviation and ships", "subject:(aircraft OR airplane OR ship OR shipwreck OR steamboat)"),
  ...[
    ["structural-failures", "Structural failures"], ["dam-failures", "Dam failures"], ["building-collapses", "Collapsed buildings"],
    ["nuclear-accidents", "Nuclear accidents"], ["explosions", "Explosions"], ["shipwrecks", "Shipwrecks"],
    ["train-wrecks", "Train wrecks"], ["aviation-accidents", "Aviation accidents"], ["oil-spills", "Oil spills"],
    ["mining-accidents", "Mining accidents"], ["building-fires", "Building fires"], ["floods", "Floods"],
    ["bridges-construction", "Bridges under construction"], ["tunnels", "Tunnels"], ["dams", "Dams"],
  ].map(([id, c]) => commonsRecipe(id, c)),
  ...ENGINEERING_COMMONS.map((e) => commonsRecipe(/** @type {string} */ (e[0]), /** @type {string} */ (e[1]), "engineering", /** @type {RegExp | undefined} */ (e[2]))),
]);

/** The recipes of the general fan-out (every group but the engineering archives). */
export const GENERAL_RECIPES = Object.freeze(RECIPES.filter((r) => r.group !== "engineering"));
/** The federal engineering archives' own recipes. */
export const ENGINEERING_RECIPES = Object.freeze(RECIPES.filter((r) => r.group === "engineering"));

const STOP = new Set(["the", "and", "for", "with", "from", "that", "this", "into", "over", "after", "before", "of", "in", "on", "at", "to", "a", "an"]);
/** The words of a query worth matching: no numbers, no filler. @param {string} q */
export function keyTerms(q) {
  return [...new Set(String(q).toLowerCase().normalize("NFKD").replace(/[^a-z\s-]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)))];
}
/** True when the candidate's title or creator shares at least one key term (5-letter stem), so a category's random files never pass. */
function relevant(/** @type {any} */ c, /** @type {string[]} */ terms) {
  const hay = `${c.title ?? ""} ${c.creator ?? ""}`.toLowerCase();
  return terms.some((t) => hay.includes(t.slice(0, 5)));
}
/** Query ladder: the full query first, then its longest 3 and 2 key words (a recipe asked with fewer words finds more). @param {string} q */
export function recipeQueryLadder(q) {
  const t = keyTerms(q).sort((a, b) => b.length - a.length);
  const keep = (/** @type {number} */ n) => keyTerms(q).filter((w) => t.slice(0, n).includes(w)).join(" ");
  return [...new Set([q.trim(), keep(3), keep(2)].filter(Boolean))];
}

/**
 * Run one recipe. @param {Recipe} r @param {string} query @param {(url: string) => Promise<any>} fetchJson
 * @returns {Promise<any[]>} candidates {id,title,page,thumb,full,width,height,creator,licence}: relevant ones only
 */
export async function runRecipe(r, query, fetchJson) {
  const terms = keyTerms(query);
  for (const q of recipeQueryLadder(query)) {
    const data = await fetchJson(r.url.replace(/\{q\}/g, enc(q)));
    const items = get(data, r.itemsPath);
    const out = [];
    for (const it of Array.isArray(items) ? items : []) {
      const c = r.map(it, q);
      if (c && c.full && c.thumb && relevant(c, terms)) out.push({ ...c, licence: c.licence ?? r.licence, source: r.id });
    }
    if (out.length) return out;
  }
  return [];
}

/** Search every recipe at once; a source that fails counts as empty. @param {string} query @param {(url: string) => Promise<any>} fetchJson @param {Recipe[]} [recipes] @returns {Promise<{ id: string, count: number, results: any[] }[]>} */
export async function searchRecipes(query, fetchJson, recipes = /** @type {Recipe[]} */ (/** @type {unknown} */ (GENERAL_RECIPES)), parallel = Infinity) {
  /** @type {{ id: string, count: number, results: any[] }[]} */
  const out = new Array(recipes.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(parallel, recipes.length) }, async () => {
    for (let i = next++; i < recipes.length; i = next++) {
      const r = recipes[i];
      try { const results = await runRecipe(r, query, fetchJson); out[i] = { id: r.id, count: results.length, results }; } catch { out[i] = { id: r.id, count: 0, results: [] }; }
    }
  }));
  return out;
}
