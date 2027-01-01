/**
 * J2: the picture search is topic-locked.
 *
 * Hyatt film 477c6f27 (run 47621529965): of 16 distinct pictures, most were about something else (chairs, a flood, the I-35W bridge,
 * a Zoom meeting, a Finnish police building, the Hyatt in COLUMBUS). A search result is accepted only when its own words (title,
 * description, tags, the path of its page) name the film's subject: the topic's entities and place and year, or its failure mechanism.
 * A line with no such picture gets the mechanism diagram or a designed card, never an off-topic picture.
 * Data first: the lock is read from a topic pack (title, aliases, first timeline step, mechPreset), so any niche or topic works.
 * Pure.
 */
import { OFFICIAL_VISIT, wrongPlace } from "./place-guard.mjs";
const STOP = new Set("the a an and or of to in on at for by with from as is was were be this that its it into over under after before during while which who what when where why how not no but their his her our your you we they he she i".split(" "));
/** Words that say a picture shows the event itself (wreckage, collapse), not only the building. */
const EVENT = /\b(collaps\w*|disaster|wreck\w*|debris|rubble|rescue|victims?|investigation|failure|failed|fell|fall|crash\w*|catastroph\w*|accident)\b/i;
/** Kinds of event and of thing that name no one subject by themselves (stems). */
const KIND_ONLY = new Set("flood fire explosion collapse disaster accident failure crash derailment wreck spill dam bridge tower mine storm earthquake".split(" "));
/** Words of a failure's structure that no stock picture of "a building" has. */
const STOCK_ONLY = /\b(chairs?|furniture|meeting|zoom|conference|business|marketing|insurance|leadership|concept|3d|isolated|vector|clipart|logo|icon)\b/i;

/**
 * Engineering things a line may name and a general picture may show: a drilling rig, a refinery, a spillway. With the lock on, the
 * Deepwater film (run 51461947355) refused every picture that did not name Deepwater or Macondo, so no drill floor, refinery or
 * control room was offered for 30 minutes of drilling and clean-up photographs stood in; the best film so far (Teton) had no lock
 * and 112 shots of general engineering footage.
 */
const THINGS = new Set("rig drill drilling driller offshore oil gas well wellhead platform refinery pipeline derrick crane pump valve pipe casing cement mud blowout preventer seabed pontoon thruster lifeboat helicopter ship vessel tanker barge engine generator turbine reactor boiler tank furnace gauge pressure control dam spillway reservoir embankment canyon levee canal lock sluice gate tunnel shaft mine excavator bulldozer dredge bridge girder truss cable tower pier deck pylon beam column rivet bolt weld steel iron concrete scaffold foundation bedrock rock soil clay sand crack leak seepage erosion railway railroad train locomotive track signal runway aircraft hangar rocket launch shipyard hull propeller dock harbor harbour port welder welding engineer blueprint walkway elevator skyscraper roof factory plant grain silo chemical".split(" "));
/** Too wide to name a thing by themselves: "oil, gas, industry" is a picture of nothing in particular. */
const WIDE = new Set("oil gas well rock soil clay sand mud steel iron concrete control pressure crack leak engineer engine chemical ship vessel port dock harbor harbour deck plant factory roof".split(" "));
/** A picture that says it shows a disaster shows somebody's: without the film's own name it is another one. */
const SOME_DISASTER = /\b(collaps\w*|disaster|wreck\w*|debris|rubble|rescue\w*|victims?|crash\w*|catastroph\w*|accident|explo\w+|on fire|burning|blaze|sinking|spill(?:ed)?|memorial)\b/i;

