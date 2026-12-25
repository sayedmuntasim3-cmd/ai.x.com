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
export const PLAN = `You plan simple animated drawings for an engineering documentary. You get its narration as numbered sentences. Find the places where a drawing explains what no photograph can show: how one thing caused the next, the reasons for something, what a thing is made of, what it did, which safeguards worked or failed.
Kinds:
"steps": 3 or 4 boxes; each box CAUSES or leads to the next one, in the order told.
"parts": a head and 2 to 4 boxes of one sort: all its reasons, OR all its parts, OR all its effects, OR all who share it. The head names that sort ("Why it was cheaper", "Two groups warned").
"barriers": 2 to 4 real safeguards (a test, a rule, an alarm, a wall, a repair, a warning) of which the narration itself says they worked ("held": true) or failed, were missing or were ignored ("held": false).
Rules: A viewer who hears the narration must understand the drawing at once, and it must be true. Every box is 1 to 4 words, at most 24 characters, a clear label in its own right ("Deck starts twisting", not "It begins"), made with the narration's OWN words, never a synonym or a summary of yours; "s" is the number of the sentence that says it (a noun may come from the sentence just before when "s" says "it"). Say nothing the sentence does not say; if it denies something, keep "no" or "not". All sentences of one drawing lie within 6 of each other. Skip scenes, people's feelings, questions, comparisons with everyday things and talk to the viewer. Fewer and clearer is better: about one drawing for every 10 sentences.
Answer with JSON only: {"d":[{"k":"steps","boxes":[{"t":"Water seeps in","s":12}]},{"k":"parts","head":{"t":"Why it leaked","s":3},"boxes":[{"t":"Cracked rock","s":4}]},{"k":"barriers","boxes":[{"t":"Radio","s":40,"held":false}]}]}`;
/** The second look, at every drawing that passed the code. */
export const JUDGE = `You check drawings for a documentary before they are shown. For each one you get the words the voice says and what the drawing shows. Answer "ok": true only if (1) everything it shows, the arrows, the grouping and each tick or cross included, is what the voice says, (2) each arrow A → B taken alone is true: the voice says A came before B and led to it (a thing that was so from the start is no result of a later one, and what somebody did meanwhile is no step), and every box under a head is one of what the head names, and (3) a viewer understands it at once and learns something. A drawing may leave things out: that is no fault. The dash of words here stands for a real drawing with boxes and arrows. When something shown is false or unclear, false.
Answer with JSON only: {"v":[{"i":0,"ok":true,"why":"few words"}]}`;
/** One chance to mend: most refusals are only a label that is too long. */
export const MEND = `You mend drawings that were refused. For each you get the sentences the voice says, the drawing and what was wrong. Send it back mended, in the same JSON form and with the same kind, or leave it out when it cannot be mended truthfully. Every box: 1 to 4 words, at most 24 characters, a label with no small word at its end, in the narration's own words from the sentence whose number it carries. "steps" 3 or 4 boxes, "parts" a head and 2 to 4 boxes, "barriers" 2 to 4 boxes with "held". Sentence numbers go upward and lie within 6.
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
export function checkDrawing(d, S) {
  if (!d || !["steps", "parts", "barriers"].includes(d.k)) return "not one of the three kinds";
  const boxes = (Array.isArray(d.boxes) ? d.boxes : []).map((/** @type {any} */ b) => ({ t: tidy(b?.t), s: Number(b?.s), ...(d.k === "barriers" ? { held: b?.held } : {}) }));
  const head = d.k === "parts" ? { t: tidy(d.head?.t), s: Number(d.head?.s) } : null;
  if (boxes.length < (d.k === "steps" ? 3 : 2) || boxes.length > 4) return `${boxes.length} boxes`;
  const all = [...(head ? [head] : []), ...boxes];
  if (all.some((b) => !S[b.s])) return "no such sentence";
  for (const b of all) if (!b.t || b.t.length > 26 || b.t.split(" ").length > 5 || /\b(?:the|a|an|of|to|and|or|by|with|for|was|is|were|are|had|has)$/i.test(b.t)) return `"${b.t}" is too long or ends on a small word (4 words, 24 characters)`;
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
function moment(c, S) {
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
  const S = sentences(text), parts = Math.max(1, Math.ceil(S.length / 80)), n = Math.ceil(S.length / parts);
  /** @type {any[]} */ const kept = []; /** @type {[string, any][]} */ const bad = []; /** @type {string[]} */ const refused = [];
  const take = (/** @type {any} */ d, /** @type {(why: string) => void} */ no) => { const c = checkDrawing(d, S); if (typeof c === "string") no(c); else kept.push(c); };
  const list = async (/** @type {string} */ sys, /** @type {string} */ user, /** @type {string} */ key) => { const r = read(await ask(sys, user, key === "v"))?.[key]; return Array.isArray(r) ? r : []; };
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
    some.forEach((c, i) => { const r = v.find((/** @type {any} */ x) => Number(x?.i) === i); if (r?.ok === true) good.push(c); else refused.push(`judge: ${drawingLine(c)}: ${r?.why ?? "no answer"}`); });
  }
  // One stretch of the voice is explained once: the drawing with more boxes, then the earlier.
  /** @type {any[]} */ const out = [];
  for (const c of good.sort((a, b) => b.boxes.length - a.boxes.length || a.lo - b.lo)) if (!out.some((o) => c.lo <= o.hi && o.lo <= c.hi)) out.push(c);
  out.sort((a, b) => a.lo - b.lo);
  return { moments: out.map((c) => moment(c, S)), kept: out, refused };
}

/** The same through the film's own brain (local/voice-film.mjs voiceBrain). @param {any} model @returns {(system: string, user: string, think?: boolean) => Promise<string>} */
export const askBrain = (model) => async (system, user, think) => String((await model.call({ stage: DRAW_STAGE, system: [{ text: system }], messages: [{ role: "user", content: [{ text: user }] }], maxTokens: 3500, effort: "low", ...(think ? { reasoning: "medium" } : {}) })).text ?? "");
