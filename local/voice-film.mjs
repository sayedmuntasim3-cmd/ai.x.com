/**
 * Voice film, on the owner's machine:
 *   node local/voice-film.mjs --audio <file> [--kind narration|quran|auto] [--out <dir>]
 *        [--transcript <json|srt|vtt>] [--stt faster-whisper|pocketsphinx] [--model small.en]
 *        [--surah 93] [--ayat 1-11] [--passage "93, 94:1-8"] [--opening auto|none|basmala|istiadha|both] [--closing auto|none|sadaqa]
 *        [--adab strict|nature|people-distant]
 *        [--script <the words as written, .txt>] [--facts <its fact table, .md>] [--topic "what the film is about"] [--media] [--tighten on|off] [--teaser on|off]
 *        [--retakes on|off]
 *        [--marks marks.json]   (Quran: the reviewer's ayah times {start, ends[], by}; they become confirmed ends)
 *        [--eyes]               (with --media: after the plan, every picture shot is searched again from its own sentence,
 *                                OpenCLIP chooses, and the critic's free eyes re-pick any miss; render/asset-rank/rerank.mjs)
 *        [--slice 0:00-3:00]    (the test bench: the whole pipeline runs on that stretch of the recording only;
 *                                a --transcript is cut to it and moved to start at 0; slice.json says where it came from)
 * Step 1 (intake): ffmpeg reads any audio file; the original is never changed.
 * Two copies are made in the output folder: analysis.wav (the original rate
 * and channels, float, for the voice checks) and voice-16k.wav (16 kHz mono,
 * what speech-to-text listens to). The voice report holds duration,
 * loudness, true peak, clipping, silence and noise, each problem as a coded
 * message (engine/src/messages.mjs) in English and Bengali.
 * Step 2 (words): a transcript that came with the voice (--transcript), or
 * speech-to-text run here (--stt, local/stt/transcribe.py). With --script,
 * the words are the script's, exactly, timed by what was heard.
 * Step 3 (understanding): language, kind, scenes or ayat, structure
 * (understanding.json). A recitation is located first (quran-location.json):
 * the surah and ayat the user gave (--surah, --ayat) or the ones a recognizer
 * heard, each ayah end on a measured pause. Given alone, the times are
 * estimates; an unclear or contradictory recording ends in a question (exit
 * code 3), never in a guess.
 * Step 4 (pictures): a plan per scene (pictures-plan.json, pictures.md); with
 * --media, free licensed pictures from the keyless archives (network).
 * Quran: the adab guard's problems and gaps instead.
 */
import { tagSentences } from "../engine/src/sentence-tags.mjs";
import { chooseVisualTypes } from "../engine/src/director-types.mjs";
import { archiveTally, sourcesLine } from "../engine/src/open-archives.mjs";
import { timedCachedFetch } from "../render/search-cache.mjs";
import { picturesPaceLine, slowestSources } from "../render/search-budget.mjs";
import { REPEAT_RULE, repeatsWithin } from "../engine/src/footage-variety.mjs";
import { normalizeMemory } from "../render/picture-memory.mjs";
import { libraryForLines } from "./library-lines.mjs";
import { retryOnce } from "../engine/src/stage-budget.mjs";
import { filmClockFromEnv } from "../engine/src/film-clock.mjs";
/** W15: one clock for the whole film (ZUPONA_FILM_T0 from the workflow); a stage that runs late is cut, never killed. */
const filmClock = filmClockFromEnv(process.env);
import { checkJit } from "../engine/src/jit-context.mjs";
import { identifyMotif, motifPlacements } from "../engine/src/progress-motif.mjs";
import { execFile } from "node:child_process";
import { open, mkdir, readFile, readdir, writeFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { promisify } from "node:util";
import { createRecordingAnalyzer } from "../engine/src/loudness.mjs";
import { measureWavFile } from "../engine/src/wav.mjs";
import { msg } from "../engine/src/messages.mjs";
import { alignScript, checkTranscript, normalizeTranscript } from "../engine/src/transcript.mjs";
import { understandVoice } from "../engine/src/voice-understand.mjs";
import { pickOpeningTeaser, withTeaser, teaserFilter, TEASER, withoutTeaser, wordsFitRecording } from "../engine/src/teaser-voice.mjs";
import { opensOnItsEvent } from "../engine/src/own-opening.mjs";
import { buildQuranIndex } from "../engine/src/quran.mjs";
import { locateRecitation, spansFromWords } from "../engine/src/quran-locate.mjs";
import { meaningTable, parseTanzilText, passageMeaning, planMeanings } from "../engine/src/quran-meaning.mjs";
import { directQuranFilm, shotTable } from "../engine/src/quran-director.mjs";
import { voiceSpans } from "../engine/src/voice-analyze.mjs";
import { decodeWav } from "../engine/src/wav.mjs";
import { applyCrewGraphics, crewLine } from "../engine/src/research-crew.mjs";
import { claimLedger, claimLedgerMarkdown } from "../engine/src/claim-ledger.mjs";
import { withFacts } from "../engine/src/fact-pack.mjs";
import { factLines } from "../engine/src/fact-report.mjs";
import { filmFacts, tableSources } from "./fact-pack.mjs";
import { withPackMechanism, scriptsWithPack, PACK_MECH } from "../render/graphics/pack-mechanism.mjs";
import { filmSubject, planVoiceVisuals, quranVisualAdabGuard, respellNames, voiceScore, withMusic } from "../engine/src/voice-visuals.mjs";
import { checkShotScript, scriptToShotScript, scriptsForTopic } from "../engine/src/shot-script.mjs";
import { packFileFor, packProvider, packSlugForNarration, topicPackForQuery } from "../engine/src/topic-packs.mjs";
import { topicLockFor } from "../engine/src/topic-lock.mjs";
import { mapPointsFor, placeCandidates, topicPlacesFor } from "../engine/src/gazetteer.mjs";
import { bankLinesRun } from "./bank-lines.mjs";
import { assetOnTopic, bankIndexUrl, bankManifestUrl, bankMediaResult, bankClipList, bankFillList, topicForQuery } from "../engine/src/topic-banks.mjs";
import { GENERAL_BANK } from "../engine/src/general-clips.mjs";
import { runAutopilot, draftMessage } from "../engine/src/autopilot.mjs";
import { DESIGNED_TYPES, GENRE_RHYTHM, auditVoiceFilm, directEdit, planBeats, planShots, worldBrief } from "../engine/src/shot-plan.mjs";
import { calibratedDoctrine, emptyLedger, ledgerGenre, parseLedger, rhythmFrom } from "../engine/src/craft-memory.mjs";
import { lessons, pressDoctrine } from "../engine/src/quality-loop.mjs";
import { mediaProviders } from "../engine/src/film-media.mjs";
import { archiveKeys } from "../engine/src/open-archives.mjs";
import { eventProfile, researchReport, reportLine } from "../engine/src/archive-researcher.mjs";
import { voiceCoach, voiceCoachMarkdown } from "../engine/src/voice-coach.mjs";
import { brainFromEnv } from "../worker/brain.mjs";
import { groqLook, groqModel } from "../worker/groq.mjs";
import { askBrain, drawingLine, planDrawings } from "./draw-plan.mjs";
import { timedDrawings, ruleLine } from "./draw-rules.mjs";
import { aiCandidates, knownLook, vetPool } from "../engine/src/ai-pool.mjs";
import { eyesPool } from "../render/eyes-pool.mjs";
import { ownBrainFromEnv, withOwnBrain } from "./own-brain.mjs";
import { earlyLines } from "./early-lines.mjs";
import { ownVisionUrl } from "../render/asset-rank/own-eyes.mjs";
import { drawFromEnv, rankFailed, rerankRun } from "../render/asset-rank/rerank.mjs";
// drawFromEnv lives with the picture ranker, so the workflow's own rerank step draws too; re-exported for its tests.
export { drawFromEnv };
import { pictureMatch, storyPlace } from "../render/film-agents.mjs";
import { crewMarkdown, runVoiceCrew, voicePanel } from "../engine/src/voice-crew.mjs";
import { respellSlips } from "../engine/src/stt-slips.mjs";
import { nameVocabulary, respellNamesFuzzy } from "../engine/src/stt-names.mjs";
import { kitMarkdown, cleanTopic } from "../engine/src/upload-kit.mjs";
import { repairDecision, repairReport } from "../engine/src/voice-repair.mjs";
import { bossReviewMarkdown, bossReviewRound } from "../engine/src/voice-boss.mjs";
import { snapShots } from "../engine/src/sync-snap.mjs";
import { focusSubject, machineFileName } from "../engine/src/picture-ladder.mjs";
import { scoreFilm, filmScoreMarkdown } from "../engine/src/film-score.mjs";
import { applyHolding, holdMarkdown } from "../engine/src/holding.mjs";
import { holdingCurve, holdingVerdict } from "../engine/src/retention-proxy.mjs";
import { echoDisasterPicture, planRetentionBeats, minuteRetentionReport, longformReport } from "../engine/src/retention-planner.mjs";
import { checkLoops, formatLedger, identifyLoops } from "../engine/src/open-loops.mjs";
import { filmLoops } from "../engine/src/curiosity.mjs";
import { answerLoops, LOOP_STAGE } from "../engine/src/loop-answers.mjs";
import { ATTENTION, attentionCurve } from "../engine/src/retention-proxy.mjs";
import { syncAudit, syncFindings } from "../engine/src/sync-audit.mjs";
import { seenSyncRun } from "./seen-sync.mjs";
import { writeShotTimes } from "../engine/src/sync-writeback.mjs";
import { retimeToWords, visualSync, visualSyncFindings } from "../engine/src/visual-sync.mjs";
import { attentionWindows, attentionRules } from "../engine/src/attention.mjs";
import { filmRecipe, recipeDeviations, recipeMeasures, recipeRows } from "../engine/src/film-recipe.mjs";
import { workerBrain } from "../render/voice-runner.mjs";
import { musicCreditsFromRun } from "../render/music-kit.mjs";

import { planVoice } from "../engine/src/voice-plan.mjs";
import { ayahEndsOf } from "../engine/src/voice-master.mjs";
import { masterFile } from "./voice-master.mjs";
import { applyTighten, cutMap, planTighten, remapWords } from "../engine/src/voice-tighten.mjs";
import { planRetakes, snapCuts, wordsOfAyat } from "../engine/src/quran-retakes.mjs";
import { encodeWav24 } from "../engine/src/wav.mjs";
import { applyMarks, checkMarks } from "../engine/src/quran-marks.mjs";
import { checkVoiceChapter } from "../engine/src/voice-scenes.mjs";
import { parseSceneLines } from "../engine/src/scene-lines.mjs";

const run = promisify(execFile);

/** Report-only: the recurring quantity a film could keep returning to, and where (engine/src/progress-motif.mjs). */
function motifMessage(/** @type {any[]} */ scenes) {
  const motif = identifyMotif({ scenes });
  const at = motifPlacements({ scenes, motif }).map((i) => `${Math.round(scenes[i]?.start ?? 0)} s`);
  return msg("voice.motif", { type: motif.type, label: motif.label, places: at.length, at: at.join(", ") });
}

/** Report-only: how many designed cards land while the voice names their subject (engine/src/jit-context.mjs). Never stops a film. */
function jitMessage(/** @type {any[]} */ shots, /** @type {any[]} */ scenes) {
  const r = checkJit({ shots, scenes });
  return msg("voice.jit", { inTime: r.inTimeCount, total: r.totalCount, late: r.problems.slice(0, 3).map((x) => x.split(":")[0]).join(", ") });
}

/**
 * Can this picture or clip be fetched? A ranged GET of its first bytes, with a User-Agent that names the tool (what
 * the renderer will send). Only a real image or video answer counts: a 403, an HTML page or a timeout does not.
 * @param {string} url @returns {Promise<boolean>}
 */
export async function fileReachable(url) {
  try {
    const res = await fetch(url, { headers: { range: "bytes=0-2047", "user-agent": "ZuponaStudio/1.0 (documentary renderer; https://github.com/sayedmuntasim3-cmd/ai.x.com)" }, redirect: "follow", signal: AbortSignal.timeout(20_000) });
    await res.body?.cancel().catch(() => {});
    return (res.status === 200 || res.status === 206) && /^(image|video)\//i.test(res.headers.get("content-type") ?? "");
  } catch {
    return false;
  }
}

/**
 * Pixabay through the studio's Worker (ZUPONA_STOCK_RELAY = its /api/voice/<id>/stock?ticket=... address): the
 * GitHub runner searches free stock with the Worker's own key, which never leaves Cloudflare. Other requests go out
 * unchanged. @param {string | undefined} relay @returns {typeof fetch | undefined}
 */
export function stockRelayFetch(relay) {
  if (!relay) return undefined;
  return /** @type {typeof fetch} */ ((input, init) => {
    const u = new URL(String(input));
    if (u.host !== "pixabay.com" || !u.pathname.startsWith("/api/")) return fetch(input, init);
    const to = new URL(relay);
    to.searchParams.set("kind", u.pathname.startsWith("/api/videos") ? "video" : "image");
    for (const [k, v] of u.searchParams) if (k !== "key") to.searchParams.set(k, v);
    return fetch(to, init);
  });
}

/** @param {string[]} argv */
export function parseArgs(argv) {
  /** @type {Record<string, string | boolean>} */
  const o = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) o[a.slice(2)] = true;
    else { o[a.slice(2)] = next; i += 1; }
  }
  const kind = String(o.kind ?? "auto");
  if (!["narration", "quran", "auto"].includes(kind)) throw new Error(`--kind must be narration, quran or auto, not ${kind}.`);
  return { ...o, kind };
}

/** "1:30", "0:01:30" or "90" -> seconds; NaN when unreadable. @param {string} t */
function clock(t) {
  const parts = String(t).trim().split(":");
  if (!parts.length || parts.length > 3 || parts.some((x) => !/^\d+(\.\d+)?$/.test(x))) return NaN;
  return parts.reduce((acc, x) => acc * 60 + Number(x), 0);
}

/**
 * Read --slice "a-b" (for example 0:00-3:00, 90-180, 1:00:00-1:03:00).
 * @param {unknown} v @returns {{ start: number, end: number } | null}
 */
export function parseSlice(v) {
  if (v === undefined || v === false) return null;
  const m = /^\s*([\d:.]+)\s*-\s*([\d:.]+)\s*$/.exec(String(v));
  const start = m ? clock(m[1]) : NaN, end = m ? clock(m[2]) : NaN;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new Error(`--slice must look like 0:00-3:00 (start before end), not ${v}.`);
  return { start, end };
}

/**
 * The words inside the slice, moved so the slice starts at 0. A word cut by an edge is dropped,
 * so no word is heard half.
 * @template {{ start: number, end: number }} W @param {W[]} words @param {{ start: number, end: number }} slice @returns {W[]}
 */
export function sliceWords(words, slice) {
  const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
  return words.filter((w) => w.start >= slice.start && w.end <= slice.end).map((w) => ({ ...w, start: r3(w.start - slice.start), end: r3(w.end - slice.start) }));
}

/** The run folder as a Store (get/put by file name), for the Boss's decisions.json. @param {string} dir */
function dirStore(dir) {
  return { get: async (/** @type {string} */ k) => { try { return await readFile(join(dir, k), "utf8"); } catch { return null; } }, put: async (/** @type {string} */ k, /** @type {string} */ v) => { await writeFile(join(dir, k), v); } };
}

/** A JSON file of the run folder, or null when it is missing or unreadable. @param {string} file */
async function readJson(file) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch { return null; }
}

/** The fields that tie a run folder to one recording and one brief; a different one must not be reused. */
const SIGNATURE_FIELDS = /** @type {const} */ (["audio", "bytes", "topic", "kind", "slice", "media", "tighten", "teaser", "transcript", "script", "stt", "model"]);

/**
 * The run folder's fingerprint: the same recording, the same brief. Files saved under another signature are not
 * reused, so a re-run with a new topic or another file can never plan on the wrong words.
 * @param {Record<string, unknown>} [about]
 */
export function runSignature(about = {}) {
  /** @type {Record<string, unknown>} */
  const picked = {};
  for (const k of SIGNATURE_FIELDS) picked[k] = about[k] ?? null;
  return JSON.stringify(picked);
}

/**
 * What a re-run may keep: every stage's own output file, checked by the same rule the stage enforces, so a film
 * that stopped on the free brain's quota continues instead of planning the finished part again (a 40-minute film's
 * words alone take hours of speech-to-text). A missing, unreadable or invalid file is simply not offered.
 * @param {string} out
 * @param {Record<string, unknown>} [about]
 * @returns {Promise<{ matches: boolean, stages: string[], words: any, understanding: any, beats: any, pictures: any, shots: any, edit: any }>}
 */
