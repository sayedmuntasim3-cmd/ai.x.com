import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { checkJudgeRecord, gapsFileText, judgeFilm, judgeForPage, judgeRelease, judgeTrend, referenceTargets } from "../src/film-judge.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * A film measured like the winners: early number and stake, short shots, half graphics, frequent turns.
 * The numbers follow engine/src/watch-measured.mjs (15 measured films: 4.5 s a shot, first reveal at
 * 29.5%, last at 72.3%); the fixture moves with the measured targets, not the other way round.
 */
const GOOD = {
  lengthSeconds: 960,
  hookText: "On the night of April twentieth, two thousand ten, eleven men died on a rig in the Gulf of Mexico.",
  firstNumberAtSec: 4,
  firstStakeAtSec: 12,
  wordsPerMinute: 148,
  avgShotSeconds: 4.5,
  shares: { archive: 0.3, mapsDiagramsAnimation: 0.5, onScreenText: 0.1, talkingHeads: 0, stock: 0.1 },
  chapterTurnsSec: [0, 80, 240, 400, 560, 720, 880],
  revealsSec: [283, 694],
  musicStyle: "low strings under the voice",
  ending: "The last thirty seconds answer the question and name three sources.",
};
const GOOD_REPORT = { critic: { measures: { integratedLufs: -14, longestSilence: 0.5, endingSourceCount: 3 } } };

/** A slow film: a late first number, one shot every 20 s, no graphics, no chapter turns, no reveal. */
const WEAK = {
  lengthSeconds: 900,
  hookText: "This is a film about a disaster that happened a long time ago in the sea.",
  firstNumberAtSec: 240,
  firstStakeAtSec: 300,
  wordsPerMinute: 140,
  avgShotSeconds: 20,
  shares: { archive: 0.1, mapsDiagramsAnimation: 0, onScreenText: 0, talkingHeads: 0, stock: 0.9 },
  chapterTurnsSec: [],
  revealsSec: [],
  musicStyle: "none",
  ending: "It fades out.",
};
const WEAK_REPORT = { audio: { integratedLufs: -19, longestSilence: 2.4 }, endingSourceCount: 0 };

test("a film like the winners scores high and has nothing to fix", () => {
  const j = judgeFilm({ watch: GOOD, report: GOOD_REPORT });
  assert.ok(j.score >= 90, `score ${j.score} should be high`);
  assert.ok(j.gaps.length <= 1, `gaps: ${JSON.stringify(j.gaps)}`);
  assert.equal(j.outOf, 100);
  assert.equal(j.points.possible, 100, "every check is measurable with a full report");
});

test("every gap names a real stage and a file that exists in this repository", () => {
  const j = judgeFilm({ watch: WEAK, report: WEAK_REPORT });
  assert.ok(j.score !== null && j.score < 55, `score ${j.score} should be low`);
  assert.ok(j.gaps.length >= 3 && j.gaps.length <= 5, `5 biggest gaps at most, got ${j.gaps.length}`);
  for (const g of j.gaps) {
    assert.ok(g.text.en.length > 10 && g.text.bn.length > 10, `gap ${g.id} carries both languages`);
    assert.ok(existsSync(join(ROOT, g.file)), `gap ${g.id} names ${g.file}, which must exist`);
    assert.ok(g.stage && g.file, `gap ${g.id} names its stage and file`);
  }
  assert.equal(j.gaps[0].id, "hook", "the biggest loss in a slow film is the hook");
  const ids = new Set(j.gaps.map((g) => g.id));
  assert.ok(ids.has("cuts") && ids.has("graphics") && ids.has("pacing"), `expected cuts, graphics, pacing; got ${[...ids]}`);
});

test("a measure the film never reported is left out of the score, never counted as a pass or a zero", () => {
  const j = judgeFilm({ watch: GOOD, report: null });
  const sound = j.checks.find((c) => c.id === "sound");
  const ending = j.checks.find((c) => c.id === "ending");
  assert.equal(sound?.earned, null);
  assert.equal(ending?.earned, null);
  assert.equal(j.points.possible, 80, "30 points (sound, ending, loudness range) are unmeasured and excluded from the 110");
  // Three checks need the film's own report: sound, the ending's sources, and the loudness range.
  assert.equal(judgeForPage({ ...j, at: "2026-11-29T00:00:00Z" })?.unmeasured, 3);
  assert.ok(!j.gaps.some((g) => g.id === "sound" || g.id === "ending"), "nothing is blamed for an unmeasured check");
});

test("targets say where each number comes from", () => {
  const few = referenceTargets({ n: 2, summary: { shotSeconds: { median: 4 } } });
  assert.equal(few.shotSeconds.value, 4, "a measured median is used even before 5 films");
  assert.match(few.shotSeconds.source, /craft floor/);
  const many = referenceTargets({ n: 12, summary: { shotSeconds: { median: 6.7 }, graphicsShare: { median: 0.49 } } });
  assert.match(many.shotSeconds.source, /measured in 12 films/);
  assert.equal(many.graphicsShare.value, 0.49);
});

