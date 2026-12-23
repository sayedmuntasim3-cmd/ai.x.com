import { test } from "node:test";
import assert from "node:assert/strict";
import { executeOrders } from "./judge-execute.mjs";
import { judgeFrames } from "../engine/src/frame-judge.mjs";
import { weakFilm, wordsOf } from "../engine/test/fixtures/judge-films.mjs";

const manual = () => {
  const f = weakFilm();
  return { f, orders: judgeFrames(f).fixOrders.filter((o) => !o.auto) };
};

test("every non-picture order is run by the module that owns it, on a copy", () => {
  const { f, orders } = manual();
  const before = JSON.stringify(f.timeline);
  const r = executeOrders({ orders, timeline: f.timeline, words: wordsOf(f.timeline.narration) });
  assert.equal(JSON.stringify(f.timeline), before, "the input timeline is untouched");
  const done = Object.fromEntries(r.changes.map((c) => [c.action, c.executor]));
  assert.match(done["split-hook"], /paceVideo/);
  assert.match(done["add-move"], /planRetentionBeats/);
  assert.match(done["insert-mechanism"], /design-fill/);
  assert.match(done["retime-card"], /retime|editVisuals/);
  assert.match(done["add-sound"], /retention/);
  assert.ok(r.delegated.some((d) => d.runner === "render/thumb-guarantee.mjs"), "thumbnails go to thumb-guarantee");
});

test("the planned re-score rises and a mechanism is only drawn from the shot's own words", () => {
  const { f, orders } = manual();
  const r = executeOrders({ orders, timeline: f.timeline, words: wordsOf(f.timeline.narration) });
  const before = judgeFrames(f), after = judgeFrames({ ...f, timeline: r.timeline, frames: undefined });
  assert.ok(after.score > before.score, `${before.score} -> ${after.score}`);
  const d = (x, id) => x.dimensions.find((y) => y.id === id).score;
  assert.ok(d(after, "mechanism") > d(before, "mechanism"));
  assert.ok(d(after, "sound") > d(before, "sound"));
  for (const v of r.timeline.video.filter((s) => s.designFill)) assert.ok(v.graphic?.template, "a drawn shot names its template");
  assert.ok(r.unrun.every((u) => u.why.length > 10), "what could not run says why");
});

test("cards get their reading time and no card is held past 8 s", () => {
  const { f, orders } = manual();
  const r = executeOrders({ orders, timeline: f.timeline, words: [] });
  for (const c of r.timeline.video.filter((s) => s.shotType === "quote")) assert.ok(c.end - c.start <= 8);
  const j = judgeFrames({ ...f, timeline: r.timeline, frames: undefined }).dimensions.find((x) => x.id === "textPages");
  assert.ok(j.score >= 8, `text pages ${j.score}`);
});

test("a title is chosen only from candidates that pass; with none it says so", () => {
  const { f } = manual();
  const none = executeOrders({ orders: [{ action: "retitle", dimension: "title", shots: [], from: 0, to: 0 }], timeline: f.timeline });
  assert.match(none.unrun[0].why, /no title candidates/);
});

test("a re-make leaves the revision orders in the run folder, and the planner's punch-ins land on their shots", async () => {
  const { mkdtempSync, readFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { writeRunFromPack } = await import("./edit-pack.mjs");
  const dir = mkdtempSync(join(tmpdir(), "rev-"));
  const pack = { script: [{ id: "C1", title: "", markdown: "x" }], shots: [], words: [], revision: { round: 1, orders: [{ dimension: "hook", action: "split-hook", shots: [], from: 0, to: 3 }] } };
  writeRunFromPack(pack, [], dir);
  assert.equal(JSON.parse(readFileSync(join(dir, "revision-orders.json"), "utf8")).orders[0].action, "split-hook");
  const f = weakFilm();
  const r = executeOrders({ orders: [{ action: "add-move", dimension: "motion", shots: [], from: 0, to: 0 }], timeline: f.timeline, words: wordsOf(f.timeline.narration) });
  assert.ok(r.timeline.video.some((s) => (s.punchIns ?? []).length), "a punch-in sits on a shot, as seconds from its start");
});

test("a photograph given a move stays a photograph (ffmpeg cannot seek into a .jpg as if it were footage)", () => {
  const video = [{ id: "a", type: "clip", still: true, url: "x.jpg", start: 0, end: 4, frames: 120 }];
  const r = executeOrders({ orders: [{ action: "add-move", dimension: "motion", shots: [], from: 0, to: 0 }], timeline: { video, captions: [], narration: [] }, words: [] });
  for (const v of r.timeline.video) { assert.equal(v.still, true); assert.ok(v.move, "it has a move"); }
});
