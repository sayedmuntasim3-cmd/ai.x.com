// @ts-check
/**
 * A story with few true pictures. The last pass that may change a picture, run by render/last-look.mjs where the judges are.
 *
 * Surfside run 53024931803 (31 Dec 2026): stock filled 35 % of the film. A kitchen knife stood under "the steel inside is losing its grip"
 * and a foreign coast under "the waterproofing was beyond its useful life"; both judges had passed them, because the record judge only
 * refuses what is surely wrong. Hyatt run 53026227855 showed one photograph five times in four minutes while 22 pictures of its bank were
 * never used.
 *
 * Looked for: a stock picture whose record does not name what the line says, a picture both judges refused that is still on screen, and the
 * third showing of one picture inside five minutes. A second showing gives way only to a picture not shown yet. In its place, in this order: a true picture the film has not shown, another true part of one it has shown, a drawing of
 * what is said, and for a picture of another world the event's own photograph. What fits is the record judge's answer on the whole
 * sentence; a picture it is not sure of is never put on, and then the shot stays as it was.
 */
import { spawn } from "node:child_process";
import { offeredTo } from "../engine/src/bank-lines.mjs";
import { spokenOver, topicWords } from "../engine/src/blank-shots.mjs";
import { quotedComment } from "../engine/src/split-shots.mjs";
import { inItsTime, isStock } from "../engine/src/own-structure.mjs";
import { pictureKeys } from "../engine/src/picture-identity.mjs";
import { sentencesOf } from "../engine/src/named-people.mjs";
import { isReplacement } from "../engine/src/replaced-thing.mjs";
import { isReportPage } from "./page-photo.mjs";

export const THIN = Object.freeze({
  /** One picture is shown this often inside the window. */ showings: 2, window: 300,
  /** The record judge's share of "yes" a replacement needs. */ sure: 0.5,
  /** And for a third showing or a refused picture: what stands there is worse than a page of the investigation about its surroundings. */ doubted: 0.2,
  /** How many bank pictures the judge is asked about for one shot. */ tries: 10,
  /** Of those, how many are looked at, and the record judge's share that is worth a look. */ looks: 4, worth: 0.05,
  /** Narrower than this a photograph is soft on the whole screen. */ width: 640,
  /** A part is cut only out of a photograph that leaves this many pixels across. */ partPixels: 1000,
  /** The share of the picture's width and height a part keeps. */ part: 0.62,
});

/** Archives of tests and investigations: their pictures explain, they do not tell what happened next. */
const LABORATORY = new Set(["nist", "report-archive", "report"]);

const stem = (/** @type {string} */ w) => w.replace(/(?:ing|ed|es|s)$/, "");
const wordsOf = (/** @type {unknown} */ t) => new Set(topicWords(String(t ?? "")).map(stem));
const shares = (/** @type {Set<string>} */ a, /** @type {Set<string>} */ b) => [...a].filter((w) => b.has(w)).length;

/** The sentences heard over a shot (0.4 s of one at least: less is the cut). @param {any} v @param {any[]} sentences @param {any[]} captions */
export const heardLine = (v, sentences, captions) => sentences.filter((s) => Math.min(Number(v.end), s.end) - Math.max(Number(v.start), s.start) >= 0.4).map((s) => s.text).join(" ") || spokenOver(captions, Number(v.start), Number(v.end));

/** Building work: not the event, but of its world. */
const TRADE = /\b(?:construction|building|concrete|rebar|reinforc\w+|demolition|excavators?|scaffold\w*|engineers?|blueprints?|rubble|ruins?)\b/i;
/**
 * What a stock picture is to the line: "named" when its first two tags (what the picture is of) say one of the line's own words,
 * "trade" for building work the line does not name, else "stranger". @param {any} v @param {string} line
 */
export function stockFit(v, line) {
  const lead = String(v.sourceTitle ?? v.title ?? "").split(",").slice(0, 2).join(" ");
  if (shares(wordsOf(lead), wordsOf(line))) return "named";
  return TRADE.test(lead) ? "trade" : "stranger";
}

/** A shot that says something itself, or was chosen for itself, is never changed. @param {any} v */
const fixed = (v) => Boolean(v.owner || v.locked || v.coldOpen || v.chapterTitle || v.title || v.graphic || v.map || v.chart || v.counter || v.split || v.highlight || v.docMoment || v.elsewhere || quotedComment(v));
const pictured = (/** @type {any} */ v) => v?.type === "clip" && Boolean(v.url);
const keysOf = (/** @type {any} */ v) => pictureKeys({ sourcePageUrl: v.sourcePageUrl, title: v.sourceTitle ?? v.title, mediaUrl: v.url });
const framing = (/** @type {any} */ v) => (v.crop ? JSON.stringify(v.crop) : "whole");

