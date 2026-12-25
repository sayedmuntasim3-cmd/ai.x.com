/**
 * A stock picture of a structure of the film's own kind may not stand under a line about the film's structure. Pure (browser + Node).
 *
 * Teton film (voice 727, 25 Dec 2026): concrete dams with gates and dry reservoirs, from a stock library, stood under lines about Teton
 * Dam, an earth dam. A viewer takes them for Teton. A stock record can never show the named structure (its words are tags), so such a
 * picture stays only where the line speaks of such structures in general or names another one. In its place: a true picture of the film's
 * own bank that fits the line, else a drawing or a map (the caller's `draw`), else a quiet true picture from the bank.
 */
import { offeredTo } from "./bank-lines.mjs";
import { NO_REPEAT_SECONDS, fillMove, spokenOver, topicWords } from "./blank-shots.mjs";
import { wearRecord } from "./credit-chips.mjs";
import { NAMES_LIMIT, quietRank, sentencesOf, showingsOf } from "./named-people.mjs";
import { namedStructure } from "./picture-ladder.mjs";

/**
 * Kinds of built thing: `word` as the voice says it, `record` how a stock record's tags give one away. A reservoir, a spillway or a
 * power station of another dam reads as this dam just as the dam itself does.
 */
const FAMILIES = Object.freeze([
  { kind: "dam", word: "dam", record: /\b(?:dams?|spillways?|reservoirs?|hydro[- ]?(?:electric|power)\w*|weirs?|floodgates?|sluice(?:[- ]gates?)?|flood barrage)\b/i },
  { kind: "bridge", word: "(?:bridge|viaduct)", record: /\b(?:bridges?|viaducts?)\b/i },
  { kind: "rig", word: "(?:rig|drilling unit|offshore platform)", record: /\b(?:oil ?rigs?|rigs?|oil ?platforms?|offshore platforms?|drill(?:ing)? ?(?:ships?|platforms?|rigs?)|offshore drilling)\b/i },
  { kind: "tower", word: "(?:tower|skyscraper)", record: /\b(?:towers?(?! cranes?)|skyscrapers?|high[- ]?rises?(?: buildings?)?)\b/i },
  { kind: "tunnel", word: "tunnel", record: /\btunnels?\b/i },
  { kind: "levee", word: "(?:levee|dike)", record: /\b(?:levees?|dikes?|embankments?)\b/i },
  { kind: "canal", word: "(?:canal|aqueduct)", record: /\b(?:canals?|aqueducts?)\b/i },
]);
const count = (/** @type {string} */ text, /** @type {string} */ word) => (text.match(new RegExp(`\\b${word}s?\\b`, "gi")) ?? []).length;

/** A kind said this often is what a film with no structure in its name is about ("the rig" of Deepwater Horizon). */
const SAID_ENOUGH = 8;

/**
 * The structure the film is about: its family, and its own name when the narration gives one. Null for a film about none.
 * @param {string} narration @returns {{ family: typeof FAMILIES[number], name: string } | null}
 */
export function filmStructure(narration) {
  const text = String(narration ?? "");
  const built = String(namedStructure(text) ?? "");
  const named = FAMILIES.find((f) => new RegExp(`\\b${f.word}s?$`, "i").test(built));
  if (named) return { family: named, name: built.replace(/\s+\S+$/, "") };
  const most = FAMILIES.map((f) => ({ f, n: count(text, f.word) })).sort((a, b) => b.n - a.n)[0];
  return most && most.n >= SAID_ENOUGH ? { family: most.f, name: "" } : null;
}

/** Libraries of made-to-sell pictures and clips. One list: a bank's own gate (PR #720, assetOnTopic) is to read this one. */
export const STOCK_LIBRARY = /\b(?:pixabay|pexels|unsplash|coverr|mixkit|videvo|videezy|shutterstock|istockphoto|gettyimages|freepik|storyblocks)\b/i;
/** A shot whose picture is a stock library's. @param {any} v */
export const isStock = (v) => [v?.url, v?.sourcePageUrl, v?.licence].some((u) => STOCK_LIBRARY.test(String(u ?? "")));

const MATERIAL = /\b(earth(?:en|[- ]?fill(?:ed)?)?|embankment|rock[- ]?fill(?:ed)?|clay|concrete|masonry|arch|gravity|steel|suspension|wooden|stone)\b/i;
const materialOf = (/** @type {string} */ word) => (/^(?:earth|embankment|rock|clay)/i.test(word) ? "earth" : /^(?:concrete|arch|gravity)/i.test(word) ? "concrete" : word.toLowerCase());

/**
 * Does the line speak of such structures in general, or name another one? "Dams fail", "no other dam", "an earth dam is only as
 * watertight as its ground" and "Fontenelle Dam" do; "the dam", "they built a dam that depended on" and the film's own name do not.
 * @param {string} line @param {{ family: typeof FAMILIES[number], name: string }} own @param {string[]} others names of other such structures
 */
