// @ts-check
/**
 * The rule-based part of the drawing plan (A2 in docs/ULTIMATE-MASTER.md): our own small brain never does the "VP" stage of
 * local/draw-plan.mjs, so a self-test on our own models and any film whose free brains are out had no box drawings at all
 * (Surfside run 52595262043: "No drawings planned from the voice", 7 % of the film drawn against 35-55 %).
 *
 * Pure code, no model, no network. Only shapes that code can read without guessing:
 *  - a list said in one sentence: "It fell because A, B, and C" (reasons: "Why it fell"), "to A, to B, and to C" (purposes),
 *    "Water turns to ice, takes up more room, and the pipe bursts" (a physical thing's steps);
 *  - the dated events of one stretch, drawn as a timeline on the last of them (a recap, never a spoiler).
 * Not by rule: safeguards that held or failed. Read by pattern they came out wrong (Hyatt: "found them to be satisfactory" is a
 * check that FAILED; Deepwater: "the one test that warned of danger" was ignored), so barriers stay with a brain or a hand plan.
 * Every box goes through draw-plan's own checkBoxes (the voice's own words, its "not" kept, in order, within 7 sentences), so a rule
 * can never put words on screen the voice does not say. render/visual-plan.mjs and the film's laws still choose where each may stand.
 */
import { MOMENT_OPEN } from "../engine/src/cold-open.mjs";
import { isoSlab } from "../render/graphics/motion-kit.mjs";
import { spokenStudies } from "../render/graphics/spoken-sections.mjs";
import { checkBoxes, drawingLine, moment, sentences } from "./draw-plan.mjs";
import { OBJECT_WORDS, MECHANISM_WORDS } from "../engine/src/sentence-tags.mjs";

export const RULES = Object.freeze({ gap: 3, perSentences: 10, maxItems: 5, timelineSpan: 20 });

const LITTLE = new Set("a an the of to in on at by for and or as is was were are be been had has have it its from with into that this than then so but if not no".split(" "));
const PRONOUN = /^(?:it|they|he|she|we|you|i|this|that|these|those|there|which|who)$/i;
const AUX = /^(?:was|were|is|are|had|has|have|been|be|being|would|could|did|does|do)$/i;
export const THING = new Set([...OBJECT_WORDS, "water", "ice", "rust", "salt", "concrete", "steel", "slab", "rebar", "soil", "rock", "sand", "mud", "oil", "gas", "fire", "heat", "pressure", "load", "weight", "crack", "cracks", "pipe", "pool", "deck", "foundation", "column", "columns", "cable", "cables", "reservoir", "river", "flood", "wave", "wind", "metal", "iron", "air"]);
const KEY = new Set([...OBJECT_WORDS, ...MECHANISM_WORDS].flatMap((w) => w.split(" ")));
const EN = "taken|given|broken|written|driven|fallen|frozen|chosen|risen|shaken|stolen|spoken|proven|sworn|torn|worn|shown|grown|known|drawn|blown|thrown|flown|seen|hidden|eaten|beaten|forgotten|gotten|swollen|woven";
const NOT_ED = /^(?:hundred|kindred|sacred|naked|wicked|rugged|ragged|beloved|need|seed|feed|speed|bleed|breed|weed|deed|shed|bed|red|wed|fed|led|bred|sled|indeed|exceed|proceed|succeed)$/i;
const VERB = new RegExp(`^(?:[a-z]{2,}ed|${EN}|turns?|takes?|bursts?|breaks?|grows?|spreads?|rises?|falls?|fell|rose|broke|grew|spread|ran|runs?|makes?|made|eats?|ate|sinks?|sank|gives?|gave|holds?|held|pushes?|pulls?|cracks?|leaks?|swells?|expands?|freezes?|froze|melts?|bends?|bent|fails?|flows?|floods?|seeps?|spalls?|rusts?|weakens?|lifts?|drops?|tears?|tore|splits?|snaps?|sags?|moves?|reaches?|hits?|builds?|built|fills?|carries?|loses?|lost|wrote|said|told|sent|found|took|gave|saw|knew|chose|began|kept|left|brought|bought|sold|paid|met|won|withdrew|agreed|became|stood|sent|struck|swept|drove|shook|sought|spent|threw|wore|woke|forgot)$`, "i");
const SPARE = /\b(?:would have|could have|should have|might have|if)\b/i;

