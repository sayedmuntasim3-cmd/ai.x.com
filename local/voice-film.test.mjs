import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { tokenizeArabic } from "../engine/src/arabic.mjs";
import { AYAH_COUNTS, ayahText, buildQuranIndex } from "../engine/src/quran.mjs";
import { cutSlice, hasFfmpeg, intake, parseArgs, parseSlice, pictures, resumeState, retakeRecording, runSignature, sliceWords, speechToTextNameArgs, voiceReport, teaserRecording } from "./voice-film.mjs";

const tanzilIndex = buildQuranIndex(JSON.parse(readFileSync(new URL("../engine/data/quran/tanzil-quran-simple-1.0.2.json", import.meta.url), "utf8")));

/** An ayah's words as recited (the basmala before ayah 1 is not part of it). @param {number} surah @param {number} ayah */
function recited(surah, ayah) {
  const text = ayahText(tanzilIndex, surah, ayah) ?? "";
  const words = text.split(/\s+/);
  return ayah === 1 && surah !== 1 && surah !== 9 && tokenizeArabic(words.slice(0, 4).join(" ")).join(" ") === "بسم الله الرحمن الرحيم" ? words.slice(4).join(" ") : text;
}

const ffmpeg = await hasFfmpeg();

test("event-name hotwords are sent only to known English narration, never Arabic or auto-detected audio", () => {
  const names = { prompt: "Names in this recording: Conemaugh, Unger.", hotwords: "Conemaugh Unger" };
  assert.deepEqual(speechToTextNameArgs({ engine: "faster-whisper", language: "en", names }), ["--prompt", names.prompt, "--hotwords", names.hotwords]);
  assert.deepEqual(speechToTextNameArgs({ engine: "faster-whisper", language: "en-US", names }), ["--prompt", names.prompt, "--hotwords", names.hotwords]);
  for (const opts of [
    { engine: "faster-whisper", language: "ar", names },
    { engine: "faster-whisper", language: undefined, names },
    { engine: "faster-whisper", language: "en", model: "tarteel-quran", names },
    { engine: "pocketsphinx", language: "en", names },
  ]) assert.deepEqual(speechToTextNameArgs(opts), [], JSON.stringify(opts));
});


test("a re-run reads the stages the earlier run finished, and never asks the brain for them again", async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-resume-"));
  const about = { audio: "a.mp3", bytes: 1000, topic: "The bridge", kind: "narration", slice: null, media: false };
  assert.equal(runSignature(about), runSignature({ ...about, somethingElse: 1 }), "only the fingerprint fields count");
  assert.equal((await resumeState(dir, about)).matches, false, "a folder with no run.json reuses nothing");
  writeFileSync(join(dir, "run.json"), JSON.stringify({ version: 1, signature: runSignature({ ...about, bytes: 2000 }), about: { ...about, bytes: 2000 } }));
  assert.equal((await resumeState(dir, about)).matches, false, "another recording's folder is not reused");

  const { syntheticScenes } = await import("../engine/src/brain-budget.mjs");
  const { voiceStructure } = await import("../engine/src/voice-understand.mjs");
  const { planVoiceVisuals } = await import("../engine/src/voice-visuals.mjs");
  const { planBeats, planShots } = await import("../engine/src/shot-plan.mjs");
  const scenes = syntheticScenes(1, 4);
  const structure = voiceStructure(scenes);
  const director = await planBeats({ scenes, structure, topic: about.topic });
  const r = await planVoiceVisuals({ scenes, structure, topic: about.topic, brain: null });
  const plan = planShots({ markdown: r.markdown, scenes, beats: director.beats, world: director.world, genre: director.genre, topic: about.topic, structure });
  writeFileSync(join(dir, "run.json"), JSON.stringify({ version: 1, signature: runSignature(about), about }));
  writeFileSync(join(dir, "understanding.json"), JSON.stringify({ ok: true, kind: "narration", language: "en", scenes, structure }));
  writeFileSync(join(dir, "beats.json"), JSON.stringify({ world: director.world, genre: director.genre, language: director.language, beats: director.beats, findings: director.findings, brainFindings: [] }));
  writeFileSync(join(dir, "pictures.md"), r.markdown + "\n");
  writeFileSync(join(dir, "pictures-plan.json"), JSON.stringify({ kind: "narration", plan: r.plan, findings: [], media: null, changedByBrain: [] }));
  // The owner's own links in pictures.json are left alone by a plan: the two files are different things.
  writeFileSync(join(dir, "pictures.json"), JSON.stringify({ "SC0001-1": { url: "https://example.com/a.jpg", at: "2026-12-03" } }));
  writeFileSync(join(dir, "shots.json"), JSON.stringify({ genre: director.genre, world: director.world, hook: plan.hook, shots: plan.shots, findings: [] }));
  writeFileSync(join(dir, "edit-C1.json"), JSON.stringify({ scenes: plan.edit }));

  const state = await resumeState(dir, about);
  assert.equal(state.matches, true);
  assert.deepEqual(state.stages, ["understanding", "beats", "pictures", "shots", "edit"]);

  // The brain throws if it is asked at all: a resumed run must not make one call.
  const brain = { name: "must-not-be-asked", capabilities: { vision: false, webSearch: false }, call: async () => { throw new Error("the brain must not be asked again"); } };
  const again = await pictures({ out: dir, understanding: state.understanding, brain, resume: state, topic: about.topic });
  assert.equal(again.ok, true);
  assert.ok(again.messages.some((m) => m.code === "voice.resumed"));

  // A plan with an unfinished line (TODO) is not trusted: it is planned again.
  writeFileSync(join(dir, "pictures.md"), r.markdown.replace("ANCHOR:", "ANCHOR: TODO") + "\n");
  assert.equal((await resumeState(dir, about)).pictures, null);
});

