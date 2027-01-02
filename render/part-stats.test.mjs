// A film rendered in parts reports what its parts did, not what the join did.
// The Apollo film of 28 Nov 2026 (run 46144113525) said "transitions: 0, designedShots: 0" in the
// report the gate reads, though its timeline asked for three transitions and one designed moment.

import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { applyPictureChanges, mergePartStats, pictureChanges } from "./part-stats.mjs";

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

test("a part's swapped picture reaches the join: its file, record and score, never its timing", () => {
  const plan = [{ id: "a", type: "clip", url: "u1", credit: "old", relevance: 0.4, start: 0, spares: [] }, { id: "b", type: "clip", url: "u2", start: 3, held: true }];
  const part = [{ ...plan[0], url: "s1", credit: "new", relevance: 0.3, start: 99 }, { id: "b", type: "card", url: null, start: 3 }];
  const changes = pictureChanges(part, plan.map((v) => ({ url: v.url, type: v.type })), { start: 0, end: 2 });
  const stats = /** @type {Record<string, any>} */ ({});
  mergePartStats(stats, [], ["p.mp4"], () => JSON.stringify({ stats: { sparesUsed: 1, pictureChanges: changes } }));
  assert.equal(stats.sparesUsed, 1, "the join starts without this counter and takes the parts' count");
  const film = structuredClone(plan);
  assert.equal(applyPictureChanges(film, stats.pictureChanges), 2);
  assert.deepEqual(film[0], { id: "a", type: "clip", url: "s1", credit: "new", relevance: 0.3, start: 0, spares: [] });
  assert.deepEqual(film[1], { id: "b", type: "card", url: null, start: 3 });
  assert.equal(applyPictureChanges(film, changes), 0, "a shot that no longer shows the planned file is left alone");
});

test("T19: an AI picture drawn in a part keeps its flags in the joined plan, and a real one drops them", () => {
  const planned = [{ url: "a", type: "clip" }, { url: "b", type: "clip" }];
  const drawn = [{ id: "1", type: "clip", url: "ai.jpg", ai: true, aiGenerated: true, chip: "Illustration" }, { id: "2", type: "clip", url: "real.jpg" }];
  const joined = [{ id: "1", type: "clip", url: "a" }, { id: "2", type: "clip", url: "b", ai: true, aiGenerated: true }];
  assert.equal(applyPictureChanges(joined, pictureChanges(drawn, planned, { start: 0, end: 2 })), 2);
  assert.deepEqual([joined[0].ai, joined[0].aiGenerated, joined[1].ai], [true, true, undefined]);
});

test("the colourist's pass of every part reaches the film's report, summed", () => {
  const dir = mkdtempSync(join(tmpdir(), "part-stats-"));
  const gm = (/** @type {number} */ n) => ({ measured: 10 * n, changed: n, before: { hard: n, soft: 2 * n, cast: n, banding: 0 }, after: { hard: 0, soft: n, cast: 0, banding: 0 } });
  writeFileSync(join(dir, "part-1.part.json"), JSON.stringify({ stats: { ...stats(), gradeMatch: gm(1) }, warnings: [] }));
  writeFileSync(join(dir, "part-2.part.json"), JSON.stringify({ stats: { ...stats(), gradeMatch: gm(2) }, warnings: [] }));
  const joined = /** @type {any} */ (stats());
  mergePartStats(joined, [], [join(dir, "part-1.mp4"), join(dir, "part-2.mp4")]);
  assert.deepEqual(joined.gradeMatch, { measured: 30, changed: 3, before: { hard: 3, soft: 6, cast: 3, banding: 0 }, after: { hard: 0, soft: 3, cast: 0, banding: 0 } });
});

import { proofNumbers } from "../engine/src/proof-numbers.mjs";
import { inspectAnimationMaster } from "./animation-evidence.mjs";
import { execFileSync } from "node:child_process";

test("cinema in joined parts counts once alongside flat and 3D renders and still charges empty shots", () => {
  const dir = mkdtempSync(join(tmpdir(), "joined-cinema-"));
  const joined = { ...stats(), cinemaShots: 0, threeDShots: 0, designedPlanned: 0 };
  const parts = [6, 8].map((cinemaShots, i) => {
    const stem = join(dir, String(i));
    writeFileSync(stem + ".part.json", JSON.stringify({ stats: { cinemaShots, designedShots: 21, threeDShots: 1, designedPlanned: 29 + i } }));
    return stem + ".mp4";
  });
  mergePartStats(joined, [], parts);
  assert.equal(joined.cinemaShots, 14);
  const report = { stats: joined, agents: { results: [{ findings: [{ code: "critic.diagram", severity: "block", shot: "blank" }] }] } };
  const card = proofNumbers({ video: [{ id: "blank", graphic: {} }], report }).numbers.find(n => n.id === "cardsDrawn");
  assert.equal(card?.value, 57);
  assert.equal(card?.ok, false);
});

test("animation evidence requires a complete decoded video and reports decoder failures without leaking a path", async () => {
  const dir = mkdtempSync(join(tmpdir(), "master-evidence-"));
  const file = join(dir, "sample.mp4");
  execFileSync("ffmpeg", ["-v","error","-f","lavfi","-i","testsrc2=s=320x180:r=24:d=2","-c:v","libx264","-threads","1",file]);
  const t = { video: [{ id: "a", start: 0, end: 2, graphic: { template: "mechanism", data: {} } }] };
  const ok = await inspectAnimationMaster(file, t, {});
  assert.equal(ok.measurement, "sampled");
  assert.equal(ok.pixels.frames, 16);
  const missing = await inspectAnimationMaster(file, t, {}, join(dir, "absent"));
  assert.equal(missing.measurement, "decode failed");
  assert.ok(!JSON.stringify(missing).includes(dir));
  t.video[0].end = 8;
  const short = await inspectAnimationMaster(file, t, {});
  assert.equal(short.measurement, "decode failed");
  assert.equal(short.pixels, null);
});
