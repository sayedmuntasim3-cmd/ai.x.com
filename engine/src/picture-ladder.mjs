import { searchAnchor, anchored } from "./search-anchor.mjs";
/**
 * The query ladder for one shot (pure, browser + Node).
 *
 * Audit of film ccd86532 (docs/PICTURE_SUPPLY_AUDIT.md): the shot plan wrote bare keywords as queries
 * ("thin", "weight", "sang", "era"), so Pixabay answered with fog over a Finnish river and the archives with
 * nothing, and 214 of 556 shots became text cards. The film's subject was nowhere in the query.
 *
 * The ladder, most specific first:
 *   1. the shot's own queries, each anchored with the film's subject when it is a bare word
 *   2. the subject itself ("Tacoma Narrows Bridge"), with the era when known
 *   3. the engineering category of the subject ("suspension bridge collapse")
 *   4. the era with the category ("1940s suspension bridge")
 */
import { queryOk } from "./query-guard.mjs";
import { cleanTopic } from "./topic-name.mjs";

/** @type {[RegExp, string[]][]} */
const CATEGORIES = [
  [/\b(?:bridge|viaduct|suspension)\b/i, ["suspension bridge", "bridge collapse", "bridge construction"]],
  [/\b(?:dams?|reservoir|levee|spillway)\b/i, ["dam construction", "dam failure", "spillway flood"]],
  [/\b(?:tunnel|subway|metro)\b/i, ["tunnel construction", "tunnel boring"]],
  [/\b(?:canal|locks?|panama|suez)\b/i, ["canal construction", "ship canal locks"]],
  [/\b(?:railway|railroad|train)\b/i, ["railroad construction", "locomotive"]],
  [/\b(?:skyscraper|tower|building)\b/i, ["skyscraper construction", "steel frame building"]],
  [/\b(?:nuclear|reactor|chernobyl|power plant)\b/i, ["nuclear power plant", "reactor building"]],
  [/\b(?:refinery|oil|pipeline|rig)\b/i, ["oil refinery", "pipeline construction"]],
  [/\b(?:space|rocket|shuttle|apollo|challenger)\b/i, ["rocket launch", "spacecraft"]],
  [/\b(?:ship|titanic|vessel)\b/i, ["ocean liner", "shipyard"]]
];
const THING = /\b(bridge|dam|tunnel|canal|tower|reservoir|railway|railroad|station|plant|reactor|building|ship|rocket|shuttle|mine|pipeline|levee|viaduct)\b/i;
const FILLER = /^(the|a|an|how|why|what|when|story|of|and|in|on|at|to|from|with|fall|rise|collapse|failure|disaster|history|true|untold|inside|behind)$/i;

/**
 * The film's subject out of its title: the capitalised run that holds a thing word ("Galloping Gertie: the fall
 * of the Tacoma Narrows Bridge" -> "Tacoma Narrows Bridge"), else the part after ":" or the whole title.
 * No title (a voice film with no topic typed): the subject comes from what is said, see subjectFromTranscript.
 * @param {string} topic @param {string} [transcript]
 */
