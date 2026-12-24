/**
 * Shorts-only judge foundation. No network, no model, no long-film changes.
 * The external calibration set is incomplete: this version reports measured
 * checks, NOT a calibrated overall score or a release verdict.
 */
import { rangeScore } from "./frame-judge.mjs";
import { VOICE_SHORT_LIMITS, wordsOf, captionChunks } from "./shorts-pick.mjs";

export const SHORTS_JUDGE_VERSION = "evidence-v1";
export const SHORTS_DIMENSIONS = Object.freeze([
  "grab", "hook", "story", "pictures", "framing", "motion",
  "captions", "sound", "ending", "length", "flash",
]);

/** @param {unknown} value */
const finite = (value) => typeof value === "number" && Number.isFinite(value);
/** @param {string} s */
const cleanAssWord = (s) => s.replace(/[{}]/g, "").replace(/\\/g, "/");

/** @param {string} time the centisecond clock written by render/cuts.mjs */
function assSeconds(time) {
  const m = /^(\d+):([0-5]\d):([0-5]\d)\.(\d{2})$/.exec(time);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 100 : null;
}

/**
 * Read the exact Cap events emitted by the existing toAss renderer. The
 * current token is the golden highlight; a one-word cue has no highlight.
 * This is a sidecar audit, not OCR or a check of the final burned pixels.
 * @param {string} ass
 */
export function readShortCaptionEvents(ass) {
  /** @type {{start:number,end:number,word:string,text:string}[]} */
  const events = [];
  let malformed = 0;
  for (const line of ass.split(/\r?\n/)) {
    if (!line.startsWith("Dialogue:")) continue;
    // Nine commas precede Text, which may itself contain commas.
    const m = /^Dialogue:\s*[^,]+,([^,]+),([^,]+),Cap,[^,]*,[^,]*,[^,]*,[^,]*,[^,]*,(.*)$/.exec(line);
    if (!m) { malformed++; continue; }
    const start = assSeconds(m[1]), end = assSeconds(m[2]);
    const text = m[3].replace(/\{[^}]*\}/g, "").trim();
    const highlights = [...m[3].matchAll(/\{\\c&H0000D7FF&\}([^{}]+)\{\\c&H00FFFFFF&\}/g)];
    const word = highlights.length === 1 ? highlights[0][1].trim()
      : highlights.length === 0 && !/\s/.test(text) ? text : "";
    if (start === null || end === null || end <= start || !word || !text) { malformed++; continue; }
    events.push({ start, end, word, text });
  }
  return { events, malformed };
}

/**
 * Compare every timed reference token with the actual ASS event highlighting
 * it, in chronological order. Repeated words are separate occurrences. The
 * reference is the source film ASR (not independent transcription of the
 * rendered soundtrack); timing tolerance is one 30-fps frame plus ASS rounding.
 * @param {any} raw source run/words.json, including its estimated flag
 * @param {string|null} ass
 * @param {{start:number,end:number}} span
 */
