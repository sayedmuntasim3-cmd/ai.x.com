/**
 * A picture may not show a later state than its line's place in the story. The Deepwater film (run 53135727203, 1 Jan 2027) had 96 shots
 * of the slick and the clean-up and 9 of the burning rig under lines about the days and hours before the blast, and officials, responders
 * and protesters under the crew's night. The story has three places: before it happens, while it happens, and after; a picture has the
 * same three. Used on the finished plan (render/story-time.mjs). Pure.
 */
import { afterKind } from "./after-event.mjs";

/** The opening tells the end first; its pictures are free. */
export const OPENING = 60;

/** The sentence in which it happens: a past-tense event, not a warning of one. */
const HAPPENS = /\b(?:ignited|exploded|blew (?:up|apart)|(?:the )?(?:first )?explosion (?:threw|tore|ripped)|collapsed|gave way|burst (?:open|through)|breached|came (?:crashing )?down|broke (?:apart|in two|loose)|(?:dam|levee|bridge|span|tower|roof|wall|building|walkway)\b[^.?]{0,30}\b(?:failed|fell|let go))\b/i;
const NOT_YET = /\b(?:if|would|could|might|may|never|not|until|before|later|had|years?|earlier|another)\b/i;
/** The first sentence that tells of what followed: from here the story does not go back. */
const FOLLOWED = /\b(?:spill\w*|slick|gush\w*|clean(?:ed|ing)?[- ]up|investigat\w*|inquir\w*|commission|salvage\w*|aftermath|rebuil\w*|lawsuits?|in the (?:days|weeks|months) (?:that followed|after))\b/i;

