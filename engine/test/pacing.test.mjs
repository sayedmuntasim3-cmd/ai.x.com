import assert from "node:assert/strict";
import test from "node:test";
import { PACE, beatCount, paceVideo, shotCeiling } from "../src/pacing.mjs";

const FPS = 30;
const clip = (id, start, seconds, extra = {}) => ({ id, scene: "SC1", shot: 1, start, end: start + seconds, frames: Math.round(seconds * FPS), type: "clip", url: "u", sourceIn: 1, brief: "", ...extra });

test("the hook is cut fast, tension is cut fast, a felt line holds longer", () => {
  assert.equal(shotCeiling({ at: 5, text: "calm words" }).why, "hook");
  assert.equal(shotCeiling({ at: 5 }).seconds, PACE.hook);
  assert.equal(shotCeiling({ at: 90, text: "the pressure kept rising and the alarm failed" }).why, "tension");
  assert.equal(shotCeiling({ at: 90, text: "eleven families never saw them again" }).why, "emotional");
  assert.equal(shotCeiling({ at: 90, text: "the rig sat in the Gulf" }).why, "normal");
  assert.equal(shotCeiling({ at: 90, text: "the rig sat in the Gulf", tensionAhead: true }).why, "tension");
  assert.ok(PACE.emotional > PACE.normal && PACE.normal > PACE.tension && PACE.tension <= PACE.hook);
});

test("beats are equal, never shorter than the minimum, one when the shot already fits", () => {
  assert.equal(beatCount(3, 3.2), 1);
  assert.equal(beatCount(9, 3.2), 3);
  assert.equal(beatCount(2, 0.5), 1, "a 2 s shot cannot make beats under 1.5 s");
  assert.equal(beatCount(4.4, 1), 2);
});

test("a long footage shot becomes beats that tile it exactly, the 2nd with a punch-in and a continuous in-point", () => {
  const { video, report } = paceVideo([clip("A", 0, 9.1, { transition: "whip", fadeIn: 0.3, fadeOut: 0.3 })], { fps: FPS });
  assert.equal(video.length, 3);
  assert.equal(report.split, 1);
  assert.equal(video.reduce((n, v) => n + v.frames, 0), Math.round(9.1 * FPS), "frames are conserved");
  assert.equal(video[0].start, 0);
  assert.ok(Math.abs(video[2].end - 9.1) < 0.002);
  video.forEach((v, i) => { if (i) assert.equal(v.start, video[i - 1].end, "no gap, no overlap"); });
  assert.equal(video[0].transition, "whip");
  assert.equal(video[1].transition, undefined);
  assert.equal(video[0].fadeOut, undefined, "the exit belongs to the last beat");
  assert.equal(video[2].fadeOut, 0.3);
  assert.deepEqual(video[1].punchIns, [0]);
  assert.equal(video[2].punchIns, undefined);
  assert.ok(video[1].sourceIn > video[0].sourceIn, "the footage runs on, it does not repeat");
  assert.deepEqual(video.map((v) => v.id), ["A", "A.2", "A.3"]);
  assert.ok(video.every((v) => v.frames / FPS <= PACE.hook + 0.01), "the first 30 s is cut at the hook ceiling");
});

