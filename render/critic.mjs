#!/usr/bin/env node
/**
 * The critic (M6): a film passes only when it is good, not when it is done.
 *
 * It measures what the owner's 3-minute film failed on, and what a
 * 40-million-view documentary cannot fail on, from the timeline and the
 * render's own report — shot rhythm, moving picture, designed moments, the
 * first 30 seconds, sound cues on the moments, relevance, repeats, stereo
 * picture of the sound and loud dynamic range — and returns `block` with a
 * plain English and Bengali reason for every miss.
 *
 *   node render/critic.mjs --report out/<id>.report.json [--film out/<id>.mp4] [--timeline timeline.json]
 *
 * The release gate reads the same verdict (`report.critic`), so a film that
 * fails here does not get published.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { msg } from "../engine/src/messages.mjs";
import { isCommentCard } from "./comment-cards.mjs";
import { MIN_FILLED } from "./picture-taste.mjs";
import { filmLaws } from "./film-laws.mjs";
import { onScreen } from "./film-agents.mjs";
import { placeholderTokens } from "../engine/src/claim-values.mjs";
import { REPEAT_RULE, footageReturns, sameLookRuns, continuousSource } from "../engine/src/footage-variety.mjs";
import { lookForShot } from "./look.mjs";
import { METRICS, craftReport } from "../engine/src/craft-memory.mjs";
import { practiceCheck, practiceMeasures } from "../engine/src/reference-bar.mjs";
import { designedEventNear, transitionBetween } from "./designed-events.mjs";
import { footageKey } from "../engine/src/footage-key.mjs";
import { biggestStep } from "./clip-probe.mjs";
import { OPENING, openingRulesOfSentences } from "../engine/src/opening-hook.mjs";
import { voiceCoach } from "../engine/src/voice-coach.mjs";
import { HOUSE_HOLD } from "../engine/src/holding.mjs";

/**
 * The house standard. Numbers, not taste: each one is a failure the owner's
 * own 3-minute film showed, or a floor a documentary needs to feel edited.
 */
export const STANDARD = Object.freeze({
  /**
   * An eyes' refusal with less than this share of "yes" stops the release. 0.2 (own-eyes.mjs OWN_DOUBT) was too high: on Old River
   * run 51360071052 two right pictures of the Bonnet Carré spillway were refused at 13 % and 19 %.
   */
  wrongSure: 0.1,
  /** A film under two minutes is a test, not a documentary. */
  minSeconds: 120,
  /** Average shot length: below 2 s is a stock montage, above 12 s is a slideshow. */
  avgShot: [2, 12],
  /** No shot may sit longer than this (a card or a black is measured apart). */
  maxShot: 20,
  /** At most this share of the film may be shots under 1.5 s (a burst of cuts). */
  shortShare: 0.3,
  /** At least this share of the film must be moving picture (footage or a designed move). */
  movingShare: 0.55,
  /** Designed moments (counter, kinetic line, chart, map, chapter title) per minute. */
  designedPerMinute: 1.2,
  /** The first shot may not be longer than this: the hook must turn early. */
  firstShotMax: 8,
  /** Cuts in the first 30 seconds. */
  first30Cuts: 3,
  /** Share of designed picture moments that must have a sound cue within 1.5 s. */
  cueCoverage: 0.7,
  /** Picture height, in pixels. */
  minHeight: 720,
  /** How far the music must drop under speech (dB). */
  duckingMinDb: 12,
  /** Integrated loudness window (LUFS) and true peak ceiling (dBTP). */
  lufs: [-15, -13],
  truePeak: -1,
  /** The loudness range must be more than a flat wall: the owner's film measured 1.9 LU. */
  lraMin: 3.5,
  /** Below this the film is a flat wall, not a mix: it is stopped, not merely noted. */
  lraBlock: 2,
  /** At least this share of a film's shots should be scored relevant when scores exist. */
  relevanceShare: 0.8,
  relevanceMin: 0.25,
  /** The same footage used more than this many times is a repeat. */
  repeatLimit: REPEAT_RULE.limit,
  /**
   * A shot whose median blur score (ffmpeg's `blurdetect`, higher = blurrier) is above this is a
   * blurred copy, not a soft-focus choice: a sharp test picture measures 4-5, a 10 px box blur 33.
   */
  blurMax: 20,
  /** Above this share of blurred shots the picture is out of focus as a whole, not once. */
  blurShare: 0.15,
  /** A jump of this much average luma between two samples inside one shot is a flicker. */
  flickerJump: 28,
  /** A shot whose darker sample is under this average luma (0-255) is a night shot: a beam or lamp swings its light (W3). */
  nightLuma: 60,
  /** A whole minute with no cut at all is a held picture, not an edit (warn; two in a film is a pattern). */
  deadMinuteCuts: 1,
  /** More cuts than this inside one minute is a montage burst; past the hard limit it is blocked. */
  freneticCuts: 16,
  freneticBlock: 24,
  /** The same shot type this many times in a row is one look, not a varied film. */
  shotTypeRun: 5,
  shotTypeRunBlock: 9,
  /** A spoken film with a stretch this long holding no narration is dead air (warn). */
  quietSeconds: 45,
  /** The hook, scored 0-10 from the timeline's own picture and words (below warn/block, it is sent back). */
  hookWarn: 7,
  hookBlock: 4,
  /** The score must play under at least this share of the film. */
  scoreCoverShare: 0.6,
  /**
   * A still's own soft background (a photograph framed over a blurred copy of itself, a card's backdrop) is
   * design, not a blurred copy: it is measured against this higher score and never counted in the blur share.
   */
  blurMaxDesigned: 32,
  /** A non-designed shot this dark (median luma, 0-255) is unusable picture, not a night scene. */
  darkLuma: 12,
  /** Share of the narrated scenes that must actually carry a voice in the film. */
  narrationCoverage: 0.98,
  /** Captions must cover this share of the narrated time, and never leave a hole longer than the gap. */
  subtitleCoverage: 0.95,
  subtitleGap: 3,
  /** The same footage must not return inside this window (seconds); more repeats than the limit is a loop. */
  repeatWindow: REPEAT_RULE.windowSeconds,
  repeatWindowMax: REPEAT_RULE.windowMax,
  /** Share of the transitions an edit plan asked for that the film may lose before it blocks. */
  transitionMiss: 0.15,
});

/**
 * The one switch for acting on the eyes' refusals: change the picture (render/last-look.mjs), stop the release, re-pick.
 * Off (mark and warn only): on two topics the changes were not clearly better (3 of 9, 1 of 2) and 2 of 6 "sure" refusals were
 * right pictures (docs/missions/pictures10/tools/eye-verdicts.json). Turn on only with a judge that agrees with the eye.
 * @param {Record<string, string | undefined>} [env]
 */
export const lastLookActs = (env = process.env) => env.ZUPONA_LAST_LOOK_ACTS === "on";

/** A refusal sure enough to stop the release; one with no number is not. @param {any} v */
export function surelyWrong(v) {
  return v?.eyes?.fits === false && typeof v.eyes.sure === "number" && v.eyes.sure < STANDARD.wrongSure;
}

/** A shot that needs a picture to draw (a card draws itself). */
const PICTURED = new Set(["clip", "live-video", "archival-video", "photo-designed", "photo-2.5D"]);

/** A shot whose softness is design (a still, a card), not a blurred copy of footage. @param {any} v */
export function designedStill(v) {
  return Boolean(v.still || v.chart || v.map || v.counter || v.kinetic || v.chapterTitle || String(v.type) === "card");
}

/** Moving picture types: real footage, or a still with a designed move. */
const MOVING = new Set(["clip", "live-video", "archival-video", "photo-designed", "photo-2.5D"]);

/** @typedef {{ code: string, severity: "block" | "warn" | "note", en: string, bn: string, value?: any }} Finding */

/** @param {Finding[]} findings */
export function verdictOf(findings) {
  return findings.some((f) => f.severity === "block") ? "block" : "pass";
}

