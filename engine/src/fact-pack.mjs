/**
 * The fact pack: one checked fact file per topic, made from pages that were really opened (never from a model's memory,
 * never from our own script). The picture, animation, map and packaging planners read this one JSON; the fact check
 * (fact-check.mjs) holds the voice against it.
 *
 * Why (22 Dec 2026): all 50 topic packs said `verified: true` while no figure carried a link, every map point was 0,0 and
 * the ten hand-made timelines were our own script's sentences, so the claim ledger let a script confirm itself.
 *
 * Schema (stable; add fields, never rename):
 *   { version, kind: "fact-pack", slug, subject, builtAt,
 *     sources:  [{ id, url, title, site, tier }]          tier 1 official or engineering record, 2 reference, 3 other
 *     evidence: [{ id, text, src }]                       the sentences facts rest on, quoted from their page
 *     numbers:  [{ value, hi, dim, unit, noun, concept, text, evidence, sources, sites }]
 *     timeline: [{ date, precision, clock, text, evidence, sources }]   date "1976-06-05", clock "11:57" or null
 *     places:   [{ name, lat, lon, mentions, role }]      role "site" for the place it happened
 *     people:   [{ name, role, evidence, sources }]
 *     causeChain: [{ stage, order, text, evidence, sources }]   stage condition | warning | trigger | mechanism | failure | consequence
 *     conflicts: [{ concept, dim, values: [{ value, unit, sources }] }]
 *     quality:  { official, sites, sentences } }
 * Pure: pages in, pack out. local/fact-pack.mjs opens the pages.
 */
import { factSentences, measuresIn, PEOPLE } from "./fact-measures.mjs";

export const FACT_PACK_VERSION = 1;
export const PACK_LIMITS = Object.freeze({ evidence: 900, numbers: 160, timeline: 80, people: 24, places: 16, chain: 14, minWords: 6, maxChars: 420 });

const STOP = new Set("a an the and or but of to in on at by for from with as that this these those it its is are was were be been being he she they them his her their there here which who whom whose what when where how why than then so if not no nor only also about over under into out up down off after before during between through more most some any each all both few many much very just still even would could should may might can will had has have did do does said says one two you your we our us i my".split(" "));

/** Words that mean the same thing to a fact ("tall", "height", "high"): the attribute a measure belongs to. */
export const CONCEPTS = Object.freeze(/** @type {[string, RegExp][]} */ ([
  ["dead", /\b(?:dead|deaths?|died|die|kill|kills|killed|killing|lives|fatalit\w+|perish\w+|drown\w*|victims?|death toll|bodies|lost their lives|claimed)\b/i],
  ["injured", /\b(?:injur\w+|hurt|wounded|hospitali[sz]ed)\b/i],
  ["missing", /\bmissing|unaccounted\b/i],
  ["evacuated", /\b(?:evacuat\w+|homeless|displaced)\b/i],
  ["livestock", /\b(?:livestock|cattle|animals|cows|head of)\b/i],
  ["homes", /\b(?:homes?|houses|buildings?|dwellings|structures)\b/i],
  ["claims", /\b(?:claims?|compensation|settle\w+|paid out|payments?)\b/i],
  ["damage", /\b(?:damages?|losses|property)\b/i],
  ["cost", /\b(?:costs?|contract|budget|price|bid|worth|spent|expens\w+|build it)\b/i],
  ["height", /\b(?:high|tall|height|structural height)\b/i],
  ["depth", /\b(?:deep|depth)\b/i],
  ["length", /\b(?:long|length|crest length|stretch\w*|span\w*)\b/i],
  ["width", /\b(?:wide|width|thick\w*|across|diameter|base width)\b/i],
  ["distance", /\b(?:downstream|upstream|north\w*|south\w*|east\w*|west\w*|away|from the|below|above|miles (?:of|from))\b/i],
  ["flow", /\b(?:flow\w*|cfs|cubic feet per second|discharge|leak\w*|seep\w*|spring\w*|pour\w*|breach)\b/i],
  ["weight", /\b(?:weigh\w*|weight|load\w*)\b/i],
  ["failed", /\b(?:collaps\w+|fail(?:ed|ure|s)?|breach\w*|burst\w*|broke|gave way|fell|disaster|explo\w+|crash\w*|sank)\b/i],
  ["opened", /\b(?:open(?:ed|ing)|dedicat\w+|inaugurat\w+|complet\w+|finish\w+|in service)\b/i],
  ["begun", /\b(?:began|begin\w*|start\w*|commenc\w+|broke ground|construction (?:of|on)|awarded)\b/i],
  ["law", /\b(?:act|law|congress|signed|passed|authori[sz]\w+|legislat\w+|bill|order\w*)\b/i],
  ["report", /\b(?:report\w*|panel|investigat\w+|inquiry|commission|found|conclu\w+)\b/i],
  ["fill", /\b(?:fill\w*|reservoir (?:rose|level)|rate)\b/i],
  ["speed", /\b(?:speed|mph|miles (?:per|an) hour|winds?)\b/i],
  ["leak", /\b(?:leak\w*|seep\w*|muddy|springs?|wet spot|whirlpool|vortex)\b/i],
  ["warn", /\b(?:warn\w*|evacuat\w+|sheriff\w*|alert\w*|notified)\b/i],
]));

