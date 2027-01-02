/**
 * The topic bank's real pictures, each on the line it fits. Pure (browser + Node): no disk, no network.
 *
 * The empty-shot repair (blank-shots.mjs) gives an empty shot a bank picture by shared words, and when no word is shared the least used one,
 * whatever the line says: a flooded street over "one of the most able river men", a satellite view over a town. Here every bank picture is
 * compared with every empty line, by what it shows (OpenCLIP) and by its archive title and caption, and the best pairs sit down first.
 * Judged on 24 Dec 2026 with the sides hidden, the finished film's picture beside this one, on Old River 51360071052 and Teton 51286365009,
 * 54 lines: this one fits better on 33, the film's on 4, neither or no difference on 17. One judge, before the renderer's later passes.
 */
import { NO_REPEAT_SECONDS, fillMove, spokenOver, topicWords } from "./blank-shots.mjs";
import { wearRecord } from "./credit-chips.mjs";
import { strategyKind } from "./photo-poor.mjs";

/** A pair under this score is left to the repair (in standard deviations over the picture's own mean). */
export const BANK_LINE_FLOOR = 0.8;
/** How many of a line's pictures an empty shot may be given: the best may be broken, off the lock or on screen nearby. */
export const OPTIONS_A_LINE = 16;
/**
 * How many are written down: a second showing needs one the film has not shown (render/fresh-pictures.mjs), and the first 16 were mostly
 * on screen already (Deepwater run 51534959760: 4 of 87 repeats found one while 148 bank pictures were never used).
 */
export const OPTIONS_KEPT = 80;