export function captionWordEvidence(raw, ass, span) {
  if (!raw || raw.estimated !== false || typeof ass !== "string" ||
      !finite(span?.start) || !finite(span?.end) || span.end <= span.start) return null;
  const inside = wordsOf(raw).filter(w => w.end > span.start && w.start < span.end)
    .map(w => ({ ...w, start: Math.max(0, w.start - span.start), end: Math.max(0, w.end - span.start) }));
  const expected = captionChunks(inside).flatMap(c => c.words.map(w => ({
    word: cleanAssWord(w.text), text: c.words.map(x => cleanAssWord(x.text)).join(" "), start: w.start, end: Math.min(w.end, span.end - span.start),
  })));
  if (!expected.length) return null;
  const { events, malformed } = readShortCaptionEvents(ass);
  const tolerance = 0.044;
  // Match one event per token, in order, without treating duplicate words as
  // coverage. An unmatched event is an extra; an omitted word stays missing.
  let next = 0, matched = 0, extra = 0, unresolved = 0;
  /** @type {typeof events[number]|null} */
  let lastMatched = null;
  /** @type {{at:number,reason:string}[]} */
  const findings = [];
  for (const w of expected) {
    while (next < events.length && events[next].start < w.start - tolerance) {
      findings.push({ at: events[next].start, reason: "extra or early caption event" });
      extra++; next++;
    }
    const e = events[next];
    const sameTime = e && Math.abs(e.start - w.start) <= tolerance;
    // A zero-duration ASR token can be the LAST word in a displayed phrase.
    // Check the previously matched phrase as well as the next event. Never
    // consume a different next token merely because the missing token shares
    // its timestamp. A phrase observation is not a verified word highlight.
    if (w.end - w.start <= 0.01 && !(sameTime && e.word === w.word && e.text === w.text)) {
      const phraseVisible = (sameTime && e.text === w.text)
        || (lastMatched && lastMatched.text === w.text
          && lastMatched.start <= w.start + tolerance && lastMatched.end >= w.start - tolerance);
      if (phraseVisible) {
        unresolved++;
        findings.push({ at: w.start, reason: "zero-duration reference token; phrase exists, individual highlight not established" });
      } else findings.push({ at: w.start, reason: "zero-duration reference token has no verified phrase or individual highlight" });
      continue;
    }
    if (sameTime) {
      next++;
      if (e.word === w.word && e.text === w.text && e.end >= w.end - tolerance) { matched++; lastMatched = e; continue; }
      findings.push({ at: w.start, reason: e.word !== w.word ? "caption token differs" : e.text !== w.text ? "caption phrase differs" : "highlight ends before reference word" });
      extra++;
    } else findings.push({ at: w.start, reason: "reference token has no timed caption" });
  }
  extra += events.length - next;
  return { reference: "source-film measured ASR vs generated Cap ASS", expected: expected.length,
    matched, missing: expected.length - matched - unresolved, unresolved, extra, malformed, toleranceSeconds: tolerance,
    share: matched / expected.length, findings };
}

/** @typedef {{id:string, status:"pass"|"fail"|"unknown", value:unknown, reason:string}} Check */
/** @param {string} id @param {boolean|null} ok @param {unknown} value @param {string} reason @returns {Check} */
function check(id, ok, value, reason) {
  return { id, status: ok === null ? "unknown" : ok ? "pass" : "fail", value: value ?? null, reason };
}

/** @typedef {{seconds?:number|null,width?:number|null,height?:number|null,videoSeconds?:number|null,videoFrames?:number|null,videoFps?:number|null,hasAudio?:boolean|null,audioSeconds?:number|null}} ShortProbe */

/**
 * MP4 container duration is often audio duration. Require actual video stream
 * coverage instead of counting a file with seconds of picture and a minute
 * of audio as successful. For the renderer's CFR output, both measured
 * stream duration and frame-count/fps must agree with the requested span.
 * @param {ShortProbe|null|undefined} probe
 * @param {number|null} [requested]
 */
export function shortStreamCoverage(probe,requested=null) {
  const p=probe??{};
  const positive=(/** @type {unknown} */ n)=>finite(n)&&Number(n)>0?Number(n):null;
  const container=positive(p.seconds);
  const target=positive(requested)??container;
  const video=positive(p.videoSeconds), frames=positive(p.videoFrames), fps=positive(p.videoFps);
  const byFrames=frames!==null&&fps!==null?frames/fps:null;
  const audio=positive(p.audioSeconds);
  // Tolerates AAC padding, frame rounding and ASS timestamp precision, not
  // missing scene-length picture. A 57s file with 92 frames fails decisively.
  const tolerance=0.15;
  const agrees=(/** @type {number|null} */ x)=>target===null||x===null?null:Math.abs(x-target)<=tolerance;
  const containerOk=agrees(container),v=agrees(video),f=agrees(byFrames);
  const videoOk=v===false||f===false?false:v===true&&f===true?true:null;
  const audioOk=p.hasAudio===false?false:p.hasAudio===true?agrees(audio):null;
  return {target,container,videoSeconds:video,videoFrameSeconds:byFrames,videoFrames:frames,videoFps:fps,audioSeconds:audio,hasAudio:p.hasAudio??null,tolerance,containerOk,videoOk,audioOk};
}