test("a plan an older run wrote into pictures.json is still read, and the owner's links are never a plan", async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-legacy-plan-"));
  const about = { audio: "a.mp3", bytes: 1000, topic: "The bridge", kind: "narration", slice: null, media: false };
  const { syntheticScenes } = await import("../engine/src/brain-budget.mjs");
  const { voiceStructure } = await import("../engine/src/voice-understand.mjs");
  const { planVoiceVisuals } = await import("../engine/src/voice-visuals.mjs");
  const { planBeats, planShots } = await import("../engine/src/shot-plan.mjs");
  const scenes = syntheticScenes(1, 4);
  const structure = voiceStructure(scenes);
  const director = await planBeats({ scenes, structure, topic: about.topic });
  const r = await planVoiceVisuals({ scenes, structure, topic: about.topic, brain: null });
  const plan = planShots({ markdown: r.markdown, scenes, beats: director.beats, world: director.world, genre: director.genre, topic: about.topic, structure });
  writeFileSync(join(dir, "run.json"), JSON.stringify({ version: 1, signature: runSignature(about), about }));
  writeFileSync(join(dir, "understanding.json"), JSON.stringify({ ok: true, kind: "narration", language: "en", scenes, structure }));
  writeFileSync(join(dir, "beats.json"), JSON.stringify({ world: director.world, genre: director.genre, language: director.language, beats: director.beats, findings: director.findings, brainFindings: [] }));
  writeFileSync(join(dir, "pictures.md"), r.markdown + "\n");
  writeFileSync(join(dir, "shots.json"), JSON.stringify({ genre: director.genre, world: director.world, hook: plan.hook, shots: plan.shots, findings: [] }));
  // An older run's plan in pictures.json (the file the studio keeps the owner's links in).
  writeFileSync(join(dir, "pictures.json"), JSON.stringify({ kind: "narration", plan: r.plan, findings: [], media: null, changedByBrain: [] }));
  const legacy = await resumeState(dir, about);
  assert.ok(legacy.stages.includes("pictures"), "the legacy plan is read");
  assert.ok(legacy.pictures?.saved, "its record is reused too");
  // A file that holds only the owner's links is not a plan record: the plan is still the markdown, and no
  // half-read record stands in for it.
  writeFileSync(join(dir, "pictures.json"), JSON.stringify({ "SC0001-1": { url: "https://example.com/a.jpg", at: "2026-12-03" } }));
  assert.equal((await resumeState(dir, about)).pictures?.saved, null, "owner links are not a plan");
});

test("arguments: kind is checked", () => {
  assert.deepEqual(parseArgs(["--audio", "a.mp3"]), { audio: "a.mp3", kind: "auto" });
  assert.equal(parseArgs(["--audio", "a.mp3", "--kind", "quran"]).kind, "quran");
  assert.throws(() => parseArgs(["--kind", "song"]), /narration, quran or auto/);
});

