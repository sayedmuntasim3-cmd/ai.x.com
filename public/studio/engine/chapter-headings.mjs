/**
 * YouTube chapter headings the way the winners write them: 2-5 words, a curiosity, never "Intro".
 * Chapter 1 is the hook scene itself, named for what it promises. Pure (browser + Node).
 *
 * Before: a chapter label was the first sentence of its part, clipped at 60 characters
 * ("In the summer of 1981, two skywalks in the atrium of the Hyatt Regency…"). Now the free brain writes the heading
 * (`askHeadings`); when it is absent or answers badly, `headingFallback` builds one from the part's own words
 * (names, numbers and the strongest nouns), so a film never ships a sentence clip as a chapter.
 */

export const HEADING_RULE = Object.freeze({ minWords: 2, maxWords: 5, maxChars: 40 });

const FLAT = /^(intro(duction)?|outro|conclusion|overview|summary|chapter\s*\d*|part\s*\d*|the end|ending|beginning|start|opening|welcome|background)$/i;
const STOP = new Set("a an the and or but of in on at to for from with by as is are was were be been being it its this that these those he she they we you i his her their our my your there here then than so if when while after before during over under into onto out up down off not no yes do did does had has have will would could should can may might just very more most some any each every all one two also still even only about against between through until upon within without because since which who whom whose what how why where".split(" "));

