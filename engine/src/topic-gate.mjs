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
import { BANK_TOPICS, topicForQuery } from "./topic-banks.mjs";

/** Words that name nothing: never evidence that a picture belongs to the film. */
const STOP = new Set(("the a an and or of in on at to for from with by as is was were be been are it its this that these those their his her they them he she we you i " +
  "not no yes but if then than so such into over under about after before during while when where which who whom what how why also very just only more most some any all each every " +
  "jpg jpeg png gif webm mp4 mov file image photo picture video clip stock footage large small hd 4k 1080p original default thumb thumbnail " +
  "city state county street road building hotel new old part one two three first second third fourth fifth floor man men woman people person time year years day days " +
  "united states america american " + // "teton dam united states" let in a United States bank, a hospital and USS Theodore Roosevelt (run 51285631230)
  "moving archive archival record page shot scene card diagram people said say says made make now here there").split(" "));

/** Stock subjects that are never the film's subject unless the sentence, a query or the topic names them. */
const GENERIC = /\b(chairs?|furniture|tables?|sofa|couch|desks?|party|parties|costumes?|halloween|carnival|masquerade|crowds?|audience|conference|meeting|meetings|zoom|video ?call|webinar|speech|lecture|podium|office workers?|businessmen|businesswomen|handshake|laptop|smartphone|selfie|portrait|wedding|christmas|birthday|flowers?|sunsets?|sunrises?|beach|forest|waterfall|flood(?:s|ed|ing)?|sinkholes?|earthquakes?|tornado(?:es)?|hurricane|volcano|wildfire|snow|drawings? of (?:a )?(?:table|chair|house)|library table|sketch)\b/i;

/** Sheets of paper that look like pictures of a place: obstruction and nautical charts, blueprints, survey plats. */
const CHART = /\b(obstruction charts?|aeronautical charts?|nautical charts?|sectional charts?|blueprints?|schematics?|survey plats?|plats? map)\b/i;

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

/** Kinds of one real built thing: a record that puts a name the film never says on one of these shows another one. */
const KINDS = /^(airports?|terminals?|dams?|bridges?|towers?|tunnels?|canals?|stations?|stadiums?|reactors?|plants?|levees?|harbou?rs?|ports?|skyways?|walkways?|aqueducts?|pipelines?|railways?|railroads?|highways?|freeways?)$/i;
/** Capitalised words that are part of a structure's label, not its own name ("Gate", "International", "North"). */
const LABEL = new Set("the a an of at in on and to for from by with gate gates terminal terminals airport airports international national regional municipal county city state new old north south east west upper lower main central grand great blvd av ave avenue street st road rd area building station dam bridge tower tunnel canal plant power nuclear hydroelectric us usa u.s. american federal".split(" "));

/**
 * The film speaks of airports, dams or bridges, and this record shows one with a name the film never says: "Ishigaki airport
 * gates area", "Terminal 3 - O'Hare International", "Hayward Air Terminal" on the owner's JFK Terminal One film (run
 * 50541376449: relevance 45-47 %, those were its misses). Only a capitalised name next to the kind word counts (three words
 * either side), only kinds the film itself says, and a name the film or topic says anywhere clears it ("JFK Airport").
 * Returns the stranger's name, or "".
 * @param {unknown} recordText the candidate's own title / caption @param {unknown} film the narration (and topic)
 */
