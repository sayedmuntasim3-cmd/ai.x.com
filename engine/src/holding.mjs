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
 *   3. a visible marker for eligible complete, evidenced paid loops, and unverified ones named for the script coach;
 *   4. an on-screen clock when the narration counts time toward the disaster;
 *   5. a chapter card at every chapter, with the re-hook the upload kit already planned;
 *   6. no slow zone: no stretch longer than the target without a new fact on screen;
 *   7. a pattern interrupt at the measured rate (a sound hit on the picture that follows a long quiet run);
 *   8. the ending: the last seconds keep a picture, the last new fact is named, and the end-screen area is kept.
 *   9. (W16 long-form) a re-hook at least every `rehookEvery` s (a chapter card, a graphic, an open-loop marker, a question):
 *      a stretch without one gets the owner's own strongest sentence of that stretch as a word card, verbatim;
 *  10. (W16) a takeaway: the owner's closing sentence on screen before the end-screen area;
 *  11. (W16) a record of the chapters that carry no "how it failed" picture (reported, never drawn from nothing), and the
 *      teaser line (the owner's strongest later sentence) the cold open may use. docs/research/RETENTION_LONGFORM.md.
 *
 * Pure: no disk, no network, no brain. A rule whose material is missing does nothing and says so; nothing is
 * invented, and no face is ever made up (pictures come only from the subjects the plan already found).
 */
import { filmLoops } from "./curiosity.mjs";
import { questionLine } from "./loop-reminders.mjs";
import { DESIGNED_TYPES } from "./shot-plan.mjs";
import { sentencesOf as timedVoiceSentences } from "./voice-coach.mjs";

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
  /** W16 long-form: the longest stretch without a re-hook event (chapter card, graphic, loop marker or question). The winners'
   * first re-hook comes at a median 24.5 s and their turns or reveals every ~3.5 min; the owner asked for 60-90 s. */
  rehookEvery: 90,
  /** A takeaway card is held this long. */
  takeawaySeconds: 4,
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
const EVENT_WORDS = /\b(failed|crashed|exploded|collapsed|sank|died|killed|broke|fell|struck|hit|blew|tore|split|opened|closed|flooded)\b/i;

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
    rehookEvery: tighter(HOUSE_HOLD.rehookEvery, craft.rehookEverySeconds),
    takeawaySeconds: HOUSE_HOLD.takeawaySeconds,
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
  let card = r3(Math.min(seconds, Math.max(1.2, len * 0.6)));
  let start = r3(Math.max(s.start, Math.min(at, s.end - card)));
  // Do not leave 0.2–0.4s unreadable fragments (actual 728/741).
  // Snap shallow splits to the existing shot edges and conserve its full time.
  if(start-s.start<0.5){card=r3(card+start-s.start);start=s.start;}
  if(s.end-start-card<0.5)card=r3(s.end-start);
  /** @type {any[]} */
  const out = [];
  if (start > s.start) out.push({ ...s, end: start, seconds: r3(start - s.start) });
  const made = make({ id: nextId([...shots, ...out], s.scene), scene: s.scene, start, end: r3(start + card), seconds: card });
  made.start = start;
  made.end = r3(start + card);
  made.seconds = card;
  out.push(made);
  if (r3(start + card) < r3(s.end)) out.push({ ...s, id: nextId([...shots, ...out], s.scene), start: r3(start + card), seconds: r3(s.end - start - card) });
  shots.splice(k, 1, ...out);
  return { shot: made, at: start, seconds: card };
}

/** A card's own shape (a designed picture the renderer draws, never a stock clip). */
const card = (/** @type {string} */ type, /** @type {string} */ subject, /** @type {string} */ sound, /** @type {string} */ rule) => (/** @type {any} */ o) => ({
  ...o, type, rung: "R1", subject, move: "graphic", sound, boss: rule,
});

/** Types that explain HOW something failed (the mechanism a chapter should carry once). */
export const MECHANISM_TYPES = Object.freeze(["diagram", "timeline", "mechanism"]);
/** Types that re-hook the eye: every designed card, maps and mechanism animations. */
const REHOOK_TYPES = new Set([...DESIGNED_TYPES, "map", "mechanism"]);
const STRONG = /\d|\b(died|dead|killed|collaps\w*|fell|failed|exploded|crashed|sank|trapped|never|nobody|why|how)\b|\?/i;

