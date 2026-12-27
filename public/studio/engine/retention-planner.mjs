/**
 * Retention planner (W6): the voice is the owner's and fixed, so a viewer is held by PICTURES, EDIT and SOUND.
 *
 * Pure. Takes the shot plan, the words (the owner's recording is the clock) and the Edit Director's plan, and:
 *   1. measures the film as visual events (cuts, graphics, punch-ins, shakes) and sound hits;
 *   2. puts a push-in and a sound hit AT THE WORD TIME of every spoken question, number and reveal;
 *   3. fills every stretch longer than a few seconds with a punch-in or shake (never a cut, so the cut limit holds);
 *   4. scores every minute and the first 30 s, and gives a gate (film.retention.json).
 *
 * It extends engine/src/edit-director.mjs (same SceneEdit shape and EDIT_LIMITS) and never loosens them.
 */
import { EDIT_LIMITS } from "./edit-director.mjs";
import { DESIGNED_TYPES } from "./shot-plan.mjs";
import { WATCH_MEASURED } from "./watch-measured.mjs";

// The targets are the measured winners (23 films), never a second copy: shot median, p75 and p25.
const SHOT = WATCH_MEASURED.summary.shotSeconds;

export const RETENTION = Object.freeze({
  /** A visual change at least this often (the target) and never a stretch past gapMax. */
  gapTarget: SHOT.median,
  gapMax: SHOT.p75,
  /** The first 30 s are tighter. */
  hookSeconds: 30,
  hookGapMax: SHOT.p25,
  /** No more than this share of the first 30 s may be cards, titles or kinetic text: the hook is real pictures. */
  hookCardShare: 0.35,
  /** A beat is covered when a change or hit lands within this many seconds of its word. */
  beatWindow: 0.7,
  /** The house cut limit; punch-ins and moves are used instead of more cuts. */
  maxCutsPerMinute: 16,
  /** Same numbers as render/critic.mjs STANDARD (freneticCuts 16 warns, freneticBlock 24 blocks): one rule, one number. */
  blockCutsPerMinute: 24,
  /** Gate: no stretch over this, no minute under this score, a first 30 s at least this strong. */
  gateGapSeconds: 10,
  gateMinuteScore: 50,
  gateFirst30: 60,
  /** Sound hits at most this many per minute (clutter is not retention). */
  maxHitsPerMinute: 6,
});

const r1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;
const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
const clamp = (/** @type {number} */ n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const norm = (/** @type {any} */ t) => String(t ?? "").toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9%]+$/g, "");

export const DISASTER = /\b(collaps\w*|disaster|explo\w*|fire|flood\w*|sank|sink\w*|snapp\w*|crash\w*|fail\w*|burst|broke|killed|dead|died|rubble|wreck\w*)\b/i;
const CARDLIKE = new Set(["black", "title", "card", ...DESIGNED_TYPES]);
const MOVING = new Set(["live-video", "archival-video", "clip"]);
const SCALE = /^(hundred|hundreds|thousand|thousands|million|millions|billion|billions)$/;
const DOCUMENT = /\b(page|figure|fig\.|diagram|plan|blueprint|drawing|schematic|document|record|table|chart|map|locator)\b/i;
const DISASTER_WORD = /^(fell|collapsed|collapse|dead|killed|died|crashed|exploded|burst|snapped|sank|destroyed)$/;
/** What a shot shows, in words: the plan's subject, or the timeline's brief. @param {any} s */
const said = (s) => `${s?.subject ?? ""} ${s?.brief ?? ""}`;
/** A paper page, plan or map: right for explaining, wrong under the words "fell" and "dead". @param {any} s */
const isDocument = (s) => DOCUMENT.test(said(s)) || ["map", "diagram", "document"].includes(String(s?.type));
const REVEAL_WORD = /^(collapsed|collapse|collapses|snapped|exploded|sank|crashed|killed|destroyed|discovered|revealed|vanished)$/;

/**
 * Where the narration asks, counts or reveals: { at, kind, text }, on the recording's own clock.
 * @param {{ text: string, start: number, end?: number }[]} words
 */
