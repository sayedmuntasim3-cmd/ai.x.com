/**
 * The topic gate (A1, 7 Dec 2026): every picture must be ABOUT the film, not only free, big and sharp.
 *
 * The Hyatt film (run 47730197818) showed that the name gate (`aboutNames`) runs only for shots that name something;
 * the other ~90% of shots took whatever the keyword search returned: another Hyatt in Columbus, a Finnish police HQ
 * ("NBI"), a library-table drawing, a costume party, a Zoom room. This gate is pure text on the candidate's own record
 * (title, caption, tags, categories) and runs for every shot. It is niche-agnostic: topic and sentence are data.
 *
 *   "" = may be chosen; otherwise the reason (off-topic | another place | generic stock).
 */

import { namedPlaces } from "./place-guard.mjs";

/** Words that name nothing: never evidence that a picture belongs to the film. */
const STOP = new Set(("the a an and or of in on at to for from with by as is was were be been are it its this that these those their his her they them he she we you i " +
  "not no yes but if then than so such into over under about after before during while when where which who whom what how why also very just only more most some any all each every " +
  "jpg jpeg png gif webm mp4 mov file image photo picture video clip stock footage large small hd 4k 1080p original default thumb thumbnail " +
  "city state county street road building hotel new old part one two three first second third fourth fifth floor man men woman people person time year years day days " +
  "moving archive archival record page shot scene card diagram people said say says made make now here there").split(" "));

/** Stock subjects that are never the film's subject unless the sentence, a query or the topic names them. */
const GENERIC = /\b(chairs?|furniture|tables?|sofa|couch|desks?|party|parties|costumes?|halloween|carnival|masquerade|crowds?|audience|conference|meeting|meetings|zoom|video ?call|webinar|speech|lecture|podium|office workers?|businessmen|businesswomen|handshake|laptop|smartphone|selfie|portrait|wedding|christmas|birthday|flowers?|sunsets?|sunrises?|beach|forest|waterfall|flood(?:s|ed|ing)?|sinkholes?|earthquakes?|tornado(?:es)?|hurricane|volcano|wildfire|snow|drawings? of (?:a )?(?:table|chair|house)|library table|sketch)\b/i;

/** Places a picture's own record may name. A place the film never mentions makes the picture another place's picture. */
const PLACES = ("columbus,cleveland,cincinnati,toledo,dayton,akron,chicago,detroit,boston,new york,brooklyn,manhattan,philadelphia,pittsburgh,baltimore,washington,atlanta,miami,orlando,tampa,houston,dallas,austin,san antonio,denver,phoenix,las vegas,los angeles,san francisco,san diego,seattle,portland,minneapolis,milwaukee,st louis,saint louis,new orleans,nashville,memphis,louisville,charlotte,raleigh,omaha,tulsa,oklahoma city,salt lake city,honolulu,anchorage,toronto,montreal,vancouver,london,paris,berlin,madrid,rome,vienna,amsterdam,brussels,helsinki,vantaa,stockholm,oslo,copenhagen,moscow,istanbul,athens,lisbon,dublin,zurich,geneva,tokyo,osaka,beijing,shanghai,hong kong,singapore,seoul,bangkok,manila,jakarta,delhi,mumbai,dhaka,karachi,dubai,cairo,lagos,nairobi,johannesburg,sydney,melbourne,auckland,mexico city,sao paulo,rio de janeiro,buenos aires,bogota,lima,santiago,havana,finland,sweden,norway,denmark,germany,france,italy,spain,portugal,england,scotland,ireland,netherlands,belgium,switzerland,austria,poland,russia,ukraine,turkey,greece,china,japan,korea,india,pakistan,bangladesh,indonesia,philippines,vietnam,thailand,australia,canada,mexico,brazil,argentina,chile,peru,egypt,nigeria,kenya,south africa,okinawa,lake tahoe,casablanca,ohio,texas,florida,california,michigan,illinois,georgia,virginia,maryland,pennsylvania,massachusetts,new jersey,new hampshire").split(",");