/**
 * The shots to change. Neighbouring shots on one picture are one showing. @param {any[]} video @param {any[]} captions
 * @param {(v: any) => boolean} [later] is this what was built in the thing's place afterwards?
 * @returns {{ v: any, line: string, why: "stranger" | "refused" | "again" | "trade" | "second" }[]}
 */
export function thinFaults(video, captions, later = () => false) {
  const sentences = sentencesOf(captions ?? []);
  /** @type {{ v: any, line: string, why: any }[]} */ const out = [];
  /** @type {Map<string, number[]>} */ const seen = new Map();
  let last = "", times = 0;
  for (const v of video ?? []) {
    if (!pictured(v)) { last = ""; continue; }
    const key = `${v.url} ${framing(v)}`, line = heardLine(v, sentences, captions);
    if (key !== last) {
      const before = (seen.get(key) ?? []).filter((t) => Number(v.start) - t < THIN.window);
      times = before.length + 1;
      if (times <= THIN.showings) seen.set(key, [...before, Number(v.start)]);
    }
    last = key;
    if (fixed(v)) continue;
    const fit = isStock(v) ? stockFit(v, line) : "named";
    if (fit !== "named") out.push({ v, line, why: fit });
    else if (v.eyes?.fits === false || later(v)) out.push({ v, line, why: "refused" });
    else if (times > 1) out.push({ v, line, why: times > THIN.showings ? "again" : "second" });
  }
  // The worst first: the best pictures go to them.
  const order = ["stranger", "refused", "again", "trade", "second"];
  return out.sort((a, b) => order.indexOf(a.why) - order.indexOf(b.why) || Number(a.v.start) - Number(b.v.start));
}

/** May this bank picture stand on the whole screen? @param {any} e */
const wide = (e) => !Number(e.width) || (Number(e.width) >= THIN.width && Number(e.height) * 3 >= Number(e.width));
/** A bank entry as a shot's picture. @param {any} e */
const asPicture = (e) => ({ url: e.url, sourceTitle: e.title, sourcePageUrl: e.sourcePageUrl, licence: e.licence, credit: e.creator, author: e.creator, still: true });

/**
 * The bank's pictures for a line, the likeliest first: what was ranked by looking (run/topic-bank-lines.json), then by shared words.
 * @param {any[]} bank @param {{ v: any, line: string }} shot @param {{ start: number, end: number, options: { url: string, score: number }[] }[]} [ranked]
 */
export function likely(bank, shot, ranked = []) {
  const want = wordsOf(shot.line), { v } = shot;
  /** @type {Map<string, number>} */ const looked = new Map();
  for (const l of ranked) if (Math.min(Number(v.end), l.end) - Math.max(Number(v.start), l.start) > 0.4) for (const x of l.options ?? []) looked.set(x.url, Math.max(Number(x.score) || 0, looked.get(x.url) ?? -9));
  return bank.map((e) => ({ e, n: shares(wordsOf(`${e.title} ${e.caption ?? ""}`), want) + Math.max(0, looked.get(e.url) ?? 0) }))
    .sort((a, b) => b.n - a.n).slice(0, THIN.tries).map((x) => x.e);
}

/**
 * Another true part of a photograph: of nine windows the one with the most to see in it, never one that mostly covers a part already
 * shown. Null for a picture with nothing to cut. Pure. @param {Uint8Array | number[]} gray @param {number} w @param {number} h @param {{ x: number, y: number, w: number, h: number }[]} [taken]
 */
export function partOf(gray, w, h, taken = []) {
  const p = THIN.part;
  const over = (/** @type {any} */ a, /** @type {any} */ b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) / (a.w * a.h);
  let best = null, most = 4; // under 4 grey steps between neighbours it is sky or a wall
  for (const x of [0.01, 0.19, 0.37]) for (const y of [0.01, 0.16, 0.3]) {
    const box = { x, y, w: p, h: p };
    if (taken.some((t) => over(box, t) > 0.7)) continue;
    let sum = 0, n = 0;
    for (let r = Math.floor(y * h); r < Math.floor((y + p) * h) - 1; r += 1) for (let c = Math.floor(x * w); c < Math.floor((x + p) * w) - 1; c += 1) {
      const i = r * w + c;
      sum += Math.abs(Number(gray[i]) - Number(gray[i + 1])) + Math.abs(Number(gray[i]) - Number(gray[i + w])); n += 1;
    }
    if (n && sum / n > most) { most = sum / n; best = box; }
  }
  return best;
}