export async function resumeState(out, about = {}, opts = {}) {
  /** @type {{ matches: boolean, stages: string[], words: any, understanding: any, beats: any, pictures: any, shots: any, edit: any, planCodeChanged?: boolean }} */
  const none = { matches: false, stages: [], words: null, understanding: null, beats: null, pictures: null, shots: null, edit: null };
  // The run.json of the PREVIOUS run: the caller reads it before this run writes its own (the check below compared a file the run had
  // just overwritten with itself, so it never refused anything).
  const saved = opts.prior !== undefined ? opts.prior : await readJson(join(out, "run.json"));
  if (!saved || saved.version !== 1 || saved.signature !== runSignature(about)) return none;
  // The words and the understanding cost the most (speech-to-text) and do not depend on our planning code; the beats, pictures, shots and
  // edit are the planning, so they are reused only if the code that made them is the code that is running (a planVersion that differs, or a
  // run.json from before planVersion existed, re-plans). Hyatt run 48670780051 was a resume: every fix since the last plan had never run.
  const planCodeChanged = typeof opts.planVersion === "string" && saved.planVersion !== opts.planVersion;

  const words = await readJson(join(out, "words.json"));
  const okWords = words && Array.isArray(words.words) && words.words.length > 0 && words.check?.ok !== false ? words : null;
  const understanding = await readJson(join(out, "understanding.json"));
  const okUnderstanding = understanding && understanding.ok === true && Array.isArray(understanding.scenes) && understanding.scenes.length ? understanding : null;
  const scenes = okUnderstanding?.scenes ?? [];

  const beats = planCodeChanged ? null : await readJson(join(out, "beats.json"));
  const okBeats = okUnderstanding && beats && Array.isArray(beats.beats) && beats.beats.length > 0
    && Number(beats.beats[0].start) <= 0.01
    && Number(beats.beats[beats.beats.length - 1].end) >= Number(scenes[scenes.length - 1].end) - 0.5
    && beats.beats.every((/** @type {any} */ b) => b && b.goal && b.emotion && b.visual)
    ? beats : null;

  // The picture plan: one complete line per scene, the voice's words and times intact, and the media when it was asked for.
  let okPictures = null;
  const markdown = planCodeChanged ? null : await readFile(join(out, "pictures.md"), "utf8").catch(() => null);
  if (okUnderstanding && markdown) {
    const lines = parseSceneLines(markdown);
    const complete = lines.length === scenes.length && lines.every((l) => l.fields.SHOTS && l.fields.SRC && !/TODO/.test(l.raw));
    const intact = complete && !checkVoiceChapter(markdown, scenes).some((f) => f.code === "words-changed" || f.code === "time-changed");
    const chapterMedia = about.media === true ? await readJson(join(out, "media-C1.json")) : null;
    // The plan record has its own file (pictures-plan.json): pictures.json is the owner's own links (the studio's
    // POST /api/films/:id/pictures) and nothing else. A plan an older run left in pictures.json is still read.
    const savedPlan = (await readJson(join(out, "pictures-plan.json"))) ?? (await readJson(join(out, "pictures.json")));
    // The record, not the owner's links: a links map has no plan and no kind, so it is never reused as one.
    const planRecord = savedPlan && typeof savedPlan === "object" && ("plan" in savedPlan || savedPlan.kind === "quran" || savedPlan.kind === "narration") ? savedPlan : null;
    if (intact && (about.media !== true || chapterMedia)) okPictures = { markdown, saved: planRecord, chapterMedia };
  }

  const shots = await readJson(join(out, "shots.json"));
  const okShots = okPictures && shots && Array.isArray(shots.shots) && shots.shots.length > 0 && (shots.findings ?? []).length === 0 ? shots : null;
  const edit = await readJson(join(out, "edit-C1.json"));
  const okEdit = okShots && edit && Array.isArray(edit.scenes) ? edit : null;

  /** @type {string[]} */
  const stages = [];
  if (okWords) stages.push("words");
  if (okUnderstanding) stages.push("understanding");
  if (okBeats) stages.push("beats");
  if (okPictures) stages.push("pictures");
  if (okShots) stages.push("shots");
  if (okEdit) stages.push("edit");
  return { matches: true, stages, words: okWords, understanding: okUnderstanding, beats: okBeats, pictures: okPictures, shots: okShots, edit: okEdit, planCodeChanged };
}

/**
 * A version of the planning code: a hash of every engine module and of this file. A saved plan made by other code is not reused.
 * @param {URL} [root] the repository root
 * @returns {Promise<string>}
 */
export async function planVersion(root = new URL("../", import.meta.url)) {
  const h = createHash("sha1");
  const dir = new URL("engine/src/", root);
  for (const f of (await readdir(dir)).filter((n) => n.endsWith(".mjs")).sort()) { h.update(f); h.update(await readFile(new URL(f, dir))); }
  h.update("voice-film.mjs"); h.update(await readFile(new URL("local/voice-film.mjs", root)));
  return h.digest("hex").slice(0, 16);
}

/**
 * Cut the slice out of the recording into slice.wav (float, original rate); the original is never changed.
 * @param {{ audio: string, out: string, slice: { start: number, end: number } }} o
 */
export async function cutSlice(o) {
  await mkdir(o.out, { recursive: true });
  const file = join(o.out, "slice.wav");
  await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(o.slice.start), "-to", String(o.slice.end), "-i", o.audio, "-vn", "-map", "0:a:0", "-c:a", "pcm_f32le", file], { maxBuffer: 1 << 20 });
  await writeFile(join(o.out, "slice.json"), JSON.stringify({ source: basename(o.audio), start: o.slice.start, end: o.slice.end, seconds: o.slice.end - o.slice.start }, null, 1));
  return file;
}

/**
 * Unlimited voiceover (owner's rule, 3 Dec 2026): a used-up free day never stops a voice film. When every free
 * brain says its day is spent, the wrapped brain answers every later call with a plain 429 (no `daily` flag), which
 * every stage already meets by finishing in code (voice-visuals.mjs: stopped -> the voice's own words and code
 * shots; directEdit: the code edit). The stages that ran on code are listed in `codeStages`, so the loss is read
 * in the film's coverage, never hidden. ZUPONA_BRAIN_STOP=on keeps the old stop-and-resume behaviour.
 * @param {any} model @returns {any}
 */
export function neverStopBrain(model, o = {}) {
  if (!model) return model;
  /** @type {{ stage: string, reason: string }[]} */
  const codeStages = [];
  /** Every failed attempt, said out loud (E5): a stage never drops to code without a line here. @type {{ stage: string, status: number|null, reason: string, retried: number }[]} */
  const failures = [];
  /** Answers served from the disk cache (E5). @type {{ stage: string }[]} */
  const cacheHits = [];
  const retries = o.retries ?? 2;
  const sleep = o.sleep ?? ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));
  /** @type {Record<string, any>} */
  let cache = {};
  let cacheLoaded = false;
  const loadCache = async () => {
    if (cacheLoaded) return;
    cacheLoaded = true;
    if (o.cacheFile) { try { cache = JSON.parse(await readFile(o.cacheFile, "utf8")); } catch { cache = {}; } }
  };
  const keyOf = (/** @type {any} */ req) => createHash("sha1").update(JSON.stringify([req?.stage, req?.system, req?.messages, req?.maxTokens, req?.temperature, req?.jsonSchema ?? null])).digest("hex");
  let spent = "";
  const wrapped = Object.create(model);
  wrapped.codeStages = codeStages;
  wrapped.failures = failures;
  wrapped.cacheHits = cacheHits;
  wrapped.call = async (/** @type {any} */ req) => {
    const stage = String(req?.stage ?? "");
    if (spent) { codeStages.push({ stage, reason: spent }); throw Object.assign(new Error(`The free brains' day is used up; this stage finishes in code. ${spent}`), { status: 429 }); }
    await loadCache();
    const key = keyOf(req);
    if (o.cacheFile && cache[key]) { cacheHits.push({ stage }); return cache[key]; }
    for (let attempt = 0; ; attempt += 1) {
      try {
        const reply = await model.call(req);
        if (o.cacheFile && reply?.text) {
          cache[key] = { text: reply.text, stopReason: reply.stopReason, model: reply.model, usage: reply.usage };
          try { await writeFile(o.cacheFile, JSON.stringify(cache)); } catch { /* a cache that cannot be saved costs nothing but the saving */ }
        }
        return reply;
      } catch (e) {
        const err = /** @type {any} */ (e);
        if (err?.daily) {
          spent = String(err.message ?? e).slice(0, 160);
          codeStages.push({ stage, reason: spent });
          failures.push({ stage, status: err.status ?? null, reason: spent, retried: attempt });
          throw Object.assign(new Error(`The free brains' day is used up; this stage finishes in code. ${spent}`), { status: 429 });
        }
        // A busy minute (429) or a server hiccup (5xx) is waited out and asked again; a prompt that is too big or a
        // refused request is not (asking again cannot change the answer).
        const busy = err?.status === 429 || err?.status >= 500;
        if (busy && !err?.tooLarge && attempt < retries) { await sleep(2000 * 3 ** attempt); continue; }
        failures.push({ stage, status: err?.status ?? null, reason: String(err?.message ?? e).slice(0, 160), retried: attempt });
        throw e;
      }
    }
  };
  return wrapped;
}

/**
 * The plan findings that may stop a film. A `design-gap` (45 s with no designed card: the planner found no line there to
 * put on one) is a quality note: the film is made and says so. Until 23 Dec it stopped the whole film, and every retry
 * ended the same way (4 recordings). The release gate measures the finished film exactly as before.
 * @param {{ code: string }[]} findings
 */
export const blockingPlanFindings = (findings) => findings.filter((f) => f.code !== "design-gap");

/** The plain note for the gaps the film is made with. @param {{ code: string, detail: string }[]} findings */
export function designGapNote(findings) {
  const gaps = findings.filter((f) => f.code === "design-gap");
  return gaps.length ? [msg("voice.designGap", { count: gaps.length, detail: gaps.slice(0, 3).map((f) => f.detail).join("; ") })] : [];
}

/**
 * True when a not-ok picture step must not stop the film: the brains' day is used up (stages ran on code), so the
 * findings come from code-made beats and shots; they are listed as lower quality instead.
 * @param {{ ok: boolean, blocked?: any }} step @param {any} onCode the wrapped brain's codeStages (empty or missing when every stage had a brain)
 */
export function codeFallbackFinishes(step, onCode) {
  return !step.ok && !step.blocked && Array.isArray(onCode) && onCode.length > 0;
}

/**
 * The free brain for the picture plan: Groq first, then the Gemini pool (worker/brain.mjs), or Groq alone.
 * Never the paid brain: BRAIN=claude is refused here. Null when no free brain is set up.
 * @param {Record<string, string | undefined>} env @param {{ fetch?: typeof fetch }} [o]
 * @returns {{ model: import("../engine/src/film-run.mjs").Model | null, kind: string, refused?: boolean }}
 */
export function voiceBrain(env, o = {}) {
  const r = voiceBrainRaw(env, o);
  if (String(env.ZUPONA_BRAIN_STOP ?? "").toLowerCase() === "on") return r;
  const outside = neverStopBrain(r.model, { cacheFile: o.cacheFile });
  // Our own brain on this runner stands behind the free ones: a used-up day no longer leaves the planning silent (own-brain.mjs).
  const own = r.refused ? null : ownBrainFromEnv(env, { log: (line) => console.log(`- ${line}`) });
  return own ? { ...r, kind: r.model ? r.kind : "own", model: withOwnBrain(outside, own) } : { ...r, model: outside };
}

/** @param {Record<string, string | undefined>} env @param {{ fetch?: typeof fetch }} [o] @returns {{ model: any, kind: string, refused?: boolean }} */
function voiceBrainRaw(env, o = {}) {
  if (String(env.BRAIN ?? "").trim().toLowerCase() === "claude") return { model: null, kind: "none", refused: true };
  const groqOn = env.GROQ_API_KEY && String(env.GROQ ?? "").toLowerCase() !== "off";
  if (env.GEMINI_API_KEY || (env.BRAIN_URL && env.BRAIN_MODEL)) {
    const b = brainFromEnv({ ...env, ANTHROPIC_API_KEY: undefined }, o);
    // The brain plug returns the free pool (kind "pool") for every free case now; label it by which
    // providers are on so the old voice-brain labels still hold (groq, groq+gemini, gemini).
    if (b.ok) {
      let kind;
      if (b.kind === "pool") {
        const geminiOn = Boolean(env.GEMINI_API_KEY) && String(env.GROQ_FALLBACK ?? "").toLowerCase() !== "off";
        if (groqOn && geminiOn) kind = "groq+gemini";
        else if (groqOn) kind = "groq";
        else if (geminiOn) kind = "gemini";
        else kind = "pool";
      } else {
        kind = b.kind === "groq" || (b.kind === "gemini" && groqOn) ? "groq+gemini" : b.kind;
      }
      return { model: b.model, kind };
    }
  }
  if (groqOn) return { model: /** @type {any} */ (groqModel({ apiKey: String(env.GROQ_API_KEY), ...(o.fetch ? { fetch: o.fetch } : {}) })), kind: "groq" };
  // On the GitHub runner the keys stay in the Worker: the free brain is asked through it, with this film's ticket.
  if (env.SITE && env.VOICE_ID && env.VOICE_TICKET && env.VOICE_SELFTEST !== "1" && String(env.GROQ ?? "").toLowerCase() !== "off") {
    return { model: /** @type {any} */ (workerBrain({ site: env.SITE, id: env.VOICE_ID, ticket: env.VOICE_TICKET, ...(o.fetch ? { fetch: o.fetch } : {}) }, { log: (l) => console.log(l) })), kind: "worker" };
  }
  return { model: null, kind: "none" };
}

/** True when ffmpeg runs. */
export async function hasFfmpeg() {
  try { await run("ffmpeg", ["-version"]); return true; } catch { return false; }
}

/**
 * Convert any audio ffmpeg reads into WAV. mono16k: the 16 kHz mono 16-bit
 * copy for speech-to-text; otherwise 32-bit float at the original rate and
 * channels, so the checks measure the file as it is.
 * @param {string} input @param {string} output @param {{ mono16k?: boolean }} [o]
 */
export async function toWav(input, output, o = {}) {
  const args = ["-hide_banner", "-loglevel", "error", "-y", "-i", input, "-vn", "-map", "0:a:0"];
  args.push(...(o.mono16k ? ["-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le"] : ["-c:a", "pcm_f32le"]), output);
  try { await run("ffmpeg", args, { maxBuffer: 1 << 20 }); } catch (e) {
    const error = String(/** @type {any} */ (e).stderr || /** @type {any} */ (e).message || e).trim().split("\n").pop() ?? "unknown error";
    throw Object.assign(new Error(error), { message_: msg("voice.unreadable", { error }) });
  }
  return output;
}

/** Measure a WAV file in constant memory with the studio's own analyzer. @param {string} path */
export async function measureWav(path) {
  const handle = await open(path, "r");
  try {
    const { size } = await handle.stat();
    return await measureWavFile({
      size,
      read: async (start, end) => {
        const buf = Buffer.alloc(end - start);
        const { bytesRead } = await handle.read(buf, 0, buf.length, start);
        return buf.buffer.slice(buf.byteOffset, buf.byteOffset + bytesRead);
      },
      analyzer: (rate, channels) => createRecordingAnalyzer(rate, channels),
    });
  } finally { await handle.close(); }
}

/** @param {number | null | undefined} n */
const r1 = (n) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n * 10) / 10 : null);

/**
 * The voice report: numbers plus coded messages. ok is false only when the
 * file cannot carry a film (under one second, or almost all silence).
 * @param {import("../engine/src/loudness.mjs").RecordingAnalysis} a
 * @param {{ sampleRate: number, channelCount: number }} layout
 * @param {{ file?: string, bytes?: number }} [about]
 */
export function voiceReport(a, layout, about = {}) {
  const seconds = r1(a.durationSeconds) ?? 0;
  const silence = Math.round((a.silenceShare ?? 0) * 100);
  const messages = [];
  if (seconds < 1) messages.push(msg("voice.short"));
  if (a.clippedRuns > 0) messages.push(msg("voice.clipping", { runs: a.clippedRuns }));
  if (a.snrDb !== null && a.snrDb < 20) messages.push(msg("voice.noisy", { snr: r1(a.snrDb) ?? 0 }));
  if (a.integrated !== null && a.integrated < -40) messages.push(msg("voice.quiet", { lufs: r1(a.integrated) ?? 0 }));
  if (silence >= 60) messages.push(msg("voice.silent", { silence }));
  if (layout.sampleRate < 32000) messages.push(msg("voice.lowRate", { rate: layout.sampleRate }));
  const ok = seconds >= 1 && silence < 90 && a.integrated !== null;
  messages.unshift(msg("voice.ready", { seconds, lufs: r1(a.integrated) ?? "n/a", peak: r1(a.truePeakDb) ?? "n/a", silence }));
  return {
    ok,
    file: about.file ?? null,
    bytes: about.bytes ?? null,
    durationSeconds: a.durationSeconds,
    sampleRate: layout.sampleRate,
    channels: layout.channelCount,
    integratedLufs: r1(a.integrated),
    truePeakDbtp: r1(a.truePeakDb),
    samplePeakDb: r1(a.samplePeakDb),
    clippedSamples: a.clippedSamples,
    clippedRuns: a.clippedRuns,
    silenceShare: a.silenceShare,
    snrDb: r1(a.snrDb),
    noiseFloorDb: r1(a.noiseFloorDb),
    dcOffset: a.dcOffset,
    messages,
  };
}

/**
 * Step 1 for one file: both WAV copies and the voice report.
 * @param {{ audio: string, out: string }} o
 */
export async function intake(o) {
  if (!(await hasFfmpeg())) return { ok: false, report: null, messages: [msg("voice.noFfmpeg")] };
  await mkdir(o.out, { recursive: true });
  const analysisWav = await toWav(o.audio, join(o.out, "analysis.wav"));
  const sttWav = await toWav(o.audio, join(o.out, "voice-16k.wav"), { mono16k: true });
  const { analysis, layout } = await measureWav(analysisWav);
  const report = voiceReport(analysis, layout, { file: basename(o.audio), bytes: (await stat(o.audio)).size });
  await writeFile(join(o.out, "voice-report.json"), JSON.stringify(report, null, 2));
  return { ok: report.ok, report, analysisWav, sttWav, messages: report.messages };
}

/**
 * W16: open the film on the owner's own strongest line (engine/src/teaser-voice.mjs). The line is cut from the recording
 * the film uses, laid in front of it with a pause, and the word list moves with it, so every later time stays true.
 * Returns null (nothing changed) when no line qualifies or the cut fails its own check.
 * @param {{ out: string, audio: string, words: any[], totalSeconds: number }} o
 */
