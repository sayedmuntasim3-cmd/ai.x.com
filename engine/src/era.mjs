/**
 * The date of a picture (BIG-11 Part 1): the year an archive or a bank record carries, and the era it belongs to.
 * Kept in engine/src because the studio serves this folder to a browser, and both the grade (render/look.mjs) and
 * the transition plan (engine/src/transitions.mjs) read it. Pure: no disk, no network, no brain.
 */

/**
 * The four eras of the finish, with the years each one spans. `sepia` is near-mono with a warm print tone,
 * `faded` is colour that has lost its bite, `video` the light softness of tape, `clean` modern footage.
 */
export const ERAS = Object.freeze({
  sepia: { from: 1880, to: 1940, label: "mono and sepia" },
  faded: { from: 1940, to: 1980, label: "faded colour" },
  video: { from: 1980, to: 2005, label: "light video softness" },
  clean: { from: 2005, to: Infinity, label: "clean" },
});

/** @typedef {keyof typeof ERAS} EraName */

/**
 * The era a year belongs to. A year before 1880 (a painting, a map, an undated print) is the oldest era: it is
 * certainly not modern footage. A missing or impossible year is null, never a guess.
 * @param {number | string | null | undefined} year
 * @returns {EraName | null}
 */
export function eraOfYear(year) {
  const y = Number(String(year ?? "").match(/\d{4}/)?.[0] ?? NaN);
  if (!Number.isFinite(y) || y < 1000 || y > 2100) return null;
  if (y < ERAS.sepia.to) return "sepia";
  for (const [name, era] of /** @type {[EraName, { from: number, to: number }][]} */ (Object.entries(ERAS))) {
    if (y >= era.from && y < era.to) return name;
  }
  return "clean";
}

/** A four-digit year a text names ("1929", "the 1950s", "1943-1945"), or null. @param {string} text */
export function yearOfText(text) {
  const m = /\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(String(text ?? ""));
  return m ? Number(m[1]) : null;
}

/**
 * The year of one shot, in the order the picture's own record gives it: the frame's metadata first, then the shot's
 * brief, subject and on-screen words. A missing year is null, never a guess.
 * @param {{ year?: number | string, date?: string, era?: string, text?: string, brief?: string, subject?: string, chapterTitle?: string, title?: string, sourceTitle?: string }} v
 * @returns {number | null}
 */
export function yearOfShot(v) {
  if (!v) return null;
  const direct = Number(String(v.year ?? "").match(/\d{4}/)?.[0] ?? NaN);
  if (Number.isFinite(direct)) return direct;
  const dated = /\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(String(v.date ?? ""));
  if (dated) return Number(dated[1]);
  // An archive's own title that ends in the whole date of the photograph: "Drilling outfit, Belchertown, Mass., Mar. 22, 1930".
  const titled = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}, (1[89]\d\d|20[0-2]\d)\W*$/i.exec(String(v.sourceTitle ?? ""));
  if (titled) return Number(titled[1]);
  return yearOfText(`${v.era ?? ""} ${v.brief ?? ""} ${v.subject ?? ""} ${v.title ?? ""} ${v.text ?? ""} ${v.chapterTitle ?? ""}`);
}
