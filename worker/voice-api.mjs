/**
 * Voiceover films (System B, docs/VOICE_SYSTEM.md): a creator uploads a finished
 * voiceover (ElevenLabs, their own voice, or a Quran recitation) and gets a film
 * back. The words of the recording are the script; the pictures follow them.
 *
 * Routes (all under /api/voice):
 *   POST /api/voice                      { fileName, bytes, kind, topic?, surah?, ayat?, reciter? } -> { id, partSize, parts }   (Bearer STUDIO_TOKEN)
 *   PUT  /api/voice/:id/parts/:n         one piece of the file (raw bytes) -> { partNumber, etag }   (Bearer STUDIO_TOKEN)
 *   POST /api/voice/:id/complete         { parts: [{ partNumber, etag }], hold? } -> the film is started on GitHub (hold: saved, not started)   (Bearer STUDIO_TOKEN)
 *   POST /api/voice/:id/start-held       start a held film, once   (Bearer STUDIO_TOKEN, or GitHub's OIDC token of voice-film.yml on main)
 *   GET  /api/voice                      my voiceover films, newest first   (Bearer STUDIO_TOKEN)
 *   GET  /api/voice/:id                  state and progress (+ a short-lived download link when the film is ready)   (Bearer STUDIO_TOKEN)
 *   GET  /api/voice/:id/audio            the uploaded recording   (Bearer STUDIO_TOKEN, or ?ticket= for the GitHub runner)
 *   POST /api/voice/:id/progress         { stage, ok?, params?, error? } from the GitHub runner   (ticket)
 *   POST /api/voice/:id/film             { bytes, draft?, blocks? } -> start the upload of the finished MP4 from the runner   (ticket)
 *   PUT  /api/voice/:id/film/parts/:n    one piece of the MP4   (ticket)
 *   POST /api/voice/:id/film/complete    { parts }   (ticket)
 *   POST /api/voice/:id/marks            { start, ends[], by } the reviewer's ayah times (Quran): the film is made again with them   (Bearer STUDIO_TOKEN)
 *   POST /api/voice/:id/own              { fileName, bytes } -> open the upload of one of the creator's own photos or clips   (Bearer STUDIO_TOKEN)
 *   PUT  /api/voice/:id/own/parts/:n     one piece of an own file; POST /own/complete { parts } closes it   (Bearer STUDIO_TOKEN)
 *   GET  /api/voice/:id/own             the creator's own files of this film, one entry each   (ticket, or Bearer STUDIO_TOKEN)
 *   GET  /api/voice/:id/own/:n           one of the creator's own files, as uploaded   (ticket, or Bearer STUDIO_TOKEN)
 *   GET  /api/voice/:id/edit             the film's edit pack: every shot's time, words and top 6 free candidates   (Bearer STUDIO_TOKEN, or ticket)
 *   POST /api/voice/:id/edit             the runner saves the edit pack when the film finishes   (ticket)
 *   POST /api/voice/:id/swaps            { swaps: [{ shotId, candidate|candidateId }] } re-make only the parts holding the swapped shots   (Bearer STUDIO_TOKEN)
 *   POST /api/voice/:id/retry            start a failed film again from the saved recording   (Bearer STUDIO_TOKEN)
 *   DELETE /api/voice/:id                remove the recording, the film and the record   (Bearer STUDIO_TOKEN)
 *   GET  /api/voice/:id/stock?kind=&q=   Pixabay search relayed with the Worker's own key (free; the key never leaves Cloudflare)   (ticket, or Bearer STUDIO_TOKEN)
 *   PUT  /api/voice/:id/extra/:name      one of the files a film comes with (thumb-A.jpg, short-1.mp4, upload-kit.json ...)   (ticket)
 *   GET  /api/voice/:id/extra/:name      that file   (ticket=download, or Bearer STUDIO_TOKEN; ?inline=1 shows a thumbnail)
 *   GET  /api/voice/:id/film             the finished MP4   (?ticket= from GET /api/voice/:id, or Bearer STUDIO_TOKEN)
 *   POST /api/voice/selftest             { topic, runUrl } -> { id, ticket }: a self-test film's own record, so it shows in My films   (GitHub's OIDC token of voice-film.yml on main)
 *   POST /api/voice/daily                start today's daily film (the next unused topic)   (Bearer STUDIO_TOKEN, or GitHub's OIDC token of daily-film.yml's schedule)
 *   POST /api/voice/:id/brain            { req: { stage, system, messages, maxTokens } } (or { system, prompt }) one free-brain call (Groq, then Gemini)   (ticket, narration)
 *   POST /api/voice/:id/voice            { bytes } -> open the upload of the daily film's narration; then parts/:n and complete   (ticket, daily film only)
 *   GET  /api/voice/:id/ledger           the channel's Craft Ledger (R2 channel/craft-ledger.json), for the next film's targets   (ticket, or Bearer STUDIO_TOKEN)
 *   GET|PUT /api/voice/:id/picture-memory?topic=   the topic's picture memory (R2 picture-memory/<topic>.json)   (ticket, runner)
 *   POST /api/voice/:id/vision           { question, image } -> { text } one picture read by Workers AI (ticket, runner; 30 a film)
 *   POST /api/voice/:id/illustrate       { prompt } -> a free Workers AI (FLUX.1 schnell) documentary illustration (task D3)   (ticket, narration)
 *   POST /api/voice/:id/ledger           { report, genre? } the finished film's critic measures, recorded under this id   (ticket, or Bearer STUDIO_TOKEN)
 *   POST /api/voice/:id/judge            the reference judge of this film: score out of 100, the 5 gaps, the measurements   (ticket)
 *   GET  /api/voice/:id/judge            that judgment   (Bearer STUDIO_TOKEN, or ?ticket=download)
 *   PUT  /api/voice/:id/judge/image      the side-by-side picture (JPEG, under 4 MB)   (ticket)
 *   GET  /api/voice/:id/judge/image      that picture   (?ticket=download, or Bearer STUDIO_TOKEN)
 *   GET  /api/voice/:id/reference        the watched winning films (R2 research/youtube-watch), for the side-by-side   (ticket, or Bearer STUDIO_TOKEN)
 *
 * The recording stays private in R2 (bucket FILMS, voice/<id>/...). Files go up in
 * pieces (R2 multipart), so a 40-minute WAV fits under Cloudflare's 100 MB request
 * limit. The runner never holds the studio key: it gets a ticket, an HMAC of the
 * studio key over (voice id, purpose, expiry), good for one recording only.
 */
import { cleanTopic } from "../engine/src/upload-kit.mjs";
import { draftVerdict } from "../engine/src/draft-verdict.mjs";
import { isStalled, stalledEntry, cancelRun, lastSign } from "./voice-watchdog.mjs";
import { checkDrawing, drawPicture } from "./illustrate.mjs";
import { msg } from "../engine/src/messages.mjs";
import { githubTokenState } from "./github-token.mjs";
import { checkMarks } from "../engine/src/quran-marks.mjs";
import { applySwaps, autoSwapsFor, changedParts, checkEditPack, checkSwaps, EDIT_PACK_VERSION, leanPack, MAX_PACK_BYTES } from "../engine/src/edit-pack.mjs";
import { addAudience, addRecord, emptyLedger, ledgerJson, parseLedger, recordFromReport } from "../engine/src/craft-memory.mjs";
import { GROQ_MODELS, GROQ_PROMPT_LIMIT, groqMessages, groqModel, promptTokens } from "./groq.mjs";
import { freeBrainPool } from "./brain-pool.mjs";
import { DAILY_TOPICS, nextDailyTopic } from "./daily-film.mjs";
import { checkGithubOidc } from "./github-oidc.mjs";
import { checkJudgeRecord } from "../engine/src/film-judge.mjs";
import { machineFileName } from "../engine/src/picture-ladder.mjs";
import { checkFrameJudgeRecord } from "../engine/src/frame-judge.mjs";
import { MAX_REVISION_ROUNDS, REVISION_BUDGET_MS } from "../engine/src/judge-revise.mjs";
import { EXTRA_FILES, isExtraName } from "../engine/src/delivery.mjs";
import { cleanShortDetails } from "../engine/src/shorts-delivery.mjs";
import { WATCH_PREFIX } from "./youtube-watch-api.mjs";
import { prepareBank } from "./github.mjs";
import { allRecords, markChanged } from "./voice-index.mjs";
import { VISION_RELAY_CAP, askWorkersVision, pictureBytes } from "./vision-relay.mjs";

/** The Craft Ledger's one home: next to channel/lessons.json, one ledger for every film of the channel. */
export const LEDGER_KEY = "channel/craft-ledger.json";

/**
 * The Craft Ledger in R2: read it, or change it with a compare-and-swap (a film finishing on two runners at
 * once never loses the other's record). `change` returns the next ledger and a note, or null to leave it.
 * @param {any} bucket
 */
export function r2Ledger(bucket) {
  const read = async () => {
    const obj = await bucket.get(LEDGER_KEY);
    if (!obj) return { ledger: emptyLedger(), notes: [], etag: null };
    return { ...parseLedger(await obj.text()), etag: obj.etag ?? null };
  };
  /** @param {(l: import("../engine/src/craft-memory.mjs").Ledger) => { ledger: any, note: { code: string, params?: any } } | null} change */
  const update = async (change) => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const cur = await read();
      const next = change(cur.ledger);
      if (!next) return null;
      const put = await bucket.put(LEDGER_KEY, ledgerJson(next.ledger), { httpMetadata: { contentType: "application/json" }, onlyIf: cur.etag ? { etagMatches: cur.etag } : { etagDoesNotMatch: "*" } });
      if (put !== null) return next;
    }
    throw new Error("the craft ledger kept changing under this write");
  };
  return { read, update };
}

/**
 * Hook for the audience signal: a published film's retention report into the ledger, when that film has a
 * record there (it is a no-op note otherwise). The retention route calls it after it learns a curve.
 * @param {any} bucket @param {string} filmId @param {any} retention @param {string} at
 */
export async function ledgerAudience(bucket, filmId, retention, at) {
  let note = null;
  await r2Ledger(bucket).update((ledger) => {
    const made = addAudience(ledger, { filmId, retention, at });
    note = made.note;
    return made.ok ? { ledger: made.ledger, note: made.note } : null;
  });
  return note;
}

/** Every piece except the last must be this size (R2 asks for at least 5 MiB, equal sizes). */
export const PART_SIZE = 16 * 1024 * 1024;
/** Largest recording accepted (a 3-hour 48 kHz stereo WAV is about 2 GB). */
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024 * 1024;
/** Largest finished film accepted back from the runner. */
export const MAX_FILM_BYTES = 4 * 1024 * 1024 * 1024;

/** What a caption file is served as: SubRip for most editors, WebVTT for YouTube and browsers. */
export const CAPTION_TYPES = Object.freeze({ srt: "application/x-subrip; charset=utf-8", vtt: "text/vtt; charset=utf-8" });
/** How long the runner's ticket is good for (the workflow's own limit is 6 hours). */
export const RUNNER_TICKET_SECONDS = 7 * 3600;
/** The file types a creator may add as their own photos or clips. */
export const OWN_MEDIA_TYPES = /** @type {const} */ ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime" });
/** At most this many of the creator's own files per film. */
export const MAX_OWN_MEDIA_FILES = 50;
/** At most this much own media in total per film. */
export const MAX_OWN_MEDIA_BYTES = 200 * 1024 * 1024;

/** How long a download link shown to the creator is good for. */
export const DOWNLOAD_TICKET_SECONDS = 2 * 3600;