test("voice report: problems become coded messages in both languages", () => {
  const r = voiceReport(/** @type {any} */ ({ durationSeconds: 0.5, integrated: -45, truePeakDb: -0.1, samplePeakDb: -0.1, clippedSamples: 40, clippedRuns: 3, silenceShare: 0.2, snrDb: 12, noiseFloorDb: -60, dcOffset: 0 }), { sampleRate: 22050, channelCount: 1 });
  const codes = r.messages.map((m) => m.code);
  assert.deepEqual(codes, ["voice.ready", "voice.short", "voice.clipping", "voice.noisy", "voice.quiet", "voice.lowRate"]);
  assert.equal(r.ok, false);
  for (const m of r.messages) assert.ok(m.en && m.bn);
});

test("intake: an MP3 becomes two WAV copies and a report (ffmpeg)", { skip: !ffmpeg && "ffmpeg not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-intake-"));
  const mp3 = join(dir, "tone.mp3");
  // 2 s of tone (lavfi sine peaks at 1/8, -18 dBFS), then 1 s of silence, stereo 44.1 kHz.
  execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100:duration=2", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=1", "-filter_complex", "[0][1]concat=n=2:v=0:a=1,pan=stereo|c0=c0|c1=c0", "-b:a", "128k", mp3]);
  const r = await intake({ audio: mp3, out: join(dir, "out") });
  assert.equal(r.ok, true);
  assert.ok(r.report && Math.abs(r.report.durationSeconds - 3) < 0.1, String(r.report?.durationSeconds));
  assert.equal(r.report?.channels, 2);
  assert.equal(r.report?.sampleRate, 44100);
  assert.ok(r.report?.integratedLufs !== null && r.report.integratedLufs < -15 && r.report.integratedLufs > -30);
  assert.equal(r.report?.clippedRuns, 0);
  const stt = readFileSync(/** @type {string} */ (r.sttWav));
  assert.equal(stt.readUInt16LE(22), 1, "mono");
  assert.equal(stt.readUInt32LE(24), 16000, "16 kHz");
  assert.ok(JSON.parse(readFileSync(join(dir, "out", "voice-report.json"), "utf8")).messages.length >= 1);
});

test("intake: a file that is not audio is refused with a message", { skip: !ffmpeg && "ffmpeg not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-intake-"));
  const bad = join(dir, "notes.mp3");
  execFileSync("sh", ["-c", `printf 'not audio' > '${bad}'`]);
  await assert.rejects(intake({ audio: bad, out: join(dir, "out") }), (e) => /** @type {any} */ (e).message_?.code === "voice.unreadable");
});

test("slice: a-b is read in clock or seconds, and a bad one is refused", () => {
  assert.equal(parseSlice(undefined), null);
  assert.deepEqual(parseSlice("0:00-3:00"), { start: 0, end: 180 });
  assert.deepEqual(parseSlice("90-180.5"), { start: 90, end: 180.5 });
  assert.deepEqual(parseSlice("1:00:00-1:03:00"), { start: 3600, end: 3780 });
  for (const bad of ["3:00-1:00", "abc", "1:2:3:4-5", "5-5", true]) assert.throws(() => parseSlice(bad), /--slice/);
});

test("slice: only whole words inside it stay, moved to start at 0", () => {
  const w = [{ text: "a", start: 9, end: 10.2 }, { text: "b", start: 10.5, end: 11 }, { text: "c", start: 19.8, end: 20.4 }];
  assert.deepEqual(sliceWords(w, { start: 10, end: 20 }), [{ text: "b", start: 0.5, end: 1 }]);
});

test("slice: the recording is cut to the slice (ffmpeg)", { skip: !ffmpeg && "ffmpeg not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-slice-"));
  const wav = join(dir, "tone.wav");
  execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100:duration=6", wav]);
  const file = await cutSlice({ audio: wav, out: join(dir, "out"), slice: { start: 1, end: 3.5 } });
  const r = await intake({ audio: file, out: join(dir, "out") });
  assert.ok(r.report && Math.abs(r.report.durationSeconds - 2.5) < 0.05, String(r.report?.durationSeconds));
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "out", "slice.json"), "utf8")), { source: "tone.wav", start: 1, end: 3.5, seconds: 2.5 });
});

