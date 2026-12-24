/**
 * A whole newspaper page is a wall of small type and adverts. On screen it says something only when the voice speaks of the press:
 * the St. Francis film (run 51416961984) showed theatre notices and shoe adverts under lines on the leak and the inquest.
 * Such a page stays where the line speaks of the news; every other shot that holds one is emptied, for the repair to fill.
 */
import { spokenOver } from "../engine/src/blank-shots.mjs";

/** The Library of Congress names a page "Image 8 of The daily Alaska empire (Juneau, Alaska), March 20, 1928". @param {any} p */
export const isPressPage = (p) => /^image \d+ of .+\b1[789]\d\d\b/i.test(String(p?.sourceTitle ?? p?.title ?? "")) || /loc\.gov\/resource\/sn\d{6,}/i.test(String(p?.sourcePageUrl ?? ""));

const PRESS = /\b(newspapers?|headlines?|front pages?|the press|the papers|reporters?|journalists?|editorials?|printed|news)\b/i;

/**
 * @param {any[]} video changed in place @param {any[]} [captions]
 * @returns {{ emptied: string[], pages: Set<string> }} the shots emptied, and the pages no other shot may be given
 */
export function pressPagesToTheirLines(video, captions) {
  /** @type {string[]} */ const emptied = [];
  /** @type {Set<string>} */ const pages = new Set();
  for (const v of video ?? []) {
    for (const s of v?.spares ?? []) if (isPressPage(s)) pages.add(String(s.url));
    if (v?.spares?.length) v.spares = v.spares.filter((/** @type {any} */ s) => !isPressPage(s));
    if (v?.type !== "clip" || !v.url || v.owner || !isPressPage(v)) continue;
    pages.add(String(v.url));
    if (PRESS.test(`${v.said ?? ""} ${spokenOver(captions, Number(v.start), Number(v.end))}`)) continue;
    // An empty card is what engine/src/blank-shots.mjs repairs: the shot's spare, the topic's bank, then a drawing.
    Object.assign(v, { type: "card", shotType: "kinetic-type", url: null, sourcePageUrl: null, licence: null, text: "", title: "" });
    for (const k of ["sourceTitle", "credit", "author", "crop", "framing", "docMoment", "relevance", "still"]) delete v[k];
    emptied.push(String(v.id));
  }
  return { emptied, pages };
}
