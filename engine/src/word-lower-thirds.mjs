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

/**
 * The named things a stretch of words says: Capitalised phrases, years, and numbers with a unit. A single
 * capitalised word at the start of a sentence is not a name ("The lobby…"), so the first word is skipped.
 * @param {{ start: number, end: number, text: string }[]} words
 * @returns {{ at: number, end: number, text: string, kind: "person" | "place" | "date" | "number" }[]}
 */
export function namedMoments(words) {
  const list = (words ?? []).filter((w) => String(w.text ?? "").trim());
  /** @type {{ at: number, end: number, text: string, kind: any }[]} */
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    const text = String(list[i].text).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    if (!text) continue;
    const year = /^(1[5-9]\d\d|20[0-2]\d)$/.exec(text);
    if (year) { out.push({ at: Number(list[i].start), end: Number(list[i].end), text, kind: "date" }); continue; }
    // "000" out of "1,000" is half a number, not one: a run of zeros is never a figure to show.
    if (/^\d[\d,.]*(?:st|nd|rd|th|s)?$/.test(text) && text.replace(/[^\d]/g, "").length >= 2 && !/^0+$/.test(text.replace(/[^\d]/g, ""))) {
      out.push({ at: Number(list[i].start), end: Number(list[i].end), text, kind: "number" });
      continue;
    }
    if (!/^\p{Lu}/u.test(text)) continue;
    // "In Kansas City" starts with a preposition that only the sentence capitalised: the name is "Kansas City".
    // A sentence-capitalised preposition is not a name; the words after it may be.
    if (/^(In|At|Near|From|Of|To|The|A|An|On)$/.test(text)) continue;
    // A capitalised run ("Hyatt Regency", "Kansas City") is a name; a lone capital that opens the sentence is not.
    let j = i;
    const parts = [];
    while (j < list.length && /^\p{Lu}/u.test(String(list[j].text).replace(/^[^\p{L}]+/u, ""))) { parts.push(String(list[j].text).replace(/[^\p{L}\p{N}'’-]+$/gu, "")); j += 1; }
    if (!parts.length) continue;
    if (parts.length === 1 && i === 0) continue;
    // A place is a name after "in/at/near/from/of"; anything else is a person or an institution.
    const before = String(list[i - 1]?.text ?? "").toLowerCase().replace(/[^\p{L}]/gu, "");
    const kind = /^(in|at|near|from|of|to|across|outside|inside|downtown)$/.test(before) ? "place" : "person";
    out.push({ at: Number(list[i].start), end: Number(list[j - 1].end), text: parts.join(" "), kind });
    i = j - 1;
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

/**
 * The lower-thirds a film's shots get: the first named thing said in each shot becomes its `title` (the
 * renderer's lower-left box) at that word, unless the shot already carries one. Pure.
 * @param {any[]} video @param {{ start: number, end: number, text: string }[]} words
 * @returns {{ video: any[], thirds: { id: string, at: number, text: string, kind: string }[] }}
 */
export function wordLowerThirds(video, words) {
  const under = wordsUnderShots(video, words);
  /** @type {{ id: string, at: number, text: string, kind: string }[]} */
  const thirds = [];
  const out = (video ?? []).map((v, i) => {
    const shot = { ...v };
    if (shot.type !== "clip" || shot.title || shot.graphic || shot.counter || shot.chart) return shot;
    const moment = namedMoments(under[i]).find((m) => m.kind !== "number") ?? namedMoments(under[i])[0];
    if (!moment) return shot;
    shot.title = moment.kind === "date" ? moment.text : moment.text;
    thirds.push({ id: String(shot.id ?? `shot-${i}`), at: moment.at, text: moment.text, kind: moment.kind });
    return shot;
  });
  return { video: out, thirds };
}

/**
 * The map a place gets: a card that says the place gains the film's map point, and a shot whose words name the
 * place gets the map card's own label. The renderer draws a card's `map` already; no new drawing.
 * @param {any[]} video @param {{ start: number, end: number, text: string }[]} words @param {{ lat: number, lon: number, label?: string } | null} point
 * @returns {{ video: any[], maps: { id: string, at: number, label: string }[] }}
 */
export function placeMaps(video, words, point) {
  if (!point || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lon))) return { video: video ?? [], maps: [] };
  const label = String(point.label ?? "the place");
  const under = wordsUnderShots(video, words);
  /** @type {{ id: string, at: number, label: string }[]} */
  const maps = [];
  const out = (video ?? []).map((v, i) => {
    if (v.map) return v;
    const said = under[i].map((w) => String(w.text).toLowerCase()).join(" ");
    if (!label.toLowerCase().split(/\s+/).some((w) => w.length > 3 && said.includes(w))) return v;
    // The map belongs on a card (the renderer's map is a card template); a picture shot keeps its picture and says the place.
    if (v.type === "card") {
      maps.push({ id: String(v.id ?? `card-${i}`), at: Number(v.start), label });
      return { ...v, map: { lat: Number(point.lat), lon: Number(point.lon), label } };
    }
    return v;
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
    const record = contentWords([shot.sourceTitle, shot.chip, shot.brief].filter(Boolean).join(" "));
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
