import { test } from "node:test";
import assert from "node:assert/strict";
import { NARRATORS } from "../src/narrator.mjs";
import { EMON_VOICE_ID, QWEN_JISAN_ID, TEXT_VOICE_LIBRARY, VOICE_LIBRARY } from "../src/voice-library.mjs";

const all = [...VOICE_LIBRARY.female, ...VOICE_LIBRARY.male];

test("the library recommends one new all-rounder per gender, then keeps the four legacy ranks", () => {
  for (const g of /** @type {const} */ (["female", "male"])) {
    const voices = VOICE_LIBRARY[g];
    assert.equal(voices.length, g === "male" ? 6 : 5);
    assert.deepEqual(voices.map((v) => v.rank), Array.from({length: voices.length}, (_,i) => i + 1));
    assert.equal(voices[0].id, g === "female" ? "zupona-narrator-rim" : QWEN_JISAN_ID);
    assert.equal(voices[0].name, g === "female" ? "Rim" : "Jisan");
    assert.equal(voices[0].score, null);
    assert.equal(voices[0].measured, null);
    for (let i = 2; i < (g === "male" ? voices.length - 1 : voices.length); i += 1) {
      const prev = voices[i - 1].score, next = voices[i].score;
      assert.ok(prev !== null && next !== null && prev >= next, `${g}: legacy voices ranked by score`);
    }
    for (const v of voices) {
      assert.equal(v.gender, g);
      assert.ok(v.id === QWEN_JISAN_ID || Object.hasOwn(NARRATORS, v.id), `${v.id} is in NARRATORS`);
      assert.ok(v.name && v.character.en.includes("·") && v.character.bn, "a name and a character line in en and bn");
    }
  }
  assert.equal(new Set(all.map((v) => v.id)).size, 11);
});

test("legacy names, IDs, scores and measured gates stay available", () => {
  const ids = all.map((v) => v.id);
  assert.ok(ids.includes("zupona-narrator-f1") && ids.includes("zupona-narrator-2"));
  assert.deepEqual(VOICE_LIBRARY.female.slice(1).map((v) => [v.id, v.name, v.score]), [
    ["zupona-narrator-f2", "Ember", 84.8], ["zupona-narrator-f4", "Sage", 73.4],
    ["zupona-narrator-f3", "Wren", 72.2], ["zupona-narrator-f1", "Ivy", 58.1],
  ]);
  assert.deepEqual(VOICE_LIBRARY.male.slice(1,5).map((v) => [v.id, v.name, v.score]), [
    ["zupona-narrator-2", "Finn", 85], ["zupona-narrator-1", "Cedar", 80.2],
    ["zupona-narrator-3", "Atlas", 74.1], ["zupona-narrator-4", "Jasper", 73.3],
  ]);
  for (const v of all.filter((v) => v.rank > 1 && v.id !== "zupona-narrator-jisan")) {
    assert.ok(v.measured, `${v.id} retains its measured benchmark`);
    assert.ok(v.measured.wer <= 0.06, `${v.id} word error rate`);
    assert.ok(v.measured.pitchMovement >= 7, `${v.id} is not flat`);
    assert.ok(v.measured.wpm >= 140 && v.measured.wpm <= 160, `${v.id} pace`);
  }
});

test("every voice is a designed split blend (more than one style in each half), none a stock voice, same model files", () => {
  for (const v of all.filter(v => v.id !== QWEN_JISAN_ID)) {
    const n = /** @type {any} */ (NARRATORS)[v.id];
    assert.ok(n.voice.length > 1, `${v.id} timbre`);
    assert.ok(n.id === "zupona-narrator-1" || (n.prosody && n.prosody.length > 1), `${v.id} prosody`);
    assert.deepEqual(n.files, NARRATORS["zupona-narrator-1"].files);
    const sum = n.voice.reduce((a, [, w]) => a + w, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${v.id} timbre weights sum to 1`);
  }
});

 test("Qwen is text-to-voice only; legacy Jisan and Rim keep their original Kokoro IDs", () => {
  assert.ok(!Object.hasOwn(NARRATORS,QWEN_JISAN_ID));
  assert.ok(Object.hasOwn(NARRATORS,"zupona-narrator-jisan"));
  assert.ok(Object.hasOwn(NARRATORS,"zupona-narrator-rim"));
  assert.equal(VOICE_LIBRARY.male.at(-1)?.id,"zupona-narrator-jisan");
});

test("Emon replaces Finn only in visible Text to Voice choices, without changing old voices", () => {
  assert.equal(TEXT_VOICE_LIBRARY.female, VOICE_LIBRARY.female);
  assert.equal(TEXT_VOICE_LIBRARY.male[0], VOICE_LIBRARY.male[0]);
  assert.equal(TEXT_VOICE_LIBRARY.male[1].id, EMON_VOICE_ID);
  assert.equal(TEXT_VOICE_LIBRARY.male[1].name, "Emon");
  assert.equal(TEXT_VOICE_LIBRARY.male[1].rank, 2);
  assert.equal(TEXT_VOICE_LIBRARY.male[1].score, null);
  assert.deepEqual(TEXT_VOICE_LIBRARY.male.slice(2), VOICE_LIBRARY.male.slice(2));
  assert.equal(VOICE_LIBRARY.male[1].name, "Finn");
  assert.ok(Object.hasOwn(NARRATORS, "zupona-narrator-2"));
  assert.ok(!Object.hasOwn(NARRATORS, EMON_VOICE_ID));
});