/** @param {unknown} s @returns {string[]} lower-case word stems (a trailing s dropped) */
export function stems(s) {
  return [...new Set(String(s ?? "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w)))];
}

/** A title without the words for what happened to it: "deepwater horizon oil spill" -> "deepwater horizon". "" when under two words are left. @param {string} title */
function ownName(title) {
  const w = String(title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ");
  while (w.length && /^(?:collapse|explosion|disaster|fire|failure|flood|spill|oil|accident|crash|blast|sinking|derailment|1[5-9]\d\d|20\d\d)$/.test(w[w.length - 1])) w.pop();
  return w.length > 1 ? w.join(" ") : "";
}

/**
 * @typedef {{ entities: string[], place: string[], years: string[], mechanism: string[], phrases: string[], excluded?: { match: string, why: string }[], placeText?: string, things?: string[], shared?: { name: string, with: string[] }, region?: string }} TopicLock
 */

/**
 * The lock of one topic, from its pack. Null when the pack names nothing to lock on.
 * @param {any} pack @param {Record<string, { words: string[] }>} [mechs] the failure-mechanism words by preset (render/graphics/pack-mechanism.mjs PACK_MECH)
 * @param {string} [topicText] the topic as typed ("Hyatt Regency walkway collapse, Kansas City, 1981"): its place and year join the lock
 * @param {string} [narration] the film's own words: the engineering things they name are the general pictures the film may show
 * @returns {TopicLock | null}
 */
export function topicLockFor(pack, mechs = {}, topicText = "", narration = "") {
  if (!pack) return null;
  const title = String(pack.title ?? pack.topic ?? "");
  const aliases = Array.isArray(pack.shotScript?.aliases) ? pack.shotScript.aliases.map(String) : [];
  const first = String(pack.timeline?.[0]?.text ?? "");
  const entities = stems([title, ...aliases].join(" "));
  // "in Kansas City, Missouri": the place the first line of the story names.
  const placeText = String(pack.placeText ?? "") || (/\b(?:in|at|near|outside)\s+((?:[A-Z][a-z]+)(?:\s+[A-Z][a-z]+){0,2}(?:,\s*[A-Z][a-z]+)?)/.exec(first)?.[1] ?? "");
  // The typed topic: "..., Kansas City, 1981" names the place after a comma and the year.
  const typed = String(topicText ?? "").split(",").map((x) => x.trim()).slice(1).filter((x) => x && !/^\d{4}$/.test(x)).join(" ");
  const place = stems(`${placeText} ${typed}`);
  const years = [...new Set(`${title} ${aliases.join(" ")} ${first} ${topicText ?? ""}`.match(/\b(?:1[5-9]|20)\d\d\b/g) ?? [])];
  const mechanism = (mechs[pack.mechPreset]?.words ?? []).map(String);
  const phrases = [title, ...aliases].map((p) => String(p).toLowerCase().replace(/^the\s+/, "").trim()).filter((p) => p.includes(" "));
  // A title made only of the kind of event ("Flood") names no subject: locked to it, the film refused its own "Old River Control
  // Structure" photographs and took whatever said "flood" (run 51360071052, 208 refused).
  if (!entities.filter((e) => !KIND_ONLY.has(e)).length && !mechanism.length) return null;
  // Pictures the owner's boss has seen and refused for this topic (a flag; nothing is deleted from any bank).
  const excluded = (Array.isArray(pack.excluded) ? pack.excluded : []).filter((/** @type {any} */ x) => x?.match).map((/** @type {any} */ x) => ({ match: String(x.match), why: String(x.why ?? "excluded") }));
  // A name many places carry ("Buffalo Creek"), and the words that make it this one (engine/src/bank-seed-auto.mjs sharedName).
  const shared = pack.sharedName?.name ? { name: String(pack.sharedName.name).toLowerCase(), with: (pack.sharedName.with ?? []).map((/** @type {any} */ w) => String(w).toLowerCase()) } : null;
  const things = stems(narration).filter((w) => THINGS.has(w));
  return { entities, place, years, mechanism, phrases, ...(things.length ? { things } : {}), placeText: `${placeText} ${typed} ${title}`.replace(/\s+/g, " ").trim(), ...(excluded.length ? { excluded } : {}), ...(shared ? { shared } : {}), ...(pack.region ? { region: String(pack.region) } : {}) };
}

/**
 * Does this candidate's own text name the film's subject? Returns the verdict and the reason (for the report).
 * Accepted when: (a) the place AND at least one entity appear; or (b) two entities plus an event word or the year; or (c) two mechanism words plus one entity.
 * or (d) two of the engineering things the narration names, one of them definite (a derrick, not "oil"), on a picture that claims no disaster and names no other place: a general picture.
 * A generic stock word (chairs, meeting, concept ...) never saves a candidate that fails these.
 * @param {{ title?: string, caption?: string, description?: string, tags?: string[] | string, sourcePageUrl?: string, source?: string, mediaUrl?: string, url?: string }} c
 * @param {TopicLock | null} lock
 * @returns {{ ok: boolean, why: string }}
 */
export function topicLocked(c, lock) {
  if (!lock) return { ok: true, why: "no lock" };
  const raw = [c.title, c.caption, c.sourcePageUrl, c.mediaUrl, c.url].filter(Boolean).join(" ");
  const bar = (lock.excluded ?? []).find((x) => raw.includes(x.match));
  if (bar) return { ok: false, why: `excluded: ${bar.why}` };
  // A picture that names another city, state or country than the topic's is not this event's, even from the topic's own bank.
  const wp = lock.placeText ? wrongPlace(c, lock.placeText) : null;
  if (wp?.wrong) return { ok: false, why: `wrong place: ${wp.why}` };
  if (OFFICIAL_VISIT.test(String(c.title ?? ""))) return { ok: false, why: "an official's visit, not the event" };
  if (c.source === "topic-pack" || c.source === "topic-bank") return { ok: true, why: "the topic's own bank picture" };
  const page = String(c.sourcePageUrl ?? "");
  let path = "";
  try { path = decodeURIComponent(new URL(page).pathname.replace(/\.(jpe?g|png|webm|ogv|mp4|webp|gif|tiff?)$/i, "")).replace(/[-_/:.]+/g, " "); } catch { path = ""; }
  const text = [c.title, c.caption, c.description, Array.isArray(c.tags) ? c.tags.join(" ") : c.tags, path].filter(Boolean).join(" ");
  const low = text.toLowerCase();
  if (lock.shared && low.includes(lock.shared.name) && !lock.shared.with.some((w) => low.includes(w))) return { ok: false, why: `a "${lock.shared.name}", but nothing says it is this one` };
  // Another thing that carries the name in the same state ("Buffalo Creek Bridge, U.S. Route 19, West Virginia") is not the story either.
  const thing = lock.shared && new RegExp(`${lock.shared.name.replace(/[^a-z0-9 ]/g, ".")} (bridge|church|school|farm|park|cemetery|golf|hotel|mall|trail|lock|station|road|library|museum)\\b`).exec(low)?.[0];
  if (thing && !lock.phrases.some((p) => p.includes(thing)) && !lock.years.some((y) => low.includes(y)) && !EVENT.test(text) && !/\b(destroy\w*|wash\w*|ruin\w*|damag\w*)\b/.test(low)) return { ok: false, why: `"${thing}" is another thing of that name` };
  const have = new Set(stems(text));
  // The words of a shared name count only together: "Willow Tree Farm, Sunk Island" is no Willow Island.
  const apart = new Set(lock.shared && !low.includes(lock.shared.name) ? stems(lock.shared.name) : []);
  const hits = lock.entities.filter((e) => have.has(e) && !apart.has(e));
  const place = lock.place.filter((p) => have.has(p) && !apart.has(p));
  const mech = lock.mechanism.map((m) => stems(m)[0]).filter((m) => m && have.has(m));
  const year = lock.years.some((y) => have.has(y));
  const phrase = lock.phrases.find((p) => text.toLowerCase().includes(p));
  const event = EVENT.test(text);
  // A place of the topic is named by all its words ("kansas" and "city"), or by its first (distinctive) word
  const placed = lock.place.length > 0 && place.length > 0 && (place.length >= 2 || place[0] === lock.place[0]);
  // One word may not prove both: "surfside" is the subject and the place of the Surfside collapse, so every Surfside on earth passed.
  const beyond = hits.some((h) => !place.includes(h)) || (place.length >= 2 && hits.length >= 1) || event;
  if (placed && hits.length >= 1 && beyond) return { ok: true, why: `place ${place.join(" ")} + ${hits.join(" ")}` };
  if (hits.length >= 2 && (event || year)) return { ok: true, why: `${hits.join(" ")} + ${event ? "the event" : "the year"}` };
  // The subject's own full name in a row ("Deepwater Horizon", "Teton Dam") is the subject: "Deepwater Horizon offshore drilling unit on
  // fire" was refused for naming no "collapse" and no year (49 of the 357 picks of run 51534959760).
  const flat = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  const named = lock.phrases.map(ownName).find((n) => n && flat.includes(` ${n} `));
  if (named) return { ok: true, why: `names "${named}"` };
  if (phrase && (placed || event || year)) return { ok: true, why: `"${phrase}" + place/event/year` };
  if (mech.length >= 2 && hits.length >= 1) return { ok: true, why: `mechanism ${mech.join(" ")} + ${hits.join(" ")}` };
  const things = (lock.things ?? []).filter((w) => have.has(w));
  if (things.length >= 2 && things.some((w) => !WIDE.has(w)) && !STOCK_ONLY.test(text) && !SOME_DISASTER.test(text)) return { ok: true, why: `general picture: ${things.slice(0, 4).join(" ")}` };
  return { ok: false, why: STOCK_ONLY.test(text) ? "generic stock picture" : hits.length ? `names ${hits.join(" ")} but not this place, year or event` : "names nothing of this topic" };
}

/**
 * The things a general picture shows, when only its things let it past the lock (rule d); null for a picture of the film's own subject.
 * @param {any} c @param {TopicLock | null} lock @returns {string[] | null}
 */
export function generalThings(c, lock) {
  const r = topicLocked(c, lock);
  if (!r.ok || !r.why.startsWith("general picture: ")) return null;
  const have = new Set(stems([c.title, c.caption, c.description, Array.isArray(c.tags) ? c.tags.join(" ") : c.tags].filter(Boolean).join(" ")));
  return (lock?.things ?? []).filter((w) => have.has(w) && !WIDE.has(w));
}

/**
 * Footage of another KIND of event than the film's (Teton self-test run 50664149817: 9 of its 26 moving shots were Wikimedia
 * police shootout and bodycam videos in a dam-failure film; no topic was typed, so the J2 lock was off and nothing refused them).
 * A candidate whose own words (title, file name, page) say it shows a crime, combat or entertainment clip is refused unless the
 * film's own words (the line, the topic, the narration) talk about that kind of thing. Works with or without a topic lock.
 */
const FOREIGN = Object.freeze([
  {
    kind: "a crime or police shooting",
    shows: /\b(shoot[- ]?outs?|shootings?|gunfire|gunm[ae]n|gunshots?|body[- ]?cams?|body[- ]camera|police (?:pursuit|chase|shooting)|car chase|armed (?:suspects?|robbery|robber)|robbery|robbers?|murders?|homicides?|stabbings?|hostages?|carjack\w*|drive[- ]by)\b/i,
    said: /\b(police|cops?|crime|criminals?|shoot\w*|guns?|gunfire|murder\w*|robber\w*|suspects?|chase|pursuit|bodycam\w*|homicide|hostage\w*|stabb\w*)\b/i,
  },
  {
    kind: "combat or a war",
    shows: /\b(air ?strikes?|combat footage|firefights?|battlefield|insurgents?|militants?|sniper|machine ?guns?|beheading|terrorist attack)\b/i,
    said: /\b(wars?|warfare|combat|military|army|troops|soldiers?|battles?|bomb\w*|missiles?|terror\w*|attack\w*|insurg\w*|milit\w*)\b/i,
  },
  {
    kind: "entertainment, not footage",
    shows: /\b(gameplay|let'?s play|walkthrough|music video|official trailer|movie trailer|unboxing|vlog|prank|asmr|tiktok|reaction video|minecraft|fortnite|gta ?v?)\b/i,
    said: /\b(game\w*|music|songs?|trailer|movie|film premiere|vlog\w*|tiktok|minecraft|fortnite)\b/i,
  },
]);

/**
 * @param {{ title?: string, caption?: string, description?: string, tags?: string[] | string, sourcePageUrl?: string | null, mediaUrl?: string, url?: string }} c
 * @param {string} said the film's own words for this picture: its line, the topic, the narration around it
 * @returns {{ foreign: boolean, why: string }}
 */
export function foreignEvent(c, said) {
  const names = [c?.sourcePageUrl, c?.mediaUrl, c?.url].filter(Boolean).map((u) => {
    try { return decodeURIComponent(new URL(String(u)).pathname); } catch { return String(u); }
  }).join(" ");
  const text = [c?.title, c?.caption, c?.description, Array.isArray(c?.tags) ? c.tags.join(" ") : c?.tags, names].filter(Boolean).join(" ").replace(/[_/.:-]+/g, " ");
  const words = String(said ?? "");
  for (const f of FOREIGN) {
    const m = f.shows.exec(text);
    if (m && !f.said.test(words)) return { foreign: true, why: `shows ${f.kind} ("${m[0]}"), which the film never talks about` };
  }
  return { foreign: false, why: "" };
}

/**
 * The measured share of a timeline's pictures that pass the lock (distinct pictures by url).
 * @param {any[]} video @param {TopicLock | null} lock
 * @returns {{ distinct: number, onTopic: number, offTopic: number, share: number, off: { url: string, title: string, why: string }[] }}
 */
export function onTopicShare(video, lock) {
  /** @type {Map<string, any>} */
  const seen = new Map();
  for (const v of video ?? []) if (v?.type === "clip" && v.url && !seen.has(String(v.url))) seen.set(String(v.url), v);
  let on = 0;
  /** @type {{ url: string, title: string, why: string }[]} */
  const off = [];
  for (const [url, v] of seen) {
    const r = topicLocked({ title: v.sourceTitle, sourcePageUrl: v.sourcePageUrl, source: v.source }, lock);
    if (r.ok) on += 1; else off.push({ url, title: String(v.sourceTitle ?? ""), why: r.why });
  }
  return { distinct: seen.size, onTopic: on, offTopic: seen.size - on, share: seen.size ? Math.round((on / seen.size) * 100) / 100 : 0, off };
}

/**
 * Topic-locked search queries for one line: the subject with its place and year ("Hyatt Regency Kansas City 1981"), and the
 * subject with the mechanism words the line itself says ("Hyatt Regency walkway hanger rod box beam"). They go FIRST.
 * @param {TopicLock | null} lock @param {string} sentence
 * @returns {string[]}
 */
export function lockQueries(lock, sentence) {
  if (!lock) return [];
  const name = lock.phrases[1] ?? lock.phrases[0] ?? lock.entities.slice(0, 2).join(" ");
  if (!name) return [];
  const said = new Set(stems(sentence));
  const mech = lock.mechanism.filter((m) => said.has(stems(m)[0])).slice(0, 3);
  const placeWords = String(lock.place.length ? lock.place.join(" ") : "").replace(/\bkansa\b/, "kansas");
  return [...new Set([
    `${name} ${placeWords} ${lock.years[0] ?? ""}`.replace(/\s+/g, " ").trim(),
    ...(mech.length ? [`${name} ${mech.join(" ")}`] : []),
    `${name} ${placeWords} ${lock.entities.find((e) => EVENT.test(e)) ?? "collapse"}`.replace(/\s+/g, " ").trim(),
  ])];
}

/** A record of one built thing: a survey of a lock, a dam, a control house. */
const ONE_THING = /\b(?:dams?|locks?|bridges?|towers?|buildings?|house|station|works|plant|panel|test stand|intake|gates?|cathedral|capitol|church|corporation)\b/i;
/** Capitalised words that name no place or person by themselves. */
const NO_NAME = new Set("coast guard national president the and but when then there they this that these those its his her for from with what why how river rivers lake creek dam dams old new control structure flood floods water corps army engineers state states united american north south east west upper lower".split(" "));

/**
 * An archive record that is another subject's: for a topic whose names are shared with many things (its bank has `mustSay`), a
 * record that is not the topic's own may stand only when it shows no single built thing and names a person or place the film names.
 * The Old River picks of run 51360071052 held a dam in Massachusetts, a control building in Idaho, a lock at Keokuk and a NASA test
 * stand; 180 of 199 archive picks named nothing of Old River. A map or a view of the Mississippi stays.
 * A title that says the film's own structure by name ("Old River Lock", "Low Sill") is never a stranger.
 * @param {{ title?: string }} c the record @param {string} narration the film's own words @param {string[]} [own] the topic's names (its bank's title and aliases)
 * @returns {boolean}
 */
export function strangerRecord(c, narration, own = []) {
  const title = String(c?.title ?? "").replace(/_+/g, " ");
  if (!title) return false;
  const low = ` ${title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  // Its first two words together and the rest anywhere: "Old River Auxillary Control Structure" (so misspelt) is the film's
  // own; "Mississippi River ... Old Central Control Station" is not.
  if (own.some((n) => { const w = n.trim().toLowerCase().split(/\s+/); return w.length > 1 && low.includes(` ${w[0]} ${w[1]} `) && w.slice(2).every((x) => low.includes(` ${x} `)); })) return false;
  if (ONE_THING.test(title)) return true;
  const said = new Set((String(narration ?? "").match(/\b\p{Lu}\p{Ll}{3,}/gu) ?? []).map((w) => w.toLowerCase()).filter((w) => !NO_NAME.has(w)));
  if (!said.size) return false;
  return !(title.toLowerCase().match(/\p{L}{4,}/gu) ?? []).some((w) => said.has(w));
}

/** Words that say a picture shows the failure or what it left. "Flood control", "floodgate" and "flood plain" name no flood. */
const EVENT_SEEN = /\b(collaps\w*|failures?|failed|breach(?:es|ed|ing)?|explo(?:sion|de[ds]?|ding)|on fire|burning|disaster|wreck\w*|rubble|debris|aftermath|rescu\w+|evacuat\w*|destr(?:oyed|uction)|damaged?|flood(?:s|ed|ing)?(?![- ]?(?:control|gates?|ways?|plains?|walls?)))\b/i;
/** A title that shows the time before: its building, its plans. */
const EARLIER_WORK = /\b(construction|under way|plans?|design\w*|drawings?|blueprints?|groundbreaking)\b|\bbefore the\b/i;
/** A line that tells what came before the event, without naming a year. */
const TOLD_BEFORE = /\b(?:years?|months?|weeks?|decades?) (?:earlier|before|prior)\b|\blong before\b|\bbefore the (?:dam|bridge|rig|flood|collapse|failure|explosion|disaster|blowout|accident)\b|\b(?:during|under) construction\b|\b(?:was|were) (?:first )?(?:built|designed|surveyed|approved|planned)\b/i;
/** Words of a topic that name no one subject. */
const NOT_SUBJECT = new Set("the of and dam dams bridge tower building structure control rig oil gas river lake creek flood floods fire explosion collapse failure disaster spill accident crash".split(" "));
const yearsIn = (/** @type {string} */ s) => (s.match(/\b(?:1[6-9]\d\d|20\d\d)\b/g) ?? []).map(Number);

/**
 * Footage of the event or its aftermath under a line about an earlier time. The Teton film's simulation put the 1976 flood on
 * "in 1973, the rock showed its hand": three years before there was any flood to show. The event's year is the topic's own
 * ("Teton Dam failure 1976"); a topic without one has no guard. A record dated only before the event (the 1927 flood) is not
 * this event's footage, and a line that also says the event's year may show it. Pure.
 * @param {{ title?: string, caption?: string }} c the record @param {unknown} line @param {unknown} topic
 * @returns {boolean}
 */
export function eventBeforeItsTime(c, line, topic) {
  const t = String(topic ?? "");
  const year = yearsIn(t)[0];
  if (!year) return false;
  const said = String(line ?? "");
  const saidYears = yearsIn(said);
  if (saidYears.some((y) => y >= year)) return false;
  if (!saidYears.length && !TOLD_BEFORE.test(said)) return false;
  const title = String(c?.title ?? "").replace(/_+/g, " ");
  const dated = yearsIn(title);
  const ofThen = dated.some((y) => y === year || y === year + 1);
  if ((dated.length && !dated.some((y) => y >= year)) || EARLIER_WORK.test(title)) return false;
  const name = t.toLowerCase().match(/\p{L}{3,}/gu)?.filter((w) => !NOT_SUBJECT.has(w)) ?? [];
  const low = ` ${title.toLowerCase()} `;
  const named = name.length > 0 && name.every((w) => new RegExp(`\\b${w}\\b`, "u").test(low));
  return EVENT_SEEN.test(title) ? ofThen || named : ofThen && named;
}
