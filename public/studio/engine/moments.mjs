/**
 * The film's MOMENTS (22 Dec 2026): the event's own most dramatic pictures and film seconds, found once while the film
 * is made (render/moments.mjs) and used by both the cold open and the thumbnails. The 21 Dec Teton film opened on a
 * text card and wore a Hoover Dam photograph: nothing in the platform ever asked "which picture shows the dam break?".
 * This file is the part with no pictures in it: what broke, what to ask the eyes for, which pictures may be asked
 * about (only those whose OWN record names the event) and which of them to keep. Topic is data. Pure (browser + Node).
 */
import { otherOfTopic } from "./topic-gate.mjs";
import { KINDS } from "./bank-seed-auto.mjs";
import { pictureKind, pictureRole, topicKeys } from "./thumb-variants.mjs";
import { assetOnTopic } from "./topic-banks.mjs";
import { checkLicense } from "./license-check.mjs";

/** The thing a topic is about, most exact word first (a "walkway" in a hotel is the walkway, not the hotel). */
const THINGS = Object.freeze([
  "walkway", "skywalk", "aqueduct", "viaduct", "bridge", "dam", "levee", "canal", "tunnel", "subway", "monorail", "roller coaster", "ferris wheel",
  "crane", "oil rig", "drilling rig", "oil platform", "platform", "reactor", "nuclear plant", "power plant", "refinery", "chemical plant", "factory", "plant", "mine", "pipeline",
  "silo", "water tower", "gas holder", "tank", "space shuttle", "shuttle", "rocket", "airship", "airliner", "airplane", "aircraft", "submarine", "submersible", "ferry", "ocean liner", "tanker",
  "ship", "locomotive", "train", "railway", "stadium", "arena", "skyscraper", "tower", "condominium", "apartment building", "condo", "mall", "department store", "store", "hotel", "theater", "theatre",
  "school", "hospital", "parking garage", "building", "roof", "dome", "bunker", "airport", "port", "elevator", "island", "road", "highway", "rig",
]);
/** A picture noun CLIP knows better than the topic's own word. */
const AS = Object.freeze(/** @type {Record<string, string>} */ ({ skywalk: "walkway", condominium: "apartment building", condo: "apartment building", mall: "shopping mall", store: "store building", platform: "oil platform", rig: "oil rig", "drilling rig": "oil rig", plant: "factory", reactor: "nuclear reactor", shuttle: "space shuttle", mine: "mine", tank: "storage tank" }));

/** Words that say the subject failed (a disaster), not only that it was built (a megaproject). */
const DISASTER = /\b(collaps\w*|fail(?:ure|ed|s)?|disaster|explo\w*|blow-?out|burst|breach\w*|sank|sink\w*|wreck\w*|crash\w*|derail\w*|fire|flood\w*|meltdown|fell|gave way|spill\w*|tragedy|destroy\w*|capsiz\w*|landslides?|iceberg|wiped (?:away|out)|disintegrat\w*)\b/gi;

/**
 * Subjects whose NAME says neither what the thing is nor that it failed. The Deepwater Horizon, whose crew talks on the
 * ship's "bridge", was judged as a collapsed bridge (23 Dec). First match wins; a name not here is read from the narration.
 */
const NAMED = Object.freeze(/** @type {[RegExp, string, boolean][]} */ ([
  [/deepwater horizon|macondo|piper alpha|alexander kielland|ocean ranger|ixtoc/i, "oil rig", true],
  [/chernobyl|fukushima|three mile island|windscale/i, "nuclear reactor", true],
  [/\bchallenger\b|\bcolumbia (?:disaster|shuttle)|shuttle columbia/i, "space shuttle", true],
  [/titanic|costa concordia|lusitania|edmund fitzgerald|andrea doria|el faro|\bvasa\b|\bsewol\b|\bestonia\b/i, "ship", true],
  [/exxon valdez|torrey canyon|amoco cadiz/i, "oil tanker", true],
  [/\bkursk\b|uss thresher|\btitan sub/i, "submarine", true],
  [/hindenburg|\br101\b/i, "airship", true],
  [/bhopal|flixborough|seveso/i, "chemical plant", true],
  [/vajont|malpasset|banqiao|\bteton\b|st\.? francis dam|south fork dam|johnstown|brumadinho|mariana dam/i, "dam", true],
  [/aberfan/i, "coal waste landslide", true],
  [/sampoong|rana plaza|ronan point|grenfell|champlain towers/i, "building", true],
  [/katrina|new orleans levee/i, "levee", true],
  [/big dig/i, "tunnel", false],
  [/international space station/i, "space station", false],
  [/burj khalifa|empire state building|chrysler building/i, "skyscraper", false],
]));
/** @param {string} topic */
const named = (topic) => NAMED.find(([name]) => name.test(String(topic ?? "")));

