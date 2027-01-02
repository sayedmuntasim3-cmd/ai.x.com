#!/usr/bin/env node
// @ts-check
/**
 * The last look: our own eyes on every picture of the finished plan, after every pass that fills or changes shots.
 * The pictures step looks only at its own first choice, so on Deepwater run 51534959760 214 of 390 pictures on screen had never
 * been looked at for their line. A refused picture is marked and the critic warns (critic.wrongPicture).
 *
 * The two judges' refusals change the picture (31 Dec 2026: Surfside run 52930021242 kept a 1960 TV still, a medal and a census
 * page on screen with every one refused): another still both judges accept takes its place, else the line is handed to the
 * drawing from its own words (explain-shots.mjs); with neither it stays, marked. The 2B eyes alone only mark, as before.
 * ZUPONA_LAST_LOOK_ACTS=on acts on them too, =off changes nothing. Stopping the release and re-picking stay behind =on.
 *
 * The opening and the refused pictures are also shown to a stronger free model, and that one may change a picture (third-judge.mjs).
 *
 * When the job has the two judges (frame-judge-two.mjs) they judge instead of the 2B eyes.
 *
 *   node render/last-look.mjs --run run --timeline plan/timeline.json [--minutes 45]
 *   node render/last-look.mjs --timeline plan/timeline.round.json --apply run/last-look.json     (no eyes: the same verdicts again)
 */
import { spawn } from "node:child_process";
import { runBankFile } from "../scripts/run-bank.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { moveAiLabel } from "../engine/src/owner-library.mjs";
import { offeredTo } from "../engine/src/bank-lines.mjs";
import { quietChoices, recordNames, timesShown, shotsUnderNames } from "../engine/src/named-people.mjs";
import { judgePicture, lastLookActs, STANDARD } from "./critic.mjs";
import { belongs, judgeUrls, recordShare, seeAnyone, showsLine, storyName, twoJudges } from "./frame-judge-two.mjs";
import { lineKind } from "../engine/src/drawn-lines.mjs";
import { REDRAW_SHARE } from "../engine/src/match-score.mjs";
import { offItsLine } from "../engine/src/after-event.mjs";
import { offItsTime, storyTimes } from "../engine/src/story-time.mjs";
import { picturesToTheirTime, scriptOfRun } from "./story-time.mjs";
import { readingTime } from "./card-laws.mjs";
import { plainCard, standAsPicture } from "./picture-taste.mjs";
import { samePictureRecord } from "../engine/src/picture-identity.mjs";
import { REPEAT_RULE } from "../engine/src/footage-variety.mjs";
import { OWN_DOUBT, ownLook, ownVisionUrl } from "./asset-rank/own-eyes.mjs";
import { PICTURED, looksOfMedia } from "../engine/src/picture-block.mjs";
import { responseEarly, tooEarly } from "../engine/src/own-structure.mjs";
import { spokenOver } from "../engine/src/blank-shots.mjs";
import { THIRD, askThird, thirdLine, thirdLook } from "./third-judge.mjs";
import { explainWeakShots } from "./explain-shots.mjs";
import { damMaterial } from "./design-fill.mjs";
import { screenCredits } from "../engine/src/credit-chips.mjs";
import { ensureStillMoves } from "../engine/src/still-moves.mjs";
import { capLine, capShots } from "./shot-caps.mjs";
import { isReplacement, ownNames, replacedStory } from "../engine/src/replaced-thing.mjs";
import { thinLine, thinStory } from "./thin-story.mjs";

/**
 * Only the eyes' own "no" (under OWN_DOUBT) changes a picture. A doubtful refusal is marked and left: on Old River run
 * 51360071052 swapping those made the picture better 3 times in 9.
 */
const TRIES = 12;
/**
 * The judges' share of "yes" a replacement needs. Far over the refusal bar (frame-judge-two.mjs JUDGE_UNDER, 5 %), which
 * only says "not surely wrong": a picture put on in a refused one's place has to be a clear yes.
 */
export const REPLACE_SURE = 0.5;
const NEAR = 4;
const VIDEO = /\.(mp4|webm|ogv|mov)(\?|$)/i;

/** "SC0001-1.2" and "SC0001-1-V0" speak their parent's line. @param {string} id */
export const baseId = (id) => String(id).replace(/(\.\d+|-V\d+)+$/, "");

/** How sure the own eyes were of "yes" (their `why` says it), or null. @param {string} why */
export function yesSure(why) {
  const m = /(\d+)% sure of yes/.exec(String(why ?? ""));
  return m ? Number(m[1]) / 100 : null;
}

/**
 * The words under a shot and the sentence they are from.
 * @param {any} v @param {Map<string, string>} sentences by shot id @param {any[]} captions
 */
export function lineOf(v, sentences, captions) {
  const heard = (captions ?? []).filter((c) => Number(c.end) > Number(v.start) + 0.2 && Number(c.start) < Number(v.end) - 0.2).map((c) => String(c.text ?? "")).join(" ").trim();
  const sentence = sentences.get(baseId(v.id)) ?? heard;
  return { sentence, heard: heard || sentence };
}

/**
 * The shot's other pictures: its own spares first, then what the pictures step ranked for it. Never one already on screen,
 * never one under the critic's relevance floor, never the maker's own file.
 * @param {any} v @param {any[]} ranked candidates-C1 `ranked` of this shot @param {Set<string>} used
 */
export function others(v, ranked, used) {
  const out = [];
  // Stills only: a picture holds any shot's length, a clip that was never probed may not.
  const add = (/** @type {any} */ c) => {
    if (!c.url || VIDEO.test(c.url) || used.has(c.url) || out.some((x) => x.url === c.url)) return;
    if (Number.isFinite(c.relevance) && c.relevance < STANDARD.relevanceMin) return;
    out.push(c);
  };
  for (const s of v.spares ?? []) add({ ...s, sourceTitle: s.title, author: s.creator });
  for (const r of ranked ?? []) {
    const p = r.pick ?? {};
    const licence = typeof p.licence === "string" ? p.licence : p.licence?.name;
    add({ url: p.mediaUrl, relevance: r.relevance, sourceTitle: p.title, sourcePageUrl: p.sourcePageUrl, licence, credit: p.creditChip ?? p.credit ?? p.source, author: p.creator, still: p.kind === "image", sourceIn: p.window?.sourceIn });
  }
  return out;
}

const words = (/** @type {string} */ t) => new Set(String(t ?? "").toLowerCase().match(/[a-z]{4,}/g) ?? []);