export function beatMoments(words) {
  const ws = (Array.isArray(words) ? words : []).filter((w) => w && Number.isFinite(Number(w.start)));
  /** @type {{ at: number, kind: "question" | "number" | "reveal", text: string, sound: string }[]} */
  const out = [];
  let sentenceStart = 0;
  for (let i = 0; i < ws.length; i += 1) {
    const raw = String(ws[i].text ?? "");
    const t = norm(raw);
    const at = Number(ws[i].start);
    if (/\?$/.test(raw.trim())) {
      out.push({ at: Number(ws[sentenceStart].start), kind: "question", text: ws.slice(sentenceStart, i + 1).map((w) => w.text).join(" ").slice(0, 80), sound: "whoosh" });
    }
    if (/[.?!]$/.test(raw.trim())) sentenceStart = i + 1;
    if (/\d/.test(t) || (SCALE.test(t) && i > 0)) {
      const at2 = SCALE.test(t) && !/\d/.test(t) ? Number(ws[i - 1].start) : at;
      out.push({ at: at2, kind: "number", text: SCALE.test(t) && !/\d/.test(t) ? `${ws[i - 1].text} ${raw}` : raw, sound: "click" });
    } else if (REVEAL_WORD.test(t) || (t === "out" && norm(ws[i - 1]?.text) === "turned") || (t === "reason" && norm(ws[i - 1]?.text) === "the") || (t === "truth" && norm(ws[i - 1]?.text) === "the")) {
      out.push({ at, kind: "reveal", text: raw, sound: "impact" });
    }
  }
  out.sort((a, b) => a.at - b.at);
  // One beat per 3 s: "1,600 people" is one moment, and a reveal right after a number is the same breath.
  /** @type {typeof out} */
  const kept = [];
  for (const b of out) {
    const last = kept[kept.length - 1];
    if (last && b.at - last.at < 3) { if (b.kind === "reveal" && last.kind !== "reveal") kept[kept.length - 1] = b; continue; }
    kept.push(b);
  }
  return kept;
}

/**
 * Every moment the picture changes: a cut, a designed graphic, a punch-in, a shake.
 * @param {any[]} shots @param {any} edit the Edit Director's plan ({ scenes: SceneEdit[] })
 */
export function visualEvents(shots, edit) {
  /** @type {{ at: number, kind: "cut" | "graphic" | "punch" | "shake" }[]} */
  const ev = [];
  for (const s of shots ?? []) {
    if (!s || !Number.isFinite(Number(s.start)) || String(s.type) === "black") continue;
    ev.push({ at: Number(s.start), kind: DESIGNED_TYPES.includes(String(s.type)) || s.type === "card" ? "graphic" : "cut" });
  }
  for (const e of edit?.scenes ?? []) {
    for (const t of e.punchIns ?? []) ev.push({ at: Number(t), kind: "punch" });
    for (const t of e.shakes ?? []) ev.push({ at: Number(t), kind: "shake" });
  }
  return ev.sort((a, b) => a.at - b.at);
}

/** Only a planted question with a real, later paid answer may schedule an
 * answer impact. Number(null) previously fabricated a reveal at zero.
 * @param {any[]} loops @param {number} duration
 */
function verifiedPlantedBeats(loops, duration) {
  return loops.filter(l => l?.planted === true && l.paid === true &&
    Number.isFinite(l.openedAt) && Number.isFinite(l.paidAt) &&
    l.openedAt >= 0 && l.paidAt > l.openedAt && l.paidAt < duration &&
    String(l.question ?? "").trim() && String(l.answer ?? "").trim())
    .flatMap(l => [
      { at: l.openedAt, kind: "question", text: String(l.question).slice(0, 80), sound: "whoosh" },
      { at: l.paidAt, kind: "reveal", text: String(l.answer).slice(0, 80), sound: "impact" },
    ]);
}

/** Sound hits: the edit's hits and the shots' own sound cues. @param {any[]} shots @param {any} edit */
export function soundEvents(shots, edit) {
  /** @type {number[]} */
  const at = [];
  for (const e of edit?.scenes ?? []) for (const h of e.hits ?? []) at.push(Number(h.at));
  for (const s of shots ?? []) if (s?.sound && String(s.sound) !== "none") at.push(Number(s.start));
  return at.filter(Number.isFinite).sort((a, b) => a - b);
}