/** Sentences of a scene with the time each starts (the owner's words; the scene's start when no word clock exists). @param {any} scene */
function sentencesOf(scene) {
  const text = said(scene?.narration);
  if (!text) return [];
  const parts = text.match(/[^.!?]+[.!?]*/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
  const words = Array.isArray(scene.words) ? scene.words.filter((/** @type {any} */ w) => Number.isFinite(Number(w.start))) : [];
  const span = Math.max(0, Number(scene.end) - Number(scene.start));
  let seen = 0;
  const total = parts.reduce((n, x) => n + x.split(/\s+/).length, 0) || 1;
  return parts.map((text) => {
    const n = text.split(/\s+/).length;
    const at = words.length ? Number(words[Math.min(words.length - 1, Math.round((seen / total) * words.length))].start) : Number(scene.start) + (seen / total) * span;
    seen += n;
    return { text, at: r3(at) };
  });
}

/**
 * The moments that re-hook a viewer, from the plan alone: chapter and designed cards, graphics, mechanism animations, and
 * the questions the owner asks. Sorted by time. @param {any[]} shots @param {any[]} scenes
 */
export function rehookEvents(shots, scenes) {
  /** @type {{ at: number, kind: string }[]} */
  const out = [];
  for (const s of shots) if (REHOOK_TYPES.has(s.type) || s.template === "mechanism" || s.graphic) out.push({ at: Number(s.start), kind: s.type === "title" ? "chapter" : "graphic" });
  for (const sc of scenes) for (const x of sentencesOf(sc)) if (x.text.includes("?")) out.push({ at: x.at, kind: "question" });
  return out.filter((e) => Number.isFinite(e.at)).sort((a, b) => a.at - b.at);
}

/** The longest stretch between re-hook events over [0, duration], with where it starts. @param {{ at: number }[]} events @param {number} duration */
export function longestWithoutRehook(events, duration) {
  const marks = [0, ...events.map((e) => e.at), duration];
  let best = { seconds: 0, from: 0 };
  for (let i = 1; i < marks.length; i += 1) if (marks[i] - marks[i - 1] > best.seconds) best = { seconds: r3(marks[i] - marks[i - 1]), from: marks[i - 1] };
  return best;
}

/**
 * Apply the holding rules to a plan. Returns the new shot list (the same scenes and words, pictures added or
 * retyped inside their own time), what each rule did, and the loops, for the curve and the film page.
 * @param {{ shots: any[], scenes: any[], markdown?: string, promise?: string, chapters?: { at: number, title: string }[], durationSeconds?: number, targets?: Record<string, any>, topic?: string, planted?: boolean, voiceLoops?: any[] }} o voiceLoops: the voice's questions with their answers (loop-answers.mjs)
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
    // Search descriptions are not footage. Do not promote a pre-event
    // shot just because its query says "explosion" (actual 728).
    // The existing cold-open source/phase gate still must verify the media.
    const preEvent=(/** @type {string} */ text)=>/\b(?:before|prior to|pre[- ]event|pre[- ]disaster|pre[- ]collapse|pre[- ]explosion)\b/i.test(text);
    const striking = shots.find((s) => s.start > 20 && DISASTER_PICTURE.test(said(s.subject)) && !preEvent(said(s.subject)) && !DESIGNED_TYPES.includes(s.type) && s.type !== "title");
    const alreadyOpen = shots.some((s) => s.start < 1 && DISASTER_PICTURE.test(said(s.subject)) && !DESIGNED_TYPES.includes(s.type));
    if (!opening) skipped.push({ rule: "flash-forward", at: 0, detail: "no opening line to read" });
    else if (!backstory) notes.push({ rule: "flash-forward", at: 0, detail: "the opening lines already report the event; no flash-forward needed" });
    else if (alreadyOpen) notes.push({ rule: "flash-forward", at: 0, detail: "the film already opens on the disaster" });
    else if (!striking) skipped.push({ rule: "flash-forward", at: 0, detail: "the plan holds no true picture of the disaster to open on" });
    else {
      const put = place(shots, 0, t.flashForward, (/** @type {any} */ c) => ({ ...c, type: striking.type === "live-video" || striking.type === "archival-video" ? striking.type : "photo-2.5D", rung: striking.rung ?? "R3", subject: striking.subject, move: "push-in", sound: "impact", boss: "flash-forward" }));
      if (put) { openedFor = put.seconds; changes.push({ rule: "flash-forward", at: put.at, detail: `requests "${striking.subject}" for ${put.seconds} s; source and event phase require verification` }); }
      else skipped.push({ rule: "flash-forward", at: 0.4, detail: "no picture time at the very start" });
    }
  }

  // 2. Thumbnail continuity: the thumbnail's promise is on screen in words by the measured second.
  {
    // A search brief is not words on screen. Old River 705 scored a late
    // title as perfect; the planner similarly claimed one shared word in a
    // photo brief had already displayed the entire thumbnail promise.
    // Count only explicit intended visible words, never a generic noun.
    const normal=(/** @type {any} */ v)=>String(v??"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
    const phrase=normal(promise);
    const onScreen=phrase?shots.find(s=>{
      if(!(Number(s.start)<t.promiseBy))return false;
      const displayed=[s.title,s.chapterTitle,...(CARD_TYPES.includes(s.type)?[s.subject]:[])].map(normal).filter(Boolean);
      return displayed.some(text=>(` ${text} `).includes(` ${phrase} `));
    }):null;
    if (!promise) skipped.push({ rule: "promise", at: 0, detail: "no title or topic to carry" });
    else if (onScreen) notes.push({ rule: "promise", at: onScreen.start, detail: `the full thumbnail promise is planned as visible words by ${t.promiseBy} s; actual rendering still needs review` });
    else {
      const at = openedFor ? Math.min(t.promiseBy - 1, openedFor + 1) : 1.5;
      const put = place(shots, at, 3.5, card("kinetic-type", promise, "impact", "hold-promise"));
      if (put) changes.push({ rule: "promise", at: put.at, detail: `"${promise}" on screen at ${put.at} s (the thumbnail's promise, kept by ${t.promiseBy} s)` });
      else skipped.push({ rule: "promise", at, detail: "no picture time in the opening to put the promise on" });
    }
  }

  // 3. Only an evidence-linked complete question may get an additional visible marker.
  // The voice stays as recorded, even when a question needs an editorial answer check.
  const loops = filmLoops(scenes, { duration, planted: o.planted !== false, voice: o.voiceLoops });
  for (const loop of loops) {
    if (duration > 0 && loop.openedAt > duration - t.endScreenSeconds) continue; // the end-screen area stays clear
    const q = questionLine(loop.question);
    if (!loop.paid || !q || typeof loop.paidAt !== "number" || loop.paidAt - loop.openedAt < 3.2) {
      skipped.push({ rule: "loop", at: loop.openedAt, detail: `${loop.id}: no additional marker without a complete question and evidenced later answer` });
      continue;
    }
    const marked = shots.some((s) => Math.abs(s.start - loop.openedAt) <= t.loopMarkerWindow && CARD_TYPES.includes(s.type)
      && questionLine(String(s.subject ?? ""))?.toLowerCase() === q.toLowerCase());
    if (marked) continue;
    const at = loop.openedAt + 0.2;
    const slot = shots.find((v) => at >= v.start && at < v.end);
    // Do not replace another designed fact/title, or let place() slide a marker to
    // before the question. Require a plain 3-second window before the answer.
    if (!slot || CARD_TYPES.includes(slot.type) || DESIGNED_TYPES.includes(slot.type) ||
        slot.end - at < 3 || at + 3 > loop.paidAt + 1e-6) {
      skipped.push({ rule: "loop", at: loop.openedAt, detail: `${loop.id}: no unoccupied 3-second question window` });
      continue;
    }
    const put = place(shots, at, 3, card("kinetic-type", q, "whoosh", "hold-loop"));
    if (put) changes.push({ rule: "loop", at: put.at, detail: `${loop.id} marked on screen: "${q}"` });
    else skipped.push({ rule: "loop", at: loop.openedAt, detail: `${loop.id} has no picture time for its marker` });
  }
  const unpaid = loops.filter((l) => !l.paid);

  // 4. An on-screen clock when the narration counts time toward the disaster.
  for (const scene of scenes) {
    const m = CLOCK.exec(said(scene.narration));
    if (!m) continue;
    // Teton 741 opened on an isolated "two minutes later". No additional
    // time card is useful until the actual antecedent has been established.
    if(Number(scene.start)<1&&m.index===0&&/\b(?:later|earlier|after|before)\b/i.test(m[0])){
      skipped.push({rule:"clock",at:Number(scene.start),detail:"opening relative time has no prior context"});continue;
    }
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
    let lastMissing=-Infinity;
    const usedFacts=new Set();
    for (const s of shots) {
      const designed = DESIGNED_TYPES.includes(s.type);
      if (duration > 0 && s.start > duration - t.endScreenSeconds) break; // the end-screen area stays clear
      if (designed || s.type === "map") lastFact = s.start;
      else if (s.start - lastFact > t.noFactMax) {
        const scene = scenes.find((x) => Number(x.start) <= s.start && Number(x.end) > s.start);
        // A card has to advance the story, not repeat the first words of a
        // 30-second scene or steal its number out of context. Use the recorded
        // sentence and its actual word clock; an editorial gap remains a gap
        // when no suitable fact is available.
        const timed=Array.isArray(scene?.words)&&scene.words.length>0
          ?timedVoiceSentences(scene.words):[];
        const fact=timed.find(x=>x.start>=s.start-.1&&x.start<s.start+1.5&&x.end<=s.end&&x.wordCount>=5&&x.wordCount<=14&&x.number&&!x.question&&
          /\b(?:feet|metres|meters|tonnes?|tons?|percent|seconds?|minutes?|hours?|days?|miles?|kilometres?|kilometers?|pounds?|gallons?|watts?|pascal|psi|degrees)\b|%/i.test(x.text)&&
          !/\b(?:could|might|would|perhaps|possibly|if)\b/i.test(x.text)&&/[.!]$/.test(x.text)&&!usedFacts.has(x.text.toLowerCase()));
        if(fact){
          const put=place(shots,Math.max(s.start,fact.start),3.5,card("stat",fact.text,"impact","hold-fact"));
          if(put){usedFacts.add(fact.text.toLowerCase());changes.push({rule:"no-slow-zone",at:put.at,detail:"source-clocked complete fact: "+fact.text});lastFact=put.at;continue;}
        }
        if(s.start-lastMissing>=t.noFactMax){
          skipped.push({rule:"no-slow-zone",at:s.start,detail:"no new short source-clocked fact here; review footage, explanation or story progression rather than repeat a text card"});
          lastMissing=s.start;
        }
      }
    }
    shots.sort((a, b) => a.start - b.start || String(a.id).localeCompare(String(b.id)));
    let lastInterrupt = 0;
    for (const s of shots) {
      if (DESIGNED_TYPES.includes(s.type) || s.sound) lastInterrupt = s.start;
      else if (s.start - lastInterrupt >= t.interruptEvery && !s.boss) {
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

  // 9. A re-hook at least every `rehookEvery` s. A stretch with none gets the owner's strongest sentence of that stretch,
  // verbatim, as a word card (text on screen is a lever the voice does not forbid; nothing is written for the owner).
  if (duration > 0) {
    for (let guard = 0; guard < 40; guard += 1) {
      const body = longestWithoutRehook(rehookEvents(shots, scenes).filter((e) => e.at < duration - t.endScreenSeconds), duration - t.endScreenSeconds);
      if (body.seconds <= t.rehookEvery) break;
      const mid = body.from + Math.min(t.rehookEvery * 0.6, body.seconds / 2);
      const pool = scenes.flatMap((sc) => sentencesOf(sc)).filter((x) => x.at > body.from + 5 && x.at < body.from + body.seconds - 5 && x.text.length <= 110);
      const pick = [...pool].sort((a, b) => Number(STRONG.test(b.text)) - Number(STRONG.test(a.text)) || Math.abs(a.at - mid) - Math.abs(b.at - mid))[0];
      if (!pick) { skipped.push({ rule: "rehook", at: body.from, detail: `a ${Math.round(body.seconds)} s stretch with no re-hook and no sentence of the owner's to show` }); break; }
      const put = place(shots, pick.at + 0.2, 3.5, card("kinetic-type", pick.text, "whoosh", "hold-rehook"));
      if (put) changes.push({ rule: "rehook", at: put.at, detail: `the owner's line "${pick.text.slice(0, 60)}" on screen at ${put.at} s breaks a ${Math.round(body.seconds)} s stretch with no re-hook` });
      else { skipped.push({ rule: "rehook", at: pick.at, detail: `a ${Math.round(body.seconds)} s stretch with no re-hook and no picture time for the line` }); break; }
    }
  }

  // 10. The takeaway: the owner's closing sentence on screen just before the end-screen area.
  if (duration > 0 && scenes.length) {
    const last = scenes[scenes.length - 1];
    const closing = sentencesOf(last).filter((x) => x.text.length <= 110).at(-1);
    const marked = shots.some((s) => s.boss === "hold-takeaway");
    const at = duration - t.endScreenSeconds - t.takeawaySeconds - 1;
    if (!closing) skipped.push({ rule: "takeaway", at, detail: "no closing sentence short enough to show" });
    else if (marked || shots.some((s) => s.type === "kinetic-type" && s.start > at - 12 && s.start < duration - t.endScreenSeconds && said(s.subject) === closing.text)) notes.push({ rule: "takeaway", at, detail: "a closing word card is already on screen" });
    else if (at > 0) {
      const put = place(shots, at, t.takeawaySeconds, card("kinetic-type", closing.text, "boom", "hold-takeaway"));
      if (put) changes.push({ rule: "takeaway", at: put.at, detail: `the owner's closing line "${closing.text.slice(0, 60)}" is the takeaway card at ${put.at} s, before the end-screen area` });
      else skipped.push({ rule: "takeaway", at, detail: "no picture time before the end screen for the takeaway" });
    }
  }

  // 11. Reported, never invented: chapters with no "how it failed" picture, and the teaser line.
  /** @type {{ at: number, title: string, covered: boolean }[]} */
  const mechanism = [];
  {
    const cs = (Array.isArray(o.chapters) ? o.chapters : []).filter((c) => Number.isFinite(Number(c.at))).sort((a, b) => Number(a.at) - Number(b.at));
    cs.forEach((c, i) => {
      const to = i + 1 < cs.length ? Number(cs[i + 1].at) : duration || Infinity;
      mechanism.push({ at: Number(c.at), title: String(c.title ?? ""), covered: shots.some((s) => s.start >= Number(c.at) && s.start < to && (MECHANISM_TYPES.includes(s.type) || s.template === "mechanism")) });
    });
    for (const m of mechanism.filter((x) => !x.covered)) notes.push({ rule: "mechanism", at: m.at, detail: `chapter "${m.title}" carries no how-it-failed picture (diagram, timeline or mechanism animation)` });
  }
  const teaser = scenes.flatMap((sc) => sentencesOf(sc)).filter((x) => x.at > 20 && x.text.length <= 90 && STRONG.test(x.text) && DISASTER_PICTURE.test(x.text)).sort((a, b) => b.text.length - a.text.length)[0] ?? null;

  const rules = [...new Set(changes.map((c) => c.rule))];
  return { mechanism, teaser: teaser ? { text: teaser.text, at: teaser.at } : null, shots, changes, skipped, notes, loops, unpaid, targets: t, rules, endScreenSeconds: t.endScreenSeconds, verdict: { rules: rules.length, skipped: skipped.length } };
}

/** The human record (hold-rules.md), plain enough for the owner to check at a glance. @param {ReturnType<typeof applyHolding>} r */
export function holdMarkdown(r) {
  const lines = ["# Holding rules (BIG-8)", ""];
  lines.push(`${r.changes.length} change(s) to the pictures, ${r.skipped.length} rule(s) with nothing to work with. The words were not touched.`, "");
  const said = { rehook: "re-hook word card", takeaway: "takeaway card", promise: "the thumbnail's promise", "flash-forward": "flash-forward cold open", loop: "open-loop marker", clock: "on-screen clock", chapter: "chapter card", "no-slow-zone": "no slow zone", interrupt: "pattern interrupt", ending: "the ending" };
  for (const c of r.changes) lines.push(`- ${/** @type {any} */ (said)[c.rule] ?? c.rule} at ${c.at} s: ${c.detail}`);
  for (const n of r.notes ?? []) lines.push(`- already in place (${n.rule}): ${n.detail}`);
  for (const s of r.skipped) lines.push(`- not done (${s.rule}): ${s.detail}`);
  if (r.unpaid.length) lines.push("", `Loops the narration opens but whose payoff the checker could not substantiate: ${r.unpaid.map((l) => `${l.id} "${l.question}"`).join("; ")}. These go to the script coach.`);
  lines.push("", `Targets: a new fact every ${r.targets.noFactMax} s at most, an interrupt every ${r.targets.interruptEvery} s, the promise by ${r.targets.promiseBy} s (${r.targets.source}).`, "");
  return lines.join("\n");
}
