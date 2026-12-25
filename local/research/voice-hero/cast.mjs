/**
 * The director's method: a studio records a line several times and keeps the best reading. Every take of the passage is read once per seed
 * with one voice; score.py marks them and pick.py keeps the best reading of each line.
 *   node cast.mjs <reference.flac> <tempo of the reference, e.g. 0.8> <passage> <seeds, e.g. 42,143> <out folder>   (DOC_VOICE_BIN, DOC_VOICE_MODEL)
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { documentaryTakes, REFERENCE_TEXT, takeCap } from "../../../render/documentary-voice.mjs";

const [ref, tempo, passage, seeds, out] = process.argv.slice(2);
const bin = process.env.DOC_VOICE_BIN ?? "", model = process.env.DOC_VOICE_MODEL ?? "";
mkdirSync(out, { recursive: true });
/** @param {string} cmd @param {string[]} args */
const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", timeout: 600_000, maxBuffer: 1 << 25, stdio: ["ignore", "pipe", "pipe"] });
const base = ["-d", model, "-l", "English", "--int8", "-j", "4"];
run("ffmpeg", ["-v", "error", "-y", "-i", ref, "-af", `rubberband=tempo=${tempo}:formant=preserved`, "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", "ref.wav"]);
run(bin, [...base, "--ref-audio", "ref.wav", "--ref-text", REFERENCE_TEXT, "--save-voice", "voice.qvoice"]);
const takes = documentaryTakes(readFileSync(passage, "utf8"));
writeFileSync(`${out}/takes.json`, JSON.stringify(takes, null, 1));
for (const seed of seeds.split(",")) for (const [i, t] of takes.entries()) {
  const file = `${out}/s${seed}-t${String(i).padStart(2, "0")}.wav`;
  try { run(bin, [...base, "--load-voice", "voice.qvoice", "--seed", seed, "--max-duration", String(takeCap(t.text)), "--text", t.text, "-o", file]); }
  catch (e) { console.log(`FAILED ${file}`, String(e).slice(0, 200)); continue; }
  console.log(file);
}