test("a recitation with no surah typed: --kind quran --transcript finds every surah and ayah from the words alone", () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-transcript-only-"));
  // Ad-Duha 93:8-11, the basmala, Ash-Sharh 94:1-8, the basmala, At-Tin 95:1-3: what a recognizer hears, with times.
  /** @type {{ surah: number, ayah: number | null }[]} */
  const units = [];
  for (let a = 8; a <= 11; a += 1) units.push({ surah: 93, ayah: a });
  units.push({ surah: 94, ayah: null });
  for (let a = 1; a <= 8; a += 1) units.push({ surah: 94, ayah: a });
  units.push({ surah: 95, ayah: null });
  for (let a = 1; a <= 3; a += 1) units.push({ surah: 95, ayah: a });
  /** @type {{ text: string, start: number, end: number }[]} */
  const words = [];
  let at = 0.6;
  for (const u of units) {
    const tokens = u.ayah === null ? tokenizeArabic(ayahText(tanzilIndex, 1, 1) ?? "") : tokenizeArabic(recited(u.surah, u.ayah));
    tokens.forEach((text, i) => words.push({ text, start: Math.round((at + i * 0.55) * 1000) / 1000, end: Math.round((at + i * 0.55 + 0.5) * 1000) / 1000 }));
    at += tokens.length * 0.55 + 0.8;
  }
  const fixture = join(dir, "quran-words.json");
  writeFileSync(fixture, JSON.stringify({ language: "ar", words }));
  const out = join(dir, "run");
  execFileSync(process.execPath, ["local/voice-film.mjs", "--kind", "quran", "--transcript", fixture, "--out", out], { stdio: "pipe" });
  const location = JSON.parse(readFileSync(join(out, "quran-location.json"), "utf8"));
  assert.equal(location.ok, true);
  assert.equal(location.source, "recognized");
  assert.deepEqual(location.passages, [{ surah: 93, fromAyah: 8, toAyah: 11 }, { surah: 94, fromAyah: 1, toAyah: 8 }, { surah: 95, fromAyah: 1, toAyah: 3 }]);
  assert.equal(location.ayat.length, 15);
  const understanding = JSON.parse(readFileSync(join(out, "understanding.json"), "utf8"));
  assert.equal(understanding.kind, "quran");
  assert.deepEqual(understanding.quranPlan.summary.surahs, [93, 94, 95]);
});

test("voice brain: free brains only, Groq first", async () => {
  const { voiceBrain } = await import("./voice-film.mjs");
  assert.equal(voiceBrain({}).model, null);
  assert.equal(voiceBrain({ BRAIN: "claude", ANTHROPIC_API_KEY: "x" }).refused, true);
  assert.equal(voiceBrain({ ANTHROPIC_API_KEY: "x" }).model, null, "a Claude key alone is never used");
  assert.equal(voiceBrain({ GROQ_API_KEY: "g" }).kind, "groq");
  assert.equal(voiceBrain({ GROQ_API_KEY: "g", GEMINI_API_KEY: "k", GEMINI_MODELS: "gemini-2.5-flash" }).kind, "groq+gemini");
  assert.equal(voiceBrain({ GEMINI_API_KEY: "k", GEMINI_MODELS: "gemini-2.5-flash" }).kind, "gemini");
  // On the runner: no keys, the Worker's free brain through the film's ticket; text only, no web search.
  const w = voiceBrain({ SITE: "https://s", VOICE_ID: "i", VOICE_TICKET: "t" });
  assert.equal(w.kind, "worker");
  assert.deepEqual(/** @type {any} */ (w.model).capabilities, { vision: false, webSearch: false });
  assert.equal(voiceBrain({ SITE: "https://s", VOICE_ID: "i", VOICE_TICKET: "t", VOICE_SELFTEST: "1" }).model, null);
});

const quranDir = new URL("../engine/data/quran/", import.meta.url);
const quranIndex = buildQuranIndex(JSON.parse(readFileSync(new URL("tanzil-quran-simple-1.0.2.json", quranDir), "utf8")));

