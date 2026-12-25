/**
 * J1: no shot may ever be empty.
 *
 * Hyatt film 477c6f27 (run 47621529965) had 35 blank beige frames: one Pixabay clip (348144_large.mp4) was 416 MB,
 * over the downloader's 400 MB limit, so every shot that held it fell to a "stand-in" paper card whose text was empty
 * (render/fallback-card.mjs finds no quoted words and no title in a held shot). Repair is done BEFORE rendering, from a
 * list of picture URLs that proved unusable (missing, too big, not decodable):
 *   1. the shot's own spare picture that is usable;
 *   2. another on-topic picture from the film's bank not on screen within WINDOW seconds either side;
 *   3. the topic's mechanism diagram (mechPreset) when the sentence talks about that mechanism;
 *   4. a designed text card holding the words being spoken (never empty).
 * Pure: no network, no ffmpeg (render/render-film.mjs measures which URLs are bad).
 */

/** A picture may not come back within this many seconds. */
import { wearRecord } from "./credit-chips.mjs";
import { MOTION_PROFILES, decideMove } from "./motion.mjs";
import { REPEAT_RULE } from "./footage-variety.mjs";
import { quotedComment } from "./split-shots.mjs";

/** D1(B1 follow-up): a still that fills a shot gets a camera move like every other still (the renderer moves only a still with a `move` record). @param {any} v @param {any[]} moves */
export function fillMove(v, moves) {
  const move = decideMove({ intent: /** @type {any} */ ("read"), seconds: (Number(v.end) - Number(v.start)) || 3, profile: MOTION_PROFILES.documentary, level: "balanced", previous: moves, index: moves.length });
  moves.push(move);
  v.move = move;
  v.motion = "push";
}

// Owner (13 Dec 2026, "every picture looks the same"): no picture repeats inside the repeat window of engine/src/footage-variety.mjs (600 s).
export const NO_REPEAT_SECONDS = REPEAT_RULE.windowSeconds;

const STOP = new Set("the a an and or of to in on at for by with from as is was were be been it its this that these those his her their our your you we they he she i not no but so if than then into over under about after before during while which who whom what when where why how also just only very more most some any each every other another such own same too can could would should may might will shall do does did done have has had having".split(" "));