const clean = (/** @type {string} */ s) => s.replace(/[‑–—]/g, "-").replace(/["“”]/g, "").trim();
const cap = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);
const toks = (/** @type {string} */ s) => clean(s).replace(/[.!?;:]+$/, "").split(/\s+/).filter(Boolean);
const bare = (/** @type {string} */ w) => w.toLowerCase().replace(/[^a-z0-9'-]/g, "");

/** A phrase as a box: little words, pronouns and helping verbs off its front, little words off its end. @param {string[]} w */
function trim(w) {
  let a = 0, b = w.length;
  while (a < b && (LITTLE.has(bare(w[a])) && !/^(?:not|no)$/.test(bare(w[a])) || PRONOUN.test(bare(w[a])) || AUX.test(bare(w[a])))) a += 1;
  while (b > a && LITTLE.has(bare(w[b - 1]))) b -= 1;
  return w.slice(a, b);
}

/** The best 2-4 word stretch of a phrase for a box: the words that name things and acts. @param {string[]} w */
export function boxWindow(w) {
  let best = null, score = 0;
  for (let i = 0; i < w.length; i += 1) for (let n = 2; n <= 4 && i + n <= w.length; n += 1) {
    const s = w.slice(i, i + n), b = s.map(bare), text = s.join(" ");
    if (LITTLE.has(b[0]) || PRONOUN.test(b[0]) || AUX.test(b[0]) || LITTLE.has(b[n - 1]) || text.length > 28 || s.some((x) => /[,;:]$/.test(x) && x !== s[n - 1])) continue;
    const sc = b.reduce((a, x) => a + (KEY.has(x) ? 2 : VERB.test(x) ? 1.5 : LITTLE.has(x) ? -0.3 : 1), 0);
    if (sc > score) { best = s; score = sc; }
  }
  return best;
}

/** A list item as a box label, or null. @param {string} item */
export function label(item) {
  const w = trim(toks(item.replace(/^(?:and|or)\s+/i, "")));
  if (!w.length) return null;
  const text = w.join(" ").replace(/[,;:]$/, "");
  if (w.length <= 4 && text.length <= 28) return cap(text);
  const b = boxWindow(w);
  return b ? cap(b.join(" ").replace(/[,;:]$/, "")) : null;
}

/**
 * One sentence that says a list: its kind, head and items, or null. "A, B, and C" with at least three short items.
 * @param {string} s @returns {{ k: "parts" | "steps", head: string | null, items: string[] } | null}
 */
export function listIn(s) {
  if (/\?["”']?$/.test(s) || SPARE.test(s)) return null;
  const pieces = clean(s).replace(/[.!]+["”']?$/, "").split(/,\s+/);
  const last = pieces.findLastIndex((p) => /^(?:and|or)\s/i.test(p));
  if (last < 2) return null;
  let k = last - 1;
  while (k > 0 && toks(pieces[k]).length <= 7 && !/\b(?:and|or)\b/i.test(pieces[k])) k -= 1;
  // pieces k+1..last are whole items; pieces[k] holds what leads into the list and the first item.
  const later = pieces.slice(k + 1, last + 1).map((p) => p.replace(/^(?:and|or)\s+/i, ""));
  if (later.length < 2 || later.some((p) => toks(p).length > 7)) return null;
  const lead = pieces[k], first = toks(later[0]).map(bare).filter((x) => !PRONOUN.test(x) && !AUX.test(x))[0] ?? "";
  const because = /^(.*?)\bbecause\s+(.+)$/i.exec(lead);
  if (because) {
    const head = trim(toks(because[1])).filter((x) => !LITTLE.has(bare(x))).slice(0, 3);
    return head.length ? { k: "parts", head: `Why ${toks(because[1]).slice(0, toks(because[1]).indexOf(head[head.length - 1]) + 1).join(" ").toLowerCase()}`, items: [because[2], ...later] } : null;
  }
  // What someone found, had or lacked: "NIST found cracked columns, rusted steel, and too little reinforcement".
  const found = /^(.*?)\b(found|included|had|faced|needed|lacked|showed|revealed|required|listed|blamed|cited)\s+(?:(?:two|three|four|five|several) [a-z]+:?\s+)?(.+)$/i.exec(lead);
  if (found && !/^to\s/i.test(later[0]) && !VERB.test(first)) {
    const who = trim(toks(found[1])).filter((x) => !LITTLE.has(bare(x)) && !PRONOUN.test(bare(x)));
    const items = [found[3], ...later];
    if (who.length >= 1 && who.length <= 3 && items.every((x) => trim(toks(x)).length >= 1 && trim(toks(x)).length <= 4)) return { k: "parts", head: `What ${who[who.length - 1]} ${found[2].toLowerCase()}`, items };
  }
  if (later.every((p) => /^to\s/i.test(p))) {
    const at = lead.toLowerCase().lastIndexOf(" to ");
    if (at < 0) return null;
    const subject = trim(toks(lead.slice(0, at))).slice(0, 3);
    return subject.length >= 2 ? { k: "parts", head: `Why ${subject.slice(0, 2).join(" ").toLowerCase()}`, items: [lead.slice(at + 1), ...later] } : null;
  }
  // A physical thing's steps: "Water turns to ice, takes up more room, and the pipe bursts".
  const w = toks(lead), vi = w.findIndex((x, i) => i > 0 && VERB.test(bare(x)));
  if (vi > 0 && VERB.test(first)) {
    const subject = w.slice(0, vi).map(bare).filter((x) => !LITTLE.has(x));
    if (subject.length && subject.length <= 2 && THING.has(subject[subject.length - 1])) return { k: "steps", head: null, items: [w.slice(Math.max(0, vi - 1)).join(" "), ...later] };
  }
  return null;
}

// Years said in words or digits, after a word that dates ("in twenty eighteen", "June twenty-fourth, twenty twenty-one").
const ONES = "one|two|three|four|five|six|seven|eight|nine", TEENS = "ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen", TENS = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety";
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const YEAR = new RegExp(`\\b(?:(${MONTHS.join("|")})\\b[^.,]{0,24}?,? |(?:in|of|by|since|until|from|before|after|spring|summer|fall|autumn|winter|early|late|mid) )((?:eighteen|nineteen|twenty) (?:oh (?:${ONES})|${TEENS}|(?:${TENS})(?: (?:${ONES}))?)|two thousand(?: and)? (?:${TEENS}|${ONES})|1[6-9]\\d\\d|20\\d\\d)\\b`, "i");
/** @param {string} w @returns {number} */
const yearValue = (w) => {
  if (/^\d{4}$/.test(w)) return Number(w);
  const p = w.toLowerCase().split(" ").filter((x) => x !== "and");
  if (p[0] === "two" && p[1] === "thousand") return 2000 + p.slice(2).reduce((a, x) => a + (NUM[/** @type {keyof NUM} */ (x)] ?? 0), 0);
  const hi = NUM[/** @type {keyof NUM} */ (p[0])] * 100, rest = p.slice(1).filter((x) => x !== "oh");
  return hi + rest.reduce((a, x) => a + (NUM[/** @type {keyof NUM} */ (x)] ?? 0), 0);
};

/** The date a sentence tells, as a timeline point, or null. @param {string} s */
export function dated(s) {
  if (/\?["”']?$/.test(s) || SPARE.test(s)) return null;
  const plain = clean(s).replace(/-/g, " "), m = YEAR.exec(plain);
  if (!m) return null;
  const year = yearValue(m[2]);
  if (!(year >= 1600 && year <= 2099)) return null;
  const month = m[1] ? cap(m[1].slice(0, 3).toLowerCase()) : "";
  // The label: the act told beside the date ("the association hired an engineering firm" -> "Association hired firm").
  const after = plain.slice(Number(m.index) + m[0].length), before = plain.slice(0, m.index);
  const clause = (/^\s*,/.test(after) && !/^\s*,\s*(?:and|but|or)\b/i.test(after)) || !toks(before).length ? after.replace(/^\s*,\s*/, "") : before;
  const t = act(clause);
  return t ? { when: (month ? `${month} ` : "") + String(year), key: year * 12 + (month ? MONTHS.indexOf(m[1].toLowerCase()) : 0), t } : null;
}

const PREP = /^(?:around|of|in|on|at|near|from|with|by|to|for|under|over|into|about|after|before|during|between|through|along|across|against|onto|upon|toward|towards|within|without|below|above|beneath|beside|behind|inside|outside|until|since|like|per)$/i;
const UNIT = /^(?:inches|inch|feet|foot|tons?|gallons?|barrels?|percent|dollars?|million|billion|thousand|hundred|miles?|acres?|pounds?|degrees?|meters?|metres?|cubic|yards?|number|lot|lots|most|some|many|part|half)$/i;
const NUMBER = /^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|\d[\d,.]*)$/i;
const PARTICIPLE = new RegExp(`^(?:[a-z]{2,}ed|${EN}|told|built|made|held|lost|found|said|paid|sold|kept|left|brought|thought|caught|taught|done)$`, "i");
const isVerb = (/** @type {string} */ x) => !NOT_ED.test(x) && (VERB.test(x) || PARTICIPLE.test(x));
/** Who did what, in the voice's own words: subject, "not", the act and what it was done to. @param {string} clause @returns {string | null} */
export function act(clause) {
  const w = toks(clause.split(/[,;:]/)[0] ?? "").map((x) => x.replace(/[,;:]$/, ""));
  const heavy = (/** @type {string} */ x) => !LITTLE.has(bare(x)) && !PRONOUN.test(bare(x)) && !AUX.test(bare(x)) && !PREP.test(bare(x)) && !/ly$/i.test(bare(x)) && !NUMBER.test(bare(x)) && !/^(?:could|would|should|might|will|can|about|some|nearly|almost)$/i.test(bare(x));
  // The first act with a subject before it. A participle after "a"/"the" names a thing ("the estimated cost"), and "named"/"called"
  // before a name is no act.
  let v = -1, subject = "";
  for (let i = 1; i < w.length && !subject; i += 1) {
    const x = bare(w[i]);
    if (!(isVerb(x) || /^(?:hired|began|went|came|asked)$/i.test(x)) || /^(?:a|an|the|its|their|his|her)$/i.test(bare(w[i - 1])) || (/^(?:named|called)$/i.test(x) && /^[A-Z]/.test(w[i + 1] ?? ""))) continue;
    const pre = w.slice(0, i), heavyAt = pre.map((y, k) => (heavy(y) ? k : -1)).filter((k) => k >= 0);
    if (!heavyAt.length) continue;
    // The head of the first noun phrase: "work around the pool" -> work, "the National Bureau of Standards" -> Bureau, "Havens Steel"
    // kept whole, "eleven inches of rain" -> rain.
    const prepAt = pre.findIndex((y, k) => k > heavyAt[0] && PREP.test(bare(y)));
    const inPhrase = heavyAt.filter((k) => prepAt < 0 || k < prepAt);
    let at = inPhrase[inPhrase.length - 1];
    if (UNIT.test(bare(pre[at])) && prepAt >= 0) { const later = heavyAt.filter((k) => k > prepAt); if (later.length) at = later[later.length - 1]; else continue; }
    if (UNIT.test(bare(pre[at]))) continue;
    subject = /^[A-Z]/.test(pre[at]) && at > 0 && /^[A-Z]/.test(pre[at - 1]) && heavyAt.includes(at - 1) && (at - 1 > 0 || !/^(?:In|On|At|By|After|Before|The)$/.test(pre[0])) ? `${pre[at - 1]} ${pre[at]}` : pre[at];
    v = i;
  }
  if (v <= 0) return null;
  const pre = w.slice(0, v);
  const neg = pre.some((x) => /^(?:not|never)$/i.test(bare(x)) || /n't$/i.test(x)) ? "not" : "";
  const aux = !neg && PARTICIPLE.test(bare(w[v])) && AUX.test(bare(w[v - 1] ?? "")) ? bare(w[v - 1]) : "";
  /** @type {string[]} */ const obj = [];
  let cut = true;
  for (const x of w.slice(v + 1, v + 5)) { if (PREP.test(bare(x)) || /^(?:that|which|who|when|while|because|and|but|being|so|as)$/i.test(bare(x))) { cut = false; break; } obj.push(x); }
  // A name or an amount cut off at four words ("renamed the Hyatt Regency Crown", "passed sixty-five billion") is no label.
  if (v + 5 >= w.length) cut = false;
  if (cut || obj.some((x) => NUMBER.test(bare(x)) || UNIT.test(bare(x)))) obj.length = 0;
  const named = obj.length && /^[A-Z]/.test(obj[obj.length - 1]) && (/^[A-Z]/.test(w[v + 1 + obj.length] ?? "") || (obj.length > 1 && /^[A-Z]/.test(obj[obj.length - 2])));
  if (named) obj.length = 0;
  const head = obj.filter((x) => !LITTLE.has(bare(x)) && !PRONOUN.test(bare(x)) && !/^(?:them|him|her|us|me)$/i.test(bare(x)) && !/^(?:aside|away|up|down|out|off|back|together)$/i.test(bare(x))).pop();
  // "The case went" says nothing on a timeline: a bare going, coming or beginning needs what it reached.
  if (!head && /^(?:went|came|began|got|took|made|gave|moved|was|were|put|set|based|found|wrote|passed|reached|hit|had|left|sent|said|told|asked|thought|carried|given|believed|knew|called|added|washed|opened)$/i.test(bare(w[v])) && !(bare(w[v]) === "told" && AUX.test(bare(w[v - 1] ?? "")))) return null;
  // Too long for a box: the first name of a pair goes, then the helping verb, then what it was done to.
  const short = subject.split(" ").pop() ?? subject;
  for (const words of [[subject, aux, neg, w[v], head ?? ""], [short, aux, neg, w[v], head ?? ""], [short, neg, w[v], head ?? ""], [short, aux, neg, w[v]]]) {
    const text = words.filter(Boolean).join(" ");
    if (words.filter(Boolean).length >= 2 && text.length <= 28) return cap(text);
  }
  return null;
}

/**
 * The drawing plan of a voice, by rule. Same answer as planDrawings: moments for render/visual-plan.mjs, the drawings kept, and what was refused.
 * @param {string} text @returns {{ moments: any[], kept: any[], refused: string[] }}
 */
export function ruleDrawings(text) {
  const S = sentences(text);
  /** @type {any[]} */ const cands = []; /** @type {string[]} */ const refused = [];
  S.forEach((s, i) => {
    const l = listIn(s);
    if (!l) return;
    const boxes = l.items.map((x) => ({ t: label(x), s: i }));
    if (boxes.some((b) => !b.t)) { refused.push(`list in sentence ${i}: an item has no short label`); return; }
    const d = l.k === "steps" ? { k: "steps", boxes: boxes.slice(0, 4) } : { k: "parts", head: { t: l.head, s: i }, boxes: boxes.slice(0, 4) };
    const c = checkBoxes(d, S);
    if (typeof c === "string") refused.push(`sentence ${i}: ${c}`); else cands.push(c);
  });
  // Timelines: the dated sentences of one stretch, in order of time, drawn on the last of them.
  /** @type {{ s: number, when: string, key: number, t: string }[]} */ const dates = [];
  S.forEach((s, i) => { const d = dated(s); if (d) dates.push({ s: i, ...d }); });
  for (let a = 0; a < dates.length;) {
    let b = a;
    while (b + 1 < dates.length && dates[b + 1].s - dates[b].s <= RULES.timelineSpan && dates[b + 1].key > dates[b].key) b += 1;
    const run = dates.slice(a, b + 1).filter((d, j, all) => all.findIndex((x) => x.when === d.when) === j).slice(-RULES.maxItems);
    if (run.length >= 3 && new Set(run.map((d) => d.t.toLowerCase())).size === run.length) {
      const at = run[run.length - 1].s;
      cands.push({ k: "timeline", lo: at, hi: at, items: run.map((d) => ({ year: d.when, label: d.t })) });
    }
    a = b + 1;
  }
  // One stretch of the voice explained once, a few sentences apart, at most one drawing in RULES.perSentences sentences.
  /** @type {any[]} */ const out = [];
  const most = Math.max(1, Math.ceil(S.length / RULES.perSentences));
  // The opening teaser says a line twice (local/voice-film.mjs teaserRecording): one drawing for it, at its later telling.
  const seen = new Set();
  for (const c of [...cands].sort((x, y) => y.lo - x.lo)) { const k = ruleLine(c); if (seen.has(k)) cands.splice(cands.indexOf(c), 1); else seen.add(k); }
  for (const c of cands.sort((x, y) => (y.boxes?.length ?? y.items.length) - (x.boxes?.length ?? x.items.length) || x.lo - y.lo)) {
    if (out.length >= most) break;
    if (!out.some((o) => c.lo <= o.hi + RULES.gap && o.lo <= c.hi + RULES.gap)) out.push(c);
  }
  out.sort((x, y) => x.lo - y.lo);
  const timeline = (/** @type {any} */ c) => ({ quote: S[c.lo].split(" ").slice(0, 14).join(" "), source: "narration rule", seconds: 6, graphic: { template: "timeline", data: { items: c.items, active: c.items.length - 1 } } });
  return { moments: out.map((c) => (c.k === "timeline" ? timeline(c) : { ...moment(c, S), source: "narration rule" })), kept: out, refused };
}

/** @param {any} c */
export const ruleLine = (c) => (c.k === "timeline" ? c.items.map((/** @type {any} */ i) => `${i.year} ${i.label}`).join(" · ") : drawingLine(c));

// The final pass knows the actual narration clock, including an uploaded
// voice that has no script plan. Match a complete assertion. The first
// capture is the spoken label, the second (optional) is a later reveal.
// A model's inferred cause, a topic name or picture metadata cannot trigger it.
/** @type {Array<[string,string,RegExp]>} */
const studies = [
  ["suspension", "hanger", /^(?:the )?(?:original )?(?:design|plan) called for (one long rod) on each (hanger)$/],
  ["suspension", "washer", /^under each beam, a (nut and a washer) hold the beam up on the (threaded rod)$/],
  ["suspension", "crossbeam", /^(?:the |steel )?(rods) pass through (steel crossbeams) that carry the floor$/],
  ["bridge", "eyebar", /^(?:each link in the chain was |the link was )a long (steel bar), called an (eyebar), with a round hole at each end$/],
  ["bridge", "deckTwist", /^(?:the )?(?:bridge )?(deck) (?:began to |started to )(twist)(?:, with one side rising while the other fell(?:, and the twisting grew larger with every cycle)?)?$/],
  ["hydrology", "silt", /^where the (water slows down), the (soil drops)$/],
  ["dam", "core", /^it holds water because the center, called the (core), is made of material that (water cannot easily pass through)$/],
  ["dam", "gravity", /^(?:a |the )(gravity dam) holds back (water) (?:mostly |mainly )?by being heavy$/],
  ["dam", "resistance", /^(?:the )?(?:sheer )?(mass of concrete) resists the (push of the water)$/],
  ["pressure", "tank", /^a (full tank) holds (?:an enormous amount of |a large amount of )?(stored energy)$/],
  ["record", "inquiry", /^(?:the [a-z ]{3,78}, (?:known as|or) )?([a-z]{2,8}),? (?:opened|launched|began|started) (?:an? |the )?(?:full |independent )?((?:technical |formal |safety )?(?:investigation|inquiry|review))$/],
  ["survey", "survey", /^(?:investigators|engineers|they) had to work out what the (?:building|bridge|structure|dam|tower) was (supposed to be), what it (actually was)(?:, and how it changed over [a-z -]+ years)?$/],
  ["ruling", "excluded", /^(?:(?!never |not |nobody |none |no |nothing )[a-z]{2,8}|investigators|engineers|the team) (?:also )?(ruled out) (?:some |several )?(?:popular )?(explanations|theories)$/],
  ["evidence", "salt", /^(?:they|investigators|engineers) (?:studied|examined) how far (salt and water) had attacked the (concrete)$/],
  ["load", "combined", /^it is a list of (margins) that were too thin, of (weights) that crept up, and of steel that rusted$/],
  ["resistance", "capacity", /^(?:it|the structure) carries its (load) every second of every day, and it fails when the load becomes (greater than what is left)$/],
  ["evidence", "sample", /^(?:it|they|investigators|engineers|the team) (collected (?:pieces|samples|fragments)) of the (?:structure|dam|bridge|building|aircraft|wreckage)(?:, (tested) the concrete and the steel, reviewed the drawings and records, and built detailed computer models)?$/],
  ["comparison", "compare", /^(?:they|investigators|engineers|the team) compared the (original (?:drawings|plans|blueprints)) (?:with|against|to) the ((?:real|actual|finished) (?:building|structure|bridge|tunnel|dam))$/],
  ["laboratory", "materials", /^(?:they|investigators|engineers|the team) (tested the concrete) and (measured the steel)$/],
  ["evidence", "model", /^(?:and )?(?:they|investigators|engineers|the team) (?:used|built|created) (?:detailed )?(computer models) to (?:test|study|examine|compare)(?:, one by one,)? (?:every explanation that people had suggested|the design|the structure|the bridge|the dam|the tower|the tunnel|the building|the failure|the collapse|the accident)$/],
  ["record", "report", /^(?:in (?:january|february|march|april|may|june|july|august|september|october|november|december)(?: [a-z-]+){0,4}, )?(?:(?!never |not |nobody |none |no |nothing )[a-z]{2,8}|the (?:board|team|agency|commission)|investigators) (?:published|released) (?:its |their |the )?((?:technical|final|preliminary) (?:findings|report))$/],
  ["comparison", "code", /^(?:the )?(?:original )?(?:design|building|structure|bridge|dam|tunnel) (did not meet) the ((?:building|safety|design) (?:codes|standards))(?: that were in force when it was built)?$/],
  ["record", "plans", /^(?:the )?(?:building|bridge|dam|tunnel|structure)(?: as built)? (did not follow) (?:its own|the|the original) (blueprints|plans|drawings)(?:, which reduced the margins even further)?$/],
  ["resistance", "margin", /^(?:the )?(?:building|design|structure|bridge|dam|tunnel|tank|tower|deck|platform) had (inadequate margins of safety|too little reserve strength|very little extra strength in reserve)$/],
  ["resistance", "reserve", /^(?:it|the (?:building|structure|bridge|tower|dam|tunnel|platform)) had (very little extra strength) in reserve$/],
  ["load", "weight", /^(?:(?:later )?(?:changes and additions|additions|repairs) to the (?:pool deck|deck|bridge|roof|structure)|(?:the )?(?:new|extra) (?:equipment|concrete|machinery|pavement)) (?:did )?(added weight|add weight|increased the load)(?:, and the slab was never designed to grow heavier forever)?$/],
  ["load", "progression", /^(one failure) (?:causes|caused|triggers|triggered) (another)(?:, and another)?(?:, until much more falls than the first piece)?$/],
  ["finding", "exclude", /^(?:it|they|the team|investigators) found that (vibration from nearby construction|corrosion|vibration|wind|flooding|erosion|water pressure|fatigue|the earthquake|the fire) was (not the cause)$/],
  ["materials", "slab", /^(?:(?:now, )?the floors in (?:this|the) building were |(?:a|the) (?:building|structure) (?:was|is) held up by columns and )((?:flat )?(?:concrete )?slabs)(?:, resting directly on (columns), with no beams between them)?$/],
  ["materials", "seal", /^the (?:deck|roof|slab|tunnel) had a (waterproofing layer) under its surface to keep the (water) out of the (?:slab|concrete|tunnel)$/],
  ["water", "ponding", /^the (?:waterproofing|deck|surface|roof) had (not been sloped), so (rainwater) sat on it instead of draining away$/],
  ["materials", "expansion", /^(?:and )?(rust) (?:takes|took) up (more room) than steel$/],
  ["materials", "corrosion", /^(?:the )?(corrosion) of the (rebar) in the concrete weakened (?:it|the slab|the deck|the structure)$/],
  ["bridge", "plate", /^(?:at those joints, )?(?:they|the members|the beams) (?:are|were) connected by (?:large )?(?:flat )?(steel sheets) called (gusset plates)$/],
  ["bridge", "bow", /^(?:inspection photographs (?:from [a-z -]+ )?(?:later )?showed that )?(?:some |the )?(gusset plates) (?:were|had) (bowed)$/],
  ["bridge", "truss", /^(?:the )?(?:main section|bridge|span) (?:was|is) a (steel truss), a framework of (triangles) built to carry weight$/],
  ["hydrology", "blockage", /^(?:they tried to unclog the spillway, where )?(?:the )?(?:grate and the fish trap|screens|grates) were (blocked with debris)$/],
  ["hydrology", "screen", /^(?:they|workers|crews|engineers) (?:put|installed|placed) a (fish screen) across the (spillway)$/],
  ["water", "spill", /^(?:(?:for the first time since [a-z -]+|on [a-z -]+), )?(?:water (?:flowed|spilled|poured) over|operators sent water down) the ((?:main |emergency )?spillway)(?: and soon noticed an unusual flow)?$/],
  ["hydrology", "bypass", /^(?:a |the other is a )(spillway)(?: at one end carried flood water|, a channel that carries overflow) (around the dam)$/],
  ["water", "rise", /^(?:(?:when he got back|for about a month), )?(?:the )?(water|lake|reservoir)(?: in the wells beside it)? (?:was|had been) (?:still )?(rising)(?: fast| at a startling rate| rapidly)?$/],
  ["pressure", "expansionGas", /^(gas) expands(?: enormously| rapidly)? as it (rises)(?:, because the pressure around it falls)?$/],
  ["pressure", "balance", /^the weight of (?:that|the) (column of mud) pushes back against the (pressure) in the rock$/],
  ["well", "replacement", /^(?:then )?(?:the )?(heavy mud|drilling mud) (?:is|was) replaced (?:with|by) (?:lighter )?(seawater)$/],
  ["well", "mud", /^(?:the crew|they) (?:holds?|held) them down with (heavy drilling mud) filling the (well)$/],
  ["tunnel", "ingress", /^(?:the )?(seawater|water|floodwater|groundwater) (?:poured|flowed|rushed|seeped) into the ((?:rail |access |service |subway )?tunnel)(?: through (?:a|the) (?:gap|opening|crack))?$/],
  ["tunnel", "pump", /^(?:the )?(pumps) (?:removed|drained|pumped) (?:the )?water (?:out of|from) the (tunnel|basement|garage|shaft)$/]
];

const disputed = /\b(?:hypothes\w+|theor(?:y|ies)|if|could|might|would|may|alleged\w*|deny|denied|speculation|fiction|suppose|rumou?r|simulation|incorrect|unconfirmed|imagine|scenario|supposedly|uncertain|myth|false|disputed|claim(?:ed|s)?|assume|assumed|prediction|perhaps|probably)\b|\?/i;

/** @param {any[]} words */
export function timedStudies(words) {
  const out = [];
  /** @type {any[]} */
  let line = [];
  let prior = "";
  for (const [i,w] of words.entries()) {
    line.push(w);
    if (!/[.!?]$/.test(String(w.text))) continue;
    const row = line;
    line = [];
    const text = row.map(x=>String(x.text).trim()).join(" ");
    const previous = prior;
    prior = text;
    if (row.some(x=>/\s/.test(String(x.text).trim())) || row.length>42 || disputed.test(text.replace(/ruled out (?:some |several )?(?:popular )?theories/i,"")) ||
        row.some((x,k)=>!Number.isFinite(x.start) || x.confidence!=null && x.confidence<.6 ||
          k && (x.start<=row[k-1].start || x.start-row[k-1].start>1.9))) continue;
    const s = text.toLowerCase().replace(/^(?:and )?(?:first|second|third|fourth|fifth|sixth), /,"").slice(0,-1);
    for (const [family,kind,re] of studies) {
      const m = re.exec(s);
      if (!m) continue;
      // Reporting disagreement does not make the opening of a formal inquiry
      // speculative. Keep all other uncertainty guards, including questions.
      if (disputed.test(previous) && !(kind==="inquiry" &&
          /\btheor(?:y|ies)\b.*\b(?:supporters|critics|proponents|advocates)\b/i.test(previous) &&
          !disputed.test(previous.replace(/\btheor(?:y|ies)\b/gi,"")))) continue;
      if(kind==="inquiry" && (!/^[A-Z]{2,8}$/.test(row.find(w=>w.text.replace(/,$/,"").toLowerCase()===m[1])?.text.replace(/,$/,"")??"") ||
          /\b(?:not|never|no|nobody|none|nothing|false|rumor)\b/.test(s))) continue;
      // Labels are bounded literal phrases selected by the grammar. Respect
      // token boundaries ("water" must not fire on "waterproofing").
      const cueAt = (/** @type {string} */ phrase) => {
        const source = text.toLowerCase();
        const pos = source.search(new RegExp("\\b"+phrase+"\\b"));
        return pos<0 ? undefined : row[source.slice(0,pos).split(/\s+/).filter(Boolean).length]?.start;
      };
      const cue = cueAt(m[1]);
      const reveal = m[2] ? cueAt(m[2]) : cue;
      const next = words[i+1]?.start;
      if (!Number.isFinite(cue) || !Number.isFinite(reveal) || reveal<cue || reveal-cue>5.8) break;
      const end = Math.min(Number.isFinite(next)?next:Infinity, Number(w.end??w.start)+.65);
      if (!Number.isFinite(end) || !(end>reveal+.35) || end-w.start>2.5) break;
      const start = Math.max(row[0].start, kind==="inquiry"?end-7.8:Math.min(cue-.45,end-3.2),reveal-5.8);
      const structure = /\b(bridge|tunnel|dam|building|tower)\b/.exec(s)?.[1] ?? "";
      // If a source document occupies the sampling or testing clause,
      // keep the independently spoken review and modelling cues available.
      const review=kind==="sample" && m[2] ? cueAt("drawings") : undefined;
      const model=kind==="sample" && m[2] ? cueAt("computer models") : undefined;
      const continuation=Number.isFinite(review) && Number.isFinite(model) && review<model && end>model+.6
        ? {review,model,end} : null;
      out.push({family,kind,structure,...(continuation?{continuation}:{}),label:kind==="inquiry"?m[1].toUpperCase():m[1],detail:m[2]??"",text,at:start,cue,reveal,end:Math.min(end,start+7.8)});
      break;
    }
  }
  return out;
}
// Match a complete physical relation, not a keyword. The drawing shows only
// a section, never an inferred cause of failure or a made-up dimension.


/** @param {string} line */
export function materialSection(line) {
  if (/\b(?:if|never|without|no|might|may|would|could|should|imagine|alleged|denied|possible|perhaps|supposed|rumou?r|claimed|theory|disputed)\b|n['’]t\b|[?"“”]/i.test(line)) return null;
  const slab = isoSlab({x:30,y:41,w:90,h:19,d:10,fill:.32});
  const layer = isoSlab({x:30,y:39,w:90,h:2,d:10,step:1,tone:"orange",fill:.8});
  const wet = {kind:"path",step:2,tone:"cyan",fill:.62,d:"M33 38 Q43 32 55 34 T80 33 T105 35 L117 38 Z"};
  const cam = {orbit:2,push:.04};
  let m;
  if ((m=/^(?:the |a )?(deck|roof|wall|slab) (?:had|has) (?:a |an )?(waterproofing (?:layer|membrane)) (?:under|beneath) (?:its|the) (surface)\b(?: to keep water out| to keep the water out of the slab)?[.!]$/i.exec(line))) {
    return {cam,steps:[m[1],m[2],m[3]],parts:[...slab,...layer,...isoSlab({x:30,y:36,w:90,h:3,d:10,step:2,tone:"paper",fill:.45})]};
  }
  if ((m=/^(?:the )?(waterproofing|membrane|roof|deck) (?:had not been|was not|is not) sloped,? so (rainwater|water) (?:sat|sits|pooled|pools) on it(?: instead of draining away)?[.!]$/i.exec(line))) {
    return {cam,steps:[m[1],"not sloped",m[2]],parts:[...slab,...layer,wet]};
  }
  if ((m=/^the (damage|corrosion|cracking) was under the (surface) of the (deck|slab|roof), on the (ceiling) of the (parking garage|garage|basement|room)(?:, where people parked their cars)?[.!]$/i.exec(line))) {
    // Show the two faces of the same slab, not two unrelated locations.
    return {cam,steps:[m[3],m[4],m[1]],parts:[...slab,
      {kind:"line",x1:30,y1:60,x2:120,y2:60,tone:"cyan",step:1,w:1.2},
      {kind:"line",x1:64,y1:60,x2:87,y2:60,tone:"orange",step:2,w:2.5}]};
  }
  if (/\bnot\b/i.test(line)) return null;
  if ((m=/^(?:over the years, )?(?:that |the )?(standing water|rainwater|water) (?:had |has )?(?:badly )?damaged the (concrete slab|deck|roof) (?:underneath|below)[.!]$/i.exec(line))) {
    return {cam,steps:[m[2],m[1],"damaged"],parts:[...slab,{...wet,step:1,d:"M33 40 Q50 33 68 36 T100 36 L117 40 Z"},
      ...[49,73,99].map(x=>({kind:"line",tone:"orange",step:2,w:2,x1:x,y1:42,x2:x+7,y2:42}))]};
  }
  if ((m=/^(?:and )?(rust) (?:takes up|occupies) (more room|more space) than (steel)[.!]$/i.exec(line))) {
    // Qualitative expansion only. No axis, factor, or implied measured scale.
    return {steps:[m[3],m[1],m[2]],parts:[
      {kind:"circle",cx:80,cy:45,r:12,tone:"steel",fill:.75},
      ...[15,19].map((r,i)=>({kind:"circle",cx:80,cy:45,r,step:i+1,tone:"orange",w:2,fill:.14}))]};
  }
  if ((m=/^(?:the )?(cracks|fractures) (?:let in|admit|allowed in) (?:more )?(water|rainwater|moisture)[.!]$/i.exec(line))) {
    const d="M77 29 L77 41 L83 47 L78 53 L80 58";
    return {steps:[m[1],m[2]],parts:[...slab,{kind:"path",d,tone:"paper",w:1.4}],flows:[{d,step:1,tone:"cyan",w:1.2}]};
  }
  return null;
}

/** Keep exact word times even when the teaser repeats the sentence.
 * @param {any[]} words @param {any[]} scenes @param {any[]} brain */
export function timedDrawings(words, scenes=[], brain=[]) {
  const tokens=words.map(w=>String(w.text??w.word??"").trim());
  const base=ruleDrawings(tokens.join(" "));
  const gaps=scenes.filter(s=>s.graphic && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end>s.start)
    .map(({sc,start,end})=>({sc,start,end}));
  const moments=[...brain];
  const key=(/** @type {string} */ s)=>s.toLowerCase().replace(/\s+/g," ").trim().split(" ").slice(0,14).join(" ");
  const used=new Set(brain.map(m=>key(String(m.quote??""))));
  const last=new Map();
  /** @type {any[]} */
  const sections=[];
  // The same word-level section cues used by the overlay pass. Give these
  // their own readable shot before the fallback overlay pass.
  for(const study of spokenStudies(words.map((w,i)=>({...w,text:tokens[i]})))){
    if(study.event || study.change) continue;
    const {line,text,kind,times}=study;
    const at=line[0].start;
    if(!Number.isFinite(at) || at<MOMENT_OPEN.untilSeconds) continue;
    const span=Math.max(4,Math.ceil(line.at(-1).start-at+.9));
    if(!(span<=7) || times.some((t,i)=>!Number.isFinite(t)||t<at||t>at+span-.5||i&&t<=times[i-1])) continue;
    sections.push({at,quote:text,seconds:span,graphic:{template:"sectionStudy",data:{
      kind,offset:0,cue:0,span,times:times.map(t=>t-at)
    }}});
  }
  let start=0, previous="";
  for(let i=0;i<tokens.length;i++){
    if(!/[.!?]["”']?$/.test(tokens[i]) || /^(?:mr|mrs|dr|st|u\.s|a\.m|p\.m)\.$/i.test(tokens[i])) continue;
    const quote=tokens.slice(start,i+1).join(" "), at=words[start].start;
    start=i+1;
    const guarded=/\b(?:if|imagine|suppose|hypothetical|myth|false|rumou?r|unconfirmed|disputed|theory)\b/i.test(previous);
    const prior=previous;
    previous=quote;
    if(!Number.isFinite(at)) continue;
    last.set(key(quote),at);
    // A relative interval is itself evidence, even when neither calendar
    // date is known. No back-calculated year or implied cause.
    const interval=/^(?:that was|it was|there was) (?:a |an )?((?:written |formal |public )?(?:warning|inspection|report|test|review|repair|shutdown|alarm))(?: from (?:a |an )?[a-z ]+)?[,]? ((?:two|three|four|five|six|seven|eight|nine|ten|[1-9]\d?) (?:days|weeks|months|years)) before the (collapse|failure|flood|accident|earthquake|fire|explosion|launch|opening)[.!]$/i.exec(quote);
    if(interval && !/\b(?:hypothetical|suppose|imagine|false|myth|theory|unconfirmed|disputed)\b/i.test(prior) && !/\b(?:not|never|no|if|would|could|might)\b/i.test(quote)){
      const [,first,between,end]=interval;
      sections.push({quote,at,seconds:5,graphic:{template:"timeline",data:{active:1,items:[
        {year:cap(first),label:between+" before"},{year:cap(end),label:""}
      ]}}});
    }
    // Explicit instrument lists form a fan, not a causal chain.
    const tools=/\b(look closely|inspect|examine|test|measure|check),? (?:with|using) (.+?)(?:, (?:at|in|on|before|after) .*)?[.!]$/i.exec(quote);
    if(tools && !guarded && !/\b(?:denied|alleged|refused|failed|wrong|impossible|prevented)\b/i.test(quote) && !/\b(?:not|never|no|if|would|might|without|instead|could|or)\b|n['’]t/i.test(quote)){
      const items=tools[2].split(/,? and |, /i).map(x=>x.replace(/^(?:a|an|the) /i,""));
      if(items.every(x=>/^(?:hammer|drill|trained eye|camera|sensor|probe|microscope|laser|scanner|ruler|level|gauge|calipers|ultrasound|radar)s?$/i.test(x))){
        const c=checkBoxes({k:"parts",head:{t:tools[1],s:0},boxes:items.map(t=>({t,s:0}))},[quote]);
        if(typeof c!=="string") sections.push({...moment(c,[quote]),quote,at});
      }
    }
    // Simultaneous statements share a parent. No verdict or causal arrow
    // from one observation to the other.
    const pair=/^both (?:things were true|reports came|signals arrived) (at once): (?:a |an )?([a-z ]+),? and (?:a |an )?([a-z ]+?)(?: in the room)?[.!]$/i.exec(quote);
    if(pair && !guarded && !/\b(?:no|not|never|if|or|without|would|could|might)\b/i.test(quote)){
      const c=checkBoxes({k:"parts",head:{t:cap(pair[1]),s:0},boxes:pair.slice(2).map(t=>({t:cap(t),s:0}))},[quote]);
      if(typeof c!=="string") sections.push({...moment(c,[quote]),quote,at,seconds:5});
    }
    // Contrast a visible surface defect with a hidden one. A denial
    // of visibility does not imply a denial of corrosion.
    if(/^a crack in (?:a|the) (?:wall|slab|deck) is easy to see[.!]$/i.test(prior) &&
       /^rust inside (?:a|the) concrete slab is not[.!]$/i.test(quote)){
      sections.push({quote,at,seconds:4,graphic:{template:"sectionStudy",data:{
        kind:"cover",offset:0,span:4,cue:0,times:[1.2]
      }}});
    }
    const cost=/^(?:the )?(?:repair |construction |project )?costs (rose|fell|went up|went down|increased|decreased)[.!]$/i.exec(quote);
    if(!guarded && cost && gaps.some(s=>at>=s.start && at<s.end)){
      const direction=/^(rose|went up|increased)$/i.test(cost[1])?"up":"down";
      sections.push({quote,at,seconds:4,graphic:{template:"trend",data:{kind:"cost",direction,cue:0,actionAt:.6}}});
    }
    const data=!guarded && materialSection(quote);
    if(data) sections.push({quote,at,seconds:Math.min(6,Math.max(4,Math.ceil((words[i].end??at)-at))),graphic:{template:"mechanism",data:{...data,actionAt:1}}});
  }
  // Offer a full view when the sentence has no matching picture or the
  // editor would otherwise have to hold text over a poor picture. Shorter
  // subjects can still use the split overlay pass on the final timeline.
  for(const row of timedStudies(words)){
    const {at,end,cue,reveal,kind,family,structure,label,detail,text}=row;
    if(at<30 || end-at<3.8 || !gaps.some(g=>g.start<=at && g.end>at)) continue;
    const span=Math.min(7.8,Math.max(4,end-at));
    if(reveal-at>span-.45) continue;
    sections.push({quote:text,at,seconds:span,...(row.continuation?{continuation:row.continuation}:{}),graphic:{template:family+"Study",data:{
      study:true,kind,family,structure,label,detail,span,offset:0,cue:cue-at,reveal:reveal-at
    }}});
  }
  // Prioritize a specific location or process over an analogy.
  const comparison=(/** @type {any} */ m)=>Number(m.graphic.data.parts?.[0]?.kind==="circle");
  sections.sort((a,b)=>comparison(a)-comparison(b));
  for(const m of [...base.moments,...sections]){
    const k=key(m.quote);
    if(used.has(k)) continue;
    const at=m.at??last.get(k);
    const gap=gaps.find(s=>at>=s.start && at<s.end);
    moments.push({...m,at,source:gap?"picture-gap":"narration rule",...(gap?{sc:gap.sc}:{})});
    used.add(k);
  }
  return {moments,gaps,kept:base.kept,refused:base.refused};
}
