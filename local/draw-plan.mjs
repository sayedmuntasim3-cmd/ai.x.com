// @ts-check
/**
 * The drawing plan of a script nobody planned by hand: boxes that lead to one another ("steps"), a thing and its reasons, parts or
 * effects ("parts") and the safeguards that held or failed ("barriers"), for the lines no photograph can show. A hand-written
 * <script>.visuals.json is never replaced.
 *
 * A free large brain proposes (8,000 to 20,000 tokens for a 22-minute script); code decides: a box stays only when the voice says its
 * words in the sentence it names, with its "not" kept. What code refused goes back once to be mended, and the brain judges what is
 * left. Our own small brain never does this stage (local/own-brain.mjs knows no "VP"): of 22 passages it answered one, wrongly.
 * The film's laws (render/visual-plan.mjs, render/film-laws.mjs) still choose where a drawing may stand.
 */
export const DRAW_STAGE = "VP";
export const PLAN = `You are the graphics editor of an engineering documentary. You get its narration as numbered sentences. Choose the few places where a simple box drawing explains the engineering better than any photograph: how one thing physically caused the next, the real reasons for something, what a thing does, which safeguards failed.
Kinds:
"steps": 3 or 4 boxes; each box physically or directly CAUSES the next one, in the order told.
"parts": a head and 2 to 4 boxes. The head is a question or a class that every box answers in the same way ("Why it was cheaper": "Less steel", "Quicker to build").
"barriers": 2 to 4 real safeguards (a test, a rule, an alarm, a repair, a warning) that the narration says worked ("held": true) or failed, were cancelled, missing or ignored ("held": false); at least one failed.
Good: steps "Drains clogged" > "Water pressure rose" > "Slab lifted". parts "Three jobs of a dam": "Stores water", "Makes power", "Stops floods". barriers "Phone lines" false, "Radio" false, "Sirens" true.
Bad, never do this: a head that is a phrase out of a sentence ("It was water", "Answer turned out"); a reason that is no reason ("Why it collapsed": "Corrosion not a factor"); steps that only happen after one another ("Cars crept forward" > "Bridge fell"); "bad event" as a safeguard; two sentences that say the same; anything a viewer cannot understand without hearing the voice.
Every box: 2 to 4 words, at most 28 characters, a clear label in the narration's OWN words, never a synonym or summary of yours; "s" is the number of the sentence that says it (a noun may come from the sentence just before when "s" says "it"). Keep "no" or "not" if the sentence denies something. All sentences of one drawing lie within 6 of each other, numbers going upward. Skip scenes, feelings, questions and talk to the viewer.
Think about each candidate and send only those you would put on air. None is a good answer.
Answer with JSON only: {"d":[{"k":"steps","boxes":[{"t":"Water seeps in","s":12}]},{"k":"parts","head":{"t":"Why it leaked","s":3},"boxes":[{"t":"Cracked rock","s":4}]},{"k":"barriers","boxes":[{"t":"Radio","s":40,"held":false}]}]}`;
/** The second look, at every drawing that passed the code. */
export const JUDGE = `You are the chief editor of an engineering documentary and decide which drawings go on air. For each one you get the words the voice says and the drawing, written as text: "→" is an arrow, "HEAD: a ; b" is a head with its boxes, ✗ is a safeguard struck out as failed, ✓ one that worked.
Give marks from 0 to 10. 9 or 10: true in every arrow, box and tick, clear at once without the voice, and it explains something about the engineering. 5 or less when any one of these holds: an arrow A → B where A did not cause B; a box that does not answer the head or is not of the same sort as the others; a head that is a scrap of a sentence; a tick or cross on something that is no safeguard; it only retells what happened; it says the opposite of the voice or more than the voice. A drawing may leave things out: that is no fault.
Answer with JSON only: {"v":[{"i":0,"mark":7,"why":"few words"}]}`;
export const ON_AIR = 8;
/** One chance to mend: most refusals are only a label that is too long. */
export const MEND = `You mend drawings that were refused. For each you get the sentences the voice says, the drawing and what was wrong. Send it back mended, in the same JSON form and with the same kind, or leave it out when it cannot be mended truthfully. Every box: 1 to 4 words, at most 28 characters, a label with no small word at its end, in the narration's own words from the sentence whose number it carries. "steps" 3 or 4 boxes, "parts" a head and 2 to 4 boxes, "barriers" 2 to 4 boxes with "held". Sentence numbers go upward and lie within 6.
Answer with JSON only: {"d":[...]}`;