/** @param {any[]} captions @returns {{ start: number, end: number, text: string }[]} whole sentences */
function sentences(captions) {
  const out = []; let text = "", start = 0, end = 0;
  for (const c of captions ?? []) {
    // A caption often ends one sentence and begins the next ("on ropes. At 1155 ..."), so it is read word by word.
    const words = c.words?.length ? c.words : String(c.text).split(/\s+/).filter(Boolean).map((w) => ({ text: w, start: c.start, end: c.end }));
    for (const w of words) {
      if (!text) start = Number(w.start ?? c.start);
      text += `${text ? " " : ""}${w.text}`;
      end = Number(w.end ?? c.end);
      if (/[.?!]["')\]]?$/.test(w.text)) { out.push({ start, end, text }); text = ""; }
    }
  }
  if (text) out.push({ start, end, text });
  return out;
}

/** @type {Record<string, number>} */
const ONES = { oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
/** @type {Record<string, number>} */
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** The first year the narration says, in digits or words ("twenty ten"), or null. @param {string} text */
export function firstYear(text) {
  const words = Object.keys({ ...ONES, ...TENS }).join("|");
  const re = new RegExp(`\\b(1[89]\\d\\d|20\\d\\d)\\b|\\b(eighteen|nineteen|twenty)[ -](${words})(?:[ -](${words}))?\\b`, "i");
  const m = re.exec(String(text ?? ""));
  if (!m) return null;
  if (m[1]) return Number(m[1]);
  const century = m[2].toLowerCase() === "eighteen" ? 1800 : m[2].toLowerCase() === "nineteen" ? 1900 : 2000;
  const a = m[3].toLowerCase(), b = m[4]?.toLowerCase();
  const rest = a in TENS ? TENS[a] + (b && b in ONES && ONES[b] < 10 ? ONES[b] : 0) : a === "oh" ? ONES[b ?? "oh"] ?? 0 : ONES[a];
  return century + rest;
}

/** Where it happens and where what followed begins, as sentence numbers of `s`. @param {{ text: string }[]} s @param {number} from */
function turns(s, from) {
  const event = s.findIndex((x, i) => i >= from && HAPPENS.test(x.text) && !NOT_YET.test(x.text));
  if (event < 0) return { event, after: -1 };
  const after = s.findIndex((x, i) => i > event && FOLLOWED.test(x.text));
  return { event, after: after < 0 ? s.length : after };
}
const plain = (/** @type {string} */ t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 40);

/**
 * Where the story turns. Null times for a film in which nothing is said to happen: then no picture is held back by its time.
 * `whole`: the full script, when the captions are only a part of it (a test of a few minutes): the part is placed in the story.
 * @param {any[]} captions @param {string} [whole] @returns {{ eventAt: number | null, afterAt: number | null, year: number | null, old?: boolean }}
 */
export function storyTimes(captions, whole = "") {
  const s = sentences(captions);
  const end = Number(s.at(-1)?.end ?? 0);
  const all = whole ? sentences(whole.split(/(?<=[.?!]["')\]]?)\s+|\n\s*\n/).map((text) => ({ start: 0, end: 0, text: text.trim() })).filter((c) => c.text)) : s;
  const year = firstYear(all.slice(0, 40).map((x) => x.text).join(" "));
  // A story of long ago: no year of our own age is told beside it at the start ("built in 1928, it fell in 2007" is not one).
  const old = year !== null && year < OLD_STORY && all.slice(0, 40).every((x) => (firstYear(x.text) ?? 0) < OLD_STORY);
  const age = old ? { old } : {};
  // Not in the first fifth: there a collapse is the opening's, or an older story told for comparison.
  const from = whole ? Math.floor(all.length * 0.2) : s.findIndex((x) => x.start >= Math.max(OPENING, end * 0.2));
  const t = turns(all, from < 0 ? all.length : from);
  if (t.event < 0) return { eventAt: null, afterAt: null, year, ...age };
  if (!whole) return { eventAt: s[t.event].start, afterAt: s[t.after]?.start ?? end, year, ...age };
  // The part's sentences, found in the whole: its first sentence at or past a turn is where the part turns.
  const where = s.map((x) => ({ start: x.start, at: all.findIndex((y) => plain(y.text) === plain(x.text)) })).filter((x) => x.at >= 0);
  if (!where.length) return { eventAt: null, afterAt: null, year, ...age };
  const at = (/** @type {number} */ turn) => where.find((x) => x.at >= turn)?.start ?? end + 1;
  return { eventAt: at(t.event), afterAt: at(t.after), year, ...age };
}

/** The thing burning, falling or just fallen, with the people taken out of it. */
const DURING = /\b(?:flood(?:ed|ing|waters?)?(?! (?:control|gates?|plain))|on fire|burning|flames?|explosion|fire ?boats?|rescu\w+|survivors?|collaps(?:e|ed|ing)|wreck(?:age)?|rubble|debris|breach(?:ed)?)\b/i;
/** What only exists afterwards, whatever its date. */
const LATER = /\b(?:controlled (?:burn|fire|oil)|oil spill|spill response|slick|oiled|skimm\w+|(?:containment|floating|absorbent) (?:boom|barrier|dome|chamber)s?|clean[- ]?up|dispersant|relief well|capping|tar ?balls?|responders?|command post|recovery effort|salvage|memorial|anniversary|investigat\w*|hearings?|press conference|fishing closure|satellite|from space|modis|meris|wildlife|pelicans?|gannets?|turtles?|modeled scenarios|trajector\w+)\b/i;
/** Harm a place can still show years later: a later photograph is "afterwards" only with one of these, else it is a view of the place. */
const HARM = /\b(?:damaged?|destroyed|disaster|aftermath|failure|failed)\b/i;
/** The picture says itself that it is from before. */
const EARLIER = /\b(?:before (?:the )?(?:construction|collapse|failure|flood|disaster|fire)|before it (?:broke|burst|failed|collapsed|fell)|under construction|during construction|being built)\b/i;
const DRAWN = /\b(?:diagram|schematic|drawing|figure|cutaway|cross[- ]section|plan of|map of)\b/i;
/** A photograph taken while the thing was still failing, by its own title. */
const FAILING = /\b(?:dam break|embankment leak)\b/i;
/** A story from before this year, shown by a photograph of so many years later (a new bridge, today's river), shows another time. */
const OLD_STORY = 1950, MUCH_LATER = 40;
const OF_TODAY = /\b(?:today|nowadays|to this day|still (?:stands?|there|be seen|visible)|memorial|museum|years later|a century later|visitors?|modern|historical marker)\b/i;
const EXPLICIT_DATE = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\.? \d{1,2},? ((?:19|20)\d\d)\b|\b((?:19|20)\d\d)-\d\d-\d\d\b/i;

/** 0 could be from before, 1 the event itself, 2 afterwards. @param {any} p a picture's record @param {number | null} year the event's */
export function pictureStage(p, year) {
  const title = String(p?.sourceTitle ?? p?.title ?? "").replace(/_+/g, " ");
  const caption = String(p?.caption ?? "").slice(0, 400);
  const text = `${title} ${caption}`;
  const made = p?.aiGenerated || p?.library || p?.kind === "report-figure" || DRAWN.test(title);
  if (/\b(?:satellite|modis|meris)\b/i.test(text) && !made) return 2;
  if (DURING.test(title) && !LATER.test(title)) return 1;
  if (LATER.test(made ? title : text)) return 2;
  if (made) return 0;
  // A stock library's list of tags is of no day.
  if (title.split(",").length > 5 || !year) return 0;
  if (EARLIER.test(text)) return 0;
  const m = EXPLICIT_DATE.exec(text);
  const dated = m ? Number(m[1] ?? m[2]) : Number(/^\d{4}/.exec(String(p?.year ?? ""))?.[0] ?? 0);
  // The archive's year is often the upload's; a month and an earlier year in its own words is the truer date.
  const old = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december),? ((?:19|20)\d\d)\b/i.exec(text);
  if (old && Number(old[1]) < year) return 0;
  if (dated > year) return HARM.test(text) ? 2 : 0;
  if (dated !== year) return 0;
  return FAILING.test(title) && !/\bafter\b/i.test(text) ? 1 : 2;
}

/** A much later photograph in an old story, under a line that does not speak of today. @param {any} p @param {string} title @param {string} line @param {{ year: number | null, old?: boolean }} times */
function ofAnotherAge(p, title, line, times) {
  const year = times.year;
  if (!times.old || !year || p?.aiGenerated || p?.library || p?.kind === "report-figure" || DRAWN.test(title) || /\bmaps?\b/i.test(title)) return false;
  if (Number(/^\d{4}/.exec(String(p?.year ?? ""))?.[0] ?? 0) < year + MUCH_LATER) return false;
  // A title that names a year of the story's time is a picture of that time, sent in later.
  if ([...title.matchAll(/\b(1[789]\d\d|20\d\d)\b/g)].some((m) => Number(m[1]) < year + MUCH_LATER)) return false;
  return !OF_TODAY.test(line);
}

/** Words of a line that name the event itself. */
const SAYS_DURING = /\b(?:flood\w*(?! control)|burn\w*|on fire|flames?|ignited|exploded|explosions?|collaps\w+|wreck\w*|rubble|debris|rescue\w*|survivors?)\b/i;
/** Words of a line that name what followed, for a picture of no particular kind. */
const SAYS_LATER = /\b(?:spill\w*|slick|clean(?:ed|ing)?[- ]up|responders?|memorial|salvage)\b/i;
const INQUIRY = /\b(?:commission|hearings?|testif\w*|inquiry|inquest)\b/i;
/** Opinion and curiosities: only the sentence that names them. */
const NAMED_ONLY = [
  { kind: "protest", shows: /protest/i, line: /\b(?:protest\w*|demonstrat(?:ion|ors?|ed)|boycott\w*|rall(?:y|ies)|angry|anger|outrage\w*)\b/i },
  // Reporters and their cameras are not what a line speaks of, unless it speaks of them or of what was told to them.
  { kind: "press", titleOnly: true, shows: /\b(?:media (?:photograph\w*|interview\w*|gather\w*)|(?:press|news) (?:conference|briefing)|press photographers?|photographers photograph\w*)\b/i,
    line: /\b(?:press|reporters?|media|journalists?|news|briefing|conference|president|officials?|announc\w+)\b/i },
  // A map shows where; a flood map shows a flood.
  { kind: "flood-map", titleOnly: true, shows: /\b(?:inundation |flood (?:hazard |zone )?)map\b/i, line: /\b(?:flood\w*|surge|inundat\w+)\b/i },
  { kind: "map", titleOnly: true, shows: /\bmap\b/i, line: /\b(?:maps?|miles?|coast\w*|shore\w*|spread\w*|area|region|waters?|gulf|river|valley|town|city|county|state|north|south|east|west|louisiana|mississippi|alabama|florida|texas)\b/i },
  { kind: "cartoon", shows: /\b(?:cartoons?|caricatures?)\b/i, line: /\bcartoon\w*\b/i },
  { kind: "airship", shows: /\b(?:airship|blimp|zeppelin|dirigible)\b/i, line: /\b(?:airship|blimp|zeppelin|dirigible)\b/i },
  { kind: "machine", shows: /^\s*(?:excavator|bulldozer|demolition)\b/i, line: /\b(?:excavat\w*|bulldoz\w*|demoli\w*)\b/i },
];

/** A record that says whose face it is: "<Name> testifies", "<Name> sworn in", "portrait of <Name>". The name's last word. */
const NAMES = /^(?:(?:Captain|Chief|Admiral|Senator|Dr\.?|Mr\.?|Ms\.?) )?((?:[A-Z][\w'.-]+ )+[A-Z][\w'-]+),? (?:testifies|testifying|testified|is sworn|sworn)\b|^[Pp]ortrait of (?:(?:Captain|Chief) )?((?:[A-Z][\w'.-]+ )+[A-Z][\w'-]+)/;
/** A report's drawing of the thing itself shows no moment; one of what was done afterwards does. */
const THING = /\b(?:wells?|rig|casing|cement|blowout preventer|machine|dam|bridge|tank|pipe|reactor|shaft|structure)\b/i;
const AFTERWARDS = /\b(?:burn\w*|fire|damaged?|spill\w*|capping|containment|relief|recover\w*|sunken|wreck\w*|collapsed?|after\w*)\b/i;
const WRECK = /\b(?:burned[- ]out|wreck\w*)\b/i;
const OF_THE_WRECK = /\b(?:wreck\w*|burned[- ]out|sank|sinking|went down|rolled over)\b/i;

/**
 * The three pictures of a later date that tell no lie under an earlier line, by what their own record says, else "".
 * @param {any} p a picture's record @param {string} line the whole sentence @param {number} place 0 before the event, 1 during, 2 after
 * @returns {"" | "named portrait" | "report drawing" | "the wreck"}
 */
export function exemptFromTime(p, line, place) {
  const title = String(p?.sourceTitle ?? p?.title ?? "").replace(/_+/g, " "), caption = String(p?.caption ?? "").slice(0, 250), said = String(line ?? "");
  const who = NAMES.exec(title);
  if (who) {
    const last = String(who[1] ?? who[2]).split(" ").at(-1) ?? "";
    if (new RegExp(`(?<![\\w'-])${last.replace(/[.]/g, "\\.")}(?![\\w-])`).test(said)) return "named portrait";
  }
  // A drawing by its own words, not a report's photograph and not "figure, page 1".
  if ((p?.origin === "report" || p?.kind === "report-figure") && /\b(?:diagram|schematic|drawing|cutaway|cross[- ]section)\b/i.test(`${title} ${caption}`)
    && THING.test(`${title} ${caption}`) && !AFTERWARDS.test(title)) return "report drawing";
  if (place >= 1 && WRECK.test(title) && OF_THE_WRECK.test(said)) return "the wreck";
  return "";
}

/**
 * Why this picture may not stand under this line, else "".
 * @param {any} p the picture's record (title or sourceTitle, caption, categories, year, kind) @param {string} line the whole sentence
 * @param {number} start the shot's second @param {ReturnType<typeof storyTimes>} times
 */
export function offItsTime(p, line, start, times) {
  const title = String(p?.sourceTitle ?? p?.title ?? "").replace(/_+/g, " ");
  const record = `${title} ${String(p?.caption ?? "").slice(0, 250)} ${(p?.categories ?? []).join(" | ")}`;
  const said = String(line ?? "");
  const named = NAMED_ONLY.find((n) => n.shows.test(n.titleOnly ? title : record));
  if (named && !named.line.test(said)) return named.kind;
  // In the opening too: the end told first is still that age.
  if (ofAnotherAge(p, title, said, times)) return "a picture of another age";
  if (times.eventAt === null || start < OPENING) return "";
  const place = start < times.eventAt ? 0 : start < Number(times.afterAt) ? 1 : 2;
  const stage = pictureStage(p, times.year);
  if (stage <= place || exemptFromTime(p, said, place)) return "";
  // Until the story has reached what followed, nothing of afterwards may stand, whatever office or agency the line mentions: the crew's night is not a press
  // conference. Only a line on the inquiry may show the inquiry itself.
  if (stage === 2 && place < 2) return INQUIRY.test(said) && INQUIRY.test(record) ? "" : "aftermath before it happens";
  // A line that looks ahead or back may show what it names; "hours before the explosion" names no explosion on screen.
  if (!/\bbefore\b/i.test(said)) {
    if (stage === 1 && SAYS_DURING.test(said)) return "";
    const kind = stage === 2 ? afterKind(p) : null;
    if (stage === 2 && (kind ? kind.line.test(said) : SAYS_LATER.test(said))) return "";
  }
  return stage === 1 ? "event before it happens" : "aftermath before it happens";
}