/** Longest stretch between events, and every gap over `over`. @param {number[]} times @param {number} duration @param {number} over */
function gapsOf(times, duration, over) {
  const edges = [0, ...times.filter((t) => t > 0 && t < duration), duration];
  let longest = 0;
  /** @type {{ from: number, to: number, seconds: number }[]} */
  const gaps = [];
  for (let i = 1; i < edges.length; i += 1) {
    const seconds = edges[i] - edges[i - 1];
    longest = Math.max(longest, seconds);
    if (seconds > over) gaps.push({ from: r1(edges[i - 1]), to: r1(edges[i]), seconds: r1(seconds) });
  }
  return { longest: r1(longest), gaps };
}

/**
 * The first 30 seconds: real pictures, motion, no cards or slow stills, a change every few seconds, and the climax
 * (a disaster picture) when the narration teases it.
 * @param {{ shots: any[], words: any[], edit: any, duration: number }} o
 */
export function hookStrength(o) {
  const H = RETENTION.hookSeconds;
  const end = Math.min(H, o.duration || H);
  const shots = (o.shots ?? []).filter((s) => Number(s.start) < end);
  const events = visualEvents(shots, o.edit).filter((e) => e.at < end);
  const { longest } = gapsOf(events.map((e) => e.at), end, RETENTION.hookGapMax);
  const span = (/** @type {any} */ s) => Math.max(0, Math.min(end, Number(s.end)) - Number(s.start));
  const total = shots.reduce((n, s) => n + span(s), 0) || 1;
  const cardSeconds = shots.filter((s) => CARDLIKE.has(String(s.type))).reduce((n, s) => n + span(s), 0);
  const slowStillSeconds = shots.filter((s) => !CARDLIKE.has(String(s.type)) && !MOVING.has(String(s.type)) && span(s) > 4 && !events.some((e) => e.kind !== "cut" && e.at > Number(s.start) && e.at < Number(s.end))).reduce((n, s) => n + span(s), 0);
  const moving = shots.filter((s) => MOVING.has(String(s.type)) || (s.move && s.move !== "none" && s.move !== "graphic")).reduce((n, s) => n + span(s), 0);
  const teased = (o.words ?? []).some((w) => Number(w.start) < end && DISASTER.test(String(w.text)));
  const disasterShot = shots.find((s) => !CARDLIKE.has(String(s.type)) && DISASTER.test(said(s)) && !isDocument(s) && Number(s.start) < 10);
  const documentSeconds = shots.filter((s) => !CARDLIKE.has(String(s.type)) && isDocument(s)).reduce((n, s) => n + span(s), 0);
  // The picture under the first spoken "fell" / "dead" / "collapsed": a page of plans there is a missed climax.
  const dw = (o.words ?? []).find((w) => Number(w.start) < end && DISASTER_WORD.test(norm(w.text)));
  const underWord = dw ? shots.find((s) => Number(s.start) <= Number(dw.start) && Number(s.end) > Number(dw.start)) : null;
  const wordCovered = !dw || Boolean(underWord && !isDocument(underWord) && !CARDLIKE.has(String(underWord.type)));
  const gapPart = 30 * clamp(1 - (longest - RETENTION.hookGapMax) / 6);
  const realPart = 40 * clamp(1 - (cardSeconds + slowStillSeconds + documentSeconds / 2) / total);
  const motionPart = 15 * clamp(moving / total);
  const coldPart = teased ? (disasterShot && wordCovered ? 15 : disasterShot || wordCovered ? 8 : 0) : 15;
  const strength = Math.round(gapPart + realPart + motionPart + coldPart);
  return {
    strength, scoreKind: "planned-edit-heuristic", audienceRetention: null, events: events.length, longestGapSeconds: longest, cardSeconds: r1(cardSeconds), documentSeconds: r1(documentSeconds), pictureUnderDisasterWord: wordCovered, slowStillSeconds: r1(slowStillSeconds),
    movingShare: r1((moving / total) * 100) / 100, teasesClimax: teased, coldOpenAt: disasterShot ? Number(disasterShot.start) : null,
    cardShare: r1((cardSeconds / total) * 100) / 100,
    ok: strength >= RETENTION.gateFirst30 && cardSeconds / total <= RETENTION.hookCardShare,
  };
}

