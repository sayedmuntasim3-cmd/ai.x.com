// Explanations planned with the script, not guessed from it: <script>.visuals.json names a quoted line, the drawing and
// its data (docs/voices/v5/). The drawing starts on the line's first spoken word and holds long enough to read; the picture
// keeps what comes before and after. It meets the film's own limits (film-laws.mjs), and a film without the file is unchanged.
import { wordsOnly } from "./card-laws.mjs";
import { isQualitativeComparison } from "./graphics/gauge-reading.mjs";
import { LAW } from "./film-laws.mjs";
import { inOpening } from "./graphics/voice-scenes.mjs";
import { MOTION_TARGETS } from "../engine/src/film-motion.mjs";

const HOOK_SECONDS = 30;
export const PLAN = Object.freeze({ seconds: 6, least: 4, most: 8, keep: 1.2, match: 0.8, words: 8 });

/** A filmed 3D reconstruction (render/cinema/): a moving picture that is planned like a drawing, not a card. @param {any} m a moment or a shot */
const cinemaIn = (m) => m?.graphic?.data?.cinema ?? null;

const norm = (/** @type {unknown} */ s) => String(s ?? "").toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);

/** When the quoted line starts to be said, or null: four in five of its first words, in order (speech-to-text mishears some). @param {{ text: string, start: number }[]} words @param {string} quote */
export function spokenAt(words, quote) {
  const want = norm(quote).slice(0, PLAN.words);
  const said = words.flatMap((w) => norm(w.text).map((t) => ({ t, at: Number(w.start) })));
  if (want.length < 3) return null;
  let best = null, score = PLAN.match;
  for (let i = 0; i + want.length <= said.length; i += 1) {
    const n = want.filter((t, k) => said[i + k].t === t).length / want.length;
    if (n >= score && (best === null || n > score) && said[i].t === want[0]) { best = said[i].at; score = n; }
  }
  return best;
}

/**
 * An opt-in authored action is tied to one exact, actually heard phrase in
 * the final placed slot, not the estimated script time or an arbitrary repeat.
 * Return null if the renderer would have to clamp its motion cue.
 * @param {any[]} words @param {string} quote @param {number} from @param {number} to
 */
export function authoredActionAt(words, quote, from, to) {
  if (!Array.isArray(words) || !Number.isFinite(from) || !Number.isFinite(to) || to - from <= 2) return null;
  const wanted = norm(quote);
  if (wanted.length < 2 || wanted.length > 12) return null;
  const said = words.flatMap(w => norm(w.text).map(t => ({t,start:w.start,end:w.end,heard:w.timing === "heard" && w.estimated !== true})));
  const hits = [];
  for (let i = 0; i + wanted.length <= said.length; i += 1) {
    const span = said.slice(i, i + wanted.length);
    if (!span.every((w, j) => w.t === wanted[j])) continue;
    const first = span[0], last = span[span.length - 1];
    if (!Number.isFinite(first.start) || !Number.isFinite(last.end) || first.start < from || last.end > to) continue;
    hits.push(span);
  }
  if (hits.length !== 1 || !hits[0].every((w,j,a) => w.heard && Number.isFinite(w.start) && Number.isFinite(w.end) && w.start >= from && w.end <= to && w.end >= w.start && (j === 0 || w.start >= a[j-1].start))) return null;
  const at = hits[0][0].start - from;
  return at >= 0.65 && at <= to - from - 0.85 ? at : null;
}

/**
 * How long a planned drawing stays: a mechanism that steps through three stages stays while the voice still explains it, to the end of
 * the sentence, never past PLAN.most (no shot over 8 s, engine/src/proof-numbers.mjs; film 51495794150 had two of 8.4 s). Anything else keeps the plan's own seconds.
 * @param {any} m @param {number} from @param {{ text: string, start: number, end?: number }[]} words
 */
