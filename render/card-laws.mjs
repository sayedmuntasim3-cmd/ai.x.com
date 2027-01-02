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
import { REPEAT_RULE } from "../engine/src/footage-variety.mjs";
import { heldFootage, quotedComment } from "../engine/src/split-shots.mjs";
import { topicWords } from "../engine/src/blank-shots.mjs";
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
export function wordsOnly(v, plainDiagram = false) {
  return Boolean(v && v.type === "card" && !v.counter && !v.map && !v.chart && !v.chapterTitle && !v.moment && !v.highlight && !v.split?.length && !v.kit && v.style !== "paper"
    && !(v.graphic && v.graphic.template) && (plainDiagram ? !/^(mechanism|timeline)$/.test(String(v.shotType ?? "")) && !v.mechFill : !/^(mechanism|diagram|timeline)$/.test(String(v.shotType ?? ""))));
}

/** @param {any} v */
const pictured = (v) => Boolean(v && v.type === "clip" && v.url && overPicture(v) && !quotedComment(v));

/** A card becomes the picture beside it, moving the other way. @param {any} v @param {any} donor */
function hold(v, donor) {
  const prev = donor.move;
  const kind = ["push", "pull", "pan", "drift"].find((x) => x !== prev?.kind) ?? "push";
  Object.assign(v, { type: "clip", url: donor.url, sourcePageUrl: donor.sourcePageUrl ?? null, licence: donor.licence ?? null, sourceTitle: donor.sourceTitle, ...heldFootage(donor, v), held: true, shotType: donor.shotType ?? "archival-video", contiguous: true, motion: "push", said: v.said ?? v.text, text: "", title: "", kinetic: false,
    move: { kind, amount: Number(prev?.amount) > 0 ? prev.amount : 0.06, dir: prev?.dir === 1 ? -1 : 1, ease: "inOut", why: "film law: a run of designed cards is broken by the picture beside it" } });
  delete v.graphic; delete v.relevance;
}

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
    // Two number cards back to back (Johnstown, run 51658502740: "2 minutes" for 1.0 s, then "75 feet"): the shorter gives its place to the picture beside them.
    const back = list[i - 1];
    if (repeat && t === "counter" && [v, back].every((x) => x?.counter && x.type === "card" && !x.graphic && !x.locked && !x.owner)) {
      const less = v.end - v.start < back.end - back.start ? v : back;
      // A number is information, not filler: only one too quick to be read (0.8 s and 0.25 s a word) goes.
      const quick = less.end - less.start < 0.8 + 0.25 * String(less.text || less.title || "").split(/\s+/).filter(Boolean).length;
      const donor = !quick ? null : (less === v ? [list[i + 1], list[i - 2]] : [list[i - 2], list[i + 1]]).find((d) => pictured(d));
      if (donor) { hold(less, donor); delete less.counter; less.text = ""; held.push({ id: idOf(less), from: idOf(donor), why: "two number cards back to back" }); if (less === v) { run = 0; prevTemplate = ""; } else run = 1; return; }
    }
    if ((repeat || tooMany) && wordsOnly(v)) {
      const donor = [list[i - 1], list[i + 1], list[i - 2], list[i + 2]].find((d) => pictured(d));
      if (donor) {
        hold(v, donor);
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

/** One picture may hold the beats after it this long (the critic's own hold limit); then the next held beat shows another. */
export const HOLD_RUN = 9;

/**
 * The passes above hand a card's beat to the picture beside it, and that picture may itself be held: the St. Francis film
 * (run 51416961984) stood on one photograph for 76 s, and half of its 30 minutes were such runs. Past HOLD_RUN seconds the held beat
 * takes another picture of the film or its bank: a real photograph, shown under REPEAT_RULE.limit times, not on screen within
 * REPEAT_RULE.floorSeconds, the one that shares most words with the line first, then the least used. With none free it stays as it is.
 * @param {any[]} video changed in place @param {{ pool?: any[], bad?: Set<string>, captions?: any[], maxRun?: number }} [o] pool: bank pictures the topic lock let through
 * @returns {{ spread: { id: string, url: string }[], stuck: string[] }} the beats that got another picture, and those that found none
 */
export function spreadHolds(video, o = {}) {
  const list = video ?? [], maxRun = o.maxRun ?? HOLD_RUN;
  /** @type {{ id: string, url: string }[]} */ const spread = [];
  /** @type {string[]} */ const stuck = [];
  const words = (/** @type {any} */ x) => new Set(topicWords(`${x.sourceTitle ?? x.title ?? ""} ${x.caption ?? ""}`));
  /** @type {Map<string, any>} */ const choice = new Map();
  const add = (/** @type {any} */ x) => { const url = String(x?.url ?? ""); if (url && !choice.has(url) && !o.bad?.has(url)) choice.set(url, { from: { ...x }, words: words(x) }); };
  for (const e of o.pool ?? []) if (e?.photo === true && e.still !== false && !e.document && !e.aiGenerated) add(e);
  for (const v of list) if (pictured(v) && v.still && !v.smallDocument && !v.docMoment && !v.elsewhere && !v.illustration && !v.owner && !/^image \d+ of /i.test(String(v.sourceTitle ?? "")) && /^https?:/i.test(String(v.url))) add(v);
  const spoken = (o.captions ?? []).flatMap((c) => c.words ?? []);
  const uses = (/** @type {string} */ url) => list.filter((v, i) => v?.url === url && list[i - 1]?.url !== url).length;
  const near = (/** @type {string} */ url, /** @type {any} */ v) => list.some((x) => x?.url === url && Number(x.start) < Number(v.end) + REPEAT_RULE.floorSeconds && Number(x.end) > Number(v.start) - REPEAT_RULE.floorSeconds);
  let from = 0, /** @type {any} */ old = null, /** @type {any} */ now = null;
  list.forEach((v, i) => {
    const prev = list[i - 1];
    if (!pictured(v) || !pictured(prev)) { old = now = null; from = Number(v?.start) || 0; return; }
    const holds = (v.held || v.contiguous) && v.still && !v.owner && !v.locked && !v.coldOpen && !v.chapterTitle;
    // The rest of a run whose picture was changed goes on with the new one.
    const follows = now && holds && v.url === old;
    if (!follows && v.url !== prev.url) { old = now = null; from = Number(v.start); return; }
    if (!follows) now = null;
    if (Number(v.end) - from <= maxRun + 0.001) { if (follows) wear(v, now); return; }
    if (!holds) return;
    const line = new Set(topicWords(`${spoken.filter((w) => w.start >= v.start - 0.05 && w.start < v.end).map((w) => w.text).join(" ")} ${v.said ?? ""}`));
    let best = null, score = -Infinity;
    for (const [url, c] of choice) {
      const n = uses(url);
      if (n >= REPEAT_RULE.limit || near(url, v)) continue;
      const s = [...c.words].filter((w) => line.has(w)).length * 10 - n;
      if (s > score) { best = c.from; score = s; }
    }
    if (!best) { stuck.push(idOf(v)); if (follows) wear(v, now); return; }
    old = follows ? old : v.url;
    now = best;
    from = Number(v.start);
    wear(v, now);
    delete v.contiguous;
    spread.push({ id: idOf(v), url: String(now.url) });
  });
  return { spread, stuck };
}

/** @param {any} v @param {any} donor a still */
function wear(v, donor) {
  wearRecord(v, donor);
  for (const k of ["relevance", "crop", "framing", "frame", "focus", "detail", "sharp", "spares"]) delete v[k];
  Object.assign(v, { url: donor.url, ...heldFootage(donor, v), held: true, contiguous: true });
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

/** The shot types the frame judge reads as text pages (engine/src/frame-judge.mjs). */
const READ_TYPES = new Set(["title", "quote", "document", "kinetic-type"]);
/** A picture that gives time to a card keeps at least this much, seconds. */
const PICTURE_KEEPS = 1.8;

/**
 * Every card of words stays up long enough to be read: 0.8 s and 0.25 s a word, the frame judge's own rule. A card cut
 * shorter takes the missing part from the picture after it, else from the picture before it; a card with no picture that can
 * spare the time is left. Pure: changes the shots in place, returns the ids it gave time to.
 * @param {any[]} video @param {number} fps @returns {string[]}
 */
export function readingTime(video, fps, o = {}) {
  const given = [];
  const need = (/** @type {any} */ v) => { const words = String(v.title || v.text || "").split(/\s+/).filter(Boolean).length; return words ? Math.ceil((0.8 + words * 0.25) * fps + 1) : 0; };
  for (let i = 0; i < video.length; i += 1) {
    const v = video[i];
    if (v?.type !== "card" || !READ_TYPES.has(v.shotType) || v.locked) continue;
    const short = need(v) ? need(v) - Number(v.frames) : 0;
    if (!(short > 0)) continue;
    // What a neighbour can give and still be itself: a picture keeps PICTURE_KEEPS seconds, a card its own reading time.
    const spare = (/** @type {any} */ p) => {
      if (!p || p.locked || p.owner || quotedComment(p)) return false;
      if (p.type === "clip") return Number(p.frames) - short >= PICTURE_KEEPS * fps;
      return p.type === "card" && READ_TYPES.has(p.shotType) && Number(p.frames) - short >= Math.max(need(p), PICTURE_KEEPS * fps);
    };
    const after = video[i + 1], before = video[i - 1], d = short / fps;
    const from = [after, before].find((p) => p?.type === "clip" && spare(p)) ?? [after, before].find(spare);
    if (!from) {
      // No time to be had: words no viewer can read do not reach the cut; the picture beside them stands.
      const donor = [before, after, video[i - 2], video[i + 2]].find((p) => p?.type === "clip" && p.url && !p.owner && !quotedComment(p));
      if (donor && o.stand && (v.shotType === "kinetic-type" || v.shotType === "quote") && o.stand(v, donor)) given.push(idOf(v));
      continue;
    }
    if (from === after) {
      v.end += d; after.start = v.end; after.frames -= short;
      if (after.type === "clip" && !after.still) after.sourceIn = (Number(after.sourceIn) || 0) + d;
    } else { v.start -= d; before.end = v.start; before.frames -= short; }
    v.frames += short;
    given.push(idOf(v));
  }
  return given;
}