/**
 * Plan: add the word-time beats and fill the long stretches, inside the Edit Director's own limits.
 * Returns a NEW edit plan; the input is untouched.
 * @param {{ shots: any[], words: any[], edit?: any, duration?: number, loops?: any[] }} o
 */
export function planRetentionBeats(o) {
  const shots = (o.shots ?? []).filter((s) => s && Number.isFinite(Number(s.start)));
  const duration = o.duration ?? shots.reduce((m, s) => Math.max(m, Number(s.end) || 0), 0);
  const edit = JSON.parse(JSON.stringify(o.edit ?? { chapter: "C1", by: "edit-director", scenes: [], problems: [] }));
  if (!Array.isArray(edit.scenes)) edit.scenes = [];
  /** @type {Map<string, { start: number, end: number }>} */
  const range = new Map();
  for (const s of shots) {
    const r = range.get(s.scene) ?? { start: Infinity, end: -Infinity };
    r.start = Math.min(r.start, Number(s.start));
    r.end = Math.max(r.end, Number(s.end));
    range.set(s.scene, r);
  }
  const sceneAt = (/** @type {number} */ t) => { for (const [sc, r] of range) if (t >= r.start + EDIT_LIMITS.edgeSeconds && t <= r.end - EDIT_LIMITS.edgeSeconds) return sc; return null; };
  const entry = (/** @type {string} */ sc) => {
    let e = edit.scenes.find((/** @type {any} */ x) => x.scene === sc);
    if (!e) { e = { scene: sc, punchIns: [], shakes: [], hits: [], why: "retention planner" }; edit.scenes.push(e); }
    e.punchIns ??= []; e.shakes ??= []; e.hits ??= [];
    return e;
  };
  const all = (/** @type {"punchIns" | "shakes"} */ k) => edit.scenes.reduce((/** @type {number} */ n, /** @type {any} */ e) => n + (e[k]?.length ?? 0), 0);
  const caps = { punch: Math.max(1, Math.ceil(duration / EDIT_LIMITS.punchPerSeconds)), shake: Math.max(1, Math.ceil(duration / EDIT_LIMITS.shakePerSeconds)) };
  const hitsInMinute = (/** @type {number} */ t) => soundEvents(shots, edit).filter((h) => Math.floor(h / 60) === Math.floor(t / 60)).length;
  const wordStarts = (o.words ?? []).map((w) => Number(w.start)).filter(Number.isFinite);
  const snap = (/** @type {number} */ t) => wordStarts.reduce((best, w) => (Math.abs(w - t) < Math.abs(best - t) && Math.abs(w - t) <= 0.8 ? w : best), t);

  /** Try a visual event at t: punch-in first, a shake when the punch cap or spacing refuses. @param {number} t */
  const addVisual = (t) => {
    const sc = sceneAt(t);
    if (!sc) return null;
    const e = entry(sc);
    if (e.punchIns.length < EDIT_LIMITS.punchPerScene && e.punchIns.every((/** @type {number} */ x) => Math.abs(x - t) >= EDIT_LIMITS.punchGap) && all("punchIns") < caps.punch) {
      e.punchIns.push(r3(t)); e.punchIns.sort((/** @type {number} */ a, /** @type {number} */ b) => a - b);
      return "punch";
    }
    if (e.shakes.length < EDIT_LIMITS.shakePerScene && e.shakes.every((/** @type {number} */ x) => Math.abs(x - t) >= EDIT_LIMITS.shakeGap) && all("shakes") < caps.shake) {
      e.shakes.push(r3(t)); e.shakes.sort((/** @type {number} */ a, /** @type {number} */ b) => a - b);
      return "shake";
    }
    return null;
  };
  /** @param {number} t @param {string} sound */
  const addHit = (t, sound) => {
    const sc = sceneAt(t);
    if (!sc) return false;
    const e = entry(sc);
    if (e.hits.length >= EDIT_LIMITS.hitsPerScene || e.hits.some((/** @type {any} */ h) => Math.abs(h.at - t) < EDIT_LIMITS.hitGap) || hitsInMinute(t) >= RETENTION.maxHitsPerMinute) return false;
    e.hits.push({ at: r3(t), sound }); e.hits.sort((/** @type {any} */ a, /** @type {any} */ b) => a.at - b.at);
    return true;
  };

  // The curiosity engine's planted questions (engine/src/curiosity.mjs) are beats too: a whoosh as the question
  // card opens and an impact where the film's own words answer it, so the viewer hears the gap open and close.
  const loopBeats = verifiedPlantedBeats(o.loops ?? [], duration);
  const moments = [...beatMoments(o.words ?? []), ...loopBeats].sort((a, b) => a.at - b.at);
  /** @type {{ at: number, kind: string, text: string, visual: string | null, hit: boolean }[]} */
  const placed = [];
  // 1. The beats at their word time: a push-in (unless a change is already there) and a sound hit.
  for (const m of moments) {
    const near = visualEvents(shots, edit).some((e) => Math.abs(e.at - m.at) <= RETENTION.beatWindow);
    const visual = near ? "existing" : addVisual(Math.max(m.at - 0.05, 0));
    const hit = addHit(m.at, m.sound);
    placed.push({ at: r1(m.at), kind: m.kind, text: m.text, visual, hit });
  }
  // 2. Every stretch over the limit gets evenly spaced changes, each snapped to a word start.
  /** @type {{ at: number, kind: string }[]} */
  const filled = [];
  for (let pass = 0; pass < 3; pass += 1) {
    let progressed = false;
    const times = visualEvents(shots, edit).map((e) => e.at);
    const edges = [0, ...times.filter((t) => t > 0 && t < duration), duration];
    for (let i = 1; i < edges.length; i += 1) {
      const a = edges[i - 1], b = edges[i], len = b - a;
      const limit = a < RETENTION.hookSeconds ? RETENTION.hookGapMax : RETENTION.gapMax;
      if (len <= limit) continue;
      const step = a < RETENTION.hookSeconds ? RETENTION.hookGapMax - 0.5 : RETENTION.gapTarget + 0.5;
      const k = Math.ceil(len / step) - 1;
      for (let j = 1; j <= k; j += 1) {
        const want = a + (len * j) / (k + 1);
        const t = snap(want);
        const kind = addVisual(t) ?? addVisual(want);
        if (kind) { filled.push({ at: r1(t), kind }); progressed = true; }
      }
    }
    if (!progressed) break;
  }
  return { edit, beats: placed, filled };
}