export function speaksOfOthers(line, own, others = []) {
  const w = own.family.word, text = String(line ?? "");
  if (others.some((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text))) return true;
  if (own.name && new RegExp(`\\b${own.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) return false;
  return new RegExp(`\\b${w}s\\b`, "i").test(text)
    || new RegExp(`\\b(?:any|every|each|most|another|other|no) (?:[a-z-]+ ){0,2}${w}\\b`, "i").test(text)
    || new RegExp(`\\ban? (?:[a-z-]+ ){0,2}${w}(?:'s|’s| (?:is|must|can|cannot|should|needs|does|has to))\\b`, "i").test(text);
}

/** Other structures of the family the narration names ("Fontenelle Dam" in a Teton film). @param {string} narration @param {{ family: typeof FAMILIES[number], name: string }} own */
export function otherNames(narration, own) {
  const mine = new Set(own.name.toLowerCase().split(/\s+/).filter(Boolean));
  const re = new RegExp(`\\b((?:\\p{Lu}[\\p{L}'’.-]+ ){1,3})(?:${own.family.word})\\b`, "giu");
  const out = new Set();
  for (const m of String(narration ?? "").matchAll(re)) {
    const words = m[1].trim().split(/\s+/).filter((x) => /^\p{Lu}/u.test(x) && !/^(?:the|a|an|but|and|if|when|then|this|that|at|so|after|before|its|his|their|one|each|every|no|earth|concrete|new|old)$/i.test(x));
    if (words.length && !words.some((x) => mine.has(x.toLowerCase()))) out.add(words.join(" "));
  }
  return [...out];
}

const urlOf = (/** @type {any} */ e) => String(e?.url ?? e?.mediaUrl ?? "");
/** A view of the place itself, by the picture's title: the structure, its water, its valley. */
const PLACE = /\b(?:aerial|view|panorama|rivers?|canyons?|valleys?|lake|sea|bay|gulf|downstream|upstream|embankment|abutment|site)\b/i;
/** Not the place, whatever else its title says: a home, an office, the days after. */
const NOT_PLACE = /\b(?:house|home|office|family|claims?|residents?|volunteers?|planting|clean[- ]?up|trailers?|store|church|school|yard|garden)\b/i;
/** 0 the structure's own view, 1 another view of the place, -1 neither. @param {any} e @param {RegExp} built */
const placeRank = (e, built) => {
  const t = String(e?.title ?? "");
  if (quietRank(e) < 0 && !built.test(t)) return -1;
  return NOT_PLACE.test(t) ? -1 : built.test(t) ? 0 : PLACE.test(t) ? 1 : -1;
};
/** A photograph is on screen this often and returns this far apart where the bank has enough true ones (docs/research/YOUTUBE-RULES.md 6). */
const BEST = Object.freeze({ showings: 3, apart: 300 });
const DECOR = ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "smallDocument", "speed", "frame", "focus", "crop", "colour", "colourised", "eyes", "relevance", "bankLine", "mechFill", "backdrop", "punchIns", "detail", "spares", "author", "sourceTitle", "beat", "beats"];

/**
 * The shots showing a stock structure under the film's own lines. @param {any[]} video @param {any[]} captions
 * @returns {{ v: any, line: string }[]}
 */
export function stockStructureShots(video, captions) {
  const sentences = sentencesOf(captions ?? []);
  const narration = sentences.map((s) => s.text).join(" ");
  const own = filmStructure(narration);
  if (!own) return [];
  const others = otherNames(narration, own);
  return video.filter((v) => v?.type === "clip" && v.url && !v.owner && !v.locked && isStock(v) && own.family.record.test(`${v.sourceTitle ?? ""} ${v.title ?? ""}`)).map((v) => {
    // A sentence counts when the shot hears at least 0.4 s of it (less is the cut).
    const line = sentences.filter((s) => Math.min(Number(v.end), s.end) - Math.max(Number(v.start), s.start) >= 0.4).map((s) => s.text).join(" ") || spokenOver(captions, Number(v.start), Number(v.end));
    const asked = MATERIAL.exec(line)?.[1], shown = MATERIAL.exec(String(v.sourceTitle ?? ""))?.[1];
    const otherStuff = Boolean(asked && shown && materialOf(asked) !== materialOf(shown));
    return { v, line, keep: speaksOfOthers(line, own, others) && !otherStuff };
  }).filter((x) => !x.keep).map(({ v, line }) => ({ v, line }));
}

/**
 * Take them off. In place; `draw(ids)` puts drawings or maps on the shots it can and returns their ids.
 * @param {any[]} video
 * @param {{ bank?: any[], lines?: { start: number, end: number, options: { url: string }[] }[], captions?: any[], bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (e: any) => boolean, draw?: (ids: string[]) => string[] }} [o]
 * @returns {{ found: number, changed: { id: string, from: string, to: string, by: "line" | "words" | "drawing" | "quiet" | "beside" }[], left: string[] }}
 */
export function keepStockOffOwn(video, o = {}) {
  const own = (o.bank ?? []).filter((e) => {
    const url = urlOf(e);
    return url && !isStock(e) && !e.elsewhere && e.still !== false && e.document !== true && e.aiGenerated !== true && e.origin !== "owner-library" && !o.bad?.has(url) && !o.refuse?.(url) && (!o.accept || o.accept(e));
  });
  // With no bank there is nothing true to put there, and the film is left as it was.
  if (!own.length) return { found: 0, changed: [], left: [] };
  const wrong = stockStructureShots(video, o.captions ?? []);
  const built = filmStructure(sentencesOf(o.captions ?? []).map((x) => x.text).join(" "))?.family.record ?? /\bdam\b/i;
  const by = new Map(own.map((e) => [urlOf(e), e]));
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  const near = (/** @type {any} */ v, /** @type {string} */ url, /** @type {number} */ window) => video.some((x) => x !== v && x.url === url && Number(x.start) < Number(v.end) + window && Number(x.end) > Number(v.start) - window);
  const uses = (/** @type {string} */ url) => showingsOf(video, url);
  // A true picture a fourth time, or a minute later, is still better than another dam; never more often or sooner than that.
  const free = (/** @type {any} */ v, /** @type {any} */ e) => e && uses(urlOf(e)) < NAMES_LIMIT.showings && !near(v, urlOf(e), NO_REPEAT_SECONDS) && offeredTo(e, "");
  /** 0 within the aim, 1 allowed. */
  const late = (/** @type {any} */ v, /** @type {any} */ e) => Number(uses(urlOf(e)) >= BEST.showings || near(v, urlOf(e), BEST.apart));
  /** @type {{ id: string, from: string, to: string, by: any }[]} */ const changed = [];
  const put = (/** @type {any} */ v, /** @type {any} */ e, /** @type {string} */ how) => {
    const from = String(v.url);
    for (const f of DECOR) delete v[f];
    Object.assign(v, { type: "clip", shotType: "archival-photo", url: urlOf(e), sourceIn: 0, still: true, motion: "push", held: how === "beside" });
    wearRecord(v, e);
    if (!v.move) fillMove(v, moves);
    changed.push({ id: String(v.id), from, to: urlOf(e), by: how });
  };
  const fitting = (/** @type {any} */ v, /** @type {string} */ line) => {
    const a = Number(v.start), b = Number(v.end), need = new Set(topicWords(line));
    const looked = (o.lines ?? []).filter((l) => Math.min(b, l.end) - Math.max(a, l.start) >= (b - a) / 2).flatMap((l) => l.options.map((x) => by.get(String(x.url)))).filter((e) => free(v, e) && !late(v, e));
    if (looked.length) return { e: looked.find((e) => !uses(urlOf(e))) ?? looked[0], how: "line" };
    const worded = own.map((e) => ({ e, n: topicWords(`${e.title ?? ""} ${e.caption ?? ""}`).filter((w) => need.has(w)).length })).filter((x) => x.n > 1 && free(v, x.e) && !late(v, x.e)).sort((x, y) => uses(urlOf(x.e)) - uses(urlOf(y.e)) || y.n - x.n);
    return worded.length ? { e: worded[0].e, how: "words" } : null;
  };
  /** @type {{ v: any, line: string }[]} */ const rest = [];
  for (const w of wrong) {
    const f = fitting(w.v, w.line);
    if (f) put(w.v, f.e, f.how);
    else rest.push(w);
  }
  const drawn = new Set(rest.length ? (o.draw?.(rest.map((w) => String(w.v.id))) ?? []).map(String) : []);
  /** @type {string[]} */ const left = [];
  for (const { v } of rest) {
    // The drawer replaces the shot's object in `video`, so it is looked up again.
    const now = video.find((x) => String(x.id) === String(v.id));
    if (drawn.has(String(v.id))) { changed.push({ id: String(v.id), from: String(v.url), to: String(now?.graphic?.template ?? (now?.map ? "map" : "drawing")), by: "drawing" }); continue; }
    // A quiet view of the place: within the aim first, then the least shown, the structure's own before the land around it.
    const quiet = own.filter((e) => free(now, e)).map((e) => ({ e, rank: placeRank(e, built), n: uses(urlOf(e)), late: late(now, e) })).filter((x) => x.rank >= 0).sort((a, b) => a.late - b.late || a.n - b.n || a.rank - b.rank)[0];
    if (quiet) { put(now, quiet.e, "quiet"); continue; }
    // Few pictures of its own: the true one beside it stays on, within the hold limit.
    const i = video.indexOf(now);
    const beside = [-1, 1].map((d) => video[i + d]).find((d) => d?.type === "clip" && d.url && by.has(String(d.url)) && Math.max(Number(d.end), Number(now.end)) - Math.min(Number(d.start), Number(now.start)) <= NAMES_LIMIT.hold);
    if (beside) put(now, by.get(String(beside.url)), "beside");
    else left.push(String(now.id));
  }
  return { found: wrong.length, changed, left };
}