/** A picture's small grey copy, or null. @param {string} url @returns {Promise<{ gray: Uint8Array, w: number, h: number } | null>} */
export function smallGray(url, w = 96, h = 54) {
  return new Promise((ok) => {
    const p = spawn("ffmpeg", ["-v", "error", "-i", url, "-frames:v", "1", "-vf", `scale=${w}:${h}`, "-pix_fmt", "gray", "-f", "rawvideo", "pipe:1"], { timeout: 60_000 });
    /** @type {Buffer[]} */ const out = [];
    p.stdout.on("data", (d) => out.push(d)); p.on("error", () => ok(null));
    p.on("close", () => { const b = Buffer.concat(out); ok(b.length >= w * h ? { gray: b, w, h } : null); });
  });
}

/**
 * @param {any} timeline changed in place
 * @param {{ bank: any[], ranked?: any[], sure: (line: string, title: string) => Promise<number | null>, swap: (v: any, c: any) => void, gray?: (url: string) => Promise<any>,
 *   look?: (line: string, c: any) => Promise<{ ok: boolean, sum: number } | null>, draw?: (ids: string[]) => string[], instead?: (v: any) => any, replaced?: { year: number, nowFrom: number } | null, names?: string[], fits?: (v: any, c: any) => boolean, over?: () => boolean }} o
 */
