/**
 * Ordered pictures: the owner makes AI pictures and 10-second clips, each for ONE line of ONE script (engine/data/commissioned-scenes.json:
 * id, `line`, `scene`). Such a picture is not guessed onto a line, it belongs to it: in a film that says those words it stands on the shot
 * heard at exactly them. Pure (browser + Node): matching Drive files to scenes, and seating them on a plan.
 *
 * Rules that stay: a fitting real photograph (its first showing) or a drawing wins; at most 30 % AI shots a film; one file never twice (a 10 s clip gives 0-5 s
 * and 5-10 s on two shots); nothing under a line that states deaths or names a person; always "Illustration".
 */
import { sentencesOf, shotsUnderNames } from "./named-people.mjs";
import { isLossLine } from "./owner-choice.mjs";
import { thumbUrl, videoUrl } from "./owner-index.mjs";
import { OWNER_LICENCE } from "./owner-library.mjs";
import { STRATEGY_RULE, makesRun, strategyKind } from "./photo-poor.mjs";
import { isPlainTextCard } from "./split-shots.mjs";

export const ORDERED_RULE = Object.freeze({
  /** Likeness (OpenCLIP cosine) a file needs to its scene, and by how much that scene must beat the next one. Under either: left out, listed. */
  floor: 0.2, margin: 0.01,
  image: Object.freeze({ minWidth: 1280, minHeight: 720, perScene: 4 }),
  clip: Object.freeze({ minWidth: 1024, minHeight: 576, minSeconds: 9, maxSeconds: 11.5, perScene: 2 }),
  /** 16:9 within 4 % (1344x768 passes). */
  aspectOff: 0.04,
  /** A still or black stretch of this many seconds refuses a clip. */
  blackSeconds: 0.5, frozenSeconds: 2,
  /** Bits two picture hashes differ in: at or under this they are one picture. */
  nearBits: 6,
  /** Telling words the next sentence must share with a scene's line and description to still show it. */
  nextShares: 2,
  /** Lines of one film's scene list a script must say before the list applies to it. */
  linesToApply: 5,
  /** A shot longer than this cannot take half a clip; longer than `clipSeconds` cannot take a clip at all. */
  halfSeconds: 5.2, clipSeconds: 10,
});

/** "1B-CLIPS-ST-FRANCIS" -> { film: "ST-FRANCIS", clip: true }. @param {string} set */
export function setOf(set) {
  const m = /^\d+([AB])-(?:IMAGES|CLIPS)-(.+)$/.exec(String(set));
  return m ? { film: m[2], clip: m[1] === "B" } : null;
}

/** The scenes of one set. @param {any} scenes commissioned-scenes.json @param {string} set @returns {{ id: string, line?: string, scene: string }[]} */
export function scenesOfSet(scenes, set) {
  const s = setOf(set);
  const film = s && scenes?.films?.find((/** @type {any} */ f) => f.id === s.film);
  return film ? (s.clip ? film.clips : film.images) ?? [] : [];
}

/**
 * Each file takes the scene of its set it looks most like, when it is near enough and clearly nearer than to any other. Several takes of one
 * scene are expected. @param {{ id: string, sims: number[] }[]} files likeness to each scene, in the scenes' order
 * @param {{ id: string }[]} scenes @param {{ floor?: number, margin?: number }} [o]
 * @returns {{ byFile: Record<string, { scene: string, sim: number }>, unsure: { id: string, why: "far" | "two", sim: number }[] }}
 */
export function assignToScenes(files, scenes, o = {}) {
  const floor = o.floor ?? ORDERED_RULE.floor, margin = o.margin ?? ORDERED_RULE.margin;
  /** @type {Record<string, { scene: string, sim: number }>} */ const byFile = {};
  /** @type {{ id: string, why: "far" | "two", sim: number }[]} */ const unsure = [];
  for (const f of files) {
    const order = scenes.map((s, i) => ({ s, x: Number(f.sims?.[i]) })).filter((r) => Number.isFinite(r.x)).sort((a, b) => b.x - a.x);
    const best = order[0], sim = Math.round((best?.x ?? 0) * 1000) / 1000;
    if (!best || best.x < floor) unsure.push({ id: f.id, why: "far", sim });
    else if (order[1] && best.x - order[1].x < margin) unsure.push({ id: f.id, why: "two", sim });
    else byFile[f.id] = { scene: best.s.id, sim };
  }
  return { byFile, unsure };
}

