/**
 * Task A4's blind test: the same 60-second documentary paragraph, read by the free narrator's
 * candidate voices through the documentary read, measured and saved. Nothing here is a judgement
 * of taste: a person decides which sounds best. What is measured is what a machine can measure —
 * how much CPU a minute of speech costs, how loud it lands, and how many words a listener
 * (Whisper, render/narrator-hear.py) would mishear.
 *
 *   node render/narrator-bench.mjs [--out docs/missions/proof/narrator] [--models <dir>] [--python python3]
 *        [--ffmpeg ffmpeg] [--workers 1] [--scenes 1] [--only A,F] [--no-hear] [--text <file>]
 *   node render/narrator-bench.mjs --score          # score the samples already made (Whisper, one at a time)
 *
 * Samples are named by letter only (A.mp3, B.mp3, ...), so the owner can listen blind; the key is the
 * table this run prints and writes to results.json. `--scenes N` reads the paragraph N times, which
 * is how the parallel voice is timed without a full film (workers 1 vs 4 on the same work).
 *
 * Synthesis and scoring are separate passes on purpose: Whisper holds its own model in memory, and a
 * benchmark that changes two things at once measures neither.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DELIVERY_PRESETS, ZUPONA_NARRATOR, planNarration } from "../engine/src/narrator.mjs";
import { kokoroPool } from "./narrate.mjs";
import { VOICE_MASTER, masterVoice, measureVoice } from "./narration-master.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * The candidates. Every one is Apache-2.0 (Kokoro's weights and voice styles), so a monetized
 * YouTube channel is allowed; nothing here is a non-commercial model. `read: false` is the control:
 * the same voice as it was before the documentary read and the master (sentence pauses only).
 * @type {{ letter: string, id: string, voice: [string, number][], speed: number, read: boolean, master: boolean }[]}
 */
export const CANDIDATES = [
  { letter: "A", id: "am_michael", voice: [["am_michael", 1]], speed: 0.92, read: true, master: true },
  { letter: "B", id: "am_fenrir", voice: [["am_fenrir", 1]], speed: 0.92, read: true, master: true },
  { letter: "C", id: "am_onyx", voice: [["am_onyx", 1]], speed: 0.92, read: true, master: true },
  { letter: "D", id: "bm_george", voice: [["bm_george", 1]], speed: 0.92, read: true, master: true },
  { letter: "E", id: "bm_fable", voice: [["bm_fable", 1]], speed: 0.92, read: true, master: true },
  { letter: "F", id: "zupona-narrator-1", voice: ZUPONA_NARRATOR.voice.map(/** @returns {[string, number]} */ ([v, w]) => [v, w]), speed: 0.92, read: true, master: true },
  { letter: "G", id: "zupona-narrator-1, before A4", voice: ZUPONA_NARRATOR.voice.map(/** @returns {[string, number]} */ ([v, w]) => [v, w]), speed: 0.92, read: false, master: false },
];

