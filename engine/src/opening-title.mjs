/**
 * The film's title card, right after the cold open (31 Dec 2026).
 *
 * The shot plan puts a title card on the film's subject by 0:40 (engine/src/shot-plan.mjs, HOOK.titleBy), and the motion
 * law measures it (engine/src/film-motion.mjs: the strongest moment, a sound hit, then the title by 40 s). On the real films
 * of 30 Dec the card was gone by the time the film was drawn: the passes that turn cards into pictures (the hook picture
 * floor, the card laws, the visual editor) took it, so the first title the film showed was a chapter card at 175 s
 * (Johnstown, run 52797326835) and at 497 s (Challenger, run 52811123447), and the hook scored 6 of 10.
 *
 * This is the last word on the opening, after every pass that changes a card: when no title card stands in the first 40 s,
 * one picture shot after the cold open becomes the title card (the subject's name on the chapter template), with a sound
 * hit on it. A plain words card there is taken first (no picture is lost). Nothing is moved in time: the voice is a track of its
 * own and is never cut, the cold open's first seconds keep their pictures, and a shot that is the owner's own picture, a drawing
 * or a number is never taken. A shot longer than a
 * title needs gives the title its first seconds and keeps playing after it. Pure: changes `video` (and `sfx`) in place.
 */
import { plateSubject } from "./cold-open.mjs";
import { MOTION_TARGETS, filmMotion } from "./film-motion.mjs";
import { SOUND_SECONDS } from "./timeline.mjs";

export const OPENING_TITLE = Object.freeze({
  /** The title lands by this second (the motion law's own target). */
  by: MOTION_TARGETS.titleBy,
  /** Never before this second: the cold open keeps its opening pictures. */
  from: 8,
  /** Where the winners land it: after the open's stake, near 0:20. */
  prefer: 20,
  /** How long the card stays when it takes the first seconds of a longer shot. */
  seconds: 3,
  /** A shot shorter than this cannot carry a title that can be read. */
  least: 2,
  /** A shot up to this long becomes the card whole; a longer one is split. */
  most: 5.5,
  /** Cold open shots (coldOpen) that start before this second belong to the open. */
  openUntil: 15,
});

/** The fields of a picture that a title card does not carry. */
const PICTURE_FIELDS = ["url", "sourcePageUrl", "licence", "sourceTitle", "sourceIn", "still", "move", "moment", "kinetic", "punchIns", "shakes", "speed", "held",
  "contiguous", "playsOn", "spares", "relevance", "frame", "focus", "crop", "credit", "creditTop", "backdrop", "backdropIn", "highlight", "style", "chip", "colour",
  "colourised", "fileHash", "detail", "docMoment", "framing", "hookPicture", "ai", "aiGenerated", "illustration", "dateStamp", "openingStamp", "graphic", "said", "transition", "fadeIn"];

/**
 * The subject the title card names. First the title the shot plan wrote for this film (its brief, `R1 title card "Johnstown Flood"`,
 * which stays on the shot when a later pass turns the card into a picture), then the topic the film was started with. Never the
 * drawings' subject words (filmTopic: "dam collapse") and never a sentence. "" when none is known. Pure.
 * @param {any[]} video @param {{ topic?: string }} [o]
 */