/** What a file's own measures refuse, or "". @param {{ video?: boolean, width?: number, height?: number, seconds?: number, black?: number, frozen?: number }} f */
export function fileFault(f) {
  const r = f.video ? ORDERED_RULE.clip : ORDERED_RULE.image;
  if (!(Number(f.width) >= r.minWidth && Number(f.height) >= r.minHeight)) return "small";
  if (Math.abs(Number(f.width) / Number(f.height) / (16 / 9) - 1) > ORDERED_RULE.aspectOff) return "shape";
  if (f.video) {
    if (!(Number(f.seconds) >= ORDERED_RULE.clip.minSeconds && Number(f.seconds) <= ORDERED_RULE.clip.maxSeconds)) return "length";
    if (Number(f.black) >= ORDERED_RULE.blackSeconds) return "black";
    if (Number(f.frozen) >= ORDERED_RULE.frozenSeconds) return "frozen";
  }
  return "";
}

/** The address a film shows a file by. @param {{ id: string, url?: string }} f @param {boolean} clip */
export const orderedUrl = (f, clip) => f.url ?? (clip ? videoUrl(f.id) : thumbUrl(f.id, 1920));

const tokens = (/** @type {string} */ s) => String(s ?? "").toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(Boolean);

/** Words of the captions with their times. @param {any[]} captions */
export function saidWords(captions) {
  return (captions ?? []).flatMap((/** @type {any} */ c) => {
    const words = c.words?.length ? c.words : [c];
    return words.flatMap((/** @type {any} */ w) => tokens(w.text).map((t) => ({ t, start: Number(w.start), end: Number(w.end) })));
  });
}

/**
 * When the narrator says `line`: the stretch holding at least 4 of 5 of its words in order (the transcript mishears a word now and then).
 * A line of two words must be heard exactly, one after the other; a single word is no line.
 * @param {{ t: string, start: number, end: number }[]} words @param {string} line @returns {{ start: number, end: number } | null}
 */
export function findLine(words, line) {
  const want = tokens(line);
  if (want.length < 2) return null;
  if (want.length === 2) {
    const i = words.findIndex((w, j) => w.t === want[0] && words[j + 1]?.t === want[1]);
    return i < 0 ? null : { start: words[i].start, end: words[i + 1].end };
  }
  const need = Math.ceil(want.length * 0.8);
  let best = null, most = need - 1;
  for (let i = 0; i < words.length && most < want.length; i += 1) {
    if (words[i].t !== want[0] && words[i].t !== want[1]) continue;
    const got = words.slice(i, i + want.length + 2);
    // Longest common run of words in order, and where it ends.
    const row = new Array(want.length + 1).fill(0);
    let top = 0, last = 0;
    for (let k = 0; k < got.length; k += 1) {
      for (let j = want.length, hit = 0; j > 0; j -= 1) {
        hit = got[k].t === want[j - 1] ? row[j - 1] + 1 : 0;
        row[j] = Math.max(row[j], hit);
      }
      for (let j = 1; j <= want.length; j += 1) row[j] = Math.max(row[j], row[j - 1]);
      if (row[want.length] > top) { top = row[want.length]; last = k; }
    }
    if (top > most) { most = top; best = { start: words[i].start, end: got[last].end }; }
  }
  return best;
}

const PLAIN = new Set("that this with from they them their there then than were have been into over only about after before would could which when what where while some more most very just also like each other does says said".split(" "));
/** Telling words two texts share, by their first five letters. @param {string} a @param {string} b */
export function sharedWords(a, b) {
  const stems = (/** @type {string} */ t) => new Set(tokens(t).filter((w) => w.length >= 4 && !PLAIN.has(w) && !/^\d+s?$/.test(w)).map((w) => w.slice(0, 5)));
  const other = stems(b);
  return [...stems(a)].filter((w) => other.has(w)).length;
}