const AUDIO_TYPES = /** @type {const} */ ({ mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac", flac: "audio/flac", ogg: "audio/ogg", opus: "audio/opus", webm: "audio/webm" });
const ID = /^[0-9a-f-]{36}$/;
/** The stages the runner reports, in order (each has a message voice.stage.<stage>). */
export const VOICE_STAGES = /** @type {const} */ (["script", "narrate", "uploaded", "marked", "swaps", "queued", "started", "intake", "words", "need-surah", "understand", "master", "pictures", "render", "check", "deliver", "done"]);
/** Where a film's edit pack lives next to it (one JSON; the film, its recording and its pack share the id). */
const editPackKey = (/** @type {string} */ id) => `voice/${id}/edit.json`;

/** @param {unknown} body @param {number} [status] @param {Record<string, string>} [headers] */
function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body, null, 1), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
}

/** @param {string} a @param {string} b */
function same(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** @param {string} key @param {string} text */
async function hmacHex(key, text) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(text)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * A ticket for one recording and one purpose ("runner" may read the audio and
 * report; "download" may only fetch the finished film).
 * @param {string} secret @param {string} id @param {"runner" | "download" | "listen"} purpose @param {number} seconds @param {number} [now]
 */
export async function makeTicket(secret, id, purpose, seconds, now = Date.now()) {
  const exp = Math.floor(now / 1000) + seconds;
  return `${purpose}.${exp}.${await hmacHex(secret, `voice:${id}:${purpose}:${exp}`)}`;
}

/**
 * @param {string} secret @param {string} id @param {string | null} ticket @param {Array<"runner" | "download" | "listen">} purposes @param {number} [now]
 * @returns {Promise<boolean>}
 */
export async function checkTicket(secret, id, ticket, purposes, now = Date.now()) {
  const m = /^(runner|download|listen)\.(\d{9,11})\.([0-9a-f]{64})$/.exec(ticket ?? "");
  if (!m || !purposes.includes(/** @type {any} */ (m[1]))) return false;
  if (Number(m[2]) * 1000 < now) return false;
  return same(m[3], await hmacHex(secret, `voice:${id}:${m[1]}:${m[2]}`));
}

/**
 * The surah field, alone: a number 1-114, or empty (null) meaning "find it from the recording".
 * @param {unknown} value
 * @returns {{ ok: true, surah: number | null } | { ok: false }}
 */
export function surahField(value) {
  if (value === undefined || value === null || String(value).trim() === "") return { ok: true, surah: null };
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 114 ? { ok: true, surah: n } : { ok: false };
}

/**
 * What the creator asked for, checked. A Quran recitation may come without a
 * surah: the film machine then finds every surah and ayah from the recording's
 * own words (engine/src/quran-locate.mjs) and asks instead of guessing, so the
 * creator only has to upload the audio. A surah that is given is checked.
 * @param {any} body
 * @returns {{ ok: true, value: { fileName: string, ext: keyof typeof AUDIO_TYPES, bytes: number, kind: "narration" | "quran", topic: string, surah: number | null, ayat: string, reciter: string } } | { ok: false, error: string }}
 */
export function checkVoiceRequest(body) {
  const fileName = String(body?.fileName ?? "").trim().slice(0, 160);
  const ext = /** @type {keyof typeof AUDIO_TYPES} */ ((/\.([a-z0-9]{2,5})$/i.exec(fileName)?.[1] ?? "").toLowerCase());
  if (!fileName || !(ext in AUDIO_TYPES)) return { ok: false, error: `Upload an audio file: ${Object.keys(AUDIO_TYPES).join(", ")}.` };
  const bytes = Number(body?.bytes);
  if (!Number.isInteger(bytes) || bytes < 1024) return { ok: false, error: "The file is empty or too small to be a recording." };
  if (bytes > MAX_AUDIO_BYTES) return { ok: false, error: "The file is larger than 2 GB. Export it as MP3 or M4A (a 40-minute MP3 is about 40 MB)." };
  const kind = body?.kind === "quran" ? "quran" : body?.kind === "narration" || body?.kind === undefined ? "narration" : null;
  if (!kind) return { ok: false, error: "kind must be narration or quran." };
  // No topic typed: the file's own name says what the film is about ("Ramesh Babu - From Barber to Rolls-Royce.mp3").
  const typed = String(body?.topic ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 300);
  const fromName = fileName.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  // A slug or file name ("07-champlain-towers-surfside") becomes the event's name ("Champlain Towers Surfside") once, here, so the picture
  // search, the title card and the thumbnail never see a number and hyphens. A voice tool's or recorder's own name ("ElevenLabs audio ...
  // 2026-12-16T13 59 41") is not a title: no topic, so the film finds its subject in its own words (engine/src/picture-ladder.mjs machineFileName).
  const topic = cleanTopic(typed || (machineFileName(fromName) || /^(my narration|recording|voice|audio|untitled|new recording)\b/i.test(fromName) || !/\p{L}{3}/u.test(fromName) ? "" : fromName.slice(0, 300)));
  let surah = null;
  let ayat = "";
  let reciter = "";
  if (kind === "quran") {
    const asked = surahField(body?.surah);
    if (!asked.ok) return { ok: false, error: "The surah must be a number from 1 to 114, or left empty: then the recording is read and every surah and ayah is found for you." };
    surah = asked.surah;
    ayat = String(body?.ayat ?? "").trim();
    if (ayat && !/^\d{1,3}(-\d{1,3})?$/.test(ayat)) return { ok: false, error: "Ayat must look like 1-11 (or leave it empty for the whole surah)." };
    reciter = String(body?.reciter ?? "").replace(/[^\p{L}\p{M} .'-]/gu, "").trim().slice(0, 80);
  }
  return { ok: true, value: { fileName, ext, bytes, kind, topic, surah, ayat, reciter } };
}

/** @param {number} bytes */
export const partsFor = (bytes) => Math.max(1, Math.ceil(bytes / PART_SIZE));

/**
 * One progress entry, with its message in English and Bengali.
 * @param {string} stage @param {Record<string, string | number>} [params] @param {string} [error]
 */
export function progressEntry(stage, params = {}, error) {
  const code = error ? "voice.stage.failed" : `voice.stage.${stage}`;
  const m = msg(code, error ? { stage, error: error.slice(0, 400) } : params);
  return { at: new Date().toISOString(), stage, ok: !error, message: { en: m.en, bn: m.bn } };
}

/** The cause written on a film whose start GitHub refused because of the token: the film doctor leaves it to the owner. */
export const TOKEN_CAUSE = "github-token";
const TOKEN_TEXT = /Film not started: the GitHub token (is wrong or expired|lacks Actions write)/;
/** The token stop, in plain words: what happened, the recording is safe, the one thing to do. @param {string} [at] */
function tokenEntry(at = new Date().toISOString()) {
  const m = msg("voice.github.token");
  return { at, stage: "queued", ok: false, cause: TOKEN_CAUSE, message: { en: m.en, bn: m.bn } };
}
/** Was this failed line the token's doing? Also reads the raw lines written before 23 Dec. @param {any} p */
export const isTokenStop = (p) => p?.ok === false && (p.cause === TOKEN_CAUSE || TOKEN_TEXT.test(String(p.message?.en ?? "")));
/** The line for a start that failed. @param {{ error: string, status?: number }} started */
const startFailed = (started) => (started.status === 401 || started.status === 403 ? tokenEntry() : progressEntry("queued", {}, started.error));

/**
 * A runner that dies (shut down, out of memory) never sends its failure, so the film would stay
 * "running" forever. GitHub knows: the film's own run is finished. @param {any} rec @param {any} env @param {typeof fetch} [f]
 */
async function runEnded(rec, env, f = fetch) {
  const m = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/actions\/runs\/(\d+)$/.exec(rec.run?.runUrl ?? "");
  if (!m || m[1] !== env.GITHUB_REPO) return false;
  const res = await f(`https://api.github.com/repos/${m[1]}/actions/runs/${m[2]}`, {
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "zupona-studio" },
  }).catch(() => null);
  if (!res?.ok) return false;
  const run = await res.json().catch(() => ({}));
  return run.status === "completed";
}

/**
 * Is a render job of this run working right now? The chunked render (render-chunked.yml: parts, join, autofix) runs in
 * jobs that send no 5-minute beat, and a 20-minute film's join plus its fix rounds can stay silent past 20 minutes.
 * Those jobs carry their own timeouts (120 and 60 min), so the watchdog leaves them alone while GitHub says one is
 * in progress (a long film was cut three times at the join on 18 Dec). @param {any} rec @param {any} env @param {typeof fetch} [f]
 */
async function renderBusy(rec, env, f = fetch) {
  const m = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/actions\/runs\/(\d+)$/.exec(rec.run?.runUrl ?? "");
  if (!m || m[1] !== env.GITHUB_REPO || !env.GITHUB_TOKEN) return false;
  const res = await f(`https://api.github.com/repos/${m[1]}/actions/runs/${m[2]}/jobs?filter=latest&per_page=100`, {
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "zupona-studio" },
  }).catch(() => null);
  if (!res?.ok) return false;
  const body = await res.json().catch(() => ({}));
  // A job still waiting for a free runner is alive too (the runners are often full: 19 running, 10 queued on 23 Dec);
  // cutting it would start the same recording a second time from nothing.
  return (Array.isArray(body?.jobs) ? body.jobs : []).some((/** @type {any} */ j) => ["queued", "waiting", "pending"].includes(j?.status) || (j?.status === "in_progress" && /^render\b/i.test(String(j?.name ?? ""))));
}

/**
 * A delivered draft is never made again by itself: one recording gives one run (19-20 Dec: the automatic picture
 * rounds ran one recording 3 to 5 times). The creator still swaps shots or starts again by hand. The rounds stay for
 * a released film; `AUTO_REMAKE_DRAFTS = "on"` brings them back for drafts too. @param {any} rec @param {any} env
 */
const draftStays = (rec, env) => Boolean(rec.film?.draft) && env.AUTO_REMAKE_DRAFTS !== "on";

/** The draft's blocked finding codes, as the runner sent them. @param {unknown} list */
const cleanCodes = (list) => (Array.isArray(list) ? list : []).slice(0, 40).map((c) => String(c).slice(0, 60)).filter(Boolean);

/** The plain reasons a draft carries: a code and both languages, nothing long, no stack traces. @param {unknown} list */
function cleanBlocks(list) {
  return (Array.isArray(list) ? list : []).slice(0, 3).map((/** @type {any} */ b) => ({ code: String(b?.code ?? "").slice(0, 60), en: String(b?.en ?? "").slice(0, 300), bn: String(b?.bn ?? "").slice(0, 300) })).filter((b) => b.code && (b.en || b.bn));
}

/** The status the creator sees, from the last progress entry. @param {any} rec */
function statusOf(rec) {
  const last = rec.progress?.at(-1);
  if (!last) return "uploading";
  if (!last.ok) return "failed";
  // The locator was not sure of the passage: the film waits for the creator to name the surah (POST /surah).
  if (last.stage === "need-surah") return "needs-surah";
  // A draft is its own state: the film is here, but it did not pass the quality check (never shown as released).
  if (last.stage === "done") return rec.film?.draft ? "draft" : rec.kind === "quran" ? "awaiting-review" : "done";
  if (last.stage === "uploaded") return "uploaded";
  if (last.stage === "queued") return "queued";
  return "running";
}

/**
 * The film doctor's last word (worker/film-doctor.mjs): after its 3rd retry failed too, one failed line in en + bn
 * stays on the film, so the studio says why nobody is retrying any more. Never changes a film that is not failed.
 * With `sameStage` the film failed the same way there twice, so the doctor stopped early (a retry cannot change it).
 * @param {any} bucket @param {string} id @param {number} attempts @param {string} reason @param {string} [sameStage]
 */
export async function doctorGiveUp(bucket, id, attempts, reason, sameStage) {
  const rec = await load(bucket, id);
  if (!rec || statusOf(rec) !== "failed") return false;
  const m = sameStage ? msg("voice.doctor.sameFail", { stage: sameStage, reason: reason.slice(0, 300) }) : msg("voice.doctor.gaveup", { attempts: String(attempts), reason: reason.slice(0, 300) });
  rec.progress.push({ at: new Date().toISOString(), stage: "doctor", ok: false, message: { en: m.en, bn: m.bn } });
  await save(bucket, rec);
  return true;
}

/** @param {string} id */
const recordKey = (id) => `voice/${id}/voice.json`;

/** @param {any} bucket @param {string} id */
async function load(bucket, id) {
  const o = await bucket.get(recordKey(id));
  return o ? JSON.parse(await o.text()) : null;
}

/** @param {any} bucket @param {any} rec */
async function save(bucket, rec) {
  await bucket.put(recordKey(rec.id), JSON.stringify(rec, null, 1), { httpMetadata: { contentType: "application/json" } });
  await markChanged(bucket, rec.id); // after the record, so My films never keeps the older one
}

/**
 * The delivery checklist as the runner measured it (engine/src/delivery.mjs), cleaned before it is kept: only
 * known fields, short strings, so the film page can show it in both languages.
 * @param {any} d @param {Record<string,number>|null} [extras]
 */
export function cleanDelivery(d, extras) {
  const text = (/** @type {any} */ v) => String(v ?? "").slice(0, 300);
  const items = (Array.isArray(d?.items) ? d.items : []).slice(0, 20).map((/** @type {any} */ i) => ({ code: text(i?.code).slice(0, 30), status: ["ok", "missing", "warn"].includes(i?.status) ? i.status : "missing", en: text(i?.message?.en ?? i?.en), bn: text(i?.message?.bn ?? i?.bn) }));
  const shortDetails = cleanShortDetails(d?.shortDetails);
  if (shortDetails && extras !== undefined) for (const row of shortDetails) {
    if (row.state === "delivered" && !(Number(extras?.[row.name]) > 0)) { row.state = "file-missing"; row.quality.ready = false; }
  }
  return { ...(shortDetails ? { shortDetails } : {}), at: text(d?.at).slice(0, 40), ok: d?.ok === true, missing: (Array.isArray(d?.missing) ? d.missing : []).slice(0, 20).map((/** @type {any} */ m) => text(m).slice(0, 30)), line: text(d?.line), lineBn: text(d?.lineBn), items };
}

/** The thumbnail a film wears in the studio: the chosen one, else the first it has. @param {any} rec */
const coverName = (rec) => ["thumb-chosen.jpg", "thumb-A.jpg", "thumb-B.jpg", "thumb-C.jpg"].find((n) => rec.extras?.[n]);
/** @param {any} rec @param {string} ticket */
const coverLink = (rec, ticket) => `/api/voice/${rec.id}/extra/${coverName(rec)}?ticket=${ticket}&inline=1`;
/** The link of a film's extras changes once an hour, not on every look: a page that follows a film would load its pictures again each time. @param {string} secret @param {string} id @param {number} at */
const extrasTicket = (secret, id, at) => makeTicket(secret, id, "download", DOWNLOAD_TICKET_SECONDS + 3600, Math.floor(at / 3600_000) * 3600_000);

/** A record as the creator sees it (no upload ids, no keys). @param {any} rec */
function publicView(rec) {
  const draft = rec.film?.draft === true;
  return { id: rec.id, ...(rec.selftest ? { selftest: true } : {}), swaps: Array.isArray(rec.swaps) ? rec.swaps.length : 0, kind: rec.kind, topic: rec.topic, fileName: rec.fileName, bytes: rec.bytes, surah: rec.surah, ayat: rec.ayat, reciter: rec.reciter, createdAt: rec.createdAt, status: statusOf(rec), progress: (rec.progress ?? []).map((/** @type {any} */ p) => (isTokenStop(p) ? tokenEntry(p.at) : p)), run: rec.run ?? null, film: rec.film ? { bytes: rec.film.bytes, seconds: rec.film.seconds ?? null } : null, draft, blocks: draft ? cleanBlocks(rec.film?.blocks) : [], verdict: draft ? draftVerdict(rec.film?.codes?.length ? rec.film.codes : cleanBlocks(rec.film?.blocks).map((b) => b.code), Boolean(rec.film?.codes?.length)) : null, release: rec.release ?? null, report: rec.report ?? null, judge: rec.judge ?? null, delivery: rec.delivery ?? null, ownFiles: Array.isArray(rec.ownFiles) ? rec.ownFiles : [] };
}

/**
 * Start the "Voiceover film" GitHub workflow for an uploaded recording.
 * @param {{ token: string, repo: string, rec: any, site: string, ticket: string, ref?: string, workflow?: "voice-film.yml" | "daily-film.yml", fetch?: typeof fetch }} o
 * @returns {Promise<{ ok: true, actionsUrl: string } | { ok: false, error: string }>}
 */
export async function dispatchVoiceFilm(o) {
  const inputs = o.workflow === "daily-film.yml"
    ? { voice_id: o.rec.id, site: o.site, ticket: o.ticket, topic_id: o.rec.daily?.topicId ?? "" }
    : { voice_id: o.rec.id, site: o.site, ticket: o.ticket, kind: o.rec.kind, ext: o.rec.ext, topic: o.rec.topic && !machineFileName(o.rec.topic) ? o.rec.topic : "", quran: o.rec.kind === "quran" ? JSON.stringify({ surah: o.rec.surah, ayat: o.rec.ayat || "", reciter: o.rec.reciter || "", ...(o.rec.marks ? { marks: o.rec.marks } : {}) }) : "", swaps: Array.isArray(o.rec.swaps) && o.rec.swaps.length ? JSON.stringify({ swaps: o.rec.swaps }) : "" };
  return dispatchWorkflow(o, o.workflow ?? "voice-film.yml", inputs);
}

/**
 * Start one GitHub workflow of this repository with its inputs.
 * @param {{ token: string, repo: string, site: string, ref?: string, fetch?: typeof fetch }} o @param {string} workflow @param {Record<string, string>} inputs
 * @returns {Promise<{ ok: true, actionsUrl: string } | { ok: false, error: string, status?: number }>}
 */
export async function dispatchWorkflow(o, workflow, inputs) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(o.repo)) return { ok: false, error: "GITHUB_REPO must look like owner/name." };
  if (!/^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(o.site)) return { ok: false, error: "Bad site address." };
  const get = o.fetch ?? fetch;
  const res = await get(`https://api.github.com/repos/${o.repo}/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: { authorization: `Bearer ${o.token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "zupona-studio", "content-type": "application/json" },
    body: JSON.stringify({ ref: o.ref ?? "main", inputs }),
  });
  if (res.status === 204 || res.status === 200) return { ok: true, actionsUrl: `https://github.com/${o.repo}/actions/workflows/${workflow}` };
  const detail = (await res.text()).slice(0, 300);
  const why = res.status === 401 ? "the GitHub token is wrong or expired" : res.status === 403 ? "the GitHub token lacks Actions write permission" : res.status === 404 ? "the workflow is not on that branch yet (merge it into main) or the repository name is wrong" : `GitHub answered ${res.status}`;
  return { ok: false, error: `Film not started: ${why}. ${detail}`.trim(), status: res.status };
}

