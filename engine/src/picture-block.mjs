// @ts-check
/**
 * One picture block: the owner's targets T1-T21 (docs/missions/pictures10/PLAN.md section 1) read from a finished film's own
 * files, printed in every finish log and re-read in minutes by the replay bench. Pure: nothing is fetched or measured here.
 * A number no file holds is "n/m" (not measured), never a guess.
 */
import { proofNumbers } from "./proof-numbers.mjs";
import { REPEAT_RULE, footageReturns, sameFootage } from "./footage-variety.mjs";

/** A shot that shows a picture file (a card draws itself). */
export const PICTURED = new Set(["clip", "live-video", "archival-video", "photo-designed", "photo-2.5D"]);

/**
 * Both counts of "the same footage came back", so films before and after stay comparable: `every` counts each showing (the
 * rule of the films up to 24 Dec), `noHolds` leaves out a picture that simply stays on over the next shot (`held`, `contiguous`).
 * @param {any[]} video @param {number} [seconds]
 */
export function returnsBoth(video, seconds = REPEAT_RULE.windowSeconds) {
  // Without the hold marks footageReturns counts every showing, whichever of its two rules this checkout has.
  const every = footageReturns((video ?? []).map(({ held, contiguous, ...v }) => v), seconds).shots;
  const clips = (video ?? []).filter((v) => v.type !== "black" && v.url);
  const stays = new Set(clips.filter((v, i) => i > 0 && (v.held || v.contiguous) && sameFootage(clips[i - 1], v) && !(Number(v.start) - Number(clips[i - 1].end) > 0.1)).map((v) => String(v.id ?? v.scene ?? "")));
  return { every: every.length, noHolds: every.filter((id) => !stays.has(id)).length };
}

/** The frame judge's relevance floor and mean (T3). */
export const RELEVANCE = Object.freeze({ floor: 0.25, mean: 0.3, weakShare: 0.1 });

/** @param {any[]} video */
export const pictureShots = (video) => (video ?? []).filter((v) => PICTURED.has(String(v.type)) && v.url);

/**
 * What the eyes have said about each picture on screen: by its own line when they looked at this shot with this picture,
 * "other" when only another shot's line was asked, null when no eyes ever saw it for this film.
 * @param {any[]} video @param {{ shot: string, url: string, fits: boolean }[]} looks
 */
export function judged(video, looks) {
  const own = new Map();
  for (const l of looks ?? []) if (typeof l.fits === "boolean") own.set(`${l.shot}\n${l.url}`, l.fits);
  const shots = pictureShots(video);
  const wrong = [], unjudged = [];
  for (const v of shots) {
    const fits = typeof v.eyes?.fits === "boolean" ? v.eyes.fits : lookOf(own, v);
    if (fits === undefined) unjudged.push(String(v.id));
    else if (!fits) wrong.push(String(v.id));
  }
  return { shots: shots.length, judged: shots.length - unjudged.length, unjudged, wrong };
}

/** A part of a split shot ("SC0001-1.2", "…-V0") shows its parent's line. @param {Map<string, boolean>} own @param {any} v */
function lookOf(own, v) {
  const id = String(v.id);
  return own.get(`${id}\n${v.url}`) ?? own.get(`${id.replace(/(\.\d+|-V\d+)+$/, "")}\n${v.url}`);
}

/** The looks the pictures step already made (run/media-C1.json: `why.critic`). @param {any} media */
export function looksOfMedia(media) {
  const out = [];
  for (const s of media?.shots ?? []) {
    const fits = s?.why?.critic?.fits, url = s?.pick?.mediaUrl;
    if (typeof fits === "boolean" && url) out.push({ shot: `${s.scene}-${s.shot}`, url: String(url), fits, sees: String(s.why.critic.sees ?? ""), why: String(s.why.critic.why ?? "") });
  }
  return out;
}

/** @param {number[]} xs */
const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const r1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;
const pct = (/** @type {number} */ a, /** @type {number} */ b) => (b ? r1((100 * a) / b) : null);

