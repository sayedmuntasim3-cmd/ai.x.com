/**
 * Pictures from BEFORE the event (2 Jan 2027). A bank searched by the event's name is mostly the aftermath and today's views,
 * so the lines that tell of the building, the years in service and the days before fell to bare word cards. The build asks for that
 * phase with its own searches and its own minimum. A picture counts only when its own source dates it before the event, or says
 * itself that it is from before; no date is ever guessed. Pictures of the same type of structure are marked general (kindOnly):
 * never the event itself. Pure; the searching is scripts/build-bank.mjs.
 */
import { pictureStage } from "../engine/src/story-time.mjs";
import { KINDS } from "../engine/src/bank-seed-auto.mjs";

/** Dated pictures from before that a bank should hold of the story itself, and of its type of structure. */
export const BEFORE_MIN = 60;
export const GENERAL_MIN = 40;
/** A general picture older than this many years before the event shows another age of building. */
const GENERAL_SPAN = 40;
/** A picture of the story itself older than this is of another structure or another place of the same name (Willow Island, Niagara Falls, 1900). */
const OWN_SPAN = 50;

const EVENT_WORDS = /\s+(?:bridge )?(?:disaster|collapse|failure|accident|tragedy|crisis|flood|fire|explosion|sinking|oil spill|spill)\b.*$/i;
const HAPPENED = /\b(?:collaps\w*|disaster|flood\w*|fail(?:ed|ure)|explo(?:ded|sion)|caught fire|sank|breach\w*|derail\w*|rammed|struck|crash\w*|burst|gave way|fell|accident)\b/i;

/** The year it happened: the first sentence that tells of the event and says a year, else the first year. @param {string} text */
export function eventYearIn(text) {
  const year = /\b(1[5-9]\d\d|20[0-2]\d)\b/;
  const told = String(text ?? "").split(/(?<=[.!?])\s+(?=[A-Z])/).find((s) => HAPPENED.test(s) && year.test(s));
  return (year.exec(told ?? String(text ?? "")) ?? [])[1] ?? "";
}

/** The structure's or place's name without the word for what happened. @param {any} topic */
export function coreName(topic) {
  const title = String(topic?.title ?? "").trim();
  // "Sunshine Skyway Bridge collapse" keeps "Bridge"; "Buffalo Creek flood" becomes "Buffalo Creek".
  return title.replace(/\s+(?:disaster|collapse|failure|accident|tragedy|crisis|flood|fire|explosion|sinking|oil spill|spill)\b.*$/i, "").trim() || title.replace(EVENT_WORDS, "").trim();
}

/** The types of structure this story is about, from its name and what its article says. @param {any} topic @param {string} [extract] */
export function structureKinds(topic, extract = "") {
  const named = `${topic?.title ?? ""} ${(topic?.things ?? []).join(" ")}`;
  const hits = (/** @type {string} */ text) => KINDS.filter((k) => new RegExp(k.say.source, "i").test(text));
  const byName = hits(named);
  return (byName.length ? byName : hits(String(extract).slice(0, 600))).slice(0, 2);
}

/** @type {Record<string, string[]>} */
const NOUNS = { "waste-dam": ["coal mine", "coal tipple", "coal camp"], dam: ["dam construction", "dam"], offshore: ["oil rig", "offshore platform"] };

/**
 * The searches of the "before" phase: `own` for the story itself (built, in service, people at work, the days before), `general`
 * for its type of structure in the years before.
 * @param {any} topic @param {string} [extract]
 * @returns {{ own: string[], general: string[], kinds: readonly any[] }}
 */
export function phaseSearches(topic, extract = "") {
  const core = coreName(topic);
  const year = Number(String(topic?.year ?? "").slice(0, 4)) || 0;
  const place = String(topic?.place ?? "").split(",")[0].trim();
  const decade = year ? Math.floor((year - 1) / 10) * 10 : 0;
  // Commons wants every word of a search in the record, so the name is also asked short ("Sunshine Skyway 1956") and beside single years.
  const short = core.split(/\s+/).length > 2 ? core.replace(/\s+(?:bridge|dam|tower|tunnel|building|levee)$/i, "") : core;
  const own = [
    ...(year ? [1, 2, 8, 20].map((n) => `${short} ${year - n}`) : []), `old ${short}`, `${core} construction`,
    ...(decade ? [`${short} ${decade}s`] : []), `${short} opening`, `${short} postcard`,
    ...(place && !core.toLowerCase().includes(place.toLowerCase()) ? [`${core} ${place}`, ...(decade ? [`${place} ${decade}s`] : [])] : []),
    ...(topic?.things ?? []).slice(0, 2).map((/** @type {string} */ t) => `${core} ${t}`), `${short} workers`,
  ];
  const kinds = structureKinds(topic, extract);
  // Commons finds a dated photograph by the year written in its record, not by a decade's name: the kind of structure beside single years.
  const years = year ? [2, 5, 9, 14, 20, 27] : [];
  const general = [...new Set(kinds.flatMap((k) => {
    // The words a photograph's record would use: a "waste dam" is recorded as a coal tipple, a mine, a camp.
    const nouns = NOUNS[k.id] ?? [`${k.id.replace(/-/g, " ")} construction`, k.id.replace(/-/g, " ")];
    return years.length ? years.flatMap((n) => nouns.map((noun) => `${noun} ${year - n}`)) : k.queries;
  }))].slice(0, 12);
  return { own: [...new Set(own)], general: [...new Set(general)], kinds };
}

