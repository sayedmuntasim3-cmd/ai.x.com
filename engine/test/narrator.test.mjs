import { test } from "node:test";
import assert from "node:assert/strict";
import { DELIVERY_PRESETS, ZUPONA_NARRATOR, narrationCheck, planNarration, presetFor, sayWithLexicon, sentenceAlignment, splitSentences } from "../src/narrator.mjs";

test("sentences split where a sentence ends, never after a title, an initial or U.S., and join back exactly", () => {
  const text = "Dr. Lee met J. R. Smith in the U.S. Army. What drove them? Spices… A house in St. Louis cost $3.5 million.";
  const parts = splitSentences(text);
  assert.deepEqual(parts.map((s) => s.trim()), ["Dr. Lee met J. R. Smith in the U.S. Army.", "What drove them?", "Spices…", "A house in St. Louis cost $3.5 million."]);
  assert.equal(parts.join(""), text);
  assert.deepEqual(splitSentences("No ending punctuation"), ["No ending punctuation"]);
});

test("the lexicon respells whole names only, longest first", () => {
  const lex = [{ term: "Seville", say: "Seh-vil" }, { term: "Sanlúcar de Barrameda", say: "San Lookar day Barra-mayda" }, { term: "Barrameda", say: "x" }];
  assert.equal(sayWithLexicon("From Sanlúcar de Barrameda to Seville, not Sevilleans.", lex), "From San Lookar day Barra-mayda to Seh-vil, not Sevilleans.");
});

test("a documentary plan: one job per scene, preset pauses after each sentence, a longer one after a question", () => {
  const p = DELIVERY_PRESETS.investigative;
  const plan = planNarration({ lines: [{ scene: "SC0001", text: "Who built it? Nobody knows. Yet it stands." }, { scene: "SC0002", text: "   " }], preset: p });
  assert.equal(plan.ok, true);
  assert.equal(plan.jobs.length, 1);
  assert.deepEqual(plan.jobs[0].sentences.map((s) => s.pauseAfter), [p.questionPause, p.sentencePause, p.endPause]);
  assert.equal(plan.jobs[0].sentences.map((s) => s.text).join(""), "Who built it? Nobody knows. Yet it stands.");
});

test("Quran recitation and Arabic are never voiced by the machine; a line with Arabic text is refused, the rest go on", () => {
  const quran = planNarration({ lines: [{ scene: "SC0001", text: "Read." }], contentType: "quran_recitation" });
  assert.equal(quran.ok, false);
  assert.equal(quran.blocked?.code, "narrator.quran");
  assert.ok(quran.blocked?.bn);
  const ar = planNarration({ lines: [{ scene: "SC0001", text: "Read." }], versionId: "ar" });
  assert.equal(ar.blocked?.code, "narrator.language");
  const mixed = planNarration({ lines: [{ scene: "SC0001", text: "The verse says: بِسْمِ اللَّهِ." }, { scene: "SC0002", text: "Then the city grew." }], contentType: "islamic" });
  assert.deepEqual(mixed.refused.map((r) => [r.scene, r.reason.code]), [["SC0001", "narrator.arabicLine"]]);
  assert.deepEqual(mixed.jobs.map((j) => j.scene), ["SC0002"]);
  assert.equal(mixed.preset.id, "islamic-calm");
});

test("caption timings are exact at sentence edges and spell the line as written, not as respelled", () => {
  const plan = planNarration({ lines: [{ scene: "SC0001", text: "To Seville. Home." }], lexicon: [{ term: "Seville", say: "Seh-vil" }] });
  const job = plan.jobs[0];
  assert.equal(job.sentences[0].said, "To Seh-vil.");
  const a = sentenceAlignment(job, [{ start: 0, end: 1 }, { start: 1.5, end: 2 }]);
  assert.ok(a);
  assert.equal(a.characters.join(""), "To Seville. Home.");
  const homeAt = "To Seville. ".length;
  assert.equal(a.character_start_times_seconds[homeAt], 1.5);
  assert.equal(a.character_end_times_seconds[homeAt - 2], 1);
  assert.equal(a.character_end_times_seconds.at(-1), 2);
  assert.equal(sentenceAlignment(job, [{ start: 0, end: 1 }]), null);
});

test("the check flags a pace outside the version's band and a clipped peak", () => {
  const band = { min: 140, max: 160 };
  assert.equal(narrationCheck([{ seconds: 60, words: 150, peak: 0.8 }], band).ok, true);
  const slow = narrationCheck([{ seconds: 60, words: 100, peak: 1 }], band);
  assert.deepEqual(slow.problems.map((p) => p.code), ["narrator.pace", "narrator.clipped"]);
});

test("one narrator identity: a fixed blend of licensed voice styles, English only, model files pinned by checksum", () => {
  assert.deepEqual(ZUPONA_NARRATOR.versions, ["en-US"]);
  assert.equal(ZUPONA_NARRATOR.voice.reduce((a, [, w]) => a + w, 0), 1);
  for (const f of Object.values(ZUPONA_NARRATOR.files)) assert.match(f.sha256, /^[0-9a-f]{64}$/);
  assert.equal(presetFor({ contentType: "documentary" }).id, "cinematic");
  assert.equal(presetFor({ contentType: "documentary", preset: "nature" }).id, "nature");
  assert.equal(presetFor({ contentType: "story", preset: "nonsense" }).id, "cinematic");
});

