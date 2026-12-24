import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { modelFiles, narrate } from "./narrate.mjs";

/** A stand-in for the Python voice worker: records the jobs, answers like kokoro_tts.py. */
function fakeWorker(fail = new Set()) {
  const jobs = /** @type {any[]} */ ([]);
  let closed = false;
  return {
    jobs,
    get closed() { return closed; },
    /** @param {any} job */
    async speak(job) {
      jobs.push(job);
      if (fail.has(job.out)) return { out: job.out, error: "boom" };
      writeFileSync(job.out, "RIFF");
      let at = 0;
      const sentences = job.sentences.map((/** @type {any} */ s) => { const m = { start: at, end: at + 2 }; at += 2 + s.pauseAfter; return m; });
      return { out: job.out, seconds: at, peak: 0.7, sentences };
    },
    close() { closed = true; },
  };
}

test("every scene without a take is narrated with the narrator's voice and the preset; captions and a report are written", async () => {
  const dir = mkdtempSync(join(tmpdir(), "narrate-"));
  writeFileSync(join(dir, "SC0002.mp3"), "kept");
  const worker = fakeWorker();
  const r = await narrate({ lines: [{ scene: "SC0001", text: "He left Seville. Why?" }, { scene: "SC0002", text: "Already recorded." }], outDir: dir, narrator: "zupona-narrator-1", preset: "science", lexicon: [{ term: "Seville", say: "Seh-vil" }], worker });
  assert.equal(r.recorded, 1);
  assert.equal(r.kept, 1);
  assert.equal(worker.closed, true);
  assert.equal(worker.jobs.length, 1);
  assert.equal(worker.jobs[0].speed, 1);
  assert.deepEqual(worker.jobs[0].sentences.map((/** @type {any} */ s) => s.text), ["He left Seh-vil.", "Why?"]);
  const a = JSON.parse(readFileSync(join(dir, "SC0001.alignment.json"), "utf8"));
  assert.equal(a.characters.join(""), "He left Seville. Why?");
  const report = JSON.parse(readFileSync(join(dir, "narration-report.json"), "utf8"));
  assert.equal(report.narrator.id, "zupona-narrator-1");
  assert.equal(report.preset.id, "science");
  assert.ok(report.check);
});

test("a Quran film is refused before the worker says anything; a failed scene is reported, not hidden", async () => {
  const dir = mkdtempSync(join(tmpdir(), "narrate-"));
  const worker = fakeWorker();
  const q = await narrate({ lines: [{ scene: "SC0001", text: "Read." }], outDir: dir, contentType: "quran_recitation", worker });
  assert.equal(q.blocked?.code, "narrator.quran");
  assert.equal(worker.jobs.length, 0);
  assert.equal(worker.closed, true);
  assert.equal(existsSync(join(dir, "SC0001.wav")), false);
  const bad = fakeWorker(new Set([join(dir, "SC0002.wav")]));
  const r = await narrate({ lines: [{ scene: "SC0002", text: "This one fails." }, { scene: "SC0003", text: "This one works." }], outDir: dir, worker: bad });
  assert.deepEqual(r.failed, [{ scene: "SC0002", error: "boom" }]);
  assert.equal(r.recorded, 1);
});

test("model files that are missing or wrong are refused by checksum", async () => {
  const dir = mkdtempSync(join(tmpdir(), "narrate-"));
  writeFileSync(join(dir, "kokoro-v1.0.onnx"), "not the model");
  const r = await modelFiles(dir);
  assert.equal(r.ok, false);
  assert.match(r.error?.en ?? "", /kokoro-v1\.0\.onnx/);
});