/** @param {string} w */
const re = (w) => new RegExp(`\\b${w.replace(/ /g, "[ -]")}(?:e?s)?\\b`, "gi");

/**
 * What broke (or was built), as a plain picture noun: from the topic's own words, else the thing the narration says most. Pure.
 * @param {string} topic @param {string} [narration]
 */
export function subjectNoun(topic, narration = "") {
  const head = String(topic ?? "").split(",")[0];
  const hit = THINGS.find((w) => re(w).test(head));
  if (hit) return AS[hit] ?? hit;
  const known = named(topic);
  if (known) return known[1];
  const text = String(narration ?? "");
  const counted = THINGS.map((w) => ({ w, n: (text.match(re(w)) ?? []).length })).filter((x) => x.n >= 3).sort((a, b) => b.n - a.n);
  if (counted.length) return AS[counted[0].w] ?? counted[0].w;
  const kind = KINDS.map((k) => ({ id: k.id, n: (text.match(k.say) ?? []).length })).sort((a, b) => b.n - a.n)[0];
  return kind && kind.n >= 2 ? /** @type {Record<string, string>} */ ({ tower: "skyscraper", rail: "train", offshore: "oil platform", nuclear: "nuclear reactor" })[kind.id] ?? kind.id : "structure";
}

const STATES = /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)\b/gi;
/**
 * Is a picture of a namesake somewhere else? "Hoover Dam Ohio" is a real dam, and not the one between Nevada and Arizona.
 * Only when the film says its own state and the picture's title says only others. Pure.
 * @param {string} title @param {string} topic @param {string} narration
 */
export function elsewhere(title, topic, narration) {
  const names = (/** @type {string} */ x) => new Set((String(x ?? "").match(STATES) ?? []).map((w) => w.toLowerCase()));
  const ours = names(`${topic} ${narration}`), theirs = [...names(title)];
  return ours.size > 0 && theirs.length > 0 && !theirs.some((w) => ours.has(w));
}

/** Did the subject fail? The topic says it, or the narration says it often: the disaster scripts say it 4 to 17 times in a
 * thousand words, so a long film about a dam that stands is not a disaster for naming three old floods. @param {string} topic @param {string} [narration] */
export function isDisaster(topic, narration = "") {
  if ((String(topic ?? "").match(DISASTER) ?? []).length) return true;
  if (named(topic)) return Boolean(named(topic)?.[2]);
  const n = (String(narration ?? "").match(DISASTER) ?? []).length;
  return n >= 3 && (1000 * n) / Math.max(1, String(narration).split(/\s+/).length) >= 3;
}

/** A thing that broke, or people it killed: what a film where nothing failed does not say. */
const HARM = /\b(collaps\w*|fail(?:ure|ed|s)?|disaster|explo\w*|blow-?out|burst|breach\w*|sank|sink(?:ing|s)?|capsiz\w*|wreck(?:ed|age)?|derail\w*|meltdown|gave way|tragedy|destroyed|died|killed)\b/gi;

/** Danger told in a film's opening: a near miss (a dam that almost went) is not a calm building story, though little of it failed. */
const PERIL = /\b(fell|shook|shaking|trembl\w*|broke|cracks?|cracked|danger\w*|threat\w*|undermin\w*|washed away|nearly|almost lost|holes?|warning\w*|evacuat\w*)\b/gi;

