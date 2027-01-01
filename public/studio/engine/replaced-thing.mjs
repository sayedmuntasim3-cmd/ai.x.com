// @ts-check
/**
 * A thing that fell and was built again. Sunshine Skyway (run 53086509661, 1 Jan 2027): a ship brought the 1954 bridge down in 1980, and
 * the film showed the bridge of 1987 under almost every line, from "a ship hit a bridge" to "the long arm fell". Every judge passed it,
 * because the record says the right name. A bridge that fell cannot be photographed afterwards, so a later picture of it is its
 * replacement; any other story counts only when its own voice says the thing was built new.
 *
 * The replacement belongs where the voice speaks of today. Pure.
 */
import { yearOfText } from "./era.mjs";
import { filmYear } from "./film-year.mjs";

const FELL = /\b(?:collaps\w*|fell|fallen|brought down|gave way|knocked down|came down|tore (?:apart|loose)|plunged|hit a bridge|struck)\b/i;
/** The voice speaks of what stands there now. */
const NOW = /\b(?:today|now stands|these days|new (?:bridge|dam|tower|building|span|crossing)|its replacement|replaced (?:it|by|with)|was rebuilt|rebuilt (?:it|as))\b/i;
/** A record of the thing itself, whatever the date: its end, its wreck, its first life. */
const ITSELF = /\b(?:collaps\w*|disaster|wreck\w*|ruins?|remains|fallen|old|original|former|first|demolition|salvage|debris|under construction|postcards?|memorial|accident|crash|investigation|\bHAER\b|\bNTSB\b)\b/i;
const MODERN_LICENCE = /\bCC[ -]BY\b|creativecommons\.org\/licenses\/by|^(?:share-alike|attribution) licence/i;
/** What a story's name has that other stories have too. */
const COMMON = new Set("bridge dam tower building walkway hotel collapse disaster failure explosion flood fire crash the of and in at on south north east west river lake bay city county state".split(" "));

/** The words that are this thing's own name: "Sunshine Skyway Bridge" gives sunshine and skyway. @param {string} topic */
export const ownNames = (topic) => [...new Set(String(topic ?? "").replace(/\(.*$/, "").toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length > 2 && !COMMON.has(w)))];

/**
 * @param {{ text: string, start?: number }[]} said the voice in order (captions, or shots with their sentence) @param {number | string | null} [year] the seed's own year
 * @returns {{ year: number, nowFrom: number } | null} null when nothing was replaced
 */
export function replacedStory(said, year) {
  const all = (said ?? []).map((s) => String(s.text ?? "")).join(" "), opening = all.split(/\s+/).slice(0, 110).join(" ");
  const when = Number(year) || filmYear(opening.split(" ").slice(0, 45).join(" ")) || filmYear(opening) || 0;
  if (!when || when >= 2020) return null;
  const bridge = /\bbridge\b/i.test(opening) && FELL.test(opening);
  if (!bridge && !/\b(?:was rebuilt|new (?:bridge|dam|tower|building|span) (?:opened|stands|crosses|was built)|replaced it)\b/i.test(all)) return null;
  const late = (said ?? []).slice(Math.floor((said?.length ?? 0) * 0.6)).find((s) => NOW.test(String(s.text ?? "")));
  return { year: when, nowFrom: late && Number.isFinite(Number(late.start)) ? Number(late.start) : Infinity };
}

/**
 * Is this picture of what was built afterwards, under a line that is not about today?
 * @param {{ title?: string, sourceTitle?: string, date?: string | number, year?: string | number, licence?: any, subject?: string }} p
 * @param {{ year: number, nowFrom: number } | null} story @param {number} start when the picture comes @param {string[]} [names] words the thing is called by
 */
export function isReplacement(p, story, start, names = []) {
  if (!story || Number(start) >= story.nowFrom) return false;
  const title = String(p.sourceTitle ?? p.title ?? ""), low = title.toLowerCase();
  const dated = yearOfText(title) ?? (Number(p.year) || yearOfText(String(p.date ?? "")));
  const named = !names.length || names.some((n) => n && low.includes(String(n).toLowerCase()));
  // Only a picture of the thing itself can be its replacement. Skyway (run 53096661503): every picture with a later date was refused, and the date of stock is
  // the day it was sent in, so all of it went (ships, piers, storms): 9 pictures were left for 40 shots.
  if (!named) return false;
  if (dated && dated > story.year) return !/\b(?:collaps\w*|disaster|wreck\w*|ruins?|remains|fallen|old|original|former|demolition|salvage|debris)\b/i.test(title);
  if (dated) return false;
  if (ITSELF.test(title)) return false;
  if (/\bpanoramio\b/i.test(title)) return true;
  // Free licences that name their author came in 2002: an undated picture under one is its author's own, from after that.
  const l = p.licence, text = typeof l === "string" ? l : `${l?.licenseId ?? ""} ${l?.label ?? ""} ${l?.licenseUrl ?? ""}`;
  if (/pixabay|pexels|unsplash/i.test(text)) return true;
  return story.year < 2000 && MODERN_LICENCE.test(text.replace(/CC-BY/g, "CC BY"));
}