const STOCK = /(^|[./])(pixabay|pexels|coverr|mixkit|videvo)\./i;

/**
 * A real picture of the event that FITS the line under it: a real record that something checked against this line (the line matcher put it
 * there or lists it for these words, or our eyes accepted it). Stock footage is not the event. With no line matcher in the job (`lineUrls`
 * null), any real record nobody doubted counts.
 * @param {any} v @param {Set<string> | null} [lineUrls] the pictures the line matcher found for this shot's words
 */
export function fitsForReal(v, lineUrls = null) {
  if (v.type !== "clip" || !v.url || strategyKind(v) === "ai") return false;
  if (STOCK.test(String(v.url)) || STOCK.test(String(v.sourcePageUrl ?? ""))) return false;
  if (v.bankLine || v.eyes?.fits === true) return true;
  return lineUrls ? lineUrls.has(String(v.url)) : v.eyes?.fits !== false;
}

/** A drawing: a designed card, a map, a mechanism, or graphics laid on the picture. @param {any} v */
export function isDrawing(v) {
  if (v.graphic || v.chart || v.counter || v.split?.length || v.map || v.kit) return true;
  return v.type === "card" && !["kinetic", "black"].includes(strategyKind(v)) && !isPlainTextCard(v);
}

/**
 * For each shot, the rule that bars any ordered picture from it whatever the scene: a sentence with deaths ("loss") or a named person
 * ("names") heard under it, else "". @param {any[]} video @param {any[]} captions @returns {string[]}
 */
export function shotBars(video, captions) {
  // Who is named under each shot: the shots are shown to the names rule as if each had a picture.
  const probe = video.map((v, i) => ({ i, type: "clip", url: "x", start: v.start, end: v.end }));
  const named = new Set(shotsUnderNames(probe, captions).shots.map((x) => x.v.i));
  const sentences = sentencesOf(captions);
  // Every sentence heard for 0.4 s or more under the shot, not only the one at its middle.
  return video.map((v, i) => (isLossLine(String(v.said ?? "")) || sentences.some((x) => Math.min(Number(v.end), x.end) - Math.max(Number(v.start), x.start) >= 0.4 && isLossLine(x.text)) ? "loss" : named.has(i) ? "names" : ""));
}

/** Films whose scene list this script follows. @param {any} scenes @param {{ t: string, start: number, end: number }[]} words @returns {string[]} */
export function filmsSaid(scenes, words) {
  return (scenes?.films ?? []).filter((/** @type {any} */ f) => {
    const lines = [...(f.images ?? []), ...(f.clips ?? [])].filter((/** @type {any} */ s) => s.line);
    let n = 0;
    for (const s of lines) { if (findLine(words, s.line)) n += 1; if (n >= ORDERED_RULE.linesToApply) return true; }
    return false;
  }).map((/** @type {any} */ f) => String(f.id));
}

/** What on its own shot lets a scene try the shot beside it. */
const BESIDE = new Set(["drawing", "real", "taken", "run"]);

