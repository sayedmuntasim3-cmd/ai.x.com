/**
 * A picture of the wrong place is not this event's picture.
 *
 * Hyatt film 477c6f27: the first shot was the Hyatt Regency in COLUMBUS, Ohio (a Commons file with "Hyatt Regency",
 * "walkway" and "Columbus" in its own caption), because every word of the topic but the city matched. General rule,
 * no Hyatt patch: when a candidate's own words (title, caption, description, tags, page path) name a place from the
 * gazetteer below that is NOT a place the topic names, and the candidate does not also name one of the topic's
 * places, it is refused. A topic that names no known place gives no verdict (we cannot tell), so nothing is refused.
 * Pure. The gazetteer is data: pass `extra` places for a niche (Quran sites, other countries) without code changes.
 */

/** Cities and regions that are unambiguous as place names (a person or common word is left out on purpose). */
export const PLACES = Object.freeze([
  // US states
  "alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware", "florida", "georgia", "hawaii", "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana", "maine", "maryland", "massachusetts", "michigan", "minnesota", "mississippi", "missouri", "montana", "nebraska", "nevada", "new hampshire", "new jersey", "new mexico", "new york", "north carolina", "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina", "south dakota", "tennessee", "texas", "utah", "vermont", "virginia", "west virginia", "wisconsin", "wyoming",
  // US cities
  "atlanta", "austin", "baltimore", "boston", "buffalo", "chicago", "cincinnati", "cleveland", "columbus", "dallas", "denver", "detroit", "houston", "indianapolis", "kansas city", "las vegas", "los angeles", "memphis", "miami", "milwaukee", "minneapolis", "nashville", "new orleans", "oakland", "omaha", "orlando", "philadelphia", "phoenix", "pittsburgh", "portland", "sacramento", "st louis", "saint louis", "salt lake city", "san antonio", "san diego", "san francisco", "seattle", "tampa", "tulsa", "honolulu", "anchorage", "hartford", "tacoma", "spokane", "louisville", "cheyenne", "boise", "richmond",
  // world
  "canada", "mexico", "brazil", "argentina", "england", "scotland", "ireland", "france", "germany", "italy", "spain", "russia", "ukraine", "poland", "norway", "sweden", "finland", "netherlands", "belgium", "switzerland", "austria", "greece", "turkey", "egypt", "israel", "iran", "iraq", "india", "pakistan", "china", "japan", "korea", "vietnam", "thailand", "indonesia", "australia", "new zealand", "south africa", "nigeria", "kenya",
  "london", "paris", "berlin", "moscow", "rome", "madrid", "vienna", "toronto", "montreal", "vancouver", "sydney", "melbourne", "tokyo", "osaka", "beijing", "shanghai", "hong kong", "singapore", "dubai", "cairo", "mumbai", "delhi", "casablanca", "okinawa", "lake tahoe", "helsinki", "oslo", "stockholm", "mecca", "medina",
]);

/** City -> the state (or country) it lies in: a picture naming the state of the topic's city, or a city of the topic's state, is at the topic's place. */
export const PARENT = Object.freeze({
  atlanta: "georgia", austin: "texas", baltimore: "maryland", boston: "massachusetts", buffalo: "new york", chicago: "illinois", cincinnati: "ohio", cleveland: "ohio", columbus: "ohio", dallas: "texas", denver: "colorado", detroit: "michigan", houston: "texas", indianapolis: "indiana", "kansas city": "missouri", "las vegas": "nevada", "los angeles": "california", memphis: "tennessee", miami: "florida", milwaukee: "wisconsin", minneapolis: "minnesota", nashville: "tennessee", "new orleans": "louisiana", oakland: "california", omaha: "nebraska", orlando: "florida", philadelphia: "pennsylvania", phoenix: "arizona", pittsburgh: "pennsylvania", portland: "oregon", sacramento: "california", "st louis": "missouri", "saint louis": "missouri", "salt lake city": "utah", "san antonio": "texas", "san diego": "california", "san francisco": "california", seattle: "washington", tampa: "florida", tulsa: "oklahoma", honolulu: "hawaii", tacoma: "washington", spokane: "washington", louisville: "kentucky", richmond: "virginia", boise: "idaho", hartford: "connecticut", london: "england", toronto: "canada", montreal: "canada", vancouver: "canada", sydney: "australia", melbourne: "australia", tokyo: "japan", osaka: "japan", paris: "france", berlin: "germany", rome: "italy", madrid: "spain", moscow: "russia", mumbai: "india", delhi: "india", beijing: "china", shanghai: "china", cairo: "egypt",
});

