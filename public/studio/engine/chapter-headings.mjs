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
  // A superlative the part states: "the deepest river gorge in North America" -> "The Deepest River Gorge"
  const sup = /\b(deepest|longest|largest|biggest|tallest|highest|worst|deadliest|oldest|steepest|heaviest|strongest|costliest|busiest)\s+([a-z]+)(?:\s+([a-z]+))?/i.exec(t);
  if (sup) {
    const nouns = [sup[2], sup[3]].filter((w) => w && !STOP.has(w.toLowerCase()) && !VERBISH_END.test(w) && !/^(in|of|on|at|to|by)$/i.test(w));
    if (nouns.length) out.push(`The ${cap(sup[1])} ${nouns.map(cap).join(" ")}`);
  }
  const num = /(\d[\d,]*(?:\.\d+)?)\s*(million|billion|thousand|hundred|%|percent)?\s*([A-Za-z]+(?:\s+[A-Za-z]+)?)?/.exec(t.replace(/\b(19|20)\d\d\b/g, " "));
  if (num && Number(num[1].replace(/,/g, "")) > 1) {
    const unit = /^(%|percent)$/i.test(num[2] ?? "") ? "Percent" : (num[2] ? cap(num[2]) : "");
    const after = String(num[3] ?? "").split(/\s+/).filter(Boolean);
    // the unit noun: one or two words straight after the figure, never a verb or an adjective at the end ("18 foreign" is not a figure, "18 foreign countries" is)
    const noun = unit === "Percent" ? [] : (() => { const got = []; for (const w of after.slice(0, 2)) { if (STOP.has(w.toLowerCase()) || VERBISH_END.test(w)) break; got.push(w); } while (got.length && (ADJ.test(got[got.length - 1]) || /ly$/i.test(got[got.length - 1]))) got.pop(); return got; })();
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
    if (!name || !t.toLowerCase().includes(name.toLowerCase()) || words(name).length < 2 || words(name).length > 3 || DEMONYM.test(name) || /^(united|the)\b/i.test(name)) continue;
    // the part is ABOUT the name when it opens with it; a person only when the part speaks of "he/she/his/her" or the name carries a title
    if (t.toLowerCase().indexOf(name.toLowerCase()) > 60) continue;
    const person = /^\p{Lu}\p{L}+ \p{Lu}\p{L}+$/u.test(name) && !STRUCTURE.test(name) && !/(city|county|river|lake|bureau|board|society|company|club|code|army|corps|park|mountains?|valley|creek|plateau|gorge|island|bay|canal|railroad|steel)\b/i.test(name) && (/\b(he|she|his|her|him|mr|mrs|dr)\b/i.test(t) || new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+(?:[a-z]+ed|said|was|saw|made|took|knew|wrote|built|designed|signed|led|had|did|told|found|gave)\\b`).test(t));
    out.push(...(person ? [`Who Was ${name}?`, `The Story of ${name}`] : [`Inside the ${name}`, `The ${name} Problem`]));
    break;
  }
  return out;
}

/** Words a heading never ends on (or starts on): adjectives, determiners and adverbs that need the word after them. */
const ADJ = /^(foreign|american|national|several|various|other|more|most|own|such|many|major|local|total|average|prevailing|additional|longer|solely|only|same|different|next|last|prior|former|later|early|late|whole|entire|certain|further|final|key|main|real|actual|simple|sudden|suddenly|large|small|big|huge|great|long|short|high|low|new|old|each|every|some|any|both|either|neither|another|first|second|third|fourth|fifth|than|rather|quite|very)$/i;
const VERB_WORD = /(ed|ing)$|^(sat|stood|said|found|believe|believes|made|took|came|went|had|began|fell|ran|saw|knew|told|got|gave|held|kept|left|put|set|thought|felt|became|show|shows|showed|says|say|is|are|was|were|be|been|do|does|did|rely|relies|impose|imposed|hold|holds|build|built|own|owns|ask|asks|asked)$/i;
const DEMONYM = /\b(american|british|english|french|german|russian|chinese|japanese|canadian|european|african|asian|northern|southern|eastern|western|north|south|east|west)\b/i;

/**
 * Whether a plain phrase reads as a heading: at least two words, no word twice, never starting on a joiner, never ending on a
 * stop word, an adjective, an adverb or a verb ("Engineers Longer Rely Solely", "What 18 Foreign Meant", "Inside the American").
 * @param {string} h
 */
export function grammarOk(h) {
  const ws = words(h).map((w) => w.toLowerCase());
  if (ws.length < 2) return false;
  if (new Set(ws).size !== ws.length) return false;
  if (/^(and|but|or|so|then|also|yet|if|while)$/.test(ws[0])) return false;
  const last = ws[ws.length - 1];
  if (STOP.has(last) || ADJ.test(last) || VERB_WORD.test(last) || (/ly$/.test(last) && last.length > 4)) return false;
  if (/['’]/.test(h)) return false;
  return true;
}

/**
 * A heading from the part's own words, no brain, always grammatical. In order: a hook from the part's facts (hookHeadings), a
 * question the part asks ("And what lasting changes ...?" -> "What Lasting Changes?"), the part's own analogy ("Imagine a garden hose"
 * -> "The Garden Hose Analogy"), the best plain noun phrase it says, then the topic's own name. Never two headings starting alike
 * (the shared `used` set), never a fragment (`grammarOk`).
 * @param {string} text the part's opening or its keywords
 * @param {{ entities?: string[], topic?: string, hook?: boolean, used?: Set<string>, keywords?: string[] }} [o]
 * @returns {string}
 */
export function headingFallback(text, o = {}) {
  const used = o.used ?? new Set();
  const firstWord = (/** @type {string} */ h) => `w:${(words(h).find((w) => !/^(the|a|an)$/i.test(w)) ?? "").toLowerCase()}`;
  const free = (/** @type {string} */ h) => !used.has(h.toLowerCase()) && !used.has(firstWord(h));
  const take = (/** @type {string} */ h) => { used.add(h.toLowerCase()); used.add(firstWord(h)); return h; };
  const clean = String(text ?? "").replace(/[“”"]/g, "").replace(/…$/, "").trim();
  const ws = words(clean).map((w) => w.replace(/['’]s$/i, ""));
  const GENERIC = /^(people|many|men|man|time|times|years?|day|days|part|parts|thing|things|way|work|workers?|story|case|cases|failures?|engineering|engineers?|disaster|disasters|event|events|town|city|number|group|moment|point|result|results|later)$/i;
  const content = (/** @type {string} */ w) => !STOP.has(w.toLowerCase()) && !/^(later|many|least|most|several|else|someone|everyone|anyone|nobody|something|everything|really|actually|already|again|soon|then|imagine|picture|suppose|think|among|away|along|across|itself|himself|herself|themselves|through|another|between|without|within|toward|towards|during|because|although|however|particularly|especially|finally|eventually)$/i.test(w) && !(/ly$/i.test(w) && w.length > 4);
  const score = (/** @type {string} */ w, /** @type {number} */ i) => (GENERIC.test(w) ? -2.5 : 0) + (/(tions?|ments?|ness|ity|ance|ence)$/i.test(w) ? -1.2 : 0) + (/^\d/.test(w) ? 2.5 : 0) + (i > 0 && /^[A-Z]/.test(w) ? 3 : 0) + Math.min(w.length, 9) / 4;
  /** The best noun phrases (2-4 neighbouring content words that read as a heading), best first; a participle may open one ("lowered crest", "lasting changes") but never close it. @param {string[]} from */
  const phrases = (from) => {
    /** @type {{ at: number, ws: string[], s: number }[]} */
    const runs = [];
    for (let i = 0; i < from.length; i++) {
      if (!content(from[i])) continue;
      let j = i;
      while (j < from.length && content(from[j])) j++;
      for (let len = 2; len <= 4; len++) for (let a = i; a + len <= j; a++) {
        const w = from.slice(a, a + len);
        if (/^\d+$/.test(w.join("")) || (VERB_WORD.test(w[0]) && !/(ed|ing)$/i.test(w[0])) || (/(ed|ing)$/i.test(w[0]) && /(ed|ing)$/i.test(w[1]))) continue;
        runs.push({ at: a, ws: w, s: w.reduce((n, x, k) => n + score(x, a + k), 0) / Math.sqrt(len) + (a > 0 && /^(the|a|an)$/i.test(from[a - 1]) ? 1.5 : 0) });
      }
      i = j;
    }
    return runs.sort((a, b) => b.s - a.s || a.at - b.at).map((r) => titleCase(r.ws.join(" "))).filter(grammarOk);
  };
  // 1. hooks from the part's facts
  for (const h of hookHeadings(clean, o.entities ?? [])) {
    if (!validHook(h) || !free(h)) continue;
    if (o.hook && !/^(the|why|how|what|who|inside)\b/i.test(h)) continue;
    return take(h);
  }
  // 2. a question the part asks: "And what lasting changes did it impose ...?" -> "What Lasting Changes?"
  const q = /^(?:and|but|so|then)?\s*what\s+(.*)$/i.exec(clean);
  if (q) {
    const run = phrases(words(q[1]).map((w) => w.replace(/['’]s$/i, "")))[0];
    for (const h of run && words(run).length <= 3 ? [`What ${run}?`, `The ${run} Question`] : []) if (validHook(h) && free(h)) return take(h);
  }
  // 3. the part's own analogy: "Imagine trying to stop a garden hose ..." -> "The Garden Hose Analogy"
  if (/^(imagine|picture|think of|suppose)\b/i.test(clean)) {
    const run = phrases(ws.slice(1)).find((p) => words(p).length <= 3);
    const h = run ? `The ${run} Analogy` : "";
    if (h && validHook(h) && free(h)) return take(h);
  }
  // 4. the best plain phrase the part says (a name it speaks of first), then two of its own keywords, then the same again even if the first word repeats
  const named = (o.entities ?? []).map((e) => String(e).trim()).filter((e) => words(e).length >= 2 && words(e).length <= 3 && !DEMONYM.test(e) && !/^united\b/i.test(e) && clean.toLowerCase().includes(e.toLowerCase()));
  const kw = (o.keywords ?? []).map((w) => String(w)).filter((w) => w.length > 3 && content(w) && !GENERIC.test(w) && !VERB_WORD.test(w) && !ADJ.test(w));
  const keywordPhrase = kw.length >= 2 ? [titleCase(kw.slice(0, 2).join(" "))] : [];
  // "a layer of risk", "the safety of the dam": a noun of a noun the part says (both 5+ letters, neither loose)
  const ofPhrases = [...clean.matchAll(/\b([A-Za-z]{5,})\s+of\s+(?:the\s+|a\s+|an\s+)?([A-Za-z]{4,})\b/gi)].filter((m) => ![m[1], m[2]].some((w) => GENERIC.test(w) || VERB_WORD.test(w) || ADJ.test(w) || !content(w))).map((m) => titleCase(`${m[1]} of ${m[2]}`));
  const candidates = [...named.map((e) => titleCase(e)), ...ofPhrases, ...phrases(ws), ...keywordPhrase];
  for (const strict of [true, false]) for (const c of candidates) {
    let h = c;
    if (o.hook && !/^(the|how|why|what|\d|january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(h) && words(h).length <= 4) h = `The ${h}`;
    const fits = (/** @type {string} */ x) => validHeading(x) && grammarOk(x) && (strict ? free(x) : !used.has(x.toLowerCase()));
    if (fits(h)) return take(h);
    if (fits(c)) return take(c);
  }
  // 5. the topic's own name, and a part number only when even that has been used
  const topicWords = words(String(o.topic ?? "").split(/\s+and\s+|,/i)[0]).filter((w) => !STOP.has(w.toLowerCase()) && !/^(and|the)$/i.test(w)).slice(0, 3);
  const base = titleCase(topicWords.join(" ")) || "The Full Story";
  let out = validHeading(base) && free(base) ? base : `${base} Part ${Math.floor(used.size / 2) + 2}`;
  while (out.length > HEADING_RULE.maxChars && words(out).length > 2) out = words(out).slice(0, -1).join(" ");
  return take(out);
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
