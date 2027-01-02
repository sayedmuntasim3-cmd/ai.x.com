// Drawings for a story nobody has prepared (docs/missions/any-story/PLAN.md). The specific scenes (render/explain-sequences.mjs) know one
// kind of structure each; these are chosen by what a sentence SAYS HAPPENS: water under or over something, ground cut or sliding, a crack,
// rust, a load, a hanging deck, columns, pressure, wind, a level, a size, amounts, a span of time. Code only, from the voice's own words.
// A wrong drawing is worse than none: a sentence that denies, supposes, asks or compares gets nothing.
import { withCutaways } from "./cutaway-clips.mjs";
import { namedDrawings } from "./named-drawings.mjs";
import { failureByItself } from "./failure-clips.mjs";
import { wordSentences } from "../engine/src/screen-beats.mjs";

export const GENERAL = Object.freeze({
  least: 3.6, most: 20, gap: 1, quiet: 5.5,
  /** A drawing stays while the next sentences are still about it: so long at most. */
  stay: 15,
  /** With a new figure or name at a sentence it goes on longer, through one sentence without one at most. */
  more: 32,
  /** Seconds between two number drawings, and between two of the same kind. */
  anyNumber: 14, sameNumber: 45,
  /** Share of the film all explanations together may take. */
  perFilm: 0.42,
});

/** The drawings of a bare number: a year, a time of day, a count, a span, a size, amounts. */
export const NUMBERS = /^g(?:Date|Clock|People|Time|Size|Bars)$/;

