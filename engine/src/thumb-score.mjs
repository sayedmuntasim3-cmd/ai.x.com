/**
 * The ten-point reading of a finished thumbnail (31 Dec 2026, lane T): five questions, two points each, measured on the picture that is
 * delivered and as a phone shows it (render/thumb-measure.py), against the niche's own hits (engine/data/thumb-references.json).
 *
 * What it is: a check that a thumbnail is readable, has one subject, asks something, looks like a clean photograph and is true.
 * What it is NOT: a forecast of clicks. On 2,438 thumbnails of 57 channels nothing measured here tells a channel's risers from its
 * weak films much better than a coin (the numbers stand in the data file). A 9 says "nothing is wrong with it", never "it will be clicked".
 * Pure (browser + Node).
 */

/** The five reasons to click that recur in the niche's 24 hits (sorted by eye, 31 Dec 2026); a film's three thumbnails take different ones where its pictures allow. */
export const CATEGORIES = Object.freeze({
  whole: { name: "the whole broken thing", about: "one structure seen whole with its break open (9 of 24 hits: Taum Sauk, Oroville, Surfside, Fern Hollow, Teton, Edenville)" },
  spot: { name: "the spot that failed", about: "a ring, an arrow or a window on the exact place (3 of 24 are built on it, 6 of 24 carry a mark; so do 4 of 20 weak films)" },
  moment: { name: "the moment itself", about: "fire, water or the fall while it happens (4 of 24: Deepwater twice, Tacoma, Hyatt's last minutes)" },
  verdict: { name: "the wrong verdict", about: "a line that the picture contradicts (4 of 24: \"This feels illegal\", \"Held by glue?\", \"Unsinkable\")" },
  aftermath: { name: "what it left behind", about: "a car, a house, a street: harm at human size (4 of 24)" },
});

/** How much a line asks a stranger who has not read the title, 0-1, by the claim's device (engine/src/thumb-claims.mjs). */
const ASKS = Object.freeze(/** @type {Record<string, number>} */ ({
  safe: 1, fine: 1, test: 1, checked: 1, left: 0.95, fill: 0.95, first: 0.95, odd: 0.95, wrong: 0.95, thin: 0.95, hidden: 0.95, leaking: 0.95, menace: 0.95, missed: 1, ahead: 1, predicted: 1, anyway: 1, knew: 1, warned: 0.95,
  part: 0.95, power: 0.9, signs: 0.95, unreviewed: 0.9, unseen: 0.9, nobody: 0.8, never: 0.9, gone: 0.95, times: 0.85, amount: 0.85, force: 0.85, cold: 0.85, parts: 0.9, rushed: 0.85, share: 0.8, age: 0.8, only: 0.85, swept: 0.85,
  without: 0.9, again: 1, ground: 0.95, burned: 0.75, fled: 0.8, since: 0.6, toll: 0.6, size: 0.4, cause: 0.8, line: 0.6,
}));
/** A number with nothing to hold on to: "15 MINUTES", "ONLY 60%". */
const BARE = /^(?:ONLY |ABOUT |JUST )?[\d,.]+ ?(?:%|SECONDS?|MINUTES?|HOURS?|DAYS?|FEET|INCHES|PERCENT)?$/;

const clamp = (/** @type {number} */ v) => Math.max(0, Math.min(1, v));
const between = (/** @type {number} */ v, /** @type {number} */ none, /** @type {number} */ full) => clamp((v - none) / (full - none));