/**
 * The per-minute retention report and the gate.
 * @param {{ shots: any[], words?: any[], edit?: any, duration?: number, loops?: any[] }} o
 */
export function minuteRetentionReport(o) {
  const shots = (o.shots ?? []).filter((s) => s && Number.isFinite(Number(s.start)));
  const duration = o.duration ?? shots.reduce((m, s) => Math.max(m, Number(s.end) || 0), 0);
  const events = visualEvents(shots, o.edit);
  const sounds = soundEvents(shots, o.edit);
  // The curiosity engine's planted questions (engine/src/curiosity.mjs) are beats too: a whoosh as the question
  // card opens and an impact where the film's own words answer it, so the viewer hears the gap open and close.
  const loopBeats = verifiedPlantedBeats(o.loops ?? [], duration);
  const moments = [...beatMoments(o.words ?? []), ...loopBeats].sort((a, b) => a.at - b.at);
  const covered = (/** @type {number} */ at) => events.some((e) => Math.abs(e.at - at) <= RETENTION.beatWindow) || sounds.some((h) => Math.abs(h - at) <= RETENTION.beatWindow);
  const whole = gapsOf(events.map((e) => e.at), duration, RETENTION.gapMax);
  // Minutes; a tail under 15 s is folded into the minute before it.
  /** @type {[number, number][]} */
  const slots = [];
  for (let s = 0; s < duration; s += 60) slots.push([s, Math.min(duration, s + 60)]);
  if (slots.length > 1 && slots[slots.length - 1][1] - slots[slots.length - 1][0] < 15) { const t = /** @type {[number, number]} */ (slots.pop()); slots[slots.length - 1][1] = t[1]; }
  const minutes = slots.map(([from, to], idx) => {
    const sec = to - from;
    const inside = events.filter((e) => e.at >= from && e.at < to);
    const cuts = inside.filter((e) => e.kind === "cut" || e.kind === "graphic").length;
    const gaps = gapsOf([from, ...inside.map((e) => e.at)].map((t) => t - from).filter((t) => t > 0), sec, RETENTION.gapMax);
    const mom = moments.filter((m) => m.at >= from && m.at < to);
    const beatShare = mom.length ? mom.filter((m) => covered(m.at)).length / mom.length : 1;
    const hits = sounds.filter((h) => h >= from && h < to).length;
    const perMinute = (inside.length / sec) * 60;
    const gapPart = 40 * clamp(1 - (gaps.longest - RETENTION.gapTarget) / 7);
    const densityPart = 30 * clamp(perMinute / 10);
    const beatPart = 20 * beatShare;
    const soundPart = 10 * clamp(hits / Math.max(1, Math.round(sec / 20)));
    return {
      minute: idx + 1, from: r1(from), to: r1(to), changes: inside.length, changesPerMinute: r1(perMinute), cutsPerMinute: r1((cuts / sec) * 60),
      punchIns: inside.filter((e) => e.kind === "punch" || e.kind === "shake").length, hits, longestGapSeconds: gaps.longest,
      beats: mom.length, beatsCovered: mom.filter((m) => covered(m.at)).length,
      score: Math.round(gapPart + densityPart + beatPart + soundPart),
    };
  });
  const hook = hookStrength({ shots, words: o.words ?? [], edit: o.edit, duration });
  const score = minutes.length ? Math.round(minutes.reduce((n, m) => n + m.score * (m.to - m.from), 0) / minutes.reduce((n, m) => n + (m.to - m.from), 0)) : 0;
  const maxCuts = minutes.reduce((m, x) => Math.max(m, x.cutsPerMinute), 0);
  /** @type {{ rule: string, detail: string }[]} */
  const misses = [];
  if (!hook.ok) misses.push({ rule: "retention.first30", detail: `the first 30 s score ${hook.strength}/100 (floor ${RETENTION.gateFirst30}): longest gap ${hook.longestGapSeconds} s, ${hook.cardSeconds} s of cards (${Math.round(hook.cardShare * 100)} %, limit ${Math.round(RETENTION.hookCardShare * 100)} %), ${hook.slowStillSeconds} s of slow stills${hook.teasesClimax && hook.coldOpenAt === null ? ", the climax is teased but not shown in the first 10 s" : ""}${hook.pictureUnderDisasterWord ? "" : ", a page of plans is on screen when the voice says the disaster"}` });
  if (whole.longest > RETENTION.gateGapSeconds) misses.push({ rule: "retention.gap", detail: `${whole.longest} s with no visual change (limit ${RETENTION.gateGapSeconds} s): ${whole.gaps.filter((g) => g.seconds > RETENTION.gateGapSeconds).map((g) => `${g.from}-${g.to}`).join(", ")}` });
  for (const m of minutes) if (m.score < RETENTION.gateMinuteScore) misses.push({ rule: "retention.minute", detail: `minute ${m.minute} scores ${m.score}/100 (floor ${RETENTION.gateMinuteScore}); longest gap ${m.longestGapSeconds} s, ${m.changesPerMinute} changes/min` });
  /** @type {{ rule: string, detail: string }[]} */
  const warnings = [];
  if (maxCuts > RETENTION.blockCutsPerMinute) misses.push({ rule: "retention.cuts", detail: `${maxCuts} cuts in one minute (limit ${RETENTION.blockCutsPerMinute}); use moves, not more cuts` });
  else if (maxCuts > RETENTION.maxCutsPerMinute) warnings.push({ rule: "retention.cuts", detail: `${maxCuts} cuts in one minute (the house wants at most ${RETENTION.maxCutsPerMinute}); longer shots with moves, not more cuts` });
  return {
    durationSeconds: r1(duration), score, scoreKind: "planned-edit-heuristic", audienceRetention: null,
    longestStaticGapSeconds: whole.longest, gapsOverLimit: whole.gaps,
    changesPerMinute: duration ? r1((events.length / duration) * 60) : 0,
    beats: { total: moments.length, covered: moments.filter((m) => covered(m.at)).length },
    first30: hook, minutes, misses, warnings, ok: misses.length === 0,
    limits: { gapTarget: RETENTION.gapTarget, gapMax: RETENTION.gapMax, gateGapSeconds: RETENTION.gateGapSeconds, maxCutsPerMinute: RETENTION.maxCutsPerMinute },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// W16 long-form: why viewers stay through a 20-40 minute film, measured per minute (docs/research/RETENTION_LONGFORM.md).
// The numbers come from the same holding rules that apply them (engine/src/holding.mjs); nothing is a second planner.
// ---------------------------------------------------------------------------------------------------------------
import { HOUSE_HOLD, rehookEvents, longestWithoutRehook, MECHANISM_TYPES } from "./holding.mjs";
import { identifyLoops } from "./open-loops.mjs";

/** Sentences that explain: the "value moments" a viewer keeps watching for (derived from the owner's words only). */
const EXPLAINS = /\b(because|the reason|that is why|that's why|which means|that means|turns out|was caused|caused by|as a result|the answer|in other words|what happened (was|next)|here is how|this is how)\b/i;
const norm2 = (/** @type {string} */ t) => String(t ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** True when the film opens on a line the owner says again later (the cold-open teaser, engine/src/teaser-voice.mjs). @param {any[]} scenes */
export function teaserOpens(scenes) {
  const first = scenes?.[0];
  const head = norm2(first?.narration ?? first?.text ?? "");
  if (!head || Number(first.end) - Number(first.start) > 12) return false;
  return scenes.slice(1).some((sc) => norm2(sc.narration ?? sc.text ?? "").includes(head));
}

/**
 * The long-form retention report: re-hook rhythm, chapter rhythm, a "how it failed" picture per chapter, the cold-open
 * teaser, the takeaway and the end-screen space. `ok` is false only for a stretch longer than TWICE the re-hook limit
 * (a hole the rules could not fill); everything else is advice. It adds a check, never relaxes one.
 * @param {{ shots: any[], scenes?: any[], chapters?: { at: number, title?: string }[], duration?: number, endScreenSeconds?: number, rehookEvery?: number }} o
 */
export function longformReport(o) {
  const shots = (o.shots ?? []).filter((s) => s && Number.isFinite(Number(s.start)));
  const duration = o.duration ?? shots.reduce((m, s) => Math.max(m, Number(s.end) || 0), 0);
  const limit = o.rehookEvery ?? HOUSE_HOLD.rehookEvery;
  const endSeconds = o.endScreenSeconds ?? HOUSE_HOLD.endScreenSeconds;
  const minutes = Math.max(duration / 60, 1 / 60);
  const body = Math.max(0, duration - endSeconds);
  const events = rehookEvents(shots, o.scenes ?? []).filter((e) => e.at < body);
  const longest = longestWithoutRehook(events, body);
  const chapters = (o.chapters ?? []).filter((c) => Number.isFinite(Number(c.at))).sort((a, b) => Number(a.at) - Number(b.at));
  const turns = [0, ...chapters.map((c) => Number(c.at)), duration];
  const longestChapter = Math.max(...turns.slice(1).map((t, i) => t - turns[i]));
  const mech = chapters.map((c, i) => {
    const to = i + 1 < chapters.length ? Number(chapters[i + 1].at) : duration;
    return shots.some((s) => s.start >= Number(c.at) && s.start < to && (MECHANISM_TYPES.includes(s.type) || s.template === "mechanism"));
  });
  const disaster = /\b(collaps\w*|fell|fall\w*|burn\w*|fire|smoke|flood\w*|wreck\w*|ruin\w*|crash\w*|explo\w*|sank|sink\w*|debris|rubble)\b/i;
  const teaser = teaserOpens(o.scenes ?? []) || shots.some((s) => s.start < 8 && (s.boss === "flash-forward" || (disaster.test(String(s.subject ?? "")) && !CARDLIKE.has(s.type))));
  const takeaway = shots.some((s) => s.boss === "hold-takeaway") || shots.some((s) => s.type === "kinetic-type" && s.start >= body - 14 && s.start < body);
  const endClear = !shots.some((s) => s.start >= body + 1 && CARDLIKE.has(s.type) && s.type !== "black");
  const mechShare = mech.length ? mech.filter(Boolean).length / mech.length : 1;
  const rehookPart = 40 * clamp(1 - (longest.seconds - limit) / limit);
  const score = Math.round(rehookPart + 20 * mechShare + 15 * Number(teaser) + 15 * Number(takeaway) + 10 * Number(endClear));
  /** @type {{ rule: string, detail: string }[]} */ const misses = [];
  if (longest.seconds > 2 * limit) misses.push({ rule: "retention.rehook", detail: `${Math.round(longest.seconds)} s from ${Math.round(longest.from)} s with no re-hook (a chapter card, graphic, loop marker or question); the limit is ${limit} s and a stretch over ${2 * limit} s stops the film` });
  // Open loops (a question or promise and its answer) and value moments (a sentence that explains), from the words alone.
  const loops = identifyLoops(o.scenes ?? []);
  const paid = loops.filter((l) => l.paid && l.paidAt !== null);
  const waits = paid.map((l) => /** @type {number} */ (l.paidAt) - l.openedAt).sort((a, b) => a - b);
  const sentences = (o.scenes ?? []).flatMap((sc) => String(sc.narration ?? sc.text ?? "").split(/(?<=[.!?])\s+/)).filter(Boolean);
  const value = sentences.filter((x) => EXPLAINS.test(x)).length;
  const advice = [];
  if (loops.length - paid.length > 0) advice.push(`${loops.length - paid.length} open loop(s) are never paid off in the narration`);
  if (longest.seconds > limit) advice.push(`a ${Math.round(longest.seconds)} s stretch from ${Math.round(longest.from)} s has no re-hook (limit ${limit} s)`);
  if (!teaser) advice.push("the first 8 s do not show the disaster (no cold-open teaser)");
  if (!takeaway) advice.push("no takeaway card before the end-screen area");
  mech.forEach((ok, i) => { if (!ok) advice.push(`chapter "${chapters[i].title ?? i + 1}" at ${Math.round(Number(chapters[i].at))} s has no how-it-failed picture`); });
  return {
    score, scoreKind: "planned-edit-heuristic", audienceRetention: null, rehook: { events: events.length, perMinute: r1(events.length / minutes), longestSeconds: r1(longest.seconds), from: r1(longest.from), limit },
    chapters: { count: chapters.length, perMinute: r1(chapters.length / minutes), longestSeconds: r1(longestChapter) },
    mechanism: { chapters: chapters.length, covered: mech.filter(Boolean).length },
    loops: { opened: loops.length, paid: paid.length, perMinute: r1(loops.length / minutes), medianPaySeconds: waits.length ? r1(waits[Math.floor(waits.length / 2)]) : null, longestOpenSeconds: waits.length ? r1(waits[waits.length - 1]) : null },
    valueMoments: { count: value, perMinute: r1(value / minutes) }, teaser, takeaway, endClear, advice, misses, ok: misses.length === 0,
  };
}

/**
 * Review the visual under an opening disaster word. A lexical match to a later
 * disaster picture does not establish the same event, location or chronology.
 * Never replace the existing shot on that evidence: a real film may contain
 * comparisons to other failures, and an archive's metadata is not a shot review.
 * @param {{ shots: any[], words: any[] }} o
 */
export function echoDisasterPicture(o) {
  const shots = (o.shots ?? []).map((s) => ({ ...s }));
  const H = RETENTION.hookSeconds;
  const dw = (o.words ?? []).find((w) => Number.isFinite(w.start) && w.start >= 0 && w.start < H && DISASTER_WORD.test(norm(w.text)));
  if (!dw) return { shots, echoed: null, review: null };
  const at = Number(dw.start);
  const k = shots.findIndex((s) => Number(s.start) <= at && Number(s.end) > at);
  if (k >= 0 && !isDocument(shots[k]) && !CARDLIKE.has(String(shots[k].type))) return { shots, echoed: null, review: null };
  const was = shots[k];
  // Candidate IDs are for human/editor review ONLY; not approved assets.
  const candidates = shots.filter((s, i) => i !== k && !CARDLIKE.has(String(s.type)) && !isDocument(s) && DISASTER.test(said(s)))
    .map(s => ({ shot: s.id ?? null, start: Number(s.start), subject: String(s.subject ?? "").slice(0, 120) })).slice(0, 5);
  return { shots, echoed: null, review: { at: r1(at), word: String(dw.text), shot: was?.id ?? null, candidates,
    reason: "Verify the same event, location, and spoken phase before replacing the opening picture; a disaster keyword is not source evidence." } };
}
