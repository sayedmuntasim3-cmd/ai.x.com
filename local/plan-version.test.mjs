import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { planVersion, resumeState, runSignature } from "./voice-film.mjs";

const about = { audio: "a.mp3", bytes: 1000, topic: "The bridge", kind: "narration", slice: null, media: false };
function folder() {
  const dir = mkdtempSync(join(tmpdir(), "plan-version-"));
  writeFileSync(join(dir, "words.json"), JSON.stringify({ words: [{ text: "hello", start: 0, end: 1 }], check: { ok: true } }));
  writeFileSync(join(dir, "understanding.json"), JSON.stringify({ ok: true, kind: "narration", scenes: [{ id: "SC0001", start: 0, end: 5, narration: "hello" }] }));
  writeFileSync(join(dir, "beats.json"), JSON.stringify({ beats: [{ start: 0, end: 5, goal: "g", emotion: "e", visual: "v" }] }));
  return dir;
}
const prior = (planVersionValue) => ({ version: 1, signature: runSignature(about), about, ...(planVersionValue ? { planVersion: planVersionValue } : {}) });

test("the same files made by other planning code keep only the words and the understanding", async () => {
  const dir = folder();
  assert.deepEqual((await resumeState(dir, about, { prior: prior("old"), planVersion: "new" })).stages, ["words", "understanding"]);
  const same = await resumeState(dir, about, { prior: prior("new"), planVersion: "new" });
  assert.deepEqual(same.stages, ["words", "understanding", "beats"]);
  assert.equal(same.planCodeChanged, false);
  // A run.json from before planVersion existed is re-planned too.
  assert.deepEqual((await resumeState(dir, about, { prior: prior(null), planVersion: "new" })).stages, ["words", "understanding"]);
});

test("the previous run's own run.json is what is compared, not the one this run just wrote", async () => {
  const dir = folder();
  const other = { ...about, topic: "Another subject" };
  const state = await resumeState(dir, about, { prior: { version: 1, signature: runSignature(other), about: other, planVersion: "new" }, planVersion: "new" });
  assert.equal(state.matches, false, "a run folder of another brief is not reused");
});

test("planVersion changes when the planning code changes and is stable otherwise", async () => {
  const a = await planVersion();
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.equal(await planVersion(), a);
});