export async function teaserRecording(o) {
  if (opensOnItsEvent(o.words)) return null;
  const t = pickOpeningTeaser(o.words, { totalSeconds: o.totalSeconds });
  if (!t) return null;
  const file = join(o.out, "teaser-voice.wav");
  try {
    await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", o.audio, "-filter_complex", teaserFilter(t), "-map", "[o]", "-c:a", "pcm_f32le", file], { maxBuffer: 1 << 26 });
  } catch { return null; }
  const spoken = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file])).stdout);
  const moved = withTeaser(o.words, t);
  // The new recording must be the old one plus the teaser and the pause (within a frame); otherwise keep the original.
  if (!(Math.abs(spoken - (o.totalSeconds + moved.offset)) < 0.25)) return null;
  await writeFile(join(o.out, "teaser.json"), JSON.stringify({ text: t.text, from: t.from, to: t.to, seconds: t.seconds, score: t.score, offset: moved.offset, gapSeconds: TEASER.gapSeconds, newSeconds: spoken, source: basename(o.audio) }, null, 1));
  return { file, words: moved.words, seconds: spoken, offset: moved.offset, teaser: t };
}

/**
 * Take the long silences out of the recording (engine/src/voice-tighten.mjs) into tightened.wav,
 * at the original rate; the original file is never changed. Null when nothing is long enough to cut.
 * A recitation (and a recording whose kind is not known yet) keeps every natural pause.
 * @param {{ out: string, analysisWav: string, sttWav: string, kind: "narration" | "quran" }} o
 */
export async function tightenRecording(o) {
  const { spans, seconds } = await readSpans(o.sttWav);
  const plan = planTighten({ spans, totalSeconds: seconds, kind: o.kind });
  if (!plan.cuts.length) return null;
  const bytes = await readFile(o.analysisWav);
  const wav = decodeWav(/** @type {ArrayBuffer} */ (bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)));
  const file = join(o.out, "tightened.wav");
  await writeFile(file, Buffer.from(encodeWav24(applyTighten(wav.channels, wav.sampleRate, plan.cuts), wav.sampleRate)));
  const pauses = plan.cuts.filter((c) => c.at === "pause");
  const message = msg(o.kind === "quran" ? "voice.tightenedQuran" : "voice.tightened", { count: plan.cuts.length, keep: plan.rule.keep, seconds: plan.removedSeconds });
  await writeFile(join(o.out, "tighten.json"), JSON.stringify({ kind: o.kind, rule: plan.rule, originalSeconds: seconds, newSeconds: plan.newSeconds, removedSeconds: plan.removedSeconds, cuts: plan.cuts, longestStop: Math.max(0, ...pauses.map((c) => c.gap)), message }, null, 1));
  return { file, plan, message };
}

/**
 * Take the failed takes out of a recitation (engine/src/quran-retakes.mjs) into retakes.wav, at the
 * original rate; the original never changes. A hafiz who stumbles, repeats words to correct himself or
 * starts an ayah again leaves several attempts: only the last complete take stays. The cuts go through
 * the same cutter as the long silences (applyTighten), so a join is crossfaded and nobody hears it, and
 * every edge first snaps to a measured silence so no kept word is opened. Writes retakes.json next to
 * tighten.json; when the passage cannot be laid out safely, nothing is cut and the reviewer is told.
 * @param {{ out: string, analysisWav: string, sttWav: string, words: any[], location: any, index: any }} o
 */
export async function retakeRecording(o) {
  const { spans } = await readSpans(o.sttWav);
  const expected = wordsOfAyat(o.index, o.location?.ayat ?? []);
  const plan = planRetakes({ words: o.words ?? [], expected });
  const cuts = snapCuts(plan.cuts, spans);
  const removed = Math.round(cuts.reduce((n, c) => n + c.seconds, 0) * 1000) / 1000;
  const message = plan.message.code === "quran.retakes" ? msg("quran.retakes", { count: cuts.length, seconds: removed }) : plan.message;
  if (!cuts.length) {
    await writeFile(join(o.out, "retakes.json"), JSON.stringify({ cuts: [], removedSeconds: 0, confidence: plan.confidence, keptOrderOk: plan.keptOrderOk, message }, null, 1));
    return { file: null, cuts, removedSeconds: removed, confidence: plan.confidence, message };
  }
  const bytes = await readFile(o.analysisWav);
  const wav = decodeWav(/** @type {ArrayBuffer} */ (bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)));
  const file = join(o.out, "retakes.wav");
  await writeFile(file, Buffer.from(encodeWav24(applyTighten(wav.channels, wav.sampleRate, cuts), wav.sampleRate)));
  await writeFile(join(o.out, "retakes.json"), JSON.stringify({ cuts, removedSeconds: removed, confidence: plan.confidence, keptOrderOk: plan.keptOrderOk, message }, null, 1));
  return { file, cuts, removedSeconds: removed, confidence: plan.confidence, message, map: cutMap(cuts) };
}

/**
 * English event-name prompts are opt-in by a known English language; an auto-detected or Arabic recording gets none.
 * @param {{ engine: string, model?: string, language?: string, names?: { prompt: string, hotwords: string } | null }} o
 * @returns {string[]}
 */
export function speechToTextNameArgs(o) {
  if (o.engine !== "faster-whisper" || !o.language || !/^en(?:-|$)/i.test(o.language) || /quran/i.test(String(o.model ?? "")) || !o.names?.prompt || !o.names.hotwords) return [];
  return ["--prompt", o.names.prompt, "--hotwords", o.names.hotwords];
}

/**
 * Run local/stt/transcribe.py on the 16 kHz copy. Python and the engine's
 * package must be installed on this machine (pip install faster-whisper).
 * @param {{ wav: string, out: string, engine: string, model?: string, language?: string, python?: string, clips?: number[], names?: { prompt: string, hotwords: string } | null }} o
 */
export async function speechToText(o) {
  const script = new URL("./stt/transcribe.py", import.meta.url).pathname;
  const args = ["-I", script, o.wav, "--engine", o.engine, "--out", o.out];
  if (o.model) args.push("--model", o.model);
  // ZUPONA_STT_BATCH: batched decoding (the film machine sets 8: about 7x faster at the same word error).
  // Not for the Quran recognizer: measured 28 Nov 2026 on a 12-minute recitation, tarteel-ai/whisper-base-ar-quran
  // with batch 8 returned no words at all on CPU, while plain decoding of the same audio returned 67 words in 146 s.
  const quranModel = /quran/i.test(String(o.model ?? ""));
  if (process.env.ZUPONA_STT_BATCH && !quranModel) args.push("--batch", String(Number(process.env.ZUPONA_STT_BATCH) || 8));
  if (o.language) args.push("--language", o.language);
  if (o.clips?.length) args.push("--clips", o.clips.join(","));
  // Event names are passed only when the caller knows this is an English narration.
  args.push(...speechToTextNameArgs(o));
  await run(o.python ?? process.env.ZUPONA_PYTHON ?? "python3", args, { maxBuffer: 1 << 24, timeout: 6 * 3600 * 1000 });
  return normalizeTranscript(await readFile(o.out, "utf8"));
}

/**
 * The event's own vocabulary for the recogniser and the later name correction; missing packs are harmless.
 * @param {unknown} topic
 */
export async function topicPackText(topic) {
  try {
    const tp = typeof topic === "string" && topic ? topicPackForQuery(topic) : null;
    if (!tp) return "";
    const dir = new URL("../engine/data/topic-packs/", import.meta.url);
    const file = packFileFor((await readdir(dir)).filter((f) => f.endsWith(".json") && f !== "index.json").map((f) => f.slice(0, -5)), String(tp.slug));
    return file ? await readFile(new URL(`${file}.json`, dir), "utf8") : "";
  } catch { return ""; }
}
/**
 * Step 2: the timed words, checked against the recording.
 * @param {{ out: string, totalSeconds: number, sttWav?: string, transcript?: string, stt?: string, model?: string, language?: string, script?: string, remap?: (t: number) => number, slice?: { start: number, end: number } | null, topic?: string }} o
 */
export async function words(o) {
  let t;
  if (o.transcript) {
    t = normalizeTranscript(await readFile(o.transcript, "utf8"), { name: o.transcript });
    // A transcript of the whole recording is cut to the slice first (its times are on the original).
    if (o.slice) t = { ...t, words: sliceWords(t.words, o.slice) };
    // A transcript timed on the original recording moves onto the tightened one.
    if (o.remap) t = { ...t, words: remapWords(t.words, o.remap) };
  }
  else if (o.stt && o.sttWav) t = await speechToText({ wav: o.sttWav, out: join(o.out, "heard.json"), engine: o.stt, model: o.model, language: o.language, names: o.language && /^en(?:-|$)/i.test(o.language) ? await topicPackText(o.topic).then((text) => text ? nameVocabulary(text) : null) : null });
  else throw new Error("Give --transcript <file> or --stt faster-whisper|pocketsphinx.");
  /** @type {any} */
  let final = t;
  if (o.script) final = alignScript(await readFile(o.script, "utf8"), t);
  const check = checkTranscript(final, o.totalSeconds);
  const result = { ...final, words: check.words, check: { ok: check.ok, problems: check.problems, lowConfidenceShare: check.lowConfidenceShare }, messages: check.messages };
  await writeFile(join(o.out, "words.json"), JSON.stringify(result, null, 1));
  // W11: the voice coach reads the real recording (en + bn, never rewrites a word): where a viewer would leave, the strongest line, 5 tips.
  try { const vc = voiceCoach({ words: check.words }); await writeFile(join(o.out, "voice-coach.json"), JSON.stringify(vc, null, 1)); await writeFile(join(o.out, "voice-coach.md"), voiceCoachMarkdown(vc, "en") + "\n---\n\n" + voiceCoachMarkdown(vc, "bn")); console.log(`- voice coach: ${vc.leavePoints.length} leave point(s), strongest line ${vc.strongest ? "found" : "none"}`); } catch (e) { console.log("- voice coach skipped: " + (e?.message ?? e)); }
  return result;
}

/** The texts the meaning layer reads: Uthmani (verbatim, with its notice), Simple, Pickthall. */
export async function loadQuranTexts() {
  const dir = new URL("../engine/data/quran/", import.meta.url);
  const uthmani = parseTanzilText(await readFile(new URL("tanzil-quran-uthmani-1.1.txt", dir), "utf8"));
  const simple = JSON.parse(await readFile(new URL("tanzil-quran-simple-1.0.2.json", dir), "utf8"));
  const pickthall = JSON.parse(await readFile(new URL("pickthall-1930.json", dir), "utf8"));
  return { uthmani: uthmani.ayat, notice: uthmani.notice, simple, pickthall: pickthall.ayat };
}

/** The Tanzil index and surah names, read once. */
export async function loadQuran() {
  const dir = new URL("../engine/data/quran/", import.meta.url);
  const index = buildQuranIndex(JSON.parse(await readFile(new URL("tanzil-quran-simple-1.0.2.json", dir), "utf8")));
  const surahNames = JSON.parse(await readFile(new URL("surah-names.json", dir), "utf8"));
  return { index, surahNames };
}

/** The voiced stretches of a 16 kHz mono WAV (voice-16k.wav), to 10 ms. @param {string} wav */
export async function readSpans(wav) {
  const bytes = await readFile(wav);
  const decoded = decodeWav(/** @type {ArrayBuffer} */ (bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)), { maxChannels: 1 });
  return { ...voiceSpans(decoded.channels[0], decoded.sampleRate), samples: decoded.channels[0], sampleRate: decoded.sampleRate };
}

/**
 * Place the given passage's text on the audio, letter by letter
 * (local/stt/align.py; a CTC model with an open licence). Null when it
 * cannot run here; the location then has no sure ayah end.
 * @param {{ index: any, given: any, surahNames: any[], wav: string, out: string, python: string }} o
 */
export async function alignText(o) {
  const { parsePassage } = await import("../engine/src/quran-locate.mjs");
  const parsed = parsePassage(o.given, o.surahNames);
  if (!parsed.ok) return null;
  /** @type {{ surah: number, ayah: number, words: string[] }[]} */
  const passage = [];
  for (const r of parsed.ranges) for (let a = r.fromAyah; a <= r.toAyah; a += 1) {
    const e = o.index.ayat.find((/** @type {any} */ x) => x.surah === r.surah && x.ayah === a);
    passage.push({ surah: r.surah, ayah: a, words: o.index.words.slice(e.firstWord, e.firstWord + e.wordCount) });
  }
  const textFile = join(o.out, "passage-words.json"), outFile = join(o.out, "aligned.json");
  await writeFile(textFile, JSON.stringify(passage));
  try {
    await run(o.python, ["-I", new URL("./stt/align.py", import.meta.url).pathname, o.wav, "--text", textFile, "--out", outFile], { maxBuffer: 1 << 24, timeout: 3 * 3600 * 1000 });
    return JSON.parse(await readFile(outFile, "utf8")).ayat;
  } catch (e) {
    console.error("The text could not be aligned here: " + String(/** @type {Error} */ (e).message).split("\n").slice(-2).join(" ").slice(0, 200));
    return null;
  }
}

/**
 * Step 3: understand the voice and save understanding.json. With sttWav, a
 * recitation is located first (given passage, gate, times on the pauses).
 * @param {{ out: string, transcript: any, totalSeconds: number, kind: "auto" | "narration" | "quran", sttWav?: string, given?: { surah?: unknown, ayat?: unknown, passage?: unknown } | null, opening?: any, closing?: any, python?: string }} o
 */
export async function understand(o) {
  const needQuran = o.kind !== "narration";
  const q = needQuran ? await loadQuran() : null;
  const hasGiven = Boolean(o.given && [o.given.surah, o.given.passage].some((v) => typeof v === "string" || typeof v === "number"));
  const arabic = /^ar/.test(String(o.transcript?.language ?? ""));
  // No surah and no passage: the passage is found from the words the recognizer heard,
  // across surah boundaries (locateRecitation). With no recording beside the words, the
  // words' own times give the stretches (a transcript-only run: the test bench).
  const words = o.transcript?.words ?? null;
  const locatable = Boolean(q && (o.sttWav || words?.length));
  let location = null;
  if (q && locatable && (o.kind === "quran" || hasGiven || arabic)) {
    const voice = o.sttWav ? await readSpans(o.sttWav) : { spans: spansFromWords(/** @type {{ start?: number, end?: number }[]} */ (words)), seconds: o.totalSeconds };
    const aligned = hasGiven && o.python && o.sttWav ? await alignText({ index: q.index, given: o.given, surahNames: q.surahNames, wav: o.sttWav, out: o.out, python: o.python }) : null;
    location = locateRecitation({ index: q.index, surahNames: q.surahNames, spans: voice.spans, totalSeconds: voice.seconds, given: hasGiven ? o.given : null, words: o.transcript?.words ?? null, opening: o.opening, closing: o.closing, aligned });
    // The reviewer's marks (taps at each ayah end) are confirmed times: they replace the machine's guesses.
    if (o.marks && location?.ok) {
      const checked = checkMarks(o.marks, location.ayat.length, o.totalSeconds);
      if (!checked.ok) throw new Error(checked.error);
      location = applyMarks(location, checked.marks);
    }
    await writeFile(join(o.out, "quran-location.json"), JSON.stringify({ ...location, stretches: voice.spans.length, recognizer: o.transcript?.engine ? { engine: o.transcript.engine, model: o.transcript.model ?? null, modelSource: o.transcript.modelSource ?? null, modelRevision: o.transcript.modelRevision ?? null, modelLicense: o.transcript.modelLicense ?? null } : null }, null, 1));
  }
  const u = understandVoice({ transcript: o.transcript ?? { words: [] }, totalSeconds: o.totalSeconds, kind: o.kind, quranIndex: q?.index ?? null, surahNames: q?.surahNames ?? [], location });
  await writeFile(join(o.out, "understanding.json"), JSON.stringify({ ...u, match: undefined, location: undefined }, null, 1));
  return u;
}

/**
 * Step 4. With a free brain (voiceBrain: Groq, then the Gemini pool) the plan is written in batches of
 * whole sections; without one, or for scenes past its quota, it comes from each scene's own words.
 * A re-run reads the stages a previous run finished from their own files (resumeState), so a film stopped on the
 * free brain's quota continues where it stopped instead of planning (and transcribing) everything again.
 * @param {{ out: string, factsTable?: string, understanding: any, media?: boolean, topic?: string, quranIndex?: any, adab?: "strict" | "nature" | "people-distant", brain?: import("../engine/src/film-run.mjs").Model | null, ledger?: import("../engine/src/craft-memory.mjs").Ledger | null, ledgerFile?: string, filmId?: string, resume?: Awaited<ReturnType<typeof resumeState>> | null }} o
 */