/** Ad-Duha's words for one ayah, from the shipped Tanzil text. @param {number} ayah */
function surah93Words(ayah) {
  let offset = ayah - 1;
  for (let s = 1; s < 93; s += 1) offset += AYAH_COUNTS[s - 1];
  const entry = quranIndex.ayat[offset];
  return quranIndex.words.slice(entry.firstWord, entry.firstWord + entry.wordCount);
}

test("retakes: a restart in ayah 3 is cut into retakes.wav and listed in retakes.json (ffmpeg)", { skip: !ffmpeg && "ffmpeg not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-retakes-"));
  const ayat = Array.from({ length: 11 }, (_, k) => surah93Words(k + 1));
  const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
  // He recites ayah 1, ayah 2, then starts ayah 3, stops after three words and starts ayah 3 again.
  /** @type {{ text: string, start: number, end: number }[]} */
  const words = [];
  let at = 0.5;
  for (const token of [...ayat[0], ...ayat[1], ...ayat[2].slice(0, 3), ...ayat[2], ...ayat.slice(3).flat()]) {
    words.push({ text: token, start: r3(at), end: r3(at + 0.42) });
    at += 0.54;
  }
  // A tone burst per heard word, so the voice analysis finds the stretches the words claim.
  const rate = 16000, total = Math.ceil((words[words.length - 1].end + 0.5) * rate);
  const pcm = new Int16Array(total);
  words.forEach((w, k) => {
    const f = 180 + (k % 7) * 35;
    for (let i = Math.floor(w.start * rate); i < Math.floor(w.end * rate) && i < total; i += 1) {
      const t = i / rate, fade = Math.min(1, (t - w.start) / 0.02, (w.end - t) / 0.02);
      pcm[i] = Math.round(0.25 * 32767 * fade * Math.sin(2 * Math.PI * f * t));
    }
  });
  const buf = Buffer.alloc(44 + total * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + total * 2, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(total * 2, 40);
  Buffer.from(pcm.buffer).copy(buf, 44);
  const wav = join(dir, "recitation.wav");
  writeFileSync(wav, buf);

  const out = join(dir, "out");
  const step1 = await intake({ audio: wav, out });
  assert.equal(step1.ok, true);
  const location = { ok: true, ayat: ayat.map((_, k) => ({ surah: 93, ayah: k + 1 })) };
  const r = await retakeRecording({ out, analysisWav: /** @type {string} */ (step1.analysisWav), sttWav: /** @type {string} */ (step1.sttWav), words, location, index: quranIndex });

  assert.equal(r.cuts.length, 1);
  assert.equal(r.cuts[0].reason, "restart");
  assert.deepEqual(r.cuts[0].words, ayat[2].slice(0, 3));
  assert.ok(Math.abs(r.removedSeconds - 1.62) < 0.05, String(r.removedSeconds));
  assert.ok(r.message.en && r.message.bn);
  const saved = JSON.parse(readFileSync(join(out, "retakes.json"), "utf8"));
  assert.equal(saved.cuts.length, 1);
  assert.equal(saved.removedSeconds, r.removedSeconds);
  assert.equal(saved.confidence, 1);
  assert.equal(saved.message.code, "quran.retakes");
  // The cut file is shorter by exactly what the cuts took out, and the original is untouched.
  const secondsOf = (/** @type {string} */ f) => {
    const b = readFileSync(f);
    return b.readUInt32LE(40) / (b.readUInt16LE(22) * (b.readUInt16LE(34) / 8)) / b.readUInt32LE(24);
  };
  const file = /** @type {string} */ (r.file);
  assert.ok(Math.abs(secondsOf(wav) - secondsOf(file) - r.removedSeconds) < 0.01, `${secondsOf(wav)} - ${secondsOf(file)}`);
});