const plain = (/** @type {unknown} */ s) => ` ${String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/**
 * Does the line name the other place a bank picture shows (`elsewhere`, engine/src/topic-banks.mjs placeElsewhere)? "Bonnet Carre
 * Spillway" is said as "Bonnet Carre". Only the name counts: "a spillway" does not. @param {string} place @param {unknown} line
 */
export const namesPlace = (place, line) => {
  const name = plain(place).trim().split(" ");
  return plain(line).includes(` ${name.length > 1 ? name.slice(0, -1).join(" ") : name[0]} `);
};

/** "Most coal camps", "every mine": words about such things in general, not about the story's own. */
const IN_GENERAL = /\b(?:any|every|each|all|(?<!\bthe )most|many|other|typical) (?:(?!(?:of|the|this|that|its) )[a-z]+ ){0,2}(?:town|camp|mine|dam|bridge|tower|tunnel|house|company|companie)s?\b/;

/** A line that tells what happened: another structure under it reads as the event itself (a Swedish bridge, unjoined, as the broken Skyway). */
export const TELLS_EVENT = /\b(?:collaps\w*|fell|fallen|struck|rammed|gave way|broke|broken|failed|disaster|wreck\w*|explo\w*|flooded|killed|died|that (?:morning|night|day))\b/;

/**
 * A picture borrowed from another place of the same kind (`borrowed`: the story's own names) never stands as the story's own place:
 * only under words about such things in general that name none of the story's and tell nothing of what happened. Buffalo Creek's bank held a museum town at Beckley
 * and company houses at Grant Town, offered to any line. @param {string[]} names @param {unknown} line
 */
export const borrowedFits = (names, line) => {
  const said = plain(line);
  return IN_GENERAL.test(said) && !TELLS_EVENT.test(said) && !names.some((n) => said.includes(` ${n} `));
};

/**
 * The things and works a general picture may stand for: [what the line says, what the picture's own record shows]. No whole
 * structure (bridge, dam, rig, reservoir): another one of those reads as the story's own.
 */
const SCENES = [
  [/\b(?:drill(?:s|ed|ing)?|drillers?|drill ?floor|drill ?pipe|derrick)\b/i, /\b(?:drill(?:ing|er|ers)?|drill ?floor|drill ?pipe|derrick)\b/i],
  [/\b(?:control room|consoles?|gauges?|control panels?)\b/i, /\b(?:control room|consoles?|control panels?|gauges?)\b/i],
  [/\b(?:drilling mud|mud pits?|mud pumps?)\b/i, /\b(?:drilling mud|mud pits?|mud pumps?|shale shakers?)\b/i],
  [/\b(?:pumps?|pumping)\b/i, /\b(?:pumps?|pumping)\b/i],
  [/\b(?:crews?|workers|workmen)\b/i, /\b(?:crews?|workers?|workmen|laborers?|roughnecks?|men at work)\b/i],
  [/\b(?:coal mines?|miners?|mine shafts?|tipples?)\b/i, /\b(?:coal mines?|miners?|mine shafts?|tipples?|colliery)\b/i],
  [/\b(?:coal camps?|company towns?|mining towns?)\b/i, /\b(?:coal camps?|company (?:town|houses?)|mining (?:camp|town))\b/i],
  [/^(?!.*\b(?:water|river|current|flood)\b).*\b(?:excavat\w+|digging|dug|steam shovels?)\b/i, /\b(?:excavat\w+|digging|steam shovels?)\b/i],
  [/\b(?:concrete|cofferdams?)\b/i, /\b(?:concrete|cofferdams?)\b/i],
  [/\b(?:pile ?driv\w+|piles)\b/i, /\b(?:pile ?driv\w+|piles)\b/i],
  [/\b(?:weld\w*|rivet\w*)\b/i, /\b(?:weld\w*|rivet\w*)\b/i],
  [/\bcranes?\b/i, /\bcranes?\b/i],
  [/\bbarges?\b/i, /\bbarges?\b/i],
  [/\b(?:tugboats?|tugs)\b/i, /\b(?:tugboats?|tugs?)\b/i],
  [/\b(?:helicopters?)\b/i, /\bhelicopters?\b/i],
  [/\b(?:boats?|vessels?|ships?|freighters?)\b/i, /\b(?:boats?|vessels?|ships?|freighters?)\b/i],
  [/\b(?:at sea|open water|ocean|offshore|waves)\b/i, /\b(?:at sea|open water|ocean|offshore|waves)\b/i],
  [/\b(?:inspectors?|inspections?)\b/i, /\b(?:inspectors?|inspect(?:s|ing|ion|ions)?)\b/i],
  [/\b(?:laborator(?:y|ies))\b/i, /\blaborator(?:y|ies)\b/i],
];
const STRUCTURE = /\b(?:dams?|bridges?|spillways?|reservoirs?|viaducts?|tunnels?|towers?|walkways?)\b/i;
const OWN_PARTS = /\b(?:dam|bridge|spillway|reservoir|rig|platform|tunnel|tower|walkway|structure|gates?|walls?|piers?|spans?)\b/i;
const NAME_FOLLOWS = /^(?:\p{Lu}\S*|and|had|has|was|said|says|ran|went|saw|told|took|got|stood|came|left|wrote|asked|knew|began|watched|looked|called|worked|would|could)$/u;
const EXACT_DATE = /\b(?:january|february|march|april|june|july|august|september|october|november|december)\b|\bMay\s+\d|\b(?:1[6-9]\d\d|20\d\d)\b|\b\d{1,2}:\d\d\b|\b[ap]\.m\./i;
/** Words a sentence opens with that are nobody's name. */
const OPENERS = new Set("the a an in on at of to he she they it we you i this that these those there here then but and or so yet when while where for by with from as after before during every each most many some no not only even now still soon later once all both his her their its our one two three four five six seven eight nine ten crews crew workers men women miners drillers driller engineers inspectors drilling building pumps boats ships barges cranes helicopters inside outside below above beneath beside down up far deep out over under near between through around if because although until since how what why who which such another other more less first next last finally instead today tonight".split(" "));
/** A line that names a person, a place or an exact date: a capital inside a sentence, an unusual first word, a date or a clock. @param {unknown} line */
export function namesWhoWhereWhen(line) {
  const text = String(line ?? "");
  if (EXACT_DATE.test(text)) return true;
  return text.split(/(?<=[.!?]["”']?)\s+/).some((sentence) => {
    const words = sentence.split(/\s+/).map((w) => w.replace(/^[^\p{L}]+|[^\p{L}’']+$/gu, "")).filter(Boolean);
    // The first word is capital anyway: a name when a capital, a possessive or what a person does follows it.
    return words.some((w, i) => /^\p{Lu}/u.test(w) && w !== "I" && (i > 0 || (!OPENERS.has(w.toLowerCase()) && (/['’]s$/.test(w) || /^\p{Lu}{2}/u.test(w) || NAME_FOLLOWS.test(words[1] ?? "")))));
  });
}
/** The same words of harm the general clips are held to, beside what tells of the event itself. */
const HARM = /\b(?:blasts?|blew|blow[- ]?outs?|fires?|fireball|burn\w*|sank|sink\w*|collaps\w+|fail(?:s|ed|ure|ures|ing)?|burst\w*|breach\w*|ruptur\w+|falls?|died|dies|dead|deaths?|injur\w+|disaster\w*|catastroph\w+|crash\w*|leak\w*|spill\w*|flood\w*|crater|erosion|erod\w+|evacuat\w+|damage\w*|fear\w*|hit|hits|strikes?|brushed|victims?|survivors?|missing|rescue\w*|bodies|body|alarms?|warn\w+|trapped|escaped?|blown|blowing|yell\w+|scream\w+|shout\w+|lights? (?:went )?out|went dark|kick(?:ed)?|flowing in(?:to)?|coming into|not sealed|not quiet|high pressure|pressure .{0,30}rose|buckl\w+|miswired|too late|no power|(?:not|never) close[d]?)\b/i;
export const tellsHarm = (/** @type {unknown} */ line) => TELLS_EVENT.test(plain(line)) || HARM.test(String(line ?? ""));

/**
 * The scene-word rule: may a general picture stand under this line because the line names the thing or the work the picture's own record
 * shows ("the driller watched the pressure": a driller's console)? Never under what happened, a name, a place or an exact date.
 * @param {{ title?: unknown, caption?: unknown }} entry @param {unknown} line
 */
export function sceneWordFits(entry, line) {
  const said = String(line ?? "");
  if (tellsHarm(said) || namesWhoWhereWhen(said)) return false;
  const record = `${entry?.title ?? ""} ${entry?.caption ?? ""}`.replace(/corps of engineers/gi, " ");
  // Another dam or bridge under a line about the story's own one, or its parts, reads as it ("the most important dam", "11 gates").
  if (STRUCTURE.test(record) && (OWN_PARTS.test(said) || /^\s*(?:it|this|each)\b/i.test(said))) return false;
  return SCENES.some(([l, r]) => /** @type {RegExp} */ (l).test(said) && /** @type {RegExp} */ (r).test(record));
}

/** What may never be a general picture: it shows a thing going wrong, or mourns one. */
const NOT_GENERAL = /\b(?:on fire|fires?|burn\w*|explo\w*|blow[- ]?outs?|sink\w*|sank|spill\w*|slicks?|wreck\w*|disaster\w*|collaps\w*|funeral|memorial|casualt\w*|flight deck|casino|mall|restaurant)\b/i;
/** Can this record stand as a general picture at all: it shows a thing of the scene words and no harm. @param {{ title?: unknown, caption?: unknown }} entry */
export function showsScene(entry) {
  const record = `${entry?.title ?? ""} ${entry?.caption ?? ""}`.replace(/corps of engineers/gi, " ");
  return !NOT_GENERAL.test(record) && SCENES.some(([, r]) => /** @type {RegExp} */ (r).test(record));
}

/** A general picture under a line: words about such things in general, or the scene-word rule. @param {any} entry @param {unknown} line */
export const generalFits = (entry, line) => borrowedFits(entry.borrowed, line) || (sceneWordFits(entry, line) && !entry.borrowed.some((/** @type {string} */ n) => plain(line).includes(` ${n} `)));

/** The small on-screen words that say a picture is of the kind and not of the story (credit-chips.mjs draws them always). */
export const GENERAL_LABEL = Object.freeze({ still: "Representative image", clip: "Representative footage" });

/**
 * Every shot showing a general picture wears the word, and a shot that lost it drops it. Last, after every pass that picks. In place.
 * @param {any[]} video @param {any[]} bank the whole bank, the marked entries too @returns {number} shots labelled
 */
export function labelGeneral(video, bank) {
  const urls = new Set((bank ?? []).filter((e) => e?.borrowed).map((e) => String(e.url ?? e.mediaUrl)));
  let n = 0;
  for (const v of video) {
    const rest = String(v.chip ?? "").split(" · ").filter((x) => x && x !== v.generalLabel);
    const label = v.type === "clip" && v.url && (v.general === true || urls.has(String(v.url))) ? (v.still ? GENERAL_LABEL.still : GENERAL_LABEL.clip) : "";
    if (!label && !v.generalLabel) continue;
    if (label) { v.generalLabel = label; rest.push(label); n += 1; } else delete v.generalLabel;
    v.chip = rest.join(" · ");
  }
  return n;
}

/**
 * A card still bare takes a general still whose record shows what its words name (the same rule as the general clips), each once. In place.
 * @param {any[]} video @param {any[]} bank @param {{ captions?: any[], bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (entry: any) => boolean }} [o]
 * @returns {{ id: string, title: string, line: string }[]}
 */
export function generalStillsOnCards(video, bank, o = {}) {
  const used = new Set(video.map((v) => String(v.url ?? "")));
  const pool = (bank ?? []).filter((e) => e?.borrowed && e.still !== false && e.document !== true && e.aiGenerated !== true);
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  /** @type {{ id: string, title: string, line: string }[]} */ const out = [];
  for (const v of video) {
    if (v?.type !== "card" || strategyKind(v) !== "kinetic" || v.moment || v.locked || v.owner || v.coldOpen) continue;
    const line = `${v.said ?? ""} ${v.text ?? ""} ${spokenOver(o.captions, Number(v.start), Number(v.end))}`;
    const e = pool.find((x) => { const url = String(x.url ?? x.mediaUrl); return url && !used.has(url) && !o.bad?.has(url) && !o.refuse?.(url) && (!o.accept || o.accept(x)) && generalFits(x, line) && (!x.elsewhere || namesPlace(String(x.elsewhere), line)); });
    if (!e) continue;
    const url = String(e.url ?? e.mediaUrl);
    used.add(url);
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "smallDocument"]) delete v[f];
    Object.assign(v, { type: "clip", shotType: "archival-photo", url, sourceIn: 0, still: true, motion: "push", held: false });
    wearRecord(v, e);
    if (!v.move) fillMove(v, moves);
    out.push({ id: String(v.id), title: String(e.title ?? ""), line: line.trim() });
  }
  return out;
}

/** May this bank picture be offered to this line: the film's own place always, another one only when the line names it. @param {any} entry @param {unknown} line */
export const offeredTo = (entry, line) => (!entry?.borrowed || generalFits(entry, line)) && (!entry?.elsewhere || namesPlace(String(entry.elsewhere), line));

/**
 * The last word on other places: a shot showing a bank picture of another structure, under words that do not name it (held over from
 * the line before, or chosen before the bank marked it), takes a picture of the film's own: one looked at for its time, else one whose
 * record shares a word with the line, else the picture beside it. With none of these it stays: no shot is emptied. Changes `video` in place.
 * @param {any[]} video @param {any[]} bank the whole bank, the marked entries too
 * @param {{ lines?: { start: number, end: number, options: { url: string }[] }[], captions?: any[], bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (entry: any) => boolean }} [o]
 * @returns {{ wrong: number, changed: { id: string, from: string, to: string, place: string }[] }}
 */
export function keepToNamedLines(video, bank, o = {}) {
  /** @type {Map<string, any>} */ const places = new Map();
  for (const e of bank ?? []) if (e?.elsewhere || e?.borrowed) for (const k of [e.url ?? e.mediaUrl, e.sourcePageUrl]) if (k) places.set(String(k), e);
  const marked = (/** @type {any} */ v) => places.get(String(v.url ?? "")) ?? places.get(String(v.sourcePageUrl ?? "")) ?? null;
  const placeOf = (/** @type {any} */ v) => String(marked(v)?.elsewhere ?? (marked(v) ? "another place" : ""));
  const own = (bank ?? []).filter((e) => {
    const url = String(e?.url ?? e?.mediaUrl ?? "");
    return url && !e.elsewhere && !e.borrowed && e.still !== false && e.document !== true && e.aiGenerated !== true && e.origin !== "owner-library" && !places.has(url) && !o.bad?.has(url) && !o.refuse?.(url) && (!o.accept || o.accept(e));
  });
  const by = new Map(own.map((e) => [String(e.url ?? e.mediaUrl), e]));
  const lineOf = (/** @type {any} */ v) => `${v.said ?? ""} ${spokenOver(o.captions, Number(v.start), Number(v.end))}`;
  const wrong = video.filter((v) => v.type === "clip" && v.url && placeOf(v) && !offeredTo(marked(v), lineOf(v)));
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  const near = (/** @type {any} */ v, /** @type {string} */ url) => video.some((x) => x !== v && x.url === url && Number(x.start) < Number(v.end) + NO_REPEAT_SECONDS && Number(x.end) > Number(v.start) - NO_REPEAT_SECONDS);
  const uses = (/** @type {string} */ url) => video.filter((x) => x.url === url).length;
  /** @type {{ id: string, from: string, to: string, place: string }[]} */ const changed = [];
  for (const v of wrong) {
    const a = Number(v.start), b = Number(v.end), need = new Set(topicWords(lineOf(v)));
    const looked = (o.lines ?? []).filter((l) => Math.min(b, l.end) - Math.max(a, l.start) >= (b - a) / 2).flatMap((l) => l.options.map((x) => by.get(String(x.url)))).filter(Boolean);
    const worded = own.map((e) => ({ e, n: topicWords(`${e.title ?? ""} ${e.caption ?? ""}`).filter((w) => need.has(w)).length })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n).map((x) => x.e);
    const found = [...looked, ...worded].filter((e) => !near(v, String(e.url ?? e.mediaUrl)));
    let pick = found.find((e) => !uses(String(e.url ?? e.mediaUrl))) ?? found[0];
    let donor = null;
    if (!pick) {
      const i = video.indexOf(v);
      donor = [-1, 1, -2, 2].map((d) => video[i + d]).find((d) => d?.type === "clip" && d.url && d.still && !d.coldOpen && !placeOf(d)) ?? null;
      pick = donor ? { url: donor.url, sourcePageUrl: donor.sourcePageUrl, licence: donor.licence, title: donor.sourceTitle, creator: donor.author } : null;
    }
    if (!pick) continue;
    const from = String(v.url), place = placeOf(v), to = String(pick.url ?? pick.mediaUrl);
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "smallDocument", "speed", "frame", "focus", "crop", "colour", "colourised", "eyes", "relevance", "bankLine"]) delete v[f];
    Object.assign(v, { type: "clip", shotType: "archival-photo", url: to, sourceIn: 0, still: true, motion: "push", held: Boolean(donor) });
    wearRecord(v, pick);
    if (!v.move) fillMove(v, moves);
    changed.push({ id: String(v.id), from, to, place });
  }
  return { wrong: wrong.length, changed };
}

/**
 * Keeping another structure's pictures off other lines leaves a film fewer pictures of its own (Old River run 51360071052: 33 of 132
 * bank pictures), and the repair then typed the words on black. Only for such a film: a card of plain words takes a picture again, one
 * of a place the line names first, else the film's own picture shown least and longest ago. A repeat beats words on black. In place.
 * @param {any[]} video @param {any[]} bank the whole bank @param {{ captions?: any[], bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (entry: any) => boolean }} [o]
 * @returns {{ id: string, url: string }[]}
 */
export function picturePlainCards(video, bank, o = {}) {
  if (!(bank ?? []).some((e) => e?.elsewhere || e?.borrowed)) return [];
  const usable = bank.filter((e) => {
    const url = String(e?.url ?? e?.mediaUrl ?? "");
    return url && e.still !== false && e.document !== true && e.aiGenerated !== true && e.origin !== "owner-library" && !o.bad?.has(url) && !o.refuse?.(url) && (!o.accept || o.accept(e));
  });
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  /** @type {{ id: string, url: string }[]} */ const out = [];
  for (const [i, v] of video.entries()) {
    if (v?.type !== "card" || strategyKind(v) !== "kinetic") continue;
    const line = `${v.said ?? ""} ${v.text ?? ""} ${spokenOver(o.captions, Number(v.start), Number(v.end))}`;
    const near = new Set(video.slice(Math.max(0, i - 3), i + 4).map((x) => String(x.url ?? "")));
    const last = (/** @type {string} */ url) => video.slice(0, i).reduce((t, x) => (x.url === url ? Number(x.end) : t), -Infinity);
    const ranked = usable.filter((e) => offeredTo(e, line)).map((e) => { const url = String(e.url ?? e.mediaUrl); return { e, url, named: e.elsewhere ? 1 : 0, uses: video.filter((x) => x.url === url).length, last: last(url) }; })
      .filter((x) => !near.has(x.url)).sort((a, b) => b.named - a.named || a.uses - b.uses || a.last - b.last);
    const pick = ranked[0];
    if (!pick) continue;
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "smallDocument", "mechFill", "backdrop"]) delete v[f];
    Object.assign(v, { type: "clip", shotType: "archival-photo", url: pick.url, sourceIn: 0, still: true, motion: "push", held: false });
    wearRecord(v, pick.e);
    if (!v.move) fillMove(v, moves);
    out.push({ id: String(v.id), url: pick.url });
  }
  return out;
}

/** A drawing shows at most this often: a second time only for another line far from the first. */
const DRAWING_USES = 2;

/**
 * The investigation's drawings and named witnesses sit on the lines that name their part (an entry's `says`), and nowhere else: no likeness score decides.
 * Takes a photograph or a card of plain words; a cold open, an event moment, the first 30 seconds and another drawing stay.
 * Changes `video` in place. @param {any[]} video @param {any[]} drawings bank entries with `says` @param {{ captions?: any[] }} [o]
 * @returns {{ id: string, url: string }[]}
 */
export function seatNamedDrawings(video, drawings, o = {}) {
  const rows = (drawings ?? []).filter((e) => e?.says?.length && e.url);
  /** @type {{ id: string, url: string }[]} */ const out = [];
  if (!rows.length) return out;
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  for (const v of video) {
    if (Number(v.start) < 30 || v.coldOpen || v.moment) continue;
    if (!(v.type === "clip" || (v.type === "card" && strategyKind(v) === "kinetic"))) continue;
    const line = plain(`${v.said ?? ""} ${spokenOver(o.captions, Number(v.start), Number(v.end))}`);
    const near = (/** @type {string} */ url) => video.some((x) => x !== v && x.url === url && Number(x.start) < Number(v.end) + NO_REPEAT_SECONDS && Number(x.end) > Number(v.start) - NO_REPEAT_SECONDS);
    const uses = (/** @type {string} */ url) => video.filter((x) => x.url === url).length;
    // The longest words the line says first: "blind shear ram" before "blowout preventer".
    const found = rows.map((e) => ({ e, n: Math.max(0, ...e.says.filter((/** @type {string} */ w) => line.includes(plain(w))).map((/** @type {string} */ w) => w.length)) }))
      .filter((x) => x.n > 0 && uses(x.e.url) < DRAWING_USES && !near(x.e.url)).sort((a, b) => b.n - a.n || uses(a.e.url) - uses(b.e.url));
    const pick = found[0]?.e;
    if (!pick || rows.some((e) => e.url === v.url)) continue;
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "mechFill", "backdrop", "eyes", "relevance", "bankLine", "crop", "focus", "frame", "speed", "colour", "colourised", "detail", "punchIns"]) delete v[f];
    const drawn = /[#&]figure=/.test(String(pick.sourcePageUrl ?? ""));
    Object.assign(v, { type: "clip", shotType: drawn ? "document" : "archival-photo", url: pick.url, sourceIn: 0, still: true, motion: "push", held: false, ...(drawn ? { smallDocument: true } : {}) });
    wearRecord(v, pick);
    if (!v.move) fillMove(v, moves);
    out.push({ id: String(v.id), url: pick.url });
  }
  return out;
}

const dot = (/** @type {ArrayLike<number>} */ a, /** @type {ArrayLike<number>} */ b) => { let n = 0; for (let k = 0; k < a.length; k += 1) n += a[k] * b[k]; return n; };

/**
 * Each picture's likeness to each line, less that picture's mean over all lines (some pictures are near to everything), in deviations.
 * @param {ArrayLike<number>[]} lines @param {(ArrayLike<number> | null | undefined)[]} pictures @returns {number[][]} [line][picture]; -Infinity where the picture has no vector
 */
export function centredScores(lines, pictures) {
  const raw = lines.map((l) => pictures.map((p) => (p?.length ? dot(l, p) : NaN)));
  const mean = pictures.map((p, i) => (p?.length ? raw.reduce((n, r) => n + r[i], 0) / (raw.length || 1) : NaN));
  let sum = 0, count = 0;
  for (const r of raw) r.forEach((x, i) => { if (Number.isFinite(x)) { sum += (x - mean[i]) ** 2; count += 1; } });
  const sd = Math.sqrt(sum / (count || 1)) || 1;
  return raw.map((r) => r.map((x, i) => (Number.isFinite(x) ? (x - mean[i]) / sd : -Infinity)));
}

/**
 * The best bank pictures for each line: half what the picture shows, half what its archive says about it.
 * @param {{ line: ArrayLike<number>[], shown: (ArrayLike<number> | null | undefined)[], told: ArrayLike<number>[] }} v
 * @returns {{ picture: number, score: number }[][]} per line, best first
 */
export function bankOptions(v) {
  const shown = centredScores(v.line, v.shown), told = centredScores(v.line, v.told);
  return shown.map((r, l) => r.map((s, picture) => ({ picture, score: Math.round(((s + told[l][picture]) / 2) * 1000) / 1000 }))
    .filter((x) => x.score >= BANK_LINE_FLOOR).sort((a, b) => b.score - a.score).slice(0, OPTIONS_KEPT));
}

/**
 * Put the bank's pictures on the empty shots (and cards of plain words) whose line they fit, best pair first. A picture shows at most
 * `maxUses` times in the film, a small document once, never twice within the window. Changes `video` in place.
 * @param {any[]} video @param {{ start: number, end: number, options: { url: string, score: number }[] }[]} lines @param {any[]} bank
 * @param {{ empty?: Iterable<string>, bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (entry: any) => boolean, maxUses?: number, window?: number }} [o]
 * @returns {{ id: string, url: string }[]}
 */
export function seatBankOnLines(video, lines, bank, o = {}) {
  const empty = new Set([...(o.empty ?? [])].map(String)), window = o.window ?? NO_REPEAT_SECONDS;
  const by = new Map(bank.map((e) => [String(e?.url ?? e?.mediaUrl ?? ""), e]));
  const open = video.filter((v) => empty.has(String(v.id)) || (v.type === "card" && strategyKind(v) === "kinetic"));
  const free = new Set(open);
  const shows = (/** @type {any} */ v, /** @type {string} */ url) => !free.has(v) && String(v.url ?? "") === url;
  const pairs = [];
  for (const v of open) {
    const a = Number(v.start), b = Number(v.end);
    for (const l of lines) {
      if (Math.min(b, l.end) - Math.max(a, l.start) < (b - a) / 2) continue;
      // Another place's picture only under words that name it (the line's own sentence, else what the shot says).
      const said = `${/** @type {any} */ (l).line ?? ""} ${v.said ?? ""}`;
      for (const x of l.options.filter((y) => offeredTo(by.get(String(y.url)), said)).slice(0, OPTIONS_A_LINE)) pairs.push({ v, url: String(x.url), score: x.score });
    }
  }
  const moves = video.filter((x) => x.move).map((x) => x.move);
  /** @type {{ id: string, url: string }[]} */ const seated = [];
  for (const { v, url } of pairs.sort((p, q) => q.score - p.score)) {
    const e = by.get(url);
    if (!free.has(v) || !e || o.bad?.has(url) || o.refuse?.(url) || (o.accept && !o.accept(e))) continue;
    if (video.filter((x) => shows(x, url)).length >= (e.document === true ? 1 : o.maxUses ?? 2)) continue;
    if (video.some((x) => shows(x, url) && Number(x.start) < Number(v.end) + window && Number(x.end) > Number(v.start) - window)) continue;
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "smallDocument"]) delete v[f];
    Object.assign(v, { type: "clip", shotType: e.document === true ? "document" : "archival-photo", url, sourceIn: 0, still: true, motion: "push", held: false, bankLine: true });
    if (e.document === true) v.smallDocument = true;
    wearRecord(v, e);
    if (!v.move) fillMove(v, moves);
    free.delete(v);
    seated.push({ id: String(v.id), url });
  }
  return seated;
}
