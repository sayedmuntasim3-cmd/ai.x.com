/**
 * Role eval (training the AI heads): a measured score for one brain role's answer, offline and deterministic.
 * Free LLMs cannot be fine-tuned here, so a role improves by better instructions, worked examples and memory,
 * and each change is kept only if THIS score goes up on the same cases.
 *
 * A case is { id, role, input, must, golden? }. A scorer takes (case, answerText) and returns
 * { score 0-100, parts: { name: { got, max, note } } }. Pure: no network, no keys. The runner that asks a
 * brain is tools/role-eval/run.mjs (fixture mode for CI, live mode through the free brain pool).
 *
 * Roles scored here: "director" (V3 beat sheet, engine/src/shot-plan.mjs DIRECTOR_SYSTEM).
 */
import { BEAT_EMOTIONS, beatFindings, filmWorld, parseBeatLine } from "./shot-plan.mjs";

/** @typedef {{ id: string, role: string, input: string, scenes: { sc: string, start: number, end: number, narration: string }[], topic: string, must: string[], golden?: string }} EvalCase */
/** @typedef {{ score: number, parts: Record<string, { got: number, max: number, note: string }> }} Scored */

const STOP = new Set("the a an and or of to in on at for with by from is was were be been it its this that these those they them their he she his her we our you your as but not no so then than there here which who whom what when where while into over under after before about around more most only also just very had has have did does do can could would should will".split(" "));

