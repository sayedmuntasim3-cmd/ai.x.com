/**
 * Titles, chapters and Shorts read from the story itself.
 *
 * Why: on 22 Dec 2026 the kit was run on the ten v2 scripts. It offered "Why the Oroville Dam Collapsed in 1968" (it never
 * collapsed; it was 2017), "Why the St. Francis Dam Collapsed in 1926" (1928) and chapters called "April of Nineteen".
 * A title is a promise, so here each one carries the line of the narration that keeps it, a year is the year it happened,
 * and a verb is used only when the narration says the subject did it. Chapters start where the story turns and are named by
 * the script's own questions and short lines. Pure; topic is data.
 */
import { digitYears, factSentences, measuresIn, olderEventsLine } from "./fact-measures.mjs";
import { conceptOf } from "./fact-pack.mjs";
import { clockOf, peakMoment, readLines } from "./script-doctor.mjs";
import { cleanTopic } from "./topic-name.mjs";

/** The chapter rhythm of the niche: median 2.5 minutes over the 265 core videos with chapters (docs/research/data/engineering-reference-videos.json). */
export const STORY_PACK = Object.freeze({ chapterSeconds: 150, chapterMin: 75, chapterMax: 14, headingChars: 46, titleChars: 60 });

/** What a title shape did for its own channel: median views against the channel's median, 1,423 core videos. Ranks only, never a promise. */
export const TITLE_LIFT = Object.freeze({ nobody: 1.36, really: 1.33, question: 1.2, impossible: 1.2, why: 1.12, theThat: 1.07, how: 1.05, number: 1, inside: 0.82, storyOf: 0.96 });

