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
    { id: "A", type: "card", start: 2, end: 3, frames: 30 }, // a second long: nothing left to give
    { id: "B", type: "card", text: "Created after a collapse in 1974", start: 3, end: 6, frames: 90 },
    { id: "C", type: "card", counter: true, text: "50", start: 6, end: 6.8, frames: 24 },
  ];
  const r = landNumbers(video, w, { fps: 30 });
  assert.equal(r.moved.length, 0);
  assert.equal(video[1].start, 3);
});

/** Film-shaped shots laid end to end: [id, seconds, extra]. */
const lay = (rows, at = 0) => rows.map(([id, sec, x]) => { const v = { id, type: "clip", start: at, end: Math.round((at + sec) * 1000) / 1000, frames: Math.round(sec * 30), ...x }; at = v.end; return v; });
const solid = (video, frames, end) => {
  assert.equal(video.reduce((n, v) => n + v.frames, 0), frames);
  assert.ok(Math.abs(video.at(-1).end - end) < 0.002);
  for (let i = 1; i < video.length; i += 1) assert.ok(Math.abs(video[i].start - video[i - 1].end) < 0.02);
};

test("landNumbers: when the shot before is too short to give the time, the ones before it pass it along (film 572, SC0068-4)", () => {
  const video = lay([["68-1", 4], ["68-2", 2.5], ["68-3", 2.566], ["68-4", 3, { type: "card", graphic: { template: "callout", data: { value: "240" } } }]]);
  const from = video[3].start, frames = video.reduce((n, v) => n + v.frames, 0), end = video.at(-1).end;
  const r = landNumbers(video, [{ text: "240", start: from - 1.63, end: from - 1.1 }], { fps: 30 });
  assert.equal(r.moved.length, 1);
  assert.ok(r.rippled.length >= 1);
  assert.ok(Math.abs(video[3].start - (from - 1.63)) <= 0.12);
  assert.ok(video.every((v) => v.frames >= 30));
  solid(video, frames, end);
});

test("landNumbers: a number that comes in early and is short takes its time from the shot after it", () => {
  const video = lay([["a", 3], ["n", 1.2, { type: "card", counter: true, text: "240" }], ["b", 4]]);
  const r = landNumbers(video, [{ text: "240", start: 4, end: 4.4 }], { fps: 30 });
  assert.equal(r.moved.length, 1);
  assert.ok(Math.abs(video[1].start - 3.92) < 0.04 && video[1].frames >= 30);
  solid(video, 246, 8.2);
});

test("landNumbers: a second graphic for the same number is folded into the one that lands on the word (film 572, SC0096-1)", () => {
  const video = lay([["95", 3], ["96-1", 1.5, { type: "card", graphic: { template: "callout", data: { value: "4 million" } } }], ["96-2", 3, { type: "card", counter: true, text: "4 million" }]]);
  const r = landNumbers(video, [{ text: "4", start: 4.6, end: 4.8 }, { text: "million", start: 4.8, end: 5.2 }], { fps: 30 });
  assert.deepEqual(r.folded.map((x) => x.id), ["96-1"]);
  assert.deepEqual(video.map((v) => v.id), ["95", "96-2"]);
  solid(video, 225, 7.5);
});

test("landNumbers: making room never takes another number off its own word", () => {
  const video = lay([["a", 4], ["n1", 1.1, { type: "card", counter: true, text: "17" }], ["b", 1.1], ["n2", 3, { type: "card", counter: true, text: "240" }]]);
  const w = [{ text: "17", start: 4.05, end: 4.4 }, { text: "240", start: 4.7, end: 5.2 }];
  landNumbers(video, w, { fps: 30 });
  assert.ok(Math.abs(video[1].start - 4.05) <= 0.3);
  solid(video, 276, 9.2);
});

test("landNumbers: a second graphic for a number that was just shown on its word is folded into it (film 592, SC0150-1)", () => {
  const video = lay([["a", 4], ["n1", 1, { type: "card", graphic: { template: "callout", data: { value: 10, text: "years" } } }], ["n2", 2.6, { type: "card", counter: true, text: "10 years" }], ["b", 4]]);
  const frames = video.reduce((n, v) => n + v.frames, 0), end = video.at(-1).end;
  const r = landNumbers(video, [{ start: 4.1, end: 4.4, text: "10" }, { start: 4.4, end: 4.9, text: "years" }]);
  assert.deepEqual(r.folded.map((x) => x.id), ["n2"]);
  assert.deepEqual(video.map((v) => v.id), ["a", "n1", "b"]);
  solid(video, frames, end);
});

test("landNumbers: adjacent paired approximations cannot fold into the first value alone", () => {
  const number = (text) => ({ type: "card", counter: true, text });
  const pair = number("about 40 and 60 gallons a minute");
  const one = number("40 gallons a minute");
  for (const [first, second, said] of [[one, pair, 4.1], [pair, one, 5.1], [pair, one, 4.1], [one, pair, 5.1]]) {
    const video = lay([["before", 4], ["first", 1, first], ["second", 2, second], ["after", 4]]);
    const r = landNumbers(video, [{ text: "forty", start: said, end: said + 0.3 }]);
    assert.deepEqual(r.folded, []);
    assert.deepEqual(video.map((v) => v.id), ["before", "first", "second", "after"]);
    solid(video, 330, 11);
  }
});

test("landNumbers: identical paired graphics still fold, distinct second values or units do not", () => {
  const number = (text) => ({ type: "card", counter: true, text });
  for (const [second, expected] of [["about 40 and 60 gallons a minute", ["second"]], ["about 40 and 70 gallons a minute", []], ["about 40 and 60 feet", []]]) {
    const video = lay([["before", 4], ["first", 1, number("about 40 and 60 gallons a minute")], ["second", 2, number(second)], ["after", 4]]);
    const r = landNumbers(video, [{ text: "forty", start: 4.1, end: 4.4 }]);
    assert.deepEqual(r.folded.map((x) => x.id), expected);
    solid(video, 330, 11);
  }
});

test("landNumbers: identical early paired graphic can fold into its on-word duplicate", () => {
  const number = { type: "card", counter: true, text: "about 40 and 60 gallons a minute" };
  const video = lay([["before", 4], ["first", 1, number], ["second", 2, number], ["after", 4]]);
  const r = landNumbers(video, [{ text: "forty", start: 5.1, end: 5.4 }]);
  assert.deepEqual(r.folded.map((x) => x.id), ["first"]);
  assert.deepEqual(video.map((v) => v.id), ["before", "second", "after"]);
  solid(video, 330, 11);
});