export function titleSubject(video, o = {}) {
  const planned = (video ?? []).map((v) => /\btitle card\s+["\u201c]([^"\u201d]{2,80})["\u201d]/i.exec(String(v?.brief ?? ""))?.[1]).find(Boolean);
  return plateSubject({ topic: String(planned || o.topic || "") });
}

/** A plain words card (the voice's own line set as type, no drawing and no number): it becomes the title and no picture is lost. @param {any} v */
const wordsCard = (v) => v?.type === "card" && (!v.shotType || v.shotType === "kinetic-type") && !/\d/.test(String(v.text ?? ""));

/** A shot that may become the title card: a picture of the bank's, or a plain words card. @param {any} v */
function hostable(v) {
  if (!v || !(v.type === "clip" || wordsCard(v)) || v.coldOpen || v.locked || v.owner || v.ownMedia || v.fileHash || v.openingStamp || v.dateStamp) return false;
  if (v.counter || v.map || v.chart || v.graphic || (v.kinetic && v.type === "clip") || v.split?.length || v.highlight || v.quote || v.comment) return false;
  return !(v.moment && v.moment.kind !== "title");
}

/** @param {number} n */
const r3 = (n) => Math.round(n * 1000) / 1000;

/**
 * @param {any[]} video the timeline's shots, in time order
 * @param {{ subject?: string, captions?: { start: number, end: number, text: string }[], sfx?: any[], fps?: number }} [o]
 * @returns {{ placed: { id: string, from: string, at: number, seconds: number, split: boolean, subject: string } | null, already: number | null, why: string }}
 */
export function openingTitle(video, o = {}) {
  const list = video ?? [];
  const subject = String(o.subject ?? "").replace(/\s+/g, " ").trim();
  const firstTitle = list.filter((v) => v && v.type !== "black" && (v.shotType === "title" || v.chapterTitle)).sort((a, b) => Number(a.start) - Number(b.start))[0];
  if (firstTitle && Number(firstTitle.start) <= OPENING_TITLE.by) return { placed: null, already: Number(firstTitle.start), why: "a title card already stands in the opening" };
  if (!subject) return { placed: null, already: null, why: "the film has no subject to name" };
  const fps = Number(o.fps) > 0 ? Number(o.fps) : 30;
  const captions = o.captions ?? [];
  // The end of the cold open: the run of shots the open placed (coldOpen) at the film's start.
  let openEnd = Number(OPENING_TITLE.from);
  for (const v of list) if (v?.coldOpen && Number(v.start) < OPENING_TITLE.openUntil) openEnd = Math.max(openEnd, Number(v.end));
  const lengthOf = (/** @type {any} */ v) => Number(v.end) - Number(v.start);
  // A title on a breath: the nearer a sentence starts to the cut, the better.
  const toLine = (/** @type {number} */ at) => Math.min(3, ...captions.map((c) => Math.abs(Number(c.start) - at)).filter((d) => Number.isFinite(d)));
  const candidates = list.map((v, i) => ({ v, i }))
    .filter(({ v }) => hostable(v) && Number(v.start) >= openEnd - 1e-6 && Number(v.start) <= OPENING_TITLE.by && lengthOf(v) >= OPENING_TITLE.least)
    .map(({ v, i }) => {
      const at = Number(v.start);
      const split = lengthOf(v) > OPENING_TITLE.most;
      const score = (v.moment?.kind === "title" ? -100 : 0) + (v.type === "card" ? -4 : 0) + (split ? 4 : 0) + Math.abs(at - OPENING_TITLE.prefer) * 0.15 + (captions.length ? toLine(at) : 0);
      return { v, i, split, score };
    })
    .sort((a, b) => a.score - b.score || Number(a.v.start) - Number(b.v.start));
  for (const c of candidates) {
    const host = c.v;
    const at = Number(host.start);
    const end = c.split ? r3(at + OPENING_TITLE.seconds) : Number(host.end);
    /** @type {any} */
    const card = { ...host };
    for (const f of PICTURE_FIELDS) delete card[f];
    Object.assign(card, { id: c.split ? `${host.id}-T` : host.id, type: "card", url: null, sourcePageUrl: null, licence: null, motion: "none", text: subject, title: "", chip: "",
      shotType: "title", openingTitle: true, start: at, end, frames: Math.max(1, Math.round(end * fps) - Math.round(at * fps)) });
    /** @type {any[]} */
    const trial = [...list];
    if (c.split) {
      const rest = { ...host, start: end, frames: Math.max(1, Math.round(Number(host.end) * fps) - Math.round(end * fps)) };
      // The picture plays on after the title: footage from where it would have been; a still keeps its own move over the shorter time.
      if (!host.still && Number.isFinite(Number(host.sourceIn ?? 0))) rest.sourceIn = r3(Number(host.sourceIn ?? 0) + OPENING_TITLE.seconds * (Number(host.speed) > 0 && Number(host.speed) < 1 ? Number(host.speed) : 1));
      delete rest.transition; delete rest.fadeIn;
      trial.splice(c.i, 1, card, rest);
    } else trial.splice(c.i, 1, card);
    // The law it answers: the strongest moment first, then the title. A host that would put the title before it is passed over.
    const m = filmMotion(trial, { captions });
    if (m.coldOpen.titleAt === null || m.coldOpen.titleAt > OPENING_TITLE.by || (m.coldOpen.momentAt !== null && m.coldOpen.titleAt < m.coldOpen.momentAt)) continue;
    list.splice(0, list.length, ...trial);
    // One title: a title moment the words planned over a picture (engine/src/voice-moments.mjs) gives way to the card.
    for (const v of list) if (v !== card && v?.moment?.kind === "title") delete v.moment;
    if (Array.isArray(o.sfx)) {
      const onIt = o.sfx.some((e) => e && e.kind === "hit" && e.token !== "AUTO-CLICK" && e.token !== "AUTO-RISER" && Number(e.start) >= at - 0.3 && Number(e.start) <= at + 0.5);
      if (!onIt) o.sfx.push({ token: "AUTO-IMPACT", kind: "hit", scene: String(host.scene ?? ""), start: r3(at), end: r3(at + SOUND_SECONDS["AUTO-IMPACT"]) });
      o.sfx.sort((a, b) => Number(a.start) - Number(b.start));
    }
    return { placed: { id: String(card.id), from: String(host.id), at, seconds: r3(end - at), split: c.split, subject }, already: null, why: "" };
  }
  return { placed: null, already: firstTitle ? Number(firstTitle.start) : null, why: candidates.length ? "no picture shot after the cold open could take the title without coming before the strongest moment" : "no picture shot between the cold open and 40 s can carry a title" };
}
