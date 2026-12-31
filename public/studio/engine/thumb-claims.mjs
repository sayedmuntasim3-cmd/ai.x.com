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
const THING = "(?:(?:the|this|its) (?:[\\w-]+ ){0,2}(?:bridge|dam|building|tower|tunnel|canal|ship|rig|platform|plant|tank|levee|stadium|structure|locks?|wall|arch)|it|she)";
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
 * @typedef {{ words: string, device: "knew" | "warned" | "first" | "anyway" | "nobody" | "never" | "cause" | "gone" | "toll" | "share" | "left" | "safe" | "test" | "fill" | "odd" | "amount" | "ahead" | "force" | "age" | "only" | "burned" | "size" | "missed" | "thin" | "wrong" | "hidden" | "sudden" | "power", proof: string }} Claim
 */

/** The devices in the order the niche's strongest thumbnails use them (from the by-eye look at 96 thumbnails, THUMBNAIL-STYLE.md
 * section 10: a fact only this event has beats a line any disaster could wear; not a measured ranking). */
export const CLAIM_ORDER = Object.freeze(["left", "safe", "test", "fill", "odd", "amount", "ahead", "force", "missed", "wrong", "power", "thin", "hidden", "sudden", "age", "only", "burned", "knew", "warned", "anyway", "first", "gone", "cause", "nobody", "never", "share", "toll", "size"]);

/**
 * The claims a narration really makes, strongest device first, one per device. Pure.
 * @param {string} narration
 * @returns {Claim[]}
 */
