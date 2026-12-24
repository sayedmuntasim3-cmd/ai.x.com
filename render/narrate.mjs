/**
 * Narrate a film with the free Zupona narrator (engine/src/narrator.mjs): no account, no fee.
 * Writes narration/<scene>.wav and <scene>.alignment.json, the same files the ElevenLabs path
 * writes, so render-film.mjs uses them unchanged; scenes that already have a take are kept.
 *
 *   node render/narrate.mjs (--run <folder> | --api <site> --id <film id> | --text "...") --out narration/
 *        [--preset cinematic|historical|science|nature|investigative|islamic-calm] [--narrator zupona-narrator-1|2|3|4|f1|f2|f3|f4]
 *        [--models <dir>] [--python python3]
 *        [--workers 4] [--no-master] [--ffmpeg ffmpeg]
 *
 * The read is the documentary read (engine/src/narrator.mjs): a breath at every comma, a longer one
 * at a full stop, 1.2 s at a chapter turn, numbers and names read slower. Every take is then mastered
 * (render/narration-master.mjs): gentle EQ, a de-esser, one soft compressor and a measured -16 LUFS
 * with a -1.5 dBTP ceiling. Takes are voiced in parallel, one Python worker per core (--workers),
 * because the model is CPU-bound and the joins are already seam-free (5 ms fades, one pause's gap).
 *
 * Needs: python3 with kokoro-onnx and soundfile, and the two model files in --models (or
 * KOKORO_DIR), checked against their SHA-256 before use. Quran recitation, Arabic and any line
 * with Arabic text are refused, never voiced.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { cpus, homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { DELIVERY_PRESETS, NARRATORS, ZUPONA_NARRATOR, expressiveRead, getNarrator, getPreset, narrationCheck, planNarration, presetFor, sentenceAlignment, voiceFor } from "../engine/src/narrator.mjs";
import { allrounderPlanPreset, allrounderSentences, DEFAULT_ALLROUNDER_STYLE, isAllrounder, isAllrounderStyle } from "../engine/src/allrounder-voice.mjs";
import { getVersion } from "../engine/src/versions.mjs";
import { msg } from "../engine/src/messages.mjs";
import { VOICE_MASTER, masterVoice } from "./narration-master.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

/** @param {string} file */
export function sha256(file) {
  return new Promise((ok, fail) => {
    const h = createHash("sha256");
    createReadStream(file).on("data", (d) => h.update(d)).on("error", fail).on("end", () => ok(h.digest("hex")));
  });
}

/**
 * The model files, checked; null names the first one that is missing or wrong.
 * @param {string} dir
 */
export async function modelFiles(dir) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const [key, f] of Object.entries(ZUPONA_NARRATOR.files)) {
    const file = join(dir, f.name);
    if (!existsSync(file) || (await sha256(file)) !== f.sha256) return { ok: false, error: msg("narrator.missingFile", { file: f.name }) };
    out[key] = file;
  }
  return { ok: true, model: out.model, voices: out.voices };
}

/**
 * The voice worker as a function: send one job, get its result line back, in order.
 * A job that stops answering is a failure after `timeoutMs` (10 minutes by default), never a hang:
 * a film runner that waits forever loses the whole run.
 * @param {{ python: string, model: string, voices: string, timeoutMs?: number }} o
 */
export function kokoroWorker(o) {
  const child = spawn(o.python, [join(HERE, "kokoro_tts.py"), o.model, o.voices], { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: /** @type {import("node:stream").Readable} */ (child.stdout) })[Symbol.asyncIterator]();
  const timeoutMs = o.timeoutMs ?? 600000;
  return {
    /** @param {object} job @returns {Promise<any>} */
    async speak(job) {
      /** @type {import("node:stream").Writable} */ (child.stdin).write(JSON.stringify(job) + "\n");
      /** @type {NodeJS.Timeout | undefined} */
      let timer;
      const stopped = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error("the voice worker stopped answering")), timeoutMs); });
      try {
        const next = await Promise.race([lines.next(), stopped]);
        if (next.done) throw new Error("the voice worker stopped (is kokoro-onnx installed?)");
        return JSON.parse(next.value);
      } finally {
        clearTimeout(timer);
      }
    },
    close() { /** @type {import("node:stream").Writable} */ (child.stdin).end(); },
  };
}

