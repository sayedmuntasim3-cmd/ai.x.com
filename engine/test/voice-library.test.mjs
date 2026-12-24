import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { NARRATORS } from "../src/narrator.mjs";
import { EMON_VOICE_ID, QWEN_JISAN_ID, RETIRED_VOICES, TEXT_VOICE_LIBRARY, VOICE_LIBRARY } from "../src/voice-library.mjs";

const all = [...VOICE_LIBRARY.female, ...VOICE_LIBRARY.male];

test("the picker holds only the voices that passed the 24 Dec 2026 cut, best score first after the owner's pick", () => {
  assert.deepEqual(VOICE_LIBRARY.female.map((v) => v.name), ["Rim", "Ember", "Wren"]);
  assert.deepEqual(VOICE_LIBRARY.male.map((v) => v.name), ["Jisan", "Jisan (original)", "Cedar", "Finn"]);
  assert.equal(VOICE_LIBRARY.male[0].id, QWEN_JISAN_ID);
  for (const g of /** @type {const} */ (["female", "male"])) {
    const voices = VOICE_LIBRARY[g], scored = voices.filter((v) => v.id !== QWEN_JISAN_ID);
    assert.deepEqual(voices.map((v) => v.rank), voices.map((_, i) => i + 1));
    assert.deepEqual(scored.map((v) => v.score), scored.map((v) => v.score).sort((a, b) => Number(b) - Number(a)), `${g}: best score first`);
    for (const v of voices) {
      assert.equal(v.gender, g);
      assert.ok(v.name && v.character.en.includes("·") && v.character.bn, "a name and a character line in en and bn");
      assert.ok(v.measured && v.measured.wer <= 0.06 && v.measured.pitchMovement >= 7, `${v.id} is understood and not flat`);
    }
    for (const v of RETIRED_VOICES[g]) assert.ok(Number(v.score) < Number(scored.at(-1)?.score), `${v.id} scored below every voice kept on its score`);
  }
});

test("a retired voice leaves the picker but keeps its recipe, id and preview", () => {
  const retired = [...RETIRED_VOICES.female, ...RETIRED_VOICES.male];
  assert.deepEqual(retired.map((v) => v.name), ["Sage", "Ivy", "Jasper", "Atlas"]);
  for (const v of retired) assert.ok(!all.some((x) => x.id === v.id), `${v.id} is not offered`);
  for (const v of [...all, ...retired]) {
    assert.ok(v.id === QWEN_JISAN_ID || Object.hasOwn(NARRATORS, v.id), `${v.id} is in NARRATORS`);
    assert.ok(existsSync(new URL(`../../public/voices/${v.id}.mp3`, import.meta.url)), `${v.id} preview`);
  }
});

test("every voice is a designed split blend (more than one style in each half), none a stock voice, same model files", () => {
  for (const v of [...all, ...RETIRED_VOICES.female, ...RETIRED_VOICES.male].filter(v => v.id !== QWEN_JISAN_ID)) {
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
});

test("Emon replaces Finn only in visible Text to Voice choices, without changing old voices", () => {
  assert.equal(TEXT_VOICE_LIBRARY.female, VOICE_LIBRARY.female);
  assert.deepEqual(TEXT_VOICE_LIBRARY.male.map((v) => [v.rank, v.name]), [[1, "Jisan"], [2, "Emon"], [3, "Jisan (original)"], [4, "Cedar"]]);
  assert.equal(TEXT_VOICE_LIBRARY.male[1].id, EMON_VOICE_ID);
  assert.equal(TEXT_VOICE_LIBRARY.male[1].score, null);
  assert.ok(VOICE_LIBRARY.male.some((v) => v.name === "Finn"));
  assert.ok(Object.hasOwn(NARRATORS, "zupona-narrator-2"));
  assert.ok(!Object.hasOwn(NARRATORS, EMON_VOICE_ID));
});