export function thumbClaims(narration) {
  const text = joinSplitNumbers(inDigits(narration)).replace(/\s+/g, " ");
  const sentences = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  /** @type {Map<string, Claim>} */
  const out = new Map();
  const add = (/** @type {Claim["device"]} */ device, /** @type {string} */ words, /** @type {string} */ proof) => { if (words && !out.has(device)) out.set(device, { device, words: words.toUpperCase().replace(/\s+/g, " ").trim(), proof: proof.slice(0, 240) }); };
  for (const [i, s] of sentences.entries()) {
    // 23 Dec 2026: the four lines with the most at stake. A distance to disaster, a verdict that was wrong, a first filling that failed.
    const near = /(\d[\d,]*)\s+(feet|inches|metres|meters|seconds|minutes|hours)\s+(?:left|to spare|from (?:failure|disaster|collapse))\b/i.exec(s);
    if (near && !/\?$|\b(if|imagine|suppose|would|could)\b/i.test(s)) add("left", `${near[1]} ${near[2]} LEFT`, s);
    if (/\bdeclared\b[^.!?]{0,24}\bsafe\b/i.test(s) && !/\?$|\b(not|never|no one|nobody)\b/i.test(s)) add("safe", "DECLARED SAFE", s);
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
    const ahead = new RegExp(`\\b(?:warn(?:ed|ing)|in writing|told|reported)\\b[^.!?]{0,60}?\\b(${NUM}) (years|months|weeks|days|hours) (?:before|earlier)\\b(?! (?:the )?(?:warning|report))`, "i").exec(s);
    if (ahead && sure && !DENY.test(s) && !EVACUATION.test(s) && figure(ahead[1]) !== "1" && (BEFORE_EVENT.test(s) || /before it (?:did|fell|failed|collapsed|happened|broke)\b/i.test(s))) add("ahead", `WARNED ${figure(ahead[1])} ${ahead[2]} BEFORE`, s);
    const wind = new RegExp(`\\b(?:wind|gusts?)\\b[^.!?]{0,60}?\\b(${NUM}) (?:miles (?:an|per) hour|mph)\\b`, "i").exec(s);
    if (wind && sure && (GONE.test(s) || /\b(?:is|was) blowing\b/i.test(s))) add("force", `${figure(wind[1])} MPH WIND`, s);
    const age = new RegExp(`\\b${THING} (?:was|is|had been)(?: only| just| barely| about| less than)? (${NUM}) (days|weeks|months|years) old\\b`, "i").exec(s);
    if (age && sure && !DENY.test(s) && figure(age[1]) !== "1") add("age", `${figure(age[1])} ${age[2]} OLD`, s);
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
    const speck = /\b(crack|hole|gap|flaw|leak) (?:that was |only )?smaller than (?:a |an )?(?:grain of )?([a-z]{3,8})\b/i.exec(s);
    if (speck && !HEDGE.test(s) && !/\b(?:if|imagine|suppose|not|would|could)\b/i.test(s.slice(0, speck.index)) && !/^(?:the|this|that|those|any|one|expected|usual|normal)$/i.test(speck[2])) add("hidden", `${speck[2]}-SIZED ${speck[1]}`, s);
    const hid = /\bhidden (crack|flaw|mistake|fault|defect|weakness)s?\b/i.exec(s) ?? /\b(crack|flaw|mistake|fault|defect) (?:was |had been |stayed |lay )?hidden\b/i.exec(s);
    if (hid && !DENY.test(s) && !/\b(if|imagine|suppose)\b/i.test(s)) add("hidden", `HIDDEN ${hid[1]}`, s);
    if (/\b(?:(?:had|there was|got|came with|with) (?:almost )?no warning(?: at all)?|(?:fell|collapsed|broke|failed|gave way|exploded) without (?:any )?warning)\b/i.test(s) && !/\b(?:if|almost no|imagine|nearly)\b/i.test(s)) add("sudden", "NO WARNING", s);
    // 31 Dec 2026: the Key Bridge film (run 52627899324) said twice that the ship lost power and got no line at all, so its thumbnails
    // fell back to "IT FELL". The power going out (a ship adrift, a plant without cooling) is a fact of this event, not of any disaster.
    const outages = new RegExp(`\\b(?:suffered|had|experienced|lost power) (${NUM}) (?:separate |electrical |total )?(?:power (?:outages|failures|losses)|blackouts|times)\\b`, "i").exec(s);
    const powerless = /\b(?:(?:ship|vessel|freighter|tanker|plant|reactor|rig|platform|it|she|they|crew|station)\b[^.!?]{0,40}?\blost (?:all |its |her |their )?(?:electrical |main )?power\b|\b(?:ship|vessel|freighter|tanker|plant|reactor|rig|platform|station) (?:blacked out|went dark)\b|\b(?:ship|vessel|freighter|tanker|plant|reactor)\b[^.!?]{0,40}?\b(?:suffered|had) (?:a |another |two |2 )?(?:total |complete )?(?:power (?:outage|failure|loss)|blackout)s?\b)/i.exec(s);
    if (outages && sure && !DENY.test(s) && ["2", "3", "4"].includes(figure(outages[1]))) add("power", figure(outages[1]) === "2" ? "LOST POWER TWICE" : `LOST POWER ${figure(outages[1])} TIMES`, s);
    else if (powerless && sure && !DENY.test(s.slice(0, powerless.index + powerless[0].length))) add("power", "LOST POWER", s);
    let m = /\b(they|engineers?|officials|managers?|inspectors?|executives|the company|the owners?|the builders?|the designers?|geologists)\s+(?:already |had |all )?(?:knew|had known)\b/i.exec(s);
    if (m && (!/^they$/i.test(m[1]) || WHO.test(sentences[i - 1] ?? "")) && !DENY.test(s.slice(0, m.index + m[0].length)) && !/\b(that|who|which|ideas?|methods?|what)\s+(?:the\s+)?$/i.test(s.slice(0, m.index)) && (TROUBLE.test(s) || (/\b(it|this)\b/i.test(s.slice(m.index)) && TROUBLE.test(sentences[i - 1] ?? ""))) && !afterTheEvent(s, m.index, "", false)) add("knew", "THEY KNEW", s);
    m = /\b(?:warnings? (?:was|were) ignored|ignored (?:the |every |all |those |these )?warnings?)\b/i.exec(s);
    if (m && !DENY.test(s) && !afterTheEvent(s, m.index + m[0].length, "", false)) add("warned", "THEY IGNORED IT", s);
    m = /\b(?:had )?warned (?:that|them|the (?:company|owners?|managers?|city|agency|bureau|builders?|engineers?))\b/i.exec(s);
    if (m && !DENY.test(s.slice(0, m.index)) && !EVACUATION.test(s) && TROUBLE.test(s.slice(m.index + 6)) && !afterTheEvent(s, m.index, sentences[i - 1] ?? "")) add("warned", "THEY WERE WARNED", s);
    m = /\b(opened|launched|built|filled|sailed|carried on|kept going|went ahead|signed|approved)\b[^.!?]{0,24}\banyway\b/i.exec(s);
    if (m && !DENY.test(s) && /\b(opened|launched|built)\b/i.test(m[1])) add("anyway", `THEY ${m[1]} IT ANYWAY`, s);
    // "The wall that had stood for two years broke because, for the first time, a full reservoir ..." (St. Francis) is no first-time failure.
    if (/\bfail(?:ed|s)\b|\bcollapsed\b|\bbroke\b|\bsank\b/i.test(s) && /\b(?:the )?(?:very )?first (?:time|fill|voyage|day|launch)\b/i.test(s.replace(/\bfor the (?:very )?first time\b/gi, "")) && !/\bstood for\b/i.test(s) && !DENY.test(s)) add("first", /\bfirst voyage\b/i.test(s) ? "ITS FIRST VOYAGE" : /\bfirst day\b/i.test(s) ? "ON DAY ONE" : "FAILED FIRST TIME", s);
    m = /\b(?:nobody|no one|no inspector|no engineer)\s+(?:ever |had )?(checked|noticed|asked|stopped (?:it|them)|listened|tested it|told them|looked)\b/i.exec(s);
    if (m) add("nobody", `NOBODY ${m[1]}`, s);
    m = /\b(?:was|were|had) never (?:been )?(checked|tested|inspected|finished|approved|calculated|repaired|fixed)\b/i.exec(s);
    if (m) add("never", `NEVER ${m[1]}`, s);
    m = new RegExp(`\\b(?:in|within)\\s+(?:just |only |about |under |less than |barely )?(${NUM})\\s+(seconds|minutes|hours|days)\\b`, "i").exec(s);
    const took = new RegExp(`^(?:And )?(?:It|All of it|The (?:whole )?(?:collapse|fall)) (?:took|was over in|lasted)(?: just| only| about| less than| under)? (${NUM}) (seconds|minutes)\\.$`, "i").exec(s);
    if (took && sure && [1, 2, 3].some((k) => GONE.test(sentences[i - k] ?? "") && !/\?$/.test(sentences[i - k]))) add("gone", `GONE IN ${figure(took[1])} ${took[2]}`, s);
    if (m && GONE.test(s) && !DENY.test(s) && !/\b(rain\w*|snow\w*)\b/i.test(s) && /\b(it|dam|bridge|building|tower|rig|structure|town|city|platform|roof|deck|walkway|tunnel|levee)\b/i.test(s) && !/\b(later|after|before)\b/i.test(s.slice(m.index, m.index + m[0].length + 8))) add("gone", `GONE IN ${m[1]} ${m[2]}`, s);
    else if (/\bin (?:a single|one) (morning|night|day|hour|minute|second)\b/i.test(s) && GONE.test(s)) add("gone", `GONE IN ONE ${/** @type {RegExpExecArray} */ (/\bin (?:a single|one) (\w+)/i.exec(s))[1]}`, s);
  }
  // "If the water finds a tiny gap" explains how dams work; it is not what this film says went wrong.
  const caused = sentences.find((s) => !/\?$|\b(if|imagine|suppose|picture|think of|even|could|would|any)\b/i.test(s) && smallCause(s));
  if (caused) add("cause", smallCause(caused), caused);
  const numbers = keyNumbers(text);
  // "More than two thousand two hundred" early and "2,209 people were counted dead" later: wear the counted figure.
  const toll = numbers.find((n) => n.kind === "toll");
  const counted = toll && numbers.find((n) => n.kind === "toll" && /[1-9]$/.test(n.value) && Math.abs(Number(n.value.replace(/,/g, "")) / Number(toll.value.replace(/,/g, "")) - 1) < 0.02);
  for (const n of counted ? [counted, ...numbers] : numbers) if (n.kind === "toll" || n.kind === "share") add(n.kind, n.words, text.slice(Math.max(0, n.at - 60), n.at + 80).trim());
  // One town had no warning; the builders had one. The two lines side by side would call each other a lie.
  if (["knew", "warned", "ahead"].some((d) => out.has(d))) out.delete("sudden");
  // "MISSED FOR 40 YEARS" and "NOBODY CHECKED" from one sentence are one idea.
  if (out.has("missed") && out.get("nobody")?.proof === out.get("missed")?.proof) out.delete("nobody");
  // "FAILED FIRST FILLING" and "FAILED FIRST TIME" are one claim.
  if (out.has("fill")) out.delete("first");
  return CLAIM_ORDER.map((d) => out.get(d)).filter((c) => c !== undefined);
}
