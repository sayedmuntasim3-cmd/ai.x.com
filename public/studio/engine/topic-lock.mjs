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
import { wrongPlace } from "./place-guard.mjs";
const STOP = new Set("the a an and or of to in on at for by with from as is was were be this that its it into over under after before during while which who what when where why how not no but their his her our your you we they he she i".split(" "));
/** Words that say a picture shows the event itself (wreckage, collapse), not only the building. */
const EVENT = /\b(collaps\w*|disaster|wreck\w*|debris|rubble|rescue|victims?|investigation|failure|failed|fell|fall|crash\w*|catastroph\w*|accident)\b/i;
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

/**
 * @typedef {{ entities: string[], place: string[], years: string[], mechanism: string[], phrases: string[], excluded?: { match: string, why: string }[], placeText?: string, things?: string[] }} TopicLock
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
  const placeText = /\b(?:in|at|near|outside)\s+((?:[A-Z][a-z]+)(?:\s+[A-Z][a-z]+){0,2}(?:,\s*[A-Z][a-z]+)?)/.exec(first)?.[1] ?? "";
  // The typed topic: "..., Kansas City, 1981" names the place after a comma and the year.
  const typed = String(topicText ?? "").split(",").map((x) => x.trim()).slice(1).filter((x) => x && !/^\d{4}$/.test(x)).join(" ");
  const place = stems(`${placeText} ${typed}`);
  const years = [...new Set(`${title} ${aliases.join(" ")} ${first} ${topicText ?? ""}`.match(/\b(?:1[5-9]|20)\d\d\b/g) ?? [])];
  const mechanism = (mechs[pack.mechPreset]?.words ?? []).map(String);
  const phrases = [title, ...aliases].map((p) => String(p).toLowerCase().replace(/^the\s+/, "").trim()).filter((p) => p.includes(" "));
  if (!entities.length && !mechanism.length) return null;
  // Pictures the owner's boss has seen and refused for this topic (a flag; nothing is deleted from any bank).
  const excluded = (Array.isArray(pack.excluded) ? pack.excluded : []).filter((/** @type {any} */ x) => x?.match).map((/** @type {any} */ x) => ({ match: String(x.match), why: String(x.why ?? "excluded") }));
  const things = stems(narration).filter((w) => THINGS.has(w));
  return { entities, place, years, mechanism, phrases, ...(things.length ? { things } : {}), placeText: `${placeText} ${typed} ${title}`.replace(/\s+/g, " ").trim(), ...(excluded.length ? { excluded } : {}) };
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
  if (c.source === "topic-pack" || c.source === "topic-bank") return { ok: true, why: "the topic's own bank picture" };
  const page = String(c.sourcePageUrl ?? "");
  let path = "";
  try { path = decodeURIComponent(new URL(page).pathname.replace(/\.(jpe?g|png|webm|ogv|mp4|webp|gif|tiff?)$/i, "")).replace(/[-_/:.]+/g, " "); } catch { path = ""; }
  const text = [c.title, c.caption, c.description, Array.isArray(c.tags) ? c.tags.join(" ") : c.tags, path].filter(Boolean).join(" ");
  const have = new Set(stems(text));
  const hits = lock.entities.filter((e) => have.has(e));
  const place = lock.place.filter((p) => have.has(p));
  const mech = lock.mechanism.map((m) => stems(m)[0]).filter((m) => m && have.has(m));
  const year = lock.years.some((y) => have.has(y));
  const phrase = lock.phrases.find((p) => text.toLowerCase().includes(p));
  const event = EVENT.test(text);
  // A place of the topic is named by all its words ("kansas" and "city"), or by its first (distinctive) word
  const placed = lock.place.length > 0 && place.length > 0 && (place.length >= 2 || place[0] === lock.place[0]);
  if (placed && hits.length >= 1) return { ok: true, why: `place ${place.join(" ")} + ${hits.join(" ")}` };
  if (hits.length >= 2 && (event || year)) return { ok: true, why: `${hits.join(" ")} + ${event ? "the event" : "the year"}` };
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
