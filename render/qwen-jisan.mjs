/** Text→Voice signature narrator. This engine has no film alignment API; Voiceover→Film transcribes its MP3 normally. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { paragraphsOf } from "./text-voice.mjs";

const MAX_WORDS = 80;
const TARGET_WPM = 173;
const words = (s) => s.trim().split(/\s+/).filter(Boolean);
/** @param {string} text */
export function qwenTakes(text) {
  return paragraphsOf(text, MAX_WORDS).flatMap((p) => {
    const w = words(p), parts = [];
    for (let i = 0; i < w.length; i += MAX_WORDS) parts.push(w.slice(i, i + MAX_WORDS).join(" "));
    return parts;
  });
}
/** Slow an unexpectedly fast take without changing pitch; do not speed up an already relaxed take. @param {number} count @param {number} seconds */
export function qwenRate(count, seconds) {
  if (!(count > 0 && Number.isFinite(seconds) && seconds > 0)) throw new Error("Invalid take duration");
  const pace = count * 60 / seconds;
  if (count >= 15 && (pace < 80 || pace > 300)) throw new Error(`Unexpected speech rate: ${Math.round(pace)} WPM`);
  return Math.max(.65, Math.min(1, TARGET_WPM / pace));
}
/** @param {string} cmd @param {string[]} args */
const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", timeout: 300_000, maxBuffer: 16 * 1024 * 1024 });
/** @param {{text: string, out: string, bin: string, model: string}} opts */
export function renderJisan(opts) {
  const takes = qwenTakes(opts.text);
  if (!takes.length || words(opts.text).length > 6000) throw new Error("Text is empty or over 6000 words");
  const work = mkdtempSync(join(tmpdir(), "zupona-qwen-"));
  try {
    const ref = join(work, "reference.wav"), embedding = join(work, "jisan.bin");
    // This is entirely synthetic, not an external person's voice. Original MP3 is preserved.
    run("ffmpeg", ["-v", "error", "-y", "-i", fileURLToPath(new URL("./voices/jisan-qwen-reference.mp3", import.meta.url)), "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", ref]);
    const files = [];
    for (let i = 0; i < takes.length; i++) {
      const raw = join(work, `${i}-raw.wav`), out = join(work, `${i}.wav`), text = takes[i];
      const source = i === 0 ? ["--ref-audio", ref, "--save-voice", embedding] : ["--load-voice", embedding];
      run(opts.bin, ["-d", opts.model, "-l", "English", ...source, "--xvector-only", "--int8", "-j", "4", "--seed", "42", "--max-duration", "65", "--text", text, "-o", raw]);
      const seconds = Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", raw]));
      if (seconds >= 64.9) throw new Error("Qwen take reached the duration cap");
      const rate = qwenRate(words(text).length, seconds);
      run("ffmpeg", ["-v", "error", "-y", "-i", raw, "-af", `atempo=${rate}`, "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", out]);
      files.push(`file '${i}.wav'`);
      console.log(`Qwen Jisan take ${i + 1}/${takes.length}: ${words(text).length} words, ${seconds.toFixed(2)} s, rate ${rate.toFixed(3)}`);
    }
    const list = join(work, "takes.txt"); writeFileSync(list, files.join("\n") + "\n");
    run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "1", "-i", list, "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", resolve(opts.out)]);
  } finally { rmSync(work, { recursive: true, force: true }); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input, out] = process.argv.slice(2);
  const bin = process.env.QWEN_JISAN_BIN, model = process.env.QWEN_JISAN_MODEL;
  if (!input || !out || !bin || !model) throw new Error("Qwen Jisan: input, output and pinned engine setup are required");
  renderJisan({text: readFileSync(input,"utf8"), out, bin, model});
}