export function subjectOf(topic, transcript = "") {
  // A file name as the topic is read as its words first (topic-name.mjs), so a card never says "zupona-f1-st-francis-dam-1928-full".
  const t = cleanTopic(topic).trim();
  if (!t) return focusSubject(transcript);
  const words = t.split(/\s+/);
  for (let i = 0; i < words.length; i += 1) {
    if (!THING.test(words[i] ?? "")) continue;
    let from = i;
    while (from > 0 && /^\p{Lu}/u.test(words[from - 1] ?? "") && !FILLER.test(words[from - 1] ?? "")) from -= 1;
    const phrase = words.slice(from, i + 1).map((w) => w.replace(/[^\p{L}\p{N}'-]/gu, "")).filter(Boolean);
    if (phrase.length >= 2) return phrase.join(" ");
  }
  const cut = /:|\s[-–—]\s/.exec(t);
  const tail = cut ? t.slice(cut.index + cut[0].length).trim() : t;
  return tail.split(/\s+/).filter((w) => !FILLER.test(w)).slice(0, 4).join(" ").replace(/[^\p{L}\p{N}'\s-]/gu, "").trim();
}

/**
 * A file name made by a voice tool or recorder, not a title ("ElevenLabs audio elevenlabs-v4 Imagine arrivin
 * 2026-12-16T13 59 41", "New Recording 12", "audio_1734351581"). Used as a topic it searched pictures for "ElevenLabs"
 * and a timestamp, so 109 of 165 shots of film 2dfa4afb (run 49814109695) found no picture. Such a name means
 * "no topic": the subject then comes from what is said (subjectFromTranscript).
 * @param {string} name
 */
export function machineFileName(name) {
  const t = String(name ?? "").replace(/[_]+/g, " ").trim();
  if (!t) return false;
  if (/\b(?:elevenlabs|eleven labs|murf|speechify|play\.?ht|wellsaid|naturalreader|ttsmaker|voicemaker|text to speech|tts)\b/i.test(t)) return true;
  if (/^(?:my narration|recording|voice|audio|untitled|new recording|voice memo|record)\b/i.test(t)) return true;
  if (/\b\d{4}-\d{2}-\d{2}[t ]\d{2}[ :.-]?\d{2}/i.test(t)) return true; // an export timestamp
  if (/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.test(t) || /\b\d{9,}\b/.test(t)) return true; // an id or a clock number
  return !/\p{L}{3}/u.test(t);
}

/** Events and things a transcript names by their people, places or craft rather than by their own name. At least `need` of `words` must be said. */
const KNOWN_SUBJECTS = [
  { subject: "Apollo 11", words: /\b(?:apollo|armstrong|aldrin|collins|cape kennedy|saturn v|tranquility|columbia|eagle)\b/gi, need: 2, also: /\b(?:apollo|armstrong|aldrin|moon|lunar|saturn|cape (?:kennedy|canaveral))\b/i },
  { subject: "Titanic", words: /\b(?:titanic|iceberg|white star line|southampton|smith|ismay)\b/gi, need: 2, also: /\b(?:titanic|iceberg)\b/i },
  { subject: "Chernobyl", words: /\b(?:chernobyl|pripyat|reactor|rbmk)\b/gi, need: 2, also: /\bchernobyl|pripyat\b/i }
];

/** Words that may start a sentence or stand alone without naming anything. */
const SMALL = new Set(("the a an and but or so then it its he she they we you i this that these those there here in on at to of for from with by as is was were be been are not no yes if when while after before once now today tonight tomorrow yesterday one two three four five six seven eight nine ten eleven twelve first second third last next what which who whom whose how why where moment question family time day year years ").split(" ").filter(Boolean));
/** @param {string} w */
const small = (w) => SMALL.has(w.toLowerCase());

/** A known event when its people and places are named, else "". @param {string} t */
function knownSubject(t) {
  for (const k of KNOWN_SUBJECTS) {
    const hits = new Set((t.match(k.words) ?? []).map((w) => w.toLowerCase()));
    if (hits.size >= k.need && k.also.test(t)) return k.subject;
  }
  return "";
}

/** A month or a day is a date, never what a film is about ("January tank", "February dam"). */
const CALENDAR = /^(?:January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/;

/** The most repeated name: a name of two or more words ("Ocean Ranger") before a lone word ("BP"), never a date. @param {[string, { n: number }][]} runs */
function topName(runs) {
  const said = runs.filter(([name, r]) => r.n >= 2 && !CALENDAR.test(name));
  return (said.find(([name]) => name.includes(" ")) ?? said[0])?.[0] ?? "";
}

/** The word that makes a capitalised name the name of a built thing or of its event ("Teton Dam", "Johnstown Flood"). */
const STRUCTURE_WORD = "Dam|Bridge|Tunnel|Towers|Tower|Viaduct|Canal|Aqueduct|Levee|Lighthouse|Skyscraper|Flood|Disaster|Control Structure";

/**
 * The structure the film is about, by its own name: a capitalised name with its kind ("Silver Bridge", "Millau Viaduct",
 * "St. Francis Dam", "I-35W bridge"). Counting lone names called a Teton film "Bureau dam", a Silver Bridge film "Ohio
 * bridge" and a St. Francis film "Mulholland dam" (a person, then blamed in the title). The name the film says most, with
 * the opening weighted, wins, so a structure it only compares with ("Golden Gate", "Hoover Dam") does not. "" when none.
 * @param {string} t
 */
export function namedStructure(t) {
  const text = String(t ?? "").replace(/\bSt\.\s+/g, "St§ ");
  const re = new RegExp(`(\\p{Lu}[\\p{L}\\p{N}'’§-]*(?:[ \\t]+\\p{Lu}[\\p{L}\\p{N}'’§-]*){0,3}?)[ \\t]+(${STRUCTURE_WORD}|${STRUCTURE_WORD.toLowerCase()})\\b`, "gu");
  /** @type {Map<string, { stem: string, kind: string, capital: number, n: number, at: number }>} */
  const found = new Map();
  for (const m of text.matchAll(re)) {
    const words = m[1].split(/\s+/);
    while (words.length && (small(words[0].replace(/§/g, "")) || CALENDAR.test(words[0]) || /^(?:Each|Every|Another)$/.test(words[0]) || (words.length === 1 && /^(?:New|Old|Great)$/.test(words[0])))) words.shift();
    if (!words.length) continue;
    const stem = words.join(" ");
    const id = `${stem} ${m[2].toLowerCase()}`.toLowerCase();
    const e = found.get(id) ?? { stem, kind: m[2], capital: 0, n: 0, at: m.index };
    e.n += 1;
    if (/^\p{Lu}/u.test(m[2])) { e.capital += 1; e.kind = m[2]; }
    found.set(id, e);
  }
  const opening = text.slice(0, 900);
  // The whole name counts most; its name words alone ("Teton", "Johnstown") help, capped, so "Los Angeles" cannot carry
  // the "Los Angeles Aqueduct" past the dam the film is about.
  // The kind the narration keeps coming back to counts too: a dam film that once names the "Los Angeles Aqueduct" is
  // about the "St. Francis Dam" it names once.
  const kindSaid = (/** @type {string} */ k) => Math.min(8, (text.match(new RegExp(`\\b${k}s?\\b`, "gi")) ?? []).length);
  const score = (/** @type {{ stem: string, kind: string, n: number }} */ e) => e.n * 3 + Math.min(6, text.split(e.stem).length - 1) + (opening.includes(e.stem) ? 6 : 0) + kindSaid(e.kind);
  // Said once, in lower case, after one capitalised word ("Ohio bridge") is a description, not a name.
  const named = [...found.values()].filter((e) => e.capital > 0 || e.n >= 2);
  const best = named.sort((a, b) => score(b) - score(a) || a.at - b.at)[0];
  return best ? `${best.stem} ${best.kind}`.replace(/§/g, ".") : "";
}

/**
 * The names in what is said (capitalised runs that are not small words or grammar's sentence capitals), most said first.
 * @param {string} t @returns {[string, { n: number, at: number, mid: boolean }][]}
 */
function nameRuns(t) {
  // Words the text also writes in lower case are common words ("lighthouses", "later", "keepers"): capitalised only
  // because a sentence starts with them. The self-test film's subject was "Lighthouses Alexandria Egypt Sailors Later"
  // (run 50323220046, 18 Dec): every search carried it and the eyes were asked to see "later".
  const lower = new Set((t.match(/(?<![\p{L}'’-])\p{Ll}[\p{L}'’-]*/gu) ?? []).map(singular));
  /** @type {Map<string, { n: number, at: number, mid: boolean }>} */
  const runs = new Map();
  for (const m of t.matchAll(/\p{Lu}[\p{L}'’-]*(?:\s+\p{Lu}[\p{L}'’-]*)*/gu)) {
    const words = m[0].split(/\s+/);
    // A sentence's first word is capitalised by grammar, not because it names anything.
    const starts = m.index === 0 || /[.!?]\s*$/.test(t.slice(0, m.index));
    while (words.length && small(words[0].replace(/[^\p{L}]/gu, "")) && (starts || words.length > 1)) words.shift();
    if (starts && words.length && lower.has(singular(words[0].replace(/[^\p{L}'’-]/gu, "").toLowerCase()))) words.shift();
    if (!words.length || (words.length === 1 && small(words[0]))) continue;
    const name = words.join(" ");
    const mid = !starts || words.length < m[0].split(/\s+/).length || words.length > 1;
    const seen = runs.get(name);
    runs.set(name, { n: (seen?.n ?? 0) + 1, at: seen?.at ?? m.index, mid: Boolean(seen?.mid) || mid });
  }
  // One word only ever at a sentence's start ("Later", "Yet", "Loosen the cap... Loosen it fast") is grammar or a verb,
  // however often: run 53156064184 named its Deepwater Horizon film "Loosen well". A name comes back mid-sentence.
  for (const [name, r] of runs) if (!r.mid || name.length < 3) runs.delete(name);
  return [...runs.entries()].sort((a, b) => b[1].n - a[1].n || a[1].at - b[1].at);
}

/**
 * What a film with no topic is about, as one search subject: a known event; else its most-said name when it comes back
 * ("Jeddah Tower"), with the film's thing when the name lacks it ("Hoover" -> "Hoover dam"); else the thing alone
 * ("lighthouse"). A pile of every name ("Alexandria Egypt French Augustin Fresnel") was glued to every search and made
 * every shot "named", so stock was refused 788 times and the archives were asked 6 times (self-test run 50339176685). Pure.
 * @param {string} text
 */
export function focusSubject(text) {
  const t = String(text ?? "").replace(/[\u2010\u2011]/g, "-").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const known = knownSubject(t);
  if (known) return known;
  const built = namedStructure(t);
  if (built) return built;
  const craft = namedCraft(t);
  if (craft) return craft;
  const material = materialEvent(t);
  if (material) return material;
  const top = ownName(t);
  if (!top) return filmThing("", t);
  // The name takes the thing that failed only when that is a fixed structure ("Buffalo Creek dam", "Sunshine Skyway
  // bridge"), never a well or a ship ("Deepwater Horizon well" is no event's name).
  const thing = fixedThing(t);
  if (thing && !top.toLowerCase().split(/\s+/).map(singular).includes(thing)) return `${top} ${thing}`;
  return top;
}

/** A craft is named after its kind ("the space shuttle Challenger"): its own name, then the kind. @param {string} t */
function namedCraft(t) {
  const m = /\b(space shuttle|airship|submarine|steamer|liner|ferry)\s+(\p{Lu}[\p{L}-]{2,})/u.exec(t);
  // Once is a comparison (a Deepwater Horizon film that mentions Challenger): the film's own craft comes back.
  const own = m?.[2] ?? "";
  if (!own || small(own) || t.split(own).length < 3 || !t.slice(0, 900).includes(own)) return "";
  return `${own} ${String(m?.[1]).replace("space ", "")}`;
}

/** A disaster known by what came out of it, in a town ("Boston molasses flood"). @param {string} t */
function materialEvent(t) {
  const said = /\b(molasses|coal ash|slurry)\b/i;
  const all = t.match(new RegExp(said.source, "gi")) ?? [];
  if (all.length < 4) return "";
  const place = /\bin (\p{Lu}\p{L}{3,})/u.exec(t.replace(/\bin (?:January|February|March|April|May|June|July|August|September|October|November|December)\b/g, ""))?.[1];
  return place ? `${place} ${String(all[0]).toLowerCase()} ${/\b(?:flood|wave)\b/i.test(t) || /molasses/i.test(String(all[0])) ? "flood" : "spill"}` : "";
}

/**
 * The one name the story is about: a name said twice or more, ranked by how it is spoken of. "The Sunshine Skyway",
 * "at the Hyatt Regency" is a thing; "in Kansas City" is where it stood; never a date, never a list of names.
 * @param {string} t
 */
function ownName(t) {
  const count = (/** @type {string} */ before, /** @type {string} */ name) => (t.match(new RegExp(`\\b(?:${before}) ${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}-])`, "gu")) ?? []).length;
  // Said twice, or a name of two words: a short story may name its rig once. A company, an agency or a bare piece of
  // geography is never what the story is about.
  const runs = nameRuns(t).filter(([name, r]) => (r.n >= 2 || (name.includes(" ") && count("[Tt]he|[Aa]t the|(?:rig|ship),?", name) > 0)) && !CALENDAR.test(name) && !NOT_ITS_NAME.test(name));
  const opening = t.slice(0, 900);
  const scored = runs.map(([name, r]) => ({ name, score: r.n + (name.includes(" ") ? 3 : 0) + (opening.includes(name) ? 2 : 0) + (t.slice(0, 250).includes(name) ? 4 : 0) + 3 * count("[Tt]he|[Aa]t the", name) + 8 * count("(?:[Tt]he )?(?:rig|platform|ship|vessel|hotel|mine|plant),?", name) - 2 * count("[Ii]n|[Nn]ear|of", name) }));
  return scored.sort((a, b) => b.score - a.score)[0]?.name ?? "";
}

/** The fixed structure the narration names most, or "". @param {string} t */
function fixedThing(t) {
  /** @type {Map<string, number>} */
  const count = new Map();
  const first = (/^[^.!?]*/.exec(t)?.[0] ?? "").toLowerCase();
  for (const w of t.toLowerCase().match(/\p{L}+/gu) ?? []) { const k = singular(w); if (FIXED.test(k)) count.set(k, (count.get(k) ?? 0) + 1 + (first.includes(k) ? 0.5 : 0)); }
  const best = [...count].sort((a, b) => b[1] - a[1])[0];
  // A story that speaks of its well or its ship far more than of the structure is about that, not the ship's "bridge".
  const moving = (t.match(/\b(?:rig|well|ship|shuttle|rocket|aircraft|train)s?\b/gi) ?? []).length;
  return best && best[1] >= 2 && best[1] >= moving / 2 ? best[0] : "";
}
const NOT_ITS_NAME = /^(?:Gulf|Coast|River|Bay|Lake|Valley|County|State|City|Corps|Army|Bureau|Board|Agency|Company|Congress|Engineers?|BP|Transocean|Halliburton|American|America|United States|Coast Guard|Gulf of Mexico|National [\p{L} ]+|[\p{L} ]+ (?:Code|Act|Institute|Association|Society|Department|Commission|Company|Corporation)|Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Florida|Georgia|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|Ohio|Oklahoma|Oregon|Pennsylvania|Tennessee|Texas|Utah|Vermont|Virginia|West Virginia|Washington|Wisconsin|Wyoming|New York)$/u;
const FIXED = /^(?:lighthouse|bridge|dam|tunnel|canal|tower|skyscraper|reservoir|plant|reactor|building|mine|pipeline|levee|viaduct|aqueduct|stadium|cathedral|dome|walkway|roof|hotel|mall)$/;

/**
 * The subject of a film from what is said in it, with no model: a known event when its people and places are named,
 * else the names and places that come back (capitalised runs that are not small words) and the year, in six words or fewer.
 * "" when nothing in the text is a name (the caller may then ask a model).
 * @param {string} text
 */
export function subjectFromTranscript(text) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const known = knownSubject(t);
  if (known) return known;
  const built = namedStructure(t);
  if (built) return built;
  const ranked = nameRuns(t).filter(([name]) => !CALENDAR.test(name));
  /** @type {string[]} */
  const out = [];
  let count = 0;
  for (const [name] of ranked) {
    const n = name.split(" ").length;
    if (count + n > 5) continue;
    out.push(name); count += n;
  }
  const year = /\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(t)?.[1];
  if (year && count < 6) out.push(year);
  return out.join(" ").trim();
}

/** A plain word's one-thing form ("lighthouses" -> "lighthouse", "towers" -> "tower"). @param {string} w */
function singular(w) {
  const x = String(w ?? "").toLowerCase().replace(/['’]s$/, "");
  if (/(?:ss|us|is)$/.test(x) || x.length < 4) return x;
  if (/(?:ches|shes|xes|sses)$/.test(x)) return x.slice(0, -2);
  return x.endsWith("s") ? x.slice(0, -1) : x;
}

/** Kinds of built thing a film in this niche is about; the film's thing is the one its words come back to. */
const KINDS = /^(?:lighthouse|lens|bridge|dam|tunnel|canal|tower|skyscraper|reservoir|railway|railroad|station|plant|reactor|building|ship|liner|rocket|shuttle|mine|pipeline|levee|viaduct|aqueduct|harbour|harbor|port|wall|road|highway|airport|stadium|pyramid|cathedral|dome|castle|lock|furnace|boiler|crane|turbine|engine|train|locomotive|aircraft|airship|plane|factory|mill|well|platform|rig|tank|walkway|roof|arena|hotel|mall)$/;

/**
 * The KIND of thing a film is about, for a small model that judges kinds ("lighthouse", "dam", "tower"), from its subject
 * and what is said: a word of the subject the narration comes back to, else the built thing the narration names most
 * (a word of its first sentence counts double). "" when neither says one. Pure.
 * "The Lighthouse of Alexandria" gave the eyes "alexandria" and "Lighthouses Alexandria Egypt Sailors Later" gave "later".
 * @param {string} subject @param {string} [transcript]
 */
export function filmThing(subject, transcript = "") {
  const t = String(transcript ?? "");
  const first = (/^[^.!?]*/.exec(t)?.[0] ?? "").toLowerCase();
  /** @type {Map<string, number>} */
  const count = new Map();
  for (const w of t.toLowerCase().match(/\p{L}[\p{L}'’-]*/gu) ?? []) { const k = singular(w); count.set(k, (count.get(k) ?? 0) + 1); }
  const firstWords = new Set((first.match(/\p{L}[\p{L}'’-]*/gu) ?? []).map(singular));
  const score = (/** @type {string} */ k) => (count.get(k) ?? 0) + (firstWords.has(k) ? 2 : 0);
  const own = String(subject ?? "").split(/\s+/).map((w) => singular(w.replace(/[^\p{L}'’-]/gu, ""))).filter((w) => w.length > 2 && !small(w));
  // A word the narration writes in lower case is a kind ("dam"); one it only capitalises is a name ("Hoover").
  const lowerCount = new Map();
  for (const w of t.match(/(?<![\p{L}'’-])\p{Ll}[\p{L}'’-]*/gu) ?? []) { const k = singular(w); lowerCount.set(k, (lowerCount.get(k) ?? 0) + 1); }
  const ownKinds = own.filter((w) => KINDS.test(w) || (lowerCount.get(w) ?? 0) >= 2);
  if (ownKinds.length) return ownKinds.sort((a, b) => Number(KINDS.test(b)) - Number(KINDS.test(a)) || score(b) - score(a))[0];
  const named = [...count.keys()].filter((k) => KINDS.test(k) && (count.get(k) ?? 0) >= 2).sort((a, b) => score(b) - score(a));
  return named[0] ?? "";
}

/** The reply of a model asked for "the subject in 6 words or fewer", or "" when it is not one. @param {string} reply */
export function cleanSubject(reply) {
  const line = String(reply ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  const s = line.replace(/^(?:the )?subject(?: of the film)?\s*[:\-–]\s*/i, "").replace(/^["'“”‘’`*]+|["'“”‘’`*.]+$/g, "").trim();
  const words = s.split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 6 || /\b(?:unknown|none|n\/a|unclear|cannot|can't|sorry)\b/i.test(s)) return "";
  return s;
}

/**
 * A query that is one common word, a number or a function word on its own ("eight", "clock", "question", "the"): an archive
 * answers it with whatever the word names (a clock, a dog, a door), so it is never sent alone. A single capitalised name is not common.
 * @param {string} q
 */
export function isBareCommon(q) {
  const tokens = String(q ?? "").trim().split(/\s+/).filter(Boolean).filter((w) => !SMALL.has(w.toLowerCase()) || /^\d+$/.test(w));
  if (!tokens.length) return true;
  if (tokens.length > 1) return false;
  const w = tokens[0].replace(/[^\p{L}\p{N}'’-]/gu, "");
  return !w || /^\d+$/.test(w) || /^\p{Ll}/u.test(w);
}

/** Engineering categories that fit the subject (and the text of the shot). @param {string} text */
export function categoriesOf(text) {
  return CATEGORIES.filter(([re]) => re.test(text)).flatMap(([, list]) => list);
}

/** The decade a text names ("1940s", "1943" -> "1940s"), or "". @param {string} text */
export function eraOf(text) {
  const y = /\b(1[5-9]\d\d|20[0-2]\d)s?\b/.exec(String(text ?? ""));
  return y ? `${y[1].slice(0, 3)}0s` : "";
}

/** @param {string} q */
const bare = (q) => q.trim().split(/\s+/).filter((w) => w.length > 2).length <= 1;

/**
 * subject: the film's subject when it is not the topic's (found from the transcript). A bare common word is never
 * sent alone: it is anchored to the subject, or dropped when there is none.
 * @param {{ queries: string[], description?: string, topic?: string, subject?: string }} shot
 * @returns {string[]} unique queries, most specific first
 */
export function queryLadder(shot) {
  const subject = String(shot.subject ?? "").trim() || subjectOf(shot.topic ?? "");
  const era = eraOf(`${shot.description ?? ""} ${shot.topic ?? ""}`);
  /** @type {string[]} */
  const out = [];
  /** @param {string | undefined} q */
  const add = (q) => {
    let s = String(q ?? "").replace(/\s+/g, " ").trim();
    // A subject found from the speech goes in every query: the archives answer a bare phrase with anything it names.
    if (s && shot.subject && subject && !s.toLowerCase().includes(subject.toLowerCase())) s = `${subject} ${s}`;
    // Agent exam (picture-search writer): a cut-off sentence, an abstract idea, filler or an invented picture is not a search.
    if (s && shot.subject && !queryOk(s, subject)) return;
    if (s && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
  };
  for (const q of shot.queries) add(subject && bare(q) && !q.toLowerCase().includes(subject.toLowerCase()) ? `${subject} ${q}` : isBareCommon(q) ? "" : q);
  if (subject) {
    add(subject);
    if (era) add(`${subject} ${era}`);
  }
  for (const c of categoriesOf(`${subject} ${shot.topic ?? ""} ${shot.description ?? ""}`).slice(0, 4)) add(c);
  if (era) for (const c of categoriesOf(`${subject} ${shot.topic ?? ""}`).slice(0, 1)) add(`${era} ${c}`);
  // The shot's own bare words last: they are what failed alone, but they can still name something.
  for (const q of shot.queries) if (!isBareCommon(q)) add(q);
  return out;
}

/** What a camera can show that a sentence names without a capital letter: [pattern, search words]. */
const FILMABLE = /** @type {[RegExp, string][]} */ ([
  // Engineering disasters and mega-projects first (the channel's niche): the object a line speaks of without naming it.
  [/\b(?:seep(?:s|ed|ing|age)?|leak(?:s|ed|ing|age)?|wet spots?|springs? of water)\b/i, "dam seepage water"],
  [/\b(?:spillways?|floodgates?|sluice(?: gates?)?|outlet works)\b/i, "dam spillway"],
  [/\b(?:reservoirs?|lake (?:filled|rose|level))\b/i, "reservoir"],
  [/\b(?:embankments?|earth(?:fill| fill)|levees?|dykes?|dikes?)\b/i, "earthen embankment dam"],
  [/\b(?:grout(?:ing)?|grout curtain|bedrock|fissures?|cracks?|fractures?)\b/i, "rock fissure crack"],
  [/\b(?:flood(?:s|ed|ing|waters?)?|torrent|wall of water|deluge)\b/i, "flood waters"],
  [/\b(?:evacuat(?:e|ed|ion|ing)|sirens?|fled|warned the (?:town|residents))\b/i, "evacuation"],
  [/\b(?:rescue(?:rs|d)?|helicopters?|search and rescue)\b/i, "rescue helicopter"],
  [/\b(?:wreckage|debris|ruins?|rubble)\b/i, "disaster debris"],
  [/\b(?:lift(?:ed|s)? off|launch(?:ed|es|ing)?|blast(?:ed)? off|ignition)\b/i, "launch"],
  [/\b(?:land(?:ed|ing|s)?|touch(?:ed)? down|touchdown)\b/i, "landing"],
  [/\b(?:crew|astronauts?|pilots?|team)\b/i, "crew"],
  [/\b(?:command module|capsule|cabin|cockpit|interior|inside)\b/i, "interior"],
  [/\b(?:lunar module|lander)\b/i, "lunar module"],
  [/\b(?:rocket|engines?|boosters?)\b/i, "rocket"],
  [/\b(?:collaps(?:e|ed|ing)|fell|fall|twist(?:ed|ing)?|torn|explo(?:de|ded|sion))\b/i, "collapse"],
  [/\b(?:factory|assembly line|workshop|plant)\b/i, "factory"],
  [/\b(?:build|built|construct(?:ed|ion)?|workers?)\b/i, "construction"],
  [/\b(?:design(?:ed|er)?|sketch(?:es|ed)?|blueprints?|drawings?)\b/i, "design"],
  [/\b(?:race|racing|track)\b/i, "racing"],
  [/\b(?:engine room|v12|v8|engine)\b/i, "engine"],
  [/\b(?:funeral|portrait|founder)\b/i, "portrait"],
  // Things that are often the film's subject itself come after the events, so the event leads the search.
  [/\b(?:concrete|rebar|formwork|pour(?:ed|ing)?)\b/i, "concrete construction"],
  [/\b(?:steel beams?|girders?|rivets?|welds?|trusses?|cables?|suspension)\b/i, "steel girders"],
  [/\b(?:cranes?|excavators?|bulldozers?|earth.?moving)\b/i, "heavy construction machinery"],
  [/\b(?:tunnels?|drill(?:ed|ing)?|boring machine|excavat(?:ed|ion))\b/i, "tunnel boring"],
  [/\b(?:inspectors?|investigat(?:ors?|ion)|inquiry|hearing|panel of experts)\b/i, "investigation hearing"],
  [/\b(?:engineers?|surveyors?|geologists?)\b/i, "engineers inspecting"],
  [/\b(?:farms?|farmland|crops|livestock|cattle)\b/i, "farmland"],
  [/\b(?:bridges?|spans?|piers?|decks?)\b/i, "bridge structure"],
  [/\b(?:turbines?|power ?plant|generators?|hydroelectric)\b/i, "hydroelectric turbine"],
]);

/** Capitalised names of a sentence (people, craft, places, events), with a leading grammar-only capital dropped. @param {string} text */
function namedRuns(text) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  /** @type {string[]} */
  const out = [];
  for (const m of t.matchAll(/\p{Lu}[\p{L}'’-]*(?:\s+(?:\p{Lu}[\p{L}'’-]*|\d+[A-Za-z]?|[IVX]{1,4}\b))*/gu)) {
    const words = m[0].split(/\s+/);
    const starts = m.index === 0 || /[.!?]\s*$/.test(t.slice(0, m.index));
    while (words.length && small(words[0].replace(/[^\p{L}]/gu, "")) && (starts || words.length > 1)) words.shift();
    if (!words.length || (words.length === 1 && small(words[0]))) continue;
    const name = words.join(" ");
    if (!out.some((o) => o.toLowerCase() === name.toLowerCase())) out.push(name);
  }
  return out;
}

/**
 * What one sentence names: people, craft, places and events (capitalised runs), the years, and the filmable things it
 * says ("launch", "crew"). Pure code, no model, so it still works when the brain is out of tokens.
 * @param {string} sentence
 * @returns {{ names: string[], years: string[], things: string[] }}
 */
export function namesIn(sentence) {
  const s = String(sentence ?? "");
  const years = [...new Set([...s.matchAll(/\b(1[5-9]\d\d|20[0-2]\d)\b/g)].map((m) => m[1]))];
  const names = namedRuns(s).filter((n) => !/^\d+$/.test(n) && !CALENDAR_NAME.test(n));
  // Craft and places said in lower case are things to look up too.
  for (const m of s.matchAll(/\b(command module|lunar module|service module|space shuttle|assembly line|wind tunnel|test track|control room)\b/gi)) if (!names.some((n) => n.toLowerCase() === m[1].toLowerCase())) names.splice(1, 0, m[1].toLowerCase());
  const things = FILMABLE.filter(([re]) => re.test(s)).map(([, w]) => w).filter((w, i, a) => a.indexOf(w) === i);
  return { names, years, things };
}
/** True when `name` is written capitalised somewhere other than at the start of a sentence. @param {string} name @param {string} text */
function nameMidSentence(name, text) {
  const t = String(text);
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const m of t.matchAll(new RegExp(`\\b${esc}\\b`, "g"))) {
    const before = t.slice(0, m.index).trimEnd();
    if (before && !/[.!?:;"“”'(\[]$/.test(before)) return true;
  }
  return false;
}
const CALENDAR_NAME = /^(?:january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s+\d+)?$/i;

/** What a proper name of the niche ends in, written small in a narration ("the Teton dam", "Silver bridge"). */
export const BUILT_THING = /^(?:dam|bridge|tunnel|canal|tower|building|mine|plant|station|pier|levee|reservoir|stadium|hotel|refinery|pipeline|crane|ship|ferry|airport)s?$/i;

/**
 * The searches of one shot, NAMES FIRST: the film's subject plus the named things of its own sentence, then the
 * brain's queries (moods) anchored to the subject, never instead of it. Without a brain only the first part exists.
 * `named` is true when the shot has something real to look up in an archive (a subject or a name), false for a pure mood shot.
 * @param {{ sentence?: string, subject?: string, queries?: string[], limit?: number, transcript?: string, ownLines?: boolean }} o
 * @returns {{ queries: string[], nameCount: number, named: boolean, names: string[], ownLine: boolean, stockQueries: string[], moods: string[] }}  moods: the line's own words, bare, for the stock library (every line of a film with a proper name)
 */
export function namedQueries(o) {
  const subject = String(o.subject ?? "").replace(/\s+/g, " ").trim();
  const { names, years, things } = namesIn(o.sentence ?? "");
  const sub = subject.toLowerCase();
  // A word capitalised only because it opens a sentence ("Sailors far out at sea", "Later, a French physicist",
  // "Keepers wound the clockwork") is no name: it searched "Fresnel lens lighthouse Sailors" (Dec 17 self-test).
  // With the film's words at hand, a lone word counts as a name only if it is also capitalised mid-sentence.
  const said = String(o.transcript ?? "");
  const own = names.filter((n) => !sub.includes(n.toLowerCase()) && !n.toLowerCase().includes(sub || "\u0000") && (!said || /\s/.test(n) || nameMidSentence(n, `${said} ${o.sentence ?? ""}`)));
  /** @type {string[]} */
  const out = [];
  /** @param {string} q */
  const add = (q) => { const s = q.replace(/\s+/g, " ").trim(); if (s && !out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s); };
  const year = years[0] ?? "";
  // A thing the subject already says ("bridge" in "Tacoma Narrows Bridge") adds nothing to a search for it.
  const object = things.find((w) => !w.split(/\s+/).every((x) => sub.includes(x))) ?? "";
  // Beside the subject a thing drops the subject's own words ("Teton Dam seepage water", not "Teton Dam dam seepage water").
  const thing = object.split(/\s+/).filter((x) => !sub.split(/\s+/).includes(x)).join(" ") || object;
  if (subject) {
    if (thing && year) add(`${subject} ${thing} ${year}`);
    if (thing && own[0]) add(`${own[0]} ${thing}${year ? ` ${year}` : ""}`);
    for (const n of own.slice(0, 4)) { add(`${subject} ${n}`); }
    if (thing) add(`${subject} ${thing}`);
    if (year) add(`${subject} ${year}`);
    for (const n of own.slice(0, 2)) if (year) add(`${n} ${year}`);
    add(subject);
    // Wider net (film dee52fd7 had pictures for 19 of 97 shots): the sentence's own multi-word names and dates on their own, without the
    // film's subject in front, so the archives can answer with the place or the event itself, not only with more of the subject.
    for (const n of own.filter((x) => x.split(/\s+/).length >= 2).slice(0, 3)) { if (year) add(`${n} ${year}`); if (thing) add(`${n} ${thing}`); add(n); }
  } else {
    for (const n of own.slice(0, 3)) { if (thing) add(`${n} ${thing}`); add(year ? `${n} ${year}` : n); }
  }
  // A line that names nothing ("the water found a way through the rock") still names an object a camera can show:
  // its own search, last among the names, so an object picture can stand in where no picture of the subject fits.
  if (object && !names.length) add(object);
  // Mood words after the names, never instead of them.
  const anchor = out[0] ?? "";
  if (out.length > 10) out.length = 10;
  const nameCount = out.length;
  // A mood already carrying a word of the subject stays as it is; any other gets the subject's seeable noun
  // ("night sea lighthouse"), never the whole subject glued on twice ("Fresnel lens lighthouse fresnel lens ... glow").
  const subWords = sub.split(/\s+/).filter((w) => w.length > 3);
  // A proper name ("Apollo 11", "Hyatt Regency") stays whole and leads; a phrase ("Fresnel lens lighthouse") gives its noun.
  // The film's own spelling of a built thing ("Teton dam", found in the words when no topic was typed) is a proper name too: read as
  // a phrase it glued "dam" to every search ("drill holes in dam") and no line of run 51145296277 could be shown by its own words.
  const parts = subject.split(/\s+/);
  const properName = parts.every((w) => /^[\p{Lu}\d]/u.test(w)) || (parts.length > 1 && BUILT_THING.test(parts[parts.length - 1]) && parts.slice(0, -1).every((w) => /^[\p{Lu}\d]/u.test(w)));
  const short = subject && !properName ? searchAnchor(subject) : "";
  for (const q of o.queries ?? []) {
    const s = String(q ?? "").trim();
    if (!s || isBareCommon(s)) continue;
    const has = subWords.some((w) => s.toLowerCase().split(/\s+/).includes(w));
    add(subject && !has ? (short ? anchored(s, short) : `${subject} ${s}`) : s);
  }
  // A line that names nothing of its own, gives no year and does not say the subject ("It would store spring snowmelt for
  // irrigation in dry summers") is an own-word line: the archives still search the subject, but stock may answer with the line's
  // own moods, bare ("snowmelt irrigation"), and is not refused for missing the name. The Teton Dam film (run 50419699617,
  // 334 shots) glued "Teton Dam" to every mood, refused 11470 stock pictures as "not about the name" and showed the same
  // flood photographs again: 89 of 334 shots showed their words.
  const sentenceLow = String(o.sentence ?? "").toLowerCase();
  const saysSubject = sub.split(/\s+/).map((w) => w.replace(/[^a-z0-9]/g, "")).filter((w) => w.length >= 3 && !/^(the|and|of)$/.test(w)).some((w) => new RegExp(`\\b${w}`).test(sentenceLow));
  /** @type {string[]} */
  const moods = [];
  if (subject && properName) {
    // The subject's own name finds nothing in a stock library ("teton dam ash lava" answered with tulips): the line's words alone go.
    const bare = (/** @type {string} */ q) => q.split(" ").filter((w) => !sub.split(/\s+/).includes(w.toLowerCase())).join(" ");
    const clean = (o.queries ?? []).map((q) => String(q ?? "").replace(/\s+/g, " ").trim()).filter(Boolean).map((q) => ({ q: bare(q), own: bare(q) === q }));
    for (const { q } of [...clean.filter((x) => x.own), ...clean.filter((x) => !x.own && x.q.split(" ").length > 1)]) {
      if (q && !isBareCommon(q) && !/^united states$/i.test(q) && !moods.some((x) => x.toLowerCase() === q.toLowerCase())) moods.push(q);
    }
  }
  const stockQueries = !own.length && !year && !saysSubject && o.ownLines !== false ? moods : [];
  // The name a stock picture must carry: a proper name whole ("Apollo 11"), but a phrase subject only by its seeable
  // noun. "Fresnel lens lighthouse" as a name refused every stock "lighthouse at night" (1141 refusals, Dec 17 self-test).
  return { queries: out.slice(0, o.limit ?? 14), nameCount: Math.min(nameCount, o.limit ?? 14), named: Boolean(anchor), names: [...(subject ? [short || subject] : []), ...own], ownLine: stockQueries.length > 0, stockQueries: stockQueries.slice(0, 4), moods: moods.slice(0, 4) };
}