/** What the words ask, 0-1. Pure. @param {string} words @param {string} [device] */
export function asks(words, device) {
  const w = String(words ?? "").toUpperCase().replace(/["'\u201c\u201d]/g, "").trim();
  if (!w) return 0.35;
  if (BARE.test(w)) return 0.15;
  // "A MAJOR ERROR", "HIDDEN FAULT": any disaster could wear it, and a stranger learns nothing of this one (1 Jan 2027).
  if (/^(?:A (?:(?:MAJOR|SERIOUS|FATAL|GRAVE) (?:ERROR|MISTAKE|FLAW)|DESIGN MISTAKE)|HIDDEN (?:FAULT|FLAW|MISTAKE|DEFECT))$/.test(w)) return 0.6;
  if (device && ASKS[device] !== undefined) return ASKS[device];
  if (/\?$/.test(w)) return 0.8;
  if (/\b(?:WARNED|KNEW|IGNORED|HIDDEN|WRONG|FLAW|MISTAKE|ERROR|NEVER|NOBODY|SAFE|ILLEGAL|GLUE|UNSINKABLE)\b/.test(w)) return 0.9;
  return /\d/.test(w) ? 0.6 : 0.4;
}

/**
 * @typedef {{ words?: string, device?: string, proof?: string, wordsProof?: string, capHeightPct?: number, phonePx?: number, coversPct?: number, onTopicChecked?: boolean, source?: string, clear?: number, pictureClear?: number, failureSeen?: number,
 *   marker?: { kind: string, sure?: number } | null, measured?: any, look?: any, picture?: string, category?: string, id?: string, colourised?: boolean, pictureKind?: string }} Finished
 */

/**
 * @param {Finished} t a finished thumbnail; `look` holds render/thumb-measure.py's numbers
 * @param {{ range?: Record<string, { p10: number, p50: number, p75?: number, p90: number }>, others?: Finished[] }} [o] the hits' ranges, and the film's other thumbnails
 * @returns {{ score: number, parts: { phone: number, subject: number, gap: number, picture: number, truth: number }, misses: string[], measured: boolean }}
 */
export function scoreThumbnail(t, o = {}) {
  const m = t.look ?? {}, r = o.range ?? {};
  /** @type {string[]} */
  const misses = [];
  const miss = (/** @type {number} */ got, /** @type {string} */ why) => { if (got < 0.85) misses.push(why); return got; };
  const words = String(t.words ?? "").trim().split(/\s+/).filter(Boolean);
  const measured = Number.isFinite(Number(m.dead));

  // 1. Read on a phone (168x94): the smallest line, its contrast, few words.
  const px = Number(t.phonePx ?? (Number(t.capHeightPct) || 0) * 0.94);
  const phone = words.length ? 2 * Math.min(miss(between(px, 7, 15), `smallest line ${px.toFixed(0)} px on a phone (15)`), miss(between(Number(m.wordsContrast ?? 0), 2, 7), `words ${m.wordsContrast ?? "?"}:1 on a phone (7)`), miss(words.length <= 3 ? 1 : words.length === 4 ? 0.92 : 0.4, `${words.length} words (2-4)`)) : 0;

  // 2. One subject: a thing a stranger can name, not hidden by the words, and the eye not pulled to many places.
  const clear = Number(t.pictureClear ?? t.clear ?? 0.6);
  const many = Number(m.points ?? 3);
  let subject = 2 * Math.min(miss(between(clear, 0, 0.85), `no one thing a stranger can name (${clear.toFixed(2)})`), miss(1 - between(Number(t.coversPct ?? 0), 14, 45), `the words cover ${t.coversPct}% of the failure`), miss(t.failureSeen === undefined ? 1 : between(Number(t.failureSeen), 0.4, 0.8), `only ${Math.round(100 * Number(t.failureSeen))}% of the failure in the frame`), miss(1 - 0.5 * between(many, (r.points?.p90 ?? 4.7), 9), `${many} places pull the eye`));
  if (t.marker && t.marker.sure !== undefined && t.marker.sure < 0.5) { subject *= 0.5; misses.push("a marker on a place that is not sure"); }

  // 3. One question, that the other two thumbnails do not ask as well.
  let gap = 2 * miss(asks(t.words ?? "", t.device), `"${words.join(" ")}" says little to a stranger`);
  const same = (o.others ?? []).filter((x) => x !== t && !(x.id && x.id === t.id) && String(x.words ?? "").toUpperCase() === String(t.words ?? "").toUpperCase()).length;
  if (same) { gap *= 0.5; misses.push(`the same line on ${same + 1} of the thumbnails`); }

  // 4. A clean photograph: inside what the niche's hits measure. Each fault costs by how far it lies outside.
  const over = (/** @type {string} */ k, /** @type {number} */ top, /** @type {number} */ bad, /** @type {string} */ why) => { const v = Number(m[k]); return Number.isFinite(v) ? miss(1 - between(v, top, bad), `${why} (${v}, most hits up to ${top})`) : 1; };
  const under = (/** @type {string} */ k, /** @type {number} */ low, /** @type {number} */ bad, /** @type {string} */ why) => { const v = Number(m[k]); return Number.isFinite(v) ? miss(between(v, bad, low), `${why} (${v}, most hits from ${low})`) : 1; };
  const burning = Number(m.cast) > 0 && Number(m.hues) > (r.hues?.p50 ?? 36);
  const faults = [
    over("dead", r.dead?.p75 ?? 0.07, 0.2, "dead black"), over("empty", r.empty?.p75 ?? 0.07, 0.36, "empty dark ground"), over("clip", r.clip?.p90 ?? 0.106, 0.24, "burnt or drowned light"), over("crunch", r.crunch?.p90 ?? 0.86, 1.25, "over-processed: hard local contrast"), over("punch", r.punch?.p90 ?? 0.51, 0.95, "over-processed: salt and halos"),
    burning ? 1 : over("cast", r.cast?.p90 ?? 68, 110, "one tint over everything"), under("spread", 34, 18, "flat, no contrast"), under("luma", 50, 25, "too dark"), under("colour", 9, 2, "black and white"),
  ];
  const picture = measured ? 2 * faults.reduce((a, f) => a * (0.35 + 0.65 * f), 1) : 1;
  if (!measured) misses.push("the finished picture was not measured");

  // 5. True: the sentence, the event's own picture, nothing made.
  const proof = Boolean(t.proof ?? t.wordsProof);
  let truth = 2;
  if (!proof) { truth -= 0.7; misses.push("no sentence of the film is kept for the words"); }
  if (t.onTopicChecked === false) { truth = 0; misses.push("the picture is not checked to be the subject"); }
  if (t.source && t.source !== "hero" && t.source !== "archive-picture") { truth = Math.min(truth, 1); misses.push("not a true picture of the subject"); }
  if (t.pictureKind && !["photo", "film-frame"].includes(t.pictureKind)) { truth = 0; misses.push("a made picture"); }

  const parts = { phone, subject, gap, picture, truth };
  const sum = phone + subject + gap + picture + truth;
  // The weakest answer holds the whole back: a perfect line on a ruined picture is not an 8.
  const least = Math.min(phone, subject, gap, picture, truth);
  const score = Math.max(0, Math.min(sum, 3.4 + 3.3 * least));
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  return { score: r1(score), parts: { phone: r1(phone), subject: r1(subject), gap: r1(gap), picture: r1(picture), truth: r1(truth) }, misses, measured };
}