/** One daily film per 12 hours: the cron's next day is never skipped by a film started by hand in the afternoon. */
export const DAILY_RETRY_MS = 12 * 3600 * 1000;

/**
 * Start today's daily film: the next topic no earlier daily film has voiced, a record for it, and the
 * daily-film workflow (script, narration, then the voiceover pipeline). A film started in the last
 * 12 hours that has not failed is left alone (so the cron's next day still runs). Used by POST /api/voice/daily (daily-film.yml's schedule, or the studio).
 * @param {any} env @param {{ fetch?: typeof fetch, now?: () => number, uuid?: () => string, site?: string }} [deps]
 * @returns {Promise<{ ok: true, id: string, topic: string, actionsUrl: string } | { ok: false, skipped?: boolean, error: string }>}
 */
export async function startDailyFilm(env, deps = {}) {
  if (!env.FILMS || !env.STUDIO_TOKEN) return { ok: false, error: "The daily film needs the FILMS bucket and the STUDIO_TOKEN secret." };
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) return { ok: false, error: "GitHub is not connected (GITHUB_TOKEN secret, GITHUB_REPO var), so the daily film cannot start." };
  const now = deps.now ?? Date.now;
  const listed = await env.FILMS.list({ prefix: "voice/", delimiter: "/" });
  const ids = (listed.delimitedPrefixes ?? []).map((/** @type {string} */ p) => p.split("/")[1]).filter((/** @type {string} */ id) => ID.test(id));
  const daily = (await Promise.all(ids.map((/** @type {string} */ id) => load(env.FILMS, id)))).filter((r) => r?.daily?.topicId);
  const recent = daily.find((r) => now() - Date.parse(r.createdAt) < DAILY_RETRY_MS && statusOf(r) !== "failed");
  if (recent) return { ok: false, skipped: true, error: `Today's daily film is already under way (${recent.id}, ${recent.daily.topicId}).` };
  // A dead token starts nothing: say so without leaving an empty failed film behind every day.
  const token = await githubTokenState(env, { fetch: deps.fetch, now: deps.now, fresh: true });
  if (token === "bad" || token === "no-permission") return { ok: false, error: msg("voice.github.token").en };
  const used = new Set(daily.filter((r) => r.uploaded).map((r) => r.daily.topicId));
  const topic = nextDailyTopic(used);
  if (!topic) return { ok: false, error: "Every topic in the daily queue (worker/daily-film.mjs) has a film; add more topics." };
  // B1 part 2: build this topic's picture bank in the background, so its pictures ask the bank first.
  void prepareBank(env, `${topic.title} ${topic.wiki.join(" ")}`, { ref: env.GITHUB_REF || "main", fetch: deps.fetch }).catch(() => null);
  const id = (deps.uuid ?? (() => crypto.randomUUID()))();
  const rec = { id, kind: "narration", ext: "mp3", fileName: `${topic.id}.mp3`, bytes: 0, topic: topic.title, surah: null, ayat: "", reciter: "", audioKey: `voice/${id}/audio.mp3`, daily: { topicId: topic.id }, createdAt: new Date(now()).toISOString(), progress: [] };
  const site = deps.site || env.SITE_URL;
  const started = await dispatchVoiceFilm({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPO, rec, site, ticket: await makeTicket(env.STUDIO_TOKEN, id, "runner", RUNNER_TICKET_SECONDS, now()), ref: env.GITHUB_REF || "main", workflow: "daily-film.yml", fetch: deps.fetch });
  rec.progress.push(started.ok ? progressEntry("queued") : startFailed(started));
  if (started.ok) rec.run = { actionsUrl: started.actionsUrl };
  await save(env.FILMS, rec);
  if (!started.ok) return { ok: false, error: started.error };
  // The scheduled job prints this response. Count unused queue entries, not records:
  // retries and hand-written films must not shrink the reserve.
  const remainingAfterThisFilm = DAILY_TOPICS.filter((t) => t.id !== topic.id && !used.has(t.id)).length;
  const warning = remainingAfterThisFilm <= 2 ? "Add more topics to worker/daily-film.mjs before the daily queue runs out." : undefined;
  return { ok: true, id, topic: topic.id, actionsUrl: started.actionsUrl, remainingAfterThisFilm, warning };
}

/**
 * Handle /api/voice routes; null for any other path.
 * @param {Request} request @param {any} env @param {URL} url @param {{ fetch?: typeof fetch, now?: () => number, uuid?: () => string }} [deps]
 * @returns {Promise<Response | null>}
 */
