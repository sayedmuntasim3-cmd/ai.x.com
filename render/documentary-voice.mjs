/**
 * The documentary voice (owner's pick, 24 Dec 2026): Text → Voice only; Voiceover → Film transcribes its MP3 like any upload.
 * Qwen3-TTS 1.7B Base continues the designed reference (render/voices/documentary-reference.flac) with its words, so every
 * take keeps that voice and its way of reading. The reading speed is never changed afterwards.
 * Every take is checked: its pace, its length and, heard back by a recogniser, its words. A take that fails is made again with another
 * seed (at most ROUNDS times) and the best one is kept; a take nobody could understand stops the voice instead of shipping.
 *
 * Every studio voice made this way is one reference recording of the same words (referenceFile): zupona-documentary is Victor (New Documentary until 31 Dec 2026).
 *
 *   node render/documentary-voice.mjs text.txt narration.mp3 [voice id]    (DOC_VOICE_MODEL: documentary-voice-setup.sh)
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { paragraphsOf } from "./text-voice.mjs";

/** The words of the reference recording; the engine needs them to continue it. */
export const REFERENCE_TEXT = "At four in the morning, the water reached the top of the wall. The night watchman saw it first. He picked up the telephone, and then... he waited. Because nobody had ever told him who to call.";
// The approved sample was read in takes of 27-38 words, so takes stay near that. A wrong word also costs less to read again.
// Take length does not change the pace (measured: 177 words a minute in takes of 55, 175 in takes of 40, same text).
const MAX_WORDS = 40, ROUNDS = 3, SEED = 42, MAX_TEXT_WORDS = 6000;
/** Silence after a take, seconds: a new paragraph, and a cut inside one long paragraph. */
const PARAGRAPH_GAP = 0.7, INNER_GAP = 0.5;
/**
 * A take above RETRY is made again; the best take above BLOCK, with more than one wrong word, stops the voice, unless it SOUNDS the same:
 * 31 Dec 2026, the owner's "Assalamu alaikum" was read well, heard as "As-salamu alaykum" and thrown away twice for its spelling.
 * LAST_TRIES: a take that would still stop the voice gets this many more seeds, so one line does not throw away hours of good work.
 */
const RETRY = 0.08, BLOCK = 0.3, SOUNDS_SAME = 0.8, LAST_TRIES = 2;

/** @param {string} s */
const words = (s) => s.trim().split(/\s+/).filter(Boolean);
/**
 * The text as takes of at most MAX_WORDS words, cut at sentence ends (a longer sentence at a comma where it can), every word kept.
 * @param {string} text @returns {{ text: string, gap: number }[]}
 */
export function documentaryTakes(text) {
  return text.replace(/\r\n?/g, "\n").split(/\n\s*\n/).filter((p) => p.trim()).flatMap((p) => {
    const parts = paragraphsOf(p, MAX_WORDS).flatMap((s) => {
      const out = []; let w = words(s);
      while (w.length > MAX_WORDS) {
        let cut = MAX_WORDS;
        for (let i = MAX_WORDS; i > 15; i -= 1) if (/[,;:]$/.test(w[i - 1])) { cut = i; break; }
        out.push(w.slice(0, cut).join(" ")); w = w.slice(cut);
      }
      return [...out, w.join(" ")];
    });
    return parts.map((t, i) => ({ text: t, gap: i === parts.length - 1 ? PARAGRAPH_GAP : INNER_GAP }));
  });
}
/** How wrong a take is: its word error rate, or 1 when its length cannot be a reading of the text. @param {string} text @param {number} seconds @param {number} wer */
export function takeFault(text, seconds, wer) {
  const n = words(text).length, wpm = n * 60 / seconds;
  if (!(seconds > 0) || (n >= 8 && (wpm < 85 || wpm > 235)) || (n < 8 && seconds > 9)) return 1;
  return Math.min(1, wer);
}
/**
 * Must this take stop the voice? One wrong word never does: the recogniser cannot spell every name, and in "The Atchafalaya." that one name is half the take (25 Dec 2026).
 * @param {string} text @param {number} seconds @param {{ wer: number, wrong: number, close?: number }} heard  close: how alike the letters are, 0-1
 */
export const unreadable = (text, seconds, heard) => takeFault(text, seconds, 0) === 1 || (heard.wer > BLOCK && heard.wrong > 1 && (heard.close ?? 0) < SOUNDS_SAME);
/** The longest a take may run, seconds (about 75 words a minute): a take that never ends is stopped there. @param {string} text */
export const takeCap = (text) => Math.ceil(5 + words(text).length * 0.8);

/** A voice's designed reference recording; every one reads REFERENCE_TEXT. @param {string} id e.g. "zupona-documentary" */
export function referenceFile(id) {
  const name = /^zupona-([a-z]+)$/.exec(id)?.[1];
  const file = name ? fileURLToPath(new URL(`./voices/${name}-reference.flac`, import.meta.url)) : "";
  if (!file || !existsSync(file)) throw new Error(`No reference recording for the voice "${id}"`);
  return file;
}

/** @param {string} cmd @param {string[]} args @param {number} [timeout] */
const run = (cmd, args, timeout = 600_000) => execFileSync(cmd, args, { encoding: "utf8", timeout, maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });

/** @param {{ text: string, out: string, model: string, voice?: string, python?: string }} o */
export function renderDocumentary(o) {
  const takes = documentaryTakes(o.text);
  if (!takes.length || words(o.text).length > MAX_TEXT_WORDS) throw new Error(`Text is empty or over ${MAX_TEXT_WORDS} words`);
  const reference = referenceFile(o.voice || "zupona-documentary");
  const here = (/** @type {string} */ p) => fileURLToPath(new URL(p, import.meta.url));
  const work = mkdtempSync(join(tmpdir(), "zupona-documentary-"));
  const wav = ["-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le"];
  const t0 = Date.now();
  try {
    const ref = join(work, "reference.wav"), python = o.python ?? "python3";
    run("ffmpeg", ["-v", "error", "-y", "-i", reference, ...wav, ref]);
    /** @type {{ fault: number, file: string, stop: boolean, heard: string }[]} */
    const best = takes.map(() => ({ fault: 2, file: "", stop: true, heard: "" }));
    let todo = takes.map((_, i) => i);
    for (let round = 0; round < ROUNDS + LAST_TRIES && todo.length; round += 1) {
      const jobs = join(work, "make.json");
      writeFileSync(jobs, JSON.stringify({ model: resolve(o.model), ref, refText: REFERENCE_TEXT, seed: SEED + round * 101, takes: todo.map((i) => ({ text: takes[i].text, seconds: takeCap(takes[i].text), wav: join(work, `${i}-${round}.wav`) })) }));
      execFileSync(python, [here("./documentary-voice-make.py"), jobs], { timeout: 330 * 60_000, stdio: ["ignore", "inherit", "inherit"] });
      const made = todo.map((i) => {
        const file = join(work, `${i}-${round}.wav`), cap = takeCap(takes[i].text);
        const seconds = Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]));
        console.log(`take ${i + 1}/${takes.length}${round ? ` again (${round})` : ""}: ${words(takes[i].text).length} words, ${seconds.toFixed(1)} s, ${Math.round((Date.now() - t0) / 1000)} s so far`);
        return { i, file, seconds: seconds >= cap - 0.1 ? 0 : seconds };
      });
      const list = join(work, "hear.json");
      writeFileSync(list, JSON.stringify(made.map((m) => ({ wav: m.file, text: takes[m.i].text }))));
      const heard = JSON.parse(run(python, [here("./documentary-voice-hear.py"), list], 60 * 60_000).trim().split("\n").at(-1) ?? "[]");
      made.forEach((m, k) => {
        const fault = takeFault(takes[m.i].text, m.seconds, heard[k].wer), stop = unreadable(takes[m.i].text, m.seconds, heard[k]);
        if (fault < best[m.i].fault || (best[m.i].stop && !stop)) best[m.i] = { fault, file: m.file, stop, heard: heard[k].heard };
      });
      todo = todo.filter((i) => round + 1 < ROUNDS ? best[i].fault > RETRY : best[i].stop);
      if (todo.length) console.log(`round ${round + 1}: ${todo.length} of ${takes.length} takes heard with mistakes (${todo.map((i) => `${i + 1}: ${best[i].fault} "${best[i].heard.slice(0, 60)}"`).join(", ")})`);
    }
    const bad = best.findIndex((b) => b.stop);
    if (bad >= 0) throw new Error(`BLOCK: part ${bad + 1} of the text could not be read clearly: "${takes[bad].text.slice(0, 80)}"`);
    const list = takes.map((t, i) => {
      const file = `take-${i}.wav`;
      // The engine leaves a little silence at the ends; it is trimmed so the pause between takes is the one set here.
      run("ffmpeg", ["-v", "error", "-y", "-i", best[i].file, "-af", `silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,areverse,apad=pad_dur=${i === takes.length - 1 ? 0.4 : t.gap}`, ...wav, join(work, file)]);
      return `file '${file}'`;
    });
    writeFileSync(join(work, "takes.txt"), `${list.join("\n")}\n`);
    run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "1", "-i", join(work, "takes.txt"), "-af", "highpass=f=55", "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", resolve(o.out)]);
    const seconds = Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", resolve(o.out)]));
    console.log(JSON.stringify({ takes: takes.length, seconds: Math.round(seconds), wpm: Math.round(words(o.text).length * 60 / seconds), worstFault: Math.max(...best.map((b) => b.fault)), madeInSeconds: Math.round((Date.now() - t0) / 1000) }));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input, out, voice] = process.argv.slice(2);
  const model = process.env.DOC_VOICE_MODEL;
  if (!input || !out || !model) { console.error("Usage: DOC_VOICE_MODEL=... node render/documentary-voice.mjs text.txt narration.mp3 [voice id]"); process.exit(2); }
  try { renderDocumentary({ text: readFileSync(input, "utf8"), out, model, voice, python: process.env.DOC_VOICE_PYTHON }); }
  catch (e) { const m = e instanceof Error ? e.message : String(e); console.error(m.startsWith("BLOCK:") ? m : `BLOCK: ${m.slice(0, 400)}`); process.exit(1); }
}