test("the female narrator sends its timbre and prosody blends to the worker; an unknown narrator is refused before any sound", async () => {
  const { ZUPONA_NARRATOR_F1 } = await import("../engine/src/narrator.mjs");
  const dir = mkdtempSync(join(tmpdir(), "narrate-"));
  const worker = fakeWorker();
  const r = await narrate({ lines: [{ scene: "SC0001", text: "The dam held for 40 years, and then, in one night, it did not." }], outDir: dir, narrator: "zupona-narrator-f1", worker });
  assert.equal(r.recorded, 1);
  assert.deepEqual(worker.jobs[0].voice, ZUPONA_NARRATOR_F1.voice.map(([n, w]) => [n, w]));
  assert.deepEqual(worker.jobs[0].prosody, ZUPONA_NARRATOR_F1.prosody.map(([n, w]) => [n, w]));
  const lifted = worker.jobs[0].sentences.flatMap((s) => s.clauses).filter((c) => c.prosody);
  assert.ok(lifted.length > 0, "the clause with a figure takes the lift prosody");
  assert.deepEqual(lifted[0].prosody, ZUPONA_NARRATOR_F1.expression.lift.map(([n, w]) => [n, w]));
  const report = JSON.parse(readFileSync(join(dir, "narration-report.json"), "utf8"));
  assert.equal(report.narrator.id, "zupona-narrator-f1");
  assert.ok(report.narrator.prosody);
  const male = fakeWorker();
  await narrate({ lines: [{ scene: "SC0002", text: "Same line." }], outDir: dir, narrator: "zupona-narrator-1", worker: male });
  assert.equal("prosody" in male.jobs[0], false);
  assert.ok(male.jobs[0].sentences.flatMap((s) => s.clauses).every((c) => !("prosody" in c)));
  const none = fakeWorker();
  const bad = await narrate({ lines: [{ scene: "SC0003", text: "Nobody reads this." }], outDir: dir, narrator: "claude-voice", worker: none });
  assert.equal(bad.blocked?.code, "narrator.unknown");
  assert.equal(none.jobs.length, 0);
  assert.equal(none.closed, true);
});

test("the new IDs preserve the legacy timbre while delivering five separate styles", async () => {
  const { getNarrator, voiceFor } = await import("../engine/src/narrator.mjs");
  const modes = ["conversation", "explain", "news", "story", "promotion"];
  for (const [narrator, legacy] of [["zupona-narrator-jisan", "zupona-narrator-2"], ["zupona-narrator-rim", "zupona-narrator-f2"]]) {
    const old = getNarrator(legacy);
    const next = getNarrator(narrator);
    assert.deepEqual(voiceFor(next, .92), voiceFor(old, .92));
    for (const style of modes) {
      const worker = fakeWorker();
      const result = await narrate({ lines: [{ scene: "TEST", text: "How are you? When you connect a circuit, that energy can do useful work." }], outDir: mkdtempSync(join(tmpdir(), "variant-")), narrator, style, worker, master: false });
      assert.equal(result.recorded, 1);
      assert.equal(result.style, style);
      assert.equal(worker.jobs[0].sentences[0].text, "How are you?");
      assert.equal(worker.jobs[0].sentences[1].clauses[0].text, "When you connect a circuit, that energy can do useful work.");
      assert.equal(Boolean(worker.jobs[0].sentences[0].clauses[0].prosody), style !== "news");
    }
  }
});

test("the evaluated explain rate is retained, the legacy narrator default is untouched and invalid styles fail closed", async () => {
  const { getNarrator } = await import("../engine/src/narrator.mjs");
  assert.equal(getNarrator(undefined)?.id, "zupona-narrator-2");
  const worker = fakeWorker();
  const text = "Think of a battery as a small store of energy. When you connect a circuit, that energy can do useful work.";
  await narrate({ lines: [{ scene: "S", text }], outDir: mkdtempSync(join(tmpdir(), "variant-rate-")), narrator: "zupona-narrator-jisan", style: "explain", worker, master: false });
  assert.deepEqual(worker.jobs[0].sentences.map(s => s.clauses[0].speed), [.787, .787]);
  for (const [narrator, style] of [["zupona-narrator-2", "conversation"], ["zupona-narrator-rim", "wrong"]]) {
    const blocked = fakeWorker();
    await assert.rejects(narrate({ lines: [{ scene: "S", text: "No." }], outDir: mkdtempSync(join(tmpdir(), "variant-invalid-")), narrator, style, worker: blocked }));
    assert.equal(blocked.jobs.length, 0);
    assert.equal(blocked.closed, true);
  }
});

test("a pool of one voice worker reads every job (an idle worker was lost after a job with nothing waiting)", async () => {
  const { chmodSync, writeFileSync: write } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(), "pool-one-"));
  const echo = join(dir, "echo-worker");
  write(echo, "#!/bin/sh\nwhile read -r line; do echo '{\"ok\":true}'; done\n");
  chmodSync(echo, 0o755);
  const { kokoroPool } = await import("./narrate.mjs");
  const pool = kokoroPool({ python: echo, model: "m", voices: "v", workers: 1 });
  try {
    for (let i = 0; i < 3; i += 1) {
      /** @type {NodeJS.Timeout | undefined} */
      let timer;
      const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(`job ${i + 1} never started`)), 5000); });
      assert.deepEqual(await Promise.race([pool.speak({ n: i }), late]), { ok: true });
      clearTimeout(timer);
    }
  } finally { pool.close(); }
});