test("W4: a still over 5.5 s is re-framed in beats (never one framing past 5.5 s), every still has its own slow move, designed moments are left alone", () => {
  const still = clip("S", 40, 8, { still: true, sourceIn: 0, move: { kind: "push", amount: 0.1, dir: 1, ease: "linear", why: "x" } });
  const a = paceVideo([still], { fps: FPS });
  assert.equal(a.video.length, 2, "8 s is two 4 s framings of the same picture");
  assert.equal(a.video[0].move.kind, "push");
  assert.notDeepEqual([a.video[0].move.kind, a.video[0].move.dir], [a.video[1].move.kind, a.video[1].move.dir], "the second beat moves another way");
  assert.deepEqual(a.video[1].punchIns, [0], "and is punched in");
  assert.ok(a.video.every((v) => v.frames / FPS <= 4.01));
  assert.equal(a.video.reduce((n, v) => n + v.frames, 0), 8 * FPS, "no frame lost");
  const locked = paceVideo([clip("L", 40, 8, { still: true, move: { kind: "hold", amount: 0, dir: 1, ease: "linear", why: "x", locked: true } })], { fps: FPS });
  assert.equal(locked.video.length, 1, "a written static is kept whole");
  const doc = paceVideo([clip("D", 40, 8, { still: true, frame: "print" })], { fps: FPS });
  assert.equal(doc.video.length, 1, "a printed page is read, not re-framed");
  const hold = paceVideo([clip("H", 40, 3.9, { still: true, move: { kind: "hold", amount: 0, dir: 1, ease: "linear", why: "x" } })], { fps: FPS });
  assert.equal(hold.video.length, 1);
  assert.equal(hold.video[0].move.kind, "push");
  assert.equal(hold.report.stillsPushed, 1);
  const mid = paceVideo([clip("M", 40, 5.5, { still: true, move: { kind: "push", amount: 0.1, dir: 1, ease: "linear", why: "x" } })], { fps: FPS });
  assert.equal(mid.video.length, 1, "5.5 s is one shot: the same picture is not counted twice");
const short = paceVideo([clip("K", 40, 4, { still: true, move: { kind: "hold", amount: 0, dir: 1, ease: "linear", why: "x" } })], { fps: FPS });
  assert.notEqual(short.video[0].move.kind, "hold", "B1: a still with no move is never left flat");
  assert.ok(short.video[0].move.amount > 0);
  // B1: no two stills in a row move the same way.
  const two = paceVideo([clip("S1", 40, 4, { still: true }), clip("S2", 44, 4, { still: true })], { fps: FPS }).video;
  assert.notDeepEqual([two[0].move.kind, two[0].move.dir], [two[1].move.kind, two[1].move.dir]);
  const same = paceVideo([clip("S3", 40, 4, { still: true, move: { kind: "push", amount: 0.05, dir: 1, ease: "linear", why: "x" } }), clip("S4", 44, 4, { still: true, move: { kind: "push", amount: 0.05, dir: 1, ease: "linear", why: "x" } })], { fps: FPS }).video;
  assert.notEqual(same[1].move.dir, same[0].move.dir, "a repeated push is turned around");
  const kept = paceVideo([clip("C", 40, 12, { counter: true }), { ...clip("B", 64, 12), type: "black" }], { fps: FPS }).video;
  assert.equal(kept.length, 2);
  const chap = paceVideo([clip("T", 52, 10, { chapterTitle: "Chapter 2" })], { fps: FPS }).video;
  assert.equal(chap.length, 2, "a chapter's opening shot is cut in two 5 s beats");
  assert.equal(chap[0].chapterTitle, "Chapter 2");
  assert.equal(chap[1].chapterTitle, undefined, "the title stays on the first beat");
});

test("B1: nothing over 6 s survives, even on an emotional line", () => {
  assert.equal(PACE.hardLimit, 6);
  const out = paceVideo([clip("E", 60, 20)], { fps: FPS, captions: [{ start: 60, end: 80, text: "eleven families lost someone" }] }).video;
  assert.ok(out.every((v) => v.frames / FPS <= 6.01), "no shot is over six seconds");
  assert.ok(out.length >= 4);
});

test("shots just before a flash, counter or chapter are cut as tension beats", () => {
  const v = [clip("A", 60, 4.2), clip("B", 64.2, 3, { counter: true })];
  const out = paceVideo(v, { fps: FPS }).video;
  assert.equal(out.length, 3, "4.2 s before a counter is split at the 3.0 s tension ceiling");
});

test("a finished kit graphic is marked once, never split, never punched in", () => {
  const card = (id, extra) => clip(id, 0, 12, { type: "card", url: null, text: "", ...extra, punchIns: [1, 5], shakes: [2] });
  const shots = [
    card("G", { graphic: { template: "callout", data: { value: 1 } } }),
    card("C", { chart: { bars: [{ label: "a", value: 1 }, { label: "b", value: 2 }] } }),
    card("M", { map: { lat: 1, lon: 2, label: "x" } }),
    clip("F", 20, 9.1),
  ];
  const { video } = paceVideo(shots, { fps: FPS });
  assert.equal(video.length, 3 + 3, "only the footage shot is split");
  for (const v of video.slice(0, 3)) { assert.equal(v.kit, true); assert.equal(v.punchIns, undefined); assert.equal(v.shakes, undefined); assert.equal(v.frames, 360); }
  assert.ok(video.slice(3).every((v) => !v.kit));
});