/**
 * A megaproject where nothing failed (a viaduct that opened, a tunnel that holds): no disaster word in the topic, and the
 * narration says fewer than two words of harm, or (a long film) under one in 500 words. Unsure is false, so a disaster
 * film never loses its wording. A death during building is not a failure of the thing. Pure.
 * @param {string} topic @param {string} [narration]
 */
export function nothingFailed(topic, narration = "") {
  const text = String(narration ?? "");
  if (!text.trim() || (String(topic ?? "").match(DISASTER) ?? []).length) return false;
  if ((text.slice(0, 1200).match(PERIL) ?? []).length >= 3) return false;
  return (text.match(HARM) ?? []).length < Math.max(2, text.split(/\s+/).length / 500);
}

/**
 * What the eyes are asked: pictures of the moment itself against the dull pictures an archive is full of. Pure.
 * @param {string} noun @param {boolean} disaster
 * `where` / `ground` then say WHERE in a chosen picture the thing itself is, against sky, water and trees.
 * @returns {{ yes: string[], no: string[], where: string[], ground: string[] }}
 */
export function momentPrompts(noun, disaster) {
  const a = /^[aeiou]/i.test(noun) ? "an" : "a";
  const yes = disaster
    ? [`${a} ${noun} collapsing`, `a dramatic photo of a destroyed ${noun}`, `a catastrophic ${noun} failure at the moment it happens`, `wreckage of a collapsed ${noun}`]
    : [`a gigantic ${noun} seen from the air`, `a dramatic photo of a huge ${noun}`, `an enormous ${noun} under construction, tiny workers beside it`, `an awe-inspiring engineering megaproject, ${noun}`];
  const no = ["an ordinary house", "people talking in an office", "a printed page of text", "a title card with words", "an empty landscape", "a portrait of a person", "a street with parked cars", "a map", "a technical drawing", "an animal", "a calm photo with nothing happening", "trees", "a crowd at a ceremony", "a television logo"];
  if (disaster) no.push("a construction site", `an intact ${noun} on a calm day`);
  const where = disaster ? [`the broken part of ${a} ${noun}`, `a wrecked ${noun}`, "twisted wreckage and debris", "an explosion or a breach"] : [`${a} ${noun}`, `the top of a huge ${noun}`, "a giant machine or structure"];
  const ground = ["the sky and clouds", "calm water", "waves", "trees and grass", "bare ground", "a road", "a plain wall", "darkness"];
  return { yes, no, where, ground };
}