/**
 * Several voice workers at once: scenes are independent, so they are voiced side by side and the
 * film's 18 minutes of narration takes minutes instead of the sum of its scenes. A worker is a
 * Python process with the model loaded; a job goes to whichever worker is free.
 * @param {{ python: string, model: string, voices: string, workers?: number }} o
 */
export function kokoroPool(o) {
  const n = Math.max(1, Math.min(8, o.workers ?? 2));
  const kids = Array.from({ length: n }, () => kokoroWorker({ python: o.python, model: o.model, voices: o.voices }));
  /** @type {ReturnType<typeof kokoroWorker>[]} */
  const idle = [...kids];
  /** @type {((w: ReturnType<typeof kokoroWorker>) => void)[]} */
  const waiting = [];
  /** Give the next waiting job a free worker, if there is one; a free worker with no job stays idle (it was lost, and a pool of one hung on its second job). */
  const next = () => { if (!waiting.length || !idle.length) return; const go = waiting.shift(); const w = idle.pop(); if (go && w) go(w); };
  return {
    size: n,
    /** @param {object} job @returns {Promise<any>} */
    speak(job) {
      return new Promise((ok, fail) => {
        /** @param {ReturnType<typeof kokoroWorker>} w */
        const go = (w) => {
          w.speak(job).then(
            (r) => { idle.push(w); next(); ok(r); },
            (e) => { idle.push(w); next(); fail(e); },
          );
        };
        const w = idle.pop();
        if (w) go(w); else waiting.push(go);
      });
    },
    close() { for (const w of kids) w.close(); },
  };
}

/**
 * How many voice workers this machine should run: one per core, one core left for ffmpeg, never
 * more than four (each worker holds its own copy of the 82M model in memory).
 * @returns {number}
 */
export function defaultWorkers() {
  const fromEnv = Number(process.env.ZUPONA_VOICE_WORKERS);
  if (Number.isInteger(fromEnv) && fromEnv > 0) return Math.min(8, fromEnv);
  return Math.max(1, Math.min(4, cpus().length - 1));
}

/**
 * Narrate every scene that has no take yet, master each take, and write the report.
 * A worker that holds several voice workers (`size > 1`, from kokoroPool) voices scenes side by side;
 * a single worker is fed one job at a time, in order, because its stdin/stdout is one conversation.
 * `narrator` is a NARRATORS id (engine/src/narrator.mjs); none is the default narrator, an unknown one blocks with the reason.
 * @param {{ lines: { scene: string, text: string }[], outDir: string, versionId?: string, contentType?: string, preset?: string, narrator?: string, style?: string, lexicon?: { term: string, say: string }[], chapterStarts?: string[], worker: { speak: (job: object) => Promise<any>, close: () => void, size?: number }, master?: boolean, ffmpeg?: string, log?: (l: string) => void }} o
 */