/** Words that make a topic one event (a collapse, a flood): its pictures belong to one place. */
const EVENT = /\b(collapse[sd]?|disaster|catastrophe|failure|failed|flood(?:s|ed|ing)?|explosion|exploded|blast|fire|fires|sinking|sank|sunk|crash(?:ed)?|derail(?:ment|ed)|meltdown|breach(?:ed)?|accident|tragedy|blackout|leak|spill|fall)\b/i;
/** A named structure ("Golden Gate Bridge", "Hoover Dam", "Hyatt Regency"): one real thing in one place. */
const NAMED_STRUCTURE = /\b[A-Z][\p{L}'’.-]+(?:\s+[A-Z][\p{L}'’.-]+)*\s+(Dam|Bridge|Tower|Towers|Tunnel|Canal|Hotel|Building|Station|Plant|Reactor|Stadium|Mine|Levee|Skyway|Walkway|Regency|Center|Centre|Arena|Pipeline|Aqueduct|Highway|Freeway|Railway|Railroad|Port|Harbor|Harbour|Airport|Mall|Square|Hall)\b/u;
/**
 * Is this topic bound to one place (an event, a named structure, a typed place or year)? Test film 13 (Fresnel lens and the
 * lighthouse, 18 Dec): 109 real lighthouse archive pictures (Maine, Portland, California...) were refused as "another place",
 * and archive was 14% of picture time. A film about a kind of thing (the lighthouse, the arch dam) takes it from anywhere.
 * @param {unknown} topic
 */
export function placeBound(topic) {
  const t = String(topic ?? "");
  if (!t.trim()) return true;
  if (EVENT.test(t) || NAMED_STRUCTURE.test(t) || /\b(1[6-9]|20)\d\d\b/.test(t)) return true;
  const n = ` ${t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  return PLACES.some((p) => n.includes(` ${p} `)) || namedPlaces(t).length > 0;
}

/** @param {unknown} s */
const norm = (s) => ` ${String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim()} `;

/** Content words (4+ letters, not a stopword, not a number) of a text. @param {unknown} s */
export function gateWords(s) {
  return [...new Set(norm(s).trim().split(" ").filter((w) => w.length >= 4 && !/^\d/.test(w) && !STOP.has(w)))];
}
const stem = (/** @type {string} */ w) => w.replace(/(ing|ed|es|s)$/, "");

/**
 * @param {{ title?: string | null, caption?: string | null, description?: string | null, tags?: string[] | string | null, categories?: string[] | null }} c
 * `film` is the whole narration: a place the film names anywhere is the film's own place, not another one.
 * @param {{ topic?: string, sentence?: string, queries?: string[], names?: string[], film?: string }} ctx
 * @returns {string}
 */
export function topicGate(c, ctx = {}) {
  const own = norm([c.title, c.caption, c.description, Array.isArray(c.tags) ? c.tags.join(" ") : c.tags, ...(c.categories ?? [])].filter(Boolean).join(" "));
  if (own.trim().length < 3) return ""; // no record to judge: the eyes decide
  const asked = norm([ctx.topic, ctx.sentence, ...(ctx.queries ?? []), ...(ctx.names ?? [])].join(" "));
  const g = GENERIC.exec(own);
  if (g && !new RegExp(`\\b${g[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(asked)) return "generic stock";
  const topicWords = gateWords(ctx.topic).map(stem);
  // Phase 2 (Dec 17): "Golden Gate Bridge, San Francisco" was refused as another place in the Golden Gate film (6618
  // refusals in run 49996811846): only the line and its searches were asked. A place the narration names anywhere is the
  // film's own place. (The subject's name alone does not clear a city: "Hyatt Regency Columbus" is another Hyatt.)
  const film = ctx.film ? norm(ctx.film) : "";
  for (const p of placeBound(ctx.topic) ? PLACES : []) {
    const key = ` ${p} `;
    if (own.includes(key) && !asked.includes(key) && !film.includes(key)) return "another place";
  }
  const lineWords = gateWords([ctx.sentence, ...(ctx.queries ?? []), ...(ctx.names ?? [])].join(" ")).map(stem).filter((w) => !topicWords.includes(w));
  const hasStem = (/** @type {string} */ w) => own.includes(` ${w}`) ;
  const topicHits = topicWords.filter(hasStem).length;
  const lineHits = lineWords.filter(hasStem).length;
  // The topic's own words (hotel name, structure, place) or two of the line's own content words.
  if (topicHits >= 2 || (topicHits >= 1 && lineHits >= 1) || lineHits >= 2) return "";
  if (topicHits === 1 && topicWords.length <= 2) return "";
  return "off-topic";
}