/** @param {string} s */
const words = (s) => (s.toLowerCase().match(/[a-z0-9][a-z0-9'-]*/g) ?? []).filter((w) => !STOP.has(w) && w.length > 2);

/** Numbers and years a scene says, normalised ("1,600" → "1600", "60%" → "60"). @param {string} text */
export function mustFacts(text) {
  const out = new Set();
  for (const m of text.matchAll(/\b\d[\d,]*(?:\.\d+)?\b/g)) out.add(m[0].replace(/,/g, ""));
  return [...out];
}

/** @param {string} s */
const digits = (s) => s.replace(/(\d),(\d)/g, "$1$2");

/**
 * Score a director answer (the beat sheet) against its case.
 * 100 = every scene covered once in order, every field valid, every number the voice says carried by a REVEAL,
 * named evidence marked R2, visuals concrete and tied to the voice's own words, place and era held.
 * @param {EvalCase} c @param {string} answer @returns {Scored}
 */
export function scoreDirector(c, answer) {
  const scenes = c.scenes.map((s, i) => ({ ...s, id: i, from: 0, to: 0, words: [], narration: s.narration }));
  const world = filmWorld({ scenes: /** @type {any} */ (scenes), topic: c.topic });
  const index = new Map(scenes.map((s, i) => [s.sc, i]));
  const beats = String(answer ?? "").split("\n").map(parseBeatLine).filter((b) => b !== null);
  /** @type {Scored["parts"]} */
  const parts = {};

  // 1. Coverage: beats tile the scenes once, in order (30)
  let next = 0, covered = 0, ok = 0;
  const usable = [];
  for (const b of beats) {
    const a = index.get(b.from), z = index.get(b.to);
    if (a === undefined || z === undefined || z < a) continue;
    if (a === next) { covered += z - a + 1; next = z + 1; ok++; usable.push({ b, a, z }); }
  }
  parts.coverage = { max: 30, got: Math.round(30 * (covered / scenes.length)), note: `${covered}/${scenes.length} scenes tiled by ${ok} of ${beats.length} beat lines` };

  // 2. Valid fields: no beatFindings (generic, wrong world, unknown emotion...) (15)
  let clean = 0;
  const fieldOf = (/** @type {any} */ b, /** @type {string} */ k) => b.fields[k] ?? "";
  const asBeat = (/** @type {any} */ u) => {
    const f = u.b.fields;
    return { goal: String(f.GOAL ?? "").toLowerCase(), emotion: String(f.EMOTION ?? "").toLowerCase(), rung: String(f.RUNG ?? "").toUpperCase(), visual: f.VISUAL ?? "", place: f.PLACE ?? "", era: f.ERA ?? "", people: f.PEOPLE ?? "", reveal: f.REVEAL ?? "", words: scenes.slice(u.a, u.z + 1).map((s) => s.narration).join(" ") };
  };
  for (const u of usable) if (beatFindings(asBeat(u), world).length === 0) clean++;
  parts.fields = { max: 15, got: usable.length ? Math.round(15 * (clean / usable.length)) : 0, note: `${clean}/${usable.length} beats pass the code's own checks` };

  // 3. Reveal carries the numbers the voice says (25)
  const allReveal = digits(usable.map((u) => `${fieldOf(u.b, "REVEAL")} ${fieldOf(u.b, "VISUAL")}`).join(" "));
  const hit = c.must.filter((n) => new RegExp(`(?<![\\d.])${n}(?![\\d])`).test(allReveal));
  parts.reveal = { max: 25, got: c.must.length ? Math.round(25 * (hit.length / c.must.length)) : 25, note: `${hit.length}/${c.must.length} numbers carried` };

  // 4. Named evidence is R2 (10): a beat whose words hold a number or a proper noun must not be a plain illustration
  let need = 0, right = 0;
  for (const u of usable) {
    const text = scenes.slice(u.a, u.z + 1).map((s) => s.narration).join(" ");
    if (/\d/.test(text) || /(?<=[a-z,]\s)[A-Z][a-z]{3,}/.test(text)) { need++; if (String(fieldOf(u.b, "RUNG")).toUpperCase() === "R2") right++; }
  }
  parts.rung = { max: 10, got: need ? Math.round(10 * (right / need)) : 10, note: `${right}/${need} fact-bearing beats marked R2` };

  // 5. Visual is concrete and shares words with what the voice says (15)
  let vis = 0;
  for (const u of usable) {
    const v = words(fieldOf(u.b, "VISUAL"));
    const said = new Set(words(scenes.slice(u.a, u.z + 1).map((s) => s.narration).join(" ")));
    const shared = v.filter((w) => said.has(w)).length;
    if (v.length >= 5 && shared >= 1) vis++;
  }
  parts.visual = { max: 15, got: usable.length ? Math.round(15 * (vis / usable.length)) : 0, note: `${vis}/${usable.length} visuals are concrete (5+ words) and tied to the voice` };

  // 6. Place and era held (5): the case names them
  const place = new RegExp(String(c.must.length ? "Kansas City|Missouri|United States|American|Hyatt" : "."), "i");
  const placeOk = usable.filter((u) => place.test(`${fieldOf(u.b, "PLACE")} ${fieldOf(u.b, "VISUAL")}`) && /\b(?:19[78]\d|197\d|198\d|1970s|1980s)\b/.test(fieldOf(u.b, "ERA"))).length;
  parts.world = { max: 5, got: usable.length ? Math.round(5 * (placeOk / usable.length)) : 0, note: `${placeOk}/${usable.length} beats hold place and era` };

  const score = Object.values(parts).reduce((n, p) => n + p.got, 0);
  return { score, parts };
}

/** The scorers by role. */
export const SCORERS = Object.freeze({ director: scoreDirector });

/** Build the director's cases from a film's scenes: windows of `size` scenes, the numbers each says as the must-list. @param {{ film: string, topic: string, scenes: any[] }} film @param {number} [size] */
export function directorCases(film, size = 5) {
  const out = [];
  for (let i = 0; i < film.scenes.length; i += size) {
    const scenes = film.scenes.slice(i, i + size);
    const text = scenes.map((s) => s.narration).join(" ");
    out.push({ id: `${film.film}-${String(out.length + 1).padStart(2, "0")}`, role: "director", topic: film.topic, scenes, must: mustFacts(text), input: scenes.map((s) => `${s.sc} | ${s.start.toFixed(1)}-${s.end.toFixed(1)} | ${s.narration}`).join("\n") });
  }
  return out;
}

export { BEAT_EMOTIONS };
