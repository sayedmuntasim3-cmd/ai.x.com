import test from "node:test";
import assert from "node:assert/strict";
import { snapShots } from "../src/sync-snap.mjs";
import { syncAudit } from "../src/sync-audit.mjs";

const words = [
  { text: "the", start: 0, end: 0.3 },
  { text: "walkway", start: 0.4, end: 1 },
  { text: "fell", start: 3.0, end: 3.4 },
  { text: "114", start: 6.0, end: 6.5 },
  { text: "died", start: 6.6, end: 7 },
];
const shots = [
  { id: "A", type: "live-video", start: 0, end: 2.2 },
  { id: "B", type: "live-video", start: 2.2, end: 5 },
  { id: "C", type: "stat", text: "114", start: 5, end: 8 },
];

test("a cut in a pause lands on the next word and a number card lands on its number; the voice never moves", () => {
  const before = syncAudit({ words, shots });
  const r = snapShots(shots, words);
  const after = syncAudit({ words, shots: r.shots });
  assert.ok((after.share ?? 0) > (before.share ?? 0));
  assert.equal(r.shots[1].start, 3);
  assert.equal(r.shots[0].end, 3);
  assert.equal(r.shots[2].start, 6);
  assert.equal(r.numbersMoved, 1);
  assert.equal(shots[1].start, 2.2, "the input is not edited");
});

test("a move that would leave a shot under a second is refused", () => {
  const r = snapShots([{ id: "A", type: "live-video", start: 0, end: 0.8 }, { id: "B", type: "live-video", start: 0.8, end: 5 }], [{ text: "x", start: 0.4, end: 0.5 }]);
  assert.equal(r.moved, 0);
});

// W10: a cut in a pause lands on the word even when the shot after it is short, or when only "the end of the word just said" fits.
test("a cut in a pause moves to the end of the word just said when the next word's start would make a shot too short", () => {
  const words = [{ text: "dead.", start: 18.54, end: 18.84 }, { text: "it", start: 19.46, end: 19.6 }];
  const shots = [{ id: "a", start: 15, end: 19.15, type: "live-video" }, { id: "b", start: 19.15, end: 20.35, type: "live-video" }];
  const r = snapShots(shots, words);
  assert.equal(r.moved, 1);
  assert.ok(r.shots[1].start <= 18.87 && r.shots[1].start >= 18.84);
  assert.equal(r.shots[0].end, r.shots[1].start);
});

test("a shot already shorter than the minimum is never made shorter, but may grow", () => {
  const words = [{ text: "weak.", start: 128.4, end: 128.74 }, { text: "later", start: 130.52, end: 130.9 }];
  const shots = [{ id: "a", start: 126, end: 129.86, type: "live-video" }, { id: "b", start: 129.86, end: 130.2, type: "kinetic-type" }];
  const r = snapShots(shots, words);
  assert.ok(Number(r.shots[1].end) - Number(r.shots[1].start) >= 0.34 - 1e-6);
});

import { landNumbers } from "../src/sync-snap.mjs";
import { syncOffsets } from "../src/sound-score.mjs";

test("landNumbers: renderer number graphics land on their spoken word both ways; frames stay exact", () => {
  const fps = 30;
  const w = [
    { text: "it", start: 0, end: 0.2 }, { text: "took", start: 0.3, end: 0.6 }, { text: "114", start: 4.0, end: 4.5 }, { text: "lives", start: 4.6, end: 5 },
    { text: "and", start: 9, end: 9.2 }, { text: "1981", start: 9.3, end: 10 }, { text: "was", start: 10.1, end: 10.4 },
  ];
  const shot = (id, a, b, x = {}) => ({ id, type: "card", start: a, end: b, frames: Math.round((b - a) * fps), ...x });
  const video = [
    shot("A", 0, 2.5),
    shot("B", 2.5, 7, { counter: true, text: "114" }), // early by 1.5 s: moves later
    shot("C", 7, 11),
    shot("D", 11, 14, { graphic: { template: "callout", data: { value: "1981" } } }), // late by 1.7 s: moves earlier
  ];
  const total = video.reduce((n, v) => n + v.frames, 0);
  const g = (vs) => vs.map((v) => ({ at: v.start, number: v.counter ? v.text : v.graphic?.data?.value ?? "" })).filter((x) => /\d/.test(x.number));
  const before = syncOffsets(g(video), w).filter((o) => Math.abs(o.offset) > 0.3).length;
  const r = landNumbers(video, w, { fps });
  const after = syncOffsets(g(video), w).filter((o) => Math.abs(o.offset) > 0.3).length;
  assert.equal(before, 2);
  assert.equal(after, 0);
  assert.equal(r.moved.length, 2);
  assert.equal(video.reduce((n, v) => n + v.frames, 0), total);
  for (let i = 1; i < video.length; i += 1) assert.equal(video[i].start, video[i - 1].end);
});

test("landNumbers: never squeezes a shot under a second, never moves a phrase card that merely contains a number", () => {
  const w = [{ text: "in", start: 0.5, end: 0.6 }, { text: "1974", start: 0.7, end: 1.2 }, { text: "50", start: 3.3, end: 3.6 }];
  const video = [
    { id: "A", type: "card", start: 0, end: 3, frames: 90 },
    { id: "B", type: "card", text: "Created after a collapse in 1974", start: 3, end: 6, frames: 90 },
    { id: "C", type: "card", counter: true, text: "50", start: 6, end: 6.8, frames: 24 },
  ];
  const r = landNumbers(video, w, { fps: 30 });
  assert.equal(r.moved.length, 0);
  assert.equal(video[1].start, 3);
});
