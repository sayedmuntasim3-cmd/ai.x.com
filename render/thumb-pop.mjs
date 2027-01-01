/**
 * The film's thumbnails from its own MOMENTS (22 Dec 2026, docs/research/THUMBNAIL-STYLE.md section 9): three different
 * real pictures of the failure itself (run/moments.json, render/moments.mjs), each with a claim the film makes
 * (engine/src/thumb-claims.mjs), drawn by render/thumb-pop.py and measured against the channel's style. What cannot be
 * made here is left to the older hero path (render/voice-thumbnails.mjs), which is unchanged.
 */
import { execFile } from "node:child_process";
import { causeDetails } from "./cause-details.mjs";
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { inDigits } from "../engine/src/spoken-digits.mjs";
import { thumbClaims } from "../engine/src/thumb-claims.mjs";
import { scoreThumbnail } from "../engine/src/thumb-score.mjs";
import { isReplacement, ownNames, replacedStory } from "../engine/src/replaced-thing.mjs";
import { categoryWeights } from "../engine/src/thumb-winners.mjs";
import { checkThumbnailPlan, checkThumbnailWords } from "../engine/src/thumbnail-style.mjs";
import { filmThumbWords } from "../engine/src/packaging.mjs";
import { isDisaster } from "../engine/src/moments.mjs";
import { eventYear, pictureKind, topicKeys } from "../engine/src/thumb-variants.mjs";
import { sharpenModel } from "./sharpen/sharpen.mjs";
import { THUMBNAIL_STYLE } from "./thumbnails.mjs";
import { drawOwner } from "./thumb-owner.mjs";

const exec = promisify(execFile);
const DRAW = fileURLToPath(new URL("./thumb-pop.py", import.meta.url));
const PANEL = fileURLToPath(new URL("./thumb-panel.py", import.meta.url));
const MEASURE = fileURLToPath(new URL("./thumb-measure.py", import.meta.url));
const dataFile = (/** @type {string} */ n) => JSON.parse(readFileSync(new URL(`../engine/data/${n}`, import.meta.url), "utf8"));
/** The niche's own hits and weak films as numbers (no picture is kept). */
export const THUMB_REFERENCES = dataFile("thumb-references.json");
/** What YouTube's own Test & Compare taught so far about our categories (tools/thumb-winner.mjs); zero until it was used. */
const WEIGHTS = categoryWeights(dataFile("thumb-winners.json"));
/** Anton (SIL Open Font License, assets/fonts/OFL-Anton.txt): the tall, narrow letters that stay readable at phone size. */
const PANEL_FONT = fileURLToPath(new URL("./assets/fonts/Anton-Regular.ttf", import.meta.url));
const FONT = fileURLToPath(new URL("./assets/fonts/InterDisplay-Black.otf", import.meta.url));

/** The days after: true pictures of the event's name, but not of the thing failing (the clean-up flare that stood for the burning rig). */
const DAYS_AFTER = /\b(decon\w*|clean-?up|boom|skimm\w*|rostering|shoreline|flaring|volunteers?|assessment|hearings?|vigil|repairs?|reconstruction|(?:oil )?spill site)\b/i;
/** Oil burned on purpose weeks later is not the explosion (23 Dec, Deepwater): its smoke would tell the viewer something untrue. */
const ON_PURPOSE = /\b(?:controlled (?:oil )?(?:fire|burn)\w*|in[- ]situ burn\w*|burning gas|gas flares?|flaring|response efforts?|static kill|top kill|relief wells?)\b/i;
/** The oil on the sea is a calm blue picture: it comes after the thing that burned. */
const SPILL = /\b(?:oil spill|spilled oil|oil slick|polluted)\b/i;
const IT_BURNS = /\b(?:fire|burning|blaze|flames?)\b/i;
const IT_ITSELF = /\b(?:on fire|burning|explo\w+|sinking|collaps\w+|breach\w*)\b/i;

/**
 * What the picture itself shows. An agency's caption tells the whole story after its first sentence ("Vessels conduct skimming
 * operations ... near the site. The Deepwater Horizon ... exploded April 20"): the event told there, or after "following",
 * is not in the picture. Film 751 wore a clean-up ship as the failure for that word. Pure. @param {any} title
 */
export function inThePicture(title) {
  const all = String(title ?? "");
  const first = /^.{40,}?\w{4}\.(?=\s+[A-Z])/s.exec(all)?.[0] ?? all;
  return first.length > 60 ? first.replace(/(?<=.{25})\b(?:following|after|since|resulting from|caused by|in response to|near the site of)\b.*$/is, "") : first;
}

/** The picture's own title says that it shows the failure: the split spillway goes before the same dam on a calm day (Oroville). */
const SHOWS_IT = /\b(?:damaged?|disaster|split|erosion|collaps\w*|croll\w+|breach\w*|break|leak|fail(?:ed|ure)|wreck\w*|ruins?|on fire|burning|fire(?! (?:rescue|dep\w*|station|truck|engine|boat|chief))|explo\w+|debris|flooded|spillover|sinking|oscillations?|torsional)\b/i;
/** A photograph OF something that stands for the subject, never the subject: a toy lock from a trade fair, a medal of the dam's builders,
 * a queen's speech at the opening ("10 DEAD" stood on it). */
const STANDS_FOR_IT = /\b(?:scale model|(?<!3d )model(?! t\b)|miniature|replica|toy|lego|medals?|medallion|medagli\w*|coins?|stamps?|banknote|expo \d{4}|pavilion|souvenir|book cover|poster|mural|plans? (?:for|of)|statue|profile of|handbook|speech|queen|president|(?:prime )?minister|portrait|ceremony|unveiling|inauguration|remembers?|memorial|commemorat\w*|celebrat\w*)\b/i;

/**
 * The picture's title and, beside it, the name its archive filed it under. The topic banks give a picture a plain title of our own, and the
 * rules here read titles: "Two ships on deep blue water" hid "Gulf of Mexico Oil Spill (82)" and wore "HIDDEN FAULT"
 * (run 51879659143); "A flare against the sunset sky" hides "Flaring Operation". Pure.
 * @param {{ title?: string, page?: string }} m
 */
