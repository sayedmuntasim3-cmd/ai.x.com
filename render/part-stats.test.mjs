// A film rendered in parts reports what its parts did, not what the join did.
// The Apollo film of 28 Nov 2026 (run 46144113525) said "transitions: 0, designedShots: 0" in the
// report the gate reads, though its timeline asked for three transitions and one designed moment.

import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { mergePartStats } from "./part-stats.mjs";

const stats = () => ({ segmentsRendered: 0, audioRendered: 0, clipsFailed: 0, transitions: 0, designedShots: 0, depthShots: 0 });

test("the joined report adds what the parts made, never the work of the join it did not do", () => {
  const dir = mkdtempSync(join(tmpdir(), "part-stats-"));
  writeFileSync(join(dir, "part-1.part.json"), JSON.stringify({ part: 1, stats: { ...stats(), transitions: 2, segmentsRendered: 6 }, warnings: [] }));
  writeFileSync(join(dir, "part-2.part.json"), JSON.stringify({ part: 2, stats: { ...stats(), transitions: 1, designedShots: 1, segmentsRendered: 5 }, warnings: [] }));
  const joined = stats();
  const warnings = [];
  const read = mergePartStats(joined, warnings, [join(dir, "part-1.mp4"), join(dir, "part-2.mp4")]);
  assert.deepEqual(read, [join(dir, "part-1.part.json"), join(dir, "part-2.part.json")]);
  assert.equal(joined.transitions, 3);
  assert.equal(joined.designedShots, 1);
  assert.equal(joined.segmentsRendered, 0, "the join renders no shot, so it does not inherit the parts' count");
  assert.deepEqual(warnings, []);
});

test("a part's own warning reaches the film's report, once", () => {
  const dir = mkdtempSync(join(tmpdir(), "part-stats-"));
  const line = "Black picture for 3.5 s from 15.1 s that the script does not ask for.";
  writeFileSync(join(dir, "part-1.part.json"), JSON.stringify({ stats: { ...stats(), transitions: 1 }, warnings: [line] }));
  writeFileSync(join(dir, "part-2.part.json"), JSON.stringify({ stats: stats(), warnings: [line] }));
  const warnings = [line];
  mergePartStats(stats(), warnings, [join(dir, "part-1.mp4"), join(dir, "part-2.mp4")]);
  assert.deepEqual(warnings, [line]);
});

test("a part without a report adds nothing and does not throw", () => {
  const joined = { ...stats(), transitions: 1 };
  const warnings = [];
  assert.deepEqual(mergePartStats(joined, warnings, ["/nowhere/part-1.mp4", "parts/part-2.mp4"]), []);
  assert.equal(joined.transitions, 1);
  assert.deepEqual(warnings, []);
});

test("a counter the part did not write is left as it was", () => {
  const joined = { ...stats(), depthShots: 4 };
  mergePartStats(joined, [], ["parts/part-1.mp4"], () => JSON.stringify({ stats: { transitions: 2 } }));
  assert.equal(joined.transitions, 2);
  assert.equal(joined.depthShots, 4);
});

test("a part report that is not JSON is skipped like a missing one", () => {
  const joined = stats();
  mergePartStats(joined, [], ["parts/part-1.mp4"], () => "<html>not a report</html>");
  assert.equal(joined.transitions, 0);
});

test("W8: the parts' exposure readings reach the joined report whole, so the finish card can measure every cut", () => {
  const dir = mkdtempSync(join(tmpdir(), "part-stats-"));
  writeFileSync(join(dir, "part-1.part.json"), JSON.stringify({ stats: { ...stats(), exposure: [{ id: "S1", at: 0, luma: 118, brightness: 0 }] }, warnings: [] }));
  writeFileSync(join(dir, "part-2.part.json"), JSON.stringify({ stats: { ...stats(), exposure: [] }, warnings: [] }));
  writeFileSync(join(dir, "part-3.part.json"), JSON.stringify({ stats: { ...stats(), exposure: [{ id: "S2", at: 1, luma: 30, brightness: 0.05 }] }, warnings: [] }));
  /** @type {Record<string, any>} */
  const joined = stats();
  mergePartStats(joined, [], [1, 2, 3].map((n) => join(dir, `part-${n}.mp4`)));
  assert.deepEqual(joined.exposure.map((/** @type {any} */ e) => e.id), ["S1", "S2"]);
  assert.equal(joined.transitions, 0, "a list is never added as a number");
});
