import test from "node:test";
import assert from "node:assert/strict";
import { splitLongShots, isDesignedMoment } from "../src/split-shots.mjs";

const clip = (id, s, e) => ({ id, type: "clip", url: "https://x.test/a.jpg", start: s, end: e, frames: Math.round((e - s) * 30), scene: "SC1", shot: 1 });
test("a long picture shot keeps its picture on the first part; the rest are empty slots for the bank fill; frames and time are conserved", () => {
  const { video, split } = splitLongShots([clip("SC1-1", 0, 10.55)], { fps: 30 });
  assert.equal(split[0].parts, 3);
  assert.equal(video.length, 3);
  assert.equal(video[0].type, "clip");
  assert.deepEqual(video.slice(1).map((v) => v.type), ["card", "card"]);
  assert.equal(video[0].start, 0); assert.equal(video.at(-1).end, 10.55);
  assert.equal(video.reduce((n, v) => n + v.frames, 0), Math.round(10.55 * 30));
  for (let i = 1; i < video.length; i += 1) assert.equal(video[i].start, video[i - 1].end, "no gap, no overlap");
  assert.deepEqual(video.map((v) => v.id), ["SC1-1", "SC1-1.2", "SC1-1.3"]);
});
test("a designed moment (a map) keeps its graphic on the LAST part, so the film can open on a photograph", () => {
  const map = { id: "SC1-1", type: "card", shotType: "locator", map: { lat: 39, lon: -94, label: "Kansas City" }, start: 0, end: 10.55, frames: 317, scene: "SC1", shot: 1 };
  assert.equal(isDesignedMoment(map), true);
  const { video } = splitLongShots([map], { fps: 30 });
  assert.equal(video.length, 3);
  assert.ok(!video[0].map && !video[1].map && video[2].map, "the map is on the last part");
  assert.equal(video[0].text, "");
});
test("a shot under the limit is left alone; cuts snap to a spoken word", () => {
  assert.equal(splitLongShots([clip("A", 0, 5.9)]).video.length, 1);
  const caps = [{ start: 0, end: 9, text: "x", words: [{ text: "a", start: 0, end: 1 }, { text: "b", start: 3.4, end: 4 }, { text: "c", start: 6.9, end: 7.5 }] }];
  const { video } = splitLongShots([clip("A", 0, 10)], { captions: caps });
  assert.ok(video[1].start === 3.4 || video[1].start === 3.333 || Math.abs(video[1].start - 3.4) < 0.01, `cut at ${video[1].start}`);
});

test("splitting only makes as many new slots as the budget allows, but the opening shot is always split (the hook)", () => {
  const open = { id: "A", type: "card", shotType: "locator", map: { lat: 1, lon: 1, label: "x" }, start: 0, end: 10, frames: 300, scene: "S", shot: 1 };
  const later = clip("B", 10, 20);
  const { video, split } = splitLongShots([open, later], { fps: 30, budget: 0 });
  assert.deepEqual(split.map((s) => s.id), ["A"]);
  assert.equal(video.filter((v) => String(v.id).startsWith("B")).length, 1, "B has no slot to fill, so it stays one shot");
});

test("beatSplit cuts a held still into parts of the SAME picture, each with its own move, and leaves footage and graphics alone", async () => {
  const { beatSplit } = await import("../src/split-shots.mjs");
  const still = { ...clip("S1-1", 0, 13), still: true, move: { kind: "push", amount: 0.06, dir: 1 }, transition: "slide", fadeOut: true };
  const footage = clip("S2-1", 13, 25);
  const { video, split } = beatSplit([still, footage], { fps: 30 });
  assert.deepEqual(split, [{ id: "S1-1", parts: 3 }]);
  const parts = video.filter((v) => String(v.id).startsWith("S1-1"));
  assert.equal(parts.length, 3);
  assert.ok(parts.every((p) => p.url === still.url && p.type === "clip"), "the same picture");
  assert.deepEqual(parts.map((p) => !!p.contiguous), [false, true, true]);
  assert.ok(parts[1].move.kind !== parts[0].move.kind && parts[2].move.kind !== parts[1].move.kind, "never the same move twice running");
  assert.equal(parts.reduce((n, p) => n + p.frames, 0), still.frames, "frames conserved");
  assert.equal(parts[1].transition, undefined);
  assert.equal(video.filter((v) => v.id === "S2-1").length, 1, "footage is not split");
});

