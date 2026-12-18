import { test } from "node:test";
import assert from "node:assert/strict";
import { NARRATORS } from "../src/narrator.mjs";
import { VOICE_LIBRARY } from "../src/voice-library.mjs";

const all = [...VOICE_LIBRARY.female, ...VOICE_LIBRARY.male];

test("the library has four voices a gender, each a real narrator, ranked 1 to 4 by score", () => {
  for (const g of /** @type {const} */ (["female", "male"])) {
    const voices = VOICE_LIBRARY[g];
    assert.equal(voices.length, 4);
    assert.deepEqual(voices.map((v) => v.rank), [1, 2, 3, 4]);
    for (let i = 1; i < voices.length; i += 1) assert.ok(voices[i - 1].score >= voices[i].score, `${g}: ranked by score`);
    for (const v of voices) {
      assert.equal(v.gender, g);
      assert.ok(Object.hasOwn(NARRATORS, v.id), `${v.id} is in NARRATORS`);
      assert.ok(v.name && v.character.en.includes("·") && v.character.bn, "a name and a character line in en and bn");
    }
  }
  assert.equal(new Set(all.map((v) => v.id)).size, 8);
});

test("f1 and narrator-2 stay in the set; every voice passed the gates it was ranked by", () => {
  const ids = all.map((v) => v.id);
  assert.ok(ids.includes("zupona-narrator-f1") && ids.includes("zupona-narrator-2"));
  for (const v of all) {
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
