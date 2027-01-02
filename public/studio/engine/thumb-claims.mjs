/**
 * Thumbnail claims (22 Dec 2026): 2-4 huge words that make a human claim, taken from what the film itself says.
 * The study of 680 real thumbnails (docs/research/THUMBNAIL-STYLE.md section 9) found the niche's winners say what
 * people did or what the thing did ("IT JUST FELL OVER", "THEY USED NEWSPAPER INSTEAD OF CEMENT"), and the weak ones
 * carry a label. Every claim here needs its own sentence in the narration, never a denied one, and keeps that sentence
 * as its proof: nothing is invented. Pure (browser + Node).
 */
import { joinSplitNumbers, keyNumbers, smallCause } from "./packaging.mjs";
import { inDigits } from "./spoken-digits.mjs";


/** Trouble that somebody could know about. */
const TROUBLE = /\b(crack\w*|fractur\w*|flaw\w*|fault\w*|defect\w*|weak\w*|danger\w*|risk\w*|problem|leak\w*|corro\w*|rust\w*|unsafe|warn\w*|fail\w*|collapse\w*|overload\w*|unstable|deform\w*|bow\w*|menace)\b/i;
/** The failure itself, as something that happened. */
const GONE = /\b(collapsed|gave way|fell|broke apart|broke up|was gone|were gone|sank|burst|came down|exploded|was destroyed)\b/i;
const NUM = "(?:\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|ninety)";
/** Somebody a "they" can stand for. */
const WHO = /\b(they|engineers?|officials|managers?|inspectors?|executives|company|owners?|builders?|designers?|geologists|crew|bureau|club|department|men)\b/i;
/** A warning to flee is not a warning to the builders. */
const EVACUATION = /\b(sheriffs?|police|radio|residents?|evacuat\w*|sirens?|flee|leave their homes|downstream)\b/i;
/** People are never the object of a strange fact on a thumbnail. */
const PERSONS = /^(?:workers|families|children|people|victims|residents|passengers|drivers|farmers|sailors|miners|soldiers|visitors|crews|guests|others|lives|bodies|patients|students|brothers|sisters|mothers|fathers|parents|engineers)$/i;
/** "80,000,000,000" is "80 BILLION" on a thumbnail. @param {string} n */
const short = (n) => {
  const v = Number(n.replace(/,/g, "")), [size, name] = v >= 1e9 ? [1e9, "billion"] : [1e6, "million"];
  return v >= 1e6 && Number.isInteger((v / size) * 10) ? `${v / size} ${name}` : n;
};
/** The amount was let loose, not stored, planned or bought. */
const LOOSE = /\b(?:poured|burst|escaped|spilled|released|exploded|blew|detonated|rushed|roared|came down|swept|crashed|gushed|leaked|fell|slid)\b/i;
const HEDGE = /\b(?:up to|as much as|as many as|some (?:estimates|say)|perhaps|maybe|possibly|might|may)\b/i;
const DENY = /\b(not|never|no one|nobody|n't|hardly|without|if)\b/i;

/** A structure, as the subject of its own age or size. */
const THING = "(?:(?:the|this|its) (?:[\\w-]+ ){0,2}(?:bridge|dam|building|hotel|tower|tunnel|canal|ship|rig|platform|plant|tank|levee|stadium|structure|locks?|wall|arch)|it|she)";
/** A figure on a thumbnail: spoken numbers up to ninety are written as digits. @param {string} n */
const figure = (n) => { const i = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"].indexOf(n.toLowerCase()); return i >= 0 ? String(i + 1) : ({ fifteen: "15", twenty: "20", thirty: "30", forty: "40", ninety: "90" })[/** @type {"forty"} */ (n.toLowerCase())] ?? n; };

/** The event itself, as a noun. */
const EVENT = "(?:disaster|catastrophe|tragedy|accident|explosion|blowout|collapse|failure|flood|breach|fire|spill|sinking|crash|fall|blast)";
/** A moment before the event: "8 years before the flood", "a year earlier". */
const BEFORE_EVENT = new RegExp(`\\b(?:before|ahead of|prior to) (?:the |that |its |this )?(?:[\\w-]+ ){0,2}${EVENT}\\b|\\b(?:years?|months?|weeks?|days?|hours?) (?:before|earlier)\\b`, "i");
/** A moment after the event: "6 years after the explosion", "since the collapse". Years after a thing was built are not. */
const AFTER_EVENT = new RegExp(`\\b(?:after|since|following|in the wake of) (?:the |that |its |this )?(?:[\\w-]+ ){0,2}${EVENT}\\b|\\b(?:years?|months?|weeks?|days?|decades?|long|soon|shortly) after\\b(?! (?:the |its )?(?:[\\w-]+ )?(?:construction|completion|opening|inspection|filling|it (?:was (?:built|finished|completed)|opened)))`, "i");
const LATER = /\b(?:later|afterwards?|in hindsight|by then it was too late)\b/i;
/** Those who write once it is over. */
const AFTERMATH = /\b(?:investigat(?:ors?|ion)|inquiry|commission|(?:safety|review|investigation) board|the board|panel|coroner|jury|NTSB|(?:final|board's|panel's|the) report)\b/i;
/** "The board found that engineers had known": what is reported is older than the report. */
const FOUND = /\b(?:found|learn(?:ed|t)|show(?:ed|s)|reveal(?:ed|s)|said|concluded|admitted|discovered|testified|proved)\s+(?:out )?(?:that|they|(?:the )?(?:\w+ )?(?:engineers?|officials|managers?|inspectors?|executives|company|owners?|builders?|designers?|geologists|warnings?))\b/i;
/**
 * Whether a warning or knowledge was dated after the event by its own words: it is then no claim that they were warned or knew.
 * When the sentence does not settle a report's date it counts as after: a missed line costs less than a false one.
 * @param {string} s the sentence @param {number} at where the warning or knowing is said @param {string} [previous] the sentence before
 * @param {boolean} [bodies] whether the aftermath's own bodies count (they warn afterwards, but nobody claims that they knew)
 */
function afterTheEvent(s, at, previous = "", bodies = true) {
  const lead = s.slice(0, at), rest = s.slice(at);
  const found = FOUND.exec(s);
  if (found && found.index < at) return false;
  if (AFTER_EVENT.test(s) || LATER.test(lead)) return true;
  // "They warned the owners, and two weeks later it failed" dates the failure, not the warning.
  const later = LATER.exec(rest);
  if (later && !GONE.test(rest.slice(later.index)) && !/\bfail(?:ed|s)?\b/i.test(rest.slice(later.index))) return true;
  if (!bodies || BEFORE_EVENT.test(s)) return false;
  return AFTERMATH.test(lead) || (/^(?:they|it|its authors|the authors)\b/i.test(s) && AFTERMATH.test(previous) && !BEFORE_EVENT.test(previous));
}

/**
 * @typedef {{ words: string, device: "without" | "ground" | "again" | "knew" | "warned" | "first" | "anyway" | "nobody" | "never" | "cause" | "gone" | "toll" | "share" | "left" | "safe" | "test" | "fill" | "odd" | "amount" | "ahead" | "force" | "age" | "only" | "burned" | "size" | "missed" | "thin" | "wrong" | "hidden" | "sudden" | "power" | "checked" | "times" | "since" | "predicted" | "rushed" | "swept" | "fled" | "signs" | "cold" | "parts" | "fine" | "leaking" | "menace" | "unseen" | "unreviewed", proof: string }} Claim
 */

/** The devices in the order the niche's strongest thumbnails use them (from the by-eye look at 96 thumbnails, THUMBNAIL-STYLE.md
 * section 10: a fact only this event has beats a line any disaster could wear; not a measured ranking). */
export const CLAIM_ORDER = Object.freeze(["without", "again", "ground", "left", "safe", "fine", "test", "menace", "leaking", "unreviewed", "unseen", "checked", "fill", "odd", "times", "amount", "ahead", "predicted", "signs", "since", "cold", "force", "missed", "wrong", "power", "parts", "rushed", "thin", "hidden", "sudden", "age", "only", "burned", "knew", "warned", "anyway", "first", "gone", "swept", "fled", "cause", "nobody", "never", "share", "toll", "size"]);

/** A year in digits, also the "2,007" that a spoken "two thousand seven" becomes after a month, "in", "of" or a season. */
const YEAR = /\b(1[89]\d\d|20\d\d)\b|(?<=\b(?:in|of|by|since|until|summer|spring|fall|autumn|winter|january|february|march|april|may|june|july|august|september|october|november|december|first|second|third|\d{1,2}(?:st|nd|rd|th)?),? )([12]),(\d{3})\b/gi;
/** The years a sentence names. Pure. @param {string} s */
export function claimYearsIn(s) {
  return [...String(s ?? "").matchAll(YEAR)].map((m) => Number(m[1] ?? `${m[2]}${m[3]}`)).filter((y) => y >= 1800 && y <= 2099);
}
/** The event's year when the caller does not know it: the year the narration names most. Pure. @param {string} text */
function mostYear(text) {
  /** @type {Map<number, number>} */
  const seen = new Map();
  for (const y of claimYearsIn(text)) seen.set(y, (seen.get(y) ?? 0) + 1);
  // On a tie the year said first: a film opens on its event ("In February of 2017"), and the inquiry's year comes later.
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
/** Words that flag trouble ahead of time: a warning, a concern, an official rating. */
const FLAGGED = /\b(?:warn(?:ed|ing|ings)|raised (?:\w+ )?concerns?|cautioned|predicted|rated (?:it |the \w+ )?(?:structurally )?deficient|declared (?:it |the \w+ )?(?:structurally )?deficient|flagged)\b/i;

/**
 * The claims a narration really makes, strongest device first, one per device. Pure.
 * @param {string} narration
 * @param {{ year?: number | null, topic?: string }} [o] the event's year, when the caller knows it from the topic, and the topic
 * @returns {Claim[]}
 */
export function thumbClaims(narration, o = {}) {
  const text = joinSplitNumbers(inDigits(narration)).replace(/\s+/g, " ");
  const year = o.year ?? mostYear(text);
  const sentences = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  /** @type {Map<string, Claim>} */
  const out = new Map();
  const add = (/** @type {Claim["device"]} */ device, /** @type {string} */ words, /** @type {string} */ proof) => { if (words && !out.has(device)) out.set(device, { device, words: words.toUpperCase().replace(/\s+/g, " ").trim(), proof: proof.slice(0, 240) }); };
  for (const [i, s] of sentences.entries()) {
    // 1 Jan 2027: a story nobody wrote patterns for (Willow Island, Buffalo Creek, Skyway) gave one to four lines, the dead and a length among them.
    // What any failure story says: what the thing did not have, what it stood on, that it had happened before, how new it was.
    const real = !/\?$|\b(?:if|imagine|suppose|would|another|different|new one)\b/i.test(s);
    const without = /\b(?:had|was|were|have) (?:no|never had an?) (?:real |proper |working |emergency |fire |automatic )?(spillway|sprinklers?|alarms?|fenders?|barriers?|protection|escape|exits?|shut-?off valve|backup|drains?|relief valve|lifeboats?|radar|brakes?|guard ?rails?)\b/i.exec(s);
    if (without && real) add("without", `NO ${without[1]}`, s);
    else if (real && /\b(?:pier|column|tower|bridge|dam|tank|pipe|building|one)s?,? (?:the one |the ones )?without (?:any )?protection\b/i.test(s)) add("without", "NO PROTECTION", s);
    const ground = /\b(?:stood|sat|rested|(?:was|were) built|(?:was|were) standing) (?:on|over) (?:old |loose |soft |wet |weak |river )?(sludge|sand|clay|mud|silt|quicksand|waste|landfill|peat)\b/i.exec(s);
    if (ground && real && !/\b(?:not|never)\b/i.test(s)) add("ground", `BUILT ON ${ground[1]}`, s);
    const again = /\b(\d+|once|twice) times? in \d+ (?:years|months),? (?:an? |the )?(ship|barge|truck|train|boat|storm|flood|fire)s? had (?:already )?(hit|struck|damaged|broken|flooded|rammed)\b/i.exec(s);
    if (again && real) add("again", `${again[3]} ${again[1]} TIMES BEFORE`, s);
    const fresh = /\b(one|\d+) (hour|day|week)s? old\b/i.exec(s);
    // "ONLY ONE DAY OLD" of what? Where the sentence says it is the concrete, the thumbnail says so (Willow Island, 1 Jan 2027).
    if (fresh && real && !/\b(?:man|woman|boy|girl|child|baby|son|daughter|he|she|aged)\b/i.test(s)) add("age", /\bconcrete\b/i.test(s) ? `${figure(fresh[1])}-${fresh[2]}-OLD CONCRETE` : `ONLY ${fresh[1]} ${fresh[2]}${/^(?:one|1)$/i.test(fresh[1]) ? "" : "S"} OLD`, s);
    if (real && /\bthe load came before the strength\b|\bwas loaded (?:far )?too (?:soon|early)\b/i.test(s)) add("thin", "LOADED TOO SOON", s);
    if (real && /\b(?:nobody|no one|no engineer) (?:had )?(?:ever )?designed (?:it|that|the|this)\b/i.test(s)) add("nobody", "NOBODY DESIGNED IT", s);
    // 23 Dec 2026: the four lines with the most at stake. A distance to disaster, a verdict that was wrong, a first filling that failed.
    const near = /(\d[\d,]*)\s+(feet|inches|metres|meters|seconds|minutes|hours)\s+(?:left|to spare|from (?:failure|disaster|collapse))\b/i.exec(s);
    if (near && !/\?$|\b(if|imagine|suppose|would|could)\b/i.test(s)) add("left", `${near[1]} ${near[2]} LEFT`, s);
    if (/\bdeclared\b[^.!?]{0,24}\bsafe\b/i.test(s) && !/\?$|\b(not|never|no one|nobody)\b/i.test(s) && !/\bafter (?:the |its )?(?:repairs?|rebuild\w*|retrofit\w*|fix\w*)\b|\b(?:once|after) (?:it was |they were )?(?:repaired|rebuilt|fixed)\b/i.test(s)) add("safe", "DECLARED SAFE", s);
    // The film says both that the test warned and that it was passed: the verdict is then the line a stranger stops at (Deepwater Horizon, 1 Jan 2027).
    if (/\btest (?:was )?(?:declared|judged|called) (?:a )?success\b/i.test(s) && !/\?$/.test(s) && /\b(?:was not sealed|warned of danger|test (?:said|showed) (?:no\b|(?:that )?it was not))/i.test(text)) add("safe", "THEY SAID SAFE", s);
    if (/\btest (?:said|showed) (?:no\b|(?:that )?it was not\b)/i.test(s)) add("test", "THE TEST SAID NO", s);
    else if (/\btest (?:was )?(?:declared|judged|called) (?:a )?success/i.test(s)) add("test", "THEY SAID IT PASSED", s);
    if (/\bfail(?:ed|s)\b[^.!?]{0,30}\bfirst (?:time it (?:held water|was filled)|filling)\b/i.test(s) && !/\?$|\b(if|never)\b/i.test(s)) add("fill", "FAILED FIRST FILLING", s);
    const lost = /\b(\d[\d,]*) (feet|metres|meters) of (?:\w+ )?(?:concrete|steel|dam|wall|bridge|deck|road|track),? (?:is |was )?gone\b/i.exec(s);
    if (lost && !/\?$/.test(s)) add("gone", `${lost[1]} ${lost[2]} GONE`, s);
    const fell = /\b(\d[\d,]*)[- ](?:foot|feet|metre|meter)(?: long)? (?:\w+ )?(wall|dam|bridge|span|tower|roof|deck) (fell|collapsed)\b/i.exec(s);
    if (fell && !/\?$|\b(if|imagine|would|could)\b/i.test(s)) add("gone", `${fell[1]}-FOOT ${fell[2]} ${fell[3]}`, s);
    // 23 Dec 2026 (market study): the strange fact and the frightening amount that only this event has.
    const odd = /\b(?:both|two|three|four|\d+|the|its|their|several|whole)\s+(?:of the )?(?:[a-z]+ )?([a-z]{4,11}s)\s+(?:were|had been)\s+(swallowed|crushed|torn off|ripped off|swept away)\b/i.exec(s);
    if (odd && !/\?$/.test(s) && !DENY.test(s) && !PERSONS.test(odd[1])) add("odd", `${odd[1]} ${odd[2]}`, s);
    const much = /\b(\d[\d,.]*(?: (?:thousand|million|billion))?) (gallons|tons|tonnes|barrels)\b(?! (?:a|per|every|each) )/i.exec(s);
    if (much && (/[mb]illion/i.test(much[1]) || Number(much[1].replace(/,/g, "")) >= 1000) && LOOSE.test(s) && !/\?$/.test(s) && !DENY.test(s) && !HEDGE.test(s.slice(0, much.index))) add("amount", `${short(much[1])} ${much[2]}`, s);
    if (/\?$/.test(s)) {
      // A question claims nothing, except the fact it is built on: "how did they build a dam that failed the first time it held water?"
      if (/^(?:so |and |but )*(?:how|why) (?:did|do|could|was|were)\b/i.test(s) && /\b(?:that|which) (?:failed|collapsed|sank|broke\w*) (?:on |in )?(?:its |the )?(?:very )?first (?:time|fill|voyage|day)\b/i.test(s)) add("first", /first voyage/i.test(s) ? "ITS FIRST VOYAGE" : /first day/i.test(s) ? "ON DAY ONE" : "FAILED FIRST TIME", s);
      continue;
    }
    // 23 Dec 2026 (sixteen subjects run end to end): ten of them had fewer than three lines. Facts only one event has:
    // how long before it somebody wrote the warning, the wind that was enough, how young or old the thing was, how few there were, how big it is.
    const sure = !HEDGE.test(s) && !/\b(if|imagine|suppose|would|could|average|most|every)\b/i.test(s);
    // 31 Dec 2026 (the plain early scripts, 4 of 10 with three lines): facts that plain narration says in its own way.
    // The same day it failed, the man who built it had inspected it (St. Francis).
    const STRUCT = "(?:it|the (?:dam|bridge|building|tower|walkway|walkways|structure|span|levee|spillway|rig|ship|tank))";
    const sameDay = new RegExp(`\\b(?:that|the) same (?:day|morning|afternoon)\\b[^.!?]{0,60}\\b(?:inspected|checked|examined) ${STRUCT}\\b|\\b(?:inspected|checked|examined) ${STRUCT} (?:that|the) same (?:day|morning|afternoon)\\b`, "i");
    if (sameDay.test(s) && sure && !DENY.test(s) && !/\bit was (?:made|built|poured|welded)\b/i.test(s) && [-5, -4, -3, -2, -1, 0, 1, 2, 3].some((k) => GONE.test(sentences[i + k] ?? "") || /\b(?:gave way|failed)\b/i.test(sentences[i + k] ?? ""))) add("checked", "INSPECTED THAT DAY", s);
    // How close the water came: "the water was 3 inches below the spillway crest".
    const brim = new RegExp(`\\b(${NUM}|\\d+) (inches|feet) (?:below|from|short of) the (?:spillway(?: crest)?|crest|top|rim|brim)\\b`, "i").exec(s);
    if (brim && sure && !DENY.test(s) && /\b(?:water|lake|reservoir|level|river)\b/i.test(s) && (/inch/i.test(brim[2]) || Number(figure(brim[1])) <= 3)) add("left", `${figure(brim[1])} ${brim[2]} TO SPARE`, s);
    // A measured surprise: "groundwater was moving 1,000 times faster than expected".
    const times = /\b(\d[\d,]*) times (faster|higher|more|larger|greater|heavier|stronger) than (?:expected|planned|designed|predicted|allowed|normal)\b/i.exec(s);
    if (times && sure && !DENY.test(s) && Number(times[1].replace(/,/g, "")) >= 3) add("times", `${times[1]} TIMES ${times[2]}`, s);
    // Somebody said it would fail before it did.
    const said = new RegExp(`\\b(?:publicly |had |openly |once )?predicted (?:that )?${THING}\\b[^.!?]{0,30}?\\bwould (?:fail|collapse|fall|break|burst)\\b`, "i").exec(s);
    if (said && !DENY.test(s.slice(0, said.index)) && !/\b(?:if|imagine|suppose)\b/i.test(s) && !afterTheEvent(s, said.index, sentences[i - 1] ?? "")) add("predicted", "PREDICTED TO FAIL", s);
    // A warning or an official rating dated years before the event, by the year it names.
    const flag = FLAGGED.exec(s);
    const flagYears = flag ? claimYearsIn(s) : [];
    if (flag && year && flagYears.length && sure && !DENY.test(s.slice(0, flag.index)) && !EVACUATION.test(s) && !afterTheEvent(s, flag.index, sentences[i - 1] ?? "")) {
      const gap = year - Math.max(...flagYears);
      if (gap >= 2 && gap <= 60) add("ahead", `${/deficient|flagged/i.test(flag[0]) ? "FLAGGED" : "WARNED"} ${gap} YEARS BEFORE`, s);
    }
    // A sentence about another named work ("the Bonnet Carré Spillway" in the Old River film) is not about this one.
    const named = /\b([A-Z][\w'é-]+(?: [A-Z][\w'é-]+)?) (?:Spillway|Dam|Bridge|Levee|Lock|Tunnel|Canal|Structure)\b/.exec(s);
    const elsewhere = Boolean(o.topic && named && !named[1].split(" ").some((w) => String(o.topic).toLowerCase().includes(w.toLowerCase())));
    // 31 Dec 2026 (lane T): three real films had one line for three thumbnails, or a bare "15 MINUTES". What plain narration says of a fault:
    // the wrong verdict in its own words ("told ... that the building was in very good shape", three years before it fell),
    const fine = /\b(?:told|said|assured|declared|reported|insisted)\b[^.!?]{0,110}?\b(?:building|bridge|dam|tower|hotel|ship|rig|tunnel|plant|platform|structure|levee|it) (?:was|is) in ((?:very )?(?:good|excellent|great|fine|perfect) (?:shape|condition))\b/i.exec(s);
    if (fine && !DENY.test(s) && !/\?$/.test(s) && !elsewhere && !afterTheEvent(s, fine.index, sentences[i - 1] ?? "")) add("fine", `"${fine[1]}"`, s);
    const praised = /\b(?:said|called|declared|told|judged)\b[^.!?]{0,90}?\bthe (driest|safest|strongest|soundest) (dam|bridge|building|ship|rig|tower|tunnel|levee)\b/i.exec(s);
    if (praised && !DENY.test(s) && !elsewhere && !/\?$|\b(?:not|if)\b/i.test(s) && GONE.test(text) && !afterTheEvent(s, praised.index, sentences[i - 1] ?? "")) add("fine", `"THE ${praised[1]} ${praised[2]}"`, s);
    // the word a letter of warning used ("a perpetual menace"),
    const menace = /["\u201c]?\ba ((?:perpetual|constant|public|standing) (?:menace|danger|threat|hazard))\b/i.exec(s);
    if (menace && !DENY.test(s.slice(0, menace.index)) && !elsewhere && (/\b(?:warn\w*|wrote|said|protested|called|letter|report\w*)\b/i.test(s))) add("menace", `"${menace[1]}"`, s);
    // water coming through before it broke,
    const wet = new RegExp(`\\bthe leaks? (?:grew|got worse|kept growing|widened)\\b|\\bcracks? in the (?:concrete|dam|wall|core)\\b[^.!?]{0,30}\\band leaks\\b`, "i").exec(s);
    if (wet && sure && !DENY.test(s) && !elsewhere && !afterTheEvent(s, wet.index, sentences[i - 1] ?? "")) { if (/^the/i.test(wet[0])) { if (out.get("leaking")?.words !== "CRACKED AND LEAKING") add("leaking", "THE LEAKS GREW", s); } else { out.delete("leaking"); add("leaking", "CRACKED AND LEAKING", s); } }
    // nobody outside looked at the plans,
    if (/\b(?:exempt from|without|no|never had) (?:any )?(?:outside|independent) (?:review|check|inspection)\b/i.test(s) && !/\b(?:if|would|could|today|now)\b/i.test(s) && GONE.test(text)) add("unreviewed", "NO OUTSIDE REVIEW", s);
    // and harm that could not be seen.
    if (/\b(?:nobody|no one) (?:could|can) see (?:this|it|that|the (?:damage|crack|cracks|leak|rust|flaw))\b/i.test(s) && !/\b(?:if|would)\b/i.test(s) && TROUBLE.test(`${sentences[i - 2] ?? ""} ${sentences[i - 1] ?? ""} ${sentences[i + 1] ?? ""}`)) add("unseen", "NOBODY COULD SEE IT", s);
    // The first signs, years before: "In November 1981, the booster showed the first in-flight O-ring erosion."
    const signYears = /\bthe first (?:[\w-]+ ){0,3}?(?:sign|signs|erosion|cracks?|leaks?|damage|soot)\b/i.test(s) ? claimYearsIn(s) : [];
    if (signYears.length && year && sure && !DENY.test(s) && !elsewhere && year - Math.min(...signYears) >= 2 && year - Math.min(...signYears) <= 60 && !afterTheEvent(s, 0, sentences[i - 1] ?? "")) add("signs", `WARNING SIGNS SINCE ${Math.min(...signYears)}`, s);
    // Launched or filled into a record cold that the film says did the damage.
    if (/\brecord[- ]low (?:temperatures?|cold)\b/i.test(s) && /\b(?:stiffen\w*|froze|frozen|brittle|crack\w*|fail\w*|seal\w*)\b/i.test(s) && !DENY.test(s) && !/\b(?:if|would|could)\b/i.test(s)) add("cold", "RECORD-LOW COLD", s);
    // How much of it went: "It reached under 7 of the dam's 11 gates", "4 of the 8 cables snapped".
    const parts = /\b(\d+) of (?:the |its |the \w+'s )?(\d+) (gates|piers|columns|bays|spans|cables|bolts|rods|pumps|generators|lifeboats|anchors|welds|joints|plates)\b/i.exec(s);
    if (parts && sure && !DENY.test(s) && !elsewhere && Number(parts[1]) < Number(parts[2]) && /\b(?:reached under|undermined|failed|broke|fractured|cracked|snapped|collapsed|were lost|were gone|washed out|gave way|were damaged|were destroyed)\b/i.test(s)) add("parts", `${parts[1]} OF ${parts[2]} ${parts[3]}`, s);
    // The first time in decades: "For the first time since 1968, water flowed over the emergency spillway."
    const since = new RegExp(`\\bfor the first time (?:since (?:\\w+ )?(1[89]\\d\\d|20\\d\\d|[12],\\d{3})|in (\\d+|${NUM}) years)\\b`, "i").exec(s);
    if (since && sure && !DENY.test(s) && !elsewhere && !LATER.test(s) && !AFTER_EVENT.test(s)) {
      const gap = since[1] && year ? year - Number(since[1].replace(",", "")) : Number(figure(since[2] ?? "0"));
      if (gap >= 5 && gap <= 200) add("since", `FIRST IN ${gap} YEARS`, s);
    }
    // How short it stood: "Galloping Gertie lasted about four months."
    const lasted = new RegExp(`\\b(?:${THING}|(?:[A-Z][\\w'-]+ ){1,3})lasted(?: only| just| about| barely| less than)? (${NUM}) (days|weeks|months)\\b`).exec(s) ?? new RegExp(`\\b(?:${THING}) lasted(?: only| just| about| barely| less than)? (${NUM}) (days|weeks|months)\\b`, "i").exec(s);
    if (lasted && sure && !DENY.test(s) && GONE.test(text)) add("age", `LASTED ${figure(lasted[1])} ${lasted[2]}`, s);
    // The fill was hurried: "The filling rate was doubled again."
    if (/\b(?:filling|fill) rate was (?:doubled|tripled)\b|\b(?:doubled|tripled) the (?:filling |fill )?rate\b/i.test(s) && sure && !DENY.test(s)) add("rushed", /tripl/i.test(s) ? "FILL RATE TRIPLED" : "FILL RATE DOUBLED", s);
    // A first filling that ended in failure, told over a few sentences (Teton).
    if (/\b(?:filling|being filled|holding water|filled) for the (?:very )?first time\b/i.test(s) && !DENY.test(s) && [-3, -2, -1, 1, 2, 3].some((k) => /\b(?:fail\w*|collaps\w*|breach\w*|gave way|washing out|washed out)\b/i.test(sentences[i + k] ?? "") || GONE.test(sentences[i + k] ?? ""))) add("fill", "FAILED FIRST FILLING", s);
    // A tiny flaw by its own size: "a crack in it that was only one tenth of an inch deep".
    const frac = /\b(crack|flaw|gap)\b[^.!?]{0,30}?\b(?:only |about |just |barely )*(?:one|a) (tenth|quarter|eighth|sixteenth|half) of an inch\b/i.exec(s);
    if (frac && !HEDGE.test(s) && !/\b(?:if|imagine|suppose|not|would|could)\b/i.test(s)) add("hidden", `${frac[2]}-INCH ${frac[1]}`, s);
    // "Earlier bridges used 4 or more eyebars per link. The Silver Bridge used only 2."
    const onlyEnd = new RegExp(`\\bonly (${NUM}|\\d+)\\.$`, "i").exec(s);
    const whatOf = onlyEnd && new RegExp(`\\b(?:${NUM}|\\d+)(?: or more)? ([a-z]{4,11}s)\\b`, "i").exec(sentences[i - 1] ?? "");
    if (onlyEnd && whatOf && sure && !DENY.test(s) && !PERSONS.test(whatOf[1]) && figure(onlyEnd[1]) !== "1") add("only", `ONLY ${figure(onlyEnd[1])} ${whatOf[1]}`, s);
    // What the fall took with it, when it is not people: "111 vehicles went down with it."
    const swept = /\b(\d[\d,]*) (cars|vehicles|trucks|homes|houses|buildings|bridges) (went down|fell|plunged|were swept away|were crushed|were destroyed)\b/i.exec(s);
    if (swept && sure && !DENY.test(s) && Number(swept[1].replace(/,/g, "")) >= 5) add("swept", `${swept[1]} ${swept[2]} ${/^were /i.test(swept[3]) ? swept[3].replace(/^were /i, "") : swept[3]}`, s);
    // How many had to flee: "188,000 people had left", "180,000 people were told to leave".
    const fled = /\b(\d[\d,]*) (?:people|residents) (?:were (?:told|ordered) to (?:leave|evacuate|flee)|were evacuated|had (?:left|fled|been evacuated)|fled|evacuated)\b/i.exec(s);
    if (fled && !/\b(?:nearly|almost|up to|as many as)\b/i.test(s.slice(0, fled.index + 3)) && !DENY.test(s) && Number(fled[1].replace(/,/g, "")) >= 1000) add("fled", `${short(fled[1])} EVACUATED`, s);
    // Years of inspections that never found it.
    if (/\b(?:inspections?|inspectors?)\b[^.!?]{0,24}\bnever (?:caught|found|spotted|detected|noticed|saw)\b/i.test(s) && !/\b(?:if|would|could)\b/i.test(s)) add("missed", "INSPECTIONS MISSED IT", s);
    const ahead = new RegExp(`\\b(?:warn(?:ed|ing)|in writing|told|reported)\\b[^.!?]{0,60}?\\b(${NUM}) (years|months|weeks|days|hours) (?:before|earlier)\\b(?! (?:the )?(?:warning|report))`, "i").exec(s);
    if (ahead && sure && !DENY.test(s) && !EVACUATION.test(s) && figure(ahead[1]) !== "1" && (BEFORE_EVENT.test(s) || /before it (?:did|fell|failed|collapsed|happened|broke)\b/i.test(s))) add("ahead", `WARNED ${figure(ahead[1])} ${ahead[2]} BEFORE`, s);
    // The other order: "More than 8 years before the Johnstown Flood, a steel company warned the owners of a dam, in writing".
    const early = new RegExp(`^(?:More than |Over |About |Nearly |At least )?(${NUM}) (years|months|weeks|days) before (?:the |that |its )?(?:[\\w'-]+ ){0,3}?${EVENT}\\b,? [^.!?]{0,60}?\\bwarned\\b`, "i").exec(s);
    if (early && !/^(?:nearly)/i.test(s) && !DENY.test(s) && !EVACUATION.test(s) && figure(early[1]) !== "1") add("ahead", `WARNED ${figure(early[1])} ${early[2]} BEFORE`, s);
    const wind = new RegExp(`\\b(?:winds?|gusts?)\\b[^.!?]{0,60}?\\b(${NUM}) (?:miles (?:an|per) hour|mph)\\b`, "i").exec(s);
    if (wind && sure && (GONE.test(s) || /\b(?:is|was) blowing\b|\bbegan (?:shaking|rocking|twisting|to (?:shake|rock|twist))\b/i.test(s))) add("force", `${figure(wind[1])} MPH WIND`, s);
    const age = new RegExp(`\\b${THING} (?:was|is|had been)(?: only| just| barely| about| less than)? (${NUM}) (days|weeks|months|years) old\\b`, "i").exec(s);
    if (age && sure && !DENY.test(s) && figure(age[1]) !== "1") add("age", `${figure(age[1])} ${age[2]} OLD`, s);
    if (new RegExp(`\\b${THING} was (?:only |just |barely |hardly |not even |less than )a year old\\b`, "i").test(s) && !/\b(?:if|imagine|suppose|would)\b/i.test(s)) add("age", "ONE YEAR OLD", s);
    const stood = new RegExp(`\\b${THING} had (?:been standing|stood) for(?: about| nearly| almost)? (${NUM}) years\\b`, "i").exec(s);
    if (stood && sure && !DENY.test(s)) add("age", `STOOD ${figure(stood[1])} YEARS`, s);
    const few = new RegExp(`\\bonly (${NUM}) ([a-z]{4,11}s)\\b`, "i").exec(s);
    if (few && sure && !DENY.test(s) && figure(few[1]) !== "1" && !PERSONS.test(few[2]) && !/^(?:years|months|weeks|days|hours|minutes|seconds|miles|inches|metres|meters|times|percent|yards|things|lanes)$/i.test(few[2])) add("only", `ONLY ${figure(few[1])} ${few[2]}`, s);
    // 24 Dec 2026: the Deepwater film had two lines for three pictures while it said "The rig burned for two days".
    const burned = new RegExp(`\\b(?:rig|ship|platform|building|tower|tunnel|plant|refinery|bridge|fires?|it|she)\\b(?:, [\\w ]{3,40},)? (?:had )?burned for(?: about| nearly| almost| more than| over)? (${NUM}) (hours|days|weeks|months|years)\\b`, "i").exec(s);
    if (burned && sure && !DENY.test(s) && figure(burned[1]) !== "1") add("burned", `BURNED ${figure(burned[1])} ${burned[2]}`, s);
    const apart = new RegExp(`\\b(${NUM}) (inches|feet) apart\\b`, "i").exec(s);
    if (apart && sure && /\bmet\b/i.test(`${sentences[i - 1] ?? ""} ${s}`)) add("left", `${figure(apart[1])} ${apart[2]} APART`, s);
    const big = new RegExp(`\\b${THING} (?:is|was|stands|stood|rises|rose|runs|ran|cuts)(?: about| nearly| almost| more than)? (\\d[\\d,]*) (feet|miles|stories|metres|meters) ?(high|tall|deep|long|wide)?\\b`, "i").exec(s);
    if (big && sure && !DENY.test(s) && (big[3] || /miles|stories/i.test(big[2])) && Number(big[1].replace(/,/g, "")) >= (/miles/i.test(big[2]) ? 10 : /stories/i.test(big[2]) ? 20 : 300)) add("size", `${big[1]} ${big[2]} ${big[3] ?? (/stories/i.test(big[2]) ? "HIGH" : "LONG")}`, s);
    const under = /\b(\d[\d,]*) (?:of those )?miles (?:are |is |run |ran |lie )?(?:deep )?under the (sea|ocean|mountain|river|city|alps)\b/i.exec(s);
    if (under && sure) add("size", `${under[1]} MILES UNDER ${under[2]}`, s);
    // 25 Dec 2026 (YouTube's own adviser, checked against our 2,570 films: a fault beats a death count): the fault itself in 2-4 words.
    const missed = new RegExp(`\\bfor (${NUM}) years,? (?:nobody|no one)(?: ever| had)? (?:did|checked|noticed|asked|looked|saw|knew|caught)\\b|\\b(?:nobody|no one) (?:checked|noticed|asked|looked|caught it|saw it)[^.!?]{0,20} for (${NUM}) years\\b`, "i").exec(s);
    if (missed && sure) add("missed", `MISSED FOR ${figure(missed[1] ?? missed[2])} YEARS`, s);
    const slighted = new RegExp(`\\bignored for(?: about| nearly| almost| more than| over)? (${NUM}) years\\b`, "i").exec(s);
    if (slighted && sure && !DENY.test(s)) add("missed", `IGNORED ${figure(slighted[1])} YEARS`, s);
    const badly = /\b(?:was|were|been|had) (?:both |all |also )?(?:been )?(wired|built|installed|welded|bolted|assembled|connected) (?:the )?wrong(?:ly| way)?\b/i.exec(s);
    if (badly && sure && !DENY.test(s)) add("wrong", `${badly[1]} WRONG`, s);
    if (/\bit was a (?:serious |simple |basic )?design (?:error|mistake|flaw)\b/i.test(s) && !DENY.test(s)) add("wrong", "A DESIGN MISTAKE", s);
    const thin = /\b(?:plates?|walls?|bolts?|rods?|cables?|columns?|beams?|slabs?|steel|concrete|welds?|core|deck) (?:that |which )?(?:was|were) (?:far |much |simply )?too (thin|weak|heavy|small|short|brittle)\b/i.exec(s);
    if (thin && sure && !DENY.test(s) && !/\b(?:another|different|other (?:bridge|dam|building|plant))\b/i.test(`${sentences[i - 1] ?? ""} ${s}`)) add("thin", `TOO ${thin[1]}`, s);
    // "it was too weak for what it was supposed to carry": the sentence itself says what "it" had to do.
    const weak = /\bit was too (weak|thin|heavy|small) for (?:what|the (?:load|weight|water|pressure|people))\b/i.exec(s);
    if (weak && !DENY.test(s) && !elsewhere && !/\b(?:if|imagine|suppose)\b/i.test(s)) add("thin", `TOO ${weak[1]}`, s);
    if (/\b(?:called|was|made|found) a (?:major|serious|fatal|grave) (?:error|mistake|flaw)\b[^.!?]{0,20}\bin (?:the |its )?(?:construction|design)\b/i.test(s) && !DENY.test(s)) add("wrong", `A ${/** @type {RegExpExecArray} */ (/\ba (major|serious|fatal|grave) (error|mistake|flaw)/i.exec(s)).slice(1).join(" ")}`, s);
    const speck = /\b(crack|hole|gap|flaw|leak) (?:that was |only )?smaller than (?:a |an )?(?:grain of )?([a-z]{3,8})\b/i.exec(s);
    if (speck && !HEDGE.test(s) && !/\b(?:if|imagine|suppose|not|would|could)\b/i.test(s.slice(0, speck.index)) && !/^(?:the|this|that|those|any|one|expected|usual|normal)$/i.test(speck[2])) add("hidden", `${speck[2]}-SIZED ${speck[1]}`, s);
    const hid = /\bhidden (crack|flaw|mistake|fault|defect|weakness)s?\b/i.exec(s) ?? /\b(crack|flaw|mistake|fault|defect) (?:was |had been |stayed |lay )?hidden\b/i.exec(s);
    if (hid && !DENY.test(s) && !/\b(if|imagine|suppose)\b/i.test(s)) add("hidden", `HIDDEN ${hid[1]}`, s);
    if (/\b(?:(?:had|there was|got|came with|with) (?:almost )?no warning(?: at all)?|(?:fell|collapsed|broke|failed|gave way|exploded) without (?:any )?warning)\b/i.test(s) && !/\b(?:if|almost no|imagine|nearly)\b/i.test(s)) add("sudden", "NO WARNING", s);
    // 31 Dec 2026: the Key Bridge film (run 52627899324) said twice that the ship lost power and got no line at all, so its thumbnails
    // fell back to "IT FELL". The power going out (a ship adrift, a plant without cooling) is a fact of this event, not of any disaster.
    const outages = new RegExp(`\\b(?:suffered|had|experienced|lost power) (${NUM}) (?:separate |electrical |total )?(?:power (?:outages|failures|losses)|blackouts|times)\\b`, "i").exec(s);
    const powerless = /\b(?:(?:ship|vessel|freighter|tanker|plant|reactor|rig|platform|it|she|they|crew|station)\b[^.!?]{0,40}?\blost (?:all |its |her |their )?(?:electrical |main )?power\b|\b(?:ship|vessel|freighter|tanker|plant|reactor|rig|platform|station) (?:blacked out|went dark)\b|\b(?:ship|vessel|freighter|tanker|plant|reactor)\b[^.!?]{0,40}?\b(?:suffered|had) (?:a |another |two |2 )?(?:total |complete )?(?:power (?:outage|failure|loss)|blackout)s?\b)/i.exec(s);
    if (outages && sure && !DENY.test(s) && ["2", "3", "4"].includes(figure(outages[1]))) {
      // Twice beats once: "the ship lost power" said first must not hide "the ship suffered 2 power outages".
      if (out.get("power")?.words === "LOST POWER") out.delete("power");
      add("power", figure(outages[1]) === "2" ? "LOST POWER TWICE" : `LOST POWER ${figure(outages[1])} TIMES`, s);
    } else if (powerless && sure && !DENY.test(s.slice(0, powerless.index + powerless[0].length))) add("power", "LOST POWER", s);
    let m = /\b(they|engineers?|officials|managers?|inspectors?|executives|the company|the owners?|the builders?|the designers?|geologists)\s+(?:already |had |all )?(?:knew|had known)\b/i.exec(s);
    if (m && (!/^they$/i.test(m[1]) || WHO.test(sentences[i - 1] ?? "")) && !DENY.test(s.slice(0, m.index + m[0].length)) && !/\b(that|who|which|ideas?|methods?|what)\s+(?:the\s+)?$/i.test(s.slice(0, m.index)) && (TROUBLE.test(s) || (/\b(it|this)\b/i.test(s.slice(m.index)) && TROUBLE.test(sentences[i - 1] ?? ""))) && !afterTheEvent(s, m.index, "", false)) add("knew", "THEY KNEW", s);
    m = /\b(?:warnings? (?:was|were) ignored|ignored (?:the |every |all |those |these )?warnings?)\b/i.exec(s);
    if (m && !DENY.test(s) && !/\bno warnings?\b/i.test(s) && !afterTheEvent(s, m.index + m[0].length, "", false)) add("warned", "THEY IGNORED IT", s);
    m = /\b(?:had )?warned (?:that|them|(?:the|their|its) (?:company|owners?|managers?|bosses|city|agency|bureau|builders?|engineers?|superiors|clients?))\b/i.exec(s);
    if (m && !DENY.test(s.slice(0, m.index)) && !EVACUATION.test(s) && TROUBLE.test(s.slice(m.index + 6)) && !afterTheEvent(s, m.index, sentences[i - 1] ?? "")) add("warned", "THEY WERE WARNED", s);
    m = /\b(opened|launched|built|filled|sailed|carried on|kept going|went ahead|signed|approved)\b[^.!?]{0,24}\banyway\b/i.exec(s);
    if (m && !DENY.test(s) && /\b(opened|launched|built|approved|signed)\b/i.test(m[1])) add("anyway", `THEY ${m[1]} IT ANYWAY`, s);
    // "The wall that had stood for two years broke because, for the first time, a full reservoir ..." (St. Francis) is no first-time failure.
    if (/\bfail(?:ed|s)\b|\bcollapsed\b|\bbroke\b|\bsank\b/i.test(s) && /\b(?:the )?(?:very )?first (?:time|fill|voyage|day|launch)\b/i.test(s.replace(/\bfor the (?:very )?first time\b/gi, "")) && !/\bstood for\b/i.test(s) && !DENY.test(s)) add("first", /\bfirst voyage\b/i.test(s) ? "ITS FIRST VOYAGE" : /\bfirst day\b/i.test(s) ? "ON DAY ONE" : "FAILED FIRST TIME", s);
    m = /\b(?:nobody|no one|no inspector|no engineer)\s+(?:ever |had )?(checked|noticed|asked|stopped (?:it|them)|listened|tested it|told them|looked)\b/i.exec(s);
    if (m) add("nobody", `NOBODY ${m[1]}`, s);
    m = /\b(?:was|were|had) never (?:been )?(checked|tested|inspected|finished|approved|calculated|repaired|fixed)\b/i.exec(s);
    if (m) add("never", `NEVER ${m[1]}`, s);
    m = new RegExp(`\\b(?:in|within)\\s+(?:just |only |about |under |less than |barely )?(${NUM})\\s+(seconds|minutes|hours|days)\\b`, "i").exec(s);
    const took = new RegExp(`^(?:And )?(?:It|All of it|The (?:whole )?(?:collapse|fall)) (?:took|was over in|lasted)(?: just| only| about| less than| under)? (${NUM}) (seconds|minutes)\\.$`, "i").exec(s);
    if (took && sure && [1, 2, 3].some((k) => GONE.test(sentences[i - k] ?? "") && !/\?$/.test(sentences[i - k]))) add("gone", `GONE IN ${figure(took[1])} ${took[2]}`, s);
    if (m && GONE.test(s) && !DENY.test(s) && !/\b(rain\w*|snow\w*)\b/i.test(s) && /\b(it|dam|bridge|building|tower|rig|structure|town|city|platform|roof|deck|walkway|tunnel|levee|span)\b/i.test(s) && !/\b(later|after|before)\b/i.test(s.slice(m.index, m.index + m[0].length + 8))) add("gone", `GONE IN ${m[1]} ${m[2]}`, s);
    else if (/\bin (?:a single|one) (morning|night|day|hour|minute|second)\b/i.test(s) && GONE.test(s)) add("gone", `GONE IN ONE ${/** @type {RegExpExecArray} */ (/\bin (?:a single|one) (\w+)/i.exec(s))[1]}`, s);
  }
  // "If the water finds a tiny gap" explains how dams work; it is not what this film says went wrong.
  const caused = sentences.find((s) => !/\?$|\b(if|imagine|suppose|picture|think of|even|could|would|any)\b/i.test(s) && smallCause(s));
  if (caused) add("cause", smallCause(caused), caused);
  const numbers = keyNumbers(text);
  // "More than two thousand two hundred" early and "2,209 people were counted dead" later: wear the counted figure.
  const toll = numbers.find((n) => n.kind === "toll");
  const counted = toll && numbers.find((n) => n.kind === "toll" && /[1-9]$/.test(n.value) && Math.abs(Number(n.value.replace(/,/g, "")) / Number(toll.value.replace(/,/g, "")) - 1) < 0.02);
  // A share that only "one account says" is no fact for a thumbnail (Old River v5, 31 Dec 2026).
  const hearsay = (/** @type {number} */ at) => /\b(?:one|some|an?|another) (?:account|estimate|report|source|witness)s? (?:says?|suggests?|claims?)\b|\b(?:reportedly|allegedly)\b/i.test(text.slice(Math.max(0, text.lastIndexOf(".", at) + 1), at));
  // "ONLY 60%" of what? The sentence says it: strength ("carried only about 60 percent of the ultimate capacity").
  const ofWhat = (/** @type {{ words: string, at: number }} */ n) => (/^ONLY \d+%$/.test(n.words) && /^\D{0,3}\d*\D{0,12}(?:percent|%) of (?:the |its |their )?(?:[\w-]+ ){0,2}(?:capacity|strength|load)\b/i.test(text.slice(n.at, n.at + 90)) ? `${n.words} STRENGTH` : n.words);
  for (const n of counted ? [counted, ...numbers] : numbers) if ((n.kind === "toll" || n.kind === "share") && !(n.kind === "share" && hearsay(n.at))) add(n.kind, ofWhat(n), text.slice(Math.max(0, n.at - 60), n.at + 80).trim());
  // One town had no warning; the builders had one. The two lines side by side would call each other a lie.
  if (["knew", "warned", "ahead"].some((d) => out.has(d))) out.delete("sudden");
  // "MISSED FOR 40 YEARS" and "NOBODY CHECKED" from one sentence are one idea.
  if (out.has("missed") && out.get("nobody")?.proof === out.get("missed")?.proof) out.delete("nobody");
  // "FAILED FIRST FILLING" and "FAILED FIRST TIME" are one claim.
  if (out.has("fill")) out.delete("first");
  return CLAIM_ORDER.map((d) => out.get(d)).filter((c) => c !== undefined);
}
