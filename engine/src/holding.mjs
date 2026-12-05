/**
 * The holding rules (round 3, BIG-8 part 2): the craft the niche's best films use to keep a viewer, applied to
 * every voiceover film automatically, after the Boss's round and before the edit and the render.
 *
 * The owner records the words. Nothing here rewrites, reorders or retimes the narration: every rule adds or
 * retypes a PICTURE inside the time its own scene already has, so the voice never moves. It extends the
 * modules that already exist (open-loops.mjs for the loops, shot-plan.mjs' DESIGNED_TYPES for the cards) and
 * writes one record, hold-rules.json, for the renderer, the film page and the delivery checklist.
 *
 * The rules, in the order they run:
 *   1. thumbnail continuity: the promise the thumbnail makes is on screen in words by the measured second;
 *   2. flash-forward cold open: when the opening lines tell the backstory, the first 3-8 s show the disaster's
 *      strongest TRUE picture the plan already found, then the film returns to its own order;
 *   3. a visible marker for every open loop, and the unpaid ones named for the script coach;
 *   4. an on-screen clock when the narration counts time toward the disaster;
 *   5. a chapter card at every chapter, with the re-hook the upload kit already planned;
 *   6. no slow zone: no stretch longer than the target without a new fact on screen;
 *   7. a pattern interrupt at the measured rate (a sound hit on the picture that follows a long quiet run);
 *   8. the ending: the last seconds keep a picture, the last new fact is named, and the end-screen area is kept.
 *
 * Pure: no disk, no network, no brain. A rule whose material is missing does nothing and says so; nothing is
 * invented, and no face is ever made up (pictures come only from the subjects the plan already found).
 */
import { identifyLoops } from "./open-loops.mjs";
import { DESIGNED_TYPES } from "./shot-plan.mjs";

/** The house floor for each holding rule. A measured target never loosens one: the stricter of the two runs. */
export const HOUSE_HOLD = Object.freeze({
  /** The thumbnail's promise is on screen (in words) by this second. */
  promiseBy: 15,
  /** The flash-forward cold open runs this many seconds, inside the opening shot's own time. */
  flashForward: 4,
  /** No longer than this without a new fact on screen. */
  noFactMax: 25,
  /** A picture may not hold longer than this without a sound hit or a designed moment. */
  interruptEvery: 20,
  /** A chapter card's length. */
  chapterCardSeconds: 3.5,
  /** The last seconds: a picture stays, and the next-video card's safe area is kept clear. */
  endScreenSeconds: 20,
  /** A loop's marker may land this many seconds after the loop opens. */
  loopMarkerWindow: 6,
});

/** The words a scene says when it counts time toward the disaster ("four hours before", "T-12", "at 7:05"). */
const CLOCK = /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+(?:before|after|later|earlier|into|away)\b|\bT[- ]?\d+\b|\bat \d{1,2}:\d{2}\b/i;

/** The words that say the disaster is on screen (the picture the flash-forward wants). */
const DISASTER_PICTURE = /\b(collaps\w*|fell|fall\w*|burnt?|burning|fire|smoke|flood\w*|wreck\w*|ruin\w*|crash\w*|explod\w*|explosion|sank|sink\w*|damage\w*|broke|broken|tore|split|debris)\b/i;

/** A sentence that reports an event, rather than setting a scene (the opening lines' own test). */
const EVENT_WORDS = /\b(\d|failed|crashed|exploded|collapsed|sank|died|killed|broke|fell|struck|hit|blew|tore|split|opened|closed|flooded)\b/i;

/** Cards the flash-forward and the markers may use. */
const CARD_TYPES = Object.freeze(["kinetic-type", "title", "stat", "timeline", "quote"]);

const r3 = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;

/**
 * The targets a film is held to: the measured numbers where the ledger has them, the house floor where it does
 * not. A measured number never loosens a house rule (the stricter of the two runs).
 * @param {Record<string, any>} [craft] the ledger's targets, as numbers (or { value } descriptors)
 */
