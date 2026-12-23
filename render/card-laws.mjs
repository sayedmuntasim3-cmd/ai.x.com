/**
 * BOSS 11 / W3: the film laws for cards (render/film-laws.mjs §2 and §3) enforced on the plan itself, so the
 * critic stops finding what the planner could have fixed:
 *   - capCardWords: no designed card carries more than LAW.cardWords words (the card keeps its strongest run, the sentence stays in `said`);
 *   - breakCardRuns: the same template never twice in a row and never more than LAW.cardRun designed cards back to back with
 *     no picture between: the extra plain-words card holds the picture beside it, moving (its words stay in the captions).
 * Cards that carry information (a number, a map, a chart, a chapter title, a mechanism) are never turned into a picture.
 * Pure: changes the shots in place, returns what it did.
 */
import { bareWordsCard, cleanCardText, shortCardText } from "../engine/src/card-text.mjs";
import { wearRecord } from "../engine/src/credit-chips.mjs";
import { heldFootage } from "../engine/src/split-shots.mjs";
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
    const to = cleanCardText(text, max) || shortCardText(text, max);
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
function wordsOnly(v, plainDiagram = false) {
  return Boolean(v && v.type === "card" && !v.counter && !v.map && !v.chart && !v.chapterTitle && !v.moment && !v.highlight && !v.split?.length && !v.kit && v.style !== "paper"
    && !(v.graphic && v.graphic.template) && (plainDiagram ? !/^(mechanism|timeline)$/.test(String(v.shotType ?? "")) && !v.mechFill : !/^(mechanism|diagram|timeline)$/.test(String(v.shotType ?? ""))));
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
        Object.assign(v, { type: "clip", url: donor.url, sourcePageUrl: donor.sourcePageUrl ?? null, licence: donor.licence ?? null, sourceTitle: donor.sourceTitle, ...heldFootage(donor, v), held: true, shotType: donor.shotType ?? "archival-video", contiguous: true, motion: "push", said: v.said ?? v.text, text: "", title: "", kinetic: false,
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

/** Card kinds that earn a place on their own: a title, a quote, a document page, a date. @param {any} v */
const EARNED_KIND = (v) => /^(title|quote|document|datestamp|map|chart|stat|timeline)$/.test(String(v.shotType ?? ""));

/**
 * W3 round 2: a card that is only the narrator's sentence typed on a dark ground (a "diagram" or "kinetic-type" card the design fill
 * drew nothing for) is text on black, which the gate blocks and the owner called filler: run 50332059096 had 14 such cards (SC0014-1
 * "Spring snowmelt for irrigation in dry summers." alone on black). It holds the picture beside it, moving; its words stay in `said`
 * and in the captions. A title, a quote, a document, a date or a card with a number in it stays.
 * @param {any[]} video @param {{ keep?: (v: any) => boolean }} [o]
 * @returns {{ held: { id: string, from: string }[] }}
 */
export function holdPlainCards(video, o = {}) {
  /** @type {{ id: string, from: string }[]} */
  const held = [];
  const list = video ?? [];
  list.forEach((v, i) => {
    if (!v || !wordsOnly(v, true) || EARNED_KIND(v) || !String(v.text ?? "").trim() || /\d/.test(String(v.text)) || o.keep?.(v)) return;
    const donor = [list[i - 1], list[i + 1], list[i - 2], list[i + 2]].find((d) => pictured(d));
    if (!donor) return;
    const prev = donor.move;
    const kind = ["push", "pull", "pan", "drift"].find((x) => x !== prev?.kind) ?? "push";
    Object.assign(v, { type: "clip", url: donor.url, sourcePageUrl: donor.sourcePageUrl ?? null, licence: donor.licence ?? null, sourceTitle: donor.sourceTitle, ...heldFootage(donor, v), held: true, shotType: donor.shotType ?? "archival-video", contiguous: true, motion: "push", said: v.said ?? v.text, text: "", title: "", kinetic: false,
      move: { kind, amount: Number(prev?.amount) > 0 ? prev.amount : 0.06, dir: prev?.dir === 1 ? -1 : 1, ease: "inOut", why: "a sentence alone on black is filler: the picture beside it holds the beat" } });
    delete v.graphic; delete v.relevance; delete v.backdrop;
    held.push({ id: idOf(v), from: idOf(donor) });
  });
  return { held };
}

/**
 * A card with no whole phrase for it (shortenCards) is not shown as a cut sentence: the picture behind it (backdropCards) plays, sharp and
 * moving. With no picture behind it the card stays.
 * @param {any[]} video @param {{ pool?: any[] }} [o] the same pool backdropCards drew from
 * @returns {string[]} ids of the cards that became pictures
 */
export function unphrasedToPictures(video, o = {}) {
  /** @type {string[]} */ const out = [];
  const list = video ?? [];
  list.forEach((v, i) => {
    if (!v?.noPhrase) return;
    delete v.noPhrase;
    if (!v.backdrop || !bareWordsCard(v) || v.counter) return;
    const same = (/** @type {any} */ x) => x && (x.url ?? x.mediaUrl) === v.backdrop;
    const donor = [list[i - 1], list[i + 1]].find(same) ?? list.find((x) => x?.type === "clip" && same(x)) ?? (o.pool ?? []).find(same);
    if (!donor) return;
    const move = donor.move?.kind === "push" ? "pull" : "push";
    wearRecord(v, donor);
    Object.assign(v, { type: "clip", url: v.backdrop, ...heldFootage({ ...donor, url: v.backdrop }, v), held: true, shotType: "archival-video", motion: "push", said: v.said ?? v.text, text: "", title: "", kinetic: false,
      move: { kind: move, amount: 0.06, dir: donor.move?.dir === 1 ? -1 : 1, ease: "inOut", why: "no whole phrase for a card: the picture holds the moment" } });
    delete v.graphic; delete v.backdrop; delete v.backdropIn; delete v.relevance;
    out.push(String(v.id));
  });
  return out;
}