test("a plain card straight after a still holds that picture in a new move; a quotation, a number and a card after a graphic stay", async () => {
  const { holdPictureOverCards } = await import("../src/split-shots.mjs");
  const pic = { ...clip("P", 0, 4), still: true, shotType: "archival-video", move: { kind: "push", amount: 0.05, dir: 1 } };
  const video = [pic,
    { id: "C1", type: "card", shotType: "kinetic-type", text: "The rods carried the load.", start: 4, end: 8 },
    { id: "N", type: "card", shotType: "stat", text: "114 people", start: 8, end: 11 },
    { id: "C2", type: "card", shotType: "kinetic-type", text: "Another typed sentence.", start: 11, end: 15 }];
  const { held } = holdPictureOverCards(video);
  assert.deepEqual(held, [{ id: "C1", from: "P" }]);
  assert.equal(video[1].type, "clip");
  assert.equal(video[1].url, pic.url);
  assert.notEqual(video[1].move.kind, "push");
  assert.equal(video[2].type, "card");
  assert.equal(video[3].type, "card", "after a graphic there is no picture to hold");
});

test("a held picture borrowed from a film keeps playing that film from beside the donor's window, never a frozen first frame", async () => {
  const { holdPictureOverCards, heldFootage } = await import("../src/split-shots.mjs");
  const film = { id: "F", type: "clip", url: "https://archive.org/download/x/a%20film.mp4", start: 0, end: 4, sourceIn: 300, still: true, move: { kind: "push", amount: 0.05, dir: 1 } };
  const video = [film, { id: "C1", type: "card", shotType: "kinetic-type", text: "The rods carried the load.", start: 4, end: 8 }];
  holdPictureOverCards(video);
  assert.equal(video[1].still, undefined);
  assert.equal(video[1].sourceIn, 304);
  // A donor that comes after the held beat: the footage before its window.
  assert.deepEqual(heldFootage({ url: "https://a/b.webm?x=1", start: 10, end: 14, sourceIn: 60 }, { start: 4, end: 10 }), { sourceIn: 54 });
  assert.deepEqual(heldFootage({ url: "https://a/b.mp4", start: 10, end: 14, sourceIn: 1 }, { start: 4, end: 10 }), { sourceIn: 0 });
  assert.deepEqual(heldFootage({ url: "https://a/b.jpg", start: 0, end: 4 }, { start: 4, end: 8 }), { still: true, sourceIn: 0 });
});

test("a drawing planned with the script is never cut in two, however long; any other long card still is", async () => {
  const { splitLongShots } = await import("../src/split-shots.mjs");
  const card = { type: "card", shotType: "diagram", graphic: { template: "mechanism" }, start: 40, end: 48, frames: 240 };
  assert.equal(splitLongShots([{ ...card, id: "P", visualPlan: true }]).split.length, 0);
  assert.equal(splitLongShots([{ ...card, id: "D" }]).split.length, 1);
});
test("a split designed moment keeps the edit's transition and dip on the cut into the scene, not inside it", () => {
  const map = { id: "SC2-1", type: "card", shotType: "locator", map: { lat: 39, lon: -94, label: "Kansas City" }, transition: "whip", fadeIn: 0.4, start: 0, end: 10.55, frames: 317, scene: "SC2", shot: 1 };
  const { video } = splitLongShots([map], { fps: 30 });
  assert.equal(video[0].transition, "whip");
  assert.equal(video[0].fadeIn, 0.4);
  assert.ok(video.slice(1).every((v) => !v.transition && !v.fadeIn), "nothing named inside the scene");
});
