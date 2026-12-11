/**
 * W19: the judge that needs no model and no network: a score from what the renderer and the gates MEASURED in the
 * finished film (render/film.clips-report.json, film.report.json, film.proof.json, film.sound-score.json, the master
 * gate, the timeline). It is the floor under every other judge: when Gemini cannot read the film and no vision model
 * answers, this is still a real 0-10 score, labelled MEASURED_LABEL ("measured, not watched"), and when a vision model
 * did look, the final score is the lower of the two (a film made of text cards cannot score 7 because its plan looked
 * fine). Pure: facts in, score and fix orders out. The caps are my opinion of the genre, calibrated on two real films the
 * Boss watched (Hyatt runs 48623848529 ~1/10: all text cards; 48670780051 ~3/10: grey scans, repeats; see the test).
 */
import { filmRecipe } from "./film-recipe.mjs";
import { atLeast, rangeScore } from "./frame-judge.mjs";
import { msg } from "./messages.mjs";

export const MEASURED_LABEL = "measured, not watched";
const clamp = (/** @type {number} */ v, lo = 0, hi = 10) => Math.max(lo, Math.min(hi, v));
const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const num = (/** @type {any} */ v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const WEIGHT = Object.freeze({ pictures: 2, cards: 2, pictureWord: 2, variety: 1.5, motion: 1, hook: 1.5, mechanism: 1, sound: 1, integrity: 1.5 });
const NOT_PICTURE = new Set(["title", "quote", "document", "kinetic-type", "diagram", "timeline", "map"]);

/**
 * Collect the numbers from the run's own files (any may be missing: a fact that is not there stays null, never zero).
 * @param {{ clips?: any, report?: any, proof?: any, sound?: any, gate?: any, timeline?: any }} f
 */
export function measuredFacts(f) {
  const c = f.clips ?? {}, rep = f.report ?? {};
  const seconds = num(rep.durationSeconds) ?? num(f.timeline?.durationSeconds) ?? null;
  const repShots = Array.isArray(rep.shots) ? rep.shots : [];
  const cardSecs = num(c.cardSeconds) ?? (repShots.length ? repShots.filter((/** @type {any} */ s) => s.type === "card").reduce((/** @type {number} */ a, /** @type {any} */ s) => a + (s.end - s.start), 0) : null);
  const picSecs = c.stillSeconds !== undefined || c.movingSeconds !== undefined ? (num(c.stillSeconds) ?? 0) + (num(c.movingSeconds) ?? 0) : repShots.length ? repShots.filter((/** @type {any} */ s) => s.type === "clip").reduce((/** @type {number} */ a, /** @type {any} */ s) => a + (s.end - s.start), 0) : null;
  const proof = (/** @type {string} */ id) => { const n = (f.proof?.numbers ?? []).find((/** @type {any} */ x) => x.id === id); return n && n.ok !== null && num(n.value) !== null ? Number(n.value) : null; };
  const crit = f.gate?.critic?.measures ?? {};
  const pictures = num(c.pictures);
  return {
    seconds,
    cardShare: seconds && cardSecs !== null ? cardSecs / seconds : null,
    pictureShare: seconds && picSecs !== null ? picSecs / seconds : null,
    graphicShare: seconds && num(c.graphicSeconds) !== null ? Number(c.graphicSeconds) / seconds : null,
    distinct: pictures ? Number(c.distinct) / pictures : null,
    repeatShare: pictures ? Number(c.returnsInWindow ?? 0) / pictures : null,
    maxUses: pictures ? num(c.maxUses) : null,
    pictures,
    namesSubject: proof("namesSubject"),
    freezes: proof("freezes"),
    blackFrames: proof("blackFrames"),
    cutsFirst30: proof("firstThirtyCuts") ?? num(crit.cutsIn30),
    firstShot: num(crit.firstShot),
    sound: num(f.sound?.score),
    gate: typeof f.gate?.verdict === "string" ? f.gate.verdict : null,
    critic: typeof f.gate?.critic?.verdict === "string" ? f.gate.critic.verdict : null,
    samePictures: num(crit.samePictures),
    unfilled: num(crit.unfilledShots),
  };
}

/**
 * @param {ReturnType<typeof measuredFacts>} k
 * @param {{ recipe?: ReturnType<typeof filmRecipe>, cardShots?: string[], repeatShots?: string[] }} [o] shot ids for the fix orders
 */
export function measuredJudge(k, o = {}) {
  const recipe = o.recipe ?? filmRecipe();
  /** @type {Record<string, number | null>} */
  const s = {};
  s.pictures = k.pictureShare === null ? null : atLeast(k.pictureShare, 0.6);
  s.cards = k.cardShare === null ? null : clamp(10 - 25 * Math.max(0, k.cardShare - 0.12));
  s.pictureWord = k.namesSubject === null ? null : atLeast(k.namesSubject, 0.9);
  s.variety = k.distinct === null ? null : (atLeast(k.distinct, 0.9) + clamp(10 - 12 * (k.repeatShare ?? 0)) + clamp(10 - 2 * Math.max(0, (k.maxUses ?? 0) - 2))) / 3;
  s.motion = k.freezes === null ? null : clamp(10 - 1.5 * k.freezes);
  s.hook = k.cutsFirst30 === null ? null : (atLeast(k.cutsFirst30, recipe.hook.cutsFirst30.lo) * 2 + (k.firstShot === null ? 7 : clamp(10 - 1.2 * Math.max(0, k.firstShot - 6)))) / 3;
  s.mechanism = k.graphicShare === null ? null : rangeScore(k.graphicShare, recipe.graphics);
  s.sound = k.sound === null ? null : clamp(k.sound);
  s.integrity = k.gate === null && k.critic === null && k.blackFrames === null ? null
    : (k.gate === "block" ? 0 : k.critic === "block" ? 3 : 10) * 0.7 + (k.blackFrames === null ? 10 : clamp(10 - 2 * k.blackFrames)) * 0.3;
  const ids = /** @type {(keyof typeof WEIGHT)[]} */ (Object.keys(WEIGHT));
  const have = ids.filter((id) => s[id] !== null && s[id] !== undefined);
  const mean = have.length >= 4 ? have.reduce((a, id) => a + /** @type {number} */ (s[id]) * WEIGHT[id], 0) / have.reduce((a, id) => a + WEIGHT[id], 0) : null;
  /** @type {{ id: string, cap: number, why: string }[]} */
  const caps = [];
  if (k.pictureShare !== null) caps.push({ id: "pictures", cap: 1 + 10 * k.pictureShare, why: `only ${Math.round(k.pictureShare * 100)}% of the film is real pictures` });
  if (k.cardShare !== null) caps.push({ id: "cards", cap: 10 - 12 * k.cardShare, why: `${Math.round(k.cardShare * 100)}% of the film is plain text cards` });
  if (k.namesSubject !== null) caps.push({ id: "pictureWord", cap: 3 + (20 / 3) * k.namesSubject, why: `${Math.round(k.namesSubject * 100)}% of the pictures show what is said over them` });
  if (k.repeatShare !== null && k.repeatShare > 0.4) caps.push({ id: "variety", cap: 4.5, why: `${Math.round(k.repeatShare * 100)}% of the pictures return within a minute` });
  const ceiling = caps.length ? r1(clamp(Math.min(...caps.map((c) => c.cap)))) : 10;
  const score = mean === null ? null : r1(Math.min(mean, ceiling));
  const binding = caps.filter((c) => c.cap < (mean ?? 10)).sort((a, b) => a.cap - b.cap);
  /** @type {any[]} */
  const fixOrders = [];
  const order = (/** @type {string} */ dimension, /** @type {string} */ action, /** @type {string[]} */ shots, /** @type {boolean} */ auto, /** @type {string} */ en, /** @type {string} */ bn) => ({ dimension, action, shots: shots.slice(0, 40), from: 0, to: 0, auto, change: { en, bn } });
  if (o.cardShots?.length && (s.cards ?? 10) < 8) fixOrders.push(order("pictureWord", "repick", o.cardShots, true, `${o.cardShots.length} shot(s) are plain text cards where a picture was planned: give each a real picture.`, `${o.cardShots.length}টি শটে ছবির জায়গায় শুধু লেখার কার্ড আছে: প্রতিটিতে আসল ছবি দিন।`));
  if (o.repeatShots?.length && (s.variety ?? 10) < 8) fixOrders.push(order("variety", "repick", o.repeatShots, true, `The same picture returns: replace the repeats in ${o.repeatShots.slice(0, 12).join(", ")}.`, `একই ছবি বারবার আসছে: ${o.repeatShots.slice(0, 12).join(", ")} এর পুনরাবৃত্তি বদলান।`));
  return {
    score, basis: MEASURED_LABEL, ready: false, ceiling, caps: binding, mean: mean === null ? null : r1(mean),
    dimensions: ids.map((id) => ({ id, score: s[id] === null || s[id] === undefined ? null : r1(/** @type {number} */ (s[id])) })),
    fixOrders,
  };
}

/** The ids of shots that were planned as pictures but rendered as text cards, and of repeated picture sources. @param {{ report?: any, timeline?: any }} f */
export function measuredShotLists(f) {
  const shots = Array.isArray(f.report?.shots) ? f.report.shots : [];
  const planned = new Map((f.timeline?.video ?? []).map((/** @type {any} */ v) => [v.id, v]));
  const cardShots = shots.filter((/** @type {any} */ s) => s.type === "card" && !NOT_PICTURE.has(String(s.shotType ?? planned.get(s.id)?.shotType ?? ""))).map((/** @type {any} */ s) => s.id);
  const uses = new Map();
  for (const v of f.timeline?.video ?? []) {
    const rendered = shots.find((/** @type {any} */ s) => s.id === v.id);
    if (rendered?.type !== "clip" || NOT_PICTURE.has(String(v.shotType))) continue;
    const key = String(v.url || v.sourcePageUrl || "").replace(/[?#].*$/, "");
    if (key) uses.set(key, [...(uses.get(key) ?? []), v.id]);
  }
  const repeatShots = [...uses.values()].filter((l) => l.length > 2).flatMap((l) => l.slice(2));
  return { cardShots, repeatShots };
}

/**
 * The final judgement of the frame judge: the plan-and-pixels score (judgeFrames) held under the measured ceiling.
 * With fewer than 5 frames read by a vision model the film was NOT watched and the record says so (`basis`).
 * @param {any} judged the result of judgeFrames @param {ReturnType<typeof measuredJudge>} m @param {number} eyesRead frames a vision model answered for
 */
export function combineJudges(judged, m, eyesRead) {
  const watched = eyesRead >= 5;
  const basis = watched ? "watched by a vision model, held under the measured facts" : MEASURED_LABEL;
  const lower = (/** @type {number | null} */ a, /** @type {number | null | undefined} */ b) => (a === null ? (b ?? null) : b === null || b === undefined ? a : r1(Math.min(a, b)));
  /** @type {Map<string, number | null>} */
  const byId = new Map(m.dimensions.map((d) => [d.id, d.score]));
  const alias = { textPages: "cards" };
  const dimensions = judged.dimensions.map((/** @type {any} */ d) => {
    const mine = byId.get(/** @type {string} */ ((/** @type {any} */ (alias))[d.id] ?? d.id));
    return mine === undefined ? d : { ...d, score: lower(d.score, mine), measure: mine !== null && (d.score === null || mine < d.score) ? `${d.measure} [measured: ${mine}/10]` : d.measure };
  });
  const score = lower(judged.score, m.score);
  const weak = dimensions.filter((/** @type {any} */ d) => d.score !== null && d.score < 5);
  const capWeak = m.caps.slice(0, 2).map((c) => ({ dimension: c.id === "cards" ? "textPages" : c.id, score: r1(c.cap), text: msg("judge.cap", { why: c.why, cap: String(r1(c.cap)) }) }));
  const weaknesses = [...capWeak, ...judged.weaknesses].slice(0, 3);
  return {
    ...judged, score, ready: score !== null && score >= 8 && weak.length === 0 && m.ceiling >= 8, basis, dimensions, weaknesses,
    measured: Math.max(judged.measured, m.dimensions.filter((d) => d.score !== null).length),
    fixOrders: [...(m.caps.length ? m.fixOrders : []), ...judged.fixOrders],
    measuredJudge: { score: m.score, ceiling: m.ceiling, caps: m.caps, eyesRead },
  };
}
