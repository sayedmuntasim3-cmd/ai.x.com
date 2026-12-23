/**
 * The daily film's voice: the free Zupona narrator (Kokoro-82M, render/narrate.mjs) reads the script
 * (render/daily-script.mjs) paragraph by paragraph, with the topic's pronunciation list, and the takes
 * are joined into one MP3, the recording the voiceover pipeline makes the film from.
 *
 *   node render/daily-voice.mjs --run run/ --topic <id> --out narration.mp3 [--narrator <id>] [--python python3] [--models <dir>]
 * --narrator (or the ZUPONA_NARRATOR environment variable) picks the voice: zupona-narrator-2 (default, young male), zupona-narrator-1 (older male) or
 * zupona-narrator-f1, the studio's own female narrator (engine/src/narrator.mjs NARRATORS).
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dailyTopic } from "../worker/daily-film.mjs";
import { defaultWorkers, kokoroPool, modelFiles, narrate } from "./narrate.mjs";
import { parseArgs } from "./voice-runner.mjs";

/** Silence between paragraphs and, longer, between parts of the film (seconds). */
export const PARAGRAPH_GAP = 0.35;
export const PART_GAP = 1.2;

/**
 * The narrator's lines (one scene a paragraph) and where each part of the film begins.
 * @param {{ chapters: { text: string }[] }} script
 */
export function scriptLines(script) {
  /** @type {{ scene: string, text: string, partStart: boolean }[]} */
  const lines = [];
  script.chapters.forEach((ch) => {
    ch.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).forEach((text, i) => lines.push({ scene: `SC${String(lines.length + 1).padStart(4, "0")}`, text, partStart: i === 0 }));
  });
  return lines;
}

/**
 * The ffmpeg concat list: every take, with a gap of silence before each one but the first.
 * @param {{ scene: string, partStart: boolean }[]} lines @param {string} dir @param {Set<string>} [have] scenes with a take
 */
export function concatList(lines, dir, have) {
  const out = [];
  for (const [i, l] of lines.entries()) {
    if (have && !have.has(l.scene)) continue;
    if (i > 0) out.push(`file '${join(dir, l.partStart ? "gap-part.wav" : "gap.wav")}'`);
    out.push(`file '${join(dir, `${l.scene}.wav`)}'`);
  }
  return `${out.join("\n")}\n`;
}

/** @param {string[]} args */
function ffmpeg(args) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr.slice(-400)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = parseArgs(["voice", ...process.argv.slice(2)]);
  const topic = dailyTopic(String(a.topic ?? ""));
  // A written film (docs/first-film/<id>/script.json) is narrated from its own file, not from a topic:
  // the first film's words are the owner's, and the narrator must read exactly those.
  const written = typeof a.script === "string" ? resolve(a.script) : null;
  if ((!topic && !written) || typeof a.run !== "string" || typeof a.out !== "string") { console.error("Usage: node render/daily-voice.mjs --run run/ --topic <id> --out narration.mp3\n       node render/daily-voice.mjs --run run/ --script docs/first-film/<id>/script.json --out narration.mp3"); process.exit(2); }
  const t0 = Date.now();
  const files = await modelFiles(typeof a.models === "string" ? a.models : process.env.KOKORO_DIR ?? join(homedir(), ".cache", "zupona", "kokoro"));
  if (!files.ok) { console.error(`BLOCK: ${files.error?.en}`); process.exit(1); }
  const script = JSON.parse(readFileSync(written ?? join(a.run, "script.json"), "utf8"));
  // Hard names: the topic's list plus the script's own, so a written film carries its pronunciations with it.
  const lexicon = [...(topic?.lexicon ?? []), ...(script.lexicon ?? [])];
  const lines = scriptLines(script);
  const dir = join(a.run, "narration");
  const worker = kokoroPool({ python: typeof a.python === "string" ? a.python : "python3", model: /** @type {string} */ (files.model), voices: /** @type {string} */ (files.voices), workers: typeof a.workers === "string" ? Number(a.workers) : defaultWorkers() });
  const r = await narrate({ lines, outDir: dir, versionId: "en-US", contentType: "documentary", narrator: (typeof a.narrator === "string" && a.narrator) || process.env.ZUPONA_NARRATOR || undefined, style: typeof a.style === "string" && a.style ? a.style : undefined, lexicon, worker, chapterStarts: (script.parts ?? []).map((/** @type {any} */ p) => p?.lastScene ?? p?.scenes?.[p.scenes.length - 1]).filter((/** @type {any} */ s) => typeof s === "string"), log: (l) => console.log(l) });
  if (r.blocked) { console.error(`BLOCK: ${r.blocked.en}`); process.exit(1); }
  const have = new Set(r.takes.map((t) => t.scene));
  if (r.failed.length > lines.length * 0.05 || !have.size) { console.error(`BLOCK: the narrator failed on ${r.failed.length} of ${lines.length} paragraphs: ${r.failed.slice(0, 2).map((f) => f.error).join("; ")}`); process.exit(1); }
  ffmpeg(["-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", String(PARAGRAPH_GAP), "-c:a", "pcm_s16le", join(dir, "gap.wav")]);
  ffmpeg(["-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", String(PART_GAP), "-c:a", "pcm_s16le", join(dir, "gap-part.wav")]);
  writeFileSync(join(dir, "concat.txt"), concatList(lines, resolve(dir), have));
  ffmpeg(["-f", "concat", "-safe", "0", "-i", join(dir, "concat.txt"), "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k", a.out]);
  const seconds = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", a.out], { encoding: "utf8" }).stdout.trim());
  const report = { film: written ? (script.id ?? written) : topic?.id, paragraphs: lines.length, recorded: r.recorded, failed: r.failed, seconds: Math.round(seconds), minutes: Math.round(seconds / 6) / 10, wpm: Math.round(lines.reduce((n, l) => n + l.text.split(/\s+/).filter(Boolean).length, 0) / (seconds / 60)), lexicon, check: r.check, narrateMinutes: Math.round((Date.now() - t0) / 6000) / 10 };
  writeFileSync(join(a.run, "daily-voice.json"), JSON.stringify(report, null, 1));
  console.log(`narration: ${report.minutes} min, ${report.wpm} words a minute, ${r.recorded} paragraphs, ${r.failed.length} failed, made in ${report.narrateMinutes} min`);
}
