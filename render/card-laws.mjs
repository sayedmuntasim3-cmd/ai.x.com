/**
 * BOSS 11 / W3: the film laws for cards (render/film-laws.mjs §2 and §3) enforced on the plan itself, so the
 * critic stops finding what the planner could have fixed:
 *   - capCardWords: no designed card carries more than LAW.cardWords words (the card keeps its strongest run, the sentence stays in `said`);
 *   - breakCardRuns: the same template never twice in a row and never more than LAW.cardRun designed cards back to back with
 *     no picture between: the extra plain-words card holds the picture beside it, moving (its words stay in the captions).
 * Cards that carry information (a number, a map, a chart, a chapter title, a mechanism) are never turned into a picture.
 * Pure: changes the shots in place, returns what it did.
 */
import { shortCardText } from "../engine/src/card-text.mjs";
import { LAW, cardText, isStill, overPicture, templateOf, wordCount } from "./film-laws.mjs";

/** @param {any} v */
const idOf = (v) => String(v?.id ?? v?.scene ?? "");

/**
 * @param {any[]} video @param {number} [max]
 * @returns {{ shortened: { id: string, from: string, to: string }[] }}
 */
export function capCardWords(video, max = LAW.cardWords) {
  /** @type {{ id: string, from: string, to: string }[]} */
  const shortened = [];
  for (const v of video ?? []) {
    if (!v || !templateOf(v)) continue;
    const text = cardText(v);
    if (!text || wordCount(text) <= max) continue;
    const to = shortCardText(text, max);
    if (!to || to === text || wordCount(to) > max) continue;
    const d = v.moment?.data;
    // The same field the law reads (moment data first, then the card's own text/title) gets the short line.
    if (d && (d.text ?? d.title ?? d.quote) !== undefined) { const key = d.text !== undefined ? "text" : d.title !== undefined ? "title" : "quote"; d[key] = to; }
    else if (String(v.text ?? "").trim()) v.text = to;
    else v.title = to;
    if (!v.said) v.said = text;
    shortened.push({ id: idOf(v), from: text, to });
  }
  return { shortened };
}

/** A card that is only words: safe to give its beat to the picture beside it. @param {any} v */
function wordsOnly(v) {
  return Boolean(v && v.type === "card" && !v.counter && !v.map && !v.chart && !v.chapterTitle && !v.moment && !v.highlight && !v.split?.length && !v.kit && v.style !== "paper"
    && !(v.graphic && v.graphic.template) && !/^(mechanism|diagram|timeline)$/.test(String(v.shotType ?? "")));
}

/** @param {any} v */
const pictured = (v) => Boolean(v && v.type === "clip" && v.url && overPicture(v));

/**
 * @param {any[]} video shots in time order @param {{ maxRun?: number }} [o]
 * @returns {{ held: { id: string, from: string, why: string }[] }}
 */
export function breakCardRuns(video, o = {}) {
  const maxRun = o.maxRun ?? LAW.cardRun;
  /** @type {{ id: string, from: string, why: string }[]} */
  const held = [];
  const list = video ?? [];
  let run = 0;
  let prevTemplate = "";
  list.forEach((v, i) => {
    if (!v || v.type === "black") return;
    const t = templateOf(v);
    // A card over a photograph is a picture with a title on it (film-laws darkRun): it ends a run.
    if (!t || isStill(v) || overPicture(v)) { run = 0; prevTemplate = ""; return; }
    const repeat = prevTemplate === t;
    const tooMany = run + 1 > maxRun;
    if ((repeat || tooMany) && wordsOnly(v)) {
      const donor = [list[i - 1], list[i + 1], list[i - 2], list[i + 2]].find((d) => pictured(d));
      if (donor) {
        const prev = donor.move;
        const kind = ["push", "pull", "pan", "drift"].find((x) => x !== prev?.kind) ?? "push";
        Object.assign(v, { type: "clip", url: donor.url, sourcePageUrl: donor.sourcePageUrl ?? null, licence: donor.licence ?? null, sourceTitle: donor.sourceTitle, still: true, held: true, shotType: donor.shotType ?? "archival-video", sourceIn: 0, contiguous: true, motion: "push", said: v.said ?? v.text, text: "", title: "", kinetic: false,
          move: { kind, amount: Number(prev?.amount) > 0 ? prev.amount : 0.06, dir: prev?.dir === 1 ? -1 : 1, ease: "inOut", why: "film law: a run of designed cards is broken by the picture beside it" } });
        delete v.graphic; delete v.relevance;
        held.push({ id: idOf(v), from: idOf(donor), why: repeat ? "same template twice in a row" : `more than ${maxRun} cards in a row` });
        run = 0; prevTemplate = "";
        return;
      }
    }
    run = tooMany ? 1 : run + 1;
    prevTemplate = t;
  });
  return { held };
}
