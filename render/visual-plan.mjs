import {fitStudies} from "./graphics/study-fit.mjs";
import { renderedDesign } from "./shot-fates.mjs";
import { supportPaths } from "./graphics/support-path.mjs";
// Explanations planned with the script, not guessed from it: <script>.visuals.json names a quoted line, the drawing and
// its data (docs/voices/v5/). The drawing starts on the line's first spoken word and holds long enough to read; the picture
// keeps what comes before and after. It meets the film's own limits (film-laws.mjs), and a film without the file is unchanged.
import { spokenSections } from "./graphics/spoken-sections.mjs";
import { learnedMotion } from "./graphics/motion-learning.mjs";
import { inDigits } from "../engine/src/spoken-digits.mjs";
import { wordsOnly } from "./card-laws.mjs";
import { LAW } from "./film-laws.mjs";
import { processEvents } from "./graphics/machines.mjs";
import { inOpening, operationCues, voiceScenes } from "./graphics/voice-scenes.mjs";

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

/**
 * A file of the owner's own library, by its licence text. The share-alike credit line also says "owner's 28 Dec decision", so every
 * share-alike photograph was taken for his own file and kept from any drawing.
 * @param {any} v
 */
export const ownersFile = (v) => /owner/i.test(String(v?.licence?.name ?? v?.licence ?? "").replace(/\(owner's [^)]*decision\)/gi, ""));
/** A card the film drew by itself from the words: a number on its picture, or the map of a place. @param {any} v */
export const ownCard = (v) => Boolean(v?.type === "card" && !v.visualPlan && v.shotType !== "title" && !v.chapterTitle && !v.coldOpen && !v.locked && !v.owner && (v.counter ? !v.graphic : Number.isFinite(v.map?.lat) || (v.kit && v.graphic?.template === "geomap")));

/** A shot nothing planned later may cover. @param {any} v */
const isDesigned = (v) => v.type === "black" || (v.type === "card" && v.shotType === "title") || v.chapterTitle || v.coldOpen || v.visualPlan || v.graphic || v.map || v.owner || v.locked;

/** The shortest a reconstruction is shown, the longest it waits for a card to leave, and how far before its words it may start, seconds. */
const BESIDE = Object.freeze({ least: 4.5, wait: 4, early: 3.5 });

/**
 * Room for a reconstruction whose line runs into a designed shot: after the card it is said over, up to the next one, a little early if it
 * must. Film 752 dropped three of its own shots for a title and a diagram that overlapped them by a second, and showed stock water there.
 * @param {any[]} out @param {number} at @returns {{ at: number, limit: number } | null}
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
 * @param {any[]} video not changed @param {any} plan { moments } @param {{ captions?: any[], fps?: number, requests?: any[], source?: string }} o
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
  for (const v of out) if (v.graphic?.template) (shown[v.graphic.template] ??= []).push(v.start);
  // The file's order is the author's priority: when the law has room for three of a kind, the first listed get it.
  const moments = (plan?.moments ?? []).map((/** @type {any} */ m, index) => ({ ...m, index, written: !Number.isFinite(m.at) || Boolean(cinemaIn(m)), at: Number.isFinite(m.at) ? m.at : spokenAt(words, m.quote) }));
  for (const m of moments) {
    const rule = o.source === "written" && ["narration rule","picture-gap"].includes(m.source);
    const request = { source: rule ? m.source : o.source, ...(rule && m.sc ? {sc:m.sc} : {}), index: m.index, template: m.graphic?.template, seconds: Number(m.seconds) || PLAN.seconds, at: m.at };
    const skip = (/** @type {string} */ why) => {
      left.push({ quote: m.quote, why });
      o.requests?.push({ ...request, why, data: m.graphic?.data });
    };
    if (m.at === null) { skip("not said"); continue; }
    // The first seconds belong to a real picture of the thing: no drawing opens a film, planned or not.
    // A reconstruction is a moving picture of the event itself: it may stand in the opening, and the one its place marks `opens` is the first shot.
    if (cinemaIn(m) ? m.at < 3 && !m.opens : inOpening({ start: m.at }, out)) { skip("the film's opening"); continue; }
    const template = String(m.graphic?.template ?? "");
    const times = [...(shown[template] ?? []), m.at].sort((a, b) => a - b);
    if (!cinemaIn(m) && times.some((from) => times.filter((t) => t >= from && t < from + LAW.templateWindow).length > LAW.templateCount)) { skip("same drawing kind too often"); continue; }
    const phaseStart = cinemaIn(m)?.phaseStart;
    const earliest = Number.isFinite(phaseStart) ? Math.ceil(phaseStart * fps - 1e-7) / fps : 0;
    if (Number.isFinite(phaseStart)) m.at = Math.max(m.at, earliest);
    let first = out.findIndex((v) => m.at >= v.start - 0.001 && m.at < v.end);
    if (first < 0) { skip("no shot there"); continue; }
    // Let the original document play through. A later clause of the same
    // request may still fit. Retain the original seconds for loss accounting.
    if(rule && m.graphic.data?.kind==="sample" && m.continuation){
      const {review,model,end}=m.continuation;
      const doc=out.find(v=>v.start>=m.at && v.end<=review+.35 && (v.docMoment||v.highlight));
      if(doc && end-doc.end>=3.2 && model>doc.end && model<end-.4){
        const next=out.findIndex(v=>Math.abs(v.start-doc.end)<.002);
        if(next>first && out[next].end-doc.end>=3.2 && out[next].end-doc.end<=8){
          first=next;
          m.at=out[next].start;
          m.seconds=Math.min(end,out[next].end)-m.at;
          m.graphic={...m.graphic,data:{...m.graphic.data,kind:"reviewModel",label:"drawings and records",detail:"computer models",
            cue:Math.max(0,review-m.at),reveal:model-m.at}};
        }
      }
    }
    // Do not cover a chapter title. A section may enter at the cut
    // only if its first physical action has not happened yet.
    if(rule && template==="sectionStudy" && out[first].shotType==="title" && out[first+1]){
      const delay=out[first].end-m.at;
      if(delay>0 && delay<=m.graphic.data.times[0]){
        m.at=out[first].end;
        m.graphic={...m.graphic,data:{...m.graphic.data,times:m.graphic.data.times.map(t=>t-delay)}};
        first++;
      }
    }
    // Two reconstructions told in one breath: the second starts when the first leaves, never dropped for a second they share.
    if (cinemaIn(m) && cinemaIn(out[first]) && m.at > out[first].start + 1 && out[first].end - m.at < 2.5 && out[first + 1]) { m.at = out[first].end; first += 1; }
    // A sliver before the word goes to the card, not to a flash of picture.
    const from = Math.max(earliest, m.at - out[first].start < PLAN.keep ? out[first].start : m.at);
    const seconds = rule ? Number(m.seconds) || PLAN.seconds : planSeconds(m, from, words);
    let to = Math.min(from + seconds, m.limit ?? Infinity);
    let last = first;
    while (last < out.length - 1 && out[last].end < to) last += 1;
    if (out[last].end - to < PLAN.keep) to = out[last].end;
    // A number card or a place map the film drew by itself gives its time to the drawing the script asked for, whole or not at all (a rest of
    // it would stand beside the drawing). What the film finds in the words itself (said-drawings.mjs, which gives `at`) has no such right: film 51534959760 lost seven planned drawings to such cards, five of them the same map again.
    const gives = m.written && [last, last + 1].find((i) => ownCard(out[i]) && out[i].end > to - 0.05 && out[i].end - from <= PLAN.most);
    if (gives) { last = gives; to = out[last].end; }
    to = Math.min(to, out[last].end, gives ? from + PLAN.most : from + Math.max(7, seconds));
    // A duration cap can undo the snap above, leaving a flash of footage.
    // Shorten inside the last clip if the complete clip would exceed the cap.
    if(rule && out[last].end>to && out[last].end-to<PLAN.keep){
      to=out[last].end-from<=PLAN.most ? out[last].end : out[last].end-PLAN.keep;
    }
    // A reconstruction never outstays its own length; what is left of the picture under it gets time to be seen, not a flash.
    if (cinemaIn(m)) {
      to = Math.min(to, from + seconds);
      const rest = out[last].end - to;
      if (rest > 0.01 && rest < PLAN.keep) to = Math.max(from + BESIDE.least, out[last].end - PLAN.keep);
    }
    const phaseEnd = cinemaIn(m)?.phaseEnd;
    if (Number.isFinite(phaseStart) && Math.round(from * fps) / fps < phaseStart - 1e-7) { skip("before the spoken event cue"); continue; }
    if (Number.isFinite(phaseEnd) && Math.round(to * fps) / fps > phaseEnd) { skip("past the spoken phase reset"); continue; }
    // Stop an explanation before an already-designed ending (e.g. a
    // spoken duration). Keep the full reveal and minimum reading time.
    if(rule && m.graphic.data?.study){
      const edge=out.findIndex((v,i)=>i>first && i<=last && (isDesigned(v)||v.counter||v.chart||v.docMoment||v.highlight));
      if(edge>first && out[edge].start-from>=PLAN.least && out[edge].start>=m.at+m.graphic.data.reveal+.6){
        to=out[edge].start;
        last=edge-1;
      }
    }
    const taken = out.slice(first, last + 1);
    if (rule && taken.some(v=>v.moment || v.chart || v.counter || v.split?.length || v.illustration || v.evidence || v.manual || v.docMoment || v.highlight || v.comment || v.sequence || v.shotType==="quote" && /["“”]/.test(v.text??""))) { skip("protected picture or quotation"); continue; }
    if (to - from < (m.graphic.data?.kind==="reviewModel"?3.2:PLAN.least)) { skip("too short"); continue; }
    // The film's title card is never covered: run 51599706635 drew "eleven people" over it, and the title came at 191 s.
    if (taken.some((v) => !(m.written && ownCard(v) && v.start >= from - 0.05 && v.end <= to + 0.05) && isDesigned(v))) {
      // A script's own drawing waits for the card too, instead of being dropped (Old River @4-8 lost drawings here).
      const room = (cinemaIn(m) || m.written) && m.limit === undefined ? besideDesigned(out, m.at, earliest) : null;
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
    const id = `${out[first].id}-V${placed.length}`;
    const text = String(m.graphic.data?.title ?? m.graphic.data?.label ?? "");
    if (rule && m.graphic.data?.study) {
      const data=m.graphic.data, lead=m.at-from;
      if(data.reveal+lead>to-from-.4 || lead<-.001 || to-from>8){
        skip("study clipped at its reveal"); continue;
      }
      m.graphic={...m.graphic,data:{...data,span:to-from,cue:data.cue+lead,reveal:data.reveal+lead}};
    }
    if (rule && template==="trend") {
      const lead=m.at-from;
      m.graphic={...m.graphic,data:{...m.graphic.data,cue:lead,actionAt:m.graphic.data.actionAt+lead}};
    }
    if (rule && template==="sectionStudy") {
      const data=m.graphic.data, lead=m.at-from;
      if (data.times.at(-1)+lead>to-from-.4) { skip("section ends before action"); continue; }
      m.graphic={...m.graphic,data:{...data,span:to-from,cue:lead,times:data.times.map(t=>t+lead)}};
    }
    const card = { id, scene: out[first].scene, type: "card", shotType: template === "mechanism" ? "diagram" : template === "geomap" ? "map" : "chart",
      start: from, end: to, frames: frame(to) - frame(from), url: null, sourcePageUrl: null, licence: null, motion: "none", title: "", chip: "", text,
      said: m.quote, style: "plain", visualPlan: true, graphic: { ...planGraphic(m), signature: `plan:${id}` }, filmTopic: out[first].filmTopic };
    const head = from > out[first].start ? [piece(out[first], out[first].start, from)] : [];
    const tail = to < out[last].end ? [{ ...piece(out[last], to, out[last].end), transition: undefined, ...(first === last && head.length ? { id: `${out[last].id}-after` } : {}) }] : [];
    // A rest shorter than half a frame is no shot: its empty file broke the clock of a whole part (Old River, 23 Dec).
    out.splice(first, last - first + 1, ...head.filter((v) => v.frames > 0), card, ...tail.filter((v) => v.frames > 0));
    if (!cinemaIn(m)) (shown[template] ??= []).push(from);
    o.requests?.push({ ...request, id, ...(card.graphic.data?.kind==="reviewModel"?{at:from,why:"source document retained"}:{}), data: structuredClone(card.graphic.data) });
    placed.push({ quote: m.quote, at: from, id });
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
const MOVES_TO_THE_END = new Set(["placeview", "mechanism", "callout", "timeline", "quote", "document", "geomap"]);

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

// Carry the request through canonical planning, part renders and join. A plan alone
// never proves delivery. The index distinguishes two requests for the same words.
export function drawingReceipt(v,counterParts=undefined,fps=30) {
  const g = renderedDesign(v,typeof counterParts==="function"?counterParts:undefined);
  // The overlay renderer delays late starts and trims source frames on
  // continuations. Neither interval counts toward visible drawing time.
  const delay = v.type==="clip" && Number.isFinite(g?.at) ? Math.max(0,g.at-v.start) : 0;
  const offset = v.type==="clip" && Number.isSafeInteger(g?.sourceFrame) ? Math.max(0,g.sourceFrame)/fps : 0;
  return { id: v.id, template: g?.template ?? null, data: g?.data,
    ...(delay ? {delay} : {}),
    seconds: g ? Math.max(0,Math.min(v.end-v.start-delay,(g.seconds??Infinity)-offset)) : 0 };
}

export function drawingFates(requests, video, receipts) {
  const shots = new Map(video.map(v => [v.id, v]));
  const rendered = new Map(receipts.map(r => [r.id, r]));
  return requests.map(({ data, ...row }) => {
    if (row.id==null) return { ...row, fate: "refused" };
    const v = shots.get(row.id), r = rendered.get(row.id);
    const changed = why => ({ ...row, fate: "replaced", why });
    if (!v) {
      const into=video.find(x=>x.start<=row.at+.001 && x.end>=row.at+row.seconds-.001);
      return into ? {...row,fate:"merged",into:into.id,why:"joined into another shot"} : changed("shot removed during edit");
    }
    if(v.type==="black") return {...row,fate:"black",why:"black segment"};
    if(v.type==="card" && !v.graphic && !v.map && !v.chart && !v.counter) return {...row,fate:"text-only",why:"plain card"};
    if (!r) return { ...row, fate: "unverified", why: "no render receipt" };
    if (r.template !== row.template) {
      const decision = v.drawingChange;
      if (decision?.original === row.template && decision?.reason &&
          (r.why === "no designed render" || r.template === "onPicture" || r.template === "mechanism")) {
        return { ...changed(decision.reason), replacement: r.template ?? "picture" };
      }
      return changed(r.why ?? r.template ?? "plain picture or fallback");
    }
    if (JSON.stringify(data) !== JSON.stringify(r.data)) return changed("drawing data changed");
    if (!Number.isFinite(r.seconds) || r.seconds<=0 || r.seconds>v.end-v.start+.001)
      return { ...row, fate:"unverified", why:"invalid drawing duration" };
    return { ...row, fate: r.seconds + .001 < row.seconds ? "trimmed" : "drawn", actual: r.seconds };
  });
}

// After picture repair, keep the original clock or counted units on the actual
// footage. Never lift a slide, a bare numeral or a repeated figure back in.
const reservedImage = v => v.illustration || v.style === "paper" || v.frame === "print" ||
  /^(title|quote|document|stat|timeline|datestamp|map|chart|photo-designed|mechanism)$/.test(v.shotType);
const OVERLAY = new Set(["clockface", "span", "people", "share", "calpage", "cube", "toscale"]);
export function fitSpokenDrawings(video, requests, never = [], captions = []) {
  const words = captions.flatMap(c => c.words ?? []);
  const duration = v => v.end - v.start;
  const total = video.reduce((n,v) => n + duration(v), 0);
  let room = total * .45 - video.reduce((n,v) =>
    n + (v.graphic || v.map || v.chart || v.counter || v.moment || v.type === "card" ? duration(v) : 0), 0);
  const fitted = [];
  for (const row of requests) {
    if (["automatic","initial","map","number","chart","sequence","overlay","repair"].includes(row.source) || !OVERLAY.has(row.template) || never.includes(row.template) || !row.data) continue;
    const restore = Boolean(row.id);
    // A rejected spoken quantity can still have an aligned number layer.
    // Replace that layer only if its number and unit match the spoken value.
    if (!restore && (row.source !== "spoken" || !["next to a card","another designed shot there"].includes(row.why))) continue;
    const i = video.findIndex(v => restore ? v.id === row.id : row.at >= v.start && row.at < v.end);
    const v = video[i];
    if (!v || v.type !== "clip" || !v.url || v.start < HOOK_SECONDS || ownersFile(v) || v.owner || v.locked || v.coldOpen || v.chapterTitle ||
        v.split?.length || v.graphic || v.highlight || v.map || v.counter || v.chart || v.dateStamp ||
        reservedImage(v) || inOpening(v, video) ||
        duration(v) < PLAN.least || duration(v) > PLAN.most || duration(v) > room) continue;
    let data = row.data;
    if (row.template === "people" && words.length) {
      const spoken = inDigits(words.filter(w=>w.start>=v.start-.5 && w.start<v.end).map(w=>w.text).join(" "));
      const head = /^(people|men|women|workers|crew|passengers|survivors|children)\b/i.exec(data.text)?.[1];
      if (!Number.isInteger(data.value)) continue;
      const count = new RegExp("\\b"+data.value+"[ -](people|men|man|women|workers|crew|passengers|survivors|children)\\b","i").exec(spoken);
      if (!count || /\b(?:not|over|under|about|nearly|than|least|around|approximately|almost|roughly)$/i.test(spoken.slice(0,count.index).trim())) continue;
      // Do not bring an outcome from later in the story onto this image.
      const group = count[1].toLowerCase();
      data = {...data,text:head?.toLowerCase()===group ? head : group==="man" ? "men" : group};
    }
    if (row.template === "span" && words.length) {
      const unit = String(data.text).match(/^(minutes?|hours?|days?|weeks?|months?|years?)\b/i)?.[0];
      if (!unit || !Number.isInteger(data.value)) continue;
      const context = inDigits(words.filter(w=>w.start>=v.start-1 && w.start<v.end+.3).map(w=>w.text).join(" "));
      const hit = new RegExp("\\b"+data.value+" "+unit+"\\b","i").exec(context);
      if (!hit) continue;
      const lead = context.slice(0,hit.index).trim();
      if (/\b(not|never|least|than|over|under|nearly|almost|to|or|between|maximum|minimum)$/i.test(lead) ||
          /^\s+(past|to|old|ago|per|a day|an hour)\b/i.test(context.slice(hit.index+hit[0].length))) continue;
      if (/\b(about|around|roughly|approximately)$/i.test(lead)) data = {...data, approx:true};
    }
    if (restore) {
      if (v.moment?.template !== "onPicture" || v.moment.kind !== "number" || !v.visualPlan) continue;
    } else if (row.why === "another designed shot there") {
      const n = v.moment?.data;
      if (row.template !== "cube" || v.moment?.template !== "onPicture" || v.moment.kind !== "number" ||
          !v.still || row.at - v.start > 2 || v.end - row.at < 2 || !(typeof n?.note==="string" && (n.note.toLowerCase().startsWith(data.unit + " ") || n.note === data.unit))) continue;
      const val = /^([\d,.]+)( million| billion)?$/.exec(String(n.number));
      if (!val || Number(val[1].replaceAll(",","")) * (val[2] === " million" ? 1e6 : val[2] ? 1e9 : 1) !== data.value) continue;
    } else if (v.moment || v.visualPlan || !(v.held || v.still) || row.at - v.start > .5) continue;
    if ([video[i-1], video[i+1]].some(x => x && (x.moment?.template ?? x.graphic?.template) === row.template)) continue;
    const times = video.filter(x => (x.moment?.template ?? x.graphic?.template) === row.template).map(x => x.start);
    times.push(v.start);
    if (times.some(a => a <= v.start && v.start < a + LAW.templateWindow &&
        times.filter(b => b >= a && b < a + LAW.templateWindow).length > LAW.templateCount)) continue;
    const graphic = { template: row.template, data };
    row.data = data;
    v.moment = { ...graphic, id: "ON-" + v.id, at: v.start, seconds: duration(v), kind: "number" };
    v.graphic = graphic;
    row.id = v.id;
    row.delivery = "overlay";
    if (!restore && row.why !== "another designed shot there") room -= duration(v);
    delete row.why;
    fitted.push(v.id);
  }
  return fitted;
}

// Identification is intentionally separate from simulating a failure. Never
// infer a movement, a load, a leak path or a test result from a component name.
// The second capture is a spoken landmark. Keep the two labels on their
// own word clocks. These are relationships, never simulations of failure.
const SUPPORT_CUES = [
  ["stackedWalkways", /\b(fourth[- ]floor walkway) (?:hung|hangs|was|is) directly above the (second[- ]floor walkway)\b/i],
  ["throughBeam", /\b((?:hanger )?rods?) pass(?:es)? through (?:the |a )?(?:steel )?(cross[- ]?beams?)\b/i],
  ["bearingSeat", /\b(beam),? (?:a |the )?nut and (?:a |the )?(washer) (?:hold|held|support)(?:s)? (?:the beam|it)(?: up)? on (?:the |a )?(?:threaded )?rod\b/i],
  ["deckStringers", /\b((?:concrete )?deck) (?:laid|rested|rests|sits) on (?:the )?(?:steel )?(stringers)\b/i],
  ["stringerSeat", /\b(stringers) (?:rested|rest|sat|sit) on (?:the )?(box beams)\b/i],
  ["washerReaction", /\b(nut and (?:the |a )?washer) on the rod (pushed up) under the bottom of the (?:box|beam)\b/i],
  ["connectionDemand", /\b(load) on the (?:fourth[- ]floor )?beam[- ]to[- ]rod connections? ((?:roughly|nearly|approximately|almost|about) doubled)\b/i]
];

const PART_CUES = [
  ...SUPPORT_CUES,
  ["independentHangers", /\bhangers (?:were|are) (?:separate|independent) (?:from|of) the other (?:two )?walkways\b/i],
  ["centralizer", /\b(?:casing centralizers?|centralizers?)\b/i],
  ["controlPods", /\b(?:two|both) control pods\b/i],
  ["foamMix", /\b(?:nitrogen |foamed |foam )(?:foam )?cement\b/i],
  ["separator", /\bmud[ -]gas separator\b/i],
  ["propeller", /\b(?:bow thrusters?|marine propellers?)\b/i],
  ["battery", /\b(?:a battery|backup battery|battery terminals)\b/i],
  ["generator", /\b(?:standby |electric |diesel |emergency )generator\b/i],
  ["cylinder", /\b(?:pressure between the inside and outside|internal and external pressure)\b/i],
  ["pumpHead", /\bcentrifugal pump\b/i],
  ["cableCore", /\b(?:electrical|copper|power) cables?\b/i],
  ["shear", /\b(?:blind )?shear rams?\b/i],
  ["annulus", /\b(?:annulus|gap around the casing|outside of the casing)\b/i],
  ["cementSheath", /\b(?:cement sheath|cement around the casing|cement fills evenly around it)\b/i],
  ["riser", /\b(?:drilling riser|marine riser|called the riser)\b/i],
  ["seal", /\b(?:rubber seals? around the pipe|annular preventer)\b/i],
  ["drillPipe", /\bdrill pipe\b/i],
  ["casing", /\b(?:steel casing|final casing|casing design|the casing|called casing)\b/i],
  ["preventer", /\bblowout preventers?\b/i],
  ["offshore", /\b(?:floating drilling rig|floating oil rig|offshore drilling rig)\b/i],
  ["valve", /\b(?:gate valve|shutoff valve|shut-off valve)\b/i],
  ["gear", /\b(?:spur gear|gear teeth|pinion gear)\b/i],
  ["beamSection", /\b(?:steel )?i[- ]beam\b/i]
];

export function fitPartViews(video, captions, requests, plan = {}) {
  const words = (captions ?? []).flatMap(c => c.words ?? []);
  if (!words.length) return [];
  const len = v => v.end - v.start;
  let room = video.reduce((n,v) => n + len(v) * .45 -
    (v.graphic || v.map || v.chart || v.counter || v.moment || v.type === "card" ? len(v) : 0), 0);
  const added = [];
  // pictureAudit identifies a scene without its own picture. Only use this
  // extra room for a literal word-timed explanation, on fully covered stills.
  const gaps=(Array.isArray(plan?.gaps)?plan.gaps:[]).filter(g=>Number.isFinite(g?.start) && Number.isFinite(g.end) && g.end>g.start).sort((a,b)=>a.start-b.start);
  const tolerance=1/30+.001;
  // Repair can move cuts across consecutive picture-less scenes. A hole
  // in this union means real picture time and must not be bridged.
  const gapFor=v=>{
    let first, through=v.start;
    for(const g of gaps){
      if(g.start>through+tolerance) break;
      if(g.end<=through) continue;
      first??=g;
      through=g.end;
      if(through>=v.end-tolerance) return first;
    }
    return null;
  };
  const gapStill=v=>v.still && !v.manual && !v.evidence && !v.sequence &&
    !v.animationPlanned && !v.kinetic && !v.said && gapFor(v);
  const eligible = (v,allowGap=false) => v.type==="clip" && v.id && v.url && v.start>=HOOK_SECONDS && !inOpening(v,video) &&
    (allowGap && gapStill(v) || v.still && (v.held || v.eyes?.fits===false) || /^https:\/\/cdn\.pixabay\.com\/video\//i.test(v.url)) &&
    !v.owner && !v.locked && !v.visualPlan && !v.coldOpen && !reservedImage(v) && !v.moment && !v.graphic &&
    !v.map && !v.chart && !v.counter && !v.kit && !v.highlight && !v.split?.length && !v.title && !v.chip &&
    !v.dateStamp && !v.chapterTitle && !v.comment && !v.docMoment && !v.elsewhere && !ownersFile(v);
  const attachPart = part => {
    const v=video[part.index];
    v.graphic={template:part.template,data:part.data};
    v.moment={...v.graphic,id:"ON-"+v.id,kind:"diagram",at:part.at,seconds:part.seconds};
    const gap=gapFor(v);
    requests.push({source:"part",...part,...(gap?{sc:gap.sc}:{})});
    room-=part.seconds;
    added.push(v.id);
  };
  const forStudy=v=>eligible(v,true);
  for (const part of supportPaths(video,words,plan,room,forStudy)) attachPart(part);
  // The final still can differ from the one available to directScenes.
  // Use the same complete-sentence selector, never guess action from a noun.
  const aliases={pipeBuckling:"pipe-offset",slurryReturn:"cement-placement",fluidContrast:"fluid-change"};
  const operations=operationCues(captions).filter(o=>{
    const kind=aliases[o.template];
    if(!kind)return true;
    return !plan?.never?.includes?.(kind) && !plan?.never?.includes?.("mechanism") &&
      !video.some(v=>v.graphic?.data?.simulation===kind && Math.abs(v.start-o.at)<100) &&
      video.filter(v=>v.graphic?.data?.simulation===kind).length<(plan?.most?.[kind]??Infinity);
  });
  const processes=voiceScenes(captions).filter(e=>!e.estimated && processEvents.some(([kind])=>kind===e.kind));
  const well = /\b(?:drill pipe|oil well|blowout preventer|drilling mud)\b/i.test(words.map(w=>w.text).join(" "));
  // Seat and force explanations take precedence over a neighbouring part
  // name. Resolve the full set before checking adjacency in either direction.
  const priority = (v) => {
    if (!v.held || !v.still) return 1;
    const text = words.filter(w=>w.start>=v.start && w.start<v.end).map(w=>w.text).join(" ");
    return SUPPORT_CUES.some(([kind,re])=>["bearingSeat","washerReaction"].includes(kind) && re.test(text)) ? 0 : 1;
  };
  const order = video.map((v,index)=>({v,index,rank:priority(v)})).sort((a,b)=>a.rank-b.rank);
  for (const {index,v} of order) {
    const authored = v.visualPlan && requests.some(r=>r.id===v.id && ["gauges","links","timeline","barriers"].includes(r.template));
    if (room < 3 || v.start < HOOK_SECONDS || len(v) < 3 || len(v) > PLAN.most || len(v) > room ||
        v.type !== "clip" || !v.url || !(v.still || authored && v.held) || v.moment || v.graphic || v.map || v.counter ||
        v.chart || v.kit || v.split?.length || v.highlight || v.locked || v.owner || v.coldOpen ||
        v.title || v.chip || v.dateStamp || v.chapterTitle || v.comment || v.docMoment || v.elsewhere ||
        reservedImage(v) || inOpening(v, video) || ownersFile(v)) continue;
    const line = words.filter(w=>w.start>=v.start && w.start<v.end);
    const s = line.map(w=>String(w.text).trim()).join(" ");
    const lead = words.filter(w => w.start >= v.start - 2 && w.start < v.start).map(w => w.text).join(" ").split(/[.!?;]/).pop();
    const op=v.still && !v.animationPlanned && operations.find(o=>o.at>=v.start && o.at<=v.end-.9 &&
      o.at-v.start<=3.5 && !plan?.never?.includes?.(o.template));
    if (!op && /\b(?:no|not|never|without|if|might|could|would|hypothetical|unlike|suppose|imagine)\b|n['’]t\b|\?/i.test(lead + " " + s)) continue;
    if (!s || /\b(?:suppose|imagine|unlike|mistaken for|toy|model of|imaginary)\b/i.test(s)) continue;
    // A beat split may put the actual comparison at the very start of a
    // second hold. Only borrow context from the same continuous still,
    // never the verb or its timing. Do not move either cut.
    const prev = video[index-1];
    const continuation = v.contiguous && v.held && v.still && prev?.held && prev.still &&
      prev.url===v.url && prev.scene===v.scene && v.id===prev.id+".2" &&
      Math.abs(prev.end-v.start)<.001 && !prev.graphic && !prev.moment && !prev.owner && !prev.locked &&
      !prev.coldOpen && !reservedImage(prev) && /^doubled\b/i.test(s);
    const prior = continuation ? words.filter(w=>w.start>=prev.start && w.start<v.start)
      .map(w=>w.text).join(" ").split(/[.!?;]/).pop().trim() : "";
    // The learned fallback cannot displace a scripted drawing, a unique
    // photograph or a more specific component view. It shares all limits.
    const previousClause=words.filter(w=>w.start>=v.start-8 && w.start<v.start)
      .map(w=>w.text).join(" ").split(/[.!?;]/).pop();
    const endWord=String(line.at(-1)?.text ?? "");
    const following=/[.!?;]$/.test(endWord) ? "" : words.filter(w=>w.start>=v.end && w.start<v.end+3)
      .map(w=>w.text).join(" ").split(/[.!?;]/)[0];
    const trend = !/\b(?:apart|back|instead|then|but|and|again|only|except|if|unless|or|before|until|through|into|towards?|across)\b/i.test(following) &&
      v.held && v.still && !v.visualPlan && !v.contiguous &&
      !video[index-1]?.moment && !video[index+1]?.moment &&
      video[index-1]?.type!=="card" && video[index+1]?.type!=="card"
      ? learnedMotion(line,previousClause) : null;
    const event=!trend && v.still && !v.animationPlanned && processes.find(e=>e.at>=v.start && e.at<v.end &&
      e.at-v.start<=2.5 && v.end-e.at>=1.4 && !plan?.never?.includes?.(e.kind) &&
      !video.some(x=>x.graphic?.data?.simulation===e.kind && Math.abs(x.start-v.start)<100) &&
      video.filter(x=>x.graphic?.data?.simulation===e.kind).length<(plan?.most?.[e.kind]??Infinity));
    const choices=op ? [[op.template,null]] : [...(event?[["mechanism",null]]:[]), ...PART_CUES, ...(trend?[["trend",null]]:[])];
    for (const [template, re] of choices) {
      const joined = template==="connectionDemand" && Boolean(prior);
      const evidence = joined ? prior+" "+s : s;
      if (joined && (/\b(?:no|not|never|if|may|might|could|would|without|possible|alleged|hypothetical|disputed|whether|should|claimed|denied|planned|proposed)\b|n['’]t\b/i.test(prior) ||
          !/^(?:the )?load on /i.test(prior))) continue;
      const change=template==="trend" ? trend : null;
      if (change && (v.end-change.at<1.25 || plan?.never?.includes?.(change.kind))) continue;
      const process=template==="mechanism" ? event : null;
      // A beat boundary may separate a compound name. Carry just the
      // preceding word from the same image, never from another sentence.
      const compound=template==="separator" && v.contiguous && prev?.still && v.still &&
        prev.url===v.url && prev.scene===v.scene && Math.abs(prev.end-v.start)<.002 &&
        /\bmud\s*$/i.test(lead) && /^gas separator\b/i.test(s);
      const match = op ? [op.evidence] : process ? [process.evidence] : change ? [change.evidence] :
        compound ? ["mud gas separator"] : re.exec(evidence);
      if (!match || (Array.isArray(plan?.never) && plan.never.includes(template)) ||
          (!well && ["casing","annulus","cementSheath","riser","shear","seal","centralizer","controlPods"].includes(template))) continue;
      if (template==="independentHangers" && (!v.held || !v.still)) continue;
      if ((template==="shear" || template==="drillPipe") && /\b(?:off[ -]cent(?:er|re)|buckled|bent|displaced|misaligned|in that position)\b/i.test(s)) continue;
      if (template==="casing" && /\b(?:bullet|shell|door|window|cartridge|motor|pump|engine)\b/i.test(s)) continue;
      if (template==="cylinder" && !/\bpipe\b/i.test(s)) continue;
      const at = op ? op.at : process ? process.at : change ? change.start : joined || compound ? line[0]?.start : line[s.slice(0, match.index).trim().split(/\s+/).filter(Boolean).length]?.start;
      if (!Number.isFinite(at) || (!op && (at-v.start>(authored ? 4 : 2.5) || v.end-at<1.4))) continue;
      const uses = video.filter(x=>x.graphic?.template===template || x.moment?.template===template);
      if (uses.length >= (plan?.most?.[template] ?? Infinity) ||
          (process ? [...uses,v].some(x=>x.start<=v.start && v.start<x.start+LAW.templateWindow &&
            uses.filter(y=>y.start>=x.start && y.start<x.start+LAW.templateWindow).length>=LAW.templateCount) :
            uses.some(x=>Math.abs(x.start-v.start)<LAW.templateWindow/LAW.templateCount))) continue;
      if (process && [video[index-1],video[index+1]].some(x=>x?.graphic?.template===template || x?.moment?.template===template)) continue;
      const adjacent = i=>video[i]?.type==="card" || video[i]?.moment || video[i]?.graphic;
      const diagram = i => video[i]?.moment?.kind === "diagram";
      if ((adjacent(index-1) && adjacent(index+1)) || (diagram(index-1) && diagram(index-2)) ||
          (diagram(index+1) && diagram(index+2))) continue;
      const data = op ? {actionAt:op.at-v.start,...(op.label?{label:op.label}:{})} : process ? {simulation:process.kind,title:process.title,
        steps:["Reconstruction",process.outcome],eventAt:at-v.start} : {cue: at-v.start};
      if(change) Object.assign(data,{kind:change.kind,direction:change.direction,actionAt:change.at-v.start});
      if (SUPPORT_CUES.some(([name])=>name===template)) {
        // Only rescue a held still. Never obscure a unique photograph,
        // a scripted visual or consecutive narration with a chain of overlays.
        const matchingGauge = template==="connectionDemand" && requests.some(r =>
          r.id===(joined ? prev.id : v.id) && r.template==="gauges" && r.data?.items?.length===2 &&
          r.data.items[0]?.text==="1x" && r.data.items[1]?.text==="2x");
        if (!v.held || !v.still || ((v.visualPlan || joined) && !matchingGauge) || diagram(index-1) || diagram(index+1) ||
            /\b(?:planned|proposed|alleged|theory|possible|potential|claimed|denied|disputed|should|may|whether|instead of|rather than|ruled out)\b/i.test(lead+" "+s)) continue;
        const second = match.index + match[0].lastIndexOf(match[2]);
        const word = joined ? line[0] : line[s.slice(0,second).trim().split(/\s+/).filter(Boolean).length];
        if (!Number.isFinite(word?.start) || (!joined && word.start<=at) || v.end-word.start<.78) continue;
        data.detailAt = word.start-v.start;
      }
      v.graphic = {template,data,...(process?{signature:process.kind,evidence:process.evidence}:{})};
      v.moment = {template,data,id:"ON-"+v.id,kind:"diagram",at:v.start,seconds:len(v)};
      requests.push({source:"part",index,at,id:v.id,template,data,seconds:len(v),evidence:match[0],
        ...(change?{model:"motion-v1",score:change.score,action:change.action}: {})});
      added.push(v.id);
      room -= len(v);
      break;
    }
  }
  // The final picture repair may have broken a single explanation into
  // several short shots. Cover only mismatched or held stills and stock.
  for (const part of spokenSections(video,words,plan,room,eligible)) attachPart(part);
  for (const part of fitStudies(video,words,plan,room,forStudy)) attachPart(part);
  return added;
}

// Count every request, including refusals and missing receipts. Sample each
// delivered shot once, even when multiple requests competed for that shot.
// Keep the review list blind to template names, scores and expected answers.
export function drawingReview(video, stats, pick) {
  const fates = stats?.drawingFates, receipts = stats?.drawingReceipts;
  if (!fates?.length || !receipts?.length) throw new Error("Joined drawing report required");
  const counts = Object.create(null), sources = Object.create(null);
  for (const {source, fate} of fates) {
    counts[fate] = (counts[fate] ?? 0) + 1;
    const group = sources[source] ??= {requested:0, drawn:0};
    group.requested++;
    if (fate === "drawn") group.drawn++;
  }
  const ids = new Map(receipts.filter(r=>r.template && r.seconds>0).map(r=>[r.id,r]));
  const pool = [];
  for (const v of video) {
    const receipt=ids.get(v.id);
    if (!ids.delete(v.id)) continue;
    const start=v.start+(receipt.delay??0), end=Math.min(v.end,start+receipt.seconds);
    if (!Number.isFinite(start) || !Number.isFinite(receipt.seconds) || !(v.start>=0 && start>=v.start && end>start))
      throw new Error("Invalid drawing interval");
    pool.push({start,end});
  }
  if (ids.size) throw new Error("Receipt does not match the timeline");
  const delivered = pool.length, sample = [];
  while (pool.length && sample.length<20) sample.push(pool.splice(pick(pool.length),1)[0]);
  return {counts,sources,requested:fates.length,drawnFraction:(counts.drawn ?? 0)/fates.length,
    delivered,sample,shortfall:20-sample.length};
}

// beatSplit copies an overlay by reference. Keep its one movie clock through
// each cut, including cuts that later land in separate render jobs. Count
// actual encoded frames, since decimal cut times can round differently.
export function continueBeatMoments(video, fps) {
  let first, used = 0, previous;
  for (const v of video) {
    const m = v.moment;
    if (!m || !v.contiguous || previous?.moment !== m || !first || !Number.isFinite(m.at) ||
        !Number.isFinite(m.seconds) || !Number.isInteger(used) || Math.abs(previous.end-v.start)>.002) {
      first = v;
      used = 0;
    } else {
      const elapsed = used - Math.round((m.at-first.start)*fps) + (m.sourceFrame ?? 0);
      if (elapsed >= Math.round(m.seconds*fps)) delete v.moment;
      else if (elapsed > 0) v.moment = {...m,sourceFrame:elapsed};
    }
    previous = {moment:m,end:v.end};
    used += v.frames;
  }
  return video;
}