export async function pictures(o) {
  const u = o.understanding;
  if (u.kind === "quran") {
    // The meaning of each ayah from recorded sources (Tanzil Uthmani, Pickthall 1930, the literal lexicon), for the guard and for a person to check.
    const texts = await loadQuranTexts();
    const ranges = u.quranPlan.scenes.filter((/** @type {any} */ s) => s.kind === "ayah").map((/** @type {any} */ s) => ({ surah: s.surah, fromAyah: s.ayah, toAyah: s.ayah }));
    const meaning = passageMeaning(texts, ranges);
    await writeFile(join(o.out, "meaning.json"), JSON.stringify(meaning, null, 1));
    await writeFile(join(o.out, "meaning.md"), meaningTable(meaning) + "\n\n" + meaning.tafsir + "\n");
    const guard = quranVisualAdabGuard({ plan: u.quranPlan, index: o.quranIndex ?? (await loadQuran()).index, meanings: planMeanings(u.quranPlan, texts) });
    // The shot list: pictures from the meaning, cut only at ayah ends and measured pauses (shots.md is for a person to check).
    let spans = [];
    try { spans = (await readSpans(join(o.out, "voice-16k.wav"))).spans; } catch { spans = []; }
    const direction = directQuranFilm({ plan: u.quranPlan, meaning, spans, adab: o.adab ?? "strict" });
    await writeFile(join(o.out, "shots.json"), JSON.stringify(direction, null, 1));
    await writeFile(join(o.out, "shots.md"), shotTable(direction) + "\n");
    await writeFile(join(o.out, "pictures-plan.json"), JSON.stringify({ kind: "quran", guard, direction: { ok: direction.ok, shots: direction.shots.length, problems: direction.problems } }, null, 1));
    return { ok: guard.ok && direction.ok, messages: [...guard.messages, ...direction.messages], problems: [...guard.problems, ...direction.problems], gaps: guard.gaps };
  }
  const brain = o.brain ?? null;
  const resume = o.resume ?? null;
  const kept = /** @type {string[]} */ (resume?.stages ?? []);
  // F3: what earlier films on this topic taught is read before the pictures are planned (the studio's runner writes
  // run/picture-memory.json through the Worker's memory command; a topic's first film simply has none).
  try {
    const mem = normalizeMemory(JSON.parse(await readFile(join(o.out, "picture-memory.json"), "utf8")), String(o.topic ?? ""));
    const cards = mem.lessons?.cards?.length ?? 0;
    const fault = mem.lessons?.sound ?? null;
    if (cards || fault) console.log(`- picture memory: ${Object.keys(mem.pictures).length} picture(s) known, ${cards} card(s) where a picture was wanted to avoid, ${fault ? `sound ${fault.score}/10 to fix` : "no sound fault"}.`);
  } catch { /* a topic's first film: nothing learned yet */ }
  /** @type {any[]} */
  const messages = kept.length ? [msg("voice.resumed", { stages: kept.join(", ") })] : [];
  // The Director pass first (beats.json): the world, the genre and a beat sheet; the picture plan is told the world.
  // A finished pass is read from its own file instead of being asked again (a re-run after the free day's quota).
  const director = resume?.beats ?? await planBeats({ brain, scenes: u.scenes, structure: u.structure, topic: o.topic });
  if (!resume?.beats) await writeFile(join(o.out, "beats.json"), JSON.stringify({ world: director.world, genre: director.genre, language: director.language, beats: director.beats, findings: director.findings, brainFindings: director.brainFindings }, null, 1));
  const scripts = await shotScriptsForTopic();
  // BIG-14 Part 3: when the topic matches a verified topic pack, the pack's shot script, pictures, numbers and
  // presets answer before any network search. Log it so a run shows where its pictures came from.
  let topicPack = null;
  /** @type {any} */
  let topicLockSource = null;
  /** @type {{ id: string, title: string } | null} */
  let bankSubject = null;
  // D1: the film's own topic bank is full (>= 40 real pictures) before any picture is chosen; a script with no pack gets a seed from its own names.
  if (o.media && process.env.ZUPONA_BANK_REFRESH !== "off") {
    try {
      const { ensureTopicBank } = await import("../scripts/bank-for-film.mjs");
      const text = (u.scenes ?? []).map((/** @type {any} */ s) => String(s?.narration ?? s?.text ?? "")).filter(Boolean).join(" ");
      // No topic typed (most films): the subject is named from the film's own words (names first, then one small free-brain call),
      // so the bank is harvested for that subject, and the film's picture plan reads it first (bankSubject below).
      let subject = "";
      if (!o.topic) { try { subject = (await filmSubject({ text, brain })).subject; } catch { subject = ""; } if (subject) console.log(`- bank: no topic typed; the film's own subject is "${subject}"`); }
      const bank = await ensureTopicBank({ text, topic: String(o.topic ?? ""), subject, out: o.out, log: (line) => console.log("- " + line) });
      await writeFile(join(o.out, "bank-gate.json"), JSON.stringify({ ...bank, subject }, null, 1));
      if (!o.topic && bank?.id && bank.after > 0) bankSubject = { id: String(bank.id), title: String(bank.title ?? subject ?? bank.id) };
    } catch (e) { console.log("- bank refresh skipped: " + (/** @type {any} */ (e)?.message ?? e)); }
  }
  if (o.topic) {
    const tp = topicPackForQuery(String(o.topic));
    if (tp) {
      // The index slug and the pack's file name can differ ("hyatt-regency-walkway-collapse" in the index, hyatt-regency-walkway.json on disk):
      // run 47730197818 found no pack for that reason, so its pictures, mechanism animation and topic lock never ran. A file whose slug starts
      // the index slug (or the other way round) is the same topic.
      try {
        const dir = new URL("../engine/data/topic-packs/", import.meta.url);
        const names = (await readdir(dir)).filter((f) => f.endsWith(".json") && f !== "index.json").map((f) => f.slice(0, -5));
        const file = packFileFor(names, String(tp.slug));
        if (file) topicPack = JSON.parse(await readFile(new URL(`${file}.json`, dir), "utf8"));
      } catch { topicPack = null; }
      // No pack file at all: the topic's own name and aliases still lock the picture search (engine/src/topic-lock.mjs).
      if (!topicPack) topicLockSource = { title: tp.name, shotScript: { aliases: tp.aliases ?? [] }, ...(tp.place || tp.date ? {} : { bare: true }) };
    }
  }
  if (!o.topic && !topicLockSource) {
    // No topic typed (most films): the Teton self-test run 50664149817 had no lock, so police shootout videos reached a dam film.
    // The pack is found from what the narration says most often ("Teton Dam" in a Teton film), never from a guessed subject:
    // a wrong lock would refuse a film's good pictures, so only a clear winner locks (engine/src/topic-packs.mjs packSlugForNarration).
    try {
      const said = (u.scenes ?? []).map((/** @type {any} */ s) => String(s?.narration ?? s?.text ?? "")).join(" ");
      const dir = new URL("../engine/data/topic-packs/", import.meta.url);
      const names = (await readdir(dir)).filter((f) => f.endsWith(".json") && f !== "index.json").map((f) => f.slice(0, -5));
      const slug = packSlugForNarration(said, names);
      if (slug) {
        topicLockSource = JSON.parse(await readFile(new URL(`${slug}.json`, dir), "utf8"));
        console.log(`- topic lock: no topic typed; the narration is about the known topic "${topicLockSource?.title ?? slug}", so its pictures are locked to it.`);
      }
    } catch (e) { console.log(`- topic lock: none (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}).`); }
  }

  // A story with no pack at all is locked to the names its own script gives it: without a lock its namesakes walked in.
  // A line of the topic index that knows neither place nor year is no better: "Willow Island" stood on the map in Nebraska.
  if (!topicPack && (!topicLockSource || topicLockSource.bare)) {
    const own = await readFile(join(o.out, "topic-seed.json"), "utf8").then(JSON.parse, () => null);
    if (own?.title) {
      topicLockSource = { title: own.title, placeText: own.place ?? "", region: String(own.place ?? "").split(",").pop()?.trim() ?? "", sharedName: own.sharedName ?? null, shotScript: { aliases: own.aliases ?? [] }, timeline: [{ text: String(own.year ?? "") }] };
      console.log(`- topic lock: a story with no pack; locked to its own names (${topicLockSource.shotScript.aliases.join(", ")}).`);
    }
  }

  // The fact desk (local/fact-pack.mjs): real pages about this topic are opened, and every date, toll, size and cause the
  // voice says is held against them before anything renders. The words are never changed; the list is for the owner.
  /** @type {Awaited<ReturnType<typeof filmFacts>>} */
  let facts = { pack: null, check: null, evidence: [], error: "" };
  // The script's own fact table (--facts): its pages are opened with the desk's, and credited in the description.
  const sources = o.factsTable ? tableSources(await readFile(o.factsTable, "utf8")) : [];
  if (o.factsTable) console.log(`- fact table ${basename(o.factsTable)}: ${sources.length} source(s).`);
  if (o.media && process.env.ZUPONA_FACTS !== "off") {
    const about = String(o.topic ?? "").trim() || String(bankSubject?.title ?? "") || focusSubject(u.scenes.map((/** @type {any} */ s) => s.narration).join(" "));
    if (about) facts = await filmFacts({ topic: about, scenes: u.scenes, out: o.out, urls: sources.map((s) => s.url), log: (line) => console.log("- " + line) });
    if (facts.check) {
      const c = facts.check.counts;
      messages.push(msg(c.wrong + c.doubtful + c.disputed ? "facts.flagged" : "facts.clear", { checked: facts.check.checked, confirmed: c.confirmed, flagged: c.wrong + c.doubtful + c.disputed, open: c.unsure + c.unsourced, sources: facts.pack.sources.length, lines: factLines(facts.check) }));
    } else messages.push(msg("facts.none", { topic: about || "?", reason: facts.error || (about ? "no words to check" : "no subject found") }));
  }
  if (topicPack) {
    console.log(`topic pack: ${topicPack.slug}, ${Array.isArray(topicPack.pictures) ? topicPack.pictures.length : 0} pictures, ${Array.isArray(topicPack.shotScript?.beats) ? topicPack.shotScript.beats.length : 0} shots from the pack`);
    // W9: the pack's mechanism cards and figures go on the topic's own script too (it was skipped whenever engine/data/shot-scripts/ had one).
    scripts.splice(0, scripts.length, ...scriptsWithPack(scripts, topicPack, String(o.topic ?? "")));
  }
  // BIG-4 Part 2: a shot script built from the film's own transcript. The builder gives every sentence the same kind
  // and "<topic> 12" for a search, so its own check has refused it on every film; passing it would put those searches
  // over the research crew's exact ones. So it runs only when asked for, until the builder writes real beats.
  if (process.env.ZUPONA_BUILT_SHOT_SCRIPT && o.topic && scriptsForTopic(scripts, String(o.topic)).length === 0) {
    const text = (u.scenes ?? []).map((/** @type {any} */ s) => String(s?.narration ?? s?.text ?? "")).filter(Boolean).join(" ");
    if (text.trim()) {
      const built = scriptToShotScript({ topic: String(o.topic), title: String(o.topic), text });
      const checked = checkShotScript(built);
      if (checked.ok) { scripts.push(built); console.log(`- shot script built from the narration for "${o.topic}" (${built.beats.length} beats).`); }
      else console.log(`- could not build a shot script for "${o.topic}": ${checked.problems?.[0] ?? "invalid"}`);
    }
  }
  // Box 6: every search call is timed and cached on disk (kept between runs by voice-film.yml); run/search-timing.json.
  const searchNet = timedCachedFetch(stockRelayFetch(process.env.ZUPONA_STOCK_RELAY));
  const picturesStarted = Date.now();
  // While the archives are searched our own brain writes the later step's searches (early-lines.mjs), when it is the one that will write them.
  /** @type {ReturnType<typeof earlyLines> | null} */
  let beside = null;
  const answersFile = join(o.out, "own-brain-answers.json");
  const onPlan = (/** @type {{ markdown: string, crew: any, subject: string }} */ p) => {
    if (beside || !o.media || !brain?.own || !brain.ownOnly?.() || String(process.env.ZUPONA_EARLY_LINES ?? "on").toLowerCase() === "off") return;
    beside = earlyLines({
      own: brain.own, words: u.scenes.flatMap((/** @type {any} */ s) => s.words ?? []), world: director.world, topic: o.topic, log: (line) => console.log("- " + line),
      plan: () => {
        const { doctrine: d } = pressDoctrine(calibratedDoctrine(o.ledger ?? emptyLedger(), ledgerGenre(director.genre)), lessons(o.ledger));
        // Copies: this early plan leaves nothing behind in what the real one reads.
        const c = structuredClone({ scenes: u.scenes, beats: director.beats, world: director.world, structure: u.structure, seen: p.crew?.scenes ?? null });
        const early = planShots({ markdown: p.markdown, scenes: c.scenes, beats: c.beats, world: c.world, genre: director.genre, topic: String(o.topic ?? "").trim() || p.subject, structure: c.structure, rhythm: rhythmFrom(d, GENRE_RHYTHM[/** @type {keyof typeof GENRE_RHYTHM} */ (director.genre)] ?? GENRE_RHYTHM.documentary) });
        return c.seen ? applyCrewGraphics(early, c.seen).shots : early.shots;
      },
    });
  };
  const r = resume?.pictures
    ? { markdown: resume.pictures.markdown, plan: resume.pictures.saved?.plan ?? [], findings: resume.pictures.saved?.findings ?? [], messages: [], brainUsed: true, changedByBrain: resume.pictures.saved?.changedByBrain ?? [], media: resume.pictures.saved?.media ?? null, chapterMedia: resume.pictures.chapterMedia ?? null, pictures: resume.pictures.saved?.pictures ?? null, refusals: resume.pictures.saved?.refusals ?? null }
    : await retryOnce("pictures", () => planVoiceVisuals({ lock: topicLockFor(topicPack ?? topicLockSource, PACK_MECH, o.topic ?? (topicLockSource?.title ? String(topicLockSource.title) : undefined), u.scenes.map((/** @type {any} */ s) => String(s?.narration ?? s?.text ?? "")).join(" ")), brain, scenes: u.scenes, structure: u.structure, topic: o.topic, worldNote: worldBrief(director.world), onPlan, shotScripts: scripts, providers: o.media ? [...(topicPack ? [packProvider(topicPack)] : []), ...mediaProviders({ pexelsKey: process.env.PEXELS_API_KEY || undefined, pixabayKey: process.env.PIXABAY_API_KEY || (process.env.ZUPONA_STOCK_RELAY ? "relay" : undefined), smithsonianKey: process.env.SMITHSONIAN_API_KEY || undefined, archiveEnv: archiveKeys(process.env), bank: bankSubject ? { filmText: o.topic || bankSubject.title, topic: bankSubject.id } : { filmText: o.topic }, fetch: searchNet.fetch })] : [], reachable: o.media ? fileReachable : undefined, concurrency: Number(process.env.ZUPONA_MEDIA_CONCURRENCY) || 1, pictureBudgetMs: Math.min(filmClock.stageBudgetMs("pictures"), Number(process.env.ZUPONA_PLAN_PICTURE_MIN) > 0 ? Number(process.env.ZUPONA_PLAN_PICTURE_MIN) * 60_000 : Infinity), log: (line) => console.log("- " + line) }), { log: (line) => console.log("- " + line) });
  if (beside) {
    await /** @type {ReturnType<typeof earlyLines>} */ (beside).stop();
    await brain.own.save(answersFile);
  }
  if (!resume?.pictures) await writeFile(join(o.out, "pictures.md"), r.markdown + "\n");
  // No topic typed: the subject found in the words names the film everywhere a topic would (the title sting that closes the
  // cold open, the thumbnails' hero search). The owner's 18 Dec films had none: title at 346 s, hook 6/10, plain-frame thumbnails.
  const filmTitle = String(o.topic ?? "").trim() || String(/** @type {any} */ (r).subject ?? "").trim() || focusSubject(u.scenes.map((/** @type {any} */ s) => s.narration).join(" "));
  if (!o.topic && filmTitle) await writeFile(join(o.out, "subject.json"), JSON.stringify({ subject: filmTitle, by: /** @type {any} */ (r).subjectBy ?? "names" }, null, 1));
  // J2: the topic lock travels with the run, so the renderer refuses an off-topic picture that reached the timeline by any other road (spares, held repeats, own media search).
  {
    const lock = topicLockFor(topicPack ?? topicLockSource, PACK_MECH, o.topic ?? (topicLockSource?.title ? String(topicLockSource.title) : undefined), u.scenes.map((/** @type {any} */ s) => String(s?.narration ?? s?.text ?? "")).join(" "));
    // The pack's place (engine/src/gazetteer.mjs, scripts/fill-map-points.mjs) rides with the lock, so the renderer can zoom a map onto it.
    const mp = withFacts(topicPack, facts.pack)?.mapPoint;
    const mapPoint = mp && Number.isFinite(Number(mp.lat)) && Number.isFinite(Number(mp.lon)) && (Number(mp.lat) !== 0 || Number(mp.lon) !== 0) ? { label: String(mp.label ?? ""), lat: Number(mp.lat), lon: Number(mp.lon) } : null;
    // Every place the narration names gets its own map point (engine/src/gazetteer.mjs, free, no key); a lookup never stops the film.
    /** @type {any[]} */
    let mapPoints = [], placesAsked = false;
    if (lock && o.media) {
      try {
        const said = (u.scenes ?? []).map((/** @type {any} */ s) => String(s?.narration ?? s?.text ?? "")).join(" ");
        // The same anchors as the renderer's lookup: without the topic's own spot a far namesake wins (Salem, Tamil Nadu).
        mapPoints = await mapPointsFor(placeCandidates(said, lock.place ?? []).slice(0, 24), { max: 10, topic: topicPlacesFor([o.topic], lock), anchor: mapPoint, region: lock.region, log: (l) => console.log("- " + l) });
        placesAsked = true;
        if (mapPoints.length) console.log(`- maps: ${mapPoints.length} named place(s) on the map (${mapPoints.map((p) => p.label).join(", ")}).`);
      } catch (e) { console.log(`- maps: the place lookup failed (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}); no named-place maps.`); }
    }
    // A place the voice names and the opened sources put on the map, when the lookup above missed it.
    for (const p of facts.pack?.places ?? []) {
      const short = String(p.name).split(",")[0];
      if (lock && mapPoints.length < 10 && p.role !== "site" && !mapPoints.some((x) => String(x.label).startsWith(short)) && u.scenes.some((/** @type {any} */ s) => String(s.narration ?? "").includes(short))) mapPoints.push({ label: short, lat: p.lat, lon: p.lon });
    }
    if (lock) await writeFile(join(o.out, "topic-lock.json"), JSON.stringify({ ...lock, ...(mapPoint ? { mapPoint } : {}), ...(mapPoints.length || placesAsked ? { mapPoints } : {}) }, null, 1));
  }
  // The topic's own bank (the report's figures, real photographs), whole: the renderer fills a shot that has no picture from it before any card is drawn.
  if (o.media && (o.topic || bankSubject)) {
    try {
      const idx = await (await fetch(bankIndexUrl())).json();
      const bt = o.topic ? topicForQuery(idx, String(o.topic)) : (idx?.topics ?? []).find((/** @type {any} */ t) => t.id === bankSubject?.id) ?? null;
      if (bt) {
        const man = await (await fetch(bankManifestUrl(bt.id))).json();
        const assets = (Array.isArray(man?.assets) ? man.assets : []).filter((/** @type {any} */ a) => assetOnTopic(a, bt.id) && a?.aiGenerated !== true && a?.kind !== "ai-illustration"); // an AI illustration never fills a gap as archive (owner-library.mjs)
        // Another structure of the story is offered only to a film that names it (engine/src/topic-banks.mjs placeElsewhere).
        const script = (u.scenes ?? []).map((/** @type {any} */ s) => String(s?.narration ?? s?.text ?? "")).join(" ");
        const list = bankFillList(assets, bt.id, script);
        await writeFile(join(o.out, "topic-bank.json"), JSON.stringify(list, null, 1));
        await writeFile(join(o.out, "topic-clips.json"), JSON.stringify(bankClipList(assets, bt.id), null, 1));
        // W13: the owner's AI illustrations, kept apart (tagged, never archive): the photo-poor strategy may use them as "Illustration" (engine/src/photo-poor.mjs).
        // The pool is the topic's own AI pictures, never another topic's; each is looked at once by the free eyes and kept only if it
        // shows an engineering-disaster scene (engine/src/ai-pool.mjs). No eyes (no Groq key): no AI picture is used.
        /** @type {any[]} */ const aiList = [];
        try {
          const cands = aiCandidates(bt.id, [{ topic: bt.id, manifest: man }]);
          // Our own eyes already looked at every picture of the owner's library once (engine/data/ai-pool-looks.json, made by
          // local/ai-pool-looks.mjs): no film waits for a free day to use them. A picture added since is looked at now.
          const known = await readFile(new URL("../engine/data/ai-pool-looks.json", import.meta.url), "utf8").then((t) => JSON.parse(t).looks, () => ({}));
          const key = process.env.GROQ_API_KEY;
          const eyesNow = ownVisionUrl() ? eyesPool(process.env, { log: (line) => console.log("- " + line) }).look : key ? groqLook({ apiKey: key }) : null;
          let looked = 0;
          if (cands.length && (eyesNow || cands.some((/** @type {any} */ c) => known[c.asset.id]))) {
            const urlOf = (/** @type {any} */ c) => String(bankMediaResult(c.asset, { topic: c.from }).mediaUrl ?? "");
            const idOf = new Map(cands.map((/** @type {any} */ c) => [urlOf(c), String(c.asset.id)]));
            const v = await vetPool(cands, knownLook(known, (u) => idOf.get(u) ?? "", eyesNow), { url: urlOf });
            looked = v.looked;
            for (const k of v.kept) { const e = bankFillList([k.asset], k.from)[0]; if (e) aiList.push({ ...e, aiGenerated: true, title: k.what || e.title }); }
            console.log(`topic bank: ${cands.length} AI illustrations of ${bt.id} itself; the eyes looked at ${v.looked} and kept ${aiList.length} (${v.failed} looks failed)`);
          }
          // No eyes to look (no key, or the free day is used up): the owner's own AI pictures made for THIS topic are kept as they are
          // (he made them for this film). Teton Dam (19 Dec) used none of its 347.
          if (!looked) {
            const own = cands.filter((/** @type {any} */ c) => c.from === bt.id).slice(0, 36);
            for (const c of own) { const e = bankFillList([c.asset], c.from)[0]; if (e) aiList.push({ ...e, aiGenerated: true }); }
            console.log(`topic bank: ${cands.length} AI illustrations of ${bt.id} itself; no eyes could look (${eyesNow ? "the free day is used up" : "no eyes in this job"}), so ${aiList.length} are used unseen`);
          }
        } catch (e) { console.log("- AI illustration pool skipped: " + (/** @type {any} */ (e)?.message ?? e)); }
        await writeFile(join(o.out, "topic-bank-ai.json"), JSON.stringify(aiList, null, 1));
        console.log(`topic bank: ${list.length} pictures of ${bt.id} kept for the renderer`);
      }
    } catch (e) { console.log("- topic bank list skipped: " + (/** @type {any} */ (e)?.message ?? e)); }
  }
  // General moving pictures for lines about a kind of work or place (engine/src/general-clips.mjs), never for the event.
  if (o.media) {
    try {
      const res = await fetch(bankManifestUrl(GENERAL_BANK));
      const man = res.ok ? await res.json() : null;
      if (Array.isArray(man?.assets)) await writeFile(join(o.out, "general-clips.json"), JSON.stringify(bankClipList(man.assets, GENERAL_BANK), null, 1));
    } catch (e) { console.log("- general footage list skipped: " + (/** @type {any} */ (e)?.message ?? e)); }
  }
  // The sources line is only a log line: it must never stop a film (r.media.shots can be a count, not a list).
  if (!resume?.pictures) { try { const ms = r.media?.shots; console.log(sourcesLine(archiveTally(), (Array.isArray(ms) ? ms : []).map((/** @type {any} */ x) => x?.pick))); } catch (e) { console.log("- sources line skipped: " + (e?.message ?? e)); } }
  // W11: the archive researcher's count (engine/src/archive-researcher.mjs): real event photos and entities with no picture.
  try { const ms = r.media?.shots; if (Array.isArray(ms)) { const ar = researchReport(ms, eventProfile({ topic: o.topic })); console.log("- " + reportLine(ar)); await writeFile(join(o.out, "archive-research.json"), JSON.stringify(ar, null, 1)); } } catch (e) { console.log("- archive research report skipped: " + (e?.message ?? e)); }
  if (!resume?.pictures) {
    await searchNet.writeTiming(join(o.out, "search-timing.json"));
    const sn = searchNet.summary();
    // F2: the pace and the slowest sources, so the next run's limits are set from a measured number, not a guess.
    const shotsPlanned = Array.isArray(r.media?.shots) ? r.media.shots.length : 0;
    console.log(picturesPaceLine({ shots: shotsPlanned, seconds: (Date.now() - picturesStarted) / 1000 }, slowestSources(sn)));
    console.log(`pictures step: ${Math.round((Date.now() - picturesStarted) / 1000)} s, ${sn.calls} search calls (${sn.cached} from the disk cache)`);
  }
  // The shot plan (shots.json): every shot typed, re-cut to the genre's rhythm, designed moments on the voice's own lines.
  // The Craft Ledger: the targets earlier films taught for this genre (never looser than the house), read by the
  // shot plan here and by the renderer's critic through craft-targets.json.
  // The quality loop's memory (engine/src/quality-loop.mjs): a dimension that stayed under the floor in the last films
  // tightens the craft targets that feed it, so this film starts where the last ones fell short.
  const { doctrine, pressed } = pressDoctrine(calibratedDoctrine(o.ledger ?? emptyLedger(), ledgerGenre(director.genre)), lessons(o.ledger));
  for (const x of pressed) console.log(`quality loop: ${x.dimension} stayed weak, ${x.metric} ${JSON.stringify(x.from)} -> ${JSON.stringify(x.to)}`);
  const rhythm = rhythmFrom(doctrine, GENRE_RHYTHM[/** @type {keyof typeof GENRE_RHYTHM} */ (director.genre)] ?? GENRE_RHYTHM.documentary);
  await writeFile(join(o.out, "craft-targets.json"), JSON.stringify({ ...doctrine, rhythm, filmId: o.filmId ?? basename(o.out), ...(o.ledgerFile ? { ledgerFile: o.ledgerFile } : {}) }, null, 1));
  const plan = resume?.shots
    ? { markdown: r.markdown, genre: resume.shots.genre ?? director.genre, world: resume.shots.world ?? director.world, hook: resume.shots.hook, shots: resume.shots.shots, findings: resume.shots.findings ?? [], edit: [] }
    : planShots({ markdown: r.markdown, scenes: u.scenes, beats: director.beats, world: director.world, genre: director.genre, topic: filmTitle, structure: u.structure, rhythm });
  // The research crew (engine/src/research-crew.mjs): exact queries already went into the picture plan; a number, place or
  // mechanism it found may turn ONE shot of a scene into a kit graphic. run/research-crew.json keeps what it found.
  if (r.crew && !resume?.shots) {
    // E1: every sentence tagged (people, places, dates, numbers, objects, mechanism, emotion) and its numbers checked
    // against the topic pack; stored here for the search, the graphics and the lower-thirds.
    const sentenceTags = tagSentences(u.scenes, r.crew.scenes.map((c) => ({ sc: c.sc, seeables: /** @type {any} */ (c).tags ?? c.seeables })), withFacts(topicPack, facts.pack));
    messages.push(msg("voice.sentenceTags", { tagged: sentenceTags.tagged, sentences: sentenceTags.sentences, pct: Math.round(sentenceTags.share * 100) }));
    // T5: the topic pack's own failure mechanism is drawn on the line that explains it (render/graphics/pack-mechanism.mjs).
    // E2: a scene the shot script owns keeps its searches, but the places, figures and mechanisms its voice names
    // still reach the graphics (applyCrewGraphics itself never touches a shot marked scripted).
    const forGraphics = r.crew.scenes.map((c) => (c.seeables.length ? c : { ...c, seeables: /** @type {any} */ (c).tags ?? [] }));
    const g = applyCrewGraphics(plan, withPackMechanism(forGraphics, u.scenes, topicPack?.mechPreset));
    // E2: the director's visual type for every shot (map, number, mechanism, timeline, quote), and what the plan met.
    const types = chooseVisualTypes(g.shots, sentenceTags.tags);
    await writeFile(join(o.out, "director-types.json"), JSON.stringify({ ...types, graphicsApplied: g.ids }, null, 1));
    plan.markdown = g.markdown; plan.shots = g.shots;
    await writeFile(join(o.out, "research-crew.json"), JSON.stringify({ sentenceTags, seeables: r.crew.scenes, shotsWithExactQueries: r.crewShots, graphics: g.ids, brainUsed: r.crew.brainUsed, dropped: r.crew.dropped }, null, 1));
    messages.push(msg("voice.researchCrew", { line: crewLine(r.crew, r.crewShots, g.graphics) }));
    // R4 (mission §3.2): the claim ledger. Every number, date and named thing the voice says, where it is said, and
    // what this run can back it with; a claim with no source is marked for review, never dropped and never rewritten.
    try {
      const ledger = claimLedger({ scenes: u.scenes, crew: forGraphics, pack: topicPack ?? null, check: facts.check, evidence: facts.evidence });
      await writeFile(join(o.out, "claim-ledger.json"), JSON.stringify(ledger, null, 1));
      await writeFile(join(o.out, "claim-ledger.md"), claimLedgerMarkdown(ledger) + "\n");
      messages.push(msg("voice.claimLedger", { claims: ledger.checked, supported: ledger.supported + ledger.sourced, review: ledger.needsReview, pct: ledger.share === null ? 0 : Math.round(ledger.share * 100) }));
    } catch (e) { messages.push(msg("voice.claimLedgerFailed", { reason: String(/** @type {any} */ (e)?.message ?? e).slice(0, 120) })); }
  }
  const lens = plan.shots.map((x) => x.seconds).sort((a, b) => a - b);
  const designed = plan.shots.filter((x) => DESIGNED_TYPES.includes(x.type));
  const planMessages = [
    msg("craft.read", { films: doctrine.films, genre: doctrine.genre, learned: Object.values(doctrine.targets).filter((t) => t.source === "learned").length, lo: rhythm.median[0], hi: rhythm.median[1], max: rhythm.max }),
    msg("voice.shotPlan", { shots: plan.shots.length, designed: designed.length, kinds: [...new Set(designed.map((x) => x.type))].join(", ") || "—", median: lens[Math.floor(lens.length / 2)] ?? 0, problems: plan.findings.length }),
    jitMessage(plan.shots, u.scenes),
    motifMessage(u.scenes),
    msg("voice.hook", { score: plan.hook.score, beats: plan.hook.beats, titleAt: plan.hook.titleAt === null ? null : Math.round(plan.hook.titleAt), designed: plan.hook.designed }),
  ];
  // The QA squad's pass (prompts/4 squad 8) over the finished plan: its findings join the same problems list.
  // A plan read from its saved file was already audited (its findings are empty, or the file would not be reused).
  const qa = resume?.shots ? { findings: [], called: 0, stopped: "" } : await auditVoiceFilm({ brain, shots: plan.shots, scenes: u.scenes, hook: plan.hook });
  if (!resume?.shots) planMessages.push(msg("voice.qa", { found: qa.findings.length, called: qa.called }));
  if (qa.stopped) planMessages.push(msg("voice.brainStopped", { reason: qa.stopped }));
  // The crew on this recording's words and plan (engine/src/voice-crew.mjs): freshness, geography, sources, clarity, the picture's
  // place in the story, title + chapters + description, the viewer panel. Shot findings reach the render (agents-plan.json),
  // where the critic blocks and the auto-fix loop re-picks them.
  // Who watches this niche and what they stay for (engine/data/audience-profile.json): script notes, the viewer panel, the kit.
  const audience = await readFile(new URL("../engine/data/audience-profile.json", import.meta.url), "utf8").then(JSON.parse, () => undefined);
  /** @type {any} */
  let crew = null;
  try {
    // BIG-10 Part 3: a licensed track the owner placed in the run's music folder before the plan is credited in the
    // description from here; a score made later at render joins it when the kit is rebuilt (render/kit-redo.mjs).
    // W13: the ceiling of tagged AI illustrations the photo-poor strategy may add (30 % of the shots) goes into the upload kit's disclosure.
    const aiMax = await readFile(join(o.out, "topic-bank-ai.json"), "utf8").then((t) => (JSON.parse(t).length ? Math.floor((plan.shots?.length ?? 0) * 0.3) : 0)).catch(() => 0);
    crew = await runVoiceCrew({ aiIllustrationsMax: aiMax, scenes: u.scenes, structure: u.structure, shots: plan.shots, topic: filmTitle, sources, brain, storyPlace, pictureMatch, pictures: r.pictures ? { plan: r.plan, graphics: r.pictures.graphics } : null, music: musicCreditsFromRun(join(o.out, "music")), market: await readFile(new URL("../engine/data/niche-market.json", import.meta.url), "utf8").then(JSON.parse, () => undefined), audience });
  } catch (e) {
    if (/** @type {any} */ (e)?.daily) throw e;
    planMessages.push(msg("voice.crewFailed", { reason: String(/** @type {any} */ (e)?.message ?? e).slice(0, 120) }));
  }
  // The holding rules (engine/src/holding.mjs, BIG-8 part 2): the pictures that keep a viewer, added inside the
  // time their own scene already has (the words never move). hold-rules.json is the record the curve and the
  // film page read; hold.json is the predicted curve and its verdict (BIG-8 part 3).
  /** @type {ReturnType<typeof applyHolding> | null} */
  let hold = null;
  /** @type {ReturnType<typeof holdingCurve> | null} */
  let curve = null;
  /** @type {ReturnType<typeof holdingVerdict> | null} */
  // E6: pictures() has no totalSeconds option; reading o.totalSeconds made the holding curve blind (0 points, every score 0)
  // and the Boss round and the gate judged nothing. The voice's own length is the end of its last scene.
  const totalSeconds = Number(o.totalSeconds) || Number(u.scenes.at(-1)?.end) || 0;
  let holdVerdict = null;
  // The voice's own questions with the line that answers each (engine/src/loop-answers.mjs): one request to the free brain, kept for a
  // resumed film. Our own small brain is not asked: it named wrong lines (31 Dec 2026). Without an answer the ledger stands as it is.
  /** @type {any[]} */
  let voiceLoops = identifyLoops(u.scenes);
  /** Set when the voice asks something the ledger cannot settle and no reader answered: the card then says "not measured". */
  let questionsRead = false;
  if (u.kind !== "quran") {
    const file = join(o.out, "loop-answers.json");
    const kept = await readJson(file);
    if (kept?.loops?.length === voiceLoops.length && kept.loops.every((/** @type {any} */ l, /** @type {number} */ i) => l.question === voiceLoops[i].question && l.openedAt === voiceLoops[i].openedAt)) { voiceLoops = kept.loops; questionsRead = true; }
    else {
      // With no outside brain (a self-test), the one request may still go to the free reader; our own small brain is never asked.
      const reader = brain && !brain.ownOnly?.() ? brain : process.env.ZUPONA_READER_KEY ? groqModel({ apiKey: process.env.ZUPONA_READER_KEY }) : null;
      if (reader) try {
        const r = await answerLoops(voiceLoops, u.scenes, async (system, user) => String((await reader.call({ stage: LOOP_STAGE, system: [{ text: system }], messages: [{ role: "user", content: [{ text: user }] }], maxTokens: 2000, effort: "low" })).text ?? ""));
        voiceLoops = r.loops;
        questionsRead = true;
        if (r.asked) { await writeFile(file, JSON.stringify(r, null, 1)); console.log(`- Questions the voice asks: ${r.found} of ${r.asked} more have their answering line`); }
      } catch (e) { console.log(`- The voice's questions keep the ledger's own answers: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}`); }
    }
  }
  if (!resume?.shots) {
    const craft = Object.fromEntries(Object.entries(doctrine.targets ?? {}).map(([k, v]) => [k, /** @type {any} */ (v)?.value ?? v]));
    const chapters = /** @type {{ at: number, title: string }[]} */ (crew?.packaging?.kit?.chapters ?? []).filter((c) => Number.isFinite(Number(c?.at)));
    hold = applyHolding({ shots: plan.shots, scenes: u.scenes, promise: crew?.packaging?.title ?? filmTitle ?? "", chapters, targets: craft, durationSeconds: totalSeconds, topic: filmTitle, planted: !process.env.ZUPONA_NO_PLANTED_QUESTIONS, voiceLoops });
    if (hold.changes.length) plan.shots = hold.shots;
    // W6: flag the opening visual for source-specific review; never swap another
    // disaster into the hook just because its caption contains a failure keyword.
    const hookEchoReview = echoDisasterPicture({ shots: plan.shots, words: u.scenes.flatMap((/** @type {any} */ s) => s.words ?? []) }).review;
    if (hookEchoReview) {
      console.log(`- hook visual review at ${hookEchoReview.at} s: ${hookEchoReview.reason}`);
      if (crew) crew.shotFindings = [...(crew.shotFindings ?? []), { code: "retention.hook-source", severity: "warn", note: `${hookEchoReview.at}s: ${hookEchoReview.reason}` }];
    }
    curve = holdingCurve({ shots: plan.shots, durationSeconds: totalSeconds });
    holdVerdict = holdingVerdict(curve);
    await writeFile(join(o.out, "hold-rules.json"), JSON.stringify({ targets: hold.targets, changes: hold.changes, skipped: hold.skipped, unpaid: hold.unpaid, rules: hold.rules, mechanism: hold.mechanism, teaser: hold.teaser, hookEchoReview }, null, 1));
    await writeFile(join(o.out, "hold-rules.md"), holdMarkdown(hold) + "\n");
    if (hold.changes.length || hold.skipped.length) planMessages.push(msg("hold.rules", { changes: hold.changes.length, skipped: hold.skipped.length, rules: hold.rules.join(", ") || "—", unpaid: hold.unpaid.length }));
  }
  // The Boss's round (engine/src/voice-boss.mjs, bossism LIMITS: one round): the panel, QA, storyPlace and script agents'
  // findings are APPLIED to the named scenes once, before the edit and the render; the panel runs again and both scores
  // are recorded (boss-review.json / .md). A plan read from its saved file was already reviewed.
  // BIG-8 part 3: the predicted curve's worst windows are findings of this same round (one curve, one decision),
  // and the curve is measured again on the re-planned shots so the gate sees the film that will really render.
  if (crew && !resume?.shots) {
    try {
      const boss = await bossReviewRound({ shots: plan.shots, scenes: u.scenes, markdown: plan.markdown, panel: crew.panel, qa, place: crew.shotFindings, script: crew.agents.filter((/** @type {any} */ a) => a.findings?.length), genre: director.genre, rhythm, hook: plan.hook, brain, rePanel: (/** @type {any[]} */ shots) => voicePanel({ brain, scenes: u.scenes, shots, topic: o.topic, audience }), store: dirStore(o.out), log: (line) => console.log("- " + line), hold: curve, holdAfter: (/** @type {any[]} */ shots) => holdingCurve({ shots, durationSeconds: totalSeconds }) });
      if (boss.changes.length) {
        plan.shots = boss.shots; plan.markdown = boss.markdown; plan.hook = boss.hook;
        crew.panel = boss.panel ?? crew.panel;
        crew.shotFindings = storyPlace(plan.shots, u.scenes, { topic: o.topic })?.findings ?? crew.shotFindings;
        const pa = crew.agents.find((/** @type {any} */ a) => a.role === "audience-panel-review");
        if (pa && crew.panel?.ran) { pa.pass = (crew.panel.stayScore ?? 10) >= 6; pa.found = crew.panel.leaves?.length ?? 0; pa.note = `stay score ${crew.panel.stayScore}/10 after the Boss's round (was ${boss.before}): ${crew.panel.why}`; }
      }
      const { line: _l, shots: _s, markdown: _m, panel: _p, hook: _h, ...record } = boss;
      await writeFile(join(o.out, "boss-review.json"), JSON.stringify(record, null, 1));
      await writeFile(join(o.out, "boss-review.md"), bossReviewMarkdown(boss));
      planMessages.push(msg("voice.bossReview", { findings: boss.findings.length, shots: boss.changes.length, before: boss.before ?? "n/a", after: boss.after ?? "n/a" }));
      // The curve on the shots the round left: this is the film the gate will judge.
      if (boss.changes.length) {
        if (hold) hold.shots = plan.shots;
        curve = holdingCurve({ shots: plan.shots, durationSeconds: totalSeconds });
        holdVerdict = holdingVerdict(curve);
      }
    } catch (e) {
      if (/** @type {any} */ (e)?.daily) throw e;
      console.log(`- boss review could not run (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}); the film goes on.`);
    }
  }
  if (!resume?.shots) await writeFile(join(o.out, "shots.json"), JSON.stringify({ genre: director.genre, world: director.world, hook: plan.hook, shots: plan.shots, findings: plan.findings }, null, 1));
  // BIG-8 part 3: the predicted holding curve every 5 s, its verdict, and the gate's own reason in both
  // languages. The release gate reads this file; after upload the real retention replaces the prediction.
  if (curve && holdVerdict) {
    await writeFile(join(o.out, "hold.json"), JSON.stringify({ at: new Date().toISOString(), windowSeconds: curve.windowSeconds, durationSeconds: totalSeconds, first30: curve.first30, midpoint: curve.midpoint, end: curve.end, min: curve.min, minimum: curve.minimum, target: holdVerdict.target, ok: holdVerdict.ok, below: holdVerdict.below, points: curve.points, standards: "house (YouTube retention is private; real retention replaces it after upload)" }, null, 1));
    planMessages.push(msg("hold.curve", { first30: curve.first30, first30Target: holdVerdict.target.first30, midpoint: curve.midpoint, midpointTarget: holdVerdict.target.midpoint, ok: holdVerdict.ok }));
  }
  // The loop ledger (engine/src/open-loops.mjs): every question or stake the voice opens and where it is paid; the shot
  // plan already put the open ones on screen as question cards. open-loops.md is the human record of it.
  {
    const loops = filmLoops(u.scenes, { duration: totalSeconds, planted: !process.env.ZUPONA_NO_PLANTED_QUESTIONS, voice: voiceLoops });
    await writeFile(join(o.out, "open-loops.json"), JSON.stringify({ ...checkLoops(loops), questionsUnread: !questionsRead && voiceLoops.some((/** @type {any} */ l) => !l.paid && /\?["'\u201d\u2019)]*\s*$/.test(String(l.question))), loops }, null, 1));
    await writeFile(join(o.out, "open-loops.md"), formatLedger(loops) + "\n");
    // The sync auditor (BIG-5 part 3, engine/src/sync-audit.mjs): every cut, number card and sound cue measured
    // against the word it belongs to, with the owner's recording as the clock. Its findings reach the Boss round
    // and the critic through agents-plan.json: a release where more than 5 % are late is blocked and retimed.
    const words = u.scenes.flatMap((/** @type {any} */ s) => s.words ?? []);
    // E4: a cut in a pause between words, or a number card before the number is said, is moved onto its word first
    // (engine/src/sync-snap.mjs); the audit then measures the film as it will be cut.
    const snapped = snapShots(plan.shots, words);
    if (snapped.moved) plan.shots = snapped.shots;
    // W10 (engine/src/visual-sync.mjs): the picture on screen at each spoken thing must show it; cuts move so it lands within 0.5 s.
    const vRetimed = retimeToWords(plan.shots, { words });
    if (vRetimed.moved) plan.shots = vRetimed.shots;
    // W10h: the renderer reads plan.markdown (s5-C1.md), not plan.shots: write the snapped and retimed starts into its SHOTS ranges.
    if (snapped.moved || vRetimed.moved) { const wb = writeShotTimes(plan.markdown, plan.shots); plan.markdown = wb.markdown; planMessages.push(msg("voice.syncWritten", { n: wb.rewritten })); }
    const vSync = visualSync({ words, shots: plan.shots });
    await writeFile(join(o.out, "film.sync.json"), JSON.stringify({ ...vSync, moved: vRetimed.moved, before: vRetimed.before, items: vSync.items.slice(0, 400) }, null, 1));
    planMessages.push(msg("voice.visualSync", { share: vSync.accuracy === null ? "n/a" : Math.round(vSync.accuracy * 1000) / 10, total: vSync.total, limit: vSync.withinSeconds, lag: vSync.meanLag ?? "n/a", moved: vRetimed.moved, missing: vSync.searchRequests.length }));
    const sync = syncAudit({ words, shots: plan.shots });
    await writeFile(join(o.out, "sync-snap.json"), JSON.stringify({ moved: snapped.moved, numbersMoved: snapped.numbersMoved }, null, 1));
    await writeFile(join(o.out, "sync-audit.json"), JSON.stringify(sync, null, 1));
    planMessages.push(msg("voice.sync", { checked: sync.checked, share: sync.share === null ? "n/a" : Math.round((sync.share ?? 0) * 1000) / 10, late: sync.checked - sync.within, limit: sync.withinSeconds }));
    // The attention curve (BIG-5 part 4, engine/src/retention-proxy.mjs): 5-second windows scored on the picture,
    // the figures, movement, sound and the open questions; the weak ones go to the Boss round as findings.
    const firstNumber = plan.shots.find((/** @type {any} */ x) => /\d/.test(String(x.subject ?? x.text ?? "")));
    const disaster = plan.shots.find((/** @type {any} */ x) => /collaps|disaster|explo|fire|flood|sink|snapp|gave way|fail|crash|broke/i.test(String(x.subject ?? "")));
    const attention = attentionCurve({
      video: plan.shots,
      loops,
      disasterAt: disaster ? Number(disaster.start) : null,
      firstNumberAt: firstNumber ? Number(firstNumber.start) : null,
      durationSeconds: plan.shots.reduce((m, /** @type {any} */ x) => Math.max(m, Number(x.end) || 0), 0),
    });
    await writeFile(join(o.out, "attention.json"), JSON.stringify({ score: attention.score, changedShare: attention.changedShare, first30: attention.first30, gaps: attention.gaps, curve: attention.curve, weak: attention.weak, findings: attention.findings }, null, 1));
    if (crew) {
      const syncReport = syncFindings(sync);
      const attentionReport = { role: "audience-retention", file: "engine/src/retention-proxy.mjs", ran: true, ranBy: "code", pass: attention.pass !== false, found: attention.findings.length, note: `attention ${attention.score}/100 over ${attention.windows.length} five-second windows; ${attention.changedShare * 100} % carry a change; ${attention.gaps.length} stretch over ${ATTENTION.maxGapSeconds} s`, findings: attention.findings };
      crew.agents.push(syncReport);
      const vsReport = visualSyncFindings(vSync);
      crew.agents.push(vsReport);
      crew.shotFindings = [...(crew.shotFindings ?? []), ...vsReport.findings];
      crew.agents.push(attentionReport);
      crew.shotFindings = [...(crew.shotFindings ?? []), ...syncReport.findings, ...attention.findings];
      planMessages.push(msg("voice.attention", { score: attention.score, weak: attention.weak.length, changes: Math.round(attention.changedShare * 100) }));
    }
    // The attention rules (BIG-5 part 4, engine/src/attention.mjs): craft-ledger checks on the shot plan —
    // first-30s picture change every 2-3s, disaster by 10s, concrete number by 20s, no 15s gap, re-hook every 2-3 min.
    // attention-rules.json is the machine record; failures feed the Boss round as findings.
    const _aw = attentionWindows({
      duration: plan.shots.reduce((m, /** @type {any} */ x) => Math.max(m, Number(x.end) || 0), 0),
      shots: plan.shots,
      words: u.scenes.flatMap((/** @type {any} */ s) => s.words ?? []),
      sfx: [],
      openLoops: loops.map((/** @type {any} */ l) => ({ time: Number(l?.openedAt ?? l?.time ?? l?.at ?? 0) })),
    });
    const _ar = attentionRules({
      duration: plan.shots.reduce((m, /** @type {any} */ x) => Math.max(m, Number(x.end) || 0), 0),
      shots: plan.shots,
      words: u.scenes.flatMap((/** @type {any} */ s) => s.words ?? []),
      sfx: [],
      openLoops: loops.map((/** @type {any} */ l) => ({ time: Number(l?.openedAt ?? l?.time ?? l?.at ?? 0) })),
    });
    await writeFile(join(o.out, "attention-rules.json"), JSON.stringify({ windows: _aw.windows, totalScore: _aw.totalScore, avgScore: _aw.avgScore, rules: _ar, failures: _ar.failures }, null, 1));
    if (crew && _ar.failures.length) {
      crew.shotFindings = [...(crew.shotFindings ?? []), ..._ar.failures.map((f) => ({ code: "attention.rule", severity: "warn", note: f }))];
    }
    // W16: the plan against the ONE recipe (engine/src/film-recipe.mjs; the judge reads the same numbers). Advisory rows,
    // written for the report and sent to the Boss round; they never lower or replace a gate.
    {
      const _dur = plan.shots.reduce((m, /** @type {any} */ x) => Math.max(m, Number(x.end) || 0), 0);
      const _rec = filmRecipe();
      const _dev = recipeDeviations(recipeMeasures({ shots: plan.shots, narration: u.scenes.flatMap((/** @type {any} */ s) => s.words ?? []), durationSeconds: _dur, reveals: (u.structure?.reveals ?? []).map(Number).filter(Number.isFinite), openLoops: loops.map((/** @type {any} */ l) => Number(l?.openedAt ?? l?.time ?? l?.at ?? 0)) }), _rec);
      await writeFile(join(o.out, "recipe-deviations.json"), JSON.stringify({ recipe: recipeRows(_rec), ..._dev }, null, 1));
      planMessages.push(msg("voice.recipe", { known: _dev.known, off: _dev.off, films: _rec.films, hookFilms: _rec.hookFilms }));
      if (crew) crew.shotFindings = [...(crew.shotFindings ?? []), ..._dev.rows.filter((r) => r.route).map((r) => ({ code: "recipe.deviation", severity: "warn", note: `${r.id} is ${r.value} ${r.unit}, the winners' recipe wants ${r.lo ?? "up"}${r.hi !== null ? ` to ${r.hi}` : "+"} (${r.source})` }))];
    }
  }
  // The run folder the renderer reads (render/render-film.mjs --run <out> --one-track <recording> --words words.json).
  await writeFile(join(o.out, "s3-chapters.json"), JSON.stringify([{ id: "C1", title: o.topic ?? "" }]));
  // A quiet score under a narration (never under a recitation): s4.md is the cue plan the free score composes.
  // The music turns where the story turns: each section of the narration (a long pause, or a new part) starts a cue.
  const score = voiceScore(u.scenes, { kind: "narration", turns: (u.structure?.sections ?? []).map((x) => x.start) });
  if (score) await writeFile(join(o.out, "s4.md"), score.s4);
  const s5 = score ? withMusic(plan.markdown, score.cueOf) : plan.markdown;
  await writeFile(join(o.out, "s5-C1.md"), s5 + "\n");
  // The Edit Director stage on the voiceover chapter (edit-C1.json, the file the renderer reads).
  const cut = resume?.edit
    ? { edit: resume.edit, stats: null, answered: 0, calls: 0, stopped: "", fromBrain: 0 }
    : await directEdit({ markdown: s5, chapter: "C1", genre: director.genre, brain, code: plan.edit });
  if (!resume?.edit) await writeFile(join(o.out, "edit-C1.json"), JSON.stringify(cut.edit, null, 1));
  if (!resume?.edit && cut.stats) planMessages.push(msg("voice.edit", { answered: cut.answered, calls: cut.calls, transitions: cut.stats.transitions, punchIns: cut.stats.punchIns, hits: cut.stats.hits, dropped: cut.stats.dropped }));
  if (cut.stopped) planMessages.push(msg("voice.brainStopped", { reason: cut.stopped }));
  // W6 retention planner (engine/src/retention-planner.mjs): a push-in and a sound hit at the word time of every question,
  // number and reveal, and a punch-in in every stretch with no change (never a new cut). film.retention.json is the
  // per-minute score and the gate the release reads.
  {
    const rWords = u.scenes.flatMap((/** @type {any} */ s) => s.words ?? []);
    const rDuration = plan.shots.reduce((m, /** @type {any} */ x) => Math.max(m, Number(x.end) || 0), 0);
    const rLoops = filmLoops(u.scenes, { duration: rDuration, planted: !process.env.ZUPONA_NO_PLANTED_QUESTIONS, voice: voiceLoops });
    const rBefore = minuteRetentionReport({ shots: plan.shots, words: rWords, edit: cut.edit, duration: rDuration, loops: rLoops });
    const rPlan = planRetentionBeats({ shots: plan.shots, words: rWords, edit: cut.edit, duration: rDuration, loops: rLoops });
    if (!resume?.edit) { cut.edit = rPlan.edit; await writeFile(join(o.out, "edit-C1.json"), JSON.stringify(cut.edit, null, 1)); }
    const rAfter = minuteRetentionReport({ shots: plan.shots, words: rWords, edit: cut.edit, duration: rDuration, loops: rLoops });
    // W16 long-form (docs/research/RETENTION_LONGFORM.md): re-hook rhythm, a how-it-failed picture per chapter, teaser, takeaway,
    // end-screen space. Only a hole over twice the re-hook limit stops the film; the rest is advice for the Boss round.
    const rLong = longformReport({ shots: plan.shots, scenes: u.scenes, chapters: /** @type {any[]} */ (crew?.packaging?.kit?.chapters ?? []), duration: rDuration });
    rAfter.misses = [...rAfter.misses, ...rLong.misses];
    rAfter.ok = rAfter.ok && rLong.ok;
    if (crew) crew.shotFindings = [...(crew.shotFindings ?? []), ...rLong.advice.map((note) => ({ code: "retention.longform", severity: "warn", note }))];
    await writeFile(join(o.out, "film.retention.json"), JSON.stringify({ at: new Date().toISOString(), before: { score: rBefore.score, longestStaticGapSeconds: rBefore.longestStaticGapSeconds, changesPerMinute: rBefore.changesPerMinute, first30: rBefore.first30.strength }, added: { beats: rPlan.beats.length, filled: rPlan.filled.length }, ...rAfter, longform: rLong }, null, 1));
    planMessages.push(msg("voice.retention", { score: rAfter.score, gap: rAfter.longestStaticGapSeconds, first30: rAfter.first30.strength, ok: rAfter.ok, misses: rAfter.misses.map((/** @type {any} */ m) => m.detail).join("; ") }));
  }
  if (crew) {
    await writeFile(join(o.out, "agents.json"), JSON.stringify({ agents: crew.agents, unverifiedPlaces: crew.unverifiedPlaces, panel: crew.panel }, null, 1));
    await writeFile(join(o.out, "agents.md"), crewMarkdown(crew));
    await writeFile(join(o.out, "agents-plan.json"), JSON.stringify({ shotFindings: crew.shotFindings }, null, 1));
    await writeFile(join(o.out, "packaging.json"), JSON.stringify(crew.packaging, null, 1));
    // The full upload kit (squad 10, engine/src/upload-kit.mjs): what goes in the upload, and the advice.
    // upload-kit.md carries the safety findings' timecodes under it, so the owner reads one page.
    if (crew.packaging.kit) {
      await writeFile(join(o.out, "upload-kit.json"), JSON.stringify({ title: crew.packaging.kit.title, titles: crew.packaging.kit.titles, contract: crew.packaging.kit.contract, description: crew.packaging.kit.description, chapters: crew.packaging.kit.chapters, shortlist: crew.packaging.kit.shortlist, endScreen: crew.packaging.kit.endScreen, pairChecks: crew.packaging.kit.pairChecks, tags: crew.packaging.kit.tags, hashtags: crew.packaging.kit.hashtags, pinnedComment: crew.packaging.kit.pinnedComment, audienceTips: crew.packaging.kit.audienceTips ?? [], midFilmRehook: crew.packaging.kit.midFilmRehook, thumbnails: crew.packaging.kit.thumbnails, pairs: crew.packaging.kit.pairs ?? [], advice: crew.packaging.kit.advice, checks: crew.packaging.kit.checks, safety: crew.packaging.safety.findings, privacy: crew.privacy ?? null }, null, 1));
      await writeFile(join(o.out, "upload-kit.md"), kitMarkdown(crew.packaging.kit) + "\n" + crew.packaging.safety.markdown + "\n" + (crew.privacy ? `\n## Privacy and likeness\n- ${crew.privacy.advice}\n` : ""));
      planMessages.push(msg("voice.uploadKit", { titles: crew.packaging.kit.titles.length, chapters: crew.packaging.kit.chapters.length, thumbnails: crew.packaging.kit.thumbnails.length, safety: crew.packaging.safety.findings.length }));
    }
    // The .srt from the real word timings, for the upload (captions burned in stay optional).
    if (crew.packaging.subtitles?.srt) {
      await writeFile(join(o.out, "film.srt"), crew.packaging.subtitles.srt);
      planMessages.push(msg("voice.subtitles", { cues: crew.packaging.subtitles.cues.length, names: crew.packaging.subtitles.namesFixed.length, problems: crew.packaging.subtitles.checks.filter((/** @type {any} */ c) => !c.ok).length }));
    }
    if (crew.craft) await writeFile(join(o.out, "picture-craft.json"), JSON.stringify({ mix: crew.craft.mix, openings: crew.craft.openings, coverage: crew.craft.coverage, repeatRule: crew.craft.repeatRule, findings: crew.craft.findings }, null, 1));
    planMessages.push(msg("voice.crew", { ran: crew.agents.filter((/** @type {any} */ a) => a.ran).length, found: crew.agents.reduce((/** @type {number} */ n, /** @type {any} */ a) => n + (a.found ?? 0), 0), title: crew.packaging.title, chapters: crew.packaging.chapters.length }));
  }
  if (r.chapterMedia && !resume?.pictures) await writeFile(join(o.out, "media-C1.json"), JSON.stringify(r.chapterMedia, null, 1));
  // F1: the 60 s floor is reported at the picture plan of every voice film, so the run's own log says how many pictures
  // the timeline builder will have to replace (engine/src/footage-variety.mjs enforceVariety does it, never the same frames).
  if (!resume?.pictures && Array.isArray(r.chapterMedia?.shots)) {
    const planned = r.chapterMedia.shots.map((/** @type {any} */ s, /** @type {number} */ i) => ({ start: Number.isFinite(Number(s.start)) ? Number(s.start) : i * 4, url: s.pick?.mediaUrl ?? null }));
    const again = repeatsWithin(planned, REPEAT_RULE.floorSeconds);
    if (again) console.log(`- picture plan: ${again} picture(s) come back inside ${REPEAT_RULE.floorSeconds} s; the timeline builder replaces them with the next-best picture, or another framing of the same clip.`);
    await writeFile(join(o.out, "picture-repeats.json"), JSON.stringify({ seconds: REPEAT_RULE.floorSeconds, repeats: again, shots: planned.length }, null, 1));
  }
  // The plan record, never pictures.json: that file belongs to the owner's links, and a plan written there made the
  // renderer read "kind", "plan", "findings", "media" and "changedByBrain" as five shot ids whose links failed.
  await writeFile(join(o.out, "pictures-plan.json"), JSON.stringify({ kind: "narration", plan: r.plan, findings: r.findings, media: r.media, changedByBrain: r.changedByBrain, shotScript: r.shotScript ?? null, pictures: r.pictures ?? null, refusals: r.refusals ?? null }, null, 1));
  return { resumed: kept, ok: r.findings.length === 0 && director.findings.length === 0 && blockingPlanFindings(plan.findings).length === 0, messages: [...messages, ...(director.messages ?? []), ...r.messages, ...planMessages, ...designGapNote(plan.findings)], problems: [...(director.findings ?? []).map((f) => `${f.beat}: ${f.code} (${f.detail})`), ...r.findings.map((f) => f.detail), ...qa.findings.map((f) => `${f.shot}: ${f.code} (${f.detail})`), ...blockingPlanFindings(plan.findings).map((f) => `${f.shot}: ${f.code} (${f.detail})`)], gaps: [] };
}

/**
 * Master the voice with the real engine, as planVoice decides (profile,
 * space, and the refusals: a recitation is never synthetic, a narration gets
 * no hall). The film then uses mastered.wav; the original stays untouched.
 * @param {{ audio: string, out: string, kind: "quran" | "narration", space?: string, ayahEnds?: number[], lang?: "en" | "bn", log?: (line: string) => void }} o
 */
export async function master(o) {
  const quran = o.kind === "quran";
  const plan = planVoice({ source: "own-recording", contentType: quran ? "quran_recitation" : "documentary", versionId: quran ? "ar" : "en-US", space: o.space ?? (quran ? "mosque-hall" : "dry") });
  if (plan.blocked || !plan.mastering) return { ok: false, blocked: plan.blocked, plan, file: null, seconds: 0 };
  // The plan's own loudness step sets the target (a narration that will sit over a music bed is mastered 1 LU lower).
  const loud = plan.chain.find((c) => c.step === "loudness");
  const r = await masterFile({ audio: o.audio, out: join(o.out, "master"), profile: plan.mastering.profile, presets: [plan.mastering.preset], ayahEnds: o.ayahEnds, targetLufs: typeof loud?.targetLufs === "number" ? loud.targetLufs : undefined, lang: o.lang, log: o.log });
  const done = r.results[0];
  // The repair judgement (engine/src/voice-repair.mjs): the chain above already cleaned the voice, so this
  // reads the master's own before/after and keeps the recording when the cleaning measured worse.
  /** @type {ReturnType<typeof repairDecision> | null} */
  let repair = null;
  try {
    const report = JSON.parse(await readFile(done.report, "utf8"));
    repair = repairDecision(report.before, report.after);
    await writeFile(join(o.out, "voice-repair.json"), JSON.stringify(repairReport(repair), null, 1));
    o.log?.("- " + msg("voice.repair", { kept: repair.keep, why: repair.why })[o.lang ?? "en"]);
  } catch (e) {
    o.log?.(`- the repair could not be judged (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}); the mastered voice is used.`);
  }
  if (repair && repair.keep === "original") return { ok: true, blocked: null, plan, file: o.audio, seconds: done.seconds, report: done.report, repair };
  return { ok: r.ok, blocked: null, plan, file: done.wav, seconds: done.seconds, report: done.report, repair };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  // A topic that is only the recording's file name (a voice tool's export, stored before the Worker checked it) is no
  // topic: the subject then comes from the words, never from "ElevenLabs" and a timestamp.
  if (typeof args.topic === "string" && machineFileName(args.topic)) { console.log(`- The topic "${args.topic.slice(0, 80)}" is the recording's file name, not a title; the subject is found in the words instead.`); delete args.topic; }
  // The same rule as the studio upload (worker/voice-api.mjs): a slug typed as the topic is the event's name, not "07-champlain-towers-surfside".
  if (typeof args.topic === "string") args.topic = cleanTopic(args.topic);
  // A file name with no words of its own ("zupona-full (2).mp3") names nothing: the subject comes from the words, as above.
  if (args.topic === "") delete args.topic;
  const audio = typeof args.audio === "string" ? args.audio : null;
  // A transcript alone (--transcript, no --audio): the test bench. The words and
  // their own times are the whole evidence, so no voice check runs and no film is
  // planned; it is how a recitation's location is tried without a recording
  // (node local/voice-film.mjs --kind quran --transcript quran-words.json).
  const transcriptOnly = !audio && typeof args.transcript === "string";
  if (!audio && !transcriptOnly) {
    console.error("Usage: node local/voice-film.mjs --audio <file> [--kind narration|quran|auto] [--out <dir>] [--master [clean|mosque-hall|grand-hall|dry|warm-room]]");
    process.exit(2);
  }
  const out = resolve(typeof args.out === "string" ? args.out : join("voice-runs", basename(audio ?? String(args.transcript)).replace(/\.[^.]+$/, "")));
  const lang = args.lang === "bn" ? "bn" : "en";
  // A step may hand back a plain line (a string) beside its {en, bn} messages: print it as it is, never "undefined".
  const lineOf = (/** @type {any} */ m, /** @type {"en" | "bn"} */ l) => (typeof m === "string" ? m : String(m?.[l] ?? m?.en ?? ""));
  const slice = parseSlice(args.slice);
  // A script's fact table is its evidence: --facts, or <script>.facts.md beside the script.
  const beside = typeof args.script === "string" ? args.script.replace(/\.txt$/, ".facts.md") : "";
  const factsTable = typeof args.facts === "string" ? args.facts : beside !== args.script && existsSync(beside) ? beside : undefined;
  // Its planned drawings, the same way (render/visual-plan.mjs): copied into the run folder for the renderer.
  const visuals = typeof args.script === "string" ? args.script.replace(/(-read)?\.txt$/, ".visuals.json") : "";
  if (visuals !== args.script && existsSync(visuals)) {
    await mkdir(out, { recursive: true });
    let text = await readFile(visuals, "utf8");
    // Drawings named per sentence are checked against the facts where the film is drawn: the table travels with the plan.
    try { const plan = JSON.parse(text); if (plan?.drawings?.length && factsTable) text = JSON.stringify({ ...plan, factsText: await readFile(factsTable, "utf8") }); } catch { /* a broken file stays as it is: the renderer reports it */ }
    await writeFile(join(out, "visual-plan.json"), text);
  }
  if (slice && args.script) { console.error("--slice cannot be used with --script (the script is the whole film's words)."); process.exit(2); }
  if (slice && transcriptOnly) { console.error("--slice needs --audio (there is no recording to cut)."); process.exit(2); }
  if (slice && !(await hasFfmpeg())) { console.error(msg("voice.noFfmpeg")[lang]); process.exit(1); }
  // The test bench: from here on, the recording is the slice.
  const source = !audio ? "" : slice ? await cutSlice({ audio: resolve(audio), out, slice }) : resolve(audio);
  if (slice) console.log(`Slice ${args.slice}: ${slice.end - slice.start} s of ${basename(String(args.audio))} -> ${source}`);
  /** @type {{ ok: boolean, report: any, analysisWav?: string, sttWav?: string, messages: any[] }} */
  let step1;
  if (transcriptOnly) {
    await mkdir(out, { recursive: true });
    const t = normalizeTranscript(await readFile(resolve(String(args.transcript)), "utf8"), { name: String(args.transcript) });
    const ends = (t.words ?? []).map((w) => Number(w.end) || 0);
    step1 = { ok: true, report: { durationSeconds: Math.round((Math.max(0, ...ends) + 0.5) * 10) / 10, messages: [] }, messages: [msg("voice.transcriptOnly")] };
  } else {
    step1 = await intake({ audio: source, out });
  }
  for (const m of step1.messages) console.log("- " + lineOf(m, lang));
  if (!step1.ok || !step1.report) process.exit(1);
  // The run folder's fingerprint and what an earlier run already finished. A re-run of the same recording and
  // brief continues from there (a 40-minute film's speech-to-text alone takes hours); another brief starts fresh.
  const fingerprint = {
    audio: source ? basename(source) : null,
    bytes: source ? (await stat(source)).size : 0,
    topic: typeof args.topic === "string" ? args.topic : null,
    kind: args.kind,
    slice: slice ? `${slice.start}-${slice.end}` : null,
    media: args.media === true,
    tighten: args.tighten === "off" ? "off" : "on",
    transcript: typeof args.transcript === "string" ? basename(args.transcript) : null,
    script: typeof args.script === "string" ? basename(args.script) : null,
    stt: typeof args.stt === "string" ? args.stt : null,
    model: typeof args.model === "string" ? args.model : null,
  };
  const priorRun = await readJson(join(out, "run.json"));
  const codeVersion = await planVersion().catch(() => "unknown");
  await writeFile(join(out, "run.json"), JSON.stringify({ version: 1, signature: runSignature(fingerprint), about: fingerprint, planVersion: codeVersion }, null, 1));
  const resume = await resumeState(out, fingerprint, { prior: priorRun, planVersion: codeVersion });
  if (resume.planCodeChanged) console.log(`- re-planned: code changed since the saved plan (${priorRun?.planVersion ?? "none recorded"} -> ${codeVersion}); the words and the understanding are kept, the beats, pictures, shots and edit are made again.`);
  // Long silences out, so the film never holds on dead air (--tighten off keeps the recording as it is).
  let voicePath = source;
  /** @type {((t: number) => number) | undefined} */
  let remap;
  if (args.tighten !== "off" && step1.analysisWav && step1.sttWav) {
    const t = await tightenRecording({ out, analysisWav: step1.analysisWav, sttWav: step1.sttWav, kind: args.kind === "narration" ? "narration" : "quran" });
    if (t) {
      console.log("- " + t.message[lang]);
      await writeFile(join(out, "voice-report-original.json"), JSON.stringify(step1.report, null, 2));
      voicePath = t.file;
      remap = t.plan.map;
      step1 = await intake({ audio: voicePath, out });
      if (!step1.ok || !step1.report) process.exit(1);
    }
  }
  /** @param {string | boolean | undefined} x */
  const str = (x) => (typeof x === "string" ? resolve(x) : undefined);
  /** @type {string | null} */
  let mastered = null;
  const given = { surah: args.surah, ayat: args.ayat, passage: args.passage };
  const hasGiven = typeof args.surah === "string" || typeof args.passage === "string";
  if (args.transcript || args.stt || hasGiven) {
    /** @type {any} */
    // A saved word list is the plain transcript of THIS recording or it is not reused: one that still carries an earlier run's
    // cold-open teaser is put back (exact, from its marker), one that runs past the recording is asked again.
    let savedWords = resume.words ?? null;
    let reuseUnderstanding = Boolean(resume.understanding);
    if (savedWords?.teaser) {
      const plain = withoutTeaser(savedWords.words, savedWords.teaser);
      const { teaser: _marker, ...rest } = savedWords;
      savedWords = plain ? { ...rest, words: plain } : null;
      reuseUnderstanding = false;
    }
    if (savedWords && !wordsFitRecording(savedWords.words, step1.report.durationSeconds)) {
      console.log(`- ${msg("voice.wordsStale", { words: Math.round(Math.max(...savedWords.words.map((/** @type {any} */ w) => Number(w.end) || 0))), recording: Math.round(step1.report.durationSeconds) })[lang]}`);
      savedWords = null;
      reuseUnderstanding = false;
    }
    let step2 = savedWords ?? { words: [], language: null };
    if (savedWords) console.log(`- ${msg("voice.resumed", { stages: "words" })[lang]}`);
    else if (args.transcript || args.stt) {
      step2 = await words({ out, totalSeconds: step1.report.durationSeconds, sttWav: step1.sttWav, transcript: str(args.transcript), remap, slice, stt: typeof args.stt === "string" ? args.stt : undefined, model: typeof args.model === "string" ? args.model : undefined, language: typeof args.language === "string" ? args.language : hasGiven || args.kind === "quran" ? "ar" : undefined, script: str(args.script) });
      for (const m of step2.messages) console.log("- " + lineOf(m, lang));
      if (!step2.check.ok) process.exit(1);
    }
    // Names misheard by speech-to-text take the topic's spelling, so cards and subtitles agree ("Ramish" -> "Ramesh").
    if (typeof args.topic === "string" && step2.words?.length) {
      const fixed = respellNames(step2.words, args.topic);
      if (fixed) console.log(`- names respelled from the topic: ${fixed}`);
      // Slips and proper names use the topic pack's own vocabulary, so captions, subtitles and upload kit agree.
      const packText = await topicPackText(args.topic);
      if (packText) {
        const slips = respellSlips(step2.words, packText);
        if (slips.changed) console.log("- speech-to-text slips fixed from the topic pack: " + slips.fixed.map((f) => `${f.from} -> ${f.to}`).join(", "));
        const heard = respellNamesFuzzy(step2.words, nameVocabulary(packText).names);
        if (heard.changed) console.log("- misheard proper names fixed from the topic pack: " + heard.fixed.map((f) => `${f.from} -> ${f.to}`).join(", "));
      }
    }
    // With a given passage the text is aligned to the audio when Python can run it (--python, or ZUPONA_PYTHON).
    const python = typeof args.python === "string" ? args.python : process.env.ZUPONA_PYTHON;
    const marks = typeof args.marks === "string" ? JSON.parse(await readFile(resolve(args.marks), "utf8")) : null;
    const about = { sttWav: step1.sttWav, given: hasGiven ? given : null, opening: args.opening, closing: args.closing, python, marks };
    const step3 = (reuseUnderstanding ? resume.understanding : null) ?? await understand({ out, transcript: step2, totalSeconds: step1.report.durationSeconds, kind: /** @type {any} */ (hasGiven ? "quran" : args.kind), ...about });
    for (const m of step3.messages) console.log("- " + lineOf(m, lang));
    for (const p of step3.problems) console.log("! " + p);
    if (!step3.ok) process.exit(/** @type {any} */ (step3).question ? 3 : 1);
    if (transcriptOnly) {
      // The test bench stops here: pictures and the master need the recording.
      console.log(`Saved in ${out}`);
      return;
    }
    let understanding = step3;
    // Retakes: now that the words are timed and the passage is located, the failed takes a hafiz leaves (a
    // stumble, a restart, a word broken and said again) are cut and only the last complete take stays. The same
    // cutter joins them; every edge snaps to a measured silence. A recitation only: narration is left alone.
    if (args.retakes !== "off" && understanding.kind === "quran" && step2.words?.length) {
      const located = await readFile(join(out, "quran-location.json"), "utf8").then(JSON.parse, () => null);
      if (located?.ok && located.ayat?.length && step1.analysisWav) {
        const q = await loadQuran();
        const r = await retakeRecording({ out, analysisWav: step1.analysisWav, sttWav: /** @type {string} */ (step1.sttWav), words: step2.words, location: located, index: q.index });
        if (r.cuts.length || r.message.code === "quran.retakesGap") console.log("- " + r.message[lang]);
        if (r.file && r.map) {
          voicePath = r.file;
          // The words of a cut take are gone from the recording, so they leave the word list too (their times are
          // on the old clock); the rest move onto the cut recording with the tighten clock map.
          const keptWords = step2.words.filter((/** @type {any} */ w) => !r.cuts.some((/** @type {any} */ c) => w.start >= c.from - 1e-6 && w.start < c.to - 1e-6));
          step2 = { ...step2, words: remapWords(keptWords, r.map) };
          await writeFile(join(out, "words.json"), JSON.stringify(step2, null, 1));
          step1 = await intake({ audio: voicePath, out });
          if (!step1.ok || !step1.report) process.exit(1);
          understanding = await understand({ out, transcript: step2, totalSeconds: step1.report.durationSeconds, kind: /** @type {any} */ (understanding.kind), ...about });
          if (!understanding.ok) process.exit(/** @type {any} */ (understanding).question ? 3 : 1);
        }
      }
    }
    if (args.master) {
      const kind = step3.kind === "quran" ? "quran" : "narration";
      const m = await master({ audio: voicePath, out, kind, space: typeof args.master === "string" ? args.master : undefined, ayahEnds: kind === "quran" ? ayahEndsOf(/** @type {any} */ (step3).quranPlan) : undefined, lang, log: (line) => console.log(line) });
      if (!m.ok) { console.error(m.blocked ?? "Mastering failed its own checks; see the report."); process.exit(1); }
      mastered = m.file;
      // Cut again on the mastered length, so the last picture holds through the reverb's tail. Word times do not move.
      understanding = await understand({ out, transcript: step2, totalSeconds: m.seconds, kind: /** @type {any} */ (hasGiven ? "quran" : args.kind), ...about });
      if (!understanding.ok) process.exit(1);
    }
    // W16: the cold-open teaser (the owner's own strongest sentence first). A narration only; `--teaser off` leaves the film as recorded.
    // A recording that tells its event in its first seconds keeps its own opening (own-opening.mjs).
    if (args.teaser !== "off" && understanding.kind !== "quran" && step2.words?.length && !opensOnItsEvent(step2.words)) {
      const current = mastered ?? voicePath;
      const secs = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", current])).stdout) || step1.report.durationSeconds;
      const tz = await teaserRecording({ out, audio: current, words: step2.words, totalSeconds: secs });
      if (tz) {
        if (mastered) mastered = tz.file; else voicePath = tz.file;
        step2 = { ...step2, words: tz.words, teaser: { offset: tz.offset, head: tz.teaser.wordTo - tz.teaser.wordFrom + 1 } };
        await writeFile(join(out, "words.json"), JSON.stringify(step2, null, 1));
        understanding = await understand({ out, transcript: step2, totalSeconds: tz.seconds, kind: /** @type {any} */ (hasGiven ? "quran" : args.kind), ...about });
        if (!understanding.ok) process.exit(1);
        console.log(`- ${msg("voice.teaser", { seconds: Math.round(tz.teaser.seconds * 10) / 10, text: tz.teaser.text.slice(0, 80) })[lang]}`);
      }
    }
    const adab = ["strict", "nature", "people-distant"].includes(String(args.adab)) ? /** @type {any} */ (args.adab) : "strict";
    const vb = voiceBrain(process.env, { cacheFile: String(process.env.ZUPONA_BRAIN_CACHE ?? "").toLowerCase() === "off" ? undefined : join(out, "brain-cache.json") });
    if (vb.model?.own) {
      const had = await vb.model.own.load(join(out, "own-brain-answers.json"));
      if (had) console.log(`- Our own brain: ${had} answers kept from this film's earlier step.`);
    }
    if (vb.refused) console.log("- " + msg("voice.paidBrainRefused")[lang]);
    else if (vb.model) console.log(`- Brain: ${vb.kind}`);
    // The ledger (--ledger, default out/craft-ledger.json): read here; this film is added to it after the render,
    // unless --ledger-record off (the studio's runner: the Worker keeps the ledger in R2 and records it there).
    const ledgerPath = resolve(typeof args.ledger === "string" ? args.ledger : join("out", "craft-ledger.json"));
    const read = await readFile(ledgerPath, "utf8").then(parseLedger, () => null);
    for (const n of read?.notes ?? []) console.log("- " + msg(n.code, n.params ?? {})[lang]);
    // A used-up day stops here: what is finished is saved, and the next run continues from it (voice.brainDaySpent).
    let step4;
    try {
      step4 = await pictures({ out, factsTable, understanding, brain: vb.model, ledger: read?.ledger ?? null, ledgerFile: args["ledger-record"] === "off" ? undefined : ledgerPath, filmId: typeof args["film-id"] === "string" ? args["film-id"] : undefined, media: args.media === true, topic: typeof args.topic === "string" ? args.topic : undefined, adab, resume });
    } catch (e) {
      if (!(/** @type {any} */ (e)?.daily)) throw e;
      const spent = msg("voice.brainDaySpent", { resets: /** @type {any} */ (e).wait ?? "" });
      console.error("- " + spent[lang]);
      console.error(`- ${spent.en}`);
      process.exit(4);
    }
    for (const m of step4.messages) console.log("- " + lineOf(m, lang));
    // No plan written by hand: a free large brain plans the box drawings from the voice itself (draw-plan.mjs). Without one (our own
    // brain never does that stage, and a free day can be used up) the drawings that code can read from the words are planned by rule
    // (draw-rules.mjs: lists, a thing's steps, the dated events of a stretch); the drawings of spoken numbers come too
    // (render/said-drawings.mjs). It never stops a film.
    // A file with only named drawings still gets its card plan from the voice.
    const written = existsSync(join(out, "visual-plan.json")) ? JSON.parse(await readFile(join(out, "visual-plan.json"), "utf8")) : null;
    if (understanding.kind !== "quran" && (!written || written.drawings?.length && !written.moments)) {
      const said = (step2.words ?? []).map((/** @type {any} */ w) => String(w.text ?? w.word ?? "")).join(" ");
      /** @type {{ moments: any[], kept: any[], refused: string[], gaps?: any[] } | null} */ let plan = null;
      if (vb.model) {
        try {
          plan = await planDrawings(said, askBrain(vb.model));
          for (const k of plan.kept) console.log(`- Drawing planned: ${drawingLine(k)}`);
          console.log(`- Drawings planned from the voice: ${plan.moments.length} (${plan.refused.length} refused)`);
        } catch (e) { console.log(`- No drawings planned from the voice by a brain: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 160)}`); }
      }
      try {
        const audit = await readJson(join(out, "pictures-plan.json"));
        plan = timedDrawings(step2.words ?? [], audit?.plan ?? [], plan?.moments ?? []);
        for (const k of plan.kept) console.log(`- Drawing planned by rule: ${ruleLine(k)}`);
        console.log(`- Drawings planned from the voice after combining model and rule plans: ${plan.moments.length} (${plan.refused.length} refused)`);
      } catch (e) { console.log(`- No drawings planned by rule: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 160)}`); }
      const gaps = plan?.gaps ?? [];
      if (plan?.moments.length || gaps.length) await writeFile(join(out, "visual-plan.json"), JSON.stringify({ ...written, moments: plan?.moments ?? [], gaps }, null, 1));
    }
    for (const p of [...step4.problems, ...step4.gaps]) console.log("! " + p);
    // What the free brain cost this film (measured, so a 40-minute film's need is known against the daily limits).
    const calls = /** @type {any} */ (vb.model)?.calls;
    if (Array.isArray(calls)) {
      const by = calls.reduce((/** @type {Record<string, number>} */ a, /** @type {any} */ x) => ({ ...a, [x.model]: (a[x.model] ?? 0) + 1 }), {});
      console.log(`- Free brain calls: ${calls.length} (${Object.entries(by).map(([m, n]) => `${m} ${n}`).join(", ") || "none"})`);
      await writeFile(join(out, "brain-calls.json"), JSON.stringify(calls, null, 1));
    }
    const onCode = /** @type {any} */ (vb.model)?.codeStages;
    if (Array.isArray(onCode)) {
      const stages = [...new Set(onCode.map((x) => x.stage))];
      const wm = /** @type {any} */ (vb.model);
      await writeFile(join(out, "brain-coverage.json"), JSON.stringify({ ranOnCode: stages, calls: onCode, failures: wm?.failures ?? [], cacheHits: wm?.cacheHits ?? [], resumed: step4?.resumed ?? [], ranOnOwn: wm?.ownStages ?? [], own: wm?.ownStats ?? null }, null, 1));
      if ((wm?.failures ?? []).length) console.log(`! Brain failures (each stage that fell back to code is listed): ${wm.failures.map((/** @type {any} */ f) => `${f.stage} ${f.status ?? ""} after ${f.retried} retr${f.retried === 1 ? "y" : "ies"}`).join(", ")}`);
      if ((wm?.cacheHits ?? []).length) console.log(`- Brain answers served from the disk cache: ${wm.cacheHits.length}.`);
      if (wm?.ownStages?.length) console.log(`- Our own brain planned ${[...new Set(wm.ownStages.map((/** @type {any} */ x) => x.stage))].join(", ")}: ${wm.ownStats.asked} questions, ${Math.round(wm.ownStats.seconds)} s.`);
      if (stages.length) console.log(`- Ran on code, not on a brain (the free brains' day was used up): ${stages.join(", ")}. The film is finished with the code fallbacks; quality is lower on these stages.`);
      else console.log("- Every brain stage ran on a free brain.");
    }
    // A film whose brains are out finishes on the code fallbacks (owner's rule, 3 Dec): findings on a code-made
    // plan are quality notes, not a stop. Without fallbacks the old stop stays.
    if (!step4.ok && !codeFallbackFinishes(step4, onCode)) process.exit(1);
    if (!step4.ok) console.log("! " + msg("voice.finishedOnCode", { n: step4.problems.length })[lang]);
    // BIG-2 Part 3: the score card and self-fix loop run on every voice film before "ready". The fixes
    // (autofix re-pick, the Boss round, search harder) already ran inside pictures(); here the autopilot
    // scores the result and, if it is still below 8/10, delivers the film as a Draft with the 3 biggest
    // reasons in both languages.
    try {
      // E6: the score is the film's own measured one (engine/src/film-score.mjs), never a fixed 70 or 85. Ready is 8/10.
      /** @type {Record<string, any>} */
      const measured = {};
      for (const n of await readdir(out)) if (n.endsWith(".json")) { try { measured[n] = JSON.parse(await readFile(join(out, n), "utf8")); } catch { /* a half-written file is not evidence */ } }
      const fs = scoreFilm(measured);
      await writeFile(join(out, "film-score.json"), JSON.stringify(fs, null, 1));
      await writeFile(join(out, "film-score.md"), filmScoreMarkdown(fs));
      console.log(`- Film score: ${fs.score === null ? "not measurable" : `${fs.score}/10`} from ${fs.measured} measured parts; weakest: ${fs.weakest.map((w) => `${Math.floor(w.at / 60)}:${String(Math.round(w.at % 60)).padStart(2, "0")} ${w.kind}`).join(", ") || "none"}.`);
      const holdScore = fs.score === null ? 0 : Math.round(fs.score * 10);
      const ap = await runAutopilot({ score: () => holdScore, fixes: [], reasons: () => fs.behind.length ? fs.behind.slice(0, 3) : ["score below the 8/10 floor", "see the film's report for the biggest gap"], onRound: (r) => console.log(`- autopilot round ${r.round}: ${r.before} -> ${r.after}`) });
      if (ap.draft) {
        const dm = draftMessage(ap.reasons);
        console.log(`- ${dm.en}`);
        await writeFile(join(out, "autopilot.json"), JSON.stringify({ score: ap.score, draft: ap.draft, reasons: ap.reasons, rounds: ap.rounds }, null, 2));
      }
    } catch (e) { console.log(`! autopilot could not run: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}`); }
    if (args.eyes === true && args.media === true && step3.kind !== "quran") {
      // The eyes never stop the film: without Python, OpenCLIP or the network the plan's picks stay.
      // They are the whole free pool (Groq -> Gemini -> GitHub Models -> Workers AI -> OpenRouter ->
      // Mistral), each model id read from its provider's own list at run time, so one used-up free day or
      // one retired model name cannot leave a film unseen. ZUPONA_VISION=off turns them off.
      const eyes = String(process.env.ZUPONA_VISION ?? "on").toLowerCase() !== "off" ? eyesPool(process.env, { log: (line) => console.log("- " + line) }) : null;
      const t = Date.now();
      if (eyes) console.log(`- Eyes: ${eyes.order.join(" -> ")}`);
      try {
        await rerankRun({ run: out, brain: vb.model, look: eyes ? eyes.look : null, eyes, draw: drawFromEnv(process.env), topic: typeof args.topic === "string" ? args.topic : undefined, log: (line) => console.log("- " + line) });
        console.log(`- Eyes done in ${Math.round((Date.now() - t) / 1000)} s${eyes ? ` (${eyes.describe()})` : ""}.`);
        await seenSyncRun({ run: out, look: eyes ? eyes.look : null, log: (line) => console.log("- " + line) }).catch((e) => console.log(`! Picture sync on what is seen failed (${String(e?.message ?? e).slice(0, 120)}).`));
        await bankLinesRun({ run: out, log: (line) => console.log("- " + line) }).catch((e) => console.log(`! The bank could not be matched to the lines (${String(e?.message ?? e).slice(-300)}); the repair fills them.`));
        await libraryForLines({ run: out, look: eyes ? eyes.look : null, log: (line) => console.log("- " + line) }).catch((e) => console.log(`! The owner's library could not be searched (${String(e?.message ?? e).slice(0, 200)}).`));
      } catch (e) {
        await rankFailed(out, e);
      }
      if (eyes && !eyes.status().serving) console.log(`! The eyes never answered: ${eyes.describe().slice(0, 700)}`);
    }
  } else if (args.master) {
    if (args.kind === "auto") { console.error("--master needs --kind quran or narration when there is no transcript to tell them apart."); process.exit(2); }
    const m = await master({ audio: voicePath, out, kind: /** @type {any} */ (args.kind), space: typeof args.master === "string" ? args.master : undefined, lang, log: (line) => console.log(line) });
    if (!m.ok) { console.error(m.blocked ?? "Mastering failed its own checks; see the report."); process.exit(1); }
    mastered = m.file;
  }
  if (mastered) console.log(`Mastered voice: ${mastered} (use it as --one-track for the film)`);
  else if (voicePath !== source) console.log(`Tightened voice: ${voicePath} (use it as --one-track for the film; its words are timed on it)`);
  console.log(`Saved in ${out}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message_?.en ?? e.message); process.exit(1); });


/**
 * The shot scripts on this machine (engine/data/shot-scripts/*.json), checked before use: a script that
 * breaks its own rules is not allowed to steer a film. A missing folder is simply no scripts.
 */
export async function shotScriptsForTopic() {
  const dir = new URL("../engine/data/shot-scripts/", import.meta.url);
  let names = [];
  try { names = (await readdir(dir)).filter((n) => n.endsWith(".json")); } catch { return []; }
  const out = [];
  for (const name of names) {
    try {
      const script = JSON.parse(await readFile(new URL(name, dir), "utf8"));
      const checked = checkShotScript(script);
      if (checked.ok) out.push(script);
      else console.log(`- shot script ${name} is not used: ${checked.problems[0]}`);
    } catch (e) {
      console.log(`- shot script ${name} could not be read: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}`);
    }
  }
  return out;
}