/** The words the narrator read, kept beside the recording (only for voices the studio made from a script). */
const scriptKey = (/** @type {string} */ id) => `voice/${id}/script.txt`;
/** @param {any} bucket @param {string} id @param {string} text */
async function keepScript(bucket, id, text) {
  if (text.trim() && text.length <= 200_000) await bucket.put(scriptKey(id), text, { httpMetadata: { contentType: "text/plain; charset=utf-8" } });
}

/**
 * One HTTP byte range ("bytes=a-b", "bytes=a-", "bytes=-n") inside a file of `size` bytes.
 * Null when there is no usable Range header (serve the whole file), "bad" when it cannot be met (416).
 * @param {string | null} header
 * @param {number} size
 * @returns {{ start: number, end: number } | null | "bad"}
 */
export function byteRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header ?? "").trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start;
  let end;
  if (m[1] === "") {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || end < start) return "bad";
  return { start, end };
}

export async function handleVoice(request, env, url, deps = {}) {
  if (url.pathname !== "/api/voice" && !url.pathname.startsWith("/api/voice/")) return null;
  if (!env.FILMS) return json({ error: "Storage is not connected yet (R2 bucket FILMS)." }, 503);
  if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first, so nobody else can use your storage." }, 503);
  const bucket = env.FILMS;
  const now = deps.now ?? Date.now;
  const bearer = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const owner = same(bearer, env.STUDIO_TOKEN);
  const ticket = url.searchParams.get("ticket") ?? request.headers.get("x-voice-ticket");
  const parts = url.pathname.split("/").slice(3); // ["", "api", "voice", ...]
  const method = request.method;

  if (parts.length === 0) {
    if (!owner) return json({ error: "Wrong studio token." }, 401);
    if (method === "GET") {
      // Every film, whatever its id (a cut at 100 by id hid films at random); the newest 100 are sent. Films at rest come from one kept file.
      const recs = await allRecords(bucket, {
        load: (id) => load(bucket, id),
        isId: (id) => ID.test(id),
        atRest: (r) => ["failed", "draft", "done", "awaiting-review"].includes(statusOf(r)),
        changedAt: (r) => lastSign(r),
        now: now(),
      });
      // Status truth: a film marked running whose run is gone is shown (and saved) as stopped, with the retry button path.
      // No automatic restart here: a retry of a days-old film is the creator's choice (POST /:id/retry).
      for (const r of recs) {
        if (statusOf(r) !== "running" || !r.uploaded || now() - lastSign(r) <= 20 * 60_000) continue;
        const ended = r.beatAt ? false : await runEnded(r, env, deps.fetch);
        if (!isStalled(r, now(), ended)) continue;
        if (!ended && (await renderBusy(r, env, deps.fetch))) continue;
        await cancelRun(r, env, deps.fetch);
        r.progress.push(stalledEntry(r, now(), false));
        await save(bucket, r).catch(() => {});
      }
      recs.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      // Each film wears its chosen thumbnail in the list.
      return json({ films: await Promise.all(recs.slice(0, 100).map(async (/** @type {any} */ rec) => ({ ...publicView(rec), ...(coverName(rec) ? { cover: coverLink(rec, await extrasTicket(env.STUDIO_TOKEN, rec.id, now())) } : {}) }))) });
    }
    if (method === "POST") {
      const body = /** @type {any} */ (await request.json().catch(() => null));
      const checked = checkVoiceRequest(body);
      if (!checked.ok) return json({ error: checked.error }, 400);
      const v = checked.value;
      const id = (deps.uuid ?? (() => crypto.randomUUID()))();
      const audioKey = `voice/${id}/audio.${v.ext}`;
      const upload = await bucket.createMultipartUpload(audioKey, { httpMetadata: { contentType: AUDIO_TYPES[v.ext] } });
      const rec = { id, ...v, audioKey, uploadId: upload.uploadId, createdAt: new Date(now()).toISOString(), progress: [] };
      // A voice the studio's narrator read ("Make the film from this voice"): its own script goes with the film,
      // so the captions show what was said. Copied from the Text → Voice job, never taken from the page's text box.
      if (ID.test(String(body?.ttsId ?? ""))) {
        const said = await bucket.get(`tts/${body.ttsId}/text.txt`);
        if (said) await keepScript(bucket, id, await said.text());
      }
      await save(bucket, rec);
      return json({ id, partSize: PART_SIZE, parts: partsFor(v.bytes) }, 201);
    }
    return json({ error: "Not found." }, 404);
  }

  if (parts[0] === "selftest" && parts.length === 1 && method === "POST") {
    // A self-test film of voice-film.yml on main (GitHub's identity token, no stored secret) gets its own record and a
    // runner ticket, so the finished test film is delivered to "My films" like any other, marked as a test (28 Dec, owner:
    // "I cannot see the test films in the studio"). The record has no uploaded recording: no watchdog, retry or doctor restarts it.
    const proved = !owner && bearer.split(".").length === 3 && env.GITHUB_REPO && (await checkGithubOidc(bearer, { repo: env.GITHUB_REPO, workflow: "voice-film.yml", audience: "zupona-selftest", now: now(), fetch: deps.fetch }));
    if (!owner && !proved) return json({ error: "Wrong studio token." }, 401);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const topic = cleanTopic(String(body?.topic ?? "")).slice(0, 200) || "Self-test film";
    const runUrl = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+$/.test(String(body?.runUrl ?? "")) ? String(body.runUrl) : "";
    const id = (deps.uuid ?? (() => crypto.randomUUID()))();
    const rec = { id, kind: "narration", ext: "wav", fileName: "self-test.wav", bytes: 0, topic: `TEST · ${topic}`, surah: null, ayat: "", reciter: "", audioKey: `voice/${id}/audio.wav`, selftest: { runUrl }, createdAt: new Date(now()).toISOString(), progress: [progressEntry("render")] };
    await save(bucket, rec);
    return json({ id, ticket: await makeTicket(env.STUDIO_TOKEN, id, "runner", RUNNER_TICKET_SECONDS, now()) }, 201);
  }

  if (parts[0] === "daily" && parts.length === 1 && method === "POST") {
    // The studio key, or the daily schedule itself: GitHub's identity token for daily-film.yml on main (no stored secret).
    const scheduled = !owner && bearer.split(".").length === 3 && env.GITHUB_REPO && (await checkGithubOidc(bearer, { repo: env.GITHUB_REPO, workflow: "daily-film.yml", audience: "zupona-daily", now: now(), fetch: deps.fetch }));
    if (!owner && !scheduled) return json({ error: "Wrong studio token." }, 401);
    const r = await startDailyFilm(env, { fetch: deps.fetch, now, uuid: deps.uuid, site: env.SITE_URL || url.origin });
    return json(r, r.ok ? 202 : r.skipped ? 409 : 502);
  }

  const id = parts[0];
  if (!ID.test(id)) return json({ error: "Not found." }, 404);
  const rec = await load(bucket, id);
  if (!rec) return json({ error: "Not found." }, 404);
  const runner = !owner && (await checkTicket(env.STUDIO_TOKEN, id, ticket, ["runner"], now()));
  /** Start (or start again) the film machine for this recording. @param {any} r */
  const start = async (r) => {
    if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) {
      r.progress.push(progressEntry("queued", {}, "GitHub is not connected (GITHUB_TOKEN secret, GITHUB_REPO var), so the film cannot be made yet. The recording is saved."));
      await save(bucket, r);
      return json(publicView(r), 202);
    }
    const site = env.SITE_URL || url.origin;
    delete r.beatAt; // the last run's sign of life says nothing about the new one
    const started = await dispatchVoiceFilm({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPO, rec: r, site, ticket: await makeTicket(env.STUDIO_TOKEN, id, "runner", RUNNER_TICKET_SECONDS, now()), ref: env.GITHUB_REF || "main", fetch: deps.fetch });
    if (started.ok) {
      r.run = { actionsUrl: started.actionsUrl };
      r.progress.push(progressEntry("queued"));
    } else r.progress.push(startFailed(started));
    await save(bucket, r);
    return json(publicView(r), started.ok ? 202 : 502);
  };
  const sub = parts.slice(1).join("/");
  /** The daily film's runner writes and voices the film itself, so it may also send the recording. */
  const dailyRunner = Boolean(runner && rec.daily);

  // One call to the free brain pool with the Worker's own keys: the daily film's script and a voiceover film's
  // director, writer and editor (local/voice-film.mjs). Every free brain call goes through the pool (Groq, the
  // Gemini pool, Workers AI, Cerebras, Mistral, OpenRouter :free, SambaNova; each only when its key/env exists).
  // Text only and no web search: the runner's model says so (canSee/canSearch), so stages pick their own path.
  if (sub === "brain" && method === "POST") {
    if (!runner || rec.kind !== "narration") return json({ error: "Wrong ticket." }, 401);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const text = (/** @type {any} */ v, /** @type {number} */ max) => String(v ?? "").slice(0, max);
    const blocks = (/** @type {any} */ list, /** @type {number} */ max) => (Array.isArray(list) ? list : []).filter((b) => b && typeof b.text === "string" && !b.image).map((b) => ({ text: text(b.text, max) }));
    const req = body?.req
      ? { stage: text(body.req.stage, 60) || "voice", system: blocks(body.req.system, 60000), messages: (Array.isArray(body.req.messages) ? body.req.messages : []).slice(0, 40).map((/** @type {any} */ m) => ({ role: m?.role === "assistant" ? "assistant" : "user", content: blocks(m?.content, 120000) })), maxTokens: Number(body.req.maxTokens) }
      : { stage: "daily-script", system: [{ text: text(body?.system, 20000) }], messages: [{ role: "user", content: [{ text: text(body?.prompt, 60000) }] }], maxTokens: Number(body?.maxTokens) };
    if (!req.messages.some((m) => m.content.some((c) => c.text))) return json({ error: "Send the prompt." }, 400);
    req.maxTokens = Math.min(Math.max(req.maxTokens || 2000, 256), 16000);
    const tokenEstimate = promptTokens(groqMessages(req));
    if (tokenEstimate > GROQ_PROMPT_LIMIT && !env.GEMINI_API_KEY && !env.CEREBRAS_API_KEY && !env.MISTRAL_API_KEY && !env.OPENROUTER_API_KEY && !env.SAMBANOVA_API_KEY && !env.AI) {
      // Only Groq is on and the prompt is too big for Groq's minute; no other provider can take it here.
      return json({ error: `The prompt is about ${tokenEstimate} tokens; Groq takes ${GROQ_PROMPT_LIMIT}. Split it.`, tooLarge: true, tokens: tokenEstimate, limit: GROQ_PROMPT_LIMIT }, 413);
    }
    const named = String(/** @type {any} */ (body)?.model ?? "").trim();
    const pool = freeBrainPool({ env, fetch: deps.fetch, log: (l) => console.log(`[voice/${id}/brain] ${l}`), preferModel: named || undefined, preferProvider: named && GROQ_MODELS.includes(named) ? "groq" : undefined, retries: 1, pace: false, maxRetries: 1 });
    try {
      const r = await pool.call({ ...req, webSearch: false });
      return json({ text: r.text, model: r.model ?? pool.name, stopReason: r.stopReason, usage: r.usage ?? null, tokens: tokenEstimate });
    } catch (error) {
      const e = /** @type {any} */ (error);
      if (e?.tooLarge) return json({ error: String(e.message).slice(0, 600), tooLarge: true, tokens: tokenEstimate, limit: GROQ_PROMPT_LIMIT }, 413);
      // A busy minute or a used-up day, as 429 so the runner itself decides to wait or stop. The wait Groq
      // named travels back in Retry-After when available; otherwise the runner uses its own pacing.
      const status = Number(e?.status) || 429;
      const waitMs = Number(e?.retryAfterMs) || 0;
      return json(
        { error: e instanceof Error ? e.message.slice(0, 600) : String(e), tokens: tokenEstimate, daily: Boolean(e?.daily), retryAfterMs: waitMs || null, spentModels: e?.spentModels ?? [] },
        status,
        (waitMs || e?.daily) ? { "retry-after": String(Math.max(1, Math.ceil((waitMs || 60000) / 1000))) } : {},
      );
    }
  }

  // The daily film's narration, made on the runner, goes up like an uploaded voice; complete starts voice-film.yml.
  if (sub === "voice" && method === "POST") {
    if (!dailyRunner) return json({ error: "Wrong ticket." }, 401);
    if (rec.uploaded) return json({ error: "This daily film already has its voice." }, 409);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const bytes = Number(body?.bytes);
    if (!Number.isInteger(bytes) || bytes < 1024 || bytes > MAX_AUDIO_BYTES) return json({ error: "bytes must be the narration's size." }, 400);
    if (typeof body.script === "string") await keepScript(bucket, id, body.script);
    if (rec.uploadId) await bucket.resumeMultipartUpload(rec.audioKey, rec.uploadId).abort().catch(() => {});
    const upload = await bucket.createMultipartUpload(rec.audioKey, { httpMetadata: { contentType: AUDIO_TYPES.mp3 } });
    rec.bytes = bytes;
    rec.uploadId = upload.uploadId;
    await save(bucket, rec);
    return json({ partSize: PART_SIZE, parts: partsFor(bytes) }, 201);
  }

  // The creator's own upload of the recording.
  const part = /^(film\/)?parts\/(\d{1,5})$/.exec(sub);
  if (part && method === "PUT") {
    const forFilm = Boolean(part[1]);
    if (forFilm ? !runner : !(owner || dailyRunner)) return json({ error: forFilm ? "Wrong ticket." : "Wrong studio token." }, 401);
    const target = forFilm ? rec.filmUpload : rec.uploadId && !rec.uploaded ? { key: rec.audioKey, uploadId: rec.uploadId, bytes: rec.bytes } : null;
    if (!target) return json({ error: "No upload is open for this file." }, 409);
    const n = Number(part[2]);
    const count = partsFor(target.bytes);
    if (n < 1 || n > count) return json({ error: `Piece ${n} is out of range (1-${count}).` }, 400);
    const body = new Uint8Array(await request.arrayBuffer());
    const expected = n < count ? PART_SIZE : target.bytes - PART_SIZE * (count - 1);
    if (body.byteLength !== expected) return json({ error: `Piece ${n} should be ${expected} bytes, not ${body.byteLength}.` }, 400);
    const uploaded = await bucket.resumeMultipartUpload(target.key, target.uploadId).uploadPart(n, body);
    return json({ partNumber: uploaded.partNumber, etag: uploaded.etag });
  }

  if ((sub === "complete" || sub === "film/complete") && method === "POST") {
    const forFilm = sub === "film/complete";
    if (forFilm ? !runner : !(owner || dailyRunner)) return json({ error: forFilm ? "Wrong ticket." : "Wrong studio token." }, 401);
    const target = forFilm ? rec.filmUpload : rec.uploadId && !rec.uploaded ? { key: rec.audioKey, uploadId: rec.uploadId, bytes: rec.bytes } : null;
    if (!target) return json({ error: "No upload is open for this file." }, 409);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const list = Array.isArray(body?.parts) ? body.parts.map((/** @type {any} */ p) => ({ partNumber: Number(p?.partNumber), etag: String(p?.etag ?? "") })) : [];
    const count = partsFor(target.bytes);
    if (list.length !== count || list.some((/** @type {any} */ p, /** @type {number} */ i) => p.partNumber !== i + 1 || !p.etag)) return json({ error: `Send all ${count} pieces, numbered 1-${count}, each with its etag.` }, 400);
    const done = await bucket.resumeMultipartUpload(target.key, target.uploadId).complete(list);
    if (forFilm) {
      const wasDraft = "draft" in /** @type {any} */ (target) && /** @type {any} */ (target).draft === true;
      rec.film = { key: target.key, bytes: done.size ?? target.bytes, seconds: Number(body?.seconds) || null, ...(wasDraft ? { draft: true, blocks: cleanBlocks(/** @type {any} */ (target).blocks), codes: cleanCodes(/** @type {any} */ (target).codes) } : {}) };
      delete rec.filmUpload;
      await save(bucket, rec);
      return json({ ok: true });
    }
    rec.uploaded = true;
    delete rec.uploadId;
    rec.progress.push(progressEntry("uploaded", { mb: Math.round(rec.bytes / 1048576) }));
    // `hold: true`: the recording is saved and waits; a segment test run starts it when it ends (POST /:id/start-held).
    if (owner && body?.hold === true) {
      rec.held = true;
      await save(bucket, rec);
      return json(publicView(rec), 200);
    }
    return start(rec);
  }

  // A held film starts once: the mark is taken off and saved before the machine is asked. Only the studio key or
  // voice-film.yml on main (GitHub's identity token, no stored secret) may ask.
  if (sub === "start-held" && method === "POST") {
    const proved = !owner && bearer.split(".").length === 3 && env.GITHUB_REPO && (await checkGithubOidc(bearer, { repo: env.GITHUB_REPO, workflow: "voice-film.yml", audience: "zupona-selftest", now: now(), fetch: deps.fetch }));
    if (!owner && !proved) return json({ error: "Wrong studio token." }, 401);
    if (!rec.held) return json({ error: "No film is waiting to start under this id." }, 409);
    delete rec.held;
    await save(bucket, rec);
    return start(rec);
  }


  // The creator's own photos and clips: the film machine lists them and fetches each one
  // (render/voice-runner.mjs `own`), the creator sees what is stored (publicView.ownFiles).
  if (sub === "own" && method === "GET") {
    if (!owner && !runner) return json({ error: "Wrong ticket." }, 401);
    const files = (Array.isArray(rec.ownFiles) ? rec.ownFiles : []).map((f, i) => ({ index: i + 1, fileName: String(f?.fileName ?? `own-${i + 1}`), ext: String(f?.ext ?? "jpg"), bytes: Number(f?.bytes) || 0 }));
    return json({ files, bytes: files.reduce((n, f) => n + f.bytes, 0) });
  }

  const ownFile = /^own\/(\d{1,5})$/.exec(sub);
  if (ownFile && method === "GET") {
    if (!owner && !runner) return json({ error: "Wrong ticket." }, 401);
    const stored = (Array.isArray(rec.ownFiles) ? rec.ownFiles : [])[Number(ownFile[1]) - 1];
    if (!stored) return json({ error: "No such file." }, 404);
    const object = await bucket.get(stored.key);
    if (!object) return json({ error: "This file is gone." }, 404);
    const ext = String(stored.ext ?? "jpg").toLowerCase();
    const type = /** @type {Record<string, string>} */ (OWN_MEDIA_TYPES)[ext] ?? "application/octet-stream";
    const name = String(stored.fileName ?? `own-${ownFile[1]}.${ext}`).replace(/[^\w.-]+/g, "-");
    return new Response(object.body, { headers: { "content-type": type, "content-length": String(object.size ?? stored.bytes ?? ""), "content-disposition": `inline; filename="${name}"`, "cache-control": "private, no-store" } });
  }

  // The creator's own photos and clips (uploaded like the recording, stored under voice/:id/own/).
  if (sub === "own" && method === "POST") {
    if (!owner && !runner) return json({ error: "Wrong studio token." }, 401);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const fileName = String(body?.fileName ?? "").trim().slice(0, 160);
    const ext = /** @type {keyof typeof OWN_MEDIA_TYPES} */ ((/\.([a-z0-9]{2,5})$/i.exec(fileName)?.[1] ?? "").toLowerCase());
    if (!fileName || !(ext in OWN_MEDIA_TYPES)) return json({ error: `Add a photo or clip: ${Object.keys(OWN_MEDIA_TYPES).join(", ")}.` }, 400);
    const bytes = Number(body?.bytes);
    if (!Number.isInteger(bytes) || bytes < 1) return json({ error: "The file is empty." }, 400);
    if (bytes > MAX_OWN_MEDIA_BYTES) return json({ error: "The file is larger than 200 MB." }, 400);
    rec.ownFiles = Array.isArray(rec.ownFiles) ? rec.ownFiles : [];
    if (rec.ownFiles.length >= MAX_OWN_MEDIA_FILES) return json({ error: "At most 50 of your own files per film." }, 400);
    const used = rec.ownFiles.reduce((n, f) => n + (Number(f?.bytes) || 0), 0);
    if (used + bytes > MAX_OWN_MEDIA_BYTES) return json({ error: "Your own files may total 200 MB." }, 400);
    if (rec.ownUpload) await bucket.resumeMultipartUpload(rec.ownUpload.key, rec.ownUpload.uploadId).abort().catch(() => {});
    const safeBase = fileName.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 60) || "media";
    const key = `voice/${id}/own/${rec.ownFiles.length + 1}-${safeBase}.${ext}`;
    const upload = await bucket.createMultipartUpload(key, { httpMetadata: { contentType: OWN_MEDIA_TYPES[ext] } });
    rec.ownUpload = { key, uploadId: upload.uploadId, bytes, fileName, ext };
    await save(bucket, rec);
    return json({ partSize: PART_SIZE, parts: partsFor(bytes), key }, 201);
  }

  const ownPart = /^own\/parts\/(\d{1,5})$/.exec(sub);
  if (ownPart && method === "PUT") {
    if (!owner && !runner) return json({ error: "Wrong studio token." }, 401);
    const target = rec.ownUpload;
    if (!target) return json({ error: "No own-media upload is open." }, 409);
    const n = Number(ownPart[1]);
    const count = partsFor(target.bytes);
    if (n < 1 || n > count) return json({ error: `Piece ${n} is out of range (1-${count}).` }, 400);
    const body = new Uint8Array(await request.arrayBuffer());
    const expected = n < count ? PART_SIZE : target.bytes - PART_SIZE * (count - 1);
    if (body.byteLength !== expected) return json({ error: `Piece ${n} should be ${expected} bytes, not ${body.byteLength}.` }, 400);
    const uploaded = await bucket.resumeMultipartUpload(target.key, target.uploadId).uploadPart(n, body);
    return json({ partNumber: uploaded.partNumber, etag: uploaded.etag });
  }

  if (sub === "own/complete" && method === "POST") {
    if (!owner && !runner) return json({ error: "Wrong studio token." }, 401);
    const target = rec.ownUpload;
    if (!target) return json({ error: "No own-media upload is open." }, 409);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const list = Array.isArray(body?.parts) ? body.parts.map((/** @type {any} */ p) => ({ partNumber: Number(p?.partNumber), etag: String(p?.etag ?? "") })) : [];
    const count = partsFor(target.bytes);
    if (list.length !== count || list.some((/** @type {any} */ p, /** @type {number} */ i) => p.partNumber !== i + 1 || !p.etag)) return json({ error: `Send all ${count} pieces, numbered 1-${count}, each with its etag.` }, 400);
    const done = await bucket.resumeMultipartUpload(target.key, target.uploadId).complete(list);
    rec.ownFiles = Array.isArray(rec.ownFiles) ? rec.ownFiles : [];
    rec.ownFiles.push({ key: target.key, fileName: target.fileName, ext: target.ext, bytes: done.size ?? target.bytes });
    delete rec.ownUpload;
    await save(bucket, rec);
    return json({ ok: true, files: rec.ownFiles.length });
  }

  // D3: an honest illustration for a sentence no real picture fits, drawn free by Workers AI (FLUX.1 schnell)
  // through the `ai` binding. The runner asks with its own ticket; the caller burns the "Illustration" label
  // into the picture, keeps it under 15 % of the film and lists the prompt in the rights report.
  if (sub === "illustrate" && method === "POST") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    if (!env.AI) return json({ error: "The Workers AI binding (AI) is not set on this Worker; add it in wrangler.jsonc." }, 503);
    const body = /** @type {any} */ (await request.json().catch(() => ({})));
    const prompt = String(body?.prompt ?? "").trim().slice(0, 1000);
    if (!prompt) return json({ error: "Give a prompt." }, 400);
    try {
      const drawn = await drawPicture(env, { prompt, width: body?.width, height: body?.height, reference: typeof body?.reference === "string" ? body.reference : null });
      const answer = typeof body?.check === "string" && body.check.trim() ? await checkDrawing(env, drawn.image, body.check) : undefined;
      return json({ prompt, ...drawn, ...(answer === undefined ? {} : { answer }) });
    } catch (e) { return json({ error: `No model drew the picture: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 400)}` }, 502); }

  }

  // Picture memory (render/picture-memory.mjs): which pictures the eyes and the critic found wrong or right on
  // a topic, kept in R2 so the next film on that topic refuses known-bad urls before a download and prefers
  // known-good ones. One JSON file per topic; the runner reads it first and writes it back after the film.
  if (sub === "picture-memory" && (method === "GET" || method === "PUT")) {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const topic = String(new URL(request.url).searchParams.get("topic") ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
    if (topic.length < 2) return json({ error: "Give a topic (letters and digits)." }, 400);
    const key = `picture-memory/${topic}.json`;
    if (method === "GET") {
      const obj = await bucket.get(key);
      if (!obj) return json({ version: 1, topic, pictures: {} });
      return new Response(await obj.text(), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    const text = await request.text();
    if (text.length > 3 * 1024 * 1024) return json({ error: "Picture memory is too large." }, 413);
    try { if (typeof JSON.parse(text)?.pictures !== "object") throw new Error("no pictures"); } catch { return json({ error: "Send the picture memory JSON." }, 400); }
    await bucket.put(key, text, { httpMetadata: { contentType: "application/json" } });
    return json({ ok: true, topic, bytes: text.length });
  }

  // Topic-wide picture search cache (W20c): the candidates every search of a topic found, shared by all films and retries on it.
  // Searches were 33 of a first run's 43 film minutes. One JSON file per topic: { version, topic, savedAt, entries: { "kind|providers|query": [candidates] } }.
  if (sub === "search-cache" && (method === "GET" || method === "PUT")) {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const topic = String(new URL(request.url).searchParams.get("topic") ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
    if (topic.length < 2) return json({ error: "Give a topic (letters and digits)." }, 400);
    const key = `search-cache/${topic}.json`;
    if (method === "GET") {
      const obj = await bucket.get(key);
      if (!obj) return json({ version: 1, topic, savedAt: null, entries: {} });
      return new Response(await obj.text(), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    const text = await request.text();
    if (text.length > 40 * 1024 * 1024) return json({ error: "The search cache is too large." }, 413);
    try { if (typeof JSON.parse(text)?.entries !== "object") throw new Error("no entries"); } catch { return json({ error: "Send the search cache JSON." }, 400); }
    await bucket.put(key, text, { httpMetadata: { contentType: "application/json" } });
    return json({ ok: true, topic, bytes: text.length });
  }

  // Free eyes for the runner: one picture and one question go to a Workers AI vision model through the `ai`
  // binding. The runner has the ticket but no Cloudflare key. At most VISION_RELAY_CAP looks per film keeps the
  // account inside the 10,000 neurons a day free allowance; the count lives on the recording.
  if (sub === "vision" && method === "POST") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    if (!env.AI?.run) return json({ error: "The Workers AI binding (AI) is not set on this Worker." }, 503);
    const body = /** @type {any} */ (await request.json().catch(() => ({})));
    const question = String(body?.question ?? "").trim().slice(0, 2000);
    const image = String(body?.image ?? "").trim();
    if (!question || !image) return json({ error: "Give a question and one picture (data: or https: URL)." }, 400);
    const used = Number(rec.visionLooks ?? 0);
    if (used >= VISION_RELAY_CAP) return json({ error: `The free Workers AI daily allowance is protected: this film already used its ${VISION_RELAY_CAP} looks (per day limit).`, used, cap: VISION_RELAY_CAP }, 429);
    try {
      const picture = await pictureBytes(image, deps.fetch ?? fetch);
      rec.visionLooks = used + 1;
      await save(bucket, rec);
      const out = await askWorkersVision(env.AI, { question, picture });
      return json({ text: out.text, model: out.model, used: rec.visionLooks, cap: VISION_RELAY_CAP });
    } catch (e) {
      return json({ error: String(/** @type {any} */ (e)?.message ?? e).slice(0, 400) }, Number(/** @type {any} */ (e)?.status) || 502);
    }
  }

  // The Craft Ledger: the runner reads the channel's targets before the shot plan, and records the film after the gate.
  if (sub === "ledger" && (method === "GET" || method === "POST")) {
    if (!owner && !runner) return json({ error: "Wrong ticket." }, 401);
    const store = r2Ledger(bucket);
    if (method === "GET") {
      const { ledger, notes } = await store.read();
      return json({ ...ledger, notes });
    }
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const made = recordFromReport({ filmId: id, report: body?.report, genre: typeof body?.genre === "string" ? body.genre : undefined, at: new Date(now()).toISOString() });
    if (!made.ok) return json({ error: msg(made.notes[0].code, made.notes[0].params ?? {}).en, notes: made.notes }, 400);
    const done = await store.update((ledger) => {
      const next = addRecord(ledger, made.record);
      return { ledger: next.ledger, note: { code: "craft.added", params: { filmId: id, genre: made.record.genre, verdict: made.record.verdict, seconds: made.record.seconds, films: next.ledger.films.length } } };
    });
    return json({ ok: true, films: done?.ledger.films.length ?? 0, note: done?.note ?? null, notes: made.notes });
  }

  // The edit pack (E1): the runner saves it when the film finishes; the studio reads it to show every shot.
  if (sub === "edit" && (method === "GET" || method === "POST")) {
    if (!owner && !runner) return json({ error: "Wrong ticket." }, 401);
    if (method === "GET") {
      const o = await bucket.get(editPackKey(id));
      if (!o) return json({ error: "This film has no edit pack yet. It is written when the film finishes." }, 404);
      // The page asks for the lean copy (?lean=1): the shots and their pictures, never the film's words.
      if (url.searchParams.get("lean") === "1") return json(leanPack(JSON.parse(await o.text())));
      return new Response(o.body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    const raw = await request.text();
    const bytes = new TextEncoder().encode(raw).byteLength;
    if (bytes > MAX_PACK_BYTES + 8192) return json({ error: "The edit pack is larger than the studio stores." }, 413);
    let parsed = null;
    try { parsed = JSON.parse(raw); } catch { return json({ error: "The edit pack must be JSON." }, 400); }
    const checked = checkEditPack(parsed, bytes);
    if (!checked.ok) return json({ error: checked.error }, 400);
    await bucket.put(editPackKey(id), JSON.stringify(checked.value), { httpMetadata: { contentType: "application/json" } });
    return json({ ok: true, version: EDIT_PACK_VERSION, shots: checked.value.shots.length }, 201);
  }

  // Swap pictures in a finished film (E1): the swaps are kept, the film goes and only the parts holding
  // the changed shots are rendered again (render/edit-pack.mjs picks them). Nothing is lowered.
  if (sub === "swaps" && method === "POST") {
    if (!owner) return json({ error: "Wrong studio token." }, 401);
    if (!rec.film) return json({ error: "This film has not finished yet, so there is no picture to swap." }, 409);
    if (rec.kind === "quran") return json({ error: "A Quran film's pictures are checked against the adab rule; changing one needs the scholar's review, not this page." }, 409);
    const stored = await bucket.get(editPackKey(id));
    if (!stored) return json({ error: "This film has no edit pack yet. It is written when the film finishes." }, 404);
    let pack = null;
    try { pack = JSON.parse(await stored.text()); } catch { return json({ error: "The film's edit pack could not be read." }, 500); }
    const checked = checkSwaps(await request.json().catch(() => null), pack);
    if (!checked.ok) return json({ error: checked.error }, 400);
    const parts = changedParts(pack, checked.value.swaps);
    rec.swaps = checked.value.swaps;
    rec.retries = (rec.retries ?? 0) + 1;
    // The old film stays (still downloadable while the new one is made): it is the re-make's own source,
    // for the parts whose shots did not change. The new film overwrites it when it is delivered.
    // The studio's own copy of the pack now shows the new pictures (the old one stays offered).
    await bucket.put(editPackKey(id), JSON.stringify({ ...applySwaps(pack, checked.value.swaps), revision: null }), { httpMetadata: { contentType: "application/json" } });
    rec.progress.push(progressEntry("swaps", { count: checked.value.swaps.length, parts: parts.changed.length }));
    return start(rec);
  }

  // D6: the runner's own post-render check (render/shot-check.mjs) names the shots whose picture does not show the words said over
  // them. ONE automatic round: each is re-picked from its own alternatives and only the parts holding them are rendered again.
  // The runner's ticket is enough (no studio key); the same swap rules apply (free licences only, the old pick stays offered).
  if (sub === "shot-check" && method === "POST") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const failing = (Array.isArray(body?.failing) ? body.failing : []).map((/** @type {any} */ x) => String(x?.id ?? x)).filter(Boolean).slice(0, 60);
    rec.shotCheck = { at: new Date(now()).toISOString(), checked: Number(body?.checked) || 0, failing: failing.length };
    const no = async (/** @type {string} */ why) => { await save(bucket, rec); return json({ remade: false, why, failing: failing.length }); };
    if (!failing.length) return no("every checked shot fits its words");
    if (rec.autoSwapDone) return no("the one automatic round has already run");
    if (!rec.film) return no("the film is not delivered yet");
    if (draftStays(rec, env)) return no("this film is delivered as a draft; it is not made again by itself");
    if (rec.kind === "quran") return no("a Quran film's pictures are not changed automatically");
    const stored = await bucket.get(editPackKey(id));
    if (!stored) return no("this film has no edit pack");
    let pack = null;
    try { pack = JSON.parse(await stored.text()); } catch { return no("the edit pack could not be read"); }
    const auto = autoSwapsFor(pack, failing);
    const checked = auto.swaps.length ? checkSwaps({ swaps: auto.swaps }, pack) : null;
    if (!checked || !checked.ok) return no(checked && !checked.ok ? checked.error : "no failing shot has another free picture to try");
    const parts = changedParts(pack, checked.value.swaps);
    rec.swaps = checked.value.swaps;
    rec.autoSwapDone = true;
    rec.retries = (rec.retries ?? 0) + 1;
    await bucket.put(editPackKey(id), JSON.stringify(applySwaps(pack, checked.value.swaps)), { httpMetadata: { contentType: "application/json" } });
    rec.progress.push(progressEntry("swaps", { count: checked.value.swaps.length, parts: parts.changed.length }));
    return start(rec);
  }

  // Q4: no surah was typed and the locator was not sure enough, so nothing was rendered (never a guess).
  // The creator names the surah here and the same recording continues; a typed surah never reaches this.
  if (sub === "surah" && method === "POST") {
    if (!owner) return json({ error: "Wrong studio token." }, 401);
    if (rec.kind !== "quran") return json({ error: "Only a Quran recitation waits for a surah." }, 400);
    if (statusOf(rec) !== "needs-surah") return json({ error: "This film is not waiting for a surah." }, 409);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const picked = surahField(body?.surah);
    if (!picked.ok || picked.surah === null) return json({ error: "Choose the surah: a number from 1 to 114." }, 400);
    const ayat = String(body?.ayat ?? "").trim();
    if (ayat && !/^\d{1,3}(-\d{1,3})?$/.test(ayat)) return json({ error: "Ayat must look like 1-11 (or leave it empty for the whole surah)." }, 400);
    rec.surah = picked.surah;
    if (ayat) rec.ayat = ayat;
    return start(rec);
  }

  if (sub === "marks" && method === "POST") {
    if (!owner) return json({ error: "Wrong studio token." }, 401);
    if (rec.kind !== "quran") return json({ error: "Ayah marks are for a Quran recitation." }, 400);
    const st = statusOf(rec);
    if (st !== "awaiting-review" && st !== "failed") return json({ error: "Mark the ayat when the film is ready for review." }, 409);
    const expected = Array.isArray(rec.report?.ayat) ? rec.report.ayat.length : null;
    // The upload can be longer than the film (its pauses were shortened): the runner checks against the real length.
    const checked = checkMarks(await request.json().catch(() => null), expected ?? 0, 36000);
    if (!expected) return json({ error: "This film has no ayah list yet; start it again first." }, 409);
    if (!checked.ok) return json({ error: checked.error }, 400);
    rec.marks = checked.marks;
    rec.retries = (rec.retries ?? 0) + 1;
    delete rec.film;
    rec.progress.push(progressEntry("marked", { count: checked.marks.ends.length, by: checked.marks.by }));
    return start(rec);
  }

  if (sub === "retry" && method === "POST") {
    if (!owner) return json({ error: "Wrong studio token." }, 401);
    if (!rec.uploaded) return json({ error: "The recording is not fully uploaded yet." }, 409);
    if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) return json({ error: "GitHub is not connected (GITHUB_TOKEN secret, GITHUB_REPO var)." }, 503);
    if (statusOf(rec) === "running" && (await runEnded(rec, env, deps.fetch))) {
      rec.progress.push(progressEntry(rec.progress.at(-1)?.stage ?? "started", {}, "the film machine stopped without reporting (its runner was shut down)."));
    }
    // A draft can be started again too (its pictures were fixed as far as they could be; a new run may do better).
    const st = statusOf(rec);
    if (st !== "failed" && st !== "draft") return json({ error: "Only a stopped film or a draft can be started again." }, 409);
    // Asked before anything is dropped: with a dead token a retry would throw away the old film and start nothing.
    const token = await githubTokenState(env, { fetch: deps.fetch, now: deps.now, fresh: true });
    if (token === "bad" || token === "no-permission") {
      const m = msg("voice.github.token");
      return json({ error: m.en, message: { en: m.en, bn: m.bn } }, 502);
    }
    rec.retries = (rec.retries ?? 0) + 1;
    // A retry is a whole new film. A re-make (stored swaps) joins its new parts onto the old film, and the retry has just
    // dropped that film: the join could only fetch a 404 (Jeddah run 50351545562, render / join: curl 22). The edit pack
    // keeps every swap already applied, so nothing the owner chose is lost.
    delete rec.swaps;
    delete rec.film;
    delete rec.report;
    delete rec.delivery;
    // The old film's thumbnails, kit and Shorts are not the new film's: they go with it.
    await bucket.delete(Object.keys(rec.extras ?? {}).filter(isExtraName).map((n) => `voice/${id}/extra/${n}`)).catch(() => {});
    delete rec.extras;
    return start(rec);
  }

  if (sub === "" && method === "DELETE") {
    if (!owner) return json({ error: "Wrong studio token." }, 401);
    if (rec.uploadId) await bucket.resumeMultipartUpload(rec.audioKey, rec.uploadId).abort().catch(() => {});
    if (rec.filmUpload) await bucket.resumeMultipartUpload(rec.filmUpload.key, rec.filmUpload.uploadId).abort().catch(() => {});
    const ownKeys = Array.isArray(rec.ownFiles) ? rec.ownFiles.map((f) => f.key) : [];
    await bucket.delete([rec.audioKey, `voice/${id}/film.mp4`, `voice/${id}/film.srt`, `voice/${id}/film.vtt`, `voice/${id}/judge.json`, `voice/${id}/judge.jpg`, recordKey(id), scriptKey(id), ...ownKeys, ...Object.keys(rec.extras ?? {}).filter(isExtraName).map((n) => `voice/${id}/extra/${n}`)]);
    await markChanged(bucket, id);
    return json({ ok: true, deleted: id });
  }

  if (sub === "" && method === "GET") {
    if (!owner) return json({ error: "Wrong studio token." }, 401);
    // W15 watchdog: 20 minutes with no sign of life -> marked stopped (en + bn); once, it is started again by itself.
    if (statusOf(rec) === "running" && rec.uploaded && now() - lastSign(rec) > 20 * 60_000) {
      const ended = rec.beatAt ? false : await runEnded(rec, env, deps.fetch);
      if (isStalled(rec, now(), ended) && (ended || !(await renderBusy(rec, env, deps.fetch)))) {
        await cancelRun(rec, env, deps.fetch);
        const again = !rec.watchdogRetried && Boolean(env.GITHUB_TOKEN && env.GITHUB_REPO);
        rec.progress.push(stalledEntry(rec, now(), again));
        if (again) {
          rec.watchdogRetried = true;
          rec.retries = (rec.retries ?? 0) + 1;
          delete rec.beatAt; delete rec.film; delete rec.report; delete rec.delivery;
          await start(rec);
        } else await save(bucket, rec);
      }
    }
    const view = /** @type {any} */ (publicView(rec));
    const dl = await makeTicket(env.STUDIO_TOKEN, id, "download", DOWNLOAD_TICKET_SECONDS, now());
    if (rec.film) view.download = `/api/voice/${id}/film?ticket=${dl}`;
    // The caption track (C1): a documentary ships no burned-in subtitles, its .srt/.vtt ride beside it
    // for the YouTube upload. Only the files this film really has are offered.
    if (rec.captions) {
      const have = Object.fromEntries(Object.keys(rec.captions).filter((e) => e === "srt" || e === "vtt").map((e) => [e, `/api/voice/${id}/captions/${e}?ticket=${dl}`]));
      if (Object.keys(have).length) view.captions = have;
    }
    // Everything the film came with beside the MP4 (thumbnails, upload kit, Shorts, review...): one short-lived link each.
    if (rec.extras) {
      const own = await extrasTicket(env.STUDIO_TOKEN, id, now());
      view.extras = Object.fromEntries(Object.keys(rec.extras).filter(isExtraName).map((n) => [n, `/api/voice/${id}/extra/${n}?ticket=${own}`]));
      if (coverName(rec)) view.cover = coverLink(rec, own);
    }
    // The reference judge (D1): the score, the biggest gaps and the picture beside the closest winner.
    if (rec.frameJudge) view.frameJudge = rec.frameJudge;
    if (rec.judge) view.judge = { ...rec.judge, image: rec.judgeImage ? `/api/voice/${id}/judge/image?ticket=${dl}` : null };
    // Quran: the reviewer listens to the uploaded recording and taps each ayah end (POST /marks).
    if (rec.kind === "quran" && rec.uploaded) view.listen = `/api/voice/${id}/audio?ticket=${await makeTicket(env.STUDIO_TOKEN, id, "listen", DOWNLOAD_TICKET_SECONDS, now())}`;
    return json(view);
  }

  if (sub === "audio" && method === "GET") {
    if (!owner && !runner && !(rec.kind === "quran" && (await checkTicket(env.STUDIO_TOKEN, id, ticket, ["listen"], now())))) return json({ error: "Wrong studio token." }, 401);
    if (!rec.uploaded) return json({ error: "The recording is not fully uploaded yet." }, 409);
    const o = await bucket.get(rec.audioKey);
    if (!o) return json({ error: "Not found." }, 404);
    return new Response(o.body, { headers: { "content-type": AUDIO_TYPES[/** @type {keyof typeof AUDIO_TYPES} */ (rec.ext)] ?? "application/octet-stream", "content-length": String(o.size), "cache-control": "no-store", "content-disposition": "attachment" } });
  }

  if (sub === "script" && method === "GET") {
    if (!owner && !runner) return json({ error: "Wrong studio token." }, 401);
    const o = await bucket.get(scriptKey(id));
    if (!o) return json({ error: "Not found." }, 404);
    return new Response(o.body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }

  if (sub === "progress" && method === "POST") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const stage = String(body?.stage ?? "");
    // W15: the runner's 5-minute sign of life. It only moves the watchdog's clock; it is not a progress line.
    if (stage === "beat") { rec.beatAt = new Date(now()).toISOString(); await save(bucket, rec); return json({ ok: true, beat: true }); }
    if (!VOICE_STAGES.includes(/** @type {any} */ (stage))) return json({ error: `stage must be one of ${VOICE_STAGES.join(", ")}.` }, 400);
    /** @type {Record<string, string | number>} */
    const params = {};
    for (const [k, v] of Object.entries(body?.params ?? {})) if (/^[a-z]{1,20}$/i.test(k) && (typeof v === "number" || typeof v === "string")) params[k] = typeof v === "string" ? v.slice(0, 200) : v;
    rec.progress = [...(rec.progress ?? []), progressEntry(stage, params, body?.error ? String(body.error) : undefined)].slice(-200);
    if (typeof body?.runUrl === "string" && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+$/.test(body.runUrl)) rec.run = { ...(rec.run ?? {}), runUrl: body.runUrl };
    if (typeof body?.release === "string" && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/tag\/[\w.-]+$/.test(body.release)) rec.release = body.release;
    if (body?.report && typeof body.report === "object" && JSON.stringify(body.report).length <= 20000) rec.report = body.report;
    await save(bucket, rec);
    return json({ ok: true, status: statusOf(rec) });
  }

  if (sub === "stock" && method === "GET") {
    // The owner may search too (a picture test of an earlier film, made outside a runner).
    if (!runner && !owner) return json({ error: "Wrong ticket." }, 401);
    if (!env.PIXABAY_API_KEY) return json({ error: "No PIXABAY_API_KEY secret on the Worker." }, 503);
    const kind = url.searchParams.get("kind") === "video" ? "video" : "image";
    const q = String(url.searchParams.get("q") ?? "").slice(0, 100);
    if (!q.trim()) return json({ error: "q is empty." }, 400);
    const up = new URL(kind === "video" ? "https://pixabay.com/api/videos/" : "https://pixabay.com/api/");
    up.searchParams.set("key", env.PIXABAY_API_KEY);
    up.searchParams.set("q", q);
    // Only Pixabay's own search options pass through.
    for (const k of ["per_page", "safesearch", "video_type", "image_type", "orientation", "min_width", "min_height", "order", "page"]) {
      const v = url.searchParams.get(k);
      if (v && /^[\w-]{1,20}$/.test(v)) up.searchParams.set(k, v);
    }
    const res = await (deps.fetch ?? fetch)(up.toString(), { headers: { "user-agent": "zupona-studio" } });
    return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "application/json", "cache-control": "no-store" } });
  }

  // The reference judge (D1): our film watched with the winners' own schema, scored against their medians.
  // The runner sends it after the film is delivered; a judgment is data from a model, so it is checked first.
  if (sub === "judge" && method === "POST") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const checked = checkJudgeRecord(body);
    if (!checked.ok) return json({ error: checked.error }, 400);
    const record = { ...checked.value, filmId: id };
    await bucket.put(`voice/${id}/judge.json`, JSON.stringify(record), { httpMetadata: { contentType: "application/json" } });
    rec.judge = { score: record.score, outOf: 100, at: record.at, model: record.model, gaps: (record.gaps ?? []).slice(0, 5), unmeasured: (record.checks ?? []).filter((/** @type {any} */ c) => c.earned === null).length };
    await save(bucket, rec);
    return json({ ok: true, score: record.score }, 201);
  }

  // W14: the judge that watches every frame. The runner sends the score out of 10, the top 3 weaknesses (en + bn) and,
  // when picture orders exist, swaps from the film's own edit pack. The Worker runs those swaps through the same re-make
  // as the owner's own swaps, at most MAX_REVISION_ROUNDS times and inside REVISION_BUDGET_MS of the first request.
  if (sub === "frame-judge" && method === "POST") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const checked = checkFrameJudgeRecord(await request.json().catch(() => null));
    if (!checked.ok) return json({ error: checked.error }, 400);
    const { swaps: asked0, ...kept } = checked.value;
    const orders = Array.isArray(kept.orders) ? kept.orders : [];
    let asked = Array.isArray(asked0) ? asked0 : [];
    const rounds = rec.autoRevisions ?? 0;
    rec.frameJudge = { ...kept, round: rounds };
    let started = false;
    if (!kept.ready && (asked.length || orders.length) && rounds < MAX_REVISION_ROUNDS && rec.kind !== "quran" && !draftStays(rec, env) && now() - Date.parse(rec.createdAt) < REVISION_BUDGET_MS) {
      const stored = await bucket.get(editPackKey(id));
      let pack = null;
      try { pack = stored ? JSON.parse(await stored.text()) : null; } catch { pack = null; }
      // Orders with no picture swap still re-make the film (the re-make path needs one swap: the first shot keeps its own pick).
      if (pack && !asked.length) { const first = (pack.shots ?? []).find((/** @type {any} */ x) => x?.pick?.id); if (first) asked = [{ shotId: first.id, candidateId: first.pick.id }]; }
      const ok = pack ? checkSwaps({ swaps: asked }, pack) : null;
      if (ok?.ok) {
        rec.swaps = ok.value.swaps;
        rec.retries = (rec.retries ?? 0) + 1;
        rec.autoRevisions = rounds + 1;
        const next = { ...applySwaps(pack, ok.value.swaps), revision: orders.length ? { round: rec.autoRevisions, orders } : null };
        await bucket.put(editPackKey(id), JSON.stringify(next), { httpMetadata: { contentType: "application/json" } });
        rec.progress.push(progressEntry("swaps", { count: ok.value.swaps.length, parts: changedParts(next, ok.value.swaps).changed.length }));
        started = true;
      }
    }
    if (started) { await start(rec); return json({ ok: true, revising: true, round: rec.autoRevisions }, 201); }
    await save(bucket, rec);
    return json({ ok: true, revising: false }, 201);
  }

  if (sub === "judge" && method === "GET") {
    const allowed = owner || (await checkTicket(env.STUDIO_TOKEN, id, ticket, ["download", "runner"], now()));
    if (!allowed) return json({ error: "This link has expired. Open the film again in the studio." }, 401);
    const o = await bucket.get(`voice/${id}/judge.json`);
    if (!o) return json({ error: "This film has not been judged yet." }, 404);
    return new Response(o.body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }

  if (sub === "judge/image" && method === "PUT") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    if (!String(request.headers.get("content-type") ?? "").startsWith("image/jpeg")) return json({ error: "The picture must be a JPEG." }, 415);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > 4_000_000) return json({ error: "The picture must be under 4 MB." }, 400);
    await bucket.put(`voice/${id}/judge.jpg`, bytes, { httpMetadata: { contentType: "image/jpeg" } });
    rec.judgeImage = true;
    await save(bucket, rec);
    return json({ ok: true, bytes: bytes.byteLength }, 201);
  }

  if (sub === "judge/image" && method === "GET") {
    const allowed = owner || (await checkTicket(env.STUDIO_TOKEN, id, ticket, ["download", "runner"], now()));
    if (!allowed) return json({ error: "This link has expired. Open the film again in the studio." }, 401);
    const o = await bucket.get(`voice/${id}/judge.jpg`);
    if (!o) return json({ error: "This film has no side-by-side picture yet." }, 404);
    return new Response(o.body, { headers: { "content-type": "image/jpeg", "content-length": String(o.size), "cache-control": "no-store" } });
  }

  // The winning films Gemini already measured, so the runner can put our sheet beside the closest one.
  if (sub === "reference" && method === "GET") {
    if (!runner && !owner) return json({ error: "Wrong ticket." }, 401);
    const page = await bucket.list({ prefix: WATCH_PREFIX, limit: 100 });
    /** @type {any[]} */
    const records = [];
    for (const o of page.objects ?? []) {
      if (!/\/[A-Za-z0-9_-]{11}\.json$/.test(o.key)) continue;
      const got = await bucket.get(o.key);
      if (!got) continue;
      try { records.push(JSON.parse(await got.text())); } catch { /* a broken record is simply not a reference */ }
    }
    return json({ records });
  }

  if (sub === "film" && method === "POST") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const body = /** @type {any} */ (await request.json().catch(() => null));
    const bytes = Number(body?.bytes);
    if (!Number.isInteger(bytes) || bytes < 1024 || bytes > MAX_FILM_BYTES) return json({ error: "Bad film size." }, 400);
    if (rec.filmUpload) await bucket.resumeMultipartUpload(rec.filmUpload.key, rec.filmUpload.uploadId).abort().catch(() => {});
    const key = `voice/${id}/film.mp4`;
    const upload = await bucket.createMultipartUpload(key, { httpMetadata: { contentType: "video/mp4" } });
    // A film that still fails after the auto-fix rounds is uploaded as a DRAFT with its plain reasons (en + bn).
    const draft = body?.draft === true;
    rec.filmUpload = { key, uploadId: upload.uploadId, bytes, ...(draft ? { draft: true, blocks: cleanBlocks(body?.blocks), codes: cleanCodes(body?.codes) } : {}) };
    await save(bucket, rec);
    return json({ partSize: PART_SIZE, parts: partsFor(bytes) }, 201);
  }

  // The caption track of the finished film: the runner sends the .srt and the .vtt the render wrote beside
  // the film, so the film's page can hand them over. Text only, and small: a caption file is never big.
  const captions = /^captions\/(srt|vtt)$/.exec(sub);
  if (captions && method === "PUT") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const text = await request.text();
    if (!text.trim() || text.length > 2_000_000) return json({ error: "A caption file must be text under 2 MB." }, 400);
    const ext = /** @type {"srt" | "vtt"} */ (captions[1]);
    await bucket.put(`voice/${id}/film.${ext}`, text, { httpMetadata: { contentType: CAPTION_TYPES[ext] } });
    rec.captions = { ...(rec.captions ?? {}), [ext]: true };
    await save(bucket, rec);
    return json({ ok: true });
  }

  if (captions && method === "GET") {
    const allowed = owner || (await checkTicket(env.STUDIO_TOKEN, id, ticket, ["download", "runner"], now()));
    if (!allowed) return json({ error: "This download link has expired. Open the film again in the studio for a new one." }, 401);
    const ext = /** @type {"srt" | "vtt"} */ (captions[1]);
    const o = await bucket.get(`voice/${id}/film.${ext}`);
    if (!o) return json({ error: "This film has no caption file yet." }, 404);
    const name = `${(rec.topic || rec.fileName.replace(/\.[^.]+$/, "")).replace(/[^\w -]+/g, "").trim().slice(0, 60) || "film"}.${ext}`;
    return new Response(o.body, { headers: { "content-type": CAPTION_TYPES[ext], "content-length": String(o.size), "cache-control": "no-store", "content-disposition": `attachment; filename="${name}"` } });
  }

  // Everything the film comes with beside the MP4: the three thumbnails, the upload kit, the .srt, the Shorts, the
  // reviews and the delivery checklist. The runner sends each one by name (a fixed list: engine/src/delivery.mjs),
  // so a retry replaces a file and nothing else can be written here. Streamed, never held whole in the Worker.
  const extra = /^extra\/([A-Za-z0-9._-]+)$/.exec(sub);
  if (extra && method === "PUT") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const name = extra[1];
    if (!isExtraName(name)) return json({ error: "This is not a file a film comes with." }, 400);
    const spec = EXTRA_FILES[name];
    const declared = Number(request.headers.get("content-length"));
    if (declared > spec.max) return json({ error: `${name} may be at most ${Math.round(spec.max / 1e6)} MB.` }, 413);
    // A body with a declared length is streamed to R2 (a Short may be tens of MB); one without is read, small files only.
    const streamed = Number.isFinite(declared) && declared > 0 && name !== "delivery.json";
    /** @type {any} */
    let payload = null;
    let length = declared;
    if (!streamed) {
      payload = new Uint8Array(await request.arrayBuffer());
      length = payload.byteLength;
      if (length < 1) return json({ error: "The file is empty." }, 400);
      if (length > spec.max) return json({ error: `${name} may be at most ${Math.round(spec.max / 1e6)} MB.` }, 413);
    }
    if (name === "delivery.json") {
      const text = new TextDecoder().decode(payload);
      let parsed = null;
      try { parsed = JSON.parse(text); } catch { return json({ error: "The delivery list must be JSON." }, 400); }
      await bucket.put(`voice/${id}/extra/${name}`, text, { httpMetadata: { contentType: spec.type } });
      rec.delivery = cleanDelivery(rec.kind === "quran" ? { ...parsed, shortDetails: undefined } : parsed, rec.extras ?? {});
    } else {
      await bucket.put(`voice/${id}/extra/${name}`, streamed ? request.body : payload, { httpMetadata: { contentType: spec.type } });
    }
    rec.extras = { ...(rec.extras ?? {}), [name]: length };
    await save(bucket, rec);
    return json({ ok: true, name, bytes: length }, 201);
  }

  if (extra && method === "GET") {
    const allowed = owner || (await checkTicket(env.STUDIO_TOKEN, id, ticket, ["download", "runner"], now()));
    if (!allowed) return json({ error: "This download link has expired. Open the film again in the studio for a new one." }, 401);
    const name = extra[1];
    if (!isExtraName(name)) return json({ error: "Not found." }, 404);
    const o = await bucket.get(`voice/${id}/extra/${name}`);
    if (!o) return json({ error: "This film does not have that file." }, 404);
    const base = (rec.topic || rec.fileName.replace(/\.[^.]+$/, "")).replace(/[^\w -]+/g, "").trim().slice(0, 50) || "film";
    const inline = url.searchParams.get("inline") === "1" && /^image\//.test(EXTRA_FILES[name].type);
    return new Response(o.body, { headers: { "content-type": EXTRA_FILES[name].type, "content-length": String(o.size), "cache-control": "no-store", "content-disposition": `${inline ? "inline" : "attachment"}; filename="${base} - ${name}"` } });
  }

  if (sub === "film" && method === "GET") {
    const allowed = owner || (await checkTicket(env.STUDIO_TOKEN, id, ticket, ["download", "runner"], now()));
    if (!allowed) return json({ error: "This download link has expired. Open the film again in the studio for a new one." }, 401);
    if (!rec.film) return json({ error: "The film is not ready yet." }, 404);
    const name = `${(rec.topic || rec.fileName.replace(/\.[^.]+$/, "")).replace(/[^\w -]+/g, "").trim().slice(0, 60) || "film"}.mp4`;
    // The studio's player streams and seeks: one byte range is served as 206, so the film starts at once
    // and can be dragged anywhere instead of stalling while the whole file downloads.
    const size = Number(rec.film.bytes) || 0;
    const range = size > 0 ? byteRange(request.headers.get("range"), size) : null;
    if (range === "bad") return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    const o = await bucket.get(rec.film.key, range ? { range: { offset: range.start, length: range.end - range.start + 1 } } : undefined);
    if (!o) return json({ error: "Not found." }, 404);
    const headers = { "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "private, max-age=3600", "content-disposition": `${url.searchParams.get("inline") === "1" ? "inline" : "attachment"}; filename="${name}"` };
    if (range) return new Response(o.body, { status: 206, headers: { ...headers, "content-length": String(range.end - range.start + 1), "content-range": `bytes ${range.start}-${range.end}/${size}` } });
    return new Response(o.body, { headers: { ...headers, "content-length": String(o.size) } });
  }

  return json({ error: "Not found." }, 404);
}