export function realName(m) {
  const title = String(m.title ?? "");
  let file = /\/wiki\/File:([^?#]+)/i.exec(String(m.page ?? ""))?.[1] ?? "";
  try { file = decodeURIComponent(file); } catch { /* an odd address keeps its signs */ }
  file = file.replace(/\.[a-z]{3,4}$/i, "").replace(/_/g, " ").trim();
  return !file || title.toLowerCase().includes(file.toLowerCase()) ? title : `${title} ${file}`.trim();
}

/** What a field of rubble loses to one broken thing anybody knows at a glance (`clear`, render/moments/look.py). The Johnstown film
 * (run 52797326835) wore "20 MILLION TONS" on a woodpile while the house with the tree through it stood last in its own moments. */
const SHAPELESS = 1.4;
/** What a picture gains when the broken thing is seen whole in it (`whole`, render/moments/look.py): Surfside from the air, the half still standing
 * beside the fallen half, lay behind three pictures of rubble (31 Dec). */
const SEEN_WHOLE = 1.4;
/** Under this (`hues`) a picture is one ink on tinted paper, however yellow: the stereo cards of 1889 went first for their colour. */
const ONE_INK = 6;
/** From here on (`clear`) one broken thing stands out. */
const AT_A_GLANCE = 0.7;
/** From here on the eyes (render/moments/look.py) call a picture drawn or printed, not photographed; see docs/WORK-LOG.md, 25 Dec. */
const DRAWN = 0.4;

/**
 * How good a moment is as a thumbnail's picture: sure to be the failure, in colour, large and with real contrast.
 * Black and white is worn by 1-3 % of the niche's thumbnails, so it is a last choice. Pure.
 * A picture the eyes hardly match with the failure (the toll plaza of the Tacoma bridge, `match` 0.24) comes after those that show it.
 * A frame of a small old film turns to paint when it is enlarged, so it comes after every photograph.
 * @param {any} m a moment of run/moments.json
 */
export function thumbRank(m) {
  const up = (/** @type {number} */ x, /** @type {number} */ top) => Math.min(Math.max(0, Number(x) || 0), top) / top;
  const name = realName(m);
  if (pictureKind({ title: name }) !== "photo" || postcard(m) || Number(m.drawn) >= DRAWN || ON_PURPOSE.test(name) || STANDS_FOR_IT.test(name) || (DAYS_AFTER.test(name) && !IT_ITSELF.test(inThePicture(m.title)))) return -1;
  // A photograph under 640 px is a smear at thumbnail size (Teton film 704, "A CRACK" from 350 px): a large one goes first.
  // One clear thing the eye lands on at once (the red car under the fallen bridge): what the niche's best have in common.
  // Not on a frame of small old film: its outline is as soft as the rest (Teton film 684: "A CRACK" on a 480-line frame beat a sharp photograph).
  const oldFilm = m.kind === "video" && Number(m.width) < 1000;
  const one = !oldFilm && Number(m.cutout?.sure) >= 0.5 && m.cutout.share >= 0.015 && m.cutout.share <= 0.4;
  // A yellowed print is no colour photograph: St. Francis film 750 put the whole, unbroken dam first for the brown of its paper (11.2).
  const grey = Number(m.colour) < 14 || Number(m.hues) < ONE_INK;
  // The larger that one thing stands, the better it reads on a phone: the crisp block and its wreck lost to a grey hillside.
  return Math.round((Number(m.score) + 8 * Math.max(0, Number(m.match) - 0.28) + 0.8 * up(m.width, 1600) + (grey ? 0 : 0.4 * up(m.colour, 45)) + 0.3 * up(m.contrast, 60) + (one ? 0.5 + 0.4 * up(m.cutout.share, 0.08) : 0) - (SPILL.test(name) && !IT_BURNS.test(inThePicture(m.title)) ? 1.2 : 0) + (SHOWS_IT.test(inThePicture(m.title)) ? 0.5 : 0) - (Number.isFinite(m.clear) ? SHAPELESS * (1 - m.clear) : 0) + (Number.isFinite(m.whole) ? SEEN_WHOLE * (m.whole - 0.5) : 0) - 3 * Math.max(0, Number(m.people) || 0) - (grey ? 0.75 : 0) - 14 * Math.max(0, Math.min(0.06, 0.28 - Number(m.match ?? 0.28))) - (oldFilm ? 0.6 : 0) - (m.cutout && Number(m.cutout.sure) < 0.1 ? 0.2 : 0) - (m.kind !== "video" && Number(m.width) < 640 ? 0.4 : 0)) * 1000) / 1000;
}

/** Another work of the same story: the aqueduct that the St. Francis Dam fed is not the dam. */
const OTHER_WORK = /\b(?:aqueduct|canal|penstocks?|power ?house|viaduct)\b/i;
/** The title itself says it was taken years later, with no year in it: "BSEE 10 Years After Deepwater Horizon", another rig's floor, wore "11 DEAD" (run 51698831831). */
const YEARS_ON = /\b(?:(?:\d+|one|two|three|four|five|ten|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|many|several)[ -](?:years?|decades?)[ -](?:after|later|since|on)|(?:a )?(?:decade|century)[ -](?:after|later|since|on)|(?:years?|decades?) (?:after|later)|anniversary)\b/i;
/** Its own title says that nothing has happened yet. */
const NOT_YET = /\b(?:before|prior to) (?:the |its |it )?(?:\d{4} )?(?:collaps\w*|fail\w*|flood|disaster|break|broke|breach|explosion|fire)\b/i;
/**
 * How far a picture is from the event's own hour. The St. Francis film (run 51416961984) wore a lump of concrete in dry
 * grass, photographed in 2006, three times over: it is in colour, and the photographs of March 1928 are not. In a film about a
 * failure, a picture whose title or date says it was made ten years later comes after those of its own time, and so does
 * another work of the same story. Never refused: Old River has only later ones. Pure.
 * @param {{ title?: string, page?: string, date?: string, colour?: number, license?: string }} m
 * @param {{ topic: string, year?: number | null, disaster?: boolean, replaced?: { year: number, nowFrom: number } | null }} o replaced: the thing fell and was built again (engine/src/replaced-thing.mjs)
 * An undated photograph on Commons of a thing that was built again is most often its replacement: on a thumbnail it may not wear the failure.
 * @returns {number} what to take off the picture's rank
 */
export function offTheHour(m, o) {
  if (!o.disaster) return 0;
  const title = realName(m);
  // The date of an old grey print is often the day it was scanned; a colour picture's date is its own.
  const years = (`${Number(m.colour) >= 9 ? m.date ?? "" : ""} ${title}`.match(/\b(?:1[89]\d\d|20\d\d)\b/g) ?? []).map(Number);
  const other = OTHER_WORK.exec(title)?.[0];
  // A picture dated only before the event's year shows the work standing, not the failure: the Oroville film (run 52414750963, 29 Dec)
  // chose "Oroville Dam main spillway 30 March 2011" for its first thumbnail, six years before the spillway broke.
  const before = Boolean(o.year && years.length && Math.max(...years) < o.year);
  return (YEARS_ON.test(title) || (o.year && years.length && Math.min(...years) >= o.year + 10) || (o.replaced && !years.length && !SHOWS_IT.test(title) && /wikimedia|wikipedia/i.test(String(m.page ?? ""))) || isReplacement({ title, date: m.date, licence: m.license }, o.replaced ?? null, 0, ownNames(o.topic)) ? 2 : 0) + (other && !String(o.topic).toLowerCase().includes(other.toLowerCase()) && !SHOWS_IT.test(title) ? 1.2 : 0) + (NOT_YET.test(title) || before ? 1.2 : 0);
}

/**
 * Does this picture show the event itself, by its own title or by the day it was taken? Skyway (run 53086509661) wore a postcard of the whole
 * bridge and cars on the new one, while the ship under the broken bridge came third. Pure.
 * @param {{ title?: string, page?: string, date?: string }} m @param {{ topic: string, year?: number | null, disaster?: boolean, replaced?: any }} o
 */
export const showsEvent = (m, o) => Boolean(o.disaster) && offTheHour(m, o) === 0 && (SHOWS_IT.test(inThePicture(m.title ?? "")) || Boolean(o.year && new RegExp(`\\b${o.year}\\b`).test(String(m.date ?? ""))));

/**
 * A bank copy and an archive download can have different IDs, titles,
 * paths and sizes but point at one source photograph. Keep the strongest
 * copy first and retain the others in case composition rejects it. Never
 * collapse separate in-points of a film or unrelated records lacking a URL.
 * @param {any[]} ranked
 * @returns {any[]}
 */
export function distinctSourcesFirst(ranked) {
  const seen = new Set();
  /** @type {any[]} */
  const first = [];
  /** @type {any[]} */
  const copies = [];
  for (const m of ranked) {
    const page = String(m.page || m.url || "").trim();
    if (!page) { first.push(m); continue; }
    const commons = /^https?:\/\/commons\.wikimedia\.org\/wiki\/File:([^?#]+)/i.exec(page);
    let source = page;
    if (commons) {
      let file = commons[1];
      try { file = decodeURIComponent(file); } catch { /* keep the original spelling */ }
      source = "commons:" + file.replace(/_/g, " ").replace(/\s+\(cropped(?: [^()]*)?\)(?=\.[a-z]+$)/i, "");
    }
    const key = JSON.stringify([source, m.at ?? null]);
    (seen.has(key) ? copies : first).push(m);
    seen.add(key);
  }
  return [...first, ...copies];
}

/** A picture this far under the film's best one (thumbRank) is a weaker thumbnail than a second look at the best. */
export const MUCH_WEAKER = 1;
/**
 * Another place with the same words: the Buffalo Creek film wore a railroad bridge on "North Fork of Crazy Woman Creek, Buffalo, Wyoming"
 * (1 Jan 2027). The two first words of the event's name stand apart in such a record, never side by side. Pure.
 * @param {{ title?: string, description?: string, page?: string }} m @param {string} topic
 */
export function namesake(m, topic) {
  const [a, b] = topicKeys(topic).name;
  if (!a || !b) return false;
  const record = `${realName(m)} ${m.description ?? ""}`.toLowerCase().replace(/\bsaint\b/g, "st").replace(/[^a-z0-9]+/g, " ");
  const has = (/** @type {string} */ w) => new RegExp(`\\b${w}\\b`).test(record);
  return has(a) && has(b) && !new RegExp(`\\b(?:${a} (?:\\w+ )?${b}|${b} (?:\\w+ )?${a})\\b`).test(record);
}
/** A linen postcard is a painting over a photograph, not the place as it was (the Skyway wore one in candy colours, 1 Jan 2027). Pure. @param {any} m */
export const postcard = (m) => /\b(?:post ?cards?|tichnor)\b/i.test(`${m.title ?? ""} ${m.description ?? ""}`) || (/digitalcommonwealth/i.test(String(m.page ?? "")) && Number(m.colour) > 60);

/** A sharp photograph of the event itself reaches this rank (the torn gate of Teton: 2.57). */
const GOOD_ENOUGH = 2.4;
/**
 * Which picture each thumbnail tries, in order: every picture near the best one, then the best one again, closer and
 * laid out differently, and only then the weak ones. Teton film 684 put "80 BILLION GALLONS" on a grey rock while the
 * photograph of that very water breaking through was used once. A small picture is not shown closer: it would smear. Pure.
 * @param {any[]} shown moments with their `thumb` rank, best first
 */
export function pictureTurns(shown) {
  const best = shown[0];
  if (!best) return [];
  // A second look at the house with the tree through it beats a first look at an empty valley (`clear`, Johnstown, 31 Dec).
  const plain = (/** @type {any} */ m) => !(Number(m.clear) < AT_A_GLANCE);
  const near = shown.filter((m) => m.thumb >= best.thumb - MUCH_WEAKER && (plain(m) || !plain(best)));
  const closer = near.filter((m) => m.kind !== "video" && Number(m.width) >= 1400).slice(0, 2);
  const rest = shown.filter((m) => !near.includes(m));
  // One photograph on all three is no test of pictures (Teton, 26 Dec): a good true one, though weaker, is seen before the third look.
  const other = near.length === 1 ? rest.filter((m) => m.kind !== "video" && m.thumb >= GOOD_ENOUGH).slice(0, 1) : [];
  const again = (/** @type {number} */ vary) => closer.map((m) => ({ ...m, vary }));
  return [...near, ...again(1), ...other, ...again(2), ...rest.filter((m) => !other.includes(m))];
}

/** A stock library's clip is of anywhere (drone clips of a dry lake on another continent stood in the Johnstown film's moments). */
const STOCK = /\b(?:pixabay|pexels|unsplash|coverr|mixkit|videvo|videezy)\b/i;
/** A picture whose own title names the small part that failed: only there may a closer look be shown. */
const SMALL_PART = /\b(?:cracks?|weld|bolt|rivet|eyebar|gusset|joint|pin|rod|hanger|connection|valve|seal|leak|hole|corrosion|fracture)\b/i;
/** Of the failure, the most that the words of the dark side may cover (per cent); above it the full-frame look finds another place. */
const WORDS_OFF = 30;

/** Claims that blame someone. Beside a real, unnamed person they would point at that person (a rescue diver under "THEY KNEW"). */
const BLAMES = new Set(["knew", "warned", "ahead", "anyway", "nobody", "never"]);
/** The picture's own title says real people are in it, even when they are small. */
const PEOPLE = /\b(?:rescuers?|divers?|workers?|crews?|firefighters?|sailors?|soldiers?|survivors?|victims?|engineers?|police|officers?)\b/i;
/** Claims that state a fact about one structure: what is left of it, that it went, that it was never opened or tested. */
const ABOUT_IT = new Set(["left", "gone", "never", "first", "fill", "safe", "age", "size"]);
/**
 * Does the picture's own record name THIS structure? A neighbour's picture (the Morganza Spillway in the Old River
 * film) does not. Pure.
 * @param {{ title?: string, description?: string, tags?: string[] }} m @param {string} topic @param {string[]} [aliases]
 */
export function namesIt(m, topic, aliases = []) {
  const record = `${m.title ?? ""} ${m.description ?? ""} ${(m.tags ?? []).join(" ")}`.toLowerCase().replace(/\bsaint\b/g, "st");
  const key = topicKeys(topic).name.map((w) => (w === "saint" ? "st" : w));
  const other = /\b([a-z'é-]+) (?:spillway|dam|bridge|levee|tunnel|platform)\b/.exec(String(m.title ?? "").toLowerCase())?.[1];
  if (other && key.length && !key.includes(other) && !/^(the|a|of|this|concrete|earth|arch|main)$/.test(other)) return false;
  // The helper or the replacement built beside it later is not the structure that the fact is about.
  if (/\b(aux\w*|replacement|rebuilt|overbank)\b/i.test(String(m.title ?? "")) && !/\b(aux\w*|replacement|rebuilt|overbank)\b/i.test(topic)) return false;
  return (key.length > 0 && key.every((w) => new RegExp(`\\b${w}\\b`).test(record))) || aliases.some((a) => record.includes(a.toLowerCase().replace(/\bsaint\b/g, "st")));
}
/**
 * A count of the dead on a calm picture of today says that this ship or this building killed them ("22,000 DEAD" on a modern freighter in the
 * Panama film, 25 Dec). In a film about a disaster the pictures are the event's. In any other, the count needs a picture
 * whose title shows harm, or a black and white one, from the years of the work (0 to 2 of colour; a ship
 * on a grey day of our own time has 8). Pure.
 * @param {{ device: string, words: string }} w @param {{ title?: string, colour?: number }} m @param {{ disaster?: boolean }} o
 */
export const deadBelong = (w, m, o) => !(w.device === "toll" || /\b(?:DEAD|DIED|KILLED|DEATHS?)\b/.test(w.words)) || Boolean(o.disaster) || SHOWS_IT.test(String(m.title ?? "")) || (m.colour !== undefined && Number(m.colour) < 4);

/** May this claim stand on this picture? Pure. @param {{ device: string }} w @param {{ people?: number, title?: string }} m */
export const fairWords = (w, m) => !(BLAMES.has(w.device) && (Number(m.people) >= 0.06 || PEOPLE.test(String(m.title ?? ""))));

/** 25 Dec 2026: a death count comes after every line about the fault or the warning, however large it is. Titles that carry one did
 * worse than their channel's other films (0.82 of the usual views, 95 % range 0.57-0.96; YOUTUBE-RULES.md) and YouTube's adviser says the same.
 * How much is at stake in a claim's words (23 Dec 2026): a distance or a verdict beats a count, a count beats a cause, and a fact
 * only this event has ("BULLDOZERS SWALLOWED") beats a line any disaster could wear ("THEY KNEW"; THUMBNAIL-STYLE.md section 10). */
const STRENGTH = Object.freeze({ without: 9.3, again: 9.4, ground: 9.2, left: 10, safe: 10, fine: 9.8, menace: 8, leaking: 8.8, unreviewed: 7.8, unseen: 7.6, test: 10, fill: 9.5, first: 9.5, odd: 9, amount: 8.6, ahead: 8.4, force: 8.2, age: 7, only: 8.2, burned: 5.4, size: 4.8, gone: 8, anyway: 8, missed: 9.1, wrong: 8.5, power: 8.7, checked: 9.2, times: 8.9, signs: 8.2, cold: 8, parts: 8.1, since: 7.3, predicted: 8.3, rushed: 7.9, swept: 7.4, fled: 7.7, thin: 8.3, hidden: 8.8, sudden: 7.6, knew: 7.5, warned: 7.5, toll: 4.9, nobody: 6, never: 6, share: 7.6 });
/**
 * What kind of promise a line makes (31 Dec 2026). YouTube's Test & Compare runs the three thumbnails against each other, so
 * the three should test three promises: what was wrong with it, who could have known, and what was at stake.
 */
const IDEA = Object.freeze({
  fault: ["without", "ground", "cause", "wrong", "thin", "hidden", "missed", "power", "times", "rushed", "parts", "cold", "odd", "share", "fill", "first", "test", "leaking", "unseen"],
  warning: ["again", "knew", "warned", "ahead", "predicted", "signs", "anyway", "nobody", "never", "checked", "safe", "fine", "menace", "unreviewed"],
});
/** @param {string} device @returns {"fault" | "warning" | "stake"} */
export const ideaOf = (device) => (IDEA.fault.includes(device) ? "fault" : IDEA.warning.includes(device) ? "warning" : "stake");
/**
 * The strongest line first, then the strongest line of another idea, then of the third; the rest after them in their order.
 * Strength is kept inside each idea. Pure. @template {{ idea: string }} T @param {T[]} lines @returns {T[]}
 */
export function threeIdeas(lines) {
  /** @type {T[]} */
  const first = lines.slice(0, 1);
  // Only a strong line moves up for its idea (a weak "BURNED 2 DAYS" never jumps "WIRED WRONG"), and never a death count:
  // the dead come last of all (25 Dec 2026).
  for (const l of lines.slice(1)) if (first.length < 3 && !first.some((f) => f.idea === l.idea) && Number(/** @type {any} */ (l).strength ?? 0) >= STRONG && /** @type {any} */ (l).device !== "toll") first.push(l);
  return [...first, ...lines.filter((l) => !first.includes(l))];
}
/** A line this strong may move up to give the three thumbnails three different promises. */
const STRONG = 7.5;
/** "THEY WERE WARNED" needs a sentence that says who was told: a party, or somebody who had been warned. */
const TOLD = /\b(?:(?:been|was|were) warned (?:that|of|about)|warned (?:them|(?:the|their|its) (?:company|owners?|managers?|bosses|city|agency|bureau|builders?|engineers?|officials|club|government|men|crew|superiors|clients?)))\b/i;
/** Warned by hindsight ("writing 6 years after the explosion") is no warning. */
const HINDSIGHT = /\b(?:years|months) after\b|\bafter the (?:explosion|collapse|failure|disaster|flood|fire)\b/i;
/** A cause is worn only when its smallness is the contradiction ("A SMALL MISTAKE"); a bare "A LEAK" is not. */
const SMALL = /^(?:A|ONE) (?:SMALL|TINY|SINGLE|SIMPLE|MINOR|LAST-MINUTE) /;
/** "150 FEET" of what? A length alone says nothing (the Morandi bridge, 23 Dec). */
const BARE_SIZE = /^[\d,.]+ (?:FEET|INCHES)$/;
/** A line of the film's own is worn only when it carries a number tied to the danger; never a denial or half a sentence. */
const STAKE_LINE = /\d.*\b(?:DEAD|DIED|KILLED|DROWNED|FEET|INCHES|SECONDS|MINUTES|HOURS)\b/;
/** "15 MINUTES" of what? A bare time says nothing to a stranger (St. Francis wore it three times, from a stone falling apart in a glass of water). */
const BARE_TIME = /^(?:[A-Z]+ )?[\d,.]+ (?:SECONDS|MINUTES|HOURS|DAYS)$/;
const DENIAL = /\b(?:NOT|NO|NEVER|NOBODY|WITHOUT)\b|N'T\b/;

/** Typographic hyphens and quotes as plain ones, so the claim and number readers see the words. Pure. @param {string | undefined} t */
export const plainMarks = (t) => (t === undefined ? t : String(t).replace(/[\u2010\u2011\u2012]/g, "-").replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D]/g, '"'));

/** The event's year when the topic names it ("Oroville Dam spillway failure 2017"); else the claims read it from the narration. @param {string} topic */
const eventYearOf = (topic) => { const y = /\b(1[89]\d\d|20\d\d)\b/.exec(String(topic ?? ""))?.[1]; return y ? Number(y) : null; };

/**
 * The words the three thumbnails may wear, strongest first (short words before long ones: they are drawn larger): the film's claims with a stake or a contradiction, then
 * its own lines that carry a number of the danger. "A LEAK" or "A DECISION" alone say nothing and are never worn. Pure.
 * @param {{ narration: string, topic: string, title?: string }} o
 * @returns {{ words: string, device: string, proof: string, idea: string }[]}
 */
export function popWords(o) {
  // A script written in a word processor joins "seventy‑three" with a non-breaking hyphen (U+2011) and writes "didn’t" with a
  // curly mark. The Challenger film (run 52811123447, 30 Dec; 37 such hyphens) lost "73 SECONDS" that way and wore "THEY KNEW" on all three.
  o = { ...o, narration: plainMarks(o.narration), title: plainMarks(o.title) };
  const strength = (/** @type {{ device: string, words: string }} */ c) => (/** @type {Record<string, number>} */ (STRENGTH)[c.device] ?? (SMALL.test(c.words) ? 6.5 : 0)) - (/[A-Z]{10,}/.test(c.words) ? 1 : 0);
  const claims = thumbClaims(o.narration, { year: eventYearOf(o.topic), topic: o.topic }).map((c) => ({ words: c.words, device: String(c.device), proof: c.proof })).filter((c) => strength(c) > 0 && (c.words !== "THEY WERE WARNED" || (TOLD.test(c.proof) && !HINDSIGHT.test(c.proof)))).sort((a, b) => strength(b) - strength(a));
  // A bare time is worn only when its own sentence tells the failure ("broke apart 73 seconds after liftoff"), never a stone in a glass of water.
  const said = inDigits(String(o.narration ?? "")).split(/(?<=[.!?])\s+/);
  const ofTheFailure = (/** @type {string} */ w) => { const n = /[\d,.]+ [A-Z]+$/.exec(w)?.[0].toLowerCase() ?? w.toLowerCase(); return said.some((x) => x.toLowerCase().includes(n) && /\b(?:broke (?:apart|up)|collapsed|exploded|gave way|fell(?! apart)|sank|burst|was gone|came down)\b/i.test(x)); };
  const lines = o.narration ? filmThumbWords(inDigits(o.narration), o.topic).filter((w) => STAKE_LINE.test(w) && !BARE_SIZE.test(w) && (!BARE_TIME.test(w) || ofTheFailure(w)) && !DENIAL.test(w) && !(/\b(?:DEAD|DIED|KILLED)\b/.test(w) && claims.some((c) => c.device === "toll"))).map((w) => ({ words: w, device: "line", proof: "the film's own line" })) : [];
  const seen = new Set();
  // Title and picture say two different things (25 Dec 2026): a line that shares a word with the title comes after those that do not.
  const stem = (/** @type {string} */ x) => (x.toLowerCase().match(/[a-z]{4,}|\d+/g) ?? []).filter((w) => !/^(?:that|this|they|were|with|from|what|when)$/.test(w)).map((w) => w.slice(0, 4));
  const inTitle = new Set(stem(o.title ?? ""));
  const twice = (/** @type {{ words: string }} */ c) => (stem(c.words).some((w) => inTitle.has(w)) ? 1 : 0);
  // The dead are last of all, also behind a line that shares a word with the title ("400 DEAD" went before "DECLARED SAFE", film 750).
  const last = (/** @type {{ device: string, words: string }} */ c) => (c.device === "toll" ? 2 : twice(c));
  const kept = [...claims, ...lines].sort((a, b) => last(a) - last(b)).filter((c) => !seen.has(c.words) && seen.add(c.words) && checkThumbnailWords(c.words, THUMBNAIL_STYLE, { title: o.title, topic: o.topic }).ok).map((c) => ({ ...c, idea: ideaOf(c.device), strength: c.device === "line" ? 6 : strength(c) }));
  // A line any disaster could wear is said last (1 Jan 2027: "HIDDEN FAULT", "WIRED WRONG" on the Deepwater Horizon).
  return threeIdeas(kept).map(({ strength: _s, ...c }) => c).sort((a, b) => lastOf(a) - lastOf(b));
}

/** Words that say nothing of this event: a stranger could read them over any other one. */
export const ANY_DISASTER = /^(?:A (?:(?:MAJOR|SERIOUS|FATAL|GRAVE) (?:ERROR|MISTAKE|FLAW)|DESIGN MISTAKE)|HIDDEN (?:FAULT|FLAW|MISTAKE|DEFECT)|WIRED WRONG)$/;
/** A death count last of all, just before it a line any disaster could wear. @param {{ words: string, device: string }} c */
const lastOf = (c) => (c.device === "toll" ? 2 : Number(ANY_DISASTER.test(c.words)));
/** The picture is of the failure as it happens. */
const HAPPENING = /\b(?:on fire|burning|ablaze|explo\w+|breach\w*|bursting|collapsing|sinking|erupt\w*|overtopp\w*|spilling|twisting|swaying)\b/i;
/** Which reason to click this thumbnail gives (engine/src/thumb-score.mjs CATEGORIES). Pure. @param {any} w the line @param {any} m the picture @param {{ mark?: any, drawn?: any }} [o] */
export function categoryOf(w, m, o = {}) {
  if (o.mark || o.drawn) return "spot";
  if (["safe", "fine", "test", "checked"].includes(w.device)) return "verdict";
  if (HAPPENING.test(inThePicture(m.title))) return "moment";
  return Number(m.whole ?? 0.6) >= 0.5 ? "whole" : "aftermath";
}

/** How sure the eyes must be of the place before a ring or a window claims it. */
export const SURE = 0.5;
/** The picture's own record says something broke in it: the eyes put a sure ring on the canal of "First water into the aqueduct" (St. Francis, 31 Dec). */
const BROKEN_RECORD = /\b(?:fail\w*|collaps\w*|broke\w*|breach\w*|damag\w*|wreck\w*|ruin\w*|crack\w*|ruptur\w*|eros\w*|erod\w*|gash|crater|debris|destroy\w*|fractur\w*|sheared|flood\w*|on fire|burning|explosion|sinking)\b/i;
/** May a ring or a window claim the place on this picture? Both looks of the eyes agree on it (`point` and `focus`), and the record names a failure. Pure. @param {any} m */
export const mayMark = (m) => Number(m.point?.sure) >= SURE && Number(m.whole ?? 0) >= 0.8 && Math.hypot(m.point.x - (m.focus?.x ?? 9), m.point.y - (m.focus?.y ?? 9)) <= 0.15 && BROKEN_RECORD.test(`${m.title ?? ""} ${m.description ?? ""}`) && !/\b(?:before the (?:failure|collapse|disaster|breach)|under construction)\b/i.test(String(m.title ?? ""));
/** No line at all: the picture alone is the question. */
export const NO_WORDS = Object.freeze({ words: "", device: "bare", proof: "", idea: "" });
/** Alone, the failure must fill this share of the frame; the bare cut brings it to about half (render/thumb-pop.py). */
const BARE_MIN = 30;
/** What a full frame with no words must show: the event's own picture, the failure large, no report writing, no faces in front. Pure. @param {any} c a candidate */
export const bareFits = (c) => c.t.event && Number(c.t.subjectPct) >= BARE_MIN && !(Number(c.t.labelsPct) > 0.15) && !(Number(c.m.people) >= 0.06) && (c.t.category === "moment" || Number(c.m.whole ?? 0.6) >= 0.5);
/**
 * What is drawn to choose from: every good picture with the strongest line of each idea, the sure places of the break marked, the broken part drawn. Pure.
 * @param {any[]} shown best first @param {any[]} words strongest first @param {(w: any, m: any) => boolean} mayWear @param {any} part @param {{ count?: number, again?: any[], causes?: any[], full?: boolean }} [o] `full` false: only the dark-side panel look
 */
export function thumbJobs(shown, words, mayWear, part, o = {}) {
  /** @type {any[]} */
  const jobs = [];
  const has = new Set();
  const add = (/** @type {any} */ j) => { const k = `${j.m.id}/${j.m.vary ?? 0}/${j.w.words}/${j.mark ?? ""}/${j.drawn ? 1 : 0}${j.full ? "f" : ""}`; if (!has.has(k)) { has.add(k); jobs.push(j); } };
  const strong = (/** @type {any} */ m) => { const ok = words.filter((w) => mayWear(w, m)); const out = threeIdeas(ok).slice(0, 3); return out; };
  // The failed part itself, photographed: with the line about it.
  if (part) for (const m of (o.causes ?? [])) { const w = words.find((x) => part.fits(x.words) && mayWear(x, m)); if (w) add({ m, w }); }
  // The drawn part on the two best pictures, the marks on the three best with a sure place.
  if (part) for (const m of shown.slice(0, 3)) { const w = words.find((x) => part.fits(x.words) && mayWear(x, m)); if (w) add({ m, w, drawn: true }); }
  for (const m of shown.slice(0, 5).filter(mayMark).slice(0, 3)) {
    const ok = words.filter((w) => mayWear(w, m) && w.device !== "toll"), w = ok.find((x) => x.idea === "fault") ?? ok[0];
    if (w) for (const mark of ["ring", "zoom"]) add({ m, w, mark });
  }
  // 1 Jan 2027: the whole photograph with the words on it, as the niche's hits stand; beside the panel look it is often far stronger (the
  // burning rig, the car on the broken edge of the Skyway).
  for (const m of o.full === false ? [] : shown.slice(0, 5)) { for (const w of strong(m).slice(0, 2)) add({ m, w, full: true }); }
  // The niche's third kind (1 Jan 2027): the photograph alone, the whole thing or the moment itself, no word on it.
  for (const m of o.full === false ? [] : shown.filter((x) => x.kind !== "video").slice(0, 4)) add({ m, w: NO_WORDS, full: true });
  for (const [i, m] of shown.entries()) for (const w of ((s) => (i < 3 ? s : [s[i % 2], s[2] ?? s[1]].filter(Boolean)))(strong(m))) add({ m, w });
  // One picture, or one line: a second, closer look at the best.
  if (shown.length < 3 || words.length < 3) for (const m of (o.again ?? []).slice(0, 2)) for (const w of strong(m).slice(0, 2)) add({ m, w });
  return jobs.slice(0, 44);
}

/** A drawing, a plan or a test piece on the bench is not the part as it failed. */
const ON_PAPER = /\b(?:schematic|details?|plan|elevation|diagram|drawing|layout|specimen|test|instrumentation|curves?)\b/i;
/** The record says this is from the failure. */
const OF_THE_FAILURE = /\b(?:collaps\w*|fail\w*|broke\w*|damag\w*|fell|fallen|ruptur\w*|crack\w*|torn|wreck\w*|disaster|investigation)\b/i;
/**
 * The topic bank's own photographs of the part that failed (the Hyatt's torn box beam lay in the bank while a drawing and three dull
 * laboratory prints were worn). Only a record that names both the part and the failure. Pure. @param {any[]} bank topic-bank.json @param {RegExp | null | undefined} photo
 */
export function causePhotos(bank, photo) {
  if (!photo || !Array.isArray(bank)) return [];
  return bank.filter((e) => {
    const record = `${e.title ?? ""}. ${e.caption ?? ""}`;
    return e.still !== false && photo.test(record) && OF_THE_FAILURE.test(record) && !ON_PAPER.test(record) && Number(e.width) >= 420 && pictureKind({ title: e.title }) === "photo";
  });
}
/** Mostly bare white is a page of a report, not a photograph. @param {string} file @param {string} ffmpeg */
async function aPage(file, ffmpeg) {
  const { stdout } = await exec(ffmpeg, ["-v", "error", "-i", file, "-vf", "scale=48:36,format=gray", "-frames:v", "1", "-f", "rawvideo", "pipe:1"], { encoding: "buffer", timeout: 60e3 });
  return [...stdout].filter((v) => v > 222).length / Math.max(1, stdout.length) > 0.3;
}
/** The cause photographs, fetched beside the thumbnails. Never throws. @param {any} o @param {any[]} list */
async function fetchCause(o, list) {
  /** @type {any[]} */
  const got = [];
  for (const [i, e] of list.slice(0, 3).entries()) {
    try {
      const file = join(o.out, `.pop-bank${i}.jpg`);
      if (e.path && existsSync(e.path)) copyFileSync(e.path, file);
      else {
        const r = await (o.fetch ?? fetch)(e.url, { signal: AbortSignal.timeout(40e3) });
        if (!r.ok) continue;
        writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      }
      if (await aPage(file, "ffmpeg")) continue;
      got.push({ id: `cause${i}`, kind: "image", path: file, title: e.title, description: e.caption, page: e.sourcePageUrl, license: e.licence, creator: e.creator, width: e.width, height: e.height, url: e.url, score: 1, causePhoto: true });
    } catch (error) { o.log?.(`pop thumbnails: a photograph of the failed part could not be read (${String(/** @type {any} */ (error)?.message ?? error).split("\n")[0].slice(0, 90)})`); }
  }
  return got;
}

/** The labelled drawing of the failed part: no photograph in it, so no picture rules and no ten points. Never throws. @param {any} o @param {any} drawing */
async function drawDiagram(o, drawing) {
  const file = join(o.out, ".pop-canddiagram.jpg"), req = join(o.out, ".pop-canddiagram.json");
  if (!checkThumbnailWords(drawing.label, THUMBNAIL_STYLE, { title: o.title, topic: o.topic }).ok) return null;
  writeFileSync(req, JSON.stringify({ diagram: drawing.file, out: file, words: drawing.label, font: PANEL_FONT }));
  /** @type {any} */
  let r;
  try { r = JSON.parse(String((await exec(o.python ?? "python3", [DRAW, req], { timeout: 150e3 })).stdout).trim().split("\n").pop() ?? "{}"); } catch (e) { o.log(`the labelled drawing was not drawn: ${String(/** @type {any} */ (e)?.stderr || /** @type {any} */ (e)?.message).trim().split("\n").pop()?.slice(0, 160)}`); return null; }
  if (!r.ok) return null;
  const box = (/** @type {number[]} */ b) => ({ x0: b[0], y0: b[1], x1: b[2], y1: b[3] });
  const plan = {
    layout: /** @type {const} */ ("pop"), words: r.words, wordHeightPct: Math.round((r.size / 720) * 1000) / 10, subjectPct: r.subjectPct, focalPoints: 1, ringCount: 0,
    textPairs: [{ fg: "#FFFFFF", bg: "#080C14" }], title: o.title ?? "", topic: o.topic, phone: { words: r.phonePx >= 12, seam: false, ring: false },
    frame: { w: 1280, h: 720 }, subjectBox: box(r.subjectBox), wordsBox: box(r.wordsBox), coversPct: 0, capHeightPct: r.capHeightPct, edgeDrawing: false, sourcePx: r.sourcePx, upscaled: false,
    picture: `drawing of the ${drawing.part}`, pictureKind: /** @type {const} */ ("illustration"), labelledDrawing: true, wordsProof: drawing.proof,
  };
  const t = { file, words: r.words, source: "drawing", layout: "pop", kind: "drawing", look: "drawing", view: "drawn-part", category: "spot", device: "part", wordsProof: drawing.proof, drawnPart: drawing.part, drawnProof: drawing.proof,
    picture: plan.picture, moment: `drawing-${drawing.part}`, salientPct: r.salientPct, subjectPct: r.subjectPct, capHeightPct: r.capHeightPct, contrast: r.contrast, phonePx: r.phonePx, sourcePx: r.sourcePx, coversPct: 0, plan, frameFrom: plan.picture, credit: { title: "Our own drawing", page: "", license: "", creator: "Zupona" } };
  return { m: {}, w: { words: r.words, device: "part", proof: drawing.proof }, t };
}
/** The style rules that only a line of words can break. */
const ABOUT_WORDS = new Set(["words-max", "words-min", "title-differs", "curiosity-gap", "words-large", "cap-height", "contrast-min", "phone-test", "claim-proof"]);
/** Draw one candidate and hold it against the house rules. @param {any} o @param {any} j @returns {Promise<any | null>} */
async function drawThumb(o, j) {
  const { m, w } = j, log = o.log, id = `cand${o.n}`, file = join(o.out, `.pop-${id}.jpg`), req = join(o.out, `.pop-${id}.json`);
  const drawn = j.drawn ? o.part?.file : null;
  const colour = m.colourised && o.run && existsSync(join(o.run, m.colourised)) ? join(o.run, m.colourised) : null;
  writeFileSync(req, JSON.stringify({
    image: m.path, colourFrom: colour, out: file, words: w.words, focus: m.focus, heat: m.heat, cutout: m.cutout && m.cutout.sure >= 0.4 && m.cutout.share >= 0.02 && m.cutout.share <= 0.6 ? join(o.run ?? "", m.cutout.file) : null, font: FONT, panelFont: PANEL_FONT, model: o.model, vary: m.vary ?? 0,
    callout: false, ...(j.full ? { natural: true } : {}), detail: drawn, detailLarge: Boolean(drawn && o.part?.own), place: drawn && mayMark(m) ? m.point : null,
    // The two lines claim a place, so only where the eyes are sure of it (31 Dec: they ran to a fire boat beside the Deepwater Horizon). Pictures nobody looked at so keep the older rule.
    pointer: (!o.part || o.part.points(`${m.title ?? ""} ${m.description ?? ""} ${o.ofIt(m) ? o.topic : ""}`)) && (m.point === undefined || mayMark(m)), whole: Number(m.whole) >= 0.5, mark: j.mark ?? null, point: m.point ?? null, headline: Boolean(j.full),
  }));
  /** @type {any} */
  let r;
  try { r = JSON.parse(String((await exec(o.python ?? "python3", [o.photo || j.full ? DRAW : PANEL, req], { timeout: 150e3 })).stdout).trim().split("\n").pop() ?? "{}"); } catch (e) { r = { ok: false, why: String(/** @type {any} */ (e)?.stderr || /** @type {any} */ (e)?.message).trim().split("\n").pop()?.slice(0, 160) }; }
  if (r.ok && !o.photo && Number(r.coversPct) > (j.full ? WORDS_OFF + 8 : WORDS_OFF)) r = { ok: false, why: `the words would hide ${r.coversPct}% of the failure` };
  // The whole photograph is allowed a smaller subject than the panel: the niche's hits fill 40 % of the frame, its weak films 56 % (lane T).
  if (r.ok && j.full && w.words && Number(r.salientPct) < 18) r = { ok: false, why: `the failure reads small in the whole picture (${r.salientPct}%)` };
  // A report's own writing shows whole on a full frame ("Inside leg", Willow Island, 1 Jan 2027); the panel look can leave it under the dark side.
  if (r.ok && j.full && Number(r.labelsPct) > 0.15) r = { ok: false, why: `the picture carries its report's labels (${r.labelsPct}% of the frame)` };
  if (r.ok && j.full && w.words && Number(r.contrast) < 4.5) r = { ok: false, why: `the words read too faintly on the whole picture (${r.contrast}:1)` };
  if (!r.ok) { log(`pop candidate "${w.words}" on ${m.id}${j.mark ? ` with a ${j.mark}` : drawn ? " with the drawn part" : ""}: ${r.why}`); return null; }
  const box = (/** @type {number[]} */ b) => ({ x0: b[0], y0: b[1], x1: b[2], y1: b[3] });
  const view = drawn && r.callout ? "drawn-part" : r.callout ? "closer-look" : "photo";
  const plan = {
    layout: /** @type {const} */ ("pop"), words: r.words, wordHeightPct: Math.round((r.size / 720) * 1000) / 10, subjectPct: r.subjectPct, focalPoints: 1, ringCount: 0,
    textPairs: [{ fg: "#FFFFFF", bg: "#080C14" }, { fg: "#FF6A1A", bg: "#080C14" }], title: o.title ?? "", topic: o.topic, phone: { words: r.phonePx >= 12 && r.contrast >= 2.2, seam: false, ring: false },
    frame: { w: 1280, h: 720 }, subjectBox: box(r.subjectBox), wordsBox: box(r.wordsBox), coversPct: r.coversPct, capHeightPct: r.capHeightPct, edgeDrawing: false, sourcePx: r.sourcePx, upscaled: r.upscaled,
    picture: m.page || m.title, pictureKind: /** @type {const} */ (m.kind === "video" ? "film-frame" : "photo"), view: /** @type {const} */ (view), wordsProof: w.proof,
  };
  const gate = checkThumbnailPlan(plan, THUMBNAIL_STYLE);
  // A picture with no words answers the picture's rules only.
  if (!w.words) { gate.broken = gate.broken.filter((b) => !ABOUT_WORDS.has(b.id)); gate.ok = gate.broken.length === 0; }
  if (!gate.ok) { log(`pop candidate "${w.words}" on ${m.id} refused: ${gate.broken.map((b) => b.why).join("; ")}`); return null; }
  const t = {
    file, words: r.words, source: "hero", layout: "pop", look: o.photo || j.full ? "photo" : "panel", kind: !w.words ? "bare" : o.photo || j.full ? "full" : "panel", ...(r.callout ? { callout: r.callout, ...(drawn ? { drawnPart: o.part?.part, drawnProof: o.part?.proof } : { marker: { kind: j.mark, sure: m.point?.sure } }) } : {}), view, category: categoryOf(w, m, { mark: j.mark, drawn: drawn || m.causePhoto }), ...(m.causePhoto ? { causePhoto: true } : {}), device: w.device, wordsProof: w.proof,
    picture: m.title || m.page, moment: m.id, momentScore: m.score, pictureClear: m.clear, ...(colour ? { colourised: true } : {}),
    heroFrom: m.kind === "video" ? `event film at ${m.at} s` : o.pictures ? "archive photograph of the topic" : "event photograph", onTopicChecked: true, subjectPct: r.subjectPct, salientPct: r.salientPct, labelsPct: r.labelsPct, failureSeen: r.failureSeen, coversPct: r.coversPct, capHeightPct: r.capHeightPct, contrast: r.contrast, phonePx: r.phonePx, sourcePx: r.sourcePx, upscaled: r.upscaled, side: r.side,
    colour: r.colour, plan, style: { score: gate.score }, frameFrom: `${m.page || m.title}${m.at !== undefined ? `@${m.at}` : ""}`, credit: { title: m.title, page: m.page, license: m.license, creator: m.creator }, path: m.path,
  };
  return { m, w, t };
}

/** Measure every finished candidate and give it its ten points. Never throws. @param {any[]} cands @param {{ python?: string, log?: (l: string) => void }} o */
async function lookAt(cands, o) {
  if (!cands.length) return;
  /** @type {any[]} */
  let looks = [];
  try {
    const req = join(dirname(cands[0].t.file), ".thumb-look.json");
    writeFileSync(req, JSON.stringify({ files: cands.map((c) => ({ file: c.t.file, words: [c.t.plan.wordsBox.x0, c.t.plan.wordsBox.y0, c.t.plan.wordsBox.x1, c.t.plan.wordsBox.y1] })) }));
    looks = JSON.parse(String((await exec(o.python ?? "python3", [MEASURE, req], { timeout: 150e3 })).stdout).trim().split("\n").pop() ?? "[]");
  } catch (e) { o.log?.(`pop thumbnails: not measured (${String(/** @type {any} */ (e)?.message ?? e).split("\n")[0].slice(0, 140)})`); }
  for (const [i, c] of cands.entries()) {
    const { file: _f, ...look } = looks[i] ?? {};
    c.t.look10 = look;
    // The ten points ask what the words ask; a picture with none is chosen by its picture (bareFits), and has no score.
    if (!c.t.words) continue;
    const s = scoreThumbnail({ ...c.t, look }, { range: THUMB_REFERENCES.range });
    Object.assign(c.t, { score10: s.score, scoreParts: s.parts, misses: s.misses });
  }
}

const keyWords = (/** @type {string} */ x) => (String(x).toLowerCase().match(/[a-z]{4,}|\d+/g) ?? []).filter((v) => !/^(?:that|this|they|were|with|years?|before|only|feet)$/.test(v)).map((v) => v.slice(0, 5));
/** Do two lines say the same word? @param {string} a @param {string} b */
const alikeWords = (a, b) => keyWords(b).some((v) => keyWords(a).includes(v));
/** How alike two finished candidates are as a test: the same line, the same picture, the same reason to click. Pure. @param {any} a @param {any} b */
export function alike(a, b) {
  const words = a.t.words === b.t.words, ka = keyWords(a.t.words), sharedWord = keyWords(b.t.words).some((v) => ka.includes(v));
  const page = (/** @type {any} */ c) => c.t.credit?.page || c.t.moment, pic = a.t.moment === b.t.moment || page(a) === page(b);
  if (words && pic && a.t.view === b.t.view) return Infinity;
  return (words ? 5 : sharedWord ? 1.6 : a.w.proof && a.w.proof === b.w.proof && a.w.proof.length > 40 ? 1.2 : 0) + (pic ? 2.2 : 0) + (a.t.category === b.t.category ? 0.6 : 0) + (a.t.look && a.t.look === b.t.look ? (a.t.look === "photo" ? 0.9 : 0.3) : 0) + (a.w.idea && a.w.idea === b.w.idea ? 0.4 : 0) + ((a.t.drawnPart || a.t.causePhoto) && (b.t.drawnPart || b.t.causePhoto) ? (a.t.drawnPart && b.t.drawnPart ? 9 : 2) : 0) + (a.t.marker && b.t.marker ? 0.8 : 0);
}

/** What a second thumbnail of the same kind (or picture) costs, in points of the ten. */
const SAME_KIND = 1.5;
/** What the owner's drawn part is worth to a set that has it. */
const DRAWN_ONE = 4;
/** A third weaker than this, or one that says the first's line again, is not shipped. */
const THIRD = 5;
/**
 * The best set of three different thumbnails; two when the third would only repeat. Best first. Pure.
 * @param {any[]} cands { t: { words, moment, category, score10, kind? }, w, m, fit } @param {{ count?: number, kinds?: boolean }} [o] `kinds`: a full frame and a dark-left one before two alike @returns {{ set: any[], why: string }}
 */
export function pickSet(cands, o = {}) {
  const count = o.count ?? 3;
  const worth = (/** @type {any} */ c) => Number(c.t.score10 ?? 6) + (c.fit ?? 0) + (WEIGHTS[c.t.category] ?? 0) + (c.t.causePhoto ? 1.6 : c.t.drawnPart ? 0.9 : c.t.marker ? 0.4 : 0) + (c.t.look === "photo" ? 0.7 : 0) - (c.w.device === "toll" ? 0.7 : 0) - (Number(c.t.labelsPct) > 0.15 ? 0.8 + Math.min(1.5, Number(c.t.labelsPct) / 2) : 0) - (Number(c.t.salientPct) < 35 && !(Number(c.m.whole) >= 0.5) ? (Number(c.t.salientPct) < 19 ? 2 : 0.8) : 0) - (small(c) ? 1.5 : 0);
  // A line whose failure reads small on one picture wears another where it reads large (the Key Bridge's "984 FEET LONG" at 16 %).
  const small = (/** @type {any} */ c) => Number(c.t.salientPct) < 35 && cands.some((d) => d.t.words === c.t.words && Number(d.t.salientPct) >= 35);
  const pool = [...cands].sort((a, b) => worth(b) - worth(a)).slice(0, 20);
  if (!pool.length) return { set: [], why: "none" };
  if (count <= 1) return { set: pool.slice(0, 1), why: "the best one kept" };
  // A film with fewer than three lines may wear one again, but only on another picture: that still tests something.
  const oneLine = new Set(pool.map((c) => c.t.words)).size < 3;
  const fine = new Set(pool.filter((c) => Number(c.t.score10 ?? 6) >= THIRD && !(Number(c.t.salientPct) < 35)).map((c) => c.t.moment)).size;
  const sum = (/** @type {any[]} */ s) => s.reduce((v, c, i) => v + worth(c) - s.slice(0, i).reduce((x, d) => x + alike(c, d) + (o.kinds && c.t.kind && c.t.kind === d.t.kind ? (count === 2 ? 2 * SAME_KIND : SAME_KIND) : 0) + (o.kinds && c.t.moment === d.t.moment ? SAME_KIND : 0), 0), 0);
  // The owner's pick of 25 Dec 2026: one of the three shows the broken part, also where another kind would tie.
  const cost = (/** @type {any[]} */ s) => sum(s) + (o.kinds && s.some((c) => c.t.drawnPart || c.t.causePhoto) ? DRAWN_ONE : 0);
  /** @type {{ v: number, s: any[] }} */
  let two = { v: -Infinity, s: pool.slice(0, 1) }, three = { v: -Infinity, s: /** @type {any[]} */ ([]) };
  let onTwo = { v: -Infinity, s: /** @type {any[]} */ ([]) };
  for (let i = 0; i < pool.length; i += 1) for (let j = i + 1; j < pool.length; j += 1) {
    const p = [pool[i], pool[j]], v = cost(p);
    if (v > two.v) two = { v, s: p };
    if (count < 3) continue;
    for (let k = j + 1; k < pool.length; k += 1) {
      const t = [...p, pool[k]], lines = new Set(t.map((c) => c.t.words)).size;
      // One photograph is never worn twice while three good ones are in hand (Deepwater and Skyway, 1 Jan 2027).
      if ((lines < 3 && !(oneLine && new Set(t.map((c) => c.t.moment)).size === 3)) || t.some((c) => Number(c.t.score10 ?? 6) < THIRD)) continue;
      const w = cost(t);
      if (new Set(t.map((c) => c.t.moment)).size < Math.min(3, fine)) { if (w > onTwo.v) onTwo = { v: w, s: t }; continue; }
      if (w > three.v) three = { v: w, s: t };
    }
  }
  // Where no three ideas stand on three pictures, three ideas on two still beat two.
  if (three.v === -Infinity) three = onTwo;
  const same = two.v === -Infinity ? pool.slice(0, 1) : two.s;
  // A death count is never the first a person sees of the three.
  const set = (three.v > -Infinity ? three.s : same).sort((a, b) => Number(a.w.device === "toll") - Number(b.w.device === "toll") || worth(b) - worth(a));
  const cats = new Set(set.map((c) => c.t.category)).size, pics = new Set(set.map((c) => c.t.moment)).size;
  return { set, why: `${set.length} kept: ${new Set(set.map((c) => c.t.words)).size} lines, ${pics} pictures, ${cats} reasons to click${set.length < count ? `; no further different idea (a near-copy is not shipped, better ${set.length} strong than one that repeats)` : ""}` };
}

/**
 * @param {{ fetch?: typeof fetch, run?: string, out: string, topic: string, narration: string, title?: string, python?: string, count?: number, log?: (l: string) => void, model?: string | null, pictures?: any[], start?: number, taken?: string[], aliases?: string[], full?: boolean }} o
 *   pictures: true archive pictures to draw from in place of run/moments.json (each with an absolute `path`), when the
 *   moments gave fewer than three; start and taken: the slots and words already used
 * @returns {Promise<any[]>} up to 3 finished thumbnails (film.TH-A.jpg ...), never throws
 */
export async function popThumbnails(o) {
  const log = o.log ?? (() => {});
  /** @type {any} */
  let moments = null;
  try { moments = o.pictures ? { moments: o.pictures } : JSON.parse(readFileSync(join(o.run ?? "", "moments.json"), "utf8")); } catch { return []; }
  const hour = { topic: o.topic, year: eventYear(o.topic, o.narration), disaster: isDisaster(o.topic, o.narration), replaced: replacedStory(o.narration.split(/(?<=[.?!])\s+/).map((text, start) => ({ text, start }))) };
  // Last, but still there: a film whose only pictures are later ones keeps them.
  const own = (/** @type {number} */ rank, /** @type {any} */ m) => (rank > 0 ? Math.max(0.01, rank - offTheHour(m, hour)) : rank);
  const ranked = (moments.moments ?? []).map((/** @type {any} */ m) => ({ ...m, path: m.path ?? join(o.run ?? "", m.file), thumb: own(o.pictures ? (thumbRank(m) > 0 ? m.score : -1) : thumbRank(m), m) })).filter((/** @type {any} */ m) => m.thumb > 0 && existsSync(m.path) && !namesake(m, o.topic) && (!STOCK.test(String(m.page ?? "")) || namesIt(m, o.topic, o.aliases))).sort((/** @type {any} */ a, /** @type {any} */ b) => b.thumb - a.thumb);
  // No question is added for want of a claim: a card with nothing at stake is not made (lead, 23 Dec).
  const all = popWords(o);
  // How long a dam was is no stake in a film about its failure ("661 FEET LONG", St. Francis): with two stronger lines in hand
  // the strongest is said again on another picture instead.
  const stakes = all.filter((w) => w.device !== "size");
  const words = hour.disaster && stakes.length >= 2 ? stakes : all;
  // One of the three shows why it broke: the true photograph with the broken part drawn close in a round window (the owner's pick of
  // 25 Dec 2026). YouTube's own test then tells which of the looks is clicked.
  const parts = causeDetails(o.narration, { topic: o.topic }), part = parts[0] ?? null;
  // The labelled drawing takes another broken part than the round window, where the film tells two.
  const drawing = parts[1] ?? part;
  if (part) {
    const at = words.findIndex((w) => part.fits(w.words));
    if (part.own && !words.some((w) => w.words === part.words)) words.splice(1, 0, { words: part.words, device: "part", proof: part.proof });
    else if (at > 1) words.splice(1, 0, ...words.splice(at, 1));
    else if (at < 0 && checkThumbnailWords(part.words, THUMBNAIL_STYLE, { title: o.title, topic: o.topic }).ok) words.splice(1, 0, { words: part.words, device: "part", proof: part.proof });
  }
  if (!ranked.length || !words.length) { log(`pop thumbnails: ${ranked.length} moment(s), ${words.length} line(s) of words; none drawn`); return []; }
  const model = o.model !== undefined ? o.model : await sharpenModel({ python: o.python, log }).catch(() => null);
  const taken = new Set(o.taken ?? []);
  // A picture that no line of the film may stand on takes no place from one that can carry them.
  // A picture from the topic's own checked bank is of the thing, also when the archive's title is only a number ("316177006-p").
  const slug = String(o.topic).toLowerCase().match(/[a-z0-9]+/g)?.join("-") ?? "";
  const ofIt = (/** @type {any} */ m) => namesIt(m, o.topic, o.aliases) || (slug !== "" && String(m.url ?? "").includes(`/api/banks/${slug}/`));
  const mayWear = (/** @type {any} */ x, /** @type {any} */ m) => !taken.has(x.words) && fairWords(x, m) && deadBelong(x, m, hour) && (!ABOUT_IT.has(x.device) || ofIt(m));
  // Apply the candidate limit after the eligibility check. Duplicate downloads
  // must not crowd a different usable source out of the seven available slots.
  const eligible = ranked.filter((/** @type {any} */ m) => words.some((x) => mayWear(x, m)));
  // The strongest line on a picture of the event's own time beats a new line on a rock photographed eighty years later.
  const late = (/** @type {any} */ m) => offTheHour(m, hour) > 0;
  // The new bridge never wears the old one's failure while one true picture is in hand (Skyway: "NO PROTECTION" on the cables of 1987).
  const distinct = distinctSourcesFirst(hour.replaced && eligible.some((m) => !late(m)) ? eligible.filter((m) => !late(m)) : eligible);
  // While the fire or the break itself is in hand twice over, the sea weeks later is not worn as the event (a drill ship for the Deepwater Horizon).
  const calmSea = (/** @type {any} */ m) => SPILL.test(realName(m)) && !IT_BURNS.test(inThePicture(m.title));
  const burning = distinct.filter((m) => !calmSea(m) && IT_BURNS.test(inThePicture(m.title))).length;
  if (burning >= 3) distinct.splice(0, distinct.length, ...distinct.filter((m) => !calmSea(m)));
  const shown = distinct.filter((m) => !late(m)).concat(distinct.filter(late)).slice(0, o.pictures ? 8 : 10);
  if (!shown.length) { log(`pop thumbnails: none drawn; no line of the film may stand on any of ${ranked.length} picture(s)`); return []; }
  // 31 Dec 2026 (lane T): not the first three that can be drawn, but a dozen drawn, each read by the ten-point scorer on the finished
  // picture (engine/src/thumb-score.mjs), and the best three DIFFERENT ones kept: three lines, three reasons to click, three pictures where there are three.
  /** @type {any} */
  let bank = null;
  try { bank = o.run && part ? JSON.parse(readFileSync(join(o.run, "topic-bank.json"), "utf8")) : null; } catch { /* a film with no bank */ }
  const causes = (await fetchCause({ ...o, log }, causePhotos(bank, part?.photo))).map((m) => ({ ...m, thumb: shown[0].thumb }));
  const jobs = thumbJobs(shown, words, mayWear, part, { count: o.count ?? 3, causes, again: pictureTurns(shown).filter((/** @type {any} */ m) => m.vary), full: o.full });
  /** @type {any[]} */
  const cands = [];
  // Three at a time; the first drawing of a picture alone, so that its enlarged copy is made once (`.thumb-larger-*`, thumb-panel.py).
  const drawAll = async (/** @type {any[]} */ list) => { const out = Array(list.length).fill(null); let k = 0; await Promise.all([0, 1, 2].map(async () => { while (k < list.length) { const i = k++; out[i] = await drawThumb({ ...o, model, part, ofIt, log, n: jobs.indexOf(list[i]) }, list[i]); } })); return out; };
  const firsts = jobs.filter((j, i) => jobs.findIndex((x) => x.m.path === j.m.path) === i), rest = jobs.filter((j) => !firsts.includes(j));
  const drawnJobs = new Map([...firsts.map((j, i) => [j, i]), ...rest.map((j, i) => [j, firsts.length + i])]), got = [...await drawAll(firsts), ...await drawAll(rest)];
  for (const j of jobs) { const r = got[drawnJobs.get(j)]; if (r) cands.push(r); }
  // The panel look failed on nearly everything: the full-frame look of 22 Dec, as before.
  if (cands.length < (o.count ?? 3)) for (const [n, j] of jobs.filter((j) => !j.mark && !j.drawn).slice(0, 4).entries()) {
    const r = await drawThumb({ ...o, model, part, ofIt, log, n: 50 + n, photo: true }, j);
    if (r) cands.push(r);
  }
  await lookAt(cands, { python: o.python, log });
  const best = cands.length ? Math.max(...cands.map((c) => c.m.thumb)) : 0;
  for (const c of cands) {
    c.t.quality = Math.round((c.m.thumb - 0.12 * Math.max(0, words.indexOf(c.w))) * 1000) / 1000;
    c.t.event = showsEvent(c.m, hour);
    c.fit = (c.t.event ? 1 : 0) + 0.45 * Math.max(-3, c.m.thumb - best) - 0.12 * Math.max(0, words.indexOf(c.w)) - (late(c.m) ? 1 : 0) + (Number.isFinite(c.m.whole) ? 1.2 * (c.m.whole - 0.5) : 0) - 2.5 * Math.min(0.4, Number(c.m.people) || 0);
  }
  // Three kinds, as the million-view films' own (1 Jan 2027): one full frame with its line, one dark-left, one full frame with no word.
  const count = o.count ?? 3;
  const worded = cands.filter((c) => c.t.words);
  const others = (/** @type {any} */ b) => worded.filter((c) => c.t.moment !== b.t.moment);
  const enough = (/** @type {any[]} */ list) => new Set(list.map((c) => c.t.words)).size >= 2;
  // The drawn part's window keeps its best photograph: the bare frame took it, and the set fell to a duller line (Deepwater, 1 Jan 2027).
  const keepsWindow = (/** @type {any} */ b) => { const best = Math.max(0, ...worded.filter((c) => c.t.drawnPart).map((c) => Number(c.t.score10) || 0)); return Number(others(b).some((c) => c.t.drawnPart && Number(c.t.score10) >= best)); };
  const reads = (/** @type {any} */ b) => Number(others(b).some((c) => Number(c.t.salientPct) >= 35 && !c.t.drawnPart));
  // The bare one takes the picture the lines can best spare: two lines left elsewhere, and the strongest readings left among them.
  const left = (/** @type {any} */ b) => Math.round(Math.max(0, ...others(b).map((c) => Number(c.t.score10) || 0)));
  const bare = count >= 3 && !o.pictures ? cands.filter((c) => c.t.kind === "bare" && bareFits(c)).sort((a, b) => keepsWindow(b) - keepsWindow(a) || reads(b) - reads(a) || Number(enough(others(b))) - Number(enough(others(a))) || left(b) - left(a) || (b.t.category === "moment" ? 1 : 0) - (a.t.category === "moment" ? 1 : 0) || b.fit - a.fit)[0] : undefined;
  const pool = bare && enough(others(bare)) ? others(bare) : worded;
  // Where the eyes never measured the thing whole, a line that reads large on one picture is not worn where it reads small (the bar of #821).
  const large = (/** @type {any} */ c) => Number(c.t.salientPct) >= 35;
  const small = (/** @type {any} */ c) => !large(c) && !Number.isFinite(c.m.whole) && worded.some((d) => d.t.words === c.t.words && large(d));
  const from = [...pool.filter((c) => !small(c)), ...worded.filter((d) => !pool.includes(d) && large(d) && pool.some((c) => c.t.words === d.t.words && small(c)))];
  // A death count, and a line any disaster could wear, are said only where the film has too few other lines and pictures (1 Jan 2027).
  const telling = (/** @type {any[]} */ list, /** @type {number} */ n) => { const own = list.filter((c) => !lastOf(c.w)); return new Set(own.map((c) => c.t.words)).size >= n && new Set(own.map((c) => c.t.moment)).size >= n ? own : list; };
  // Three different kinds: where a part broke, the labelled drawing is one of them, and one photograph with its line stands beside it.
  // A real photograph of that part takes the drawing's place.
  const real = bare && drawing?.real ? await drawThumb({ ...o, model, part: null, ofIt: () => true, log, n: 90 }, { m: { id: "part-photo", kind: "image", thumb: shown[0].thumb, score: 1, ...drawing.real }, w: { words: drawing.label, device: "part", proof: drawing.proof } }) : null;
  const diagram = real ? { ...real, t: { ...real.t, category: "spot", event: true } } : bare && drawing ? await drawDiagram({ ...o, log }, drawing) : null;
  const beside = diagram ? from.filter((c) => c.t.drawnPart !== drawing?.part && c.t.moment !== bare?.t.moment && !alikeWords(c.t.words, diagram.t.words)) : [];
  const one = diagram ? pickSet(telling(beside, 1), { count: 1 }).set : [];
  const drawnOne = [...telling(beside, 1)].sort((a, b) => Number(Boolean(b.t.drawnPart)) - Number(Boolean(a.t.drawnPart)) || Number(b.t.score10) - Number(a.t.score10))[0];
  const two = pickSet(telling(from, bare ? 2 : count), { count: bare ? 2 : count, kinds: true });
  const chosen = diagram && bare && one.length ? { set: [drawnOne?.t.drawnPart && Number(drawnOne.t.score10) >= THIRD ? drawnOne : one[0], diagram, bare], why: `the photograph with its line, the labelled drawing of the ${drawing?.part} and the photograph alone (${bare.m.id})` }
    : bare && two.set.length === 2 && new Set([...two.set, bare].map((c) => c.t.moment)).size === 3 ? { set: [...two.set, bare], why: `${two.why}, and the photograph alone (${bare.m.id})` } : pickSet(worded.filter((c) => !small(c)), { count, kinds: true });
  // The three kinds never share a photograph. Only a film with too few true photographs for them wears one twice (the sets above prefer not to).
  const picked = chosen;
  // The owner's own look is the first of every film (1 Jan 2027, docs/research/thumbnails/owner-look); the sets above follow it.
  const owner = o.start || o.pictures || o.full === false ? null
    : await drawOwner({ out: o.out, run: o.run, narration: o.narration, shown: ranked.filter((m) => !late(m)).length ? ranked.filter((m) => !late(m)) : ranked, lines: all, part, model, python: o.python, log, mayMark });
  if (owner) {
    const { m, r } = owner, k = (/** @type {number[]} */ b) => ({ x0: b[0], y0: b[1], x1: b[2], y1: b[3] });
    const t = {
      file: owner.file, words: r.words, source: "hero", layout: "pop", look: "owner", kind: "owner", view: "photo", category: "spot", device: "verdict",
      event: showsEvent(m, hour), picture: m.title || m.page, moment: m.id, subjectPct: r.subjectPct, salientPct: r.salientPct, labelsPct: 0,
      capHeightPct: r.capHeightPct, contrast: 8, phonePx: Math.round((r.capHeightPct * 94) / 10) / 10, sourcePx: r.sourcePx, coversPct: 0, upscaled: r.upscaled,
      ...(owner.helper ? { helper: owner.helper.mode, ...(owner.helper.real ? { helperFrom: owner.helper.real.title } : { helperDrawn: true }) } : {}),
      onTopicChecked: true, frameFrom: `${m.page || m.title}`, credit: { title: m.title, page: m.page, license: m.license, creator: m.creator }, path: m.path,
      plan: { layout: "pop", words: r.words, wordHeightPct: r.capHeightPct, subjectPct: r.subjectPct, focalPoints: 1, ringCount: owner.helper?.mode === "lens" ? 1 : 0,
        textPairs: [{ fg: "#FFFFFF", bg: "#080C14" }], title: o.title ?? "", topic: o.topic, phone: { words: true, seam: false, ring: false }, frame: { w: 1280, h: 720 },
        subjectBox: k(r.subjectBox), wordsBox: k(r.wordsBox), coversPct: 0, capHeightPct: r.capHeightPct, edgeDrawing: false, sourcePx: r.sourcePx, upscaled: r.upscaled,
        picture: m.page || m.title, pictureKind: "photo", view: "photo", wordsProof: r.words },
    };
    // The others keep off its line, and off its photograph where they can.
    const others = picked.set.filter((/** @type {any} */ c) => c.t.words !== r.words);
    picked.set = [{ m, w: { words: r.words, device: "verdict", proof: "" }, t }, ...[...others].sort((a, b) => Number(a.t.moment === m.id) - Number(b.t.moment === m.id))].slice(0, count);
  }
  /** @type {any[]} */
  const made = picked.set.map((/** @type {any} */ c, /** @type {number} */ k) => {
    const id = `TH-${String.fromCharCode(65 + (o.start ?? 0) + k)}`, file = join(o.out, `film.${id}.jpg`);
    copyFileSync(c.t.file, file);
    log(`thumbnail ${id}: "${c.t.words}" (${c.w.device}, ${c.t.category}) on ${c.m.id} ${String(c.m.title).slice(0, 60)}: ${c.t.scoreParts ? `${c.t.score10}/10 [phone ${c.t.scoreParts.phone}, subject ${c.t.scoreParts.subject}, gap ${c.t.scoreParts.gap}, picture ${c.t.scoreParts.picture}, truth ${c.t.scoreParts.truth}]${c.t.misses.length ? `; ${c.t.misses.join("; ")}` : ""}` : `no words, subject ${c.t.salientPct}%`}`);
    return { ...c.t, id, file };
  });
  for (const c of cands) rmSync(c.t.file, { force: true });
  rmSync(join(o.out, ".pop-canddiagram.jpg"), { force: true });
  rmSync(join(o.out, ".pop-cand90.jpg"), { force: true });
  for (const f of [".pop-owner.jpg", ".pop-owner.json"]) rmSync(join(o.out, f), { force: true });
  for (const f of readdirSync(o.out)) if (/^\.(?:pop-cand(?:\d+|diagram)|thumb-look)\.json$|^\.pop-bank\d\.jpg$/.test(f)) rmSync(join(o.out, f), { force: true });
  log(`pop thumbnails: ${cands.length} of ${jobs.length} drawn candidates read (${cands.map((c) => `${c.m.id}${c.t.marker ? ` ${c.t.marker.kind}` : c.t.drawnPart ? " part" : ""} ${c.t.words}: ${c.t.score10}${c.fit ? ` ${c.fit.toFixed(1)}` : ""} box ${c.t.salientPct}`).join("; ")}); ${picked.why}`);
  // Said aloud: the Old River film fell back to the older style and its log did not say why (23 Dec).
  if (!made.length) log(`pop thumbnails: none drawn; ${ranked.length} picture(s), ${ranked.filter((/** @type {any} */ m) => namesIt(m, o.topic, o.aliases)).length} of the thing itself; words: ${words.map((w) => w.words).join(" | ")}`);
  else if (made.length < (o.count ?? 3)) log(`pop thumbnails: ${made.length} of ${o.count ?? 3} delivered; no further different idea from ${ranked.length} picture(s) and ${words.length} line(s) (a near-copy is not shipped)`);
  return made;
}