test("retakes: an unsafe passage is not cut, and the reviewer gets a gap message (ffmpeg)", { skip: !ffmpeg && "ffmpeg not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-retakes-gap-"));
  const ayat = Array.from({ length: 11 }, (_, k) => surah93Words(k + 1));
  // One word of ayah 6 is missing from what was heard: the kept words cannot hold every expected word.
  const heard = [...ayat.slice(0, 5).flat(), ...ayat[5].slice(1), ...ayat.slice(6).flat()];
  const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
  /** @type {{ text: string, start: number, end: number }[]} */
  const words = heard.map((text, k) => ({ text, start: r3(0.5 + k * 0.54), end: r3(0.92 + k * 0.54) }));
  const rate = 16000, total = Math.ceil((words[words.length - 1].end + 0.5) * rate);
  const pcm = new Int16Array(total);
  for (const w of words) for (let i = Math.floor(w.start * rate); i < Math.floor(w.end * rate); i += 1) pcm[i] = Math.round(0.25 * 32767 * Math.sin(2 * Math.PI * 200 * (i / rate)));
  const buf = Buffer.alloc(44 + total * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + total * 2, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(total * 2, 40);
  Buffer.from(pcm.buffer).copy(buf, 44);
  const wav = join(dir, "recitation.wav");
  writeFileSync(wav, buf);

  const out = join(dir, "out");
  const step1 = await intake({ audio: wav, out });
  const location = { ok: true, ayat: ayat.map((_, k) => ({ surah: 93, ayah: k + 1 })) };
  const r = await retakeRecording({ out, analysisWav: /** @type {string} */ (step1.analysisWav), sttWav: /** @type {string} */ (step1.sttWav), words, location, index: quranIndex });
  assert.equal(r.file, null);
  assert.deepEqual(r.cuts, []);
  assert.equal(r.message.code, "quran.retakesGap");
  const saved = JSON.parse(readFileSync(join(out, "retakes.json"), "utf8"));
  assert.deepEqual(saved.cuts, []);
  assert.equal(saved.message.code, "quran.retakesGap");
});

/** What a recognizer hears, as words with times, from units of whole ayat (and basmalas). */
function heardWords(units) {
  /** @type {{ text: string, start: number, end: number }[]} */
  const words = [];
  let at = 0.6;
  for (const u of units) {
    const tokens = u.ayah === null ? tokenizeArabic(ayahText(tanzilIndex, 1, 1) ?? "") : tokenizeArabic(recited(u.surah, u.ayah));
    tokens.forEach((text, i) => words.push({ text, start: Math.round((at + i * 0.55) * 1000) / 1000, end: Math.round((at + i * 0.55 + 0.5) * 1000) / 1000 }));
    at += tokens.length * 0.55 + 0.8;
  }
  return words;
}

test("Q4: Al-Fatiha then the start of Al-Baqarah, no surah typed, locates both and writes a name card for each", () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-fatiha-baqarah-"));
  /** @type {{ surah: number, ayah: number | null }[]} */
  const units = [];
  for (let a = 1; a <= 7; a += 1) units.push({ surah: 1, ayah: a });
  units.push({ surah: 2, ayah: null }); // the basmala said before Al-Baqarah
  for (let a = 1; a <= 5; a += 1) units.push({ surah: 2, ayah: a });
  const fixture = join(dir, "quran-words.json");
  writeFileSync(fixture, JSON.stringify({ language: "ar", words: heardWords(units) }));
  const out = join(dir, "run");
  execFileSync(process.execPath, ["local/voice-film.mjs", "--kind", "quran", "--transcript", fixture, "--out", out], { stdio: "pipe" });
  const location = JSON.parse(readFileSync(join(out, "quran-location.json"), "utf8"));
  assert.equal(location.ok, true);
  assert.deepEqual(location.passages, [{ surah: 1, fromAyah: 1, toAyah: 7 }, { surah: 2, fromAyah: 1, toAyah: 5 }]);
  const understanding = JSON.parse(readFileSync(join(out, "understanding.json"), "utf8"));
  assert.deepEqual(understanding.quranPlan.summary.surahs, [1, 2]);
  const titles = understanding.quranPlan.scenes.filter((/** @type {any} */ s) => s.kind === "title");
  assert.deepEqual(titles.map((/** @type {any} */ t) => t.surah), [1, 2], "one name card per surah");
  // The card is the surah's name (its basmala, when the reciter said one, rides on the card as its text).
  assert.ok(titles.every((/** @type {any} */ t) => /^\S/.test(String(t.label ?? ""))), JSON.stringify(titles));
  assert.match(String(titles[0].label), /Al-Faatiha/);
  assert.match(String(titles[1].label), /Al-Baqara/);
});