/** @param {string} t */
const words = (t) => String(t ?? "").replace(/[“”"]/g, "").match(/\d+(?::\d\d)+|[A-Za-z0-9][A-Za-z0-9'’\-]*/g) ?? [];
/** @param {string} w */
const cap = (w) => (/^[A-Z0-9]{2,}$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());

/**
 * A heading that follows the rule: 2-5 words, at most 40 characters, not a flat label, not a sentence.
 * @param {unknown} h @returns {boolean}
 */
export function validHeading(h) {
  const t = String(h ?? "").trim();
  const n = words(t).length;
  return n >= HEADING_RULE.minWords && n <= HEADING_RULE.maxWords && t.length <= HEADING_RULE.maxChars && !FLAT.test(t) && !/[.!]$/.test(t) && !/…/.test(t);
}

/** Title case, small words kept lower inside. @param {string} t */
export function titleCase(t) {
  return words(t).map((w, i) => (i > 0 && STOP.has(w.toLowerCase()) && w.length <= 3 ? w.toLowerCase() : cap(w))).join(" ");
}


/** A hook heading: 2-7 words, at most 40 characters, not a flat label (the plain-phrase rule keeps its own 5-word limit). @param {string} h */
export function validHook(h) {
  const t = String(h ?? "").trim();
  const n = words(t).length;
  return n >= 2 && n <= 7 && t.length <= HEADING_RULE.maxChars && !FLAT.test(t) && !/[.!]$/.test(t);
}
const PRONOUN = /^(it|they|he|she|we|you|that|which|who|this|these|those|there|them|what|one|someone|everyone|nothing|something)$/i;
const FAIL_VERB = "failed|collapsed|broke|burst|fell|overflowed|exploded|ignited|cracked|sank|flooded|crashed|leaked|melted|buckled";
const STRUCTURE = /\b(dam|bridge|walkway|walkways|tunnel|tower|plant|reservoir|spillway|levee|building|hotel|reactor|rig|platform|canal|mine|stadium|pipeline|viaduct|roof)\b/i;
const VERBISH_END = /(ed|ing)$|^(died|fell|was|were|had|did|came|went|said|found|made|took|saw|got)$/i;

/**
 * Hook-shaped headings from the part's own facts, best first: "Why the Spillway Failed" (a failure the part names), "The 20 Million Tons
 * Behind the Dam" (a number with its unit and the structure it belongs to), "Who Was Jack Smith?" (a person), "Inside the Kansas City Building Code".
 * Every word comes from the part's text; none claims more than the part says. No brain needed.
 * @param {string} text @param {string[]} entities
 * @returns {string[]}
 */
export function hookHeadings(text, entities = []) {
  const t = String(text ?? "").replace(/[“”"]/g, "");
  /** @type {string[]} */
  const out = [];
  const bad = new RegExp(`\\b([A-Za-z]+)(?:\\s+([A-Za-z]+))?\\s+(?:also\\s+|then\\s+|finally\\s+|suddenly\\s+)?(${FAIL_VERB})\\b`, "i").exec(t);
  if (bad) {
    const subject = [bad[1], bad[2]].filter((w) => w && !STOP.has(w.toLowerCase()) && !PRONOUN.test(w));
    const last = subject.slice(-(bad[2] && subject.length === 2 ? 2 : 1));
    if (last.length && !VERBISH_END.test(last[last.length - 1])) {
      const subj = titleCase(last.join(" ")), verb = cap(bad[3]);
      out.push(`Why the ${subj} ${verb}`, `The ${subj} That ${verb}`, `When the ${subj} ${verb}`, `How the ${subj} ${verb}`);
    }
  }
  const num = /(\d[\d,]*(?:\.\d+)?)\s*(million|billion|thousand|hundred|%|percent)?\s*([A-Za-z]+(?:\s+[A-Za-z]+)?)?/.exec(t.replace(/\b(19|20)\d\d\b/g, " "));
  if (num && Number(num[1].replace(/,/g, "")) > 1) {
    const unit = /^(%|percent)$/i.test(num[2] ?? "") ? "Percent" : (num[2] ? cap(num[2]) : "");
    const noun = unit === "Percent" ? [] : String(num[3] ?? "").split(/\s+/).filter((w) => w && !STOP.has(w.toLowerCase()) && !VERBISH_END.test(w)).slice(0, 1);
    const figure = [num[1], unit, ...noun.map(cap)].filter(Boolean).join(" ");
    const structure = STRUCTURE.exec(t)?.[1];
    const people = /^(people|men|women|workers?|passengers?|guests?|residents?|victims?|lives|children|families|soldiers|crew)$/i.test(noun[0] ?? "");
    if (words(figure).length >= 2) {
      if (people) out.push(structure ? `The ${figure} at the ${cap(structure)}` : `Who Were the ${figure}?`, `Who Were the ${figure}?`);
      else out.push(...(structure && unit !== "Percent" ? [`The ${figure} Behind the ${cap(structure)}`] : []), `Why ${figure} Mattered`, `What ${figure} Meant`, `The ${figure} Question`);
    }
  }
  for (const e of entities) {
    const name = String(e).trim();
    if (!name || !t.toLowerCase().includes(name.toLowerCase()) || words(name).length > 3) continue;
    const person = /^\p{Lu}\p{L}+ \p{Lu}\p{L}+$/u.test(name) && !STRUCTURE.test(name) && !/(city|county|river|lake|bureau|board|society|company|club|code|army|corps|park)\b/i.test(name);
    out.push(...(person ? [`Who Was ${name}?`, `The Story of ${name}`] : [`Inside the ${name}`, `The ${name} Problem`]));
    break;
  }
  return out;
}

/**
 * A heading from the part's own words, no brain: named things and numbers first (as they stand in the text),
 * then the most frequent strong words; 2-5 words in the order the narration says them.
 * @param {string} text the part's opening or its keywords
 * @param {{ entities?: string[], topic?: string, hook?: boolean, used?: Set<string> }} [o]
 * @returns {string}
 */
export function headingFallback(text, o = {}) {
  // A hook from the part's own facts first (never two headings starting alike); the plain phrase below is the last resort.
  const firstWord = (/** @type {string} */ h) => `w:${(words(h)[0] ?? "").toLowerCase()}`;
  for (const h of hookHeadings(text, o.entities ?? [])) {
    if (!validHook(h) || o.used?.has(h.toLowerCase()) || o.used?.has(firstWord(h))) continue;
    if (o.hook && /^(the|why|how|what|who|inside)\b/i.test(h) === false) continue;
    o.used?.add(h.toLowerCase()); o.used?.add(firstWord(h));
    return h;
  }
  const ws = words(text);
  const entities = (o.entities ?? []).map((e) => String(e).trim()).filter(Boolean);
  const lower = String(text).toLowerCase();
  // 1. a known name the part speaks of, plus the word after it that carries the action or the thing
  const named = entities.find((e) => lower.includes(e.toLowerCase()) && words(e).length <= 3);
  /** @type {string[]} */ let pick = [];
  if (named) {
    const at = ws.findIndex((w, i) => w.toLowerCase() === (words(named)[0] ?? "").toLowerCase() && words(named).every((x, k) => (ws[i + k] ?? "").toLowerCase() === x.toLowerCase()));
    const tail = ws.slice(at + words(named).length).filter((w) => !STOP.has(w.toLowerCase())).slice(0, Math.max(1, 4 - words(named).length));
    pick = [...words(named), ...tail];
  }
  // 2. otherwise the strongest words in order: capitalised (not sentence-first), numbers, long words
  if (pick.length < 2) {
    // A heading is ONE phrase the part says, not strong words picked from all over it ("Fourth Walkway Directly Second"):
    // the best run of 2-4 neighbouring content words (a stop word, a number-only word or an -ly adverb ends a run).
    const GENERIC = /^(people|many|men|man|time|times|years?|day|days|part|parts|thing|things|way|work|workers?|story|case|cases|failures?|engineering|engineers?|disaster|disasters|event|events|town|city|number|group|moment|point|result|results|later)$/i;
    const score = (/** @type {string} */ w, /** @type {number} */ i) => (GENERIC.test(w) ? -2.5 : 0) + (/^\d/.test(w) ? 2.5 : 0) + (i > 0 && /^[A-Z]/.test(w) ? 3 : 0) + Math.min(w.length, 9) / 4 - (/ly$/i.test(w) && w.length > 4 ? 4 : 0);
    // a phrase neither starts nor ends on a verb: "Investigators Believe", "40 People Stood" are not headings
    const verbish = (/** @type {string} */ w) => /^[a-z]/.test(w) && (/(ed|ing)$/i.test(w) || /^(sat|stood|said|found|believe|believes|made|took|came|went|had|began|fell|ran|saw|knew|told|got|gave|held|kept|left|put|set|thought|felt|became|show|shows|showed|says|say)$/i.test(w));
    const content = (/** @type {string} */ w) => !STOP.has(w.toLowerCase()) && !/^(later|many|least|most|several|else|someone|everyone|anyone|nobody|something|everything|really|actually|already|again|soon|then)$/i.test(w) && !(/ly$/i.test(w) && w.length > 4);
    /** @type {{ at: number, ws: string[], s: number }[]} */
    const runs = [];
    for (let i = 0; i < ws.length; i++) {
      if (!content(ws[i])) continue;
      let j = i;
      while (j < ws.length && content(ws[j])) j++;
      for (let len = 2; len <= 4; len++) for (let a = i; a + len <= j; a++) runs.push({ at: a, ws: ws.slice(a, a + len), s: ws.slice(a, a + len).reduce((n, w, k) => n + score(w, a + k), 0) / Math.sqrt(len) });
      i = j;
    }
    const best = runs.filter((r) => !/^\d+$/.test(r.ws.join("")) && !verbish(r.ws[0]) && !verbish(r.ws[r.ws.length - 1])).sort((a, b) => b.s - a.s || a.at - b.at)[0];
    if (best) pick = best.ws;
  }
  if (pick.length < 2) pick = [...pick, ...words(o.topic ?? "").filter((w) => !STOP.has(w.toLowerCase())).slice(0, 2)];
  let out = titleCase(pick.slice(0, HEADING_RULE.maxWords).join(" "));
  // The hook scene promises: a question-shaped or "The ..." heading when it fits
  if (o.hook && validHeading(out) && !/^(the|how|why|what|\d|january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(out) && words(out).length <= 4) out = `The ${out}`;
  while (out.length > HEADING_RULE.maxChars && words(out).length > 2) out = words(out).slice(0, -1).join(" ");
  if (!validHeading(out)) out = titleCase(words(o.topic ?? "Engineering Disaster").slice(0, 3).join(" ")) || "The Full Story";
  if (o.used?.has(out.toLowerCase())) { const alt = titleCase(pick.slice(1, 5).join(" ")); if (validHeading(alt) && !o.used.has(alt.toLowerCase())) out = alt; }
  o.used?.add(out.toLowerCase());
  return out;
}

/**
 * Ask the free brain for one heading per part. Never throws; null when the brain is absent or answers badly.
 * @param {any} brain @param {{ at: number, opening?: string, keywords?: string[] }[]} sections @param {{ topic?: string }} [o]
 * @returns {Promise<Record<string, string> | null>} headings by rounded start second
 */
export async function askHeadings(brain, sections, o = {}) {
  if (!brain?.call || !sections?.length) return null;
  const list = sections.slice(0, 15).map((s, i) => `${i + 1}. [${Math.round(s.at)}s] ${String(s.opening || (s.keywords ?? []).join(" ")).slice(0, 220)}`).join("\n");
  const ask = `Write a YouTube chapter heading for each part of a documentary${o.topic ? ` about "${o.topic}"` : ""}.\nRules: 2 to 5 words, at most 40 characters, a curiosity or a concrete thing (a name, a number, a question), no full sentence, no final full stop. Never "Intro", "Introduction", "Overview", "Conclusion", "Chapter 1". Part 1 is the hook scene: name what it promises, not "Intro". Each heading is a hook a viewer would jump to: a question, a number or a name with a stake; no two start with the same word. Do not spoil the ending.\n\nParts:\n${list}\n\nOutput ONE fenced json block: an array of strings in the same order, one heading per part.`;
  try {
    const reply = await brain.call({ stage: "V8", system: [{ text: "You write YouTube chapter headings in the style of the best engineering documentaries. Short, concrete, curious.", cache: true }], messages: [{ role: "user", content: [{ text: ask }] }], maxTokens: 600, effort: "low" });
    const blocks = [...String(reply.text ?? "").matchAll(/```(?:json)?\s*\n([\s\S]*?)\n```/g)];
    const arr = JSON.parse(blocks.length ? blocks[blocks.length - 1][1] : String(reply.text ?? ""));
    if (!Array.isArray(arr)) return null;
    /** @type {Record<string, string>} */ const out = {};
    sections.slice(0, 15).forEach((s, i) => { const h = String(arr[i] ?? "").trim().replace(/^["“]|["”]$/g, ""); if (validHeading(h)) out[String(Math.round(s.at))] = h; });
    return Object.keys(out).length ? out : null;
  } catch { return null; }
}
