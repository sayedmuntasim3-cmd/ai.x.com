/**
 * A held picture has a time limit. The card laws (render/card-laws.mjs) give a card of plain words the picture beside it, and that
 * shot is then "the picture beside" the next card: with no limit one photograph ran on for minutes (St. Francis run 51416961984:
 * one wooden house from 3:23 to 5:10, one canyon photo from 14:39 to 17:15; 208 held shots, 47 % of the film).
 * Here a hold ends after LIMIT seconds: the next held shot takes another still the film or its topic bank already has: the one that
 * speaks of the line, then the least used, never one seen in the last minute while any other is left.
 * Only held shots change: a shot's own picture, a card and film footage that plays on stay as they are.
 */
import { spokenOver, topicWords } from "../engine/src/blank-shots.mjs";
import { wearRecord } from "../engine/src/credit-chips.mjs";
import { isVideoUrl } from "../engine/src/split-shots.mjs";

/** The film critic's own limit for one picture (critic.hold), in seconds. */
export const LIMIT = 9;
const AWAY = 60;

/** The owner's own files (a viewer's comment, a page) belong to one line and are never lent. @param {string} url */
export const lendable = (url) => /^https?:/i.test(url) && !isVideoUrl(url);
const shows = (/** @type {any} */ v) => Boolean(v && v.type === "clip" && v.url);
const wordsOf = (/** @type {any} */ p) => new Set(topicWords(`${p.sourceTitle ?? p.title ?? ""} ${p.caption ?? ""}`));

/**
 * @param {any[]} video the shots in time order, changed in place
 * @param {{ bank?: any[], bad?: Set<string>, accept?: (c: any) => boolean, captions?: any[], limit?: number }} [o]
 * @returns {{ changed: { id: string, from: string, to: string }[], longest: { before: number, after: number } }}
 */
export function limitHolds(video, o = {}) {
  const limit = o.limit ?? LIMIT, bad = o.bad ?? new Set();
  /** @type {Map<string, any>} */
  const pool = new Map();
  /** @type {Map<string, number[]>} when each picture is on screen as a shot's own choice */
  const at = new Map();
  const mark = (/** @type {any} */ v) => { const u = String(v.url); at.set(u, [...(at.get(u) ?? []), Number(v.start)]); };
  for (const v of video) {
    if (!shows(v) || v.held === true) continue;
    mark(v);
    const url = String(v.url);
    // `elsewhere`: a picture of another place, right only over the line that chose it.
    if (lendable(url) && !bad.has(url) && !v.elsewhere && !v.smallDocument && !pool.has(url)) pool.set(url, { record: recordOf(v), words: wordsOf(v) });
  }
  for (const e of o.bank ?? []) {
    const url = String(e?.url ?? e?.mediaUrl ?? "");
    if (!lendable(url) || e.still === false || e.document === true || e.elsewhere || bad.has(url) || pool.has(url) || (o.accept && !o.accept(e))) continue;
    pool.set(url, { record: { ...e, url }, words: wordsOf(e) });
  }
  const before = longestStill(video);
  /** @type {{ id: string, from: string, to: string }[]} */
  const changed = [];
  let shown = "", since = 0;
  /** @type {any} */ let last = null;
  for (const v of video) {
    if (!shows(v)) continue;
    const url = String(v.url), start = Number(v.start), end = Number(v.end);
    if (v.held !== true || isVideoUrl(url)) {
      if (url !== shown) { shown = url; since = start; }
      last = v; continue;
    }
    // The hold goes on with the picture on screen now, until its time is up. A card between two holds does not start the clock again.
    if (last && shown && !isVideoUrl(shown) && lendable(shown) && end - since <= limit) {
      if (url !== shown) { put(v, recordOf(last)); v.contiguous = true; changed.push({ id: String(v.id), from: url, to: shown }); }
      last = v; continue;
    }
    const need = new Set(topicWords(`${v.said ?? ""} ${spokenOver(o.captions, start, end)}`));
    /** @type {any} */ let best = null; let bestScore = -Infinity;
    for (const [u, p] of pool) {
      if (u === shown) continue;
      const gap = Math.min(Infinity, ...(at.get(u) ?? []).map((s) => Math.abs(s - start)));
      let fit = 0; for (const w of p.words) if (need.has(w)) fit += 1;
      const score = (gap < AWAY ? gap - 1000 : 0) + Math.min(fit, 3) * 3 - (at.get(u) ?? []).length * 4 + Math.min(gap, 600) / 600;
      if (score > bestScore) { best = p; bestScore = score; }
    }
    if (best) { put(v, best.record); delete v.contiguous; mark(v); changed.push({ id: String(v.id), from: url, to: String(v.url) }); }
    if (String(v.url) !== shown) { shown = String(v.url); since = start; }
    last = v;
  }
  return { changed, longest: { before, after: longestStill(video) } };
}

/** The picture a shot shows, with its own name, page, licence, credit and author. @param {any} v */
export const recordOf = (v) => ({ url: String(v.url), sourcePageUrl: v.sourcePageUrl, licence: v.licence, title: v.sourceTitle, credit: v.credit, ...(v.elsewhere ? { elsewhere: v.elsewhere } : {}), ...(v.author?.of === String(v.url) ? { creator: v.author.name } : {}) });

/** Give a shot another still, with that still's own name, licence and credit. @param {any} v @param {any} p */
export function put(v, p) {
  for (const k of ["frame", "focus", "framing", "crop", "detail", "speed", "relevance", "playsOn", "smallDocument"]) delete v[k];
  Object.assign(v, { url: String(p.url), still: true, sourceIn: 0 });
  wearRecord(v, p);
}

/** The longest time one still stays the picture on screen, cards between its shots included. @param {any[]} video @returns {number} seconds */
export function longestStill(video) {
  let url = "", since = 0, longest = 0;
  for (const v of video) {
    if (!shows(v)) continue;
    if (String(v.url) !== url) { url = String(v.url); since = Number(v.start); }
    if (!isVideoUrl(url)) longest = Math.max(longest, Number(v.end) - since);
  }
  return Math.round(longest * 10) / 10;
}