export function planSeconds(m, from, words) {
  const own = Number(m.seconds) || PLAN.seconds;
  if (m.graphic?.template !== "mechanism" || (m.graphic.data?.steps?.length ?? 0) < 3) return own;
  const close = words.filter((w) => /[.!?]["”']?$/.test(String(w.text)) && Number(w.end ?? w.start) > from + own && Number(w.end ?? w.start) <= from + PLAN.most).pop();
  return close ? Number(close.end ?? close.start) - from : own;
}

/** The graphic a planned moment draws: a schematic keeps to the band between the title and the step line. @param {any} m */
export function planGraphic(m) {
  const g = m.graphic;
  return g?.template === "mechanism" ? { ...g, data: { ...g.data, inset: true } } : g;
}

/** A card the film drew by itself from the words: a number on its picture, or the map of a place. @param {any} v */
export const ownCard = (v) => Boolean(v?.type === "card" && !v.visualPlan && v.shotType !== "title" && !v.chapterTitle && !v.coldOpen && !v.locked && !v.owner && (v.counter ? !v.graphic : Number.isFinite(v.map?.lat) || (v.kit && v.graphic?.template === "geomap")));

/** A shot nothing planned later may cover. @param {any} v */
const isDesigned = (v) => v.type === "black" || (v.type === "card" && v.shotType === "title") || v.chapterTitle || v.coldOpen || v.visualPlan || v.graphic || v.map || v.owner || v.locked;

/** The shortest a reconstruction is shown, the longest it waits for a card to leave, and how far before its words it may start, seconds. */
const BESIDE = Object.freeze({ least: 4.5, wait: 4, early: 3.5 });

/**
 * Room for a reconstruction whose line runs into a designed shot: after the card it is said over, up to the next one, a little early if it
 * must. Film 752 dropped three of its own shots for a title and a diagram that overlapped them by a second, and showed stock water there.
 * @param {any[]} out @param {number} at @param {number} [earliest] @returns {{ at: number, limit: number } | null}
 */
export function besideDesigned(out, at, earliest = 0) {
  const i = out.findIndex((v) => at >= v.start - 0.001 && at < v.end);
  if (i < 0) return null;
  let from = Math.max(at, earliest);
  if (isDesigned(out[i])) { if (out[i].end - at > BESIDE.wait) return null; from = out[i].end; }
  const next = out.find((v) => v.start >= from - 0.001 && isDesigned(v));
  const limit = next ? next.start : out[out.length - 1].end;
  const floor = Math.max(0, ...out.filter((v) => isDesigned(v) && v.end <= from + 0.001).map((v) => v.end));
  if (limit - from < BESIDE.least) from = Math.max(floor, earliest, at - BESIDE.early, limit - BESIDE.least);
  return limit - from >= BESIDE.least - 0.001 ? { at: from, limit } : null;
}

/**
 * @param {any[]} video not changed @param {any} plan { moments } @param {{ captions?: any[], fps?: number }} o
 * @returns {{ video: any[], placed: { quote: string, at: number, id: string }[], left: { quote: string, why: string }[] }}
 */
export function applyVisualPlan(video, plan, o = {}) {
  const fps = o.fps ?? 30;
  const words = (o.captions ?? []).flatMap((c) => c.words ?? []);
  let out = (video ?? []).map((v) => ({ ...v }));
  const placed = /** @type {{ quote: string, at: number, id: string }[]} */ ([]);
  const left = /** @type {{ quote: string, why: string }[]} */ ([]);
  /** @type {Record<string, number[]>} */
  const shown = {};
  // Cinema is a moving picture, not a mechanism card. Do not charge it to
  // the authored mechanism variety budget when the renderer calls this pass again.
  for (const v of out) if (v.graphic?.template && !cinemaIn(v)) (shown[v.graphic.template] ??= []).push(v.start);
  // The file's order is the author's priority: when the law has room for three of a kind, the first listed get it.
  const moments = (plan?.moments ?? []).map((/** @type {any} */ m) => ({ ...m, written: !Number.isFinite(m.at) || Boolean(cinemaIn(m)), at: Number.isFinite(m.at) ? m.at : spokenAt(words, m.quote) }));
  for (const m of moments) {
    const skip = (/** @type {string} */ why) => left.push({ quote: m.quote, why });
    if (m.at === null) { skip("not said"); continue; }
    // The first seconds belong to a real picture of the thing: no drawing opens a film, planned or not.
    // A reconstruction is a moving picture of the event itself: it may stand in the opening, and the one its place marks `opens` is the first shot.
    if (cinemaIn(m) ? m.at < 3 && !m.opens : inOpening({ start: m.at }, out)) { skip("the film's opening"); continue; }
    const template = String(m.graphic?.template ?? "");
    const phaseStart = cinemaIn(m)?.phaseStart;
    // Snap the lower bound before finding a shot: a cue just before the
    // frame boundary can belong to the next shot on the output clock.
    const earliest = Number.isFinite(phaseStart) ? Math.ceil(phaseStart * fps - 1e-7) / fps : 0;
    if (Number.isFinite(phaseStart)) m.at = Math.max(m.at,earliest);
    let first = out.findIndex((v) => m.at >= v.start - 0.001 && m.at < v.end);
    if (first < 0) { skip("no shot there"); continue; }
    // Two reconstructions told in one breath: the second starts when the first leaves, never dropped for a second they share.
    if (cinemaIn(m) && cinemaIn(out[first]) && m.at > out[first].start + 1 && out[first].end - m.at < 2.5 && out[first + 1]) { m.at = out[first].end; first += 1; }
    // A sliver before the word goes to the card, not to a flash of picture.
    // A guarded reconstruction cannot absorb a stock lead before its
    // spoken cue.
    const from = Math.max(earliest, m.at - out[first].start < PLAN.keep ? out[first].start : m.at);
    // Enforce the existing variety law on the actual placed start, including
    // absorbed lead slivers. Only inspect windows containing THIS proposal:
    // an old crowded window elsewhere cannot forbid all later explanations.
    const times = [...(shown[template] ?? []), from].sort((a,b)=>a-b);
    if (!cinemaIn(m) && times.some(a=>a<=from && from<a+LAW.templateWindow &&
        times.filter(t=>t>=a&&t<a+LAW.templateWindow).length>LAW.templateCount)) { skip("same drawing kind too often"); continue; }
    const clipSeconds = Number(cinemaIn(m)?.seconds);
    const seconds = cinemaIn(m) ? Math.min(planSeconds(m, from, words), MOTION_TARGETS.maxShotSeconds, Number.isFinite(clipSeconds) && clipSeconds > 0 ? clipSeconds : Infinity) : planSeconds(m, from, words);
    let to = Math.min(from + seconds, m.limit ?? Infinity);
    let last = first;
    while (last < out.length - 1 && out[last].end < to) last += 1;
    if (out[last].end - to < PLAN.keep) to = out[last].end;
    // A number card or a place map the film drew by itself gives its time to the drawing the script asked for, whole or not at all (a rest of
    // it would stand beside the drawing). What the film finds in the words itself (said-drawings.mjs, which gives `at`) has no such right: film 51534959760 lost seven planned drawings to such cards, five of them the same map again.
    const gives = m.written && [last, last + 1].find((i) => ownCard(out[i]) && out[i].end > to - 0.05 && out[i].end - from <= PLAN.most);
    if (gives) { last = gives; to = out[last].end; }
    to = Math.min(to, out[last].end, gives ? from + PLAN.most : from + Math.max(7, seconds));
    // A reconstruction never outstays its own length; what is left of the picture under it gets time to be seen, not a flash.
    if (cinemaIn(m)) {
      to = Math.min(to, from + seconds, m.limit ?? Infinity);
      // The cap may undo an earlier absorption of a number card or another shot.
      // Recompute the last actually covered source shot before replacing any frames.
      while (last > first && out[last].start >= to - 1e-7) last -= 1;
      const rest = out[last].end - to;
      if (rest > 0.01 && rest < PLAN.keep) {
        const shorter = out[last].end - PLAN.keep;
        // Preserve the minimum readable reconstruction when the source
        // cut and its spoken cue make a full 1.2s tail impossible. Never
        // extend beyond the cap merely to manufacture that tail.
        to = Math.min(to, Math.max(from + BESIDE.least, shorter));
        while (last > first && out[last].start >= to - 1e-7) last -= 1;
      }
    }
    // The narration has returned to an earlier event phase. Check the FINAL placed frame, including any overlap shift or absorption of a short tail.
    const phaseEnd = cinemaIn(m)?.phaseEnd;
    if (Number.isFinite(phaseStart) && Math.round(from * fps) / fps < phaseStart - 1e-7) { skip("before the spoken event cue"); continue; }
    if (Number.isFinite(phaseEnd) && Math.round(to * fps) / fps > phaseEnd) { skip("past the spoken phase reset"); continue; }
    const taken = out.slice(first, last + 1);
    if (to - from < PLAN.least) { skip("too short"); continue; }
    // The film's title card is never covered: run 51599706635 drew "eleven people" over it, and the title came at 191 s.
    if (taken.some((v) => !(m.written && ownCard(v) && v.start >= from - 0.05 && v.end <= to + 0.05) && isDesigned(v))) {
      const room = cinemaIn(m) && m.limit === undefined ? besideDesigned(out, m.at, earliest) : null;
      if (!room) { skip("another designed shot there"); continue; }
      Object.assign(m, room); moments.splice(moments.indexOf(m) + 1, 0, m); continue;
    }
    const before = from > out[first].start ? out[first] : out[first - 1];
    const after = to < out[last].end ? out[last] : out[last + 1];
    // A plain card of words beside it is no designed card: the card laws give it a picture later. St. Francis (run 51416961984) lost 21 of
    // its 28 planned drawings to such cards, and the fill then drew looser ones in their room.
    const designed = (/** @type {any} */ v) => v?.type === "card" && !cinemaIn(v) && !wordsOnly(v, true);
    // It may stand beside one designed card (film 51662354523 lost eight planned drawings here and showed a photo that could not show the line),
    // never beside its own kind, and never making a run of more than LAW.cardRun.
    const run = (/** @type {number} */ i, /** @type {number} */ step) => { let n = 0; while (designed(out[i + n * step])) n += 1; return n; };
    const left1 = from > out[first].start ? 0 : run(first - 1, -1), right1 = to < out[last].end ? 0 : run(last + 1, 1);
    if (!cinemaIn(m) && (left1 + 1 + right1 > LAW.cardRun || [before, after].some((v) => designed(v) && v.graphic?.template === template))) { skip("next to a card"); continue; }
    const frame = (/** @type {number} */ t) => Math.round(t * fps);
    const piece = (/** @type {any} */ v, /** @type {number} */ a, /** @type {number} */ b) => ({ ...v, start: a, end: b, frames: frame(b) - frame(a), ...(v.type === "clip" && !v.still ? { sourceIn: (Number(v.sourceIn) || 0) + (a - v.start) * (Number(v.speed) || 1) } : {}), punchIns: [], shakes: [] });
    // Opt-in only: old plans retain their existing clock. If the action is
    // not genuinely heard inside this slot, leave the original picture alone.
    const actionAt = m.actionQuote === undefined ? undefined : (template === "mechanism" || template === "gauges" && isQualitativeComparison(m.graphic?.data)) && !cinemaIn(m) ? authoredActionAt(words, m.actionQuote, from, to) : null;
    if (actionAt === null) { skip("action not uniquely heard in placed slot"); continue; }
    const graphic = planGraphic(m);
    const graphicData={...graphic.data};
    delete graphicData.actionEvidence;
    const placedGraphic = actionAt!==undefined ? {...graphic,data:{...graphicData,actionAt,
      actionEvidence:{timing:"heard",actionQuote:String(m.actionQuote),actionAt,slotSeconds:to-from}}}
      : Object.hasOwn(graphic.data??{},"actionEvidence") ? {...graphic,data:graphicData} : graphic;
    const id = `${out[first].id}-V${placed.length}`;
    const text = String(m.graphic.data?.title ?? m.graphic.data?.label ?? "");
    const card = { id, scene: out[first].scene, type: "card", shotType: template === "mechanism" ? "diagram" : template === "geomap" ? "map" : "chart",
      start: from, end: to, frames: frame(to) - frame(from), url: null, sourcePageUrl: null, licence: null, motion: "none", title: "", chip: "", text,
      said: m.quote, style: "plain", visualPlan: true, graphic: { ...placedGraphic, signature: `plan:${id}` }, filmTopic: out[first].filmTopic };
    const head = from > out[first].start ? [piece(out[first], out[first].start, from)] : [];
    const tail = to < out[last].end ? [{ ...piece(out[last], to, out[last].end), transition: undefined, ...(first === last && head.length ? { id: `${out[last].id}-after` } : {}) }] : [];
    // A rest shorter than half a frame is no shot: its empty file broke the clock of a whole part (Old River, 23 Dec).
    out.splice(first, last - first + 1, ...head.filter((v) => v.frames > 0), card, ...tail.filter((v) => v.frames > 0));
    if (!cinemaIn(m)) (shown[template] ??= []).push(from);
    placed.push({ quote: m.quote, at: from, id });
  }
  // If a guarded second reconstruction actually landed just after the
  // intentional cold open, preserve that cue and eliminate the short stock
  // flash between them by continuing the opening asset. Do not move the
  // second reconstruction earlier, or extend the opening past native length,
  // the motion ceiling, or its known chronology reset.
  for (let i = 0; i + 2 < out.length; i += 1) {
    const [opening, between, next] = out.slice(i, i + 3);
    const c = cinemaIn(opening), n = cinemaIn(next);
    const span = Math.round(next.start * fps) - Math.round(opening.start * fps);
    const native = Number(c?.seconds);
    if (!c || !n || opening.start !== 0 || opening.said !== "(the opening)" ||
        !Number.isFinite(n.phaseStart) || between.type !== "clip" || isDesigned(between) ||
        between.frames >= PLAN.keep * fps || between.frames <= 0 || between.transition ||
        !Number.isFinite(native) || span > Math.floor(Math.min(native, MOTION_TARGETS.maxShotSeconds) * fps + 1e-7) ||
        (Number.isFinite(c.phaseEnd) && Math.round(next.start * fps) / fps > c.phaseEnd)) continue;
    opening.end = next.start;
    opening.frames = span;
    out.splice(i + 1, 1);
  }
  keepSceneCuts(video ?? [], out);
  return { video: out, placed: placed.sort((a, b) => a.at - b.at), left };
}

/**
 * The transition the editor asked for into a scene goes to the first shot that scene has left, when a drawing took its first one or ran
 * over its start (Johnstown, run 51658502740: 19 of 54 transitions gone, most of them so), or when a weak first picture gave its seconds to
 * the shot before (engine/src/weak-joins.mjs; Teton 727: 16 of 60).
 * @param {any[]} was @param {any[]} out changed in place
 */
export function keepSceneCuts(was, out) {
  const seen = new Set();
  for (const v of was) {
    const scene = String(v.scene ?? "");
    if (!scene || seen.has(scene)) continue;
    seen.add(scene);
    const first = v.transition ? out.findIndex((x) => String(x.scene ?? "") === scene) : -1;
    // Two flashes never stand within 10 s of each other (engine/src/motion.mjs governTransitions).
    const close = v.transition === "flash" && first > 0 && out.some((x) => x.transition === "flash" && Math.abs(x.start - out[first].start) < 10);
    if (first > 0 && !close && !out[first].transition && out[first].type !== "black") out[first].transition = v.transition;
  }
}

/** Drawings that still change until they leave the screen (measured frame by frame, the whole frame's own drift taken off: a mechanism paces its
 * steps over its length, the others push or trace to the end). A chart, a gauge or a scale settles in 2 to 3 s and is never held longer. */
const MOVES_TO_THE_END = new Set(["mechanism", "callout", "timeline", "quote", "document", "geomap"]);

/**
 * A drawing stays to the end of its sentence instead of giving way to a photo half-way through it: the same drawing, one longer showing, at most
 * PLAN.most. Only plain pictures give their time, and a rest under PLAN.keep is never left. The opening is not touched.
 * @param {any[]} video not changed @param {{ captions?: any[], fps?: number }} o
 * @returns {{ video: any[], held: { id: string, by: number }[] }}
 */
export function stayToSentenceEnd(video, o = {}) {
  const fps = o.fps ?? 30;
  const frame = (/** @type {number} */ t) => Math.round(t * fps);
  /** @type {{ start: number, end: number }[]} */
  const sentences = [];
  let open = null;
  for (const w of (o.captions ?? []).flatMap((c) => c.words ?? [])) {
    open ??= Number(w.start);
    if (/[.!?]["”']?$/.test(String(w.text))) { sentences.push({ start: open, end: Number(w.end ?? w.start) }); open = null; }
  }
  const out = (video ?? []).map((v) => ({ ...v }));
  const held = /** @type {{ id: string, by: number }[]} */ ([]);
  const plain = (/** @type {any} */ v) => Boolean(v && v.type === "clip" && v.url && !v.graphic && !v.map && !v.chapterTitle && !v.coldOpen && !v.locked && !v.owner);
  const card = (/** @type {any} */ x) => x?.type === "card" && Boolean(x.graphic);
  for (let i = 0; i < out.length; i += 1) {
    const v = out[i];
    // The first HOOK_SECONDS are the opening's own.
    if (Number(v.start) < HOOK_SECONDS) continue;
    // An explicitly heard action has an authored final slot. Holding this
    // card into a new sentence alters its action clock and can depict failure
    // during unrelated narration; leave the slot intact.
    if (v.graphic?.data?.actionEvidence?.timing==="heard" || cinemaIn(v)) continue;
    if (v.type !== "card" || v.coldOpen || v.chapterTitle || v.locked || !MOVES_TO_THE_END.has(v.graphic?.template) || inOpening(v, out)) continue;
    const s = sentences.find((x) => x.start < v.end && x.end > v.end);
    // The drawing's own sentence: it has been on it for 2 s, or for the whole sentence so far.
    if (!s || (v.end - Math.max(v.start, s.start) < 2 && s.start < v.start - 0.3)) continue;
    let to = Math.min(s.end, v.start + PLAN.most);
    let j = i + 1;
    while (plain(out[j]) && out[j].end <= to + 0.001) j += 1;
    const next = out[j];
    if (!plain(next) || next.start >= to) to = Math.min(to, out[j - 1].end);
    else if (next.end - to < PLAN.keep) to = next.end - v.start <= PLAN.most ? next.end : next.end - PLAN.keep;
    // The last photo before another card stays, if without it more than LAW.cardRun cards would stand together. `m` is the first shot `to` leaves.
    let m = i + 1;
    while (out[m] && out[m].end <= to + 0.001) m += 1;
    if (m > i + 1 && card(out[m])) {
      let n = 1;
      // A sliver under 0.2 s is no picture: a later step gives its time away (film 725 had 3 frames between two cards here).
      const sliver = (/** @type {any} */ x) => Boolean(x) && x.type !== "card" && x.end - x.start < 0.2;
      for (let k = i - 1; card(out[k]) || sliver(out[k]); k -= 1) n += card(out[k]) ? 1 : 0;
      for (let k = m; card(out[k]) || sliver(out[k]); k += 1) n += card(out[k]) ? 1 : 0;
      if (n > LAW.cardRun) to = Math.min(to, out[m - 1].end - PLAN.keep);
    }
    if (to - v.end < 0.5) continue;
    const gone = out.slice(i + 1).findIndex((w) => w.end > to + 0.001);
    const taken = gone < 0 ? out.length - i - 1 : gone;
    const rest = out[i + 1 + taken];
    const by = to - v.end;
    if (rest && rest.start < to - 0.001) {
      out[i + 1 + taken] = { ...rest, start: to, frames: frame(rest.end) - frame(to), transition: undefined, punchIns: [], shakes: [], ...(!rest.still ? { sourceIn: (Number(rest.sourceIn) || 0) + (to - rest.start) * (Number(rest.speed) || 1) } : {}) };
    }
    out.splice(i + 1, taken);
    Object.assign(v, { end: to, frames: frame(to) - frame(v.start) });
    held.push({ id: String(v.id), by });
  }
  keepSceneCuts(video ?? [], out);
  return { video: out, held };
}
