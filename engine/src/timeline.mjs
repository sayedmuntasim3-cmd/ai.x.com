/**
 * The edit decision list of a film: which picture is on screen at every
 * frame, where each scene's narration sits, and the captions. Built from the
 * S5 scene lines and the media step's picks, so the render needs no model.
 *
 * Shots tile each scene exactly (gaps are closed by holding the previous
 * shot, overlaps are trimmed), and times are snapped to whole frames, so a
 * 45-minute film never drifts by a frame however many cuts it has.
 */
import { paceVideo } from "./pacing.mjs";
import { RELEVANCE_FLOOR } from "./frame-judge.mjs";
import { budgetCuts } from "./cut-budget.mjs";
import { enforceVariety, footageUse, poolFromCandidates } from "./footage-variety.mjs";
import { logoSource } from "./logo-source.mjs";
import { formatCaptions } from "./captions.mjs";
import { EDIT_SOUNDS } from "./edit-director.mjs";
import { effectsSayWords, landsRiser } from "./sound-score.mjs";
import { FILM_PARTS_MIN_SECONDS, isImageUrl, shotParts } from "./film-media.mjs";
import { parseSceneLines, toSeconds } from "./scene-lines.mjs";
import { hasNumber, sentencesOfWords, storyMap } from "./story-map.mjs";
import { MOTION_PROFILES, decideMove, energyOf, governTransitions, motionLevel, motionReport, sceneIntent, writtenMove } from "./motion.mjs";
import { planWordMatches } from "./word-lower-thirds.mjs";
import { creditRecord, creditText, licenceText, placeCredits, screenCredits, settleCredits } from "./credit-chips.mjs";

/**
 * @typedef {import("./film-media.mjs").ChapterMedia} ChapterMedia
 * @typedef {{ id: string, scene: string, shot: number, start: number, end: number, frames: number, type: "clip" | "card" | "black", url: string | null, sourcePageUrl: string | null, licence: string | null, motion: "push" | "none", text: string, title: string, chip: string, brief: string, sourceIn?: number, relevance?: number, held?: boolean, counter?: boolean, style?: "plain" | "paper", kinetic?: boolean, split?: string[], fadeIn?: number, fadeOut?: number, speed?: number, chapterTitle?: string, still?: boolean, sourceTitle?: string, transition?: Transition, punchIns?: number[], shakes?: number[], fileHash?: string, highlight?: string, chart?: Chart, frame?: "print", focus?: "left" | "right" | "top" | "bottom" | "center", move?: import("./motion.mjs").Move, shotType?: string, graphic?: { template: string, data: any }, kit?: boolean, map?: { lat: number, lon: number, label: string, to?: { lat: number, lon: number, label: string } }, timed?: boolean }} VideoSegment
 * @typedef {"whip" | "slide" | "zoom" | "flash" | "glitch" | "leak" | "iris" | "wipe" | "blur"} Transition
 *   punchIns / shakes (on a segment): seconds from the segment's start where the Edit Director punches in or shakes the camera;
 *   highlight: words on a card swept by a highlighter (paper) or an underline (FX-HIGHLIGHT); chart: an animated bar chart (FX-CHART);
 *   frame / focus: how a still photo is shown (as a print; pushed toward one part), chosen by the Edit Director;
 *   fileHash: the content hash of a local file the owner provided, so a replaced picture is rendered again
 *   text: a card's own words; title: on-screen text laid over the scene's first clip; chip: the source chip shown with the scene's first shot;
 *   counter: the card's number counts up (FX-COUNTER) before it settles on the text as written;
 *   style: "paper" for FX-PAPER cards (document look); kinetic: text moves in (FX-KINETIC);
 *   split: the panels of an FX-SPLIT card ("A / B"), shown side by side, often two versions sources disagree on;
 *   fadeIn / fadeOut: seconds of dip through black at a chapter break or a written dissolve or fade;
 *   speed: below 1 for slow motion written in MOTION; chapterTitle: shown on a chapter's first shot;
 *   relevance: the eyes' CLIP relevance of the picked picture (0-1), so the critic can gate on it;
 *   sourceIn: where in the clip the shot starts (the steady middle, never the clip's first frames when it is long enough)
 * @typedef {{ title: string, bars: { label: string, value: number, text: string }[] }} Chart
 * @typedef {{ scene: string, start: number, end: number, text: string, placeholders: string[] }} NarrationItem
 * @typedef {{ text: string, start: number, end: number }} TimedWord
 * @typedef {{ start: number, end: number, text: string, words?: TimedWord[] }} Caption
 *   words: when each word is spoken (from the voice's own timings, or estimated), for word-by-word captions
 * @typedef {"documentary" | "cinematic" | "archive"} FilmLook
 *   documentary: a gentle grade; cinematic: a teal-and-warm grade and 2.39:1 bars (stories, motivation); archive: a faded warm grade (history)
 * @typedef {{ cue: string, start: number, end: number }} MusicSegment
 * @typedef {{ token: string, kind: "bed" | "hit", scene: string, start: number, end: number, under?: boolean }} SoundEvent
 *   `under: true` is a cue that plays under a spoken line (no gap was near): the mix levels it down, the critic still sees the moment marked.
 *   bed: ambience under the whole scene; hit: a one-shot from start (end is the scene's end)
 * @typedef {{ width: number, height: number, fps: number, durationSeconds: number, frames: number, video: VideoSegment[], narration: NarrationItem[], captions: Caption[], music: MusicSegment[], sfx: SoundEvent[], look: FilmLook, notes: string[], breaths?: { start: number, end: number }[], stats: { clips: number, cards: number, black: number, scenes: number }, timing?: { plannedSeconds: number, fittedSeconds: number, stretched: number, shortened: number, grownChapters: number, skipped: string[] }, sound?: { moved: { token: string, from: number, to: number }[], dropped: { token: string, at: number }[] }, motion?: ReturnType<typeof motionReport>, clips?: ReturnType<typeof import("./footage-variety.mjs").footageUse>, variety?: import("./footage-variety.mjs").VarietyReport, wordMatch?: any }} Timeline
 */

/** The shot plan's closed vocabulary (engine/src/shot-plan.mjs SHOT_TYPES; kept here so the timeline imports nothing from it). */
const SHOT_TYPE_NAMES = new Set(["live-video", "archival-video", "photo-2.5D", "photo-designed", "title", "kinetic-type", "quote", "document", "timeline", "diagram", "stat"]);
const TIME = /^(\d+:\d{2}:\d{2}(?:\.\d+)?)\s*[-–]\s*(\d+:\d{2}:\d{2}(?:\.\d+)?)\s*/;
const PLACEHOLDER = /\$?\[C\d{2,3}[^\]]*\]/g;

/** A source chip ("C06 · site.com"), already shown in the small source line. @param {string} q */
const isChip = (q) => /^C\d{2,3}\s*·/.test(q);

/**
 * The words a graphics card shows: the first quoted text of the on-screen
 * text field, else of the shot description, else nothing. Quotes are paired in
 * order, so a long quote is never skipped (skipping it once put the writer's own
 * note between two quotes on screen: "(card, hold 8 s ...)"), and an escaped
 * quote (\") becomes an inner quote mark, not a stray backslash. A source chip
 * ("C06 · site.com") is the card's text only when nothing else is quoted.
 * @param {string} shotText @param {string} ost
 */
