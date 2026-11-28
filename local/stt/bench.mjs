/**
 * Which free faster-whisper model is accurate enough, and fast enough, for a
 * 40-minute voice on a GitHub runner: measured, not guessed.
 *
 *   node local/stt/bench.mjs --audio narration/SAMPLE.wav --text "<what the narrator said>"
 *        [--models base.en,small.en,distil-large-v3,large-v3-turbo] [--out bench]
 *
 * The clip is generated once by render/narrate.mjs from a known text (so the
 * reference is exact), then every model transcribes the same audio. For each
 * model the script writes the word error rate (local/stt/wer.mjs), the seconds
 * it took, and what that means for a 40-minute voice. bench.json is the record;
 * bench.md is the table.
 *
 * `--listen` skips the models and only scores saved transcripts (a re-run with
 * a different reference costs nothing).
 */
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { benchTable, wordErrorRate } from "./wer.mjs";

const run = promisify(execFile);

/** The four candidates: the smallest accurate one, the balanced one, and the two large ones. */
export const CANDIDATES = Object.freeze(["base.en", "small.en", "distil-large-v3", "large-v3-turbo"]);

/** A 40-minute film's voice is the budget the task sets. */
export const FILM_MINUTES = 40;
/** The task's ceiling: speech-to-text may take 15 minutes of a runner for that voice. */
export const BUDGET_SECONDS = 15 * 60;

/**
 * One model on one clip: seconds and word error rate.
 * @param {{ audio: string, text: string, model: string, python?: string, out: string, minutes?: number }} o
 */
export async function benchModel(o) {
  const wordsFile = join(o.out, `${o.model.replace(/[^\w.-]+/g, "-")}.json`);
  const started = process.hrtime.bigint();
  await run(o.python ?? process.env.ZUPONA_PYTHON ?? "python3", [
    "-I", new URL("./transcribe.py", import.meta.url).pathname, o.audio,
    "--engine", "faster-whisper", "--model", o.model, "--language", "en", "--out", wordsFile,
  ], { maxBuffer: 1 << 24, timeout: 3 * 3600 * 1000, env: { ...process.env, ZUPONA_STT_BATCH: process.env.ZUPONA_STT_BATCH ?? "8" } });
  const seconds = Number(process.hrtime.bigint() - started) / 1e9;
  const heard = JSON.parse(await readFile(wordsFile, "utf8"));
  const scored = wordErrorRate(o.text, heard.words.map((/** @type {any} */ w) => w.text).join(" "));
  const minutesOfAudio = o.minutes ?? Number(heard.durationSeconds ?? 0) / 60;
  return { model: o.model, seconds: Math.round(seconds * 10) / 10, minutesOfAudio, ...scored, wordsFile };
}

/**
 * The model to ship: the lowest word error rate whose 40-minute time is inside
 * the budget. A model outside the budget is never chosen, however accurate.
 * @param {{ model: string, wer: number, seconds: number, minutesOfAudio: number }[]} rows
 */
export function chooseModel(rows) {
  const inside = rows.map((r) => ({ ...r, film: r.minutesOfAudio ? (r.seconds / (r.minutesOfAudio * 60)) * FILM_MINUTES : Infinity }))
    .filter((r) => r.film <= BUDGET_SECONDS);
  if (!inside.length) return { model: null, reason: "no model finished a 40-minute voice inside 15 minutes on this machine" };
  inside.sort((a, b) => a.wer - b.wer || a.film - b.film);
  const best = inside[0];
  return { model: best.model, reason: `lowest word error rate (${Math.round(best.wer * 1000) / 10}%) among the models that keep a 40-minute voice under 15 minutes (about ${best.film.toFixed(1)} min)` };
}

/** @param {string[]} argv */
function parseArgs(argv) {
  /** @type {Record<string, string>} */
  const o = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) o[a.slice(2)] = "yes";
    else { o[a.slice(2)] = next; i += 1; }
  }
  return o;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const out = args.out ?? "bench";
  await mkdir(out, { recursive: true });
  if (args.listen) {
    // Score transcripts already on disk: the reference text is the only input that can change.
    const text = await readFile(args.text, "utf8");
    const rows = [];
    for (const file of await readdir(out)) {
      if (!file.endsWith(".json") || file === "bench.json") continue;
      const heard = JSON.parse(await readFile(join(out, file), "utf8"));
      const seconds = Number(heard.benchSeconds ?? 0);
      const minutesOfAudio = Number(heard.durationSeconds ?? 0) / 60;
      rows.push({ model: heard.model, seconds, minutesOfAudio, ...wordErrorRate(String(text), heard.words.map((/** @type {any} */ w) => w.text).join(" ")), wordsFile: join(out, file) });
    }
    console.log(benchTable(rows));
    return;
  }
  if (!args.audio || !args.text) throw new Error('Usage: node local/stt/bench.mjs --audio <wav> --text "<what was said>" [--models a,b] [--out bench]');
  const text = /\.txt$/.test(args.text) ? await readFile(args.text, "utf8") : args.text;
  const models = String(args.models ?? CANDIDATES.join(",")).split(",").map((m) => m.trim()).filter(Boolean);
  const rows = [];
  for (const model of models) {
    process.stdout.write(`${model}: transcribing…\n`);
    try {
      rows.push(await benchModel({ audio: args.audio, text, model, out, python: args.python }));
    } catch (error) {
      // A model that cannot load here is named, not hidden: the table says why it is missing.
      rows.push({ model, seconds: 0, minutesOfAudio: 0, wer: NaN, errors: 0, words: 0, failed: String(/** @type {any} */ (error).stderr || /** @type {any} */ (error).message).slice(-300) });
    }
  }
  const ok = rows.filter((/** @type {any} */ r) => !r.failed);
  const pick = ok.length ? chooseModel(/** @type {any} */ (ok)) : { model: null, reason: "every model failed" };
  const table = benchTable(/** @type {any} */ (ok), { pick: pick.model ?? undefined, reason: pick.reason });
  await writeFile(join(out, "bench.json"), JSON.stringify({ audio: args.audio, reference: text.slice(0, 4000), rows, pick, budgetSeconds: BUDGET_SECONDS, filmMinutes: FILM_MINUTES }, null, 1));
  await writeFile(join(out, "bench.md"), table + "\n");
  console.log(table);
  for (const r of rows.filter((/** @type {any} */ x) => x.failed)) console.log(`\n${r.model} did not run: ${/** @type {any} */ (r).failed}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