const WEAR = ["punchIns", "beat", "beats", "credit", "elsewhere", "held", "text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "spares", "smallDocument", "bankLine", "eyes", "relevance", "crop", "move", "author", "backdrop", "floated", "frame", "contiguous"];

/**
 * Put the ordered pictures on the shots heard at their lines. Changes `video` in place.
 * @param {any[]} video
 * @param {{ scenes: any, sets: Record<string, Record<string, any[]>>, captions: any[], bad?: Set<string>, max?: number, repeats?: string[], bankLines?: { start: number, end: number, options: { url: string }[] }[] }} o
 *   `sets`: set id -> scene id -> usable files, best first (commissioned-files.json); `repeats`: shots showing a picture a second time
 *   because nothing fitting was free (render/fresh-pictures.mjs `kept`)
 * @returns {{ films: string[], seated: { scene: string, id: string, url: string, half?: number, beside?: "sentence" | "next" }[], out: { scene: string, why: string }[] }}
 */
export function seatOrdered(video, o) {
  const words = saidWords(o.captions);
  const films = filmsSaid(o.scenes, words);
  /** @type {{ scene: string, id: string, url: string, half?: number, beside?: "sentence" | "next" }[]} */ const seated = [];
  /** @type {{ scene: string, why: string }[]} */ const out = [];
  const jobs = [];
  for (const [set, byScene] of Object.entries(o.sets ?? {})) {
    const s = setOf(set);
    if (!s || !films.includes(s.film)) continue;
    for (const scene of scenesOfSet(o.scenes, set)) {
      if (!scene.line) continue;
      const files = byScene?.[scene.id] ?? [];
      const at = findLine(words, scene.line);
      if (!files.length) out.push({ scene: scene.id, why: "noFile" });
      else if (!at) out.push({ scene: scene.id, why: "notSaid" });
      else jobs.push({ scene, files, at, clip: s.clip });
    }
  }
  if (!jobs.length) return { films, seated, out };
  const bars = shotBars(video, o.captions);
  const repeat = new Set(o.repeats ?? []);
  const sentences = sentencesOf(o.captions);
  const sentenceAt = (/** @type {number} */ t) => sentences.findIndex((s) => t >= s.start - 0.05 && t < s.end + 0.05);
  const kinds = video.map(strategyKind);
  const max = o.max ?? Math.floor(kinds.filter((k) => k !== "black").length * STRATEGY_RULE.aiShareMax);
  let used = kinds.filter((k) => k === "ai").length;
  const shown = new Set(video.map((v) => String(v.url ?? "")));
  const taken = new Set();
  const overlap = (/** @type {any} */ v, /** @type {{ start: number, end: number }} */ at) => Math.min(Number(v.end), at.end) - Math.max(Number(v.start), at.start);
  /** A real picture something tied to the words under this shot. */
  const tied = (/** @type {any} */ v) => fitsForReal(v, o.bankLines?.length ? new Set(o.bankLines.filter((l) => overlap(v, l) >= (Number(v.end) - Number(v.start)) / 2).flatMap((l) => l.options.map((x) => String(x.url)))) : null);
  const tiedUrls = new Set(video.filter(tied).map((v) => String(v.url)));
  /** Why shot `i` may not take an ordered picture, or "". */
  const refuses = (/** @type {number} */ i, /** @type {string} */ line) => {
    const v = video[i];
    if (!v || v.type === "black" || v.coldOpen) return "opening";
    if (taken.has(i)) return "taken";
    if (isDrawing(v)) return "drawing";
    // A later showing of a picture already shown keeps no place: the picture has had its turn and stays where it first stood.
    if (!repeat.has(String(v.id)) && tied(v)) return "real";
    // A real picture tied to words somewhere never leaves the film: its last showing stays.
    if (v.url && tiedUrls.has(String(v.url)) && !video.some((x, j) => j !== i && x.url === v.url)) return "real";
    if (isLossLine(line)) return "loss";
    if (bars[i]) return bars[i];
    if (used >= max) return "share";
    if (kinds[i] !== "ai" && makesRun(kinds, i, "ai")) return "run";
    return "";
  };
  const wear = (/** @type {number} */ i, /** @type {any} */ job, /** @type {any} */ file, /** @type {number | undefined} */ half) => {
    const v = video[i], url = orderedUrl(file, job.clip);
    for (const f of WEAR) delete v[f];
    Object.assign(v, { type: "clip", shotType: "reconstruction", url, sourcePageUrl: `https://drive.google.com/file/d/${file.id}/view`, licence: OWNER_LICENCE, sourceTitle: job.scene.scene,
      sourceIn: half ? (half - 1) * 5 : 0, still: !job.clip, motion: job.clip ? "none" : "push", held: false, ai: true, aiGenerated: true, chip: STRATEGY_RULE.aiChip, ordered: job.scene.id });
    taken.add(i);
    if (kinds[i] !== "ai") used += 1;
    kinds[i] = "ai";
    seated.push({ scene: job.scene.id, id: String(v.id), url, ...(half ? { half } : {}) });
  };
  const long = (/** @type {number} */ i, /** @type {number} */ most) => Number(video[i].end) - Number(video[i].start) > most;
  const sentenceOf = (/** @type {number} */ i) => sentenceAt((Number(video[i].start) + Number(video[i].end)) / 2);
  const no = (/** @type {number} */ i, /** @type {any} */ job) => refuses(i, job.scene.line ?? "") || (job.clip && long(i, ORDERED_RULE.clipSeconds) ? "long" : "");
  /** @type {any[]} */ const halves = [], held = [];
  // Every scene takes its own shot first, so that no scene's stand-in costs another its place. Clips first (the films lack movement
  // most), each in the order the narrator says it.
  for (const job of jobs.sort((a, b) => Number(b.clip) - Number(a.clip) || a.at.start - b.at.start)) {
    const file = job.files.find((f) => { const url = orderedUrl(f, job.clip); return !o.bad?.has(url) && !shown.has(url); });
    if (!file) { out.push({ scene: job.scene.id, why: "noFile" }); continue; }
    const need = Math.min(0.5, (job.at.end - job.at.start) / 2);
    const under = video.map((v, i) => ({ i, o: overlap(v, job.at) })).filter((x) => x.o >= need).sort((a, b) => b.o - a.o);
    const k = sentenceAt((job.at.start + job.at.end) / 2);
    let at = -1, why = "";
    for (const { i } of under) {
      const r = no(i, job);
      if (!r) { at = i; break; }
      why ||= r;
    }
    shown.add(orderedUrl(file, job.clip));
    if (at >= 0) { wear(at, job, file, job.clip && !long(at, ORDERED_RULE.halfSeconds) ? 1 : undefined); if (job.clip && !long(at, ORDERED_RULE.halfSeconds)) halves.push({ job, file, at, k, rec: seated[seated.length - 1] }); }
    else held.push({ job, file, k, under: under.map((x) => x.i), why: why || "noShot" });
  }
  // A scene whose own shot is held (a drawing, a real picture, another scene, or a third AI shot in a row) takes a shot beside it: in the same sentence, else in the next sentence
  // when that one still speaks of what the scene shows. The picture that is there stays.
  for (const { job, file, k, under, why } of held) {
    let at = -1;
    if (BESIDE.has(why) && k >= 0 && under.length) {
      const from = (/** @type {number} */ i) => Math.min(...under.map((u) => Math.abs(u - i)));
      const stillShows = k + 1 < sentences.length && sharedWords(`${job.scene.line} ${job.scene.scene}`, sentences[k + 1].text) >= ORDERED_RULE.nextShares;
      const free = video.map((_, i) => i).filter((i) => !under.includes(i) && (sentenceOf(i) === k || (stillShows && sentenceOf(i) === k + 1)) && !no(i, job));
      at = free.sort((a, b) => sentenceOf(a) - sentenceOf(b) || from(a) - from(b) || a - b)[0] ?? -1;
    }
    if (at < 0) { shown.delete(orderedUrl(file, job.clip)); out.push({ scene: job.scene.id, why }); continue; }
    wear(at, job, file, job.clip && !long(at, ORDERED_RULE.halfSeconds) ? 1 : undefined);
    const rec = seated[seated.length - 1];
    rec.beside = sentenceOf(at) === k ? "sentence" : "next";
    if (job.clip && !long(at, ORDERED_RULE.halfSeconds)) halves.push({ job, file, at, k, rec });
  }
  // Last, a clip's other half, on a shot no scene needed.
  for (const { job, file, at, k, rec } of halves) {
    const near = [at + 1, at - 1].find((i) => {
      if (i < 0 || i >= video.length || long(i, ORDERED_RULE.halfSeconds)) return false;
      const s = sentenceOf(i);
      return k >= 0 && (s === k || (i > at && s === k + 1)) && !refuses(i, job.scene.line ?? "");
    });
    if (near === undefined) continue;
    wear(near, job, file, 2);
    // The earlier shot shows the first half.
    if (near < at) { video[near].sourceIn = 0; video[at].sourceIn = 5; seated[seated.length - 1].half = 1; rec.half = 2; }
  }
  return { films, seated, out };
}