/** @param {string} s */
const norm = (s) => ` ${String(s ?? "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim()} `;

/**
 * The gazetteer places a text names, whole words only ("kansas city" before "kansas").
 * @param {string} text @param {string[]} [extra]
 */
export function namedPlaces(text, extra = []) {
  // "Buffalo Creek" is a creek and not the city of Buffalo: a city's name that belongs to a water or a hill names no city.
  const t = norm(text).replace(/ (buffalo|columbus|cleveland|richmond|austin|phoenix|dallas|houston|portland|hartford|memphis|denver) (?=(?:creek|river|lake|dam|island|gap|hollow|fork|mountain|run|bayou) )/g, " ");
  const all = [...PLACES, ...extra.map((p) => String(p).toLowerCase())].sort((a, b) => b.length - a.length);
  /** @type {string[]} */
  const out = [];
  let rest = t;
  for (const p of all) {
    const k = ` ${p} `;
    if (rest.includes(k)) { out.push(p); rest = rest.split(k).join(" | "); }
  }
  return out;
}

/**
 * Does this candidate name another place than the topic's?
 * @param {{ title?: string, caption?: string, description?: string, tags?: string[] | string, sourcePageUrl?: string, mediaUrl?: string, url?: string, place?: string }} c
 * @param {string} topicText the topic as typed or its title and place ("Hyatt Regency walkway collapse, Kansas City, 1981")
 * @param {{ extra?: string[], place?: string[] }} [o]
 * @returns {{ wrong: boolean, other: string[], why: string }}
 */
export function wrongPlace(c, topicText, o = {}) {
  const mine = namedPlaces(`${topicText} ${(o.place ?? []).join(" ")}`, o.extra);
  if (!mine.length) return { wrong: false, other: [], why: "the topic names no known place" };
  // The places the topic TYPES after its title ("..., Surfside, Florida, 2021"): a picture that names any of them is at the
  // topic's place whatever else it names ("Surfside collapse photo from Miami-Dade" is Surfside; the gazetteer alone read it
  // as Miami, not Florida, and refused 95 of the 163 Champlain Towers pictures).
  const typed = String(topicText ?? "").split(",").slice(1).map((x) => norm(x).trim()).filter((x) => x && !/^\d{4}$/.test(x));
  let path = "";
  try { path = decodeURIComponent(new URL(String(c.sourcePageUrl ?? "")).pathname.replace(/\.(jpe?g|png|webm|ogv|mp4|webp|gif|tiff?)$/i, "")).replace(/[-_/:.]+/g, " "); } catch { path = ""; }
  const text = [c.title, c.caption, c.description, Array.isArray(c.tags) ? c.tags.join(" ") : c.tags, c.place, path].filter(Boolean).join(" ");
  const hay = norm(text);
  if (typed.some((seg) => hay.includes(` ${seg} `))) return { wrong: false, other: [], why: "names the topic's own place" };
  const theirs = namedPlaces(text, o.extra);
  if (!theirs.length) return { wrong: false, other: [], why: "names no place" };
  // A place the topic names is also covered by a longer/shorter form of it ("kansas" inside "kansas city").
  const same = (/** @type {string} */ a, /** @type {string} */ b) => a === b || a.includes(b) || b.includes(a)
    || /** @type {Record<string, string>} */ (PARENT)[a] === b || /** @type {Record<string, string>} */ (PARENT)[b] === a;
  if (theirs.some((p) => mine.some((m) => same(p, m)))) return { wrong: false, other: [], why: "names the topic's place" };
  return { wrong: true, other: theirs, why: `names ${theirs.join(", ")}, not ${mine.join(", ")}` };
}

/**
 * An official's visit to the place, by the title. True to the event and no use under a line about it: one Secretary's visit stood under
 * about 20 of the 66 shots of the Surfside film, and the judges said yes to each because its record names the collapse (run 53014901014).
 */
export const OFFICIAL_VISIT = /\b(?:secretary|president|governor|gov\.|senator|sen\.|congress(?:man|woman)|mayor|ambassador|administrator|minister|first lady)\b.{0,80}\b(?:visits?|visiting|tours?|touring|meets?|greets?|speaks?|remarks|briefing|delivers|reception)\b/i;
