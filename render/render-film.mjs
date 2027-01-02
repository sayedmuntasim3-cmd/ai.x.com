#!/usr/bin/env node
import { runBankFile } from "../scripts/run-bank.mjs";
import { SEQUENCE, applySequences, planSequences } from "./explain-sequences.mjs";
import { FAILURES, FAILURE_LABEL, failureFilter, failureUrl } from "./failure-clips.mjs";
import { GENERAL, planGeneral } from "./explain-general.mjs";
import { acceptedMoments, unrelatedWalkwaySource } from "./graphics/walkway-sources.mjs";
/**
 * Render a film run to an MP4 with ffmpeg: picture from the timeline (stock
 * clips scaled and cropped to the frame, text cards, black), narration laid
 * scene by scene, loudness to -14 LUFS, plus SubRip captions and a report.
 *
 * It runs wherever ffmpeg runs (a container, a VM or the owner's own
 * computer), not in the Worker. Every segment and audio piece is cached
 * under a hash of what makes it, so a stopped render resumes and a changed
 * scene re-renders only its own shots.
 *
 *   node render/render-film.mjs --run productions/x/USA --voice voice/ --out film.mp4
 *   node render/render-film.mjs --api https://ai.zupona.com --id <film id> --out film.mp4
 *   chunked: --part 3/8 renders the picture of part 3 of 8; --join p1.mp4,...,p8.mp4 joins them and mixes the sound once
 *   options: --voice <SC0001.mp3 ...> --music <M01.mp3 ...> --sfx <SND-FX-01.mp3 ...> --width 1920 --height 1080 --fps 30 --work .render --font /path/font.ttf
 */
import { creditFaults, creditRecord, screenChip, screenCreditTop, settleCredits, shotAuthor, wearRecord } from "../engine/src/credit-chips.mjs";
import { cropOffPicture, cropStill } from "./crop-still.mjs";
import { blurStillText, creditLines, readStillText, stillTextAction } from "./still-text.mjs";
import { MAP_FLY, mapSvg, routeSvgs } from "./maps.mjs";
import { SPACE_ZOOM, spaceZoom, stateLevel, zoomLevels } from "./space-zoom.mjs";
import { synthSounds } from "./sfx-synth.mjs";
import { fillGraphicFor, graphicFor, graphicWords, isKitShot } from "./graphics/from-shot.mjs";
import { threeDClipForShot } from "./three-d/spec.mjs";
import { cinemaAll, cinemaFilter, cinemaLabel, cinemaOf, cinemaSounds, filmMoments } from "./cinema/cinema-shots.mjs";
import { renderGraphicFile, loadPlaywright, checksMotion } from "./graphics/render-graphic.mjs";
import { playHeldFootage } from "../engine/src/held-footage.mjs";
import { measureCast, whiteFilter } from "./white-balance.mjs";
import { encodeShot } from "./safe-encode.mjs";
import { OWNER_LICENCE, OWN_MEDIA_LICENCE } from "./own-pictures.mjs";
import { exposureFixForLuma, exposureJumps, gradeForShot, houseLook, LETTERBOX_LOOKS, LOOKS, STILL_CRISP } from "./look.mjs";
import { handheldFilter, handheldMove } from "../engine/src/motion.mjs";
import { capTransitions, TRANSITION_CRAFT } from "../engine/src/transitions.mjs";
import { oneRange } from "./range-guard.mjs";
import { isCommentCard } from "./comment-cards.mjs";
import { shakeOnImpacts, softenGraphicHits } from "../engine/src/impact-shake.mjs";
import { nameWornPictures } from "../engine/src/shot-look-name.mjs";
import { ensureStillMoves, movedStill } from "../engine/src/still-moves.mjs";
import { joinWeakShots } from "../engine/src/weak-joins.mjs";
import { clockCheck, dropSlivers } from "../engine/src/picture-clock.mjs";
import { explainWeakShots } from "./explain-shots.mjs";
import { lineKinds } from "../engine/src/drawn-lines.mjs";
import { attachSpokenAccents, saidMoments } from "./said-drawings.mjs";
import { putOnPictures, subjectOf } from "./on-picture-plan.mjs";
import { drawNumbers, varyNumberPairs } from "./number-drawings.mjs";
import { archiveGrade, gradeAsArchive } from "../engine/src/picture-craft.mjs";
import { sharpenStill, sharpenStats, sharpenSummary } from "./sharpen/sharpen.mjs";
import { detailOf } from "./sharpen/detail.mjs";
import { sharpSwap } from "./sharpen/swap.mjs";
import { depthMaps, depthMoveFor, renderDepthShot } from "./depth/depth.mjs";

/** Levels of the synthesised edit sounds in the effects mix. */
const AUTO_GAIN = { "AUTO-WHOOSH": 0.32, "AUTO-IMPACT": 0.42, "AUTO-BOOM": 0.45, "AUTO-RISER": 0.3, "AUTO-CLICK": 0.22, "AUTO-GLITCH": 0.28, "AUTO-RUMBLE": 0.5, "AUTO-CREAK": 0.26 };
/** A cue that plays under a spoken line (no gap was near) sits 5 dB down: it marks the moment, it never masks the words. */
const UNDER_SPEECH_GAIN = 0.55;
/** Where each designed sound sits between the speakers (left, right gains): placed, never all in the centre. */
const SFX_PAN = { "AUTO-WHOOSH": [0.9, 0.66], "AUTO-CLICK": [0.62, 0.9], "AUTO-GLITCH": [0.5, 0.92], "AUTO-IMPACT": [0.8, 0.8], "AUTO-BOOM": [1, 1], "AUTO-RISER": [0.78, 0.78], "AUTO-RUMBLE": [1, 1], "AUTO-CREAK": [0.7, 0.9] };
import { DYNAMICS, biggestReveal, dropWindows, dynamicGainExpression, swellWindows, withDrops } from "./dynamics.mjs";
import { MASTER, PAUSES, sidechainOptions, curtainWindows, deepestDuckDb, gainPlan, staticMaster, VOICE_CREST, voicePeakFilter, mergeWindows, musicGainExpression, parseLoudnorm, quietExpression, scoreReport, speechFromSilences, voiceWindows } from "./mix.mjs";
import { critique, designedMoments, measureFilm, measurePicture } from "./critic.mjs";
import { measureAgents } from "./film-agents.mjs";
import { isReportPage, onPhoto, pagePhoto } from "./page-photo.mjs";
import { MIN_FILLED, contentBox, holdOverCards, insideBars, measureTaste, ownOverlayCorners, prepareStill, showsPerson, grayOf, tiltedStrip, plainCard, standAsPicture } from "./picture-taste.mjs";
import { clipLogo, cropAway } from "./clip-logo.mjs";
import { unmarkedStock } from "../engine/src/logo-source.mjs";
import { captureShotPlan,shotFates,trackDrawings,drawingSummary } from "./shot-fates.mjs";
import { inspectAnimationMaster } from "./animation-evidence.mjs";
import { emptyStretches, parseSamples } from "./visual-audit.mjs";
import { segmentFaults, stillFaults, clipJumps } from "./picture-faults.mjs";
import { attachMoments, momentSounds, planMoments, spaceMomentSounds } from "../engine/src/voice-moments.mjs";
import { spawn, execFile } from "node:child_process";
import { finished } from "node:stream/promises";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { measureClarity } from "./sound-clarity.mjs";
import { SOUND_STORY, actGainExpression, voiceRideExpression, compensateActs, fillActBeds, filmActs, impactMoment, soundGate, soundLine, soundScore, soundStory, sfxViolations } from "../engine/src/sound-score.mjs";
import { fileURLToPath } from "node:url";
import { lookFor } from "../engine/src/formats.mjs";
import { calmHook } from "../engine/src/hook-pace.mjs";
import { coverVoice } from "../engine/src/voice-cover.mjs";
import { mapPointsFor, placeCandidates, topicPlacesFor } from "../engine/src/gazetteer.mjs";
import { pickFilmStyle } from "../engine/src/film-style.mjs";
import { breakLongPatterns } from "../engine/src/film-motion.mjs";
import { deliveryCaptions } from "../engine/src/subtitles.mjs";
import { breathWindows, buildTimeline, enforceEffectRules, fillSoundGaps, MAX_VOICE_TEMPO, settleEffects, toSrt, toVtt } from "../engine/src/timeline.mjs";
import { depthShots, easeExpr, moveFilter, profileFor } from "../engine/src/motion.mjs";
import { parseSceneLines } from "../engine/src/scene-lines.mjs";
import { cutBriefs, renderCuts } from "./cuts.mjs";
import { renderThumbnails, thumbnailBriefs } from "./thumbnails.mjs";
import { applyPictureChanges, mergePartStats, pictureChanges, pictureOf, wearPicture } from "./part-stats.mjs";
import { applyStandInCard } from "./fallback-card.mjs";
import { exactShots, keepClock, verifyPictureCopy } from "./picture-clock.mjs";
import { machineFault, readableSounds, soundFault } from "./shot-safety.mjs";
import { isBlankSegment } from "./blank-check.mjs";
import { foreignEvent, generalThings, topicLocked } from "../engine/src/topic-lock.mjs";
import { generalStillsOnCards, keepToNamedLines, labelGeneral, picturePlainCards, seatBankOnLines, seatNamedDrawings } from "../engine/src/bank-lines.mjs";
import { generalOnCards } from "../engine/src/general-clips.mjs";
import { isBorrowedShot, keepStockOffOwn, licensedFirst, responseEarly, storyDecade } from "../engine/src/own-structure.mjs";
import { plannedPictures } from "../engine/src/planned-pictures.mjs";
import { seatForLines } from "../engine/src/photo-poor.mjs";
import { repairEmptyShots, emptyShots, spokenOver, plainCardShare, namesTheSite } from "../engine/src/blank-shots.mjs";
import { planAnimations, animationAudit } from "./graphics/animation-plan.mjs";
import { continueBeatMoments, drawingFates, drawingReceipt, fitPartViews, fitSpokenDrawings, applyVisualPlan, keepSceneCuts, stayToSentenceEnd } from "./visual-plan.mjs";
import { PACK_MECH } from "./graphics/pack-mechanism.mjs";
import { freshPictures } from "./fresh-pictures.mjs";
import { ownSeconds } from "../engine/src/own-seconds.mjs";
import { replaceRepeats } from "../engine/src/owner-repeat.mjs";
import { filmNames } from "../engine/src/owner-choice.mjs";
import { aiPictures } from "../engine/src/kit-credits.mjs";
import { labelAiShots, moveAiLabel } from "../engine/src/owner-library.mjs";
import { afterPicturesToTheirLines, seaBackdrops, SEA_GRADE } from "./after-pictures.mjs";
import { picturesToTheirTime } from "./story-time.mjs";
import { seatOrdered } from "../engine/src/ordered-pictures.mjs";
import { loadOrdered, rehomeDisplaced } from "./ordered-pictures.mjs";
import { isPressPage, pressPagesToTheirLines } from "./press-pages.mjs";
import { keepNamesTrue, shotsUnderNames, showsPeople, recordNames, sentencesOf } from "../engine/src/named-people.mjs";
import { applyCast, castFilm } from "../engine/src/casting.mjs";
import { nameCards } from "./people.mjs";
import { recoveryCard, damMaterial, designFill, dropUntrueDrawings, capMechanisms, drawingSubject } from "./design-fill.mjs";
import { landNumbers } from "../engine/src/sync-snap.mjs";
import { holdingCurve, holdingVerdict, renderedAttention, timelineHoldEvents } from "../engine/src/retention-proxy.mjs";
import { wholeCardText, shortenCards, backdropCards } from "../engine/src/card-text.mjs";
import { dropFalseThirds } from "../engine/src/word-lower-thirds.mjs";
import { proveLabels } from "../engine/src/label-proof.mjs";
import { capCardWords, breakCardRuns, holdPlainCards, spreadHolds, unphrasedToPictures, readingTime } from "./card-laws.mjs";
import { splitLongShots, beatSplit, holdPictureOverCards, heldFootage, isVideoUrl, quotedComment, SPLIT_OVER } from "../engine/src/split-shots.mjs";
import { limitHolds } from "./hold-limit.mjs";
import { eventInstead, swap } from "./last-look.mjs";
import { capLine, capShots } from "./shot-caps.mjs";
import { savePlanDownloads, usePlanDownloads } from "./plan-clips.mjs";
import { STROBE_STEP, archiveFilmFix, bestWindow, biggestStep, clipDuration, emptyShare, insideClip, pastTitles, probeClipWindow, safeClipWindow, smallEventClip } from "./clip-probe.mjs";
import { clipBars } from "./clip-bars.mjs";
import { clipsLine, footageUse, shotLook } from "../engine/src/footage-variety.mjs";
import { ONE_TINT, colourBesidesTint, printTint, darkStill, isToned, stillSlateShare, tooDark } from "../engine/src/clip-black.mjs";
import { colourisePlan, colourFetch, recolour } from "./colorize/colourise.mjs";

const SAMPLE_RATE = 48000;
const MAX_TEMPO = MAX_VOICE_TEMPO;
// The house faces travel with the film (render/assets/fonts, both SIL OFL): Fraunces for display type and
// Inter for text, so a card looks the same on a runner with no system fonts as it does on the owner's
// computer. A missing system font is only ever a last resort now; before, a render machine without
// fonts drew its cards in the system's own face or not at all.
const FONT_DIR = join(dirname(fileURLToPath(import.meta.url)), "assets", "fonts");
const SERIF_CANDIDATES = [
  join(FONT_DIR, "Fraunces-Bold.ttf"),
  "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
  "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
  "C:\\Windows\\Fonts\\georgiab.ttf",
];
const FONT_CANDIDATES = [
  join(FONT_DIR, "Inter-Bold.ttf"),
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
  "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
  "C:\\Windows\\Fonts\\arialbd.ttf",
];
const MONO_CANDIDATES = [
  join(FONT_DIR, "JetBrainsMono-Bold.ttf"),
  "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
];

/**
 * Run ffmpeg or ffprobe; reject with its last lines of stderr.
 * @param {string} bin @param {string[]} args
 * @returns {Promise<string>} stdout
 */
export function run(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err = (err + d).slice(-4000); });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok(out) : fail(new Error(`${bin} exited ${code}: ${err.split("\n").slice(-6).join("\n")}`))));
  });
}

/**
 * Measure a finished master instead of assuming it: integrated loudness and
 * true peak (EBU R128), stretches of black picture of 1.5 s or more
 * (deliberate dips are shorter; a card with text is never "black"),
 * stretches of frozen picture of 2 s or more (a still that pretends to move),
 * and every stretch of black or empty frame at half-second resolution (the same
 * entropy/brightness rule the Quran renderer uses, render/visual-audit.mjs).
 * blackdetect alone misses a short black flash between two shots (its floor is
 * 1.5 s); the entropy pass is the one that holds B1's rule that no frame of a
 * film is ever black or empty.
 * `seen` is the picture half already measured on these very frames (a stream copy changes only the sound): it is not read again.
 * @param {string} file @param {string} [ffmpeg] @param {Promise<any> | any} [seen]
 * @returns {Promise<{ integratedLufs: number | null, truePeakDbtp: number | null, loudnessRangeLu: number | null, black: { start: number, end: number, duration: number }[], freezes: { start: number, end: number }[], empty: { start: number, end: number, seconds: number, brightness: number, entropy: number }[] }>}
 */
export async function measureMaster(file, ffmpeg = "ffmpeg", seen = undefined) {
  const [sound, picture] = await Promise.all([wholeFilmLoudness(file, ffmpeg), seen ?? measureMasterPicture(file, ffmpeg)]);
  if (picture instanceof Error) throw picture;
  return { ...sound, black: picture.black, freezes: picture.freezes, empty: picture.empty };
}

/**
 * The whole film's loudness, true peak and range, read on the sound alone. It used to share one filter graph with the picture: the
 * parts of a joined film carry different colour tags, ffmpeg 8 rebuilds the graph at every such change, and ebur128 started again
 * with it, so its last summary was only the film's last stretch. Real film, 22 Dec 2026: read -14.1 LUFS, peak -2.9, range 1.7;
 * the file was -12.4, +0.4 (clipping) and 4.1, because the "correction" lifted a master that was already right.
 * @param {string} file @param {string} [ffmpeg]
 * @returns {Promise<{ integratedLufs: number | null, truePeakDbtp: number | null, loudnessRangeLu: number | null }>}
 */
export async function wholeFilmLoudness(file, ffmpeg = "ffmpeg") {
  const err = await runStderr(ffmpeg, ["-nostats", "-hide_banner", "-i", file, "-vn", "-sn", "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"]);
  const last = (/** @type {RegExp} */ re) => { const v = Number([...err.matchAll(re)].pop()?.[1]); return Number.isFinite(v) ? v : null; };
  return { integratedLufs: last(/^\s+I:\s+(-?[\d.]+) LUFS/gm), truePeakDbtp: last(/^\s+Peak:\s+(-?[\d.]+) dBFS/gm), loudnessRangeLu: last(/^\s+LRA:\s+(-?[\d.]+) LU/gm) };
}

/** The picture half of measureMaster: black, frozen and empty stretches. @param {string} file @param {string} [ffmpeg] @returns {Promise<{ black: any[], freezes: any[], empty: any[] }>} */
export function measureMasterPicture(file, ffmpeg = "ffmpeg") {
  // fps=2:round=up stamps each sample on the frame shown at that time (render/film-agents.mjs measureAgents says why).
  return new Promise((ok, fail) => {
    const p = spawn(ffmpeg, ["-nostats", "-hide_banner", "-i", file, "-filter_complex", "[0:v]scale=320:-2,blackdetect=d=1.5:pix_th=0.05:pic_th=0.999,freezedetect=n=-60dB:d=2,fps=2:round=up,entropy,signalstats,metadata=print:file=-[v]", "-map", "[v]", "-f", "null", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    /** @type {string[]} */
    const kept = [];
    let rest = "";
    // metadata=print writes to stdout: the frames' own entropy and brightness, twice a second.
    let printed = "";
    p.stdout.on("data", (d) => { printed += d; });
    p.stderr.on("data", (d) => {
      const lines = (rest + d).split("\n");
      rest = lines.pop() ?? "";
      for (const l of lines) if (/black_start|freeze_start|freeze_end/.test(l)) kept.push(l);
    });
    p.on("error", fail);
    p.on("close", (code) => {
      if (rest && /black_start|freeze_start|freeze_end/.test(rest)) kept.push(rest);
      if (code !== 0) { fail(new Error(`${ffmpeg} exited ${code} while measuring the master`)); return; }
      const black = kept.map((l) => /black_start:([\d.]+) black_end:([\d.]+) black_duration:([\d.]+)/.exec(l)).filter(Boolean).map((m) => ({ start: Number(/** @type {RegExpExecArray} */ (m)[1]), end: Number(/** @type {RegExpExecArray} */ (m)[2]), duration: Number(/** @type {RegExpExecArray} */ (m)[3]) }));
      const freezeStarts = kept.map((l) => /freeze_start:\s*([\d.]+)/.exec(l)).filter(Boolean).map((m) => Number(/** @type {RegExpExecArray} */ (m)[1]));
      const freezeEnds = kept.map((l) => /freeze_end:\s*([\d.]+)/.exec(l)).filter(Boolean).map((m) => Number(/** @type {RegExpExecArray} */ (m)[1]));
      const freezes = freezeStarts.map((start, i) => ({ start, end: freezeEnds[i] ?? start }));
      // The picture itself, twice a second: a frame that is dark and plain, or flat at any
      // brightness, is empty (a black frame or a card with no picture and no words).
      const samples = parseSamples(printed);
      const total = samples.length ? samples[samples.length - 1].t : 0;
      const empty = emptyStretches(samples, { step: 0.5, total });
      ok({ black, freezes, empty });
    });
  });
}

/** @param {string} file @param {string} [ffprobe] */
export async function mediaDuration(file, ffprobe = "ffprobe") {
  const out = await run(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]);
  return Number(out.trim());
}

/**
 * A picture's own shape (width / height), read before it is placed. A photo
 * whose shape is already the frame's should fill the frame; one that is very
 * tall or very wide needs a plate behind it.
 * @param {string} file @param {string} [ffprobe]
 */
export async function pictureAspect(file, ffprobe = "ffprobe") {
  try {
    const out = await run(ffprobe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", file]);
    const [w, h] = out.trim().split("x").map(Number);
    return w > 0 && h > 0 ? w / h : null;
  } catch {
    return null;
  }
}

/**
 * The number a counter card runs up to, with the words around it; null when
 * there is no whole number to count (decimals and ranges stay static).
 * @param {string} text
 */
export function counterParts(text) {
  const m = /^([^\d]*?)(\d{1,3}(?:,\d{3})+|\d+)(?![\d.]\d)(.*)$/s.exec(text);
  if (!m || /^\s*[–-]\s*\d/.test(m[3])) return null;
  const value = Number(m[2].replace(/,/g, ""));
  if (!Number.isSafeInteger(value) || value < 2) return null;
  if (!m[2].includes(",") && value >= 1500 && value <= 2100) return null; // a year, not a quantity
  if (/^(st|nd|rd|th)\b/i.test(m[3])) return null; // "June 5th" is a day, not a count: it was drawn as a big 5 with "th" under it
  // The counter's text is expanded by drawtext (its number is %{eif:...}), where a backslash makes the next character literal.
  const lit = (/** @type {string} */ s) => s.replace(/[\\%]/g, "\\$&");
  return { before: lit(m[1]), value, after: lit(m[3].split("\n")[0].slice(0, 40)) };
}

/** @param {unknown} v */
const hash = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);

/**
 * Wrap card text to lines of at most n characters, balanced: the narrowest width that needs no
 * more lines than the greedy wrap, so no line ends with one lonely word ("his mother leased / it"
 * becomes "his mother / leased it"). Text that needs more than four lines is never cut: the width
 * grows until it fits in four.
 * @param {string} text @param {number} n
 */
export function wrap(text, n) {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const greedy = (/** @type {number} */ width) => {
    const lines = [];
    let line = "";
    for (const w of words) {
      if (line && (line + " " + w).length > width) { lines.push(line); line = w; } else line = line ? line + " " + w : w;
    }
    if (line) lines.push(line);
    return lines;
  };
  let width = n;
  while (greedy(width).length > 4) width += 2;
  let best = greedy(width);
  const longest = Math.max(...words.map((w) => w.length));
  for (let w = width - 1; w >= longest; w -= 1) {
    const l = greedy(w);
    if (l.length > best.length) break;
    best = l;
  }
  return best.join("\n");
}

/**
 * Run a command and return its stdout as bytes (a raw frame to measure).
 * @param {string} bin @param {string[]} args
 * @returns {Promise<Buffer>}
 */
function runBytes(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    /** @type {Buffer[]} */
    const out = [];
    let err = "";
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok(Buffer.concat(out)) : fail(new Error(`${bin} exited ${code}: ${err}`))));
  });
}

/**
 * Run a command and return its last stderr (loudnorm prints its own measurement there).
 * @param {string} bin @param {string[]} args
 * @returns {Promise<string>}
 */
function runStderr(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err = (err + d).slice(-20000); });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok(err) : fail(new Error(`${bin} exited ${code}: ${err.split("\n").slice(-6).join("\n")}`))));
  });
}

/**
 * B2: the window a clip may use, proven free of black before the renderer frames it.
 *
 * A Wikimedia WebM can carry black frames inside it (run 46346019218: 39.5 s and 64 s) that no thumbnail
 * ever showed. The probe looks at the exact window the shot will cut (`sourceIn`, the shot's own length)
 * and moves the in-point to the next clean stretch; the answer is cached per (clip, in-point, length) so
 * a re-render of the same shot costs nothing.
 * @param {{ src: string, at: number, need: number, ffmpeg: string, cacheDir: string, sentence?: string, noBest?: boolean }} o
 * @returns {Promise<{ start: number, moved: boolean, clean: boolean, problem: string, probed: boolean }>}
 */
/** Real archive film hosts, whose old transfers carry their own black matte. */
const ARCHIVE_FILM = /^https:\/\/(?:[a-z0-9-]+\.)?(?:archive\.org|nasa\.gov|wikimedia\.org|dvidshub\.net)\//i;
/** An in-point at least this far in comes from a part of a long archive film (the timeline's own rule never starts past 3 s). */
const FILM_PART_FROM = 20;
// Imported here, not in the block at the top, so this change does not collide with other work on that line.
import { windowPicker } from "./clip-probe.mjs";
const pickWindow = windowPicker({ find: bestWindow });
async function blackGuardedWindow(o) {
  const key = hash({ clip: o.src, at: Math.round(o.at * 100) / 100, need: Math.round(o.need * 100) / 100, rule: 4, said: String(o.sentence ?? "").slice(0, 200) });
  const file = join(o.cacheDir, `black-${key}.json`);
  if (existsSync(file)) {
    try { return JSON.parse(readFileSync(file, "utf8")); } catch { /* a broken cache line is probed again */ }
  }
  // Box 8 (BIG-17 Part 2): the seconds that show the shot's own words, found by looking at the clip (OpenCLIP, one frame a
  // second); the in-point the timeline wrote stays when the clip cannot be read, and the log says so.
  let at = o.at;
  if (o.sentence && !o.noBest) {
    // An in-point far into a clip is a part of a long archive film the picture step chose by that part's own frame
    // (engine/src/film-media.mjs filmParts): the best window is looked for around it, a minute at most.
    const part = o.at >= FILM_PART_FROM;
    const best = await pickWindow({ file: o.src, seconds: o.need, sentence: o.sentence, ffmpeg: o.ffmpeg, python: process.env.ZUPONA_RANK_PYTHON || "python3", ...(part ? { from: Math.max(0, o.at - 10), maxFrames: 60 } : {}) });
    if (best !== null) at = best;
  }
  const win = await safeClipWindow({ file: o.src, at, need: o.need, ffmpeg: o.ffmpeg });
  try { writeFileSync(file, JSON.stringify(win)); } catch { /* a cache that cannot be written only costs a probe */ }
  return win;
}

/** A clip shorter than its shot is slowed to fit only down to this share of real speed (0.6x); shorter still, its last frame is held. */
export const CLIP_STRETCH_MIN = 0.6;

/** Add one shot's counters to the film's. @param {any} to @param {any} from */
function addCounts(to, from) {
  for (const [k, v] of Object.entries(from ?? {})) {
    if (Array.isArray(v)) to[k] = [...(to[k] ?? []).filter((/** @type {any} */ e) => k !== "exposure" || !v.some((/** @type {any} */ x) => x.at === e.at)), ...v];
    else if (typeof v === "number" && (v || k in to)) to[k] = (to[k] ?? 0) + v;
  }
}

/** A picture the owner or the creator gave keeps its own colour: they chose it as it is. @param {any} v */
const ownColour = (v) => v.licence === OWNER_LICENCE || v.licence === OWN_MEDIA_LICENCE;

/** Ease out (cubic): fast start, soft landing, as a motion designer keys a grow. @param {number} x */
const easeOut = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

/**
 * Run tasks with at most `limit` at a time.
 * @template T @param {T[]} items @param {number} limit @param {(item: T, index: number) => Promise<void>} fn
 */
async function pool(items, limit, fn) {
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next; next += 1; await fn(items[i], i); } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
}

/**
 * A file a plan named by the absolute path of the machine that made it, found again inside this run folder
 * (run/illustrations, run/own, run): the render parts work on other machines, where the run folder is ./run.
 * Null when this folder does not hold it.
 * @param {string} named @param {string} [cwd]
 * @returns {string | null}
 */
export function localInRun(named, cwd = process.cwd()) {
  const name = basename(String(named ?? ""));
  if (!name) return null;
  for (const dir of [join(cwd, "run", "illustrations"), join(cwd, "run", "own"), join(cwd, "run")]) {
    const file = join(dir, name);
    if (existsSync(file)) return file;
  }
  return null;
}

/** The name a downloaded picture has in the cache; pictures keep their extension, so ffmpeg reads them as images. @param {string} url */
export function clipFileName(url) {
  const ext = /\.(jpe?g|png|webp|tiff?)(?:$|[?#])/i.exec(new URL(url).pathname)?.[1]?.toLowerCase() ?? "mp4";
  return hash(url) + "." + ext;
}

/**
 * The same stock clip in its next smaller size ("" when there is none): Pixabay keeps every clip as large, medium and small,
 * and a 435 MB 4K file (film 721: five shots lost it) has a 267 MB copy that is still sharper than the film.
 * @param {string} url
 */
export function smallerStockFile(url) {
  const m = /^(https:\/\/cdn\.pixabay\.com\/video\/.+)_(large|medium)\.mp4$/.exec(String(url));
  return m ? `${m[1]}_${m[2] === "large" ? "medium" : "small"}.mp4` : "";
}

/**
 * Download a clip once into the cache.
 * @param {string} url @param {string} dir
 */
export async function downloadClip(url, dir, limits = DOWNLOAD_LIMITS) {
  // AI scenes and other local clips are used where they are.
  if (!/^https?:\/\//i.test(url)) {
    const local = url.startsWith("file://") ? fileURLToPath(url) : url;
    if (existsSync(local)) return local;
    // A picture made inside a run (a labelled illustration, render/asset-rank/rerank.mjs) carries the path of the
    // machine that made it; on the render machines the run folder sits at ./run, so the file is found by its own
    // name there before the shot falls back to a text card.
    const inRun = localInRun(local);
    if (inRun) return inRun;
    throw new Error(`Local clip not found: ${local}`);
  }
  // A picture this run harvested itself is in its own folder (scripts/run-bank.mjs).
  const harvested = runBankFile(url);
  if (harvested) return harvested;
  const file = join(dir, clipFileName(url));
  if (existsSync(file)) return file;
  return politely(new URL(url).host, async () => {
    if (existsSync(file)) return file;
    // A download that failed once in this process is not tried again: every later shot that needs it would pay the
    // whole wait again (run 51131939625: three parts sat 37-49 minutes on one archive.org clip).
    const known = failedDownloads.get(file);
    if (known) throw known;
    let lastError;
    const deadline = Date.now() + limits.totalMs;
    const maxBytes = limits.maxBytes ?? MAX_CLIP_BYTES;
    /** The first part of an over-limit clip; null when it is on disk, else the reason it is not. @param {string} address @param {unknown} why @param {number} [totalBytes] */
    const partialOrWhy = async (address, why, totalBytes = 0) => {
      try {
        await partialClip(address, file, { maxBytes, totalBytes, stallMs: limits.stallMs, deadline, ffmpeg: limits.ffmpeg });
        return null;
      } catch (error) {
        return new Error(`${why instanceof Error ? why.message : why}; its first part could not be fetched either (${error instanceof Error ? error.message.slice(0, 200) : error})`);
      }
    };
    let from = url;
    for (let attempt = 0; attempt < DOWNLOAD_ATTEMPTS && Date.now() < deadline; attempt += 1) {
      // Cut on silence, not on length: a slow server that keeps sending is let finish, within one total for all tries.
      const abort = new AbortController();
      const stop = (/** @type {string} */ why) => abort.abort(new Error(why));
      let stall = setTimeout(stop, limits.stallMs, "the download stalled");
      const total = setTimeout(stop, Math.max(1, deadline - Date.now()), "the download took too long");
      const alive = () => { clearTimeout(stall); stall = setTimeout(stop, limits.stallMs, "the download stalled"); };
      try {
        const res = await fetch(from, { redirect: "follow", headers: { "user-agent": DOWNLOAD_UA }, signal: abort.signal });
        alive();
        if (!res.ok) {
          const err = /** @type {Error & { wait?: number }} */ (new Error(`HTTP ${res.status} for ${url}`));
          // A busy archive (429, 503) says how long to wait; otherwise wait longer each time.
          if (res.status === 429 || res.status === 503) err.wait = retryAfterSeconds(res.headers.get("retry-after")) ?? Math.min(120, 5 * 2 ** attempt);
          else if (res.status === 404 || res.status === 410) { lastError = err; break; }
          throw err;
        }
        // An archive master of several GB (seen: 3.6 GB) takes many minutes and cannot be held whole: only its first part is kept (partialClip).
        const bytes = Number(res.headers.get("content-length"));
        if (bytes > maxBytes) {
          await res.body?.cancel();
          lastError = new Error(`the file is ${Math.round(bytes / 1e6)} MB, over the ${maxBytes / 1e6} MB limit`);
          const less = smallerStockFile(from); if (less) { from = less; continue; }
          // Only the part a shot can use, within the same guards (Key Bridge run 52627899324: a 683 MB film of the event was dropped
          // whole and a text card opened the film): ffmpeg reads the address and keeps the clip's first part, picture only, stream copied.
          lastError = await partialOrWhy(from, lastError, bytes);
          if (!lastError) return file;
          break;
        }
        // M4: an error page saved under a picture's name is not a picture; the file is streamed to disk with a size cap
        // (a server that sends no length is cut at the cap too), never held whole in memory.
        const type = notMediaType(res.headers.get("content-type"));
        if (type) { await res.body?.cancel(); lastError = new Error(`the server answered ${type}, not a picture or clip`); break; }
        await streamToFile(res, file + ".part", maxBytes, alive);
        renameSync(file + ".part", file);
        return file;
      } catch (error) {
        lastError = error;
        // A server that sends no length and runs past the cap: the same first part, read again by ffmpeg.
        if (/** @type {any} */ (error)?.overCap) { lastError = await partialOrWhy(from, error); if (!lastError) return file; break; }
        if (/** @type {any} */ (error)?.fatal) break;
        const wait = /** @type {any} */ (error)?.wait ?? 2 ** attempt;
        await new Promise((r) => setTimeout(r, Math.min(wait * 1000, Math.max(0, deadline - Date.now()))));
      } finally {
        clearTimeout(stall);
        clearTimeout(total);
      }
    }
    failedDownloads.set(file, lastError);
    throw lastError;
  });
}

/** The marker beside a cached clip of which only the first part was fetched: `{ seconds, bytes }`. @param {string} file */
export const partialMarker = (file) => `${file}.partial`;

/**
 * How many seconds of a cached clip are on disk when only its first part was fetched (partialClip), else null.
 * @param {string} file @returns {number | null}
 */
export function partialSeconds(file) {
  try {
    const m = JSON.parse(readFileSync(partialMarker(file), "utf8"));
    return Number.isFinite(Number(m?.seconds)) ? Number(m.seconds) : null;
  } catch { return null; }
}

/**
 * Whether a shot that plays `need` seconds from `at` fits inside a clip of which only the first part is on disk: a whole file
 * (no marker) always does. Pure on the marker. @param {string} file @param {number} at @param {number} need
 */
export function partialCovers(file, at, need) {
  const seconds = partialSeconds(file);
  return seconds === null || Number(at) + Number(need) <= seconds + 0.25;
}

/**
 * A clip over the size limit, fetched only as far as the limit allows: ffmpeg reads the address itself (seeking by HTTP Range where
 * the server allows it) and keeps the picture of the clip's first part, stream copied, never re-encoded, until the file reaches the
 * limit (-fs). Matroska holds any codec the source has. Every in-point stays where it was (the file starts at the clip's own 0 s),
 * so a shot inside the part plays exactly as planned; one past it fetches its own seconds (clipWindow), and only when those cannot
 * be read does the next picture take it. The same silence guard and the same total time as a whole download. Writes `file` and its marker; throws on failure.
 * @param {string} url @param {string} file @param {{ maxBytes?: number, totalBytes?: number, stallMs?: number, deadline?: number, ffmpeg?: string }} [o]
 * @returns {Promise<{ seconds: number | null, bytes: number }>}
 */
export async function partialClip(url, file, o = {}) {
  const ffmpeg = o.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg";
  // ffmpeg stops a little past -fs (its write buffer, then the container's index): the stop is set under the limit, and checked after.
  const cap = Math.max(65536, Math.floor((o.maxBytes ?? MAX_CLIP_BYTES) * 0.95) - 65536);
  const until = o.deadline ?? Date.now() + DOWNLOAD_LIMITS.totalMs;
  const part = `${file}.part`;
  mkdirSync(dirname(file), { recursive: true });
  const net = /^https?:/i.test(url) ? ["-user_agent", DOWNLOAD_UA, "-rw_timeout", String(Math.round((o.stallMs ?? DOWNLOAD_LIMITS.stallMs) * 1000))] : [];
  // -fs alone overshoots on a fast source (ffmpeg's muxer queue runs ahead of the bytes written: 800 KB kept for a 612 KB stop), so
  // the stop is first set in seconds, from the clip's own length and size: the share of its seconds that fits under the limit.
  /** ffmpeg under the download's own clock; resolves with its last words, rejects on a failure. @param {string[]} a @param {boolean} [any] */
  const ff = (a, any = false) => new Promise((ok, fail) => {
    const p = spawn(ffmpeg, a, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    const timer = setTimeout(() => { p.kill("SIGKILL"); fail(new Error("the first part took too long")); }, Math.max(1000, until - Date.now()));
    p.stderr.on("data", (d) => { err = (err + d).slice(-6000); });
    p.on("error", (e) => { clearTimeout(timer); fail(e); });
    p.on("close", (code) => { clearTimeout(timer); code === 0 || any ? ok(err) : fail(new Error(`ffmpeg exited ${code}: ${err.trim().split("\n").slice(-2).join(" ")}`)); });
  });
  const head = Number(o.totalBytes) > 0 ? await ff(["-hide_banner", ...net, "-i", url, "-t", "0", "-f", "null", "-"], true).catch(() => "") : "";
  const d = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(String(head));
  const whole = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : null;
  const upTo = whole && Number(o.totalBytes) > cap ? Math.max(1, Math.floor((whole * cap) / Number(o.totalBytes) * 0.9 * 100) / 100) : null;
  const args = ["-v", "error", "-y", ...net, "-i", url, "-map", "0:v:0", "-an", "-sn", "-dn", "-c", "copy", ...(upTo ? ["-t", String(upTo)] : []), "-fs", String(cap), "-f", "matroska", part];
  try {
    await ff(args);
    const bytes = existsSync(part) ? statSync(part).size : 0;
    if (bytes < 1024) throw new Error("ffmpeg kept nothing of it");
    if (bytes > (o.maxBytes ?? MAX_CLIP_BYTES)) throw new Error(`the first part is ${Math.round(bytes / 1e6)} MB, still over the limit`);
    const seconds = await clipDuration({ file: part, ffmpeg });
    if (!(Number(seconds) > 0)) throw new Error("the first part has no length that can be read");
    renameSync(part, file);
    writeFileSync(partialMarker(file), JSON.stringify({ url, seconds, bytes }));
    return { seconds, bytes };
  } catch (error) {
    try { unlinkSync(part); } catch { /* nothing to remove */ }
    throw error;
  }
}

/** The address a partly fetched clip was read from (its marker), else null. @param {string} file @returns {string | null} */
export function partialSource(file) {
  try {
    const m = JSON.parse(readFileSync(partialMarker(file), "utf8"));
    return typeof m?.url === "string" && m.url ? m.url : null;
  } catch { return null; }
}

/**
 * The seconds one shot plays of a clip over the size limit, when they lie past the first part on disk (partialClip): ffmpeg seeks the
 * address (HTTP Range) to just before the in-point and keeps only the shot's own seconds, with a little room on either side for the
 * black-window search, picture only. They are encoded near-losslessly: a stream copy can only start on a keyframe, which would move
 * the in-point by up to several seconds and put another moment on screen. Cached beside the part, one file per window. Returns the
 * file and where the asked in-point sits inside it. Throws when the window cannot be read or the clip ends before the shot.
 * @param {string} url @param {string} near the cached part (the window file goes beside it) @param {number} at the shot's in-point
 * @param {number} need the seconds the shot plays @param {{ ffmpeg?: string, stallMs?: number, totalMs?: number, lead?: number, tail?: number }} [o]
 * @returns {Promise<{ file: string, at: number }>}
 */
export async function clipWindow(url, near, at, need, o = {}) {
  const ffmpeg = o.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg";
  const lead = Math.round(Math.min(Math.max(0, Number(at) || 0), o.lead ?? 2) * 100) / 100;
  const start = Math.round((Math.max(0, Number(at) || 0) - lead) * 100) / 100;
  const span = Math.round((lead + Math.max(0.2, Number(need) || 0) + (o.tail ?? 6)) * 100) / 100;
  const file = `${near}.w${start.toFixed(2)}+${span.toFixed(2)}.mkv`;
  if (existsSync(file)) return { file, at: lead };
  const fetchWindow = async () => {
    if (existsSync(file)) return { file, at: lead };
    mkdirSync(dirname(file), { recursive: true });
    const part = `${file}.part`;
    const net = /^https?:/i.test(url) ? ["-user_agent", DOWNLOAD_UA, "-rw_timeout", String(Math.round((o.stallMs ?? DOWNLOAD_LIMITS.stallMs) * 1000))] : [];
    const args = ["-v", "error", "-y", ...net, "-ss", String(start), "-i", url, "-t", String(span), "-map", "0:v:0", "-an", "-sn", "-dn",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "12", "-pix_fmt", "yuv420p", "-f", "matroska", part];
    try {
      await new Promise((ok, fail) => {
        const p = spawn(ffmpeg, args, { stdio: ["ignore", "ignore", "pipe"] });
        let err = "";
        const timer = setTimeout(() => { p.kill("SIGKILL"); fail(new Error("the shot's seconds took too long")); }, o.totalMs ?? 5 * 60_000);
        p.stderr.on("data", (d) => { err = (err + d).slice(-6000); });
        p.on("error", (e) => { clearTimeout(timer); fail(e); });
        p.on("close", (code) => { clearTimeout(timer); code === 0 ? ok(undefined) : fail(new Error(`ffmpeg exited ${code}: ${err.trim().split("\n").slice(-2).join(" ")}`)); });
      });
      const seconds = existsSync(part) && statSync(part).size >= 1024 ? await clipDuration({ file: part, ffmpeg }) : null;
      if (!(Number(seconds) > 0)) throw new Error("ffmpeg kept nothing of the shot's seconds");
      if (Number(seconds) < lead + Number(need) - 0.25) throw new Error(`the clip ends ${(Number(seconds) - lead).toFixed(1)} s after the in-point and the shot plays ${Number(need).toFixed(1)} s`);
      renameSync(part, file);
      return { file, at: lead };
    } catch (error) {
      try { unlinkSync(part); } catch { /* nothing to remove */ }
      throw error;
    }
  };
  return /^https?:/i.test(url) ? politely(new URL(url).host, fetchWindow) : fetchWindow();
}

/** M4: a content type that can never be a picture or a clip (an error page, JSON, XML); empty when it may be one. @param {string | null} v */
export function notMediaType(v) {
  const t = String(v ?? "").split(";")[0].trim().toLowerCase();
  return /^(text\/|application\/(json|xml|xhtml\+xml|javascript))/.test(t) ? t : "";
}

/**
 * M4: write a response body to a file as it arrives; over `cap` bytes the file is removed and it throws.
 * @param {Response} res @param {string} file @param {number} cap @param {() => void} [onData] called as bytes arrive
 */
export async function streamToFile(res, file, cap, onData) {
  if (!res.body) throw new Error("the answer has no body");
  const out = createWriteStream(file);
  // Settles once, when the file is written and closed or when writing it failed, however early: a full disk used to leave the wait for
  // "drain" or "close" unanswered for ever, with nothing left to keep the process alive, and a plan ended in the middle (exit 13).
  const written = finished(out);
  written.catch(() => {});
  let n = 0;
  try {
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      onData?.();
      n += value.length;
      if (n > cap) { await reader.cancel(); throw Object.assign(new Error(`the file is over the ${cap / 1e6} MB limit`), { fatal: true, overCap: true }); }
      if (!out.write(value)) await Promise.race([new Promise((r) => out.once("drain", r)), written]);
      if (out.errored) await written;
    }
    out.end();
    await written;
    return n;
  } catch (e) {
    out.destroy();
    await written.catch(() => {});
    try { unlinkSync(file); } catch { /* nothing to remove */ }
    throw e;
  }
}

/** Archives ask for a User-Agent that names the tool (Wikimedia answers 429 to anonymous bulk downloads). */
const DOWNLOAD_UA = "ZuponaStudio/1.0 (documentary renderer; https://github.com/sayedmuntasim3-cmd/ai.x.com)";
const DOWNLOAD_ATTEMPTS = 7;
/** Silence that ends one try, and the most all tries of one file may take together. */
const DOWNLOAD_LIMITS = { stallMs: 60_000, totalMs: 15 * 60_000 };
/** @type {Map<string, unknown>} files whose download failed for good in this process */
const failedDownloads = new Map();
/** Larger clips are fetched only as far as this (partialClip): one shot never needs more. */
const MAX_CLIP_BYTES = 400e6;
/** Hosts that throttle bulk downloads get one download at a time, with a short gap. */
const POLITE_HOSTS = /(^|\.)(wikimedia\.org|wikipedia\.org|loc\.gov|si\.edu|artic\.edu|archive\.org)$/i;
const POLITE_GAP_MS = 400;
/** @type {Map<string, Promise<unknown>>} */
const hostQueues = new Map();

/**
 * Run fn for host; for a throttling archive, one at a time per host.
 * @template T @param {string} host @param {() => Promise<T>} fn @returns {Promise<T>}
 */
export function politely(host, fn) {
  if (!POLITE_HOSTS.test(host)) return fn();
  const before = hostQueues.get(host) ?? Promise.resolve();
  const run = before.then(fn, fn);
  hostQueues.set(host, run.then(() => new Promise((r) => setTimeout(r, POLITE_GAP_MS)), () => new Promise((r) => setTimeout(r, POLITE_GAP_MS))));
  return run;
}

/** Seconds from a Retry-After header (a number of seconds or an HTTP date), capped at 5 minutes. @param {string | null} v */
export function retryAfterSeconds(v, now = Date.now()) {
  if (!v) return null;
  const n = Number(v);
  const s = Number.isFinite(n) ? n : (Date.parse(v) - now) / 1000;
  return Number.isFinite(s) && s >= 0 ? Math.min(300, Math.ceil(s)) : null;
}

/**
 * @typedef {import("../engine/src/timeline.mjs").Timeline} Timeline
 * oneTrack: the voice system's path: one recording is the whole narration, laid from 0:00, never sped up,
 *   slowed, cut or re-ordered (the timeline was built on its own word times); per-scene voice is ignored.
 * @typedef {{ timeline: Timeline, workDir: string, outFile: string, oneTrack?: { file: string }, voice?: Record<string, string>, music?: Record<string, string>, sfx?: Record<string, string>, fetchClip?: (url: string) => Promise<string>, fontFile?: string, concurrency?: number, ffmpeg?: string, ffprobe?: string, log?: (line: string) => void, part?: { index: number, count: number }, joinParts?: string[], edits?: any[], craft?: any, agentsPlan?: any[], lock?: import("../engine/src/topic-lock.mjs").TopicLock | null, guard?: boolean, canonical?: boolean, planFile?: string, deferredWords?: import("../engine/src/voice-moments.mjs").Word[], bank?: any[] }} RenderOptions
 *   edits: the Edit Director's plans (edit-C1.json ...), so the critic can say whether what the editor asked for reached the film.
 */

/**
 * The Edit Director's moves on one shot as one zoompan filter: each punch-in
 * pushes the frame 12% in over a tenth of a second and holds to the end of the
 * shot (two add up); a shake is 0.4 s of decaying jitter with a little zoom,
 * so the frame's edge never shows. "" when the shot has neither.
 * @param {{ frames: number, punchIns?: number[], shakes?: number[] }} v @param {number} width @param {number} height @param {number} fps
 */
/**
 * A card of words without a picture behind it no longer sits on one flat colour: a soft light drifts slowly across
 * the house's dark green (phase 4, 17 Dec). Drawn small and blown up with a blur, so it costs about as much as the
 * flat card; the pattern comes from the shot's id, so no two cards in a row look the same; a light moving grain
 * keeps the dark from banding. It stays dark: the words keep their contrast, and the critic still counts it as a
 * card on a dark field (it is no picture).
 * @param {string} id @param {number} width @param {number} height @param {number} fps
 * @returns {{ input: string[], filters: string[] }}
 */
export function livingCard(id, width, height, fps) {
  let seed = 7;
  for (const ch of String(id ?? "")) seed = (seed * 31 + ch.charCodeAt(0)) % 100000;
  const w = Math.max(16, Math.round(width / 10));
  const h = Math.max(9, Math.round(height / 10));
  return {
    input: ["-f", "lavfi", "-i", `gradients=s=${w}x${h}:r=${fps}:c0=0x0a100d:c1=0x26392e:c2=0x0a100d:c3=0x3b301b:n=4:speed=0.006:type=linear:seed=${seed}`],
    filters: [`gblur=sigma=6`, `scale=${width}:${height}:flags=bicubic`, `noise=alls=3:allf=t`, "setsar=1"],
  };
}

/** How far a card that is one still drawing pushes in over its whole shot (a slow camera, never a jump). */
export const CARD_DRIFT = 0.045;
/** How far a clip whose own footage stands still is pushed in over its shot. */
const HELD_PUSH = 0.07;

/**
 * The Edit Director's punch-ins and shakes as one zoompan, with `drift` (0 = none) as a slow push under them.
 * @param {{ frames: number, punchIns?: number[], shakes?: number[] }} v @param {number} width @param {number} height @param {number} fps @param {number} [drift]
 */
export function editMotion(v, width, height, fps, drift = 0) {
  const { punches, shakes } = editFrames(v, fps);
  if (!punches.length && !shakes.length && !drift) return "";
  const ramp = Math.max(1, Math.round(fps * 0.1));
  const decay = Math.max(2, Math.round(fps * 0.4));
  const punch = punches.map((p) => `clip((on-${p})/${ramp},0,1)`).join("+") || "0";
  const shake = shakes.map((s) => `clip(1-(on-${s})/${decay},0,1)*gte(on,${s})`).join("+") || "0";
  // A push this slow needs a plate twice the frame, or the picture steps from pixel to pixel.
  const push = drift > 0 ? `+${drift}*on/${Math.max(1, v.frames)}` : "";
  return `${drift > 0 ? `scale=${2 * width}:${2 * height}:flags=bicubic,` : ""}zoompan=z='1${push}+0.12*(${punch})+0.05*(${shake})':x='iw/2-(iw/zoom/2)+iw*0.012*(${shake})*sin(on*1.9)':y='ih/2-(ih/zoom/2)+ih*0.012*(${shake})*cos(on*2.3)':d=1:s=${width}x${height}:fps=${fps}`;
}

/** The frames of a shot's punch-ins and shakes that fall inside it. @param {{ frames: number, punchIns?: number[], shakes?: number[] }} v @param {number} fps */
function editFrames(v, fps) {
  const at = (/** @type {number[] | undefined} */ list) => (list ?? []).map((s) => Math.round(s * fps)).filter((f) => f >= 0 && f < v.frames);
  return { punches: at(v.punchIns), shakes: at(v.shakes) };
}
/** @param {{ frames: number, punchIns?: number[], shakes?: number[] }} v @param {number} fps */
function editMotionCount(v, fps) {
  const f = editFrames(v, fps);
  return { punchIns: f.punches.length, shakes: f.shakes.length };
}

/** Where a focus zoom heads, as a share of the free width and height. */
const FOCUS = { left: [0, 0.5], right: [1, 0.5], top: [0.5, 0], bottom: [0.5, 1], center: [0.5, 0.5] };

/**
 * How a still photo moves: a focus zoom pushes 16% toward the part the Edit
 * Director names (the face, the document's line, the crowd on the left); a
 * print drifts in gently; otherwise push, pull and pan take turns.
 * @param {string | undefined} focus @param {boolean} print @param {number} i @param {number} n frames
 * @param {import("../engine/src/motion.mjs").Move} [move]
 */
export function stillMove(focus, print, i, n, move) {
  const f = focus ? FOCUS[/** @type {keyof typeof FOCUS} */ (focus)] : null;
  if (f) return `zoompan=z='1+${print ? 0.1 : 0.16}*${easeExpr("inOut", n)}':x='(iw-iw/zoom)*${f[0]}':y='(ih-ih/zoom)*${f[1]}'`;
  if (print) return `zoompan=z='1.02+0.05*${easeExpr("inOut", n)}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
  // The move decided for the scene (engine/src/motion.mjs), eased; older timelines without one keep the rota.
  if (move) return moveFilter(move, n);
  const moves = [
    `zoompan=z='1+0.09*on/${n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`,
    `zoompan=z='1.09-0.09*on/${n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`,
    `zoompan=z='1.08':x='(iw-iw/zoom)*on/${n}':y='ih/2-(ih/zoom/2)'`,
  ];
  return moves[i % moves.length];
}

/**
 * A light leak into the scene: a warm glow sweeps across the frame and fades,
 * over its first 0.7 s (added light, like film exposed at the edge).
 * @param {number} seconds the shot's length
 */
export function lightLeak(seconds) {
  const d = Math.min(0.7, seconds / 3).toFixed(3);
  const glow = `exp(-(pow(X-W*(-0.3+1.6*T/${d}),2)+pow((Y-H*0.38)*1.3,2))/pow(W*0.38,2))*190*sin(PI*min(T,${d})/${d})`;
  return ["format=gbrp", `geq=r='min(255,r(X,Y)+${glow})':g='min(255,g(X,Y)+0.62*${glow})':b='min(255,b(X,Y)+0.22*${glow})':enable='lt(t,${d})'`, "format=yuv420p"];
}

/**
 * A glitch transition drawn in the shot itself: three short bursts of torn
 * colour channels (rgbashift) under digital noise, over its first 0.3 s.
 * @param {number} seconds the shot's length @param {number} height
 */
export function glitchIn(seconds, height) {
  const d = Math.min(0.3, seconds / 3);
  const s = Math.max(2, Math.round(height * 0.012));
  const a = (d / 3).toFixed(3);
  const b = ((2 * d) / 3).toFixed(3);
  const e = d.toFixed(3);
  return [
    `rgbashift=rh=-${s}:bh=${s}:enable='lt(t,${a})'`,
    `rgbashift=rh=${s}:gv=${Math.ceil(s / 2)}:bh=-${s}:enable='between(t,${a},${b})'`,
    `rgbashift=rh=-${2 * s}:bv=${s}:enable='between(t,${b},${e})'`,
    `noise=alls=48:allf=t:enable='lt(t,${e})'`,
  ];
}

/** The picture under a card's words: thin type (a quote, a title) needs it darker than bold kinetic type, or white shirts eat the letters. @param {string} template */
export const underWords = (template) => ["quote", "counter", "chapter"].includes(template) ? "colorlevels=romax=0.5:gomax=0.5:bomax=0.5,eq=saturation=0.8" : "eq=brightness=-0.2:saturation=0.8";

/**
 * Whether a designed card is drawn see-through over the picture chosen to sit behind it (kinetic type, date stamps, quotes,
 * counters and titles: a few words, the rest of the frame empty; Teton 727 showed three quotes and "60,900 feet" on black with their picture unused). @param {{ template?: string } | null} designed @param {any} v
 */
export const overItsPicture = (designed, v) => Boolean(designed && ["kinetic", "datestamp", "quote", "counter", "chapter"].includes(String(designed.template)) && v?.backdrop && v.style !== "paper");

/**
 * The zoom between two shots: the last frame pushes in and clears over the next shot, which is already playing. ffmpeg's own
 * `zoomin` runs on into a few pixels of the middle: blocks, black over a dark middle (the Teton film of 23 Dec 2026, 18 zooms, 418.5 s).
 * @param {{ width: number, height: number, fps: number, duration: number }} o inputs: 0 the last frame looped, 1 the shot
 */
export function zoomThrough({ width, height, fps, duration }) {
  const d = duration.toFixed(3), z = `(1+0.7*pow(t/${d},1.5))`;
  const side = (/** @type {number} */ n) => `'2*trunc(${n}*${z}/2)'`;
  return `[0]fps=${fps},scale=w=${side(width)}:h=${side(height)}:eval=frame,crop=${width}:${height},setsar=1,settb=AVTB,format=yuva420p,fade=t=out:st=${(duration * 0.4).toFixed(3)}:d=${(duration * 0.6).toFixed(3)}:alpha=1[a];`
    + `[1]fps=${fps},format=yuv420p,setsar=1,settb=AVTB[b];[b][a]overlay=eof_action=pass:format=yuv420`;
}

/** The transitions drawn from the previous shot's last frame (step 1b); `push` is zoomThrough, the rest are ffmpeg's. */
const XFADE = Object.freeze({ whip: ["slideleft", 0.25], slide: ["smoothleft", 0.4], zoom: ["push", 0.35], iris: ["circleopen", 0.5], wipe: ["smoothup", 0.45], blur: ["hblur", 0.4] });

/**
 * One part of a chunked render: a run of whole shots, the parts about equal in frames. Parts meet on shot
 * boundaries, so joining their pictures with concat (-c copy) gives the same stream as one render.
 * @param {{ frames: number }[]} video @param {number} index (0-based) @param {number} count
 * @returns {{ start: number, end: number, frames: number }}
 */
export function partRange(video, index, count) {
  if (!Number.isInteger(count) || count < 1 || !Number.isInteger(index) || index < 0 || index >= count) throw new Error(`Part ${index + 1}/${count} is not a valid part.`);
  const total = video.reduce((n, v) => n + v.frames, 0);
  // Part k starts at the first shot whose start reaches k/count of the film.
  const startOf = (/** @type {number} */ k) => {
    if (k === 0) return 0;
    if (k >= count) return video.length;
    let frames = 0;
    for (let i = 0; i < video.length; i += 1) { if (frames >= (total * k) / count) return i; frames += video[i].frames; }
    return video.length;
  };
  const start = startOf(index);
  const end = Math.max(start, startOf(index + 1));
  return { start, end, frames: video.slice(start, end).reduce((n, v) => n + v.frames, 0) };
}

/**
 * The one gain step that brings a measured master to -14 LUFS, or null when it is within 0.5 LU (or unmeasured).
 * A limiter is added only when the gain would lift the true peak above -1.2 dBTP.
 * @param {{ integratedLufs: number | null, truePeakDbtp: number | null }} master
 * @returns {{ gain: number, af: string } | null}
 */
export function loudnessFix(master) {
  if (master.integratedLufs === null || !Number.isFinite(master.integratedLufs)) return null;
  // On target but peaking above -1 dBTP (one-pass loudnorm and the AAC encoder can overshoot): a limiter alone,
  // 2 dB under full scale so the encoded true peak lands under -1 (a 3-minute test film came out at -0.8 dBTP).
  if (Math.abs(master.integratedLufs + 14) <= 0.5) return master.truePeakDbtp !== null && master.truePeakDbtp > -1 ? { gain: 0, af: `alimiter=limit=${Math.pow(10, -2 / 20).toFixed(4)}:level=disabled` } : null;
  const gain = Math.round((-14 - master.integratedLufs) * 100) / 100;
  const peak = (master.truePeakDbtp ?? -99) + gain;
  return { gain, af: peak > -1.2 ? `volume=${gain}dB,alimiter=limit=${Math.pow(10, -1.5 / 20).toFixed(4)}:level=disabled` : `volume=${gain}dB` };
}

/** Whether a still carries one tint only (a toned black-and-white print). Not readable: yes, as before this was measured. @param {string} file @param {string} ffmpeg */
export async function oneTint(file, ffmpeg = "ffmpeg") {
  const rgb = await new Promise((ok) => execFile(ffmpeg, ["-v", "error", "-i", file, "-vf", "scale=64:64:flags=area,format=rgb24", "-frames:v", "1", "-f", "rawvideo", "-"], { encoding: "buffer", maxBuffer: 1 << 20 }, (e, out) => ok(e ? new Uint8Array(0) : out)));
  const rest = colourBesidesTint(/** @type {Uint8Array} */ (rgb));
  return !Number.isFinite(rest) || (rest <= ONE_TINT && printTint(/** @type {Uint8Array} */ (rgb)));
}

/**
 * Whether a still has enough in it to be shown: a scanned report page with a line or two of text on grey paper is not a picture.
 * Measured on a 64x64 grey thumbnail: the spread of brightness and the share of dark ink. (The Hyatt bank: 27 of 42 report pages are
 * text-only or near-empty: spread under 25 and under 0.5 % ink; every photograph and drawn figure is above both.)
 * @param {Uint8Array | Buffer} gray 64*64 grey bytes @returns {{ ok: boolean, why: string }}
 */
export function pageContent(gray) {
  const n = gray?.length ?? 0;
  if (n < 64) return { ok: true, why: "not measured" };
  let sum = 0; for (let i = 0; i < n; i += 1) sum += gray[i];
  const mean = sum / n;
  let v = 0, ink = 0; for (let i = 0; i < n; i += 1) { v += (gray[i] - mean) ** 2; if (gray[i] < 110) ink += 1; }
  const spread = Math.sqrt(v / n), inkShare = (ink / n) * 100;
  return spread < 25 && inkShare < 0.5 ? { ok: false, why: `spread ${spread.toFixed(1)}, ink ${inkShare.toFixed(1)} %` } : { ok: true, why: "" };
}

/**
 * W6 long-film loop reminders (engine/src/loop-reminders.mjs): wherever 3 minutes pass with no question on screen, the narration's own real
 * question is shown again as a lower-third over the picture already there (the shot's `title`). Never a new card, so the card share is untouched.
 * Needs the run's open-loops ledger (o.loops); NO_LOOP_REMINDERS=1 turns it off.
 * @param {any} t the timeline @param {any} o the render options @param {(line: string) => void} log
 */
export async function applyLoopReminders(t, o, log) {
  if (o.loopReminders === false || process.env.NO_LOOP_REMINDERS || !Array.isArray(o.loops) || !o.loops.length) return;
  try {
    const { loopReminders, reminderOverlays } = await import("../engine/src/loop-reminders.mjs");
    const duration = Number(t.durationSeconds) || t.video.reduce((m, /** @type {any} */ v) => Math.max(m, Number(v.end) || 0), 0);
    const marks = t.video.filter((/** @type {any} */ v) => v.type === "card" && v.boss === "hold-loop").map((/** @type {any} */ v) => Number(v.start));
    const reminders = loopReminders({ loops: o.loops, duration, marks });
    if (!reminders.length) return;
    const r = reminderOverlays(t.video, reminders);
    t.video.splice(0, t.video.length, ...r.video);
    log(`loop reminders: ${r.placed.length} question(s) shown again as lower-thirds (${r.skipped.length} without a plain picture near them)`);
  } catch (error) { log(`loop reminders skipped: ${error instanceof Error ? error.message.slice(0, 160) : error}`); }
}

/**
 * Source lines (engine/src/source-lines.mjs): "SOURCE: J. DAVID ROGERS" or "AS OF 2026" where the voice cites nobody or says
 * "today" and a page this run opened names the finder or says the same now. Saved on the plan for the scorecard.
 * @param {any} t the timeline @param {any} o the render options @param {(line: string) => void} log
 */
export async function applySourceLines(t, o, log) {
  if (!o.sourcePack || !o.sourceAgents?.length || !t.captions?.length) return;
  try {
    const { sourceLines, placeSourceLines } = await import("../engine/src/source-lines.mjs");
    const { captionSentences } = await import("../engine/src/screen-beats.mjs");
    const r = placeSourceLines(t.video, sourceLines({ agents: o.sourceAgents, sentences: captionSentences(t.captions), pack: o.sourcePack }));
    t.video.splice(0, t.video.length, ...r.video);
    /** @type {any} */ (t).sourceLines = r.placed;
    if (r.placed.length) log(`Source lines: ${r.placed.map((x) => `${x.at.toFixed(0)} s "${x.text}" (${x.evidence})`).join("; ")}.`);
  } catch (error) { log(`source lines skipped: ${error instanceof Error ? error.message.slice(0, 160) : error}`); }
}

/**
 * Screen beats (engine/src/screen-beats.mjs): the stake by 33 s, a re-hook every 32 s through the first three minutes, each question
 * asked and closed on screen, and one takeaway line at the end, all as lower-thirds in the voice's own words over pictures already
 * there. Runs after the picture passes that turn planned cards back into pictures. NO_SCREEN_BEATS=1 turns it off.
 * @param {any} t the timeline @param {any} o the render options @param {(line: string) => void} log
 */
export async function applyScreenBeats(t, o, log) {
  if (o.screenBeats === false || process.env.NO_SCREEN_BEATS || !t.captions?.length) return;
  try {
    const { screenBeats } = await import("../engine/src/screen-beats.mjs");
    const duration = Number(t.durationSeconds) || t.video.reduce((m, /** @type {any} */ v) => Math.max(m, Number(v.end) || 0), 0);
    const r = screenBeats({ video: t.video, captions: t.captions, loops: Array.isArray(o.loops) ? o.loops : [], duration });
    t.video.splice(0, t.video.length, ...r.video);
    /** @type {any} */ (t).screenBeats = { placed: r.placed, skipped: r.skipped, closed: r.closed };
    log(`Screen beats: ${r.placed.length} line(s) of the voice over pictures (${r.placed.slice(0, 4).map((x) => `${x.at.toFixed(0)} s ${x.kind} "${x.text.slice(0, 40)}"`).join("; ")}); ${r.skipped.length} not placed.`);
  } catch (error) { log(`screen beats skipped: ${error instanceof Error ? error.message.slice(0, 160) : error}`); }
}

/**
 * W6 hook picture floor (engine/src/hook-pictures.mjs): the first 30 s are never a wall of cards. Cards become the strongest picture the
 * bank has (photo > figure > mechanism > fact-free tagged illustration). Runs after the visual editor and W13's strategy; NO_HOOK_FLOOR=1 turns it off.
 * @param {any} t the timeline @param {any} o the render options @param {(line: string) => void} log
 */
export async function applyHookFloor(t, o, log) {
  if (o.hookFloor === false || process.env.NO_HOOK_FLOOR) return;
  try {
    const { hookPictureFloor } = await import("../engine/src/hook-pictures.mjs");
    const isFigure = (/** @type {any} */ e) => /^figure\b|\bfig\.? ?\d|\b(nist|nbs)\b|report/i.test(String(e?.title ?? ""));
    const real = (o.bank ?? []).filter((/** @type {any} */ e) => e?.url && e.origin !== "owner-library");
    const narration = (/** @type {number} */ a, /** @type {number} */ b) => (t.captions ?? []).filter((/** @type {any} */ c) => c.start < b && c.end > a).map((/** @type {any} */ c) => c.text).join(" ");
    const r = hookPictureFloor(t.video, { photos: real.filter((/** @type {any} */ e) => !isFigure(e)), figures: real.filter(isFigure), ai: o.bankAi ?? [], narrationAt: narration });
    if (!r.changes.length && !r.unfixed.length) return;
    t.video.splice(0, t.video.length, ...r.video);
    log(`hook picture floor: cards in the first 30 s ${Math.round(r.before.share * 100)}% -> ${Math.round(r.after.share * 100)}% (${r.changes.length} card(s) became pictures, ${r.unfixed.length} had nothing to replace them)`);
  } catch (error) { log(`hook picture floor skipped: ${error instanceof Error ? error.message.slice(0, 160) : error}`); }
}

/**
 * Cold open on the disaster itself (engine/src/cold-open.mjs, winning edge 5): the first picture shot shows the film's own real
 * footage of the failure, just before the later shot's window. Runs after the hook floor; NO_COLD_OPEN=1 turns it off.
 * @param {any} t the timeline @param {any} o the render options @param {(line: string) => void} log
 */
export async function applyColdOpen(t, o, log) {
  if (o.coldOpen === false || process.env.NO_COLD_OPEN) return;
  if (t.video[0] && cinemaOf(t.video[0])) { log("cold open: the film opens on the filmed reconstruction of the event."); await applyOpeningStamp(t, log); return; }
  try {
    const { coldOpen } = await import("../engine/src/cold-open.mjs");
    const narration = (/** @type {number} */ a, /** @type {number} */ b) => (t.captions ?? []).filter((/** @type {any} */ c) => c.start < b && c.end > a).map((/** @type {any} */ c) => c.text).join(" ");
    const r = coldOpen(t.video, { narrationAt: narration, moments: o.moments });
    if (!r.change) log(`cold open: not used (${r.why})`);
    else {
      t.video.splice(0, t.video.length, ...r.video);
      if (r.change.moments) {
        log(`cold open: the film opens on the event's own moments: ${r.change.moments.map((m) => `${m.id} at ${m.start.toFixed(1)} s <- ${m.moment}${m.at !== undefined ? ` (${m.at} s into its film)` : ""}`).join("; ")}`);
        const maps = r.change.moments.filter((m) => m.mapTo !== undefined);
        if (maps.length) log(`cold open: ${maps.map((m) => (m.mapTo ? `the map at ${m.id} moved to ${m.mapTo}, after the line that tells the event` : `the map at ${m.id} gave its seconds to the event (no later picture free)`)).join("; ")}`);
      } else log(`cold open: ${r.change.id} now shows the real footage of the disaster from ${r.change.climax} (at ${Math.round(r.change.at)} s), from ${r.change.sourceIn} s into the clip`);
    }
  } catch (error) { log(`cold open skipped: ${error instanceof Error ? error.message.slice(0, 160) : error}`); }
  await applyOpeningStamp(t, log);
}

/**
 * The first picture names the film's subject and the voice's date on a plate (engine/src/cold-open.mjs openingStamp).
 * NO_OPENING_STAMP=1 turns it off. @param {any} t @param {(line: string) => void} log
 */
export async function applyOpeningStamp(t, log) {
  if (process.env.NO_OPENING_STAMP) return;
  try {
    const { openingStamp, OPEN_STAMP } = await import("../engine/src/cold-open.mjs");
    const { plateSubject } = await import("../engine/src/cold-open.mjs");
    const titled = (t.video ?? []).find((/** @type {any} */ v) => v.shotType === "title" && String(v.text ?? "").trim());
    // The film's own topic names the subject; a chapter card's sentence never does (31 Dec: three wrong plates).
    const topic = [(t.video ?? []).find((/** @type {any} */ v) => v.filmTopic)?.filmTopic, process.env.TOPIC, t.title].find((x) => String(x ?? "").trim());
    const title = plateSubject({ topic: String(topic ?? ""), titleText: String(titled?.text ?? "") });
    const narration = (t.captions ?? []).filter((/** @type {any} */ c) => Number(c.start) < OPEN_STAMP.saidWithin).map((/** @type {any} */ c) => c.text).join(" ");
    const plate = openingStamp(t.video, { title, narration });
    if (plate) log(`opening plate: "${plate}" on the first picture`);
  } catch (error) { log(`opening plate skipped: ${error instanceof Error ? error.message.slice(0, 160) : error}`); }
}

/**
 * The title card right after the cold open, by 40 s, with a sound hit (engine/src/opening-title.mjs). Run after every pass that turns
 * cards into pictures, so the card the shot plan placed, or the one put here, is what the film shows. Johnstown (run 52797326835) and
 * Challenger (run 52811123447) lost theirs on the way and showed the first title at 175 s and 497 s. NO_OPENING_TITLE=1 turns it off.
 * @param {any} t @param {(line: string) => void} log
 */
export async function applyOpeningTitle(t, log) {
  if (process.env.NO_OPENING_TITLE) return null;
  try {
    const { openingTitle, titleSubject } = await import("../engine/src/opening-title.mjs");
    const subject = titleSubject(t.video, { topic: [process.env.TOPIC, process.env.FILM_TOPIC, t.topic].find((x) => String(x ?? "").trim()) });
    if (!Array.isArray(t.sfx)) t.sfx = [];
    const r = openingTitle(t.video, { subject, captions: t.captions ?? [], sfx: t.sfx, fps: t.fps });
    if (r.placed) log(`opening title: "${r.placed.subject}" at ${r.placed.at.toFixed(1)} s for ${r.placed.seconds.toFixed(1)} s on ${r.placed.from}${r.placed.split ? " (its first seconds; the picture plays on after it)" : ""}, with a sound hit`);
    else if (r.already === null || r.already > 40) log(`opening title: none placed (${r.why})`);
    return r;
  } catch (error) { log(`opening title skipped: ${error instanceof Error ? error.message.slice(0, 160) : error}`); return null; }
}

/**
 * W13 visual editor on a timeline: no full page of text on screen (crop to the figure or the narrated line, highlighted), a returning
 * big photo in a new framing. Run on the one canonical plan (guardTimeline), so the parts, the join and the critic all see the same crops.
 * @param {Timeline} t @param {any} o render options @param {{ fetchClip: (url: string) => Promise<string>, ffmpeg: string, ffprobe: string, log: (l: string) => void, warnings: string[], stats: any }} ctx
 */
export async function applyVisualEdit(t, o, ctx) {
  const { fetchClip, ffmpeg, ffprobe, log, warnings, stats } = ctx;
  // What the repair already refused (a blank page, an off-topic picture, a press page) stays refused: this pass gave 20 such
  // shots of Deepwater run 51534959760 their refused picture back.
  const bad = ctx.bad ?? new Set();
  const usableBank = (o.bank ?? []).filter((/** @type {any} */ e) => !bad.has(String(e?.url ?? e?.mediaUrl ?? "")));
  // W13 photo-poor strategy (engine/src/photo-poor.mjs): real photo > report figure > mechanism > map > owner AI illustration (tagged, "Illustration") >
  // kinetic type; no 3 of one kind in a row, AI at most 30 % and never for a line that claims a person or a fact.
  if (o.visualEdit !== false && o.strategy !== false && !process.env.NO_PHOTO_POOR) {
    try {
      const { applyStrategy } = await import("../engine/src/photo-poor.mjs");
      const isFigure = (/** @type {any} */ e) => /^figure\b|\bfig\.? ?\d|\b(nist|nbs)\b|report/i.test(String(e?.title ?? ""));
      const real = usableBank.filter((/** @type {any} */ e) => e?.url && e.origin !== "owner-library");
      const narration = (/** @type {number} */ a, /** @type {number} */ b) => (t.captions ?? []).filter((c) => c.start < b && c.end > a).map((c) => c.text).join(" ");
      const r = applyStrategy(t.video, { photos: real.filter((/** @type {any} */ e) => !isFigure(e)), figures: real.filter(isFigure), ai: o.bankAi ?? [], people: o.people ?? [], narrationAt: narration });
      t.video.splice(0, t.video.length, ...r.video);
      const m = (/** @type {any} */ x) => `${x.plainCards} plain cards, longest run ${x.longestSameKindRun}, AI ${x.aiShare}%`;
      log(`photo-poor strategy: ${m(r.before)} -> ${m(r.after)} (${r.changes.length} shots re-chosen)`);
      /** @type {any} */ (stats).photoPoor = { before: r.before, after: r.after, changes: r.changes.length };
      /** @type {any} */ (t).aiIllustrations = r.video.filter((/** @type {any} */ v) => v.ai).length;
    } catch (error) { warnings.push(`photo-poor strategy skipped: ${error instanceof Error ? error.message.slice(0, 160) : error}`); }
  }
  if (o.visualEdit !== false && !process.env.NO_VISUAL_EDIT) {
    try {
      const { probePicture } = await import("../local/doc-probe.mjs");
      const { editVisuals, visualMeasure, visualGate } = await import("../engine/src/visual-editor.mjs");
      /** @type {Record<string, any>} */ const facts = {};
      for (const v of t.video) if (v.type === "clip" && v.still && v.url && !facts[v.url]) { try { facts[v.url] = await probePicture(await fetchClip(v.url), { ffmpeg, ffprobe }); } catch { /* unprobed picture stays as it is */ } }
      const narrationAt = (/** @type {number} */ a, /** @type {number} */ b) => (t.captions ?? []).filter((c) => c.start < b && c.end > a).map((c) => c.text).join(" ");
      const before = visualMeasure(t.video, facts);
      const edited = editVisuals(t.video, { facts, narrationAt });
      t.video.splice(0, t.video.length, ...edited.video);
      // A crop is measured on one picture: it remembers which, so a later swap (named people, a hold, a repair round) never cuts the
      // same box out of another picture (dropFraming in drawShot).
      for (const v of t.video) if (v.crop && v.url) v.cropOf = String(v.url);
      // The full pages it could not fix (a 2nd page inside 45 s, the rest of a 4 s page, a picture back inside 60 s) get another real
      // picture. A run of photographs is left alone: swapping a photo for a photo keeps the run, and on a film of photographs it
      // re-chose 280 of 280 shots away from the pictures the eyes had picked for their lines.
      const force = new Set(edited.needSwap);
      if (force.size) {
        const urlOf = new Map(t.video.map((/** @type {any} */ v) => [String(v.id), v.url]));
        const swapped = repairEmptyShots(t.video, { force, noReturns: true, extra: usableBank, bad, refuse: (/** @type {string} */ u) => Boolean(facts[u]?.textHeavy) || Boolean(ctx.refuse?.(u)), ...(o.lock ? { accept: (/** @type {any} */ c) => topicLocked(c, o.lock ?? null).ok } : {}), captions: t.captions, title: String(t.title ?? "") });
        for (const v of t.video) if (urlOf.has(String(v.id)) && urlOf.get(String(v.id)) !== v.url) dropFraming(v);
        /** @type {any} */ (stats).visualSwaps = swapped.changes.filter((c) => force.has(String(c.id))).length;
      }
      const after = visualMeasure(t.video, facts);
      const gate = visualGate(after);
      log(`visual editor: full text pages ${before.fullTextPages} -> ${after.fullTextPages}, framings/min ${before.framingsPerMinute} -> ${after.framingsPerMinute}, longest same-kind run ${after.longestSameKindRun}, ${(/** @type {any} */ (stats).visualSwaps ?? 0)} of ${force.size} shot(s) got another picture${gate.ok ? "" : " (gate: " + gate.problems.join("; ") + ")"}`);
      /** @type {any} */ (stats).visualEditor = { before, after, gate, needSwap: edited.needSwap, changes: edited.changes.length };
    } catch (error) { warnings.push(`visual editor skipped: ${error instanceof Error ? error.message.slice(0, 160) : error}`); }
  }
}

/**
 * Phase 4 on a timeline: every number on screen lands on the word that says it; the hit on the cut moves with it.
 * Shared by the repair pass (guardTimeline) and the join that has no canonical plan (BOSS 12, run 50322966865: an
 * auto-fix round joined without the plan and "12 billion gallons" came back 1.6 s before its word, sync 10 -> 6).
 * @param {any} t @param {(line: string) => void} log @returns {number} the graphics moved
 */
export function applyLandNumbers(t, log) {
  const said = (t.captions ?? []).flatMap((/** @type {any} */ c) => (c.words ?? []).map((/** @type {any} */ w) => ({ start: Number(w.start), end: Number(w.end), text: String(w.text ?? "") })));
  const ln = landNumbers(t.video, said, { fps: t.fps });
  for (const m of [...ln.moved, ...ln.rippled, ...ln.folded]) for (const e of /** @type {any[]} */ (t.sfx ?? [])) if (Math.abs(Number(e.start) - m.from) <= 0.1) { const d = m.to - m.from; e.start = Math.round((Number(e.start) + d) * 1000) / 1000; if (Number.isFinite(Number(e.end))) e.end = Math.round((Number(e.end) + d) * 1000) / 1000; } // the hit on the cut moves with it
  if (ln.moved.length) log(`Numbers on the word: ${ln.moved.length} number graphic(s) moved onto the second they are said (${ln.moved.slice(0, 4).map((m) => `${m.id} ${m.from}->${m.to} s`).join(", ")}); ${ln.kept} already on it; ${ln.rippled.length} shot(s) beside them slid to make room.`);
  if (ln.folded.length) log(`Numbers on the word: ${ln.folded.length} doubled number graphic(s) folded into the shot that says it (${ln.folded.map((m) => m.id).join(", ")}).`);
  return ln.moved.length;
}

/**
 * The film's effects settled once on the finished plan (engine/src/timeline.mjs settleEffects): the collapse has its boom, hits
 * sit 8 s apart, none on a spoken number. Runs at the end of the repair pass, so the shakes on impacts follow it, and again
 * in the join, where a settled list comes back unchanged. A Quran film has no effects and is left alone.
 * @param {any} t @param {(line: string) => void} log
 */
export function applySettledEffects(t, log) {
  const words = (t.captions ?? []).flatMap((/** @type {any} */ c) => (c.words ?? []).map((/** @type {any} */ w) => ({ start: Number(w.start), end: Number(w.end), text: String(w.text ?? "") })));
  if (!words.length || !(t.sfx ?? []).some((/** @type {any} */ e) => e.kind !== "bed")) return;
  const hit = impactMoment(t);
  const before = sfxViolations(t.sfx, words).length;
  t.sfx = settleEffects(t.sfx, words, t.video, { collapseAt: hit?.at ?? null, duration: t.durationSeconds });
  const after = sfxViolations(t.sfx, words).length;
  if (before !== after) log(`Effects settled: ${before} -> ${after} against the rules${hit ? `; the collapse is at ${hit.at.toFixed(1)} s (${hit.why})` : ""}.`);
}

/**
 * The film's last picture leaves over about a second (three of four real films of 20-21 Dec 2026 stopped dead on a bright picture).
 * A shot that already fades, or that is black, is left alone. @param {any[]} video @param {number} fps @returns {boolean}
 */
export function closeSoftly(video, fps) {
  const last = video?.at?.(-1);
  if (!last || last.type === "black" || Number(last.fadeOut) > 0) return false;
  last.fadeOut = Math.round(Math.min(1.2, Number(last.frames) / fps / 3) * 1000) / 1000;
  return true;
}

/**
 * J1/J2: no empty shot. Every picture is downloaded and decoded BEFORE any shot is drawn; the ones that cannot be
 * used are replaced by another on-topic picture from the film's bank, the mechanism diagram, or a designed text
 * card with the spoken words (engine/src/blank-shots.mjs). A picture that does not name the film's subject
 * (topic-lock.json) is refused the same way.
 *
 * It is exported because the picture repair must happen ONCE, on the one canonical timeline, and not again inside
 * each render part: a part that repairs its own slices and a join that repairs nothing write two different stories
 * (Hyatt run 47777311874: 116 cards in the saved timeline for a picture the parts had already fixed).
 * @param {Timeline} t
 * @param {{ clipDir: string, fetchClip?: (url: string) => Promise<string>, lock?: import("../engine/src/topic-lock.mjs").TopicLock | null, log?: (line: string) => void, ffmpeg?: string }} o
 */
export async function guardTimeline(t, o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const log = o.log ?? (() => {});
  // A newspaper page is never lent from the bank: holds, backdrops and fills copied three 1928 pages onto 24 shots of the St. Francis
  // plan (the pools never asked). A shot that had one on a line about the news keeps it (render/press-pages.mjs).
  // The drawings with their own words (`says`) are no filler: they come last, by the words alone.
  const wholeBank = (o.bank ?? []).filter((/** @type {any} */ e) => !isPressPage(e) && !e?.says);
  const drawings = (o.bank ?? []).filter((/** @type {any} */ e) => e?.says);
  // Another structure's picture (`elsewhere`) is in no shared pool: only the line matcher may give it, to a line that names the place.
  if (o.bank) o = { ...o, bank: wholeBank.filter((/** @type {any} */ e) => !e.elsewhere) };
// J1: no empty shot. Every picture is downloaded and decoded BEFORE any shot is drawn; the ones that cannot be used (missing, over
// the size limit, not decodable) are replaced by another on-topic picture from the film's bank, the mechanism diagram, or a designed
// text card with the spoken words (engine/src/blank-shots.mjs). Hyatt film 477c6f27 had 35 blank frames from one 416 MB clip.
  const dlPre = o.fetchClip ?? ((/** @type {string} */ url) => downloadClip(url, o.clipDir));
  // D1/bank quality: the bank's own pictures are probed too (the fill draws from them), and a page with next to nothing on it is not a picture.
  const urls = [...new Set([...t.video.filter((/** @type {any} */ v) => v.type === "clip" && v.url).map((/** @type {any} */ v) => String(v.url)), ...((o.bank ?? []).map((/** @type {any} */ e) => String(e?.url ?? e?.mediaUrl ?? "")).filter(Boolean)), ...(o.libraryPicks ?? o.bankAi ?? []).filter((/** @type {any} */ e) => e?.for && e.url).map((/** @type {any} */ e) => String(e.url)), ...(loadOrdered()?.first ?? [])])];
  /** @type {Set<string>} */
  const bad = new Set();
  /** @type {Map<string, string>} */
  const why = new Map();
  // The plan's own minutes, so a slow one says where they went (run 51131939625: 11.5 silent minutes here).
  let since = Date.now();
  const minutes = () => { const m = ((Date.now() - since) / 60_000).toFixed(1); since = Date.now(); return m; };
  // The critic's own picture rules (render/picture-faults.mjs) are asked of every still before it is planned: a picture the
  // critic would call black, tilted or small inside a border is unusable here, so the bank fill gives the shot another one
  // (Key Bridge run 52627899324: 7 "black" stretches and 6 tilted shots, every one a bank photograph that passed the looser
  // checks below). The owner's own pictures are never refused: they are his choice.
  const ownUrls = new Set([
    ...t.video.filter((/** @type {any} */ v) => v.licence === OWNER_LICENCE || v.licence === OWN_MEDIA_LICENCE || v.fileHash || v.coldOpen).map((/** @type {any} */ v) => String(v.url)),
    ...(o.bank ?? []).filter((/** @type {any} */ e) => e?.origin === "owner-library").map((/** @type {any} */ e) => String(e?.url ?? e?.mediaUrl ?? "")),
  ]);
  const faultsOn = String(process.env.ZUPONA_PICTURE_FAULTS ?? "on").toLowerCase() !== "off";
  await pool(urls, 4, async (url) => {
    try {
      const f = await dlPre(url);
      const still = /\.(jpe?g|png|webp|tiff?)(?:$|[?#])/i.test(new URL(url, "file:///x").pathname);
      await run(ffmpeg, ["-v", "error", "-i", f, ...(still ? [] : ["-t", "1"]), "-frames:v", "1", "-f", "null", "-"]);
      if (still) {
        const raw = await new Promise((ok, fail) => execFile(ffmpeg, ["-v", "error", "-i", f, "-vf", "scale=64:64:flags=area,format=gray", "-frames:v", "1", "-f", "rawvideo", "-"], { encoding: "buffer", maxBuffer: 1 << 20 }, (e, out) => (e ? fail(e) : ok(out))));
        const verdict = pageContent(raw);
        if (!verdict.ok) throw new Error(`a blank page (${verdict.why})`);
        const small = await grayOf(f, { ffmpeg });
        if (tiltedStrip(small.gray, small.w, small.h)) throw new Error("a tilted strip on black");
        if (faultsOn && !ownUrls.has(url)) {
          const fault = await stillFaults(f, { ffmpeg, gray: small });
          if (fault.why) throw new Error(fault.why);
        }
      }
    } catch (error) {
      bad.add(url);
      why.set(url, String(error instanceof Error ? error.message : error).slice(0, 120));
    }
  });
  log(`Plan time: ${urls.length} picture(s) downloaded and opened in ${minutes()} min (${bad.size} unusable).`);
  // Stage 3: every picture on screen is measured for real detail; a blurred clip or a still too small to save gives way to a sharp
  // spare of its own shot (a tiny still with none is refused like a broken one). Soft stills are sharpened later by the upscaler.
  if (String(process.env.ZUPONA_SHARP_SWAP ?? "on").toLowerCase() !== "off") {
    try {
      /** @type {any} */ (t).sharpness = await sharpSwap(t.video, { fps: Number(t.fps) || 30, bank: o.bank ?? [], fetch: dlPre, measure: (f, at) => detailOf(f, { ffmpeg, at }), bad, why, log });
    } catch (error) { log(`Sharpness: not measured (${error instanceof Error ? error.message.slice(0, 160) : error}).`); }
    log(`Plan time: sharpness measured in ${minutes()} min.`);
  }
  // J2: a picture that does not name the film's subject (topic-lock.json, written by local/voice-film.mjs) is refused the same way.
  const lockOff = [];
  const onTopic = (/** @type {any} */ c) => { const r = topicLocked(c, o.lock ?? null); return r.ok || namesTheSite(c, o.lock, r.why); };
  if (o.lock) {
    /** @type {Map<string, any>} */
    const by = new Map();
    for (const v of t.video) if (v.type === "clip" && v.url && /^https?:/i.test(String(v.url)) && !/\/api\/banks\//.test(String(v.url))) {
      const e = by.get(String(v.url)) ?? { titles: new Set(), page: v.sourcePageUrl };
      if (v.sourceTitle) e.titles.add(String(v.sourceTitle));
      by.set(String(v.url), e);
    }
    for (const [url, e] of by) if (!onTopic({ title: [...e.titles].join(" "), sourcePageUrl: e.page })) { bad.add(url); lockOff.push(url); why.set(url, "off-topic picture"); }
  }
  const subjectText = String(t.video.find((/** @type {any} */ v) => v.filmTopic)?.filmTopic || t.title || "");
  for (const v of t.video) if (v.type === "clip" && v.url && !bad.has(v.url) && unrelatedWalkwaySource(v, subjectText)) {
    bad.add(v.url); lockOff.push(v.url); why.set(v.url, "unrelated location or illustration");
  }
  // Footage of another kind of event (police shootout, combat, a game trailer) that the words around the shot never talk about is refused
  // even when no topic was typed and there is no lock (Teton run 50664149817: 9 of 26 moving shots were shootout/bodycam videos).
  {
    const near = (/** @type {number} */ a, /** @type {number} */ b) => (t.captions ?? []).filter((/** @type {any} */ c) => c.start < b + 15 && c.end > a - 15).map((/** @type {any} */ c) => c.text).join(" ");
    for (const v of t.video) {
      if (v.type !== "clip" || !v.url || !/^https?:/i.test(String(v.url)) || bad.has(String(v.url))) continue;
      const f = foreignEvent({ title: v.sourceTitle, sourcePageUrl: v.sourcePageUrl, url: v.url }, `${near(Number(v.start) || 0, Number(v.end) || 0)} ${t.title ?? ""}`);
      if (f.foreign) { bad.add(String(v.url)); lockOff.push(String(v.url)); why.set(String(v.url), `off-topic: ${f.why}`); }
    }
  }
  // A long shot is split first (a picture on a 10-second line becomes three cuts); the new parts are empty slots the bank fill takes.
  // Only as many new slots as the film's usable pictures can fill (each picture shows at most twice): the rest would be text cards.
  const usable = new Set((o.bank ?? []).map((/** @type {any} */ e) => String(e?.url ?? e?.mediaUrl ?? "")).filter((/** @type {string} */ u) => u && !bad.has(u)));
  const shownNow = t.video.filter((/** @type {any} */ v) => v.type === "clip" && v.url && !bad.has(String(v.url))).length;
  const emptyNow = emptyShots(t.video, bad).length;
  const slots = Math.max(0, usable.size * 2 + new Set(t.video.filter((/** @type {any} */ v) => v.type === "clip" && v.url && !bad.has(String(v.url))).map((/** @type {any} */ v) => String(v.url))).size * 2 - shownNow - emptyNow);
  { const sp = splitLongShots(t.video, { fps: t.fps, captions: t.captions, budget: slots }); if (sp.split.length) { t.video.splice(0, t.video.length, ...sp.video); log(`Shot split: ${sp.split.length} long shot(s) cut into ${sp.split.reduce((n, x) => n + x.parts, 0)} parts (${sp.split.slice(0, 3).map((x) => `${x.id}x${x.parts}`).join(", ")}).`); } }
  // What the film is about decides which drawings are true: an earth dam's cutaway never explains a concrete one.
  const film = { structure: String(/** @type {any} */ (t).visualPlan?.structure ?? "") || damMaterial((t.captions ?? []).map((/** @type {any} */ c) => String(c.text ?? "")).join(" ")), never: /** @type {any} */ (t).visualPlan?.never ?? [] };
  { const off = dropUntrueDrawings(t.video, film); if (off.length) log(`Drawings: ${off.length} taken off, not true for this structure (${film.structure}): ${off.slice(0, 5).join(", ")}.`); }
  const presetOf = t.video.map((/** @type {any} */ v) => v.graphic?.preset).find((/** @type {any} */ p) => p && p in PACK_MECH);
  const mech = presetOf ? { preset: String(presetOf), words: /** @type {any} */ (PACK_MECH)[presetOf].words } : null;
  const bankFile = o.bank ?? [];
  // A newspaper page is shown only where the voice speaks of the news (render/press-pages.mjs).
  const press = pressPagesToTheirLines(t.video, t.captions);
  if (press.emptied.length) log(`Newspaper pages: ${press.emptied.length} taken off lines that say nothing of the news (${press.emptied.slice(0, 4).join(", ")}).`);
  const repairOpts = { refuse: (/** @type {string} */ u) => press.pages.has(u) || isPressPage(bankFile.find((/** @type {any} */ e) => String(e?.url ?? e?.mediaUrl ?? "") === u)), bad, noReturns: true, yieldPlain: bankFile.length > 0, extra: bankFile, ...(o.lock ? { accept: (/** @type {any} */ c) => onTopic(c) } : {}), captions: t.captions, mech, title: String(t.title ?? "") };
  // The bank's pictures chosen for a line (local/bank-lines.mjs) sit down first; the repair below fills what is left.
  if (o.bankLines?.length) {
    const seated = seatBankOnLines(t.video, o.bankLines, wholeBank, { empty: emptyShots(t.video, bad), bad, refuse: repairOpts.refuse, accept: repairOpts.accept });
    log(`Bank by line: ${seated.length} empty shot(s) took the bank picture that fits their line (${seated.slice(0, 4).map((x) => x.id).join(", ")}).`);
  }
  // The owner's library pictures chosen for a line (local/library-lines.mjs) sit down after the bank's real ones (a real record beats an illustration) and before the repair, which leaves no shot empty.
  const mine = (o.libraryPicks ?? o.bankAi ?? []).filter((/** @type {any} */ e) => e?.for);
  { if (mine.length) {
    const seated = seatForLines(t.video, mine, { empty: emptyShots(t.video, bad), bad, narrationAt: (a, b) => spokenOver(t.captions, a, b) });
    log(`Owner library: ${seated.length} of ${mine.length} picture(s) chosen for a line sit on it (${seated.slice(0, 4).map((x) => x.id).join(", ")}).`); } }
  const fixed = repairEmptyShots(t.video, repairOpts);
  const sum = { unusablePictures: bad.size - lockOff.length, offTopicPictures: lockOff.length, emptyBefore: fixed.before, emptyAfter: fixed.after, returnsBefore: fixed.returnsBefore, returnsAfter: fixed.returnsAfter, repaired: fixed.to };
  /** @type {any} */ (t).blankShots = sum;
  // Cards are for a number or a quote: more than 15% plain text cards is a defect that blocks release (bossism masterGate: CARD SHARE).
  // D3: a shot no picture fits is drawn from its own words (timeline, date stamp, mechanism, number, report page) before it is counted as a text card.
  // The film's subject rides on every shot before anything is drawn from it (it was set only later, in renderFilm, so the fill
  // never knew the subject: a tower film got no tower drawing).
  { const topicText = drawingSubject(o.lock, (t.captions ?? []).map((/** @type {any} */ c) => String(c.text ?? "")).join(" "));
    for (const v of t.video) if (typeof v.filmTopic !== "string" || !v.filmTopic) /** @type {any} */ (v).filmTopic = topicText; }
  const drawn = designFill(t.video, { captions: t.captions, film });
  // The repeat cap holds the stand-ins (a fill's drawing at most twice, 60 s apart); the plan's designed mechanism cards are the explanation and
  // stay, unless the same drawing ran under 20 s before. A dropped shot becomes an empty slot and gets another picture or a card of its words.
  { const cap = capMechanisms(t.video); /** @type {any} */ (sum).mechanismCards = cap.kept; if (cap.demoted.length) { repairEmptyShots(t.video, repairOpts); log(`Mechanisms: ${cap.demoted.length} repeat(s) of a drawing given another picture (${[...new Set(cap.demoted.map((d) => d.preset))].join(", ")}); ${cap.kept.designed} designed + ${cap.kept.fill} fill card(s) kept, uses now ${JSON.stringify(cap.uses)}.`); /** @type {any} */ (sum).mechanismRepeatsReplaced = cap.demoted.length; } }
  if (drawn.designed.length) log(`Design fill: ${drawn.designed.length} text card(s) became designed graphics (${[...new Set(drawn.designed.map((d) => d.template))].join(", ")}).`);
  /** @type {any} */ (sum).designFilled = drawn.designed.length;
  // A beat with no picture of its own holds the picture just before it in a new framing and move, before it becomes a typed sentence.
  { const hp = holdPictureOverCards(t.video); if (hp.held.length) { log(`Held pictures: ${hp.held.length} text card(s) now hold the picture before them (${hp.held.slice(0, 4).map((h) => `${h.id}<-${h.from}`).join(", ")}).`); /** @type {any} */ (sum).cardsHeldOverPicture = hp.held.length; } }
  // A text card shows a whole phrase, never a cut piece of a sentence ("rods were arranged. Let's start with The").
  const whole = wholeCardText(t.video, t.captions);
  if (whole.fixed.length) log(`Card text: ${whole.fixed.length} cut fragment(s) now show the whole phrase (${whole.fixed.slice(0, 3).map((f) => `${f.id}: "${f.to.slice(0, 50)}"`).join("; ")}).`);
  /** @type {any} */ (sum).cardTextFixed = whole.fixed.length;
  if (whole.merged.length) log(`Card text: ${whole.merged.length} duplicate card(s) in a row merged into one held card (${whole.merged.slice(0, 4).map((m) => m.id).join(", ")}).`);
  /** @type {any} */ (sum).cardsMerged = whole.merged.length;
  // Mid-tier niche bar: a card of words is at most 7 words (the strongest run; the full sentence stays in `said`).
  { const sh = shortenCards(t.video); if (sh.shortened.length) log(`Card text: ${sh.shortened.length} long card(s) cut to their strongest run of at most 7 words.`); /** @type {any} */ (sum).cardsShortened = sh.shortened.length; }
  // The beats: a still held longer than ~6 s is cut into parts of the same picture (each its own move), then the visual editor gives every part
  // its own framing or document line. Footage and designed moments are not split.
  { const bs = beatSplit(t.video, { fps: t.fps, captions: t.captions }); if (bs.split.length) { t.video.splice(0, t.video.length, ...bs.video); log(`Beats: ${bs.split.length} held picture(s) cut into ${bs.split.reduce((n, x) => n + x.parts, 0)} parts (${bs.split.slice(0, 3).map((x) => `${x.id}x${x.parts}`).join(", ")}).`); /** @type {any} */ (sum).beatsSplit = bs.split.length; } }
  // The visual editor (W13, #362) on the one plan: documents cropped to the figure or the spoken line with a paper frame and a highlight; repeats reframed.
  await applyVisualEdit(t, o, { bad, refuse: repairOpts.refuse, fetchClip: dlPre, ffmpeg, ffprobe: o.ffprobe ?? "ffprobe", log, warnings: /** @type {any} */ (t).notes ?? [], stats: sum });
  await applyHookFloor(t, o, log);
  await applyColdOpen(t, { ...o, moments: acceptedMoments(o.moments, bad, subjectText) }, log);
  // A card of words sits on a blurred picture (the one beside it, else an unused bank picture), never on plain black.
  { const pool = [...(o.bank ?? []).filter((/** @type {any} */ e) => e?.url && e.origin !== "owner-library"), ...(o.bankAi ?? [])].filter((/** @type {any} */ e) => !bad.has(e.url) && (!o.lock || onTopic(e)));
    const bk = backdropCards(t.video, { pool }); const pictured = unphrasedToPictures(t.video, { pool });
    if (pictured.length) log(`Card text: ${pictured.length} card(s) with no whole phrase of 7 words or fewer play their picture instead of a cut sentence.`); log(`Card backdrops: ${bk.backed.length} of ${bk.plain} words-cards now sit on a blurred picture (${bk.bare} still on black).`); /** @type {any} */ (sum).cardBackdrops = { backed: bk.backed.length, plain: bk.plain, bare: bk.bare }; }
  await applyLoopReminders(t, o, log);
  // Phase 4: every number on screen lands on the word that says it, after every pass above has added or moved its graphics.
  /** @type {any} */ (sum).numbersLanded = applyLandNumbers(t, log);
  // W3 (BOSS 11): after every pass that adds a card (hook floor, loop reminders, the holding plan), the film laws for cards are applied to the plan
  // itself: a card of at most 7 words, never the same template twice in a row, never more than 2 designed cards back to back.
  { const cw = capCardWords(t.video); if (cw.shortened.length) log(`Card laws: ${cw.shortened.length} card(s) over 7 words cut to their strongest run (${cw.shortened.slice(0, 3).map((x) => x.id).join(", ")}).`); /** @type {any} */ (sum).cardsCapped = cw.shortened.length;
    const br = breakCardRuns(t.video); if (br.held.length) log(`Card laws: ${br.held.length} card(s) in a run now hold the picture beside them (${br.held.slice(0, 4).map((h) => `${h.id}<-${h.from}`).join(", ")}).`); /** @type {any} */ (sum).cardRunsBroken = br.held.length;
    const hp2 = holdPlainCards(t.video); if (hp2.held.length) log(`Card laws: ${hp2.held.length} sentence(s) alone on black now hold the picture beside them (${hp2.held.slice(0, 4).map((h) => `${h.id}<-${h.from}`).join(", ")}).`); /** @type {any} */ (sum).plainHeld = hp2.held.length; }
  // One picture never carries a run of held beats: past 9 s the next one takes another picture (render/card-laws.mjs spreadHolds).
  { const pool = (o.bank ?? []).filter((/** @type {any} */ e) => e?.url && !bad.has(e.url) && (!o.lock || onTopic(e)));
    const sh = spreadHolds(t.video, { pool, bad, captions: t.captions });
    if (sh.spread.length || sh.stuck.length) log(`Held runs: ${sh.spread.length} beat(s) past 9 s of one picture took another (${sh.spread.slice(0, 4).map((x) => x.id).join(", ")}); ${sh.stuck.length} found none free.`);
    /** @type {any} */ (sum).holdsSpread = sh.spread.length; /** @type {any} */ (sum).holdsStuck = sh.stuck.length; }
  // The opening keeps the winners' pace: about 6 cuts in the first 30 s, after every pass that may have added one (engine/src/hook-pace.mjs).
  // A held film clip plays on; it is never frozen on the file's first frame (engine/src/held-footage.mjs). Before the opening merges shots.
  { const on = playHeldFootage(t.video); if (on.length) log(`Held footage: ${on.length} clip(s) play on instead of freezing (${on.slice(0, 4).map((x) => `${x.id} from ${x.sourceIn} s`).join(", ")}).`); }
  { const hook = calmHook(t.video, { fps: t.fps, words: (t.captions ?? []).flatMap((/** @type {any} */ c) => c.words ?? []) });
    if (hook.given.length) {
      t.video.splice(0, t.video.length, ...hook.video);
      t.sfx = (t.sfx ?? []).filter((/** @type {any} */ e) => !(String(e.token).startsWith("AUTO-") && e.kind !== "bed" && hook.given.some((g) => Math.abs(Number(e.start) - g.at) <= 0.1)));
      log(`Opening pace: ${hook.before} -> ${hook.after} cuts in the first 30 s (${hook.given.map((g) => `${g.id} held by ${g.to}`).join(", ")}).`);
    }
    /** @type {any} */ (sum).hookCuts = hook.after; }
  // W3 round 2: the last word on pacing. Every pass above may have joined or re-timed a still (run 50332059096: a still held 7.47 s against the 6 s law);
  // a still over the split limit is cut into beats of the same picture once more. Idempotent: nothing at or under 6 s is touched.
  { const last = beatSplit(t.video, { fps: t.fps, captions: t.captions }); if (last.split.length) { t.video.splice(0, t.video.length, ...last.video); log(`Beats (final pass): ${last.split.length} still(s) over ${SPLIT_OVER} s cut into parts (${last.split.slice(0, 3).map((x) => `${x.id}x${x.parts}`).join(", ")}).`); /** @type {any} */ (sum).beatsFinal = last.split.length; } }
  applySettledEffects(t, log);
  const repicked = String(process.env.ZUPONA_KEEP_SHOTS ?? "").split(",").filter(Boolean);
  /** @type {Map<string, number | null>} */
  const fileSeconds = new Map();
  const duration = async (/** @type {string} */ url) => { if (!fileSeconds.has(url)) fileSeconds.set(url, await dlPre(url).then((file) => clipDuration({ file, ffmpeg })).catch(() => null)); return fileSeconds.get(url) ?? null; };
  for (const v of t.video) if (v.type === "clip" && v.url && !v.still && isVideoUrl(v.url)) await duration(v.url);
  { const jw = joinWeakShots(t.video, { fps: t.fps, keep: repicked, lengths: fileSeconds }); if (jw.joined.length) { keepSceneCuts(t.video, jw.video); t.video.splice(0, t.video.length, ...jw.video); log(`Weak or repeated pictures given to the shot before: ${jw.joined.length}.`); } }
  { const ex = explainWeakShots(t.video, { captions: t.captions, points: /** @type {any} */ (t).mapPoints, keep: repicked, film }); if (ex.drawn.length) { t.video.splice(0, t.video.length, ...ex.video); log(`Weak or repeated pictures drawn as explanations: ${ex.drawn.length} (${[...new Set(ex.drawn.map((d) => d.template))].join(", ")}).`); } }
  { const nd = drawNumbers(t.video, { fps: t.fps, keep: repicked }); if (nd.drawn.length) { t.video.splice(0, t.video.length, ...nd.video); log(`Numbers drawn as what they count: ${nd.drawn.length} (${nd.drawn.slice(0, 5).map((d) => d.text).join(", ")}).`); } }
  { const np = varyNumberPairs(t.video, { keep: repicked }); if (np.drawn.length) log(`Number cards back to back: ${np.drawn.length} drawn as a callout (${np.drawn.slice(0, 4).join(", ")}).`); }
  // After every pass that holds a picture: one picture never stays on for minutes (St. Francis run 51416961984: one house for 107 s).
  { const lh = limitHolds(t.video, { bank: o.bank ?? [], bad, captions: t.captions, ...(o.lock ? { accept: (/** @type {any} */ c) => onTopic(c) } : {}) });
    if (lh.changed.length) log(`Held pictures: ${lh.changed.length} held shot(s) given another picture; the longest time on one still ${lh.longest.before} -> ${lh.longest.after} s.`);
    /** @type {any} */ (sum).longestHold = lh.longest; }
  // A picture of the days after (a protest, a clean-up, a bird ward) leaves the lines that speak of something else (Deepwater run 51461947355).
  // Cards of words stay within the house limit (T8, 3 %): at 10 % a replay of Deepwater 726 went from 3 to 43 of 408.
  { const ap = afterPicturesToTheirLines(t.video, { bank: o.bank ?? [], bad, captions: t.captions, keep: repicked, cards: Math.max(0, Math.floor(t.video.length * 0.03) - plainCardShare(t.video).plain), ...(o.lock ? { general: (/** @type {any} */ c) => generalThings(c, o.lock ?? null), accept: (/** @type {any} */ c) => onTopic(c) } : {}) });
    if (ap.changed.length || ap.kept.length) log(`Days after: ${ap.changed.length} picture(s) of the days after taken off other lines (${ap.changed.slice(0, 4).map((x) => `${x.id} ${x.kind}`).join(", ")}); ${ap.kept.length} stayed, nothing better free.`);
    /** @type {any} */ (sum).daysAfter = { changed: ap.changed.length, kept: ap.kept.length }; }
  // Last: every pass that changes a picture has run, so this is what is on screen. A second showing takes a picture not yet shown.
  { const fp = freshPictures(t.video, { bank: wholeBank, lines: o.bankLines ?? [], bad, refuse: repairOpts.refuse, accept: repairOpts.accept, captions: t.captions, keep: repicked });
    log(`Fresh pictures: ${fp.repeats} showing(s) of a picture already shown; ${fp.repeats - fp.left} took one not yet shown that fits the line (${fp.changed.filter((c) => c.by === "line").length} shot(s) by what it shows, ${fp.changed.filter((c) => c.by === "words").length} by its title), ${fp.left} kept: nothing fitting was free.`);
    /** @type {any} */ (sum).freshPictures = { repeats: fp.repeats, left: fp.left, changed: fp.changed }; }
  // After it, only for the third and later showings the bank could not replace: the owner's library picture made for that line.
  if (mine.length) { const said = (/** @type {number} */ a, /** @type {number} */ b) => (t.captions ?? []).filter((/** @type {any} */ c) => c.start < b && c.end > a).map((/** @type {any} */ c) => c.text).join(" ");
    const r = replaceRepeats(t.video, mine, { bad, names: filmNames((t.captions ?? []).map((/** @type {any} */ c) => String(c.text ?? ""))), narrationAt: said, keep: repicked });
    log(`Owner library repeats: ${r.over} showing(s) past the second within 600 s; ${r.changed.length} shot(s) took a library picture made for their line.`); /** @type {any} */ (sum).libraryRepeats = { over: r.over, changed: r.changed.length }; }
  // Nor may one be left under words that do not name it: held over from the line before, or chosen before the bank marked it.
  { const kn = keepToNamedLines(t.video, wholeBank, { lines: o.bankLines ?? [], captions: t.captions, bad, refuse: repairOpts.refuse, accept: repairOpts.accept });
    if (kn.wrong) log(`Other places: ${kn.wrong} shot(s) showed another structure under words that do not name it; ${kn.changed.length} now show the film's own (${kn.changed.slice(0, 4).map((x) => `${x.id} ${x.place}`).join(", ")}).`);
    /** @type {any} */ (sum).otherPlaces = { wrong: kn.wrong, changed: kn.changed.length }; }
  // A stock picture of another dam, bridge or rig under a line about the film's own reads as the film's own (Teton, voice 727).
  { const st = keepStockOffOwn(t.video, { bank: wholeBank, clips: o.bankClips ?? [], lines: o.bankLines ?? [], captions: t.captions, bad, refuse: repairOpts.refuse, accept: repairOpts.accept,
      draw: (ids) => { const ex = explainWeakShots(t.video, { captions: t.captions, points: /** @type {any} */ (t).mapPoints, keep: repicked, film, only: ids }); if (ex.drawn.length) t.video.splice(0, t.video.length, ...ex.video); return ex.drawn.map((d) => d.id); } });
    if (st.found) log(`Stock structures: ${st.found} picture(s) of another structure, a subject the line does not name, another age, refused by the eyes, or borrowed over the cap; ${st.changed.length} replaced (${["film", "line", "words", "drawing", "quiet", "beside"].map((k) => `${st.changed.filter((c) => c.by === k).length} ${k}`).join(", ")}), ${st.left.length} kept: nothing true was free (${st.left.slice(0, 6).join(", ")}).`);
    /** @type {any} */ (sum).stockStructures = { found: st.found, changed: st.changed.length, left: st.left.length }; }
  { const pc = picturePlainCards(t.video, wholeBank, { captions: t.captions, bad, refuse: repairOpts.refuse, accept: repairOpts.accept });
    if (pc.length) log(`Other places: ${pc.length} card(s) of plain words took a picture again, the film's own being few (${pc.slice(0, 4).map((x) => x.id).join(", ")}).`);
    /** @type {any} */ (sum).cardsPictured = pc.length; }
  // A card still bare, on a line about a kind of work or place, takes a general moving picture; never on a line about the event.
  const putGeneral = () => {
    if (!o.generalClips?.length) return;
    const said = (t.captions ?? []).map((/** @type {any} */ c) => c.text).join(" ");
    const gc = generalOnCards(t.video, o.generalClips, { captions: t.captions, year: Number(o.lock?.years?.[0]) || storyDecade(said) || 0, names: subjectOf(o.lock, t.captions), bad, refuse: repairOpts.refuse });
    if (gc.length) log(`General footage: ${gc.length} bare card(s) play a general moving picture of their line's kind (${gc.slice(0, 6).map((x) => `${x.id} "${x.title}"`).join(", ")}).`);
    const s = /** @type {any} */ (sum); s.generalFootage = [...(s.generalFootage ?? []), ...gc.map((x) => ({ id: x.id, title: x.title }))];
  };
  putGeneral();
  { const gs = generalStillsOnCards(t.video, wholeBank, { captions: t.captions, bad, refuse: repairOpts.refuse, accept: repairOpts.accept });
    if (gs.length) log(`General pictures: ${gs.length} bare card(s) show a general still of what their words name (${gs.slice(0, 6).map((x) => `${x.id} "${x.title.slice(0, 40)}"`).join(", ")}).`);
    /** @type {any} */ (sum).generalStills = gs.map((x) => ({ id: x.id, title: x.title })); }
  { const nd = seatNamedDrawings(t.video, drawings, { captions: t.captions });
    if (nd.length) log(`Report drawings: ${nd.length} shot(s) show the drawing of the part their words name (${nd.slice(0, 6).map((x) => x.id).join(", ")}).`);
    /** @type {any} */ (sum).reportDrawings = nd.map((x) => x.id); }
  // Last word: the picture a person matched to a line (<script>.visuals.json `pictures`) stands there.
  if (/** @type {any} */ (t).visualPlan?.pictures?.length) { const pp = plannedPictures(t.video, /** @type {any} */ (t).visualPlan, { bank: wholeBank, clips: o.bankClips ?? [], captions: t.captions, bad, refuse: repairOpts.refuse });
    log(`Planned pictures: ${pp.placed.length} shot(s) show the picture matched to their line; ${pp.left.length} line(s) left (${pp.left.slice(0, 12).map((x) => `"${x.quote.slice(0, 30)}": ${x.why}`).join("; ")}).`);
    /** @type {any} */ (sum).plannedPictures = pp; }
  // Which shots show a thing of the kind and not the film's own: whoever watches the film checks that none can be read as this event.
  if (o.lock) { const g = t.video.filter((/** @type {any} */ v) => v.type === "clip" && v.url && generalThings({ title: v.sourceTitle, sourcePageUrl: v.sourcePageUrl }, o.lock ?? null));
    log(`General pictures: ${g.length} shot(s), ${new Set(g.map((/** @type {any} */ v) => String(v.url))).size} different${g.length ? `: ${g.map((/** @type {any} */ v) => `${v.id} "${String(v.sourceTitle ?? "").slice(0, 40)}"`).join("; ")}` : ""}.`); /** @type {any} */ (sum).generalPictures = g.map((/** @type {any} */ v) => String(v.id)); }
  { const off = dropFalseThirds(t.video); if (off.length) log(`Labels: ${off.length} name(s) taken off a picture that does not show them (${off.slice(0, 4).join("; ")}).`); }
  // No office slides (owner, 26 Dec 2026): after every step that makes a card, before the names and replayed seconds are checked, so those
  // checks see the pictures it puts under the words.
  { const on = putOnPictures(t.video, { bank: wholeBank, captions: t.captions, subject: subjectOf(o.lock, t.captions), bad, accept: repairOpts.accept, ...(o.lock ? { general: (/** @type {any} */ c) => generalThings(c, o.lock ?? null) } : {}), hold: (v, donor) => holdPicture(v, donor, "information set on the picture") });
    if (on.slides.length || on.repeats.length || on.numbers.length || on.dials) log(`On the picture: ${on.slides.length} slide card(s) and ${on.numbers.length} number card(s) past five set on a picture (${on.alone.length} with no true picture play it alone), ${on.repeats.length} repeated figure(s) removed, ${on.dials} dial card(s) without a real reading, ${on.kept.length} kept for want of a picture.`);
    /** @type {any} */ (sum).onPicture = { slides: on.slides.length, numbers: on.numbers.length, repeats: on.repeats.length, dials: on.dials, alone: on.alone.length, kept: on.kept.length }; }
  applyNamedPeople(t, { bank: wholeBank, bad, refuse: repairOpts.refuse, accept: repairOpts.accept, log, sum });
  // One person, one look (render/people.mjs): the visuals file's people get their name card on the shot that says them.
  if (/** @type {any} */ (t).visualPlan?.people?.length) { const who = nameCards(t.video, /** @type {any} */ (t).visualPlan.people, t.captions.flatMap((/** @type {any} */ c) => c.words ?? []));
    log(`People: ${who.length} name card(s) (${who.slice(0, 8).map((x) => `${x.name} ${x.at.toFixed(0)} s`).join("; ")}).`); }
  // A drawing stays to the end of its sentence, not giving way to a photo half-way through the line.
  { const st = stayToSentenceEnd(t.video, { captions: t.captions, fps: t.fps });
    if (st.held.length) { t.video.splice(0, t.video.length, ...st.video); log(`Drawings held to the end of their sentence: ${st.held.length} (+${st.held.reduce((n, x) => n + x.by, 0).toFixed(1)} s; ${st.held.slice(0, 6).map((x) => x.id).join(", ")}).`); }
    /** @type {any} */ (sum).drawingsHeld = st.held.length; }
  // No second of a clip twice (engine/src/own-seconds.mjs): after every pass that sets or moves an in-point.
  { const own = await ownSeconds(t.video, { duration, fps: t.fps, keep: repicked, bank: wholeBank, lines: o.bankLines ?? [], captions: t.captions, firstSecond: (url, length) => (ARCHIVE_FILM.test(url) ? pastTitles(0, length) : 0), refuse: (u) => bad.has(u) || press.pages.has(u) });
    t.video.splice(0, t.video.length, ...own.video);
    const by = (/** @type {string} */ how) => own.changed.filter((c) => c.how === how).length;
    if (own.changed.length || own.left.length) log(`Own seconds: ${own.changed.length + own.left.length} shot(s) would have replayed a clip: ${by("piece")} took another piece, ${by("spare")} a fitting spare, ${by("return")} came back once after three minutes or more, ${by("before") + by("after")} gave their time to the shot beside them; ${own.left.length} stayed (${own.left.slice(0, 6).join(", ")}).`);
    /** @type {any} */ (sum).ownSeconds = { changed: own.changed, left: own.left }; }
  const backed = await seaBackdrops(t.video, { captions: t.captions, duration, bad, refuse: repairOpts.refuse,
    usable: async (url, at, span) => (await emptyShare({ file: await dlPre(url), at, span, ffmpeg })) === 0 });
  if (backed.length) log(`Late cards: ${backed.length} use previously unseen water footage behind the words (${backed.join(", ")}).`);
  if (closeSoftly(t.video, t.fps)) log("The film's last picture fades out instead of stopping dead.");
  // The pictures the owner ordered for lines of this very script (engine/src/ordered-pictures.mjs): on the shot heard at those words,
  // unless a fitting real picture or a drawing is there.
  // After every pass that picks, holds or swaps a picture, so none of them copies or replaces one of these.
  const ordered = loadOrdered();
  if (ordered) {
    const repeats = freshPictures(structuredClone(t.video), {}).kept.flat();
    // Rehoming is off: looked at, 8 rehomed pictures were 1 right, 6 weak, 1 wrong (commission/SEATING.md). The switch is for measuring.
    const before = process.env.ZUPONA_ORDERED_REHOME === "on" ? structuredClone(t.video) : null;
    const r = seatOrdered(t.video, { scenes: ordered.scenes, sets: ordered.sets, captions: t.captions, bad, repeats, ...(o.bankLines?.length ? { bankLines: o.bankLines } : {}) });
    const why = r.out.reduce((/** @type {any} */ n, x) => ({ ...n, [x.why]: (n[x.why] ?? 0) + 1 }), {});
    if (r.films.length) log(`Ordered pictures (${r.films.join(", ")}): ${new Set(r.seated.map((x) => x.scene)).size} scene(s) on ${r.seated.length} shot(s); not seated ${r.out.length} ${JSON.stringify(why)}.`);
    const rehomed = before && rehomeDisplaced(t.video, before, { bank: wholeBank, lines: o.bankLines ?? [], bad, refuse: repairOpts.refuse, accept: repairOpts.accept, captions: t.captions, keep: repicked });
    if (rehomed?.displaced.length) log(`Ordered pictures: ${rehomed.displaced.length} real picture(s) lost their shot; ${rehomed.displaced.length - rehomed.left.length} took a shot that showed a picture again, ${rehomed.left.length} left the film.`);
    /** @type {any} */ (t).ordered = { ...r, repeats, ...(rehomed ? { rehomed } : {}) };
    if (r.seated.length) /** @type {any} */ (t).aiIllustrations = Math.max(Number(/** @type {any} */ (t).aiIllustrations) || 0, t.video.filter((/** @type {any} */ v) => v.ai).length);
  }
  // A borrowed clip only where nothing licensed fits (engine/src/own-structure.mjs licensedFirst), after every pass that picks.
  if (process.env.ZUPONA_BORROWED !== "on") {
    const lf = licensedFirst(t.video, { bank: wholeBank, clips: o.bankClips ?? [], lines: o.bankLines ?? [], captions: t.captions, bad, refuse: repairOpts.refuse, accept: repairOpts.accept,
      draw: (ids) => { const ex = explainWeakShots(t.video, { captions: t.captions, points: /** @type {any} */ (t).mapPoints, keep: repicked, film, only: ids }); if (ex.drawn.length) t.video.splice(0, t.video.length, ...ex.video); return ex.drawn.map((d) => d.id); } });
    // Nothing fits the line: the event's own photograph shown longest away, as the last look does for a refused stranger.
    for (const id of [...lf.left]) {
      const v = t.video.find((x) => String(x.id) === String(id));
      const c = v && eventInstead(v, wholeBank.filter((/** @type {any} */ b) => !isBorrowedShot(b) && !bad?.has(b.url) && !repairOpts.refuse?.(b.url) && (!repairOpts.accept || repairOpts.accept(b))).map((/** @type {any} */ b) => ({ ...b, url: b.url ?? b.mediaUrl, still: b.still !== false })), t.video,
        (x, e) => !responseEarly([{ ...x, url: e.url, sourceTitle: e.sourceTitle, sourcePageUrl: e.sourcePageUrl }], t.captions ?? []).length);
      if (!c) continue;
      lf.changed.push({ id: String(id), from: v.url, to: c.url, by: "event" }); lf.left.splice(lf.left.indexOf(id), 1);
      swap(v, c);
    }
    if (lf.found || lf.spares) log(`Borrowed footage: ${lf.found} shot(s), ${lf.changed.length} given a licensed picture, ${lf.left.length} kept (nothing licensed fits: ${lf.left.join(", ") || "none"}); ${lf.spares} borrowed spare(s) dropped.`);
    /** @type {any} */ (sum).borrowed = { found: lf.found, changed: lf.changed.length, left: lf.left.length };
  }
  // After every pass that picks: no picture from a later time than its line, no protest or curiosity the sentence does not name.
  // A picture a person matched to its line stays, as in the last look (finalCheck).
  { const tt = picturesToTheirTime(t.video, { bank: wholeBank, captions: t.captions, bad, refuse: repairOpts.refuse, accept: repairOpts.accept, keep: [...repicked, ...t.video.filter((/** @type {any} */ v) => v.planned).map((/** @type {any} */ v) => String(v.id))],
      draw: (ids) => { const ex = explainWeakShots(t.video, { captions: t.captions, points: /** @type {any} */ (t).mapPoints, keep: repicked, film, only: ids }); if (ex.drawn.length) t.video.splice(0, t.video.length, ...ex.video); return ex.drawn.map((d) => d.id); } });
    if (tt.found) log(`Out of their time: ${tt.found} picture(s) of a later time or not named by the line; now ${["bank", "drawing", "wide", "held", "words"].map((by) => `${tt.changed.filter((c) => c.by === by).length} ${by}`).join(", ")} (happens at ${tt.times.eventAt === null ? "none" : Math.round(tt.times.eventAt)} s).`);
    if (tt.exempt.length) log(`Later pictures kept, true by their own record: ${tt.exempt.map((x) => `${x.id} ${x.kind} "${x.title.slice(0, 50)}"`).join("; ")}.`);
    /** @type {any} */ (sum).outOfTime = { found: tt.found, changed: tt.changed, times: tt.times, exempt: tt.exempt }; }
  // The cards that pass just made are offered the general footage too (the first offer came before them).
  putGeneral();
  const cards = plainCardShare(t.video);
  /** @type {any} */ (sum).plainCards = cards;
  if (cards.share > 0.15) t.notes?.push?.(`CARD SHARE ${Math.round(cards.share * 100)}% of shots are plain text cards (limit 15%): ${cards.plain} of ${cards.total}.`);
  if (fixed.before || fixed.returnsBefore || lockOff.length) { log(`Blank shots: ${fixed.before} -> ${fixed.after}; pictures coming back within 60 s: ${fixed.returnsBefore} -> ${fixed.returnsAfter}; off-topic pictures refused: ${lockOff.length} (${Object.entries(fixed.to).map(([k, n]) => `${k} ${n}`).join(", ")}); unusable: ${[...bad].map((u) => `${u.slice(-50)} (${why.get(u)})`).join("; ")}`); t.notes?.push?.(`J1: ${fixed.before} shot(s) would have been empty (unusable picture files); repaired: ${JSON.stringify(fixed.to)}.`); }
  return sum;
}

/**
 * The picture shot nearest to shot `i` whose picture was not already tried. `who`: the people the shot's words name, so no
 * picture of others is held onto it.
 * @param {any[]} video @param {number} i @param {Set<string>} tried @param {string[]} [who]
 */
const neighbourPicture = (video, i, tried, who) => [-1, 1, -2, 2, -3, 3].map((d) => video[i + d]).find((d) => d?.type === "clip" && d.url && !d.elsewhere && !d.ordered && !quotedComment(d) && !tried.has(String(d.url)) && !(who?.length && showsPeople(d) && !recordNames(d, who)));

/**
 * Truth first, the last pass (engine/src/named-people.mjs): while the narration names a person, no picture of other people.
 * @param {any} t @param {{ bank?: any[], bad?: Set<string>, refuse?: (u: string) => boolean, accept?: (c: any) => boolean, log: (m: string) => void, sum?: any }} o
 */
function applyNamedPeople(t, o) {
  // Casting first: one decision per person for the whole film (true photos, or the fixed sign), engine/src/casting.mjs.
  const spoken = sentencesOf(t.captions);
  const usable = (o.bank ?? []).filter((e) => !o.bad?.has(String(e.url ?? e.mediaUrl ?? "")) && !o.refuse?.(String(e.url ?? e.mediaUrl ?? "")) && (!o.accept || o.accept(e)));
  const casting = castFilm({ sentences: spoken, bank: usable, known: t.visualPlan?.people ?? [] });
  const bad = new Set([...(o.bad ?? []), ...casting.exclude]);
  if (casting.cast.length) {
    if (t.visualPlan || casting.people.length) t.visualPlan = { ...t.visualPlan, people: casting.people, cast: casting.cast };
    const put = applyCast(t.video, spoken, casting.cast, { bank: usable, put: (v, e) => holdBankPicture(v, e) });
    o.log(`Casting: ${casting.cast.map((c) => `${c.name} ${c.mode === "photos" ? `${c.found} true` : "sign"}`).join("; ")}; ${put.placed} anchor(s) placed, ${put.recropped} return(s) reframed.`);
    if (o.sum) o.sum.casting = casting.cast.map((c) => ({ name: c.name, kind: c.kind, mode: c.mode, mentions: c.mentions, stretches: c.stretches, found: c.found, anchor: c.anchor }));
  }
  const r = keepNamesTrue(t.video, { captions: t.captions, bank: o.bank ?? [], bad, refuse: o.refuse, accept: o.accept, put: (v, e) => holdBankPicture(v, e) });
  if (!r.under && !r.changed.length) return;
  o.log(`Named people: ${r.under} shot(s) under ${r.people.length} named person(s), ${r.rollShots} under a reading of the dead; ${r.changed.length} showed other people and took a quiet picture (${r.changed.slice(0, 8).map((x) => `${x.id} "${x.from.slice(0, 30)}" -> "${x.to.slice(0, 30)}"`).join("; ")}), ${r.left.length} found none free (${r.left.slice(0, 6).map((x) => x.id).join(", ")}).`);
  if (o.sum) o.sum.namedPeople = { under: r.under, changed: r.changed.length, left: r.left.length };
}

/** Put a bank picture on a shot, with its own record and none of the old picture's marks. @param {any} v @param {any} e */
function holdBankPicture(v, e) {
  holdPicture(v, { ...e, sourceTitle: e.title, type: "clip", still: true }, "quiet picture under a name");
  delete v.held; delete v.eyes; delete v.colourised; delete v.punchIns; delete v.detail;
  v.still = true;
  v.sourceIn = 0;
}

/**
 * A framing belongs to the picture it was measured on: a document's crop, its highlight and moment, and the paper look. When the shot
 * takes another picture they all go (the visual editor's swap did this; the draw's spare swap did not). Exported for its test.
 * @param {any} v
 */
export function dropFraming(v) {
  delete v.crop; delete v.cropOf; delete v.docMoment; delete v.framing; delete v.highlight;
  if (v.frame === "print") delete v.frame;
  if (v.style === "paper") delete v.style;
}

/** Give a shot its neighbour's picture, moving (engine/src/split-shots.mjs heldFootage). @param {any} v @param {any} donor @param {string} why */
function holdPicture(v, donor, why) {
  v.url = donor.url;
  wearRecord(v, donor);
  recolour(v, donor);
  moveAiLabel(v, donor);
  delete v.relevance; // measured for the donor's own line, not this one
  delete v.still; delete v.speed; delete v.frame; delete v.focus; delete v.crop;
  Object.assign(v, heldFootage(donor, v), { held: true, motion: "push", move: { kind: donor.move?.kind === "push" ? "pull" : "push", amount: 0.06, dir: donor.move?.dir === 1 ? -1 : 1, ease: "inOut", why } });
}

/**
 * Render the timeline. Returns what was rendered and every warning.
 * With `part`, only that part's picture is rendered to outFile (no sound): a chunked render's job.
 * With `joinParts`, the parts' pictures are joined (no shot rendered) and the sound is mixed once over the
 * whole film, so loudness is measured and set on the whole, exactly as in one render.
 * @param {RenderOptions} o
 */
export async function renderFilm(o) {
  const t = o.timeline;
  // The film's own subject, as words, rides on every shot ("" = unknown): a drawing that belongs to one domain (an oil well) is drawn
  // only for a film of that domain (render/graphics/templates.mjs diagramFor, motion-kit.mjs mechanismPresetFor).
  { const topicText = drawingSubject(o.lock, (t.captions ?? []).map((/** @type {any} */ c) => String(c.text ?? "")).join(" "));
    for (const v of t.video) if (typeof v.filmTopic !== "string" || !v.filmTopic) /** @type {any} */ (v).filmTopic = topicText; }
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const ffprobe = o.ffprobe ?? "ffprobe";
  const log = o.log ?? (() => {});
  const dirs = { clips: join(o.workDir, "clips"), segments: join(o.workDir, "segments"), audio: join(o.workDir, "audio"), cards: join(o.workDir, "cards"), exposure: join(o.workDir, "exposure"), notes: join(o.workDir, "notes") };
  for (const d of Object.values(dirs)) mkdirSync(d, { recursive: true });
  // No empty black card as filler: a plain text card holds the nearest picture instead, moving (the words stay in the captions).
  // A card the browser will draw as a designed graphic (kinetic type, a diagram, a quote) is kept: it IS the picture.
  const drawingRecord = /** @type {any} */ (t);
  const shotPlan = (o.canonical || o.joinParts) && Array.isArray(drawingRecord.shotPlan) ? drawingRecord.shotPlan : captureShotPlan(t.video);
  if(o.planFile)drawingRecord.shotPlan=shotPlan;
  const requests = o.canonical || o.joinParts ? drawingRecord.drawingRequests ?? [] : [];
  const willDraw = o.graphics !== false && (Boolean(loadPlaywright()) || Boolean(o.planFile)); // the plan job has no browser; the parts that draw do
  if (willDraw && !o.canonical && !o.joinParts) trackDrawings(t.video,requests,"initial",counterParts);
  // Direct a new timeline exactly once. Never re-plan inside render chunks.
  // The script's planned drawings come first: the planner, the joins and the explain pass work around them.
  if (willDraw && !o.canonical && !o.joinParts && /** @type {any} */ (t).cinema) {
    const c = /** @type {any} */ (t).cinema;
    const pv = applyVisualPlan(t.video, { moments: filmMoments(c, t.captions) }, { captions: t.captions, fps: t.fps, requests, source: "cinema" });
    t.video.splice(0, t.video.length, ...pv.video);
    delete /** @type {any} */ (t).cinema;
    /** @type {any} */ (t).sfx = [...(t.sfx ?? []), ...cinemaSounds(t.video)];
    log(`3D reconstructions: ${pv.placed.length} on their lines (${pv.placed.map((x) => `${x.at.toFixed(0)} s "${x.quote}"`).join("; ")})${pv.left.length ? `, ${pv.left.length} left (${pv.left.map((x) => `"${x.quote}": ${x.why}`).join("; ")})` : ""}.`);
  }
  if (willDraw && !o.canonical && !o.joinParts && /** @type {any} */ (t).visualPlan) {
    const pv = applyVisualPlan(t.video, /** @type {any} */ (t).visualPlan, { captions: t.captions, fps: t.fps, requests, source: "written" });
    t.video.splice(0, t.video.length, ...pv.video);
    log(`Planned drawings: ${pv.placed.length} placed, ${pv.left.length} left (${pv.left.slice(0, 24).map((x) => `"${x.quote.slice(0, 30)}": ${x.why}`).join("; ")}).`);
  }
  // Then the clock times and the sizes in feet the voice says in words, each on its own word, under the same limits.
  if (willDraw && !o.canonical && !o.joinParts) {
    const pv = applyVisualPlan(t.video, { moments: saidMoments(t.captions) }, { captions: t.captions, fps: t.fps, requests, source: "spoken" });
    if (pv.placed.length) t.video.splice(0, t.video.length, ...pv.video);
    log(`Times and sizes drawn: ${pv.placed.length} placed, ${pv.left.length} left (${pv.left.slice(0, 6).map((x) => x.why).join("; ")}).`);
  }
  const decisions = willDraw && !o.canonical && !o.joinParts ? planAnimations(t) : null;
  if (decisions) {
    const placed = new Set(requests.map((/** @type {any} */ r) => r.id));
    for (const [index, v] of t.video.entries()) {
      if (!v.animationPlanned || !v.graphic || placed.has(v.id)) continue;
      requests.push({ source: "automatic", index, id: v.id, template: v.graphic.template,
        data: structuredClone(v.graphic.data), at: v.start, seconds: v.end - v.start });
    }
  }
  // A canonical timeline was repaired once, before the parts: never repair it a second time here.
  if (o.guard && !o.joinParts && !o.canonical) await guardTimeline(t, { clipDir: dirs.clips, ...(o.fetchClip ? { fetchClip: o.fetchClip } : {}), ...(o.lock ? { lock: o.lock } : {}), ...(o.bank ? { bank: o.bank } : {}), ...(o.bankLines ? { bankLines: o.bankLines } : {}), ...(o.bankClips ? { bankClips: o.bankClips } : {}), ...(o.generalClips ? { generalClips: o.generalClips } : {}), ...(o.bankAi?.some((/** @type {any} */ e) => e?.for) ? { libraryPicks: o.bankAi.filter((/** @type {any} */ e) => e?.for) } : {}), ...(o.moments ? { moments: o.moments } : {}), ...(o.ffmpeg ? { ffmpeg: o.ffmpeg } : {}), log });
  // The same rule: a canonical timeline already had its cards held over a picture when the plan was repaired.
  if (!o.canonical) {
    const heldCards = holdOverCards(t.video, { kinetic: Boolean(o.oneTrack), keep: (/** @type {any} */ v) => willDraw && Boolean(graphicFor(v, { counterParts })) });
    if (heldCards.length) log(`Picture taste: ${heldCards.length} plain text card(s) now hold the nearest picture (${heldCards.slice(0, 6).join(", ")}).`);
    applyNamedPeople(t, { bank: o.bank ?? [], log });
  }
  // After the last step that cuts or joins: no shot of 0 frames reaches a machine (engine/src/picture-clock.mjs).
  if (!o.canonical && !o.joinParts) {
    const ds = dropSlivers(t.video);
    if (ds.given.length) { t.video.splice(0, t.video.length, ...ds.video); log(`Picture clock: ${ds.given.length} shot(s) under 0.2 s given to the shot beside them (${ds.given.slice(0, 6).map((g) => `${g.id} ${g.frames} frame(s)`).join(", ")}).`); }
  }
  if (!o.canonical && !o.joinParts) { const longer = readingTime(t.video, t.fps, { stand: (/** @type {any} */ v, /** @type {any} */ donor) => { if (!plainCard(v)) return false; standAsPicture(v, donor); return true; } }); if (longer.length) log(`Cards: ${longer.length} given the time to be read or their picture (${longer.slice(0, 6).join(", ")}).`); }
  // The last look at every label (engine/src/label-proof.mjs): a name, place, date or number stays only on a picture whose own
  // record proves it, and the names of the dead are read over the event's own picture. A part only takes labels off.
  { const pl = proveLabels(t.video, { lock: o.lock ?? null, captions: t.captions, bank: o.bank ?? [], ...(!o.canonical && !o.joinParts ? { hold: (/** @type {any} */ v, /** @type {any} */ donor) => holdPicture(v, donor, "the names of the dead: the event's own picture") } : {}) });
    if (pl.removed.length || pl.memorials.length) log(`Label proof: ${pl.removed.length} label(s) taken off a picture that does not prove them, ${pl.kept.length} kept${pl.memorials.length ? `, ${pl.memorials.length} shot(s) under the names of the dead repictured` : ""} (${pl.removed.slice(0, 8).map((x) => `${x.id} "${x.text}"`).join("; ")}).`);
    /** @type {any} */ (t).labelProof = pl; }
  playHeldFootage(t.video); // the holds made just above, and any an auto-fix round made
  {
    // Every step that may swap a picture has run: each shot now wears the credit of the picture it really shows.
    const own = /** @type {any} */ (t).pictureCredits ?? [];
    const known = [...own, ...[...(o.bank ?? []), ...(o.bankAi ?? [])].map(creditRecord).filter(Boolean)];
    const s = settleCredits(t.video, { records: known, place: !o.canonical && !o.joinParts });
    t.video.splice(0, t.video.length, ...s.video);
    const shown = new Set(t.video.map((v) => String(v.url ?? ""))), had = new Set(own.map((/** @type {any} */ r) => r.url));
    /** @type {any} */ (t).pictureCredits = [...own, ...known.filter((r) => shown.has(r.url) && !had.has(r.url) && had.add(r.url))];
    if (s.corrected.length) log(`Credits: ${s.corrected.length} shot(s) carried another picture's credit or no author; now their own (${s.corrected.slice(0, 6).join(", ")}).`);
    if (s.unnamed.length) log(`Credits: ${s.unnamed.length} CC BY picture(s) name no author on record: ${s.unnamed.slice(0, 4).join(", ")}.`);
  }
  { const lost = labelAiShots(t.video, [...(o.bank ?? []), ...(o.bankAi ?? []), ...(loadOrdered()?.records ?? [])]); if (lost.length) log(`AI pictures: ${lost.length} shot(s) had lost the "Illustration" label; labelled again (${lost.slice(0, 4).join(", ")}).`); }
  const font = o.fontFile ?? FONT_CANDIDATES.find((f) => existsSync(f));
  // Whom the words name under each shot, for the stand-ins below (a failed or blank picture holds its neighbour's).
  const under = new Map(shotsUnderNames(t.video, t.captions).shots.map((x) => [x.v.id, x.who]));
  /** @type {string[]} */
  const warnings = [...t.notes];
  // A plan-only call (the CLI's --write-timeline): the repair a part would do, done once on the whole film and written
  // down; nothing is drawn. The parts and the join then read this file as their canonical timeline, so the saved
  // out/*.timeline.json, the critic and the frames cannot describe different films (PR #335, Hyatt run 47777311874:
  // 116 cards in the saved timeline for pictures the parts had already fixed).
  // Stage 3 (render/explain-sequences.mjs): the 20-60 s explanations and the failure replay the narration itself tells, one running drawing cut
  // into camera angles. After every pass that moves, holds or swaps a picture, so nothing splits or replaces a part of one; no AI has a say in it.
  if (willDraw && !o.canonical && !o.joinParts) {
    const spoken = t.captions.flatMap((/** @type {any} */ c) => c.words ?? []), topic = t.video.find((/** @type {any} */ v) => v.filmTopic)?.filmTopic ?? "", never = /** @type {any} */ (t).visualPlan?.never;
    const own = planSequences(spoken, { topic, never });
    // Where no prepared scene has a story to tell, the general drawings show what single sentences say happens (render/explain-general.mjs).
    // A drawing the script's visuals file names for a sentence comes before the word rules (render/named-drawings.mjs).
    const plan = /** @type {any} */ (t).visualPlan, /** @type {any[]} */ refused = [];
    const general = never?.includes(SEQUENCE.template) ? [] : planGeneral(spoken, { topic, taken: own, drawings: plan?.drawings, facts: plan?.factsText, refused });
    if (plan?.drawings?.length) log(`Named drawings: ${plan.drawings.length} in the visuals file, ${refused.length} refused${refused.length ? ` (${refused.map((r) => `${r.scene} "${r.quote.slice(0, 40)}": ${r.why}`).join("; ")})` : ""}.`);
    const found = [...own, ...general].sort((a, b) => a.start - b.start);
    const sq = applySequences(t.video, found, { fps: t.fps, duration: t.durationSeconds, requests, perFilm: GENERAL.perFilm });
    if (sq.placed.length) t.video.splice(0, t.video.length, ...sq.video);
    log(`Explanations: ${sq.placed.length} placed (${sq.placed.map((x) => `${x.scene} at ${x.at.toFixed(0)} s, ${x.seconds.toFixed(0)} s, ${x.shots} shots`).join("; ")}), ${sq.left.length} left (${sq.left.map((x) => `${x.scene} at ${x.at.toFixed(0)} s: ${x.why}`).join("; ")}).`);
  }
  // The saved plan carries the same still moves and impact shakes the drawing step gives, so the judge and the critic read the film that is drawn (W8).
  // The very last word on still lengths: passes after the final beat split above (drawings that became pictures, number cards set on a
  // picture, stock-structure swaps) left 26 stills of 6 to 7.8 s in film 797 (28 Dec: SC0156-1-V25 7.8 s), and the motion score is the
  // longest still. Same idempotent split, once more, just before the plan is written.
  { const end = beatSplit(t.video, { fps: t.fps, captions: t.captions }); if (end.split.length) { t.video.splice(0, t.video.length, ...continueBeatMoments(end.video,t.fps)); log(`Beats (before the plan is written): ${end.split.length} still(s) over ${SPLIT_OVER} s cut into parts (${end.split.slice(0, 3).map((x) => `${x.id}x${x.parts}`).join(", ")}).`); } }
  // The motion law's caps on what the gate reads (render/shot-caps.mjs): no picture or card over 6 s (a drawing that moves to its end 8 s: SHOT_CAPS.drawn),
  // a film clip cut into beats that play on, one picture never past 9 s over shots. Once, on the plan (a canonical part or join reads it as is).
  if (!o.canonical && !o.joinParts) { const cap = capShots(t.video, { fps: t.fps, captions: t.captions }); if (cap.changed || cap.stuck.length) log(capLine(cap)); if (cap.changed) t.video.splice(0, t.video.length, ...cap.video); }
  // A general picture says so on screen, after every pass that picks (engine/src/bank-lines.mjs labelGeneral).
  if (!o.canonical && !o.joinParts) { const n = labelGeneral(t.video, o.bank ?? []); if (n) log(`General pictures: ${n} shot(s) labelled on screen.`); }
  // The title card of the opening, after every pass that turns a card into a picture (a canonical plan already has it).
  if (!o.canonical) await applyOpeningTitle(t, log);
  // Last, on the final cuts: the source lines and the voice's own lines over pictures (after the opening title, so neither lands on it).
  if (!o.canonical && !o.joinParts && o.guard) { await applySourceLines(t, o, log); await applyScreenBeats(t, o, log); }
  nameWornPictures(t.video);
  // The transition limit, in the pass that runs last: the script, the Edit Director and the accents each add their own.
  if (!o.canonical && !o.joinParts) { const off = capTransitions(t.video, t.durationSeconds); if (off.length) log(`Transitions over ${TRANSITION_CRAFT.maxPerMinute} a minute cut hard: ${off.map((x) => `${x.shot} ${x.kind}`).join(", ")}.`); }
  if (o.planFile) { const m = ensureStillMoves(t.video, { fps: t.fps }); t.video.splice(0, t.video.length, ...m.video); softenGraphicHits(t.sfx ?? [], t.video); const k = shakeOnImpacts(t.video, t.sfx ?? []); t.video.splice(0, t.video.length, ...k.video); }
  if (decisions) {
    drawingRecord.drawingRequests = requests;
    const overlays = fitSpokenDrawings(t.video, requests, drawingRecord.visualPlan?.never, t.captions);
    overlays.push(...fitPartViews(t.video, t.captions, requests, drawingRecord.visualPlan));
    trackDrawings(t.video,requests,"repair",counterParts);
    if (overlays.length) log("Drawings over footage: " + overlays.join(", "));
  }
  // A browserless planner only places text. The canonical parts render it
  // with Chromium. Wait for picture repair so no label displaces a cutaway.
  if (willDraw && o.planFile && !o.canonical && o.deferredWords?.length) {
    const fitted = attachSpokenAccents(t.video, o.deferredWords, t.durationSeconds);
    const record = /** @type {any} */ (t);
    record.moments = { brainPlanned:designedMoments(t.video).length-fitted.placed.length, ...fitted, deferred:true };
    log("Voice overlays on the shared plan: "+fitted.placed.length);
  }
  const auditPlan = () => {
    if (!decisions) return;
    const audit = animationAudit(t, decisions, v => graphicFor(v, {counterParts}));
    t.animationPlan = audit;
    log(`Animation plan: ${audit.shots.length} mechanism shots, ${audit.plannedSeconds}s planned, ${audit.gaps.length} cues to review.`);
    if (audit.gaps.length) warnings.push(`Animation review: ${audit.gaps.length} possible gaps. See animationPlan.gaps in the timeline.`);
  };
  // Colour the black-and-white archive photographs once, on the one plan, beside it (render/colorize/colourise.mjs).
  if (o.planFile) /** @type {any} */ (t).colour = await colourisePlan(t, { dir: join(dirname(o.planFile), "colour"), work: dirs.cards, fetch: (/** @type {string} */ url) => downloadClip(url, dirs.clips), log });
  if (o.planFile) {
    auditPlan();
    mkdirSync(dirname(resolve(o.planFile)), { recursive: true });
    writeFileSync(o.planFile, JSON.stringify(t));
    const blank = /** @type {any} */ (t).blankShots;
    log(`The one plan: ${o.planFile} — ${t.video.length} shots, ${Number(t.durationSeconds).toFixed(1)} s${blank ? `, empty shots ${blank.emptyBefore} -> ${blank.emptyAfter}, plain cards ${blank.plainCards?.plain ?? 0}/${blank.plainCards?.total ?? t.video.length}` : ""}`);
    return { plan: o.planFile, shots: t.video.length, durationSeconds: t.durationSeconds, blankShots: blank ?? null, warnings };
  }
  const stats = { segmentsRendered: 0, segmentsCached: 0, audioRendered: 0, clipsFailed: 0, assetsDropped: 0, transitions: 0, designedShots: 0, designedPlanned: 0, depthShots: 0, threeDShots: 0, cinemaShots: 0, animationFallbacks: 0, logosRefused: 0, logosCut: 0 };
  // A card is a designed graphic (M4), drawn by a real browser. When that browser is missing the render
  // used to fall back to the plain ffmpeg card without saying so, which is how a whole film came out as
  // text on a dark screen with no motion design at all. Say it in the report, and stop when asked.
  if (o.graphics !== false && !loadPlaywright()) {
    const designed = t.video.filter((v) => graphicFor(v, { counterParts })).length;
    if (designed) {
      const why = `${designed} of ${t.video.length} shots are designed graphics, but Playwright is not installed, so they render as plain text cards: run "npm ci && npx playwright install --with-deps chromium".`;
      if (o.requireGraphics) throw new Error(why);
      warnings.push(why);
    }
  }
  // A still coloured on the plan is drawn from its coloured file (render/colorize/colourise.mjs).
  const fetchClip = colourFetch(t, o.fetchClip ?? ((url) => downloadClip(url, dirs.clips)));
  // W13 visual editor (now run once on the plan, applyVisualEdit; a render without a plan or a guard still runs it here).
  if (!o.canonical && !(o.guard && !o.joinParts)) { await applyVisualEdit(t, o, { fetchClip, ffmpeg, ffprobe, log, warnings, stats }); await applyHookFloor(t, o, log); await applyColdOpen(t, o, log); await applyLoopReminders(t, o, log); await applySourceLines(t, o, log); await applyScreenBeats(t, o, log); applyLandNumbers(t, log); }
  auditPlan();
  const limit = o.concurrency ?? Math.max(1, cpus().length - 1);
  // Quality-led encoding with a ceiling: about 6 Mbit/s at 1080p30 (scaled by frame size and rate),
  // so a 45-minute film stays near 2 GB at worst and far below it for calm footage.
  const ceiling = Math.max(400, Math.round((6000 * t.width * t.height * t.fps) / (1920 * 1080 * 30)));
  const enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-maxrate", `${ceiling}k`, "-bufsize", `${ceiling * 2}k`, "-pix_fmt", "yuv420p", "-r", String(t.fps), "-video_track_timescale", "90000", "-an"];
  const frame = `scale=${t.width}:${t.height}:force_original_aspect_ratio=increase,crop=${t.width}:${t.height},fps=${t.fps},setsar=1`;
  const color = (/** @type {string} */ c) => ["-f", "lavfi", "-i", `color=c=${c}:s=${t.width}x${t.height}:r=${t.fps}`];

  // The house look: one gentle grade on every picture, so clips from many sources read as one film.
  // One gentle grade on every picture so old film and new scans sit together (owner's note on film e0b87efb): a slight contrast
  // and saturation pull, a small black-level lift (never crushed) and a very light FIXED grain (the same pattern every frame,
  // so it compresses: random grain on every frame made a 45-minute film grow past 1.5 GB at 360p).
  // Per format: documentary (gentle), cinematic (teal shadows, warm highlights; 2.39:1 bars), archive (faded and warm).
  // The grades live in render/look.mjs, shared with the motion proof reel, so a film and its proof are one look.
  const filmLook = t.look ?? "documentary";
  const LOOK = houseLook(filmLook);
  // BIG-11 Part 1: one grade per picture, decided by its own date: an era look on an old picture, the film's house
  // grade on a modern one, and nothing on our own graphics. `LOOK` stays the film's grade for anything
  // lookForShot does not know (a card drawn by the fallback).
  const lookOf = (/** @type {any} */ v, /** @type {any} */ fix) => gradeForShot(v, filmLook, fix);
  // Cinematic films are framed 2.39:1 with black bars, on every shot, so the frame never jumps.
  // No black bars by itself: 2.39:1 bars leave 74 % of the frame and the house rule wants at least 85 % filled (T17).
  // Measured on Deepwater film 711: the bars hid a quarter of every picture and cut heads off. ZUPONA_BARS=on brings
  // the 2.39:1 frame of the cinematic and ember looks back.
  const bar = process.env.ZUPONA_BARS === "on" && LETTERBOX_LOOKS.includes(filmLook) ? Math.max(0, Math.round((t.height - t.width / 2.39) / 2)) : 0;
  const BARS = bar ? `drawbox=x=0:y=0:w=iw:h=${bar}:color=black:t=fill,drawbox=x=0:y=ih-${bar}:w=iw:h=${bar}:color=black:t=fill` : "";
  const CARD_BG = (/** @type {number} */ frames) => `vignette=PI/4,fade=t=in:st=0:d=${Math.min(0.25, frames / t.fps / 4).toFixed(3)}`;
  const mono = MONO_CANDIDATES.find((f) => existsSync(f)) ?? font;
  const escPath = (/** @type {string} */ p) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
  /**
   * A drawtext filter reading its words from a file (no escaping of the text itself), fading in.
   * @param {string} words @param {string} key @param {string} style
   */
  const writeText = (/** @type {string} */ words, /** @type {string} */ key) => {
    const file = join(dirs.cards, `${hash({ words, key })}.txt`);
    writeFileSync(file, words);
    return file;
  };
  const text = (words, key, style) => `drawtext=expansion=none:textfile='${escPath(writeText(words, key))}':${style}:alpha='min(1,t/0.35)'`;
  /** @type {Map<string, number>} */
  const measured = new Map();
  /**
   * The drawn width of one line in pixels, measured by drawing it once, so a
   * highlighter or an underline fits the words exactly.
   * @param {string} words @param {string} face @param {number} size
   */
  const measureText = async (words, face, size) => {
    const key = hash({ words, face, size });
    const known = measured.get(key);
    if (known !== undefined) return known;
    const w = Math.ceil((size * words.length * 0.9 + 40) / 2) * 2;
    const h = Math.ceil(size * 1.6 / 2) * 2;
    const raw = await runBytes(ffmpeg, ["-v", "error", "-f", "lavfi", "-i", `color=c=black:s=${w}x${h}`, "-vf", `drawtext=expansion=none:textfile='${escPath(writeText(words, "measure"))}':fontfile='${escPath(face)}':fontsize=${size}:fontcolor=white:x=10:y=${Math.round(size * 0.2)}`, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"]);
    let min = w;
    let max = -1;
    for (let i = 0; i < raw.length; i += 1) if (raw[i] > 60) { const x = i % w; if (x < min) min = x; if (x > max) max = x; }
    const width = max >= min ? max - min + 1 : Math.round(size * words.length * 0.55);
    measured.set(key, width);
    return width;
  };
  /** Animated boxes are keyed frame by frame through sendcmd (drawbox has no time variable). @param {string[]} lines */
  const commands = (lines) => {
    const file = join(dirs.cards, `${hash(lines)}.cmd`);
    writeFileSync(file, lines.join("\n") + "\n");
    return `sendcmd=f='${escPath(file)}'`;
  };
  const serif = SERIF_CANDIDATES.find((f) => existsSync(f)) ?? font;
  // Kinetic type rises 4% of the frame while it fades in (FX-KINETIC); otherwise it stays put.
  const rise = (/** @type {boolean | undefined} */ kinetic, /** @type {string} */ y) => (kinetic ? `y='${y}+h*0.04*(1-min(1,t/0.45))'` : `y=${y}`);

  // Every still moves (engine/src/still-moves.mjs): stills made after the pacing get their camera move here, before they are drawn.
  { const moved = ensureStillMoves(t.video, { fps: t.fps }); t.video.splice(0, t.video.length, ...moved.video); if (moved.report.given) warnings.push(`still moves: ${moved.report.given} frozen still(s) given a camera move.`); }
  // An impact sound carries a camera shake on the hit (engine/src/impact-shake.mjs): put on the shot before it is drawn.
  // Retention: no stretch over 20 s without a pattern break (engine/src/film-motion.mjs breakLongPatterns).
  { const broken = breakLongPatterns(t.video, { sfx: t.sfx ?? [], duration: t.durationSeconds }); t.video.splice(0, t.video.length, ...broken.video); if (broken.added.length) warnings.push(`pattern breaks: ${broken.added.length} long stretch(es) given a ${broken.added.map((b) => b.transition).join("/")} at ${broken.added.map((b) => b.at + " s").join(", ")}.`); }
  // The breaks above add moves of their own: the limit is held again (Willow Island 53097949687: 11 in 218 s, the limit 10). Also in
  // the parts and the join: they make the same breaks on the same one plan, so they cut the same moves (the plan holds no breaks).
  capTransitions(t.video, t.durationSeconds);
  { softenGraphicHits(t.sfx ?? [], t.video); const shaken = shakeOnImpacts(t.video, t.sfx ?? []); t.video.splice(0, t.video.length, ...shaken.video); if (shaken.report.added) warnings.push(`impact shake: ${shaken.report.added} hit(s) given a camera shake on the hit.`); }
  // 1. Picture: one cached segment per shot, rendered in parallel.
  /** @type {string[]} */
  const segments = new Array(t.video.length);
  const tracked = new Set(requests.map((/** @type {any} */ r) => r.id).filter(Boolean));
  const receipts = new Map();
  const planned = t.video.map((/** @type {any} */ v) => ({ url: v.url, type: v.type }));
  const range = o.part ? partRange(t.video, o.part.index, o.part.count) : { start: 0, end: t.video.length, frames: 0 };
  // A part's first shot that opens with a move from the shot before needs that shot too (its last frame), and
  // that one the shot before it when it also opens with a move: the chain is redone so the frames are the same.
  const needsBefore = (/** @type {number} */ i) => i > 0 && i < t.video.length && Boolean(t.video[i].transition && t.video[i].transition !== "flash" && XFADE[/** @type {keyof typeof XFADE} */ (t.video[i].transition)]) && t.video[i - 1].type !== "black";
  let first = range.start;
  while (first > 0 && needsBefore(first)) first -= 1;
  // M4: designed graphics (Playwright) and the depth camera (Depth Anything V2 small); either one switches
  // itself off with one warning when its tools are missing, and the shot keeps its ffmpeg drawing.
  const pw = o.graphics === false ? null : loadPlaywright();
  let graphicsOn = Boolean(pw);
  // One graphic that cannot be drawn falls back alone; only several in a row (a broken browser) switch the rest off.
  let graphicFails = 0;
  let depthOn = o.depth !== false;
  // Box 9 (BIG-17 Part 5): the depth camera is rationed: people, buildings and equipment, at most every third still, never a read picture.
  const depthIds = depthShots(t.video);
  /** @type {Promise<any> | null} */
  let browser = null;
  try {
  // J1 gate: after the shots are drawn each one is measured; a blank one becomes a designed text card with the spoken words and is drawn again.
  /** @type {Set<number> | null} */
  let only = null;
  const repairedGraphics = new Set();
  // The picture net (render/picture-faults.mjs) after each draw: pictures it refused are never handed to a neighbour.
  const faultNet = String(process.env.ZUPONA_PICTURE_FAULTS ?? "on").toLowerCase() !== "off";
  /** @type {Set<string>} */
  const faultyUrls = new Set();
  /** A shot whose picture the net reads: a photograph or footage, not a designed card, the owner's own picture or the opening. @param {any} v */
  const pictureShot = (v) => v.type === "clip" && Boolean(v.url) && !v.coldOpen && !v.fileHash && v.licence !== OWNER_LICENCE && v.licence !== OWN_MEDIA_LICENCE
    && !(v.chart || v.map || v.counter || v.kinetic || v.chapterTitle || v.graphic || v.moment || v.split?.length);
  /** Shots that were given their neighbour's picture after a faulty draw: if that is refused too, a designed card takes them. @type {Set<number>} */
  const heldAfterFault = new Set();
  for (let pass = 0; pass < 3; pass += 1) {
  // One fresh draw per failed graphic. Do not take a broken segment or its
  // source animation from the same cache on the second attempt.
  const checked = new Set();
  const rejected = new Set();
  const retry = new Set();
  const recoveredMedia = new Set();
  const reservedPresets = new Set(t.video.map((/** @type {any} */ shot) => shot.graphic?.preset).filter(Boolean));
  const recoveryRules = { structure: /** @type {any} */ (t).visualPlan?.structure, never: /** @type {any} */ (t).visualPlan?.never ?? [] };
  /** @param {any} shot @param {number} index @param {string[]} notes */
  const recoverMedia = (shot, index, notes) => {
    if (o.graphics === false) return null;
    const card = recoveryCard(shot, t.captions, recoveryRules);
    if (!card) return null;
    const preset = card.graphic?.preset;
    if (preset) {
      if (reservedPresets.has(preset)) return null;
      const clip = threeDClipForShot(card, { dir: o.threeDClips ?? process.env.ZUPONA_3D_CLIPS });
      if (!clip) return null;
      const ratio = card.frames / (t.fps * clip.seconds);
      if (!(ratio >= 0.5 && ratio <= 2)) return null;
      reservedPresets.add(preset);
      card.reconstruction = true;
    } else if (!graphicsOn) return null;
    recoveredMedia.add(index);
    repairedGraphics.add(index);
    notes.push(shot.id + ": media unavailable, drawing " + card.graphic.template + " from narration.");
    return card;
  };
  /** @param {any} v @param {number} i @param {any} stats this shot's own counters @param {string[]} warnings this shot's own warnings @returns {Promise<void>} */
  const drawShot = async (v, i, stats, warnings) => {
    if (i < first || i >= range.end) return;
    if (only && !only.has(i)) return;
    if (!(Number(v.frames) > 0)) return; // a shot of no frames is never drawn or joined (render/picture-clock.mjs)
    // v: bump whenever the way a shot is drawn changes, so cached shots from an older look are redone.
    // The Edit Director's moves join the key only when a shot has them, so every other cached shot stays valid.
    const moves = { ...(v.punchIns?.length || v.shakes?.length ? { punchIns: v.punchIns ?? [], shakes: v.shakes ?? [] } : {}), ...(v.fileHash ? { file: v.fileHash } : {}), ...(v.chart ? { chart: v.chart } : {}), ...(v.highlight ? { highlight: v.highlight } : {}), ...(v.still && v.frame ? { frame: v.frame } : {}), ...(v.still && v.focus ? { focus: v.focus } : {}), ...(v.moment ? { moment: [v.moment.template, v.moment.data, Math.round((v.moment.at - v.start) * 100), Math.round(v.moment.seconds * 100), checksMotion(v.moment.template) ? 3 : 2, ...(v.moment.sourceFrame ? [v.moment.sourceFrame] : [])] } : {}), ...(v.still && v.move ? { move: [v.move.kind, v.move.amount, v.move.dir, v.move.ease, v.move.why.startsWith("reduced")] } : {}) };
    const requested = v.type === "card" ? graphicFor(v, { counterParts }) : null;
    const clip3d = o.graphics !== false && !retry.has(i) && requested?.template === "mechanism"
      ? threeDClipForShot(v, { dir: o.threeDClips ?? process.env.ZUPONA_3D_CLIPS }) : null;
    const graphic = graphicsOn || clip3d ? requested : null;
    if (requested?.template === "mechanism" && !graphicsOn && !clip3d && o.requireGraphics)
      throw new Error(`${v.id}: required animation unavailable`);
    const designed = graphic && !graphic.alpha ? graphic : null;
    // The look of an M4 shot joins the key only for shots it draws, so every other cached shot stays valid.
    const kitShot = Boolean(designed && v.type === "card" && isKitShot(v, { counterParts }));
    if (kitShot && v.chapterTitle) warnings.push(`${v.id}: the chapter title "${v.chapterTitle}" is not drawn over a finished ${designed?.template} graphic; give the chapter its own card or footage.`);
    const version = retry.has(i) ? "verified-redraw-1" : designed?.template === "mechanism" || designed?.template === "counter" ? 2 : 1;
    const m4 = { ...(v.type === "card" && !kitShot && !v.map && (designed || v.style === "paper" || v.backdrop) ? { drift: CARD_DRIFT } : {}), ...(clip3d ? { clip3d: [clip3d.file, clip3d.seconds, clip3d.hash, Boolean(v.reconstruction), t.height > t.width ? "vertical3" : "fit2"] } : {}), ...(designed ? { graphic: [designed.template, designed.data, version] } : {}), ...(depthOn && v.still && v.frame !== "print" && v.shotType !== "photo-designed" && depthIds.has(String(v.id)) ? { depth: 1 } : {}) };
    const key = hash({ v: 27, ...(retry.has(i) ? { redraw: 1 } : {}), bd: v.backdrop ?? null, ...(v.ambientBackdrop ? { ambient: SEA_GRADE } : {}), ...(v.backdropIn || v.coldOpen ? { bi: [v.backdropIn ?? 0, Boolean(v.coldOpen)] } : {}), ...moves, ...m4, map: v.map ?? null, transition: v.transition === "flash" || v.transition === "glitch" || v.transition === "leak" ? v.transition : null, still: Boolean(v.still), look: filmLook, fadeIn: v.fadeIn ?? 0, fadeOut: v.fadeOut ?? 0, speed: v.speed ?? 1, chapterTitle: v.chapterTitle ?? "", split: v.split ?? null, style: v.style ?? "plain", kinetic: Boolean(v.kinetic), in: v.sourceIn ?? 0, counter: Boolean(v.counter), type: v.type, url: v.url, text: v.text, title: v.title, chip: screenChip(v), creditTop: screenCreditTop(v), motion: v.motion, frames: v.frames, w: t.width, h: t.height, fps: t.fps, font });
    const file = join(dirs.segments, `${String(i).padStart(5, "0")}-${key}.mp4`);
    segments[i] = file;
    // The picture's measured mid-tone travels beside its segment (W8): a shot reused from the cache still reports its
    // exposure, so the finish card measures every cut of a re-render (autofix, a part drawn again), not only the redrawn ones.
    const exposureNote = join(dirs.exposure, basename(file).replace(/\.mp4$/i, ".json"));
    /** @param {any} rec */
    const keepReading = (rec) => { const c = /** @type {any} */ (stats); c.exposure = [...(c.exposure ?? []).filter((/** @type {any} */ e) => e.at !== i), ...(rec ? [{ ...rec, at: i }] : [])]; };
    if (existsSync(file)) {
      stats.segmentsCached += 1;
      if (existsSync(exposureNote)) { try { keepReading(JSON.parse(readFileSync(exposureNote, "utf8"))); } catch { /* an unreadable note is no reading */ } }
      return;
    }
    keepReading(null);
    /** @type {{ id: string, luma: number, brightness: number, cast: any } | null} the picture's reading, kept once its segment is drawn */
    let reading = null;
    /** @param {unknown} luma @param {{ brightness: number, cast: any } | null} fix */
    const measured = (luma, fix) => { reading = isCommentCard(v) || luma === null || luma === undefined || !Number.isFinite(Number(luma)) ? null : { id: String(v.id ?? ""), luma: Number(luma), brightness: fix?.brightness ?? 0, cast: fix?.cast ?? null }; };
    /** @type {string[]} */
    let input = [];
    /** @type {string[]} */
    const chain = [];
    let type = v.type;
    // Two inputs (a parallax photo) need a filter graph instead of a simple filter chain.
    let complex = false;
    // Spares (engine/src/timeline.mjs attachSpares): a picture that cannot be downloaded, or a clip that is all
    // slate or black, gives way to the next picture ranked for the same shot before any card is drawn.
    const spares = [...(v.spares ?? [])];
    let heldClip = false;
    /** @param {unknown} error @returns {boolean} true when a spare took the shot's place (try again) */
    const nextSpare = (error) => {
      // The first spare no other shot of this render shows: many shots of one subject share the same best spare, and
      // film 721 showed one photograph 23 times because every refused clip fell on it.
      const free = spares.findIndex((x) => !t.video.some((/** @type {any} */ o2) => o2 !== v && o2.url === x.url));
      const s = spares.splice(Math.max(0, free), 1)[0];
      if (!s) return false;
      const counts = /** @type {any} */ (stats);
      counts.sparesUsed = (counts.sparesUsed ?? 0) + 1;
      counts.spareSwaps = [...(counts.spareSwaps ?? []), { id: v.id, from: v.url, to: s.url, why: String(error instanceof Error ? error.message : error).slice(0, 160) }];
      v.url = s.url;
      // A framing (a document's crop, its highlight, the paper look) was measured on the refused picture: on the spare it would
      // cut an arbitrary piece out of another picture (a flat white corner, a strip of sky), so it goes with the picture.
      dropFraming(v);
      wearRecord(v, s);
      recolour(v);
      moveAiLabel(v, s, [...(o.bank ?? []), ...(o.bankAi ?? [])]);
      if (Number.isFinite(s.relevance)) v.relevance = s.relevance; else delete v.relevance;
      v.sourceIn = s.still ? 0 : Number(s.sourceIn) || 0;
      delete v.playsOn; // it carried the first picture on; the spare is another one
      if (s.still) { v.still = true; delete v.speed; if (!v.move?.kind) Object.assign(v, movedStill(v, t.fps)); } else { delete v.still; delete v.move; delete v.frame; delete v.focus; }
      input = [];
      chain.length = 0;
      type = v.type;
      complex = false;
      return true;
    };
    // With no spare left, the shot holds the picture beside it, moving (never a text card while a picture stands next to it).
    const tried = new Set([String(v.url)]);
    /** @param {unknown} error @returns {boolean} true when a neighbour's picture took the shot (try again) */
    const holdNeighbour = (error) => {
      const donor = neighbourPicture(t.video, i, tried, under.get(v.id));
      if (!donor) return false;
      tried.add(String(donor.url));
      warnings.push(`${v.id}: its own picture could not be ${/** @type {any} */ (error)?.black ? "used" : "downloaded"} (${error instanceof Error ? error.message.slice(0, 160) : error}); the picture of ${donor.id} is held, moving.`);
      v.url = donor.url;
      holdPicture(v, donor, "held: its own picture could not be used");
      input = [];
      chain.length = 0;
      complex = false;
      return true;
    };
    for (;;) {
    // A film marked "still" is played, never frozen on its first frame (often a title card): engine/src/split-shots.mjs.
    if (type === "clip" && v.url && v.still && !isVideoUrl(v.url)) {
      try {
        // A photograph: framed once over a blurred copy of itself (so a portrait or odd shape fills the frame),
        // then moved slowly (push in, pull out or pan, in turn) so it lives on screen like footage.
        if (v.crop && v.cropOf && String(v.cropOf) !== String(v.url)) {
          warnings.push(`${v.id}: its framing was measured on another picture; the whole picture is shown.`);
          dropFraming(v);
        }
        const whole = await fetchClip(v.url);
        // A scanned report page is shown for its photograph, never for its paper and captions (render/page-photo.mjs).
        if (isReportPage(v)) {
          const scan = await grayOf(whole, { ffmpeg }).catch(() => null), photo = scan ? pagePhoto(scan.gray, scan.w, scan.h) : null;
          if (photo && !(v.crop && onPhoto(v.crop, photo))) {
            dropFraming(v);
            v.crop = photo; v.cropOf = String(v.url);
          }
        }
        if (v.crop) {
          const page = await grayOf(whole, { ffmpeg }).catch(() => null);
          if (page && cropOffPicture(contentBox(page.gray, page.w, page.h), v.crop)) {
            warnings.push(`${v.id}: the framing fell on the page's paper under the picture; the whole picture is shown.`);
            delete v.crop; delete v.docMoment; delete v.highlight; delete v.framing;
            if (v.frame === "print") delete v.frame;
            if (v.style === "paper") delete v.style;
          }
        }
        const framedRaw = v.crop ? await cropStill(whole, v.crop, dirs.cards, ffmpeg) : whole; // W13: a figure / line / detail framing
        // Credit text burned into the picture ("Wikimedia Commons", "© Getty Images", "Photo: …", a stock mark): a band at the
        // top or bottom is cut away; text across the middle gives the shot to a spare, if there is one (render/still-text.mjs).
        // The owner's own pictures and our drawings carry none. ZUPONA_STILL_TEXT=off turns the reading off.
        let raw = framedRaw;
        let textCut = false;
        if (process.env.ZUPONA_STILL_TEXT !== "off" && v.licence !== OWNER_LICENCE && !v.ai && !v.illustration) {
          const lines = await readStillText(framedRaw, { ffmpeg, dir: dirs.cards });
          if (lines) {
            stats.stillsRead = (stats.stillsRead ?? 0) + 1;
            const act = stillTextAction(creditLines(lines));
            if (act.action !== "keep") stats.stillTextFound = (stats.stillTextFound ?? 0) + 1;
            if (act.action === "crop") {
              raw = await cropStill(framedRaw, act.crop, dirs.cards, ffmpeg);
              textCut = true;
              stats.stillTextCut = (stats.stillTextCut ?? 0) + 1;
              warnings.push(`${v.id}: credit text burned into the picture cut away ("${act.text}").`);
            } else if (act.action === "refuse") {
              // Only a spare takes the shot: holding the neighbour's picture is itself a defect the gate blocks ("could not be used").
              if (spares.length) {
                stats.stillTextRefused = (stats.stillTextRefused ?? 0) + 1;
                throw Object.assign(new Error(`credit text burned into the picture ("${act.text}")`), { black: true });
              }
              // No spare: the credit lines are blurred where they stand, so the text cannot be read (never left as it is).
              const blurred = await blurStillText(framedRaw, act.boxes, dirs.cards, ffmpeg);
              if (blurred !== framedRaw) {
                raw = blurred;
                textCut = true;
                stats.stillTextBlurred = (stats.stillTextBlurred ?? 0) + 1;
                warnings.push(`${v.id}: credit text burned into the picture blurred, no other picture to take the shot ("${act.text}").`);
              } else {
                stats.stillTextKept = (stats.stillTextKept ?? 0) + 1;
                warnings.push(`${v.id}: credit text burned into the picture, no other picture to take the shot ("${act.text}").`);
              }
            }
          }
        }
        // Stage 3: a still that would be shown soft (enlarged to fill, a cut-out detail, a soft scan) is first enlarged by the
        // platform's own upscaler (render/sharpen); a sharp picture, or any failure, keeps its own pixels.
        const src = await sharpenStill(raw, { dir: dirs.cards, width: Math.round(t.width * 1.25), height: Math.round(t.height * 1.25), log });
        // A still that is a text slate (a video's title card saved as its thumbnail) is not a picture either.
        const look = await probeClipWindow({ file: src, at: 0, span: 1, ffmpeg }).catch(() => null);
        if (look && !v.crop && (stillSlateShare(look.frames) ?? 0) > 0) throw new Error("the picture is a text slate, not a photograph");
        // W3 round 2: a still that is almost all black (an unexposed film-negative frame with a Kodak edge print, run 50332059096: SC0046-1,
        // SC0047-2, SC0056-1 = 11 "black or empty" stretches) gives way to the next ranked picture, like a night clip does. A dark photograph with a real bright part stays.
        // With no spare left the picture beside it is held instead: Deepwater run 51662354523 kept a night photograph
        // that drew 5 s of nearly black screen. The owner's own picture and the opening shot are never swapped here.
        if (look && (spares.length || !v.coldOpen && !v.fileHash && v.licence !== OWNER_LICENCE && neighbourPicture(t.video, i, tried, under.get(v.id))) && darkStill(look.frames?.[0])) throw Object.assign(new Error(`the picture is almost black (median brightness ${look.frames?.[0]?.luma})`), { black: true });
        // Its colour cast, taken back to the film's one white (render/white-balance.mjs); a picture the owner supplied keeps its own colours; a toned print is shown grey below and needs none.
        const grey = gradeAsArchive(v) && !v.colourised && isToned(look?.frames?.[0]) && (await oneTint(src, ffmpeg));
        const white = grey || ownColour(v) ? "" : whiteFilter(await measureCast({ file: src, still: true, ffmpeg }));
        if (white) stats.whiteBalanced = (stats.whiteBalanced ?? 0) + 1;
        const n = v.frames;
        const W = t.width;
        const H = t.height;
        const plateKey = hash({ still: v.url, w: W, h: H, ...(v.crop ? { crop: v.crop } : {}), ...(textCut ? { textCut: raw } : {}) });
        // Full frame, always (owner's note on film e0b87efb: small pictures in black, in tilted white borders): the picture's real
        // content box is cut out (no black, no white border, no jagged mosaic edge), then framed by its shape: a camera's crop
        // toward the subject, a slow pan across a panorama or down a portrait; a blurred copy only for a picture too small to
        // fill the frame. No print frame: an archive picture is never a polaroid.
        const shot = await prepareStill({ src, dir: dirs.cards, key: plateKey, width: W, height: H, frames: n, index: i, ffmpeg, ...(v.smallDocument ? { smallDocument: true } : {}), ...(!v.crop && showsPerson(v.sourceTitle) ? { person: true } : {}), band: 1 - (2 * bar) / H });
        // The critic's own rules on the framed picture (render/picture-faults.mjs): black or empty, tilted on a flat ground, or small
        // inside a border. A spare, a drawing or the picture beside it takes the shot (the catch below), never the black itself: a
        // spare or a held picture was never asked at plan time.
        // The owner's own picture and the opening shot keep their pictures.
        if (String(process.env.ZUPONA_PICTURE_FAULTS ?? "on").toLowerCase() !== "off" && !v.coldOpen && !v.fileHash && v.licence !== OWNER_LICENCE && v.licence !== OWN_MEDIA_LICENCE) {
          const fault = await stillFaults(shot.plate, { ffmpeg });
          // The critic reads a page on paper as a designed look (render/film-agents.mjs isDesigned): only the empty rule asks it.
          const paper = v.style === "paper";
          if (fault.empty || (!paper && (fault.tilted || fault.filled < MIN_FILLED))) throw Object.assign(new Error(`the picture would be refused by the critic: ${fault.why}`), { black: true });
        }
        // Its mid-tone, measured on the framed picture, not the whole source: a bright sky that the framing cuts off made
        // a dim picture read bright and be darkened (Teton SC0072). Pulled toward the film's mid-grey before the era grade.
        const framed = await probeClipWindow({ file: shot.plate, at: 0, span: 1, ffmpeg }).catch(() => null);
        const luma = framed?.frames?.[0]?.luma ?? look?.frames?.[0]?.luma;
        const stillFix = isCommentCard(v) ? null : exposureFixForLuma(luma);
        const stillLook = lookOf(v, stillFix);
        // Every measured picture is read, not only the ones that needed a fix: a cut is between two neighbours (W8).
        measured(luma, stillFix);
        const counts = /** @type {any} */ (stats);
        counts.stillFrames = { ...(counts.stillFrames ?? {}), [shot.mode]: (counts.stillFrames?.[shot.mode] ?? 0) + 1 };
        // A photograph as a real camera move through its depth (dolly, orbit or rack focus). "photo-designed"
        // and prints keep the designed photo-on-a-desk below; a flat picture or a missing tool falls through too.
        let deep = false;
        if (m4.depth && shot.mode === "cover" && !shot.trimmed) {
          try {
            const maps = await depthMaps({ src, dir: join(dirs.cards, `${plateKey}-depth`), width: W, height: H });
            if (maps) {
              const mv = depthMoveFor(v.move, i);
              const shot = join(dirs.cards, `${hash({ plateKey, mv, n, fps: t.fps, v: 1 })}-depth.mp4`);
              if (!existsSync(shot)) await renderDepthShot({ maps, move: mv, width: W, height: H, fps: t.fps, frames: n, out: shot + ".part.mp4", ffmpeg }).then(() => renameSync(shot + ".part.mp4", shot));
              input = ["-i", shot];
              chain.push("setsar=1", STILL_CRISP, ...(white ? [white] : []), ...(stillLook.filter ? [stillLook.filter] : []));
              deep = true;
              stats.depthShots += 1;
            }
          } catch (error) {
            depthOn = false;
            warnings.push(`depth camera off for this render (${error instanceof Error ? error.message.slice(0, 160) : error}); photos keep the still move.`);
          }
        }
        if (deep) {
          // drawn above
        } else {
          input = ["-loop", "1", "-framerate", String(t.fps), "-i", shot.plate];
          // An archive photograph is restored before it moves (gentle denoise, deband, sharpen, a clean upscale
          // of a small still); a modern stock picture or a video clip is never graded as archive
          // (engine/src/picture-craft.mjs). The grade sits first in the chain, under the film's own look.
          // A toned black-and-white archive print (sepia) is shown as plain black and white, never as a colour cast (isToned).
          const grade = gradeAsArchive(v) ? [archiveGrade({ width: shot.content?.width, height: shot.content?.height }), ...(grey ? ["hue=s=0"] : [])].join(",") : "";
          // The exposure fix is inside stillLook.filter (gradeForShot): added here as well, it was applied twice.
          if (shot.filter) chain.push([grade, white, shot.filter].filter(Boolean).join(","), "setsar=1", STILL_CRISP, ...(stillLook.filter ? [stillLook.filter] : []));
          else chain.push(`${[grade, white].filter(Boolean).map((f) => f + ",").join("")}${stillMove(v.focus, false, i, n, v.move)}:d=1:s=${W}x${H}:fps=${t.fps}`, "setsar=1", STILL_CRISP, ...(stillLook.filter ? [stillLook.filter] : []));
        }
      } catch (error) {
        if (nextSpare(error)) continue;
        stats.clipsFailed += 1;
        const card = recoverMedia(v, i, warnings);
        if (card) return drawShot(card, i, stats, warnings);
        if (holdNeighbour(error)) continue;
        warnings.push(`${v.id}: picture could not be downloaded (${error instanceof Error ? error.message : error}); a text card stands in.`);
        type = "card";
        // Never the renderer's empty dark ground: the shot's own brief goes on the paper card (see
        // render/fallback-card.mjs; the Apollo and Chicago films both had a black frame here).
        applyStandInCard(v);
        if (!String(v.text ?? "").trim()) v.text = spokenOver(t.captions, Number(v.start), Number(v.end)) || String(t.title ?? "Engineering disasters");
      }
    } else if (type === "clip" && v.url) {
      try {
        let src = await fetchClip(v.url);
        // B2: black inside the source clip is the film's worst picture defect, so the window is probed
        // first. A dirty window moves its in-point; a clip with no clean window is never drawn black —
        // the shot takes the designed stand-in card below and the report names the clip.
        const need = Math.max(0.2, (Number(v.end) - Number(v.start)) * (v.speed && v.speed < 1 ? v.speed : 1));
        let asked = Math.max(0, Number(v.sourceIn) || 0);
        // A clip over the size limit is on disk only as far as its first part (partialClip). A shot past it fetches its own seconds
        // (clipWindow); only when even those cannot be read does the next picture take the shot, never a stretched end.
        let shift = 0, windowed = false;
        if (!partialCovers(src, asked, need)) {
          const kept = partialSeconds(src);
          const w = await clipWindow(partialSource(src) ?? String(v.url), join(dirs.clips, basename(src)), asked, need, { ffmpeg }).catch((error) => {
            throw new Error(`only the clip's first ${kept?.toFixed(1)} s are on disk (the file is over the size limit), the shot plays ${asked.toFixed(1)}-${(asked + need).toFixed(1)} s, and those seconds could not be fetched (${error instanceof Error ? error.message.slice(0, 160) : error})`);
          });
          shift = asked - w.at;
          windowed = true;
          src = w.file;
          asked = w.at;
        }
        const length = await clipDuration({ file: src, ffmpeg });
        // A bank's small footage of the event is never enlarged and never played twice inside one shot.
        const small = await smallEventClip({ url: v.url, file: src, ffmpeg });
        if (small) { v.motion = "none"; v.punchIns = undefined; v.shakes = undefined; }
        if (small && spares.length && length && need > length + 0.5) throw Object.assign(new Error(`the clip is ${length.toFixed(1)} s and the shot ${need.toFixed(1)} s`), { black: true });
        const past = ARCHIVE_FILM.test(String(v.url)) && !v.coldOpen && !windowed ? pastTitles(asked, length) : asked;
        // Footage held from beside a donor's window can run past the file's end: the window stays inside the file.
        const at = v.playsOn ? await insideClip({ file: src, at: asked, need, ffprobe }) : length && past + need > length ? Math.max(0, Math.round((length - need) * 100) / 100) : past;
        const win = await blackGuardedWindow({ src, at, need, ffmpeg, cacheDir: dirs.cards, sentence: String(v.brief ?? ""), noBest: Boolean(v.coldOpen) || Boolean(v.playsOn) || process.env.ZUPONA_BEST_WINDOW === "off" || Number(v.speed) > 0 && Number(v.speed) < 1 });
        if (win.moved && win.clean) warnings.push(`${v.id}: the clip's in-point moved from ${Number(v.sourceIn ?? 0).toFixed(1)} s to ${Math.round((Number(win.start) + shift) * 100) / 100} s (black inside the original window).`);
        // BIG-11 Part 1: the same measured mid-tone match as a still, and the era grade for old footage.
        const clipFix = exposureFixForLuma(win.luma);
        const clipLook = lookOf(v, clipFix);
        measured(win.luma, clipFix);
        // A probe that could not run leaves the clip unverified (the critic still measures the master);
        // a probe that ran and found black is a hard stop for this clip.
        if (!win.probed) warnings.push(`${v.id}: the clip was not checked for black (${win.problem}); it is used unverified.`);
        else if (!win.clean) throw Object.assign(new Error(win.problem), { black: true });
        // A night window (mostly black around one light) gives way to the next ranked picture; with no spare it stays.
        if (spares.length && tooDark(win.luma)) throw Object.assign(new Error(`the clip is mostly dark (median brightness ${win.luma})`), { black: true });
        // A window that is mostly empty picture (a near-black abstract loop) is not shown while another picture is at hand.
        // The owner's own footage is never swapped out: it is his choice (render/own-pictures.mjs).
        const another = () => !v.fileHash && v.licence !== OWNER_LICENCE && (spares.length > 0 || Boolean(neighbourPicture(t.video, i, tried, under.get(v.id))));
        if (!v.coldOpen && another() && Number(await emptyShare({ file: src, at: win.start ?? 0, span: Math.min(need, 8), ffmpeg })) >= 0.5) throw Object.assign(new Error("the clip is almost empty picture"), { black: true });
        // A clip that strobes (brightness jumping between two frames) is flicker on screen: the next picture takes the shot.
        const step = await biggestStep({ file: src, at: win.start ?? 0, span: Math.min(need, 8), ffmpeg });
        if (step !== null && step >= STROBE_STEP && !v.coldOpen && another()) throw Object.assign(new Error(`the clip flashes (brightness steps ${Math.round(step)} between two frames)`), { black: true });
        // Bars burned into the clip (a pillarboxed phone video, a letterboxed news clip): the picture is cut out of them
        // before it is framed, or the shot goes to a spare when the picture inside is too small (render/clip-bars.mjs).
        const bars = small ? { action: "keep", share: 1, filter: "" } : await clipBars({ file: src, at: win.start ?? 0, need, ffmpeg });
        if (bars.action === "refuse") throw Object.assign(new Error(`the picture fills only ${Math.round(bars.share * 100)}% of the clip, inside burned-in bars`), { black: true });
        if (bars.action === "crop") warnings.push(`${v.id}: burned-in bars cut away (the picture was ${Math.round(bars.share * 100)}% of the clip).`);
        // A burned-in corner logo (a station's mark, a stock site's watermark), read with the critic's own detector on the
        // window this shot shows: the shot gives way to a spare, or the corner is cut away (render/clip-logo.mjs).
        // A clip cut out of its bars is read as the film frames it (the bars' crop first): it was skipped before, and a pillarboxed
        // news clip is where a station's mark sits.
        const logo = small || process.env.ZUPONA_LOGO_GUARD === "off" || unmarkedStock(v.url) ? null : await clipLogo({ file: src, at: win.start ?? 0, need, ffmpeg, before: bars.filter || "", skip: ownOverlayCorners(v) }).catch(() => null);
        if (logo?.found && spares.length) { stats.logosRefused += 1; throw Object.assign(new Error(`a burned-in logo in the ${logo.corner} corner`), { black: true }); }
        if (logo?.found) { stats.logosCut += 1; warnings.push(`${v.id}: a burned-in logo in the ${logo.corner} corner cut away (no spare).`); }
        // A cut inside the source (an archive reel spliced from two takes) is a one-frame jump the critic blocks as a glitch
        // (Challenger run 52811123447: SC0188-1 and SC0200-3, the Ranger 8 reel, jumps of 54 and 71 levels). The window moves past
        // the jump, or before it, when the clip has room; otherwise another picture takes the shot when there is one.
        let start = Number(win.start ?? 0);
        if (!v.coldOpen && !small && String(process.env.ZUPONA_PICTURE_FAULTS ?? "on").toLowerCase() !== "off") {
          const inner = (/** @type {number[] | null} */ js) => (js ?? []).filter((j) => j >= 0.5 && j <= need - 0.5);
          const jumps = inner(await clipJumps({ file: src, at: start, need, ffmpeg, before: bars.filter || "" }));
          if (jumps.length) {
            const tries = [start + jumps[jumps.length - 1] + 0.3, start + jumps[0] - 0.3 - need].filter((x) => x >= 0 && (!length || x + need <= length));
            let moved = false;
            for (const at2 of tries) {
              const w2 = await safeClipWindow({ file: src, at: at2, need, ffmpeg }).catch(() => null);
              if (!w2?.clean || Math.abs(Number(w2.start) - at2) > 0.05) continue;
              if (inner(await clipJumps({ file: src, at: at2, need, ffmpeg, before: bars.filter || "" })).length) continue;
              warnings.push(`${v.id}: a cut inside the clip at ${(start + jumps[0]).toFixed(1)} s; the window moved from ${start.toFixed(1)} s to ${at2.toFixed(1)} s.`);
              start = Math.round(at2 * 100) / 100;
              moved = true;
              break;
            }
            if (!moved && another()) throw Object.assign(new Error(`a cut inside the clip's window (a jump at ${(start + jumps[0]).toFixed(1)} s)`), { black: true });
            if (!moved) warnings.push(`${v.id}: a cut inside the clip at ${(start + jumps[0]).toFixed(1)} s and no other picture to take the shot.`);
          }
        }
        // A clip shorter than what the shot needs from it is never looped: the loop's seam is a jump back to its first frame (a glitch)
        // and a window past the file's end is no picture at all. It is slowed to fit when that stays gentle, else its last frame is held
        // under the shot's move; with another picture at hand a far too short clip gives way.
        const left = length ? Math.max(0, length - start) : null;
        const short = left !== null && left > 0.1 && need > left + 1 / t.fps;
        if (short && left / need < CLIP_STRETCH_MIN && !v.coldOpen && another()) throw Object.assign(new Error(`the clip has ${left.toFixed(1)} s from its in-point and the shot needs ${need.toFixed(1)} s`), { black: true });
        // Footage that stands still on its own gets the camera a still would get.
        heldClip = Boolean(win.held) && !small;
        input = [...(start ? ["-ss", String(start)] : []), ...(short ? [] : ["-stream_loop", "-1"]), "-i", src];
        // Slow motion written in the script stretches the clip before it is framed.
        if (v.speed && v.speed < 1) chain.push(`setpts=PTS/${v.speed}`);
        if (short) {
          const stretch = need / /** @type {number} */ (left);
          if (stretch <= 1 / CLIP_STRETCH_MIN) chain.push(`setpts=PTS*${stretch.toFixed(4)}`);
          // Always a held last frame after it: a clip a frame short of its shot ends the segment early, and the join shows nothing there.
          chain.push(`tpad=stop_mode=clone:stop_duration=${(Number(v.frames) / t.fps).toFixed(3)}`);
          warnings.push(`${v.id}: the clip has ${/** @type {number} */ (left).toFixed(1)} s for a shot that needs ${need.toFixed(1)} s; ${stretch <= 1 / CLIP_STRETCH_MIN ? "slowed to fit" : "its last frame is held"}, never looped.`);
        }
        if (bars.filter) chain.push(bars.filter);
        // A real archive film's own black matte is cut away and a faded colour stock's cast taken back (render/clip-probe.mjs archiveFilmFix).
        // When clip-bars already cut the bars, only the colour fix is kept: its crop box was measured on the uncut frame.
        let recoloured = "";
        if (ARCHIVE_FILM.test(String(v.url))) { const fix = (await archiveFilmFix({ file: src, at: start, ffmpeg })).filter((f) => !(bars.filter && f.startsWith("crop="))); recoloured = fix.filter((f) => f.startsWith("lutyuv")).join(","); if (fix.length) { chain.push(...fix); warnings.push(`${v.id}: the archive film was cleaned (${fix.map((f) => f.split("=")[0]).join(", ")}).`); } }
        const white = ownColour(v) ? "" : whiteFilter(await measureCast({ file: src, at: start, need, before: recoloured, ffmpeg }));
        if (white) { stats.whiteBalanced = (stats.whiteBalanced ?? 0) + 1; chain.push(white); }
        // The corner is cut last: the archive matte's box was measured on the whole frame, and a box bigger than an
        // already cut picture stops ffmpeg (and with it the whole film).
        if (logo?.found) chain.push(cropAway(logo.corner));
        chain.push(frame);
        if (v.motion === "push") chain.push(`zoompan=z='1+0.06*on/${v.frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${t.width}x${t.height}:fps=${t.fps}`);
        // A calm modern shot keeps the breath of a handheld camera (BIG-11 Part 2); a written move keeps its own.
        // Small bank footage too: the breath is a 0.5 % crop, not the enlarging push it is spared.
        const drift = v.motion === "push" ? null : handheldMove({ seconds: v.frames / t.fps, level: /** @type {any} */ (t.motion?.level ?? "balanced"), live: true });
        if (drift) chain.push(...handheldFilter(drift, { width: t.width, height: t.height, fps: t.fps }).split(","));
        // What was really done travels with the shot's reading (a part render's too), so the finish card counts
        // only the clips that were left on a locked-off frame.
        if (reading) /** @type {any} */ (reading).floated = Boolean(drift) || v.motion === "push";
        if (clipLook.filter) chain.push(clipLook.filter);
      } catch (error) {
        if (nextSpare(error)) continue;
        stats.clipsFailed += 1;
        const card = recoverMedia(v, i, warnings);
        if (card) return drawShot(card, i, stats, warnings);
        if (holdNeighbour(error)) continue;
        warnings.push(/** @type {any} */ (error)?.black
          ? `${v.id}: the clip was refused, black picture inside its window (${error instanceof Error ? error.message : error}); a designed card stands in.`
          : `${v.id}: clip could not be downloaded (${error instanceof Error ? error.message : error}); a text card stands in.`);
        type = "card";
        applyStandInCard(v);
        if (!String(v.text ?? "").trim()) v.text = spokenOver(t.captions, Number(v.start), Number(v.end)) || String(t.title ?? "Engineering disasters");
      }
    }
    break;
    }
    const H = t.height;
    const W = t.width; // the date plate (dateStamp) uses it; only some inner blocks declared their own
    let mapped = false;
    /** @type {string} */
    let spaceClip = "";
    if (type === "card" && v.map?.to) {
      try {
        // A route: the line draws itself from the first place to the second, then the second name appears.
        const W = t.width;
        const key = hash({ route: v.map, w: W, h: H, v: 1 });
        const basePng = join(dirs.cards, `${key}-base.png`);
        const linePng = join(dirs.cards, `${key}-line.png`);
        const r = routeSvgs({ from: v.map, to: v.map.to, width: W, height: H });
        if (!existsSync(basePng) || !existsSync(linePng)) {
          writeFileSync(basePng.replace(/\.png$/, ".svg"), r.base);
          writeFileSync(linePng.replace(/\.png$/, ".svg"), r.line);
          await run(ffmpeg, ["-v", "error", "-y", "-i", basePng.replace(/\.png$/, ".svg"), "-frames:v", "1", basePng]);
          await run(ffmpeg, ["-v", "error", "-y", "-i", linePng.replace(/\.png$/, ".svg"), "-frames:v", "1", "-pix_fmt", "rgba", linePng]);
        }
        const [ax, ay] = r.a.map((n) => Math.round(n));
        const [bx, by] = r.b.map((n) => Math.round(n));
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = Math.max(1, dx * dx + dy * dy);
        const draw = Math.max(0.8, Math.min(2.4, (v.frames / t.fps) * 0.6)).toFixed(2);
        input = ["-loop", "1", "-framerate", String(t.fps), "-i", basePng, "-loop", "1", "-framerate", String(t.fps), "-i", linePng];
        complex = true;
        // A drawn map is our own graphic: it stays clean (no era grade, no house grade).
        chain.push(`[1]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*lte(((X-${ax})*${dx}+(Y-${ay})*${dy})/${len2},T/${draw})'[rl];[0]format=rgba[rb];[rb][rl]overlay=format=auto,format=yuv420p`, "setsar=1");
        const label = (/** @type {string} */ words, /** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ from, /** @type {string} */ name) => (words && font ? `drawtext=expansion=none:textfile='${escPath(writeText(words.toUpperCase(), name))}':fontfile='${escPath(font)}':fontcolor=white:fontsize=${Math.round(H * 0.048)}:box=1:boxcolor=black@0.55:boxborderw=${Math.round(H * 0.012)}:x=${Math.min(W - Math.round(W * 0.25), x + Math.round(H * 0.04))}:y=${Math.max(Math.round(H * 0.04), y - Math.round(H * 0.09))}:alpha='min(1,max(0,(t-${from})/0.4))'` : "");
        chain.push(...[label(v.map.label, ax, ay, "0.15", "route-from"), label(v.map.to.label, bx, by, draw, "route-to")].filter(Boolean));
        mapped = true;
      } catch (error) {
        warnings.push(`${v.id}: the route map could not be drawn (${error instanceof Error ? error.message : error}); a text card stands in.`);
      }
    } else if (type === "card" && v.map && process.env.ZUPONA_SPACE_ZOOM !== "off" && (await spaceZoom({ lat: Number(v.map.lat), lon: Number(v.map.lon), frames: v.frames, fps: t.fps, width: t.width, height: t.height, dir: join(dirs.cards, "space"), ffmpeg, ...zoomLevels(v.map) }).then((f) => { spaceClip = f; return true; }, (error) => { warnings.push(`${v.id}: the zoom from space could not be made (${error instanceof Error ? error.message.slice(0, 120) : error}); the drawn map stands in.`); return false; }))) {
      // From space to the place (render/space-zoom.mjs): real satellite pictures, level by level, then its name.
      input = ["-i", spaceClip];
      chain.push("setsar=1");
      // The exact spot: a target square lands on the point as the zoom reaches it, then the name (and its region) under it.
      const land = ((v.frames / t.fps) * (1 - SPACE_ZOOM.hold)).toFixed(2);
      const box = Math.round(H * 0.07), thick = Math.max(2, Math.round(H * 0.004));
      // A whole state has no one spot: the zoom stops while the state is still in view, with no square.
      if (!stateLevel(v.map.label)) chain.push(`drawbox=x=(iw-${box})/2:y=(ih-${box})/2:w=${box}:h=${box}:color=0xF2A93B@0.95:t=${thick}:enable='gte(t,${land})'`);
      const name = [v.map.label, v.map.context].filter(Boolean).join(" · ").toUpperCase();
      if (name && font) chain.push(`drawtext=expansion=none:textfile='${escPath(writeText(name, "map-label"))}':fontfile='${escPath(font)}':fontcolor=white:fontsize=${Math.round(H * 0.052)}:borderw=3:bordercolor=black@0.6:x=(w-text_w)/2:y=h*0.78:alpha='min(1,max(0,(t-${land})/0.4))'`);
      if (mono) chain.push(`drawtext=expansion=none:textfile='${escPath(writeText(SPACE_ZOOM.credit, "map-credit"))}':fontfile='${escPath(mono)}':fontcolor=white@0.75:fontsize=${Math.max(10, Math.round(H * 0.018))}:x=w-text_w-${Math.round(t.width * 0.02)}:y=h-text_h-${Math.round(H * 0.02)}`);
      mapped = true;
    } else if (type === "card" && v.map) {
      try {
        // An animated map (B2 §3): the country lit, a pin at the centre, then an eased fly from the region
        // to the place (48° of longitude down to 16°), landing at the raster's own resolution, and its name.
        const png = join(dirs.cards, `${hash({ map: v.map, w: t.width, h: t.height, v: 2 })}.png`);
        if (!existsSync(png)) {
          const svg = png.replace(/\.png$/, ".svg");
          writeFileSync(svg, mapSvg({ lat: v.map.lat, lon: v.map.lon, width: t.width * MAP_FLY.zoom, height: t.height * MAP_FLY.zoom, spanDeg: MAP_FLY.wideDeg }));
          await run(ffmpeg, ["-v", "error", "-y", "-i", svg, "-frames:v", "1", png]);
        }
        input = ["-loop", "1", "-framerate", String(t.fps), "-i", png];
        // Our own map is clean, never era-graded (the map is a design, not archive footage).
        chain.push(`zoompan=z='1+${MAP_FLY.zoom - 1}*${easeExpr("inOut", v.frames)}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${t.width}x${t.height}:fps=${t.fps}`, "setsar=1");
        if (v.map.label && font) chain.push(`drawtext=expansion=none:textfile='${escPath(writeText(v.map.label.toUpperCase(), "map-label"))}':fontfile='${escPath(font)}':fontcolor=white:fontsize=${Math.round(H * 0.052)}:box=1:boxcolor=black@0.55:boxborderw=${Math.round(H * 0.014)}:x=w/2+${Math.round(H * 0.06)}:y=h/2-${Math.round(H * 0.1)}:alpha='min(1,max(0,(t-0.35)/0.4))'`);
        mapped = true;
      } catch (error) {
        warnings.push(`${v.id}: the map could not be drawn (${error instanceof Error ? error.message : error}); a text card stands in.`);
      }
    }
    if (mapped && v.map) stats.mapsDrawn = (stats.mapsDrawn ?? 0) + 1;
    // BIG-5 Part 2: every card the plan designs is counted, drawn or not, so the report shows planned vs drawn.
    if (type === "card" && !mapped) { const g = graphicFor(v, { counterParts }); if (g && !g.alpha) stats.designedPlanned += 1; }
    // Cinema 3D: the filmed reconstruction of the event (render/cinema/), its own colours, said to be one in the corner.
    const cinema = designed && !mapped ? cinemaOf(v) : null;
    if (cinema) {
      try {
        const clip = await fetchClip(String(cinema.url));
        input = ["-i", clip];
        chain.push(cinemaFilter({ frames: v.frames, fps: t.fps, width: t.width, height: t.height }, Number(cinema.seconds) || 5));
        if (font) chain.push(`drawtext=expansion=none:textfile='${escPath(writeText(cinemaLabel(cinema).toUpperCase(), cinema.room ? "cinema-room" : cinema.today ? "cinema-today" : "cinema-label"))}':fontfile='${escPath(font)}':fontcolor=white@0.72:fontsize=${Math.round(H * 0.019)}:shadowcolor=black@0.6:shadowx=1:shadowy=1:x=w-tw-${Math.round(H * 0.04)}:y=${Math.round(bar + H * 0.04)}:alpha='min(1,max(0,(t-0.4)/0.5))'`);
        mapped = true;
        /** @type {any} */ (stats).cinemaShots = (/** @type {any} */ (stats).cinemaShots ?? 0) + 1;
      } catch (error) {
        warnings.push(`${v.id}: the 3D reconstruction could not be fetched (${error instanceof Error ? error.message.slice(0, 160) : error}); the flat drawing stands in.`);
      }
    }
    // A stored 3D shot of the moment of failure (render/failure-clips.mjs) plays on the line the visuals file names it for.
    // It is a drawing, and counts as one. The cards of one sentence play it on from where the last one stopped.
    const stored = designed && type === "card" && !mapped ? v.graphic?.data?.failure : null;
    if (stored) {
      try {
        const clip = await fetchClip(await failureUrl(stored.sequence, stored.shot));
        input = ["-i", clip];
        chain.push(failureFilter({ frames: v.frames, fps: t.fps, width: t.width, height: t.height }, v.graphic.data, /** @type {any} */ (FAILURES)[stored.sequence].seconds));
        if (font) chain.push(`drawtext=expansion=none:textfile='${escPath(writeText(/** @type {any} */ (FAILURES)[stored.sequence].label ?? FAILURE_LABEL, "failure-label"))}':fontfile='${escPath(font)}':fontcolor=white@0.72:fontsize=${Math.round(H * 0.019)}:shadowcolor=black@0.6:shadowx=1:shadowy=1:x=w-tw-${Math.round(H * 0.04)}:y=${Math.round(bar + H * 0.04)}`);
        mapped = true;
        stats.designedShots += 1;
        log(`3D failure shot: ${stored.sequence} "${stored.shot}" on ${v.id}.`);
      } catch (error) {
        warnings.push(`${v.id}: the stored 3D shot ${stored.sequence} "${stored.shot}" could not be fetched (${error instanceof Error ? error.message.slice(0, 160) : error}); the flat drawing stands in.`);
      }
    }
    // BIG-9: a mechanism shot shows its rendered 3D reconstruction when one rendered and passed the animation
    // check (render/three-d/qc.mjs). When none exists, or it failed, the flat drawing below is drawn exactly as
    // before: the film never loses a shot to a missing clip, and never shows a blank.
    if (designed && type === "card" && !mapped && designed.template === "mechanism") {
      const clip = clip3d;
      if (clip) {
        try {
          const shot = join(dirs.cards, `${hash({ clip: clip.file, content: clip.hash, fit: 2, seconds: clip.seconds, n: v.frames, w: t.width, h: t.height, fps: t.fps, v: version })}-3d.mp4`);
          if (!existsSync(shot)) {
            // Show the complete reconstruction once. A loop would replay a
            // failure and a hard trim could lose the failure altogether.
            const ratio = v.frames / (t.fps * clip.seconds);
            if (!(ratio >= .5 && ratio <= 2)) throw new Error("3D timing outside the usable range");
            const filters = `setpts=(PTS-STARTPTS)*${ratio},scale=${t.width}:${t.height}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${t.width}:${t.height}:(ow-iw)/2:(oh-ih)/2:color=0x091725,setsar=1,fps=${t.fps},tpad=stop_mode=clone:stop_duration=1`;
            await run(ffmpeg, ["-v", "error", "-y", "-i", clip.file, "-frames:v", String(v.frames), "-vf", filters, "-an", ...enc, shot + ".part.mp4"]);
            renameSync(shot + ".part.mp4", shot);
          }
          input = ["-i", shot];
          chain.push("setsar=1");
          mapped = true;
          if (v.reconstruction && font) {
            const portrait = H > W;
            const u = portrait ? W / 580 : Math.min(W / 1280, H / 720);
            const y = Math.round(Math.max(H * .085, (H - W * 9 / 16) / 2 - 130 * u));
            const x = Math.round(W * .055);
            const label = String(designed.data?.title || v.graphic.preset).replaceAll("-", " ");
            chain.push(
              `drawbox=x=${x}:y=${y}:w=${Math.round(505*u)}:h=${Math.round(96*u)}:color=0x071421@0.91:t=fill`,
              `drawbox=x=${x}:y=${y}:w=${Math.ceil(5*u)}:h=${Math.round(96*u)}:color=0xFFB044:t=fill`,
              text("3D RECONSTRUCTION   /   NOT TO SCALE", "reconstruction", `fontfile='${escPath(font)}':fontcolor=0xFFBF66:fontsize=${Math.round(17*u)}:x=${x+Math.round(23*u)}:y=${y+Math.round(15*u)}`),
              text(label, "component", `fontfile='${escPath(font)}':fontcolor=white:fontsize=${Math.round(Math.min(32, 665/label.length)*u)}:x=${x+Math.round(23*u)}:y=${y+Math.round(46*u)}`)
            );
            if (portrait && H / W >= 1.5) {
              const baseline = Math.round((H + W * 9 / 16) / 2 + 10*u);
              chain.push(
                `drawbox=x=0:y=${baseline}:w=iw:h=${Math.ceil(4*u)}:color=0xFFB044:t=fill`
              );
              // Keep the narrated action clear of the lower caption-safe area.
              const words = String(v.text).trim().split(/\s+/);
              const rows = [""];
              for (const word of words) {
                if (rows[rows.length-1].length + word.length > 24) rows.push("");
                rows[rows.length-1] = (rows[rows.length-1] + " " + word).trim();
              }
              rows.slice(0, 3).forEach((row, line) => chain.push(text(row, "action",
                `fontfile='${escPath(font)}':fontcolor=white:fontsize=${Math.round(30*u)}:x=${x}:y=${baseline+Math.round((39+line*39)*u)}`)));
            }
          }
          stats.threeDShots = (stats.threeDShots ?? 0) + 1;
        } catch (error) {
          warnings.push(`${v.id}: the 3D clip for ${v.graphic?.preset} could not be used (${error instanceof Error ? error.message.slice(0, 160) : error}); the flat drawing stands in.`);
        }
      }
    }
    // Kinetic type that has a picture behind it (card-text.mjs backdropCards) is drawn see-through over it: the opaque
    // graphic used to hide the picture, leaving words on an empty black screen (run 51131939625, SC0074-1). A date stamp
    // is the same: its small plate in the corner left the rest of the frame black (run 51286365009, SC0051-1).
    if (overItsPicture(designed, v) && type === "card" && !mapped) {
      try {
        const over = join(dirs.cards, `${hash({ g: designed, n: v.frames, w: t.width, h: t.height, bar, fps: t.fps, v: version, a: 1 })}-graphic.mov`);
        if (!existsSync(over)) {
          if (!browser) { browser = pw.chromium.launch(); browser.catch(() => {}); }
          await renderGraphicFile({ template: designed.template, data: designed.data, width: t.width, height: t.height, bar: bar / t.height, fps: t.fps, frames: v.frames, alpha: true, file: over, out: "", ffmpeg, ffprobe, browser: await browser });
        }
        const bd = await fetchClip(String(v.backdrop));
        const moving = isVideoUrl(bd);
        input = [...(moving ? ["-stream_loop", "-1", "-ss", String(Math.max(0, Number(v.backdropIn) || 0)), "-i", bd] : ["-loop", "1", "-framerate", String(t.fps), "-i", bd]), "-i", over];
        chain.push(`[0:v]scale=${t.width}:${t.height}:force_original_aspect_ratio=increase,crop=${t.width}:${t.height},${v.ambientBackdrop ? SEA_GRADE : `gblur=sigma=${v.coldOpen ? 5 : 14},${underWords(String(designed.template))}`},fps=${t.fps},setsar=1[b];[1:v]format=yuva444p10le[m];[b][m]overlay=eof_action=pass:format=auto,format=yuv420p,setsar=1`);
        complex = true;
        mapped = true;
        stats.designedShots += 1;
      } catch (error) {
        warnings.push(`${v.id}: the words could not be laid over their picture (${error instanceof Error ? error.message.slice(0, 160) : error}); the drawn card stands in.`);
      }
    }
    if (designed && type === "card" && !mapped) {
      try {
        const shot = join(dirs.cards, `${hash({ g: designed, n: v.frames, w: t.width, h: t.height, bar, fps: t.fps, v: version })}-graphic.mp4`);
        if (!existsSync(shot)) {
          if (!browser) {
            browser = pw.chromium.launch();
            // A browser that cannot start (a missing system library, a broken install) is handled where it
            // is awaited: one fallback to the ffmpeg card, never an unhandled rejection that loses the film.
            browser.catch(() => {});
          }
          // A temp file of its own, checked, then renamed: a cut-off render never leaves a broken graphic behind.
          await renderGraphicFile({ template: designed.template, data: designed.data, width: t.width, height: t.height, bar: bar / t.height, fps: t.fps, frames: v.frames, file: shot, out: "", ffmpeg, ffprobe, browser: await browser });
        }
        input = ["-i", shot];
        chain.push("setsar=1");
        mapped = true;
        stats.designedShots += 1;
        graphicFails = 0;
      } catch (error) {
        graphicFails += 1;
        const why = error instanceof Error ? error.message.slice(0, 400) : String(error);
        if (o.requireGraphics && designed.template === "mechanism") throw new Error(`${v.id}: required animation failed (${why})`);
        if (graphicFails >= 3) {
          graphicsOn = false;
          warnings.push(`designed graphics off for this render after ${graphicFails} failures in a row (${why}); cards keep the ffmpeg drawing with their words.`);
        } else warnings.push(`${v.id}: the ${designed.template} graphic could not be drawn (${why}); the card shows its words instead.`);
      }
    }
    if (!mapped && requested && tracked.has(v.id)) segments[i] = file.replace(/\.mp4$/, "-fallback.mp4");
    if (!mapped && requested?.template === "mechanism") {
      stats.animationFallbacks += 1;
      warnings.push(`${v.id}: animation missing from rendered shot, review this cut at ${v.start}s.`);
      // Never let a fallback satisfy a later request for the designed segment.
      segments[i] = file.replace(/\.mp4$/, "-fallback.mp4");
    }
    if ((type !== "clip" || !input.length) && !mapped) {
      const paper = type === "card" && v.style === "paper";
      input = color(type === "black" ? "black" : paper ? "0xefe6d2" : "0x0b110e");
      // A card of words sits on a blurred, darkened picture (card-text.mjs backdropCards), never on plain black; a picture that cannot be fetched leaves the dark card.
      let backdropOn = false;
      if (type === "card" && v.backdrop && !paper) {
        try {
          const bd = await fetchClip(String(v.backdrop));
          // A neighbour's picture may be a film: it plays behind the words (-loop is a still's option and ffmpeg refuses it on an mp4).
          input = /\.(mp4|webm|ogv|mov|m4v)$/i.test(bd) ? ["-stream_loop", "-1", "-ss", String(Math.max(0, Number(v.backdropIn) || 0)), "-i", bd] : ["-loop", "1", "-framerate", String(t.fps), "-i", bd];
          chain.push(`scale=${t.width}:${t.height}:force_original_aspect_ratio=increase,crop=${t.width}:${t.height},${v.ambientBackdrop ? SEA_GRADE : v.coldOpen ? "gblur=sigma=5,eq=brightness=-0.24:saturation=0.9" : "gblur=sigma=22,eq=brightness=-0.32:saturation=0.75"},fps=${t.fps},setsar=1`);
          backdropOn = true;
        } catch { /* the plain dark card */ }
      }
      // A plain card (no picture behind it) gets the slow drifting light instead of one flat colour (livingCard).
      if (type === "card" && !paper && !backdropOn) { const lc = livingCard(String(v.id ?? i), t.width, t.height, t.fps); input = lc.input; chain.push(...lc.filters); }
      if (type === "card") {
        chain.push(v.ambientBackdrop && backdropOn ? "vignette=PI/4" : backdropOn ? `vignette=PI/4,fade=t=in:st=0:d=${Math.min(0.25, v.frames / t.fps / 4).toFixed(3)}` : CARD_BG(v.frames));
        const cardStyle = `fontfile='${escPath((paper ? serif : font) ?? "")}':fontcolor=${paper ? "0x1d1a16" : "0xe4ede7"}:fontsize=${Math.round(H * 0.065)}:line_spacing=${Math.round(H * 0.02)}:x=(w-text_w)/2:${rise(v.kinetic, "(h-text_h)/2")}`;
        const count = v.counter ? counterParts(v.text) : null;
        // A card whose only content is its graphic (a callout, a timeline) still says its facts when the browser cannot
        // draw it: never an empty dark frame (Hyatt film 477c6f27 had five).
        const words = String(v.text ?? "").trim() || graphicWords(graphicFor(v, { counterParts }));
        if (v.split?.length && font) {
          // Side by side, neither emphasised: a heading on top, the panels in columns with thin dividers.
          const n = v.split.length;
          const ink = paper ? "0x1d1a16" : "0xe4ede7";
          const muted = paper ? "0x4a443c" : "0xb8c2bb";
          const face = escPath((paper ? serif : font) ?? "");
          if (v.text) chain.push(text(wrap(v.text, 30), "heading", `fontfile='${face}':fontcolor=${ink}:fontsize=${Math.round(H * 0.06)}:x=(w-text_w)/2:${rise(v.kinetic, "h*0.16")}`));
          for (let k = 1; k < n; k += 1) chain.push(`drawbox=x=iw*${(k / n).toFixed(4)}-1:y=ih*0.36:w=2:h=ih*0.46:color=${muted}@0.6:t=fill`);
          v.split.forEach((panel, k) => {
            const col = `w*${(k / n).toFixed(4)}+(w/${n}-text_w)/2`;
            chain.push(text(wrap(panel, n === 2 ? 18 : 12), `panel${k}`, `fontfile='${face}':text_align=C:fontcolor=${muted}:fontsize=${Math.round(H * (n === 2 ? 0.06 : 0.054))}:line_spacing=${Math.round(H * 0.015)}:x=${col}:${rise(v.kinetic, "h*0.59-text_h/2")}`));
          });
        } else if (v.chart && font) {
          // An animated bar chart: bars grow from the baseline one after another, eased, their values land on top.
          const W = t.width;
          const ink = paper ? "0x1d1a16" : "0xe4ede7";
          const muted = paper ? "0x4a443c" : "0xb8c2bb";
          const accent = paper ? "0x8c3b2a" : "0xe8b04a";
          const face = escPath((paper ? serif : font) ?? "");
          const bars = v.chart.bars;
          const max = Math.max(...bars.map((b) => b.value)) || 1;
          const left = W * 0.16;
          const slot = (W * 0.68) / bars.length;
          const bw = Math.round(slot * 0.56);
          // Inside the frame's safe area: under the cinematic bars, with room for a punch-in.
          const titleLines = v.text ? wrap(v.text, 34).split("\n").length : 0;
          const titleY = Math.round(Math.max(H * 0.12, bar + H * 0.05));
          const titleBottom = titleY + Math.round(titleLines * H * 0.07);
          const base = Math.round(Math.min(H * 0.8, H - bar - H * 0.15));
          const room = Math.round(Math.max(H * 0.18, Math.min(H * 0.44, base - titleBottom - H * 0.1)));
          const grow = Math.min(0.9, (v.frames / t.fps) * 0.3);
          const stagger = Math.min(0.15, (v.frames / t.fps) * 0.05);
          const steps = Math.max(2, Math.round(grow * t.fps));
          /** @type {string[]} */
          const cmds = [];
          /** @type {string[]} */
          const boxes = [];
          /** @type {string[]} */
          const labels = [];
          bars.forEach((b, k) => {
            const full = Math.max(2, Math.round((room * b.value) / max));
            const x = Math.round(left + slot * k + (slot - bw) / 2);
            const from = 0.25 + stagger * k;
            boxes.push(`drawbox@bar${k}=x=${x}:y=${base}:w=${bw}:h=1:color=${accent}:t=fill`);
            for (let f = 0; f <= steps; f += 1) {
              const hgt = Math.max(1, Math.round(full * easeOut(f / steps)));
              cmds.push(`${(from + f / t.fps).toFixed(3)} drawbox@bar${k} y ${base - hgt};`, `${(from + f / t.fps).toFixed(3)} drawbox@bar${k} h ${hgt};`);
            }
            const cx = x + bw / 2;
            labels.push(`drawtext=expansion=none:textfile='${escPath(writeText(b.label, `bar-label-${k}`))}':fontfile='${face}':fontcolor=${muted}:fontsize=${Math.round(H * 0.044)}:x=${Math.round(cx)}-text_w/2:y=${base + Math.round(H * 0.025)}:alpha='min(1,t/0.35)'`);
            labels.push(`drawtext=expansion=none:textfile='${escPath(writeText(b.text, `bar-value-${k}`))}':fontfile='${face}':fontcolor=${ink}:fontsize=${Math.round(H * 0.05)}:x=${Math.round(cx)}-text_w/2:y=${base - full - Math.round(H * 0.065)}:alpha='min(1,max(0,(t-${(from + grow * 0.8).toFixed(3)})/0.25))'`);
          });
          if (v.text) chain.push(text(wrap(v.text, 34), "chart-title", `fontfile='${face}':fontcolor=${ink}:fontsize=${Math.round(H * 0.055)}:x=(w-text_w)/2:${rise(v.kinetic, String(titleY))}`));
          chain.push(commands(cmds), ...boxes, `drawbox=x=${Math.round(left)}:y=${base}:w=${Math.round(W * 0.68)}:h=${Math.max(2, Math.round(H * 0.004))}:color=${muted}:t=fill`, ...labels);
        } else if (v.text && font && v.highlight) {
          // A highlighter sweeps the key words on a document (a marker band behind them); on a dark card an underline draws itself.
          const W = t.width;
          const face = (paper ? serif : font) ?? "";
          const size = Math.round(H * 0.065);
          const lineH = Math.round(size * 1.32);
          const lines = wrap(v.text, 26).split("\n");
          const norm = (/** @type {string} */ w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
          const whole = v.highlight.trim().toLowerCase() === v.text.trim().toLowerCase();
          const wanted = new Set(v.highlight.split(/\s+/).map(norm).filter((w) => w.length >= 2));
          const top = Math.round((H - lines.length * lineH) / 2);
          /** @type {string[]} */
          const cmds = [];
          /** @type {string[]} */
          const bands = [];
          let at = 0.45;
          const sweep = Math.min(0.55, (v.frames / t.fps) * 0.2);
          const steps = Math.max(2, Math.round(sweep * t.fps));
          for (const [k, line] of lines.entries()) {
            // Only the marked words: from the first to the last of them on this line, measured where they are drawn.
            const words = line.split(" ");
            const hits = words.map((w, i) => (whole || wanted.has(norm(w)) ? i : -1)).filter((i) => i >= 0);
            if (!hits.length) continue;
            const [i, j] = [hits[0], hits[hits.length - 1]];
            const y = top + k * lineH;
            const pad = Math.round(size * 0.18);
            const lineW = await measureText(line, face, size);
            const end = await measureText(words.slice(0, j + 1).join(" "), face, size);
            const span = await measureText(words.slice(i, j + 1).join(" "), face, size);
            const full = span + 2 * pad;
            const x0 = Math.round((W - lineW) / 2 + end - span - pad);
            const [y0, bh, c] = paper ? [y - Math.round(size * 0.12), Math.round(size * 1.24), "0xffd84a@0.72"] : [y + Math.round(size * 1.08), Math.max(3, Math.round(size * 0.09)), "0xe8b04a"];
            bands.push(`drawbox@hl${k}=x=-100:y=${y0}:w=1:h=${bh}:color=${c}:t=fill`);
            for (let f = 0; f <= steps; f += 1) {
              const when = (at + f / t.fps).toFixed(3);
              if (f === 0) cmds.push(`${when} drawbox@hl${k} x ${x0};`);
              cmds.push(`${when} drawbox@hl${k} w ${Math.max(1, Math.round(full * easeOut(f / steps)))};`);
            }
            at += sweep + 0.1;
          }
          if (bands.length) chain.push(commands(cmds), ...bands);
          lines.forEach((line, k) => chain.push(`drawtext=expansion=none:textfile='${escPath(writeText(line, `hl-line-${k}`))}':fontfile='${escPath(face)}':fontcolor=${paper ? "0x1d1a16" : "0xe4ede7"}:fontsize=${size}:x=(w-text_w)/2:${rise(v.kinetic, String(top + k * lineH))}:alpha='min(1,t/0.35)'`));
        } else if (v.text && font && count) {
          // The number runs up for the first part of the shot, then the text settles exactly as written.
          const runFor = Math.min(1.2, (v.frames / t.fps) * 0.6).toFixed(2);
          chain.push(text(`${count.before}%{eif:min(${count.value},${count.value}*t/${runFor}):d}${count.after}`, "count", `${cardStyle}:expansion=normal:enable='lt(t,${runFor})'`));
          chain.push(text(wrap(v.text, 26), "card", `${cardStyle}:enable='gte(t,${runFor})'`));
        } else if (words && font && wrap(words, 26).includes("\n")) {
          // Line by line: each line rises in after the one before it. Every card of two lines or more goes this way: the render
          // machines' ffmpeg draws a line break inside one drawtext as an empty box ("On the morning of▯", run 51244825434 at 8 s).
          const lines = wrap(words, 26).split("\n");
          const size = Math.round(H * 0.065);
          const lineH = Math.round(size * 1.32);
          const step = v.kinetic ? Math.min(0.35, (v.frames / t.fps) * 0.5 / lines.length) : 0;
          lines.forEach((line, k) => {
            const at = (k * step).toFixed(3);
            const y = `(h-${lines.length * lineH})/2+${k * lineH}${v.kinetic ? `+h*0.04*(1-min(1,max(0,t-${at})/0.45))` : ""}`;
            chain.push(`drawtext=expansion=none:textfile='${escPath(writeText(line, `kinetic-${k}`))}':fontfile='${escPath((paper ? serif : font) ?? "")}':fontcolor=${paper ? "0x1d1a16" : "0xe4ede7"}:fontsize=${size}:x=(w-text_w)/2:y='${y}':alpha='min(1,max(0,(t-${at})/0.35))'`);
          });
        } else if (words && font) chain.push(text(wrap(words, 26), "card", cardStyle));
      }
    }
    // The Edit Director's punch-ins and camera shakes move the picture (titles, chips and bars stay put).
    // A finished kit graphic (isKitShot) is never zoomed: its kicker, caption and source line sit at the frame's edges.
    // A card whose drawing has landed (a date plate, a quote, words on paper or over a still) used to stand frozen for seconds: a slow push keeps it alive.
    const stillCard = type === "card" && !kitShot && !v.map && (Boolean(designed) || v.style === "paper" || Boolean(v.backdrop));
    const motion = type === "black" || kitShot ? "" : editMotion(v, t.width, t.height, t.fps, stillCard ? CARD_DRIFT : type === "clip" && heldClip && v.motion !== "push" ? HELD_PUSH : 0);
    if (motion) chain.push(motion);
    // A title over the scene's first clip, as a lower third; the source chip with the scene's first shot.
    // Every line is drawn on its own: a newline inside one drawtext shows as a box ("out of[]", Surfside run 53025767884; shorts.mjs found it first).
    if (type === "clip" && v.title && font) wrap(v.title, 34).split("\n").forEach((line, k, all) => chain.push(text(line, `title-${k}`, `fontfile='${escPath(font)}':fontcolor=white:fontsize=${Math.round(H * 0.058)}:box=1:boxcolor=black@0.45:boxborderw=${Math.round(H * 0.018)}:x=w*0.06:${rise(v.kinetic, `h*0.85-${all.length === 1 ? "text_h" : Math.round(H * (0.058 + 0.094 * (all.length - 1 - k)))}`)}`)));
    if (BARS) chain.push(BARS);
    if (screenChip(v) && type !== "black" && mono && !kitShot) chain.push(text(screenChip(v), "chip", `fontfile='${escPath(mono)}':fontcolor=0xdbe7df:fontsize=${Math.max(10, Math.round(H * 0.034))}:box=1:boxcolor=black@0.55:boxborderw=${Math.round(H * 0.01)}:x=w*0.06:y=h*0.9`));
    // A borrowed picture whose every showing carries a lower-third title names its source top left instead
    // (engine/src/credit-chips.mjs placeCredits, creditTop): never on the title, never on a chapter opener.
    if (screenCreditTop(v) && type === "clip" && mono && !kitShot && !v.chapterTitle) chain.push(text(screenCreditTop(v), "credittop", `fontfile='${escPath(mono)}':fontcolor=0xdbe7df:fontsize=${Math.max(10, Math.round(H * 0.03))}:box=1:boxcolor=black@0.55:boxborderw=${Math.round(H * 0.01)}:x=w*0.06:y=h*0.07`));
    // A time jump carries its date (BIG-11 Part 3): the year on a small plate, top right, fading in with the wipe.
    if (v.dateStamp && font && mono && type !== "black") {
      const show = Math.min(3, (v.frames / t.fps) * 0.75);
      const alpha = `alpha='min(1,max(0,(t-0.15)/0.35))*min(1,max(0,(${show.toFixed(2)}-t)/0.45))'`;
      chain.push(`drawtext=expansion=none:textfile='${escPath(writeText(String(v.dateStamp), "datestamp"))}':fontfile='${escPath(font)}':fontcolor=white:fontsize=${Math.round(H * 0.045)}:box=1:boxcolor=0x0B1220@0.82:boxborderw=${Math.round(H * 0.016)}:x=w-text_w-${Math.round(W * 0.055)}:y=${Math.max(bar, 0) + Math.round(H * 0.06)}:${alpha}`);
    }
    // A chapter opens with its number and title, top left, for about three seconds.
    if (v.chapterTitle && font && mono && type !== "black" && designed?.template !== "chapter" && !kitShot) {
      const show = Math.min(3.2, (v.frames / t.fps) * 0.8);
      const fadeAlpha = `alpha='min(1,max(0,(t-0.3)/0.4))*min(1,max(0,(${show.toFixed(2)}-t)/0.5))'`;
      const [label, ...rest] = v.chapterTitle.split(" · ");
      const top = Math.max(bar, 0) + Math.round(H * 0.07);
      chain.push(`drawtext=expansion=none:textfile='${escPath(writeText(label.toUpperCase(), "chapter-label"))}':fontfile='${escPath(mono)}':fontcolor=0xdbe7df:fontsize=${Math.max(10, Math.round(H * 0.032))}:x=w*0.06:y=${top}:${fadeAlpha}`);
      wrap(rest.join(" · "), 30).split("\n").forEach((line, k) => chain.push(`drawtext=expansion=none:textfile='${escPath(writeText(line, `chapter-title-${k}`))}':fontfile='${escPath(font)}':fontcolor=white:fontsize=${Math.round(H * 0.06)}:x=w*0.06:y=${top + Math.round(H * (0.05 + 0.072 * k))}:shadowcolor=black@0.6:shadowx=2:shadowy=2:${fadeAlpha}`));
    }
    // Dips through black at chapter breaks and written dissolves: the shot fades out, the next fades in.
    const seconds = v.frames / t.fps;
    if (v.fadeIn) chain.push(`fade=t=in:st=0:d=${v.fadeIn.toFixed(3)}`);
    // A white flash into the scene: the first fifth of a second comes up from white.
    if (v.transition === "flash" && !v.fadeIn) chain.push(`fade=t=in:st=0:d=${Math.min(0.2, seconds / 4).toFixed(3)}:color=white`);
    // A glitch into the scene: colour channels torn apart and digital noise for its first few frames.
    if (v.transition === "glitch" && !v.fadeIn) chain.push(...glitchIn(seconds, t.height));
    if (v.transition === "leak" && !v.fadeIn) chain.push(...lightLeak(seconds));
    if (v.fadeOut) chain.push(`fade=t=out:st=${Math.max(0, seconds - v.fadeOut).toFixed(3)}:d=${v.fadeOut.toFixed(3)}`);
    const vf = chain.length ? chain.join(",") : "null";
    const encode = (/** @type {string} */ f, /** @type {string[]} */ source = input) => run(ffmpeg, ["-v", "error", "-y", ...source, "-frames:v", String(v.frames), complex && f !== frame && f !== "null" ? "-filter_complex" : "-vf", f, "-threads", "2", ...enc, file + ".part.mp4"]);
    // Centred lines (text_align) need ffmpeg 6.1+; older builds centre the block instead.
    await encodeShot(encode, {
      vf, frame, ground: ["-f", "lavfi", "-i", `color=c=0x0B1220:s=${t.width}x${t.height}:r=${t.fps}`],
      onPlain: (how, error) => {
        stats.clipsFailed += 1;
        warnings.push(`${v.id}: the shot could not be drawn as planned (${error instanceof Error ? error.message.slice(-300) : error}); ${how === "plain" ? "its picture is shown plain" : "the dark ground stands in"}.`);
      },
    });
    // A designed moment (engine/src/voice-moments.mjs): its graphic is drawn with alpha by the browser and laid over the finished
    // picture at its own time. When it cannot be drawn the shot is kept plain, the moment leaves the film's record, and it says so.
    if (v.moment && type === "clip") {
      try {
        if (!graphicsOn || !pw) throw new Error("the graphics browser is off");
        const m = v.moment;
        const frames = Math.max(1, Math.round(m.seconds * t.fps));
        const mov = join(dirs.cards, `${hash({ g: [m.template, m.data], n: frames, w: t.width, h: t.height, fps: t.fps, a: 1, v: 1 })}-moment.mov`);
        if (!existsSync(mov) || checksMotion(m.template)) {
          if (!browser) { browser = pw.chromium.launch(); browser.catch(() => {}); }
          await renderGraphicFile({ template: m.template, data: m.data, width: t.width, height: t.height, bar: bar / t.height, fps: t.fps, frames, alpha: true, file: mov, out: "", ffmpeg, ffprobe, browser: await browser });
        }
        const delay = Math.max(0, m.at - v.start).toFixed(3);
        const trim = Number.isSafeInteger(m.sourceFrame) && m.sourceFrame > 0 ? `trim=start_frame=${m.sourceFrame},` : "";
        const over = file + ".moment.mp4";
        await run(ffmpeg, ["-v", "error", "-y", "-i", file + ".part.mp4", "-i", mov, "-filter_complex", `[1:v]${trim}format=yuva444p10le,setpts=PTS-STARTPTS+${delay}/TB[m];[0:v]format=yuv420p[b];[b][m]overlay=eof_action=pass:format=auto,format=yuv420p[o]`, "-map", "[o]", "-frames:v", String(v.frames), "-threads", "2", ...enc, over]);
        renameSync(over, file + ".part.mp4");
        stats.momentsDrawn = (stats.momentsDrawn ?? 0) + 1;
      } catch (error) {
        warnings.push(`${v.id}: the ${v.moment.kind} moment could not be drawn (${error instanceof Error ? error.message.slice(0, 160) : error}); the picture stays plain.`);
        v.moment.failed = true;
        // Not kept under the moment's own name: a later run must try the overlay again, not reuse a plain picture.
        segments[i] = file.replace(/\.mp4$/, "-plain.mp4");
      }
    }
    // Every picture failed and a card was drawn: the record says card, so no credit or score is claimed for a picture not shown.
    if (v.type === "clip" && type === "card") Object.assign(v, { type: "card", url: null });
    renameSync(file + ".part.mp4", segments[i]);
    stats.segmentsRendered += 1;
    // A picture that became a stand-in card has no picture reading.
    if (reading && type === "clip") { keepReading(reading); try { writeFileSync(join(dirs.exposure, basename(segments[i]).replace(/\.mp4$/i, ".json")), JSON.stringify(reading)); } catch { /* the reading stays in this report */ } }
  };
  // What drawing a shot counted and warned about is kept beside its segment and told again when the segment is
  // reused, so a part drawn from the cache reports the same film as a part drawn afresh (the release gate reads it).
  /** A shot that failed whole: its spoken words on a card, and if even that fails, the dark ground. @param {any} v @param {number} i @param {any} own @param {string[]} said */
  const standInShot = async (v, i, own, said) => {
    Object.assign(v, { type: "card", url: null, still: undefined, spares: undefined, split: undefined, chart: undefined, highlight: undefined, moment: undefined, punchIns: undefined, shakes: undefined, chapterTitle: undefined, dateStamp: undefined, transition: undefined, motion: "none", shotType: "kinetic-type", graphic: undefined, style: "plain", text: spokenOver(t.captions, Number(v.start), Number(v.end)) || String(t.title ?? "Engineering disasters") });
    try { await drawShot(v, i, own, said); } catch (error) {
      if (machineFault(error)) throw error;
      const file = join(dirs.segments, `${String(i).padStart(5, "0")}-ground-${v.frames}.mp4`);
      await run(ffmpeg, ["-v", "error", "-y", ...color("0x0B1220"), "-frames:v", String(v.frames), "-threads", "2", ...enc, file + ".part.mp4"]);
      renameSync(file + ".part.mp4", file);
      segments[i] = file;
      own.segmentsRendered += 1;
    }
  };
  await pool(o.joinParts ? [] : t.video, limit, async (v, i) => {
    if (i < first || i >= range.end || (only && !only.has(i)) || !(Number(v.frames)>0)) return;
    const counts = () => ({ segmentsRendered: 0, segmentsCached: 0, clipsFailed: 0, assetsDropped: 0, transitions: 0, designedShots: 0, designedPlanned: 0, depthShots: 0, threeDShots: 0, cinemaShots: 0, animationFallbacks: 0, logosRefused: 0, logosCut: 0 });
    let own = counts();
    /** @type {string[]} */
    const said = [];
    const template = v.type==="card" ? graphicFor(v,{counterParts})?.template : null;
    try {
      await drawShot(v, i, own, said);
      if (o.guard && (template || v.map || v.chart || v.counter || repairedGraphics.has(i))) {
        const check = async () => {
          try {
            const result = await isBlankSegment({file:segments[i],seconds:Number(v.frames)/t.fps,ffmpeg,animation:true});
            if (result.truncated) return "truncated";
            if (result.blank) return "empty frames";
            if (template==="mechanism" && result.frozen) return "frozen mechanism";
            return "";
          } catch { return "decode failed"; }
        };
        let problem = await check();
        if (problem && !pass && template && graphicsOn) {
          retry.add(i);
          own=counts();
          said.push(`${v.id}: ${problem} in rendered graphic, retrying with a separate cache.`);
          await drawShot(v,i,own,said);
          problem=await check();
        }
        checked.add(i);
        if (problem) {
          rejected.add(i);
          repairedGraphics.add(i);
          said.push(`${v.id}: graphic check failed (${problem}).`);
        }
      }
    } catch (error) {
      // Anything the shot's own nets did not catch (its card, chart, camera move): a stand-in, never a lost film.
      if (machineFault(error) || (o.requireGraphics && /required animation/.test(String(error)))) throw error;
      if (template && o.guard) repairedGraphics.add(i);
      if (o.requireGraphics && template==="mechanism") throw new Error(`${v.id}: required animation failed during recovery`);
      own.clipsFailed += 1;
      said.push(`${v.id}: the shot could not be drawn (${error instanceof Error ? error.message.slice(0, 200) : error}); a card stands in.`);
      await standInShot(v, i, own, said);
    }
    if (!segments[i] || !existsSync(segments[i])) {
      if (o.guard && (template || repairedGraphics.has(i))) throw new Error(`${v.id}: graphic output missing`);
      return;
    }
    const noteFile = join(dirs.notes, basename(segments[i]) + ".json");
    if (own.segmentsRendered) {
      const { segmentsRendered, segmentsCached, exposure, ...counts } = /** @type {any} */ (own);
      const changed = v.url !== planned[i].url || v.type !== planned[i].type;
      try { writeFileSync(noteFile, JSON.stringify({ counts, warnings: said, ...(changed ? { picture: pictureOf(v) } : {}) })); } catch { /* a reused segment then says nothing, as before */ }
    } else if (existsSync(noteFile)) {
      try {
        const note = JSON.parse(readFileSync(noteFile, "utf8"));
        // A cached recovery card was reached via a fresh failed download.
        // Only its drawing counts belong to this run, not yesterday's failures.
        if (recoveredMedia.has(i)) {
          own.threeDShots += Number(note.counts?.threeDShots) || 0;
          own.cinemaShots += Number(note.counts?.cinemaShots) || 0;
          own.designedShots += Number(note.counts?.designedShots) || 0;
          own.designedPlanned += Number(note.counts?.designedPlanned) || 0;
          own.animationFallbacks += Number(note.counts?.animationFallbacks) || 0;
        } else {
          addCounts(own, note.counts);
          said.push(...note.warnings);
          wearPicture(v, note.picture);
        }
      } catch { /* an unreadable note */ }
    }
    if (tracked.has(v.id)) {
      const receipt = drawingReceipt(v,counterParts,t.fps);
      const drawn = v.type === "clip" ? /** @type {any} */ (own).momentsDrawn : own.designedShots || /** @type {any} */ (own).mapsDrawn || own.threeDShots || /** @type {any} */ (own).cinemaShots;
      if (drawn) receipts.set(i, receipt);
      else if (own.segmentsCached) receipts.delete(i);
      else receipts.set(i, { id: v.id, why: "no designed render" });
    }
    // This draw's picture reading replaces any earlier one for the shot (a blank shot drawn again as a card has none).
    const film = /** @type {any} */ (stats);
    // A card the browser really drew: the finish card counts it as animated, in this render and in the join of the parts.
    film.designedCards = [...(film.designedCards ?? []).filter((/** @type {any} */ e) => e.at !== i), ...(v.type === "card" && (own.designedShots || own.threeDShots || own.cinemaShots) ? [{ id: String(v.id ?? ""), at: i }] : [])];
    if (film.exposure) film.exposure = film.exposure.filter((/** @type {any} */ e) => e.at !== i);
    addCounts(stats, own);
    warnings.push(...said);
    if (own.segmentsRendered + own.segmentsCached && (stats.segmentsRendered + stats.segmentsCached) % 50 === 0) log(`picture: ${stats.segmentsRendered + stats.segmentsCached}/${t.video.length}`);
  });
  if (o.joinParts || !o.guard) break;
  /** @type {number[]} */
  const blank = [];
  await pool(t.video.map((_, i) => i).filter((i) => i >= first && i < range.end && Number(t.video[i].frames) > 0 && t.video[i].type !== "black" && (!only || only.has(i))), 3, async (i) => {
    if (checked.has(i)) {
      if (rejected.has(i)) blank.push(i);
      return;
    }
    try {
      const m = await isBlankSegment({ file: segments[i], seconds: Number(t.video[i].frames) / t.fps, ffmpeg });
      if (m.blank) { blank.push(i); return; }
      // The last net before the join: a picture shot is read by the critic's own rules (render/picture-faults.mjs) on the segment
      // as drawn, grade and look included. Black or empty, tilted on a flat ground, or small inside a border is redrawn like a
      // blank shot: the picture beside it, moving, or a designed card with the words (never the black itself).
      const sv = t.video[i];
      if (faultNet && pictureShot(sv)) {
        const settle = Math.max(["flash", "leak", "glitch"].includes(String(sv.transition)) ? 0.3 : 0, Number(sv.fadeIn) || 0);
        const f = await segmentFaults(segments[i], { seconds: Number(sv.frames) / t.fps, fadeIn: settle, fadeOut: Number(sv.fadeOut) || 0, bars: insideBars(t), ffmpeg });
        const paper = sv.style === "paper";
        if (f.empty || (!paper && (f.tilted || f.filled < MIN_FILLED))) {
          blank.push(i);
          if (sv.url) faultyUrls.add(String(sv.url));
          warnings.push(`${sv.id}: the drawn shot would be refused by the critic (${f.why}); it is drawn again.`);
        }
      }
    } catch {
      warnings.push(`${t.video[i].id}: segment could not be decoded for the blank check.`);
      blank.push(i);
    }
  });
  const gate = /** @type {any} */ (stats);
  gate.blankShots = { pass: pass + 1, found: blank.length, ids: blank.map((i) => t.video[i].id).slice(0, 40) };
  if (!blank.length) break;
  if (pass >= 1 && blank.some(i=>repairedGraphics.has(i)))
    throw new Error("Graphic replacement failed verification: "+blank.filter(i=>repairedGraphics.has(i)).map(i=>t.video[i].id).join(", "));
  // A third draw only for a shot whose held neighbour picture was refused as well: it becomes a designed card of its words (the
  // critic reads a designed card as a drawing, never as black). Anything else still blank after the second draw is reported.
  if (pass === 2 || (pass === 1 && !blank.every((i) => heldAfterFault.has(i)))) { warnings.push(`BLANK SHOTS after the ${pass === 2 ? "third" : "second"} draw: ${blank.map((i) => t.video[i].id).join(", ")}`); break; }
  log(`Blank shots found in the render: ${blank.length} (${blank.slice(0, 8).map((i) => t.video[i].id).join(", ")}); drawn again as text cards.`);
  only = new Set(blank);
  for (const i of blank) {
    const v = t.video[i];
    if (graphicFor(v, {counterParts})?.template === "mechanism") {
      if (o.requireGraphics) throw new Error(`${v.id}: required animation rendered blank`);
      stats.animationFallbacks += 1;
      warnings.push(`${v.id}: blank animation replaced at ${v.start}s.`);
    }
    // A blank picture holds its neighbour's, moving, before the words are ever typed on black. A picture the net found faulty is
    // never the donor (two shots of one night photograph would both be refused).
    const donor = pass === 0 ? neighbourPicture(t.video, i, new Set([String(v.url), ...faultyUrls]), under.get(v.id)) : null;
    if (donor) {
      heldAfterFault.add(i);
      warnings.push(`${v.id}: the shot came out blank; the picture of ${donor.id} is held, moving.`);
      v.type = "clip";
      v.graphic = undefined;
      v.spares = undefined;
      v.text = "";
      holdPicture(v, donor, "held: its own shot came out blank");
      continue;
    }
    moveAiLabel(v, null);
    Object.assign(v, { type: "card", url: null, still: undefined, spares: undefined, motion: "none", shotType: "kinetic-type", graphic: undefined, text: spokenOver(t.captions, Number(v.start), Number(v.end)) || String(t.title ?? "Engineering disasters") });
  }
  }
  } finally {
  // On every path (a failed shot included) the browser is closed, so no Chromium outlives the render.
  // A browser that never started was already reported (designed graphics off); closing it must not throw again.
  // The close is bounded: a wedged browser is left to the process exit, never a hang of the render.
  if (browser) {
    /** @type {any} */ let timer;
    await Promise.race([browser.then((b) => b.close(), () => {}), new Promise((r) => { timer = setTimeout(r, 15_000); })]).catch(() => {});
    clearTimeout(timer);
  }
  }
  // 1a. The colourist's last pass (render/grade-match.mjs): every drawn picture matched to the film's grade with its look on, measured
  // the critic's way: no cut past the critic's brightness jump, no cast far from the others, no banded picture. Before the transitions,
  // so a whip or a slide starts from the matched frame. A part matches its own shots; the shots it draws before them stay as they are.
  if (!o.joinParts && process.env.ZUPONA_GRADE_MATCH !== "off") {
    try {
      const { matchGrades } = await import("./grade-match.mjs");
      const counts = /** @type {any} */ (stats);
      const { report: graded, shifts, levels } = await matchGrades({ video: t.video, segments, from: first, to: range.end, own: range.start, fps: t.fps, enc, ffmpeg, noteDir: dirs.exposure, concurrency: limit, ownColour, log });
      // The finish card counts each picture's light as measured plus what was done to it: the match is part of what was done.
      // Where the pass measured the drawn shot, that is its light (not the source's plus what was planned for it).
      for (const e of counts.exposure ?? []) if (levels.has(e.at)) { e.luma = levels.get(e.at); e.brightness = 0; if (shifts.has(e.at)) e.matched = shifts.get(e.at); }
      counts.gradeMatch = graded;
    } catch (error) {
      if (machineFault(error)) throw error;
      warnings.push(`grade match skipped (${error instanceof Error ? error.message.slice(0, 200) : error}); the shots keep their own grade.`);
    }
  }
  // 1b. Transitions that need the shot before: a whip, a slide or a zoom from its last frame into this shot.
  // The shot keeps its length (the move happens over its first frames), so the film's clock never shifts.
  for (let i = Math.max(1, first); i < (o.joinParts ? 0 : range.end); i += 1) {
    const v = t.video[i];
    const kind = v.transition && v.transition !== "flash" ? XFADE[/** @type {keyof typeof XFADE} */ (v.transition)] : null;
    if (!kind || t.video[i - 1].type === "black" || !segments[i] || !segments[i - 1]) continue;
    const [name, wanted] = kind;
    const duration = Math.min(Number(wanted), v.frames / t.fps / 3);
    const out = segments[i].replace(/\.mp4$/, `-${v.transition}-${hash({ from: segments[i - 1], d: duration, ...(name === "push" ? { by: name } : {}) })}.mp4`);
    try {
      if (!existsSync(out)) {
        const last = out.replace(/\.mp4$/, "-from.png");
        await run(ffmpeg, ["-v", "error", "-y", "-sseof", "-0.12", "-i", segments[i - 1], "-frames:v", "1", "-update", "1", last]);
        await run(ffmpeg, ["-v", "error", "-y", "-loop", "1", "-framerate", String(t.fps), "-t", duration.toFixed(3), "-i", last, "-i", segments[i], "-filter_complex", name === "push" ? `${zoomThrough({ width: t.width, height: t.height, fps: t.fps, duration })}[v]` : `[0]fps=${t.fps},format=yuv420p,setsar=1,settb=AVTB[a];[1]fps=${t.fps},format=yuv420p,setsar=1,settb=AVTB[b];[a][b]xfade=transition=${name}:duration=${duration.toFixed(3)}:offset=0${v.transition === "whip" ? `,gblur=sigma=18:sigmaV=0.01:enable='lt(t,${duration.toFixed(3)})'` : ""}[v]`, "-map", "[v]", "-frames:v", String(v.frames), "-threads", "2", ...enc, out + ".part.mp4"]);
        renameSync(out + ".part.mp4", out);
        stats.transitions += 1;
      }
    } catch (error) {
      if (machineFault(error)) throw error;
      stats.assetsDropped += 1;
      warnings.push(`${v.id}: the ${v.transition} could not be made (${error instanceof Error ? error.message.slice(-200) : error}); a straight cut stands in.`);
      continue;
    }
    segments[i] = out;
  }
  if (sharpenStats.checked || sharpenStats.failed) { /** @type {any} */ (stats).sharpen = { upscaled: sharpenStats.upscaled, sharpEnough: sharpenStats.sharpEnough, failed: sharpenStats.failed, seconds: Math.round(sharpenStats.seconds) }; log(sharpenSummary()); }
  // A part with no shot (a film with fewer, longer shots than parts) writes only its report: the join skips it.
  if (o.part && range.start >= range.end) {
    const report = { part: o.part.index + 1, of: o.part.count, shots: [range.start, range.end], frames: 0, empty: true, stats, warnings };
    writeFileSync(o.outFile.replace(/\.mp4$/i, "") + ".part.json", JSON.stringify(report, null, 1));
    log(`picture: part ${o.part.index + 1}/${o.part.count} has no shot (nothing to render)`);
    return /** @type {any} */ (report);
  }
  if (!o.joinParts) { const changes = pictureChanges(t.video, planned, range); if (changes.length) /** @type {any} */ (stats).pictureChanges = changes; }
  if (receipts.size) /** @type {any} */ (stats).drawingReceipts = [...receipts.values()];
  const videoList = join(o.workDir, "video.txt");
  // Every shot is counted, every joined picture measured: the picture never leaves the voice's clock (render/picture-clock.mjs).
  const exact = o.joinParts ? null : await exactShots({ files: segments.slice(range.start, range.end), frames: t.video.slice(range.start, range.end).map((/** @type {any} */ v) => Number(v.frames)), ids: t.video.slice(range.start, range.end).map((/** @type {any} */ v) => String(v.id)), enc, ffmpeg, ffprobe });
  if (exact) warnings.push(...exact.notes);
  // One range for the whole picture before the copy join (render/range-guard.mjs): a full-range shot shifts the contrast from there on.
  const ranged = await oneRange(exact?.files ?? /** @type {string[]} */ (o.joinParts), { enc, ffmpeg, ffprobe });
  if (ranged.converted.length) log(`Range: ${ranged.converted.length} full-range file(s) converted before the join (${ranged.converted.slice(0, 8).map((k) => o.joinParts ? `part ${k + 1}` : String(t.video[range.start + k]?.id)).join(", ")}).`);
  const pictures = ranged.files;
  writeFileSync(videoList, pictures.map((s) => `file '${resolve(s).replace(/'/g, "'\\''")}'`).join("\n") + "\n");
  const videoFile = o.part ? o.outFile : join(o.workDir, "video.mp4");
  await run(ffmpeg, ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", videoList, "-c", "copy", videoFile]);
  {
    const shots = o.part ? t.video.slice(range.start, range.end) : t.video;
    const mended = await keepClock({ file: videoFile, frames: shots.reduce((/** @type {number} */ n, /** @type {any} */ v) => n + Math.max(0, Number(v.frames) || 0), 0), fps: t.fps, enc, ffmpeg, ffprobe });
    if (mended) { warnings.push(`Clock: ${mended}`); log(`Clock: ${mended}`); }
  }
  // The join is checked against the plan before anything is mixed or uploaded: a picture that runs early or late sits under the wrong lines to the end.
  {
    const planned = (o.part ? t.video.slice(range.start, range.end) : t.video).reduce((n, v) => n + Number(v.frames), 0);
    const clock = clockCheck(await mediaDuration(videoFile, ffprobe), planned, t.fps);
    if (!clock.ok) throw new Error(`PICTURE CLOCK${o.part ? ` (part ${o.part.index + 1})` : ""}: ${clock.why}.`);
  }
  if (o.part) {
    // A part is picture only: the join mixes the sound once over the whole film.
    const report = { part: o.part.index + 1, of: o.part.count, shots: [range.start, range.end], frames: range.frames, stats, warnings };
    writeFileSync(o.outFile.replace(/\.mp4$/i, "") + ".part.json", JSON.stringify(report, null, 1));
    log(`picture: part ${o.part.index + 1}/${o.part.count} (shots ${range.start}-${range.end - 1}, ${range.frames} frames)`);
    return /** @type {any} */ (report);
  }
  log(o.joinParts ? `picture: ${o.joinParts.length} parts joined` : "picture: joined");
  // The picture is final from here (the mux and every loudness pass copy it), so it is read while the sound is mixed.
  const pictureHalf = measureMasterPicture(videoFile, ffmpeg).catch((e) => (e instanceof Error ? e : new Error(String(e))));
  // A joined film's counters come from its parts: each part wrote its own report beside its picture
  // (parts/part-N.part.json, uploaded with the part). The Apollo film of 28 Nov 2026 reported
  // "0 transitions, 0 designed shots" from the join alone, while its timeline asked for three
  // transitions and one moment — the report the gate reads must be the film's, not the join's.
  if (o.joinParts) {
    mergePartStats(stats, warnings, o.joinParts);
    const changed = applyPictureChanges(t.video, /** @type {any} */ (stats).pictureChanges);
    if (changed) {
      const s = settleCredits(t.video, { records: /** @type {any} */ (t).pictureCredits ?? [], place: false });
      t.video.splice(0, t.video.length, ...s.video);
      log(`picture: ${changed} shot(s) show another picture than planned; the film's record now says which.`);
    }
  }
  if (requests.length) {
    const report = /** @type {any} */ (stats);
    report.drawingFates = drawingFates(requests, t.video, report.drawingReceipts ?? []);
    for (const row of report.drawingFates) log("Drawing fate " + JSON.stringify(row));
    for (const v of t.video) {
      if (v.type !== "clip" || !v.graphic || v.moment?.id !== "ON-" + v.id) continue;
      const receipt = report.drawingReceipts?.find((/** @type {any} */ r) => r.id === v.id);
      if (!receipt?.template) { delete v.graphic; v.moment.failed = true; }
    }
  }
  if (o.requireGraphics && stats.animationFallbacks > 0)
    throw new Error(`${stats.animationFallbacks} required animations missing from rendered parts`);

  // 2. Narration: each scene's voice in its slot, sped up at most 15%, silence elsewhere.
  //    One-track films (the voice system): the recording itself, untouched in time.
  /** @type {{ start: number, end: number, file: string | null, scene: string | null, spokenSeconds?: number }[]} */
  const pieces = [];
  let clock = 0;
  const narrationFile = join(o.workDir, "narration.wav");
  if (o.oneTrack) {
    const spoken = await mediaDuration(o.oneTrack.file, ffprobe);
    if (spoken > t.durationSeconds + 0.05) warnings.push(`The voice is ${spoken.toFixed(2)} s but the film is ${t.durationSeconds.toFixed(2)} s: its end would be cut. The scenes must be built on this recording.`);
    const samples = Math.round(t.durationSeconds * SAMPLE_RATE);
    await run(ffmpeg, ["-v", "error", "-y", "-i", o.oneTrack.file, "-vn", "-af", `aresample=${SAMPLE_RATE},apad,atrim=end_sample=${samples}`, "-ac", "1", "-c:a", "pcm_s16le", narrationFile]);
    pieces.push({ start: 0, end: t.durationSeconds, file: o.oneTrack.file, scene: "voice" });
    log("narration: the one voice track");
  }
  for (const n of o.oneTrack ? [] : [...t.narration].sort((a, b) => a.start - b.start)) {
    if (n.start > clock + 1e-6) pieces.push({ start: clock, end: n.start, file: null, scene: null });
    const end = Math.min(n.end, t.durationSeconds);
    if (end > n.start) pieces.push({ start: n.start, end, file: o.voice?.[n.scene] ?? null, scene: n.scene });
    clock = Math.max(clock, end);
  }
  if (!o.oneTrack && t.durationSeconds > clock + 1e-6) pieces.push({ start: clock, end: t.durationSeconds, file: null, scene: null });
  const audioFiles = [];
  let samplesSoFar = 0;
  for (const p of o.oneTrack ? [] : pieces) {
    // Sample counts come from the running total, so the track ends exactly with the picture.
    const endSample = Math.round(p.end * SAMPLE_RATE);
    const samples = endSample - samplesSoFar;
    samplesSoFar = endSample;
    if (samples <= 0) continue;
    let tempo = 1;
    const broken = p.file ? await soundFault(p.file, ffmpeg) : null;
    if (broken !== null) {
      stats.assetsDropped += 1;
      warnings.push(`${p.scene}: its voice file cannot be read (${broken}); the scene is silent.`);
      p.file = null;
    }
    if (p.file) {
      const spoken = await mediaDuration(p.file, ffprobe);
      const slot = samples / SAMPLE_RATE;
      const fits = spoken > slot ? Math.min(MAX_TEMPO, spoken / slot) : 1;
      // How long this piece really speaks: the music ducks under the words, not over the empty tail of a scene.
      p.spokenSeconds = Math.min(slot, spoken / fits);
      if (spoken > slot) {
        tempo = fits;
        if (spoken / tempo > slot + 0.05) warnings.push(`${p.scene}: voice is ${spoken.toFixed(1)} s for a ${slot.toFixed(1)} s scene; ${(spoken / tempo - slot).toFixed(1)} s cut. Shorten the narration or lengthen the scene.`);
        else if (tempo > 1.01) warnings.push(`${p.scene}: voice sped up ${Math.round((tempo - 1) * 100)}% to fit its scene.`);
      }
    }
    const key = hash({ file: p.file ? resolve(p.file) : null, tempo, samples });
    const file = join(dirs.audio, `${key}.wav`);
    audioFiles.push(file);
    if (existsSync(file)) continue;
    const input = p.file ? ["-i", p.file] : ["-f", "lavfi", "-i", `anullsrc=r=${SAMPLE_RATE}:cl=mono`];
    const af = `${p.file && tempo > 1.001 ? `atempo=${tempo.toFixed(4)},` : ""}aresample=${SAMPLE_RATE},apad,atrim=end_sample=${samples}${p.file ? ",afade=t=out:st=" + Math.max(0, samples / SAMPLE_RATE - 0.03).toFixed(3) + ":d=0.03" : ""}`;
    await run(ffmpeg, ["-v", "error", "-y", ...input, "-af", af, "-ac", "1", "-c:a", "pcm_s16le", file + ".part.wav"]);
    renameSync(file + ".part.wav", file);
    stats.audioRendered += 1;
  }
  if (!o.oneTrack) {
    const audioList = join(o.workDir, "audio.txt");
    writeFileSync(audioList, audioFiles.map((f) => `file '${resolve(f).replace(/'/g, "'\\''")}'`).join("\n") + "\n");
    await run(ffmpeg, ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", audioList, "-c", "copy", narrationFile]);
    log("narration: joined");
  }

  // 3. Music: each cue looped to its segment, faded in and out, silence between cues.
  /** @type {string | null} */
  let musicFile = null;
  // A music or effect file that cannot be decoded is left out, as if it had never been given.
  const music = await readableSounds(o.music, ffmpeg, (cue, why) => { stats.assetsDropped += 1; warnings.push(`${cue}: the music file cannot be read (${why}); the film plays without it.`); });
  const effects = await readableSounds(o.sfx, ffmpeg, (token, why) => { stats.assetsDropped += 1; warnings.push(`${token}: the sound effect file cannot be read (${why}); it is left out.`); });
  // W2 (B11): music in every act. A cue the script names but no file backs, or one cue for the whole film, left acts bare
  // (3 of 4 once); each thin act now gets a loaded cue, a different one from the act before when the folder has more than one.
  const loadedCues = Object.keys(music);
  const beforeFill = (t.music ?? []).filter((m) => music[m.cue]);
  // Only real acts (20 s+): a short film's explicit silences (a black, a drop-out) stay silences. The timeline keeps the script's own cues.
  const longActs = filmActs(t).map((a) => (a.end - a.start >= 20 ? a : { ...a, end: a.start }));
  const filled = fillActBeds(t.music ?? [], longActs, loadedCues);
  const filledChanged = loadedCues.length > 0 && JSON.stringify(filled) !== JSON.stringify(beforeFill);
  if (filledChanged) warnings.push(`Music bed filled into the acts that had none (${filled.length} segment(s), ${new Set(filled.map((m) => m.cue)).size} cue(s)).`);
  const cues = filledChanged ? filled : beforeFill;
  for (const m of t.music ?? []) if (!music[m.cue]) warnings.push(`${m.cue}: no music file, ${(m.end - m.start).toFixed(0)} s from ${m.start.toFixed(1)} s play without music.`);
  if (cues.length) {
    const musicFiles = [];
    let at = 0;
    for (const m of [...cues].sort((a, b) => a.start - b.start)) {
      const start = Math.max(m.start, at);
      if (start > at + 1e-6) musicFiles.push(await audioPiece(null, Math.round(start * SAMPLE_RATE) - Math.round(at * SAMPLE_RATE)));
      const samples = Math.round(m.end * SAMPLE_RATE) - Math.round(start * SAMPLE_RATE);
      if (samples > 0) musicFiles.push(await audioPiece(music[m.cue], samples, true));
      at = Math.max(at, m.end);
    }
    const tail = Math.round(t.durationSeconds * SAMPLE_RATE) - Math.round(at * SAMPLE_RATE);
    if (tail > 0) musicFiles.push(await audioPiece(null, tail));
    const musicList = join(o.workDir, "music.txt");
    writeFileSync(musicList, musicFiles.map((f) => `file '${resolve(f).replace(/'/g, "'\\''")}'`).join("\n") + "\n");
    musicFile = join(o.workDir, "music.wav");
    await run(ffmpeg, ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", musicList, "-c", "copy", musicFile]);
    log("music: joined");
  }

  /**
   * One music or silence piece of an exact sample count, cached.
   * @param {string | null} file @param {number} samples @param {boolean} [loop]
   */
  async function audioPiece(file, samples, loop = false) {
    const key = hash({ music: file ? resolve(file) : null, samples });
    const out = join(dirs.audio, `m-${key}.wav`);
    if (existsSync(out)) return out;
    const seconds = samples / SAMPLE_RATE;
    const input = file ? [...(loop ? ["-stream_loop", "-1"] : []), "-i", file] : ["-f", "lavfi", "-i", `anullsrc=r=${SAMPLE_RATE}:cl=stereo`];
    const fade = file ? `,afade=t=in:d=${Math.min(1, seconds / 4).toFixed(3)},afade=t=out:st=${Math.max(0, seconds - Math.min(1.5, seconds / 4)).toFixed(3)}:d=${Math.min(1.5, seconds / 4).toFixed(3)}` : "";
    await run(ffmpeg, ["-v", "error", "-y", ...input, "-af", `aresample=${SAMPLE_RATE},aformat=channel_layouts=stereo,apad,atrim=end_sample=${samples}${fade}`, "-ac", "2", "-c:a", "pcm_s16le", out + ".part.wav"]);
    renameSync(out + ".part.wav", out);
    stats.audioRendered += 1;
    return out;
  }

  // 4. Sound effects: per scene, its ambience looped low under the whole scene and its one-shots at their moments.
  /** @type {string | null} */
  let sfxFile = null;
  // C2: the story's four acts, the held breath before the collapse and the hit inside it. A collapse the edit gave
  // no impact gets one here (the synth library already has it), so the strongest moment is never a silent one.
  applySettledEffects(t, log);
  const storyWords = t.captions.flatMap((c) => (c.words ?? []).map((w) => ({ start: Number(w.start), end: Number(w.end), text: String(w.text ?? "") })));
  const story = soundStory({ durationSeconds: t.durationSeconds, video: t.video, sfx: t.sfx, music: filledChanged ? filled : t.music, moments: t.moments?.strongest ? [t.moments.strongest] : [], words: storyWords });
  if (story.impactAt !== null && !story.impact) {
    const shot = t.video.find((v) => story.impactAt >= v.start && story.impactAt < v.end) ?? t.video[t.video.length - 1];
    t.sfx = [...(t.sfx ?? []), { token: "AUTO-IMPACT", kind: "fx", scene: shot?.scene ?? "SC0001", start: story.impactAt, end: Math.min(t.durationSeconds, story.impactAt + 1.1) }];
    warnings.push(`The collapse at ${story.impactAt.toFixed(1)} s had no hit: an impact was added there.`);
  }
  // The edit's own sound design is synthesised here (free, nobody's copyright); a file the owner gives wins.
  const needsSynth = (t.sfx ?? []).some((e) => e.token.startsWith("AUTO-") || (e.kind === "bed" && !effects[e.token]));
  const synth = needsSynth ? await synthSounds(join(dirs.audio, "synth"), ffmpeg) : {};
  const sfxFiles = { ...synth, ...effects };
  // An ambience the script asks for without a recording becomes synthesised room tone, never dead silence.
  const roomTone = [...new Set((t.sfx ?? []).filter((e) => e.kind === "bed" && !(/** @type {any} */ (e).timed && synth[/** @type {keyof typeof synth} */ (e.token)]) && !effects[e.token]).map((e) => e.token))];
  for (const token of roomTone) sfxFiles[token] = synth["AUTO-ROOM"];
  if (roomTone.length) warnings.push(`Ambience without a recording, played as synthesised room tone: ${roomTone.sort().join(", ")}.`);
  const sounds = (t.sfx ?? []).filter((e) => sfxFiles[e.token]);
  // The room empties before a reveal (the music's own holes are the curtains): the hit lands in a silence. C2's
  // held breath before the collapse is the same rule with the length the sound brief asks for (1-2 s).
  const silences = [
    ...breathWindows(sounds),
    ...(story.impactAt !== null ? [{ start: Math.max(0, story.impactAt - SOUND_STORY.silence), end: story.impactAt }] : []),
  ];
  const missingSfx = new Set((t.sfx ?? []).filter((e) => !sfxFiles[e.token]).map((e) => e.token));
  if (missingSfx.size && sounds.length) warnings.push(`Sound effects without a file: ${[...missingSfx].sort().join(", ")}.`);
  if (sounds.length) {
    // One span per scene, from its earliest sound to the scene's end; one-shots sit at their offset inside it.
    /** @type {Map<string, { start: number, end: number, events: typeof sounds }>} */
    const byScene = new Map();
    for (const e of sounds) {
      const sc = byScene.get(e.scene) ?? { start: e.start, end: e.end, events: [] };
      sc.start = Math.min(sc.start, e.start);
      sc.end = Math.max(sc.end, e.end);
      sc.events.push(e);
      byScene.set(e.scene, sc);
    }
    const spans = [...byScene.values()].sort((a, b) => a.start - b.start);
    const pieces = [];
    let at = 0;
    for (const span of spans) {
      // Nothing may ring past the end of the film (a boom under the last shot is cut at the last frame).
      const end = Math.min(span.end, t.durationSeconds);
      const start = Math.max(span.start, at);
      if (start >= end) continue;
      if (start > at + 1e-6) pieces.push(await audioPiece(null, Math.round(start * SAMPLE_RATE) - Math.round(at * SAMPLE_RATE)));
      const samples = Math.round(end * SAMPLE_RATE) - Math.round(start * SAMPLE_RATE);
      if (samples > 0) pieces.push(await scenePiece(span.events, start, samples));
      at = Math.max(at, end);
    }
    const tail = Math.round(t.durationSeconds * SAMPLE_RATE) - Math.round(at * SAMPLE_RATE);
    if (tail > 0) pieces.push(await audioPiece(null, tail));
    const sfxList = join(o.workDir, "sfx.txt");
    writeFileSync(sfxList, pieces.map((f) => `file '${resolve(f).replace(/'/g, "'\\''")}'`).join("\n") + "\n");
    sfxFile = join(o.workDir, "sfx.wav");
    await run(ffmpeg, ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", sfxList, "-c", "copy", sfxFile]);
    log("sound effects: joined");
  }

  /**
   * One scene's sound: beds looped at a low level, one-shots delayed to their moment, exactly `samples` long.
   * @param {typeof sounds} events @param {number} start @param {number} samples
   */
  async function scenePiece(events, start, samples) {
    const key = hash({ sfx: events.map((e) => [e.token, resolve(String(sfxFiles[e.token])), e.kind, Math.round((e.start - start) * 1000), ...(/** @type {any} */ (e).timed ? [e.end] : [])]), quiet: silences.map((w) => [w.start, w.end]), samples });
    const out = join(dirs.audio, `s-${key}.wav`);
    if (existsSync(out)) return out;
    /** @type {string[]} */
    const inputs = [];
    /** @type {string[]} */
    const chains = [];
    events.forEach((e, i) => {
      const file = /** @type {string} */ (sfxFiles[e.token]);
      // Synthesised edit sounds sit a little lower than the script's own effects, so they support rather than shout.
      const gain = (AUTO_GAIN[/** @type {keyof typeof AUTO_GAIN} */ (e.token)] ?? 0.45) * (/** @type {any} */ (e).under ? UNDER_SPEECH_GAIN : 1);
      if (/** @type {any} */ (e).timed) {
        // A sound that belongs to one shot (the flood under its reconstruction): there with the picture, gone with it.
        const ms = Math.max(0, Math.round((e.start - start) * 1000)), seconds = Math.max(0.2, e.end - Math.max(start, e.start));
        inputs.push("-stream_loop", "-1", "-i", file);
        chains.push(`[${i}:a]aresample=${SAMPLE_RATE},aformat=channel_layouts=stereo,atrim=0:${seconds.toFixed(3)},afade=t=in:d=0.25,afade=t=out:st=${Math.max(0, seconds - 0.5).toFixed(3)}:d=0.5,volume=0.11,adelay=${ms}:all=1[s${i}]`);
      }
      else if (e.kind === "bed") {
        // The bed runs at a low level, and goes quiet where the film holds its breath before a reveal.
        inputs.push("-stream_loop", "-1", "-i", file);
        chains.push(`[${i}:a]aresample=${SAMPLE_RATE},aformat=channel_layouts=stereo,volume='${quietExpression(silences, 0.12, { offset: start })}':eval=frame[s${i}]`);
      }
      else {
        const ms = Math.max(0, Math.round((e.start - start) * 1000));
        const [l, r] = SFX_PAN[/** @type {keyof typeof SFX_PAN} */ (e.token)] ?? [1, 1];
        inputs.push("-i", file);
        chains.push(`[${i}:a]aresample=${SAMPLE_RATE},aformat=channel_layouts=stereo,pan=stereo|c0=${l}*c0|c1=${r}*c1,volume=${gain},adelay=${ms}:all=1[s${i}]`);
      }
    });
    const graph = `${chains.join(";")};${events.map((_, i) => `[s${i}]`).join("")}amix=inputs=${events.length}:normalize=0:duration=longest,apad,atrim=end_sample=${samples}[out]`;
    await run(ffmpeg, ["-v", "error", "-y", ...inputs, "-filter_complex", graph, "-map", "[out]", "-ac", "2", "-c:a", "pcm_s16le", out + ".part.wav"]);
    renameSync(out + ".part.wav", out);
    stats.audioRendered += 1;
    return out;
  }

  // 5. Mux, in stereo: the voice is centred, the music ducks under every spoken piece and leaves for the
  //    breath before a designed reveal, the effects sit where an editor put them. The mix is normalised to
  //    the platform loudness with a wide loudness range kept (a film is not a flat wall of sound).
  mkdirSync(dirname(resolve(o.outFile)), { recursive: true });
  // The soundtrack pass's own inputs: 0 voice, then music and effects when present (the picture is muxed
  // later, from the mastered soundtrack).
  const extra = [musicFile, sfxFile].filter((f) => f !== null);
  const musicIn = musicFile ? 1 : -1;
  const sfxIn = sfxFile ? (musicFile ? 2 : 1) : -1;
  // One recording is one piece from 0:00 to the end: its own pauses, measured on the audio, are where the music breathes.
  let voiceWins = voiceWindows(pieces);
  if (o.oneTrack && existsSync(narrationFile)) {
    const report = await new Promise((res) => execFile(ffmpeg, ["-hide_banner", "-nostats", "-i", narrationFile, "-af", `silencedetect=n=${PAUSES.noiseDb}dB:d=${PAUSES.minSeconds}`, "-f", "null", "-"], { maxBuffer: 1 << 26 }, (_e, _out, err) => res(String(err ?? ""))));
    const spoken = speechFromSilences(/** @type {string} */ (report), t.durationSeconds);
    if (spoken.length > 1) { log(`narration: the music breathes in ${spoken.length - 1} pause(s) of the voice`); voiceWins = spoken; }
  }
  const duckPlan = gainPlan({ voice: voiceWins, curtains: mergeWindows([...curtainWindows(sounds), ...(t.breaths ?? [])], 0.2) });
  // The duck is what the voice does to the music; the curtains are separate holes in the plan.
  const duckDb = deepestDuckDb(duckPlan.filter((w) => w.gain > 0));
  // Music dynamics (render/dynamics.mjs): a swell at each chapter card, and near-silence before the biggest reveal.
  // The film's biggest reveal is its collapse (one moment for the acts, the hit and the drop), else the loudest sound's moment.
  const reveal = story.impactAt !== null ? { at: story.impactAt, why: String(story.impactWhy) } : biggestReveal(sounds, t.video);
  const swells = swellWindows(t.video, voiceWins);
  const moodPlan = withDrops(compensateActs(duckPlan, story.acts), dropWindows(reveal));
  if (reveal) warnings.push(`Music drops to near-silence for ${DYNAMICS.dropSeconds} s before the biggest reveal (${reveal.why}) at ${reveal.at.toFixed(1)} s; ${swells.length} chapter swell(s).`);
  // Does the score follow the cut? A chapter's turn is marked by a new cue or a riser; where neither is,
  // the music is not following the story there, and the report says so.
  const score = scoreReport({ music: t.music, video: t.video, sfx: t.sfx });
  if (score.unmarked.length) warnings.push(`Music does not mark ${score.unmarked.length} chapter turn(s) at ${score.unmarked.map((x) => `${x.toFixed(1)} s`).join(", ")}: no new cue and no riser.`);
  // The voice's own peaks are controlled before the mix (mix.mjs voicePeakFilter), so the master needs almost no limiting and
  // the story's loud and quiet stay as they were mixed.
  let voiceFile = narrationFile;
  if (pieces.some((p) => p.file)) {
    try {
      const vm = parseLoudnorm(await runStderr(ffmpeg, ["-hide_banner", "-nostats", "-i", narrationFile, "-af", "loudnorm=print_format=json", "-f", "null", "-"]));
      if (vm && voicePeakFilter(vm)) {
        const after = parseLoudnorm(await runStderr(ffmpeg, ["-hide_banner", "-nostats", "-i", narrationFile, "-af", `${voicePeakFilter(vm)},loudnorm=print_format=json`, "-f", "null", "-"]));
        const af = voicePeakFilter(vm, after ? vm.input_i - after.input_i : 0);
        const leveled = join(o.workDir, "narration-leveled.wav");
        await run(ffmpeg, ["-v", "error", "-y", "-i", narrationFile, "-af", af, "-c:a", "pcm_s16le", leveled]);
        voiceFile = leveled;
        log(`voice: peaks brought from ${vm.input_tp} dBTP to ${VOICE_CREST} dB over its own loudness, ${vm.input_i} LUFS kept`);
      }
    } catch (error) { warnings.push(`The voice's peaks could not be measured (${error instanceof Error ? error.message.slice(0, 120) : error}); it is mixed as recorded.`); }
  }
  const parts = [];
  const layers = [];
  if (musicIn > 0) {
    parts.push(`[0:a]aformat=channel_layouts=stereo,asplit=${sfxIn > 0 ? 3 : 2}[voice0][key]${sfxIn > 0 ? "[key2]" : ""}`, `[voice0]volume='${voiceRideExpression(story.acts)}':eval=frame[voice]`);
    // C2: the bed changes with the act — calm under the voice, tension forward, a lift at the collapse, aftermath down.
    parts.push(`[${musicIn}:a]aformat=channel_layouts=stereo,volume='${dynamicGainExpression(moodPlan, swells)}*${actGainExpression(story.acts)}':eval=frame[bed]`);
    parts.push(`[bed][key]sidechaincompress=${sidechainOptions("bed")}[ducked]`);
    layers.push("[voice]", "[ducked]");
  } else { parts.push(`[0:a]aformat=channel_layouts=stereo${sfxIn > 0 ? ",asplit=2[voice][key2]" : "[voice]"}`); layers.push("[voice]"); }
  // W12: an effect that starts in a pause and rings on into speech (a rumble's tail) is eased under the voice, the same sidechain the music has, gentler (6:1).
  if (sfxIn > 0) { parts.push(`[${sfxIn}:a]aformat=channel_layouts=stereo[fx0]`, `[fx0][key2]sidechaincompress=${sidechainOptions("fx")}[fx]`); layers.push("[fx]"); }
  parts.push(`${layers.join("")}amix=inputs=${layers.length}:normalize=0[a0]`);
  // Loudness normalisation needs sound and at least 3 s; on pure digital silence it yields NaN and the encoder stops.
  const anySound = pieces.some((p) => p.file) || extra.length > 0;
  // 5a. The soundtrack itself, before any mastering: voice, ducked score, effects, exactly as cut.
  /** @type {string | null} */
  let soundtrack = null;
  if (anySound) {
    soundtrack = join(dirs.audio, `master-${hash({ graph: parts.join(";"), voice: basename(voiceFile), extras: extra.map((f) => basename(/** @type {string} */ (f))) })}.wav`);
    if (!existsSync(soundtrack)) {
      const args = extra.length
        ? ["-filter_complex", parts.join(";"), "-map", "[a0]"]
        : ["-filter_complex", "[0:a]aformat=channel_layouts=stereo[a0]", "-map", "[a0]"];
      try {
        await run(ffmpeg, ["-v", "error", "-y", "-i", voiceFile, ...extra.flatMap((f) => ["-i", /** @type {string} */ (f)]), ...args, "-ar", String(SAMPLE_RATE), "-ac", "2", "-c:a", "pcm_s16le", soundtrack + ".part.wav"]);
      } catch (error) {
        if (machineFault(error) || !extra.length) throw error;
        stats.assetsDropped += 1;
        warnings.push(`The music and effects could not be mixed (${error instanceof Error ? error.message.slice(-200) : error}); the voice plays alone.`);
        musicFile = null;
        sfxFile = null;
        await run(ffmpeg, ["-v", "error", "-y", "-i", voiceFile, "-ac", "2", "-ar", String(SAMPLE_RATE), "-c:a", "pcm_s16le", soundtrack + ".part.wav"]);
      }
      renameSync(soundtrack + ".part.wav", soundtrack);
      // Counted only when it was actually rendered: a re-render reuses the soundtrack (and its measured master).
      stats.audioRendered += 1;
    }
  }
  // 5b. Master it in two measured passes: pass 1 reads the mix's own loudness, pass 2 applies ONE static
  //     gain and a peak limiter (mix.mjs staticMaster). loudnorm works in dynamic mode, a gain that moves with time; on a real film
  //     it re-levelled the soundtrack and the master measured LRA 0.6 LU — a wall of sound. Linear keeps
  //     the dynamics the edit was cut with, so a breath is a breath and a hit is a hit.
  let masterFilter = "";
  let masterMeasurement = null;
  if (soundtrack) {
    try {
      masterMeasurement = parseLoudnorm(await runStderr(ffmpeg, ["-hide_banner", "-nostats", "-i", soundtrack, "-af", `loudnorm=I=${MASTER.I}:TP=${MASTER.TP}:LRA=${MASTER.LRA}:print_format=json`, "-f", "null", "-"]));
      masterFilter = staticMaster(masterMeasurement, MASTER, { rate: SAMPLE_RATE });
      // The limiter takes a little loudness with the peaks: measured, and given back before the picture is muxed (one encode, not three).
      for (let pass = 0, extraDb = 0; pass < 2 && masterMeasurement && masterFilter.startsWith("volume="); pass += 1) {
        const got = parseLoudnorm(await runStderr(ffmpeg, ["-hide_banner", "-nostats", "-i", soundtrack, "-af", `${masterFilter},loudnorm=print_format=json`, "-f", "null", "-"]));
        if (!got || Math.abs(MASTER.I - got.input_i) <= 0.2) { if (got) log(`master: one gain, loudness range ${masterMeasurement.input_lra} LU in the mix, ${got.input_lra} LU after the peak limiter, ${got.input_i} LUFS`); break; }
        extraDb += MASTER.I - got.input_i;
        masterFilter = staticMaster(masterMeasurement, MASTER, { extraDb, rate: SAMPLE_RATE });
      }
    } catch (error) {
      warnings.push(`The mix could not be measured for its master (${error instanceof Error ? error.message.slice(0, 200) : error}).`);
    }
    if (!masterFilter) warnings.push("The master's measurement was unusable (near-silence); one-pass normalisation is used instead.");
  }
  const encode = ["-c:v", "copy", "-ar", String(SAMPLE_RATE), "-ac", "2", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"];
  /** @param {string} audio @param {string} filter */
  const muxAudio = (audio, filter) => run(ffmpeg, ["-v", "error", "-y", "-i", videoFile, "-i", audio, ...(filter ? ["-af", filter] : []), "-map", "0:v", "-map", "1:a", ...encode, o.outFile + ".part.mp4"]);
  if (soundtrack && t.durationSeconds >= 3) {
    try { await muxAudio(soundtrack, masterFilter || `loudnorm=I=${MASTER.I}:TP=${MASTER.TP}:LRA=${MASTER.LRA}`); } catch (error) {
      if (!/NaN|Inf/.test(String(error))) throw error;
      warnings.push("Loudness normalisation failed on this soundtrack (near-silent); the mix was written without it.");
      await muxAudio(soundtrack, "");
    }
  } else {
    await muxAudio(soundtrack ?? narrationFile, "");
  }
  await verifyPictureCopy(videoFile, o.outFile + ".part.mp4", t.fps, ffprobe);
  renameSync(o.outFile + ".part.mp4", o.outFile);
  // The picture's own judges, side by side and beside the loudness passes. They read the joined picture, which has
  // the master's very frames; the timeline is not changed past this point.
  // The agents read which clips were floated, so it is marked before they start.
  for (const e of /** @type {any} */ (stats).exposure ?? []) if (e.floated && t.video[e.at]) /** @type {any} */ (t.video[e.at]).floated = true;
  const judged = Promise.allSettled([measurePicture(videoFile, t, { ffmpeg }), measureTaste(videoFile, t, { ffmpeg }), measureAgents(videoFile, t, { ffmpeg })]);
  // 6. Check the master itself: the loudness target and black picture are measured, not assumed.
  /** @type {Awaited<ReturnType<typeof measureMaster>> | null} */
  let master = null;
  try { master = await measureMaster(o.outFile, ffmpeg, pictureHalf); } catch (error) { warnings.push(`The master could not be measured: ${error instanceof Error ? error.message : error}`); }
  // One-pass loudnorm can land off target on short or quiet material (a rough own-voice take came out at -15.3 LUFS):
  // a measured master more than 0.5 LU away gets one exact gain step on the audio only (the picture is copied), with a
  // limiter only when the gain would lift the true peak above -1 dBTP; then it is measured again.
  // The correction is measured, not assumed: each pass copies the picture, lifts or drops only the audio, and
  // measures the master again. A limiter-led pass can land a little short of the target (the slice report's
  // -18.2 LUFS against -14), so up to three passes are taken until the master is within 0.5 LU; the last
  // measurement is what the report and the gate see, and every pass is logged with its number.
  if (master && anySound && t.durationSeconds >= 3) {
    for (let pass = 1; pass <= 3; pass += 1) {
      const fix = loudnessFix(master);
      if (!fix) break;
      const { gain, af } = fix;
      try {
        await run(ffmpeg, ["-v", "error", "-y", "-i", o.outFile, "-map", "0", "-c:v", "copy", "-c:s", "copy", "-af", af, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", o.outFile + ".gain.mp4"]);
        await verifyPictureCopy(videoFile, o.outFile + ".gain.mp4", t.fps, ffprobe);
        renameSync(o.outFile + ".gain.mp4", o.outFile);
        master = await measureMaster(o.outFile, ffmpeg, master);
        log(gain ? `master: loudness pass ${pass} moved ${gain > 0 ? "+" : ""}${gain} dB to ${master.integratedLufs} LUFS (target -14)` : `master: pass ${pass} limited the true peak to ${master.truePeakDbtp} dBTP`);
      } catch (error) { warnings.push(`The loudness correction failed: ${error instanceof Error ? error.message : error}`); break; }
    }
  }
  if (master) {
    const normalised = anySound && t.durationSeconds >= 3;
    if (normalised && master.integratedLufs !== null && Math.abs(master.integratedLufs + 14) > 1) warnings.push(`Master loudness is ${master.integratedLufs} LUFS; the target is -14 LUFS within 1 LU.`);
    if (master.truePeakDbtp !== null && master.truePeakDbtp > -1) warnings.push(`Master true peak is ${master.truePeakDbtp} dBTP; the limit is -1 dBTP.`);
    // Black the script asks for (a black segment) is intended; any other black stretch is a defect to look at.
    const scripted = t.video.filter((v) => v.type === "black");
    const covered = (/** @type {{ start: number, end: number, duration: number }} */ b) => scripted.reduce((sum, v) => sum + Math.max(0, Math.min(v.end, b.end) - Math.max(v.start, b.start)), 0) >= b.duration - 0.5;
    for (const b of master.black) if (!covered(b)) warnings.push(`Black picture for ${b.duration.toFixed(1)} s from ${b.start.toFixed(1)} s that the script does not ask for.`);
  }
  // 7. The critic (M6): the film is measured against the house standard, and its verdict travels with the
  //    report, so the release gate blocks a film that is complete but not good.
  /** @type {number | null} */
  let channels = null;
  try { channels = (await measureFilm(o.outFile, { ffmpeg, ffprobe, freezes: false })).channels; } catch { /* the report says null */ }
  const mixed = master ? { ...master, channels } : null;
  const [pictureSeen, tasteSeen, crewSeen] = await judged;
  // Blurred copies and flicker are measured on the picture itself, one pass at two frames a second.
  /** @type {{ blurred: any[], blurredDesigned?: any[], flicker: any[], dark?: any[] } | null} */
  let picture = null;
  if (pictureSeen.status === "fulfilled") picture = pictureSeen.value; // else the report says null
  // Picture taste: how much of each shot is picture, the same picture twice, a burned-in logo, text on empty black.
  /** @type {Awaited<ReturnType<typeof measureTaste>> | null} */
  let taste = null;
  if (tasteSeen.status === "fulfilled") taste = tasteSeen.value;
  else warnings.push(`Picture taste could not be measured (${tasteSeen.reason instanceof Error ? tasteSeen.reason.message.slice(0, 120) : tasteSeen.reason}).`);
  // The crew's picture and edit agents (render/film-agents.mjs): exposure, white balance, artifacts, glitches, tilt, grade jumps,
  // opening and closing, drawn cards; plus the plan-level findings the voice run saved (a picture from another part of the story).
  /** @type {Awaited<ReturnType<typeof measureAgents>> | null} */
  let crew = null;
  if (crewSeen.status === "fulfilled") crew = crewSeen.value;
  else warnings.push(`The crew's picture agents could not run (${crewSeen.reason instanceof Error ? crewSeen.reason.message.slice(0, 120) : crewSeen.reason}).`);
  const agents = crew || o.agentsPlan?.length ? { ...(crew ?? { results: [] }), plan: o.agentsPlan ?? [] } : null;
  // The eyes' per-shot relevance (M3) reaches the gate too, not only the `why` field of a media file.
  // The critic also reads which scenes really carry a voice (a single recording voices them all) and the edit plans,
  // so a scene that lost its narration or a transition the editor asked for cannot pass unnoticed.
  // B4: the duck the mix actually applies is measured on the plan itself and reaches the critic, so a mix
  // whose music never drops under the voice is stopped here (the check was dead while nothing passed it).
  const duckingDb = pieces.some((p) => p.file) ? Math.abs(duckDb) : null;
  // Box 10 (BIG-2 Part 2): the sound score card, every part with its measured number; <film>.sound-score.json beside the film.
  const spoken = t.captions.flatMap((c) => (c.words ?? []).map((w) => ({ start: Number(w.start), end: Number(w.end), text: String(w.text ?? "") })));
  // W12: how clear the voice is in the mix, measured on the soundtrack minus the narration (stereo mix; one-track and scene films alike).
  /** @type {Awaited<ReturnType<typeof measureClarity>> | null} */
  let clarity = null;
  if (soundtrack && spoken.length) {
    try {
      // The voice as the listener hears it (with the story's ride), so the ride is not counted as music in the bed.
      const ridden = join(o.workDir, "narration-ridden.wav");
      await run(ffmpeg, ["-v", "error", "-y", "-i", voiceFile, "-af", `volume='${voiceRideExpression(story.acts)}':eval=frame`, "-c:a", "pcm_s16le", ridden]);
      clarity = await measureClarity({ voice: ridden, soundtrack, words: spoken, duration: t.durationSeconds, ffmpeg, sfxCount: sounds.filter((e) => e.kind !== "bed").length, musicPlayed: musicFile !== null }); } catch (error) { warnings.push(`Voice clarity could not be measured (${error instanceof Error ? error.message.slice(0, 120) : error}).`); }
  }
  const soundCard = soundScore({
    ...(clarity ? { clarity } : {}),
    story: soundStory({ durationSeconds: t.durationSeconds, video: t.video, sfx: t.sfx, music: cues, moments: t.moments?.strongest ? [t.moments.strongest] : [], words: spoken }),
    master: mixed ?? null, duckingDb,
    sfx: t.sfx, words: spoken.length ? spoken : null,
    graphics: t.video.map((v) => ({ at: v.start, id: v.id, number: v.counter || v.numberDrawing ? String(v.text ?? "") : /** @type {any} */ (v.graphic)?.template === "callout" ? String(/** @type {any} */ (v.graphic).data?.value ?? "") : "" })).filter((g) => /\d/.test(g.number)),
  });
  const soundBlocked = soundGate(soundCard);
  log(soundLine(soundCard));
  for (const p of soundBlocked.problems) warnings.push(`Sound: ${p}`);
  writeFileSync(o.outFile.replace(/\.mp4$/i, "") + ".sound-score.json", JSON.stringify({ ...soundCard, gate: soundBlocked }, null, 1));
  // Technical holding proxy from the rendered timeline; not observed audience retention.
  try {
    const seen = holdingCurve({ events: timelineHoldEvents(t.video), durationSeconds: t.durationSeconds });
    const verdict = holdingVerdict(seen);
    writeFileSync(o.outFile.replace(/\.mp4$/i, "") + ".hold-seen.json", JSON.stringify({ at: new Date().toISOString(), seen: true, basis: "timeline-proxy", audienceRetention: null, windowSeconds: seen.windowSeconds, durationSeconds: t.durationSeconds, first30: seen.first30, midpoint: seen.midpoint, end: seen.end, minimum: seen.minimum, target: verdict.target, ok: verdict.ok, below: verdict.below, points: seen.points }, null, 1));
    log(`Technical holding proxy (not audience retention): ${seen.first30} of 100 at 0:30 (floor ${verdict.target.first30}), ${seen.midpoint} in the middle (floor ${verdict.target.midpoint}); lowest ${seen.minimum.hold} at ${Math.round(seen.minimum.at)} s.`);
  } catch (error) { warnings.push(`The rendered hold could not be measured (${error instanceof Error ? error.message.slice(0, 120) : error}).`); }
  // Attention signals in the rendered timeline, compared with the synthetic house reference; no viewer data.
  try {
    // A question the stake line answers early counts as open only until then (screen-beats.mjs, saved on the plan).
    const closed = /** @type {any} */ (t).screenBeats?.closed ?? {};
    const seenAtt = renderedAttention({ video: t.video, sfx: t.sfx, loops: (Array.isArray(o.loops) ? o.loops : []).map((/** @type {any} */ l) => (closed[l.id] !== undefined ? { ...l, paidAt: closed[l.id] } : l)), questionsUnread: o.questionsUnread === true, durationSeconds: t.durationSeconds });
    writeFileSync(o.outFile.replace(/\.mp4$/i, "") + ".attention-seen.json", JSON.stringify({ at: new Date().toISOString(), ...seenAtt, audienceRetention: null }, null, 1));
    log(`Technical attention proxy: ${seenAtt.score} of 100 vs synthetic reference ${seenAtt.winner} (${seenAtt.outOf10}/10, not audience quality); evidenced question ${Math.round(seenAtt.signals.question * 100)} % (reference ${Math.round(seenAtt.winnerSignals.question * 100)} %), sound ${Math.round(seenAtt.signals.sound * 100)} % (${Math.round(seenAtt.winnerSignals.sound * 100)} %), moving ${Math.round(seenAtt.signals.movement * 100)} %; ${seenAtt.boringSeconds} s in weak stretches${seenAtt.boring.length ? `, longest ${seenAtt.boring[0].seconds} s at ${Math.round(seenAtt.boring[0].from)} s` : ""}.`);
  } catch (error) { warnings.push(`The rendered attention could not be measured (${error instanceof Error ? error.message.slice(0, 120) : error}).`); }
  const critic = critique(t, { master: mixed, durationSeconds: t.durationSeconds, fps: t.fps, width: t.width, height: t.height }, { channels, ...(duckingDb !== null ? { duckingDb } : {}), freezes: mixed?.freezes ?? [], relevance: t.video.map((v) => (Number.isFinite(v.relevance) ? /** @type {number} */ (v.relevance) : NaN)), ...(o.oneTrack ? {} : { voiced: pieces.filter((p) => p.file && p.scene).map((p) => /** @type {string} */ (p.scene)) }), edits: o.edits ?? [], ...(o.craft ? { craft: o.craft } : {}), ...(o.oneTrack ? { voiceFilm: true } : {}), ...(taste ? { taste } : {}), ...(agents ? { agents } : {}), ...(picture ? { blurred: picture.blurred, blurredDesigned: picture.blurredDesigned ?? [], flicker: picture.flicker, dark: picture.dark ?? [] } : {}) });
  if (critic.verdict === "block") for (const f of critic.findings.filter((x) => x.severity === "block")) warnings.push(`Critic: ${f.en}`);
  const base = o.outFile.replace(/\.mp4$/i, "");
  // The caption track ships beside the film, for the YouTube upload: SubRip and WebVTT of the same cues.
  const uploadCaptions = deliveryCaptions(t.captions);
  writeFileSync(base + ".srt", toSrt(uploadCaptions));
  writeFileSync(base + ".vtt", toVtt(uploadCaptions));
  const licences = [...new Map(t.video.filter((v) => v.type === "clip").map((v) => [v.url, { url: v.url, sourcePageUrl: v.sourcePageUrl, licence: v.licence, title: v.sourceTitle ?? "", creator: shotAuthor(v) }])).values()];
  const creditsWrong = creditFaults(t.video);
  // What the Edit Director's plan put on screen (punch-ins and shakes drawn, glitches into scenes).
  const edit = { punchIns: t.video.reduce((n, v) => n + (v.type === "black" ? 0 : editMotionCount(v, t.fps).punchIns), 0), shakes: t.video.reduce((n, v) => n + (v.type === "black" ? 0 : editMotionCount(v, t.fps).shakes), 0), glitches: t.video.filter((v) => v.transition === "glitch" && !v.fadeIn).length };
  // The film's own shots: id, where it sits, how many frames, and the eyes' relevance. A film that is blocked can
  // then name the shots that failed and the parts that hold them (render/autofix.mjs), instead of being sent back whole.
  const shots = t.video.map((v) => {
    // The look on screen, as the critic measured its runs (W8): autofix breaks a same-look run on the same key.
    const look = shotLook(v, { gradeOf: (x) => lookOf(x, null).era });
    return {
    id: String(v.id), scene: v.scene, shot: v.shot, start: v.start, end: v.end, frames: v.frames, type: v.type, url: v.url ?? null,
    ...(Number.isFinite(v.relevance) ? { relevance: v.relevance } : {}), ...(v.shotType ? { shotType: v.shotType } : {}),
    ...(v.still ? { still: true } : {}), ...(v.chapterTitle ? { chapterTitle: v.chapterTitle } : {}), ...(v.eyes ? { eyes: v.eyes } : {}), ...(look ? { look } : {}),
    };
  });
  // Counted again from the shots as they were drawn: a spare drawn in may be an AI picture the count before drawing never saw (T19).
  { const n = aiPictures(t.video); if (n > (Number(/** @type {any} */ (t).aiIllustrations) || 0)) /** @type {any} */ (t).aiIllustrations = n; }
  try {
    const fate=shotFates(shotPlan,t.video,stats,requests,drawingRecord.visualPlan?.gaps);
    writeFileSync(base+".fate.json",JSON.stringify(fate,null,1));
    /** @type {any} */ (stats).fate=fate.summary;
    log(drawingSummary(fate.summary));
    log("Shot and drawing fates "+JSON.stringify(fate.summary));
  }catch{warnings.push("Shot ledger unavailable. Check the timeline and drawing receipts.");}
  // Run only on the joined master. Do not modify media or overwrite the critic.
  try {
    const evidence = await inspectAnimationMaster(o.outFile, t, stats, ffmpeg, mixed?.freezes);
    const flagged = evidence.pixels?.windows.filter(w=>w.flags.length).length ?? 0;
    const needsReview = evidence.confirmedHolds.filter(h=>h.shots.some(s=>s.overlay)).length + evidence.issues.length + flagged + evidence.rows.filter(r=>r.status!=="matched").length;
    if(needsReview || !["sampled","no windows"].includes(evidence.measurement))
      warnings.push("Animation evidence: "+evidence.measurement+", "+needsReview+" findings. See animation-evidence.json.");
    writeFileSync(base + ".animation-evidence.json", JSON.stringify(evidence,null,1));
    /** @type {any} */ (stats).animationEvidence={measurement:evidence.measurement,flagged,needsReview};
  } catch { warnings.push("Animation evidence unavailable. Master needs manual review."); }
  const report = { file: basename(o.outFile), durationSeconds: t.durationSeconds, width: t.width, height: t.height, fps: t.fps, stats: { ...t.stats, ...stats, edit }, shots, // One recording (the voice system) voices every scene: it is laid from 0:00 under the whole film.
    score,
    ...(t.animationPlan ? {animationPlan:t.animationPlan} : {}),
    creditFaults: creditsWrong,
    voicedScenes: o.oneTrack ? t.narration.length : pieces.filter((p) => p.file).length, narratedScenes: t.narration.length, ...(o.oneTrack ? { oneTrack: basename(o.oneTrack.file) } : {}), musicCues: { scripted: new Set((t.music ?? []).map((m) => m.cue)).size, played: new Set(cues.map((m) => m.cue)).size }, soundEffects: { scripted: new Set((t.sfx ?? []).map((e) => e.token)).size, played: new Set(sounds.map((e) => e.token)).size }, mix: { stereo: true, channels, duckDb, curtains: duckPlan.filter((w) => w.gain === 0).length, music: musicFile !== null, effects: sfxFile !== null }, master: mixed, critic, licences, ...(t.timing ? { timing: t.timing } : {}), ...(t.motion ? { motion: t.motion } : {}), warnings };
  // Where the picture flickers or is blurred, by shot: a count alone cannot be fixed (film ccd86532 reported 13 and no place).
  if (picture) {
    const at = (/** @type {{ id: string }} */ f) => { const v = t.video.find((/** @type {any} */ x) => String(x.id) === String(f.id)); return v ? { shotType: v.shotType, type: v.type, still: Boolean(v.still), url: v.url, chapterTitle: v.chapterTitle } : {}; };
    /** @type {any} */ (report).picture = { samples: picture.samples, flicker: picture.flicker.slice(0, 60).map((f) => ({ ...f, ...at(f) })), blurred: picture.blurred.slice(0, 40).map((b) => ({ ...b, ...at(b) })), dark: (picture.dark ?? []).slice(0, 40).map((d) => ({ ...d, ...at(d) })) };
  }
  if (agents) {
    /** @type {any} */ (report).agents = agents;
    for (const r of agents.results) for (const f of r.findings) log(`Crew: ${r.role} ${f.severity} at ${f.shot}: ${f.reason}`);
  }
  if (taste) {
    /** @type {any} */ (report).taste = taste;
    for (const u of taste.unfilled) log(`Picture taste: ${u.id} fills ${Math.round(u.filled * 100)}% of the frame (${u.url ?? "no url"}).`);
    for (const l of taste.logos) log(`Picture taste: ${l.id} carries a logo in the ${l.corner} (${l.url ?? "no url"}).`);
    for (const r of taste.repeats) log(`Picture taste: ${r.a} and ${r.b} show the same picture (${r.bits} bits apart).`);
  }
  writeFileSync(base + ".report.json", JSON.stringify(report, null, 1));
  log(`done: ${o.outFile}`);
  return report;
}

/**
 * Read a run's files from a folder (as in productions/x/USA) or the film API.
 * @param {{ dir?: string, api?: string, id?: string }} from
 */
export async function loadRunFiles(from) {
  /** @param {string} name */
  const get = async (name) => {
    if (from.dir) { const f = join(from.dir, name); return existsSync(f) ? readFileSync(f, "utf8") : null; }
    const res = await fetch(`${from.api}/api/films/${from.id}/files/${name}`);
    return res.ok ? res.text() : null;
  };
  const plan = JSON.parse((await get("s3-chapters.json")) ?? "[]");
  return Promise.all(plan.map(async (/** @type {any} */ c) => {
    const media = await get(`media-${c.id}.json`);
    // The Edit Director's plan (edit-C1.json); without it the edit follows the script alone.
    const edit = await get(`edit-${c.id}.json`);
    // The other pictures the picture step kept (candidates-C1.json): the timeline draws on them when a clip would repeat.
    const candidates = await get(`candidates-${c.id}.json`);
    return { id: c.id, title: typeof c.title === "string" ? c.title : "", markdown: (await get(`s5-${c.id}.md`)) ?? "", media: media ? JSON.parse(media) : null, edit: edit ? JSON.parse(edit) : null, candidates: candidates ? JSON.parse(candidates) : null };
  }));
}

/**
 * One text file of a run (s7.md ...), from a folder or the film API; null when missing.
 * @param {{ dir?: string, api?: string, id?: string }} from @param {string} name
 */
export async function loadRunText(from, name) {
  if (from.dir) { const f = join(from.dir, name); return existsSync(f) ? readFileSync(f, "utf8") : null; }
  const res = await fetch(`${from.api}/api/films/${from.id}/files/${name}`);
  return res.ok ? res.text() : null;
}

/** Music files named after their cue (M01.mp3 ...) in a folder. @param {string | undefined} dir */
export function musicFolder(dir) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!dir || !existsSync(dir)) return out;
  for (const f of readdirSync(dir)) { const m = /^(M\d{2,3})\.(mp3|wav|m4a|aac|ogg|flac)$/i.exec(f); if (m) out[m[1].toUpperCase()] = join(dir, f); }
  return out;
}

/** Sound-effect files named after their token (SND-FX-01.mp3, SND-AMB-02.wav ...) in a folder. @param {string | undefined} dir */
export function sfxFolder(dir) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!dir || !existsSync(dir)) return out;
  for (const f of readdirSync(dir)) { const m = /^(SND-(?:AMB|FX|DES)-\d{2,3}|AUTO-[A-Z]+(?:-[A-Z]+)?)\.(mp3|wav|m4a|aac|ogg|flac)$/i.exec(f); if (m) out[m[1].toUpperCase()] = join(dir, f); }
  return out;
}

/** Voice files named after their scene (SC0001.mp3, SC0001.wav ...) in a folder. @param {string | undefined} dir */
export function voiceFolder(dir) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!dir || !existsSync(dir)) return out;
  for (const f of readdirSync(dir)) { const m = /^(SC\d{4,5})\.(mp3|wav|m4a|aac|ogg|flac)$/i.exec(f); if (m) out[m[1].toUpperCase()] = join(dir, f); }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = /** @type {Record<string, string>} */ ({});
  // --no-graphics draws the cards with ffmpeg instead of a browser: for a machine with no Chromium.
  // A flag with no value (--no-graphics, --no-guard) must not eat the flag after it: a lone flag in the middle of the
  // arguments used to shift every pair after it, so a later --write-timeline was read as a value and the plan was never
  // written (the film then fell back to each part repairing its own picture). A value is taken only when the next word
  // is not itself a flag.
  for (let i = 2; i < process.argv.length; i += 1) {
    const word = process.argv[i];
    if (!word.startsWith("--")) continue;
    const next = process.argv[i + 1];
    if (next === undefined || next.startsWith("--")) { args[word.slice(2)] = "true"; continue; }
    args[word.slice(2)] = next;
    i += 1;
  }
  // --write-timeline: repair the whole plan once (every picture probed and replaced) and save it as the one timeline
  // the parts and the join both render. It renders nothing, so it needs no --out.
  const writeTimeline = typeof args["write-timeline"] === "string" && args["write-timeline"] !== "true" ? args["write-timeline"] : null;
  if ((!args.out && !writeTimeline) || !(args.run || (args.api && args.id))) {
    console.error("Usage: node render/render-film.mjs (--run <folder> | --api <site> --id <film id>) --out film.mp4 [--voice <folder> | --one-track <recording> --words <words.json>] [--music <folder>] [--sfx <folder>] [--look documentary|cinematic|archive] [--timing voice|script] [--motion reduced|calm|balanced|dynamic] [--ai <folder>] [--pictures <folder>] [--part i/N | --join part1.mp4,part2.mp4,...] [--width 1920 --height 1080 --fps 30 --work .render --font file.ttf] [--require-graphics]");
    process.exit(2);
  }
  const from = args.run ? { dir: args.run } : { api: args.api.replace(/\/$/, ""), id: args.id };
  const chapters = await loadRunFiles(from);
  const voice = voiceFolder(args.voice);
  // Captions follow the recorded voice, not the scene slot.
  /** @type {Record<string, { durationSeconds: number, alignment?: any }>} */
  const spoken = {};
  for (const [scene, file] of Object.entries(voice)) {
    // ElevenLabs takes come with their character timings (SC0001.alignment.json), so captions land on the word.
    const timings = file.replace(/\.[a-z0-9]+$/i, ".alignment.json");
    spoken[scene] = { durationSeconds: await mediaDuration(file), ...(existsSync(timings) ? { alignment: JSON.parse(readFileSync(timings, "utf8")) } : {}) };
  }
  // The film's format decides its look (cinematic for stories and motivation, archive for history); --look overrides.
  // A narration film has no format: its own words pick one of the house styles (engine/src/film-style.mjs), so films differ.
  const filmInfo = JSON.parse((await loadRunText(from, "film.json")) ?? (await loadRunText(from, "run.json")) ?? "{}");
  const formatId = filmInfo.formatId ?? filmInfo.film?.formatId;
  /** @type {any} */
  let filmStyle = null;
  if (!(typeof args.look === "string" && args.look in LOOKS) && !formatId) {
    let seed = "";
    try { seed = (JSON.parse((await loadRunText(from, "words.json")) ?? "{}").words ?? []).slice(0, 400).map((/** @type {any} */ w) => String(w?.text ?? "")).join(" "); } catch { seed = ""; }
    filmStyle = pickFilmStyle({ seed, style: typeof args.style === "string" ? args.style : null });
  }
  const look = /** @type {import("./look.mjs").LookName} */ (typeof args.look === "string" && args.look in LOOKS ? args.look : filmStyle ? filmStyle.look : lookFor(formatId));
  if (filmStyle) console.log(`film style: ${filmStyle.id} (${filmStyle.label}; ${filmStyle.why})`);
  // The voice system: one recording is the whole narration; captions come from its own word times.
  const oneTrack = typeof args["one-track"] === "string" ? { file: args["one-track"] } : undefined;
  // The picture runs as long as the voice: scenes the script lacks are written back (engine/src/voice-cover.mjs), never cut off.
  if (oneTrack && chapters.length) {
    const voiceSeconds = await mediaDuration(oneTrack.file).catch(() => NaN);
    let coverWords = [];
    try { coverWords = JSON.parse((typeof args.words === "string" && existsSync(args.words) ? readFileSync(args.words, "utf8") : await loadRunText(from, "words.json")) ?? "{}").words ?? []; } catch { coverWords = []; }
    const last = chapters[chapters.length - 1];
    const covered = coverVoice({ markdown: last.markdown, rows: chapters.flatMap((c) => c.media?.shots ?? []), words: coverWords, voiceSeconds });
    if (covered.added) {
      last.markdown = covered.markdown;
      console.log(`cover: the script ended at ${covered.scriptEnd.toFixed(1)} s but the voice runs to ${covered.voiceSeconds.toFixed(1)} s: ${covered.added} scene(s) added (${covered.fromRows} from the film's own shots), so no part of the voice is cut off`);
    }
  }
  // Scenes follow the takes (no take sped up or cut); --timing script keeps the script's times.
  // A canonical plan (--timeline) was built and repaired once by --write-timeline; every part and the join read the
  // same file, so the saved out/*.timeline.json, the critic and the joined frames cannot disagree.
  const canonical = typeof args.timeline === "string" ? JSON.parse(readFileSync(args.timeline, "utf8")) : null;
  /** @type {any} */
  let lock0 = null;
  try { const f = args.run ? join(args.run, "topic-lock.json") : ""; if (f && existsSync(f)) lock0 = JSON.parse(readFileSync(f, "utf8")); } catch { lock0 = null; }
  // Maps of the places the narration names, when the film step did not look them up (a re-make, an older run): same lookup, never stops the film.
  /** @type {any[]} */
  let placePoints = Array.isArray(lock0?.mapPoints) ? lock0.mapPoints : [];
  if (!canonical && oneTrack && !Array.isArray(lock0?.mapPoints) && process.env.ZUPONA_PLACE_MAPS !== "off") {
    try {
      const said = chapters.flatMap((c) => parseSceneLines(c.markdown).map((sc) => sc.narration)).join(" ");
      // The film's own subject ("Teton Dam") anchors the story's region, so its small towns and the structure itself get maps.
      // A voice film's typed topic is in run.json (about.topic); a topic with no pack has no topic-lock.json, so the lock alone is not enough (run 51111684763).
      const topicPlaces = topicPlacesFor([filmInfo.topic, filmInfo.film?.topic, filmInfo.about?.topic, process.env.TOPIC], lock0);
      placePoints = await mapPointsFor(placeCandidates(said, lock0?.place ?? []).slice(0, 24), { max: 10, topic: topicPlaces, anchor: lock0?.mapPoint ?? null, region: lock0?.region, log: (l) => console.log(l) });
      if (placePoints.length) console.log(`maps: ${placePoints.length} named place(s) on the map (${placePoints.map((p) => p.label).join(", ")})`);
    } catch (e) { console.log(`maps: the place lookup failed (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)})`); }
  }
  const subject0 = drawingSubject(lock0, chapters.flatMap((c) => parseSceneLines(c.markdown).map((sc) => sc.narration)).join(" "));
  let timeline = canonical ?? buildTimeline({ chapters, voice: oneTrack ? {} : spoken, look, fillGraphic: (/** @type {string} */ text) => fillGraphicFor(text, subject0), ...(lock0?.mapPoint ? { mapPoint: lock0.mapPoint } : {}), ...(placePoints.length ? { mapPoints: placePoints } : {}), width: Number(args.width ?? 1920), height: Number(args.height ?? 1080), fps: Number(args.fps ?? 30), fitVoice: args.timing !== "script", carryMusic: Boolean(oneTrack), motionProfile: profileFor({ formatId: filmInfo.formatId ?? filmInfo.film?.formatId, contentType: filmInfo.contentType ?? filmInfo.film?.contentType, topic: filmInfo.topic ?? filmInfo.film?.topic, text: chapters.flatMap((c) => parseSceneLines(c.markdown).map((sc) => sc.narration)).join(" ") }), motionLevel: args.motion ?? filmInfo.motionLevel ?? filmInfo.film?.motionLevel });
  // Which spoken lines no camera could show, before any picture is chosen (drawn-lines.mjs; the animation planner reads it).
  /** @type {any} */ (timeline).lineKinds = lineKinds(timeline.captions ?? []);
  // The places looked up for this film travel with its timeline, so a weak shot that names one can become its map (explain-shots.mjs).
  if (!canonical && placePoints.length) /** @type {any} */ (timeline).mapPoints = placePoints;
  // The topic the film was started with, for the opening title card when the shot plan wrote none (engine/src/opening-title.mjs).
  { const topic = String(filmInfo.topic ?? filmInfo.film?.topic ?? "").trim(); if (!canonical && topic) /** @type {any} */ (timeline).topic = topic; }
  // The script's planned drawings (voice-film.mjs puts the file in the run folder) travel with the timeline.
  if (!canonical && args.run && existsSync(join(args.run, "visual-plan.json"))) /** @type {any} */ (timeline).visualPlan = JSON.parse(readFileSync(join(args.run, "visual-plan.json"), "utf8"));
  // Cinema 3D: a film about a place that has filmed reconstructions shows each on the line that names it (render/cinema/cinema-shots.mjs).
  if (!canonical && process.env.ZUPONA_CINEMA !== "off") {
    const topic = [filmInfo.topic, filmInfo.film?.topic, filmInfo.about?.topic, process.env.TOPIC].find((x) => String(x ?? "").trim());
    /** @type {any} */ (timeline).cinema = await cinemaAll(topic, { log: (l) => console.log(l) });
  }
  if (timeline.timing) console.log(`timing: ${timeline.timing.plannedSeconds} s planned, ${timeline.timing.fittedSeconds} s fitted to the voice (${timeline.timing.stretched} scenes longer, ${timeline.timing.shortened} shorter)`);
  console.log(`look: ${look}`);
  if (!canonical && oneTrack && typeof args.words === "string") {
    const { captionsForVoice, resettleSound } = await import("../engine/src/timeline.mjs");
    timeline.captions = captionsForVoice(JSON.parse(readFileSync(args.words, "utf8")).words, timeline.durationSeconds);
    // The captions now hold the recording's own word times: the hits and the breaths are placed against those.
    resettleSound(timeline);
  }
  // AI scenes made by ai-scenes.mjs replace their cards (stories with one cast).
  let aiShots = 0;
  if (!canonical && args.ai) {
    const { applyAiScenes } = await import("./ai-scenes.mjs");
    aiShots = applyAiScenes(timeline, args.ai);
    if (aiShots) console.log(`AI scenes: ${aiShots}`);
  }
  // The owner's own pictures (pictures/<film id>/SC0012-1.jpg ...) replace their shots, after AI scenes.
  // The creator's own media of a voice film arrives the same way: the runner downloads the files into
  // run/own/ and decides, with the eyes, which shot each one belongs on (render/own-place.mjs writes
  // placement.json there), so the same applyOwnPictures call below puts both on the timeline.
  if (!canonical && args.pictures) {
    const { applyOwnPictures, downloadPictureLinks, linkEntriesOnly, ownPictureFolder } = await import("./own-pictures.mjs");
    const { placementFolder } = await import("./own-place.mjs");
    const ownPlaced = placementFolder(args.pictures);
    timeline.notes.push(...ownPlaced.notes);
    const { parseLinksFile } = await import("../engine/src/picture-links.mjs");
    // Links the owner pasted in the studio (pictures.json) and in a committed links.txt; the committed file wins on a clash.
    // Only shot ids are links; an older run's plan record in the same file is ignored, not reported per key.
    const pastedRaw = JSON.parse((await loadRunText(from, "pictures.json")) ?? "{}");
    const pastedOnly = linkEntriesOnly(pastedRaw);
    const pasted = pastedOnly.links;
    if (pastedOnly.ignored) timeline.notes.push(`pictures: ${pastedOnly.ignored} entr${pastedOnly.ignored === 1 ? "y" : "ies"} in pictures.json are not shot links (an old plan record); ignored.`);
    const listed = existsSync(join(args.pictures, "links.txt")) ? parseLinksFile(readFileSync(join(args.pictures, "links.txt"), "utf8")) : { links: {}, bad: [] };
    for (const b of listed.bad) console.warn(`links.txt: not understood: ${b}`);
    const links = { ...pasted, ...listed.links };
    if (Object.keys(links).length) {
      const got = await downloadPictureLinks(links, args.pictures);
      console.log(`picture links: ${got.saved.length} downloaded, ${got.kept.length} already here, ${got.skipped.length} replaced by committed files`);
      for (const f of got.failed) timeline.notes.push(`pictures: the link for ${f.shot} could not be used (${f.why}); the shot keeps its own picture.`);
    }
    const folder = ownPictureFolder(args.pictures);
    // A file named after a shot (committed by the owner) wins over the creator's placed media.
    const own = applyOwnPictures(timeline, { ...folder, shots: { ...ownPlaced.shots, ...folder.shots } });
    if (own.applied.length) console.log(`own pictures: ${own.applied.length}`);
    if (own.ownMedia?.length) console.log(`own media: ${own.ownMedia.length} shot(s) use the creator's own media (${own.ownMedia.join(", ")})`);
  }
  /** @type {import("../engine/src/voice-moments.mjs").Word[] | undefined} */
  let deferredWords;
  // Designed moments for a voice film, found in its words (engine/src/voice-moments.mjs): names, big numbers, dates, places,
  // quotes and a title, laid over the existing pictures. The brain's own designed shots are kept and the plan fills the gaps.
  if (!canonical && oneTrack && typeof args.words === "string" && !process.argv.includes("--no-moments")) {
    if (writeTimeline && !process.argv.includes("--no-graphics") && !loadPlaywright()) {
      deferredWords = JSON.parse(readFileSync(args.words,"utf8")).words ?? [];
    } else if (!loadPlaywright() || process.argv.includes("--no-graphics")) {
      timeline.notes.push("moments: no graphics browser on this machine, so the words' own designed moments were not planned.");
    } else {
      const spoken = JSON.parse(readFileSync(args.words, "utf8")).words ?? [];
      const brain = designedMoments(timeline.video);
      const plan = planMoments({ words: spoken, duration: timeline.durationSeconds, topic: filmInfo.topic ?? filmInfo.film?.topic, existing: brain.map((v) => ({ start: Number(v.start), end: Number(v.end) })), hasTitle: timeline.video.some((v) => v.chapterTitle || v.shotType === "title") });
      const fitted = attachMoments(timeline.video, plan.moments);
      timeline.sfx.push(...spaceMomentSounds(momentSounds(fitted.placed), timeline.sfx, spoken));
      timeline.sfx = enforceEffectRules(timeline.sfx, spoken);
      timeline.sfx = fillSoundGaps(timeline.sfx, spoken, timeline.video, { duration: timeline.durationSeconds });
      timeline.sfx.sort((a, b) => a.start - b.start);
      // timeline.moments is the film report's record of every moment: what the words gave, where it went, what was dropped and why.
      timeline.moments = { brainPlanned: brain.length, placed: fitted.placed, dropped: fitted.dropped, skipped: plan.skipped, stats: plan.stats };
      console.log(`moments: ${fitted.placed.length} placed from the words (${fitted.placed.map((p) => p.kind).join(", ") || "none"}), ${brain.length} already planned, ${fitted.dropped.length + plan.skipped.length} left out`);
    }
  }
  // BIG-11 Part 3: the cuts that carry meaning. Only a cut nothing else decided is touched (the script's TRANS and
  // the Edit Director come first), a journey flies on the map, a jump in time wipes with its date, an impact gets one
  // rationed flash, and the count is kept against the film's own target.
  if (!canonical && !process.argv.includes("--no-transitions")) {
    const { planTransitions, restoreAskedTransitions } = await import("../engine/src/transitions.mjs");
    // What the Edit Director asked for comes first: put back where a later pass took the scene's first shot away.
    const back = restoreAskedTransitions(timeline.video, chapters.map((c) => c.edit).filter(Boolean));
    if (back.restored.length) console.log(`transitions the edit asked for, put back: ${back.restored.map((r) => `${r.shot} ${r.kind}`).join(", ")}`);
    const plan = planTransitions(timeline.video, { sfx: timeline.sfx });
    if (plan.changes.length) console.log(`transitions: ${plan.changes.map((c) => `${c.shot} ${c.kind}`).join(", ")}`);
    if (plan.tooMany) timeline.notes.push(`transitions: ${plan.named} named transitions in ${Math.round(timeline.durationSeconds)} s (${plan.perMinute} a minute); the target is at most ${plan.target.max}. A hard cut is the default.`);
    timeline.finish = { ...(timeline.finish ?? {}), transitions: plan };
  }
  // The Craft Ledger's targets for this film (written by local/voice-film.mjs): the critic notes each measure short of them.
  const craftFile = args.run ? join(args.run, "craft-targets.json") : null;
  const craft = craftFile && existsSync(craftFile) ? JSON.parse(readFileSync(craftFile, "utf8")) : null;
  const plannedFile = args.run ? join(args.run, "agents-plan.json") : null;
  const agentsPlan = plannedFile && existsSync(plannedFile) ? (JSON.parse(readFileSync(plannedFile, "utf8")).shotFindings ?? []) : [];
  const workDir = args.work ?? ".render";
  // A plan made again (a repair round) reads what the first plan downloaded, as the parts do: a file is named by its address.
  if (canonical || writeTimeline) {
    const ready = usePlanDownloads(join(dirname(String(canonical ? args.timeline : writeTimeline)), "clips"), join(workDir, "clips"));
    if (ready) console.log(`${ready} file(s) the plan downloaded are ready here.`);
  }
  // Chunked render: --part i/N renders that part's picture only; --join a.mp4,b.mp4,... joins the parts and mixes the sound.
  const partArg = typeof args.part === "string" ? /^(\d+)\/(\d+)$/.exec(args.part) : null;
  if (args.part && !partArg) throw new Error(`--part must look like 2/8, not "${args.part}".`);
  const part = partArg ? { index: Number(partArg[1]) - 1, count: Number(partArg[2]) } : undefined;
  const joinParts = typeof args.join === "string" ? args.join.split(",").map((f) => f.trim()).filter(Boolean) : undefined;
  const lockFile = args.run ? join(args.run, "topic-lock.json") : null;
  const lock = lockFile && existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, "utf8")) : null;
  const bankFile = args.run ? join(args.run, "topic-bank.json") : null;
  const bank = bankFile && existsSync(bankFile) ? JSON.parse(readFileSync(bankFile, "utf8")) : [];
  // W6: the run's open-loops ledger (the questions the narration asks), for the long-film loop reminders.
  const loopsFile = args.run ? join(args.run, "open-loops.json") : null;
  const ledger = loopsFile && existsSync(loopsFile) ? JSON.parse(readFileSync(loopsFile, "utf8")) : null;
  const loops = ledger?.loops ?? [];
  const questionsUnread = ledger?.questionsUnread === true;
  // The pages the run opened and the crew's findings, for the source lines on screen.
  const readRun = (/** @type {string} */ n) => { try { return args.run ? JSON.parse(readFileSync(join(args.run, n), "utf8")) : null; } catch { return null; } };
  const sourcePack = readRun("fact-pack.json"), sourceAgents = readRun("agents.json")?.agents ?? [];
  const bankClipsFile = args.run ? join(args.run, "topic-clips.json") : null;
  const bankClips = bankClipsFile && existsSync(bankClipsFile) ? JSON.parse(readFileSync(bankClipsFile, "utf8")) : [];
  const bankLinesFile = args.run ? join(args.run, "topic-bank-lines.json") : null;
  const bankLines = bankLinesFile && existsSync(bankLinesFile) ? JSON.parse(readFileSync(bankLinesFile, "utf8")) : [];
  const bankAiFile = args.run ? join(args.run, "topic-bank-ai.json") : null;
  const bankAi = bankAiFile && existsSync(bankAiFile) ? JSON.parse(readFileSync(bankAiFile, "utf8")) : [];
  // W14: the frame judge's revision orders, left in the run folder by the re-make (render/edit-pack.mjs), are executed on the plan
  // before it is repaired and drawn: hook beats, drawn mechanisms, card timing, sound. A canonical plan already carries them.
  if (!canonical && args.run && existsSync(join(args.run, "revision-orders.json"))) {
    try {
      const rev = JSON.parse(readFileSync(join(args.run, "revision-orders.json"), "utf8"));
      const { executeOrders } = await import("./judge-execute.mjs");
      const wordsFile = join(args.run, "words.json");
      const ex = executeOrders({ orders: rev.orders ?? [], timeline, words: existsSync(wordsFile) ? JSON.parse(readFileSync(wordsFile, "utf8")).words ?? [] : [] });
      Object.assign(timeline, ex.timeline);
      console.log(`Judge revision round ${rev.round ?? "?"}: ${ex.changes.map((c) => c.action).join(", ") || "nothing changed"}; ${ex.unrun.length} order(s) not runnable.`);
    } catch (e) { console.log(`! The judge's revision orders could not be applied (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 140)}); the plan is rendered as it was.`); }
  }
  // The event's own moments (render/moments.mjs, found in the picture step): the cold open shows them.
  const momentsFile = args.run ? join(args.run, "moments.json") : "";
  let moments = null;
  try { if (momentsFile && existsSync(momentsFile)) moments = JSON.parse(readFileSync(momentsFile, "utf8")); } catch { moments = null; }
  const generalClipsFile = args.run ? join(args.run, "general-clips.json") : null;
  const generalClips = generalClipsFile && existsSync(generalClipsFile) ? JSON.parse(readFileSync(generalClipsFile, "utf8")) : [];
  const report = await renderFilm({ ...(generalClips.length ? { generalClips } : {}), ...(bank.length ? { bank } : {}), ...(bankLines.length ? { bankLines } : {}), ...(bankClips.length ? { bankClips } : {}), ...(loops.length ? { loops } : {}), ...(questionsUnread ? { questionsUnread } : {}), ...(sourcePack ? { sourcePack, sourceAgents } : {}), ...(bankAi.length ? { bankAi } : {}), ...(moments ? { moments } : {}), ...(canonical ? { canonical: true } : {}), guard: !process.argv.includes("--no-guard"), ...(lock ? { lock } : {}), timeline, oneTrack, voice: oneTrack ? {} : voice, music: musicFolder(args.music), sfx: sfxFolder(args.sfx), workDir, outFile: args.out ?? writeTimeline, ...(writeTimeline ? { planFile: writeTimeline, deferredWords } : {}), fontFile: args.font, requireGraphics: process.argv.includes("--require-graphics"), ...(process.argv.includes("--no-graphics") ? { graphics: false } : {}), edits: chapters.map((c) => c.edit).filter(Boolean), ...(craft ? { craft } : {}), ...(agentsPlan.length ? { agentsPlan } : {}), log: (l) => console.log(l), ...(part ? { part } : {}), ...(joinParts ? { joinParts } : {}) });
  if (part) { console.log(JSON.stringify(report, null, 1)); process.exit(0); }
  // --write-timeline stops here: the plan is the deliverable; no MP4 is written and nothing is measured.
  if (writeTimeline) {
    // What the plan downloaded travels beside it: the parts and the join read these files instead of asking every host again.
    const kept = savePlanDownloads(JSON.parse(readFileSync(writeTimeline, "utf8")), join(workDir, "clips"), join(dirname(writeTimeline), "clips"), clipFileName);
    console.log(`Plan downloads kept for the parts: ${kept.files} file(s), ${Math.round(kept.bytes / 1e6)} MB${kept.left ? `, ${kept.left} left to download again (over the size limit)` : ""}.`);
    console.log(`Plan written: ${writeTimeline}`);
    process.exit(0);
  }
  // M6: the timeline (shot times, types, scene ids) is written next to the film, so the contact sheets
  // and the weak-shot loop are drawn from what was actually rendered, not from a second reading of the script.
  writeFileSync(args.out.replace(/\.mp4$/i, "") + ".timeline.json", JSON.stringify(timeline));
  // Box 8 (BIG-17 Part 1): moving / still / graphic seconds of the film as rendered, one log line and run/clips-report.json.
  const clipsUse = footageUse(timeline.video);
  console.log(clipsLine(clipsUse));
  writeFileSync(args.out.replace(/\.mp4$/i, "") + ".clips-report.json", JSON.stringify(clipsUse, null, 1));
  // The three A/B thumbnails from the S7 briefs, next to the film.
  const s7 = await loadRunText(from, "s7.md");
  if (s7) {
    const clipsDir = join(workDir, "clips");
    mkdirSync(clipsDir, { recursive: true });
    const font = args.font ?? FONT_CANDIDATES.find((f) => existsSync(f));
    const base = args.out.replace(/\.mp4$/i, "");
    const thumbs = await renderThumbnails({ briefs: thumbnailBriefs(s7), timeline, fetchClip: (url) => downloadClip(url, clipsDir), outBase: base, workDir, font, title: String(filmInfo.title ?? filmInfo.film?.title ?? filmInfo.topic ?? "") });
    console.log(`thumbnails: ${thumbs.filter((t) => t.file).map((t) => t.id).join(", ")}`);
    for (const refused of thumbs.filter((t) => t.refused)) console.log(`! thumbnail ${refused.id} was refused by the channel style (${(refused.refused ?? []).map((r) => `${r.id}: ${r.why}`).join("; ")}); it is not shipped.`);
    // The Shorts and the Facebook cut, vertical, with their hooks and burned-in captions.
    const cuts = await renderCuts({ film: args.out, briefs: cutBriefs(s7).filter((b) => b.end <= timeline.durationSeconds), captions: timeline.captions, outBase: base, workDir, font });
    console.log(`cuts: ${cuts.map((c) => c.id).join(", ")}`);
    if (aiShots) report.warnings.unshift(`This film has ${aiShots} realistic AI scenes: when uploading, set "Altered or synthetic content" to Yes in YouTube Studio (nothing is written on the video).`);
    writeFileSync(base + ".report.json", JSON.stringify({ ...report, aiShots, thumbnails: thumbs.map((t) => ({ id: t.id, file: basename(t.file), frameFrom: t.frameFrom, bytes: t.bytes })), cuts: cuts.map((c) => ({ id: c.id, file: basename(c.file), seconds: c.seconds, size: `${c.width}x${c.height}` })) }, null, 1));
  }
  // who-worked.json: every module and agent that ran on THIS film, what it decided and its numbers, and
  // every one that did not run with the reason (engine/src/who-worked.mjs). Written next to the film.
  if (args.run) {
    const { writeWhoWorked } = await import("./who-worked.mjs");
    writeWhoWorked({ run: args.run, film: basename(args.out).replace(/\.mp4$/i, ""), report, judgePath: typeof args.judge === "string" ? args.judge : undefined, outBase: args.out.replace(/\.mp4$/i, ""), log: (l) => console.log(l) });
  }
  // A local film teaches the ledger it read (craft-targets.json names it); a studio film is recorded by the Worker.
  if (craft?.ledgerFile && report.critic) {
    const { recordFilm } = await import("../local/craft-memory.mjs");
    for (const line of recordFilm({ file: craft.ledgerFile, filmId: craft.filmId ?? basename(args.out).replace(/\.mp4$/i, ""), report, genre: craft.genre })) console.log(line);
  }
  // BIG-11 Part 5: the finish's own score card, measured on the timeline and the renderer's own exposure readings.
  // Written beside the film so the critic, the gate and the owner read the same numbers as FINISH-LOG.md.
  if (!part) {
    const { finishReport, finishMarkdown } = await import("../engine/src/finish-report.mjs");
    const fixes = /** @type {any} */ (report)?.stats?.exposure ?? [];
    const jumps = exposureJumps(fixes);
    timeline.finish = { ...(timeline.finish ?? {}), exposure: { fixes, jumps, measured: fixes.length } };
    const shortsFile = join(dirname(args.out), "shorts", "shorts.json");
    if (existsSync(shortsFile)) timeline.shorts = JSON.parse(readFileSync(shortsFile, "utf8"));
    for (const e of /** @type {any} */ (report)?.stats?.designedCards ?? []) if (timeline.video[e.at]?.type === "card") /** @type {any} */ (timeline.video[e.at]).designedDrawn = true;
    const card = finishReport({ ...timeline, look });
    const base = args.out.replace(/\.mp4$/i, "");
    writeFileSync(base + ".finish.json", JSON.stringify(card, null, 1));
    writeFileSync(base + ".finish.md", finishMarkdown(card, { film: basename(args.out) }));
    console.log(`finish: ${card.grade.dated.length} era-graded picture(s), ${card.motion.frozen.length} frozen still(s), ${card.impacts.missing.length} impact(s) without a shake, ${card.cards.animated}/${card.cards.cards} cards animated, ${card.transitions.named} named transition(s) (${card.transitions.perMinute}/min), ${card.findings.length} finding(s)`);
  }
  console.log(JSON.stringify({ ...report, licences: report.licences.length, warnings: report.warnings.length }, null, 1));
}