const ASIDE = /^(?:(?:and|but|now|so),? )?(?:picture|imagine|think of|consider|suppose)\b|\b(?:it is|it's|it was|is|was|just) (?:a bit )?like (?:a|an|the)\b|\blike (?:a|an) \w+ (?:on|in|of)\b|^(?:now,? )?(?:twist|take|bend|hold|put|try|fill) (?:a|an|the|your)\b|\bin your (?:kitchen|bathroom|home|house)\b|\b(?:paperclip|spaghetti|straw|bottle of soda|sponge|deck of cards)\b/i;
const UNSURE = /\?["”']?$|\b(?:if|imagine|suppose|whether|would|could|might|may|should|can|another|to happen|whenever|the story went|also wrong|attempt(?:ed|s)?|tried to|trying to plug|perhaps|theory|myth|rumou?r|legend|unless|worried|feared|fear|risk|threatened|someone|somebody|nobody|no one|not a|in this film|you will|let'?s)\b/i;
export const DENIED = /\b(?:not|never|no|without|neither|nor|cannot|stopped|ceased|prevented?|avoided)\b|n['’]t\b/i;

const WATER = String.raw`(?:water|flood(?:water)?s?|river|lake|rain(?:water)?|reservoir|sea|tide|current|waves?)`;
const GROUND = String.raw`(?:rock|soil|sand|earth|clay|hillside|hill|bank|ground|foundation|dirt|gravel|shale|slope|abutment|levee|riverbed|river bed|bed|channel|crater|hole|spillway)`;
const PART = String.raw`(?:eyebars?|bars?|beams?|girders?|pins?|plates?|welds?|joints?|rods?|columns?|slabs?|concrete|steel|deck|wall|ring|bolts?|nuts?|trusses?|truss|tank|pipe|shaft|casing|hull|tile|lining|chute)`;
const DECK = String.raw`(?:deck|walkways?|road(?:way)?|bridge|span|floor|platform)`;
const LOADED = String.raw`(?:deck|slab|beams?|floor|roof|walkways?|bridge|trusses?|truss|girders?|columns?|structure|span|platform|ceiling)`;

/** The first such word of the sentence, as a name on the drawing. */
const named = (/** @type {string} */ text, /** @type {string} */ group) => {
  const m = new RegExp(String.raw`\b${group}\b`, "i").exec(text);
  return m ? m[0].charAt(0).toUpperCase() + m[0].slice(1).toLowerCase() : "";
};

const ONES = { zero: 0, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, half: .5 };
const BIG = { hundred: 100, thousand: 1000, million: 1e6, billion: 1e9 };
const NUMBER = String.raw`(?:(?:\d[\d,.]*|${Object.keys(ONES).join("|")}|${Object.keys(BIG).join("|")})(?:[ -](?:and[ -])?)?)+`;
/** "one hundred and thirty thousand" → 130000. @param {string} s */
export function amount(s) {
  let total = 0, part = 0;
  for (const w of s.toLowerCase().replace(/,(?=\d)/g, "").split(/[ -]+/)) {
    if (/^\d/.test(w)) part += parseFloat(w);
    else if (w === "and") continue;
    else if (w === "a" || w === "an") part += part ? 0 : 1;
    else if (w in ONES) part += /** @type {any} */ (ONES)[w];
    else if (w === "hundred") part = (part || 1) * 100;
    else if (w in BIG) { total += (part || 1) * /** @type {any} */ (BIG)[w]; part = 0; }
  }
  return total + part;
}

const re = (/** @type {string} */ s) => new RegExp(s, "i");

/**
 * What one sentence shows, if anything: the first rule that holds. `neg`: the words themselves say "no", and that is the event.
 * @type {{ scene: string, a: string, re: RegExp, need?: RegExp, film?: RegExp, neg?: boolean, g?: (text: string, m: RegExpExecArray, whole: string) => any }[]}
 */
const RULES = [
  // Rust.
  { scene: "gRust", a: "swell", re: re(String.raw`\brust(?:ing)?\b[^.]{0,40}\b(?:more (?:room|space)|expands?|swells?|pushes)\b|\brust(?:ing)? [^.]{0,20}pushes? outward`), g: (t) => ({ thing: named(t, "(?:rebar|steel bars?|bolts?|steel)") }) },
  { scene: "gRust", a: "rust", re: re(String.raw`\b(?:steel|rebar|iron|metal|bars?|reinforc\w+)\b[^.]{0,40}\b(?:rusts?\b|rusted|corrod(?:es|ed|ing))|\b(?:rust|corrosion)\b[^.]{0,30}\b(?:steel|rebar|iron|metal|bars?|concrete)\b|\bmore water means more rust\b`), g: (t) => ({ thing: named(t, "(?:rebar|steel bars?|bolts?|steel)") }) },
  { scene: "gRust", a: "crack", re: re(String.raw`\bconcrete\b[^.]{0,20}\bcracks\b|\bcracks let in\b`), film: /\b(?:rust|corrosion)\w*\b/i },
  { scene: "gRust", a: "wet", re: re(String.raw`\b(?:water|salt)\b[^.]{0,24}\b(?:reach(?:es|ed)?|into|gets? in|got in|soak\w*)\b[^.]{0,30}\b(?:steel|rebar|concrete)\b`), film: /\b(?:rust|corrosion)\w*\b/i },
  // Water under, into, behind something.
  { scene: "gUnder", a: "lift", re: re(String.raw`\b(?:lift(?:s|ed|ing)?)\b[^.]{0,20}\b(?:slab|concrete|tile|deck|dam|block|lining|it)\b|\b(?:slab|tile|dam|lining)\b[^.]{0,20}\blifts\b`), need: re(String.raw`\b(?:pressure|water)\b`), g: (t) => ({ thing: named(t, "(?:slab|tile|dam|lining)"), water: "Water" }) },
  { scene: "gUnder", a: "press", re: re(String.raw`\bpressure\b[^.]{0,40}\b(?:under|beneath|below|underneath)\b|\b(?:under there|underneath|beneath it)\b[^.]{0,20}\bpressure\b|\bwater\b[^.]{0,40}\bpush(?:es|ed|ing)? up\b`), film: /\b(?:dam|slab|tile|spillway|lining|levee)\b/i, need: re(String.raw`\b(?:water|slab|tile|dam|lining|drain\w*|there|beneath it)\b`), g: (t) => ({ thing: named(t, "(?:slab|tile|dam|lining|chute)"), water: "Water" }) },
  { scene: "gUnder", a: "drain", re: re(String.raw`\bdrains?\b[^.]{0,40}\b(?:pressure|under|beneath|relieve)\b`), neg: true, g: (t) => ({ thing: named(t, "(?:slab|tile|dam|lining|chute)"), water: "Water" }) },
  { scene: "gUnder", a: "in", re: re(String.raw`\b(?:water|it)\b[^.]{0,30}\b(?:gets?|got|getting|seep(?:s|ed|ing)?|leak(?:s|ed|ing)?|found (?:its|a) way|works? (?:its|a) way|forced (?:its|a) way|crept|flow(?:s|ed|ing)?|run(?:s|ning)?)\b[^.]{0,16}\b(?:under|underneath|beneath|behind|into the (?:cracks?|joints?|gap|foundation|rock)|through (?:the )?(?:cracks?|joints?|rock|foundation|dam|bank|levee|embankment))\b|\bfinds? a (?:crack|joint|gap)\b`), need: re(String.raw`\b(?:water|leak|flood|river|lake)\w*\b`), g: (t) => ({ thing: named(t, "(?:slab|tile|dam|lining|levee|embankment|wall|chute)"), water: "Water" }) },
  // Over the top.
  { scene: "gOver", a: "over", re: re(String.raw`\b(?:water|river|lake|flood|it|molasses)\b[^.]{0,30}\b(?:flow(?:s|ed|ing)?|spill(?:s|ed|ing)?|pour(?:s|ed|ing)?|ran|runs?|went|goes|topp(?:ed|ing)|rose|rises)\b[^.]{0,10}\bover (?:the )?(?:top|lip|crest|dam|weir|levee|wall|embankment|structure|emergency spillway)\b|\bovertopp\w+\b|\bover the top of the (?:dam|weir|levee|wall|embankment|structure)\b`), need: re(String.raw`\b${WATER}\b|\bovertopp`), g: (t) => ({ thing: named(t, "(?:dam|weir|levee|wall|embankment|spillway)"), water: "Water" }) },
  // Water cutting ground.
  { scene: "gCut", a: "back", re: re(String.raw`\b(?:cut|eat|ate|eating|cutting|work\w*|ra[cn]\w*|mov\w+)\w*\b[^.]{0,20}\b(?:back uphill|uphill|upstream|its way back|back toward)\b|\bheadcut\b|\bundermin\w+\b`), film: re(String.raw`\b${WATER}\b`), g: (t) => ({ water: "Water", thing: named(t, GROUND), wall: named(t, "(?:weir|dam|pier|bridge|structure|levee)") }) },
  { scene: "gCut", a: "cut", re: re(String.raw`\b(?:${WATER}|it|flow)\b[^.]{0,50}\b(?:cut(?:s|ting)?|erod\w+|scour\w*|wash(?:es|ed|ing)? (?:away|out)|carv\w+|dig(?:s|ging)?|dug|tore|tear(?:s|ing)?|scoop\w+|carr(?:y|ies|ied|ying) (?:away|off)|attack\w+|eat\w+ away)\b|\b(?:erosion|scour|crater)\b[^.]{0,30}\b(?:grew|deeper|longer|dug|cut)\b|\b(?:${WATER})\b[^.]{0,30}\b(?:dig|dug|deepen\w*) (?:a |the )?(?:deeper )?(?:hole|channel)\b|\bdeeper channel\b|\bdigging loop\b`), need: re(String.raw`\b(?:${GROUND}|sand|channel|crater|hole)\b`), g: (t) => ({ water: "Water", thing: named(t, GROUND), wall: named(t, "(?:weir|dam|pier|levee)") }) },
  { scene: "gCut", a: "run", re: re(String.raw`\b(?:${WATER})\b[^.]{0,30}\b(?:runs?|ran|pour(?:s|ed)|rush(?:es|ed)) down\b[^.]{0,30}\b(?:hillside|slope|hill|chute|channel|spillway|face)\b`), g: (t) => ({ water: "Water", thing: named(t, "(?:hillside|slope|hill|chute|channel|spillway)") }) },
  // Levels.
  { scene: "gLevel", a: "up", re: re(String.raw`\b(?:lake|water|reservoir|river|flood|level)\b[^.]{0,30}\b(?:rose|rises|rising|climb(?:s|ed|ing)?|swell(?:ed|ing)|fill(?:ed|ing)? up|kept filling)\b`), g: (t) => ({ water: named(t, "(?:lake|reservoir|river|water)"), value: level(t) }) },
  { scene: "gLevel", a: "down", re: re(String.raw`\b(?:lake|water level|reservoir|river|level)\b[^.]{0,30}\b(?:was falling|fell|dropp(?:ed|ing)|went down|drained|lowered)\b|\b(?:lower(?:ed)?|drain(?:ed)?) the (?:lake|reservoir)\b`), g: (t) => ({ water: named(t, "(?:lake|reservoir|river|water)"), value: level(t) }) },
  { scene: "gLevel", a: "at", re: re(String.raw`(?<!\bwall of )\b(?:lake|water|reservoir|river|level)\b(?![^.]{0,20}\breached (?:him|her|them|the (?:town|city|village|sea|ocean|station|house)))[^.]{0,30}\b(?:reached|stood at|stands at|was within|was nearly at|was at)\b|\bfeet of water behind\b`), g: (t) => ({ water: named(t, "(?:lake|reservoir|river|water)"), value: level(t) }) },
  // Cracks.
  { scene: "gCrack", a: "snap", re: re(String.raw`\b(?:${PART})\b[^.]{0,30}\b(?:broke|snapp?ed|snaps|split|fractured|sheared|parted|burst open)\b|\b(?:broke|broken|snapped|fracture) (?:\w+ ){0,2}(?:${PART})\b|\bfracture of (?:that|the|a|one)\b`), need: re(String.raw`\b(?:crack|brittle|steel|fractur|flaw|eyebar|bolt|weld|pin)\w*\b`), film: /\bcrack\w*\b/i, g: (t, m, w) => part(t, w) },
  { scene: "gCrack", a: "grow", re: re(String.raw`\b(?:crack|cracks|flaw)\b[^.]{0,40}\b(?:gr(?:ew|ow\w*|own)|spread\w*|lengthen\w*|deeper|widen\w*)\b`), g: (t, m, w) => part(t, w) },
  { scene: "gCrack", a: "crack", re: re(String.raw`\b(?:a|the|one|tiny|small|hidden) (?:\w+ ){0,2}(?:crack|flaw|fracture)\b(?! like)[^.]{0,60}\b(?:${PART})\b|\b(?:${PART})\b[^.]{0,40}\b(?:crack(?:ed|s)|had (?:a )?cracks?)\b|\bcracks? (?:in|on|through) (?:the |a |one )?(?:\w+ )?(?:${PART})\b|\bcracks (?:grew|appeared|formed)\b`), need: /\b(?:crack|flaw|fracture)\w*\b(?! like a (?:rifle|gun))/i, g: (t, m, w) => part(t, w) },
  // A hanging deck.
  { scene: "gHang", a: "fall", re: re(String.raw`\b(?:${DECK})\b[^.]{0,30}\b(?:fell|collapsed|came down|dropped|folded|plunged)\b|\bpulled the (?:roadway|deck) down\b`), film: /\b(?:suspension|hanger|hung from|eyebar|rods?|cables?|chains?)\b/i, need: re(String.raw`\b(?:bridge|walkway|deck|roadway|span)\b`), g: (t, m, w) => hung(t, w) },
  { scene: "gHang", a: "share", re: re(String.raw`\b(?:others?|other (?:\w+ )?(?:bar|rod|cable|chain|wire)s?|neighbou?rs?|partner)\b[^.]{0,30}\b(?:carry|carries|carrying|take|took|takes)\b|\bload (?:simply )?(?:spreads|shifted|moves)\b`), film: /\b(?:suspension|eyebar|cables?|chains?|hangers?)\b/i, g: (t, m, w) => hung(t, w) },
  { scene: "gHang", a: "snap", re: re(String.raw`\b(?:chain|rod|cable|hanger|link|nut|connection)s?\b[^.]{0,25}\b(?:broke|fail\w*|snapped|pulled through|tore|gave way|fell away|slipped)\b|\bpulled through the\b|\bwithout the chain\b`), film: /\b(?:suspension|hanger|hung|eyebar|rods?|cables?|chains?)\b/i, g: (t, m, w) => hung(t, w) },
  { scene: "gHang", a: "hang", re: re(String.raw`\b(?:${DECK}|it|they)\b[^.]{0,20}\b(?:hangs?|hung|is suspended|was suspended)\b[^.]{0,24}\b(?:from|on)\b|\bhung\b[^.]{0,40}\b(?:from (?:the )?(?:ceiling|cables?|chains?|rods?|towers?|roof))\b|\b(?:rods?|cables?|chains?|hangers)\b[^.]{0,40}\b(?:held up|holds? up|support\w*|carr\w+)\b[^.]{0,20}\b(?:${DECK})\b`), film: /\b(?:bridge|walkway|deck)\b/i, g: (t, m, w) => hung(t, w) },
  { scene: "gHang", a: "load", re: re(String.raw`\b(?:pull|load|weight|tension)\b[^.]{0,30}\b(?:chain|rod|cable|hanger|link|eyebar)s?\b|\b(?:chain|rod|cable|hanger|link)s?\b[^.]{0,30}\b(?:pull|load|weight|tension|carr\w+)\b|\b(?:chains?|cables?) hold (?:it|the tower)\b`), film: /\b(?:suspension|hanger|hung|eyebar|cables?)\b/i, g: (t, m, w) => hung(t, w) },
  // Columns and a flat floor.
  { scene: "gColumns", a: "punch", re: re(String.raw`\bpunch\w*\b[^.]{0,30}\b(?:slab|deck|floor|through)\b|\bpunching shear\b|\bslab (?:drops|dropped|breaks free)\b|\bcone of concrete\b`), film: /\bcolumns?\b/i, g: (t) => cols(t) },
  { scene: "gColumns", a: "fail", re: re(String.raw`\b(?:columns?|deck|slab|connections?)\b[^.]{0,40}\b(?:failed|fell|came down|collapsed|gave way|went)\b|\bcollapsed into the (?:\w+ )?garage\b|\bfallen into the garage\b`), film: /\b(?:columns?|slab)\b/i, need: re(String.raw`\b(?:column|slab|deck|garage)\w*\b`), g: (t) => cols(t) },
  { scene: "gColumns", a: "spread", re: re(String.raw`\b(?:columns?|others?)\b[^.]{0,30}\b(?:take|took|takes|carrying|now carry\w*) (?:\w+ ){0,3}load\b|\bprogressive collapse\b|\bfalling deck pulls\b`), film: /\bcolumns?\b/i, g: (t) => cols(t) },
  { scene: "gColumns", a: "add", re: re(String.raw`\b(?:add(?:ed|ing|s)?|extra|heavier|more)\b[^.]{0,24}\b(?:load|weight)\b|\b(?:load|weight)s? (?:that )?(?:crept up|was added)\b|\bplanters\b`), film: /\bcolumns?\b[^]*\bslabs?\b|\bslabs?\b[^]*\bcolumns?\b/i, need: re(String.raw`\b(?:slab|deck|column|floor|planter)\w*\b`), g: (t) => cols(t) },
  { scene: "gColumns", a: "hold", re: re(String.raw`\b(?:held up|held|supported|resting|rests?) (?:up )?(?:by|on|directly on) (?:\w+ )?columns\b|\bcolumns? (?:and|held|holding|support\w*)\b[^.]{0,24}\b(?:slabs?|deck|floors?)\b|\bslab meets a column\b|\bforest of columns\b|\bconnections between columns\b`), g: (t) => cols(t) },
  // Slides.
  { scene: "gSlide", a: "move", re: re(String.raw`\b(?:hillside|slope|hill|bank|pile|landslide|mountain ?side|abutment|mass|face)\b[^.]{0,30}\b(?:slid|slides|sliding|slumped|slumps|gave way|began to move|moved|let go|broke loose|collapsed)\b|\b(?:a |the )?(?:landslide|mudslide)\b[^.]{0,20}\b(?:came|moved|fell|struck|buried)\b`), g: (t) => slid(t) },
  { scene: "gSlide", a: "soak", re: re(String.raw`\b(?:water|rain)\b[^.]{0,30}\b(?:soak\w*|saturat\w*|seep\w*) (?:into |in to )?(?:the )?(?:hillside|slope|hill|pile|bank)\b`), g: (t) => slid(t) },
  // Pressure.
  { scene: "gPressure", a: "hold", re: re(String.raw`\b(?:cement|seal|cap|plug|valve|blowout preventer)\b[^.]{0,60}\b(?:hold\w*|held|keep\w*|kept|seal(?:s|ed)?|plug\w*) (?:back|down|in|off|out|the well)\b|\bheld in place\b`), film: /\b(?:gas|oil|pressure)\b/i, g: (t, m, w) => vessel(t, w) },
  { scene: "gPressure", a: "burst", re: re(String.raw`\b(?:pipe|tank|vessel|boiler|casing|reactor)\b[^.]{0,30}\b(?:bursts?|exploded|ruptured|split open|blew)\b|\bblow ?out\b(?! preventer)`), neg: false, g: (t, m, w) => vessel(t, w) },
  { scene: "gPressure", a: "rise", re: re(String.raw`\b(?:gas|oil|mud|fluid|steam)\b[^.]{0,40}\b(?:rush\w*|rose|ris(?:es|ing)|surg\w+|forced its way up|came up|shot up|erupt\w+|push\w* up|up the (?:well|pipe|riser))\b`), g: (t, m, w) => vessel(t, w) },
  { scene: "gPressure", a: "push", re: re(String.raw`\b(?:pressure)\b[^.]{0,40}\b(?:buil\w+|rose|rising|grew|increas\w+|enormous|huge|high|climb\w+)\b|\b(?:huge|enormous|high|rising) pressure\b|\bgas (?:expands?|expanding)\b`), need: re(String.raw`\b(?:gas|oil|mud|well|tank|pipe|steam|fluid|reservoir|molasses)\b`), g: (t, m, w) => vessel(t, w) },
  // Wind.
  { scene: "gWind", a: "fall", re: re(String.raw`\b(?:deck|span|bridge|centre|center|girder)\b[^.]{0,30}\b(?:tore|broke|ripped|fell|collapsed|dropped|plunged)\b`), film: /\bwind\b[^]*\btwist\w*|\btwist\w*[^]*\bwind\b/i, g: (t) => ({ thing: named(t, "(?:deck|span|bridge)") }) },
  { scene: "gWind", a: "twist", re: re(String.raw`\btwist\w*\b`), need: re(String.raw`\b(?:deck|span|bridge|roadway|wind)\b`), film: /\bwind\b[^]*\bdeck\b|\bdeck\b[^]*\bwind\b/i, g: (t) => ({ thing: named(t, "(?:deck|span|bridge|roadway)") }) },
  { scene: "gWind", a: "move", re: re(String.raw`\b(?:deck|span|bridge|roadway)\b[^.]{0,30}\b(?:bounc\w+|sway\w*|oscillat\w+|gallop\w*|heav(?:ed|ing)|rose and fell|moved up and down|undulat\w+|rippl\w+)\b|\bwaves? (?:ran|moved) along the (?:deck|bridge)\b`), film: /\bwind\b/i, g: (t) => ({ thing: named(t, "(?:deck|span|bridge|roadway)") }) },
  { scene: "gWind", a: "blow", re: re(String.raw`\bwinds?\b[^.]{0,40}\b(?:push\w*|blew|blow\w*|struck|hit|caught|flow\w* (?:over|around)|pressed)\b|\b(?:miles an hour|mile-an-hour)\b[^.]{0,16}\bwind\b|\bsteady wind\b`), film: /\b(?:bridge|deck)\b/i, g: (t) => ({ thing: named(t, "(?:deck|span|bridge|roadway)") }) },
  // A load on a part.
  { scene: "gLoad", a: "break", re: re(String.raw`\b(?:${LOADED})\b[^.]{0,30}\b(?:could no longer (?:hold|carry)|gave way under|buckled|crushed)\b|\bbuckl(?:ed|ing)\b`), neg: true, need: re(String.raw`\b(?:${LOADED}|load|weight|plates?)\b`), g: (t) => ({ thing: named(t, LOADED), load: "Load" }) },
  { scene: "gLoad", a: "bend", re: re(String.raw`\b(?:${LOADED})\b[^.]{0,20}\b(?:bent|bends|bending|bowed|bowing|sagg\w+|sags)\b`), g: (t) => ({ thing: named(t, LOADED), load: "Load" }) },
  { scene: "gLoad", a: "bear", re: re(String.raw`\b(?:${LOADED})\b[^.]{0,30}\b(?:carry|carries|carrying|carried|bears?|bore)\b[^.]{0,20}\b(?:load|weight|tons?|pounds?)\b|\b(?:add(?:ed|ing|s)?|extra|heavier|more) (?:\w+ ){0,2}(?:weight|load)\b[^.]{0,30}\b(?:${LOADED})\b|\b(?:weight|load) of [^.]{0,40}\bon (?:the|a|each) (?:${LOADED})\b|\b(?:pounds|tons) (?:on|for) every\b`), g: (t) => ({ thing: named(t, LOADED), load: weight(t) }) },
  // A report, a letter or a study that says something: the paper itself, on the story's line of papers.
  { scene: "gReport", a: "say", re: re(String.raw`\b(?:a|the|its|their|his|her|that|this|one) (?:[\w-]+ ){0,3}?(?:report|memo|letter|study)\b(?! of\b)[^.]{0,40}?\b(?:said|says|warn(?:s|ed)|concluded|found|described|noted|recommended|stated|was clear)\b|\b(?:signed|published|issued|released|received|wrote|filed) (?:a|the|its|their|his|her) (?:[\w-]+ ){0,3}?(?:report|memo|letter|study)\b`), g: (t, m) => paper(t, m) },
  { scene: "gReport", a: "say", re: re(String.raw`\b(?:NTSB|(?:commission|board|committee|investigators|consultants|inspectors)) (?:[\w-]+ ){0,4}?(?:concluded|reported|warned|found) that\b`), g: (t, m) => paper(t, m) },
  { scene: "gReport", a: "say", re: re(String.raw`\b(?:a|the) (?:written )?warning (?:existed|in writing|was written|was on paper)\b|\bwarn(?:ed|ing) in writing\b`), g: (t, m) => paper(t, m) },
  // Shares of a flow.
  { scene: "gSplit", a: "split", re: re(String.raw`\b(${NUMBER}) percent of (?:the |all the )?(?:water|flow|river)\b`), g: (t, m) => ({ percent: amount(m[1]), value: `${m[1].trim()} percent`, thing: named(t, "(?:Mississippi|river|dam)") }) },
  // Gates.
  { scene: "gGates", a: "open", re: re(String.raw`\b(?:open\w*|lift\w*|rais\w+)\b[^.]{0,20}\bgates?\b|\bgates?\b[^.]{0,30}\b(?:open\w*|lifted|raised)\b|\blifted the gates\b`), need: re(String.raw`\bgates?\b`), film: /\b(?:dam|spillway|river)\b/i, g: (t) => ({ water: "Water", thing: "Gates" }) },
  { scene: "gGates", a: "close", re: re(String.raw`\b(?:clos\w+|shut\w*|lower\w*|dropp?\w*)\b[^.]{0,20}\bgates?\b|\bgates?\b[^.]{0,30}\b(?:closed|shut|lowered|dropped)\b`), film: /\b(?:dam|spillway|river)\b/i, g: (t) => ({ water: "Water", thing: "Gates" }) },
  { scene: "gGates", a: "stand", re: re(String.raw`\b(?:\d+|${NUMBER}) (?:\w+ )?gates\b|\bput the gates\b|\bgates (?:at|on|across|along) the\b`), film: /\b(?:dam|spillway|river)\b/i, g: (t) => ({ water: "Water", thing: "Gates" }) },
  // Piles.
  { scene: "gPiles", a: "drive", re: re(String.raw`\b(?:drove|driven|driving|sank|sunk)\b[^.]{0,24}\bpiles\b|\bpiles\b[^.]{0,30}\b(?:driven|into the)\b`), g: (t) => ({ ground: named(t, "(?:mud|sand|clay|rock|soil|silt)"), thing: named(t, "(?:dam|bridge|tower|building|pier)") }) },
  { scene: "gPiles", a: "stand", re: re(String.raw`\b(?:stood|stands|sat|sits|rest(?:s|ed)?|built|founded)\b[^.]{0,30}\bon (?:\w+ ){0,3}piles\b|\bon (?:hundreds|thousands) of (?:thin |steel |wooden )?(?:piles|legs)\b`), g: (t) => ({ ground: named(t, "(?:mud|sand|clay|rock|soil|silt)"), thing: named(t, "(?:dam|bridge|tower|building|pier)") }) },
  // Mud and sand carried and dropped.
  { scene: "gSilt", a: "drop", re: re(String.raw`\b(?:water|river|current)\b[^.]{0,30}\bslows?\b[^.]{0,40}\b(?:drop\w*|settle\w*|sink\w*)\b|\b(?:soil|sand|mud|silt|sediment) (?:drops|dropped|settles|settled)\b|\bdropped by the river\b|\bnew land\b[^.]{0,20}\b(?:push\w*|grow\w*|build\w*)\b`), g: (t) => ({ water: named(t, "(?:river|water)"), stuff: named(t, "(?:soil|sand|mud|silt|sediment|new land)") }) },
  { scene: "gSilt", a: "carry", re: re(String.raw`\b(?:river|water|current|it)\b[^.]{0,30}\b(?:picks? up|picked up|carr(?:y|ies|ied|ying))\b[^.]{0,30}\b(?:soil|sand|mud|silt|sediment)\b|\bhow does (?:moving )?water carry\b|\briver that carries mud\b`), g: (t) => ({ water: named(t, "(?:river|water)"), stuff: named(t, "(?:soil|sand|mud|silt|sediment)") }) },
  // A river choosing another road.
  { scene: "gChannel", a: "take", re: re(String.raw`\b(?:channel|river)\b[^.]{0,40}\b(?:taking (?:more|over)|took more|deepening and widening)\b|\bmore (?:of the (?:river|water)) (?:went|goes|flowed|flows|ran) (?:down|into|through)\b|\b(?:river|it) (?:jumped|changed (?:its )?course|left its (?:old )?(?:bed|channel|course))\b|\bleft its old channel\b`), film: /\briver\b/i, g: (t) => ({ water: named(t, "(?:river)"), old: "Old course", new: "New course" }) },
  { scene: "gChannel", a: "short", re: re(String.raw`\b(?:shorter|steeper)\b[^.]{0,30}\b(?:road|way|route|path)\b|\b(?:wanted?|want(?:s|ing)?|trying) to (?:leave|jump|move|go (?:another|a different) way)\b|\bnew path\b`), film: /\briver\b/i, g: (t) => ({ water: named(t, "(?:river)"), old: "Old course", new: "Shorter way" }) },
  { scene: "gChannel", a: "flow", re: re(String.raw`\briver (?:swung|runs?|ran|flows?|flowed|bends?|bent) (?:out )?(?:to the |toward|south|north|east|west|through|past|straight)\b`), film: /\briver\b[^]*\b(?:channel|course|levees?|delta|cutoff)\b|\b(?:channel|course|levees?|delta|cutoff)\b[^]*\briver\b/i, g: (t) => ({ water: named(t, "(?:river)") }) },
  // A plated, bolted or riveted joint.
  { scene: "gJoint", a: "fail", re: re(String.raw`\b(?:gusset )?(?:plates?|rivets?|bolts?|welds?)\b[^.]{0,24}\b(?:fractured|tore|torn|sheared|popped|pulled apart|broke|failed|gave way|ripped)\b`), film: /\b(?:gusset|rivets?|bolts?|plates?)\b/i, g: (t) => joint(t) },
  { scene: "gJoint", a: "load", re: re(String.raw`\b(?:gusset )?(?:plates?|rivets?|bolts?)\b[^.]{0,40}\b(?:too thin|under(?:sized|designed)|overstress\w*|half (?:as thick|the thickness))\b|\b(?:too thin|undersized) (?:\w+ )?(?:plates?|rivets?|bolts?)\b`), neg: true, g: (t) => joint(t) },
  { scene: "gJoint", a: "join", re: re(String.raw`\bgusset plates?\b[^.]{0,50}\b(?:connect\w*|join\w*|tie[sd]?|holds?|held)\b|\b(?:riveted|bolted) together\b`), g: (t) => joint(t) },
  // A tank and what it holds.
  { scene: "gTank", a: "split", re: re(String.raw`\btank\b[^.]{0,30}\b(?:burst|split|ruptured|broke apart|came apart|collapsed|gave way|failed|exploded)\b`), g: (t, m, w) => tank(t, w) },
  { scene: "gTank", a: "leak", re: re(String.raw`\b(?:tank|seams?)\b[^.]{0,30}\bleak\w*|\bleak\w* (?:from|at|through) (?:the |its )?(?:tank|seams?)\b`), film: /\btank\b/i, g: (t, m, w) => tank(t, w) },
  { scene: "gTank", a: "push", re: re(String.raw`\b(?:pressure|push\w*|weight|force|stress\w*)\b[^.]{0,40}\b(?:walls?|sides?) of the tank\b|\btank(?:'s)? walls?\b[^.]{0,40}\b(?:pressure|stress\w*|too thin|hold|held)\b`), film: /\btank\b/i, neg: true, g: (t, m, w) => tank(t, w) },
  { scene: "gTank", a: "fill", re: re(String.raw`\btank\b[^.]{0,30}\b(?:was filled|filled|held|holding|contained)\b[^.]{0,30}\b(?:gallons|molasses|oil|water|gas)\b|\b(?:pumped|filled) [^.]{0,30}\binto the tank\b`), g: (t, m, w) => tank(t, w) },
  // A barrier that gives way.
  { scene: "gBreach", a: "break", re: re(String.raw`\b(?:dam|levee|embankment|dike|wall)\b[^.]{0,24}\b(?:broke|burst|failed|gave way|collapsed|came apart|breached|was gone|split open)\b|\bbreach(?:ed)?\b`), g: (t, m, w) => barrier(t, w) },
  { scene: "gBreach", a: "rush", re: re(String.raw`\b(?:water|lake|reservoir|flood)\b[^.]{0,30}\b(?:rush\w+|pour\w+|burst|tore|roar\w+|blast\w+|drain\w*|empt\w+)\b[^.]{0,20}\b(?:out|through|from|into|down)\b`), film: /\b(?:dam|levee|embankment)\b/i, g: (t, m, w) => barrier(t, w) },
  { scene: "gBreach", a: "hold", re: re(String.raw`\b(?:dam|levee|wall)\b[^.]{0,30}\b(?:held back|holds? back|holding back|stored|stores)\b[^.]{0,30}\b(?:water|lake|river|reservoir)\b`), g: (t, m, w) => barrier(t, w) },
  // The flow reaching where people are.
  { scene: "gFlood", a: "hit", re: re(String.raw`\b(?:water|flood(?:water)?s?|wave|molasses|mud|slurry|torrent|wall of water|it)\b[^.]{0,40}\b(?:hit|struck|swept|smashed|slammed|crushed|buried|destroyed|tore (?:through|into)|carried (?:away|off)|roared (?:into|through))\b[^.]{0,30}\b(?:towns?|villages?|homes?|houses?|buildings?|streets?|city|camps?|farms?|station|everything)\b|\b(?:homes?|houses?|buildings?|town)\b[^.]{0,30}\b(?:were |was )?(?:swept away|washed away|destroyed|flattened)\b`), film: /\b(?:water|flood|molasses|slurry|mud)\w*\b/i, g: (t, m, w) => flood(t, w) },
  { scene: "gFlood", a: "come", re: re(String.raw`\b(?:wave|flood(?:water)?s?|wall of water|torrent|molasses|water)\b[^.]{0,40}\b(?:moved|raced|rushed|rolled|roared|swept|travel\w+|poured|surged|came)\b[^.]{0,20}\b(?:down (?:the )?(?:valley|canyon|river|street)|through the (?:valley|canyon|streets?|town)|toward|downstream|downhill)\b`), g: (t, m, w) => flood(t, w) },
  // A building going down.
  { scene: "gFloors", a: "fall", re: re(String.raw`\b(?:the |a )?(?:building|tower|structure|floors?|upper floors)\b[^.]{0,30}\b(?:came down|fell|collapsed|pancaked|began to fall)\b`), need: re(String.raw`\b(?:building|tower|floors?)\b`), film: /\bfloors?\b/i, g: (t) => ({ thing: named(t, "(?:tower|building)") }) },
  { scene: "gFloors", a: "stand", re: re(String.raw`\b(?:building|tower)\b[^.]{0,30}\b(?:stor(?:y|ies|eys?)|floors)\b|\b(?:twelve|ten|seven|twenty)[- ]stor(?:y|ey|ies)\b`), film: /\bcolumns?\b/i, g: (t) => ({ thing: named(t, "(?:tower|building)") }) },
  // The places a flood reaches, or that lie along a river, in the order the voice names them.
  { scene: "gStops", a: "go", re: /\b(?:(?:water|flood(?:water)?s?|wave|[Ii]t|oil|molasses|mud)\b[^.]{0,80}\b(?:reached|went on to|swept (?:on )?(?:through|into)|tore through)|on the (?:old|new) path,? were)\b(?=.*[A-Z])/, film: /\b(?:flood|river|wave)\b/i, g: (t, m) => ({ stops: stops(t.slice(m.index)) }) },
  // Distances.
  { scene: "gRoute", a: "go", re: re(String.raw`\b(?:(?:about|nearly|almost|more than|some|a few|less than) )?(?:${NUMBER}|a few |several )(?: and a half)? ?(?:miles?|kilometers?) (?:downstream|upstream|away|below|above|from|north|south|east|west|down|out|off|offshore|inland)\b|\b(?:for|after|over) (?:more than |nearly |about )?(?:${NUMBER}) miles\b`), g: (t, m) => far(t, m) },
  // How an earth dam is made.
  { scene: "gLayers", a: "pile", re: re(String.raw`\b(?:hill|embankment|bank|mound|pile|dam) of (?:packed )?(?:earth|rock|soil|clay|waste|dirt)\b|\b(?:built|made|packed|raised|designed)\b[^.]{0,24}\bearth(?:en)?[- ]?(?:fill)? dam\b|\b(?:was|is) an? (?:\w+ ){0,2}earth(?:en)?[- ]?(?:fill)? dam\b|\blayer by layer\b`), g: (t) => ({ thing: named(t, "(?:dam|embankment|bank|pile)"), core: /\bcore\b/i.test(t) }) },
  { scene: "gLayers", a: "core", re: re(String.raw`\b(?:clay|waterproof|impervious|central) core\b|\bcore of (?:clay|earth)\b`), g: () => ({ core: true }) },
  // A well.
  { scene: "gWell", a: "cement", re: re(String.raw`\bcement\b[^.]{0,50}\b(?:pumped|pump|down|bottom|casing|the well|seal\w*)\b|\b(?:pumped|pumping|poured) (?:\w+ )?cement\b`), film: /\bwell\b/i, g: (t, m, w) => ({ cement: true, sea: /\b(?:sea|gulf|ocean|offshore)\b/i.test(w) }) },
  { scene: "gWell", a: "mud", re: re(String.raw`\b(?:drilling )?mud\b[^.]{0,50}\b(?:hold\w*|held|weight|heavy|pressure|down|column|keep\w*)\b|\bheavy (?:drilling )?mud\b`), film: /\bwell\b/i, g: (t, m, w) => ({ mud: true, sea: /\b(?:sea|gulf|ocean|offshore)\b/i.test(w) }) },
  { scene: "gWell", a: "drill", re: re(String.raw`\b(?:drill(?:ed|ing|s)?)\b[^.]{0,40}\b(?:well|feet|miles|rock|seabed|sea floor|reservoir|oil)\b`), film: /\bwell\b/i, g: (t, m, w) => ({ sea: /\b(?:sea|gulf|ocean|offshore)\b/i.test(w), stuff: named(t, "(?:oil and gas|oil|gas)") }) },
];

/** The places named after the verb: capitalised names that stand in a list, or end the sentence. */
function stops(/** @type {string} */ t) {
  return [...t.matchAll(/(?<![A-Za-z]|[.?!] )(?:the )?([A-Z][a-z]+(?: [A-Z][a-z]+){0,2})(?=,| and\b|\.|$| on\b| between\b)/g)].map((m) => m[1]).filter((n) => !/^(?:The|It|On|In|At|A|He|She|They|Below|Above|America|United States|Gulf)$/.test(n)).slice(0, 5);
}

/** The number a sentence gives for a level, in its own words. */
function level(/** @type {string} */ t) {
  const m = re(String.raw`\b(${NUMBER}) (feet|foot|inches)\b`).exec(t);
  return m ? `${m[1].trim()} ${m[2]}` : "";
}
function weight(/** @type {string} */ t) {
  const m = re(String.raw`\b(${NUMBER}) (pounds|tons)\b`).exec(t);
  return m ? `${m[1].trim()} ${m[2]}` : "Weight";
}
const part = (/** @type {string} */ t, /** @type {string} */ whole) => ({
  thing: named(t, "(?:eyebar|bar|beam|girder|pin|plate|weld|joint|rod|column|slab|concrete|steel|wall|ring|bolt|tank|pipe|hull)"),
  flaw: /\bflaw\b/i.test(t) ? "Flaw" : "Crack",
  material: /\b(?:concrete|slab)\b/i.test(t) || !/\b(?:steel|bar|eyebar|iron|bolt|pin)\b/i.test(t) && (whole.match(/\bconcrete\b/gi)?.length ?? 0) > (whole.match(/\bsteel\b/gi)?.length ?? 0) ? "concrete" : "steel",
});
const hung = (/** @type {string} */ t, /** @type {string} */ whole) => ({
  thing: named(t, "(?:walkways?|roadway|road|deck|bridge)"), support: named(t, "(?:chains?|cables?|rods?|hangers?)"),
  chain: /\b(?:eyebars?|chains?)\b/i.test(whole), river: /\briver\b/i.test(whole),
  roof: !/\bsuspension\b|\b(?:cables|chains) (?:strung|between|of the bridge)\b|\bmain cables\b/i.test(whole),
});
const cols = (/** @type {string} */ t) => ({ thing: named(t, "(?:pool deck|slab|deck|floor|roof)"), support: "Columns", load: named(t, "(?:planters|pool|soil|water)") });
const slid = (/** @type {string} */ t) => ({ thing: named(t, "(?:hillside|slope|hill|bank|pile|landslide|abutment)"), below: named(t, "(?:town|village|houses?|homes?|school|road)") });
const vessel = (/** @type {string} */ t, /** @type {string} */ whole) => ({
  thing: named(t, "(?:well|pipe|tank|riser|casing|reactor|reservoir|vessel|boiler)"), stuff: named(t, "(?:oil and gas|gas|oil|mud|steam|molasses|water)"),
  gas: /\b(?:gas|steam)\b/i.test(t) || /\bgas\b/i.test(whole),
});

const barrier = (/** @type {string} */ t, /** @type {string} */ whole) => ({
  thing: named(t, "(?:dam|levee|embankment|dike|tank|wall)"), water: "Water",
  // What the story's dam is made of: whichever it names more often.
  kind: (whole.match(/\bearth(?:en|fill)?\b|\bembankment\b|\blevee\b|\bclay\b|\b(?:coal|mine|mining) (?:waste|refuse)\b|\btailings\b|\bslurry\b|\brefuse\b|\bsludge\b/gi)?.length ?? 0) >= (whole.match(/\bconcrete\b/gi)?.length ?? 0) ? "earth" : "concrete",
});
const flood = (/** @type {string} */ t, /** @type {string} */ whole) => ({
  stuff: named(t, "(?:molasses|mud|water)") || (/\bmolasses\b/i.test(whole) ? "Molasses" : "Water"), place: named(t, "(?:town|village|city|homes|houses|streets?|station|camp)"),
});
/** The distance in the voice's words, and the places it names beside it. */
function far(/** @type {string} */ t, /** @type {RegExpExecArray} */ m) {
  const from = /\bfrom (?:the )?([A-Z][a-z]+(?: [A-Z][a-z]+)?)/.exec(t.slice(m.index))?.[1] ?? "";
  const to = /\b(?:reached|to|at|town of|city of) (?:the )?([A-Z][a-z]+(?: [A-Z][a-z]+)?)/.exec(t)?.[1] ?? "";
  return { value: m[0].replace(/^(?:for|after|over) /i, "").replace(/ from$/i, ""), from, to: to === from ? "" : to };
}
/** What the sentence says of a paper: its kind, who wrote it, and the date only if the voice gives one here. */
function paper(/** @type {string} */ t, /** @type {RegExpExecArray} */ m) {
  const kind = /\b(report|memo|letter|study)\b/i.exec(m[0])?.[1] ?? /\b(report|memo|letter|study)\b/i.exec(t)?.[1] ?? "";
  const by = /\b(NTSB|commission|board|committee|investigators|consultants|inspectors)\b/i.exec(t.slice(0, m.index + m[0].length))?.[1] ?? "";
  // "the twenty eighteen report" is the report of that year.
  const before = new RegExp(`\\bthe ((?:nineteen|twenty)[- ](?:oh[- ])?\\w+(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?) (?:report|memo|letter|study)\\b`, "i").exec(t);
  const said = dateSaid(before ? t.replace(before[0], `in ${before[1]} report`) : t);
  const cap = (/** @type {string} */ s) => s === s.toUpperCase() ? s : s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return { kind: kind ? cap(kind) : /\bwarning\b/i.test(m[0]) ? "Warning" : "Findings", by: by ? cap(by) : "", year: said?.year ?? 0, day: said?.day ?? "", warn: /\bwarn/i.test(t) };
}
const joint = (/** @type {string} */ t) => ({ thing: named(t, "(?:gusset plates?|plates?|rivets?|bolts?|welds?)"), flaw: /\btoo thin\b/i.test(t) ? "Too thin" : "" });
const tank = (/** @type {string} */ t, /** @type {string} */ whole) => ({ thing: "Tank", stuff: named(t, "(?:molasses|oil|water)") || (/\bmolasses\b/i.test(whole) ? "Molasses" : "") });
const UNIT = String.raw`(seconds?|minutes?|hours?|days?|weeks?|months?|years?)`;
const SPAN = re(String.raw`\b(?:(?:less|more) than |about |nearly |almost |over |just |only )?(${NUMBER}) ${UNIT}\b(?<!\ban hour)(?= (?:later|before|after|earlier|passed|of\b)|[.,;!])|\b(?:took|lasted|within|for|in) (?:just |only |less than |about |nearly |almost |over )?(${NUMBER}) ${UNIT}\b`);
const SIZE = re(String.raw`\b(?:(?:about|nearly|almost|more than|less than|over|some) )?(${NUMBER}) (feet|foot|inches|inch|meters?|metres?) (long|tall|high|wide|across|deep|thick)\b`);
const YEAR = re(String.raw`\b(?:in|by|since|until) ((?:eighteen|nineteen|twenty)[ -](?:hundred|[a-z]+(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?)|1[89]\d\d|20\d\d)\b`);
const QUANT = re(String.raw`\b(${NUMBER}) (percent|feet|miles|tons|pounds|gallons|cubic feet per second|dollars|people)\b`);

/** Sizes, spans and amounts: a drawing of the number itself. */
function counted(/** @type {string} */ t, /** @type {string} */ whole) {
  const size = SIZE.exec(t);
  if (size) {
    // "between forty-five and fifty-five feet" is a range, never their sum.
    const range = /\bbetween $/i.test(t.slice(0, size.index)) ? size[1].trim().split(/ and /) : null;
    const n = amount(range?.length === 2 ? range[1] : size[1]), feet = /inch/i.test(size[2]) ? n / 12 : /met/i.test(size[2]) ? n * 3.281 : n;
    const head = t.slice(0, size.index), thing = named(head, "(?:eyebars?|bars?|pins?|dams?|towers?|bridges?|spans?|walls?|weirs?|spillways?|channels?|chutes?|tanks?|buildings?|walkways?|columns?|cables?|decks?|piers?|ships?|pipes?|tunnels?|slabs?|wells?|lake)");
    if (feet >= .5 && feet <= 3000) return { scene: "gSize", a: "show", at: size.index, g: { value: `${range?.length === 2 ? "between " : ""}${size[1].trim()} ${size[2]} ${size[3]}`, feet, dir: /deep/i.test(size[3]) && /\b(?:hole|pit|borings?|water|trench|crater|shaft|well|mud|sand|ground|rock|foundation|excavat\w+)\b/i.test(t) ? "down" : /tall|high|deep/i.test(size[3]) ? "up" : "along", thing } };
  }
  const q = [...t.matchAll(new RegExp(QUANT.source, "gi"))];
  if (q.length === 2 && q[0][2].toLowerCase() === q[1][2].toLowerCase()) {
    const years = [...t.matchAll(new RegExp(YEAR.source, "gi"))];
    return { scene: "gBars", a: "a", at: q[0].index, second: q[1].index, g: { thing: "", items: q.map((m, i) => ({ n: amount(m[1]), value: `${amount(m[1]).toLocaleString("en-US")} ${m[2]}`, name: years.length === 2 ? years[i][1] : "" })) } };
  }
  const s = SPAN.exec(t);
  if (s) {
    const num = s[1] ?? s[3], unit = (s[2] ?? s[4]).toLowerCase().replace(/s$/, ""), n = amount(num);
    const rate = /^an?$/i.test(num.trim()) && !/\b(?:than|about|nearly|almost|over|just|only|for|in|within|lasted|took) (?:an? )?$/i.test(t.slice(0, s.index + s[0].indexOf(num)));
    if (!rate && n >= 1 && n <= 200) return { scene: "gTime", a: "run", at: s.index, g: { n, unit, value: s[0].replace(/^(?:for|in|took|lasted|within) /i, "").replace(/[.,;!]$/, ""), thing: "" } };
  }
  return null;
}

const WORD = /** @type {Record<string, number>} */ (ONES);
const TENS = "(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)", DIGIT = "(?:one|two|three|four|five|six|seven|eight|nine)", TEEN = "(?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)";
const TWO = `(?:${TENS}(?:[- ]${DIGIT})?|${TEEN}|oh[- ]${DIGIT})`;
const two = (/** @type {string} */ s) => s.toLowerCase().split(/[ -]/).reduce((n, w) => n + (w === "oh" ? 0 : WORD[w] ?? 0), 0);
const MONTH = "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
const ORDINAL = "(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|thirtieth|(?:twenty|thirty)[- ](?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth))";
const ORD = "first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth".split(" ");
const ordinal = (/** @type {string} */ s) => { const [a, b] = s.toLowerCase().split(/[- ]/); return b ? two(a) + ORD.indexOf(b) + 1 : a === "thirtieth" ? 30 : ORD.indexOf(a) + 1; };
const YEARS = new RegExp(`\\b(?:(eighteen|nineteen|twenty)[- ](hundred(?!\\s+(?:and\\s+)?\\w+\\s+(?:feet|pounds|tons))|${TWO})|(1[89]\\d\\d|20\\d\\d))\\b(?!\\s+(?:feet|foot|pounds|tons|miles|percent|people|men|gallons|dollars|million|thousand|hundred|years|minutes|hours|days|inches|acres|cubic))`, "i");

/** The year a sentence names, and the day with it: only after "in", "by", "since", a month or a day of a month. @param {string} t */
export function dateSaid(t) {
  const m = new RegExp(`\\b(?:(?:in|by|since|until|during)(?: the (?:spring|summer|fall|autumn|winter) of)?|(?:${MONTH})(?: ${ORDINAL}| \\d{1,2}(?:st|nd|rd|th)?)?,?|(?:spring|summer|fall|autumn|winter) of) +(?=${YEARS.source})`, "i").exec(t);
  if (!m) return null;
  const y = YEARS.exec(t.slice(m.index + m[0].length));
  if (!y) return null;
  const year = y[3] ? Number(y[3]) : WORD[y[1].toLowerCase()] * 100 + (y[2].toLowerCase() === "hundred" ? 0 : two(y[2]));
  const day = new RegExp(`\\b(${MONTH})(?: (${ORDINAL})| (\\d{1,2}))?`, "i").exec(t);
  return { at: m.index, year, day: day ? `${day[1]}${day[2] ? ` ${ordinal(day[2])}` : day[3] ? ` ${day[3]}` : ""}` : "" };
}

const HOUR = "(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|1[0-2]|[1-9])";
const CLOCK = new RegExp(`\\b(?:at|by|around|until|about) (?:(?:about|around|nearly|exactly|just after|just before) )?(?:(half past) ${HOUR}|(${TWO}|${DIGIT}) minutes (past|to|after|before) ${HOUR}|${HOUR}(?:[ :](${TWO}|[0-5]\\d))?( o'clock| [ap]\\.?m\\.?| in the (?:morning|afternoon|evening)| (?=[,.]|that|on (?:the|that)|in the)|(?=[,.])))`, "i");

/** The time of day a sentence names. A bare "at nine" is an age or a count, not a time. @param {string} t */
export function clocked(t) {
  const m = CLOCK.exec(t);
  if (!m) return null;
  const num = (/** @type {string} */ s) => /^\d/.test(s) ? Number(s) : two(s);
  let h, min;
  if (m[1]) { h = num(m[2]); min = 30; }
  else if (m[3]) { h = num(m[5]); min = num(m[3]); if (/^(?:to|before)$/i.test(m[4])) { h = (h + 11) % 12 || 12; min = 60 - min; } }
  else {
    h = num(m[6]); min = m[7] ? num(m[7]) : 0;
    if (!m[7] && !/o'clock|m\b|m\.|morning|afternoon|evening/i.test(m[8] ?? "")) return null;
  }
  return { at: m.index, h, m: min, value: `${h}:${String(min).padStart(2, "0")}` };
}

/** "More water means more rust": the sentence's own two (or three) steps. */
function chain(/** @type {string} */ t) {
  const m = /^(?:and |so )?(more [a-z]+(?: [a-z]+)?) (?:means|brings|makes|meant) (more [a-z]+(?: [a-z]+)?)[.!]$/i.exec(t)
    ?? /\b(?:a |the )?(deeper [a-z]+) (?:carries|carried|takes|holds) (more [a-z]+)(?:,? and (more [a-z]+) (digs? a (?:still )?deeper [a-z]+))?/i.exec(t);
  if (!m) return null;
  const steps = m.slice(1).filter(Boolean).map((s) => s.charAt(0).toUpperCase() + s.slice(1));
  return { scene: "gChain", a: "a", at: m.index, second: m.index + t.slice(m.index).indexOf(m[2]), g: { steps } };
}

/** Words that keep a sentence on the same subject as the drawing before it. */
export const STILL = /** @type {Record<string, RegExp>} */ ({
  gRust: /\b(?:rust|steel|rebar|concrete|salt|water|crack|corro)\w*/i, gUnder: /\b(?:water|slab|pressure|crack|drain|joint|under|rock|lift)\w*/i,
  gOver: /\b(?:water|over|top|dam|weir|levee|wash|lake)\w*/i, gCut: /\b(?:water|rock|soil|erod|erosion|hole|crater|hill|channel|wash|cut)\w*/i,
  gLevel: /\b(?:lake|water|reservoir|river|level|rose|rising|feet)\w*/i, gCrack: /\b(?:crack|steel|bar|flaw|break|broke|metal|brittle|pin|eye|plate)\w*/i,
  gHang: /\b(?:rod|cable|chain|hanger|deck|bridge|walkway|bar|load|pin|tower|connection|nut|beam)\w*/i, gColumns: /\b(?:column|slab|deck|floor|load|weight|garage|concrete)\w*/i,
  gSlide: /\b(?:slide|slope|hill|rock|ground|bank|pile|mass|clay|soil)\w*/i, gPressure: /\b(?:gas|oil|pressure|well|mud|pipe|cement|seal|rock)\w*/i,
  gWind: /\b(?:wind|deck|bridge|twist|span|motion|move|girder)\w*/i, gLoad: /\b(?:load|weight|beam|deck|floor|carry|steel|support)\w*/i,
  gBreach: /\b(?:dam|water|wall|lake|reservoir|broke|concrete|levee|flood)\w*/i, gFlood: /\b(?:water|flood|wave|town|homes?|houses?|valley|molasses|people|buildings?)\b/i,
  gFloors: /\b(?:building|tower|floor|fell|collapse|column)\w*/i, gLayers: /\b(?:dam|earth|rock|clay|core|layer|built|feet|hill)\w*/i,
  gGates: /\b(?:gate|water|river|dam|spillway|flow)\w*/i, gPiles: /\b(?:pile|mud|sand|clay|dam|stand|rock|ground)\w*/i,
  gSilt: /\b(?:soil|sand|mud|silt|river|water|land)\w*/i, gChannel: /\b(?:river|channel|water|path|course|bed|way|sea)\w*/i,
  gJoint: /\b(?:plate|rivet|bolt|joint|weld|steel|load|thin|gusset)\w*/i, gTank: /\b(?:tank|molasses|wall|seam|rivet|leak|steel|pressure|gallons)\w*/i,
  gReport: /\b(?:report|letter|memo|study|concluded|found|warned|warning|recommended|commission)\w*/i,
  gPlace: /\b(?:river|canyon|town|city|valley|county|miles?|bay|sound)\b/i, gMessage: /\b(?:warn|message|word|call|wire|telegraph|report|sent|told)\w*/i,
  gSplit: /\b(?:water|percent|river|share|flow)\w*/i, gWell: /\b(?:well|drill|mud|cement|casing|pipe|rock|oil|gas|bottom)\w*/i, gRoute: /\b(?:miles?|river|down|valley|water|town)\b/i,
});

/** Words too common to show that two sentences speak of one thing. */
const COMMON = /^(?:that|this|these|those|there|their|they|them|then|than|with|from|into|onto|over|under|about|after|before|would|could|should|were|was|have|been|what|when|where|which|while|because|every|each|some|more|most|much|many|other|only|just|also|still|even|back|down|first|second|next|last|long|large|little|same|very|made|make|took|take|come|came|went|going|years?|time|days?|people|thing|things|place|never|nothing|something|nobody|called|knew|know|story|feet|foot|miles?|percent|about|around|almost|nearly)$/i;
const content = (/** @type {string} */ t) => new Set((t.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !COMMON.test(w)).map((w) => w.replace(/(?:ing|ed|es|s)$/, "")));
/** Where the story leaves the idea it was on: a question, another date or place in time, an announced new subject. */
const TURN = /\?["”']?$|^(?:(?:and|but|so),? )?(?:in|by|on|after|before|during) (?:the )?(?:\d{4}\b|\w+ of \d{4}|(?:january|february|march|april|may|june|july|august|september|october|november|december)\b|nineteen|eighteen|twenty)|^(?:here is|this is|meanwhile|today|tonight|years later|now,|there (?:was|is) (?:one|a|another) (?:man|woman)|a generation|then came)\b/i;

/**
 * The one new thing a sentence brings to a drawing that stays: a figure with its unit, or a name of two words or more; in the voice's words.
 * @param {string} t
 */
export function brings(t) {
  const figure = re(String.raw`\b(?:(?:about|nearly|almost|more than|less than|at least|over|only|some|around) )?(?:${NUMBER})(?: (?:hundred|thousand|million|billion))?(?: of)? (?:percent|(?:square |cubic )?(?:feet|foot|miles?|meters?)|inches|inch|kilometers?|tons?|pounds|gallons|barrels|gates|piles|bolts|rivets|eyebars|floors|stories|homes|houses|people|workers|places|days|hours|minutes|months|weeks|megawatts|degrees)\b`).exec(t);
  if (figure && !/\b(?:tenth|half|quarter|third|hundredth|fraction|part) of $/i.test(t.slice(0, figure.index))) {
    const verb = /\b(?:dropped|rose|fell|sank|grew) $/i.exec(t.slice(0, figure.index))?.[0] ?? "", way = /^ (?:deep|wide|long|high|tall|thick|below|above)\b/i.exec(t.slice(figure.index + figure[0].length))?.[0] ?? "";
    return verb + figure[0] + way;
  }
  const name = /(?<=[a-z,;] )(?:the )?((?:[A-Z][a-z]+\.? (?:of |de )?){1,3}[A-Z][a-z]+)\b/.exec(t)?.[1] ?? "";
  return /^(?:The|A|An|But|And|So|If|In|On|By|At) /.test(name) || name.length > 34 ? "" : name;
}

const FOLK = "(?:people|men|women|workers|children|residents|passengers|sailors|miners|families|guests|students|victims)";
const COUNT = new RegExp(`\\b(?:(?:about|nearly|almost|more than|at least|over|some) )?(${NUMBER}) (?:(?:other|more) )?(${FOLK})\\b`, "i");

/** A number of people the sentence states. "One of the people" and "a few men" are no count. @param {string} t */
export function counts(t) {
  const m = COUNT.exec(t);
  if (!m || /^(?:a|an|one|half)$/i.test(m[1].trim())) return null;
  const n = amount(m[1]);
  // On the screen the number in figures, with the voice's own "about".
  const hedge = /^(about|nearly|almost|more than|at least|over|some)\b/i.exec(m[0])?.[1].toLowerCase();
  return n >= 2 && n <= 500000 && Number.isInteger(n) ? { at: m.index, n, value: `${hedge ? `${hedge} ` : ""}${n.toLocaleString("en-US")} ${m[2].toLowerCase()}` } : null;
}

/** A time of day, else a date. */
function when(/** @type {string} */ t) {
  const c = clocked(t);
  const said = c ? t.slice(c.at, c.at + 60) : "", part = /\bmorning\b|\ba\.m\.|\d ?am\b/i.test(said) ? "am" : /\b(?:afternoon|evening)\b|\bp\.m\.|\d ?pm\b|\bat night\b/i.test(said) && !(/\bat night\b/i.test(said) && c.h < 7) ? "pm" : "";
  if (c) return { scene: "gClock", a: "at", at: c.at, g: { h: c.h, m: c.m, value: c.value, part } };
  const d = dateSaid(t);
  return d ? { scene: "gDate", a: "at", at: d.at, g: { year: d.year, day: d.day } } : null;
}

/** What one sentence shows: null for none. @param {string} text @param {string} whole the story, for what the sentence leaves unsaid */
export function sentenceShows(text, whole) {
  if (UNSURE.test(text) || ASIDE.test(text)) return null;
  for (const r of RULES) {
    const m = r.re.exec(text);
    if (!m || r.need && !r.need.test(text) || r.film && !r.film.test(whole)) continue;
    const clause = text.slice(0, m.index).split(/[,;:]| but | and /).pop() ?? "";
    if (!r.neg && (DENIED.test(clause) || DENIED.test(m[0]))) continue;
    return { scene: r.scene, a: r.a, at: m.index, g: r.g?.(text, m, whole) ?? {} };
  }
  if (DENIED.test(text)) return null;
  const folk = counts(text);
  return chain(text) ?? counted(text, whole) ?? (folk ? { scene: "gPeople", a: "count", at: folk.at, g: { n: folk.n, value: folk.value } } : when(text));
}

/** Who a dated line says did it: a body or a person's name, in the voice's words. */
const ACTOR = /(?<![A-Z][a-z]+ )\b(Congress|(?:Army )?Corps of Engineers|Bureau of Reclamation|NTSB|BP|Transocean|Halliburton|(?:Chemical Safety|Safety) Board|(?:grand )?jury|(?:the )?(?:state|county|city|court|company|commission|board)(?= (?:\w+ )?(?:ordered|decided|approved|chose|voted|concluded|reported|passed|built|announced|opened|closed|hired|refused|found|ruled|agreed|signed|began|finished|took))|(?:(?:Captain|Senator|President|Governor|General|Doctor|Professor|Engineer) )?[A-Z][a-z]+(?: [A-Z]\.)? [A-Z][a-z]+(?= (?:cut|built|chose|designed|ordered|decided|wrote|published|finished|warned|concluded|bought|drew|mapped|signed)\b))/;
export function actor(/** @type {string} */ t) {
  const who = ACTOR.exec(t)?.[1]?.replace(/^the /, "") ?? "";
  return /^(?:The|But|And|So|In|On|By|At|It|New|Old|Lake|Low|Red) /.test(who) || who.length > 26 ? "" : who.charAt(0).toUpperCase() + who.slice(1);
}
/** What the dated line says happened, as one of the pictures the timeline can draw: "" when none fits. */
const DEEDS = /** @type {[string, RegExp][]} */ ([
  ["fire", /\b(?:fire|burn\w*)\b/i], ["cut", /\b(?:cut|dug|dig\w*|excavat\w*|canal)\b/i], ["law", /\b(?:congress|law|laws|act|authori[sz]\w*|ordered|voted|ruled|court|jury|charges|standards)\b/i],
  ["paper", /\b(?:report\w*|study|memo|letter|concluded|findings|warned|published|plans?|drawings)\b/i], ["fall", /\b(?:collaps\w*|failed|fell|broke|burst|flood\w*|demolish\w*|destroyed|disaster)\b/i],
  ["build", /\b(?:built|build\w*|finished|completed|opened|construct\w*|bought|chartered)\b/i],
]);
export const deed = (/** @type {string} */ t) => DEEDS.find(([, x]) => x.test(t))?.[0] ?? "";
/** What one line puts on the story's timeline: its year (the sentence must give it), who, and a share if it states one. */
export function timelineEntry(/** @type {string} */ t) {
  const d = UNSURE.test(t) || /\?["”']?$/.test(t) || /\b(?:would|could|might|may|next|if)\b/i.test(t) ? null : dateSaid(t);
  if (!d) return null;
  const share = /\b(\d{1,2}|100) percent\b/.exec(t);
  return { year: d.year, who: actor(t), deed: deed(t), share: share && !/\b(?:less|more|about|under|over) than\b|\b(?:chance|probability)\b/i.test(t) ? Number(share[1]) : 0 };
}

/**
 * The general drawings of a film, as sequences for `applySequences`: sentences that show the same thing one after another share one
 * drawing; nothing stands where another explanation already is.
 * @param {any[]} words @param {{ taken?: { start: number, end: number }[], topic?: string, drawings?: any[], facts?: string,
 *   refused?: any[] }} [o] `drawings`: what the script's visuals file names per sentence, taken before the rules
 */
export function planGeneral(words, o = {}) {
  const S = wordSentences(words);
  const whole = `${o.topic ?? ""} ${S.map((s) => s.text).join(" ")}`;
  const timeAt = (/** @type {any} */ s, /** @type {number} */ index) => (s.words.find((/** @type {any} */ k) => k.from + k.text.length > index) ?? s.words[0]).start;
  let aside = 0;
  const own = namedDrawings(o.drawings ?? [], S, o.facts ?? "");
  // A shot the visuals file names stays on its own line; the story does not take the same one a second time.
  const byItself = new Set([...own.told.values()].filter((d) => d.failure).map((d) => `${d.failure.sequence} ${d.failure.shot}`));
  o.refused?.push(...own.refused);
  const drawn = S.map((s, i) => {
    // "Think of a pipe that freezes": what follows is still about the pipe.
    if (ASIDE.test(s.text)) { aside = 2; return null; }
    if (aside > 0) { aside -= 1; return null; }
    if (!own.told.get(i)?.failure && (o.taken ?? []).some((x) => s.start < x.end + GENERAL.gap && x.start < s.end + GENERAL.gap)) return null;
    const named = own.told.get(i);
    if (named) {
      if (named.scene === "none") return null;
      const cues = named.actions.map((/** @type {any} */ x) => ({ a: x.a, index: s.text.toLowerCase().indexOf(String(x.word).toLowerCase()) }));
      // What the story's tank or wave holds, when the line does not say it: the same reading the rules make of the whole story.
      const stuff = /^g(?:Tank|Flood)$/.test(named.scene) && !named.g?.stuff && /\bmolasses\b/i.test(whole) ? { stuff: "Molasses" } : {};
      return { scene: named.scene, a: cues[0].a, at: cues[0].index, g: { ...stuff, ...named.g }, cues, named: true, failure: named.failure };
    }
    // The moment of a failure this story's own cause tells takes its stored 3D shot by itself, once each.
    const stored = failureByItself(s.text, `${o.facts ?? ""}\n${whole}`);
    if (stored && !byItself.has(`${stored.sequence} ${stored.shot}`)) {
      byItself.add(`${stored.sequence} ${stored.shot}`);
      const { sequence, shot, scene, a, at, g } = stored;
      return { scene, a, at, g, cues: [{ a, index: at }], failure: { sequence, shot } };
    }
    return sentenceShows(s.text, whole);
  });
  // A stored cutaway that says the same thing plays in place of the flat drawing (render/cutaway-clips.mjs).
  const told = withCutaways(drawn, S, `${whole} ${o.facts ?? ""}`);
  // "none" in the file: this line stays a photograph, and no drawing runs on over it.
  const photo = (/** @type {number} */ k) => own.told.get(k)?.scene === "none";
  /** @type {any[]} */ const out = [];
  /** @type {number[]} */ const years = [];
  /** @type {{ kind: string, year: number }[]} */ const papers = [];
  /** @type {Record<string, number>} */ const seen = {};
  const free = (/** @type {number} */ a, /** @type {number} */ b) => !(o.taken ?? []).some((x) => a < x.end + GENERAL.gap && x.start < b + GENERAL.gap);
  for (let i = 0; i < S.length; i += 1) {
    const first = told[i];
    if (!first) continue;
    let last = i;
    const alone = Boolean(first.failure) || /^g(?:Size|Bars|Time|Chain|Date|Clock|People)$/.test(first.scene);
    for (let j = i + 1; !alone && j < S.length; j += 1) {
      if (photo(j) || S[j].end - S[i].start > GENERAL.most || !free(S[j].start, S[j].end)) break;
      const t = told[j];
      if (t?.failure) break;
      if (t && t.scene === first.scene) { last = j; continue; }
      if (t || S[j].end - S[last].end > GENERAL.quiet) break;
    }
    /** @type {any[]} */ const cues = [];
    /** @type {any} */ const g = {};
    for (let k = i; k <= last; k += 1) {
      const t = told[k];
      if (!t) continue;
      for (const [key, v] of Object.entries(t.g)) if ((v || v === 0) && (g[key] === undefined || g[key] === "")) g[key] = v;
      for (const c of t.cues?.slice(1) ?? []) if (!cues.some((q) => q.a === c.a)) cues.push({ a: c.a, at: timeAt(S[k], c.index) });
      if (!cues.some((c) => c.a === t.a)) cues.push({ a: t.a, at: timeAt(S[k], t.at) });
      if (t.second !== undefined) {
        cues.push({ a: "b", at: Math.max(timeAt(S[k], t.second), cues[0].at + .8) });
        if (t.g.steps?.length > 2) cues.push({ a: "c", at: cues[cues.length - 1].at + 1.4 }, { a: "d", at: cues[cues.length - 1].at + 2.8 });
      }
    }
    cues.sort((a, b) => a.at - b.at);
    const start = S[i].start;
    if (first.scene === "gStops") {
      g.stops = [];
      for (let k = i; k <= last; k += 1) for (const name of told[k]?.g.stops ?? []) if (g.stops.length < 6 && !g.stops.some((/** @type {any} */ q) => q.name === name)) g.stops.push({ name, at: +(timeAt(S[k], Math.max(0, S[k].text.indexOf(name))) - start).toFixed(2) });
      // One place is not a route.
      if (g.stops.length < 2) { i = last; continue; }
    }
    // A dated line starts a history: the dated lines after it go on the same timeline, with at most one undated line of the same matter between.
    /** @type {any[]} */ const events = [];
    // A dated line the file names keeps the file's who and deed.
    const entry = (/** @type {number} */ k) => (told[k]?.named ? { year: told[k].g.year, who: told[k].g.who ?? "", deed: told[k].g.deed ?? "", share: told[k].g.share ?? 0 } : timelineEntry(S[k].text));
    const head = first.scene === "gDate" ? entry(i) : null;
    if (head) {
      events.push({ ...head, at: 0 });
      const matter = content(S[i].text);
      for (let j = i + 1, bare = 0; j < S.length && events.length < 4; j += 1) {
        const s = S[j];
        if (photo(j) || s.end - start > GENERAL.more || told[j] && told[j].scene !== "gDate" || !free(s.start, s.end) || ASIDE.test(s.text) || /\?["”']?$/.test(s.text)) break;
        const e = entry(j), words = content(s.text);
        if (e) { if (!events.some((q) => q.year === e.year)) events.push({ ...e, at: +(timeAt(s, 0) - start).toFixed(2) }); last = j; bare = 0; }
        else if (bare++ || ![...words].some((w) => matter.has(w)) && !/^(?:it|that|this|they|he|she|so|the)\b/i.test(s.text)) break;
        for (const w of words) matter.add(w);
      }
      g.events = events;
    }
    // The voice goes on about the same thing: the drawing goes on too, on a new camera.
    for (let j = last + 1; !alone && j < S.length; j += 1) {
      const s = S[j];
      if (photo(j) || told[j] || S[j].end - start > GENERAL.stay || !free(s.start, s.end) || ASIDE.test(s.text) || /\?["”']?$/.test(s.text)) break;
      if (!STILL[first.scene]?.test(s.text) && !/^(?:and |but |so )?(?:it|that|this|they|each|both|then)\b/i.test(s.text)) break;
      last = j;
    }
    // The same idea is still being told and each sentence gives something to add: the drawing stays and takes it on.
    /** @type {{ at: number, text: string }[]} */ const notes = [];
    const idea = content(S.slice(i, last + 1).map((s) => s.text).join(" "));
    for (let j = last + 1, bare = 0; !alone && j < S.length; j += 1) {
      const s = S[j];
      if (photo(j) || told[j] || s.end - start > GENERAL.more || !free(s.start, s.end) || ASIDE.test(s.text) || TURN.test(s.text)) break;
      const words = content(s.text);
      if (![...words].some((w) => idea.has(w)) && !STILL[first.scene]?.test(s.text) && !/^(?:it|that|this|they|each|both)\b/i.test(s.text)) break;
      const add = brings(s.text);
      if (!add) { for (const w of words) idea.add(w); if (STILL[first.scene]?.test(s.text)) { bare = 0; last = j; } else if (bare++) break; continue; }
      bare = 0; last = j;
      for (const w of words) idea.add(w);
    }
    // What each sentence the drawing stays through adds to it: its figure or its name, on the word that says it.
    for (let k = i + 1; !alone && k <= last; k += 1) {
      const add = told[k] ? "" : brings(S[k].text);
      if (add && !notes.some((n) => n.text === add)) notes.push({ at: timeAt(S[k], S[k].text.indexOf(add)), text: add });
    }
    if (notes.length) g.notes = notes.map((n) => ({ at: +(n.at - start).toFixed(2), text: n.text }));
    // A short sentence lends the drawing the next quiet seconds, so that it can be read.
    let end = S[last].end;
    const next = told.findIndex((t, k) => k > last && t), limit = Math.min(next < 0 ? Infinity : S[next].start - GENERAL.gap, ...(o.taken ?? []).filter((x) => x.start >= end).map((x) => x.start - GENERAL.gap));
    if (end - start < GENERAL.least + 1) end = Math.max(end, Math.min(start + GENERAL.least + 1, limit, S[photo(last + 1) ? last : Math.min(last + 1, S.length - 1)].end));
    // A year, a time, a count or a size is a picture of a number: never two of them near each other, and one kind not twice in a minute.
    const crowded = NUMBERS.test(first.scene) && !(g.events?.length > 1) && out.some((q) => NUMBERS.test(q.scene) && start - q.end < (q.scene === first.scene ? GENERAL.sameNumber : GENERAL.anyNumber));
    if (end - start >= GENERAL.least && !crowded) {
      const visit = (seen[first.scene] = (seen[first.scene] ?? 0) + 1) - 1;
      if (first.scene === "gDate") { years.push(g.year); g.years = [...new Set(years)].slice(-6); }
      // The papers the story has named so far stay on the line, each with its own date.
      if (first.scene === "gReport") { papers.push({ kind: g.kind, year: g.year ?? 0 }); g.before = papers.slice(-4, -1); }
      // A year, a time and a count each have more than one picture: taken in turn, so the next one never looks like the last.
      g.look = visit % 3;
      out.push({ ...(first.failure ? { failure: first.failure } : {}), scene: first.scene, start, end, holes: [], cues, marks: [...S.slice(i + 1, last + 1).map((s) => s.start), ...cues.map((c) => c.at - 0.15)], text: S.slice(i, last + 1).map((s) => s.text).join(" "), general: true, facts: { g, visit } });
    }
    i = last;
  }
  return out;
}