const LITTLE = new Set("a an the of to in on at by for and or as is was were are be been had has have it its from with into that this than then so".split(" "));
const words = (/** @type {string} */ s) => s.toLowerCase().replace(/[^a-z0-9'\s-]/g, " ").replace(/-/g, " ").split(/\s+/).map((w) => w.replace(/^'+|'s?$|'+$/g, "")).filter(Boolean);
const heavy = (/** @type {string} */ s) => words(s).filter((w) => !LITTLE.has(w));
/** The same word in another form: "sagged" and "sagging", "pump" and "pumps". @param {string} a @param {string} b */
const same = (a, b) => { const n = Math.min(a.length, b.length); return a === b || (n >= 4 && a.slice(0, Math.max(4, n - 2)) === b.slice(0, Math.max(4, n - 2))); };
const has = (/** @type {string[]} */ list, /** @type {string} */ w) => list.some((x) => same(w, x));
const tidy = (/** @type {unknown} */ s) => { const t = String(s ?? "").replace(/[‑–]/g, "-").replace(/["“”.|;]/g, "").replace(/\s+/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const NO = /\b(?:not|never|no|nobody|none|nothing|without|neither|nor|cannot|\w+n't)\b/i;
/** What did not happen is no cause and no step. */
const SPARE = /\b(?:would have|could have|should have|might have|if)\b/i;
const FAIL = /\b(?:not|never|no|nobody|none|nothing|without|\w+n't|fail\w*|ignor\w*|miss\w*|broke\w*|snapp\w*|cancel\w*|lost|dead|too|late|stopp\w*|refus\w*|only|instead|slipp\w*|useless|closed|delay\w*)\b/i;

/** @param {string} text @returns {string[]} */
export const sentences = (text) => (text.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+["”']?/g) ?? []).map((s) => s.trim());

/** A "not" that stands on the box's own words: just before the first of them, or among them. @param {string} box @param {string} s */
function denied(box, s) {
  const w = s.toLowerCase().replace(/[^a-z0-9'\s-]/g, " ").replace(/-/g, " ").split(/\s+/).filter(Boolean), h = heavy(box);
  const at = w.map((x, i) => (has(h, x.replace(/'s$/, "")) ? i : -1)).filter((i) => i >= 0);
  return at.length > 0 && w.some((x, i) => NO.test(x) && i >= at[0] - 3 && i <= at[at.length - 1]);
}

/**
 * One proposed drawing against the voice: the drawing, or the reason it is refused.
 * @param {any} d @param {string[]} S @returns {string | { k: string, head: { t: string, s: number } | null, boxes: { t: string, s: number, held?: boolean }[], lo: number, hi: number }}
 */
export function checkBoxes(d, S) {
  if (!d || !["steps", "parts", "barriers"].includes(d.k)) return "not one of the three kinds";
  const boxes = (Array.isArray(d.boxes) ? d.boxes : []).map((/** @type {any} */ b) => ({ t: tidy(b?.t), s: Number(b?.s), ...(d.k === "barriers" ? { held: b?.held } : {}) }));
  const head = d.k === "parts" ? { t: tidy(d.head?.t), s: Number(d.head?.s) } : null;
  if (boxes.length < (d.k === "steps" ? 3 : 2) || boxes.length > 4) return `${boxes.length} boxes`;
  const all = [...(head ? [head] : []), ...boxes];
  if (all.some((b) => !S[b.s])) return "no such sentence";
  for (const b of all) if (!b.t || b.t.length > 28 || b.t.split(" ").length > 4 || /\b(?:the|a|an|of|to|and|or|by|with|for|was|is|were|are|had|has)$/i.test(b.t)) return `"${b.t}" is too long or ends on a small word (4 words, 28 characters)`;
  for (const b of boxes) {
    const said = S[b.s], own = words(said), near = words(S.slice(Math.max(0, b.s - 2), b.s + 1).join(" ")), h = heavy(b.t).filter((w) => !/^(?:not|no)$/.test(w));
    const strange = h.filter((w) => !has(near, w));
    if (strange.length) return `"${b.t}": the voice does not say "${strange.join('", "')}" in sentence ${b.s}; use its own words`;
    if (!h.some((w) => has(own, w))) return `"${b.t}" is not said in sentence ${b.s}`;
    if (NO.test(b.t) && !NO.test(said)) return `"${b.t}" denies what is said`;
    if (!NO.test(b.t) && d.k !== "barriers" && denied(b.t, said)) return `"${b.t}" drops the "not" of sentence ${b.s}`;
    if (SPARE.test(said)) return "it did not happen";
    if (/\?["”']?$/.test(said)) return "a question";
    if (d.k === "barriers" && typeof b.held !== "boolean") return "held is true or false";
    if (d.k === "barriers" && !b.held && !FAIL.test(`${said} ${S[b.s + 1] ?? ""}`)) return `"${b.t}" is not said to fail`;
  }
  // A list of ticks is a list, not a story of what held and what did not.
  if (d.k === "barriers" && boxes.every((/** @type {any} */ b) => b.held)) return "no safeguard failed";
  if (new Set(all.map((b) => heavy(b.t).join(" "))).size !== all.length) return "the same box twice";
  const at = boxes.map((/** @type {any} */ b) => b.s);
  if (at.some((/** @type {number} */ x, /** @type {number} */ i) => i > 0 && x < at[i - 1])) return "not in the order told";
  const lo = Math.min(...all.map((b) => b.s)), hi = Math.max(...at);
  if (hi - lo > 7) return "too far apart";
  if (head) {
    const near = words(S.slice(Math.max(0, lo - 1), hi + 1).join(" ")), h = heavy(head.t).filter((w) => !/^(?:why|how|what|two|three|four|not|no)$/.test(w));
    if (!h.length || h.some((w) => !has(near, w))) return `"${head.t}" is not said there`;
  }
  return { k: d.k, head, boxes, lo, hi };
}

/** @param {any} c */
export const drawingLine = (c) => (c.head ? `${c.head.t}: ` : "") + c.boxes.map((/** @type {any} */ b) => b.t + (c.k === "barriers" ? (b.held ? " ✓" : " ✗") : "")).join(c.k === "steps" ? " → " : " ; ");

/** As render/visual-plan.mjs reads it. @param {any} c @param {string[]} S */
export function moment(c, S) {
  const told = S.slice(c.lo, c.hi + 1).join(" "), t = c.boxes.map((/** @type {any} */ b) => b.t);
  const graphic = c.k === "barriers" ? { template: "barriers", data: { title: "", items: c.boxes.map((/** @type {any} */ b) => ({ label: b.t, held: b.held })) } }
    : c.k === "steps" ? { template: "links", data: { title: "", from: t[0], to: t.slice(1), row: true } } : { template: "links", data: { title: "", from: c.head.t, to: t } };
  return { quote: told.split(" ").slice(0, 14).join(" "), source: "narration", seconds: Math.min(8, Math.max(6, Math.round(words(told).length / 2.5))), graphic };
}

const read = (/** @type {string} */ text) => { const a = text.indexOf("{"), b = text.lastIndexOf("}"); try { return JSON.parse(text.slice(a, b + 1)); } catch { return null; } };

/**
 * @param {string} text the whole narration
 * @param {(system: string, user: string, think?: boolean) => Promise<string>} ask @returns {Promise<{ moments: any[], kept: any[], refused: string[] }>}
 */
export async function planDrawings(text, ask) {
  const S = sentences(text), parts = Math.max(1, Math.ceil(S.length / 55)), n = Math.ceil(S.length / parts);
  /** @type {any[]} */ const kept = []; /** @type {[string, any][]} */ const bad = []; /** @type {string[]} */ const refused = [];
  const take = (/** @type {any} */ d, /** @type {(why: string) => void} */ no) => { const c = checkBoxes(d, S); if (typeof c === "string") no(c); else kept.push(c); };
  const list = async (/** @type {string} */ sys, /** @type {string} */ user, /** @type {string} */ key) => { const r = read(await ask(sys, user, true))?.[key]; return Array.isArray(r) ? r : []; };
  for (let a = 0; a < S.length; a += n) for (const d of await list(PLAN, S.slice(a, a + n).map((s, i) => `${a + i}. ${s}`).join("\n"), "d")) take(d, (why) => bad.push([why, d]));
  for (let a = 0; a < bad.length; a += 9) {
    const user = bad.slice(a, a + 9).map(([why, d]) => {
      const at = [d?.head?.s, ...(Array.isArray(d?.boxes) ? d.boxes : []).map((/** @type {any} */ b) => b?.s)].map(Number).filter((x) => S[x]);
      const lo = Math.max(0, Math.min(...(at.length ? at : [0])) - 1);
      return `SENTENCES\n${S.slice(lo, Math.min(lo + 10, Math.max(lo, ...at) + 2)).map((s, i) => `${lo + i}. ${s}`).join("\n")}\nDRAWING ${JSON.stringify(d)}\nWRONG: ${why}`;
    }).join("\n\n");
    for (const d of await list(MEND, user, "d")) take(d, (why) => refused.push(why));
  }
  /** @type {any[]} */ const good = [];
  for (let a = 0; a < kept.length; a += 14) {
    const some = kept.slice(a, a + 14);
    const v = await list(JUDGE, some.map((c, i) => `${i}. VOICE: ${S.slice(c.lo, c.hi + 1).join(" ")}\n   DRAWING (${c.k}): ${drawingLine(c)}`).join("\n"), "v");
    // Not judged is not shown.
    some.forEach((c, i) => { const r = v.find((/** @type {any} */ x) => Number(x?.i) === i); if (Number(r?.mark) >= ON_AIR) good.push(c); else refused.push(`judge: ${drawingLine(c)}: ${r?.why ?? "no answer"}`); });
  }
  // The opening teaser says a line twice (local/voice-film.mjs teaserRecording): the same drawing is shown once, at its later telling.
  for (let i = good.length - 1; i >= 0; i -= 1) if (good.some((o, j) => j !== i && drawingLine(o) === drawingLine(good[i]) && o.lo > good[i].lo)) good.splice(i, 1);
  // One stretch of the voice is explained once: the drawing with more boxes, then the earlier.
  /** @type {any[]} */ const out = [];
  for (const c of good.sort((a, b) => b.boxes.length - a.boxes.length || a.lo - b.lo)) if (!out.some((o) => c.lo <= o.hi && o.lo <= c.hi)) out.push(c);
  out.sort((a, b) => a.lo - b.lo);
  return { moments: out.map((c) => moment(c, S)), kept: out, refused };
}

/** The same through the film's own brain (local/voice-film.mjs voiceBrain). @param {any} model @returns {(system: string, user: string, think?: boolean) => Promise<string>} */
export const askBrain = (model) => async (system, user, think) => String((await model.call({ stage: DRAW_STAGE, system: [{ text: system }], messages: [{ role: "user", content: [{ text: user }] }], maxTokens: 3500, effort: "low", ...(think ? { reasoning: "medium" } : {}) })).text ?? "");
