import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { NARRATORS } from "../src/narrator.mjs";
import { DOCUMENTARY_VOICE_ID, EMON_VOICE_ID, PHONON_VOICE_IDS, QWEN_JISAN_ID, RETIRED_VOICES, STUDIO_VOICE_IDS, TEXT_VOICE_LIBRARY, VOICE_LIBRARY } from "../src/voice-library.mjs";

const all = [...VOICE_LIBRARY.female, ...VOICE_LIBRARY.male];

test("the measured library holds the voices that passed the 24 Dec 2026 cut, best score first after the owner's pick", () => {
  assert.deepEqual(VOICE_LIBRARY.female.map((v) => v.name), ["Maya", "Rim", "Wren"]);
  assert.deepEqual(VOICE_LIBRARY.male.map((v) => v.name), ["Jisan", "Jisan (original)", "Cedar", "Finn"]);
  assert.equal(VOICE_LIBRARY.male[0].id, QWEN_JISAN_ID);
  for (const g of /** @type {const} */ (["female", "male"])) {
    const voices = VOICE_LIBRARY[g], scored = voices.filter((v) => v.id !== QWEN_JISAN_ID && v.id !== "zupona-narrator-f2");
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

test("the Voice page offers exactly these six voices, in this order; the rest keep their ids for old jobs", () => {
  assert.deepEqual(TEXT_VOICE_LIBRARY.male.map((v) => [v.rank, v.id, v.name]), [[1, DOCUMENTARY_VOICE_ID, "New Documentary"], [2, "zupona-miles", "Miles"], [3, "zupona-narrator-jisan", "Jisan (original)"], [4, EMON_VOICE_ID, "Emon"]]);
  assert.deepEqual(TEXT_VOICE_LIBRARY.female.map((v) => [v.rank, v.id, v.name]), [[1, "zupona-clara", "Clara"], [2, "zupona-phonon-zoey", "Zoey"]]);
  for (const v of [...TEXT_VOICE_LIBRARY.male, ...TEXT_VOICE_LIBRARY.female]) assert.ok(v.niche?.en && v.niche.bn, `${v.name}: the kind of film it suits, under its name`);
  assert.equal(TEXT_VOICE_LIBRARY.male[0].niche?.en, "Engineering Disaster");
  for (const v of [...TEXT_VOICE_LIBRARY.male, ...TEXT_VOICE_LIBRARY.female]) assert.ok(existsSync(new URL(`../../public/voices/${v.id}.mp3`, import.meta.url)), `${v.id} preview`);
  assert.deepEqual(STUDIO_VOICE_IDS, [DOCUMENTARY_VOICE_ID, "zupona-miles", "zupona-clara"]);
  for (const id of STUDIO_VOICE_IDS) {
    assert.ok(!Object.hasOwn(NARRATORS, id), `${id}: Text to Voice only`);
    assert.ok(existsSync(new URL(`../../render/voices/${id.replace("zupona-", "")}-reference.flac`, import.meta.url)), `${id} reference`);
  }
  assert.ok(existsSync(new URL(`../../public/voices/${EMON_VOICE_ID}.mp3`, import.meta.url)), "Emon preview");
  for (const id of ["zupona-narrator-1", "zupona-narrator-2", "zupona-narrator-f2", "zupona-narrator-rim"]) assert.ok(Object.hasOwn(NARRATORS, id), `${id} is not deleted`);
  assert.ok(!Object.hasOwn(NARRATORS, EMON_VOICE_ID), "Text to Voice only");
  assert.deepEqual(PHONON_VOICE_IDS, [EMON_VOICE_ID, "zupona-phonon-zoey"]);
  for (const id of PHONON_VOICE_IDS) assert.ok(!Object.hasOwn(NARRATORS, id), `${id}: Text to Voice only (render/phonon-text.py)`);
});


test("Maya is the existing Ember narrator recipe, not a new voice or a modified Rim", () => {
  const maya = VOICE_LIBRARY.female[0];
  const n = NARRATORS["zupona-narrator-f2"];
  assert.equal(maya.id, n.id);
  assert.equal(maya.name, "Maya");
  assert.equal(maya.score, 3.67);
  assert.deepEqual(n.voice, [["af_river",0.3],["af_kore",0.4],["af_aoede",0.3]]);
  assert.deepEqual(n.prosody, [["af_kore",0.5],["af_heart",0.5]]);
  assert.equal(n.speedScale, 0.92);
  assert.equal(VOICE_LIBRARY.female[1].id, "zupona-narrator-rim");
});
