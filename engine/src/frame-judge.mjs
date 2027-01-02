/**
 * W14: the judge that watches every frame. A finished film is sampled every 2 s (the runner,
 * render/frame-judge.mjs, measures each sampled frame's pixels; an eyes model with canSee() may add a picture-word
 * match per frame) and read together with the timeline and the narration. Ten dimensions are scored 0-10 against the
 * ONE recipe (film-recipe.mjs `filmRecipe()`), then one overall 0-10. Ready is 8 or more AND no dimension under 5.
 * Every dimension under 8 yields concrete fix orders (which shots, which seconds, what to change); the ones that are
 * a picture swap are executed automatically by judge-revise.mjs, the rest are listed for the owner and the Boss.
 *
 * Calibration: a film that follows the recipe scores 8 or more, the weak earlier film shape scores about 3.7
 * (see engine/test/frame-judge.test.mjs: both fixtures are stated there as constructed stand-ins, not real films).
 * A dimension whose input is missing is "unmeasured", left out, never counted as pass or zero; fewer than 7 measured
 * dimensions means no score at all. Pure: no network, no disk.
 */
import { filmRecipe, drawingInterval, drawingTime } from "./film-recipe.mjs";
import { sameLookRuns } from "./footage-variety.mjs";
import { msg } from "./messages.mjs";
import { scoreTitle } from "./packaging.mjs";
import { recordPage } from "./picture-identity.mjs";
import { footageKey } from "./footage-key.mjs";

export const FRAME_STEP_SECONDS = 2;
export const JUDGE_READY = 8;
/** A dimension under this keeps the film from Ready whatever the average says. */
export const DIMENSION_FLOOR = 5;
/** The CLIP relevance floor the critic and the contact sheet already use. */
export const RELEVANCE_FLOOR = 0.25;
export const DIMENSIONS = Object.freeze(["hook", "pictureWord", "archive", "motion", "mechanism", "variety", "textPages", "sound", "thumbnail", "title"]);
const WEIGHT = Object.freeze({ hook: 1.5, pictureWord: 1.5, archive: 1.2, motion: 1, mechanism: 1, variety: 1, textPages: 0.8, sound: 1, thumbnail: 0.8, title: 0.8 });
/** My opinion of the genre until enough winners are measured (said in every dimension's `source`). */
export const HOUSE = Object.freeze({ archiveShare: 0.35, movingShare: 0.9, textShare: 0.12, sfxPerMinute: [3, 10], relevance: 0.3, maxSourceUses: 2 });
/** Real archives by host. Public-domain museum and national-library collections (period photographs, engravings, plans) are
 * real archive too: the platform searches them (engine/src/open-archives-lib.mjs: met, artic, cleveland, rijksmuseum, smk,
 * mia, wellcome, digitalcommonwealth, digitalnz), but until 18 Dec the judge and the ranker counted their pictures as stock. */
export const ARCHIVE_HOSTS = /(commons\.wikimedia|wikimedia\.org|loc\.gov|archives\.gov|nara\.gov|dvidshub|nasa\.gov|europeana|archive\.org|usgs\.gov|nypl\.org|si\.edu|fema\.gov|noaa\.gov|metmuseum\.org|artic\.edu|clevelandart\.org|rijksmuseum\.nl|smk\.dk|artsmia\.org|wellcomecollection\.org|digitalcommonwealth\.org|digitalnz\.org|hathitrust\.org|\bbl\.uk|trove\.nla\.gov\.au)/i;
const TEXT_TYPES = new Set(["title", "quote", "document", "kinetic-type"]);

const MECHANISM_WORDS = /\b(load|force|stress|beam|rod|bolt|connection|bridge|weight|pressure|crack|fail(?:ed|ure)?|collapse[sd]?|support|steel|hanger|box beam|fatigue|resonance|flow|valve|engine)\b/i;
const NUMBER_WORDS = /\b(\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred|thousand|million|billion)\b/i;