/** ffmpeg to mp3, mono 24 kHz, 96 kbps: a sample the owner can open from GitHub on a phone. */
function encode(ffmpeg, from, to) {
  const r = spawnSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-i", from, "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "96k", to], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffmpeg could not encode ${to}: ${r.stderr.slice(-300)}`);
}

/** How many words a listener would mishear, from render/narrator-hear.py; null when it cannot run. */
function hear(wav, text) {
  const r = spawnSync("python3", [join(HERE, "narrator-hear.py"), wav, "--text", text], { encoding: "utf8", timeout: 600000 });
  if (r.status !== 0) return { wer: /** @type {number | null} */ (null), errors: null, diff: null, note: (r.stderr || "no scorer").slice(-300) };
  try { const j = JSON.parse(r.stdout.trim().split("\n").pop() ?? "{}"); return { wer: j.wer, errors: j.errors, diff: (j.diff ?? []).slice(0, 12) }; } catch { return { wer: /** @type {number | null} */ (null), errors: null, diff: null, note: "unreadable score" }; }
}

const args = /** @type {Record<string, string>} */ ({});
for (let i = 2; i < process.argv.length; i += 2) if (process.argv[i].startsWith("--")) args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1] ?? "true";
const out = args.out ?? join("docs", "missions", "proof", "narrator");
const models = args.models ?? process.env.KOKORO_DIR ?? join(homedir(), ".cache", "zupona", "kokoro");
const python = args.python ?? "python3";
const ffmpeg = args.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg";
const workers = Number(args.workers ?? 1);
const scenes = Math.max(1, Number(args.scenes ?? 1));
const only = args.only ? new Set(args.only.split(",").map((s) => s.trim().toUpperCase())) : null;
const text = readFileSync(args.text ?? join(out, "paragraph.txt"), "utf8").replace(/\s+/g, " ").trim();

const HEAD = "| Sample | Voice | Read | Audio s | CPU s / min | Pace (wpm) | LUFS | True peak | Misheard words |\n|---|---|---|---|---|---|---|---|---|";
/** @param {{ letter: string, voice: string, read: boolean, audioSeconds: number, cpuPerMinute: number | null, wpm: number | null, lufs: number | null, truePeak: number | null, wer: number | null }} r */
const line = (r) => `| ${r.letter} | ${r.voice} | ${r.read ? "A4 chain" : "before A4"} | ${r.audioSeconds} | ${r.cpuPerMinute ?? "—"} | ${r.wpm ?? "—"} | ${r.lufs ?? "—"} | ${r.truePeak ?? "—"} | ${r.wer === null ? "not scored" : `${Math.round(r.wer * 1000) / 10} %`} |`;
/** @param {any} report */
function write(report) {
  // A run of one or two letters adds to the table already made, so a long benchmark can be run in
  // pieces (a runner's time limit, a machine shared with other work) without losing earlier rows.
  /** @type {any[]} */
  let rows = report.rows;
  if (only && existsSync(join(out, "results.json"))) {
    try {
      /** @type {any} */
      const old = JSON.parse(readFileSync(join(out, "results.json"), "utf8"));
      const fresh = new Set(rows.map((r) => r.letter));
      rows = [...old.rows.filter((/** @type {any} */ r) => !fresh.has(r.letter)), ...rows].sort((a, b) => String(a.letter).localeCompare(String(b.letter)));
    } catch { /* an unreadable older table is replaced, never merged blind */ }
  }
  report.rows = rows;
  report.table = `${HEAD}\n${rows.map(line).join("\n")}`;
  writeFileSync(join(out, "results.json"), JSON.stringify(report, null, 1));
  writeFileSync(join(out, "results.md"), `${report.table}\n`);
  console.log(`\n${report.table}`);
}

// ── the scoring pass: one Whisper model, one sample at a time, written back into results.json ──
if ("score" in args) {
  const report = JSON.parse(readFileSync(join(out, "results.json"), "utf8"));
  const done = new Set(report.rows.filter((/** @type {any} */ r) => r.wer !== null && r.wer !== undefined).map((/** @type {any} */ r) => r.letter));
  for (const row of report.rows) {
    if (done.has(row.letter)) continue;
    if (only && !only.has(row.letter)) continue;
    const wav = join(out, "raw", `${row.letter}-S0001.wav`);
    if (!existsSync(wav)) { console.log(`${row.letter}: no take to score`); continue; }
    const s = hear(wav, text);
    Object.assign(row, { wer: s.wer, errors: s.errors, misheard: s.diff });
    console.log(`${row.letter} ${row.voice}: WER ${s.wer === null ? `not scored (${s.note})` : `${Math.round(s.wer * 1000) / 10} %`}`);
    write(report); // a crash in the scorer never loses the scores already taken
  }
  process.exit(0);
}

mkdirSync(out, { recursive: true });
mkdirSync(join(out, "raw"), { recursive: true });
if (spawnSync(ffmpeg, ["-version"], { stdio: "ignore" }).status !== 0) {
  console.error(`No ffmpeg at ${ffmpeg}: the samples cannot be mastered or encoded. Install ffmpeg or pass --ffmpeg.`);
  process.exit(2);
}

/** @type {any} */
const report = { read: "documentary-read-v1", master: VOICE_MASTER, text, scenes, workers, date: new Date().toISOString().slice(0, 10), rows: [] };
const candidates = CANDIDATES.filter((c) => !only || only.has(c.letter));
for (const c of candidates) {
  // A fresh worker per candidate: a model load costs seconds, and a stalled voice from one
  // candidate must not take the next candidate's measurement with it.
  const pool = kokoroPool({ python, model: join(models, ZUPONA_NARRATOR.files.model.name), voices: join(models, ZUPONA_NARRATOR.files.voices.name), workers });
  // A run that only masters, encodes or scores an existing take keeps the timings measured when the
  // take was first made; a resumed take never reports a made-up zero.
  /** @type {any} */
  const before = (() => { try { return JSON.parse(readFileSync(join(out, "results.json"), "utf8")).rows.find((/** @type {any} */ r) => r.letter === c.letter) ?? null; } catch { return null; } })();
  try {
    const plan = planNarration({ lines: Array.from({ length: scenes }, (_, i) => ({ scene: `S${String(i + 1).padStart(4, "0")}`, text })), preset: DELIVERY_PRESETS.cinematic });
    const started = Date.now();
    let seconds = 0;
    let cpu = 0;
    /** @type {string | null} */
    let firstWav = null;
    for (const job of plan.jobs) {
      const wav = join(out, "raw", `${c.letter}-${job.scene}.wav`);
      // A take already made is kept (a benchmark interrupted by a runner's time limit resumes where it stopped).
      if (existsSync(wav) && readFileSync(wav).length > 4096) {
        // Kept from an interrupted run: its length is measured, its CPU time is unknown, not guessed.
        // The take is 24 kHz mono 16-bit PCM: its own byte count is its length (no ffprobe needed).
        seconds += Math.max(0, readFileSync(wav).length - 44) / 2 / 24000;
        if (!firstWav) firstWav = wav;
        continue;
      }
      const r = await pool.speak({
        out: wav,
        voice: c.voice,
        speed: c.speed,
        lang: ZUPONA_NARRATOR.phonemes,
        sentences: job.sentences.map((s) => (c.read
          ? { text: s.said, pauseAfter: s.pauseAfter, clauses: s.clauses.map((x) => ({ text: x.said, speed: (x.speed / DELIVERY_PRESETS.cinematic.speed) * c.speed, pauseAfter: x.pauseAfter })) }
          : { text: s.said, pauseAfter: s.pauseAfter })),
      });
      if (r.error) throw new Error(`${c.letter} ${job.scene}: ${r.error}`);
      seconds += Number(r.seconds ?? 0);
      cpu += Number(r.cpu ?? 0);
      if (!firstWav) firstWav = wav;
    }
    const wallSeconds = (Date.now() - started) / 1000;
    let lufs = null;
    let truePeak = null;
    let mastered = false;
    if (c.master && firstWav) {
      const raw = firstWav;
      const m = await masterVoice({ inFile: raw, outFile: `${raw}.m.wav`, ffmpeg });
      // The take itself is mastered in place, so the scorer hears what a film would use.
      if (m.applied) { writeFileSync(raw, readFileSync(`${raw}.m.wav`)); lufs = m.lufs; truePeak = m.truePeak; mastered = true; }
    }
    if (!lufs && firstWav) { const q = await measureVoice(firstWav, { ffmpeg }); lufs = q?.input_i ?? null; truePeak = q?.input_tp ?? null; }
    if (firstWav) encode(ffmpeg, firstWav, join(out, `${c.letter}.mp3`));
    const words = text.split(/\s+/).length * scenes;
    const score = args["no-hear"] || !firstWav ? { wer: /** @type {number | null} */ (null), errors: null, diff: null } : hear(/** @type {string} */ (firstWav), text);
    report.rows.push({
      letter: c.letter, voice: c.id, read: c.read, master: mastered, speed: c.speed, words,
      audioSeconds: Math.round(seconds * 10) / 10,
      wallSeconds: cpu > 0 ? Math.round(wallSeconds * 10) / 10 : (before?.wallSeconds ?? null),
      cpuSeconds: cpu > 0 ? Math.round(cpu * 10) / 10 : (before?.cpuSeconds ?? null),
      cpuPerMinute: seconds > 0 && cpu > 0 ? Math.round((cpu / (seconds / 60)) * 10) / 10 : (before?.cpuPerMinute ?? null),
      wpm: seconds > 0 ? Math.round(words / (seconds / 60)) : null,
      lufs, truePeak, wer: score.wer, errors: score.errors, misheard: score.diff,
      sample: `${c.letter}.mp3`, workers,
    });
    write(report);
  } finally {
    pool.close();
  }
}
console.log(`\nResults: ${join(out, "results.md")}\nSamples: ${join(out, "<letter>.mp3")}`);