/**
 * Provisional house-floor checks of measured fields. Missing, non-finite and
 * plan-only fields are never treated as positive evidence. A dimension score
 * is supplied only where its required evidence is complete (currently length).
 * Hard check failure remains visible even when its dimension is unscored.
 * @param {{probe?:ShortProbe|null, expectedSeconds?:number|null,
 * master?:{integratedLufs?:number|null,truePeakDbtp?:number|null,loudnessRangeLu?:number|null,black?:unknown[],freezes?:unknown[],empty?:unknown[]}|null,
 * hook?:string|null, captionWords?:ReturnType<typeof captionWordEvidence>, captionRaster?:{complete?:boolean,unsafe?:number}|null, loopProxy?:boolean|null,
 * reframe?:string|null,editorial?:{presentation?:string,sourceMotionShare?:number,rights?:{blocked?:number,unreviewed?:number,declaredCommercial?:number,total?:number}|null}|null,audience?:{status?:string}|null,standalone?:{hookEnd?:number}|null, pixel?:{centerMotion?:{complete?:boolean,spans?:unknown[],openingChangedFrames?:number|null},edges?:{nearBlackFrames?:number|null},flash?:{complete?:boolean,repeatReviewWindows?:unknown[]}}|null}} [e]
 */
export function scoreShort(e = {}) {
  const p = e.probe ?? {}, m = e.master ?? {};
  const seconds = finite(p.seconds) && Number(p.seconds) > 0 ? Number(p.seconds) : null;
  const format = finite(p.width) && finite(p.height) && Number(p.width) > 0 && Number(p.height) > 0
    ? { width: p.width, height: p.height } : null;
  const hook = typeof e.hook === "string" ? e.hook.trim().split(/\s+/).filter(Boolean).length : null;
  const lufs = finite(m.integratedLufs) ? Number(m.integratedLufs) : null;
  const peak = finite(m.truePeakDbtp) ? Number(m.truePeakDbtp) : null;
  const c = e.captionWords;
  const streams = shortStreamCoverage(p, e.expectedSeconds ?? null);
  /** @type {Record<string,Check[]>} */
  const checks = {
    grab: [check("opening-pixels", null, null, "opening event relevance and text-card exclusion not independently verified"),
      check("opening-motion-proxy", e.pixel?.centerMotion?.complete===true&&finite(e.pixel.centerMotion.openingChangedFrames)?Number(e.pixel.centerMotion.openingChangedFrames)>0?null:false:null,e.pixel?.centerMotion?.openingChangedFrames??null,"decoded central band: zero changed frames fails; nonzero change does not prove an engaging event")],
    hook: [check("hook-words", hook === null ? null : hook >= 3 && hook <= 7, hook, "planned hook words, 3–7"),
      check("hook-pixels", null, null, "actual first-second glyphs and source-word fidelity not measured"),
      check("standalone-voice-hook", finite(e.standalone?.hookEnd) ? Number(e.standalone?.hookEnd)<=3 : null,e.standalone?.hookEnd??null,"actual measured source narration reaches its reviewed opening line within three seconds; timing alone is not audience interest")],
    story: [check("setup-turn-payoff", null, null, "no independently reviewed meaning or self-contained payoff"),check("general-audience-review",e.audience?.status==="needs-work"||e.audience?.status==="invalid"?false:null,e.audience?.status??null,"negative or invalid audience review blocks premium; declared positive review alone is not measured retention")],
    pictures: [check("picture-fit-variety", null, null, "actual matched-pixel relevance and distinct sources not measured"),check("source-rights-review",finite(e.editorial?.rights?.blocked)&&Number(e.editorial?.rights?.blocked)>0?false:null,e.editorial?.rights??null,"Pending, restricted or invalid source rights block premium; declared rights are not independent clearance")],
    framing: [check("portrait-format", format === null ? null : format.width === 1080 && format.height === 1920, format, "ffprobe raster size"),
      check("premium-portrait", e.reframe === "blurred" || e.editorial?.presentation === "diagnostic-matte" ? false : null,
        e.editorial?.presentation ?? e.reframe ?? null, "product rejects visible matte/blurred layouts; full-bleed plan alone does not verify actual subject or UI fit"),
      check("crop-fallback", null, e.reframe ?? null, "renderer mode is not a subject-size or black-bar measurement"),
      check("subject-bars", null, null, "subject geometry and all-frame edge bars not measured")],
    motion: [check("video-stream-coverage", streams.videoOk, streams, "actual video duration and CFR frame count must span the cut"),
      check("black-intervals", Array.isArray(m.black) ? m.black.length === 0 : null, m.black ?? null, "existing master blackdetect ≥1.5 s, not every frame"),
      check("freeze-intervals", Array.isArray(m.freezes) ? m.freezes.length === 0 : null, m.freezes ?? null, "existing master freezedetect ≥2 s; captions can mask freezes"),
      check("dark-flat-flags", null, m.empty ?? null, "existing meter flags for review, not a black-frame verdict"),
      check("source-holds", e.pixel?.centerMotion?.complete===true&&Array.isArray(e.pixel.centerMotion.spans)?e.pixel.centerMotion.spans.length===0?null:false:null,e.pixel?.centerMotion?.spans??null,"actual central-band low-motion intervals >2.5s fail premium review; no flags does not certify motion or semantic fit"),
      check("premium-motion-floor", e.editorial && finite(e.editorial.sourceMotionShare) && Number(e.editorial.sourceMotionShare) < .80 ? false : null,
        e.editorial?.sourceMotionShare ?? null, "provisional product gate: at least 80% moving source/native animation; declared source type is not measured pixel motion or a viral predictor")],
    captions: [check("reference-word-events", c == null ? null : (c.missing > 0 || c.extra > 0 || c.malformed > 0 ? false : c.unresolved > 0 || c.expected <= 0 ? null : true),
      c ?? null, "timed source ASR versus ASS word events, not final pixels"),
      check("phone-safe-pixels", e.captionRaster?.complete===true&&finite(e.captionRaster.unsafe)&&Number(e.captionRaster.unsafe)>0?false:null, e.captionRaster??null, "Unsafe timed glyph raster blocks; safe layer alone is not final-video contrast, reading speed or UI clearance")],
    sound: [check("audio-stream-coverage", streams.audioOk, streams.audioSeconds, "narration stream must span the cut"),
      check("integrated-lufs", lufs === null ? null : Math.abs(lufs + 14) <= 1, lufs, "ebur128 -14 ±1 LUFS"),
      check("true-peak", peak === null ? null : peak <= -1, peak, "ebur128 true peak ≤-1 dBTP"),
      check("voice-clarity", null, null, "actual rendered speech clarity not independently measured")],
    ending: [check("loop-proxy", null, e.loopProxy ?? null, "punctuation/type proxy only; payoff or pixel continuity unmeasured")],
    length: [check("duration", seconds === null ? null : seconds >= VOICE_SHORT_LIMITS.min && seconds <= VOICE_SHORT_LIMITS.max, seconds, "ffprobe 45–58 s"), check("container-span", streams.containerOk, streams, "container agrees with requested cut") ],
    flash: [check("flash", e.pixel?.flash?.complete===true&&Array.isArray(e.pixel.flash.repeatReviewWindows)&&e.pixel.flash.repeatReviewWindows.length>0?false:null,
      e.pixel?.flash?.repeatReviewWindows??null,"repeated decoded brightness jumps require review; no flash safety certification")],
  };
  const dimensions = SHORTS_DIMENSIONS.map(id => {
    const list = checks[id];
    const status = list.some(c => c.status === "fail") ? "fail" : list.every(c => c.status === "pass") ? "pass" : "unknown";
    const score = id === "length" && seconds !== null
      ? Math.round(10 * rangeScore(seconds, { lo: VOICE_SHORT_LIMITS.min, median: VOICE_SHORT_LIMITS.target, hi: VOICE_SHORT_LIMITS.max })) / 10 : null;
    return { id, status, score, checks: list };
  });
  return { version: SHORTS_JUDGE_VERSION, basis: "uncalibrated measured checks; incomplete evidence",
    calibration: "not measured", score: null, ready: false, dimensions,
    measuredDimensions: dimensions.filter(d => d.score !== null).length,
    failedChecks: dimensions.flatMap(d => d.checks.filter(c => c.status === "fail").map(c => c.id)),
    unknownChecks: dimensions.flatMap(d => d.checks.filter(c => c.status === "unknown").map(c => c.id)) };
}
