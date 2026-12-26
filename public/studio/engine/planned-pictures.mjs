/**
 * The picture a person matched to a line stands under that line. Pure (browser + Node).
 *
 * <script>.visuals.json names it: `pictures: [{ quote, show: [title, ...] }]`, a quoted line and the titles of the bank's own pictures or
 * film moments, best first. Deepwater film (voice 751): the bank holds the investigators' own film of the well, the mud and the valves,
 * and matching by words put clean-up boots there. It runs after every pass that changes a picture, so none of them undoes it. A title
 * the bank does not hold, a line that is not said, a card, a drawing or a picture the owner chose: left as it is.
 */
import { fillMove } from "./blank-shots.mjs";
import { wearRecord } from "./credit-chips.mjs";
import { DECOR } from "./own-structure.mjs";

const norm = (/** @type {unknown} */ s) => String(s ?? "").toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
/** Most words of a quote that are listened for, and the share of them that must be heard (speech-to-text mishears some). */
const HEARD = Object.freeze({ words: 24, least: 0.75 });

/** From when to when a quoted line is said, or null. @param {{ text: string, start: number, end?: number }[]} words @param {string} quote @returns {{ from: number, to: number } | null} */
export function spokenSpan(words, quote) {
  const want = norm(quote).slice(0, HEARD.words);
  const said = words.flatMap((w) => norm(w.text).map((t) => ({ t, from: Number(w.start), to: Number(w.end ?? w.start) })));
  if (want.length < 3) return null;
  /** @type {{ from: number, to: number } | null} */ let best = null;
  let score = Number(HEARD.least);
  for (let i = 0; i + want.length <= said.length; i += 1) {
    if (said[i].t !== want[0]) continue;
    const n = want.filter((t, k) => said[i + k].t === t).length / want.length;
    if (n >= score && (!best || n > score)) { best = { from: said[i].from, to: said[i + want.length - 1].to }; score = n; }
  }
  return best;
}

/**
 * In place. @param {any[]} video @param {{ pictures?: { quote: string, show: string[] }[] } | null | undefined} plan
 * @param {{ bank?: any[], clips?: any[], captions?: any[], bad?: Set<string>, refuse?: (url: string) => boolean }} [o]
 * @returns {{ placed: { id: string, title: string }[], left: { quote: string, why: string }[] }}
 */
export function plannedPictures(video, plan, o = {}) {
  const words = (o.captions ?? []).flatMap((c) => c.words ?? []);
  const urlOf = (/** @type {any} */ e) => String(e?.url ?? "");
  const ok = (/** @type {any} */ e) => urlOf(e) && !o.bad?.has(urlOf(e)) && !o.refuse?.(urlOf(e));
  /** @type {Map<string, any>} */ const byTitle = new Map();
  for (const e of [...(o.clips ?? []), ...(o.bank ?? [])]) { const t = norm(e?.title).join(" "); if (t && ok(e) && !byTitle.has(t)) byTitle.set(t, e); }
  /** @type {{ id: string, title: string }[]} */ const placed = [];
  /** @type {{ quote: string, why: string }[]} */ const left = [];
  /** Seconds of each film moment already shown: asked for again, it goes on from there while it lasts. @type {Map<string, number>} */ const shown = new Map();
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  for (const p of plan?.pictures ?? []) {
    const at = spokenSpan(words, p.quote);
    if (!at) { left.push({ quote: p.quote, why: "not said" }); continue; }
    const have = (p.show ?? []).map((t) => byTitle.get(norm(t).join(" "))).filter(Boolean);
    if (!have.length) { left.push({ quote: p.quote, why: "not in the bank" }); continue; }
    const shots = video.filter((v) => v?.type === "clip" && v.url && !v.owner && !v.locked && !v.coldOpen && !v.chapterTitle && !v.graphic
      && Math.min(Number(v.end), at.to) - Math.max(Number(v.start), at.from) >= Math.min(Number(v.end) - Number(v.start), at.to - at.from) / 2);
    if (!shots.length) { left.push({ quote: p.quote, why: "a card or a drawing there" }); continue; }
    let k = 0;
    const from = (/** @type {any} */ e, /** @type {number} */ long) => { const u = shown.get(urlOf(e)) ?? 0; return Number(e.seconds) - u >= long - 0.05 ? u : -1; };
    /** @type {any} */ let last = null;
    for (const v of shots) {
      const long = Number(v.end) - Number(v.start);
      // One film moment runs on over the cuts of its line; when it has run out, the next of the list.
      while (k < have.length && have[k].still === false && (Number(have[k].seconds) < long - 0.05 || (last === have[k] && from(have[k], long) < 0))) k += 1;
      const e = have[k];
      if (!e) break;
      const used = e.still === false ? Math.max(0, from(e, long)) : 0;
      last = e;
      const film = e.still === false;
      for (const f of DECOR) delete v[f];
      delete v.held;
      Object.assign(v, { type: "clip", shotType: film ? "archival-video" : "archival-photo", url: urlOf(e), sourceIn: film ? used : 0, still: !film, motion: film ? "none" : "push", planned: true });
      wearRecord(v, e);
      if (film) { delete v.still; delete v.move; shown.set(urlOf(e), used + long); } else { if (!v.move) fillMove(v, moves); k += 1; }
      placed.push({ id: String(v.id), title: String(e.title ?? "") });
    }
  }
  return { placed, left };
}