/** The topic bank's unused pictures whose own words meet the line's, most first. @param {any[]} bank @param {string} line @param {Set<string>} used */
export function fromBank(bank, line, used) {
  const want = words(line);
  return (bank ?? [])
    .filter((b) => b.still && b.url && !used.has(b.url) && offeredTo(b, line))
    .map((b) => ({ b, n: [...words(`${b.title} ${b.caption}`)].filter((w) => want.has(w)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map(({ b }) => ({ url: b.url, ai: b.ai === true || b.aiGenerated === true, sourceTitle: b.title, sourcePageUrl: b.sourcePageUrl, licence: b.licence, credit: b.creator, author: b.creator, still: true, caption: b.caption, year: b.year, categories: b.categories }));
}

/** Put another picture on a shot, with its own credit and licence and none of the old picture's marks. @param {any} v @param {any} c */
export function swap(v, c) {
  for (const k of ["colourised", "colour", "focus", "frame", "crop", "speed", "fromClip", "fileHash", "author", "detail", "punchIns", "cropOf", "framing", "smallDocument"]) delete v[k];
  // Another part of a photograph: the framing remembers its picture (render-film.mjs cropOf).
  if (c.crop) { v.crop = { ...c.crop }; v.cropOf = c.url; }
  v.url = c.url;
  v.sourcePageUrl = c.sourcePageUrl ?? null;
  v.licence = c.licence ?? null;
  v.sourceTitle = c.sourceTitle ?? "";
  v.credit = c.credit ?? "";
  // The old picture's corner words go with it; the new picture's source is drawn only with screen credits on.
  if (v.chip) v.chip = c.credit === undefined ? v.chip : screenCredits() ? c.credit : "";
  moveAiLabel(v, c);
  if (c.author) v.author = typeof c.author === "string" ? { name: c.author, of: c.url } : c.author;
  if (Number.isFinite(c.relevance)) v.relevance = c.relevance; else delete v.relevance;
  v.sourceIn = Number(c.sourceIn) || 0;
  v.still = true;
  if (v.spares) v.spares = v.spares.filter((/** @type {any} */ s) => s.url !== c.url);
}

/** Seconds between two showings of one picture of the event, when it stands in for a stranger. */
export const AGAIN = 45;

/**
 * A stranger (not from the topic's checked bank) that the eyes refused, with no other picture and nothing to draw: the event's own
 * photograph stands there instead, one not yet shown first, else the one shown longest away. Run 52985660615 kept Marines at a table,
 * an airman's medal and a 1961 actress under the story of a fallen building. No bank: null, and the shot stays marked.
 * @param {any} v @param {any[]} bank @param {any[]} video @param {(v: any, c: any) => boolean} [ok]
 */
export function eventInstead(v, bank, video, ok = () => true) {
  const own = (bank ?? []).filter((b) => b.still && b.url && !b.document && b.ai !== true && b.aiGenerated !== true);
  if (own.some((b) => b.url === v.url)) return null; // already the event itself: only its line is weak
  const far = (/** @type {string} */ url) => Math.min(Infinity, ...video.filter((x) => x !== v && x.url === url).map((x) => Math.max(Number(x.start) - Number(v.end), Number(v.start) - Number(x.end))));
  const best = own.map((b) => ({ url: b.url, sourceTitle: b.title, sourcePageUrl: b.sourcePageUrl, licence: b.licence, credit: b.creator, author: b.creator, still: true, caption: b.caption, year: b.year, categories: b.categories, far: far(b.url) }))
    .filter((c) => c.far >= AGAIN && ok(v, c)).sort((a, b) => (a.far === b.far ? 0 : b.far - a.far))[0];
  if (!best) return null;
  const { far: _, ...c } = best;
  return c;
}

/** A picture a person chose for its line: no rule takes it off. @param {any} v */
const chosenByHand = (v) => Boolean(v.owner || v.locked || v.planned || v.ordered);

/** A candidate that is no picture of the days after under a line about something else. @param {any} c @param {{ sentence: string, heard: string }} line */
export const rightFor = (c, line) => !offItsLine({ sourceTitle: c.sourceTitle }, `${line.sentence} ${line.heard}`);

/** Neither ruins nor clean-up on a shot from before the failure. @param {any} v @param {any} c @param {any[]} captions */
export function inItsHour(v, c, captions) {
  const shot = [{ ...v, url: c.url, sourceTitle: c.sourceTitle, sourcePageUrl: c.sourcePageUrl }];
  if (tooEarly(shot, captions ?? []).length || responseEarly(shot, captions ?? []).length) return false;
  const heard = (captions ?? []).filter((x) => x.start < v.end && x.end > v.start).map((x) => x.text).join(" ");
  return !offItsTime({ sourceTitle: c.sourceTitle, caption: c.caption, year: c.year, categories: c.categories }, heard, Number(v.start), storyTimes(captions ?? [], scriptOfRun()));
}

/**
 * How likely a shot's picture is wrong, before anyone looks: the eyes' minutes end before a long film does, so they go to these
 * first (Deepwater run 53017194281: 181 of 459 never looked at, unrelated stock among them). The opening is always first.
 * @param {any} v @param {Set<string>} banked
 */
export function risk(v, banked) {
  if (Number(v.start) < OPENING) return 10;
  const page = String(v.sourcePageUrl ?? ""), title = String(v.sourceTitle ?? "");
  return (STOCK.test(page) || title.split(",").length > 5 ? 2 : 0) + (MUSEUM.test(page) ? 2 : 0) + (banked.has(String(v.url)) ? 0 : 1)
    + (Number.isFinite(v.relevance) && v.relevance < 0.3 ? 1 : 0);
}
const OPENING = 60;
const STOCK = /\b(pixabay|pexels)\.com\b/i;
const MUSEUM = /\b(metmuseum\.org|rijksmuseum\.nl|nga\.gov|loc\.gov|britishmuseum\.org)\b/i;

/**
 * Nobody looked at it (no verdict: not reached, or its frame could not be read), its own relevance is under the floor and it is
 * not of the checked bank: run 53097949687 showed a NASA rocket crew under the cement of an oil well. @param {any} v @param {any[]} bank
 */
export const unseenStranger = (v, bank) => !v.eyes && Number.isFinite(v.relevance) && v.relevance < STANDARD.relevanceMin && bank.length > 0 && !bank.some((b) => b.url === v.url || samePictureRecord(b, { ...v, title: v.sourceTitle }));

/**
 * Once more after every pass that puts a picture on screen: none of the days after stays under a line about something else while
 * the checked bank or a drawing has something for it.
 * @param {any} timeline changed in place
 * @param {{ bank?: any[], sentences?: Map<string, string>, draw?: (ids: string[]) => string[], ok?: (v: any, c: any) => boolean }} o
 * @returns {{ swaps: any[], drawn: any[] }} in last-look.json's form
 */
export function offLineSweep(timeline, o) {
  const video = timeline.video ?? [], ok = o.ok ?? (() => true);
  const used = new Set(video.map((/** @type {any} */ v) => v.url).filter(Boolean));
  /** @type {any[]} */ const swaps = [];
  /** @type {any[]} */ const drawn = [];
  for (const v of [...video]) {
    if (!PICTURED.has(String(v.type)) || !v.url || v.graphic || chosenByHand(v)) continue;
    const line = lineOf(v, o.sentences ?? new Map(), timeline.captions);
    if (!line.sentence || (rightFor(v, line) && inItsHour(v, v, timeline.captions) && !unseenStranger(v, o.bank ?? []))) continue;
    const right = (/** @type {any} */ x, /** @type {any} */ c) => rightFor(c, line) && inItsHour(v, c, timeline.captions) && ok(x, c);
    const c = fromBank(o.bank ?? [], line.sentence, used).find((x) => right(v, x)) ?? eventInstead({ ...v, url: "" }, o.bank ?? [], video, right);
    const from = v.url;
    if (c) { swap(v, c); delete v.eyes; used.add(c.url); swaps.push({ shot: String(v.id), from, to: c }); continue; }
    for (const id of o.draw?.([String(v.id)]) ?? []) drawn.push({ shot: id, from, to: { ...video.find((/** @type {any} */ x) => String(x.id) === id) } });
  }
  return { swaps, drawn };
}

/**
 * The very last pass: no picture comes back inside the floor (REPEAT_RULE, 60 s). Film 53017194281 had 58 returns after every
 * earlier pass. A clip that plays straight on into the next shot is one shot going on and is marked so; any other return takes a
 * picture of the checked bank that is nowhere near, the one for its line first. Nothing free: it stays.
 * @param {any} timeline changed in place
 * @param {{ bank?: any[], sentences?: Map<string, string> }} o
 * @returns {{ swaps: any[], playsOn: number, left: number }} swaps in last-look.json's form
 */
export function noSoonReturns(timeline, o) {
  const floor = REPEAT_RULE.floorSeconds ?? 60;
  const shots = (timeline.video ?? []).filter((/** @type {any} */ v) => v.url).sort((/** @type {any} */ a, /** @type {any} */ b) => a.start - b.start);
  const bank = (o.bank ?? []).filter((/** @type {any} */ b) => b.still && b.url && !b.document && b.ai !== true && b.aiGenerated !== true);
  // One photograph under two addresses (the bank's copy and the archive's own) is one picture (run 53097949687: one ship four times).
  /** @type {any[]} */ const firsts = [];
  const of = (/** @type {any} */ v) => { const hit = firsts.find((x) => x.url === v.url || (v.still !== false && samePictureRecord(x, v))); if (hit) return String(hit.url); firsts.push({ url: v.url, sourcePageUrl: v.sourcePageUrl, sourceTitle: v.sourceTitle, title: v.sourceTitle }); return String(v.url); };
  const key = new Map(shots.map((/** @type {any} */ v) => [v, of(v)]));
  /** Seconds from this shot to the nearest other showing of a picture. @param {any} v @param {string} url */
  const far = (v, url) => Math.min(Infinity, ...shots.filter((/** @type {any} */ x) => x !== v && key.get(x) === url).map((/** @type {any} */ x) => Math.abs(Number(x.start) - Number(v.start))));
  const times = (/** @type {string} */ url) => shots.filter((/** @type {any} */ x) => key.get(x) === url).length;
  /** @type {any[]} */ const swaps = [];
  let playsOn = 0, left = 0;
  /** @type {Map<string, any>} */ const last = new Map();
  for (const [i, v] of shots.entries()) {
    const id = String(key.get(v)), before = last.get(id), prev = shots[i - 1], next = shots[i + 1];
    last.set(id, v);
    if (!before || v.start - before.start >= floor) continue;
    if (v.contiguous && [prev, next].some((n) => n && n.url === v.url)) continue;
    if (prev === before && VIDEO.test(v.url) && v.still !== true && Math.abs(Number(prev.sourceIn ?? 0) + (prev.end - prev.start) * (Number(prev.speed) || 1) - Number(v.sourceIn ?? 0)) < 0.5 && Math.abs(v.start - prev.end) < 0.05) {
      v.contiguous = true; playsOn += 1; continue;
    }
    if (v.graphic || chosenByHand(v)) { left += 1; continue; }
    const line = lineOf(v, o.sentences ?? new Map(), timeline.captions);
    const ok = (/** @type {any} */ c) => far(v, of(c)) >= floor && times(of(c)) < REPEAT_RULE.limit && rightFor(c, line) && inItsHour(v, c, timeline.captions);
    const own = fromBank(bank, line.sentence, new Set()).filter(ok);
    const any = own.length ? own : bank.map((/** @type {any} */ b) => ({ url: b.url, sourceTitle: b.title, sourcePageUrl: b.sourcePageUrl, licence: b.licence, credit: b.creator, author: b.creator, still: true })).filter(ok);
    const c = any.sort((a, b) => times(a.url) - times(b.url))[0];
    if (!c) { left += 1; continue; }
    const from = v.url;
    swap(v, c);
    for (const k of ["eyes", "contiguous", "playsOn", "held"]) delete v[k];
    last.set(id, before);
    key.set(v, of(v));
    last.set(String(key.get(v)), v);
    swaps.push({ shot: String(v.id), from, to: c });
  }
  return { swaps, playsOn, left };
}

/**
 * @param {any} timeline changed in place
 * @param {{ look: (question: string, url: string) => Promise<string>, frame: (v: any) => Promise<string>, sentences?: Map<string, string>,
 *   ranked?: Map<string, any[]>, bank?: any[], known?: { shot: string, url: string, fits: boolean, sees?: string, why?: string }[], world?: any,
 *   over?: () => boolean, act?: boolean, draw?: (ids: string[]) => string[], fits?: (v: any, c: any) => boolean,
 *   judge?: (shot: { line: string, title: string }, image: string) => Promise<{ fits: boolean | null, sees: string, why: string }> }} o
 */
export async function lastLook(timeline, o) {
  const video = timeline.video ?? [];
  const over = o.over ?? (() => false);
  const sentences = o.sentences ?? new Map();
  /** @type {Map<string, { fits: boolean | null, sees: string, why: string }>} */
  const memo = new Map();
  for (const k of o.known ?? []) memo.set(`${k.shot}\n${k.url}`, { fits: k.fits, sees: k.sees ?? "", why: k.why ?? "" });
  const stats = { pictures: 0, looked: 0, reused: 0, refused: 0, swapped: 0, doubtful: 0, left: 0, drawn: 0, event: 0, unread: 0, notReached: 0 };
  const acts = o.act ?? (process.env.ZUPONA_LAST_LOOK_ACTS ? lastLookActs() : Boolean(o.judge));
  /** @type {string[]} shots surely wrong with no other picture */ const open = [];
  /** @type {any[]} */ const looks = [];
  /** @type {any[]} */ const swaps = [];
  const used = new Set(video.map((/** @type {any} */ v) => v.url).filter(Boolean));
  const ask = async (/** @type {any} */ v, /** @type {string} */ url, /** @type {{ sentence: string, heard: string }} */ line, /** @type {string} */ title = String(v.sourceTitle ?? "")) => {
    const key = `${baseId(v.id)}\n${url}`;
    const had = memo.get(key);
    if (had) { stats.reused += 1; return had; }
    if (over()) return null;
    stats.looked += 1;
    let image = "";
    try { image = await o.frame({ ...v, url }); } catch (e) { return { fits: null, sees: "", why: String(/** @type {any} */ (e)?.message ?? e).slice(0, 120) }; }
    const said = o.judge ? await o.judge({ line: line.heard, title }, image) : await judgePicture(o.look, { ...line, imageUrl: image, world: o.world });
    memo.set(key, said);
    return said;
  };
  const shots = video.filter((/** @type {any} */ v) => PICTURED.has(String(v.type)) && v.url);
  const banked = new Set((o.bank ?? []).map((/** @type {any} */ b) => String(b.url)));
  const order = shots.map((v, i) => ({ v, i, r: risk(v, banked) })).sort((a, b) => b.r - a.r || a.i - b.i);
  // Every picture is judged as it stands before any replacement is tried: Skyway (run 53177869534) spent 207 looks on the
  // candidates of a few shots and left 13 of its 44 pictures unread.
  for (const { v } of order) {
    const line = lineOf(v, sentences, timeline.captions);
    if (line.sentence && (chosenByHand(v) || rightFor(v, line))) await ask(v, v.url, line);
  }
  for (const { v, i } of order) {
    stats.pictures += 1;
    const line = lineOf(v, sentences, timeline.captions);
    if (!line.sentence) continue;
    // The title already says it is of the days after: refused without spending the eyes' time.
    const off = !chosenByHand(v) && !rightFor(v, line);
    const said = off ? { fits: false, sees: "", why: "of the days after, under another line: 0% sure of yes" } : await ask(v, v.url, line);
    if (!said) { stats.notReached += 1; continue; }
    if (said.fits === null) { stats.unread += 1; if (stats.unread <= 3) console.log(`::warning::Last look: a picture could not be read (${v.id}): ${said.why}`); continue; }
    const record = (/** @type {any} */ s) => { v.eyes = { fits: s.fits, sure: yesSure(s.why), sees: s.sees }; looks.push({ shot: String(v.id), url: v.url, fits: s.fits, sees: s.sees, why: s.why, line: line.heard, title: String(v.sourceTitle ?? "") }); };
    if (said.fits) { record(said); continue; }
    stats.refused += 1;
    const sure = yesSure(said.why);
    if (!acts || sure === null || sure >= OWN_DOUBT) { record(said); stats.left += 1; continue; }
    // The pictures ranked for the lines around this one are on the same part of the story; the topic's checked bank after them
    // (the candidates are mostly on screen already).
    const near = shots.slice(Math.max(0, i - NEAR), i + NEAR + 1).filter((x) => baseId(x.id) !== baseId(v.id)).flatMap((x) => o.ranked?.get(baseId(x.id)) ?? []);
    const list = [...others(v, [...(o.ranked?.get(baseId(v.id)) ?? []), ...near], used).slice(0, TRIES), ...fromBank(o.bank ?? [], line.sentence, used)].filter((c) => rightFor(c, line)).slice(0, TRIES);
    let chosen = null, verdict = null;
    for (const c of list) {
      const next = await ask(v, c.url, line, String(c.sourceTitle ?? ""));
      if (next?.fits === true && (!o.judge || (yesSure(next.why) ?? 0) >= REPLACE_SURE)) { chosen = c; verdict = next; break; }
      // A doubtful picture is still better than one the eyes say no to; it stays marked.
      if (next?.fits === false && (yesSure(next.why) ?? 0) >= OWN_DOUBT && (yesSure(next.why) ?? 0) > (yesSure(verdict?.why ?? "") ?? 0)) { chosen = c; verdict = next; }
    }
    // A title alone never marks a shot that nothing can replace: that would stop the release.
    if (!chosen) { if (!off) record(said); stats.left += 1; open.push(String(v.id)); continue; }
    const from = v.url;
    swap(v, chosen);
    used.add(chosen.url);
    record(verdict);
    swaps.push({ shot: String(v.id), from, to: chosen });
    if (verdict.fits) stats.swapped += 1; else { stats.doubtful += 1; }
  }
  // No other picture: the line goes on without one, to the drawing made from its own words (none when the words hold nothing to draw).
  /** @type {any[]} */ const drawn = [];
  if (open.length && o.draw) {
    const from = new Map(video.filter((/** @type {any} */ v) => open.includes(String(v.id))).map((/** @type {any} */ v) => [String(v.id), v.url]));
    for (const id of o.draw(open)) drawn.push({ shot: id, from: from.get(id), to: { ...timeline.video.find((/** @type {any} */ v) => String(v.id) === id) } });
    stats.drawn = drawn.length; stats.left -= drawn.length;
  }
  for (const id of open) {
    const v = timeline.video.find((/** @type {any} */ x) => String(x.id) === id);
    const c = v && !drawn.some((d) => d.shot === id) ? eventInstead(v, o.bank ?? [], timeline.video, (x, k) => rightFor(k, lineOf(x, sentences, timeline.captions)) && (o.fits?.(x, k) ?? true)) : null;
    if (!c) continue;
    const from = v.url;
    swap(v, c); delete v.eyes;
    swaps.push({ shot: id, from, to: c });
    stats.event += 1; stats.left -= 1;
  }
  return { stats, looks, swaps, drawn };
}

/** How many of the bank's pictures the eyes are shown for one shot with a stranger on it. */
const PEOPLE_TRIES = 10;
const PEOPLE_MINUTES = 10;
const ANYONE = "Is there any person visible in this picture? Answer with one word, Yes or No.";

/**
 * Who answers "any person?" in this job: the 2B eyes, else the picture judge (Gemma 4). Never a third model. Null: nobody.
 * @param {Record<string, string | undefined>} [env] @param {typeof fetch} [fetcher] @param {(url: string) => Promise<string>} [picture] makes the picture small (ffmpeg when left out)
 * @returns {{ name: string, look: (question: string, url: string) => Promise<string> } | null}
 */
export function peopleEyes(env = process.env, fetcher = fetch, picture = undefined) {
  const own = ownVisionUrl(env);
  if (own) return { name: "our own 2B eyes", look: (q, url) => ownLook(q, url, { url: own, fetch: fetcher, picture }) };
  const see = String(env.ZUPONA_JUDGE_SEE_URL ?? "").trim().replace(/\/+$/, "");
  return see ? { name: "the picture judge (Gemma 4)", look: (q, url) => seeAnyone(q, url, { see, fetch: fetcher, picture }) } : null;
}

/** The people check of this job, said out loud either way. @param {any} timeline @param {{ eyes: ReturnType<typeof peopleEyes>, frame: (v: any) => Promise<string>, bank?: any[], over?: () => boolean }} o */
export async function namedCheck(timeline, o) {
  if (!o.eyes) {
    const n = shotsUnderNames(timeline.video ?? [], timeline.captions).shots.filter((x) => x.dead || !recordNames(x.v, x.who)).length;
    if (n) console.log(`::warning::Named people: ${n} shot(s) under a person's name were not looked at for other people (no eyes and no picture judge in this job).`);
    return [];
  }
  const p = await peopleCheck(timeline, { look: o.eyes.look, frame: o.frame, bank: o.bank, over: o.over });
  console.log(`Named people (${o.eyes.name}): ${p.stats.under} shot(s) under a name, ${p.stats.looked} picture(s) looked at, ${p.stats.strangers} showed a person the record does not name, ${p.stats.changed} changed for one with nobody, ${p.stats.left} left, ${p.stats.notReached} not reached.`);
  if (p.stats.unread || p.stats.notReached) console.log(`::warning::Named people: ${p.stats.unread} picture(s) could not be read and ${p.stats.notReached} shot(s) were not reached.`);
  return p.swaps;
}

/**
 * Truth first (engine/src/named-people.mjs): a picture's title does not always say there is a person in it ("RA overflight" is a
 * woman in a helicopter). So under a named person the eyes look: somebody there whom the record does not name, and the shot
 * takes a bank picture with nobody in it. Acts whatever the last-look switch says.
 * @param {any} timeline changed in place
 * @param {{ look: (question: string, url: string) => Promise<string>, frame: (v: any) => Promise<string>, bank?: any[], over?: () => boolean }} o
 */
export async function peopleCheck(timeline, o) {
  const video = timeline.video ?? [];
  const { shots } = shotsUnderNames(video, timeline.captions);
  const at = timesShown(video);
  const stats = { under: shots.length, looked: 0, unread: 0, strangers: 0, changed: 0, left: 0, notReached: 0 };
  /** @type {any[]} */ const swaps = [];
  /** @type {Map<string, boolean | null>} */ const seen = new Map();
  const anyone = async (/** @type {any} */ v, /** @type {string} */ url) => {
    let said = seen.get(url);
    if (said === undefined) {
      stats.looked += 1;
      try { const a = await o.look(ANYONE, await o.frame({ ...v, url })); said = /^\s*yes\b/i.test(a) ? true : /^\s*no\b/i.test(a) ? false : null; } catch { said = null; }
      if (said === null) stats.unread += 1;
      seen.set(url, said);
    }
    return said;
  };
  for (const shot of shots) {
    const v = shot.v;
    if (!shot.dead && recordNames(v, shot.who)) continue;
    if (o.over?.()) { stats.notReached += 1; continue; }
    if ((await anyone(v, v.url)) !== true) continue;
    stats.strangers += 1;
    let chosen = null;
    for (const e of quietChoices(shot, { bank: o.bank ?? [], at, again: true }).slice(0, PEOPLE_TRIES)) if ((await anyone(v, e.url)) === false) { chosen = e; break; }
    if (!chosen) { stats.left += 1; continue; }
    const to = { url: chosen.url, sourceTitle: chosen.title, sourcePageUrl: chosen.sourcePageUrl, licence: chosen.licence, credit: chosen.creator, author: chosen.creator, still: true };
    const from = v.url;
    swap(v, to);
    delete v.eyes;
    at.set(to.url, [...(at.get(to.url) ?? []), Number(v.start)]);
    swaps.push({ shot: String(v.id), from, to });
    stats.changed += 1;
  }
  return { stats, swaps };
}

/**
 * After a swap the plan is written again, so the motion law's caps hold on it once more (render/shot-caps.mjs): a swap puts a photograph on a
 * film clip's shot, and Challenger 52811123447 came out of this step with a 6.53 s still (SC0322-1) and a still with no move. Changes `timeline` in place.
 * @param {any} timeline @returns {string | null} the log line, when anything was cut, swapped or left
 */
export function capPlan(timeline) {
  const cap = capShots(timeline.video ?? [], { fps: timeline.fps, captions: timeline.captions });
  if (cap.changed) timeline.video = cap.video;
  timeline.video = ensureStillMoves(timeline.video ?? [], { fps: timeline.fps }).video;
  return cap.changed || cap.stuck.length ? capLine(cap) : null;
}

/**
 * How long the last look runs: a film's picture score rests on all its pictures, so a long film gets more time (about
 * 20 s a picture: the first look, a replacement, the final place), and a fifth of it is kept for judging changed ones.
 * @param {number} pictures @param {number} least @returns {{ minutes: number, work: number }}
 */
export function lookMinutes(pictures, least = 45) {
  const minutes = Math.max(least, Math.min(135, Math.ceil(pictures / 3)));
  return { minutes, work: Math.round(minutes * 0.8) };
}

/** The saved verdicts and swaps on a plan made again (a repair round runs where there are no eyes). @param {any} timeline @param {{ looks?: any[], swaps?: any[] }} saved */
export function applyLooks(timeline, saved) {
  let swapped = 0, marked = 0;
  for (const v of timeline.video ?? []) {
    if (!v.url) continue;
    const card = (saved.drawn ?? []).find((x) => x.shot === String(v.id) && x.from === v.url);
    if (card) { for (const k of Object.keys(v)) delete v[k]; Object.assign(v, card.to); swapped += 1; continue; }
    // In their order: a shot may have been changed twice (by its line, then by the thin story's pass).
    for (const s of saved.swaps ?? []) if (s.shot === String(v.id) && s.from === v.url) { swap(v, s.to); delete v.eyes; swapped += 1; }
    const l = (saved.looks ?? []).find((x) => x.shot === String(v.id) && x.url === v.url);
    if (l) { v.eyes = { fits: l.fits, sure: yesSure(l.why), sees: l.sees, ...(typeof l.shows === "boolean" ? { shows: l.shows } : {}) }; marked += 1; }
  }
  return { swapped, marked };
}

/**
 * A picture put on after the line verdicts is judged too, in its final place. Hyatt (run 53094018907, 1 Jan 2027): 14 of 50 pictures had been changed by the
 * passes after the look and carried no verdict, so under 80 % were judged and the score fell back to the planner's old guess (8 %, a 0.9).
 * It only marks; nothing is changed any more.
 * @param {any} timeline @param {{ sentences: any, judge: (line: string, v: any) => Promise<{ ok: boolean, sure: number } | null>, over?: () => boolean }} o
 * @returns {Promise<any[]>} the new verdicts, for the saved looks
 */
export async function judgeTheRest(timeline, o) {
  /** @type {any[]} */ const looks = [];
  for (const v of timeline.video ?? []) {
    if (!PICTURED.has(String(v.type)) || !v.url || v.eyes || o.over?.()) continue;
    const line = lineOf(v, o.sentences, timeline.captions);
    const b = line.sentence ? await o.judge(line.heard || line.sentence, v) : null;
    if (!b) continue;
    const why = `two judges, ${Math.round(b.sure * 100)}% sure of yes`;
    v.eyes = { fits: b.ok, sure: yesSure(why), sees: "" };
    looks.push({ shot: String(v.id), url: v.url, fits: b.ok, sees: "", why, line: line.heard, title: String(v.sourceTitle ?? "") });
  }
  return looks;
}

/**
 * The pass against soon returns takes any free bank picture when none is for the line. Where the judges then say that it does not belong (or it shows what was
 * built afterwards) and did not say so of the picture that stood there, that one goes back. @param {any} timeline changed in place
 * @param {any[]} swaps @param {Map<string, any>} stood the shots as they were @param {(v: any, c: any) => boolean} [inTime] @returns {Set<string>} the shots put back
 */
export function keepTrue(timeline, swaps, stood, inTime = () => true) {
  /** @type {Set<string>} */ const undone = new Set();
  for (const s of swaps) {
    const v = (timeline.video ?? []).find((/** @type {any} */ x) => String(x.id) === s.shot), was = stood.get(s.shot);
    if (!v || !was || was.eyes?.fits === false || (v.eyes?.fits !== false && inTime(v, v))) continue;
    for (const k of Object.keys(v)) delete v[k];
    Object.assign(v, was); undone.add(s.shot);
  }
  return undone;
}

/** How many pictures that show a line are tried for one shot that only shows the topic. */
const LINE_TRIES = 3;
/**
 * Both judges together: under this sum of the "show the line" questions a picture the first question said yes to is clearly not of its line.
 * Fixed on the open exam set (it threw 73 of 142 same-story-wrong-line pictures and 2 of 22 right ones), checked once on the blind set.
 */
export const LINE_NO = -6;

/**
 * A picture that shows what its line says beats one that only shows the story. Every shot the judges passed is asked the second question; a topic
 * picture gives way to an unused one that shows the line and that the first judges also say yes to (so never to a wrong one). Where there is none it
 * stays: it is of the story. Moving footage stays too. `v.eyes.shows` keeps the answer for the scorecard.
 * A line no camera could show (drawn-lines.mjs) goes to a drawing first, within the film's share for such drawings (match-score.mjs REDRAW_SHARE).
 * @param {any} timeline changed in place
 * @param {{ sentences: any, looks: any[], over?: () => boolean, options: (v: any, used: Set<string>) => any[],
 *   draw?: (ids: string[]) => string[], shows: (line: string, c: any) => Promise<{ shows: boolean } | null>, judge: (line: string, c: any) => Promise<{ ok: boolean, sure: number } | null> }} o
 */
export async function lineFirst(timeline, o) {
  const stats = { asked: 0, shows: 0, topic: 0, changed: 0, drawn: 0, off: 0, notReached: 0 };
  /** @type {any[]} */ const drawn = [];
  const drawings = Math.floor((timeline.video ?? []).length * REDRAW_SHARE);
  /** @type {any[]} */ const swaps = [];
  const used = new Set((timeline.video ?? []).map((/** @type {any} */ v) => v.url).filter(Boolean));
  for (const v of timeline.video ?? []) {
    if (!PICTURED.has(String(v.type)) || !v.url || !v.eyes?.fits || v.graphic || v.moment || chosenByHand(v)) continue;
    const line = lineOf(v, o.sentences, timeline.captions), heard = line.heard || line.sentence;
    if (!line.sentence) continue;
    if (o.over?.()) { stats.notReached += 1; continue; }
    const said = await o.shows(heard, v);
    if (!said) continue;
    stats.asked += 1;
    let chosen = null, verdict = null;
    if (!said.shows && !VIDEO.test(v.url)) {
      if (drawn.length < drawings && o.draw && lineKind(heard).drawn) {
        const from = v.url;
        if (o.draw([String(v.id)]).length) {
          drawn.push({ shot: String(v.id), from, to: { ...timeline.video.find((/** @type {any} */ x) => String(x.id) === String(v.id)) } });
          stats.drawn += 1;
          continue;
        }
      }
      /** @type {any[]} candidates that do not show the line either, but are not clearly off it */ const near = [];
      for (const c of o.options(v, used).slice(0, LINE_TRIES)) {
        if (o.over?.()) break;
        const s = await o.shows(heard, c);
        if (!s?.shows) { if (s && s.sum >= LINE_NO) near.push(c); continue; }
        const b = await o.judge(heard, c);
        // Never one the first judges like less than what stands there (an airship's engines for "engines" on a rig).
        if (b?.ok && b.sure >= REPLACE_SURE && b.sure >= (v.eyes.sure ?? 0)) { chosen = c; verdict = b; break; }
      }
      // Clearly not of this line: another picture of it, or a drawing of its words. With neither it stays, so no line is left empty.
      if (!chosen && said.sum < LINE_NO) {
        for (const c of near) {
          if (o.over?.()) break;
          const b = await o.judge(heard, c);
          if (b?.ok && b.sure >= REPLACE_SURE) { chosen = c; verdict = { ...b, shows: false }; stats.off += 1; break; }
        }
        const from = v.url;
        if (!chosen && drawn.length < drawings && o.draw?.([String(v.id)]).length) {
          drawn.push({ shot: String(v.id), from, to: { ...timeline.video.find((/** @type {any} */ x) => String(x.id) === String(v.id)) } });
          stats.drawn += 1; stats.off += 1;
          continue;
        }
      }
    }
    const from = v.url;
    if (chosen && verdict) {
      swap(v, chosen);
      used.add(chosen.url);
      const why = `two judges, ${Math.round(verdict.sure * 100)}% sure of yes`;
      const shows = verdict.shows !== false;
      v.eyes = { fits: true, sure: yesSure(why), sees: "", shows };
      o.looks.push({ shot: String(v.id), url: v.url, fits: true, sees: "", why, shows, line: heard, title: String(v.sourceTitle ?? "") });
      swaps.push({ shot: String(v.id), from, to: chosen });
      stats.changed += 1; stats[shows ? "shows" : "topic"] += 1;
      continue;
    }
    v.eyes.shows = said.shows;
    for (const l of o.looks) if (l.shot === String(v.id) && l.url === v.url) l.shows = said.shows;
    stats[said.shows ? "shows" : "topic"] += 1;
  }
  return { stats, swaps, drawn };
}

export const lineFirstLine = (/** @type {any} */ s) => `Line or only topic: ${s.asked} passed picture(s) asked, ${s.shows} show their line (${s.changed} of them changed to do so), ${s.topic} show only the story, ${s.drawn ?? 0} drawn instead, ${s.off ?? 0} clearly not of their line given another, ${s.notReached} not reached.`;

export const statsLine = (/** @type {any} */ s) => `Last look: ${s.pictures} picture(s) on screen, ${s.looked} looked at now (${s.reused} already judged), ${s.refused} do not show their line, ${s.swapped} changed for one that does, ${s.doubtful} surely wrong ones changed for a doubtful one, ${s.drawn ?? 0} drawn from their own words, ${s.event ?? 0} given the event's own photograph, ${s.left} left and marked, ${s.unread} unreadable, ${s.notReached} not reached.`;

/** Every refused picture with what it was judged against, one line each, to be checked by eye. @param {any[]} looks */
export function refusedLines(looks) {
  const flat = (/** @type {unknown} */ t, /** @type {number} */ n) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  return looks.filter((l) => l.fits === false).map((l) => `  Refused ${l.shot}: line "${flat(l.line, 200)}" | title "${flat(l.title, 100)}" | ${flat(l.why, 100)}`);
}

/**
 * One frame of a clip (or the picture itself) as a small JPEG data URL; a still's own address goes as it is. A picture this run
 * harvested itself is not on the site (the address answers 404), so it is read from the run folder (scripts/run-bank.mjs):
 * without that the judges could not read 24 of Buffalo Creek's 37 pictures (run 53154318181) and none of them counted.
 * @param {any} v @param {string} [run]
 */
export async function frameOf(v, run = "run") {
  const local = runBankFile(v.url, run), still = !VIDEO.test(v.url);
  if (still && !local) return v.url;
  const at = Math.max(0, Number(v.sourceIn) || 0) + Math.min(1.5, Math.max(0, Number(v.end) - Number(v.start)) / 2);
  // A server that ignores range requests (the bank's) breaks a seek before the input: then the clip is read from its start.
  const seek = ["-ss", String(at)], scale = ["-frames:v", "1", "-vf", "scale='min(448,iw)':-2", "-f", "mjpeg", "pipe:1"];
  const cut = (/** @type {string[]} */ args) => new Promise((ok, no) => {
    const p = spawn("ffmpeg", ["-v", "error", ...args, ...scale], { timeout: 60_000 });
    /** @type {Buffer[]} */ const out = [];
    p.stdout.on("data", (d) => out.push(d));
    p.on("error", no);
    p.on("close", () => (out.length ? ok(Buffer.concat(out)) : no(new Error("no frame of the clip could be read"))));
  });
  const src = local || v.url;
  const jpg = still ? await cut(["-i", src]) : await cut([...seek, "-i", src]).catch(() => cut(["-i", src, ...seek]));
  return `data:image/jpeg;base64,${/** @type {Buffer} */ (jpg).toString("base64")}`;
}

/** "Rig on fire 2010" and "Rig on fire 2010 (cropped 3 to 2)" are one photograph. @param {unknown} title @param {unknown[]} shown */
export function sameTitle(title, shown) {
  const plain = (/** @type {unknown} */ t) => String(t ?? "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/\b\d+\b/g, " ").replace(/[^a-z]+/g, " ").trim();
  const own = plain(title);
  return own.split(" ").length >= 3 && shown.some((t) => plain(t) === own);
}

/**
 * The last check on the finished cut list, whatever step brought a picture there: a protest, a press line-up, a map or a
 * picture from later than its line gives way (engine/src/story-time.mjs). The thin-story pass and the event's own
 * photograph chose from the bank after that rule had run, so protest pictures came back (Deepwater, run 53238680121).
 * @param {any} timeline changed in place @param {any[]} bank @returns {{ found: number, changed: any[] }}
 */
export function finalCheck(timeline, bank) {
  const video = timeline.video ?? [];
  const tt = picturesToTheirTime(video, { bank, captions: timeline.captions ?? [], keep: video.filter((/** @type {any} */ v) => v.planned || v.ordered).map((/** @type {any} */ v) => String(v.id)) });
  // A card of words put there must still be readable.
  if (tt.found) readingTime(video, Number(timeline.fps) || 30, { stand: (v, donor) => { if (!plainCard(v)) return false; standAsPicture(v, donor); return true; } });
  return tt;
}
const checkLine = (/** @type {{ found: number, changed: any[] }} */ tt) => `Last check of the cut: ${tt.found} picture(s) of a kind or time the line does not allow${tt.found ? ` (${tt.changed.slice(0, 8).map((c) => `${c.id} ${c.why}, now ${c.by}`).join("; ")})` : ""}.`;

async function main() {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { run: { type: "string" }, timeline: { type: "string" }, apply: { type: "string" }, out: { type: "string" }, minutes: { type: "string" } } });
  if (!values.timeline || !(values.run || values.apply)) { console.error("usage: node render/last-look.mjs --timeline <plan.json> (--run <run> | --apply <last-look.json>)"); process.exit(2); }
  const read = (/** @type {string} */ f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
  const timeline = JSON.parse(readFileSync(values.timeline, "utf8"));
  if (values.apply) {
    const saved = read(values.apply);
    if (!saved) { console.log("Last look: no saved verdicts to apply."); return; }
    const r = applyLooks(timeline, saved);
    const capped = capPlan(timeline);
    if (capped) console.log(capped);
    // The returns the plan step moved away, again: the beats above are the same ones it saw.
    applyLooks(timeline, { swaps: saved.late ?? [], looks: saved.looks });
    noSoonReturns(timeline, {});
    console.log(checkLine(finalCheck(timeline, read(join(values.run ?? "run", "topic-bank.json")) ?? [])));
    writeFileSync(values.timeline, JSON.stringify(timeline));
    console.log(`Last look (saved verdicts): ${r.swapped} picture(s) changed again, ${r.marked} shot(s) marked.`);
    return;
  }
  const two = judgeUrls(), eyes = peopleEyes();
  const lineEyes = Boolean(two || ownVisionUrl());
  if (!lineEyes) console.log("::warning::Last look: our own eyes are not running in this job; no picture was judged for its line.");
  const run = /** @type {string} */ (values.run);
  const media = read(join(run, "media-C1.json"));
  const sentences = new Map((media?.shots ?? []).map((/** @type {any} */ s) => [`${s.scene}-${s.shot}`, String(s.sentence ?? "")]).filter((/** @type {string[]} */ x) => x[1]));
  const ranked = new Map((read(join(run, "candidates-C1.json"))?.shots ?? []).map((/** @type {any} */ s) => [String(s.id), s.ranked ?? []]));
  const world = read(join(run, "rank-C1.json"))?.summary?.world;
  const beats = read(join(run, "beats.json"));
  const topic = String(beats?.topic || read(join(run, "run.json"))?.about?.topic || "");
  const context = { about: storyName(topic, read(join(run, "topic-seed.json")), timeline.captions), place: [world?.city, world?.country].filter(Boolean).join(", "), era: String(world?.era ?? "") };
  const replaced = replacedStory(timeline.captions ?? [], read(join(run, "topic-seed.json"))?.year), names = ownNames(context.about);
  const judge = two ? (/** @type {{ line: string, title: string }} */ s, /** @type {string} */ image) => twoJudges({ ...context, ...s }, image, two) : undefined;
  if (lineEyes) console.log(two ? "Last look: judged by the record title and the picture (two judges)." : "Last look: judged by our own eyes (2B).");
  const count = (timeline.video ?? []).filter((/** @type {any} */ v) => PICTURED.has(String(v.type)) && v.url && !v.graphic).length;
  const { minutes, work: workMinutes } = lookMinutes(count, Number(values.minutes) || 45);
  // The passes that change pictures stop at `work`; the rest of the time is kept for judging what they put on.
  const work = Date.now() + 60_000 * workMinutes, until = Date.now() + 60_000 * minutes;
  // The line verdicts leave the people check its own minutes, so a slow judge never starves it.
  const bank = read(join(run, "topic-bank.json")) ?? [];
  // The stronger free judge (render/third-judge.mjs) reads the opening beside the small ones, then what they refused.
  const key = String(process.env.ZUPONA_OUTSIDE ?? "") === "off" ? "" : String(process.env.GROQ_API_KEY ?? "").trim();
  const titles = (timeline.video ?? []).filter((/** @type {any} */ v) => v.url).map((/** @type {any} */ v) => v.sourceTitle);
  const said = (/** @type {number} */ a, /** @type {number} */ b) => spokenOver(timeline.captions ?? [], a, b);
  const shown = (timeline.video ?? []).filter((/** @type {any} */ v) => PICTURED.has(String(v.type)) && v.url && !v.graphic && !v.owner && !v.locked && !v.planned);
  /** No clean-up under a line from before the failure, and never what was built in the fallen thing's place. @param {any} v @param {any} c */
  const inTime = (v, c) => !isReplacement(c, replaced, Number(v.start), names) && !responseEarly([{ ...v, url: c.url, sourceTitle: c.sourceTitle, sourcePageUrl: c.sourcePageUrl }], timeline.captions ?? []).length;
  /** Real pictures only, never another crop of a photograph already on screen, and no clean-up under a line from before the failure. @param {any} v @param {Set<string>} used */
  const spare = (v, used) => [...others(v, ranked.get(baseId(v.id)) ?? [], used), ...fromBank(bank, lineOf(v, sentences, timeline.captions).sentence, used)]
    .filter((c, i, all) => !c.ai && inTime(v, c) && rightFor(c, lineOf(v, sentences, timeline.captions)) && !sameTitle(c.sourceTitle, titles) && all.findIndex((x) => x.url === c.url) === i && !responseEarly([{ ...v, url: c.url, sourceTitle: c.sourceTitle, sourcePageUrl: c.sourcePageUrl }], timeline.captions ?? []).length);
  const third = (/** @type {any[]} */ list, /** @type {number} */ looks, weakToo = false) => thirdLook(list, {
    weakToo,
    ask: (q, image) => askThird(q, image, { key }), frame: frameOf, about: context.about, looks, over: () => Date.now() > work,
    used: new Set((timeline.video ?? []).map((/** @type {any} */ v) => v.url).filter(Boolean)),
    line: (v) => ({ line: said(Number(v.start), Number(v.end)), before: said(Math.max(0, Number(v.start) - 8), Number(v.start)) }),
    options: spare,
  });
  const opening = key ? third(shown.filter((/** @type {any} */ v) => Number(v.start) < THIRD.opening), THIRD.looks, true) : null;
  const said2 = (timeline.captions ?? []).map((/** @type {any} */ c) => String(c.text ?? ""));
  const film = { structure: String(timeline.visualPlan?.structure ?? "") || damMaterial(said2.join(" ")), never: timeline.visualPlan?.never ?? [] };
  /** The animation's own drawing for a line left without a picture. @param {string[]} ids */
  const draw = (ids) => {
    // A picture that carries one of the voice's own lines (screen-beats.mjs) or a title keeps it: a drawing in its place would drop the words.
    ids = ids.filter((id) => !timeline.video.find((/** @type {any} */ x) => String(x.id) === id)?.moment);
    if (!ids.length) return [];
    const ex = explainWeakShots(timeline.video, { captions: timeline.captions, points: timeline.mapPoints, film, only: ids });
    // In place: the third judge holds these same shot objects.
    for (const d of ex.drawn) {
      const v = timeline.video.find((/** @type {any} */ x) => String(x.id) === d.id), card = ex.video.find((/** @type {any} */ x) => String(x.id) === d.id);
      if (!v || !card) continue;
      for (const k of Object.keys(v)) delete v[k];
      Object.assign(v, card); delete v.eyes;
    }
    return ex.drawn.map((d) => d.id);
  };
  const r = lineEyes
    ? await lastLook(timeline, { draw, fits: inTime, look: (q, url) => ownLook(q, url), frame: frameOf, sentences, ranked, bank, known: judge ? [] : /** @type {any} */ (looksOfMedia(media)), world, judge, over: () => Date.now() > work - 60_000 * Math.min(PEOPLE_MINUTES, minutes / 3) })
    : { stats: null, looks: [], swaps: [], drawn: [] };
  if (opening) {
    const first = await opening;
    console.log(thirdLine(first.stats, "the opening"));
    const seen = new Set(first.looks.map((l) => l.shot));
    const doubted = shown.filter((/** @type {any} */ v) => v.eyes?.fits === false && !seen.has(String(v.id))).sort((/** @type {any} */ a, /** @type {any} */ b) => (a.eyes.sure ?? 1) - (b.eyes.sure ?? 1));
    const rest = first.stats.ended ? null : await third(doubted, THIRD.looks - first.stats.asked);
    if (rest) console.log(thirdLine(rest.stats, "what the small judges refused"));
    const all = [first, rest].flatMap((x) => x?.swaps ?? []), taken = new Set();
    for (const s of all) {
      const v = shown.find((/** @type {any} */ x) => String(x.id) === s.shot && x.url === s.from);
      if (!v || taken.has(s.to.url)) continue;
      taken.add(s.to.url); swap(v, s.to); delete v.eyes; r.swaps.push(s);
    }
    /** @type {any} */ (r).third = [first, rest].filter(Boolean);
  } else console.log("Third judge: no free key in this job (a self-test, or none set); the opening was not looked at by it.");
  // A story with few true pictures: stock that does not show its line and the third showing of one picture give way (thin-story.mjs).
  if (two && process.env.ZUPONA_THIN_STORY !== "off") {
    const { about } = context;
    const thin = await thinStory(timeline, { bank, replaced, names, ranked: read(join(run, "topic-bank-lines.json")) ?? [], draw, swap, over: () => Date.now() > work, fits: inTime,
      sure: (line, title) => recordShare({ line, title, about }, two),
      look: async (line, c) => belongs({ line, title: String(c.sourceTitle ?? ""), about }, await frameOf(c), two), instead: (v) => eventInstead(v, bank, timeline.video, inTime) });
    r.swaps.push(...thin.swaps); r.drawn.push(...thin.drawn); /** @type {any} */ (r).thin = thin.stats;
    console.log(thinLine(thin.stats));
  }
  // After the line verdicts: nobody stands under another's name.
  r.swaps.push(...await namedCheck(timeline, { eyes, frame: frameOf, bank, over: () => Date.now() > work }));
  const last = offLineSweep(timeline, { bank, sentences, draw });
  r.swaps.push(...last.swaps); r.drawn.push(...last.drawn);
  if (last.swaps.length || last.drawn.length) console.log(`Days after, last sweep: ${last.swaps.length} picture(s) changed, ${last.drawn.length} drawn.`);
  const capped = capPlan(timeline);
  if (capped) console.log(capped);
  const stood = new Map((timeline.video ?? []).map((/** @type {any} */ v) => [String(v.id), { ...v }]));
  const back = noSoonReturns(timeline, { bank, sentences });
  if (two) {
    const more = await judgeTheRest(timeline, { sentences, over: () => Date.now() > until, judge: async (line, v) => belongs({ line, title: String(v.sourceTitle ?? ""), about: context.about }, await frameOf(v), two) });
    (r.looks ??= []).push(...more);
    if (more.length) console.log(`Judged in their final place: ${more.length} changed picture(s), ${more.filter((l) => !l.fits).length} do not show their line.`);
  }
  // A picture that comes back and shows its line is better than a new one that does not.
  const undone = keepTrue(timeline, back.swaps, stood, inTime);
  back.left += undone.size;
  /** @type {any} */ (r).late = back.swaps = back.swaps.filter((s) => !undone.has(s.shot));
  console.log(`Returns within 60 s: ${back.swaps.length} given another picture, ${back.playsOn} clip(s) playing on, ${back.left} left.`);
  // Last, with whatever time is left: a picture that shows its line in the place of one that only shows the story.
  if (two && process.env.ZUPONA_LINE_FIRST !== "off") {
    const { about } = context;
    const first = await lineFirst(timeline, { sentences, looks: (r.looks ??= []), options: spare, draw, over: () => Date.now() > until,
      shows: async (line, c) => showsLine({ line, title: String(c.sourceTitle ?? ""), about }, await frameOf(c), two),
      judge: async (line, c) => belongs({ line, title: String(c.sourceTitle ?? ""), about }, await frameOf(c), two) });
    // With the late swaps: a repair round replays them after the others.
    back.swaps.push(...first.swaps); r.drawn.push(...first.drawn); /** @type {any} */ (r).lineFirst = first.stats;
    console.log(lineFirstLine(first.stats));
  }
  console.log(checkLine(finalCheck(timeline, bank)));
  writeFileSync(values.timeline, JSON.stringify(timeline));
  writeFileSync(values.out ?? join(run, "last-look.json"), JSON.stringify(r, null, 1));
  if (r.stats) console.log(statsLine(r.stats));
  for (const l of refusedLines(r.looks)) console.log(l);
  for (const s of r.swaps.slice(0, 12)) console.log(`  ${s.shot}: now "${String(s.to.sourceTitle ?? "").slice(0, 60)}"`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.log(`::warning::Last look failed (${e instanceof Error ? e.message : e}); the plan stays as it was.`); });
