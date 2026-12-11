import test from "node:test";
import assert from "node:assert/strict";
import { degradedLayers, degradedWords } from "../src/degraded-layers.mjs";
import { msg } from "../src/messages.mjs";

const good = { clarity: { musicPlayed: true, sfxCount: 12 }, stats: { clipsFailed: 0 } };

test("a complete film names nothing", () => {
  assert.deepEqual(degradedLayers(good), []);
  assert.equal(degradedWords(good).en, "");
  assert.match(msg("voice.stage.done", { minutes: 5 }).en, /^Film ready: 5 min\. Download it below\.$/);
});

test("music, sound effects, the sound check and failed clips are each named, in en and bn", () => {
  const r = { clarity: { musicPlayed: false, sfxCount: 0 }, stats: { clipsFailed: 3 } };
  assert.deepEqual(degradedLayers(r).map((l) => l.code), ["music", "sounds", "clips"]);
  const w = degradedWords(r);
  assert.equal(w.en, "the music, the sound effects, 3 picture clip(s)");
  assert.match(w.bn, /মিউজিক/);
  assert.deepEqual(degradedLayers({ stats: {} }).map((l) => l.code), ["soundCheck"]);
  assert.deepEqual(degradedLayers(null), []);
});

test("the studio message is never plain 'done' when a layer failed; a draft keeps its own words", () => {
  const w = degradedWords({ clarity: { musicPlayed: false, sfxCount: 4 } });
  const m = msg("voice.stage.done", { minutes: 5, degradedEn: w.en, degradedBn: w.bn });
  assert.match(m.en, /NOT complete: the music did not work/);
  assert.match(m.bn, /অসম্পূর্ণ/);
  assert.match(msg("voice.stage.done", { minutes: 5, draft: 1, degradedEn: w.en, degradedBn: w.bn }).en, /^Draft ready/);
});