export function cardText(shotText, ost) {
  const chip = isChip;
  const quoted = (/** @type {string} */ s) => {
    const all = quotes(String(s ?? "").replace(/\\"/g, "'")).filter((q) => q.length >= 2 && q.length <= 160 && !DISCLOSURE.test(q));
    return all.find((q) => !chip(q)) ?? all[0] ?? "";
  };
  return quoted(ost) || quoted(shotText);
}

/** A disclosure label written under footage ("Illustrative", "Paraphrased"): a small tag, never a headline. */
const DISCLOSURE = /^(?:illustrative|paraphrased(?: throughout)?|reconstruction|dramati[sz]ation|representative(?: footage| image)?|archive footage|file footage|stock footage)\.?$/i;

/**
 * The disclosure label of a scene's on-screen text, if it writes one; it goes
 * into the small source line, so "Illustrative" never lands as a big title.
 * @param {string} ost
 */
export function disclosureTag(ost) {
  return quotes(String(ost ?? "")).find((q) => DISCLOSURE.test(q)) ?? "";
}

/**
 * The panels of a split card, from the shot's own description: "a / b" in one
 * quote, "a" / "b" as quotes, or two columns (options, cards) "a" and "b".
 * Source notes in brackets are dropped. Two or three panels, else null.
 * @param {string} text
 * @returns {string[] | null}
 */
export function splitPanels(text) {
  const clean = (/** @type {string} */ p) => p.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  const Q = `["“]([^"”]{2,80})["”]`;
  const slashed = new RegExp(`${Q}\\s*\\/\\s*${Q}(?:\\s*\\/\\s*${Q})?`).exec(text);
  if (slashed) return slashed.slice(1).filter(Boolean).map(clean);
  const named = new RegExp(`\\btwo (?:\\w+ )?(?:columns|options|panels|cards)\\b[^"“]*${Q}\\s*(?:and|,|\\/)\\s*${Q}`, "i").exec(text);
  if (named) return [named[1], named[2]].map(clean);
  const one = quotes(text).find((q) => / \/ /.test(q));
  if (!one) return null;
  const parts = one.split(/\s+\/\s+/).map(clean).filter(Boolean);
  return parts.length >= 2 && parts.length <= 3 ? parts : null;
}

/** Quoted texts with at least one letter or digit, in order. @param {string} text */
function quotes(text) {
  return [...text.matchAll(/["“]([^"”]*)["”]/g)].map((m) => m[1].trim()).filter((q) => q.length <= 160 && /[\p{L}\p{N}]/u.test(q));
}

/**
 * An animated bar chart from an FX-CHART shot: "R1 FX-CHART \"Revenue, $ billions\"
 * 2019: 1.2; 2020: 3.4; 2021: 8.9". Two to six "label: number" pairs, none
 * negative; the first quote is the title. Null when the shot gives no data,
 * so a chart is never drawn from invented numbers.
 * @param {string} text
 * @returns {Chart | null}
 */
export function chartData(text) {
  const t = String(text ?? "");
  const title = /["“]([^"”]{2,80})["”]/.exec(t)?.[1]?.trim() ?? "";
  const body = t.replace(/["“][^"”]*["”]/g, " ").replace(/\bFX-CHART\b|^R\d\b/gi, " ");
  /** @type {Chart["bars"]} */
  const bars = [];
  for (const m of body.matchAll(/([\p{L}\p{N}][\p{L}\p{N} .'&/-]{0,20}?)\s*[:=]\s*([$€£]?)(\d[\d,]*(?:\.\d+)?)\s*(%|[kKmMbB]n?\b|million\b|billion\b|thousand\b)?/gu)) {
    const value = Number(m[3].replace(/,/g, ""));
    if (!Number.isFinite(value) || value < 0) continue;
    const label = m[1].trim().replace(/^(?:and|then|in|by)\s+/i, "").slice(0, 16);
    if (!label) continue;
    bars.push({ label, value, text: `${m[2]}${m[3]}${m[4] ? (m[4] === "%" ? "%" : ` ${m[4]}`) : ""}` });
  }
  return bars.length >= 2 && bars.length <= 6 && bars.some((b) => b.value > 0) ? { title, bars } : null;
}

/**
 * The words a highlighter sweeps on a card: 'highlight "the key words"' in the
 * shot or on-screen text, else the card's whole text when FX-HIGHLIGHT is
 * asked for; "" when neither.
 * @param {string} shotText @param {string} ost @param {string} fx @param {string} cardWords
 */
export function highlightFor(shotText, ost, fx, cardWords) {
  const named = /\bhighlight(?:s|ed|ing)?\s+["“]([^"”]{2,60})["”]/i.exec(`${shotText} ${ost}`)?.[1]?.trim();
  if (named && cardWords.toLowerCase().includes(named.toLowerCase())) return named;
  return /FX-HIGHLIGHT/i.test(`${fx} ${shotText}`) && cardWords ? cardWords : "";
}

/**
 * The source chip of a scene's on-screen text: chip "C03 · cartoq.com 2025".
 * @param {string} ost
 */
export function sourceChip(ost) {
  return /\bchips?\s+["“]([^"”]{2,80})["”]/i.exec(ost)?.[1]?.trim() ?? "";
}

/** The most a voice is sped up to fit its scene (the renderer and the captions use the same rule). */
export const MAX_VOICE_TEMPO = 1.15;

/**
 * Words with their times from an ElevenLabs alignment (one time per
 * character), shifted to the scene's start and scaled by the speed-up.
 * @param {{ characters?: string[], character_start_times_seconds?: number[], character_end_times_seconds?: number[] } | null | undefined} alignment
 * @param {number} [offset] @param {number} [tempo]
 * @returns {TimedWord[]}
 */
export function wordsFromAlignment(alignment, offset = 0, tempo = 1) {
  const chars = alignment?.characters ?? [];
  const starts = alignment?.character_start_times_seconds ?? [];
  const ends = alignment?.character_end_times_seconds ?? [];
  /** @type {TimedWord[]} */
  const words = [];
  /** @type {TimedWord | null} */
  let word = null;
  let inTag = false;
  for (let i = 0; i < chars.length; i += 1) {
    // ElevenLabs v3 delivery tags ("[softly]") are performance, not words: they never reach the captions.
    if (chars[i] === "[") { inTag = true; if (word) words.push(word); word = null; continue; }
    if (inTag) { if (chars[i] === "]") inTag = false; continue; }
    if (/\s/.test(chars[i])) { if (word) words.push(word); word = null; continue; }
    if (!word) word = { text: "", start: Number(starts[i]), end: Number(ends[i]) };
    word.text += chars[i];
    word.end = Number(ends[i]);
  }
  if (word) words.push(word);
  return words.filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end)).map((w) => ({ text: w.text, start: round3(offset + w.start / tempo), end: round3(offset + w.end / tempo) }));
}

/**
 * Caption lines from timed words: at most maxChars, broken at sentence ends
 * once half full, each line ending where the next begins when the gap is short.
 * @param {TimedWord[]} words @param {number} [maxChars]
 * @returns {Caption[]}
 */
export function captionsFromWords(words, maxChars = 42) {
  /** @type {Caption[]} */
  const out = [];
  /** @type {TimedWord[]} */
  let line = [];
  const joined = () => line.map((w) => w.text).join(" ");
  const flush = () => { if (line.length) out.push({ start: line[0].start, end: line[line.length - 1].end, text: joined(), words: line }); line = []; };
  for (const w of words) {
    if (line.length && (joined() + " " + w.text).length > maxChars) flush();
    line.push(w);
    if (/[.!?]["”']?$/.test(w.text) && joined().length >= maxChars / 2) flush();
  }
  flush();
  for (let i = 0; i < out.length - 1; i += 1) if (out[i + 1].start - out[i].end < 0.3) out[i].end = out[i + 1].start;
  return out;
}

/**
 * Captions for a recording that is the whole narration (voice films): the voice's own word times, each caption held
 * through the pause after it (to the next caption, the last to `total`) as script films hold theirs. Without the hold
 * every pause between sentences read as speech with no caption (13% of a 38 s film).
 * @param {TimedWord[]} words @param {number} total the film's length in seconds
 * @returns {Caption[]}
 */
export function captionsForVoice(words, total) {
  // What is written is fixed for reading (captions.mjs): "400 ,000" reads "400,000", a split word
  // rejoins when the recording uses the joined form, a name is capitalised where the film capitalises
  // it. The spoken words keep their own times and order.
  return holdCaptions(formatCaptions(captionsFromWords(words), words), total);
}

/**
 * Split narration into caption lines of at most maxChars, timed by length
 * (each word gets a share of its line by its length).
 * @param {string} text @param {number} start @param {number} end @param {number} [maxChars]
 * @returns {Caption[]}
 */
export function captionLines(text, start, end, maxChars = 42) {
  const words = text.replace(PLACEHOLDER, (m) => m.replace(/\s+/g, " ")).split(/\s+/).filter(Boolean);
  /** @type {string[]} */
  const lines = [];
  let line = "";
  for (const w of words) {
    if (line && (line + " " + w).length > maxChars) { lines.push(line); line = w; }
    else line = line ? line + " " + w : w;
    // A sentence end is a natural caption break once the line is half full.
    if (/[.!?]$/.test(w) && line.length >= maxChars / 2) { lines.push(line); line = ""; }
  }
  if (line) lines.push(line);
  const total = lines.reduce((n, l) => n + l.length, 0) || 1;
  let t = start;
  return lines.map((l, i) => {
    const s = t;
    t = i === lines.length - 1 ? end : t + ((end - start) * l.length) / total;
    const text = l.replace(/\u00a0/g, " ");
    const parts = text.split(" ");
    const letters = parts.reduce((n, w) => n + w.length + 1, 0);
    let at = s;
    const words = parts.map((w) => { const from = at; at += ((t - s) * (w.length + 1)) / letters; return { text: w, start: round3(from), end: round3(at) }; });
    return { start: round3(s), end: round3(t), text, words };
  });
}

/**
 * The music under each scene, from its MUS field: the first cue ID (M01 ...)
 * plays; "in at" and "stop at" / "out at" times move its edges; a field that
 * names no cue, or says it drops out, is silence.
 * @param {string} mus @param {number} start @param {number} end
 * @returns {MusicSegment | null}
 */
export function sceneMusic(mus, start, end) {
  const cue = /\b(M\d{2,3})\b/.exec(mus)?.[1] ?? null;
  if (!cue || /^\s*(none|silence|no music)\b/i.test(mus) || /\bdrops? out\b/i.test(mus)) return null;
  const at = (/** @type {RegExp} */ re) => { const m = re.exec(mus); const t = m ? toSeconds(m[1]) : NaN; return Number.isFinite(t) ? clamp(t, start, end) : null; };
  const from = at(/\bin at (\d+:\d{2}:\d{2}(?:\.\d+)?)/i) ?? start;
  const to = at(/\b(?:stop|out|ends?) at (\d+:\d{2}:\d{2}(?:\.\d+)?)/i) ?? end;
  return to > from ? { cue, start: from, end: to } : null;
}

/**
 * The sounds of one scene from its SFX field ("SND-FX-05 snip on cut 1;
 * SND-AMB-02 street wash; SND-FX-06 thud on \"put up\""). Ambience (AMB) lies
 * under the whole scene; effects (FX, DES) land on the cut or word they name,
 * else at the scene's start. "All sound out" adds nothing.
 * @param {string} field @param {{ sc: string, start: number, end: number, narration: string }} scene @param {number[]} shotStarts start of shot 1, 2 ...
 * @returns {SoundEvent[]}
 */
export function sceneSounds(field, scene, shotStarts) {
  /** @type {SoundEvent[]} */
  const out = [];
  const words = scene.narration.toLowerCase().split(/\s+/).filter(Boolean);
  for (const item of field.split(/;\s*/)) {
    const token = /\bSND-(AMB|FX|DES)-\d{2,3}\b/.exec(item);
    if (!token) continue;
    if (token[1] === "AMB") { out.push({ token: token[0], kind: "bed", scene: scene.sc, start: scene.start, end: scene.end }); continue; }
    let at = scene.start;
    const cut = /\bon cut (\d+)/i.exec(item);
    const word = /\bon ["“]([^"”]+)["”]/i.exec(item);
    if (cut && shotStarts[Number(cut[1]) - 1] !== undefined) at = shotStarts[Number(cut[1]) - 1];
    else if (word && words.length) {
      const first = word[1].toLowerCase().split(/\s+/)[0].replace(/[^\p{L}\p{N}']/gu, "");
      const i = words.findIndex((w) => w.replace(/[^\p{L}\p{N}']/gu, "") === first);
      if (i >= 0) at = scene.start + ((scene.end - scene.start) * i) / words.length;
    }
    out.push({ token: token[0], kind: "hit", scene: scene.sc, start: Math.round(at * 1000) / 1000, end: scene.end });
  }
  return out;
}

/**
 * Read a place from an FX-MAP shot: "(12.97, 77.59)", "12.97°N 77.59°E" or
 * "lat 12.97 lon 77.59", with the name written before it or in quotes.
 * @param {string} text
 * @returns {{ lat: number, lon: number, label: string } | null}
 */
export function mapPlace(text) {
  return mapPlaces(text)[0] ?? null;
}

/**
 * Every place written in a map shot, in order, each with the words before it
 * as its name: "FX-MAP route Mumbai (19.07, 72.88) to London (51.51, -0.13)".
 * @param {string} text
 * @returns {{ lat: number, lon: number, label: string }[]}
 */
export function mapPlaces(text) {
  const t = String(text ?? "");
  const re = /(\d{1,2}(?:\.\d+)?)\s*°?\s*([NS])[,;\s]+(\d{1,3}(?:\.\d+)?)\s*°?\s*([EW])|\(\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*\)|\blat(?:itude)?\s*(-?\d{1,2}(?:\.\d+)?)[,;\s]+lon(?:gitude)?\s*(-?\d{1,3}(?:\.\d+)?)/gi;
  /** @type {{ lat: number, lon: number, label: string }[]} */
  const out = [];
  let last = 0;
  const quotes = [...t.matchAll(/["“]([^"”]{2,60})["”]/g)].map((m) => m[1]);
  for (const m of t.matchAll(re)) {
    const lat = m[1] !== undefined ? Number(m[1]) * (/s/i.test(m[2]) ? -1 : 1) : m[5] !== undefined ? Number(m[5]) : Number(m[7]);
    const lon = m[1] !== undefined ? Number(m[3]) * (/w/i.test(m[4]) ? -1 : 1) : m[5] !== undefined ? Number(m[6]) : Number(m[8]);
    const before = t.slice(last, m.index).replace(/^R\d\s+/, "").replace(/\bFX-MAP\b|\bdiagram card\b|\bmap\b|\bpin\b|\blocator\b|\broute\b|\bjourney\b|\bfrom\b|\bto\b|\bon\b|->|→|[-:–]/gi, " ").replace(/\b(?:LOC|OBJ|CHR)-\d+\b/g, " ").replace(/["“”]/g, " ").replace(/\s+/g, " ").replace(/^[,\s]+|[,\s]+$/g, "");
    last = (m.index ?? 0) + m[0].length;
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) continue;
    const label = (quotes[out.length] && out.length === 0 && !before ? quotes[0] : before.split(/\s+/).slice(-4).join(" ") || quotes[out.length] || "").replace(/^[,\s]+|[,\s]+$/g, "");
    out.push({ lat, lon, label: label.slice(0, 40) });
  }
  return out;
}

/**
 * A route between the first two places of a map shot, when the shot says it
 * travels (route, to, a flight, a voyage, an arrow).
 * @param {string} text
 */
export function mapRoute(text) {
  const places = mapPlaces(text);
  if (places.length < 2 || !/\broute\b|\bto\b|->|→|\bjourney\b|\bflight\b|\bvoyage\b|\bpath\b|\bline\b/i.test(String(text))) return null;
  return { from: places[0], to: places[1] };
}

/**
 * The transition a scene's TRANS field asks for into its first shot, when it
 * is not a cut or a dip: a whip pan, a slide, a zoom through, a white flash or a glitch.
 * @param {string} trans
 * @returns {Transition | null}
 */
export function transitionFor(trans) {
  const t = String(trans ?? "").toLowerCase();
  if (/\b(whip|swish)\b/.test(t)) return "whip";
  if (/\bzoom[- ]?(through|transition|cut|in transition)\b|\bpunch[- ]?in transition\b/.test(t)) return "zoom";
  if (/\b(slide|push) (transition|left|right|across)\b|\bslide\b/.test(t)) return "slide";
  if (/\b(white )?flash\b|\bflash[- ]?cut\b/.test(t)) return "flash";
  if (/\bglitch\b/.test(t)) return "glitch";
  if (/\biris\b|\bcircle[- ]?(open|reveal)\b/.test(t)) return "iris";
  if (/\b(wipe|reveal wipe)\b/.test(t)) return "wipe";
  if (/\b(blur|defocus)[- ]?(transition|through|dissolve)?\b/.test(t)) return "blur";
  if (/\blight[- ]?leak\b|\bfilm burn\b/.test(t)) return "leak";
  return null;
}

/** Words of a shot that mean steel or concrete under strain (a creak under it). */
const STRAIN = /\b(buckl\w*|fatigue|stress(ed)?|strain|crack(s|ed|ing)?|fractur\w*|creak\w*|groan\w*|warp\w*|bulg\w*|gives? way|failing)\b/i;

/**
 * The sound design an editor lays under the edit, from the edit itself:
 * a whoosh into a whip, slide or zoom; a boom under a white flash; a glitch
 * sound on a glitch; an impact when a number counts up or a key line lands;
 * a riser into each new chapter; a soft click on the first archive photo of
 * a run; a whoosh as a map opens. Never two within 1.5 seconds, so the edit
 * breathes. Tokens AUTO-* are synthesised by the renderer (render/sfx-synth.mjs).
 * Sounds already placed (the Edit Director's hits) keep the same distance.
 * @param {VideoSegment[]} video @param {SoundEvent[]} [placed]
 * @returns {SoundEvent[]}
 */
export function autoSounds(video, placed = []) {
  /** @type {SoundEvent[]} */
  const out = [];
  // The room breathes: never two sounds within 1.5 s, whether ours or already placed.
  const clashes = (/** @type {number} */ at) => out.some((e) => Math.abs(e.start - at) < 1.5) || placed.some((p) => Math.abs(p.start - at) < 1.5);
  const add = (/** @type {string} */ token, /** @type {number} */ start, /** @type {string} */ scene, /** @type {number} */ length) => {
    const at = Math.max(0, start);
    if (clashes(at)) return;
    out.push({ token, kind: "hit", scene, start: Math.round(at * 1000) / 1000, end: Math.round((at + length) * 1000) / 1000 });
  };
  // A chapter's turn is marked first: a nearby impact must never take the riser that lands on the cut,
  // or the music stops following the story there (the critic blocks an unmarked turn).
  video.forEach((v, i) => {
    if (v.chapterTitle && i > 0) add("AUTO-RISER", v.start - 1.6, video[i - 1]?.scene ?? v.scene, 1.6);
  });
  // A flash is a reveal: a riser climbs into it so the boom lands on a build, not out of nowhere.
  video.forEach((v, i) => {
    if (v.transition === "flash" && i > 0) {
      const n = out.length;
      add("AUTO-RISER", v.start - 1.6, video[i - 1]?.scene ?? v.scene, 1.6);
      if (out.length > n) /** @type {any} */ (out[n]).into = "flash";
    }
  });
  video.forEach((v, i) => {
    const prev = video[i - 1];
    // A chapter's first shot gets a low rumble under the title; steel under strain gets a creak.
    if (v.chapterTitle && i > 0) add("AUTO-RUMBLE", v.start, v.scene, 3.2);
    else if (STRAIN.test(String(v.brief ?? ""))) add("AUTO-CREAK", v.start + 0.1, v.scene, 1.8);
    // A sound that starts before its shot belongs to the shot before, so it sits in that shot's span.
    const before = prev?.scene ?? v.scene;
    if (v.transition === "whip" || v.transition === "slide" || v.transition === "zoom" || v.transition === "leak" || v.transition === "iris" || v.transition === "wipe" || v.transition === "blur") add("AUTO-WHOOSH", v.start - 0.2, before, 0.55);
    else if (v.transition === "flash") add("AUTO-BOOM", v.start, v.scene, 2.4);
    else if (v.transition === "glitch") add("AUTO-GLITCH", v.start, v.scene, 0.4);
    else if ((v.map && !(prev?.map)) || v.chart) add("AUTO-WHOOSH", v.start - 0.15, before, 0.55);
    if (v.counter || (v.kinetic && v.type === "card")) add("AUTO-IMPACT", v.start + 0.05, v.scene, 1.1);
    else if (v.still && !prev?.still) add("AUTO-CLICK", v.start + 0.02, v.scene, 0.18);
  });
  // Chronological, whatever order the passes found them in.
  return out.sort((a, b) => a.start - b.start);
}

/** How long each synthesised sound lasts (render/sfx-synth.mjs). @type {Record<string, number>} */
export const SOUND_SECONDS = Object.freeze({ "AUTO-WHOOSH": 0.55, "AUTO-IMPACT": 1.1, "AUTO-BOOM": 2.4, "AUTO-RISER": 1.6, "AUTO-CLICK": 0.18, "AUTO-GLITCH": 0.4, "AUTO-RUMBLE": 3.2, "AUTO-CREAK": 1.8 });

/** The ambience each kind of place sounds like (the tokens are synthesised by render/sfx-synth.mjs). */
export const AMBIENCE = Object.freeze({
  room: "AUTO-AMB-ROOM",
  street: "AUTO-AMB-STREET",
  wind: "AUTO-AMB-WIND",
  crowd: "AUTO-AMB-CROWD",
  hall: "AUTO-AMB-HALL",
  ocean: "AUTO-AMB-OCEAN",
  rig: "AUTO-AMB-RIG",
  industrial: "AUTO-AMB-INDUSTRIAL",
});

/** What a place sounds like, most specific first: a courtroom is a hall, not a room. */
const PLACE_SOUND = /** @type {[string, RegExp][]} */ ([
  [AMBIENCE.rig, /\b(oil rig|drilling rig|offshore (rig|platform)|drill floor|derrick|wellhead|blowout preventer|riser pipe|platform deck)\b/i],
  [AMBIENCE.industrial, /\b(factory|plant floor|refinery|power plant|reactor|turbine hall|steel mill|foundry|machine shop|pumping station|control room|engine room|mine shaft|construction site)\b/i],
  [AMBIENCE.ocean, /\b(open (sea|ocean|water)|the (sea|ocean)|waves|swell|gulf of|north sea|atlantic|pacific|at sea|seabed|underwater)\b/i],
  [AMBIENCE.hall, /\b(courtroom|court house|court|cathedral|church|temple|mosque|parliament|council chamber|lecture hall|concert hall|opera house|museum hall|station hall|airport terminal)\b/i],
  [AMBIENCE.crowd, /\b(crowd|protest|rally|march(es|ing)?|stadium|audience|spectators|festival|carnival|procession|queue|busy market|bazaar|marketplace)\b/i],
  [AMBIENCE.street, /\b(street|road|alley|lane|pavement|sidewalk|traffic|junction|crossing|station platform|platform|harbour|harbor|dock|pier|parking|garage|shopfront|high street|market)\b/i],
  [AMBIENCE.wind, /\b(sea|ocean|coast|shore|beach|cliff|mountain|hill|ridge|valley|field|farm|forest|jungle|desert|river|lake|storm|rain|snow|wind|rooftop|open water|ship|boat|deck)\b/i],
  [AMBIENCE.room, /\b(room|interior|indoors|office|kitchen|bedroom|living room|classroom|library|hospital|ward|studio|workshop|shop|cafe|restaurant|hotel|cell|prison|corridor|hallway|stairwell|basement|attic|laboratory|lab)\b/i],
]);

/**
 * The ambience a shot's own words call for, by the kind of place it shows
 * (a street is traffic and air, a room is a room). Null when the shot names no
 * place, so nothing is guessed on top of a picture nobody described.
 * @param {string} text
 * @returns {string | null}
 */
export function ambienceFor(text) {
  const t = String(text ?? "");
  for (const [token, re] of PLACE_SOUND) if (re.test(t)) return token;
  return null;
}

/** The held breath before a reveal: how long the room goes quiet before the hit. */
export const BREATH = Object.freeze({ lead: 0.9, least: 0.2 });

/**
 * Where everything goes quiet before a reveal: the ambience empties for a beat
 * before a flash's boom, so the reveal arrives out of silence instead of on a
 * wall. The music's own holes are the curtains (render/mix.mjs); these are the
 * room's.
 * @param {{ token: string, start: number, end: number }[]} sounds
 * @returns {{ start: number, end: number }[]}
 */
export function breathWindows(sounds) {
  /** @type {{ start: number, end: number }[]} */
  const out = [];
  for (const s of sounds) {
    if (s.token !== "AUTO-BOOM") continue;
    const start = Math.max(0, s.start - BREATH.lead);
    if (s.start - start < BREATH.least) continue;
    const last = out[out.length - 1];
    if (last && start <= last.end + 0.1) last.end = Math.max(last.end, s.start);
    else out.push({ start: round3(start), end: round3(s.start) });
  }
  return out;
}

/** How far a hit may move to get off a word, and how much room it needs. */
export const SPEECH = Object.freeze({ attack: 0.22, after: 0.04, maxShift: 0.75, crowding: 0.35 });

/**
 * The words of the film as one sorted list of what is spoken when, from the
 * captions' own word timings (the voice's alignment where it exists, an even
 * pace across the scene where it does not).
 * @param {{ words?: TimedWord[] }[]} captions
 * @returns {TimedWord[]}
 */
export function spokenWords(captions) {
  return captions.flatMap((c) => c.words ?? []).filter((w) => w.end > w.start).sort((a, b) => a.start - b.start);
}

/**
 * Never on top of a spoken word: a hit whose attack lands in a word (or right
 * on one) moves into the gap after that word, or — where the word runs to the
 * next one — leads it, a beat earlier, the way a whoosh is laid into a cut. It
 * is dropped when neither place is free: a masked word is worse than no sound.
 * A riser is left alone: its climax is the cut, where the words pause anyway.
 * @param {SoundEvent[]} sounds @param {TimedWord[]} words @param {{ attack?: number, after?: number, maxShift?: number, crowding?: number, whole?: boolean }} [o] whole: the whole word is protected, not only its vowel
 * @returns {{ sounds: SoundEvent[], moved: { token: string, from: number, to: number }[], dropped: SoundEvent[] }}
 */
export function keepOffSpeech(sounds, words, o = {}) {
  const whole = o.whole === true;
  const attack = o.attack ?? SPEECH.attack;
  const after = o.after ?? SPEECH.after;
  const maxShift = o.maxShift ?? SPEECH.maxShift;
  const crowding = o.crowding ?? SPEECH.crowding;
  // The peak of a word is its vowel, not its edges: a sound may sit in the release of a word (that is what
  // "on the word" means in an edit), never over the middle of it.
  const peakiest = (/** @type {TimedWord} */ w) => {
    if (whole) return { start: w.start, end: w.end };
    const d = w.end - w.start;
    return { start: w.start + 0.15 * d, end: w.start + 0.75 * d };
  };
  const spoken = [...words].filter((w) => w.end > w.start).sort((a, b) => a.start - b.start).map((w) => ({ w, peak: peakiest(w) }));
  /** @type {SoundEvent[]} */
  const kept = [];
  /** @type {{ token: string, from: number, to: number }[]} */
  const moved = [];
  /** @type {SoundEvent[]} */
  const dropped = [];
  for (const e of sounds) {
    if (e.kind === "bed" || e.token === "AUTO-RISER") { kept.push(e); continue; }
    const at = e.start;
    const under = spoken.find((x) => at > x.peak.start && at < x.peak.end);
    if (!under) { kept.push(e); continue; }
    // Out of the vowel, into the release after it: a word starts softly, so a hit may meet the first
    // consonants of the next one, but its own attack may never begin on a vowel.
    const forward = round3(under.peak.end + after);
    const leading = round3(under.peak.start - attack - after);
    const clear = (/** @type {number} */ from) => from >= 0 && !spoken.some((x) => from > x.peak.start && from < x.peak.end) && !kept.some((k) => k.kind !== "bed" && Math.abs(k.start - from) < crowding);
    const ahead = forward - at <= maxShift && clear(forward);
    const canLead = at - leading <= maxShift * 1.5 && clear(leading);
    // A transition sound belongs to its cut, so it leads the word; an impact waits for the release.
    const preferLead = e.token === "AUTO-WHOOSH" || e.token === "AUTO-GLITCH";
    const to = preferLead ? (canLead ? leading : ahead ? forward : null) : ahead ? forward : canLead ? leading : null;
    if (to === null) { dropped.push(e); continue; }
    moved.push({ token: e.token, from: at, to });
    kept.push({ ...e, start: to, end: round3(Math.max(e.end, to + (SOUND_SECONDS[/** @type {keyof typeof SOUND_SECONDS} */ (e.token)] ?? 1))) });
  }
  return { sounds: kept, moved, dropped };
}

/** Seconds of the dip through black at a chapter break, and at a written dissolve or fade. */
export const CHAPTER_DIP = 0.4;
export const SCENE_DIP = 0.25;

/**
 * Slow motion written in a scene's MOTION field ("slow motion", "0.5x",
 * "half speed"); 1 when there is none. Speed ramps and push-ins are not
 * slow motion.
 * @param {string} motion
 */
export function slowMotion(motion) {
  const factor = /\b(0?\.\d+)\s*[x×]\s*(?:speed|slow)?|\b(\d{2})\s*%\s*speed\b/i.exec(motion);
  if (factor) {
    const v = factor[1] ? Number(factor[1]) : Number(factor[2]) / 100;
    if (v >= 0.25 && v < 1) return v;
  }
  if (/\bhalf[- ]speed\b/i.test(motion)) return 0.5;
  if (/\bslow[- ]?(motion|mo)\b/i.test(motion)) return 0.6;
  return 1;
}

/** Seconds of breath left after a take before the next scene starts. */
export const VOICE_TAIL = 0.35;

/**
 * Scene times fitted to the recorded voice. The script's times are a plan made from a word
 * count; the takes are the truth. A take is never sped up or cut: a scene whose take runs
 * longer than its slot (plus a breath) takes the time from scenes of the same chapter that hold
 * the picture longer than their take needs, in proportion to that spare time; only when the
 * chapter has too little spare time does it grow. Wordless scenes and scenes without a take keep
 * their length; gaps between scenes are kept. Returns a clock map (old film time to new) that
 * every time in the timeline goes through: scenes, timed shots, the Edit Director's moves.
 * @param {{ start: number, end: number, sc: string, wordless: boolean }[][]} chapters scenes per chapter, in order
 * @param {Record<string, { durationSeconds: number }>} voice
 */
export function fitToVoice(chapters, voice) {
  /** @type {[number, number][]} old and new time at each scene edge, in order */
  const points = [];
  let shift = 0;
  const report = { plannedSeconds: 0, fittedSeconds: 0, stretched: 0, shortened: 0, grownChapters: 0, skipped: /** @type {string[]} */ ([]) };
  for (const scenes of chapters) {
    const timed = scenes.filter((s) => s.end > s.start);
    if (!timed.length) continue;
    const ordered = timed.every((s, i) => i === 0 || s.start >= timed[i - 1].end - 0.001);
    const need = timed.map((s) => {
      const spoken = Number(voice[s.sc]?.durationSeconds);
      return !s.wordless && spoken > 0 ? spoken + VOICE_TAIL : null;
    });
    const length = timed.map((s, i) => {
      const d = s.end - s.start;
      return need[i] === null || !ordered ? d : Math.max(d, /** @type {number} */ (need[i]));
    });
    const over = timed.reduce((a, s, i) => a + length[i] - (s.end - s.start), 0);
    const spare = timed.map((s, i) => (need[i] !== null && ordered ? Math.max(0, s.end - s.start - /** @type {number} */ (need[i])) : 0));
    const spareTotal = spare.reduce((a, b) => a + b, 0);
    const take = spareTotal > 0 ? Math.min(1, over / spareTotal) : 0;
    if (!ordered) report.skipped.push(timed[0].sc);
    if (over > spareTotal + 0.001) report.grownChapters += 1;
    let at = timed[0].start + shift;
    timed.forEach((s, i) => {
      const gap = i ? s.start - timed[i - 1].end : 0;
      at += Math.max(0, gap);
      const d = s.end - s.start;
      const fitted = length[i] - spare[i] * take;
      if (fitted > d + 0.001) report.stretched += 1;
      else if (fitted < d - 0.001) report.shortened += 1;
      points.push([s.start, at], [s.end, at + fitted]);
      report.plannedSeconds += d;
      report.fittedSeconds += fitted;
      at += fitted;
    });
    shift = at - timed[timed.length - 1].end;
  }
  report.plannedSeconds = round3(report.plannedSeconds);
  report.fittedSeconds = round3(report.fittedSeconds);
  /** @param {number} t */
  const map = (t) => {
    if (!points.length || !Number.isFinite(t)) return t;
    if (t <= points[0][0]) return t + (points[0][1] - points[0][0]);
    for (let i = 1; i < points.length; i += 1) {
      const [a0, b0] = points[i - 1];
      const [a1, b1] = points[i];
      if (t <= a1) return a1 > a0 ? b0 + ((t - a0) * (b1 - b0)) / (a1 - a0) : b1;
    }
    const [a, b] = points[points.length - 1];
    return t + (b - a);
  };
  return { map, report };
}

/**
 * @param {{ chapters: { id: string, markdown: string, media?: ChapterMedia | null, title?: string, edit?: import("./edit-director.mjs").EditPlan | null, candidates?: any }[], width?: number, height?: number, fps?: number, voice?: Record<string, { durationSeconds: number, alignment?: Parameters<typeof wordsFromAlignment>[0] }>, look?: FilmLook, autoSound?: boolean, carryMusic?: boolean, pacing?: boolean, fitVoice?: boolean, motionProfile?: import("./motion.mjs").MotionProfile, motionLevel?: string, variety?: boolean, fillGraphic?: (text: string, seg: any) => { template: string, data: any } | null, mapPoint?: { lat: number, lon: number, label?: string } | null, mapPoints?: { name: string, label?: string, lat: number, lon: number }[], topic?: any }} o
 *   motionProfile / motionLevel: the film's motion language and level (motion.mjs; default: general documentary, balanced)
 *   carryMusic: a scene with no MUS field keeps the previous cue playing (a voiceover film's one bed); "none" still means silence
 *   fitVoice: scene times follow the takes (fitToVoice); false keeps the script's times (a take that runs long is then sped up, at most 15%, and cut)
 * @returns {Timeline}
 */
export function buildTimeline(o) {
  const width = o.width ?? 1920;
  const height = o.height ?? 1080;
  const fps = o.fps ?? 30;
  const frameAt = (/** @type {number} */ t) => Math.round(t * fps);
  /** @type {VideoSegment[]} */
  const video = [];
  /** @type {NarrationItem[]} */
  const narration = [];
  /** @type {Caption[]} */
  const captions = [];
  /** @type {MusicSegment[]} */
  const music = [];
  /** @type {number | null} */
  let openingFrom = null;
  /** @type {SoundEvent[]} */
  const sfx = [];
  /** @type {string[]} */
  const notes = [];
  let scenes = 0;
  let filmEnd = 0;
  /** @type {SoundEvent[]} the Edit Director's sound hits; their scene is settled once the picture is laid */
  const directed = [];
  /** @type {number[]} film times of the director's camera shakes */
  const shakeTimes = [];

  const parsed = o.chapters.map((chapter) => parseSceneLines(chapter.markdown));
  /** @type {any[]} */
  const pickedPictures = [];
  const fit = o.voice && o.fitVoice !== false && Object.keys(o.voice).length ? fitToVoice(parsed, o.voice) : null;
  const clock = fit ? fit.map : (/** @type {number} */ t) => t;
  const profile = o.motionProfile ?? MOTION_PROFILES.documentary;
  const level = motionLevel(o.motionLevel, profile);
  /** @type {import("./motion.mjs").Move[]} the moves decided so far, for the budget */
  const moves = [];
  for (const [chapterIndex, chapter] of o.chapters.entries()) {
    const picks = new Map((chapter.media?.shots ?? []).map((s) => [`${s.scene}#${s.shot}`, s]));
    const edits = new Map((chapter.edit?.scenes ?? []).map((e) => [e.scene, e]));
    let chapterStart = chapterIndex > 0;
    for (const [sceneIndex, written] of parsed[chapterIndex].entries()) {
      const opening = chapterStart || (chapterIndex === 0 && sceneIndex === 0);
      const closing = sceneIndex === parsed[chapterIndex].length - 1;
      const s = fit ? { ...written, start: round3(clock(written.start)), end: round3(clock(written.end)) } : written;
      if (fit) s.seconds = round3(s.end - s.start);
      scenes += 1;
      if (!(s.end > s.start)) { notes.push(`${s.sc}: no duration, skipped.`); continue; }
      if (s.start > filmEnd + 0.001) notes.push(`${s.sc}: ${round3(s.start - filmEnd)} s gap before it, held on the previous shot.`);
      filmEnd = Math.max(filmEnd, s.end);

      // Shot times: explicit ranges are kept (clamped to the scene); untimed shots share what is left.
      const parts = shotParts(s.fields.SHOTS ?? "");
      if (!parts.length) parts.push("R1 (no shot written)");
      /** @type {{ text: string, index: number, start: number | null, end: number | null, timed?: boolean }[]} */
      const shots = parts.map((text, k) => {
        const m = TIME.exec(text);
        const a = m ? clock(toSeconds(m[1])) : NaN;
        const b = m ? clock(toSeconds(m[2])) : NaN;
        return { text: m ? text.slice(m[0].length) : text, index: k + 1, start: Number.isFinite(a) ? clamp(a, s.start, s.end) : null, end: Number.isFinite(b) ? clamp(b, s.start, s.end) : null, timed: Boolean(m) };
      });
      for (let k = 0; k < shots.length; k += 1) {
        if (shots[k].start !== null) continue;
        let j = k;
        while (j < shots.length && shots[j].start === null) j += 1;
        const from = k === 0 ? s.start : shots[k - 1].end ?? s.start;
        const to = j < shots.length ? shots[j].start ?? s.end : s.end;
        const step = (to - from) / (j - k);
        for (let x = k; x < j; x += 1) { shots[x].start = from + step * (x - k); shots[x].end = from + step * (x - k + 1); }
      }
      shots.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
      shots[0].start = s.start;
      for (let k = 0; k < shots.length; k += 1) {
        const next = k + 1 < shots.length ? shots[k + 1].start ?? s.end : s.end;
        shots[k].end = next; // closes gaps and trims overlaps
      }

      const ost = s.fields.OST ?? "";
      const push = /push|zoom in|push-in/i.test(s.fields.MOTION ?? "");
      // A source name the script wrote as a chip is drawn only when screen credits are on (credit-chips.mjs screenCredits).
      const chip = screenCredits() ? sourceChip(ost) : "";
      const tag = disclosureTag(ost);
      const fx = s.fields.FX ?? "";
      const look = { style: /** @type {"plain" | "paper"} */ (/FX-PAPER/i.test(fx) ? "paper" : "plain"), kinetic: /FX-KINETIC/i.test(fx) };
      const speed = slowMotion(s.fields.MOTION ?? "");
      // A chapter break dips through black; so does a dissolve or fade the script writes into this scene.
      const dip = chapterStart ? CHAPTER_DIP : /\b(cross[- ]?)?dissolve\b|\bdip\b|\bfade (to|from|in|out)\b/i.test(s.fields.TRANS ?? "") ? SCENE_DIP : 0;
      const edit = edits.get(s.sc);
      // The shot plan's TYPE per shot (engine/src/shot-plan.mjs SHOT_TYPES), read by the renderer as v.shotType.
      const types = String(s.fields.TYPE ?? "").split(/;\s*/).map((x) => x.trim());
      const firstSegment = video.length;
      let first = true;
      for (const shot of shots) {
        const start = shot.start ?? s.start;
        const end = shot.end ?? s.end;
        const frames = frameAt(end) - frameAt(start);
        if (frames <= 0) continue;
        const rung = /^(R\d)\b/.exec(shot.text)?.[1] ?? null;
        const row = picks.get(`${s.sc}#${shot.index}`);
        /** @type {Omit<VideoSegment, "type" | "url" | "sourcePageUrl" | "licence" | "motion" | "text"> & Partial<VideoSegment>} */
        const base = { ...look, id: `${s.sc}-${shot.index}`, scene: s.sc, shot: shot.index, start: frameAt(start) / fps, end: frameAt(end) / fps, frames, brief: shot.text.slice(0, 240), title: "", chip: first ? chip : "", ...(shot.timed ? { timed: true } : {}) };
        const shotType = types[shot.index - 1];
        if (shotType && SHOT_TYPE_NAMES.has(shotType)) base.shotType = shotType;
        const lead = first;
        first = false;
        if (lead && dip) {
          const previous = video[video.length - 1];
          if (previous && previous.type !== "black") previous.fadeOut = Math.min(dip, previous.frames / fps / 3);
          base.fadeIn = Math.min(dip, frames / fps / 3);
        }
        // A whip, slide, zoom or flash into the scene (never on top of a dip).
        // The Edit Director's choice wins over the script's ("cut" removes a written one).
        const asked = edit?.transition;
        const into = lead && !dip ? (asked === "cut" ? null : asked ?? transitionFor(s.fields.TRANS ?? "")) : null;
        if (into && video.length) base.transition = into;
        // A dip at the scene's start wins over the edit's named transition: recorded, so it is not counted as lost.
        else if (lead && dip && asked && asked !== "cut") /** @type {any} */ (base).governed = asked;
        if (lead && chapterStart && chapter.title) base.chapterTitle = `${chapter.id.replace(/^C/, "Chapter ")} · ${chapter.title}`;
        if (lead) chapterStart = false;
        if (rung === "R1") {
          const black = /\bcut to black\b|\bblack (frame|card|hold)\b|^R1\s+[\d.]+\s*s\s+black/i.test(shot.text);
          const panels = !black && /FX-SPLIT|split card|two columns/i.test(`${fx} ${shot.text}`) ? splitPanels(shot.text) : null;
          let words = black ? "" : cardText(shot.text, ost);
          if (panels) {
            // The heading is the quote marked header, question or title, else the first quote that is not a panel.
            const marked = /\b(?:header|question|title|heading)\s*["“]([^"”]{2,80})["”]/i.exec(shot.text)?.[1];
            words = marked ?? quotes(shot.text).find((q) => !q.includes(" / ") && !panels.some((p) => q.includes(p) || p.includes(q))) ?? "";
          }
          // A map shot with the place's coordinates becomes an animated map; without them it stays a card.
          const isMap = !black && !panels && /FX-MAP|\bmap\b|\blocator\b/i.test(`${fx} ${shot.text}`);
          const route = isMap ? mapRoute(shot.text) : null;
          const place = route ? { ...route.from, to: route.to } : isMap ? mapPlace(shot.text) : null;
          // A chart only from numbers the shot itself writes; a highlighter only on words the card shows.
          const chart = !black && !panels && !place && /FX-CHART/i.test(`${fx} ${shot.text}`) ? chartData(shot.text) : null;
          const counter = !black && !panels && !place && !chart && /COUNTER/i.test(fx) && /\d/.test(words);
          // A counter has its own landing (the number runs, then an impact); a highlighter would stop it running.
          const marked = !black && !panels && !place && !chart && !counter ? highlightFor(shot.text, ost, fx, words) : "";
          // A TYPE timeline card ("2010 the chair · 2025 still cutting hair") is drawn by the timeline template.
          const items = base.shotType === "timeline" ? [...words.matchAll(/(?:^|·)\s*(\d{4})\s+([^·]*)/g)].map((m) => ({ year: m[1], label: m[2].trim() })) : [];
          if (items.length >= 2) base.graphic = { template: "timeline", data: { items, active: items.length - 1 } };
          video.push({ ...base, type: black ? "black" : "card", url: null, sourcePageUrl: null, licence: null, motion: "none", text: chart ? chart.title || words : words, counter, ...(panels ? { split: panels } : {}), ...(place ? { map: place } : {}), ...(chart ? { chart } : {}), ...(marked ? { highlight: marked } : {}) });
        } else if (row?.pick?.mediaUrl) {
          const clipSeconds = Number(row.pick.durationSeconds) || 0;
          const shotSeconds = frames / fps;
          // Box 8 (BIG-17 Part 2): the seconds that show the shot's own words (pick.window, written by the picture step from
          // render/clip-probe.mjs bestWindow); the old "a little way in" rule only when the clip could not be read.
          const w = row.pick.window;
          const windowIn = w && Number.isFinite(Number(w.sourceIn)) && Number(w.sourceIn) >= 0 && (!clipSeconds || Number(w.sourceIn) + shotSeconds <= clipSeconds + 0.05) ? Math.round(Number(w.sourceIn) * 100) / 100 : null;
          const sourceIn = windowIn !== null ? windowIn : clipSeconds > shotSeconds ? Math.round(Math.min(3, (clipSeconds - shotSeconds) / 2) * 100) / 100 : 0;
          if (windowIn === null && clipSeconds > shotSeconds && row.pick.kind !== "image") notes.push(`${base.id}: the clip's best window was not read, so it starts by the old rule (${sourceIn} s in).`);
          // A still photograph (an archive picture) always moves: the renderer gives it a slow push, pull or pan.
          pickedPictures.push(row.pick);
          const still = row.pick.kind === "image" || (!row.pick.kind && isImageUrl(row.pick.mediaUrl));
          // A still's move is decided from the scene (motion.mjs); footage keeps its own movement.
          const move = still ? decideMove({ intent: sceneIntent(s, { shotText: shot.text, chapterOpen: lead && opening, chapterClose: closing }), seconds: frames / fps, written: writtenMove(s.fields.MOTION ?? ""), profile, level, previous: moves, index: moves.length, energy: energyOf({ text: s.narration, delivery: s.fields.DELIVERY, seconds: frames / fps }), box: /** @type {any} */ (row.pick).subjectBox ?? null }) : null;
          if (move) moves.push(move);
          // The eyes' relevance travels with the shot: the critic gates on it and the contact sheet prints it.
          const relevance = Number(row.why?.relevance ?? row.pick?.relevance);
          // D3: an illustration is marked on the segment, so the film's own records say which shots were drawn
          // (its "Illustration" label is already written into the picture by the picker).
          video.push({ ...base, ...(Number.isFinite(relevance) ? { relevance } : {}), ...(creditText(row.pick) ? { credit: creditText(row.pick) } : {}), sourceTitle: String(row.pick.title ?? "").slice(0, 160), ...(/** @type {any} */ (row.pick).elsewhere ? { elsewhere: /** @type {any} */ (row.pick).elsewhere } : {}), sourceIn: still ? 0 : sourceIn, ...(speed < 1 && !still ? { speed } : {}), ...(still ? { still: true } : {}), ...(row.pick.illustration ? { illustration: true } : {}), ...(row.held ? { held: true } : {}), ...(move ? { move } : {}), type: "clip", url: row.pick.mediaUrl, sourcePageUrl: row.pick.sourcePageUrl, licence: licenceText(row.pick.licence), motion: push || still ? "push" : "none", text: "", title: lead && !isChip(cardText("", ost)) ? cardText("", ost) : "", chip: [base.chip, tag].filter(Boolean).join(" · ") });
        } else {
          notes.push(`${base.id}: no clip picked, a text card stands in.`);
          video.push({ ...base, type: "card", url: null, sourcePageUrl: null, licence: null, motion: "none", text: ((t) => (isChip(t) && tag ? tag : t))(cardText(shot.text, ost)) || tag });
        }
      }

      if (edit) {
        // Punch-ins and shakes go to the shot on screen at that moment, as seconds from its start.
        const laid = video.slice(firstSegment).filter((v) => v.type !== "black");
        const place = (/** @type {number} */ t, /** @type {"punchIns" | "shakes"} */ key) => {
          if (!(t >= s.start && t < s.end)) return false;
          const v = laid.find((x) => t >= x.start && t < x.end);
          if (!v) return false;
          (v[key] ??= []).push(round3(t - v.start));
          return true;
        };
        // How the scene's photos are shown (the renderer uses it on stills, the owner's pictures included).
        if (edit.photo) for (const v of laid) { if (edit.photo.frame) v.frame = edit.photo.frame; if (edit.photo.focus) v.focus = edit.photo.focus; }
        for (const t of edit.punchIns ?? []) place(clock(t), "punchIns");
        for (const t of edit.shakes ?? []) if (place(clock(t), "shakes")) shakeTimes.push(clock(t));
        for (const written of edit.hits ?? []) {
          const h = { ...written, at: clock(written.at) };
          const token = EDIT_SOUNDS[h.sound];
          if (!token || !(h.at >= s.start && h.at < s.end)) continue;
          const length = SOUND_SECONDS[token] ?? 1;
          // A whoosh leads into its moment and a riser ends on it; the rest land on it.
          const start = token === "AUTO-RISER" ? h.at - length : token === "AUTO-WHOOSH" ? h.at - 0.2 : h.at;
          directed.push({ token, kind: "hit", scene: s.sc, start: round3(Math.max(0, start)), end: round3(Math.max(0, start) + length) });
        }
      }

      sfx.push(...sceneSounds(s.fields.SFX ?? "", s, shots.map((x) => x.start ?? s.start)));
      // Ambience by location (S5): a scene the script left without a bed still sounds like the place its
      // shots show (a street has traffic under it, a room has a room). Never over an ambience the script wrote.
      if (o.autoSound !== false && !/SND-AMB-\d/.test(s.fields.SFX ?? "")) {
        const token = ambienceFor(shots.map((x) => x.text).join(" "));
        if (token) sfx.push({ token, kind: "bed", scene: s.sc, start: s.start, end: s.end });
      }

      const cue = sceneMusic(s.fields.MUS ?? "", s.start, s.end);
      // W12: a voiceover film's score is one bed under the whole voice. A scene whose line carries no MUS field at all
      // (measured on the real Hyatt film: the first 80 s and four single scenes had none, so the film opened in silence)
      // keeps the music playing; only an explicit "none" / "drops out" is silence.
      if (o.carryMusic && !cue) {
        const explicitMusic = String(s.fields.MUS ?? "").trim();
        if (!explicitMusic) {
          const last = music[music.length - 1];
          if (last && Math.abs(last.end - s.start) < 0.001) last.end = s.end;
          else if (!last) openingFrom ??= s.start;
        } else {
          // An explicit silence/drop-out closes an unclaimed opening; a later cue must not backfill across it.
          openingFrom = null;
        }
      }
      if (cue) {
        if (o.carryMusic && openingFrom !== null && !music.length) { cue.start = Math.min(cue.start, openingFrom); }
        const last = music[music.length - 1];
        // The same cue across touching scenes is one continuous segment.
        if (last && last.cue === cue.cue && Math.abs(last.end - cue.start) < 0.001) last.end = cue.end;
        else music.push(cue);
      }

      if (!s.wordless) {
        const spoken = o.voice?.[s.sc]?.durationSeconds;
        const alignment = o.voice?.[s.sc]?.alignment;
        const end = spoken ? Math.min(s.end, s.start + spoken) : s.end;
        const placeholders = s.narration.match(PLACEHOLDER) ?? [];
        if (placeholders.length) notes.push(`${s.sc}: narration still has ${placeholders.join(", ")}; resolve the number before recording.`);
        // Speech ends where the voice ends, not where the scene does: the silence after a take is not
        // narrated time, and a subtitle measured against it reads as a hole that is not there.
        narration.push({ scene: s.sc, start: s.start, end, text: s.narration, placeholders });
        /** @type {Caption[]} */
        let made;
        if (alignment) {
          // The voice's own timings: captions land on the word, sped up exactly as the renderer speeds the voice.
          const tempo = spoken && spoken > s.seconds ? Math.min(MAX_VOICE_TEMPO, spoken / s.seconds) : 1;
          const words = wordsFromAlignment(alignment, s.start, tempo).filter((w) => w.start < s.end).map((w) => ({ ...w, end: Math.min(w.end, s.end) }));
          made = words.length ? captionsFromWords(words) : captionLines(s.narration, s.start, end);
        } else made = captionLines(s.narration, s.start, end);
        // A caption holds the screen through the pause after its words and to the end of the scene: a hole of
        // black where the voice is still running is the one subtitle fault a viewer always notices.
        holdCaptions(made, end);
        captions.push(...made);
      }
    }
  }
  // Cut pacing (engine/src/pacing.mjs): fast in the hook and in tension, held on a felt line, nothing left sitting.
  if (o.pacing !== false) {
    const paced = paceVideo(video, { captions, fps });
    video.splice(0, video.length, ...paced.video);
    // Cut budget (engine/src/cut-budget.mjs): no minute over the critic's cut limit; joins land off phrase boundaries first.
    const budget = budgetCuts(video, { captions, fps });
    video.splice(0, video.length, ...budget.video);
    if (budget.report.joined) notes.push(`cut budget: ${budget.report.joined} cut(s) joined, busiest minute ${Math.max(...budget.report.before)} -> ${Math.max(...budget.report.after)} cuts.`);
    if (paced.report.split) notes.push(`pacing: ${paced.report.split} long shot(s) cut into ${paced.report.split + paced.report.added} beats (longest now ${paced.report.longest.toFixed(1)} s).`);
  }
  // The repeat rule (engine/src/footage-variety.mjs, the numbers the critic uses): a piece of footage at most 3 times, never back to
  // back, not again inside the window. A shot whose footage is used up gets other real material; never the same clip looped.
  /** @type {import("./footage-variety.mjs").VarietyReport | null} */
  let variety = null;
  if (o.variety !== false) {
    /** @type {Map<string, import("./footage-variety.mjs").Pick[]>} */
    const byShot = new Map();
    /** @type {Map<string, import("./footage-variety.mjs").Pick>} */
    const pool = new Map();
    /** @type {Map<string, number>} */
    const durations = new Map();
    for (const c of o.chapters) {
      for (const s of c.media?.shots ?? []) if (s.pick?.mediaUrl && Number(s.pick.durationSeconds) > 0) durations.set(s.pick.mediaUrl, Number(s.pick.durationSeconds));
      const offered = poolFromCandidates(c.candidates, (p) => Boolean(logoSource(p)));
      for (const [id, picks] of offered.byShot) byShot.set(id, picks);
      for (const p of offered.pool) { pool.set(p.mediaUrl, p); if (Number(p.durationSeconds) > 0) durations.set(p.mediaUrl, Number(p.durationSeconds)); }
    }
    const made = enforceVariety(video, { fps, captions, byShot, pool: [...pool.values()], durations, fillGraphic: o.fillGraphic ?? null, motionProfile: profile, motionLevel: level });
    video.splice(0, video.length, ...made.video);
    variety = made.report;
    const r = made.report;
    if (r.changes.length || r.unresolved.length) notes.push(`variety: ${r.before.distinct} distinct pictures (most used ${r.before.maxUses}x) became ${r.after.distinct} (most used ${r.after.maxUses}x); ${r.replaced.own} from the shot's own list, ${r.replaced.part} other part of a long clip, ${r.replaced.moving} chapter clip instead of a still, ${r.replaced.still} still with motion, ${r.replaced.graphic} graphic, ${r.replaced.pool} other chapter picture, ${r.replaced.relaxed} with the long window relaxed, ${r.replaced.reframe} back from another framing; ${r.stillMotion} still(s) given their move; ${r.windowRepeats.before} picture(s) returned within ${r.windowRepeats.seconds} s before, ${r.windowRepeats.after} after; ${r.unresolved.length} shot(s) had nothing free.`);
  }
  // Spares (film 477c6f27: a picture that could not be downloaded, or a clip that is all slate, became a blank card):
  // each picture shot carries the next few pictures the picture step ranked for the same shot, so the renderer
  // falls back to real material before it ever draws a card.
  attachSpares(video, o.chapters, fps, (p) => Boolean(logoSource(p)));
  // The rights record of every picture on screen, kept beside the film, so a later swap cannot part a picture from its author.
  const onScreen = new Set(video.map((v) => String(v.url ?? "")));
  const pictureCredits = [...new Map([...o.chapters.flatMap((c) => poolFromCandidates(c?.candidates).pool), ...pickedPictures].map(creditRecord).filter((r) => r && onScreen.has(r.url)).map((r) => [/** @type {any} */ (r).url, r])).values()];
  const frames = video.reduce((n, v) => n + v.frames, 0);
  // The genre and level govern the loud moves: rationed flashes, no shakes where the genre never shakes.
  const governed = governTransitions(video, profile, level);
  if (level === "reduced" || !profile.allow.shake) shakeTimes.length = 0;
  // The edit's own sound design (synthesised by the renderer): whooshes, impacts, risers, booms.
  // A sound that starts before its moment's shot belongs to the scene on screen when it starts.
  for (const d of directed) d.scene = video.find((v) => d.start >= v.start && d.start < v.end)?.scene ?? d.scene;
  sfx.push(...directed);
  const auto = o.autoSound !== false ? autoSounds(video, directed) : [];
  sfx.push(...auto);
  // A camera shake is an impact: it gets one unless a sound already lands there.
  for (const t of shakeTimes) {
    if ([...directed, ...auto].some((e) => Math.abs(e.start - t) < 0.35)) continue;
    const scene = video.find((v) => t >= v.start && t < v.end)?.scene ?? "";
    sfx.push({ token: "AUTO-IMPACT", kind: "hit", scene, start: round3(t), end: round3(t + SOUND_SECONDS["AUTO-IMPACT"]) });
  }
  // Nothing lands on a spoken word: a hit that would mask a word moves to the gap after it, or is left out.
  // Then the story's rules (engine/src/story-map.mjs): no hit in the first spoken line, at most one per 8 s,
  // and a breath before a reveal.
  const words = spokenWords(captions);
  // C3: every cut sits on the word it shows, a named person/place/date/number gets its lower-third at that word,
  // the topic's place gets the map card, and the picture/word match is measured on the result.
  const wordPlan = planWordMatches(video, words, { mapPoint: o.mapPoint ?? o.topic?.mapPoint ?? null, mapPoints: o.mapPoints ?? [], fps });
  video.splice(0, video.length, ...wordPlan.video);
  // Proof on screen (winning edge 1): a borrowed picture names its source, small, the first time it appears.
  const named = settleCredits(video, { records: pictureCredits });
  const credits = placeCredits(named.video);
  video.splice(0, video.length, ...credits.video);
  if (credits.credited) notes.push(`credits: ${credits.credited} borrowed picture(s) name their source on screen${credits.top ? ` (${credits.top} top left, under a title)` : ""}${credits.waiting ? `, ${credits.waiting} never had a free corner` : ""}.`);
  if (wordPlan.moved) notes.push(`words: ${wordPlan.moved} cut(s) moved onto the word they start on.`);
  if (wordPlan.thirds.length) notes.push(`words: ${wordPlan.thirds.length} lower-third(s) at their spoken name (${wordPlan.thirds.slice(0, 4).map((x) => x.text).join(", ")}).`);
  // The shots whose picture record names none of the words under them, so the next fix starts from the log.
  if (wordPlan.match.misses?.length) notes.push(`words: ${wordPlan.match.misses.length} picture(s) name no word said over them: ${wordPlan.match.misses.slice(0, 6).map((m) => `${m.id} said "${m.said}" / record "${m.record}"`).join("; ")}.`);
  if (wordPlan.maps.length) notes.push(`words: ${wordPlan.maps.length} map(s) drawn for ${[...new Set(wordPlan.maps.map((m) => m.label))].join(", ")}.`);
  const settled = settleSound(sfx, words, video);
  const clear = settled.clear;
  const breaths = settled.breaths;
  if (settled.left > 0) notes.push(`sound: ${settled.left} hit(s) left out (first spoken line, or less than 8 s after the last hit).`);
  if (clear.moved.length) notes.push(`sound: ${clear.moved.length} hit(s) moved off a spoken word (${clear.moved.map((m) => `${m.token} ${m.from}s to ${m.to}s`).join(", ")}).`);
  if (clear.dropped.length) notes.push(`sound: ${clear.dropped.length} hit(s) left out, no gap to move to off the words (${clear.dropped.map((d) => `${d.token} at ${d.start}s`).join(", ")}).`);
  if (fit && (fit.report.stretched || fit.report.shortened)) notes.push(`timing: scenes fitted to the voice (${fit.report.stretched} longer, ${fit.report.shortened} shorter; ${fit.report.plannedSeconds} s planned, ${fit.report.fittedSeconds} s fitted). No take is sped up or cut.`);
  return {
    ...(pictureCredits.length ? { pictureCredits } : {}),
    width, height, fps, durationSeconds: frames / fps, frames, video, narration, captions, music, sfx: clear.sounds, look: o.look ?? "documentary", notes, ...(breaths.length ? { breaths } : {}),
    ...(clear.moved.length || clear.dropped.length ? { sound: { moved: clear.moved, dropped: clear.dropped.map((d) => ({ token: d.token, at: d.start })) } } : {}),
    ...(fit ? { timing: fit.report } : {}),
    motion: motionReport(moves, governed, profile, level),
    clips: footageUse(video),
    ...(variety ? { variety } : {}),
    wordMatch: { ...wordPlan.match, moved: wordPlan.moved, lowerThirds: wordPlan.thirds.length, maps: wordPlan.maps.length },
    stats: { clips: video.filter((v) => v.type === "clip").length, cards: video.filter((v) => v.type === "card").length, black: video.filter((v) => v.type === "black").length, scenes },
  };
}

/**
 * Keep every caption of a scene on screen until the next one starts, and the
 * last one until the scene ends. The silence between sentences is part of the
 * scene's speech time, so a caption may not leave a hole there.
 * @param {Caption[]} captions @param {number} end the scene's end
 * @returns {Caption[]} the same objects, extended
 */
export function holdCaptions(captions, end) {
  for (let i = 0; i < captions.length; i += 1) {
    const next = captions[i + 1];
    const to = next ? next.start : end;
    if (Number.isFinite(to) && to > captions[i].end) captions[i].end = round3(to);
  }
  return captions;
}

/**
 * SubRip captions, the format YouTube accepts on upload.
 * @param {Caption[]} captions
 */
export function toSrt(captions) {
  const ts = (/** @type {number} */ t) => {
    const ms = Math.round(t * 1000);
    const p = (/** @type {number} */ n, /** @type {number} */ w) => String(n).padStart(w, "0");
    return `${p(Math.floor(ms / 3600000), 2)}:${p(Math.floor(ms / 60000) % 60, 2)}:${p(Math.floor(ms / 1000) % 60, 2)},${p(ms % 1000, 3)}`;
  };
  return captions.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join("\n");
}

/**
 * WebVTT captions, what YouTube and every player reads for a film's own caption track.
 * @param {Caption[]} captions
 */
export function toVtt(captions) {
  const ts = (/** @type {number} */ t) => {
    const ms = Math.round(t * 1000);
    const p = (/** @type {number} */ n, /** @type {number} */ w) => String(n).padStart(w, "0");
    return `${p(Math.floor(ms / 3600000), 2)}:${p(Math.floor(ms / 60000) % 60, 2)}:${p(Math.floor(ms / 1000) % 60, 2)}.${p(ms % 1000, 3)}`;
  };
  return "WEBVTT\n\n" + captions.map((c) => `${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join("\n");
}

/** @param {number} v @param {number} lo @param {number} hi */
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
/** @param {number} n */
function round3(n) { return Math.round(n * 1000) / 1000; }

/**
 * Place effect hits so none lands inside a spoken word, none lands in the first
 * spoken line, and no two land closer than `minGap` seconds (default 8). Hits
 * that cannot be moved into a free gap are dropped. A riser (a build into a cut,
 * not a hit) is exempt from the speech check and the spacing, but not from the
 * first-line rule.
 * @param {any[]} sounds @param {any[]} words @param {{ minGap?: number, firstLineEnd?: number, whole?: boolean }} [o] whole: no hit anywhere inside a word (use it with a recording's own word times)
 */
export function placeEffects(sounds, words, o = {}) {
  const minGap = o.minGap ?? 8;
  const spoken = (words ?? []).filter((w) => w && w.end > w.start).sort((a, b) => a.start - b.start);
  const firstLineEnd = o.firstLineEnd ?? (spoken.length ? (sentencesOfWords(spoken)[0]?.end ?? spoken[0].end) : 0);
  // nothing during the first spoken line
  let filtered = (sounds ?? []).filter((e) => e && (e.kind === "bed" || !(e.start < firstLineEnd)));
  const r = keepOffSpeech(filtered, spoken, { whole: o.whole === true });
  // spacing
  const kept = [];
  for (const e of r.sounds.sort((a, b) => a.start - b.start)) {
    // A sound the script itself asks for (SND-...) is the writer's choice: it keeps its place.
    if (e.kind === "bed" || e.token === "AUTO-RISER" || !String(e.token).startsWith("AUTO-")) { kept.push(e); continue; }
    const last = kept.filter((k) => k.kind !== "bed" && k.token !== "AUTO-RISER" && String(k.token).startsWith("AUTO-")).slice(-1)[0];
    if (last && Math.abs(e.start - last.start) < minGap) continue;
    kept.push(e);
  }
  return { sounds: kept, moved: r.moved, dropped: r.dropped };
}

/**
 * The cues a film still lacks: one short sound on each designed moment that has no sound within 1.5 s.
 * First choice is the speech gap nearest the moment, never inside a word and never in the first spoken line.
 * When speech is continuous there is no such gap — the real film covered only 50 % of its moments against the
 * critic's 70 % floor — so the cue plays UNDER the line instead (`under: true`, levelled down in the mix).
 * A documentary marks its turns with a sound under a sentence; it does not leave the turn unmarked.
 * @param {SoundEvent[]} sounds @param {TimedWord[]} words @param {{ start: number, end: number, scene?: string, type?: string, moment?: any, kinetic?: any, counter?: any, chart?: any, map?: any, chapterTitle?: string }[]} video
 * @returns {SoundEvent[]}
 */
export function missingCues(sounds, words, video) {
  const spoken = (words ?? []).filter((w) => w && w.end > w.start).sort((a, b) => a.start - b.start);
  if (!spoken.length) return [];
  const firstLineEnd = sentencesOfWords(spoken)[0]?.end ?? spoken[0].end;
  /** @type {SoundEvent[]} */
  const added = [];
  const all = () => [...sounds, ...added].filter((e) => e.kind !== "bed");
  for (const v of video) {
    if (v.type === "black" || !(v.counter || v.kinetic || v.chart || v.map || v.chapterTitle || (v.moment && !v.moment.failed))) continue;
    const at = Number(v.moment?.at ?? v.start);
    if (all().some((e) => Math.abs(e.start - at) <= 1.5 || (e.start <= at + 0.2 && e.end >= at))) continue;
    // W12: only a title, a chapter, a map, a chart or a counter earns a whoosh/impact. A name, date or kinetic line is
    // marked by a soft click: the real Hyatt film (run 48729529211) had 108 effects, 100+ of them whooshes about 3.7 s
    // apart, which is noise, not a mix. The critic's cue coverage is still met (a click is a cue).
    const loud = v.moment?.kind === "title" || v.chapterTitle || v.map || v.chart || v.counter;
    const token = v.moment?.kind === "title" || v.chapterTitle ? "AUTO-IMPACT" : loud ? "AUTO-WHOOSH" : "AUTO-CLICK";
    const len = SOUND_SECONDS[token];
    let placed = false;
    for (let k = 0; k <= 28 && !placed; k += 1) {
      for (const sign of k === 0 ? [0] : [-1, 1]) {
        const start = Math.round((at + sign * k * 0.05 * 1) * 100) / 100 + 0;
        if (start < firstLineEnd || start < 0 || start > at + 1.4 || start < at - 1.4) continue;
        if (spoken.some((w) => w.start < start + len && w.end > start - 0.05)) continue;
        added.push({ token, kind: "hit", scene: v.scene ?? "", start, end: Math.round((start + len) * 1000) / 1000 });
        placed = true;
        break;
      }
    }
    // Continuous speech: no gap inside the 1.4 s the critic allows. The moment is still marked — the cue
    // sits on it, under the words, at the level the mix gives an "under" cue. Only the opening line is
    // kept clean (the story's own rule), and a moment still within reach of an existing cue is left alone.
    if (!placed && at >= firstLineEnd && !all().some((e) => e.start <= at + 0.2 && e.end >= at)) {
      added.push({ token, kind: "hit", scene: v.scene ?? "", start: Math.round(at * 1000) / 1000, end: Math.round((at + len) * 1000) / 1000, under: true });
    }
  }
  return added;
}

/**
 * The story's rules for sound, in one place: hits off the words, none in the first spoken line, one per 8 s
 * (placeEffects), and a quiet breath before the lines that turn the story (at most one per 20 s). Called when
 * the timeline is built, and again by the renderer once a recording's own word times replace the estimates.
 * @param {SoundEvent[]} sfx @param {TimedWord[]} words @param {{ start: number, end: number, chapterTitle?: string }[]} video @param {{ whole?: boolean }} [o]
 * @returns {{ clear: ReturnType<typeof keepOffSpeech>, breaths: { start: number, end: number }[], left: number }}
 */
export function settleSound(sfx, words, video, o = {}) {
  const clear = words.length ? placeEffects(sfx, words, { whole: o.whole }) : keepOffSpeech(sfx, words);
  // Every designed moment (title, kinetic line, counter, chart, map) gets its cue: the sound rules above may have moved or
  // left out the one the edit asked for, and the critic wants one within 1.5 s of each. The cue goes in the nearest gap
  // between words; where there is none (the first spoken line, a run of speech) it stays uncovered and the critic says so.
  // A cue with no gap near its moment plays under the line (under: true): the moment is marked, the voice
  // still wins the mix. Coverage is measured by the critic on the real edit, never assumed here.
  if (words.length) clear.sounds = [...clear.sounds, ...missingCues(clear.sounds, words, video)];
  if (words.length) clear.sounds = enforceEffectRules(clear.sounds, words);
  if (words.length) clear.sounds = fillSoundGaps(clear.sounds, words, video);
  // A riser built for a flash's boom is no use when the boom was left out: it would climb into nothing.
  clear.sounds = clear.sounds.filter((e) => /** @type {any} */ (e).into !== "flash" || clear.sounds.some((b) => b.token === "AUTO-BOOM" && Math.abs(b.start - e.end) < 1));
  const left = sfx.length - clear.sounds.length - clear.dropped.length;
  /** @type {{ start: number, end: number }[]} */
  const breaths = [];
  if (words.length) for (const w of storyMap(words, video).revealWindows) if (w.end - w.start >= HELD.min && (!breaths.length || w.start - breaths[breaths.length - 1].end >= HELD.every)) breaths.push({ start: w.start, end: Math.min(w.end, w.start + HELD.max) });
  // W2 (B11): a riser climbs into each held breath before a key number (the reveals that carry a digit or a number word).
  if (words.length) clear.sounds = [...clear.sounds, ...revealRisers(clear.sounds, words, video)];
  return { clear, breaths, left };
}

/** W2 (B11): the held breath before a reveal or a key number: 0.6-1.2 s of music out, at most one per 12 s (it was 0.4 s+ and one per 20 s). */
export const HELD = Object.freeze({ min: 0.6, max: 1.2, every: 12 });

/**
 * W2 (B11): a riser into each reveal that carries a number (the line the film turns on), so the held breath before it is
 * not just empty: the riser climbs and the music is out (render/mix.mjs curtains), then the number lands. Never in the first
 * spoken line, never closer than `apart` s to another riser, never on a spoken number itself (it ends where the line starts).
 * This is not a whoosh per cut (that is the retention branch's rule); it is one rise per key number. Pure.
 * @param {SoundEvent[]} sounds @param {TimedWord[]} words @param {{ start: number, end: number, scene?: string }[]} video @param {{ apart?: number }} [o]
 * @returns {SoundEvent[]}
 */
export function revealRisers(sounds, words, video, o = {}) {
  const apart = o.apart ?? 30, len = SOUND_SECONDS["AUTO-RISER"];
  const map = storyMap(words, video);
  const firstEnd = words.length ? Number((words.find((x) => /[.!?]["')\]]*$/.test(String(x.text))) ?? words[Math.min(words.length - 1, 11)]).end) : 0;
  /** @type {SoundEvent[]} */
  const added = [];
  const risers = () => [...sounds, ...added].filter((e) => e.token === "AUTO-RISER");
  for (const line of map.revealLines) {
    if (!hasNumber(line.text) || line.start - len < firstEnd) continue;
    const start = Math.round((line.start - len) * 1000) / 1000;
    if (risers().some((r) => Math.abs(Number(r.end) - line.start) < apart && Math.abs(Number(r.start) - start) < apart)) continue;
    const shot = [...video].reverse().find((v) => Number(v.start) <= start) ?? video[0];
    added.push({ token: "AUTO-RISER", kind: "hit", scene: shot?.scene ?? "", start, end: Math.round(line.start * 1000) / 1000 });
  }
  return added;
}

/** Which loud effect wins a clash: the bigger one stays. */
const EFFECT_RANK = /** @type {Record<string, number>} */ ({ "AUTO-BOOM": 5, "AUTO-IMPACT": 4, "AUTO-RUMBLE": 3, "AUTO-WHOOSH": 2 });

/**
 * W12: the last word on the film's loud effects, the same rules the sound score judges (sound-score.mjs sfxViolations):
 * no two hits closer than `gap` seconds (the bigger one stays), and none on a spoken number or date. Soft clicks, beds,
 * risers (they end on their moment) and sounds the script itself asked for (SND-...) are left alone. Measured on the real
 * Champlain film (run 49092343416): 10 hits broke the rules after every earlier stage had run, the effects part scored 0/10.
 * Pure: returns a new list, never mutates.
 * @param {SoundEvent[]} sounds @param {{ start: number, end: number, text: string }[]} words @param {number} [gap]
 * @returns {SoundEvent[]}
 */
export function enforceEffectRules(sounds, words, gap = 8) {
  const numbers = (words ?? []).filter((w) => /\d/.test(String(w.text)));
  const judged = (/** @type {SoundEvent} */ e) => e.kind !== "bed" && String(e.token).startsWith("AUTO-") && e.token !== "AUTO-RISER" && e.token !== "AUTO-CLICK";
  const onNumber = (/** @type {SoundEvent} */ e) => numbers.some((w) => e.start < w.end && e.end > w.start);
  const candidates = sounds.filter(judged).filter((e) => !onNumber(e)).sort((a, b) => (EFFECT_RANK[b.token] ?? 1) - (EFFECT_RANK[a.token] ?? 1) || a.start - b.start);
  /** @type {SoundEvent[]} */
  const keep = [];
  for (const e of candidates) if (!keep.some((k) => Math.abs(k.start - e.start) < gap)) keep.push(e);
  const kept = new Set(keep);
  return sounds.filter((e) => !judged(e) || kept.has(e));
}

/**
 * The last word on the whole film's effects, on the finished plan (22 Dec 2026). enforceEffectRules runs while the sound is laid,
 * but it leaves risers alone, and later passes (moments, number landing, gap filling, risers into reveals) put sounds back beside
 * each other: four real 23-minute films each broke the 8 s rule 30-38 times and scored 0 of 10 on effects. Here:
 *  - the collapse gets its boom, and it wins over everything near it;
 *  - a riser and the hit it climbs into are one gesture (sound-score.mjs landsRiser); gestures sit `gap` seconds apart, the bigger
 *    one stays (collapse, chapter riser, boom, impact, rumble, whoosh, a riser into nothing);
 *  - the film's title, when it comes in the first 40 s, keeps a hit of its own (film-motion.mjs coldOpen), second only to the collapse;
 *  - nothing starts on a spoken number: a sound waits for the number to be said when that is close, else it is left out;
 *  - a place sound no word asks for is left out; a cue the script wrote by name (SND-) is never touched;
 *  - a designed moment that loses its loud hit keeps a soft click, so the moment is still marked;
 *  - a stretch left empty gets its whoosh back (fillSoundGaps), under the same rules.
 * Beds stay. Pure and idempotent: returns a new list.
 * @param {SoundEvent[]} sounds @param {TimedWord[]} words @param {any[]} video @param {{ gap?: number, collapseAt?: number | null, duration?: number }} [o]
 * @returns {SoundEvent[]}
 */
export function settleEffects(sounds, words, video, o = {}) {
  const gap = o.gap ?? 8;
  const collapse = Number.isFinite(o.collapseAt) ? Number(o.collapseAt) : null;
  const numbers = (words ?? []).filter((w) => /\d/.test(String(w.text)));
  const onNumber = (/** @type {number} */ a, /** @type {number} */ b) => numbers.find((w) => a < w.end && b > w.start);
  const chapters = (video ?? []).filter((v) => v.chapterTitle).map((v) => Number(v.start));
  const isClick = (/** @type {SoundEvent} */ e) => e.token === "AUTO-CLICK";
  const beds = sounds.filter((e) => e.kind === "bed");
  // A cue the script wrote by name (SND-...) is the author's decision: it stays where it was written, and the edit's own sounds give way to it.
  const written = (/** @type {SoundEvent} */ e) => !String(e.token).startsWith("AUTO-");
  const authored = sounds.filter((e) => e.kind !== "bed" && written(e)).map((e) => ({ ...e }));
  const asked = new Set(effectsSayWords(sounds, /** @type {any} */ (words ?? [])).map((x) => `${x.token}@${x.at}`));
  let hits = sounds.filter((e) => e.kind !== "bed" && !written(e) && !asked.has(`${e.token}@${Number(e.start)}`)).map((e) => ({ ...e }));
  if (collapse !== null && !hits.some((e) => (e.token === "AUTO-BOOM" || e.token === "AUTO-IMPACT") && Math.abs(Number(e.start) - collapse) <= 0.25)) {
    const shot = (video ?? []).find((v) => collapse >= Number(v.start) && collapse < Number(v.end));
    hits.push(/** @type {any} */ ({ token: "AUTO-BOOM", kind: "hit", scene: shot?.scene ?? "", start: collapse, end: round3(collapse + SOUND_SECONDS["AUTO-BOOM"]) }));
  }
  // The title card of the opening: the moment, a sound hit, then the title. A whoosh a few seconds before it used to take its place.
  const titleShot = (video ?? []).find((v) => v.shotType === "title" && Number(v.start) <= 40);
  const title = titleShot && Number(titleShot.start) > 0.5 ? Number(titleShot.start) : null;
  const onTitle = (/** @type {any} */ e) => title !== null && e.token !== "AUTO-RISER" && Number(e.start) >= title - 0.3 && Number(e.start) <= title + 0.5;
  if (title !== null && !hits.some((e) => onTitle(e) && !isClick(e))) {
    // On the title when no number is being said, else a softer sound, or a click, that fits before the number.
    const token = ["AUTO-IMPACT", "AUTO-WHOOSH", "AUTO-CLICK"].find((k) => !onNumber(title, title + SOUND_SECONDS[k]));
    if (token) hits = [...hits.filter((e) => !(onTitle(e) && isClick(e))), /** @type {any} */ ({ token, kind: "hit", scene: titleShot?.scene ?? "", start: title, end: round3(title + SOUND_SECONDS[token]) })];
  }
  // Off the spoken numbers first: a sound waits until the number is said. It rings on, so only the wait is limited.
  /** @type {any[]} */
  const clear = [];
  for (const e of hits) {
    const length = Number(e.end) - Number(e.start);
    const rides = onNumber(Number(e.start), Number(e.end));
    if (!rides) { clear.push(e); continue; }
    if (e.token === "AUTO-RISER") continue; // a build has to end on its moment: it cannot wait
    let at = Number(e.start);
    for (let k = 0; k < 4; k += 1) { const w = onNumber(at, at + length); if (!w) break; at = round3(Number(w.end) + 0.02); }
    const wait = isClick(e) ? 0.35 : 1.2;
    if (at - Number(e.start) <= wait && !onNumber(at, at + length)) clear.push({ ...e, start: at, end: round3(at + length) });
  }
  const loud = clear.filter((e) => !isClick(e)).sort((a, b) => a.start - b.start);
  /** @type {{ members: any[], rank: number, at: number }[]} */
  const gestures = [];
  const taken = new Set();
  const rankOf = (/** @type {any} */ e) => collapse !== null && Math.abs(Number(e.start) - collapse) <= 0.25 && e.token !== "AUTO-RISER" ? 100
    : e.token === "AUTO-RISER" ? (chapters.some((c) => Math.abs(Number(e.end) - c) <= 1.5) ? 6 : 1)
      : onTitle(e) ? 50 : EFFECT_RANK[e.token] ?? 1;
  for (const r of loud.filter((e) => e.token === "AUTO-RISER")) {
    const hit = loud.filter((e) => !taken.has(e) && landsRiser(r, e)).sort((a, b) => rankOf(b) - rankOf(a))[0];
    const members = hit ? [r, hit] : [r];
    for (const m of members) taken.add(m);
    gestures.push({ members, rank: Math.max(...members.map(rankOf)) + (hit ? 0.5 : 0), at: Number(r.start) });
  }
  for (const e of loud) if (!taken.has(e)) gestures.push({ members: [e], rank: rankOf(e), at: Number(e.start) });
  const near = (/** @type {any[]} */ a, /** @type {any[]} */ b) => a.some((x) => b.some((y) => Math.abs(Number(x.start) - Number(y.start)) < gap));
  /** @type {any[]} */
  let kept = [...authored];
  for (const g of gestures.sort((a, b) => b.rank - a.rank || a.at - b.at)) {
    if (!near(g.members, kept)) { kept.push(...g.members); continue; }
    // A pair that does not fit whole may still fit as its hit alone.
    if (g.members.length === 2 && !near([g.members[1]], kept)) kept.push(g.members[1]);
  }
  const clicks = clear.filter(isClick);
  const len = SOUND_SECONDS["AUTO-CLICK"];
  for (const e of loud) {
    if (kept.includes(e) || e.token === "AUTO-RISER") continue;
    const at = Number(e.start);
    if (onNumber(at, at + len) || [...kept, ...clicks].some((k) => Math.abs(Number(k.start) - at) < 2.5)) continue;
    clicks.push({ ...e, token: "AUTO-CLICK", end: round3(at + len) });
  }
  const before = new Set([...kept, ...clicks]);
  const filled = words?.length ? fillSoundGaps([...before], words, video, { gap, soft: 12, ...(o.duration ? { duration: o.duration } : {}) }) : [...before];
  for (const e of filled) if (!before.has(e)) (isClick(e) ? clicks : near([e], kept) ? [] : kept).push(e);
  // Graphics can be placed after the first sound pass. Mark their reveal in a
  // breath only, after all loud effects and the archive shutters have settled.
  // Keep the opening, pre-collapse silence and authored-only mixes intact.
  if (words?.length && video?.length && sounds.some((e) => e.kind !== "bed" && !written(e))) {
    const lines = sentencesOfWords(words);
    const firstEnd = lines[0].end, lastEnd = lines[lines.length - 1].end;
    const duration = o.duration ?? Number(video[video.length - 1].end);
    for (const v of video) {
      if (v.type === "black" || v.moment?.failed || !(v.map || v.chart || v.counter || v.kinetic || v.moment)) continue;
      const at = Number(v.moment?.at ?? v.start);
      if (!Number.isFinite(at) || at < 40 || at >= duration - 1) continue;
      // A short lead into the cut is preferable to clicking over a word.
      for (const offset of [0, -0.05, 0.05, -0.1, 0.1, -0.15, 0.15, -0.2, 0.2, -0.25, -0.3, -0.35]) {
        const start = round3(at + offset);
        const end = round3(start + len);
        if (start < Math.max(40, firstEnd) || end > lastEnd || end > v.end || (collapse !== null && start < collapse && end > collapse - 3)) continue;
        if (kept.some((e) => Math.abs(e.start - start) < 2.5 || (e.start < end + 0.15 && e.end > start - 0.15))) continue;
        if (clicks.some((e) => Math.abs(e.start - start) < 5)) continue;
        if (words.some((w) => w.start < end + 0.04 && w.end > start - 0.04)) continue;
        clicks.push({ token: "AUTO-CLICK", kind: "hit", scene: v.scene ?? "", start, end });
        break;
      }
    }
  }
  return [...beds, ...kept, ...clicks].sort((a, b) => a.start - b.start);
}

/**
 * The sound floor (retention): winners land a sound about every 9 s (WATCH_MEASURED: 6.5 hits a minute; the house rule
 * is 3-10), but after the rules above a film can go 20-30 s with nothing but the voice. Each stretch longer than
 * `every` * 1.6 gets a whoosh into the cut nearest its middle, so the ear hears the picture change, never closer than
 * `gap` s to another loud hit, never on a spoken number, never in the first spoken line, and under the voice
 * (under: true) when it lands on a word. Pure: returns a new list.
 * @param {SoundEvent[]} sounds @param {TimedWord[]} words @param {{ start: number, end: number, scene?: string, still?: boolean }[]} video
 * @param {{ every?: number, gap?: number, duration?: number, soft?: number }} [o]
 * @returns {SoundEvent[]}
 */
export function fillSoundGaps(sounds, words, video, o = {}) {
  const every = o.every ?? 9, gap = o.gap ?? 8, lead = 0.25, len = 0.55;
  const ws = (words ?? []).filter((w) => Number.isFinite(Number(w.start)));
  if (!ws.length || !(video ?? []).length) return [...sounds];
  const duration = o.duration ?? Math.max(...video.map((v) => Number(v.end) || 0));
  const firstEnd = Number((ws.find((w) => /[.!?]["')\]]*$/.test(String(w.text))) ?? ws[Math.min(ws.length - 1, 11)]).end);
  const numbers = ws.filter((w) => /\d/.test(String(w.text)));
  const loud = (/** @type {SoundEvent} */ e) => e.kind !== "bed" && String(e.token).startsWith("AUTO-") && e.token !== "AUTO-RISER" && e.token !== "AUTO-CLICK";
  const out = [...sounds];
  const cuts = video.map((v) => ({ at: Number(v.start), scene: v.scene ?? "" })).filter((c) => c.at - lead > firstEnd && c.at < duration - 1);
  for (let pass = 0; pass < 40; pass += 1) {
    // The loud floor counts hits only: a soft click (the soft floor below, or one an earlier pass left) is no hit.
    const marks = [firstEnd, ...out.filter((e) => e.kind !== "bed" && e.token !== "AUTO-CLICK").map((e) => Number(e.start)).filter((t) => t > firstEnd).sort((a, b) => a - b), duration];
    let added = false;
    for (let i = 1; i < marks.length && !added; i += 1) {
      const a = marks[i - 1], b = marks[i];
      if (b - a <= every * 1.6) continue;
      const mid = (a + b) / 2;
      const ok = cuts.map((c) => ({ ...c, start: c.at - lead })).filter((c) => c.start > a + 2 && c.start < b - 2
        && !out.some((e) => loud(e) && Math.abs(Number(e.start) - c.start) < gap)
        // A cut that already has a sound of its own (a click, a cue) keeps it alone.
        && !out.some((e) => e.kind !== "bed" && Math.abs(Number(e.start) - c.start) < 1.5)
        && !numbers.some((w) => c.start < Number(w.end) && c.start + len > Number(w.start)))
        .sort((x, y) => Math.abs(x.start - mid) - Math.abs(y.start - mid));
      const c = ok[0];
      if (!c) continue;
      const onWord = ws.some((w) => c.start < Number(w.end) && c.start + len > Number(w.start));
      out.push({ token: "AUTO-WHOOSH", kind: "hit", scene: c.scene, start: Math.round(c.start * 1000) / 1000, end: Math.round((c.start + len) * 1000) / 1000, ...(onWord ? { under: true } : {}) });
      added = true;
    }
    if (!added) break;
  }
  // The soft floor: a stretch still longer than `soft` s with no sound at all gets a shutter click on the cut onto an
  // archive still nearest its middle, in the breath at the cut (the click archive documentaries put on a photograph; soft, outside the
  // loud-hit rules), never on a spoken number. The winners have a sound in 54 % of 5-second windows.
  const soft = o.soft ?? 7, clickLen = SOUND_SECONDS["AUTO-CLICK"];
  // The click sits in the breath at the cut (just after it, or just before it), never over a word, so the voice stays clear.
  const clear = (/** @type {number} */ t) => !ws.some((w) => t < Number(w.end) && t + clickLen > Number(w.start));
  const stills = video.filter((v, i) => v.still && i > 0).map((v) => {
    const cut = Number(v.start);
    const at = [cut + 0.02, cut - clickLen - 0.02, cut - 0.35, cut + 0.12].find(clear);
    return { at: at ?? NaN, scene: v.scene ?? "" };
  }).filter((c) => Number.isFinite(c.at) && c.at > firstEnd && c.at < duration - 1);
  for (let pass = 0; pass < 80; pass += 1) {
    const marks = [firstEnd, ...out.filter((e) => e.kind !== "bed").map((e) => Number(e.start)).filter((t) => t > firstEnd).sort((a, b) => a - b), duration];
    let added = false;
    for (let i = 1; i < marks.length && !added; i += 1) {
      const a = marks[i - 1], b = marks[i];
      if (b - a <= soft) continue;
      const mid = (a + b) / 2;
      const c = stills.filter((x) => x.at > a + 2.5 && x.at < b - 2.5 && !numbers.some((w) => x.at < Number(w.end) && x.at + clickLen > Number(w.start)))
        .sort((x, y) => Math.abs(x.at - mid) - Math.abs(y.at - mid))[0];
      if (!c) continue;
      out.push({ token: "AUTO-CLICK", kind: "hit", scene: c.scene, start: Math.round(c.at * 1000) / 1000, end: Math.round((c.at + clickLen) * 1000) / 1000 });
      added = true;
    }
    if (!added) break;
  }
  return out.sort((x, y) => x.start - y.start);
}

/**
 * A timeline whose captions now carry a recording's real word times: settle its sound against them.
 * @param {Timeline} t
 */
export function resettleSound(t) {
  const s = settleSound(t.sfx, spokenWords(t.captions), t.video, { whole: true });
  t.sfx = s.clear.sounds;
  if (s.breaths.length) t.breaths = s.breaths; else delete t.breaths;
  if (s.clear.moved.length) t.notes.push(`sound: ${s.clear.moved.length} hit(s) moved off a spoken word (real word times).`);
  if (s.left > 0 || s.clear.dropped.length) t.notes.push(`sound: ${s.left + s.clear.dropped.length} hit(s) left out against the recording's own words.`);
  return t;
}

export * from "./story-map.mjs";

/** How many spare pictures a shot carries for the renderer. */
export const SPARES_PER_SHOT = 3;

/**
 * Where a spare clip starts. A long archive film is several parts, each chosen by its own frame (engine/src/film-media.mjs
 * filmParts): the spare keeps that part's second. It used to start at 0, so every shot that fell back to the 1976 Teton film
 * opened on its dedication page (run 51244825434: SC0086-3, SC0090-2 and more). A long film with no known part starts past its titles.
 * @param {any} p @param {number} seconds the shot's length @returns {number}
 */
export function spareIn(p, seconds) {
  const length = Number(p?.durationSeconds) || 0;
  const at = Number(p?.window?.sourceIn);
  if (p?.window && Number.isFinite(at) && at >= 0 && (!length || at + seconds <= length + 0.05)) return Math.round(at * 100) / 100;
  if (length >= FILM_PARTS_MIN_SECONDS) return Math.round(Math.min(Math.max(20, length * 0.04), Math.max(0, length - seconds)) * 100) / 100;
  return 0;
}

/**
 * Give every picture shot `spares`: the shot's own ranked candidates it does not use (stills always; a moving clip
 * only when it is long enough not to loop), least-used first. Never the shot's own picture again. When the picture
 * step measured how well each candidate fits this line, a spare must reach the line floor and carries its score
 * (scores are per line: the same file fits one line and not another).
 * @param {any[]} video @param {{ candidates?: any }[]} chapters @param {number} fps
 * @param {(pick: any) => boolean} [refuse]
 */
export function attachSpares(video, chapters, fps, refuse = () => false) {
  /** @type {Map<string, import("./footage-variety.mjs").Pick[]>} */
  const byShot = new Map();
  for (const c of chapters ?? []) for (const [id, picks] of poolFromCandidates(c?.candidates, refuse).byShot) byShot.set(id, picks);
  if (!byShot.size) return;
  /** @type {Map<string, number>} shot id and picture address to its measured fit */
  const fit = new Map();
  for (const c of chapters ?? []) for (const s of c?.candidates?.shots ?? []) for (const r of s?.ranked ?? []) {
    if (r?.pick?.mediaUrl && typeof r.relevance === "number" && Number.isFinite(r.relevance)) fit.set(`${s.id}|${r.pick.mediaUrl}`, r.relevance);
  }
  /** @type {Map<string, number>} */
  const used = new Map();
  for (const v of video) if (v?.url) used.set(String(v.url), (used.get(String(v.url)) ?? 0) + 1);
  // A spare promised to one shot is less free for the next: shots of one subject share their best candidates, and when
  // each got the same first spare one photograph stood in for 23 refused clips of one film (721).
  /** @type {Map<string, number>} */
  const promised = new Map();
  const load = (/** @type {any} */ p) => (used.get(p.mediaUrl) ?? 0) + (promised.get(p.mediaUrl) ?? 0);
  const still = (/** @type {any} */ p) => p?.kind === "image" || (!p?.kind && /\.(jpe?g|png|webp|gif|tiff?|bmp)(\?|$)/i.test(String(p?.mediaUrl ?? "")));
  for (const v of video) {
    if (v?.type !== "clip" || !v.url || !/^https?:/i.test(String(v.url))) continue;
    const shotId = byShot.has(String(v.id).replace(/\.\d+$/, "")) ? String(v.id).replace(/\.\d+$/, "") : String(v.id);
    const own = byShot.get(shotId) ?? [];
    const scoreOf = (/** @type {any} */ p) => fit.get(`${shotId}|${p.mediaUrl}`);
    const seconds = Number(v.frames) / fps;
    const spares = own
      .filter((p) => p.mediaUrl !== v.url && (still(p) || !(Number(p.durationSeconds) > 0) || Number(p.durationSeconds) + 0.5 >= seconds))
      // A film whose picture step measured nothing keeps its spares as before.
      .filter((p) => !fit.size || (scoreOf(p) ?? -1) >= RELEVANCE_FLOOR)
      .sort((a, b) => load(a) - load(b))
      .slice(0, SPARES_PER_SHOT)
      .map((p) => ({ url: p.mediaUrl, ...(/** @type {any} */ (p).elsewhere ? { elsewhere: /** @type {any} */ (p).elsewhere } : {}), ...(scoreOf(p) === undefined ? {} : { relevance: scoreOf(p) }), title: String(/** @type {any} */ (p).title ?? "").slice(0, 160), ...(creditText(p) ? { credit: creditText(p) } : {}), ...(still(p) ? {} : { sourceIn: spareIn(p, seconds) }), still: still(p), sourcePageUrl: p.sourcePageUrl ?? null, ...(creditRecord(p)?.creator ? { creator: creditRecord(p)?.creator } : {}), licence: licenceText(p.licence) }));
    if (spares.length) v.spares = spares;
    spares.forEach((s, k) => promised.set(s.url, (promised.get(s.url) ?? 0) + 1 / (k + 1) ** 2));
  }
}
