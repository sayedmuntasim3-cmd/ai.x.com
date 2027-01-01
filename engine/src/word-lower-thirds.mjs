/**
 * C3: the picture matches the word.
 *
 * Three rules, planned in code and measured on the film's own timeline:
 *  - a shot starts on the word it shows (the captions' word timings already say where every word is, so a cut
 *    within a breath of a word start is moved onto it — never more than `MAX_SNAP` seconds, and never so far
 *    that the shot before it loses its last word);
 *  - a named person, place, date or number gets a lower-third at the word that says it (the renderer already
 *    draws a clip's `title` as the lower-left text box, so the plan is a title on the shot, not a new drawing);
 *  - a place named where the film has a map point puts that place on the map card the renderer already draws.
 *
 * And the number the film is held to: the share of shots whose picture record (its own title, source title and
 * chip) shares a content word with the words spoken under it. Below `WORD_MATCH_FLOOR` percent the release gate
 * stops the film. Pure.
 */

/** A cut is only moved this far onto a word: a bigger distance is an edit, not a snap. */
export const MAX_SNAP = 0.7;
/** The share of picture shots that must show a word they speak before a film is released. */
export const WORD_MATCH_FLOOR = 80;

const STOP = new Set("the a an and or but of to in on at by for from with that this these those it its is are was were be been we us our you your he she they them their his her not no can will shall have has had who which what when where how all any so as than then there here do did does about above across against along among around into onto over under upon through throughout toward towards up down out off near past since until via within without if because while whether yet nor just too also very much many most more less".split(" "));

