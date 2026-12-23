/**
 * A delivered draft in plain words, for the owner: what is good, what is weak, and the one next thing to do.
 * Read from the codes of the critic's blocking findings (render/critic.mjs); the technical lines stay under "details".
 */
import { msg } from "./messages.mjs";

const AREAS = /** @type {const} */ (["pictures", "editing", "screen", "sound", "voice", "text"]);
/** @typedef {typeof AREAS[number]} Area */

/** @type {Record<Area, string[]>} */
const CODES = {
  pictures: ["pictureMismatch", "exactPicture", "relevance", "stockShare", "repeats", "repeatWindow", "samePicture", "variety", "media", "unfilled", "blurred", "dark", "logo", "crewFinding"],
  editing: ["shotLength", "longShot", "burst", "still", "designed", "cues", "firstShot", "opening", "frenetic", "transition", "hook", "law"],
  screen: ["black", "empty", "frozen", "flicker", "resolution", "textOnBlack"],
  sound: ["loudness", "peak", "flat", "ducking", "mono", "chapterMusic", "scoreGap"],
  voice: ["quiet", "narration", "short"],
  text: ["unresolved", "subtitles", "subtitleTime"],
};

/** The area of one finding code ("critic.black", "critic.law.cardRun"), or "" when unknown. @param {string} code @returns {Area | ""} */
export function areaOf(code) {
  const name = String(code).replace(/^critic\./, "").split(".")[0];
  return AREAS.find((a) => CODES[a].includes(name)) ?? "";
}

/**
 * @param {string[]} codes the blocking findings' codes
 * @param {boolean} complete are these all of them? Only then can the rest be called good.
 * @returns {{ en: string[], bn: string[] } | null} the lines in each language, or null when no code is known
 */
export function draftVerdict(codes, complete) {
  const weak = AREAS.filter((a) => (codes ?? []).some((c) => areaOf(c) === a));
  if (!weak.length) return null;
  const good = complete ? AREAS.filter((a) => !weak.includes(a) && a !== "text") : [];
  const next = weak.includes("pictures") ? "draft.next.pictures" : weak.includes("voice") ? "draft.next.voice" : "draft.next.watch";
  const names = (/** @type {Area[]} */ list, /** @type {"en" | "bn"} */ lang) => list.map((a) => msg(`draft.area.${a}`)[lang]).join(", ");
  const lines = (/** @type {"en" | "bn"} */ lang) => [
    ...(good.length ? [msg("draft.good", { list: names(good, lang) })[lang]] : []),
    msg("draft.weak", { list: names(weak, lang) })[lang],
    msg(next)[lang],
  ];
  return { en: lines("en"), bn: lines("bn") };
}
