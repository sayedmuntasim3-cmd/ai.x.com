import test from "node:test";
import assert from "node:assert/strict";
import { clockCheck, dropSlivers } from "../src/picture-clock.mjs";

const shot = (id, start, frames, extra = {}) => ({ id, start, end: start + frames / 30, frames, ...extra });

test("a shot of no frames gives its time to the shot before it", () => {
  // The real case: Old River SC0002-3, 21.16-21.1667 s, 0 frames after a planned drawing.
  const { video, given } = dropSlivers([shot("A", 0, 210), { id: "SC0002-3", start: 7, end: 7.0067, frames: 0 }, shot("B", 7.0067, 43)]);
  assert.deepEqual(video.map((v) => v.id), ["A", "B"]);
  assert.equal(video[0].end, 7.0067);
  assert.deepEqual(given, [{ id: "SC0002-3", to: "A", frames: 0 }]);
});

test("the film keeps every frame, also when it opens on a sliver", () => {
  const film = [shot("A", 0, 2), shot("B", 2 / 30, 60), shot("C", 62 / 30, 3), shot("D", 65 / 30, 90)];
  const { video } = dropSlivers(film);
  assert.equal(video.reduce((n, v) => n + v.frames, 0), 155);
  assert.deepEqual(video.map((v) => v.id), ["B", "D"]);
  assert.equal(video[0].start, 0);
  assert.ok(Math.abs(video[0].end - video[1].start) < 1e-9);
  assert.equal(film[0].frames, 2, "the input is not changed");
});

test("ordinary shots are left alone", () => {
  const film = [shot("A", 0, 30), shot("B", 1, 6)];
  assert.deepEqual(dropSlivers(film).video, film);
});

test("a picture 96 s short of its plan is caught, a rounding is not", () => {
  assert.equal(clockCheck(40.365, 4104, 30).ok, false);
  assert.equal(clockCheck(40.365, 4104, 30).off, -96.435);
  assert.equal(clockCheck(136.765, 4104, 30).ok, true);
  assert.equal(clockCheck(Number.NaN, 4104, 30).ok, false);
});