const clamp = (/** @type {number} */ v, lo = 0, hi = 10) => Math.max(lo, Math.min(hi, v));
const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const secs = (/** @type {any} */ s) => Math.max(0, Number(s.end) - Number(s.start));
const clock = (/** @type {number} */ t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;

/** The times a runner samples a frame at. @param {number} duration @param {number} [step] */
export function sampleTimes(duration, step = FRAME_STEP_SECONDS) {
  const out = [];
  for (let t = 0; t < duration; t += step) out.push(r1(t + Math.min(0.5, step / 4)));
  return out;
}

/**
 * Score a value against a range {lo, median, hi}: inside it 8-10 (10 on the median), under it 0-8 in proportion,
 * over it falling slowly (too much of a good thing is a fault too).
 * @param {number} v @param {{ lo: number, median: number, hi: number }} r
 */
export function rangeScore(v, r) {
  if (v < r.lo) return r.lo > 0 ? clamp(7.9 * (v / r.lo)) : 7.9;
  if (v > r.hi) return clamp(8 - 4 * ((v - r.hi) / Math.max(r.hi, 1e-9)), 3, 8);
  const half = v <= r.median ? r.median - r.lo : r.hi - r.median;
  return half <= 0 ? 10 : clamp(10 - 2 * (Math.abs(v - r.median) / half));
}
/** Score "at least target": 8 at the target, 10 at 1.25x, proportional under. @param {number} v @param {number} target */
export function atLeast(v, target) {
  if (target <= 0) return 10;
  return v >= target ? clamp(8 + 8 * ((v / target) - 1)) : clamp(7.9 * (v / target));
}

/** @param {any} s the timeline shot's source page / url is on an archive host, or it is archival video */
function isArchive(s) {
  return s.shotType === "archival-video" || ARCHIVE_HOSTS.test(String(s.sourcePageUrl ?? "")) || ARCHIVE_HOSTS.test(String(s.url ?? ""));
}
/** A designed explanation: a diagram, timeline or map, or any shot carrying a drawn graphic (design-fill, mechanism, chart, counter). */
const isMech = (/** @type {any} */ s) => drawingInterval(s) !== null;
const isPicture = (/** @type {any} */ s) => !TEXT_TYPES.has(s.shotType) && !isMech(s);
// A part of a long archive film (its in-point 20 s or more in, engine/src/film-media.mjs filmParts) is other footage of the same page.
const srcKey = (/** @type {any} */ s) => footageKey({ ...s, url: recordPage(s.sourcePageUrl || s.url) });

/**
 * @typedef {{ t: number, diff?: number, black?: boolean, match?: number }} Frame  one sampled frame: pixel change since the
 *   frame before (0-1), whether it is black, and an eyes model's picture-word match (0-1) when one looked.
 * @typedef {{ dimension: string, action: string, shots: string[], from: number, to: number, auto: boolean, change: { en: string, bn: string } }} FixOrder
 * @typedef {{ id: string, score: number | null, measure: string, target: string, source: string, fixes: FixOrder[] }} Dimension
 */

/**
 * @param {{ timeline: any, frames?: Frame[], narration?: string, sound?: { score?: number } | null,
 *   packaging?: { title?: string, thumbnails?: { count: number, distinctPictures: number, styleOk: boolean } | null } | null,
 *   recipe?: ReturnType<typeof filmRecipe> }} o
 */
export function judgeFrames(o) {
  const recipe = o.recipe ?? filmRecipe();
  const tl = o.timeline ?? {};
  /** @type {any[]} */
  const shots = [...(tl.video ?? [])].sort((a, b) => a.start - b.start);
  const duration = Number(tl.durationSeconds) || (shots.length ? Number(shots[shots.length - 1].end) : 0);
  const frames = [...(o.frames ?? [])].sort((a, b) => a.t - b.t);
  const narration = String(o.narration ?? (tl.narration ?? []).map((/** @type {any} */ n) => n.text).join(" "));
  const narr = /** @type {any[]} */ (tl.narration ?? []);
  const shotAt = (/** @type {number} */ t) => shots.find((s) => t >= s.start && t < s.end) ?? null;
  const total = shots.reduce((a, s) => a + secs(s), 0) || duration || 1;
  const pics = shots.filter(isPicture);
  /** @type {Record<string, Dimension>} */
  const dim = {};
  const add = (/** @type {string} */ id, /** @type {number | null} */ score, /** @type {string} */ measure, /** @type {string} */ target, /** @type {string} */ source, /** @type {FixOrder[]} */ fixes = []) => {
    dim[id] = { id, score: score === null ? null : r1(score), measure, target, source, fixes: score !== null && score < JUDGE_READY ? fixes : [] };
  };
  /** @param {string} dimension @param {string} action @param {any[]} list @param {boolean} auto @param {string} en @param {string} bn @returns {FixOrder} */
  const order = (dimension, action, list, auto, en, bn) => ({
    dimension, action, shots: list.map((s) => s.id), from: r1(Math.min(...list.map((s) => s.start))), to: r1(Math.max(...list.map((s) => s.end))), auto, change: { en, bn },
  });

  // 1. Hook: cuts in the first 30 s, the first number, music, motion in the first 30 s.
  {
    const first = shots.filter((s) => s.start < 30);
    const cutsRecipe = recipe.hook.cutsFirst30;
    const cuts = first.length;
    const sCuts = rangeScore(cuts, cutsRecipe);
    const numAt = (() => { const n = narr.find((x) => NUMBER_WORDS.test(String(x.text))); return n ? Number(n.start) : null; })();
    const sNum = numAt === null ? 2 : numAt <= recipe.firstNumberBySec.value ? 10 : clamp(10 - 8 * ((numAt - recipe.firstNumberBySec.value) / 30));
    const musicAt = (tl.music ?? []).length ? Math.min(...tl.music.map((/** @type {any} */ m) => Number(m.start))) : null;
    const sMusic = musicAt === null ? 3 : musicAt <= recipe.hook.musicBySec.value ? 10 : 6;
    const f30 = frames.filter((f) => f.t < 30 && f.diff !== undefined);
    const sMove = f30.length >= 4 ? atLeast(f30.filter((f) => (f.diff ?? 0) > 0.004).length / f30.length, 0.9) : null;
    const parts = [[sCuts, 3], [sNum, 2], [sMusic, 1], ...(sMove === null ? [] : [[sMove, 2]])];
    const score = parts.reduce((a, [s, w]) => a + s * w, 0) / parts.reduce((a, [, w]) => a + w, 0);
    /** @type {FixOrder[]} */
    const fixes = [];
    const longOnes = first.filter((s) => secs(s) > (30 / Math.max(1, cutsRecipe.median)) * 1.5);
    if (sCuts < 8 && longOnes.length) fixes.push(order("hook", "split-hook", longOnes, false, `Cut the long shots in the first 30 s into ${Math.round(30 / Math.max(1, cutsRecipe.median))} s beats: ${longOnes.map((s) => s.id).join(", ")}.`, `প্রথম ৩০ সেকেন্ডের লম্বা শটগুলো ছোট করে কাটুন: ${longOnes.map((s) => s.id).join(", ")}।`));
    if (sNum < 8) fixes.push({ dimension: "hook", action: "move-number", shots: first.slice(0, 3).map((s) => s.id), from: 0, to: recipe.firstNumberBySec.value, auto: false, change: { en: `Put the first hard number by ${recipe.firstNumberBySec.value} s (now ${numAt === null ? "never" : clock(numAt)}).`, bn: `প্রথম শক্ত সংখ্যা ${recipe.firstNumberBySec.value} সেকেন্ডের মধ্যে আনুন (এখন ${numAt === null ? "কখনও না" : clock(numAt)})।` } });
    add("hook", score, `${cuts} cuts in 30 s, first number ${numAt === null ? "never" : clock(numAt)}, music ${musicAt === null ? "none" : `at ${musicAt} s`}`, `${cutsRecipe.lo}-${cutsRecipe.hi} cuts, number by ${recipe.firstNumberBySec.value} s`, `${cutsRecipe.source}; ${recipe.firstNumberBySec.source}`, fixes);
  }

  // 2. Picture-word match: the timeline's CLIP relevance, and the eyes' per-frame match when a model looked.
  {
    const eyes = frames.filter((f) => typeof f.match === "number");
    // A few leftovers say nothing about the film: after the last look only 2 of 55 Hyatt pictures still carried a relevance (run
    // 53084813437), and those two were half of the score. With eyes on the film they count only when half the pictures have one.
    const carry = pics.filter((s) => Number.isFinite(Number(s.relevance))), rel = eyes.length >= 5 && carry.length < pics.length / 2 ? [] : carry;
    if (!rel.length && eyes.length < 5) add("pictureWord", null, "no relevance and no eyes", "", "unmeasured");
    else {
      const wrong = rel.filter((s) => Number(s.relevance) < RELEVANCE_FLOOR);
      const okShare = rel.length ? 1 - wrong.length / rel.length : 1;
      const mean = rel.length ? rel.reduce((a, s) => a + Number(s.relevance), 0) / rel.length : HOUSE.relevance;
      let score = (atLeast(okShare, 0.9) * 2 + atLeast(mean, HOUSE.relevance)) / 3;
      let eyeNote = "";
      if (eyes.length >= 5) {
        const share = eyes.filter((f) => (f.match ?? 0) >= 0.6).length / eyes.length;
        score = rel.length ? (score + atLeast(share, 0.85)) / 2 : atLeast(share, 0.85);
        eyeNote = `, eyes agree on ${Math.round(share * 100)}% of ${eyes.length} frames`;
      }
      const badFrames = eyes.filter((f) => (f.match ?? 1) < 0.35).map((f) => shotAt(f.t)).filter(Boolean);
      const targets = [...new Map([...wrong, ...badFrames].map((s) => [s.id, s])).values()];
      add("pictureWord", score, rel.length ? `${wrong.length} of ${rel.length} pictures under the ${RELEVANCE_FLOOR} relevance floor, mean ${r1(mean * 100) / 100}${eyeNote}` : eyeNote.replace(/^, /, ""), rel.length ? `90% at or over ${RELEVANCE_FLOOR}, mean ${HOUSE.relevance}` : "85% of the pictures looked at belong under their line", "critic floor; house mean",
        targets.length ? [order("pictureWord", "repick", targets.slice(0, 12), true, `Re-pick the picture that does not show its line: ${targets.slice(0, 12).map((s) => `${s.id} (${clock(s.start)})`).join(", ")}.`, `যে ছবি কথার সাথে মেলে না তা বদলান: ${targets.slice(0, 12).map((s) => `${s.id} (${clock(s.start)})`).join(", ")}।`)] : []);
    }
  }

  // 3. Real archive share, by seconds.
  {
    if (!pics.length) add("archive", null, "no pictures", "", "unmeasured");
    else {
      const picSecs = pics.reduce((a, s) => a + secs(s), 0) || 1;
      const share = pics.filter(isArchive).reduce((a, s) => a + secs(s), 0) / picSecs;
      const stock = pics.filter((s) => !isArchive(s)).sort((a, b) => secs(b) - secs(a)).slice(0, 10).sort((a, b) => a.start - b.start);
      add("archive", atLeast(share, HOUSE.archiveShare), `${Math.round(share * 100)}% of picture time is real archive`, `${Math.round(HOUSE.archiveShare * 100)}% or more`, "house floor (no archive share measured in the winners yet)",
        stock.length ? [order("archive", "repick-archive", stock, true, `Swap the longest generic pictures for real archive of the subject: ${stock.map((s) => `${s.id} (${clock(s.start)})`).join(", ")}.`, `সবচেয়ে লম্বা সাধারণ ছবিগুলো বিষয়ের আসল আর্কাইভ দিয়ে বদলান: ${stock.map((s) => `${s.id} (${clock(s.start)})`).join(", ")}।`)] : []);
    }
  }

  // 4. Motion: the share of the film that moves (frames measured when sampled, else the plan's own moves).
  {
    const measured = frames.filter((f) => f.diff !== undefined);
    /** @type {any[]} */
    let still = [];
    let share;
    if (measured.length >= 5) {
      const dead = measured.filter((f) => (f.diff ?? 0) < 0.004 || f.black);
      share = 1 - dead.length / measured.length;
      still = [...new Map(dead.map((f) => shotAt(f.t)).filter(Boolean).map((s) => [s.id, s])).values()];
    } else if (shots.length) {
      const dead = shots.filter((s) => s.still && !s.move && !s.punchIns?.length && !s.shakes?.length && !s.kinetic && !TEXT_TYPES.has(s.shotType) && !isMech(s));
      share = 1 - dead.reduce((a, s) => a + secs(s), 0) / total;
      still = dead;
    } else share = null;
    if (share === null) add("motion", null, "nothing to measure", "", "unmeasured");
    else add("motion", atLeast(share, HOUSE.movingShare), `${Math.round(share * 100)}% of the film moves${measured.length >= 5 ? ` (${measured.length} frames measured)` : " (from the plan, no frames)"}`, `${Math.round(HOUSE.movingShare * 100)}% or more`, "house floor",
      still.length ? [order("motion", "add-move", still.slice(0, 15), false, `Give these frozen shots a camera move or a moving clip: ${still.slice(0, 15).map((s) => `${s.id} (${clock(s.start)})`).join(", ")}.`, `এই স্থির শটগুলোতে ক্যামেরার নড়াচড়া বা চলমান ক্লিপ দিন: ${still.slice(0, 15).map((s) => `${s.id} (${clock(s.start)})`).join(", ")}।`)] : []);
  }

  // 5. Mechanism graphics: maps, diagrams, timelines, against the recipe's graphics share.
  {
    const mech = shots.filter(isMech);
    const { share } = drawingTime(shots, duration || total);
    const g = recipe.graphics;
    const lines = narr.filter((n) => MECHANISM_WORDS.test(String(n.text)));
    const holes = lines.map((n) => shotAt(Number(n.start))).filter((s) => s && isPicture(s) && !mech.includes(s));
    const spoken = [...new Map(holes.map((s) => [s.id, s])).values()].slice(0, 6);
    // No line explains a mechanism in words the judge knows: the longest picture holds after the hook are where a drawing helps most.
    const targets = spoken.length ? spoken : pics.filter((s) => s.start >= 30).sort((a, b) => secs(b) - secs(a)).slice(0, 3).sort((a, b) => a.start - b.start);
    add("mechanism", rangeScore(share, g), `${Math.round(share * 100)}% maps, diagrams and animation`, `${Math.round(g.lo * 100)}-${Math.round(g.hi * 100)}%`, g.source,
      targets.length && share < g.lo ? [order("mechanism", "insert-mechanism", targets, false, `Draw how it works where the words explain it: ${targets.map((s) => `${s.id} (${clock(s.start)})`).join(", ")}.`, `যেখানে কথায় কীভাবে কাজ করে বলা হচ্ছে সেখানে অ্যানিমেশন আঁকুন: ${targets.map((s) => `${s.id} (${clock(s.start)})`).join(", ")}।`)] : []);
  }

  // 6. Variety: distinct pictures, repeats, a run of the same kind, shot length against the recipe.
  {
    if (!pics.length) add("variety", null, "no pictures", "", "unmeasured");
    else {
      const uses = new Map();
      for (const s of pics) { const k = srcKey(s); if (k) uses.set(k, [...(uses.get(k) ?? []), s]); }
      const repeats = [...uses.values()].filter((l) => l.length > HOUSE.maxSourceUses).flatMap((l) => l.slice(HOUSE.maxSourceUses));
      const distinct = uses.size ? uses.size / pics.length : 1;
      // W8: the run is of the look on screen (footage-variety.mjs shotLook), not of the plan's TYPE: two shots with no TYPE
      // at all were one run before, and a voice film's stills keep the plan's "live-video".
      const longest = Math.max(1, sameLookRuns(shots).longest);
      const avg = total / Math.max(1, shots.length);
      const score = (atLeast(distinct, 0.9) * 2 + (longest <= 8 ? 10 : clamp(10 - (longest - 8))) + rangeScore(avg, recipe.shot)) / 4;
      add("variety", score, `${Math.round(distinct * 100)}% distinct pictures, longest same-look run ${longest}, ${r1(avg)} s a shot`, `90% distinct, a shot of ${recipe.shot.lo}-${recipe.shot.hi} s`, recipe.shot.source,
        repeats.length ? [order("variety", "repick", repeats.slice(0, 12), true, `A picture appears more than ${HOUSE.maxSourceUses} times; replace the repeats: ${repeats.slice(0, 12).map((s) => `${s.id} (${clock(s.start)})`).join(", ")}.`, `একই ছবি ${HOUSE.maxSourceUses} বারের বেশি এসেছে; পুনরাবৃত্তিগুলো বদলান: ${repeats.slice(0, 12).map((s) => `${s.id} (${clock(s.start)})`).join(", ")}।`)] : []);
    }
  }

  // 7. Text pages: how much of the film is text cards, and whether each can be read.
  {
    // A card that carries a drawing or a map (the design fill keeps its kinetic-type label) is an explanation, not a text page (Jeddah run 50233509756).
    const cards = shots.filter((s) => TEXT_TYPES.has(s.shotType) && !isMech(s));
    const share = cards.reduce((a, s) => a + secs(s), 0) / total;
    const unreadable = cards.filter((s) => { const w = String(s.title || s.text || s.chip || "").split(/\s+/).filter(Boolean).length; return w > 0 && secs(s) < 0.8 + w * 0.25; });
    const walls = cards.filter((s) => secs(s) > 8);
    const bad = [...unreadable, ...walls];
    const score = clamp(10 - (share > HOUSE.textShare ? 40 * (share - HOUSE.textShare) : 0) - 2.5 * unreadable.length - 2 * walls.length);
    add("textPages", score, `${Math.round(share * 100)}% text cards, ${unreadable.length} too quick to read, ${walls.length} held over 8 s`, `at most ${Math.round(HOUSE.textShare * 100)}%, each readable`, "house floor",
      bad.length ? [order("textPages", "retime-card", bad, false, `Give each card time to be read (0.8 s plus 0.25 s a word) and never hold one over 8 s: ${bad.map((s) => `${s.id} (${clock(s.start)})`).join(", ")}.`, `প্রতিটি কার্ডে পড়ার সময় দিন (০.৮ সেকেন্ড আর শব্দপ্রতি ০.২৫ সেকেন্ড), ৮ সেকেন্ডের বেশি রাখবেন না: ${bad.map((s) => `${s.id} (${clock(s.start)})`).join(", ")}।`)] : []);
  }

  // 8. Sound: a bed under the whole film, hits at a sensible rate, the sound score when the run measured one.
  {
    const mus = (tl.music ?? []).reduce((/** @type {number} */ a, /** @type {any} */ m) => a + Math.max(0, Number(m.end) - Number(m.start)), 0);
    const cover = duration ? Math.min(1, mus / duration) : 0;
    // A soft click (a typed name, a date) is a mark, not a hit (sound-score.mjs sfxViolations judges it the same way), so it is not counted against the rate.
    const hits = (tl.sfx ?? []).filter((/** @type {any} */ x) => x.kind !== "bed" && x.token !== "AUTO-CLICK").length;
    const perMin = duration ? hits / (duration / 60) : 0;
    const [lo, hi] = HOUSE.sfxPerMinute;
    const sHits = perMin >= lo && perMin <= hi ? 10 : perMin < lo ? clamp(7.9 * (perMin / lo)) : clamp(8 - (perMin - hi));
    const parts = [atLeast(cover, 0.9), sHits];
    if (typeof o.sound?.score === "number") parts.push(clamp(o.sound.score));
    add("sound", parts.reduce((a, b) => a + b, 0) / parts.length, `music under ${Math.round(cover * 100)}%, ${r1(perMin)} hits a minute${typeof o.sound?.score === "number" ? `, sound score ${o.sound.score}/10` : ""}`, `music 90%+, ${lo}-${hi} hits a minute`, "house floor",
      cover < 0.9 || perMin < lo ? [{ dimension: "sound", action: "add-sound", shots: [], from: 0, to: r1(duration), auto: false, change: { en: `Lay music under the whole film and add ${Math.max(0, Math.ceil(lo * duration / 60 - hits))} sound hits on cuts and reveals.`, bn: `পুরো ফিল্মের নিচে মিউজিক দিন আর কাট ও চমকের জায়গায় ${Math.max(0, Math.ceil(lo * duration / 60 - hits))}টি সাউন্ড যোগ করুন।` } }] : []);
  }

  // 9. Thumbnail: three thumbnails from three different pictures, through the style gate.
  {
    const t = o.packaging?.thumbnails;
    if (!t) add("thumbnail", null, "no thumbnails recorded", "", "unmeasured");
    else {
      const score = (atLeast(t.count, 3) + atLeast(t.distinctPictures, 3) + (t.styleOk ? 10 : 3)) / 3;
      add("thumbnail", score, `${t.count} thumbnails, ${t.distinctPictures} different pictures, style gate ${t.styleOk ? "passes" : "fails"}`, "3 thumbnails, 3 pictures, style gate passes", "owner's permanent thumbnail style",
        [{ dimension: "thumbnail", action: "remake-thumbnails", shots: [], from: 0, to: 0, auto: false, change: { en: "Make three thumbnails from three different strong frames, through the permanent style.", bn: "স্থায়ী স্টাইলে তিনটি আলাদা শক্ত ফ্রেম থেকে তিনটি থাম্বনেইল বানান।" } }]);
    }
  }

  // 10. Title: the packaging rules (a stake, a curiosity gap, no clickbait, a number the film really says).
  // Form only: on 1 Jan 2027 this score ordered 295 hits against 277 misses no better than a coin (0.48, WHY-PEOPLE-WATCH.md).
  {
    const title = o.packaging?.title;
    if (!title) add("title", null, "no title recorded", "", "unmeasured");
    else {
      const r = scoreTitle(title, { narration });
      add("title", clamp(r.score / 10), r.problems.length ? r.problems.join("; ") : "no problem found", "a stake, a curiosity gap, 60 characters at most, no clickbait (a house rule: form, not a forecast of clicks)", "packaging rules",
        r.problems.length ? [{ dimension: "title", action: "retitle", shots: [], from: 0, to: 0, auto: false, change: { en: `Rewrite the title: ${r.problems.join("; ")}.`, bn: `শিরোনাম নতুন করে লিখুন: ${r.problems.join("; ")}।` } }] : []);
    }
  }

  const list = DIMENSIONS.map((id) => dim[id]);
  const measured = list.filter((d) => d.score !== null);
  const wsum = measured.reduce((a, d) => a + WEIGHT[/** @type {keyof typeof WEIGHT} */ (d.id)], 0);
  const raw = measured.length >= 7 ? measured.reduce((a, d) => a + /** @type {number} */ (d.score) * WEIGHT[/** @type {keyof typeof WEIGHT} */ (d.id)], 0) / wsum : null;
  const score = raw === null ? null : r1(raw);
  const weak = measured.filter((d) => /** @type {number} */ (d.score) < DIMENSION_FLOOR);
  const ready = score !== null && score >= JUDGE_READY && weak.length === 0;
  const ranked = measured.filter((d) => /** @type {number} */ (d.score) < JUDGE_READY).sort((a, b) => /** @type {number} */ (a.score) * 1 - /** @type {number} */ (b.score) + (WEIGHT[/** @type {keyof typeof WEIGHT} */ (b.id)] - WEIGHT[/** @type {keyof typeof WEIGHT} */ (a.id)]) * 0.5);
  const fixOrders = ranked.flatMap((d) => d.fixes);
  return {
    score, ready, measured: measured.length, duration: r1(duration), framesSampled: frames.length, dimensions: list, fixOrders,
    weaknesses: ranked.slice(0, 3).map((d) => ({ dimension: d.id, score: d.score, text: msg("judge.weak", { dimension: d.id, score: String(d.score), measure: d.measure, target: d.target }) })),
  };
}

/**
 * The record the Worker keeps and the result screen shows: the score out of 10 and the top 3 weaknesses, en + bn.
 * @param {ReturnType<typeof judgeFrames>} r @param {{ at?: string, round?: number, swaps?: any[], executed?: any, orders?: any[] }} [o]
 */
export function frameJudgeRecord(r, o = {}) {
  return {
    score: r.score, outOf: 10, ready: r.ready, ...(/** @type {any} */ (r).basis ? { basis: /** @type {any} */ (r).basis } : {}), ...(/** @type {any} */ (r).measuredJudge ? { measuredJudge: /** @type {any} */ (r).measuredJudge } : {}), at: o.at ?? new Date().toISOString(), round: o.round ?? 0, measured: r.measured, frames: r.framesSampled,
    dimensions: r.dimensions.map((d) => ({ id: d.id, score: d.score, measure: d.measure, target: d.target })),
    weaknesses: r.weaknesses.map((w) => ({ dimension: w.dimension, score: w.score, text: { en: w.text.en, bn: w.text.bn } })),
    fixes: r.fixOrders.slice(0, 20).map((f) => ({ dimension: f.dimension, action: f.action, shots: f.shots.slice(0, 20), from: f.from, to: f.to, auto: f.auto, change: f.change })),
    swaps: (o.swaps ?? []).slice(0, 40),
    ...(o.executed ? { executed: o.executed } : {}),
    orders: (o.orders ?? []).slice(0, 40).map((x) => ({ dimension: x.dimension, action: x.action, shots: x.shots.slice(0, 40), from: x.from, to: x.to })),
  };
}

/**
 * The Worker checks the record before keeping it: data from a runner is not a promise.
 * @param {unknown} body @returns {{ ok: true, value: any } | { ok: false, error: string }}
 */
export function checkFrameJudgeRecord(body) {
  const b = /** @type {any} */ (body);
  if (!b || typeof b !== "object" || Array.isArray(b)) return { ok: false, error: "The frame judge record must be an object." };
  if (b.score !== null && !(typeof b.score === "number" && b.score >= 0 && b.score <= 10)) return { ok: false, error: "score must be 0 to 10, or null." };
  if (typeof b.ready !== "boolean") return { ok: false, error: "ready is missing." };
  if (!Array.isArray(b.weaknesses) || b.weaknesses.length > 3) return { ok: false, error: "weaknesses must be a list of at most 3." };
  for (const w of b.weaknesses) if (!w?.text || typeof w.text.en !== "string" || typeof w.text.bn !== "string" || !w.text.en.trim() || !w.text.bn.trim()) return { ok: false, error: "a weakness must carry its text in English and Bangla." };
  if (!Array.isArray(b.dimensions) || b.dimensions.length > 10) return { ok: false, error: "dimensions must be a list of at most 10." };
  if (b.swaps !== undefined && !Array.isArray(b.swaps)) return { ok: false, error: "swaps must be a list." };
  if (b.orders !== undefined && (!Array.isArray(b.orders) || b.orders.length > 40 || b.orders.some((/** @type {any} */ x) => typeof x?.action !== "string" || !Array.isArray(x.shots)))) return { ok: false, error: "orders must be a list of at most 40 {action, shots}." };
  return { ok: true, value: { ...b, at: typeof b.at === "string" ? b.at : new Date().toISOString() } };
}
