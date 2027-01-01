import assert from "node:assert/strict";
import test from "node:test";
import { calmHook, HOOK_PACE } from "../src/hook-pace.mjs";

const lay = (rows) => { let at = 0; return rows.map(([sec, x], i) => { const v = { id: `S${i}`, type: "clip", start: at, end: Math.round((at + sec) * 1000) / 1000, frames: Math.round(sec * 30), ...x }; at = v.end; return v; }); };

test("an opening of 12 cuts comes down to the winners' middle; frames, order and the first shot stay", () => {
  const video = lay([[3], [2.8], [2.8], [3], [2.8], [2.3], [2.3], [3], [2.4], [2], [3], [5], [5]]);
  const total = video.reduce((n, v) => n + v.frames, 0);
  const r = calmHook(video);
  assert.equal(r.before, 12);
  assert.ok(r.after <= 8 && r.after >= HOOK_PACE.cuts, `${r.after} cuts`);
  assert.equal(r.video.reduce((n, v) => n + v.frames, 0), total);
  assert.equal(r.video[0].id, "S0");
  assert.ok(r.video.every((v) => v.frames <= 180));
  for (let i = 1; i < r.video.length; i += 1) assert.equal(r.video[i].start, r.video[i - 1].end);
  assert.equal(video.length, 13, "the list passed in is not changed");
  assert.deepEqual(calmHook(r.video).given, []);
});

test("a number, a graphic or a chapter is never taken, and nothing is held past the limit", () => {
  const video = lay([[3], [2.5, { type: "card", counter: true, text: "305 feet" }], [2.5, { graphic: { template: "callout" } }], [2.5, { chapterTitle: "Chapter 1" }], [2.5, { text: "June 5, 1976", type: "card" }], [2.5, { counter: true }], [2.5, { title: "A name" }], [2.5, { moment: {} }], [2.5, { map: {} }], [2.5, { chart: {} }], [6]]);
  assert.deepEqual(calmHook(video).given, []);
  assert.deepEqual(calmHook(lay(Array.from({ length: 9 }, () => [3.2]))).given, [], "two of 3.2 s would hold 6.4 s");
});

test("the film's title card is never folded away (it was, on the first real render: the hook fell to 6)", () => {
  const video = lay([[3], [2.8], [2.8], [2.8], [2.3, { type: "card", shotType: "title", text: "Teton Dam" }], [2.3], [2.8], [2.9], [2.9], [2.9], [5]]);
  assert.ok(calmHook(video).video.some((v) => v.shotType === "title" && v.start === video[4].start && v.frames === video[4].frames));
});

test("beats of 3.1 s, too long to join in pairs, give one shot's seconds to both neighbours, cut on a word", () => {
  const video = lay(Array.from({ length: 12 }, (_, i) => [3.1, { url: `https://p/${i}.jpg` }]));
  const words = Array.from({ length: 90 }, (_, i) => ({ start: i * 0.41 }));
  const r = calmHook(video, { words });
  assert.ok(r.after < 8, `${r.after} cuts`);
  assert.equal(r.video.reduce((n, v) => n + v.frames, 0), video.reduce((n, v) => n + v.frames, 0));
  for (let i = 1; i < r.video.length; i += 1) assert.ok(Math.abs(r.video[i].start - r.video[i - 1].end) < 1e-6);
  const moved = r.video.filter((v) => !video.some((x) => Math.abs(x.start - v.start) < 1e-6));
  assert.ok(moved.length > 0 && moved.every((v) => words.some((w) => Math.abs(w.start - v.start) <= 1 / 30)));
  assert.ok(r.video.every((v) => v.frames <= 180));
});