test("the studio's own female narrator: a designed split blend (timbre and prosody), not a stock voice; unknown ids are refused", async () => {
  const { NARRATORS, ZUPONA_NARRATOR_F1, getNarrator, voiceFor } = await import("../src/narrator.mjs");
  const sum = (/** @type {readonly (readonly [string, number])[]} */ b) => Math.round(b.reduce((a, [, w]) => a + w, 0) * 1e9) / 1e9;
  assert.equal(sum(ZUPONA_NARRATOR_F1.voice), 1);
  assert.equal(sum(ZUPONA_NARRATOR_F1.prosody), 1);
  // A designed voice: more than one style in each half, so it is no stock voice.
  assert.ok(ZUPONA_NARRATOR_F1.voice.length > 1 && ZUPONA_NARRATOR_F1.prosody.length > 1);
  assert.deepEqual(ZUPONA_NARRATOR_F1.files, ZUPONA_NARRATOR.files, "same model files: no second system");
  assert.deepEqual(Object.keys(NARRATORS).slice(0, 4), ["zupona-narrator-1", "zupona-narrator-f1", "zupona-narrator-2", "zupona-narrator-3"], "the first four keep their order");
  assert.equal(getNarrator(undefined), NARRATORS["zupona-narrator-2"], "the young male is the default male");
  assert.equal(getNarrator(""), NARRATORS["zupona-narrator-2"]);
  assert.equal(getNarrator("zupona-narrator-1"), ZUPONA_NARRATOR, "the old male stays available");
  assert.equal(getNarrator("zupona-narrator-f1"), ZUPONA_NARRATOR_F1);
  assert.equal(getNarrator("af_heart"), null);
  assert.equal(getNarrator("__proto__"), null);
  const v = voiceFor(ZUPONA_NARRATOR_F1, 0.92);
  assert.deepEqual(v.prosody, ZUPONA_NARRATOR_F1.prosody.map(([n, w]) => [n, w]));
  assert.equal(v.speed, Math.round(0.92 * ZUPONA_NARRATOR_F1.speedScale * 1000) / 1000);
  assert.equal("prosody" in voiceFor(ZUPONA_NARRATOR, 0.92), false, "the male narrator's job is unchanged");
});

test("the female narrator's expressive read: punch lines, questions and figures lift; long sentences move faster; the male read is unchanged", async () => {
  const { ZUPONA_NARRATOR_F1, ZUPONA_NARRATOR, expressiveRead, planNarration } = await import("../src/narrator.mjs");
  const text = "In 1912, the largest ship ever built left Southampton on its first voyage, carrying more than two thousand people across the cold sea. The sea was calm. How did the safest ship in the world sink so quickly?";
  const { jobs } = planNarration({ lines: [{ scene: "SC1", text }] });
  const read = expressiveRead(ZUPONA_NARRATOR_F1, jobs[0]);
  assert.equal(read.length, 3);
  assert.equal(read[0][0].lift, true, "a clause with a figure lifts");
  assert.ok(read[0].every((c) => c.factor === Math.round(ZUPONA_NARRATOR_F1.expression.longSpeed * ZUPONA_NARRATOR_F1.expression.openerSpeed * 1000) / 1000), "a long opening sentence");
  assert.ok(read[1].every((c) => c.lift && c.factor === ZUPONA_NARRATOR_F1.expression.punchSpeed), "a punch line is slower and lifts");
  assert.equal(read[2].at(-1).lift, true, "a question lifts where it lands");
  assert.equal(read[2][0].factor, 1);
  assert.ok(expressiveRead(ZUPONA_NARRATOR, jobs[0]).flat().every((c) => c.factor === 1 && !c.lift));
  const total = ZUPONA_NARRATOR_F1.expression.lift.reduce((a, [, w]) => a + w, 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
});

test("the cinematic male narrator and the tension read: a turn in the story is slower and leaves a longer silence", async () => {
  const { ZUPONA_NARRATOR_3, ZUPONA_NARRATOR_F1, NARRATORS, getNarrator, expressiveRead, planNarration } = await import("../src/narrator.mjs");
  assert.equal(getNarrator("zupona-narrator-3"), ZUPONA_NARRATOR_3);
  assert.ok(Object.hasOwn(NARRATORS, "zupona-narrator-3"));
  for (const blend of [ZUPONA_NARRATOR_3.voice, ZUPONA_NARRATOR_3.prosody, ZUPONA_NARRATOR_3.expression.lift, ZUPONA_NARRATOR_F1.voice]) {
    assert.ok(Math.abs(blend.reduce((a, [, w]) => a + w, 0) - 1) < 1e-9);
    assert.ok(blend.length > 1, "a designed blend, not a stock voice");
  }
  const { jobs } = planNarration({ lines: [{ scene: "SC1", text: "The engineers checked the gallery every spring and wrote the same report. But nobody read the last page." }] });
  for (const who of [ZUPONA_NARRATOR_3, ZUPONA_NARRATOR_F1]) {
    const read = expressiveRead(who, jobs[0]);
    assert.equal(read[0].at(-1).pause, 0);
    assert.ok(read[1].at(-1).pause > 0, "a tense sentence leaves a longer silence after it");
    assert.ok(read[1][0].factor < read[0][0].factor / who.expression.openerSpeed, "and is read slower");
  }
});