/** @param {number} n @param {number} [digits] */
const round = (n, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;

/**
 * The moments the edit designed on purpose: numbers that count, kinetic lines,
 * charts, maps and chapter titles.
 * @param {any[]} video
 */
export function designedMoments(video) {
  return video.filter((v) => v.type !== "black" && (v.counter || v.kinetic || v.chart || v.map || v.chapterTitle || (v.moment && !v.moment.failed)));
}

/**
 * When a designed moment begins: a graphic laid over a picture (video[].moment, engine/src/voice-moments.mjs)
 * begins at its own time, not at the cut of the shot it sits on.
 * @param {any} v
 */
export function designedAt(v) {
  return Number(v?.moment?.at ?? v?.start);
}

/**
 * Cuts per whole minute, from the picture's own cut times: a minute with none
 * is a held picture, a minute with thirty is a burst. The last minute is
 * partial and is reported as such, so a film is not failed on its tail.
 * @param {any[]} video
 * @returns {{ minute: number, cuts: number, full: boolean }[]}
 */
export function cutsPerMinute(video) {
  const shots = (video ?? []).filter((v) => v.type !== "black" && Number.isFinite(Number(v.start)));
  if (!shots.length) return [];
  const end = Math.max(...shots.map((v) => Number(v.end)));
  const minutes = Math.max(1, Math.ceil(end / 60));
  const out = Array.from({ length: minutes }, (_, i) => ({ minute: i, cuts: 0, full: (i + 1) * 60 <= end + 0.001 }));
  for (const at of shots.map((v) => Number(v.start)).sort((a, b) => a - b).slice(1)) {
    out[Math.min(minutes - 1, Math.floor(at / 60))].cuts += 1;
  }
  return out;
}

/**
 * Technical hook screen from the rendered timeline. Distinct source/caption
 * boundaries, title, designed moment and actual timed opening promise are
 * evidence to review, never a viewer-quality or viral score. Old River 705
 * reported 10/10 with its title at 21.2s and explicit question at 84.1s.
 * @param {any} timeline
 */
export function hookReport(timeline) {
  const video = (timeline?.video ?? []).filter((/** @type {any} */ v) => v.type !== "black");
  const hook = video.filter((/** @type {any} */ v) => Number(v.start) < 30);
  const beats = hook.length;
  // A list of shots is not a list of changes. The first image is not a cut;
  // repeating the same source or identical data is not another observed idea.
  const key=(/** @type {any} */ v)=>{
    if(v.graphic?.template)return "graphic:"+JSON.stringify([v.graphic.template,v.graphic.data??null]);
    if(v.type==="card"||v.type==="title")return "card:"+JSON.stringify([v.text??"",v.title??"",v.map??null,v.counter??false,v.backdrop??null]);
    return v.url?footageKey(v):null;
  };
  let distinctCuts=0, unknownCuts=0;
  for(let i=1;i<hook.length;i++){
    const a=key(hook[i-1]),b=key(hook[i]);
    if(!a||!b){unknownCuts++;continue;}
    if(a!==b&&!continuousSource(hook[i-1],hook[i],timeline?.fps??30))distinctCuts++;
  }
  // The plan's cinematic title sting can be later than the 15s promise.
  // A real title phrase already visible on a card/graphic can anchor it earlier;
  // arbitrary place-name lower thirds and stock-search briefs do not count.
  const titleText=(/** @type {any} */ v)=>String(v?.moment?.kind==="title"?v.moment.text??v.moment.title??v.text??v.title??"":v?.text||v?.title||"").trim();
  const titled = video.find((/** @type {any} */ v) => v.shotType==="title"||v.type==="title"||(v.moment?.kind==="title"&&!v.moment.failed));
  const titleAt = titled ? round(designedAt(titled.moment?.kind === "title" ? titled : { start: titled.start }), 1) : null;
  const normal=(/** @type {any} */ v)=>String(v??"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const titlePhrase=normal(titleText(titled));
  const anchor=titlePhrase?video.find((/** @type {any} */ v)=>{
    if(v.start>=HOUSE_HOLD.promiseBy)return false;
    // The opening plate (cold-open.mjs openingStamp) is drawn on the picture too: "DEEPWATER HORIZON · APRIL 20, 2010" at 0 s.
    const shown=[v.title,v.dateStamp,...(v.type==="card"||v.shotType==="title"?[v.text]:[]),...(v.graphic?.template?[v.graphic.data?.title]:[])].map(normal).filter(Boolean);
    return shown.some(text=>(` ${text} `).includes(` ${titlePhrase} `));
  }):null;
  const topicAnchorAt=anchor?round(anchor.start,1):null;
  const designed = designedMoments(video).filter((/** @type {any} */ v) => designedAt(v) < 60).length;
  const first = (timeline?.narration ?? []).find((/** @type {any} */ n) => String(n.text ?? "").replace(/\[[^\]]*\]/g, "").trim());
  const sentence = first ? String(first.text).replace(/\[[^\]]*\]/g, "").trim().split(/(?<=[.!?])\s+/)[0] : "";
  const firstSentenceWords = sentence ? sentence.split(/\s+/).filter(Boolean).length : 0;
  const words=(timeline?.captions??[]).flatMap((/** @type {any} */ c)=>Array.isArray(c.words)?c.words:[]);
  const timedWordsUsable=words.length>0 && words.every((/** @type {any} */ w,/** @type {number} */ i)=>w && typeof w.text==="string" && Number.isFinite(w.start) && Number.isFinite(w.end) && w.start>=0 && w.end>=w.start && (!i||w.start>=words[i-1].start));
  const coach=timedWordsUsable?voiceCoach({words}):null;
  const opening=coach?.openingArc.opening??null;
  const earlyPromise=Boolean(opening&&opening.end<=HOUSE_HOLD.promiseBy);
  const timingStatus=earlyPromise?"early-explicit-or-promise":opening?"late-explicit-or-promise":"unverified";
  const checkedPhase=Array.isArray(timeline?.hookPhaseUnverified);
  const oldPhaseNote=(timeline?.notes??[]).map((/** @type {any} */ x)=>String(x)).find((/** @type {string} */ x)=>/^cold open: \d+ known opening source phase/.test(x));
  const sourcePhaseUnverified=checkedPhase?timeline.hookPhaseUnverified.length:Number(/^cold open: (\d+)/.exec(oldPhaseNote??"")?.[1]??0);
  const sourcePhaseStatus=sourcePhaseUnverified>0?"unresolved":checkedPhase?"checked":"not-checked";
  let score = 0;
  score += Math.min(4, (distinctCuts / 6) * 4);
  score += (topicAnchorAt!==null||titlePhrase && titleAt !== null && titleAt <= HOUSE_HOLD.promiseBy) ? 2 : 0;
  score += Math.min(1, designed);
  score += earlyPromise ? 1 : 0;
  score += firstSentenceWords > 0 && firstSentenceWords <= 15 ? 1 : 0;
  let longestOpeningHold=0,holdStart=Number(hook[0]?.start??0);
  for(let i=0;i<hook.length;i++){if(i===0||!continuousSource(hook[i-1],hook[i],timeline?.fps??30))holdStart=Number(hook[i].start);longestOpeningHold=Math.max(longestOpeningHold,Number(hook[i].end)-holdStart);}
  score += hook.length > 0 && longestOpeningHold<=8.5 ? 1 : 0;
  // A source that is known to show the wrong event/phase cannot earn a
  // strong technical opening screen from pacing and titles alone.
  if(sourcePhaseUnverified>0)score=Math.min(score,5);
  return { score: round(score, 1), beats, distinctCuts, unknownCuts, titleAt, topicAnchorAt, designedFirstMinute: designed, firstSentenceWords, longestOpeningHold:round(longestOpeningHold,1), sourcePhaseUnverified, sourcePhaseStatus,
    timingStatus, timedWordsUsable, opening, firstExplicitQuestionAt:coach?.measured.firstExplicitQuestionAt??null,
    firstExplicitQuestionCompleteAt:coach?.measured.firstExplicitQuestionCompleteAt??null,
    audienceQuality:null, audienceEvidence:"not-reviewed" };
}

/**
 * The spoken sentences of a finished film with their real times: from the captions when the film has them (the
 * recording's own word times), else split inside each narration scene by its length. Used for the opening rules.
 * @param {any} timeline @returns {{ at: number, end: number, text: string }[]}
 */
