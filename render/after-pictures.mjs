/**
 * The last word on pictures of the days after an accident (engine/src/after-event.mjs): on the finished plan such a picture stays only
 * where the scene speaks of what it shows, whatever pass put it there. Any other shot takes a picture that speaks of its line, or goes on
 * with the good picture beside it. With neither free it keeps what it had: a shot is never emptied, and none gets a random picture.
 */
import { NO_REPEAT_SECONDS, spokenOver, topicWords } from "../engine/src/blank-shots.mjs";
import { isVideoUrl } from "../engine/src/split-shots.mjs";
import { LIMIT, lendable, put, recordOf } from "./hold-limit.mjs";
import { afterKind, offItsLine } from "../engine/src/after-event.mjs";
import { stems } from "../engine/src/topic-lock.mjs";

/** One slick from space looks like the next: such a view is no better than the picture it would replace. */
const FROM_SPACE = /\b(satellite|modis|aster|misr|terrasar|uavsar|nasa|earth observations?|(?:april|may|june|july) \d+(?:st|nd|rd|th)? view|oil slick (?:in|around|approaching)|loop current)\b/i;
/** The thing and its place as a title names them: a true picture of these may stand under any line of the story. */
const SCENE = /\b(on fire|burning|flames?|flar(?:e|es|ing)|smoke|rigs?|drill ?ships?|platforms?|sea|ships|vessels|dam|reservoir|river|bridge|breach)\b/i;
const shows = (/** @type {any} */ v) => Boolean(v && v.type === "clip" && v.url);
/** Shots whose picture was chosen on purpose for that moment. */
const chosen = (/** @type {any} */ v) => Boolean(v.owner || v.graphic || v.map || v.docMoment || v.elsewhere || v.comment || v.locked || v.moment);

/**
 * @param {any[]} video the shots in time order, changed in place
 * @param {{ bank?: any[], bad?: Set<string>, accept?: (c: any) => boolean, captions?: any[], keep?: string[], most?: number, cards?: number, general?: (c: any) => string[] | null }} [o] cards: how many shots may become words; most: shots one picture may have; general: the things a general picture shows, null for the film's own subject
 * @returns {{ changed: { id: string, kind: string, from: string, to: string }[], kept: string[] }} kept: wrong for their line, with nothing better free
 */