const SAYS_BEFORE = /\b(?:before (?:the )?(?:construction|collapse|failure|flood|disaster|fire)|under construction|during construction|being built)\b/i;

/** The year the picture's own source gives, 0 when unknown. A month and year in its own words beats the archive's (often the upload's). @param {any} a */
export function sourceYear(a) {
  const said = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december),? (?:\d{1,2},? )?((?:18|19|20)\d\d)\b/i.exec(`${a?.title ?? ""} ${String(a?.caption ?? "").slice(0, 400)}`);
  return Number(said?.[1] ?? /^\s*(\d{4})/.exec(String(a?.year ?? ""))?.[1] ?? 0);
}

/** From before the event by its own record; unknown is no. @param {any} a @param {string | number} eventYear */
export function knownBefore(a, eventYear) {
  const year = Number(String(eventYear ?? "").slice(0, 4)) || 0;
  if (!a || a.library === "owner" || !year) return false;
  if (pictureStage(a, year) !== 0) return false;
  const y = sourceYear(a);
  if (y) return y < year && y >= year - OWN_SPAN;
  return SAYS_BEFORE.test(`${a.title ?? ""} ${String(a.caption ?? "").slice(0, 400)}`);
}

/** A drawing, a page or a print of no moment: not a photograph of a structure. */
const NOT_A_PHOTO = /\b(?:poster|stamp|map|diagram|drawing|figure|plan|blueprint|logo|cover|advertisement|cartoon|painting|engraving|sketch|report|page|book|letter|patent)\b/i;

/** What shows the type of structure being made or seen whole, and not a station, a street or a visit that only has its name. */
const OF_THE_WORK = /construct|\bbuil[dt]|\bpiers?\b|\bdecks?\b|cable|girder|\bspans?\b|caisson|aerial|\bshell\b|spillway|excavat|\bview\b|works?\b/i;
const NOT_OF_IT = /\b(?:station|bus|church|ambassador|visit\w*|ceremony|parade|TM \d|truck|street)\b/i;

/** A general picture: the type of structure, photographed in the years before the event. @param {any} a @param {readonly any[]} kinds @param {string | number} eventYear */
export function generalBefore(a, kinds, eventYear) {
  const year = Number(String(eventYear ?? "").slice(0, 4)) || 0;
  if (!knownBefore(a, year) || sourceYear(a) < year - GENERAL_SPAN) return false;
  const title = String(a.title ?? "");
  if (NOT_A_PHOTO.test(title) || NOT_OF_IT.test(title)) return false;
  // A kind told apart by its own words (a tipple, a cooling tower) needs no word of the work.
  if (!OF_THE_WORK.test(title) && !kinds.some((k) => k.own && k.must.some((/** @type {string} */ m) => title.toLowerCase().includes(m)))) return false;
  const record = `${a.title ?? ""} ${String(a.caption ?? "")} ${(a.categories ?? []).join(" ")}`.toLowerCase();
  return kinds.some((k) => k.must.some((/** @type {string} */ m) => record.includes(m)) || new RegExp(k.say.source, "i").test(String(a.title ?? "")));
}

/** Pictures of the story's phases in a bank, the owner's AI library left out. @param {any[]} assets @param {string | number} eventYear */
export function phaseCounts(assets, eventYear) {
  const year = Number(String(eventYear ?? "").slice(0, 4)) || null;
  const out = { before: 0, beforeGeneral: 0, unknown: 0, during: 0, after: 0 };
  for (const a of assets ?? []) {
    if (!a || a.library === "owner") continue;
    const stage = pictureStage(a, year);
    if (stage === 1) out.during += 1;
    else if (stage === 2) out.after += 1;
    else if (knownBefore(a, year ?? "")) { if (a.kindOnly) out.beforeGeneral += 1; else out.before += 1; }
    else out.unknown += 1;
  }
  return out;
}