/** @param {string} w */
export const stem = (w) => w.toLowerCase().replace(/'s?$/, "").replace(/(?:ations?|ings?|ed|es|s|ly)$/, "").slice(0, 8);
/** @param {string} t */
export const factWords = (t) => [...new Set((String(t ?? "").toLowerCase().match(/[a-z][a-z'-]+/g) ?? []).flatMap((w) => w.split("-")).filter((w) => w.length > 2 && !STOP.has(w)).map(stem).filter((w) => w.length > 2))];

/** The attributes a stretch of words speaks of. @param {string} text */
export const conceptsOf = (text) => CONCEPTS.filter(([, rx]) => rx.test(text)).map(([id]) => id);

/** The clause around a measure: the attribute a number belongs to is close to it. @param {string} text @param {{ index: number, end: number }} m @param {number} [reach] */
export function clauseAround(text, m, reach = 60) {
  const a = Math.max(0, m.index - reach), b = Math.min(text.length, m.end + reach);
  let left = text.slice(a, m.index), right = text.slice(m.end, b);
  // A semicolon or a full stop ends the clause; a comma does not ("In 1976, eleven people died").
  left = left.slice(Math.max(left.lastIndexOf(";"), left.lastIndexOf(". ")) + 1);
  const cut = right.search(/;|\.\s/);
  if (cut >= 0) right = right.slice(0, cut);
  return `${left} ${text.slice(m.index, m.end)} ${right}`;
}

/** The attribute of one measure: the nearest attribute word, by dimension. @param {string} text @param {import("./fact-measures.mjs").Measure} m */
export function conceptOf(text, m) {
  const want = /** @type {Record<string, string[]>} */ ({
    length: ["height", "depth", "length", "width", "distance"], money: ["claims", "damage", "cost"], count: ["dead", "injured", "missing", "evacuated", "livestock", "homes", "claims"],
    flow: ["flow"], mass: ["weight"], speed: ["speed"], volume: ["flow"], rise: ["fill"], date: ["leak", "failed", "opened", "begun", "law", "report"], year: ["failed", "opened", "begun", "law", "report"], clock: ["warn", "leak", "failed"],
  })[m.dim];
  if (!want) return "";
  // A counted noun says it by itself ("eleven deaths", "13,000 head of livestock").
  if (m.noun) { const own = CONCEPTS.find(([id, rx]) => want.includes(id) && rx.test(m.noun)); if (own) return own[0]; }
  // A bare number ("(Paper #6)", a footnote) counts nothing.
  if (m.dim === "count" && !m.noun) return "";
  // "Of the 86 workers on the bridge that day, 75 were killed": 86 is who was there, not who died.
  if (m.dim === "count" && /\b(?:of|among) (?:the |its |all |some |about )*$/i.test(text.slice(0, m.index)) && /^[^.;]{0,60},\s*(?:\w+[ -]){0,6}(?:were|was|died|people|had)\b/i.test(text.slice(m.end))) return "";
  let best = "", far = Infinity;
  for (const [id, rx] of CONCEPTS) {
    if (!want.includes(id)) continue;
    for (const hit of text.matchAll(new RegExp(rx.source, "gi"))) {
      const after = hit.index >= m.end;
      const gap = after ? hit.index - m.end : m.index - (hit.index + hit[0].length);
      // The word right after a length names it ("305 feet high"); a word before it is one step further away.
      const d = Math.max(0, gap) + (after ? 0 : 6) + (id === "distance" ? 8 : 0);
      if (d < far && d < 70 && !/[;]/.test(after ? text.slice(m.end, hit.index) : text.slice(hit.index, m.index))) { far = d; best = id; }
    }
  }
  return best;
}

const site = (/** @type {string} */ url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

/** How much a page is worth as proof. @param {string} url @param {string} [title] */
export function sourceTier(url, title = "") {
  const s = site(url);
  if (/\.(?:gov|mil)$/.test(s) || /\.gov\.[a-z]{2}$|\.gc\.ca$|\.gov\.uk$/.test(s) || /(^|\.)(?:damfailures\.org|damsafety\.org|asce\.org|asce(?:library)?\.org|osti\.gov|iaea\.org|csb\.gov|ntsb\.gov|nist\.gov)$/.test(s)) return 1;
  if (/archive\.org$/.test(s) && /\b(?:report|investigation|hearing|panel|commission|inquiry|bureau|department|survey|congress)\b/i.test(title)) return 1;
  if (/\.edu$|\.ac\.[a-z]{2}$|(^|\.)(?:wikipedia\.org|britannica\.com|smithsonianmag\.com|history\.com|asme\.org|ice\.org\.uk|structuremag\.org|crossref\.org|doi\.org|practical\.engineering|loc\.gov)$/.test(s)) return 2;
  return 3;
}

/** Page furniture and tables: not a sentence a fact can rest on. @param {string} s */
function readableSentence(s) {
  const words = s.match(/[A-Za-z]{2,}/g) ?? [];
  if (words.length < PACK_LIMITS.minWords || s.length > 900) return false;
  const letters = (s.match(/[A-Za-z]/g) ?? []).length;
  if (letters / s.length < 0.6) return false;
  if (/\.{4,}|_{3,}|cookie|javascript|subscribe|privacy policy|all rights reserved|click here|sign up/i.test(s)) return false;
  // A sentence in capitals or with no small word is a heading or a table row.
  return /\b(?:the|a|an|was|were|is|of|in|to)\b/.test(s);
}

/** Scanned text gone wrong ("fgrout prevented", "I.t", "a.am"): fine to look a number up in, never to quote as a finding. @param {string} s */
export function cleanSentence(s) {
  const toks = s.split(/\s+/);
  const bad = toks.filter((w) => /[a-z][A-Z]{2}|[a-z]\d|\d[a-z]{3}|[^\x20-\x7e“”‘’–—é°]|[a-z][.;:][a-z]|^[b-hj-zB-HJ-Z]$/.test(w) && !/^\W*[A-Z]\.\W*$/.test(w)).length;
  const caps = toks.filter((w) => /^[A-Z]{3,}\W*$/.test(w)).length;
  return /^["“(]?[A-Z]/.test(s) && /[.!?]["”)]*(?:\d{1,3})?$/.test(s) && bad / toks.length < 0.04 && caps / toks.length < 0.2 && toks.length >= 8;
}

const CONTACT = /[\w.-]+@[\w-]+\.\w{2,}|\[(?:at|dot)\]|(?:\(\d{3}\)\s?|\b\d{3}[-.])\d{3}[-. ]\d{4}\b/i;

/** @typedef {{ url: string, title?: string, text: string, tier?: number }} Page */
/** @typedef {{ id: string, text: string, src: string, tier: number, words: string[], measures: (import("./fact-measures.mjs").Measure & { concept: string })[], relevance: number }} Evidence */

/**
 * Every usable sentence of the opened pages, with its measures and how much it speaks of the subject.
 * @param {Page[]} pages @param {string} subject
 */
export function packEvidence(pages, subject) {
  const key = factWords(subject);
  /** @type {{ id: string, url: string, title: string, site: string, tier: number }[]} */
  const sources = [];
  /** @type {Evidence[]} */
  const all = [];
  const seen = new Set();
  for (const p of pages ?? []) {
    const text = String(p?.text ?? "");
    const about = key.length ? key.filter((k) => factWords(text.slice(0, 200_000)).includes(k)).length / key.length : 1;
    // A page that never names the subject (an unrelated reference) proves nothing about it.
    if (!text || about < 0.5) continue;
    const src = `S${sources.length + 1}`;
    sources.push({ id: src, url: String(p.url ?? ""), title: String(p.title ?? "").slice(0, 160), site: site(String(p.url ?? "")), tier: p.tier ?? sourceTier(String(p.url ?? ""), p.title) });
    const tier = sources[sources.length - 1].tier;
    const pageOwn = key.length ? (text.toLowerCase().split(key[0]).length - 1) / Math.max(1, text.length / 4000) : 1;
    let prev = "";
    for (const s of factSentences(text)) {
      // A press officer's number or address is on the page for reporters, not for a pack kept in a public repository.
      if (!readableSentence(s) || CONTACT.test(s)) { prev = ""; continue; }
      const k = s.toLowerCase().replace(/[^a-z0-9]+/g, "");
      if (seen.has(k)) continue;
      seen.add(k);
      const words = factWords(s);
      const names = key.filter((x) => words.includes(x)).length / Math.max(1, key.length);
      const measures = measuresIn(s).map((m) => ({ ...m, concept: conceptOf(s, m) }));
      all.push({ id: `E${all.length + 1}`, text: s.slice(0, 600), src, tier, words: [...new Set([...words, ...(words.length < 9 ? factWords(prev) : [])])], measures, relevance: names + Math.min(1, pageOwn / 4) + (4 - tier) * 0.15 });
      prev = s;
    }
  }
  return { sources, evidence: all };
}

/** Is a value the same fact as another, allowing for rounding, a changed unit and "about"? @param {import("./fact-measures.mjs").Measure} said @param {import("./fact-measures.mjs").Measure} found */
export function sameValue(said, found) {
  if (said.dim === "clock" || found.dim === "clock") {
    if (said.dim !== found.dim) return false;
    const slack = said.approx || found.approx ? 15 : 2;
    const inside = (/** @type {number} */ v) => v >= found.value - slack && v <= (found.hi ?? found.value) + slack;
    const shift = (said.unit || found.unit) !== "" ? [0, 720, -720] : [0];
    if (shift.some((x) => inside(said.value + x) || (said.hi !== null && found.value >= said.value + x - slack && found.value <= said.hi + x + slack))) return true;
    // "Before eleven o'clock" is met by a time in the hour and a half before it.
    return (said.approx === "under" && found.value < said.value && found.value >= said.value - 90) || (said.approx === "over" && found.value > said.value && found.value <= said.value + 90);
  }
  const calendar = (/** @type {string} */ d) => d === "date" || d === "year";
  if (calendar(said.dim) || calendar(found.dim)) {
    if (!calendar(said.dim) || !calendar(found.dim)) return false;
    if (said.year && found.year && said.year !== found.year) return false;
    if (said.month && found.month && said.month !== found.month) return false;
    if (said.day && found.day && said.day !== found.day) return false;
    // The part the voice states must be stated by the source too.
    return (!said.year || !!found.year || !!said.day) && (!said.month || !!found.month) && (!said.day || !!found.day);
  }
  if (said.dim !== found.dim) return false;
  const lo = said.base, hi = said.baseHi ?? said.base;
  const flo = found.base, fhi = found.baseHi ?? found.base;
  // "Tons" are written short, long and metric for the same weight.
  const tol = said.approx ? 0.07 : found.approx ? 0.03 : said.unit !== found.unit ? (said.dim === "mass" ? 0.12 : 0.03) : said.dim === "count" || said.dim === "percent" ? 0 : 0.005;
  if (fhi >= lo * (1 - tol) - 1e-9 && flo <= hi * (1 + tol) + 1e-9) return true;
  // "More than 3,000 feet" is 3,100, not some other thing 4,000 feet long.
  if (said.approx === "over") return flo > lo && flo <= lo * 1.2;
  if (said.approx === "under") return fhi < hi && fhi >= hi * 0.7;
  // A spoken round number is the source's exact one, rounded ("322 million" for $322,034,250).
  const digits = said.value.toExponential().split("e")[0].replace(/[.-]/g, "").length;
  return said.value >= 100 && said.unit === found.unit && digits <= 3 && Number(found.value.toPrecision(digits)) === said.value;
}

const iso = (/** @type {any} */ m) => [m.year, m.month, m.day].map((x, i) => (x ? String(x).padStart(i ? 2 : 4, "0") : "")).filter(Boolean).join("-");
const clockText = (/** @type {number} */ v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;

const CAUSAL = /\b(?:caused? (?:by|of)|because|due to|as a result of|result(?:ed|ing) (?:from|in)|led to|attribut\w+ to|(?:probable|primary|direct|root) cause|failed by|fail(?:ed|ure) (?:of|from|began|started|occurred|when)|allow(?:ed|ing)|weaken\w*|inadequate\w*|insufficient\w*|unprotected|overload\w*|could not (?:carry|withstand|support)|triggered)\b/i;
const MECHANISM = /\b(?:piping|internal erosion|erod\w+|erosion|hydraulic fractur\w+|liquef\w+|buckl\w+|fractur\w+|crack\w*|corro\w+|fatigue|flutter|torsion\w*|reson\w+|oscillat\w+|overtopp\w+|uplift|slid\w*|landslide|shear\w*|brittle|punch\w*|pull(?:ed|ing)? through|cavitat\w+|scour\w*|settl\w+|blowout|ignit\w+|gas|pressure|bow(?:ed|ing)|undersi[sz]ed|gusset|eyebar|connection|rods?|rivets?|foundation|spillway)\b/i;
/** A sentence that gives the finding itself, not one that only mentions a cause. */
const VERDICT = /\b(?:(?:most )?probable cause|direct cause|root cause|failed (?:by|because|due to|as (?:a|the) result)|(?:failure|collapse|disaster|blowout|slide) (?:was|is|occurred|happened) (?:\w+ )?(?:caused|due|attributed|because|initiated|when)|(?:caused|led to|result(?:ed|ing) in|cause of|contributed to) (?:the )?(?:\w+ ){0,2}(?:failure|collapse|breach|disaster|explosion|blowout)|conclu\w+ that|initiat\w+ (?:by|in|at) the)\b/i;
/** The sentence itself names the cause ("the principal cause of the bridge's failure was its flexibility"). */
const NAMED = /\b(?:caus\w+|reasons?) (?:of|for|behind) (?:\S+ ){0,6}(?:failure|collapse|instability|disaster|breach|explosion|blowout|slide|accident)\b[^.?]{0,40}\b(?:was|were|is|lay|came)\b(?! (?:unclear|unknown|uncertain|still|never|not|a mystery|debated|that\b.{0,12}no))|\b(?:caus\w+|led) (?:the |to the )?(?:\S+ ){0,4}(?:to (?:fail|collapse|burst|break|buckle)|(?:failure|collapse|breach))\b|\b(?:collaps\w+|failed|gave way|burst)\b[^.?]{0,30}\b(?:because|due to|as a result of|after the)\b|\b(?:first|principal|main|primary|direct|real) cause\b[^.?]{0,20}\b(?:was|were|originated|lay)\b|\bthus causing\b|\baccident was the result of\b/i;
/** A cause given with its mechanism ("because of torsional flutter"), and a theory the sources themselves drop. */
const GIVEN = /\b(?:caused by|due to|because of|resulted from|as a result of|attributed to)\b/i;
const DROPPED = /\b(?:suspected|wrongly|initially (?:believed|thought|blamed)|originally (?:believed|thought)|mistaken\w*|misconception|myth|ruled out|rumou?r\w*|not (?:the )?(?:cause|caused|due)|contrary to|in general|mystery|uncertain|unclear|argue|debated|most buildings|insurance|earlier failures|other (?:dams|bridges|buildings)|two other)\b|\b(?:accused|sentenced|jailed|convicted)\b/i;
/** Talk about the inquiry (its panel, its letters, its question), not about the cause it found. */
const INQUIRY = /\b(?:(?:investigat\w+|determin\w+|review|find|learn\w*|pinpoint\w*|examin\w+|look\w* into|question\w*|questions? .{0,30}as to|aid in .{0,30}) (?:into |of |out |what (?:was|were) )?(?:the )?(?:\w+ ){0,3}causes?|(?:panel|committee|commission|report|engineers?|discussion|board|theories|paper|book)\b[^.]{0,40}\b(?:on|about|to (?:review|investigate|examine)) (?:the )?causes?|Independent Panel to|appointed (?:by|to)|foreword|for information on|Skip to|Page \d|Figure \d|Appendix|exact cause|theories|Another cause|We understand|Reference is made|hypothes[ie]s|disagree|due to (?:the )?collapse|collapse-induced|immediately after|Experience has shown|The death toll|While not emphasized|media sources|germane|asked to|contract\b|very common|landmark|no (?:evidence|single|definite)|not carried out|published an?)\b/i;
/** What each step must say before it may stand in the chain. */
const PROOF_OF = /** @type {Record<string, RegExp>} */ ({
  condition: new RegExp(`${VERDICT.source}|${NAMED.source}`, "i"), mechanism: new RegExp(`${VERDICT.source}|${NAMED.source}|${GIVEN.source}`, "i"), failure: new RegExp(`${VERDICT.source}|${NAMED.source}`, "i"),
  warning: /\b(?:warn\w*|noticed|crack\w*|leak\w*|seep\w*|deflect\w*|bent|report\w*)\b.*\b(?:before|earlier|prior|previous\w*|days?|weeks?|months?|years?)\b|\b(?:before|prior to)\b.*\b(?:warn\w*|crack\w*|leak\w*|bent)\b/i,
  trigger: /\b(?:triggered|set off|first (?:filling|time)|initial filling|heavy (?:rain\w*|snow\w*)|construction (?:loads?|equipment|materials)|weight of the|gusts?|rapid\w* fill\w*|rose faster)\b/i,
  consequence: /\b(?:led to|result\w*|prompted|creat\w+|passed|establish\w+)\b.*\b(?:act|law|legislation|inspection|standards?|regulations?|codes?|program(?:me)?)\b/i,
});
const STAGES = /** @type {[string, RegExp][]} */ ([
  ["consequence", /\b(?:as a result of the (?:failure|collapse|disaster)|afterwards?|led to (?:new|the (?:creation|passage|national|federal))|legislation|safety (?:act|program|programme|standards?|inspection)|new (?:rules|law|laws|codes?|standards?))\b/i],
  ["warning", /\b(?:warn\w*|concern\w*|noticed|inspect\w+ (?:found|had)|earlier|months? before|years? before|days? before|had (?:already )?(?:cracked|leaked)|complain\w*|reported (?:cracks?|leaks?|noise))\b/i],
  ["condition", /\b(?:design\w*|specif\w+|built|construct\w+|material|foundation (?:rock|conditions?)|geolog\w*|thickness|change\w* (?:to|in) the|did not (?:include|provide|account)|without|lack\w*|no (?:filters?|provision|redundan\w+)|inadequate\w*|undersi[sz]ed|half as thick)\b/i],
  ["trigger", /\b(?:that (?:morning|night|day)|on the (?:morning|day|night) of|heavy (?:rain|snow)|storm|wind\w*|snowmelt|temperature|first filling|rapid\w*|load(?:ed|ing)? (?:of|with)|traffic|weight of|when the)\b/i],
  ["mechanism", MECHANISM],
  ["failure", /\b(?:collaps\w+|gave way|breach\w*|burst\w*|broke apart|fell)\b/i],
]);
const ORDER = ["condition", "warning", "trigger", "mechanism", "failure", "consequence"];

/** Two sentences that tell the same thing. @param {string[]} a @param {string[]} b */
const overlap = (a, b) => a.filter((w) => b.includes(w)).length / Math.max(1, Math.min(a.length, b.length));

/** Which step of the cause a sentence tells. @param {string} t */
export function causeStage(t) {
  if (/\b(?:design (?:change|error|flaw)|changed? (?:in |to )?the design|change in (?:the )?\w+|fabricator|undersi[sz]ed|specified thickness|inadequate load capacity)\b/i.test(t)) return "condition";
  if (VERDICT.test(t) && MECHANISM.test(t)) return "mechanism";
  if (/\b(?:failed|failure|collapse)\b.{0,40}\b(?:by|from|because|due to|was caused|occurred)\b/i.test(t) && MECHANISM.test(t)) return "mechanism";
  return STAGES.find(([, rx]) => rx.test(t))?.[0] ?? "mechanism";
}

/**
 * The cause of the failure in order, each step in the source's own words: what was built in, what warned, what set it
 * off, how it failed, what followed. The steps several sites agree on come first.
 * @param {Evidence[]} evidence
 */
export function causeChainOf(evidence) {
  const rows = evidence.filter((e) => cleanSentence(e.text) && !/\b(?:19|20)\d\d\)\.|Proceedings|\bpp?\. ?\d|For more information|\bChapter \d|\bTable\b|\bIn its report of\b/.test(e.text) && CAUSAL.test(e.text) && (MECHANISM.test(e.text) || NAMED.test(e.text) || causeStage(e.text) === "consequence") && e.text.length <= PACK_LIMITS.maxChars && PROOF_OF[causeStage(e.text)].test(e.text) && !/\b(?:liabilit\w+|settle(?:d|ment)|lawsuit|nothing in|no injuries|exhibit|finds nothing|corroborate)\b/i.test(e.text) && !/\?$/.test(e.text) && !/^(?:it|this|that|they|these|he|she|and|but)\b/i.test(e.text));
  // Each step is about this failure: it names the subject, the failure, or the cause.
  const scored = rows.filter((e) => !DROPPED.test(e.text) && !INQUIRY.test(e.text) && !/^[QA][.:]? |["“]$|[^.!"”)]\s*$/.test(e.text) && /\b(?:fail\w*|collaps\w+|disaster|blowout|explosion|breach|cause\w*)\b/i.test(e.text)).map((e) => {
    const agree = new Set(rows.filter((x) => x.src !== e.src && overlap(x.words, e.words) >= 0.4).map((x) => x.src)).size;
    const verdict = NAMED.test(e.text) ? 3.4 : VERDICT.test(e.text) ? 3 : GIVEN.test(e.text) ? 1.2 : 0;
    const doubt = /\b(?:possib\w+|may have|might|could have|not (?:materially|related|caused)|unlikely|hypothes\w+|if the|would have|discredit\w+|test(?:s|ed|ing)?)\b/i.test(e.text) ? 1.5 : 0;
    return { e, stage: causeStage(e.text), score: verdict - doubt + (MECHANISM.test(e.text) ? 1 : 0) + Math.min(3, agree) * 0.8 + (4 - e.tier) * 0.6 + e.relevance - Math.max(0, e.text.length - 240) / 200 };
  }).sort((a, b) => b.score - a.score);
  /** @type {{ stage: string, order: number, text: string, evidence: string, sources: string[], words: string[] }[]} */
  const out = [];
  const per = /** @type {Record<string, number>} */ ({});
  for (const r of scored) {
    if ((per[r.stage] ?? 0) >= 3 || out.length >= PACK_LIMITS.chain) continue;
    const twin = out.find((x) => overlap(x.words, r.e.words) >= 0.6);
    if (twin) { if (!twin.sources.includes(r.e.src)) twin.sources.push(r.e.src); continue; }
    per[r.stage] = (per[r.stage] ?? 0) + 1;
    out.push({ stage: r.stage, order: 0, text: r.e.text, evidence: r.e.id, sources: [r.e.src], words: r.e.words });
  }
  out.sort((a, b) => ORDER.indexOf(a.stage) - ORDER.indexOf(b.stage));
  return out.map(({ words, ...x }, i) => ({ ...x, order: i + 1 }));
}

const ROLE = "(?:chief |project |design |construction |lead |consulting |structural |resident |state |federal |deputy |assistant |acting |independent )*(?:engineer|architect|president|governor|commissioner|director|geologist|superintendent|manager|inspector|chairman|chair|secretary|professor|designer|builder|contractor|owner|mayor|sheriff|captain|operator|foreman|senator|congressman|judge|physician|photographer|diver|toll collector|editor|industrialist)";
const NAME = "((?:[A-Z][a-z]+|[A-Z]\\.)(?: (?:[A-Z]\\.|[A-Z][a-z]+)){0,2} (?:Mc|Mac|O'|de |von )?[A-Z][a-z]{2,})";
const NOT_PERSON = /\b(?:Design|Construction|The|Secretary|Governor|President|State|Idaho|Senator|Director|Dam|River|Bridge|County|City|Creek|Valley|Lake|Street|Bureau|Department|University|College|Company|Corporation|National|United|States|North|South|East|West|New|Fork|Report|Act|Panel|House|Senate|Board|Group|Commission|Committee|Review|Project|Canyon|Island|Hotel|Towers?|June|July|January|February|March|April|August|September|October|November|December|Engineering|Reclamation|Congress|Interior|Army|Corps|Survey|Federal|American|Safety|Chief|Water|Services?|Center|Institute|Association|Society|Road|Highway|Avenue|Building|Park|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/;

/** The people the sources name with what they were. @param {Evidence[]} evidence */
export function peopleOf(evidence) {
  // "Staff Engineer", "Hallmark Cards", "A. Yes": a word the pages also write in lower case is not a name.
  /** @type {Map<string, number>} */
  const plain = new Map();
  for (const e of evidence) for (const w of e.text.match(/\b[a-z]{2,}\b/g) ?? []) plain.set(w, (plain.get(w) ?? 0) + 1);
  const common = (/** @type {string} */ w) => (plain.get(w.toLowerCase()) ?? 0) >= 2;
  // A company called by a person's name ("Morabito Consultants"), a story's character, a word that opened the line.
  const firm = /\b(?:Consult\w+|Cards|Associates|Partners|Industries|Holdings|Introducing|Google|Disputes|Inc|Ltd|Engineers)\b/;
  const fiction = /\b(?:film|movie|novel|character|fictional\w*|starring|played by|loosely based|Chinatown)\b/i;
  /** @type {Map<string, { name: string, role: string, evidence: string, sources: Set<string>, n: number }>} */
  const by = new Map();
  const anyCase = ROLE.replace(/[a-z]+(?= \||\)|\|| )/g, (w) => `[${w[0].toUpperCase()}${w[0]}]${w.slice(1)}`);
  const before = new RegExp(`\\b(${anyCase}),? ${NAME}`, "g"), after = new RegExp(`\\b${NAME}, (?:the |an? |then |who was )?((?:[a-z-]+ ){0,3}${ROLE}(?: (?:of|for|at) (?:the )?[A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+){0,3})?)`, "g");
  for (const e of evidence) {
    const found = [...[...e.text.matchAll(before)].filter((m) => /^[A-Z]/.test(m[2])).map((m) => ({ name: m[2], role: m[1] })), ...[...e.text.matchAll(after)].map((m) => ({ name: m[1], role: m[2] }))];
    for (const f of found) {
      const name = f.name.trim();
      if (firm.test(name) || fiction.test(e.text) || NOT_PERSON.test(name) || new RegExp(`^${ROLE}\\b`, "i").test(name) || !/^[A-Z][a-z.]*(?: |$)/.test(name)) continue;
      const parts = name.split(" ");
      if (common(parts[0]) || common(String(parts.at(-1))) || !/ /.test(name)) continue;
      const k = String(parts.at(-1)).toLowerCase();
      const had = by.get(k);
      if (had) { had.n += 1; had.sources.add(e.src); if (name.length > had.name.length && name[0] === had.name[0]) had.name = name; }
      else by.set(k, { name, role: f.role.toLowerCase().trim(), evidence: e.id, sources: new Set([e.src]), n: 1 });
    }
  }
  return [...by.values()].sort((a, b) => b.sources.size - a.sources.size || b.n - a.n).slice(0, PACK_LIMITS.people).map((p) => ({ name: p.name, role: p.role, evidence: p.evidence, sources: [...p.sources] }));
}

/**
 * Build the pack from opened pages.
 * @param {{ subject: string, slug?: string, pages: Page[], places?: any[], at?: string, keepAll?: boolean }} o   keepAll: every sentence stays (for a check in the same run)
 */
export function buildFactPack(o) {
  const subject = String(o.subject ?? "").trim();
  const { sources, evidence } = packEvidence(o.pages ?? [], subject);
  const siteOf = new Map(sources.map((s) => [s.id, s.site]));
  // The figures: the same value of the same attribute from several pages is one fact with several sources.
  /** @type {any[]} */
  const numbers = [];
  /** @type {any[]} */
  const timeline = [];
  for (const e of evidence) for (const m of e.measures) {
    if (["date", "year", "clock"].includes(m.dim)) continue;
    if (!m.concept && m.dim === "count" && !m.noun) continue;
    if (m.dim === "duration" || m.dim === "degrees") continue;
    const had = numbers.find((n) => n.m.dim === m.dim && (n.concept === m.concept || ((!n.concept || !m.concept) && m.dim !== "count" && String(Math.round(m.value)).replace(/0+$/, "").length >= 3)) && (m.dim !== "count" || n.concept || n.noun === m.noun) && sameValue(m, n.m) && sameValue(n.m, m));
    if (had) { if (!had.sources.includes(e.src)) { had.sources.push(e.src); had.score += 1; } if (!had.concept && m.concept) { had.concept = m.concept; had.text = e.text.slice(0, PACK_LIMITS.maxChars); had.evidence = e.id; } had.n += 1; continue; }
    numbers.push({ m, value: m.value, hi: m.hi, dim: m.dim, unit: m.unit, noun: m.noun, concept: m.concept, text: e.text.slice(0, PACK_LIMITS.maxChars), evidence: e.id, sources: [e.src], n: 1, score: e.relevance + (m.concept ? 1 : 0) + (m.dim === "count" && PEOPLE.test(m.noun) ? 0.5 : 0) + (cleanSentence(e.text) ? 0.5 : 0) });
  }
  numbers.sort((a, b) => b.score + Math.log2(b.n) * 0.5 - a.score - Math.log2(a.n) * 0.5);
  const kept = numbers.slice(0, PACK_LIMITS.numbers).map(({ m, score, n, ...x }) => ({ ...x, sites: new Set(x.sources.map((/** @type {string} */ s) => siteOf.get(s))).size }));

  for (const e of evidence) {
    const d = e.measures.find((m) => m.dim === "date" && m.year) ?? e.measures.find((m) => m.dim === "year");
    if (!d || e.text.length > PACK_LIMITS.maxChars || !cleanSentence(e.text)) continue;
    const clock = e.measures.find((m) => m.dim === "clock" && !m.unit);
    const twin = timeline.find((t) => t.date === iso(d) && overlap(t.words, e.words) >= 0.5);
    if (twin) { if (!twin.sources.includes(e.src)) twin.sources.push(e.src); twin.score += 0.8; continue; }
    timeline.push({ date: iso(d), precision: d.day ? "day" : d.month ? "month" : "year", clock: clock && d.day ? clockText(clock.value) : null, text: e.text, evidence: e.id, sources: [e.src], words: e.words, score: e.relevance + (d.concept ? 1 : 0) + (d.day ? 0.5 : 0) });
  }
  const chain = causeChainOf(evidence);
  const people = peopleOf(evidence);
  const line = timeline.sort((a, b) => b.score - a.score).slice(0, PACK_LIMITS.timeline).sort((a, b) => a.date.localeCompare(b.date) || String(a.clock ?? "").padStart(5, "0").localeCompare(String(b.clock ?? "").padStart(5, "0"))).map(({ words, score, ...x }) => x);

  // The evidence kept with the pack: all a fact points at, then the most telling measured or causal sentences.
  const must = new Set([...kept, ...line, ...chain, ...people].map((x) => x.evidence));
  const rest = evidence.filter((e) => !must.has(e.id) && e.text.length <= PACK_LIMITS.maxChars && (e.measures.length || CAUSAL.test(e.text))).sort((a, b) => b.relevance - a.relevance || b.measures.length - a.measures.length);
  const keep = o.keepAll ? evidence.map((e) => ({ id: e.id, text: e.text, src: e.src })) : [...evidence.filter((e) => must.has(e.id)), ...rest]
    .slice(0, PACK_LIMITS.evidence).map((e) => ({ id: e.id, text: e.text, src: e.src }));

  return {
    version: FACT_PACK_VERSION, kind: "fact-pack", slug: String(o.slug ?? subject.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")), subject, builtAt: o.at ?? new Date().toISOString(),
    sources, evidence: keep, numbers: kept, timeline: line, places: o.places ?? [], people, causeChain: chain, conflicts: conflictsOf(kept, siteOf),
    quality: { official: sources.filter((s) => s.tier === 1).length, sites: new Set(sources.map((s) => s.site)).size, sentences: evidence.length },
  };
}

/** Attributes the sources themselves do not agree on ("eleven deaths" against "fourteen"). @param {any[]} numbers @param {Map<string, string>} siteOf */
function conflictsOf(numbers, siteOf) {
  /** @type {any[]} */
  const out = [];
  for (const concept of ["dead", "injured", "height"]) {
    const rows = numbers.filter((n) => n.concept === concept && (concept !== "height" || n.dim === "length") && (concept === "height" || n.dim === "count"));
    const main = rows[0];
    if (!main) continue;
    const others = rows.filter((r) => r !== main && r.sources.some((/** @type {string} */ s) => !main.sources.includes(s)) && r.value > main.value * 0.5 && r.value < main.value * 2);
    if (others.length) out.push({ concept, dim: main.dim, values: [main, ...others.slice(0, 4)].map((r) => ({ value: r.value, unit: r.unit || r.noun, sources: [...new Set(r.sources.map((/** @type {string} */ s) => siteOf.get(s)))] })) });
  }
  return out;
}

/**
 * The topic pack the planners read, with the opened sources behind it: every cited figure with its page, a real point on
 * the map, the dated events and the cause chain. What a person wrote in the pack stays; only empty places are filled.
 * With no topic pack (a new topic) the facts alone are the pack.
 * @param {any} topicPack @param {any} facts a fact pack @returns {any}
 */
export function withFacts(topicPack, facts) {
  if (!facts?.sources?.length) return topicPack ?? null;
  const url = new Map(facts.sources.map((/** @type {any} */ s) => [s.id, s.url]));
  const had = Array.isArray(topicPack?.keyNumbers) ? topicPack.keyNumbers : [];
  const cited = facts.numbers.slice(0, 40).map((/** @type {any} */ n) => ({ value: String(n.value), text: n.text, unit: n.unit || n.noun || "", concept: n.concept, source: url.get(n.sources[0]) ?? "", url: url.get(n.sources[0]) ?? "" }));
  const mp = topicPack?.mapPoint, real = mp && (Number(mp.lat) || Number(mp.lon));
  const site = facts.places.find((/** @type {any} */ p) => p.role === "site") ?? null;
  return {
    ...(topicPack ?? { slug: facts.slug, title: facts.subject }),
    keyNumbers: [...had, ...cited],
    ...(real || !site ? {} : { mapPoint: { label: site.name, lat: site.lat, lon: site.lon } }),
    facts: { timeline: facts.timeline.map((/** @type {any} */ t) => ({ ...t, url: url.get(t.sources[0]) ?? "" })), causeChain: facts.causeChain.map((/** @type {any} */ c) => ({ ...c, url: url.get(c.sources[0]) ?? "" })), people: facts.people, places: facts.places, sources: facts.sources },
  };
}