export function holdTargets(craft = {}) {
  const num = (/** @type {unknown} */ v) => {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    const value = /** @type {any} */ (v)?.value;
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const tighter = (/** @type {number} */ house, /** @type {unknown} */ measured) => {
    const m = num(measured);
    return m === null ? house : Math.min(house, m);
  };
  return {
    promiseBy: HOUSE_HOLD.promiseBy,
    flashForward: HOUSE_HOLD.flashForward,
    noFactMax: tighter(HOUSE_HOLD.noFactMax, craft.longestNoFactSeconds),
    interruptEvery: tighter(HOUSE_HOLD.interruptEvery, craft.rehookSpacingSeconds),
    chapterCardSeconds: HOUSE_HOLD.chapterCardSeconds,
    endScreenSeconds: HOUSE_HOLD.endScreenSeconds,
    loopMarkerWindow: HOUSE_HOLD.loopMarkerWindow,
    firstStakeAtSec: num(craft.firstStakeAtSec),
    source: num(craft.longestNoFactSeconds) === null && num(craft.rehookSpacingSeconds) === null ? "house" : "house and the ledger",
  };
}

/** A free id inside its scene. @param {any[]} shots @param {string} scene */
function nextId(shots, scene) {
  const used = new Set(shots.map((s) => s.id));
  let n = shots.filter((s) => s.scene === scene).length + 1;
  while (used.has(`${scene}-${n}`)) n += 1;
  return `${scene}-${n}`;
}

/** @param {string} text */
const said = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

/**
 * Carve `seconds` out of the shot that covers `at` and put a card there. The card never moves another shot:
 * the time it takes is time that picture already had, so the voice stays exactly where it is.
 * @param {any[]} shots @param {number} at @param {number} seconds
 * @param {(o: { id: string, scene: string, start: number, end: number, seconds: number }) => any} make
 * @returns {{ shot: any, at: number, seconds: number } | null}
 */
function place(shots, at, seconds, make) {
  const k = shots.findIndex((s) => at >= s.start && at < s.end);
  if (k < 0) return null;
  const s = shots[k];
  const len = s.end - s.start;
  if (!(len >= 2.5)) return null;
  const card = r3(Math.min(seconds, Math.max(1.2, len * 0.6)));
  const start = r3(Math.max(s.start, Math.min(at, s.end - card)));
  /** @type {any[]} */
  const out = [];
  if (start > s.start + 0.15) out.push({ ...s, end: start, seconds: r3(start - s.start) });
  const made = make({ id: nextId([...shots, ...out], s.scene), scene: s.scene, start, end: r3(start + card), seconds: card });
  made.start = start;
  made.end = r3(start + card);
  made.seconds = card;
  out.push(made);
  if (start + card < s.end - 0.15) out.push({ ...s, id: nextId([...shots, ...out], s.scene), start: r3(start + card), seconds: r3(s.end - start - card) });
  shots.splice(k, 1, ...out);
  return { shot: made, at: start, seconds: card };
}

/** A card's own shape (a designed picture the renderer draws, never a stock clip). */
const card = (/** @type {string} */ type, /** @type {string} */ subject, /** @type {string} */ sound, /** @type {string} */ rule) => (/** @type {any} */ o) => ({
  ...o, type, rung: "R1", subject, move: "graphic", sound, boss: rule,
});

/**
 * Apply the holding rules to a plan. Returns the new shot list (the same scenes and words, pictures added or
 * retyped inside their own time), what each rule did, and the loops, for the curve and the film page.
 * @param {{ shots: any[], scenes: any[], markdown?: string, promise?: string, chapters?: { at: number, title: string }[], durationSeconds?: number, targets?: Record<string, any>, topic?: string }} o
 */
export function applyHolding(o) {
  const t = holdTargets(o.targets ?? {});
  const shots = o.shots.map((s) => ({ ...s }));
  const scenes = Array.isArray(o.scenes) ? o.scenes : [];
  const duration = Number(o.durationSeconds) || 0;
  /** @type {{ rule: string, at: number, detail: string }[]} */
  const changes = [];
  /** @type {{ rule: string, at: number, detail: string }[]} */
  const skipped = [];
  /** @type {{ rule: string, at: number, detail: string }[]} */
  const notes = [];
  const promise = said(o.promise ?? o.topic ?? "");

  // 1. Flash-forward cold open: the opening lines tell the backstory, so the first seconds show the disaster.
  // It runs before the promise card so the cold open has the very start of the film to itself.
  let openedFor = 0;
  {
    const first = scenes[0];
    const opening = said(first?.narration);
    const backstory = opening && !EVENT_WORDS.test(opening);
    const striking = shots.find((s) => s.start > 20 && DISASTER_PICTURE.test(said(s.subject)) && !DESIGNED_TYPES.includes(s.type) && s.type !== "title");
    const alreadyOpen = shots.some((s) => s.start < 1 && DISASTER_PICTURE.test(said(s.subject)) && !DESIGNED_TYPES.includes(s.type));
    if (!opening) skipped.push({ rule: "flash-forward", at: 0, detail: "no opening line to read" });
    else if (!backstory) notes.push({ rule: "flash-forward", at: 0, detail: "the opening lines already report the event; no flash-forward needed" });
    else if (alreadyOpen) notes.push({ rule: "flash-forward", at: 0, detail: "the film already opens on the disaster" });
    else if (!striking) skipped.push({ rule: "flash-forward", at: 0, detail: "the plan holds no true picture of the disaster to open on" });
    else {
      const put = place(shots, 0.4, t.flashForward, (/** @type {any} */ c) => ({ ...c, type: striking.type === "live-video" || striking.type === "archival-video" ? striking.type : "photo-2.5D", rung: striking.rung ?? "R3", subject: striking.subject, move: "push-in", sound: "impact", boss: "flash-forward" }));
      if (put) { openedFor = put.seconds; changes.push({ rule: "flash-forward", at: put.at, detail: `opens on "${striking.subject}" for ${put.seconds} s, then returns to the film's own order` }); }
      else skipped.push({ rule: "flash-forward", at: 0.4, detail: "no picture time at the very start" });
    }
  }

  // 2. Thumbnail continuity: the thumbnail's promise is on screen in words by the measured second.
  {
    const words = promise.toLowerCase().split(/[^a-z0-9$%,.]+/).filter((w) => w.length > 3);
    const onScreen = shots.some((s) => s.start < t.promiseBy && (String(s.subject ?? "").toLowerCase().split(/[^a-z0-9$%,.]+/).some((w) => words.includes(w)) || (DESIGNED_TYPES.includes(s.type) && words.some((w) => said(s.subject).toLowerCase().includes(w)))));
    if (!promise) skipped.push({ rule: "promise", at: 0, detail: "no title or topic to carry" });
    else if (onScreen) notes.push({ rule: "promise", at: shots.find((s) => s.start < t.promiseBy)?.start ?? 0, detail: `the thumbnail's promise already shows by ${t.promiseBy} s` });
    else {
      const at = openedFor ? Math.min(t.promiseBy - 1, openedFor + 1) : 1.5;
      const put = place(shots, at, 3.5, card("kinetic-type", promise, "impact", "hold-promise"));
      if (put) changes.push({ rule: "promise", at: put.at, detail: `"${promise}" on screen at ${put.at} s (the thumbnail's promise, kept by ${t.promiseBy} s)` });
      else skipped.push({ rule: "promise", at, detail: "no picture time in the opening to put the promise on" });
    }
  }

  // 3. A visible marker for every open loop the narration opens (the shot plan's own cards count).
  const loops = identifyLoops(scenes);
  for (const loop of loops) {
    const marked = shots.some((s) => Math.abs(s.start - loop.openedAt) <= t.loopMarkerWindow && CARD_TYPES.includes(s.type));
    if (marked) continue;
    const put = place(shots, loop.openedAt + 0.2, 3, card("kinetic-type", loop.question, "whoosh", "hold-loop"));
    if (put) changes.push({ rule: "loop", at: put.at, detail: `${loop.id} marked on screen: "${loop.question}"` });
    else skipped.push({ rule: "loop", at: loop.openedAt, detail: `${loop.id} has no picture time for its marker` });
  }
  const unpaid = loops.filter((l) => !l.paid);

  // 4. An on-screen clock when the narration counts time toward the disaster.
  for (const scene of scenes) {
    const m = CLOCK.exec(said(scene.narration));
    if (!m) continue;
    const marked = shots.some((s) => s.scene === scene.sc && ["timeline", "stat"].includes(s.type) && s.start < Number(scene.start) + t.loopMarkerWindow);
    if (marked) continue;
    const put = place(shots, Number(scene.start) + 0.2, 3.5, card("timeline", m[0], "whoosh", "hold-clock"));
    if (put) changes.push({ rule: "clock", at: put.at, detail: `"${m[0]}" drawn as a clock at ${put.at} s` });
    else skipped.push({ rule: "clock", at: Number(scene.start), detail: "no picture time in that scene for the clock" });
  }

  // 5. A chapter card at every chapter (the upload kit's own chapters), each with the re-hook its scene carries.
  const chapters = (Array.isArray(o.chapters) ? o.chapters : []).filter((c) => Number.isFinite(Number(c.at)) && String(c.title ?? "").trim());
  for (const c of chapters) {
    const at = Number(c.at);
    if (!(at > 0) || (duration > 0 && at > duration - t.endScreenSeconds)) continue;
    const marked = shots.some((s) => Math.abs(s.start - at) < 1.5 && s.type === "title");
    if (marked) continue;
    const put = place(shots, at + 0.2, t.chapterCardSeconds, card("title", String(c.title), "boom", "hold-chapter"));
    if (put) changes.push({ rule: "chapter", at: put.at, detail: `chapter card "${c.title}" at ${put.at} s` });
    else skipped.push({ rule: "chapter", at, detail: `no picture time at the chapter "${c.title}"` });
  }

  // 6 and 7. No slow zone, and a pattern interrupt at the measured rate: walk the pictures in order.
  {
    let lastFact = 0;
    for (const s of shots) {
      const designed = DESIGNED_TYPES.includes(s.type);
      if (designed || s.type === "map") lastFact = s.start;
      else if (s.start - lastFact > t.noFactMax) {
        const scene = scenes.find((x) => Number(x.start) <= s.start && Number(x.end) > s.start);
        const figure = /(\d[\d,.]*\s*(?:percent|%|million|billion|thousand|feet|metres|meters|tonnes?|tons?|people|hours?|minutes?|seconds?)?|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b)/i.exec(said(scene?.narration));
        const put = place(shots, s.start + 0.2, 3.5, card(figure ? "stat" : "kinetic-type", figure ? figure[0] : said(scene?.narration).slice(0, 60), "impact", "hold-fact"));
        if (put) { changes.push({ rule: "no-slow-zone", at: put.at, detail: `a ${figure ? "number card" : "word card"} breaks a ${Math.round(s.start - lastFact)} s gap at ${put.at} s` }); lastFact = put.at; }
        else skipped.push({ rule: "no-slow-zone", at: s.start, detail: `a ${Math.round(s.start - lastFact)} s gap with no new fact and no picture time to break it` });
      }
    }
    shots.sort((a, b) => a.start - b.start || String(a.id).localeCompare(String(b.id)));
    let lastInterrupt = 0;
    for (const s of shots) {
      if (DESIGNED_TYPES.includes(s.type) || s.sound) lastInterrupt = s.start;
      else if (s.start - lastInterrupt > t.interruptEvery && !s.boss) {
        s.sound = "impact";
        s.boss = "hold-interrupt";
        changes.push({ rule: "interrupt", at: s.start, detail: `sound hit on "${said(s.subject).slice(0, 40)}" after ${Math.round(s.start - lastInterrupt)} s of quiet` });
        lastInterrupt = s.start;
      }
    }
  }

  // 8. The ending: a picture stays, and the last new fact is named (the end-screen area is kept clear).
  const end = duration > 0 ? Math.max(0, duration - t.endScreenSeconds) : null;
  if (end !== null) {
    const tail = shots.filter((s) => s.end > end);
    const lastPicture = tail.filter((s) => !DESIGNED_TYPES.includes(s.type) && !String(s.type).startsWith("black"));
    if (lastPicture.length) {
      const last = lastPicture[lastPicture.length - 1];
      last.ending = true;
      changes.push({ rule: "ending", at: last.start, detail: `the closing picture "${said(last.subject).slice(0, 50)}" holds into the end screen` });
    } else skipped.push({ rule: "ending", at: end, detail: "the last seconds hold only cards; no closing picture to keep" });
  }

  const rules = [...new Set(changes.map((c) => c.rule))];
  return { shots, changes, skipped, notes, loops, unpaid, targets: t, rules, endScreenSeconds: t.endScreenSeconds, verdict: { rules: rules.length, skipped: skipped.length } };
}

/** The human record (hold-rules.md), plain enough for the owner to check at a glance. @param {ReturnType<typeof applyHolding>} r */
export function holdMarkdown(r) {
  const lines = ["# Holding rules (BIG-8)", ""];
  lines.push(`${r.changes.length} change(s) to the pictures, ${r.skipped.length} rule(s) with nothing to work with. The words were not touched.`, "");
  const said = { promise: "the thumbnail's promise", "flash-forward": "flash-forward cold open", loop: "open-loop marker", clock: "on-screen clock", chapter: "chapter card", "no-slow-zone": "no slow zone", interrupt: "pattern interrupt", ending: "the ending" };
  for (const c of r.changes) lines.push(`- ${/** @type {any} */ (said)[c.rule] ?? c.rule} at ${c.at} s: ${c.detail}`);
  for (const n of r.notes ?? []) lines.push(`- already in place (${n.rule}): ${n.detail}`);
  for (const s of r.skipped) lines.push(`- not done (${s.rule}): ${s.detail}`);
  if (r.unpaid.length) lines.push("", `Loops the narration opens and the film never pays: ${r.unpaid.map((l) => `${l.id} "${l.question}"`).join("; ")}. These go to the script coach.`);
  lines.push("", `Targets: a new fact every ${r.targets.noFactMax} s at most, an interrupt every ${r.targets.interruptEvery} s, the promise by ${r.targets.promiseBy} s (${r.targets.source}).`, "");
  return lines.join("\n");
}