/**
 * @param {{ timeline: any, report?: any, match?: any, media?: any, looks?: any[], taste?: any, judge?: any, scorecard?: any, sharpness?: any }} f
 *   taste: fresh pixel readings (the bench's --film); report.taste otherwise. looks: more eye verdicts (the last look).
 */
export function pictureBlock(f) {
  const video = (f.timeline?.video ?? []).filter((/** @type {any} */ v) => v.type !== "black");
  const pictures = pictureShots(video);
  /** @type {{ id: string, name: string, value: any, target: string, ok: boolean | null, note?: string }[]} */
  const rows = [];
  const add = (/** @type {string} */ id, /** @type {string} */ name, /** @type {any} */ value, /** @type {string} */ target, /** @type {boolean | null} */ ok, /** @type {string} */ note = "") => rows.push({ id, name, value: value ?? null, target, ok: value === null || value === undefined ? null : ok, ...(note ? { note } : {}) });
  const proof = proofNumbers({ video, captions: f.timeline?.captions ?? [], sfx: f.timeline?.sfx ?? [], report: f.report, match: f.match, wordMatch: f.timeline?.wordMatch ?? null });
  const proofOf = (/** @type {string} */ id) => proof.numbers.find((/** @type {any} */ n) => n.id === id)?.value ?? null;

  const t1 = f.match?.share ?? null;
  add("T1", "shots that show their words %", t1, ">= 90", t1 >= 90, f.match ? `${f.match.matched}/${f.match.shots}` : "no match-score.json");
  const t2 = f.timeline?.wordMatch?.share ?? null;
  add("T2", "shots with a spoken word under them %", t2, ">= 85", t2 >= 85);
  const rel = pictures.map((v) => v.relevance).filter((n) => Number.isFinite(n));
  const mean = rel.length ? rel.reduce((a, b) => a + b, 0) / rel.length : null;
  const weak = pct(rel.filter((n) => n < RELEVANCE.floor).length, rel.length);
  add("T3", "pictures under the 0.25 relevance floor %", weak, "<= 10, mean >= 0.30", weak !== null && weak <= 100 * RELEVANCE.weakShare && /** @type {number} */ (mean) >= RELEVANCE.mean, mean === null ? "" : `mean ${mean.toFixed(3)} of ${rel.length} scored`);
  const t4 = /** @type {number | null} */ (proofOf("distinctPictures"));
  add("T4", "distinct pictures", t4, ">= 0.90", t4 !== null && t4 >= 0.9);
  const t5 = returnsBoth(video);
  add("T5", "same footage within 600 s", t5.every, "0", t5.every === 0, `${t5.noHolds} when a picture that stays on is not a return`);
  const taste = f.taste ?? f.report?.taste ?? null;
  const same = taste?.repeats ?? null;
  const t6 = same ? same.length : null;
  add("T6", "same-picture pairs", t6, "<= 3, none back to back", t6 !== null && t6 <= 3 && !same.some((/** @type {any} */ p) => p.consecutive), same ? `${same.filter((/** @type {any} */ p) => p.consecutive).length} back to back` : "");
  const t7 = median(video.map((/** @type {any} */ v) => Number(v.end) - Number(v.start)).filter((/** @type {number} */ n) => n > 0));
  add("T7", "seconds a shot (median)", t7 === null ? null : r1(t7), "4.1-5.7", t7 !== null && t7 >= 4.1 && t7 <= 5.7);
  const words = video.filter((/** @type {any} */ v) => v.type === "card" && !v.map && !v.chart && !v.graphic && !v.counter);
  const t8 = pct(words.length, video.length);
  add("T8", "word-only cards %", t8, "<= 3", t8 !== null && t8 <= 3, `${words.length}/${video.length}`);
  const seen = judged(video, [...looksOfMedia(f.media), ...(f.looks ?? [])]);
  add("T9", "pictures on screen no eyes judged for their line", f.media || f.looks || video.some((/** @type {any} */ v) => v.eyes) ? seen.unjudged.length : null, "0", seen.unjudged.length === 0, `of ${seen.shots}`);
  const secs = (/** @type {any[]} */ l) => l.reduce((/** @type {number} */ n, /** @type {any} */ v) => n + Number(v.end) - Number(v.start), 0);
  const moving = pct(secs(pictures.filter((v) => v.still !== true && /\.(mp4|webm|ogv|mov)(\?|$)/i.test(String(v.url)))), secs(video));
  add("T10", "moving footage % of film time", moving, ">= 25", moving !== null && moving >= 25, "share about the event itself: not measured");
  const archive = f.judge?.dimensions?.find((/** @type {any} */ d) => d.id === "archive")?.measure ?? null;
  add("T11", "real archive of the event", archive, ">= 35%", parseInt(String(archive), 10) >= 35, "frame judge's words");
  // Grey stills the colour step found and did not colour, plus the ones it failed on (a stopped step is said).
  const colour = f.timeline?.colour;
  const left = colour?.stills ? pct(Math.max(0, colour.grey - colour.coloured) + (colour.failed ?? 0), colour.stills) : null;
  add("T12", "black-and-white stills left %", left, "<= 5", left !== null && left <= 5, `stills only; footage not measured${colour?.why ? `; ${colour.why}` : ""}`);
  const sh = f.sharpness ?? f.timeline?.sharpness;
  add("T13", "soft or blurry pictures chosen %", sh?.after ? pct(sh.after.soft + sh.after.blurry, sh.measured) : null, "blurry <= 1, soft <= 15", sh?.after?.blurry !== undefined && sh.measured ? sh.after.blurry <= 0.01 * sh.measured && sh.after.soft <= 0.15 * sh.measured : null);
  const count = (/** @type {string} */ code) => { const c = f.report?.critic; return c ? Number(c.findings?.find((/** @type {any} */ x) => x.code === code)?.value ?? 0) : null; };
  const t14 = taste ? (taste.logos ?? []).length : null;
  add("T14", "burned-in logos", t14, "0", t14 === 0);
  const t15 = count("critic.cast");
  add("T15", "colour cast shots", t15, "<= 2", t15 !== null && t15 <= 2);
  const t16 = count("critic.pictureOutOfPlace");
  add("T16", "pictures from another part of the story", t16, "0", t16 === 0, seen.wrong.length ? `plus ${seen.wrong.length} the eyes refused and still on screen` : "");
  const black = f.report?.master?.black;
  add("T17", "black stretches + unfilled shots", black && taste ? black.length + (taste.unfilled ?? []).length : null, "0", black && taste ? black.length + taste.unfilled.length === 0 : null);
  const linked = pct(pictures.filter((v) => v.sourcePageUrl).length, pictures.length);
  add("T18", "pictures with a source page %", linked, "100", linked === 100);
  const ai = video.filter((/** @type {any} */ v) => /AI-generated|^illustration:/i.test(`${v.licence ?? ""} ${v.url ?? ""}`)).length;
  add("T19", "AI pictures on screen (each must be disclosed)", ai, "labelled", null);
  const t20 = f.scorecard?.dimensions?.find((/** @type {any} */ d) => d.id === "pictures")?.score ?? null;
  add("T20", "scorecard pictures", t20, ">= 9", t20 >= 9);
  add("T21", "human check of 40 random shots", null, ">= 36/40", null, "a person: tools/sheet.py <dir> out.jpg random 40 7");
  return { rows, unjudged: seen.unjudged, wrong: seen.wrong };
}

/** The block as the log prints it. @param {ReturnType<typeof pictureBlock>} b */
export function blockText(b) {
  const line = (/** @type {any} */ r) => `${r.id.padEnd(4)}${(r.value === null ? "n/m" : String(r.value)).padStart(8)}  ${r.ok === null ? "  " : r.ok ? "ok" : "NO"}  ${r.name} (want ${r.target})${r.note ? `; ${r.note}` : ""}`;
  return ["=== PICTURES T1-T21 ===", ...b.rows.map(line), ...(b.wrong.length ? [`Wrong for the line (eyes), still on screen: ${b.wrong.slice(0, 20).join(", ")}${b.wrong.length > 20 ? " …" : ""}`] : []), "=== END PICTURES ==="].join("\n");
}