test("Q4: a recitation the locator cannot place stops with the ask, and no ayah is placed", () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-ask-surah-"));
  const words = "nothing here is a verse of the book just ordinary talking about the weather and the road".split(" ").map((text, i) => ({ text, start: Math.round((0.5 + i * 0.5) * 1000) / 1000, end: Math.round((0.9 + i * 0.5) * 1000) / 1000 }));
  const fixture = join(dir, "words.json");
  writeFileSync(fixture, JSON.stringify({ language: "en", words }));
  const out = join(dir, "run");
  let code = 0;
  try {
    execFileSync(process.execPath, ["local/voice-film.mjs", "--kind", "quran", "--transcript", fixture, "--out", out], { stdio: "pipe" });
  } catch (e) {
    code = /** @type {any} */ (e).status;
  }
  assert.equal(code, 3, "the film stops with a question, not a guess");
  const location = JSON.parse(readFileSync(join(out, "quran-location.json"), "utf8"));
  assert.equal(location.ok, false);
  assert.equal(location.decision, "ask");
  assert.equal(location.question.code, "quran.ask.passage");
  assert.equal(location.ayat.length, 0, "no ayah is placed while the passage is unknown");
});

test("unlimited voiceover: a used-up free day turns every later brain stage into a code stage, and says which", async () => {
  const { neverStopBrain } = await import("./voice-film.mjs");
  let asked = 0;
  const inner = { name: "x", capabilities: { vision: false, webSearch: false }, calls: [], async call() { asked += 1; throw Object.assign(new Error("day used up"), { status: 429, daily: true }); } };
  const b = neverStopBrain(inner);
  await assert.rejects(b.call({ stage: "V4" }), (e) => e.status === 429 && !e.daily);
  await assert.rejects(b.call({ stage: "V5" }), (e) => e.status === 429 && !e.daily);
  assert.equal(asked, 1, "a spent brain is not asked again");
  assert.deepEqual(b.codeStages.map((x) => x.stage), ["V4", "V5"]);
  assert.equal(b.capabilities.vision, false);
  const ok = neverStopBrain({ capabilities: {}, async call() { return { text: "hi" }; } });
  assert.equal((await ok.call({ stage: "V3" })).text, "hi");
  assert.equal(neverStopBrain(null), null);
});


test("brains out: a not-ok picture step finishes on the code fallbacks instead of stopping", async () => {
  const { codeFallbackFinishes } = await import("./voice-film.mjs");
  assert.equal(codeFallbackFinishes({ ok: false }, [{ stage: "V3", reason: "429" }]), true);
  assert.equal(codeFallbackFinishes({ ok: false }, []), false);
  assert.equal(codeFallbackFinishes({ ok: false }, undefined), false);
  assert.equal(codeFallbackFinishes({ ok: false, blocked: "x" }, [{ stage: "V3" }]), false);
});

test("a design gap is a note, not a stop; every other plan finding still stops", async () => {
  const { blockingPlanFindings, designGapNote } = await import("./voice-film.mjs");
  const gap = { code: "design-gap", detail: "no designed moment from 14 s to 234 s" };
  assert.deepEqual(blockingPlanFindings([gap, { code: "wrong-place", detail: "x" }]).map((f) => f.code), ["wrong-place"]);
  assert.match(designGapNote([gap])[0].en, /still made.*quality note|14 s to 234 s/);
  assert.match(designGapNote([gap])[0].bn, /তবুও তৈরি/);
  assert.deepEqual(designGapNote([]), []);
});


test("the voice-film teaser entry keeps six self-contained documentary openings", async () => {
  const { opensOnItsEvent } = await import("../engine/src/own-opening.mjs");
  for (const name of ["22-old-river-control", "23-teton-dam", "24-johnstown-flood", "25-st-francis-dam", "26-deepwater-horizon", "27-hyatt-regency-walkway"]) {
    const source=readFileSync(new URL(`../docs/voices/v5/${name}-v5.txt`,import.meta.url),"utf8");
    const words=source.trim().split(/\s+/).map((text,i)=>({text,start:i*.4,end:i*.4+.36}));
    assert.equal(opensOnItsEvent(words),true,name+" must be retained before any audio operation");
    assert.equal(await teaserRecording({out:"/tmp/unused-teaser-check",audio:"/tmp/never-needs-audio.wav",words,totalSeconds:words.at(-1)?.end??0}),null,name);
  }
});