export async function narrate(o) {
  const log = o.log ?? (() => {});
  let preset = getPreset(o.preset) ?? presetFor({ contentType: o.contentType });
  // A narrator object (the voice-library bench's candidates) is used as given; an id must be a NARRATORS one.
  const voice = o.narrator && typeof o.narrator === "object" ? /** @type {any} */ (o.narrator) : getNarrator(/** @type {any} */ (o.narrator));
  const variant = !!voice && isAllrounder(voice.id);
  const style = variant ? (o.style ?? DEFAULT_ALLROUNDER_STYLE) : undefined;
  if (style) {
    if (!isAllrounderStyle(style)) { o.worker.close(); throw new Error("Invalid all-rounder delivery style"); }
    // Rim uses the profile's preset when planning; Jisan's measured recipe starts with cinematic.
    preset = /** @type {any} */ (allrounderPlanPreset(voice.id, style) ?? DELIVERY_PRESETS.cinematic);
  } else if (o.style !== undefined) { o.worker.close(); throw new Error("Delivery style requires an all-rounder voice"); }
  const plan = voice
    ? planNarration({ lines: o.lines, versionId: o.versionId, contentType: o.contentType, preset, lexicon: o.lexicon, chapterStarts: o.chapterStarts })
    : { ok: false, blocked: msg("narrator.unknown", { id: String(o.narrator), known: Object.keys(NARRATORS).join(", ") }), preset, jobs: [], refused: [] };
  const who = voice ?? ZUPONA_NARRATOR;
  mkdirSync(o.outDir, { recursive: true });
  const report = { narrator: { id: voice ? who.id : String(o.narrator), engine: who.engine, license: who.license, voice: who.voice, ...("prosody" in who ? { prosody: who.prosody } : {}) }, preset: plan.preset, ...(style ? { style } : {}), master: o.master === false ? null : { chain: "documentary-read-v1", targetLufs: VOICE_MASTER.targetLufs, ceilingDbtp: VOICE_MASTER.ceilingDbtp }, blocked: plan.blocked, refused: plan.refused, recorded: 0, mastered: 0, unmastered: /** @type {string[]} */ ([]), kept: 0, failed: /** @type {{ scene: string, error: string }[]} */ ([]), takes: /** @type {{ scene: string, seconds: number, words: number, peak: number, lufs: number | null, cpu?: number }[]} */ ([]), check: /** @type {ReturnType<typeof narrationCheck> | null} */ (null), captions: "sentence edges measured, words spread inside a sentence" };
  if (!plan.ok) { o.worker.close(); writeFileSync(join(o.outDir, "narration-report.json"), JSON.stringify(report, null, 1)); return report; }
  try {
    /** @param {import("../engine/src/narrator.mjs").NarrationJob} job */
    const takeOne = async (job) => {
      if (["mp3", "wav", "m4a", "aac", "ogg", "flac"].some((ext) => existsSync(join(o.outDir, `${job.scene}.${ext}`)))) { report.kept += 1; return; }
      const out = join(o.outDir, `${job.scene}.wav`);
      const v = voiceFor(who, plan.preset.speed);
      const read = expressiveRead(who, job);
      const r = await o.worker.speak({ out, voice: v.voice, ...(v.prosody ? { prosody: v.prosody } : {}), speed: v.speed, lang: who.phonemes, sentences: style ? allrounderSentences(job, who.id, style, v) : job.sentences.map((s, i) => ({ text: s.said, pauseAfter: s.pauseAfter, clauses: s.clauses.map((c, k) => ({ text: c.said, speed: Math.round(c.speed * v.scale * read[i][k].factor * 1000) / 1000, ...(read[i][k].lift && who.expression ? { prosody: who.expression.lift.map(([n, w]) => [n, w]) } : {}), pauseAfter: Math.round((c.pauseAfter + read[i][k].pause) * 1000) / 1000 })) })) });
      if (r.error) { report.failed.push({ scene: job.scene, error: r.error }); return; }
      // The take as the voice made it is mastered in place; a take that cannot be measured is kept
      // untouched and named in the report, never gain-guessed.
      let lufs = /** @type {number | null} */ (null);
      if (o.master !== false) {
        const m = await masterVoice({ inFile: out, outFile: `${out}.master.wav`, ffmpeg: o.ffmpeg });
        if (m.applied) { renameSync(`${out}.master.wav`, out); lufs = m.lufs; report.mastered += 1; }
        else { rmSync(`${out}.master.wav`, { force: true }); report.unmastered.push(job.scene); }
      }
      const alignment = sentenceAlignment(job, r.sentences);
      if (alignment) writeFileSync(join(o.outDir, `${job.scene}.alignment.json`), JSON.stringify(alignment));
      report.takes.push({ scene: job.scene, seconds: r.seconds, words: job.text.split(/\s+/).filter(Boolean).length, peak: r.peak, lufs, cpu: r.cpu });
      report.recorded += 1;
      if (report.recorded % 20 === 0) log(`narrator: ${report.recorded} scenes`);
    };
    if ((o.worker.size ?? 1) > 1) {
      // Parallel scenes: the pool decides which worker takes each job, so order of finishing does not matter.
      await Promise.all(plan.jobs.map((job) => takeOne(job).catch((e) => { report.failed.push({ scene: job.scene, error: String(e?.message ?? e) }); })));
    } else {
      for (const job of plan.jobs) await takeOne(job);
    }
  } finally {
    o.worker.close();
  }
  const band = getVersion(o.versionId ?? "en-US")?.narrationWpm ?? { min: 140, max: 160 };
  report.check = narrationCheck(report.takes, band);
  writeFileSync(join(o.outDir, "narration-report.json"), JSON.stringify(report, null, 1));
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = /** @type {Record<string, string>} */ ({});
  for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
  if (!args.out || !(args.run || (args.api && args.id) || args.text) || (args.preset && !getPreset(args.preset)) || (args.narrator && !getNarrator(args.narrator))) {
    console.error(`Usage: node render/narrate.mjs (--run <folder> | --api <site> --id <film id> | --text "...") --out narration/ [--preset ${Object.keys(DELIVERY_PRESETS).join("|")}] [--narrator ${Object.keys(NARRATORS).join("|")}] [--models <dir>] [--python python3] [--workers 4] [--no-master]`);
    process.exit(2);
  }
  const files = await modelFiles(args.models ?? process.env.KOKORO_DIR ?? join(homedir(), ".cache", "zupona", "kokoro"));
  if (!files.ok) { console.error(files.error?.en); process.exit(2); }
  /** @type {{ scene: string, text: string }[]} */
  let lines = [{ scene: "SAMPLE", text: String(args.text ?? "") }];
  /** @type {{ term: string, say: string }[]} */
  let lexicon = [];
  let film = /** @type {any} */ ({});
  /** The scene that ends each chapter: its last pause is the 1.2 s chapter turn. @type {string[]} */
  let chapterStarts = [];
  /** Scene ids that could not be spoken because their number was never priced. @type {{ scene: string, tokens: string[] }[]} */
  let unresolved = [];
  if (!args.text) {
    const { loadRunFiles, loadRunText } = await import("./render-film.mjs");
    const { voiceLines, parseLexicon } = await import("./voice.mjs");
    const { pricedClaims } = await import("../engine/src/claim-values.mjs");
    const from = args.run ? { dir: args.run } : { api: args.api.replace(/\/$/, ""), id: args.id };
    /** @type {Record<string, any> | null} */
    let claims = null;
    try {
      const priced = await loadRunText(from, "claim-values.json");
      if (priced) claims = pricedClaims(JSON.parse(priced));
    } catch { claims = null; }
    const v = voiceLines(await loadRunFiles(from), { claims });
    if (v.filled) console.log(`numbers filled from claim-values.json: ${v.filled} scene(s)`);
    for (const s of v.skipped) console.warn(`${s.scene}: not narrated (${s.reason})`);
    unresolved = v.unresolved;
    lines = v.lines;
    lexicon = parseLexicon((await loadRunText(from, "s4.md")) ?? "");
    film = JSON.parse((await loadRunText(from, "film.json")) ?? (await loadRunText(from, "run.json")) ?? "{}");
    film = film.film ?? film;
    chapterStarts = (Array.isArray(film.chapters) ? film.chapters : []).map((/** @type {any} */ c) => c?.lastScene ?? c?.endScene ?? c?.scenes?.[c.scenes.length - 1]).filter((/** @type {any} */ s) => typeof s === "string");
  }
  const workers = args.workers ? Math.max(1, Math.min(8, Number(args.workers) || 1)) : defaultWorkers();
  const pool = kokoroPool({ python: args.python ?? "python3", model: /** @type {string} */ (files.model), voices: /** @type {string} */ (files.voices), workers });
  if (workers > 1) console.log(`narrator: ${workers} voice workers in parallel`);
  const r = await narrate({ lines, outDir: args.out, versionId: film.versionId ?? "en-US", contentType: film.contentType ?? "documentary", preset: args.preset ?? film.voicePreset, narrator: args.narrator || film.narrator || process.env.ZUPONA_NARRATOR || undefined, style: args.style || undefined, lexicon, chapterStarts, worker: pool, master: !process.argv.includes("--no-master"), ffmpeg: args.ffmpeg, log: (l) => console.log(l) });
  if (r.blocked) { console.error(r.blocked.en); process.exit(1); }
  for (const x of r.refused) console.warn(`${x.scene}: ${x.reason.en}`);
  console.log(JSON.stringify({ preset: r.preset.id, recorded: r.recorded, mastered: r.mastered, unmastered: r.unmastered.length, kept: r.kept, failed: r.failed, refused: r.refused.length, check: r.check, unresolved }, null, 1));
  if (unresolved.length) {
    // A scene that loses its voice is a hole in the film: it is reported and the run fails, never hidden.
    const line = { count: unresolved.length, scenes: unresolved.map((u) => u.scene).join(", ") };
    console.error(msg("voice.unresolved", line).en);
    console.error(msg("voice.unresolved", line).bn);
  }
  if (r.failed.length || unresolved.length) process.exit(1);
}