/** @param {string} x */
const decoded = (x) => { try { return decodeURIComponent(x); } catch { return x; } };
/** @param {string} x */
const flat = (x) => ` ${String(x ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/**
 * Does a picture's OWN record name the event? Its title, its archive's description, its page and its categories count.
 * Our words never do (`brief`, the search text, the narration): that is how a Hoover Dam photograph became the Teton
 * film's thumbnail on 21 Dec. A topic nobody banked must be named by all of its own words, and by the thing itself when
 * that name is a single word ("Teton" alone is a mountain range). Pure.
 * @param {{ title?: string, sourceTitle?: string, description?: string, caption?: string, sourcePageUrl?: string, page?: string, url?: string, mediaUrl?: string, tags?: string[], categories?: string[] }} record
 * @param {string} topic @param {any} [seed] the topic's bank seed (render/voice-thumbnails.mjs topicSeed)
 */
export function onRecord(record, topic, seed) {
  const r = record ?? {};
  const pages = [r.sourcePageUrl, r.page].map((x) => decoded(String(x ?? "")));
  const text = flat([r.sourceTitle, r.title, r.description, r.caption, ...pages, ...(r.tags ?? []), ...(r.categories ?? [])].filter(Boolean).join(" "));
  if (seed) {
    // Its bank also holds the story's other structures ("Bonnet Carre 1-13-16 - 079" was 8 of Old River's 14 best moments).
    if (otherOfTopic(text, topic)) return false;
    if ((seed.mustSay ?? []).length) return assetOnTopic({ title: [r.sourceTitle, r.title].filter(Boolean).join(" "), caption: r.caption, description: r.description, sourceUrl: pages.filter(Boolean).join(" "), categories: [...(r.tags ?? []), ...(r.categories ?? [])] }, seed);
    if ([seed.title, ...(seed.aliases ?? []), String(seed.id ?? "").replace(/-/g, " ")].some((n) => flat(n).trim() && text.includes(flat(n)))) return true;
    return false;
  }
  const { name } = topicKeys(topic);
  if (!name.length || !name.every((w) => text.includes(` ${w} `))) return false;
  if (name.length > 1) return true;
  const noun = String(topic).split(",")[0].toLowerCase().match(/[\p{L}]+/gu)?.filter((w) => THINGS.includes(w)) ?? [];
  return noun.some((w) => re(w).test(text)) || (text.match(DISASTER) ?? []).length > 0;
}

/** One original archive recording may have many separately downloaded
 * excerpts. Its timestamp fragment is not a different source.
 * @param {any} m */
export function momentSourceFamily(m) {
  const page=String(m?.page??m?.sourcePageUrl??m?.url??"");
  try {
    const u=new URL(page);u.hash="";
    for(const k of ["t","start","end","time","timestamp"])u.searchParams.delete(k);
    return u.toString();
  } catch { return page.split("#")[0]; }
}

/** A disaster's own active event or immediate rescue is a better candidate
 * for the scarce eye-sampling slots than a high-resolution press briefing,
 * satellite overview or a planned later response. This ranks archive
 * descriptions for inspection only; decoded frames still decide the moment.
 * @param {any} p */
function incidentTier(p){
  const primary=String(p.caption??p.title??"").split(/(?<=[.!?])\s+|;/)[0]??"";
  const title=String(p.title??"");
  const text=`${title} ${primary}`;
  if(/\b(?:press briefing|press conference|take your questions|satellite|space[- ]based|orbital|MODIS|controlled (?:oil )?(?:burn|fire)|flaring|flare burning|oil skimmer|skimming|cleanup|clean[- ]up|spill response|oil sheen|oil slick|memorial|anniversary|before (?:the )?(?:failure|collapse|explosion|disaster))\b/i.test(text))return 3;
  // Keep active failure ahead of downstream damage. Actual Teton's second
  // clip is the flood pouring through the breach, not flooded houses.
  if(/\b(?:flooded houses|homes under flood|homes damaged|wreckage|after (?:the )?(?:failure|collapse|event|disaster)|aftermath)\b/i.test(text))return 1;
  if(/\b(?:rescu\w*|evacuat\w*|survivors?|hoist\w*|burning|burns|flames?|on fire|fire boats?|breach\w*|collapsed|collapsing|gave way|flooding|flood pouring|water (?:pouring|rushing|surging)|broke through|exploded|sank|crashed)\b/i.test(primary+" "+title))return 0;
  if(/\b(?:oil spill|investigation|response)\b/i.test(text))return 3;
  return 2;
}

/**
 * Every picture and film of the event the run already found (its search answers and the topic's bank): each file once,
 * only what its own record names, never something made. Pure.
 * @param {any[]} found candidates (documentary media: mediaUrl, kind) and bank entries (url, still) in any shape
 * @param {{ topic: string, seed?: any, stills?: number, films?: number }} o
 * @returns {{ stills: any[], films: any[] }}
 */
export function momentSources(found, o) {
  /** @type {Map<string, any>} */
  const byUrl = new Map();
  for (const c of found ?? []) {
    const url = String(c?.mediaUrl ?? c?.url ?? "");
    if (!url || byUrl.has(url.split("?")[0]) || !onRecord({ ...c, url: undefined }, o.topic, o.seed)) continue;
    if (c.ai || c.origin === "owner-library" || !["photo", "film-frame"].includes(pictureKind({ title: c.title, description: c.description ?? c.caption, tags: c.tags, license: typeof c.licence === "string" ? c.licence : c.licence?.name }))) continue;
    const video = c.kind === "video" || (c.kind === undefined && c.still === false) || /\.(mp4|webm|ogv|mov)(\?|$)/i.test(url);
    byUrl.set(url.split("?")[0], {
      kind: video ? "video" : "image", url, title: String(c.title ?? ""), page: String(c.sourcePageUrl ?? c.page ?? ""), creator: String(c.creator ?? c.licence?.creator ?? ""), ...(c.date ? { date: String(c.date).slice(0, 40) } : {}),
      license: String(typeof c.licence === "string" ? c.licence : c.licence?.name ?? c.license ?? ""), width: Number(c.width) || 0, height: Number(c.height) || 0, seconds: Number(c.durationSeconds) || 0,
      // Preserve the archive's actual record: an old newsreel can have a generic title
      // and name the event only in its own description. Never substitute the scene brief.
      ...(c.description ? { description: String(c.description).slice(0, 4000) } : {}),
      ...(c.caption ? { caption: String(c.caption).slice(0, 1000) } : {}),
      ...(Array.isArray(c.tags) ? { tags: c.tags.map(String).slice(0, 40) } : {}),
      ...(Array.isArray(c.categories) ? { categories: c.categories.map(String).slice(0, 40) } : {}),
    });
  }
  const all = [...byUrl.values()];
  const role = (/** @type {any} */ p) => ({ event: 0, detail: 1, place: 2 })[pictureRole({ title: p.title }, o.topic).role];
  const disaster=isDisaster(o.topic);
  const movies=all.filter(p=>{
    // Quoted or unknown rights cannot supply a release-ready opening. Do
    // not spend the eye-sampling budget downloading those videos.
    if(p.kind!=="video")return false;
    const rights=checkLicense({license:p.license});
    return (rights.safe||String(p.license).toUpperCase()==="PD")&&(!rights.needsAttribution||(p.creator&& !/^(?:unknown|uncredited|anonymous|n\/a)$/i.test(p.creator.trim())));
  }).sort((a,b)=>
    (disaster?incidentTier(a)-incidentTier(b):0)||role(a)-role(b)||b.width-a.width);
  /** @type {any[]} */
  const selected=[];
  const families=new Set();
  // Within each priority class prefer a different original recording. If
  // there is only one, keep the other eligible excerpts, not unrelated media.
  for(const tier of disaster?[0,1,2,3]:[0]){
    const group=movies.filter(p=>!disaster||incidentTier(p)===tier);
    const repeat=[];
    for(const p of group){const k=momentSourceFamily(p);if(k&&families.has(k))repeat.push(p);else{selected.push(p);families.add(k);}}
    selected.push(...repeat);
  }
  return {
    stills: all.filter((p) => p.kind === "image").sort((a, b) => role(a) - role(b) || b.width - a.width).slice(0, o.stills ?? 80),
    films:selected.slice(0,o.films??3),
  };
}

/**
 * The film's opening moment: moving footage of the event, the surest first; null when the event has none. Pure.
 * @param {any} moments run/moments.json @param {number} [need] seconds of clip the opening shot plays
 */
export function openingMoment(moments, need = 3) {
  const list = (moments?.moments ?? []).filter((/** @type {any} */ m) => m.kind === "video" && Number(m.score) >= MOMENT.sure)
    .map((/** @type {any} */ m) => ({ m, sourceIn: momentWindow(m, need) })).filter((/** @type {any} */ x) => x.sourceIn !== null);
  if (!list.length) return null;
  const { m, sourceIn } = [...list].sort((a, b) => b.m.score - a.m.score)[0];
  return { ...m, sourceIn };
}

/** A checked moment must actually lie inside the opening's source window.
 * Unknown/short duration, negative or past-end frame time never earn a slot.
 * @param {any} m @param {number} need @returns {number | null}
 */
export function momentWindow(m, need) {
  const at = m?.at, end = m?.seconds;
  if (![at, end, need].every((x) => typeof x === "number" && Number.isFinite(x)) || at < 0 || end <= 0 || at >= end || need <= 0 || need > end) return null;
  const sourceIn = Math.max(0, Math.min(end - need, Math.round((at - Math.min(1, need / 3)) * 100) / 100));
  return sourceIn <= at && at < sourceIn + need && sourceIn + need <= end + 1e-6 ? sourceIn : null;
}

/** A moment the eyes are sure of: the share of the answer that went to "the failure itself" (0-1). */
export const MOMENT = Object.freeze({ sure: 0.6, usable: 0.35, keep: 14 });