export function otherStructure(recordText, film) {
  const filmText = norm(film);
  if (filmText.trim().length < 3) return "";
  const tokens = String(recordText ?? "").replace(/[_]+/g, " ").split(/[\s,;:()\[\]/|-]+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i += 1) {
    const kind = tokens[i].replace(/[^\p{L}]/gu, "");
    if (!KINDS.test(kind) || !filmText.includes(` ${kind.toLowerCase().replace(/s$/, "")}`)) continue;
    const near = tokens.slice(Math.max(0, i - 3), i + 4).filter((_, k, all) => all[k] !== tokens[i]);
    const names = near.map((w) => w.replace(/[^\p{L}\p{N}'’.]/gu, "").replace(/['’]s$/i, "")).filter((w) => /^\p{Lu}/u.test(w) && w.length >= 3 && !LABEL.has(w.toLowerCase().replace(/[.']/g, "")) && !/^\d/.test(w));
    if (!names.length) continue;
    if (names.some((w) => filmText.includes(norm(w)))) continue;
    return names[0];
  }
  return "";
}

/** Things that stand in one place, as a record names them: "Hoover Dam", "Niagara Falls", "Trail Ridge Road", "Estes Park". */
const LANDMARK = /^(dam|bridge|tower|tunnel|canal|falls|park|road|highway|parkway|canyon|reservoir|aqueduct|palace|fair|monument|memorial|cathedral|stadium|airport|lighthouse|levee)$/i;
/** Capitalised words before a landmark that describe it and do not name it ("Aerial Dam", "Broken Bridge", "The Old Road"). */
const DESCRIBES = new Set("view views aerial above below near inside across along behind under over looking detail broken collapsed failed abandoned ancient old big small large tall long high concrete earthen earthfill earth arch steel iron stone wooden rock timber suspension covered dry empty flooded modern historic hydroelectric mountain river lake water desert snow winter summer sunset night toll dirt gravel country rural national state county city public first second".split(" "));
/** The film's own names in a topic: its words without the kind, the event and the filler. @param {unknown} home */
const homeWords = (home) => gateWords(home).filter((w) => !LANDMARK.test(w) && !KINDS.test(w) && !EVENT.test(w) && !LABEL.has(w));

/**
 * A structure the film's own topic lists as another one (`others` of its bank), "" when the record is the film's own. The Old
 * River bank of 23 Dec 2026 held 96 pictures of the Bonnet Carre Spillway among 132, 89 of them free for any line: "Bonnet
 * Carre 1-13-16 - 079" has no word a name rule could catch, and "river" made the rest the film's own.
 * @param {unknown} recordText @param {unknown} home @returns {string}
 */
export function otherOfTopic(recordText, home) {
  const said = norm(recordText);
  const topic = /** @type {any} */ (topicForQuery(BANK_TOPICS, String(home ?? "")));
  if (!topic?.others?.length || [topic.title, ...topic.aliases].some((/** @type {string} */ n) => said.includes(norm(n)))) return "";
  return topic.others.find((/** @type {string} */ n) => said.includes(norm(n.split(" ").slice(0, -1).join(" ")))) ?? "";
}

/**
 * The named landmark a record shows, when it is not the film's own ("" = none, or the film's own): "Hoover Dam" in a Teton Dam
 * film. Run 51285631230 put Hoover, Owyhee and Parker Dam, Niagara Falls and Trail Ridge Road under about 60 lines on Teton:
 * one line names Hoover Dam, and that cleared its pictures for the whole film; falls, roads and parks were never read.
 * Only for a film bound to one named place; a record that also carries the film's own name is its own.
 * @param {unknown} recordText title and caption @param {unknown} home the film's topic and subject @returns {string}
 */
export function elsewhereOf(recordText, home) {
  const own = homeWords(home);
  const text = String(recordText ?? "").replace(/_+/g, " ");
  if (!own.length || !placeBound(home)) return "";
  const said = norm(text);
  const other = otherOfTopic(said, home);
  if (other) return other;
  if (own.some((w) => said.includes(` ${w} `) || said.includes(` ${w}s `))) return "";
  // The town and dam of American Falls, Idaho, are not the American Falls of Niagara.
  if (/\bniagara\b/i.test(text) || /\bAmerican Falls\b.*\bAmerican side\b/i.test(text)) return "Niagara Falls";
  // The Historic American surveys (HABS, HAER) document one structure each, in captions whose name often comes last or is cut off.
  if (/\bHA(?:BS|ER|LS)\b|Historic American (?:Buildings|Engineering)/.test(text) || /^(?:[^\p{Ll}]*\p{Lu}{2,}[^\p{Ll}]*[ ,.]){5}/u.test(text)) {
    const named = /\s-\s([\p{Lu}][\p{L}'’.-]*\p{Ll}(?:\s[\p{Lu}][\p{L}'’.-]*)*)/u.exec(text);
    return named ? named[1] : "surveyed-elsewhere";
  }
  for (const part of text.split(/[,;:()|]|\s[-–—]+\s|\.\s/)) {
    const words = part.trim().split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/['’]s$/, ""));
    if (words.length > 2 && !/\p{Ll}/u.test(part)) continue; // an all-capitals caption has no names to tell from words
    for (let i = 1; i < words.length; i += 1) {
      if (!LANDMARK.test(words[i]) || !/^\p{Lu}/u.test(words[i])) continue;
      let from = i;
      while (from > 0 && /^\p{Lu}/u.test(words[from - 1])) from -= 1;
      const names = words.slice(from, i).filter((w) => w.length >= 3 && !DESCRIBES.has(w.toLowerCase()) && !STOP.has(w.toLowerCase()));
      if (names.length) return [...names, words[i]].join(" ");
    }
  }
  return "";
}

/** Lines about dams in general ("its other dams", "a new dam", "dam safety") may show a named one. */
const IN_GENERAL = (/** @type {string} */ kind, /** @type {string} */ line) => new RegExp(`\\b${kind}s\\b|\\b(?:a|any|every|each)(?: new)? ${kind}\\b|\\b${kind} safety\\b`, "i").test(line);

/** May a picture of `elsewhere` stand under this line: the line says its name, or speaks of such things in general. @param {string} elsewhere @param {unknown} line */
export function elsewhereFits(elsewhere, line) {
  if (!elsewhere) return true;
  const words = elsewhere.toLowerCase().split(" ");
  const said = norm(line);
  if (words.slice(0, -1).some((w) => said.includes(norm(w)))) return true;
  return IN_GENERAL(words[words.length - 1], String(line ?? ""));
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
 * `home` is the film's own subject by name ("Teton Dam").
 * `film` is the whole narration: a place the film names anywhere is the film's own place, not another one.
 * @param {{ topic?: string, sentence?: string, queries?: string[], names?: string[], film?: string, home?: string }} ctx
 * @returns {string}
 */
export function topicGate(c, ctx = {}) {
  const own = norm([c.title, c.caption, c.description, Array.isArray(c.tags) ? c.tags.join(" ") : c.tags, ...(c.categories ?? [])].filter(Boolean).join(" "));
  if (own.trim().length < 3) return ""; // no record to judge: the eyes decide
  const asked = norm([ctx.topic, ctx.sentence, ...(ctx.queries ?? []), ...(ctx.names ?? [])].join(" "));
  const g = GENERIC.exec(own);
  if (g && !new RegExp(`\\b${g[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(asked)) return "generic stock";
  // A chart or plan sheet is a picture of paper: it shows a line only when the line speaks of a chart, map, plan or drawing
  // (the JFK film showed "Airport obstruction chart, OC 610" under construction lines).
  if (CHART.test(own) && !/\b(charts?|maps?|plans?|drawings?|blueprints?|diagrams?|survey(?:ed|s)?|designs?|schematics?)\b/i.test(asked)) return "generic stock";
  const topicWords = gateWords(ctx.topic).map(stem);
  // Phase 2 (Dec 17): "Golden Gate Bridge, San Francisco" was refused as another place in the Golden Gate film (6618
  // refusals in run 49996811846): only the line and its searches were asked. A place the narration names anywhere is the
  // film's own place. (The subject's name alone does not clear a city: "Hyatt Regency Columbus" is another Hyatt.)
  const film = ctx.film ? norm(ctx.film) : "";
  for (const p of placeBound(ctx.topic) ? PLACES : []) {
    const key = ` ${p} `;
    if (own.includes(key) && !asked.includes(key) && !film.includes(key)) return "another place";
  }
  // A dam, bridge or airport with a name the film never says is another one, in any film (not only place-bound topics).
  if (ctx.film && otherStructure([c.title, c.caption].filter(Boolean).join(" "), `${ctx.film} ${ctx.topic ?? ""} ${(ctx.names ?? []).join(" ")}`)) return "another place";
  // A named landmark elsewhere stands only under the line that names it (Hoover Dam under "the bureau that built Hoover Dam").
  if (ctx.home && !elsewhereFits(elsewhereOf([c.title, c.caption].filter(Boolean).join(". "), ctx.home), ctx.sentence)) return "another place";
  const lineWords = gateWords([ctx.sentence, ...(ctx.queries ?? []), ...(ctx.names ?? [])].join(" ")).map(stem).filter((w) => !topicWords.includes(w));
  const hasStem = (/** @type {string} */ w) => own.includes(` ${w}`) ;
  const topicHits = topicWords.filter(hasStem).length;
  const lineHits = lineWords.filter(hasStem).length;
  // The topic's own words (hotel name, structure, place) or two of the line's own content words.
  if (topicHits >= 2 || (topicHits >= 1 && lineHits >= 1) || lineHits >= 2) return "";
  if (topicHits === 1 && topicWords.length <= 2) return "";
  return "off-topic";
}
