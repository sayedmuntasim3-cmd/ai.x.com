/**
 * Pictures of the days after an accident, and the lines they are right for. An archive holds far more of them than of the thing that
 * failed: the Deepwater film (run 51461947355, 24 Dec 2026) showed protests, bird kennels, clean-up crews and meetings under the cement,
 * the pressure test and the men on the rig. Used where pictures are chosen (render/asset-rank/rerank.mjs) and once more on the finished
 * plan (render/after-pictures.mjs). Pure.
 */

/**
 * What a picture of the days after shows, by its own title, and the words of a line it is right for. The first that fits decides.
 * @type {{ kind: string, shows: RegExp, line: RegExp }[]}
 */
export const AFTER = [
  { kind: "protest", shows: /\b(protest\w*|demonstrat(?:ion|ors?)|boycott\w*|picket\w*|march(?:ers)? against|mock graveyard|big problem|dollar over life|drill spill kill|procession|rally|rallies|action \d{2,}|no \w+ (?:on|in) our|(?<!(?:warning|road|traffic|danger|stress|vital|street) )signs(?! of))\b/i,
    line: /\b(protest\w*|angr?y|anger|outrag\w*|boycott\w*|demonstrat\w*|the public|blamed?|guilty|plea\w*|penalt\w*|settle\w*|lawsuits?|sued|who would pay|responsible)\b/i },
  // A drawing of somebody's opinion, and the paperwork of the years after: neither shows what happened.
  { kind: "cartoon", shows: /\b(cartoons?|caricatures?|memes?)\b/i, line: /\bcartoon\w*\b/i },
  { kind: "later studies", shows: /\b(research initiative|program(?:me)? milestones|funding (?:milestones|timeline))\b/i,
    line: /\b(research\w*|scientists?|stud(?:y|ies)|funding|years (?:later|after))\b/i },
  // A model's chart of what a storm could do is no picture of what happened (USGS surge charts, run 53017194281).
  { kind: "forecast chart", shows: /\b(?:weather|storm|surge|hurricane) scenarios?\b/i, line: /\b(weather|storms?|surge|hurricanes?|forecasts?)\b/i },
  { kind: "wildlife", shows: /\b((?:marsh|shore|sea|water)?birds?|pelicans?|cormorants?|gannets?|egrets?|herons?|turtles?|dolphins?|wildlife|triage|kennels?|crabs?|crabbing|shrimp|day's catch|oiled habitat|starfish)\d?\b/i,
    line: /\b(birds?|seabirds?|seagulls?|egrets?|pelicans?|turtles?|dolphins?|wildlife|animals?|marsh\w*|fish\w*|shrimp\w*|oysters?|environment\w*|habitats?)\b/i },
  { kind: "officials", shows: /\b(meet(?:s|ing) with|(?:community|town|press) meeting|hearings?|oath|testif\w*|president|obama|senators?|secretary|governor|administrator|speaker|napolitano|air force one|coordinator|coordinating|liaison|planning (?:team|lead|section)|rostering|analysts?|briefing|paperwork|conversations? about|voice concerns?|concerned residents|working into the night|reviewing data|data team|a lot at stake|fear for|media day|first time ics)\b|\bP\d{6}PS-\d+/i,
    line: /\b(commissions?|investigat\w*|inquir\w*|hearings?|president\w*|government\w*|agenc(?:y|ies)|regulat\w*|congress|panel|court|officials?|board found|safety board|scientists?|report|recommend\w*|rules|companies)\b/i },
  { kind: "clean-up", shows: /\b(clean(?:ed|ing)?[- ]?up|cleaned boom|decon\w*|sorbent|booms?|skimm\w*|tar ?balls?|globs|goo\b|beach\w*|dunes?|sampling|air monitoring|sandboni|plastic bags|waste|washing down|water (?:test\w*|sampl\w*)|sediment|shoreline|volunteers?|sandbag\w*|vessel of opportunity|new day's work|recovery effort|bon secour|hope for the best)\b/i,
    line: /\b(clean\w*|booms?|beach\w*|marsh\w*|shores?|shoreline|coasts?(?! guard)|dispersants?|slicks?|spill(?:s|ed)?|pollut\w*|towed|volunteers?|repair\w*|rebuil\w*|environment\w*|washed ashore|damage to the)\b/i },
];
/** The thing itself, whatever else the title says: the burning rig, the rescue, the machine on the sea floor. */
const ITSELF = /\b(on fire|explosion|rescue\w*|survivors?|blowout preventer|drilling (?:unit|rig|ship)|collapse\w*|breach\w*|wreck\w*|relief well|flares?|flaring)\b/i;
/** A file number says nothing of the picture; its caption does. */
const ONLY_A_NUMBER = /\b(photo essay|news photo|us navy) \d|^(?:flight \d+ \d+|\d[\d\s\w-]*\(\d+\)|[\w-]*\d{6}[\w-]*)/i;

/** What the picture shows of the days after, or null. @param {{ title?: string | null, sourceTitle?: string | null, caption?: string | null }} p @returns {typeof AFTER[number] | null} */
export function afterKind(p) {
  const title = String(p?.sourceTitle ?? p?.title ?? "").replace(/_/g, " ");
  const text = ONLY_A_NUMBER.test(title) ? `${title} ${String(p?.caption ?? "").slice(0, 400)}` : title;
  // A stock library's list of tags ("dam, spillway, bird, beach, water") names what may be in the picture, not what it is of.
  if (ITSELF.test(title) || title.split(",").length > 5) return null;
  return AFTER.find((a) => a.shows.test(text)) ?? null;
}

/** The kind of after-picture this is when the line speaks of no such thing, else "". @param {{ title?: string | null, sourceTitle?: string | null, caption?: string | null }} p @param {unknown} line */
export function offItsLine(p, line) {
  const kind = afterKind(p);
  return kind && !kind.line.test(String(line ?? "")) ? kind.kind : "";
}