export async function thinStory(timeline, o) {
  const video = timeline.video ?? [];
  const stats = { faults: 0, stock: 0, refused: 0, again: 0, second: 0, fresh: 0, part: 0, drawn: 0, event: 0, left: 0, notReached: 0 };
  /** @type {any[]} */ const swaps = [], /** @type {any[]} */ drawn = [];
  const bank = (o.bank ?? []).filter((e) => e?.url && e.still !== false && !e.ai && e.aiGenerated !== true && !isStock(e) && wide(e));
  if (!bank.length) return { stats, swaps, drawn };
  const later = (/** @type {any} */ p, /** @type {any} */ v) => isReplacement(p, o.replaced ?? null, Number(v.start), o.names);
  const faults = thinFaults(video, timeline.captions ?? [], (v) => later(v, v));
  stats.faults = faults.length;
  for (const f of faults) { if (f.why === "stranger" || f.why === "trade") stats.stock += 1; else stats[f.why] += 1; }
  const shown = new Set(video.filter(pictured).flatMap((/** @type {any} */ v) => [v.url, ...keysOf(v)]));
  const fits = o.fits ?? (() => true);
  /** @type {Map<string, number | null>} */ const memo = new Map();
  const sure = async (/** @type {string} */ line, /** @type {string} */ title) => { const k = `${line}\n${title}`; if (!memo.has(k)) memo.set(k, await o.sure(line, title)); return memo.get(k) ?? 0; };
  /** @type {Map<string, any>} */ const looked = new Map();
  const look = async (/** @type {string} */ line, /** @type {any} */ e) => { const k = `${line}\n${e.url}`; if (!looked.has(k)) looked.set(k, await /** @type {any} */ (o.look)(line, asPicture(e)).catch(() => null)); return looked.get(k); };
  const put = (/** @type {any} */ v, /** @type {any} */ c) => { const from = v.url, was = framing(v); o.swap(v, c); delete v.eyes; for (const k of [v.url, ...keysOf(v)]) shown.add(k); swaps.push({ shot: String(v.id), from, ...(was === "whole" ? {} : { was }), to: c }); };
  /** @type {Map<string, any[]>} the parts of a picture the film shows */ const parts = new Map();
  for (const v of video) if (pictured(v) && v.crop) parts.set(v.url, [...(parts.get(v.url) ?? []), v.crop]);
  const part = async (/** @type {any} */ e) => {
    if (isReportPage(e) || e.document || (Number(e.width) && Number(e.width) * THIN.part < THIN.partPixels)) return null;
    const g = await (o.gray ?? smallGray)(e.url);
    return g ? partOf(g.gray, g.w, g.h, parts.get(e.url) ?? []) : null;
  };
  const near = (/** @type {any} */ v, /** @type {string} */ url) => video.some((/** @type {any} */ x) => x !== v && x.url === url && Number(x.start) < Number(v.end) + 20 && Number(x.end) > Number(v.start) - 20);
  const count = (/** @type {any} */ v, /** @type {string} */ url) => video.filter((/** @type {any} */ x) => x !== v && x.url === url && Math.abs(Number(x.start) - Number(v.start)) < THIN.window).length;
  /** @type {typeof faults} */ const open = [];
  for (const f of faults) {
    if (o.over?.()) { stats.notReached += 1; continue; }
    // The rescue and its dogs only under a line that speaks of it; a laboratory's broken slab is an explanation at any time.
    const ok = (/** @type {any} */ e) => !later(e, f.v) && offeredTo(e, f.line) && (LABORATORY.has(String(e.origin)) || inItsTime(e, f.line)) && fits(f.v, asPicture(e)) && (!e.says || e.says.some((/** @type {string} */ w) => f.line.toLowerCase().includes(w)));
    const best = async (/** @type {any[]} */ list) => {
      let top = null, most = f.why === "again" || f.why === "refused" ? THIN.doubted : THIN.sure;
      /** @type {{ e: any, s: number }[]} */ const asked = [];
      for (const e of likely(list.filter(ok), f, o.ranked)) { const s = await sure(f.line, e.title); asked.push({ e, s }); if (s >= most && (!top || s > most)) { most = s; top = e; } }
      if (!o.look) return top;
      // The title says what a picture is about; the one that belongs under the line is found by looking at it.
      let seen = 0, high = -Infinity, chosen = null;
      for (const { e } of asked.filter((x) => x.s >= THIN.worth).sort((a, b) => b.s - a.s).slice(0, THIN.looks)) {
        const b = await look(f.line, e);
        if (!b) continue;
        seen += 1;
        if (b.ok && b.sum > high) { high = b.sum; chosen = e; }
      }
      return seen ? chosen : top;
    };
    const fresh = await best(bank.filter((e) => ![e.url, ...keysOf({ ...e, sourceTitle: e.title })].some((k) => shown.has(k))));
    if (fresh) { put(f.v, asPicture(fresh)); stats.fresh += 1; continue; }
    // Shown twice is allowed: with nothing new it stays.
    if (f.why === "second") continue;
    const old = await best(bank.filter((e) => shown.has(e.url) && !near(f.v, e.url) && count(f.v, e.url) < THIN.showings + 1));
    const crop = old ? await part(old) : null;
    if (old && crop) { parts.set(old.url, [...(parts.get(old.url) ?? []), crop]); put(f.v, { ...asPicture(old), crop }); stats.part += 1; continue; }
    open.push(f);
  }
  const before = new Map(open.map((f) => [String(f.v.id), f.v.url]));
  const done = new Set(open.length && o.draw ? o.draw(open.map((f) => String(f.v.id))) : []);
  for (const id of done) drawn.push({ shot: id, from: before.get(id), to: { ...timeline.video.find((/** @type {any} */ v) => String(v.id) === id) } });
  stats.drawn = drawn.length;
  for (const f of open) {
    if (done.has(String(f.v.id))) continue;
    const c = f.why === "stranger" ? o.instead?.(f.v) : null;
    if (c) { put(f.v, c); stats.event += 1; } else stats.left += 1;
  }
  // Two shots side by side on one framing read as a stuck picture: the second goes closer, on another part.
  for (let i = 1; i < video.length; i += 1) {
    const a = video[i - 1], v = video[i];
    if (!pictured(a) || !pictured(v) || a.url !== v.url || !v.still || framing(a) !== framing(v) || fixed(v) || o.over?.()) continue;
    const e = bank.find((b) => b.url === v.url);
    const crop = e ? await part(e) : null;
    if (!crop) continue;
    parts.set(v.url, [...(parts.get(v.url) ?? []), crop]); put(v, { ...asPicture(e), crop }); stats.part += 1;
  }
  return { stats, swaps, drawn };
}

export const thinLine = (/** @type {any} */ s) => `Thin story: ${s.stock} stock picture(s) that do not show their line, ${s.refused} refused one(s), ${s.again} third and ${s.second} second showing(s) of one picture; ${s.fresh} gave way to a true picture not shown yet, ${s.part} to another part of one, ${s.drawn} to a drawing, ${s.event} to the event's own photograph, ${s.left} left, ${s.notReached} not reached.`;