/** @param {unknown} s @returns {string[]} the meaningful lower-case words of a text */
export function topicWords(s) {
  return [...new Set(String(s ?? "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)))];
}

/** A "quote" card whose text is the narrator's own sentence, not a quotation (no quotation marks): plain text for the fill and for the card gate. @param {any} v */
export function plainQuote(v) {
  return Boolean(v && v.type === "card" && String(v.shotType) === "quote" && !v.graphic && !/["“”]/.test(String(v.text ?? "")));
}

/** @param {any} v a timeline shot @returns {boolean} true when the shot has a designed graphic or words of its own */
function hasContent(v) {
  // A designed moment (diagram, timeline, stat, date, document, map, chart, title) is content even before its words are set: the bank
  // fill must never overwrite it with a scan (Hyatt run 48670780051 lost its rod and box-beam animations to report pages).
  return Boolean(String(v.text ?? "").trim() || v.graphic || v.map || v.chart || v.split?.length || v.counter || v.highlight || (v.type === "card" && EARNED.has(String(v.shotType)) && !plainQuote(v)));
}

/**
 * The shots that would render as an empty frame: a picture whose file is unusable, or a card with nothing on it.
 * @param {any[]} video @param {Set<string>} [bad] URLs that proved unusable
 * @returns {string[]} shot ids
 */
export function emptyShots(video, bad = new Set()) {
  return (video ?? []).filter((v) => v && v.type !== "black" && ((v.type === "clip" && v.url && bad.has(String(v.url))) || (v.type === "card" && !hasContent(v)))).map((v) => String(v.id));
}

/** The words spoken over a shot's seconds. @param {any[] | undefined} captions @param {number} from @param {number} to */
export function spokenOver(captions, from, to) {
  const mid = (from + to) / 2;
  const hit = (captions ?? []).find((c) => mid >= Number(c.start) && mid < Number(c.end)) ?? (captions ?? []).reduce((best, c) => (best && Math.abs((best.start + best.end) / 2 - mid) < Math.abs((c.start + c.end) / 2 - mid) ? best : c), null);
  return String(hit?.text ?? "").replace(/\s+/g, " ").trim();
}

/**
 * The shots that show a picture the viewer saw less than `window` seconds ago, with another picture in between (a hold of
 * one picture over contiguous shots is one use, not a return).
 * @param {any[]} video @param {number} [window] @param {Set<string>} [bad]
 * @returns {string[]} shot ids
 */
export function returnsInWindow(video, window = NO_REPEAT_SECONDS, bad = new Set()) {
  /** @type {Map<string, { end: number, last: number }>} */
  const seen = new Map();
  /** @type {string[]} */
  const out = [];
  let prev = "";
  let flagged = false;
  (video ?? []).forEach((v, i) => {
    if (!v || v.type !== "clip" || !v.url || bad.has(String(v.url))) { prev = ""; flagged = false; return; }
    const u = String(v.url);
    const was = seen.get(u);
    // A return, and the rest of the hold that follows it (those shots go with it).
    const runOn = prev === u && flagged;
    const back = Boolean(was && prev !== u && Number(v.start) - was.end < window);
    if (back || runOn) out.push(String(v.id));
    flagged = back || runOn;
    seen.set(u, { end: Number(v.end), last: i });
    prev = u;
  });
  return out;
}

/**
 * Repair every shot that would be empty. Mutates `video` in place and returns what it did.
 * @param {any[]} video
 * @param {{ bad?: Set<string>, extra?: any[], accept?: (c: any) => boolean, noReturns?: boolean, captions?: any[], mech?: { preset: string, words: string[] } | null, title?: string, window?: number, minOverlap?: number }} [o]
 * @returns {{ before: number, after: number, returnsBefore: number, returnsAfter: number, to: Record<string, number>, changes: { id: string, to: string, url?: string }[] }}
 */
export function repairEmptyShots(video, o = {}) {
  const first = repairOnce(video, o);
  // A repair can turn a run of one picture into a return (A A A -> A card A): go again until nothing comes back, at most 4 times.
  for (let pass = 1; pass < 4 && o.noReturns && returnsInWindow(video, o.window ?? NO_REPEAT_SECONDS, o.bad ?? new Set()).length; pass += 1) {
    const more = repairOnce(video, o);
    first.changes.push(...more.changes);
    for (const [k, n] of Object.entries(more.to)) first.to[k] = (first.to[k] ?? 0) + n;
    first.returnsAfter = more.returnsAfter;
    first.after = more.after;
  }
  return first;
}

/** @param {any[]} video @param {any} o */
function repairOnce(video, o) {
  // A designed card with no words yet is given the words spoken over it (the renderer draws a diagram or a stat from them).
  for (const v of video) if (v && v.type === "card" && EARNED.has(String(v.shotType)) && !String(v.text ?? "").trim() && !v.graphic && !v.map && !v.chart) { const said = spokenOver(o.captions, Number(v.start), Number(v.end)); if (said) v.text = said; }
  /** @type {any[]} */
  const fillMoves = video.filter((/** @type {any} */ x) => x.move).map((/** @type {any} */ x) => x.move);
  const bad = o.bad ?? new Set();
  const window = o.window ?? NO_REPEAT_SECONDS;
  const minOverlap = o.minOverlap ?? 1;
  const before = emptyShots(video, bad);
  const returns = o.noReturns ? returnsInWindow(video, window, bad) : [];
  // yieldPlain: a card that is only the narrator's own sentence typed on screen (a kinetic or quote card) is not a picture: it yields to a bank
  // picture when one fits (Hyatt run 48729529211: 67 of 116 shots were such cards and the fill, which took only empty cards, never touched them).
  const plainText = o.yieldPlain ? video.filter((/** @type {any} */ v) => v && v.type === "card" && String(v.text ?? "").trim() && !v.graphic && !v.counter && !v.map && !v.chart && !v.split?.length && !v.highlight && !v.chapterTitle && (!EARNED.has(String(v.shotType)) || plainQuote(v))).map((/** @type {any} */ v) => String(v.id)) : [];
  /** @type {{ id: string, to: string, url?: string }[]} */
  const changes = [];
  // W13: `force` = shots the visual editor wants another picture for (never turned into a card); `refuse(url)` = pictures not to offer (full text pages).
  const force = o.force instanceof Set ? o.force : new Set(o.force ?? []);
  const worst = new Set([...before, ...returns, ...force, ...plainText]);
  const picture = (/** @type {any} */ v) => v.type === "clip" && v.url && !bad.has(String(v.url));
  // The bank: every distinct usable picture the film already holds, with the words that describe it.
  /** @type {Map<string, any>} */
  const bank = new Map();
  for (const v of video) if (picture(v) && !v.elsewhere && !quotedComment(v) && !worst.has(String(v.id)) && !bank.has(String(v.url)) && !(o.refuse && o.refuse(String(v.url))) && (!o.accept || o.accept({ title: v.sourceTitle, sourcePageUrl: v.sourcePageUrl, url: v.url }))) bank.set(String(v.url), { url: String(v.url), still: Boolean(v.still), sourcePageUrl: v.sourcePageUrl ?? null, licence: v.licence ?? null, title: String(v.sourceTitle ?? ""), relevance: Number(v.relevance), words: new Set(topicWords(`${v.sourceTitle ?? ""} ${String(v.sourcePageUrl ?? "").replace(/^https?:\/\/[^/]+/, "").replace(/[-_/]/g, " ")}`)) });
  // The topic's own bank (the report's figures, real photographs) that the timeline did not use: on-topic by construction, offered when the line shares no word with the timeline's pictures.
  for (const e of o.extra ?? []) {
    const url = String(e?.url ?? e?.mediaUrl ?? "");
    if (!url || bad.has(url) || bank.has(url) || (o.refuse && o.refuse(url)) || (o.accept && !o.accept(e))) continue;
    bank.set(url, { url, still: e.still !== false, photo: e.photo === true, document: e.document === true, sourcePageUrl: e.sourcePageUrl ?? null, licence: e.licence ?? null, title: String(e.title ?? ""), relevance: NaN, bank: true, words: new Set(topicWords(`${e.title ?? ""} ${e.caption ?? ""}`)) });
  }
  /** @type {Map<string, number>} how many shots this repair already gave each picture (spreads the use) */
  const given = new Map();
  // One picture shows at most twice in a film (60 s apart, the window below), then another picture or a designed card.
  const maxUses = o.maxUses ?? 2;
  /** @type {Map<string, number>} */
  const held = new Map();
  for (const v of video) if (picture(v) && !worst.has(String(v.id)) && v.url) { const u = String(v.url); const prev = video[video.indexOf(v) - 1]; if (!(prev && picture(prev) && String(prev.url) === u)) held.set(u, (held.get(u) ?? 0) + 1); }
  const mechAt = video.filter((v) => v.graphic?.template === "mechanism").map((v) => Number(v.start));
  for (const v of video) {
    if (!worst.has(String(v.id))) continue;
    const said = spokenOver(o.captions, Number(v.start), Number(v.end)) || String(v.text ?? "");
    const need = new Set(topicWords(`${said} ${String(v.brief ?? "").replace(/^R\d\s+/, "")}`));
    const usedNear = (/** @type {string} */ url) => video.some((x) => x !== v && picture(x) && String(x.url) === url && Number(x.start) < Number(v.end) + window && Number(x.end) > Number(v.start) - window);
    // 1. the shot's own spare
    const spare = (v.spares ?? []).find((/** @type {any} */ s) => s?.url && !bad.has(String(s.url)) && !usedNear(String(s.url)));
    let done = false;
    if (spare) {
      Object.assign(v, { type: "clip", shotType: v.shotType === "kinetic-type" || v.shotType === "diagram" ? "archival-video" : v.shotType, url: spare.url, sourcePageUrl: spare.sourcePageUrl ?? null, licence: spare.licence ?? null, sourceIn: spare.still ? 0 : Number(spare.sourceIn) || 0, still: Boolean(spare.still), held: false });
      wearRecord(v, spare);
      if (!spare.still) delete v.still; else if (!v.move) fillMove(v, fillMoves);
      changes.push({ id: String(v.id), to: "spare", url: spare.url });
      done = true;
    }
    // 2. another picture of the bank that speaks of the same things (title/page words share a topic word with the line) and is not on screen near this shot
    if (!done) {
      let best = null; let bestScore = -Infinity;
      for (const c of bank.values()) {
        if (usedNear(c.url)) continue;
        // A small event figure (a diagram under 1280 px) is shown once, framed as a document: a last resort behind every full-size picture.
        if ((held.get(c.url) ?? 0) + (given.get(c.url) ?? 0) >= (c.document ? 1 : maxUses)) continue;
        let overlap = 0; for (const w of c.words) if (need.has(w)) overlap += 1;
        // No shared word: with a topic lock every picture here is on-topic, so a figure of the topic's own bank still beats a card (least used first).
        if (overlap < minOverlap && !o.accept) continue;
        // A real photograph of the event beats a scanned report page when both fit, and the film opens on one.
        const score = overlap * 10 + (c.bank ? 3 : 0) + (c.photo ? 8 + (Number(v.start) < 30 ? 20 : 0) : 0) - (c.document ? 15 : 0) + (Number.isFinite(c.relevance) ? c.relevance : 0) - ((held.get(c.url) ?? 0) + (given.get(c.url) ?? 0)) * 12;
        if (score > bestScore) { best = c; bestScore = score; }
      }
      if (best) {
        Object.assign(v, { type: "clip", shotType: v.shotType === "kinetic-type" || v.shotType === "diagram" ? "archival-video" : v.shotType, url: best.url, sourcePageUrl: best.sourcePageUrl, licence: best.licence, sourceTitle: best.title, sourceIn: 0, still: best.still, held: false });
        if (!best.still) delete v.still; else if (!v.move) fillMove(v, fillMoves);
        if (best.document) v.smallDocument = true; else delete v.smallDocument;
        given.set(best.url, (given.get(best.url) ?? 0) + 1);
        changes.push({ id: String(v.id), to: "bank", url: best.url });
        done = true;
      }
    }
    if (done) continue;
    // A plain text card that no picture could replace stays as it is (its whole sentence), for the design fill to draw if its words allow.
    if (plainText.includes(String(v.id)) && !before.includes(String(v.id)) && !returns.includes(String(v.id)) && !force.has(String(v.id))) continue;
    if (force.has(String(v.id)) && !before.includes(String(v.id)) && !returns.includes(String(v.id))) continue; // W13: nothing better to show: it stays as it is
    // 3. the topic's mechanism diagram, when this line talks about the mechanism and no diagram ran in the last 25 s
    const words = topicWords(said);
    const mechHit = o.mech?.words?.some((/** @type {string} */ w) => words.includes(w)) ?? false;
    const text = said || String(o.title ?? "").trim() || "Engineering disasters";
    const clear = { type: "card", url: null, sourcePageUrl: null, licence: null, motion: "none", still: undefined, spares: undefined, held: false, sourceTitle: undefined, text };
    // The topic's mechanism drawing shows at most twice in a film, 60 s apart (Hyatt: "Load shared twice" came up 14 times, 25 s apart).
    const mechUses = video.filter((/** @type {any} */ x) => x.graphic?.template === "mechanism" && x.graphic.preset === o.mech?.preset).length;
    if (o.mech && mechHit && mechUses < (o.maxMech ?? 2) && !mechAt.some((t) => Math.abs(t - Number(v.start)) < (o.mechGap ?? 60))) {
      // mechFill: a stand-in the repair made (render/design-fill.mjs capMechanisms holds it to the repeat cap; a planned card is not).
      Object.assign(v, clear, { shotType: "diagram", mechFill: true, graphic: { template: "mechanism", preset: o.mech.preset } });
      mechAt.push(Number(v.start));
      changes.push({ id: String(v.id), to: "mechanism" });
      continue;
    }
    // 4. a designed text card with the words being spoken
    Object.assign(v, clear, { shotType: "kinetic-type" });
    changes.push({ id: String(v.id), to: "card" });
  }
  /** @type {Record<string, number>} */
  const to = {};
  for (const c of changes) to[c.to] = (to[c.to] ?? 0) + 1;
  return { before: before.length, after: emptyShots(video, bad).length, returnsBefore: returns.length, returnsAfter: o.noReturns ? returnsInWindow(video, window, bad).length : 0, to, changes };
}

/** Card types that earn their place: a number, a quote, a date, a title, a diagram, a map, a chart, a document. */
const EARNED = new Set(["title", "quote", "stat", "timeline", "diagram", "document", "datestamp", "map", "chart"]);

/**
 * The share of shots that are a plain text card (words with nothing else): filler, not a number or a quote.
 * @param {any[]} video
 * @returns {{ plain: number, total: number, share: number }}
 */
export function plainCardShare(video) {
  const shots = (video ?? []).filter((v) => v && v.type !== "black");
  const plain = shots.filter((v) => v.type === "card" && !v.graphic && !v.counter && !v.map && !v.chart && !v.split?.length && !v.highlight && (!EARNED.has(String(v.shotType)) || plainQuote(v))).length;
  return { plain, total: shots.length, share: shots.length ? Math.round((plain / shots.length) * 1000) / 1000 : 0 };
}

/**
 * A picture whose own title or page spells the site's full name ("St. Francis Dam") is this film's, though the topic lock kept only the
 * common words of the topic ("dam", "failure"): St. Francis run 51416961984 lost the man at the crack, the HAER site views and both
 * SFA photographs that way. Only a name made of a lock word AND a proper name counts; a barred or wrong-place picture stays refused.
 * @param {any} c @param {any} lock @param {string} why topicLocked's reason
 */
export function namesTheSite(c, lock, why) {
  if (/^(excluded|wrong place)/.test(why)) return false;
  const flat = (/** @type {string} */ s) => ` ${s.toLowerCase().replace(/\bsaint\b/g, "st").replace(/[^a-z0-9]+/g, " ").trim()} `;
  const label = flat(String(lock?.mapPoint?.label ?? "")), words = label.trim().split(" ");
  const known = (/** @type {string} */ w) => (lock?.entities ?? []).includes(w);
  if (!words.some(known) || words.filter((w) => !known(w) && w.length > 2).length < 1) return false;
  let page = String(c?.sourcePageUrl ?? "");
  try { page = decodeURIComponent(page); } catch { /* the address as it stands */ }
  return flat(`${c?.title ?? ""} ${page}`).includes(label);
}