export function afterPicturesToTheirLines(video, o = {}) {
  const bad = o.bad ?? new Set(), most = o.most ?? 1;
  /** @type {Map<string, string>} */
  const captionOf = new Map((o.bank ?? []).map((e) => [String(e?.url ?? e?.mediaUrl ?? ""), String(e?.caption ?? "")]));
  /** @type {Map<string, string>} the whole sentence a shot belongs to: half a sentence does not say what it is about */
  const scene = new Map();
  const lineOf = (/** @type {any} */ v) => `${v.said ?? ""} ${spokenOver(o.captions, Number(v.start), Number(v.end))}`;
  for (const v of video) scene.set(String(v.scene ?? v.id), `${scene.get(String(v.scene ?? v.id)) ?? ""} ${lineOf(v)}`);
  const wrong = (/** @type {any} */ v) => {
    if (!shows(v) || chosen(v)) return null;
    // A general picture (a drilling rig, not this one) stands only where the scene names what it shows.
    const things = o.general?.({ title: v.sourceTitle, sourcePageUrl: v.sourcePageUrl });
    if (things && !things.some((w) => new Set(stems(scene.get(String(v.scene ?? v.id)) ?? "")).has(w))) return "general";
    return offItsLine({ sourceTitle: v.sourceTitle, caption: captionOf.get(String(v.url)) }, scene.get(String(v.scene ?? v.id)) ?? "") || null;
  };
  /** @type {Map<string, { record: any, scene: boolean, words: Set<string> }>} */
  const pool = new Map();
  /** @type {Map<string, number[]>} */
  const at = new Map();
  const mark = (/** @type {any} */ v) => at.set(String(v.url), [...(at.get(String(v.url)) ?? []), Number(v.start)]);
  const offer = (/** @type {string} */ url, /** @type {any} */ record, /** @type {any} */ p) => {
    if (!lendable(url) || bad.has(url) || pool.has(url) || afterKind(p) || FROM_SPACE.test(String(p.sourceTitle ?? p.title ?? ""))) return;
    pool.set(url, { record, scene: SCENE.test(String(p.sourceTitle ?? p.title ?? "")), words: new Set(topicWords(`${p.sourceTitle ?? p.title ?? ""} ${p.caption ?? ""}`)) });
  };
  const wrongs = new Map(video.map((v) => [v, wrong(v)]));
  for (const v of video) {
    if (!shows(v) || wrongs.get(v)) continue;
    mark(v);
    if (!v.smallDocument && !chosen(v)) offer(String(v.url), recordOf(v), { sourceTitle: v.sourceTitle, caption: captionOf.get(String(v.url)) });
  }
  for (const e of o.bank ?? []) if (e?.still !== false && e?.document !== true && !e?.elsewhere && e?.origin !== "owner-library" && (!o.accept || o.accept(e))) offer(String(e?.url ?? e?.mediaUrl ?? ""), { ...e, url: String(e?.url ?? e?.mediaUrl ?? "") }, e);

  // A word that every tenth picture carries ("oil", "gulf") tells none of them apart: it is no reason to choose one.
  /** @type {Map<string, number>} */ const common = new Map();
  for (const p of pool.values()) for (const w of p.words) common.set(w, (common.get(w) ?? 0) + 1);
  for (const p of pool.values()) for (const w of p.words) if ((common.get(w) ?? 0) > Math.max(3, pool.size / 10)) p.words.delete(w);

  /** @type {{ id: string, kind: string, from: string, to: string }[]} */ const changed = [];
  /** @type {string[]} */ const kept = [];
  /** Until when this picture would then stay: the shots right after may already show it. @param {any} v @param {string} url */
  const runsTo = (v, url) => { let to = Number(v.end); for (const n of video.slice(video.indexOf(v) + 1)) { if (!shows(n)) continue; if (String(n.url) !== url) break; to = Number(n.end); } return to; };
  let cards = o.cards ?? 0;
  // The sea or the rig a second time, far from the first, is better than a card of words.
  const scenes = (/** @type {number} */ start) => [...pool].filter(([u, p]) => p.scene && (at.get(u)?.length ?? 0) < most + 1 && !(at.get(u) ?? []).some((s) => Math.abs(s - start) < NO_REPEAT_SECONDS))
    .sort(([a], [b]) => (at.get(a)?.length ?? 0) - (at.get(b)?.length ?? 0));
  /** @type {any} */ let last = null; let since = 0;
  for (const v of video) {
    if (!shows(v)) continue;
    const start = Number(v.start), from = String(v.sourceTitle ?? v.url);
    const kind = wrongs.get(v);
    if (kind && !(o.keep ?? []).includes(String(v.id))) {
      const need = new Set(topicWords(lineOf(v)));
      /** @type {any} */ let best = null; let bestScore = -Infinity;
      for (const [u, p] of pool) {
        const times = at.get(u) ?? [];
        if (times.length >= most || times.some((s) => Math.abs(s - start) < NO_REPEAT_SECONDS)) continue;
        let fit = 0; for (const w of p.words) if (need.has(w)) fit += 1;
        if (!fit) continue;
        // A picture not yet seen always goes before a repeat.
        const score = Math.min(fit, 3) - times.length * 20;
        if (score > bestScore) { best = p; bestScore = score; }
      }
      const beside = last && !wrongs.get(last) && lendable(String(last.url)) && !chosen(last) && runsTo(v, String(last.url)) - since <= LIMIT ? last : null;
      if (best) { put(v, best.record); delete v.contiguous; delete v.held; mark(v); }
      else if (beside) { put(v, recordOf(beside)); Object.assign(v, { held: true, contiguous: true }); }
      if (best || beside) { wrongs.set(v, null); changed.push({ id: String(v.id), kind, from, to: String(v.sourceTitle ?? v.url) }); }
      else {
        const scenery = kind === "general" ? null : scenes(start)[0]?.[1];
        const words = spokenOver(o.captions, start, Number(v.end));
        if (scenery) { put(v, scenery.record); delete v.contiguous; delete v.held; mark(v); wrongs.set(v, null); changed.push({ id: String(v.id), kind, from, to: String(v.sourceTitle ?? v.url) }); }
        else if (kind !== "general" && cards > 0 && words) {
          cards -= 1;
          for (const f of ["still", "spares", "split", "highlight", "moment", "punchIns", "move", "held", "contiguous", "smallDocument", "sourceTitle", "sourcePageUrl", "licence", "creator", "crop", "focus", "frame", "speed"]) delete v[f];
          Object.assign(v, { type: "card", url: null, motion: "none", shotType: "kinetic-type", style: "plain", text: words });
          changed.push({ id: String(v.id), kind, from, to: "words" });
          continue;
        } else kept.push(String(v.id));
      }
    }
    if (!last || String(last.url) !== String(v.url) || isVideoUrl(String(v.url))) since = start;
    last = v;
  }
  return { changed, kept };
}