test("the judge record is checked before it is stored", () => {
  const base = {
    score: 71,
    at: "2026-11-29T10:00:00.000Z",
    model: "gemini-3.8-flash",
    checks: [{ id: "hook", max: 20, earned: 12, result: "fail" }],
    gaps: [{ id: "hook", stage: "shot plan", file: "local/voice-film.mjs", text: { en: "The hook is late.", bn: "হুক দেরিতে।" } }],
    watch: GOOD,
  };
  assert.equal(checkJudgeRecord(base).ok, true);
  assert.match(/** @type {any} */ (checkJudgeRecord({ ...base, score: 120 })).error, /0 to 100/);
  assert.match(/** @type {any} */ (checkJudgeRecord({ ...base, gaps: [{ ...base.gaps[0], text: { en: "x" } }] })).error, /Bangla/);
  assert.match(/** @type {any} */ (checkJudgeRecord({ ...base, watch: { lengthSeconds: 9 } })).error, /watch record/);
  assert.match(/** @type {any} */ (checkJudgeRecord({ ...base, gaps: [1, 2, 3, 4, 5, 6] })).error, /at most 5/);
});

test("GAPS.md keeps hand-written notes, writes one task line per film, and never duplicates a film", () => {
  const first = { filmId: "aaaa", at: "2026-11-28T12:00:00Z", score: 63, gaps: [{ id: "graphics", stage: "render", file: "render/render-film.mjs", text: { en: "Maps are thin.", bn: "ম্যাপ কম।" } }, { id: "cuts", stage: "shot plan", file: "local/voice-film.mjs", text: { en: "Shots run long.", bn: "শট লম্বা।" } }] };
  const second = { filmId: "bbbb", at: "2026-11-29T12:00:00Z", score: 70, gaps: [{ id: "pacing", stage: "shot plan", file: "local/voice-film.mjs", text: { en: "Few chapter turns.", bn: "চ্যাপ্টারের মোড় কম।" } }] };
  const manual = "# Gaps the judge found (round 3, D1)\n\n- [ ] A person wrote this line.\n";
  const once = gapsFileText([first, second], manual);
  assert.match(once, /A person wrote this line/);
  assert.match(once, /film bbbb · score 70\/100 · Few chapter turns/);
  assert.match(once, /film aaaa · score 63\/100 · Maps are thin/);
  assert.match(once, /also: Shots run long/);
  assert.ok(once.indexOf("film bbbb") < once.indexOf("film aaaa"), "newest film first");
  const twice = gapsFileText([first, second, { ...first, at: "2026-11-29T18:00:00Z", score: 66 }], once);
  assert.equal((twice.match(/film aaaa/g) ?? []).length, 1, "the same film is written once");
  assert.match(twice, /score 66\/100/, "the newer judgment of that film wins");
});

test("the score trend is one line per Pacific day", () => {
  const judges = [
    { at: "2026-11-28T09:00:00Z", score: 60 },
    { at: "2026-11-28T23:00:00Z", score: 70 },
    { at: "2026-11-29T09:00:00Z", score: 80 },
  ];
  const rows = judgeTrend(judges);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { day: "2026-11-28", films: 2, average: 65, best: 70 });
  assert.equal(rows[1].average, 80);
});

test("the loudness range the owners' own film failed is scored, and a film that never measured it is unmeasured", () => {
  // 1.7 LU is the voice alone (docs/missions/proof/p1/FINAL.md); the floor is 3.5 LU, so a mix with no
  // dynamics earns part of the check and names the mix as the place to fix it.
  const flat = judgeFilm({ watch: GOOD, report: { critic: { measures: { integratedLufs: -14, longestSilence: 0.5, endingSourceCount: 3, lra: 1.7 } } } });
  const check = flat.checks.find((c) => c.id === "lra");
  assert.equal(check?.value, 1.7);
  assert.equal(check?.target, 3.5);
  assert.ok((check?.earned ?? 0) < 10 && (check?.earned ?? 0) > 0);
  assert.ok(flat.gaps.some((g) => g.id === "lra"), "the gap names the mix");
  assert.equal(flat.gaps.find((g) => g.id === "lra")?.file, "render/mix.mjs");
  // A mix with the winners' dynamics earns the whole check.
  const wide = judgeFilm({ watch: GOOD, report: { critic: { measures: { integratedLufs: -14, longestSilence: 0.5, endingSourceCount: 3, lra: 6 } } } });
  assert.equal(wide.checks.find((c) => c.id === "lra")?.earned, 10);
  assert.ok(!wide.gaps.some((g) => g.id === "lra"));
  // No LRA in the report is unmeasured: neither a pass nor a zero.
  assert.equal(judgeFilm({ watch: GOOD, report: GOOD_REPORT }).checks.find((c) => c.id === "lra")?.earned, null);
});

test("a film is released only when the critic passes and the judge scores at least 8 of 10", () => {
  assert.deepEqual(judgeRelease({ judge: { score: 84 }, critic: { verdict: "pass" } }).release, true);
  const blocked = judgeRelease({ judge: { score: 62 }, critic: { verdict: "block" } });
  assert.equal(blocked.release, false);
  assert.deepEqual(blocked.blockers, ["D1 judge score", "critic verdict"]);
  assert.match(blocked.checklist[0].detail, /the floor is 80\/100/);
  // Exactly 80 is a pass (8 of 10); 79 is not.
  assert.equal(judgeRelease({ judge: { score: 80 }, critic: { verdict: "pass" } }).release, true);
  assert.equal(judgeRelease({ judge: { score: 79 }, critic: { verdict: "pass" } }).release, false);
  // Nothing measured, nothing released, and never a silent pass.
  const empty = judgeRelease({});
  assert.equal(empty.release, false);
  assert.deepEqual(empty.checklist.map((c) => c.status), ["skip", "skip"]);
});
