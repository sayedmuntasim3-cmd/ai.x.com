/**
 * The topic bank's real pictures, each on the line it fits. Pure (browser + Node): no disk, no network.
 *
 * The empty-shot repair (blank-shots.mjs) gives an empty shot a bank picture by shared words, and when no word is shared the least used one,
 * whatever the line says: a flooded street over "one of the most able river men", a satellite view over a town. Here every bank picture is
 * compared with every empty line, by what it shows (OpenCLIP) and by its archive title and caption, and the best pairs sit down first.
 * Judged on 24 Dec 2026 with the sides hidden, the finished film's picture beside this one, on Old River 51360071052 and Teton 51286365009,
 * 54 lines: this one fits better on 33, the film's on 4, neither or no difference on 17. One judge, before the renderer's later passes.
 */
import { NO_REPEAT_SECONDS, fillMove, spokenOver, topicWords } from "./blank-shots.mjs";
import { wearRecord } from "./credit-chips.mjs";
import { strategyKind } from "./photo-poor.mjs";

/** A pair under this score is left to the repair (in standard deviations over the picture's own mean). */
export const BANK_LINE_FLOOR = 0.8;
/** How many of a line's pictures an empty shot may be given: the best may be broken, off the lock or on screen nearby. */
export const OPTIONS_A_LINE = 16;
/**
 * How many are written down: a second showing needs one the film has not shown (render/fresh-pictures.mjs), and the first 16 were mostly
 * on screen already (Deepwater run 51534959760: 4 of 87 repeats found one while 148 bank pictures were never used).
 */
export const OPTIONS_KEPT = 80;

