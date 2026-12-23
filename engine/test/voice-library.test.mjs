import { test } from "node:test";
import assert from "node:assert/strict";
import { NARRATORS } from "../src/narrator.mjs";
import { PHONON_LIBRARY, VOICE_LIBRARY } from "../src/voice-library.mjs";

const all = [...VOICE_LIBRARY.female, ...VOICE_LIBRARY.male];

test("the library recommends one new all-rounder per gender, then keeps the four legacy ranks", () => {
  for (const g of /** @type {const} */ (["female", "male"])) {
    const voices = VOICE_LIBRARY[g];
    assert.equal(voices.length, 5);
    assert.deepEqual(voices.map((v) => v.rank), [1, 2, 3, 4, 5]);
    assert.equal(voices[0].id, g === "female" ? "zupona-narrator-rim" : "zupona-narrator-jisan");
    assert.equal(voices[0].name, g === "female" ? "Rim (Kokoro)" : "Jisan (Kokoro)");
    assert.equal(voices[0].score, null);
    assert.equal(voices[0].measured, null);
    for (let i = 2; i < voices.length; i += 1) {
      const prev = voices[i - 1].score, next = voices[i].score;
      assert.ok(prev !== null && next !== null && prev >= next, `${g}: legacy voices ranked by score`);
    }
    for (const v of voices) {
      assert.equal(v.gender, g);
      assert.ok(Object.hasOwn(NARRATORS, v.id), `${v.id} is in NARRATORS`);
      assert.ok(v.name && v.character.en.includes("·") && v.character.bn, "a name and a character line in en and bn");
    }
  }
  assert.equal(new Set(all.map((v) => v.id)).size, 10);
});

test("legacy names, IDs, scores and measured gates stay available", () => {
  const ids = all.map((v) => v.id);
  assert.ok(ids.includes("zupona-narrator-f1") && ids.includes("zupona-narrator-2"));
  assert.deepEqual(VOICE_LIBRARY.female.slice(1).map((v) => [v.id, v.name, v.score]), [
    ["zupona-narrator-f2", "Ember", 84.8], ["zupona-narrator-f4", "Sage", 73.4],
    ["zupona-narrator-f3", "Wren", 72.2], ["zupona-narrator-f1", "Ivy", 58.1],
  ]);
  assert.deepEqual(VOICE_LIBRARY.male.slice(1).map((v) => [v.id, v.name, v.score]), [
    ["zupona-narrator-2", "Finn", 85], ["zupona-narrator-1", "Cedar", 80.2],
    ["zupona-narrator-3", "Atlas", 74.1], ["zupona-narrator-4", "Jasper", 73.3],
  ]);
  for (const v of all.filter((v) => v.rank > 1)) {
    assert.ok(v.measured, `${v.id} retains its measured benchmark`);
    assert.ok(v.measured.wer <= 0.06, `${v.id} word error rate`);
    assert.ok(v.measured.pitchMovement >= 7, `${v.id} is not flat`);
    assert.ok(v.measured.wpm >= 140 && v.measured.wpm <= 160, `${v.id} pace`);
  }
});

test("every voice is a designed split blend (more than one style in each half), none a stock voice, same model files", () => {
  for (const v of all) {
    const n = /** @type {any} */ (NARRATORS)[v.id];
    assert.ok(n.voice.length > 1, `${v.id} timbre`);
    assert.ok(n.id === "zupona-narrator-1" || (n.prosody && n.prosody.length > 1), `${v.id} prosody`);
    assert.deepEqual(n.files, NARRATORS["zupona-narrator-1"].files);
    const sum = n.voice.reduce((a, [, w]) => a + w, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${v.id} timbre weights sum to 1`);
  }
});


test("Phonon Text → Voice has independent unranked IDs and cannot replace film narrators or Kokoro defaults", () => {
  const ids = new Set(all.map((v) => v.id));
  for (const g of /** @type {const} */ (["female", "male"])) {
    assert.equal(PHONON_LIBRARY[g].length, 1);
    const v = PHONON_LIBRARY[g][0];
    assert.equal(v.id, g === "female" ? "zupona-phonon-zoey" : "zupona-phonon-easton");
    assert.equal(v.name, g === "female" ? "Rim (Phonon)" : "Jisan (Phonon)");
    assert.equal(v.gender, g);
    assert.equal(v.rank, null);
    assert.equal(v.measured, null);
    assert.equal(v.score, null);
    assert.ok(!ids.has(v.id));
    assert.ok(!Object.hasOwn(NARRATORS, v.id));
    assert.equal(VOICE_LIBRARY[g][0].id, g === "female" ? "zupona-narrator-rim" : "zupona-narrator-jisan");
    ids.add(v.id);
  }
  assert.equal(ids.size, 12);
});
