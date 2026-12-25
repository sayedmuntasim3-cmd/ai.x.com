/**
 * A picture the film has already shown gives way to one it has not: the last pass that changes pictures, so it sees what is really on screen.
 *
 * Deepwater run 51534959760 (24 Dec 2026): 101 pairs of shots showed one file while 148 checked bank pictures were never used. The picture
 * step itself names a file several times, and the passes after it each keep their own count. Here the whole film is read once: every picture
 * on screen, by its file and by what its record names (engine/src/picture-identity.mjs).
 *
 * A second showing is replaced only by a picture that fits its line: the pair local/bank-lines.mjs found (what it shows and what its archive
 * says), else two telling words of the line in its title or caption. With nothing that fits, the repeat stays: a repeat beats a wrong picture.
 */
import { offeredTo } from "../engine/src/bank-lines.mjs";
import { fillMove, spokenOver, topicWords } from "../engine/src/blank-shots.mjs";
import { offItsLine } from "../engine/src/after-event.mjs";
import { pictureKeys } from "../engine/src/picture-identity.mjs";
import { sameFootage } from "../engine/src/footage-variety.mjs";
import { lendable, put } from "./hold-limit.mjs";
import { quotedComment } from "../engine/src/split-shots.mjs";

const urlOf = (/** @type {any} */ e) => String(e?.url ?? e?.mediaUrl ?? "");
const shows = (/** @type {any} */ v) => Boolean(v && v.type === "clip" && v.url);
const namesOf = (/** @type {any} */ v) => pictureKeys({ sourcePageUrl: v.sourcePageUrl, title: v.sourceTitle ?? v.title, mediaUrl: urlOf(v) });
/** A shot whose picture was chosen for itself (the owner's, the cold open's, a shot with its own words or drawing, another place's): never changed. */
const fixed = (/** @type {any} */ v) => Boolean(!v.still || v.owner || v.locked || v.coldOpen || v.chapterTitle || v.title || v.text || v.graphic || v.map || v.chart || v.counter || v.split || v.highlight || v.elsewhere || v.smallDocument || v.docMoment || quotedComment(v));

/** The showings of a film: a picture that stays on over neighbouring shots is one. @param {any[]} video @returns {any[][]} */
export function showings(video) {
  /** @type {any[][]} */ const out = [];
  let url = "";
  for (const v of video ?? []) {
    if (!shows(v)) { url = ""; continue; }
    if (String(v.url) === url) out[out.length - 1].push(v);
    else out.push([v]);
    url = String(v.url);
  }
  return out;
}

/**
 * @param {any[]} video the shots in time order, changed in place
 * @param {{ bank?: any[], lines?: { start: number, end: number, options: { url: string, score: number }[] }[], bad?: Set<string>, refuse?: (url: string) => boolean,
 *   accept?: (e: any) => boolean, captions?: any[], keep?: string[], fits?: (url: string, showing: any[]) => boolean }} [o] fits: one more bar a picture must pass for a showing
 * @returns {{ changed: { id: string, from: string, to: string, by: "line" | "words" }[], repeats: number, left: number, kept: string[][] }} repeats: showings of a picture already shown; kept: the shots of those left
 */
export function freshPictures(video, o = {}) {
  const all = showings(video);
  /** @type {Set<string>} */ const seen = new Set();
  /** @type {Map<string, any[]>} */ const files = new Map();
  /** @type {any[][]} */ const repeats = [];
  for (const s of all) {
    const v = s[0], file = String(v.url).replace(/[?#].*$/, ""), names = namesOf(v);
    const earlier = files.get(file) ?? [];
    // Two separate stretches of one long film are different footage (footage-variety.mjs sameFootage).
    if (earlier.some((e) => sameFootage(e, v)) || (!earlier.length && names.some((k) => seen.has(k)))) repeats.push(s);
    files.set(file, [...earlier, v]);
    for (const k of names) seen.add(k);
  }
  /** @type {Map<string, any>} bank pictures not on screen anywhere */
  const free = new Map();
  for (const e of o.bank ?? []) {
    const url = urlOf(e);
    if (!lendable(url) || e.still === false || e.document === true || e.aiGenerated || e.origin === "owner-library") continue;
    if (o.bad?.has(url) || files.has(url.replace(/[?#].*$/, "")) || namesOf(e).some((k) => seen.has(k)) || o.refuse?.(url) || (o.accept && !o.accept(e))) continue;
    free.set(url, e);
  }
  // A word that every tenth picture carries ("oil", "gulf") tells none of them apart.
  const words = new Map([...free].map(([url, e]) => [url, new Set(topicWords(`${e.title ?? ""} ${e.caption ?? ""}`))]));
  /** @type {Map<string, number>} */ const common = new Map();
  for (const set of words.values()) for (const w of set) common.set(w, (common.get(w) ?? 0) + 1);
  for (const set of words.values()) for (const w of set) if ((common.get(w) ?? 0) > Math.max(3, words.size / 10)) set.delete(w);

  /** @type {{ s: any[], url: string, score: number, by: "line" | "words" }[]} */ const pairs = [];
  const keep = new Set(o.keep ?? []);
  const lineOf = (/** @type {any[]} */ s) => s.map((v) => `${v.said ?? ""} ${spokenOver(o.captions, Number(v.start), Number(v.end))}`).join(" ");
  for (const s of repeats) {
    if (s.some((v) => fixed(v) || keep.has(String(v.id)))) continue;
    const a = Number(s[0].start), b = Number(s[s.length - 1].end), line = lineOf(s);
    // Another structure's picture only under words that name it, and there it goes before the film's own shared words.
    const fits = (/** @type {string} */ url) => free.has(url) && offeredTo(free.get(url), line) && !offItsLine(free.get(url), line) && (o.fits?.(url, s) ?? true);
    for (const [url, e] of free) if (e.elsewhere && fits(url)) pairs.push({ s, url, score: 50, by: "words" });
    for (const l of o.lines ?? []) {
      if (Math.min(b, l.end) - Math.max(a, l.start) < Math.min(b - a, l.end - l.start) / 2) continue;
      // A looked-at pair goes before any shared word.
      for (const x of l.options) if (fits(String(x.url))) pairs.push({ s, url: String(x.url), score: 100 + x.score, by: "line" });
    }
    const need = new Set(topicWords(line));
    for (const [url, set] of words) {
      let n = 0;
      for (const w of set) if (need.has(w)) n += 1;
      if (n >= 2 && fits(url) && !free.get(url).elsewhere) pairs.push({ s, url, score: n, by: "words" });
    }
  }
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  const done = new Set(), taken = new Set();
  /** @type {{ id: string, from: string, to: string, by: "line" | "words" }[]} */ const changed = [];
  for (const p of pairs.sort((x, y) => y.score - x.score)) {
    const e = free.get(p.url);
    if (done.has(p.s) || namesOf(e).some((k) => taken.has(k))) continue;
    for (const v of p.s) {
      changed.push({ id: String(v.id), from: String(v.url), to: p.url, by: p.by });
      put(v, { ...e, url: p.url });
      v.shotType = "archival-photo";
      if (!v.move) fillMove(v, moves);
    }
    done.add(p.s);
    for (const k of namesOf(e)) taken.add(k);
  }
  return { changed, repeats: repeats.length, left: repeats.length - done.size, kept: repeats.filter((s) => !done.has(s)).map((s) => s.map((v) => String(v.id))) };
}
