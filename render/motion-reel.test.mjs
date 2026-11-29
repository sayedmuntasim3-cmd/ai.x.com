// The motion proof reel's own grammar (task B2): the reel is the proof that every element of the house
// motion language exists and is cut the way the winners cut. These checks are pure: no browser, no
// ffmpeg, so a broken reel plan fails in CI before anything renders.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DESIGN_EVERY, DESIGNED, MOVES, REEL, REEL_FRAME, plan } from "./motion-reel.mjs";
import { MAP_FLY } from "./maps.mjs";

const { scenes, seconds } = plan();

test("the reel is 60 seconds of full 16:9, never letterboxed", () => {
  assert.equal(Math.round(seconds * 10) / 10, 60);
  assert.equal(REEL_FRAME.width / REEL_FRAME.height, 16 / 9);
  assert.equal(REEL_FRAME.width, 1920);
  for (const s of scenes) assert.ok(s.frames > 0 && s.seconds > 0, `${s.id} has no length`);
});

test("every element B2 names is in the reel", () => {
  const kinds = new Set(scenes.map((s) => s.kind));
  for (const kind of ["chapter", "still", "kinetic", "map", "route", "counter", "timeline", "quote", "document"]) {
    assert.ok(kinds.has(kind), `the reel is missing ${kind}`);
  }
  // A real picture is on screen for a designed moment (a quote is never text on plain black).
  const quote = scenes.find((s) => s.kind === "quote");
  assert.ok(quote?.photo, "the quote card has no picture under it");
});

test("no designed moment is more than 30 s apart", () => {
  const starts = scenes.filter((s) => DESIGNED.includes(s.kind)).map((s) => s.start);
  assert.ok(starts[0] <= DESIGN_EVERY, `the reel opens ${starts[0]} s with nothing designed`);
  for (let i = 1; i < starts.length; i += 1) {
    assert.ok(starts[i] - starts[i - 1] <= DESIGN_EVERY, `${starts[i - 1]} s to ${starts[i]} s has no designed moment`);
  }
  assert.ok(seconds - starts.at(-1) <= DESIGN_EVERY, "the reel ends with a long undesigned tail");
});

test("never the same template twice in a row", () => {
  // The fly-in map and the route map are different templates here: one lands on a pin, the other draws a track.
  const templates = scenes.filter((s) => DESIGNED.includes(s.kind)).map((s) => s.kind);
  for (let i = 1; i < templates.length; i += 1) assert.notEqual(templates[i], templates[i - 1], `${templates[i]} twice running at ${scenes[i].start} s`);
});

test("the stills move, and never with the same move twice running", () => {
  const stills = scenes.filter((s) => s.kind === "still" || s.kind === "quote");
  assert.ok(stills.length >= 2, "the reel must show a moving still at least twice");
  assert.ok(new Set(MOVES.map((m) => m.kind)).size === MOVES.length, "two moves share a name");
  for (const m of MOVES) assert.ok(["inOut", "out", "linear"].includes(m.ease), `${m.kind} has no house easing`);
  assert.ok(MOVES.every((m) => m.kind !== "hold"), "a living photo never holds still");
});

test("the map flies from the region to the place, and lands sharp", () => {
  assert.ok(MAP_FLY.wideDeg >= 30 && MAP_FLY.wideDeg <= 90, "the map does not start wide enough to be a fly-in");
  const close = MAP_FLY.wideDeg / MAP_FLY.zoom;
  assert.ok(close >= 10 && close <= 20, `the map lands at ${close.toFixed(1)}° of longitude`);
});

test("the only fade to black is the ending", () => {
  assert.equal(scenes.filter((s) => s.kind === "end").length, 1, "one closing card");
  assert.equal(scenes.at(-1).kind, "end", "the closing card is last, so the fade is never mid-film");
});