/** The words that carry meaning, lower case. @param {string} text */
export function contentWords(text) {
  return String(text ?? "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}\s'-]/gu, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
}

/** The words under each shot, from the captions' own timings. @param {any[]} video @param {{ start: number, end: number, text: string }[]} words */
export function wordsUnderShots(video, words) {
  const list = [...(words ?? [])].filter((w) => Number.isFinite(Number(w.start))).sort((a, b) => a.start - b.start);
  return (video ?? []).map((v) => list.filter((w) => Number(w.start) >= Number(v.start) - 0.05 && Number(w.start) < Number(v.end)));
}

/**
 * Move each cut onto the first word it already nearly starts on. A shot that begins inside a word (the common
 * case: the cut lands 0.2 s after the word began) is moved back to that word's start, and the shot before it is
 * shortened by the same amount, so no word is lost and no time is gained. Pure: returns new segments.
 * @param {any[]} video @param {{ start: number, end: number, text: string }[]} words
 * @returns {{ video: any[], moved: number }}
 */
export function snapShotsToWords(video, words, fps = 30) {
  const sorted = [...(words ?? [])].filter((w) => Number.isFinite(Number(w.start))).sort((a, b) => a.start - b.start);
  const out = (video ?? []).map((v) => ({ ...v }));
  let moved = 0;
  const frame = (/** @type {number} */ t) => Math.round(t * fps);
  for (let i = 1; i < out.length; i += 1) {
    const shot = out[i];
    const prev = out[i - 1];
    if (!Number.isFinite(Number(shot?.start)) || Number(shot.end) - Number(shot.start) < 1) continue;
    // Only inside one scene: a cut on a scene boundary is the edit's own, not a word snap. A cut the writer timed
    // by hand is an edit decision too, so it keeps its place.
    if (shot.scene !== prev.scene || shot.timed || prev.timed) continue;
    const at = Number(shot.start);
    // The cut goes to the nearby word the picture is actually about (its brief), else to the word it lands inside,
    // else to the next word it nearly starts on. Never further than MAX_SNAP.
    const record = new Set(contentWords([shot.sourceTitle, shot.chip, shot.brief].filter(Boolean).join(" ")).map((w) => w.replace(/s$/, "")));
    const near = sorted.filter((w) => Math.abs(Number(w.start) - at) <= MAX_SNAP);
    const about = near.find((w) => contentWords(w.text).some((x) => record.has(x.replace(/s$/, ""))));
    const inside = sorted.find((w) => Number(w.start) <= at && Number(w.end) > at);
    const next = sorted.find((w) => Number(w.start) >= at && Number(w.start) - at <= MAX_SNAP);
    const target = about ? Number(about.start) : inside && at - Number(inside.start) <= MAX_SNAP ? Number(inside.start) : next ? Number(next.start) : null;
    if (target === null) continue;
    // Whole frames only, and the frames move between the two shots: the edit stays frame-exact and no time changes.
    const delta = frame(target) - frame(at);
    if (delta === 0) continue;
    const prevStart = frame(Number(prev.start));
    const shotEnd = frame(Number(shot.end));
    const cut = frame(at) + delta;
    if (cut - prevStart < 1 || shotEnd - cut < 1) continue;
    // Only the cut moves: both shots' frames are measured again from their own times, so the scene keeps its length.
    prev.frames = cut - prevStart;
    prev.end = cut / fps;
    shot.frames = shotEnd - cut;
    shot.start = cut / fps;
    moved += 1;
  }
  return { video: out, moved };
}

const bare = (/** @type {any} */ w) => String(w?.text ?? "").replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}%]+$/gu, "").replace(/['’]s$/i, "");
/** "St. Francis", "J. David Rogers", "Dr. Smith": the dot belongs to the name, not to the sentence (St. Francis film: "St" and "J" stood alone on screen). */
const SHORT = /^(?:St|Mt|Ft|Mr|Mrs|Ms|Dr|Prof|Gen|Col|Capt|Lt|Sgt|[A-HJ-Z])\.$/;
const short = (/** @type {any} */ w) => SHORT.test(String(w?.text ?? "").trim());
/** The word closes its sentence, or its phrase. */
const stops = (/** @type {any} */ w) => !short(w) && /[.!?]["”’)]*$/.test(String(w?.text ?? "").trim());
const pauses = (/** @type {any} */ w) => !short(w) && /[.!?,;:]["”’)]*$/.test(String(w?.text ?? "").trim());
const MONTH = /^(January|February|March|April|May|June|July|August|September|October|November|December)$/;
const DAY = /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$/;
/** Capitalised, yet no name to put on screen alone: the speaker, a nationality, a bare office. */
const NO_NAME = /^(I|I'm|I'd|I'll|I've|It|American|British|Canadian|German|French|English|Congress|House|Senate|Bureau|Government|State|States|Interior|God)$/;
/** Words that never belong inside a name, so a capitalised run ends before them ("Geology The"). */
const NOT_IN_NAME = /^(The|A|An|It|In|At|On|Of|To|And|But|So|By|For|From|Near|That|This|They|Their|He|She|We|I|What|When|Where|Why|How|If|As|Then|There|These|Those|His|Her|Its|Our|You|Your|Not|No|Or)$/;
/** What a number counts, when the words say it: "80 billion gallons", "114 died". */
const COUNT_END = new Set("and or but of to in on at by for from with that this the a an is are was were be been had has have would could which who after before than then as into over under it they".split(" "));

/** The words a film writes with a small letter, and those it capitalises inside a sentence (so they are names). @param {any[]} words */
export function filmCapitals(words) {
  const small = new Set(), names = new Set();
  (words ?? []).forEach((w, i) => {
    const t = bare(w);
    if (/^\p{Ll}/u.test(t)) small.add(t.toLowerCase());
    else if (/^\p{Lu}/u.test(t) && i > 0 && !stops(words[i - 1])) names.add(t.toLowerCase());
  });
  return { small, names };
}

/**
 * The named things a stretch of words says, each one readable on its own: a name ("Hyatt Regency"), a full date ("June 5, 1976"), a
 * clock time, or a number with what it counts ("70 miles"). The Teton film (run 51227907365) put "So", "And", "By", "It" and a lone
 * "11" on screen: the first word of every sentence is capitalised, and only the shot's own first word was skipped.
 * @param {any[]} words the shot's words @param {{ before?: any, capitals?: { small: Set<string>, names: Set<string> } }} [o] before: the word said just before the shot
 * @returns {{ at: number, end: number, text: string, kind: "person" | "place" | "date" | "number" }[]}
 */
export function namedMoments(words, o = {}) {
  const list = (words ?? []).filter((w) => String(w.text ?? "").trim());
  const caps = o.capitals ?? filmCapitals(list);
  /** @type {{ at: number, end: number, text: string, kind: any }[]} */
  const out = [];
  const add = (/** @type {number} */ i, /** @type {number} */ j, /** @type {string} */ text, /** @type {any} */ kind) => out.push({ at: Number(list[i].start), end: Number(list[j].end), text, kind });
  const yearOf = (/** @type {any} */ w) => /^(1[5-9]\d\d|20[0-2]\d)$/.exec(bare(w))?.[0] ?? "";
  for (let i = 0; i < list.length; i += 1) {
    const text = bare(list[i]);
    if (!text) continue;
    const prev = i ? list[i - 1] : o.before;
    const opens = !prev || stops(prev);
    if (MONTH.test(text)) {
      const day = stops(list[i]) ? "" : /^([12]?\d|3[01])(?:st|nd|rd|th)?$/i.exec(bare(list[i + 1]))?.[1] ?? "";
      const last = day ? i + 1 : i;
      const year = stops(list[last]) ? "" : yearOf(list[last + 1]);
      if (day || year) { add(i, last + (year ? 1 : 0), `${text}${day ? ` ${day}` : ""}${year ? `${day ? "," : ""} ${year}` : ""}`, "date"); i = last + (year ? 1 : 0); }
      continue;
    }
    if (DAY.test(text)) continue;
    if (yearOf(list[i])) { add(i, i, text, "date"); continue; }
    const clock = /^(1[0-2]|[1-9])[.:]([0-5]\d)$/.exec(text);
    if (clock && /^(at|by|around|about|until|before|after)$/i.test(bare(prev))) {
      const later = list.slice(i + 1, i + 4).map((w) => bare(w).toLowerCase()).join(" ");
      const half = /^in the morning|^a\.?m\b/.test(later) ? " a.m." : /^in the (afternoon|evening)|^p\.?m\b/.test(later) ? " p.m." : "";
      add(i, i, `${clock[1]}:${clock[2]}${half}`, "date"); continue;
    }
    if (/^\$?\d[\d,.]*%?$/.test(text)) {
      // A number says nothing without what it counts, and "000" out of "1,000" is half a number.
      const digits = text.replace(/[^\d]/g, "");
      const unit = [];
      for (let j = i; j < list.length - 1 && unit.length < (/^(hundred|thousand|million|billion|trillion|cubic|square)$/i.test(unit[0] ?? "") ? 2 : 1) && !pauses(list[j]); j += 1) {
        const w = bare(list[j + 1]);
        if (!/^\p{Ll}[\p{L}-]+$/u.test(w) || COUNT_END.has(w)) break;
        unit.push(w);
      }
      if (digits.length >= 2 && !/^0+$/.test(digits) && (unit.length || /[$%]/.test(text))) { add(i, i + unit.length, [text, ...unit].join(" "), "number"); i += unit.length; }
      continue;
    }
    if (!/^\p{Lu}/u.test(text) || NOT_IN_NAME.test(text)) continue;
    // The word that opens a sentence is a name only when the film also writes it as one inside a sentence, and never small.
    const real = (/** @type {string} */ t) => caps.names.has(t.toLowerCase()) && !caps.small.has(t.toLowerCase());
    if (opens && !real(text) && caps.small.has(text.toLowerCase())) continue;
    // A capitalised run is one name; it ends where the voice pauses, or at a word no name holds.
    let j = i;
    const part = (/** @type {any} */ w) => (short(w) ? String(w.text).trim() : bare(w));
    const parts = [part(list[i])];
    while (j + 1 < list.length && !pauses(list[j]) && !/['’]s$/i.test(String(list[j].text)) && /^\p{Lu}/u.test(bare(list[j + 1])) && !NOT_IN_NAME.test(bare(list[j + 1])) && !MONTH.test(bare(list[j + 1])) && !DAY.test(bare(list[j + 1]))) { j += 1; parts.push(part(list[j])); }
    // An office is said with what it is of: "Bureau of Reclamation", "Department of the Interior".
    if (!pauses(list[j]) && bare(list[j + 1]) === "of") {
      const k = bare(list[j + 2]) === "the" ? j + 3 : j + 2;
      const of = bare(list[k]);
      if (/^\p{Lu}/u.test(of) && !NOT_IN_NAME.test(of) && !MONTH.test(of)) { parts.push(...list.slice(j + 1, k + 1).map(bare)); j = k; }
    }
    // One word that only owns the next ("Rick's Burg", "the Bureau's own") is not a name to show, nor is the word it owns.
    const owns = (/** @type {any} */ w) => /^\p{Lu}.*['’]s$/u.test(String(w?.text ?? ""));
    if (parts.length === 1 && (owns(list[i]) || owns(prev))) continue;
    if (parts.length === 1 && (NO_NAME.test(text) || (opens && !real(text)))) continue;
    // An initial or a "St." with no name after it names nobody.
    if (short(list[j]) || parts.join("").length < 3) continue;
    // A place is a name after "in/at/near/from/of"; anything else is a person or an institution.
    const before = bare(prev).toLowerCase();
    const kind = !opens && /^(in|at|near|from|of|to|across|outside|inside|downtown)$/.test(before) ? "place" : "person";
    add(i, j, parts.join(" "), kind);
    i = j;
  }
  // One lower-third per name: the first time it is said.
  const seen = new Set();
  return out.filter((m) => {
    const k = `${m.kind}:${m.text.toLowerCase()}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** What a name is of, not whose: "Dam" alone does not say which dam. */
const KIND_WORD = /^(dam|river|valley|canyon|creek|lake|ocean|sea|gulf|bay|city|town|county|street|road|bridge|tunnel|tower|building|house|station|plant|school|college|university|company|commission|department|bureau|committee|court|state|states|united|north|south|east|west|new|aqueduct|reservoir|structure|the|and|for)$/;

/**
 * Does the picture's own record name what the label says? A label stands for what is on screen: the St. Francis film (run 51416961984)
 * wrote "Hoover Dam" over the St. Francis Dam and "Pacific Ocean" over a street in Santa Paula, because the voice said the names there.
 * A person needs the family name in the record, anything else every word of its name. A date or a number is no claim about the picture.
 * @param {{ text: string, kind?: string }} label @param {any} shot
 */
export function pictureNames(label, shot) {
  if (label.kind === "date" || label.kind === "number") return true;
  const split = (/** @type {any} */ t) => String(t ?? "").toLowerCase().replace(/_/g, " ").replace(/\bsaint\b/g, "st").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const record = new Set(split(shot?.sourceTitle));
  const name = split(label.text).filter((w) => w.length > 1);
  if (!name.length) return false;
  if (name.every((w) => record.has(w))) return true;
  const last = name[name.length - 1];
  return label.kind === "person" && name.length > 1 && !name.some((w) => KIND_WORD.test(w)) && record.has(last);
}

/**
 * The same check on the finished plan: the renderer may have given a labelled shot another picture since. Only labels this module wrote
 * (`third`) are taken off. @param {any[]} video changed in place @returns {string[]} the labels removed
 */
export function dropFalseThirds(video) {
  /** @type {string[]} */ const off = [];
  for (const v of video ?? []) {
    if (!v?.third) continue;
    if (v.title === v.third.text && !pictureNames(v.third, v)) { off.push(`${v.id}: ${v.title}`); v.title = ""; }
    if (v.title !== v.third.text) delete v.third;
  }
  return off;
}

/**
 * The lower-thirds a film's shots get: the first named thing said in each shot becomes its `title` (the
 * renderer's lower-left box) at that word, unless the shot already carries one. A name or date is shown once in the
 * film, the first time it is said ("Teton" stood on six shots of one film). Pure.
 * @param {any[]} video @param {{ start: number, end: number, text: string }[]} words
 * @returns {{ video: any[], thirds: { id: string, at: number, text: string, kind: string }[] }}
 */
export function wordLowerThirds(video, words) {
  const under = wordsUnderShots(video, words);
  const all = [...(words ?? [])].filter((w) => Number.isFinite(Number(w.start))).sort((a, b) => a.start - b.start);
  const capitals = filmCapitals(all);
  /** @type {{ id: string, at: number, text: string, kind: string }[]} */
  const thirds = [];
  /** @type {string[]} */
  const shown = [];
  const fresh = (/** @type {{ text: string, kind: string }} */ m) => m.kind === "number" || !shown.some((s) => ` ${s} `.includes(` ${m.text.toLowerCase()} `));
  const out = (video ?? []).map((v, i) => {
    const shot = { ...v };
    if (shot.type !== "clip" || shot.title || shot.graphic || shot.counter || shot.chart) return shot;
    const first = under[i][0];
    const moments = namedMoments(under[i], { capitals, before: first ? all[all.indexOf(first) - 1] : undefined }).filter(fresh).filter((m) => pictureNames(m, shot));
    const moment = moments.find((m) => m.kind !== "number") ?? moments[0];
    if (!moment) return shot;
    shot.title = moment.text;
    shot.third = { text: moment.text, kind: moment.kind };
    shown.push(moment.text.toLowerCase());
    thirds.push({ id: String(shot.id ?? `shot-${i}`), at: moment.at, text: moment.text, kind: moment.kind });
    return shot;
  });
  return { video: out, thirds };
}

/** The film's own map: this many times at most, this far apart. */
export const FILM_MAP = Object.freeze({ max: 3, gap: 60 });

/** A map point's label without the event and the year: it is a search's words ("Old River Control Structure 1973 flood"). @param {string} label */
export const placeName = (label) => label.replace(/\b(1[5-9]\d\d|20\d\d)\b|\b(flood|disaster|collapse|failure|explosion|fire|breach|accident)\b/gi, "").replace(/\s+/g, " ").trim() || label;

/**
 * The map a place gets: a card that says the place gains the film's map point, a few times in a film. The line must
 * say the name (its first two words), never just one of its words: a film about a river says "river" in every other
 * line, and run 51360071052 drew the same map some fifty times. The renderer draws a card's `map` already.
 * @param {any[]} video @param {{ start: number, end: number, text: string }[]} words @param {{ lat: number, lon: number, label?: string } | null} point
 * @returns {{ video: any[], maps: { id: string, at: number, label: string }[] }}
 */
export function placeMaps(video, words, point) {
  if (!point || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lon))) return { video: video ?? [], maps: [] };
  const label = placeName(String(point.label ?? "the place"));
  const plain = (/** @type {string} */ t) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const name = plain(plain(label).trim().split(" ").slice(0, 2).join(" "));
  const under = wordsUnderShots(video, words);
  /** @type {{ id: string, at: number, label: string }[]} */
  const maps = [];
  const out = (video ?? []).map((v, i) => {
    // The map belongs on a card (the renderer's map is a card template); a picture shot keeps its picture and says the place.
    if (v.map || v.type !== "card" || maps.length >= FILM_MAP.max || maps.some((m) => Number(v.start) - m.at < FILM_MAP.gap)) return v;
    if (!plain(under[i].map((w) => String(w.text)).join(" ")).includes(name)) return v;
    maps.push({ id: String(v.id ?? `card-${i}`), at: Number(v.start), label });
    return { ...v, map: { lat: Number(point.lat), lon: Number(point.lon), label } };
  });
  return { video: out, maps };
}

/** Seconds between two maps of different places, so a map stays a beat. */
export const MAP_SPACING = 20;
/** A map card is one shot and is never split, so it obeys the film's longest-shot rule (film-motion.mjs MOTION_TARGETS.maxShotSeconds). */
export const MAP_MAX_SECONDS = 6;
/** Seconds kept clear around a map the plan already has: two map cards side by side merge into one long hold (8.6 s in the Teton plan). */
export const MAP_CLEAR = 10;
/** A moving clip from a public archive (the event's own film): never replaced by a map. @param {any} v */
const realArchiveFilm = (v) => !v.still && /(archive\.org|nasa\.gov|wikimedia\.org|dvidshub\.net|loc\.gov|archives\.gov|usgs\.gov|usbr\.gov)/i.test(`${v.url ?? ""} ${v.sourcePageUrl ?? ""}`);
/** The card's map, with the place's region as its small heading when the place is a town inside one ("Idaho"). @param {any} p @param {string} label */
const mapOf = (p, label) => ({ lat: Number(p.lat), lon: Number(p.lon), label, ...(p.context ? { context: String(p.context) } : {}) });

/**
 * The maps for every place a film names (Dec 18; the single topic point above only reaches films with a topic pack): a plain
 * card whose own words say a place gets that place's map fly-in. Each place at most `max` times and `gap` seconds apart, so a
 * map is a beat, never wallpaper. A card that already draws something (a mechanism, a number, a chart) keeps it.
 * @param {any[]} video @param {{ start: number, end: number, text: string }[]} words
 * @param {{ name: string, label?: string, lat: number, lon: number }[]} points @param {{ max?: number, gap?: number, clips?: boolean, spacing?: number }} [o]
 * @returns {{ video: any[], maps: { id: string, at: number, label: string }[] }}
 */
export function namedPlaceMaps(video, words, points, o = {}) {
  const usable = (points ?? []).filter((p) => p && String(p.name ?? "").trim() && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon)));
  if (!usable.length) return { video: video ?? [], maps: [] };
  const max = o.max ?? 2, gap = o.gap ?? 45, spacing = o.spacing ?? MAP_SPACING;
  const under = wordsUnderShots(video, words);
  /** @type {Record<string, number[]>} */
  const shown = {};
  /** @type {{ id: string, at: number, label: string }[]} */
  const maps = [];
  const planned = (video ?? []).filter((v) => v?.map).map((v) => Number(v.start));
  const tooLong = (/** @type {any} */ v) => Number(v.end) - Number(v.start) > MAP_MAX_SECONDS;
  const byPlanned = (/** @type {number} */ at) => planned.some((t) => Math.abs(at - t) < MAP_CLEAR);
  const out = (video ?? []).map((v, i) => {
    // A place said over a picture (Dec 19, the owner: "zoom from outside the Earth down to Johnstown"): its first mention, on a
    // clip of 3 s or more, becomes the map card, which the renderer draws as the kit's globe-to-site fly-in (from-shot.mjs geomap).
    // Real archive film of the event keeps its place (Dec 21): the map waits for the place's next card or picture.
    if (v && v.type === "clip" && o.clips !== false && Number(v.end) - Number(v.start) >= 3 && !tooLong(v) && !realArchiveFilm(v)) {
      const said = ` ${under[i].map((w) => String(w.text)).join(" ").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ")} `;
      const at = Number(v.start);
      // One map at a time: a list of towns said in one breath ("Wilford, then Sugar City, then Salem") is one map, not four.
      if (byPlanned(at) || maps.some((m) => Math.abs(at - m.at) < spacing)) return v;
      const p = usable.find((q) => said.includes(` ${String(q.name).toLowerCase()} `) && !(shown[q.name] ?? []).length);
      if (!p) return v;
      (shown[p.name] ??= []).push(at);
      const label = String(p.label ?? p.name);
      maps.push({ id: String(v.id ?? `clip-${i}`), at, label });
      return { ...v, type: "card", url: null, sourcePageUrl: null, licence: null, sourceTitle: undefined, seen: undefined, still: undefined, text: label, map: mapOf(p, label), fromClip: true };
    }
    if (!v || v.type !== "card" || tooLong(v) || v.map || v.graphic || v.counter || v.chart || v.chapterTitle || v.split?.length) return v;
    if (["title", "quote", "stat", "timeline", "diagram", "document", "datestamp", "chart"].includes(String(v.shotType))) return v;
    const said = ` ${under[i].map((w) => String(w.text)).join(" ").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ")} `;
    const at = Number(v.start);
    if (byPlanned(at) || maps.some((m) => Math.abs(at - m.at) < spacing)) return v;
    const p = usable.find((q) => said.includes(` ${String(q.name).toLowerCase()} `) && (shown[q.name] ?? []).length < max && (shown[q.name] ?? []).every((t) => Math.abs(at - t) >= gap));
    if (!p) return v;
    (shown[p.name] ??= []).push(at);
    const label = String(p.label ?? p.name);
    maps.push({ id: String(v.id ?? `card-${i}`), at, label });
    return { ...v, map: mapOf(p, label) };
  });
  return { video: out, maps };
}

/**
 * C3's number: the share of picture shots whose own record shares a content word with the words under them.
 * The record is the picture's own text (its title, source title, chip), never the lower-third added for the word.
 * @param {any[]} video @param {{ start: number, end: number, text: string }[]} words
 * @returns {{ shots: number, matched: number, share: number, floor: number, ok: boolean, misses: { id: string, said: string, record: string }[] }}
 */
export function wordPictureMatch(video, words) {
  const under = wordsUnderShots(video, words);
  const shots = (video ?? []).filter((v) => v?.type === "clip" && v.url);
  let matched = 0;
  const misses = [];
  for (const shot of shots) {
    const i = video.indexOf(shot);
    const said = contentWords(under[i].map((w) => w.text).join(" "));
    // `brief` is what the plan asked for, not what is on screen: it counts only for a picture with no words of its own
    // (Deepwater run 53017194281: 127 of 202 "matches" came from the brief alone).
    const own = [shot.title, shot.sourceTitle, shot.chip].filter(Boolean).join(" ");
    const record = contentWords(own || shot.brief);
    // A plural is the same subject ("walkways" and "walkway"), so the trailing s is not a miss.
    const same = (/** @type {string} */ a, /** @type {string} */ b) => a === b || a.replace(/s$/, "") === b.replace(/s$/, "");
    const hit = record.some((w) => said.some((s) => same(w, s)));
    if (hit) matched += 1;
    else misses.push({ id: String(shot.id ?? ""), said: said.slice(0, 5).join(" "), record: record.slice(0, 5).join(" ") || "no record" });
  }
  const share = shots.length ? Math.round((matched / shots.length) * 1000) / 10 : 0;
  return { shots: shots.length, matched, share, floor: WORD_MATCH_FLOOR, ok: shots.length > 0 && share >= WORD_MATCH_FLOOR, misses };
}

/**
 * Everything C3 plans, in the order the timeline needs it: cuts snapped to their words, lower-thirds at the named
 * words, the place's map, then the match measured on the result.
 * @param {any[]} video @param {{ start: number, end: number, text: string }[]} words @param {{ mapPoint?: { lat: number, lon: number, label?: string } | null, mapPoints?: { name: string, label?: string, lat: number, lon: number }[], fps?: number }} [o]
 */
export function planWordMatches(video, words, o = {}) {
  const snapped = snapShotsToWords(video, words, o.fps ?? 30);
  const thirded = wordLowerThirds(snapped.video, words);
  const mapped = placeMaps(thirded.video, words, o.mapPoint ?? null);
  const named = namedPlaceMaps(mapped.video, words, o.mapPoints ?? []);
  return { video: named.video, moved: snapped.moved, thirds: thirded.thirds, maps: [...mapped.maps, ...named.maps], match: wordPictureMatch(named.video, words) };
}