const tc = (/** @type {string} */ x) => x.split(" ").map((w, i) => (i && /^(?:a|an|the|of|in|on|at|to|for|and|or|but|by|with)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const say = (/** @type {number} */ n) => (n <= 12 && Number.isInteger(n) ? SMALL[n] : n.toLocaleString("en-US"));

/**
 * A topic typed as a whole title ("Why 2,209 People Died in the Johnstown Flood") names its event at the end; the title built from
 * it was once "What Really Happened at the Why 2?" (film 726, 25 Dec). @param {unknown} topic
 */
const named = (topic) => {
  // A file name given as the topic is read as its words first (topic-name.mjs): "zupona-f1-st-francis-dam-1928-full (2)" titled the
  // St. Francis film "What Caused the Zupona-F1-St-Francis-Dam--Full (2) of 1928?" (31 Dec 2026).
  const t = cleanTopic(topic).trim();
  if (!/^(?:why|how|what|when|who|inside)\b/i.test(t)) return t;
  return t.match(/\b[Tt]he ((?:[A-Z][\w.'’-]*|of|and)(?: (?:[A-Z0-9][\w.'’-]*|of))*)\W*(?:(?:in|of) \d{4}\W*)?$/)?.[1] ?? t;
};

/** The event's name for a title: "The Johnstown Flood and the South Fork Dam" -> "Johnstown Flood". @param {string} topic */
export const eventName = (topic) => tc(dropYear(named(topic).split(/,(?!\d{3}\b)/)[0].split(/\s+and\s+/i)[0]).replace(/^the\s+/i, "").trim());
/**
 * The year typed beside the name is not part of it: "Teton Dam collapse 1976" -> "Teton Dam collapse". Left in, it hid the event
 * word, and every title read "at the Teton Dam Collapse 1976 in 1976"; Old River, 23 Dec, had one title in all. @param {string} name
 */
export const dropYear = (name) => String(name ?? "").replace(/\s*\(?\b(?:(?:of|in)\s+)?(?:1[89]\d\d|20\d\d)\b\)?/gi, "").replace(/\s+/g, " ").trim() || String(name ?? "").trim();
/** A one-word name that is a structure or an event keeps its "the" ("the Dam"); a place name does not ("at Johnstown"). */
const STRUCTURE_NOUN = /^(?:dam|bridge|levee|tower|rig|platform|plant|mine|ship|building|hotel|walkway|tunnel|pipeline|reactor|shuttle|tank|well|canal|spillway|station|factory|refinery|stadium|mall|roof|skyway|viaduct|structure|flood|disaster|collapse|explosion|fire|spill|crash|blowout)s?$/i;
const EVENT = /\b(?:collapse|disaster|explosion|failure|fire|spill|meltdown|sinking|flood|crash|blowout)$/i;
/** The thing that failed, when the topic names one ("Teton Dam", "Silver Bridge collapse" -> "Silver Bridge"). @param {string} name */
const structureOf = (name) => name.replace(EVENT, "").trim();

const VERBS = /** @type {[RegExp, string][]} */ ([[/\bexploded\b/i, "Exploded"], [/\bcollapsed\b/i, "Collapsed"], [/\b(?:gave way|failed)\b/i, "Failed"], [/\bburst\b/i, "Burst"], [/\bsank\b/i, "Sank"], [/\bfell\b/i, "Fell"], [/\btore (?:itself )?apart\b/i, "Tore Itself Apart"]]);
const UNREAL = /\b(?:if|could|would|might|may|nearly|almost|never|not|had it|feared|test|model|earlier|another|other)\b/i;

/** A sentence that dates itself in another year tells another story (Texas City, 2005, in the Deepwater film). @param {string} s @param {number | null} year */
const otherYear = (s, year) => { const said = measuresIn(s).flatMap((m) => (m.year ? [m.year] : [])); return Boolean(year) && said.length > 0 && !said.includes(Number(year)); };

/**
 * What the narration proves about its event: the year, and what the structure did.
 * @param {string} topic @param {string} narration @param {{ year: number } | null} [dated] the event's date from the checked facts
 */
export function eventTruth(topic, narration, dated = null) {
  // "In nineteen nineteen" is a year too: the molasses film was dated 2016, the year Harvard studied it (31 Dec 2026).
  const name = eventName(topic), thing = structureOf(name), noun = thing.split(" ").at(-1)?.toLowerCase() ?? "", sents = factSentences(digitYears(narration));
  /** @type {Map<number, number>} */
  const years = new Map();
  let last = 0;
  sents.forEach((s, i) => {
    const ms = measuresIn(s);
    const day = ms.find((m) => m.dim === "date" && m.month);
    const y = (ms.find((m) => m.year) ?? null)?.year ?? 0;
    if (y) last = y;
    if (!y || (i > 3 && /\b(?:studied|study|researchers?|professors?|simulat\w+|re-?created|memorial|anniversary|museum)\b/i.test(s))) return;
    const failed = ms.some((m) => m.year && conceptOf(s, m) === "failed");
    // The film opens on its event: a full date in the first lines is the day it happened.
    years.set(y, (years.get(y) ?? 0) + (failed ? 3 : 0) + (day && i < 6 ? 4 : 0) + (i < 12 ? 1 : 0) + 0.2);
  });
  const typed = /\b(1[89]\d\d|20\d\d)\b/.exec(cleanTopic(topic))?.[1];
  const top = [...years].sort((a, b) => b[1] - a[1]);
  const year = typed ? Number(typed) : dated?.year ?? (top[0] && top[0][1] >= 3 && top[0][1] > (top[1]?.[1] ?? 0) ? top[0][0] : null);
  /** @type {{ verb: string, line: string } | null} */
  let did = null;
  for (const [rx, verb] of VERBS) {
    const line = noun && sents.find((s) => {
      const m = rx.exec(s);
      if (!m) return false;
      const before = s.slice(Math.max(0, m.index - 48), m.index);
      const own = new RegExp(`\\b${thing.replace(/[^\w\s.-]/g, "").replace(/\./g, "\\.")}(?:'s)?\\s+(?:\\w+ly\\s+)?$|\\b(?:the|this|whole|entire) ${noun}\\s+(?:\\w+ly\\s+)?$`, "i").test(before);
      return own && !UNREAL.test(before) && !/^(?:if|had|when a)\b/i.test(s);
    });
    if (line) { did = { verb, line }; break; }
  }
  const near = did ? null : sents.find((s) => /\b(?:nearly|almost|came close to|close to) (?:fail|collaps|los|giv|break|wash)\w*/i.test(s) && !otherYear(s, year)) ?? null;
  return { name, thing, noun, year, did, near, isEvent: EVENT.test(name), last };
}

/** May this title be shown? Its year is the event's year, its verb is one the narration proves. @param {string} title @param {ReturnType<typeof eventTruth>} truth */
export function titleIsTrue(title, truth) {
  const y = /\b(1[89]\d\d|20\d\d)\b/.exec(title)?.[1];
  if (y && (!truth.year || Number(y) !== truth.year)) return false;
  if (/\b(?:collapse|disaster|flood|failure|explosion|sinking|fire|crash|spill) (?:failed|collapsed|burst|sank|exploded|fell|gave way)\b/i.test(title)) return false;
  const v = /\b(collapsed|exploded|failed|burst|sank|gave way|melted down|caught fire|fell)\b/i.exec(title.replace(/\bfailed test\b/i, "test"))?.[1].toLowerCase();
  // In "The Failed Test Before ..." the test failed, which is its own claim. "Almost Failed" is true of the one that held, when the film says so.
  if (v && truth.near && /\b(?:almost|nearly) (?:failed|collapsed|washed)\b/i.test(title)) return true;
  if (v && truth.name && title.toLowerCase().includes(truth.name.toLowerCase())) { if (!truth.did) return false; const ok = truth.did.verb.toLowerCase(); return v === ok || ((v === "failed" || v === "gave way") && ok !== "sank"); }
  // A name cut in half ("The Silver Collapse", "The Teton") is nobody's name.
  const words = truth.thing.split(" ");
  if (words.length > 1 && new RegExp(`\\b${words[0].replace(/[^\w-]/g, ".")}`, "i").test(title) && !title.toLowerCase().includes(truth.thing.toLowerCase())) return false;
  if (/^(?:a|an|one) [^:]{3,24}, \d{4}:/i.test(title)) return false;
  if (!truth.isEvent && /^the [^:]+, \d{4}:/i.test(title)) return false;
  if (/^what really happened to the/i.test(title)) return false;
  // "What Caused the Teton Dam of 1976?": a structure is not caused, and has no year of its own.
  if (!truth.isEvent && truth.name && new RegExp(`(?:what caused|really happened to) the ${truth.name.replace(/[^\w\s-]/g, ".")}\\b`, "i").test(title) && /what caused/i.test(title)) return false;
  return true;
}

const NOUNS = "crack|flaw|warning|warnings|test|leak|plate|plates|bolt|bolts|eyebar|weld|sound|report|memo|design|change|mistake|repair|letter|drawing|gauge|alarm|spring|springs";
/** The same shape said of the thing itself. */
const NOBODY = new RegExp(`\\b(${NOUNS})\\b[^.]{0,60}\\b(?:nobody|no one)\\b (?:had |ever |could |would |even )*(saw|see|knew|noticed|notice|stopped|found|find|asked|checked|check|read|acted on|believed|explained|explain|caught|catch)\\b|\\b(?:nobody|no one)\\b (?:had |ever |could |would |even )*(saw|see|knew about|noticed|notice|found|find|checked|check|read|acted on|caught|catch)\\b (?:the|that|this|a|an) (?:\\w+ ){0,2}(${NOUNS})\\b`, "i");
const PAST = /** @type {Record<string, string>} */ ({ see: "Could See", notice: "Noticed", find: "Could Find", check: "Checked", explain: "Could Explain", catch: "Could Catch", saw: "Saw", knew: "Knew About", stopped: "Stopped", "acted on": "Acted On", "knew about": "Knew About", asked: "Asked About" });

/**
 * Title candidates from what the story holds, each with the line that pays it.
 * @param {{ topic: string, narration: string, dated?: { year: number } | null, claims?: { device: string, words: string, proof: string }[] }} o `claims`: thumbClaims(narration), handed in so that no module imports itself
 * @returns {{ title: string, lift: number, rank: number, pays: string }[]} `rank` puts a title only this story could carry before the shape that fits every film
 */
export function storyTitles(o) {
  const sents = factSentences(o.narration), t = eventTruth(o.topic, o.narration, o.dated ?? null);
  /** @type {{ title: string, lift: number, rank: number, pays: string }[]} */
  const out = [];
  // A bare place name takes no "the": the Johnstown film's kit read "What Really Happened at the Johnstown?" (31 Dec 2026).
  const bare = [t.thing, t.name].map((x) => String(x ?? "").trim()).filter((x) => x && !/\s/.test(x) && !STRUCTURE_NOUN.test(x));
  const unthe = (/** @type {string} */ x) => bare.reduce((a, b) => a.replace(new RegExp(` the ${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b(?!\\s+[A-Z])`, "g"), ` ${b}`), x);
  const add = (/** @type {string} */ title, /** @type {number} */ lift, /** @type {string | undefined | null} */ pays) => { const x = unthe(title.replace(/\s+/g, " ").trim()); if (pays && x.length <= STORY_PACK.titleChars && !out.some((y) => y.title.toLowerCase() === x.toLowerCase())) out.push({ title: x, lift, rank: lift + (/^What Really Happened/.test(x) || /^Why the [^:]+ Really /.test(x) ? 0 : 0.25), pays }); };
  const Kind = tc(t.noun), known = /^(?:dam|bridge|tower|towers|plant|tunnel|hotel|walkway|levee|building|ship|rig|tank|canal|stadium|spillway|structure)$/.test(t.noun);
  // "Structure" is the owner's word; the viewer's is the one the film says most ("dam").
  const Plain = t.noun !== "structure" ? Kind : tc([...String(o.narration).matchAll(/\b(dam|bridge|tower|tunnel|canal|levee|spillway|building)\b/gi)].map((m) => m[1].toLowerCase()).reduce((/** @type {{ n: Record<string, number>, top: string }} */ a, w) => { a.n[w] = (a.n[w] ?? 0) + 1; if (a.n[w] > (a.n[a.top] ?? 0)) a.top = w; return a; }, { n: {}, top: "structure" }).top);
  const head = sents.find((s) => t.thing && s.toLowerCase().includes(t.thing.toLowerCase())) ?? sents[0];

  // It failed the first time it was used.
  const first = sents.find((s) => /\b(?:first time|very first|first filling|first winter|first day)\b/i.test(s) && (/\b(?:held water|fill\w*|full)\b/i.test(s)));
  if (first && known && t.did) { add(`The ${Kind} That Failed the First Time It Was Filled`, TITLE_LIFT.theThat + 0.12, first); add(`Why the ${t.thing} Failed the First Time It Was Filled`, TITLE_LIFT.why, first); }
  // It stood for only so long.
  for (const s of sents) {
    const m = /\b(?:only |just |barely |less than )?((?:\w+|\d+)) (days?|weeks?|months?) (?:old|after (?:it|the \w+) (?:had )?(?:opened|was (?:finished|completed)))\b|\b(?:open|stood|lasted|in service)(?: for)? (?:only |just |barely |less than )?(\w+) (days?|weeks?|months?)\b/i.exec(s);
    // The dam lasted two weeks, not the inquest into it (St. Francis script).
    const its = m && new RegExp(`\\b(?:the|this|that|new|whole) ${t.noun}\\b${m[3] ? "(?: (?:had|has|was|been|only|just|barely))*\\s*$" : ""}`, "i").test(m[3] ? s.slice(0, m.index) : s);
    if (m && its && known && t.did) { add(`The ${Kind} That Lasted Only ${tc(m[1] ?? m[3])} ${tc(m[2] ?? m[4])}`, TITLE_LIFT.theThat + 0.16, s); break; }
  }
  // Something nobody saw, asked or stopped, in the narration's own sentence.
  for (const s of sents) {
    const m = NOBODY.exec(s);
    if (!m || /\?/.test(s)) continue;
    const noun = (m[1] ?? m[4]).toLowerCase(), verb = (m[2] ?? m[3]).toLowerCase();
    if (/^(?:believed|read)$/.test(verb)) continue;
    add(`The ${tc(noun)} Nobody ${PAST[verb] ?? tc(verb)}`, TITLE_LIFT.nobody, s);
    if (known) add(`The ${tc(noun)} Nobody ${PAST[verb] ?? tc(verb)} at the ${t.thing}`, TITLE_LIFT.nobody + 0.05, s);
  }
  // A crack or a plate smaller than a hand that brought it down.
  for (const s of sents) {
    const m = /\b(half an inch|(?:a|one)[ -](?:quarter|eighth|tenth|sixteenth)(?: of an)? inch|(?:a|one) (?:tenth|quarter|eighth) of an inch|half[ -]inch|an inch)\b/i.exec(s);
    if (!m || !new RegExp(`\\b(?:${NOUNS})\\b`, "i").test(s) || !t.did) continue;
    const size = /half/i.test(m[1]) ? "Half an Inch" : /tenth/i.test(m[1]) ? "A Tenth of an Inch" : /quarter/i.test(m[1]) ? "A Quarter Inch" : /eighth/i.test(m[1]) ? "An Eighth of an Inch" : "One Inch";
    if (/\b(?:thick|deep|crack|flaw)\b/i.test(s)) add(`${size}: Why the ${t.thing} ${t.did.verb}`, TITLE_LIFT.why + 0.18, s);
    break;
  }
  // People who had to run.
  for (const s of sents) {
    const m = /\bevacuat|\bto leave\b|\bfled\b/i.test(s) ? measuresIn(s).find((x) => x.dim === "count" && x.value >= 1000 && /people|resident|person/i.test(x.noun)) : null;
    if (m) { add(`Why ${say(m.value)} People Fled the ${t.name}`, TITLE_LIFT.why + 0.16, s); break; }
  }
  // Called safe, then gone: both halves within two lines.
  for (let i = 0; i < sents.length - 1; i += 1) {
    const pair = `${sents[i]} ${sents[i + 1]}`, h = /\b(?:less than |about |only )?(\w+) (hours|minutes|days) (?:later|after|earlier|before)\b/i.exec(pair);
    if (h && t.did && known && /\b(?:inspect\w*|declared|said|pronounced|judged)\b[^.]{0,60}\b(?:safe|no danger|nothing (?:was )?wrong|normal)\b/i.test(pair)) { add(`He Called the ${Kind} Safe. ${tc(h[1])} ${tc(h[2])} Later, It Was Gone`, TITLE_LIFT.nobody + 0.1, pair); break; }
  }
  // The fault itself, in the film's own words (25 Dec 2026, docs/research/YOUTUBE-RULES.md): over 2,570 films of the niche a title with a
  // mistake, an error or a flaw did 1.24 times its channel's usual views and one with a death count 0.82. The structure keeps its name (1.10).
  const fault = new Map((o.claims ?? []).map((c) => [String(c.device), c]));
  const hid = fault.get("hidden"), fell = known && t.did ? `${t.thing} ${/^(?:Failed|Burst)$/.test(t.did.verb) && t.noun === "dam" ? "Failure" : "Collapse"}` : t.isEvent ? t.name : "";
  const tiny = hid && /^(\w+)-SIZED (\w+)$/.exec(hid.words), flaw = hid && /^HIDDEN (\w+)$/.exec(hid.words);
  if (tiny && known && t.did && /\bcause/i.test(hid.proof)) add(`The ${tc(tiny[1].toLowerCase())}-Sized ${tc(tiny[2].toLowerCase())} That Broke the ${t.thing}`, TITLE_LIFT.nobody + 0.06, hid.proof);
  if (flaw && known) add(`The Hidden ${tc(flaw[1].toLowerCase())} in the ${t.thing}`, TITLE_LIFT.why + 0.06, hid.proof);
  if (fault.get("wrong")?.words === "A DESIGN MISTAKE" && known && t.did) add(`The Design Mistake Behind the ${fell}`, TITLE_LIFT.why + 0.2, fault.get("wrong")?.proof);
  const missed = /^MISSED FOR (\d+) YEARS$/.exec(fault.get("missed")?.words ?? "");
  if (missed && /\b(?:mistake|error)\b/i.test(o.narration)) add(`The Mistake Nobody Caught for ${missed[1]} Years`, TITLE_LIFT.nobody + 0.08, fault.get("missed")?.proof);
  const told = fault.get("ahead") ?? fault.get("warned");
  if (told && fell && told.words !== "THEY IGNORED IT") add(`The Warning Before the ${fell}`, TITLE_LIFT.why + 0.05, told.proof);
  // Whatever the story, its own strongest fact makes the title (31 Dec 2026): on 14 topics typed in a hurry six kits led with "What Really
  // Happened at ...", though the same narrations say a small change, a flaw every inspection missed, a fall in twelve seconds.
  const lost = fell || (t.near || !t.thing || t.isEvent ? "" : known && /\bcollaps(?:e|ed)\b/i.test(o.narration) ? `${t.thing} Collapse` : fault.has("toll") || /\bdisaster\b/i.test(o.narration) ? `${t.thing.replace(/^Space Shuttle /, "")} Disaster` : "");
  const paid = (/** @type {string} */ device, /** @type {RegExp} */ rx) => { const c = fault.get(device), m = c && rx.exec(c.words); return m ? { m, proof: String(c?.proof) } : null; };
  if (lost) {
    const small = paid("cause", /^A (SMALL|SINGLE|SIMPLE|MINOR|LAST-MINUTE) (CHANGE|MISTAKE|CRACK|ERROR|SHORTCUT)$/);
    if (small) {
      const it = `The ${tc(small.m[1].toLowerCase())} ${tc(small.m[2].toLowerCase())}`, n = /^([\d,]+) DEAD$/.exec(fault.get("toll")?.words ?? "")?.[1];
      // The fault with the structure's name first: a mistake did 1.24 of its channel's usual views, a name 1.10, a death count 0.82.
      add(`${it} Behind the ${lost}`, TITLE_LIFT.nobody + 0.1, small.proof);
      if (n) add(`${it} That Killed ${n} People`, TITLE_LIFT.nobody - 0.1, small.proof);
    }
    const unseen = paid("missed", /^INSPECTIONS MISSED IT$/);
    if (unseen) { add("The Flaw Every Inspection Missed", TITLE_LIFT.nobody + 0.05, unseen.proof); add(`The Flaw Nobody Caught Before the ${lost}`, TITLE_LIFT.nobody + 0.02, unseen.proof); }
    const early = paid("ahead", /^(WARNED|FLAGGED) (\d+) (YEARS|MONTHS|WEEKS|DAYS|HOURS) BEFORE$/);
    if (early) add(`${tc(early.m[1].toLowerCase())} ${early.m[2]} ${tc(early.m[3].toLowerCase())} Before the ${lost}`, TITLE_LIFT.really + 0.02, early.proof);
    const deaf = paid("warned", /^THEY IGNORED IT$/);
    if (deaf && /\bwarnings?\b/i.test(deaf.proof)) add(`The Ignored Warnings Before the ${lost}`, TITLE_LIFT.really + 0.02, deaf.proof);
    const seen = paid("signs", /^WARNING SIGNS/);
    if (seen) add(`The Warning Signs Before the ${lost}`, TITLE_LIFT.really, seen.proof);
    const knew = paid("knew", /^THEY KNEW$/);
    if (knew) add(`What They Knew Before the ${lost}`, TITLE_LIFT.really + 0.01, knew.proof);
    const said = paid("predicted", /^PREDICTED TO FAIL$/);
    if (said) add(`Predicted to Fail: The ${t.thing}`, TITLE_LIFT.really + 0.03, said.proof);
    const fast = paid("gone", /^GONE IN (\d+) (SECONDS|MINUTES|HOURS)$/);
    if (fast) add(`Gone in ${fast.m[1]} ${tc(fast.m[2].toLowerCase())}: The ${lost}`, TITLE_LIFT.really + 0.01, fast.proof);
    const dark = paid("power", /^LOST POWER$/);
    if (dark) add(`The Power Loss Before the ${lost}`, TITLE_LIFT.why + 0.05, dark.proof);
    const brief = paid("age", /^LASTED (\d+) (DAYS|WEEKS|MONTHS)$/);
    if (brief && known) add(`The ${Kind} That Lasted Only ${brief.m[1]} ${tc(brief.m[2].toLowerCase())}`, TITLE_LIFT.nobody + 0.06, brief.proof);
    const fill = paid("fill", /^FAILED FIRST FILLING$/);
    if (fill && t.noun === "dam") add("The Dam That Failed the First Time It Was Filled", TITLE_LIFT.theThat + 0.12, fill.proof);
  }
  // A test that said no, then the loss: "The Failed Test Before the Deepwater Horizon Explosion" (the rig's own film had no title about its fault).
  const blast = /\bexplo(?:sion|ded)\b/i.test(o.narration) && !known && !t.isEvent;
  if (fault.get("test")?.words === "THE TEST SAID NO" && (fell || blast)) add(`The Failed Test Before the ${fell || `${t.thing} Explosion`}`, TITLE_LIFT.really + 0.04, fault.get("test")?.proof);
  // The toll, when the narration states it as the event's own. Ranked under the fault and the question since 25 Dec 2026, never dropped.
  const own = (/** @type {string} */ s) => { const at = String(o.narration).indexOf(s); return at < 0 || !olderEventsLine(String(o.narration), at); };
  const tolls = sents.filter((s) => own(s) && !otherYear(s, t.year)).flatMap((s) => measuresIn(s).filter((m) => m.dim === "count" && m.value > 1 && conceptOf(s, m) === "dead" && !/\b(?:of them|among|children|crew|family|test|earlier|another)\b/i.test(s)).map((m) => ({ n: m.value, s, over: /\b(more than|over|at least)\s*$/i.exec(s.slice(0, m.index))?.[1].toLowerCase() ?? "" })));
  // One truth for the dead: the number the thumbnail's own claim stands on. The biggest number near a word of death was "80" of 2,200
  // (Johnstown) and "1,950", a decade (St. Francis), on 31 Dec 2026. Without that claim only a plain "N people died" counts.
  const dead = Number((/^([\d,]+) DEAD$/.exec((o.claims ?? []).find((c) => c.device === "toll")?.words ?? "")?.[1] ?? "").replace(/,/g, ""));
  const toll = tolls.filter((x) => (o.claims ? (dead ? x.n === dead : false) : /\b(?:died|dead|killed)\b/i.test(x.s) && !(x.n % 10 === 0 && new RegExp(`\\b${x.n}s\\b`).test(x.s.replace(/,/g, ""))))).sort((a, b) => b.n - a.n)[0];
  const many = toll?.over ? (toll.over === "at least" ? "At Least " : "More Than ") : "";
  const on = !known && !t.isEvent && /\b(?:rig|ship|vessel|platform|ferry|shuttle)\b/i.test(o.narration) ? "on" : "at";
  if (toll) { add(`Why ${many}${say(toll.n)[0].toUpperCase()}${say(toll.n).slice(1)} People Died ${t.isEvent && !known ? "in" : on} the ${t.isEvent && !known ? t.name : t.thing}`, TITLE_LIFT.why - 0.2, toll.s); if (known && t.did) add(`The ${Kind} ${/^(?:Failed|Burst)$/.test(t.did.verb) && t.noun === "dam" ? "Failure" : "Collapse"} That Killed ${many}${toll.n.toLocaleString("en-US")} People`, TITLE_LIFT.theThat - 0.2, toll.s); }
  // The question the film itself sets out to answer.
  const asked = readLines(o.narration).find((l) => l.question && l.at < 100 && l.words >= 5 && !/\b(?:it|its|this|that|these|they|them|their|he|she|his|her|we|you|there|here)\b/i.test(l.text));
  if (asked) { const q = tc(readable(asked.text).replace(/^(?:so|and|but),?\s+/i, "")); add(q.toLowerCase().includes(t.thing.toLowerCase()) ? q : `${t.name}: ${q}`, TITLE_LIFT.question + 0.02, asked.text); }
  // A record, or a maker of records, that failed.
  const best = sents.find((s) => /\bworld\b/i.test(s) && /\b(?:best|most experienced|greatest) (?:dam|bridge|ship)? ?(?:builders|engineers|designers|designer)\b/i.test(s));
  if (best && known && t.did) add(`The World's Best Engineers Built This ${Kind}. It Failed.`, TITLE_LIFT.theThat + 0.05, /\bworld\b/i.test(best) ? best : null);
  // The tested shapes, with what is proven.
  if (t.did && !t.isEvent) add(`Why the ${t.thing} Really ${t.did.verb}`, TITLE_LIFT.why, t.did.line);
  else if (t.did && t.thing && t.thing !== t.name) add(`Why the ${t.thing} Really ${t.did.verb}`, TITLE_LIFT.why, t.did.line);
  if (t.near) {
    add(`How Close Did the ${t.thing} Come to Failing?`, TITLE_LIFT.question + 0.05, t.near);
    if (known) add(`Why the ${t.thing} Almost Failed`, TITLE_LIFT.why, t.near);
    if (known && /\bwash\w* away\b/i.test(t.near)) add(`The ${Plain} That Nearly Washed Away`, TITLE_LIFT.theThat, t.near);
    if (known && /flood$/i.test(t.name) && t.isEvent) add(`The Flood That Nearly Broke the ${t.thing}`, TITLE_LIFT.theThat + 0.05, t.near);
  }
  // A hole as big as a thing everyone knows, under the structure: said within two lines of each other.
  const hole = known ? sents.findIndex((s, i) => /\bhole\b[^.]{0,40}\bsize of a (?:football field|house|city block)\b/i.test(s) && new RegExp(`\\b(?:under|beneath)\\b[^.]{0,30}\\b(?:${t.noun}|${Plain})\\b`, "i").test(sents.slice(Math.max(0, i - 3), i + 3).join(" ")) && !otherYear(s, t.year)) : -1;
  if (hole >= 0) add(`A Hole the Size of a ${tc(/size of a (football field|house|city block)/i.exec(sents[hole])?.[1] ?? "")} Under the ${Plain}`, TITLE_LIFT.nobody, sents[hole]);
  add(`What Really Happened ${t.isEvent && !known ? "in" : on} the ${t.isEvent ? t.thing && known ? t.thing : t.name : t.thing}?`, TITLE_LIFT.really, head);
  if (t.year) add(`What Really Happened ${t.isEvent ? `in the ${t.name}` : `${on} the ${t.thing}`} in ${t.year}`, TITLE_LIFT.really - 0.05, head);
  return out.filter((x) => titleIsTrue(x.title, t)).sort((a, b) => b.rank - a.rank);
}

// ------------------------------------------------------------------------------------------------ chapters

const DANGLES = /^(?:it|this|that|these|those|they|he|she|his|her|their|its|both|some|others?|and|but|so|or|then|not|by|at|in|on|for|from|there|here|one|soon|later|we|you|i)\b/i;
/** What a stretch is about, for a part with no question and no short line of its own. */
const STAGE = /** @type {[string, RegExp, string[]][]} */ ([
  ["cause", /\b(?:because|caused|investigat\w+|panel|probable cause|erosion|fatigue|stress|pressure|corrosion|flutter|the flaw)\b/gi, ["Why It Failed", "The Real Cause", "Inside the Failure"]],
  ["day", /\b(?:o'clock|a\.m\.|p\.m\.|thirty|forty-five|fifty-five|minutes? later|that (?:morning|night|evening)|collapsed|gave way|burst|swept|fell)\b/gi, ["Minute by Minute", "The Moment It Broke", "The Final Minutes"]],
  ["rescue", /\b(?:rescue\w*|surviv\w*|bodies|hospital|volunteers|red cross|searched|trapped|died|homeless|victims)\b/gi, ["The Survivors", "Counting the Dead", "The Search"]],
  ["blame", /\b(?:court|lawsuit|settle\w*|claims?|million dollars|liab\w+|sued|jury|judge|blame\w*|responsib\w+|paid)\b/gi, ["Who Paid?", "Who Was Responsible?", "The Reckoning"]],
  ["after", /\b(?:new (?:law|rules|standards?|code)|congress|act|since then|today|inspections?|guidelines|rebuilt|memorial|replaced)\b/gi, ["What Changed After", "What Is Left Today", "The Rules It Wrote"]],
  ["warning", /\b(?:warn\w*|crack\w*|leak\w*|noticed|concern\w*|complain\w*|seep\w*|report\w*|sign\w*|inspector\w*)\b/gi, ["The Warning Signs", "What They Already Knew", "The First Signs"]],
  ["build", /\b(?:built|design\w*|construct\w+|engineers?|feet (?:tall|high|long)|contract|cost|plans?|opened|finished|steel|concrete)\b/gi, ["How It Was Built", "The Design", "Building It"]],
]);

/** Not a name for a part: the lesson announced, the narrator's own stage directions, a number of nobody. */
const NO_HEADING = /\b(?:lesson|takeaway|let's|let us|look at|take the|think of|picture|imagine|remember|no (?:people|person) died|the numbers are|them|the other)\b/i;
/** A line that only states the plan ("The project moved forward"): true, but nobody clicks to it. */
const FLAT = /\b(?:moved forward|went ahead|(?:was|were|is|are) (?:an?|awarded|approved|signed)|there (?:was|were|is|are)|began|continued)\b/i;
/** A line that points back at what was just said ("The Engineers Had Expected That"): a chapter list is read with nothing before it. */
const POINTS_BACK = /\b(?:that|this|them|him|so|too|either|one|can|cannot|can't|could|will|would|did|does|is|are|was|were|not|never)$/i;
/** A rule about no thing in particular ("A Bridge Can Be Completed"). */
const GENERAL_RULE = /^(?:a|an)\s+\S+\s+(?:can|could|may|might|will|would|must)\b/i;
/** A bare name in a list ("The Ohio. The Missouri.") names no part. */
const BARE_NAME = /^the \S+$/i;
/** A line that is only a shade of the one before ("Often much lower"). */
const SHADE = /^(?:often|much|also|even|usually)\b/i;
const TOLL = /\b(?:died|dead|killed)\b/i;
const yearsOf = (/** @type {string} */ t) => (t.match(/\b(?:1[6-9]|20)\d\d\b/g) ?? []).map(Number);
const heading = (/** @type {string} */ s) => tc(s.replace(/^(?:so|but|and|then|now|yet),?\s+/i, "").replace(/[.!]+$/, "").replace(/\s+/g, " ").trim().replace(/^\d+(?= [a-z])/i, (d) => say(Number(d))));

/**
 * Chapters where the story turns, about every two and a half minutes, named by the script: its own question, its own short
 * line, else what the stretch is about. A written heading (the free brain's) wins when it follows the rule.
 * @param {{ start: number, end?: number, narration: string }[]} scenes @param {number} total
 * @param {{ headings?: Record<string, string> | null, valid?: (h: string) => boolean }} [o]
 */
export function storyChapters(scenes, total, o = {}) {
  const list = scenes.filter((s) => Number.isFinite(Number(s.start)) && String(s.narration ?? "").trim());
  if (!list.length) return [];
  const heatOf = (/** @type {string} */ t) => readLines(t);
  const ask = (/** @type {string} */ t) => /\?["”']?\s*$/.test(t.trim());
  // How strongly each scene start is a turn: the scene before it ends on a question, it opens a new day or place, it is a short line of its own.
  const turn = list.map((s, i) => {
    if (!i) return 9;
    const prev = String(list[i - 1].narration), now = String(s.narration);
    return (ask(prev) ? 3 : 0) + (ask(now) && now.length < 200 ? 1.5 : 0) + (/^(?:on|in|by|at|before|then|during|that|the (?:next|first)) (?:the )?(?:morning|night|evening|\w+ (?:of|\w+teen|\w+th|first|second|third)|january|february|march|april|may|june|july|august|september|october|november|december|nineteen|eighteen|two thousand|twenty)/i.test(now) ? 1.6 : 0) + (now.split(/\s+/).length <= 14 ? 0.8 : 0) + (DANGLES.test(now) && !/^(?:in|on|at|by|then|but)\b/i.test(now) ? -1 : 0);
  });
  const n = Math.max(3, Math.min(STORY_PACK.chapterMax, Math.round(total / STORY_PACK.chapterSeconds)));
  const step = total / n;
  /** @type {number[]} */
  const cuts = [0];
  for (let k = 1; k < n; k += 1) {
    const want = Math.max(step * k, Number(list[cuts[cuts.length - 1]].start) + STORY_PACK.chapterMin);
    let best = -1, top = -Infinity;
    list.forEach((s, i) => {
      if (i <= cuts[cuts.length - 1] || s.start - list[cuts[cuts.length - 1]].start < STORY_PACK.chapterMin || total - s.start < 45) return;
      const off = Math.abs(s.start - want) / step;
      if (off > 0.55) return;
      const v = turn[i] - off * 4;
      if (v > top) { top = v; best = i; }
    });
    if (best > 0) cuts.push(best);
  }
  // The year of the film's own event: the first one the narration names.
  const own = yearsOf(list.map((s) => s.narration).join(" "))[0];
  const used = new Set(), stageUsed = /** @type {Record<string, number>} */ ({});
  return cuts.map((c, k) => {
    const end = cuts[k + 1] ?? list.length, part = list.slice(c, end), at = k ? Math.round(Number(list[c].start)) : 0;
    const lines = part.flatMap((s) => heatOf(String(s.narration)));
    /** @type {{ h: string, v: number }[]} */
    const cands = [];
    const push = (/** @type {string} */ raw, /** @type {number} */ v) => { const h = heading(raw); if (h.length >= 6 && h.split(" ").length >= 2 && !(/\?$/.test(h) && h.split(" ").length < 3) && !NO_HEADING.test(h) && !POINTS_BACK.test(h) && !GENERAL_RULE.test(h) && !BARE_NAME.test(h) && !SHADE.test(h) && h.length <= STORY_PACK.headingChars && !used.has(h.toLowerCase())) cands.push({ h, v }); };
    // The question that opened this part is its promise; the one that closes it belongs to the next.
    const before = k ? readLines(String(list[c - 1].narration)).at(-1) : null;
    if (before?.question && !/\b(?:it|they|he|she|them|that|this)\b/i.test(before.text)) push(before.text, 5);
    lines.forEach((l, i) => {
      const w = l.words, late = i === lines.length - 1;
      if (l.question) { if (!late && !/\b(?:they|he|she|them|that|this)\b/i.test(l.text)) push(l.text, 3.6); return; }
      if (w >= 2 && w <= 7 && !DANGLES.test(l.text) && !/,/.test(l.text) && !(FLAT.test(l.text) && l.heat < 1.5)) push(l.text, 2.4 + Math.min(2, l.heat * 0.5) + (/\b(?:not|never|no|nobody|stopped|gone|failed)\b/i.test(l.text) ? 0.6 : 0) - (w === 7 ? 0.4 : 0) - (i < 1 ? 0 : 0.1 * Math.min(6, i / 3)));
    });
    const given = o.headings?.[String(at)];
    let title = given && (!o.valid || o.valid(given)) && !used.has(given.toLowerCase()) ? given : cands.sort((a, b) => b.v - a.v)[0]?.h ?? "";
    if (!title) {
      const text = part.map((s) => s.narration).join(" ");
      const frac = Number(list[c].start) / total;
      const ranked = STAGE.map(([id, rx, names]) => ({ id, names, n: (text.match(rx) ?? []).length * (id === "build" && frac > 0.45 ? 0.3 : id === "after" && frac < 0.6 ? 0.2 : id === "blame" && frac < 0.5 ? 0.3 : id === "cause" && frac < 0.35 ? 0.4 : 1) })).sort((a, b) => b.n - a.n);
      for (const r of ranked) { const name = r.names[stageUsed[r.id] ?? 0]; if (r.n && name && !used.has(name.toLowerCase())) { stageUsed[r.id] = (stageUsed[r.id] ?? 0) + 1; title = name; break; } }
    }
    title = title || `Part ${k + 1}`;
    // Another event's dead are dated, so a viewer never counts them as this film's.
    const then = own && TOLL.test(title) ? yearsOf(part.map((s) => s.narration).join(" ")).find((y) => own - y > 5) : undefined;
    if (then) title = `${then}: ${title}`;
    used.add(title.toLowerCase());
    return { at, stamp: clockOf(at), title };
  });
}

// ------------------------------------------------------------------------------------------------ Shorts

/** A conservative fragment guard on Shorts source text, not a grammar proof.
 * @param {string} text */
export function shortLineComplete(text) {
  const x = text.trim();
  if (!x || (!x.endsWith("?") && /^(?:made|went|came|wash|washed|were|was|had|have|been|swept|carried|took|pulled|dragged|lifted|struck|reached|found|said|caused)\b/i.test(x)) || /(?:\b(?:and|or|of|to|at|in|for|with|than|swept|carried|took|pulled|dragged|lifted|struck|reached|found|said|caused|was|were|had)|\b(?:a|an|the))\s*[.!?…]*$/i.test(x)) return false;
  if (x.endsWith("?") && !/^(?:why|what|where|when|who|whose|which|how|did|do|does|is|are|was|were|can|could|would|will|has|have|had|should|may|might)\b/i.test(x)) return false;
  return true;
}

/**
 * How well a run of sentences stands alone as a Short: its first line must stop a thumb without the film around it, the
 * failure or the surprise must be inside it, and it must end on a line that lands. Added to shorts-pick.mjs's own score.
 * @param {string[]} texts
 */
export function shortStoryAnalysis(texts) {
  const lines = readLines(texts.join("\n\n"));
  const empty = { score: 0, setup: null, turn: null, payoff: null, complete: false, basis: "narration cues, not semantic review" };
  if (lines.length < 2) return empty;
  const a = lines[0], z = lines[lines.length - 1], peak = Math.max(...lines.map((l) => l.heat));
  // The moment itself is the Short people send on; what came of it years later is not.
  const moment = peakMoment(lines);
  let v = Math.min(3, a.heat) + Math.min(2.5, peak * 0.7) + (moment ? Math.min(3, moment.value * 0.6) : 0);
  if (DANGLES.test(a.text) && !/^(?:in|on|at|by|there|one)\b/i.test(a.text)) v -= 3;
  if (a.words > 24) v -= 1;
  // What came of it, or another film's event, is not where a Short begins.
  if (/\b(?:years later|official (?:death )?toll|counted dead|livestock|reportedly|settlement|identified|victims were|own history|another \w+ ?\w* (?:bridge|dam)|employed)\b|^in (?:two thousand|the year)\b/i.test(a.text)) v -= 3;
  if (a.question && a.words <= 16) v += 1.2;
  if (/^(?:so|within a|the total|over the next|thousands of|in (?:september|april|january))\b/i.test(a.text)) v -= 1.5;
  if (z.question || z.filler) v -= 1.5;
  if (/^(?:but first|the story (?:starts|begins)|we|so )\b/i.test(z.text)) v -= 2.5;
  if (z.words <= 12) v += 1;
  if (z.turn || z.heat >= 2 || z.why) v += 0.8;
  if (lines.some((l) => l.why || l.compare)) v += 0.7;
  if (/\b(?:million dollars|congress|act|program(?:me)?|guidelines|lawsuits?|sued|committee|for decades)\b/i.test(texts.join(" "))) v -= 3;
  // Report what was actually said, not a generated synopsis. All three
  // cues must occupy separate ordered lines. A teaser is not a payoff.
  const setup = shortLineComplete(a.text) && !a.filler && (!DANGLES.test(a.text) || /^(?:in|on|at|by)\b/i.test(a.text)) ? a.text : null;
  const middle = lines.slice(1, -1).filter(l => shortLineComplete(l.text) && !l.filler && !l.question && (l.why || l.turn || l.heat >= 2))
    .sort((x, y) => Number(y.why) + Number(y.turn) + y.heat - Number(x.why) - Number(x.turn) - x.heat);
  const turn = middle[0]?.text ?? null;
  const forward = /\b(?:everything changed|what happened next|will matter|would matter|would prove|story (?:starts|begins)|we will see|found something else|something else that|there was another|one more thing)\b/i.test(z.text);
  const payoff = shortLineComplete(z.text) && !z.question && !z.filler && !z.loop && !forward && (z.why || z.stake || z.heat >= 1.5 || z.number) ? z.text : null;
  return { score: v, setup, turn, payoff, complete: Boolean(setup && turn && payoff), basis: empty.basis };
}

/** Existing story preference, kept compatible for other callers. @param {string[]} texts */
export function shortStoryScore(texts) {
  return shortStoryAnalysis(texts).score;
}

// ------------------------------------------------------------------------------------------------ the description's first lines

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Spoken numbers as a reader wants them: "June fifth, nineteen seventy-six" -> "June 5, 1976". @param {string} text */
export function readable(text) {
  let out = "", at = 0;
  for (const m of measuresIn(text).filter((x) => Number.isFinite(x.index) && x.end > x.index).sort((a, b) => a.index - b.index)) {
    if (m.index < at) continue;
    const raw = text.slice(m.index, m.end);
    let now = raw;
    if (m.dim === "date" && m.month && m.day) now = `${MONTHS[m.month - 1]} ${m.day}${m.year ? `, ${m.year}` : ""}`;
    else if (m.dim === "year" && m.year) now = String(m.year);
    else if (m.dim === "count" && m.value > 9 && /^[a-z\s-]+$/i.test(raw)) now = m.value >= 1e6 ? raw : m.value.toLocaleString("en-US");
    out += text.slice(at, m.index) + now;
    at = m.end;
  }
  return (out + text.slice(at)).replace(/\s+/g, " ").trim();
}

/**
 * The two lines YouTube shows above the fold: the moment itself, then the question the film answers. Its own words only.
 * @param {string} narration @param {number} [max]
 */
export function storyHook(narration, max = 150) {
  const lines = readLines(narration), fits = (/** @type {string} */ s) => readable(s).length <= max;
  const open = lines.filter((l) => l.at < 75);
  const first = open.filter((l) => !l.question && !l.filler && fits(l.text) && !DANGLES.test(l.text) && l.words >= 5).sort((a, b) => b.heat - a.heat || a.at - b.at)[0];
  const ask = open.filter((l) => l.question && fits(l.text)).sort((a, b) => b.words - a.words)[0] ?? lines.find((l) => l.question && l.at < 180 && fits(l.text));
  return { line1: first ? readable(first.text) : "", line2: ask ? readable(ask.text).replace(/^(?:so|and|but),?\s+(\w)/i, (_, c) => c.toUpperCase()) : "" };
}
