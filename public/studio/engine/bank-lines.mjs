/**
 * The topic bank's real pictures, each on the line it fits. Pure (browser + Node): no disk, no network.
 *
 * The empty-shot repair (blank-shots.mjs) gives an empty shot a bank picture by shared words, and when no word is shared the least used one,
 * whatever the line says: a flooded street over "one of the most able river men", a satellite view over a town. Here every bank picture is
 * compared with every empty line, by what it shows (OpenCLIP) and by its archive title and caption, and the best pairs sit down first.
 * Judged on 24 Dec 2026 with the sides hidden, the finished film's picture beside this one, on Old River 51360071052 and Teton 51286365009,
 * 54 lines: this one fits better on 33, the film's on 4, neither or no difference on 17. One judge, before the renderer's later passes.
 */
import { NO_REPEAT_SECONDS, fillMove } from "./blank-shots.mjs";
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
      for (const x of l.options.slice(0, OPTIONS_A_LINE)) pairs.push({ v, url: String(x.url), score: x.score });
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