const plain = (/** @type {unknown} */ s) => ` ${String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/**
 * Does the line name the other place a bank picture shows (`elsewhere`, engine/src/topic-banks.mjs placeElsewhere)? "Bonnet Carre
 * Spillway" is said as "Bonnet Carre". Only the name counts: "a spillway" does not. @param {string} place @param {unknown} line
 */
export const namesPlace = (place, line) => {
  const name = plain(place).trim().split(" ");
  return plain(line).includes(` ${name.length > 1 ? name.slice(0, -1).join(" ") : name[0]} `);
};

/** "Most coal camps", "every mine": words about such things in general, not about the story's own. */
const IN_GENERAL = /\b(?:any|every|each|all|most|many|other|typical) (?:(?!(?:of|the|this|that|its) )[a-z]+ ){0,2}(?:town|camp|mine|dam|bridge|tower|tunnel|house|company|companie)s?\b/;

/** A line that tells what happened: another structure under it reads as the event itself (a Swedish bridge, unjoined, as the broken Skyway). */
const TELLS_EVENT = /\b(?:collaps\w*|fell|fallen|struck|rammed|gave way|broke|broken|failed|disaster|wreck\w*|explo\w*|flooded|killed|died|that (?:morning|night|day))\b/;

/**
 * A picture borrowed from another place of the same kind (`borrowed`: the story's own names) never stands as the story's own place:
 * only under words about such things in general that name none of the story's and tell nothing of what happened. Buffalo Creek's bank held a museum town at Beckley
 * and company houses at Grant Town, offered to any line. @param {string[]} names @param {unknown} line
 */
export const borrowedFits = (names, line) => {
  const said = plain(line);
  return IN_GENERAL.test(said) && !TELLS_EVENT.test(said) && !names.some((n) => said.includes(` ${n} `));
};

/** May this bank picture be offered to this line: the film's own place always, another one only when the line names it. @param {any} entry @param {unknown} line */
export const offeredTo = (entry, line) => (!entry?.borrowed || borrowedFits(entry.borrowed, line)) && (!entry?.elsewhere || namesPlace(String(entry.elsewhere), line));

/**
 * The last word on other places: a shot showing a bank picture of another structure, under words that do not name it (held over from
 * the line before, or chosen before the bank marked it), takes a picture of the film's own: one looked at for its time, else one whose
 * record shares a word with the line, else the picture beside it. With none of these it stays: no shot is emptied. Changes `video` in place.
 * @param {any[]} video @param {any[]} bank the whole bank, the marked entries too
 * @param {{ lines?: { start: number, end: number, options: { url: string }[] }[], captions?: any[], bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (entry: any) => boolean }} [o]
 * @returns {{ wrong: number, changed: { id: string, from: string, to: string, place: string }[] }}
 */
export function keepToNamedLines(video, bank, o = {}) {
  /** @type {Map<string, any>} */ const places = new Map();
  for (const e of bank ?? []) if (e?.elsewhere || e?.borrowed) for (const k of [e.url ?? e.mediaUrl, e.sourcePageUrl]) if (k) places.set(String(k), e);
  const marked = (/** @type {any} */ v) => places.get(String(v.url ?? "")) ?? places.get(String(v.sourcePageUrl ?? "")) ?? null;
  const placeOf = (/** @type {any} */ v) => String(marked(v)?.elsewhere ?? (marked(v) ? "another place" : ""));
  const own = (bank ?? []).filter((e) => {
    const url = String(e?.url ?? e?.mediaUrl ?? "");
    return url && !e.elsewhere && !e.borrowed && e.still !== false && e.document !== true && e.aiGenerated !== true && e.origin !== "owner-library" && !places.has(url) && !o.bad?.has(url) && !o.refuse?.(url) && (!o.accept || o.accept(e));
  });
  const by = new Map(own.map((e) => [String(e.url ?? e.mediaUrl), e]));
  const lineOf = (/** @type {any} */ v) => `${v.said ?? ""} ${spokenOver(o.captions, Number(v.start), Number(v.end))}`;
  const wrong = video.filter((v) => v.type === "clip" && v.url && placeOf(v) && !offeredTo(marked(v), lineOf(v)));
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  const near = (/** @type {any} */ v, /** @type {string} */ url) => video.some((x) => x !== v && x.url === url && Number(x.start) < Number(v.end) + NO_REPEAT_SECONDS && Number(x.end) > Number(v.start) - NO_REPEAT_SECONDS);
  const uses = (/** @type {string} */ url) => video.filter((x) => x.url === url).length;
  /** @type {{ id: string, from: string, to: string, place: string }[]} */ const changed = [];
  for (const v of wrong) {
    const a = Number(v.start), b = Number(v.end), need = new Set(topicWords(lineOf(v)));
    const looked = (o.lines ?? []).filter((l) => Math.min(b, l.end) - Math.max(a, l.start) >= (b - a) / 2).flatMap((l) => l.options.map((x) => by.get(String(x.url)))).filter(Boolean);
    const worded = own.map((e) => ({ e, n: topicWords(`${e.title ?? ""} ${e.caption ?? ""}`).filter((w) => need.has(w)).length })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n).map((x) => x.e);
    const found = [...looked, ...worded].filter((e) => !near(v, String(e.url ?? e.mediaUrl)));
    let pick = found.find((e) => !uses(String(e.url ?? e.mediaUrl))) ?? found[0];
    let donor = null;
    if (!pick) {
      const i = video.indexOf(v);
      donor = [-1, 1, -2, 2].map((d) => video[i + d]).find((d) => d?.type === "clip" && d.url && d.still && !d.coldOpen && !placeOf(d)) ?? null;
      pick = donor ? { url: donor.url, sourcePageUrl: donor.sourcePageUrl, licence: donor.licence, title: donor.sourceTitle, creator: donor.author } : null;
    }
    if (!pick) continue;
    const from = String(v.url), place = placeOf(v), to = String(pick.url ?? pick.mediaUrl);
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "smallDocument", "speed", "frame", "focus", "crop", "colour", "colourised", "eyes", "relevance", "bankLine"]) delete v[f];
    Object.assign(v, { type: "clip", shotType: "archival-photo", url: to, sourceIn: 0, still: true, motion: "push", held: Boolean(donor) });
    wearRecord(v, pick);
    if (!v.move) fillMove(v, moves);
    changed.push({ id: String(v.id), from, to, place });
  }
  return { wrong: wrong.length, changed };
}

/**
 * Keeping another structure's pictures off other lines leaves a film fewer pictures of its own (Old River run 51360071052: 33 of 132
 * bank pictures), and the repair then typed the words on black. Only for such a film: a card of plain words takes a picture again, one
 * of a place the line names first, else the film's own picture shown least and longest ago. A repeat beats words on black. In place.
 * @param {any[]} video @param {any[]} bank the whole bank @param {{ captions?: any[], bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (entry: any) => boolean }} [o]
 * @returns {{ id: string, url: string }[]}
 */
export function picturePlainCards(video, bank, o = {}) {
  if (!(bank ?? []).some((e) => e?.elsewhere || e?.borrowed)) return [];
  const usable = bank.filter((e) => {
    const url = String(e?.url ?? e?.mediaUrl ?? "");
    return url && e.still !== false && e.document !== true && e.aiGenerated !== true && e.origin !== "owner-library" && !o.bad?.has(url) && !o.refuse?.(url) && (!o.accept || o.accept(e));
  });
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  /** @type {{ id: string, url: string }[]} */ const out = [];
  for (const [i, v] of video.entries()) {
    if (v?.type !== "card" || strategyKind(v) !== "kinetic") continue;
    const line = `${v.said ?? ""} ${v.text ?? ""} ${spokenOver(o.captions, Number(v.start), Number(v.end))}`;
    const near = new Set(video.slice(Math.max(0, i - 3), i + 4).map((x) => String(x.url ?? "")));
    const last = (/** @type {string} */ url) => video.slice(0, i).reduce((t, x) => (x.url === url ? Number(x.end) : t), -Infinity);
    const ranked = usable.filter((e) => offeredTo(e, line)).map((e) => { const url = String(e.url ?? e.mediaUrl); return { e, url, named: e.elsewhere ? 1 : 0, uses: video.filter((x) => x.url === url).length, last: last(url) }; })
      .filter((x) => !near.has(x.url)).sort((a, b) => b.named - a.named || a.uses - b.uses || a.last - b.last);
    const pick = ranked[0];
    if (!pick) continue;
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "smallDocument", "mechFill", "backdrop"]) delete v[f];
    Object.assign(v, { type: "clip", shotType: "archival-photo", url: pick.url, sourceIn: 0, still: true, motion: "push", held: false });
    wearRecord(v, pick.e);
    if (!v.move) fillMove(v, moves);
    out.push({ id: String(v.id), url: pick.url });
  }
  return out;
}

/** A drawing shows at most this often: a second time only for another line far from the first. */
const DRAWING_USES = 2;

/**
 * The investigation's drawings and named witnesses sit on the lines that name their part (an entry's `says`), and nowhere else: no likeness score decides.
 * Takes a photograph or a card of plain words; a cold open, an event moment, the first 30 seconds and another drawing stay.
 * Changes `video` in place. @param {any[]} video @param {any[]} drawings bank entries with `says` @param {{ captions?: any[] }} [o]
 * @returns {{ id: string, url: string }[]}
 */
export function seatNamedDrawings(video, drawings, o = {}) {
  const rows = (drawings ?? []).filter((e) => e?.says?.length && e.url);
  /** @type {{ id: string, url: string }[]} */ const out = [];
  if (!rows.length) return out;
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  for (const v of video) {
    if (Number(v.start) < 30 || v.coldOpen || v.moment) continue;
    if (!(v.type === "clip" || (v.type === "card" && strategyKind(v) === "kinetic"))) continue;
    const line = plain(`${v.said ?? ""} ${spokenOver(o.captions, Number(v.start), Number(v.end))}`);
    const near = (/** @type {string} */ url) => video.some((x) => x !== v && x.url === url && Number(x.start) < Number(v.end) + NO_REPEAT_SECONDS && Number(x.end) > Number(v.start) - NO_REPEAT_SECONDS);
    const uses = (/** @type {string} */ url) => video.filter((x) => x.url === url).length;
    // The longest words the line says first: "blind shear ram" before "blowout preventer".
    const found = rows.map((e) => ({ e, n: Math.max(0, ...e.says.filter((/** @type {string} */ w) => line.includes(plain(w))).map((/** @type {string} */ w) => w.length)) }))
      .filter((x) => x.n > 0 && uses(x.e.url) < DRAWING_USES && !near(x.e.url)).sort((a, b) => b.n - a.n || uses(a.e.url) - uses(b.e.url));
    const pick = found[0]?.e;
    if (!pick || rows.some((e) => e.url === v.url)) continue;
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "mechFill", "backdrop", "eyes", "relevance", "bankLine", "crop", "focus", "frame", "speed", "colour", "colourised", "detail", "punchIns"]) delete v[f];
    const drawn = /[#&]figure=/.test(String(pick.sourcePageUrl ?? ""));
    Object.assign(v, { type: "clip", shotType: drawn ? "document" : "archival-photo", url: pick.url, sourceIn: 0, still: true, motion: "push", held: false, ...(drawn ? { smallDocument: true } : {}) });
    wearRecord(v, pick);
    if (!v.move) fillMove(v, moves);
    out.push({ id: String(v.id), url: pick.url });
  }
  return out;
}

const dot = (/** @type {ArrayLike<number>} */ a, /** @type {ArrayLike<number>} */ b) => { let n = 0; for (let k = 0; k < a.length; k += 1) n += a[k] * b[k]; return n; };

/**
 * Each picture's likeness to each line, less that picture's mean over all lines (some pictures are near to everything), in deviations.
 * @param {ArrayLike<number>[]} lines @param {(ArrayLike<number> | null | undefined)[]} pictures @returns {number[][]} [line][picture]; -Infinity where the picture has no vector
 */
export function centredScores(lines, pictures) {
  const raw = lines.map((l) => pictures.map((p) => (p?.length ? dot(l, p) : NaN)));
  const mean = pictures.map((p, i) => (p?.length ? raw.reduce((n, r) => n + r[i], 0) / (raw.length || 1) : NaN));
  let sum = 0, count = 0;
  for (const r of raw) r.forEach((x, i) => { if (Number.isFinite(x)) { sum += (x - mean[i]) ** 2; count += 1; } });
  const sd = Math.sqrt(sum / (count || 1)) || 1;
  return raw.map((r) => r.map((x, i) => (Number.isFinite(x) ? (x - mean[i]) / sd : -Infinity)));
}

/**
 * The best bank pictures for each line: half what the picture shows, half what its archive says about it.
 * @param {{ line: ArrayLike<number>[], shown: (ArrayLike<number> | null | undefined)[], told: ArrayLike<number>[] }} v
 * @returns {{ picture: number, score: number }[][]} per line, best first
 */
export function bankOptions(v) {
  const shown = centredScores(v.line, v.shown), told = centredScores(v.line, v.told);
  return shown.map((r, l) => r.map((s, picture) => ({ picture, score: Math.round(((s + told[l][picture]) / 2) * 1000) / 1000 }))
    .filter((x) => x.score >= BANK_LINE_FLOOR).sort((a, b) => b.score - a.score).slice(0, OPTIONS_KEPT));
}

/**
 * Put the bank's pictures on the empty shots (and cards of plain words) whose line they fit, best pair first. A picture shows at most
 * `maxUses` times in the film, a small document once, never twice within the window. Changes `video` in place.
 * @param {any[]} video @param {{ start: number, end: number, options: { url: string, score: number }[] }[]} lines @param {any[]} bank
 * @param {{ empty?: Iterable<string>, bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (entry: any) => boolean, maxUses?: number, window?: number }} [o]
 * @returns {{ id: string, url: string }[]}
 */
export function seatBankOnLines(video, lines, bank, o = {}) {
  const empty = new Set([...(o.empty ?? [])].map(String)), window = o.window ?? NO_REPEAT_SECONDS;
  const by = new Map(bank.map((e) => [String(e?.url ?? e?.mediaUrl ?? ""), e]));
  const open = video.filter((v) => empty.has(String(v.id)) || (v.type === "card" && strategyKind(v) === "kinetic"));
  const free = new Set(open);
  const shows = (/** @type {any} */ v, /** @type {string} */ url) => !free.has(v) && String(v.url ?? "") === url;
  const pairs = [];
  for (const v of open) {
    const a = Number(v.start), b = Number(v.end);
    for (const l of lines) {
      if (Math.min(b, l.end) - Math.max(a, l.start) < (b - a) / 2) continue;
      // Another place's picture only under words that name it (the line's own sentence, else what the shot says).
      const said = `${/** @type {any} */ (l).line ?? ""} ${v.said ?? ""}`;
      for (const x of l.options.filter((y) => offeredTo(by.get(String(y.url)), said)).slice(0, OPTIONS_A_LINE)) pairs.push({ v, url: String(x.url), score: x.score });
    }
  }
  const moves = video.filter((x) => x.move).map((x) => x.move);
  /** @type {{ id: string, url: string }[]} */ const seated = [];
  for (const { v, url } of pairs.sort((p, q) => q.score - p.score)) {
    const e = by.get(url);
    if (!free.has(v) || !e || o.bad?.has(url) || o.refuse?.(url) || (o.accept && !o.accept(e))) continue;
    if (video.filter((x) => shows(x, url)).length >= (e.document === true ? 1 : o.maxUses ?? 2)) continue;
    if (video.some((x) => shows(x, url) && Number(x.start) < Number(v.end) + window && Number(x.end) > Number(v.start) - window)) continue;
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "smallDocument"]) delete v[f];
    Object.assign(v, { type: "clip", shotType: e.document === true ? "document" : "archival-photo", url, sourceIn: 0, still: true, motion: "push", held: false, bankLine: true });
    if (e.document === true) v.smallDocument = true;
    wearRecord(v, e);
    if (!v.move) fillMove(v, moves);
    free.delete(v);
    seated.push({ id: String(v.id), url });
  }
  return seated;
}
