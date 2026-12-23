import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { capacityRow, cleanLog, sameAsAlone, spearman, starved, table } from "./capacity-report.mjs";

const T = "2026-12-21T17:00:00.0000000Z ";
// Lines copied from run 50848013391 (selftest=teton, 21 Dec 2026).
const FILM = [
  "Cache not found for input keys: picture-search-50848013391, picture-search-",
  "\u001b[36;1m echo \"match: 1 of 2 shots show their words (99%)\"",
  "- Director pass: the free brain wrote 3 of 3 batches; 50 of 79 beats are its own, the rest come from the voice's words.",
  "topic bank: 347 AI illustrations in the niche pool; no eyes could look (the free day is used up), so the 0 made for teton-dam itself are used unseen",
  "- Edit Director: the free brain answered 5 of 6 batches, merged with the shot plan's sound cues; 17 transitions",
  "- Ran on code, not on a brain (the free brains' day was used up): V5. The film is finished with the code fallbacks",
  "Searches: 322 picture shots, each from its own sentence; 56 written by the free brain, 266 from the words.",
  "Search per provider: topic-bank 594 asked / 0 skipped / 0 limited / 13 s; wikimedia 300 asked / 294 skipped / 8 limited / 472 s",
  "eyes: 188 checked locally, 14 rejected (flags 0, filler 8, people 3, text 0, unread 134), 127 doubted by the small model and only lowered (1570 s)",
  "Critic: the free brain did not answer a batch (Groq: used up); those shots stay unjudged.",
  "Held-ladder (b2): SC0009-2 takes the on-topic picture met:1 the film found elsewhere.",
  "match: 74 of 322 shots show their words (23%), 0 held, worst 5: SC0009-2",
].map((l) => T + l).join("\n");
const FINISH = ["Scorecard: 7.7/10 over 13 of 13 dimensions", "- pictures: 2.7/10 (frame judge)", "shot-check: 1 read, 1 fit, 0 partly, 0 do not fit, 16 unread"].map((l) => T + l).join("\n");

test("a run's log becomes one row, and the echoed shell script is never read as a result", () => {
  const r = capacityRow(FILM, FINISH);
  assert.equal(r.match, 23);
  assert.equal(r.pictures, 2.7);
  assert.equal(r.average, 7.7);
  assert.deepEqual([r.directorBatches, r.directorOf, r.editBatches], [3, 3, 5]);
  assert.deepEqual([r.searchesByBrain, r.searchesByWords], [56, 266]);
  assert.deepEqual([r.eyesChecked, r.eyesUnread, r.eyesSeconds], [188, 134, 1570]);
  assert.deepEqual([r.wikimediaAsked, r.wikimediaSkipped, r.searchCache], [300, 294, "none"]);
  assert.deepEqual([r.ownerAiPool, r.ownerAiKept], [347, 0]);
  assert.deepEqual([r.finalLooks, r.finalUnread, r.criticSilent, r.filmPoolPicks], [1, 16, 1, 1]);
  assert.ok(!cleanLog(FILM).includes("99%"));
});

test("a starved film says what starved it; an unreadable log is unknown, never zero and never starved", () => {
  const s = starved(capacityRow(FILM, FINISH));
  assert.equal(s.saver, true);
  assert.equal(s.reasons.length, 5);
  const none = capacityRow("", "");
  assert.equal(none.match, null);
  assert.equal(none.eyesUnread, null);
  assert.deepEqual(starved(none), { saver: false, reasons: [] });
  assert.match(table([{ run: "1", row: none }]), /\| 1 \| \? \|/);
});

test("rank correlation: opposite order is -1, ties share a rank, too few pairs say nothing", () => {
  assert.equal(spearman([[1, 9], [2, 8], [3, 7]]), -1);
  assert.equal(spearman([[1, 1], [2, 2]]), null);
  assert.equal(spearman([[1, 5], [1, 5], [2, 6], [3, 7]]), 1);
});

test("films made together are the same as one alone only inside 0.3 on both scores, and no score is never a pass", () => {
  const f = (/** @type {string} */ run, /** @type {number | null} */ pictures, /** @type {number | null} */ average) => ({ run, row: { pictures, average } });
  const alone = f("a", 3.4, 7.7);
  assert.equal(sameAsAlone(alone, [f("b", 3.7, 7.4), f("c", 3.1, 8)]).proven, true);
  const v = sameAsAlone(alone, [f("b", 3.8, 7.7), f("c", null, 7.7)]);
  assert.deepEqual(v.films.map((x) => x.same), [false, null]);
  assert.equal(v.proven, false);
  assert.equal(sameAsAlone(alone, []).proven, false);
});

test("a film made alone that was not read stops the comparison loudly", async () => {
  const dir = await mkdtemp(join(tmpdir(), "capacity-"));
  try {
    await writeFile(join(dir, "1-film.log"), "");
    await writeFile(join(dir, "2-film.log"), "");
    const run = (/** @type {string} */ id) => spawnSync(process.execPath, [fileURLToPath(new URL("./capacity-report.mjs", import.meta.url)), "--logs", dir, "--alone", id], { encoding: "utf8" });
    const missing = run("9");
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /nothing was compared/);
    const read = run("2");
    assert.equal(read.status, 0);
    assert.match(read.stdout, /1 beside 2 \(alone\).*no score, unknown/);
    assert.match(read.stdout, /Not proven/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