export function spokenSentences(timeline) {
  const clean = (/** @type {any} */ v) => String(v ?? "").replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
  const captions = (timeline?.captions ?? [])
    .map((/** @type {any} */ c) => {
      const words = Array.isArray(c.words) && c.words.length ? c.words : null;
      return { start: Number(c.start), end: words ? Number(words[words.length - 1].end) : Number(c.end), text: clean(c.text) };
    })
    .filter((/** @type {any} */ c) => c.text && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end >= c.start)
    .sort((/** @type {any} */ a, /** @type {any} */ b) => a.start - b.start);
  /** @type {{ at: number, end: number, text: string }[]} */
  const sentences = [];
  // A caption line can end in the middle of a sentence, or hold two short ones: join captions until a sentence
  // ends, then split that block at its own sentence ends by its length.
  const split = (/** @type {{ at: number, end: number, text: string }} */ s) => {
    const parts = s.text.split(/(?<=[.!?]["”')]?)\s+/).filter(Boolean);
    const total = parts.reduce((/** @type {number} */ n, /** @type {string} */ p) => n + p.length, 0) || 1;
    let t = s.at;
    for (const p of parts) { const span = ((s.end - s.at) * p.length) / total; sentences.push({ at: t, end: t + span, text: p }); t += span; }
  };
  if (captions.length) {
    /** @type {{ at: number, end: number, text: string } | null} */
    let cur = null;
    for (const c of captions) {
      if (!cur) cur = { at: c.start, end: c.end, text: c.text };
      else { cur.end = c.end; cur.text = `${cur.text} ${c.text}`; }
      if (/[.!?]["”')]?$/.test(c.text)) { split(cur); cur = null; }
    }
    if (cur) split(cur);
    return sentences;
  }
  for (const n of (timeline?.narration ?? [])) {
    const text = clean(n?.text), start = Number(n?.start), end = Number(n?.end);
    if (!text || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    const parts = text.split(/(?<=[.!?]["”')]?)\s+/).filter(Boolean);
    const total = parts.reduce((/** @type {number} */ k, /** @type {string} */ p) => k + p.length, 0) || 1;
    let t = start;
    for (const p of parts) { const span = ((end - start) * p.length) / total; sentences.push({ at: t, end: t + span, text: p }); t += span; }
  }
  return sentences;
}

/**
 * The opening rules of docs/research/YOUTUBE-RULES.md (sections 4 and 13, 25-26 Dec) measured on the finished film's
 * own words: seconds to the first question (rule: by 20 s), to the first named person (by 60 s), and the longest
 * lecture with no person, a danger or a clock in the first two minutes (rule: 15 s or less).
 * @param {any} timeline
 */
export function openingReport(timeline) {
  const o = openingRulesOfSentences(spokenSentences(timeline));
  return { questionAt: o.questionAt, personAt: o.personAt, lecture: o.lecture, questionsInRow: o.questionsInRow };
}

/**
 * Whether the music follows the chapters: every chapter's first shot is
 * marked by a new cue within 1.5 s, or a riser that lands on it, and the
 * score plays under most of the film. Measured from the timeline's own music
 * and sound events, so the critic blocks on the real edit, not on a promise.
 * @param {any} timeline
 */
export function chapterMusic(timeline) {
  const video = (timeline?.video ?? []).filter((/** @type {any} */ v) => v.type !== "black");
  const music = [...(timeline?.music ?? [])].sort((/** @type {any} */ a, /** @type {any} */ b) => Number(a.start) - Number(b.start));
  const turns = video.filter((/** @type {any} */ v) => v.chapterTitle).map((/** @type {any} */ v) => ({ at: round(Number(v.start), 1), title: String(v.chapterTitle) }));
  // A mark is a *new* cue: the same cue continuing (or a segment boundary inside one cue) is not a change.
  const changes = music.filter((/** @type {any} */ m, /** @type {number} */ i) => i === 0 || m.cue !== music[i - 1].cue || Number(m.start) - Number(music[i - 1].end) > 0.5).map((/** @type {any} */ m) => Number(m.start));
  const landings = (timeline?.sfx ?? []).filter((/** @type {any} */ s) => s.token === "AUTO-RISER").map((/** @type {any} */ s) => Number(s.end));
  const unmarked = turns.filter((t) => !changes.some((c) => Math.abs(c - t.at) < 1.5) && !landings.some((l) => Math.abs(l - t.at) < 1.5));
  const seconds = Number(timeline?.durationSeconds ?? video[video.length - 1]?.end ?? 0);
  const covered = music.reduce((n, /** @type {any} */ m) => n + Math.max(0, Number(m.end) - Number(m.start)), 0);
  return { cues: music.length, turns: turns.length, unmarked, coveredShare: seconds ? round(covered / seconds, 2) : 0 };
}

/**
 * How the captions sit on the speech: the share of narrated time a caption is on
 * screen, the longest stretch of speech with no caption, and the captions that
 * overlap another or run past the end of the film. A film whose captions drift
 * off the voice reads as broken, however good the words are.
 * @param {{ start: number, end: number }[]} narration @param {{ start: number, end: number }[]} captions @param {number} seconds
 * @returns {{ coverage: number, maxGap: number, overlap: number, beyond: number }}
 */
export function subtitleFit(narration, captions, seconds) {
  const spans = (narration ?? []).filter((n) => Number(n.end) > Number(n.start)).sort((a, b) => Number(a.start) - Number(b.start));
  const cues = (captions ?? []).filter((c) => Number(c.end) > Number(c.start)).sort((a, b) => Number(a.start) - Number(b.start));
  const totalSpeech = spans.reduce((/** @type {number} */ a, /** @type {any} */ n) => a + (Number(n.end) - Number(n.start)), 0);
  let covered = 0;
  let maxGap = 0;
  for (const s of spans) {
    const from = Number(s.start), to = Number(s.end);
    let reach = from;
    for (const c of cues) {
      const a = Math.max(Number(c.start), from), b = Math.min(Number(c.end), to);
      if (b <= a) continue;
      if (a > reach) maxGap = Math.max(maxGap, a - reach);
      if (b > reach) { covered += b - Math.max(a, reach); reach = b; }
    }
    if (to > reach) maxGap = Math.max(maxGap, to - reach);
  }
  // A caption that starts on top of the one before it, or runs past the film, is out of step.
  let overlap = 0;
  for (let i = 1; i < cues.length; i += 1) if (Number(cues[i].start) < Number(cues[i - 1].end) - 0.05) overlap += 1;
  const beyond = seconds > 0 ? cues.filter((c) => Number(c.start) < -0.01 || Number(c.end) > seconds + 0.5).length : 0;
  return { coverage: totalSpeech ? Math.min(1, covered / totalSpeech) : 1, maxGap: Math.round(maxGap * 10) / 10, overlap, beyond };
}

/**
 * Read a timeline and the render's report and return every finding.
 * @param {any} timeline
 * @param {any} report
 * @param {{ channels?: number | null, relevance?: number[] | null, freezes?: { start: number, end: number }[] | null, blurred?: { id: string, value: number }[] | null, blurredDesigned?: { id: string, value: number }[] | null, flicker?: { at: number }[] | null, dark?: { id: string, value: number }[] | null, voiced?: string[] | null, edits?: any[] | null, craft?: any, voiceFilm?: boolean, agents?: { results?: { role: string, findings?: any[] }[], plan?: any[] } | null, taste?: { unfilled?: { id: string, filled: number }[], repeats?: { a: string, b: string, bits: number, consecutive: boolean }[], logos?: { id: string, corner: string }[], cards?: { id: string }[] } | null }} [evidence]
 *   voiceFilm: the film is the length of the recording the owner gave (one narration track): a short one is a note, not a block
 *   craft: the Craft Ledger's calibrated targets for this genre (craft-memory.mjs calibratedDoctrine): a note per
 *   measure short of its target and the craft index 0-100 in `craft`. Notes only: the floor above decides blocks.
 * @returns {{ verdict: "pass" | "block", findings: Finding[], measures: Record<string, any>, craft?: ReturnType<typeof craftReport>, advisory: Finding[] }}
 */
export function critique(timeline, report = {}, evidence = {}) {
  /** @type {Finding[]} */
  const findings = [];
  const add = (/** @type {Finding} */ f) => findings.push(f);
  const video = (timeline?.video ?? []).filter((/** @type {any} */ v) => v.type !== "black");
  const seconds = Number(timeline?.durationSeconds ?? report?.durationSeconds ?? 0);
  const fps = Number(timeline?.fps ?? report?.fps ?? 30);

  // --- rhythm -----------------------------------------------------------
  const lengths = video.map((/** @type {any} */ v) => Number(v.end) - Number(v.start)).filter((n) => n > 0);
  const total = lengths.reduce((a, b) => a + b, 0);
  const avg = lengths.length ? total / lengths.length : 0;
  const longest = lengths.length ? Math.max(...lengths) : 0;
  const shortShare = total ? lengths.filter((n) => n < 1.5).reduce((a, b) => a + b, 0) / total : 0;
  if (seconds && seconds < STANDARD.minSeconds) {
    add({ ...msg("critic.short", { value: round(seconds, 1), min: STANDARD.minSeconds }), severity: evidence.voiceFilm ? "note" : "block", value: round(seconds, 1) });
  }
  if (lengths.length && (avg < STANDARD.avgShot[0] || avg > STANDARD.avgShot[1])) {
    add({ ...msg("critic.shotLength", { value: round(avg), low: STANDARD.avgShot[0], high: STANDARD.avgShot[1] }), severity: "block", value: round(avg) });
  }
  if (longest > STANDARD.maxShot) {
    add({ ...msg("critic.longShot", { value: round(longest), max: STANDARD.maxShot }), severity: "block", value: round(longest) });
  }
  if (seconds > 60 && shortShare > STANDARD.shortShare) {
    add({ ...msg("critic.burst", { value: round(shortShare * 100, 0) }), severity: "block", value: round(shortShare * 100, 0) });
  }

  // --- picture ----------------------------------------------------------
  const moving = video.filter((/** @type {any} */ v) => MOVING.has(String(v.type)) || (v.type === "card" && v.motion === "push"));
  const movingShare = total ? moving.reduce((/** @type {number} */ a, /** @type {any} */ v) => a + (Number(v.end) - Number(v.start)), 0) / total : 0;
  if (total && movingShare < STANDARD.movingShare) {
    add({ ...msg("critic.still", { value: round(movingShare * 100, 0), min: round(STANDARD.movingShare * 100, 0) }), severity: "block", value: round(movingShare * 100, 0) });
  }
  const width = Number(timeline?.width ?? report?.width ?? 0);
  const height = Number(timeline?.height ?? report?.height ?? 0);
  if (height && height < STANDARD.minHeight) {
    add({ ...msg("critic.resolution", { width, height, min: STANDARD.minHeight }), severity: "warn", value: `${width}x${height}` });
  }

  // --- design -----------------------------------------------------------
  const designed = designedMoments(video);
  const perMinute = seconds ? (designed.length * 60) / seconds : 0;
  if (seconds >= 30 && perMinute < STANDARD.designedPerMinute) {
    add({ ...msg("critic.designed", { value: round(perMinute, 1), need: STANDARD.designedPerMinute }), severity: "block", value: round(perMinute, 1) });
  }
  const sounds = (timeline?.sfx ?? []).filter((/** @type {any} */ s) => s.kind !== "bed");
  const covered = designed.filter((/** @type {any} */ v) => sounds.some((/** @type {any} */ s) => Math.abs(Number(s.start) - designedAt(v)) <= 1.5 || (Number(s.start) <= designedAt(v) + 0.2 && Number(s.end) >= designedAt(v))));
  const coverage = designed.length ? covered.length / designed.length : 1;
  if (designed.length && coverage < STANDARD.cueCoverage) {
    add({ ...msg("critic.cues", { value: round(coverage * 100, 0), target: round(STANDARD.cueCoverage * 100, 0) }), severity: "block", value: round(coverage * 100, 0) });
  }

  // --- rhythm, minute by minute ------------------------------------------
  const minutes = cutsPerMinute(timeline?.video ?? []);
  const dead = minutes.filter((m) => m.full && m.cuts < STANDARD.deadMinuteCuts);
  if (seconds > 120 && dead.length) {
    add({ ...msg("critic.deadMinute", { count: dead.length, at: dead.slice(0, 3).map((m) => `${m.minute + 1}`).join(", ") }), severity: "warn", value: dead.length });
  }
  const busiest = minutes.reduce((top, m) => Math.max(top, m.cuts), 0);
  if (busiest > STANDARD.freneticCuts) {
    add({ ...msg("critic.frenetic", { value: busiest, max: STANDARD.freneticCuts }), severity: busiest > STANDARD.freneticBlock ? "block" : "warn", value: busiest });
  }

  // --- variety: one look is not a film ----------------------------------
  // W8: measured on the look on screen (still or moving under its grade, or the graphic's template), not on the plan's
  // TYPE: a voice film's stills keep the plan's "live-video", so the TYPE run counted the plan (engine/src/footage-variety.mjs shotLook).
  const looks = sameLookRuns(video, { gradeOf: (v) => lookForShot(v, null).era });
  const typeRun = looks.longest;
  const typeRunOf = looks.look;
  if (looks.known >= video.length * 0.6 && typeRun > STANDARD.shotTypeRun) {
    add({ ...msg("critic.variety", { count: typeRun, type: typeRunOf, max: STANDARD.shotTypeRun }), severity: typeRun > STANDARD.shotTypeRunBlock ? "block" : "warn", value: typeRun });
  }

  // --- the hook ---------------------------------------------------------
  const hook = hookReport(timeline);
  // A wordless film (a recitation) is judged on picture alone: the spoken hook needs words to measure.
  if (seconds >= 120 && hook.firstSentenceWords > 0 && hook.score < STANDARD.hookWarn) {
    add({ ...msg("critic.hook", { score: hook.score, beats: hook.beats, titleAt: hook.titleAt ?? "-", designed: hook.designedFirstMinute, words: hook.firstSentenceWords }), severity: hook.score < STANDARD.hookBlock ? "block" : "warn", value: hook.score });
  }
  if(hook.sourcePhaseUnverified>0) add({...msg("critic.hookSourcePhase",{count:hook.sourcePhaseUnverified}),severity:"block",value:hook.sourcePhaseUnverified});
  if(seconds>=120 && hook.firstSentenceWords>0 && hook.timingStatus!=="early-explicit-or-promise"){
    add({...msg("critic.hookEvidence",{at:hook.opening?.end??"-",target:HOUSE_HOLD.promiseBy}),severity:"warn",value:hook.opening?.end??null});
  }
  const firstShot = lengths.length ? lengths[0] : 0;
  if (firstShot > STANDARD.firstShotMax) {
    add({ ...msg("critic.firstShot", { value: round(firstShot), max: STANDARD.firstShotMax }), severity: "block", value: round(firstShot) });
  }
  const cuts30 = video.filter((/** @type {any} */ v) => Number(v.end) > 0 && Number(v.end) <= 30).length;
  const moments30 = designed.filter((/** @type {any} */ v) => designedAt(v) < 30).length;
  if (seconds > 30 && (cuts30 < STANDARD.first30Cuts || moments30 < 1)) {
    add({ ...msg("critic.opening", { cuts: cuts30, moments: moments30, need: STANDARD.first30Cuts }), severity: "block", value: { cuts: cuts30, moments: moments30 } });
  }

  // --- the outside review's laws (docs/missions/proof/p1/ROUND-3.md) ---
  // Measured on this timeline, not promised: a still held past 5 s, one design template run twice in a row,
  // a card too long or too small for a phone, a route map with no names, a still claiming real footage, and
  // an opening that starts on a title card.
  const laws = filmLaws(timeline, { fills: (evidence.taste?.unfilled ?? []).map((u) => ({ id: String(u.id), filled: Number(u.filled) })) });
  for (const f of laws.findings) add({ ...msg(`critic.law.${f.code}`, f.value), severity: f.severity, value: f.value });

  // --- relevance and repeats --------------------------------------------
  const scores = (evidence.relevance ?? []).filter((n) => Number.isFinite(n));
  if (scores.length && scores.length >= video.length * 0.5) {
    const weak = scores.filter((n) => n < STANDARD.relevanceMin).length;
    const share = 1 - weak / scores.length;
    if (share < STANDARD.relevanceShare) {
      add({ ...msg("critic.relevance", { value: round(share * 100, 0), floor: round(STANDARD.relevanceShare * 100, 0) }), severity: "block", value: round(share * 100, 0) });
    }
  } else if (video.length && !scores.length) {
    // No eyes ran on this film at all: no CLIP model on the runner, or the free vision brain answered
    // nothing. Silence is not a pass — the ledger records that the pictures were never checked against
    // the words, so a film that looks right by coincidence is not counted as verified.
    add({ ...msg("critic.relevanceUnmeasured", { shots: video.length }), severity: "warn", value: video.length });
  }
  // --- the music follows the chapters -----------------------------------
  const score = chapterMusic(timeline);
  if (score.turns && seconds > 120 && score.unmarked.length) {
    add({ ...msg("critic.chapterMusic", { count: score.unmarked.length, at: score.unmarked.slice(0, 3).map((u) => `${u.at}`).join(", ") }), severity: "block", value: score.unmarked.length });
  }
  if (score.cues && seconds > 120 && score.coveredShare < STANDARD.scoreCoverShare) {
    add({ ...msg("critic.scoreGap", { value: Math.round(score.coveredShare * 100), min: Math.round(STANDARD.scoreCoverShare * 100) }), severity: "warn", value: score.coveredShare });
  }

  // --- narration: a spoken film may not go silent for a stretch ---------
  const spoken = [...(timeline?.narration ?? [])].filter((/** @type {any} */ n) => String(n.text ?? "").trim()).sort((/** @type {any} */ a, /** @type {any} */ b) => Number(a.start) - Number(b.start));
  let longestQuiet = 0;
  for (let i = 1; i < spoken.length; i += 1) longestQuiet = Math.max(longestQuiet, Number(spoken[i].start) - Number(spoken[i - 1].end));
  if (spoken.length && seconds > 120 && longestQuiet > STANDARD.quietSeconds) {
    add({ ...msg("critic.quiet", { value: round(longestQuiet, 1), max: STANDARD.quietSeconds }), severity: "warn", value: round(longestQuiet, 1) });
  }

  /** @type {Map<string, number>} */
  const uses = new Map();
  for (const v of video) if (v.url) uses.set(footageKey(v), (uses.get(footageKey(v)) ?? 0) + 1);
  const repeated = [...uses].filter(([, n]) => n > STANDARD.repeatLimit);
  if (repeated.length) {
    add({ ...msg("critic.repeats", { count: repeated.length, limit: STANDARD.repeatLimit }), severity: "warn", value: repeated.length });
  }

  // --- the sound --------------------------------------------------------
  const m = report?.master ?? {};
  const lufs = Number(m.integratedLufs);
  if (Number.isFinite(lufs) && (lufs < STANDARD.lufs[0] || lufs > STANDARD.lufs[1])) {
    add({ ...msg("critic.loudness", { value: lufs, low: STANDARD.lufs[0], high: STANDARD.lufs[1] }), severity: "block", value: lufs });
  }
  const peak = Number(m.truePeakDbtp);
  if (Number.isFinite(peak) && peak > STANDARD.truePeak) {
    add({ ...msg("critic.peak", { value: peak, max: STANDARD.truePeak }), severity: "block", value: peak });
  }
  const ducking = Number(evidence.duckingDb);
  if (Number.isFinite(ducking) && ducking < STANDARD.duckingMinDb) {
    add({ ...msg("critic.ducking", { value: ducking, min: STANDARD.duckingMinDb }), severity: "block", value: ducking });
  }
  const lra = Number(m.loudnessRangeLu);
  if (Number.isFinite(lra) && seconds > 60 && lra < STANDARD.lraMin) {
    add({ ...msg("critic.flat", { value: lra, min: STANDARD.lraMin }), severity: lra < STANDARD.lraBlock ? "block" : "warn", value: lra });
  }
  const channels = Number(evidence.channels);
  if (Number.isFinite(channels) && channels === 1 && seconds > 60) {
    add({ ...msg("critic.mono"), severity: "warn", value: channels });
  }
  const black = (report?.master?.black ?? []).length;
  if (black) {
    add({ ...msg("critic.black", { count: black }), severity: "block", value: black });
  }
  // B1's rule: no shot may ever render black or empty, so a black flash shorter than blackdetect's
  // 1.5 s floor is a block too. The master is sampled twice a second for entropy and brightness
  // (render/visual-audit.mjs), and any dark-and-plain or flat stretch is named with its time.
  //
  // A designed card that carries something (a title, a quote, a map, a chart, a number, a document) is a
  // design, not a missing picture: its own dark ground is legitimately low-entropy, and the motion proof
  // reel showed the rule blocking its own map and timeline cards. Such a stretch is counted and noted, not
  // blocked; a card with nothing on it stays a block, because that is exactly the blank stand-in B1 bans.
  const allEmpty = report?.master?.empty ?? [];
  const drawn = video.filter((/** @type {any} */ v) => isCommentCard(v) || v.type === "card" && Boolean(String(v.text ?? "").trim() || v.map || v.chart || v.counter || v.kinetic || v.graphic || v.shotType));
  const inside = (/** @type {any} */ e) => drawn.reduce((n, /** @type {any} */ v) => n + Math.max(0, Math.min(Number(v.end), Number(e.end)) - Math.max(Number(v.start), Number(e.start))), 0) / Math.max(0.5, Number(e.seconds ?? (Number(e.end) - Number(e.start))));
  const empty = allEmpty.filter((/** @type {any} */ e) => inside(e) < 0.6 && !designedDip(e, video, drawn));
  if (empty.length) {
    add({ ...msg("critic.empty", { count: empty.length, at: empty.slice(0, 3).map((/** @type {any} */ e) => `${round(Number(e.start), 1)} s`).join(", ") }), severity: "block", value: empty.length });
  }
  const designedEmpty = allEmpty.length - empty.length;
  if (designedEmpty) {
    add({ ...msg("critic.emptyDesign", { count: designedEmpty }), severity: "note", value: designedEmpty });
  }
  const freezes = (evidence.freezes ?? []).filter((f) => f.end - f.start >= 2);
  if (freezes.length) {
    add({ ...msg("critic.frozen", { count: freezes.length }), severity: "warn", value: freezes.length });
  }
  // Blurred copies and flicker, measured on the picture itself (measurePicture), not declared.
  const blurred = (evidence.blurred ?? []);
  if (blurred.length) {
    const share = video.length ? blurred.length / video.length : 0;
    add({ ...msg("critic.blurred", { count: blurred.length, share: round(share * 100, 0) }), severity: share > STANDARD.blurShare ? "block" : "warn", value: blurred.length });
  }
  const flickers = (evidence.flicker ?? []);
  if (flickers.length) {
    add({ ...msg("critic.flicker", { count: flickers.length }), severity: flickers.length > 2 ? "block" : "warn", value: flickers.length });
  }

  // --- the words, the pictures and the edit -----------------------------
  const narr = Array.isArray(timeline?.narration) ? timeline.narration : [];
  const captions = Array.isArray(timeline?.captions) ? timeline.captions : [];
  // A placeholder is never spoken or shown: an unfilled one is a hole in the film.
  const tokens = [...narr.map((/** @type {any} */ n) => n.text), ...captions.map((/** @type {any} */ c) => c.text), ...video.map((/** @type {any} */ v) => v.text)]
    .flatMap((text) => placeholderTokens(String(text ?? "")));
  if (tokens.length) {
    add({ ...msg("critic.unresolved", { count: tokens.length, tokens: [...new Set(tokens)].slice(0, 4).join(", ") }), severity: "block", value: tokens.length });
  }
  // A narrated scene whose voice never reached the film is silent, however good its plan was.
  const narratedScenes = [...new Set(narr.map((/** @type {any} */ n) => n.scene).filter(Boolean).map(String))];
  const voiced = Array.isArray(evidence.voiced) ? new Set(evidence.voiced.map(String)) : null;
  const unvoiced = voiced ? narratedScenes.filter((sc) => !voiced.has(sc)) : [];
  const narrationCoverage = narratedScenes.length ? 1 - unvoiced.length / narratedScenes.length : 1;
  if (unvoiced.length) {
    add({ ...msg("critic.narration", { count: unvoiced.length, value: round(narrationCoverage * 100, 0), scenes: unvoiced.slice(0, 5).join(", ") }), severity: "block", value: round(narrationCoverage * 100, 0) });
  }
  // Subtitles: on screen over the speech, no long hole, never on top of each other or past the end.
  const subs = subtitleFit(narr, captions, seconds);
  if (narratedScenes.length && captions.length && (subs.coverage < STANDARD.subtitleCoverage || subs.maxGap > STANDARD.subtitleGap)) {
    add({ ...msg("critic.subtitles", { value: round(subs.coverage * 100, 0), gap: round(subs.maxGap, 1), min: round(STANDARD.subtitleCoverage * 100, 0), max: STANDARD.subtitleGap }), severity: "block", value: round(subs.coverage * 100, 0) });
  }
  if (subs.overlap + subs.beyond > 0) {
    add({ ...msg("critic.subtitleTime", { count: subs.overlap + subs.beyond }), severity: "block", value: subs.overlap + subs.beyond });
  }
  // The same footage returning inside the window is a loop the viewer notices. Another, separate window of one long clip is
  // different footage (engine/src/footage-variety.mjs sameFootage), and the beats of one shot are one take.
  const { count: within, shots: repeatShots } = footageReturns(video, STANDARD.repeatWindow);
  if (within) {
    add({ ...msg("critic.repeatWindow", { count: within, window: STANDARD.repeatWindow, shots: repeatShots.join(", ") }), severity: within > STANDARD.repeatWindowMax ? "block" : "warn", value: within, shots: repeatShots });
  }
  // A picture shot with no media to draw is a hole, not a style.
  const holes = video.filter((/** @type {any} */ v) => PICTURED.has(String(v.type)) && !v.url);
  if (holes.length) add({ ...msg("critic.media", { count: holes.length }), severity: "block", value: holes.length });
  // What the edit plan asked for must be in the film: a transition the timeline lost is a silent change of edit.
  /** @type {{ scene: string, want: string }[]} */
  const required = [];
  for (const plan of evidence.edits ?? []) for (const s of plan?.scenes ?? []) if (s?.transition && s.transition !== "cut") required.push({ scene: String(s.scene), want: String(s.transition) });
  const lost = required.filter((r) => {
    const first = video.find((/** @type {any} */ v) => String(v.scene) === r.scene);
    // A flash the photosensitivity ration refused, or a dip the script wrote, was decided, not lost (engine/src/motion.mjs governTransitions).
    return !first || (String(first.transition ?? "") !== r.want && String(first.governed ?? "") !== r.want);
  });
  if (lost.length) {
    add({ ...msg("critic.transition", { count: lost.length, required: required.length }), severity: lost.length / required.length > STANDARD.transitionMiss ? "block" : "warn", value: lost.length });
  }
  // A picture our own eyes refused for its line, still on screen after the last look found no other (render/last-look.mjs).
  // A sure refusal stops the release; a doubtful one (the small model says "no" often) is named and warned.
  const refused = video.filter((/** @type {any} */ v) => v.url && v.eyes?.fits === false);
  if (refused.length) {
    const sure = refused.filter((/** @type {any} */ v) => surelyWrong(v));
    const named = (sure.length ? sure : refused).slice(0, 8).map((/** @type {any} */ v) => v.id).join(", ");
    add({ ...msg("critic.wrongPicture", { count: refused.length, sure: sure.length, ids: named }), severity: sure.length && lastLookActs() ? "block" : "warn", value: refused.length });
  }
  // A dark non-designed shot is unusable picture; a designed shot's soft backdrop is not.
  const dark = evidence.dark ?? [];
  if (dark.length) add({ ...msg("critic.dark", { count: dark.length }), severity: "warn", value: dark.length });

  // Picture taste (the Apollo 11 voice film passed the gate with small pictures in black, one mosaic six times, a TV logo and
  // text on empty black): measured on the master itself. Each is a block; nothing above is loosened.
  const taste = evidence.taste ?? {};
  if (taste.unfilled?.length) add({ ...msg("critic.unfilled", { count: taste.unfilled.length, floor: round(MIN_FILLED * 100, 0), worst: round(Math.min(...taste.unfilled.map((u) => u.filled)) * 100, 0), ids: taste.unfilled.slice(0, 5).map((u) => u.id).join(", ") }), severity: "block", value: taste.unfilled.length });
  if (taste.repeats?.length) add({ ...msg("critic.samePicture", { count: taste.repeats.length, consecutive: taste.repeats.filter((r) => r.consecutive).length, ids: taste.repeats.slice(0, 4).map((r) => `${r.a}=${r.b}`).join(", ") }), severity: "block", value: taste.repeats.length });
  if (taste.logos?.length) add({ ...msg("critic.logo", { count: taste.logos.length, ids: taste.logos.slice(0, 5).map((l) => `${l.id} (${l.corner})`).join(", ") }), severity: "block", value: taste.logos.length });
  if (taste.cards?.length) add({ ...msg("critic.textOnBlack", { count: taste.cards.length, ids: taste.cards.slice(0, 5).map((c) => c.id).join(", ") }), severity: "block", value: taste.cards.length });

  // The crew's picture and edit agents (render/film-agents.mjs): every failing shot is named with the reason, one finding per
  // kind. A block here is about one shot's own picture, so the auto-fix loop can re-pick it before the film is stopped.
  const crew = [...(evidence.agents?.results ?? []).flatMap((r) => (r.findings ?? []).map((f) => ({ ...f, role: r.role }))), ...onScreen(evidence.agents?.plan ?? [], video)];
  /** @type {Map<string, any[]>} */
  const byCode = new Map();
  // A crew finding with no code of its own (test film 13 printed "BLOCK undefined: undefined") is named by its role.
  // W3 round 2: a finding that names no shot, no role, no code and gives no reason cannot be acted on or fixed (run 50332059096 blocked on
  // "The crew check flagged 0 shot(s): no reason given"). It is not a verdict; it is left out of the findings.
  for (const f of crew.filter((x) => x.shot || x.role || x.code || x.reason || x.message)) byCode.set(f.code ?? "critic.crewFinding", [...(byCode.get(f.code ?? "critic.crewFinding") ?? []), f]);
  for (const [code, list] of byCode) {
    const ids = [...new Set(list.map((f) => f.shot).filter(Boolean))];
    const blocks = list.some((f) => f.severity === "block");
    // A film-wide finding carries its own reason in `note`; without it the report only said "a measure" / "a check".
    const note = [...new Set(list.map((f) => f.note).filter(Boolean))].join("; ").slice(0, 400);
    add({ ...msg(code, { ...(note ? { note } : {}), count: ids.length, ids: ids.slice(0, 6).join(", "), role: list[0].role ?? "", reason: String(list[0].reason ?? list[0].message ?? "no reason given").slice(0, 200) }), severity: blocks ? "block" : "warn", value: ids.length });
  }

  const measures = {
    agentFindings: crew.length, agentBlocks: crew.filter((f) => f.severity === "block").length, unfilledShots: (taste.unfilled ?? []).length, samePictures: (taste.repeats ?? []).length, logoShots: (taste.logos ?? []).length, textOnBlackCards: (taste.cards ?? []).length,
    seconds: round(seconds, 1), shots: lengths.length, avgShot: round(avg), longestShot: round(longest),
    shortShare: round(shortShare, 3), movingShare: round(movingShare, 3), designedMoments: designed.length,
    designedPerMinute: round(perMinute, 2), cueCoverage: round(coverage, 3), firstShot: round(firstShot),
    cutsIn30: cuts30, momentsIn30: moments30, lufs: Number.isFinite(lufs) ? lufs : null,
    truePeak: Number.isFinite(peak) ? peak : null, lra: Number.isFinite(lra) ? lra : null,
    channels: Number.isFinite(channels) ? channels : null, fps,
    blurredShots: blurred.length, flicker: flickers.length,
    hook, hookScore: hook.score, busiestMinute: busiest, deadMinutes: dead.length,
    longestTypeRun: typeRun, chapterTurns: score.turns, unmarkedTurns: score.unmarked.length,
    scoreCoveredShare: score.coveredShare, longestQuiet: round(longestQuiet, 1),
    blurredDesigned: (evidence.blurredDesigned ?? []).length, darkShots: dark.length,
    narrationCoverage: round(narrationCoverage, 3),
    subtitles: { coverage: round(subs.coverage, 3), maxGap: round(subs.maxGap, 1), overlap: subs.overlap, beyond: subs.beyond },
    repeatsInWindow: within, wrongPictures: refused.length, missingMedia: holes.length, transitionsRequired: required.length, transitionsMissing: lost.length,
  };
  // The reference bar's practice targets (engine/src/reference-bar.mjs): advisory notes only, never a block or a warning.
  const practice = practiceCheck(practiceMeasures(timeline));
  // They stay out of `findings` (the gate and the verdict never see them): their own list, printed by reportCritic.
  const advisory = practice.filter((x) => x.result === "fail").map((r) => ({ ...msg("critic.practiceBelow", { label: r.label, value: r.value, lo: r.lo, hi: r.hi }), code: "critic.practiceBelow", severity: /** @type {const} */ ("note"), value: r.value }));
  // --- the opening rules of YOUTUBE-RULES.md sections 4 and 13, on the film's own words -------------
  // Measured on the finished film, not the script (render/critic.mjs openingReport): advisory notes only — a voice
  // film's narration is the owner's recording and never sent back — but a late question or a lecture with no person,
  // a danger or a clock is where viewers leave (the channel's first upload lost its average viewer at 0:57).
  const spokenLines = spokenSentences(timeline);
  const opening = openingRulesOfSentences(spokenLines);
  if (seconds >= 120 && spokenLines.length > 0) {
    if (opening.questionAt === null || opening.questionAt > OPENING.questionBy) {
      advisory.push({ ...msg("critic.openingQuestion", { at: opening.questionAt === null ? "none" : round(opening.questionAt, 1), by: OPENING.questionBy }), code: "critic.openingQuestion", severity: "note", value: opening.questionAt });
    }
    if (opening.personAt === null || opening.personAt > OPENING.personBy) {
      advisory.push({ ...msg("critic.openingPerson", { at: opening.personAt === null ? "none" : round(opening.personAt, 1), by: OPENING.personBy }), code: "critic.openingPerson", severity: "note", value: opening.personAt });
    }
    if (opening.lecture.seconds > OPENING.lectureMax) {
      advisory.push({ ...msg("critic.openingLecture", { seconds: opening.lecture.seconds, from: opening.lecture.from, max: OPENING.lectureMax, watch: OPENING.watch / 60 }), code: "critic.openingLecture", severity: "note", value: opening.lecture.seconds });
    }
  }
  /** @type {any} */ (measures).practice = practice;
  /** @type {any} */ (measures).opening = { questionAt: opening.questionAt === null ? null : round(opening.questionAt, 1), personAt: opening.personAt === null ? null : round(opening.personAt, 1), lectureSeconds: opening.lecture.seconds, lectureFrom: opening.lecture.from, questionsInRow: opening.questionsInRow === null ? null : round(opening.questionsInRow, 1) };
  if (!evidence.craft?.targets) return { verdict: verdictOf(findings), findings, measures, advisory };
  const craft = craftReport(measures, evidence.craft);
  /** @param {any} v */
  const shown = (v) => (Array.isArray(v) ? `${v[0]}-${v[1]}` : String(v));
  for (const b of craft.below) {
    const spec = METRICS[/** @type {keyof typeof METRICS} */ (b.metric)];
    add({ ...msg("craft.below", { metricEn: spec.en, metricBn: spec.bn, value: b.value, target: shown(b.target), source: b.source }), code: "craft.below", severity: "note", value: b.value });
  }
  return { verdict: verdictOf(findings), findings, measures, craft, advisory };
}

/**
 * The question the critic's eyes answer about one shot: does this picture show what the viewer hears?
 * Strict on the film's world (another country's people, money or streets is a miss), lenient on
 * documentary craft (a clear visual metaphor for an abstract line is a fit).
 * @param {string} sentence the sentence heard over the shot @param {{ country?: string, city?: string, currency?: string, era?: string, demonym?: string }} [world] @param {string} [heard] the part of it under this picture
 */
export function pictureQuestion(sentence, world = {}, heard = "") {
  const where = [world.city, world.country].filter(Boolean).join(", ");
  const over = heard && heard !== sentence ? heard : sentence;
  return [
    `You check pictures for a documentary${where ? ` set in ${where}` : ""}${world.era ? `, ${world.era}` : ""}${world.currency ? `, money in ${world.currency}` : ""}.`,
    `The narrator says, over this picture: "${String(over).slice(0, 300)}"${over !== sentence ? ` (from the sentence: "${String(sentence).slice(0, 300)}")` : ""}`,
    "Would a viewer hearing that line accept this picture as showing it? It fits when it shows the thing, place or action said, or a clear visual image of an abstract line (a clock for time passing, hands searching files for 'no record').",
    `It does not fit when it shows something unrelated, a picture of a different thing with the same word, a non-${world.demonym || "local"} person or another country's money or streets, a cartoon, or text and logos that are not the subject.`,
    'Answer only JSON: {"fits": true or false, "sees": "what the picture shows, 10 words or fewer", "why": "8 words or fewer"}',
  ].join("\n");
}

/** The eyes' answer as data; null when it is not readable. @param {string} text */
export function parseFit(text) {
  const m = /\{[\s\S]*\}/.exec(String(text ?? ""));
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    if (typeof j.fits !== "boolean") return null;
    return { fits: j.fits, sees: String(j.sees ?? "").slice(0, 120), why: String(j.why ?? "").slice(0, 120) };
  } catch {
    return null;
  }
}

/**
 * The critic's per-shot check: the picture against its sentence, by free eyes (a model that reads
 * images). A failed or unreadable look is `fits: null` (unknown), never a pass.
 * @param {(question: string, imageUrl: string) => Promise<string>} look
 * @param {{ sentence: string, heard?: string, imageUrl: string, world?: any }} shot
 * @returns {Promise<{ fits: boolean | null, sees: string, why: string }>}
 */
export async function judgePicture(look, shot) {
  try {
    const fit = parseFit(await look(pictureQuestion(shot.sentence, shot.world, shot.heard), shot.imageUrl));
    return fit ?? { fits: null, sees: "", why: "unreadable answer" };
  } catch (e) {
    return { fits: null, sees: "", why: String(/** @type {any} */ (e)?.message ?? e).slice(0, 120) };
  }
}

/** The critic's reading of candidates by what their makers wrote about them (stock tags), for a text brain. */
export const CHOICE_SYSTEM = [
  "You check pictures for a documentary. For each shot you get the line the narrator says over it and numbered candidate clips, each described by its stock-library tags.",
  "List the numbers of the candidates a viewer hearing that line would accept as showing it: the thing, place or action said, or a clear visual image of an abstract line (a clock for time passing, hands searching files for 'no record').",
  "Refuse a candidate whose tags show something unrelated, the same word with another meaning (a 'bill' that is a bird or a person named Bill), a wedding, festival, religious rite or tourist sight the line does not speak of, people, money or streets of another country than the film's, cartoons, or abstract backgrounds.",
  "People: when tags show a person (businessman, seamstress, barber, family, portrait) and name no country, they are usually Western stock models; prefer hands, tools, places and objects, and accept such a person only when no other candidate shows the line.",
  "Never accept a person's face for a line about the film's real subject or his family (his name, he, his father, his mother): an unknown face shown as the real person is a false record. Show hands, tools, places or objects instead.",
  "Reply with exactly one line per shot and nothing else: ID | numbers that fit, best first, separated by commas (or none)",
].join("\n");

/**
 * Read the critic's lines into {id: indices that fit, best first}; a shot with no line is unknown (absent).
 * @param {string} text @returns {Map<string, number[]>}
 */
export function parseChoices(text) {
  const out = new Map();
  for (const line of String(text ?? "").split("\n")) {
    const m = /^\s*[*-]?\s*`?(SC\d{4,5}-\d+)`?\s*[|:]\s*(.*)$/.exec(line);
    if (!m) continue;
    out.set(m[1], /none/i.test(m[2]) ? [] : [...new Set([...m[2].matchAll(/\d+/g)].map((x) => Number(x[0])))]);
  }
  return out;
}

/**
 * The critic on candidates' words: which of each shot's candidates show its line (batches of 8 shots).
 * @param {{ brain: { call: (req: any) => Promise<{ text?: string }> }, shots: { id: string, heard: string, sentence: string, options: string[] }[], world?: any, log?: (s: string) => void }} o
 * @returns {Promise<Map<string, number[]>>} 1-based option numbers that fit, per shot id
 */
export async function chooseByWords(o) {
  const where = [o.world?.city, o.world?.country].filter(Boolean).join(", ");
  const brief = `The film is set in ${where || "a place not given"}${o.world?.era ? `, ${o.world.era}` : ""}${o.world?.currency ? `; its money is ${o.world.currency}` : ""}${o.world?.demonym ? `; its people are ${o.world.demonym}` : ""}.`;
  /** @type {Map<string, number[]>} */
  const out = new Map();
  for (let i = 0; i < o.shots.length; i += 8) {
    const batch = o.shots.slice(i, i + 8);
    const text = batch.map((s) => [`${s.id} | line: "${s.heard}"${s.sentence && s.sentence !== s.heard ? ` (sentence: "${s.sentence}")` : ""}`, ...s.options.map((t, k) => `  ${k + 1}. ${String(t).slice(0, 110)}`)].join("\n")).join("\n");
    try {
      const reply = await o.brain.call({ stage: "V4", system: [{ text: CHOICE_SYSTEM }], messages: [{ role: "user", content: [{ text: `${brief}\n\n${text}` }] }], maxTokens: 1600, effort: "low" });
      for (const [id, nums] of parseChoices(reply.text ?? "")) if (batch.some((s) => s.id === id)) out.set(id, nums);
    } catch (e) {
      o.log?.(`Critic: the free brain did not answer a batch (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}); those shots stay unjudged.`);
    }
  }
  return out;
}

/**
 * Samples of the picture from ffmpeg's metadata print: time, blur score
 * (higher is blurrier) and average luma.
 * @param {string} text
 * @returns {{ t: number, blur: number, luma: number }[]}
 */
export function parsePicture(text) {
  /** @type {{ t: number, blur: number, luma: number }[]} */
  const out = [];
  /** @type {{ t: number, blur: number, luma: number } | null} */
  let cur = null;
  for (const line of text.split("\n")) {
    const f = /pts_time:([\d.]+)/.exec(line);
    if (f) { if (cur) out.push(cur); cur = { t: Number(f[1]), blur: NaN, luma: NaN }; continue; }
    const b = /lavfi\.blur=([\d.]+)/.exec(line);
    if (b && cur) cur.blur = Number(b[1]);
    const y = /signalstats\.YAVG=([\d.]+)/.exec(line);
    if (y && cur) cur.luma = Number(y[1]);
  }
  if (cur) out.push(cur);
  return out;
}

/** @param {number[]} xs */
function median(xs) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** A dip the edit draws is one half-second sample long: a longer stretch is never excused by it. */
const DIP_SECONDS = 0.5;
/** Luma at or above which an empty sample is a white flash, and under which a dip is real black (16 is video black). */
const WHITE_FLASH_LUMA = 200;
const BLACK_DIP_LUMA = 24;

/**
 * One empty half-second the edit drew on purpose, seen frame by frame in the two films above: the white of a "flash"
 * cut, or a designed card fading in or out at its own start or end. A black frame, and anything longer, is not this.
 * @param {any} e the stretch @param {any[]} video @param {any[]} drawn the designed cards
 */
export function designedDip(e, video, drawn) {
  const from = Number(e.start), to = Number(e.end), light = Number(e.brightness);
  if (!(to - from <= DIP_SECONDS + 1e-3)) return false;
  const here = (/** @type {number} */ at) => at >= from - 0.25 && at <= to + 0.25;
  if (light >= WHITE_FLASH_LUMA) return video.some((v) => v.transition === "flash" && here(Number(v.start)));
  return light >= BLACK_DIP_LUMA && drawn.some((v) => here(Number(v.start)) || here(Number(v.end)));
}

/**
 * Blurred shots and flicker, from the samples and the shot times. A shot is
 * blurred when its median blur score passes the standard (a soft background is
 * not a blurred copy: the median, not the worst frame); flicker is a jump of
 * average luma inside one shot, so a cut into a dark scene is not counted.
 * @param {{ t: number, blur: number, luma: number }[]} samples @param {any[]} video @param {{ blurMax?: number, blurMaxDesigned?: number, darkLuma?: number, flickerJump?: number }} [o]
 */
export function blurAndFlicker(samples, video, o = {}) {
  const blurMax = o.blurMax ?? STANDARD.blurMax;
  const flickerJump = o.flickerJump ?? STANDARD.flickerJump;
  const shots = (video ?? []).filter((v) => v.type !== "black");
  const blurMaxDesigned = o.blurMaxDesigned ?? STANDARD.blurMaxDesigned;
  const darkLuma = o.darkLuma ?? STANDARD.darkLuma;
  /** @type {Map<string, { id: string, start: number, end: number, designed: boolean, blur: number[], luma: { t: number, y: number }[] }>} */
  const byShot = new Map();
  for (const s of shots) byShot.set(String(s.id), { id: String(s.id), start: Number(s.start), end: Number(s.end), designed: designedStill(s), blur: [], luma: [] });
  for (const sample of samples) {
    const shot = shots.find((/** @type {any} */ v) => sample.t >= Number(v.start) && sample.t < Number(v.end));
    if (!shot) continue;
    const acc = byShot.get(String(shot.id));
    if (!acc) continue;
    if (Number.isFinite(sample.blur)) acc.blur.push(sample.blur);
    if (Number.isFinite(sample.luma)) acc.luma.push({ t: sample.t, y: sample.luma });
  }
  /** @type {{ id: string, start: number, end: number, value: number }[]} */
  const blurred = [];
  /** @type {{ id: string, start: number, end: number, value: number }[]} */
  const blurredDesigned = [];
  /** @type {{ id: string, value: number }[]} */
  const dark = [];
  /** @type {{ id: string, at: number, from: number, to: number }[]} */
  const flicker = [];
  for (const acc of byShot.values()) {
    if (acc.blur.length) {
      const value = median(acc.blur);
      // A still's own soft backdrop (a photo over a blurred copy of itself) is design: it is noted, never counted as a blurred copy.
      if (Number.isFinite(value) && acc.designed) {
        if (value > blurMaxDesigned) blurredDesigned.push({ id: acc.id, start: acc.start, end: acc.end, value: round(value, 1) });
      } else if (Number.isFinite(value) && value > blurMax) blurred.push({ id: acc.id, start: acc.start, end: acc.end, value: round(value, 1) });
    }
    if (!acc.designed && acc.luma.length) {
      const y = median(acc.luma.map((l) => l.y));
      if (Number.isFinite(y) && y < darkLuma) dark.push({ id: acc.id, value: round(y, 1) });
    }
    for (let k = 1; k < acc.luma.length; k += 1) {
      // A sample taken inside a shot's last half second (or first) can be the next picture: shots are
      // cut to whole frames, and a cut is not a flicker. Only a jump with both samples well inside the
      // shot is measured, so an honest cut is never reported as flicker on playback.
      const edge = 0.5;
      if (acc.luma[k].t - acc.start < edge || acc.end - acc.luma[k].t < edge) continue;
      const jump = Math.abs(acc.luma[k].y - acc.luma[k - 1].y);
      // W3: a night shot (a lighthouse beam sweeping a dark sea) swings its average luma by the picture's own light: the bar is doubled there,
      // so only a violent swing counts. A day shot keeps the plain bar.
      const night = Math.min(acc.luma[k].y, acc.luma[k - 1].y) < STANDARD.nightLuma;
      if (jump > (night ? flickerJump * 2 : flickerJump) && !designedEventNear(video, video.findIndex((/** @type {any} */ x) => String(x.id) === acc.id), acc.luma[k].t)
        && !transitionBetween(video.find((/** @type {any} */ x) => String(x.id) === acc.id), acc.luma[k - 1].t, acc.luma[k].t)) flicker.push({ id: acc.id, at: round(acc.luma[k].t, 2), from: round(acc.luma[k - 1].y, 1), to: round(acc.luma[k].y, 1) });
    }
  }
  return { blurred, blurredDesigned, flicker, dark, samples: samples.length, shots: shots.length };
}

/**
 * Measure the picture of a finished film: blur and flicker, one pass at two
 * frames a second (the samples land inside their own shot).
 * @param {string} file @param {any} timeline @param {{ ffmpeg?: string, blurMax?: number, blurMaxDesigned?: number, darkLuma?: number, flickerJump?: number }} [o]
 */
export async function measurePicture(file, timeline, o = {}) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const text = await new Promise((ok) => {
    const p = spawn(ffmpeg, ["-hide_banner", "-nostats", "-i", file, "-vf", "fps=2:round=up,scale=320:-2,blurdetect,signalstats,metadata=print:file=-", "-an", "-f", "null", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { out += d; });
    p.on("error", () => ok(""));
    p.on("close", () => ok(out));
  });
  const read = blurAndFlicker(parsePicture(text), timeline?.video ?? [], o);
  // Two samples a second cannot tell a jump from a ramp: run 51131939625 counted pans across a photograph (steps of 2 a
  // frame) and the last fade as "sudden brightness jumps". Each one is read again frame by frame; only a real step stays.
  const need = (o.flickerJump ?? STANDARD.flickerJump) / 4;
  const flicker = [];
  for (const f of read.flicker) {
    const step = await biggestStep({ file, at: f.at - 0.5, span: 0.53, ffmpeg });
    if (step === null || step >= need) flicker.push(f);
  }
  return { ...read, flicker };
}

/**
 * Measure a finished file itself: its channels, frozen picture and black
 * picture, from the file (not from the plan).
 * @param {string} file @param {{ ffmpeg?: string, ffprobe?: string, freezes?: boolean }} [o]
 */
export async function measureFilm(file, o = {}) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const ffprobe = o.ffprobe ?? "ffprobe";
  const channels = await new Promise((ok) => {
    const p = spawn(ffprobe, ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=channels", "-of", "default=nw=1:nk=1", file], { stdio: ["ignore", "pipe", "ignore"] });
    let out = "";
    p.stdout.on("data", (d) => { out += d; });
    p.on("error", () => ok(null));
    p.on("close", () => ok(Number(out.trim()) || null));
  });
  const freezes = o.freezes === false ? [] : await new Promise((ok) => {
    const p = spawn(ffmpeg, ["-nostats", "-hide_banner", "-i", file, "-vf", "freezedetect=n=-60dB:d=2", "-map", "0:v", "-f", "null", "-"], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", () => ok([]));
    p.on("close", () => {
      const starts = [...err.matchAll(/freeze_start:\s*([\d.]+)/g)].map((m) => Number(m[1]));
      const ends = [...err.matchAll(/freeze_end:\s*([\d.]+)/g)].map((m) => Number(m[1]));
      ok(starts.map((start, i) => ({ start, end: ends[i] ?? start })));
    });
  });
  return { channels, freezes };
}

/** One line per finding, both languages; also the decision line. */
export function reportCritic(result) {
  const lines = [...result.findings, ...(result.advisory ?? [])].map((f) => `${f.severity.toUpperCase()} ${f.code}: ${f.en}\n${f.bn}`);
  const m = result.measures;
  lines.push(`Critic: ${result.verdict.toUpperCase()} — ${m.shots} shots, average ${m.avgShot} s, ${Math.round(m.movingShare * 100)}% moving, ${m.designedPerMinute} designed moments a minute, ${m.lufs} LUFS, LRA ${m.lra} LU, ${m.channels} channel(s).`);
  lines.push(`ক্রিটিক: ${result.verdict === "pass" ? "পাস" : "ব্লক"} — ${m.shots}টি শট, গড় ${m.avgShot} সেকেন্ড, ${Math.round(m.movingShare * 100)}% নড়ছে, মিনিটে ${m.designedPerMinute}টি ডিজাইন করা মুহূর্ত, ${m.lufs} LUFS, LRA ${m.lra} LU, ${m.channels} চ্যানেল।`);
  lines.push(`Technical opening screen ${m.hookScore}/10 (audience quality unverified) — ${m.hook.distinctCuts??"unverified"} distinct timeline-source changes in first 30 s, title ${m.hook.titleAt === null ? "none" : `at ${m.hook.titleAt} s`}, topic anchor ${m.hook.topicAnchorAt??"unverified"} s, spoken opening promise ${m.hook.opening ? `complete at ${m.hook.opening.end} s` : "not verified"}, ${m.hook.designedFirstMinute} designed moment(s) in first minute.`);
  lines.push(`হুকের কারিগরি যাচাই ${m.hookScore}/১০ (দর্শকের কাছে মান যাচাই হয়নি) — প্রথম ৩০ সেকেন্ডে ${m.hook.distinctCuts??"অযাচাইকৃত"}টি পৃথক উৎস-বদল, টাইটেল ${m.hook.titleAt === null ? "নেই" : `${m.hook.titleAt} সেকেন্ডে`}, বিষয়ের নাম ${m.hook.topicAnchorAt??"অযাচাইকৃত"} সেকেন্ডে, মূল প্রশ্ন বা প্রতিশ্রুতি ${m.hook.opening ? `${m.hook.opening.end} সেকেন্ডে পূর্ণ` : "যাচাই হয়নি"}, প্রথম মিনিটে ${m.hook.designedFirstMinute}টি ডিজাইন করা মুহূর্ত।`);
  lines.push(`Rhythm: busiest minute ${m.busiestMinute} cuts, ${m.deadMinutes} held minute(s); music marks ${m.chapterTurns - m.unmarkedTurns} of ${m.chapterTurns} chapter turn(s), score under ${Math.round((m.scoreCoveredShare ?? 0) * 100)}% of the film; longest quiet ${m.longestQuiet} s.`);
  lines.push(`ছন্দ: ব্যস্ততম মিনিটে ${m.busiestMinute}টি কাট, ${m.deadMinutes}টি মিনিট কাট ছাড়া; মিউজিক ${m.chapterTurns}টি চ্যাপ্টার-টার্নের ${m.chapterTurns - m.unmarkedTurns}টি চিহ্নিত করেছে, স্কোর ফিল্মের ${Math.round((m.scoreCoveredShare ?? 0) * 100)}% জুড়ে; সবচেয়ে দীর্ঘ নীরবতা ${m.longestQuiet} সেকেন্ড।`);
  return lines.join("\n");
}

async function main() {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { report: { type: "string" }, film: { type: "string" }, timeline: { type: "string" } } });
  if (!values.report && !values.timeline) { console.error("Give --report <report.json> and/or --timeline <timeline.json>."); process.exit(2); }
  const report = values.report && existsSync(values.report) ? JSON.parse(readFileSync(values.report, "utf8")) : {};
  const timeline = values.timeline && existsSync(values.timeline) ? JSON.parse(readFileSync(values.timeline, "utf8")) : report.timeline ?? null;
  if (!timeline) { console.error("No timeline: pass --timeline or use a report that carries one."); process.exit(2); }
  const evidence = values.film && existsSync(values.film) ? await measureFilm(values.film) : {};
  const result = critique(timeline, report, evidence);
  console.log(reportCritic(result));
  if (values.report) writeFileSync(values.report.replace(/\.report\.json$/, "") + ".critic.json", JSON.stringify(result, null, 1));
  process.exit(result.verdict === "block" ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e instanceof Error ? e.message : String(e)); process.exitCode = 1; });
