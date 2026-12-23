/**
 * The Voice page's ranking (18 Dec 2026): every candidate voice reads the same 60 seconds
 * (the opening of docs/voices/v2/11-johnstown-flood-v2.txt), mastered the way a film is, and the sample is
 * measured: (a) Whisper small.en word error rate (render/narrator-hear.py), (b) pitch movement and median
 * pitch (librosa pyin, 10th-90th percentile in semitones; flat = robotic), (c) pace in words a minute,
 * (d) clipping and artifacts (peak, loudness). Nothing here is taste: the table is what the machine hears.
 *
 *   node render/voice-library-bench.mjs --out <dir> [--only female-A,male-L,zupona-narrator-f1] [--python python3] [--models <dir>]
 *   node render/voice-library-bench.mjs --out <dir> --score     # measure the samples already made
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isAllrounder } from "../engine/src/allrounder-voice.mjs";
import { NARRATORS } from "../engine/src/narrator.mjs";
import { CANDIDATE_VOICES } from "../engine/src/voice-candidates.mjs";
import { kokoroPool, modelFiles, narrate } from "./narrate.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const TEXT = join(HERE, "..", "docs", "voices", "v2", "11-johnstown-flood-v2.txt");

/** The 60-second passage: the opening paragraphs, about 165 words. */
export function passage() {
  return readFileSync(TEXT, "utf8").split(/\n\s*\n/).slice(0, 4).map((p) => p.trim()).filter(Boolean);
}

/** The pool: the studio's own narrators and the candidates, by id. */
export const POOL = [...Object.values(NARRATORS).filter((v) => !isAllrounder(v.id)), ...CANDIDATE_VOICES];

/** What a score needs to pass, and how the rest is ranked (docs/VOICE_SYSTEM.md, "The voice library"). */
export const GATES = { maxWer: 0.06, minPitchMovement: 7, minWpm: 140, maxWpm: 160, maxPeakDb: -1, lufsTarget: -16, lufsTolerance: 1.5 };

/**
 * Pass or fail with the reasons, and a score for the passing ones: pitch movement (lively, not flat) counts most,
 * then word accuracy, then how close the pace sits to 150 wpm.
 * @param {{ wer: number, pitchMovement: number, wpm: number, peakDb: number, lufs: number }} m
 */
export function judgeVoice(m) {
  const fails = [];
  if (m.wer > GATES.maxWer) fails.push(`WER ${(m.wer * 100).toFixed(1)}% > ${GATES.maxWer * 100}%`);
  if (m.pitchMovement < GATES.minPitchMovement) fails.push(`pitch movement ${m.pitchMovement.toFixed(1)} st < ${GATES.minPitchMovement}`);
  if (m.wpm < GATES.minWpm || m.wpm > GATES.maxWpm) fails.push(`pace ${m.wpm.toFixed(0)} wpm outside ${GATES.minWpm}-${GATES.maxWpm}`);
  if (m.peakDb > GATES.maxPeakDb) fails.push(`peak ${m.peakDb.toFixed(1)} dBFS (clipping risk)`);
  if (Math.abs(m.lufs - GATES.lufsTarget) > GATES.lufsTolerance) fails.push(`loudness ${m.lufs.toFixed(1)} LUFS`);
  const score = Math.round((m.pitchMovement * 6 + (1 - Math.min(1, m.wer / GATES.maxWer)) * 25 + (1 - Math.min(1, Math.abs(m.wpm - 150) / 10)) * 25) * 10) / 10;
  return { pass: fails.length === 0, fails, score };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = /** @type {Record<string, string>} */ ({});
  const flags = new Set();
  for (let i = 2; i < process.argv.length; i += 1) {
    if (process.argv[i] === "--score") flags.add("score");
    else { a[process.argv[i].replace(/^--/, "")] = process.argv[i + 1]; i += 1; }
  }
  if (!a.out) { console.error("Usage: node render/voice-library-bench.mjs --out <dir> [--only a,b] [--python python3] [--models <dir>] [--score]"); process.exit(2); }
  const out = resolve(a.out);
  mkdirSync(out, { recursive: true });
  const only = a.only ? a.only.split(",") : POOL.map((v) => v.id);
  const lines = passage().map((text, i) => ({ scene: `SC${String(i + 1).padStart(4, "0")}`, text }));
  const files = await modelFiles(a.models ?? process.env.KOKORO_DIR ?? join(homedir(), ".cache", "zupona", "kokoro"));
  if (!files.ok) { console.error(files.error?.en); process.exit(2); }
  const python = a.python ?? "python3";
  if (!flags.has("score")) {
    for (const id of only) {
      const voice = POOL.find((v) => v.id === id);
      if (!voice) { console.error(`unknown voice ${id}`); continue; }
      const dir = join(out, id);
      if (existsSync(join(dir, "sample.mp3"))) continue;
      const pool = kokoroPool({ python, model: /** @type {string} */ (files.model), voice: undefined, voices: /** @type {string} */ (files.voices), workers: 2 });
      const r = await narrate({ lines, outDir: dir, narrator: /** @type {any} */ (voice), worker: pool, log: () => {} });
      if (r.blocked || r.failed.length) { console.error(`${id}: failed`, r.blocked?.en ?? r.failed); continue; }
      const list = lines.flatMap((l, i) => [...(i ? [`file '${join(dir, "gap.wav")}'`] : []), `file '${join(dir, `${l.scene}.wav`)}'`]).join("\n");
      spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "0.4", "-c:a", "pcm_s16le", join(dir, "gap.wav")]);
      writeFileSync(join(dir, "concat.txt"), `${list}\n`);
      spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", join(dir, "concat.txt"), "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k", join(dir, "sample.mp3")]);
      console.log(`${id}: made`);
    }
  }
  const results = [];
  for (const id of only) {
    const mp3 = join(out, id, "sample.mp3");
    if (!existsSync(mp3)) continue;
    const r = spawnSync(python, [join(HERE, "voice-library-measure.py"), mp3, TEXT, "4"], { encoding: "utf8" });
    if (r.status !== 0) { console.error(`${id}: measure failed ${r.stderr.slice(-300)}`); continue; }
    const m = JSON.parse(r.stdout.trim().split("\n").pop() ?? "{}");
    results.push({ id, ...m, ...judgeVoice(m) });
    console.log(id, JSON.stringify(results[results.length - 1]));
  }
  writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 1));
}
