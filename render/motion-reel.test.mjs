// The motion proof reel's own grammar (task B2): the reel is the proof that every element of the house
// motion language exists and is cut the way the winners cut. These checks are pure: no browser, no
// ffmpeg, so a broken reel plan fails in CI before anything renders.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DESIGN_EVERY, DESIGNED, MOVES, REEL, REEL_FRAME, plan } from "./motion-reel.mjs";
import { MAP_FLY } from "./maps.mjs";

const { scenes, seconds } = plan();
/** The graphic a scene draws: a moment carries its own template. */
const templateOf = (/** @type {any} */ s) => (s.kind === "moment" ? s.template : s.kind);

test("the reel is 60 seconds of full 16:9, never letterboxed", () => {
  assert.equal(Math.round(seconds * 10) / 10, 60);
  assert.equal(REEL_FRAME.width / REEL_FRAME.height, 16 / 9);
  assert.equal(REEL_FRAME.width, 1920);
  for (const s of scenes) assert.ok(s.frames > 0 && s.seconds > 0, `${s.id} has no length`);
});

test("every element B2 names is in the reel", () => {
  const kinds = new Set(scenes.map((s) => s.kind));
  const templates = new Set(scenes.map(templateOf));
  for (const kind of ["still", "map", "route", "timeline", "quote", "document"]) {
    assert.ok(kinds.has(kind), `the reel is missing ${kind}`);
  }
  for (const tpl of ["chapter", "kinetic", "counter"]) assert.ok(templates.has(tpl), `the reel is missing ${tpl}`);
  // A designed moment sits over a real picture, not on plain black.
  const moment = scenes.find((s) => s.kind === "moment");
  assert.ok(moment && /** @type {any} */ (moment).photo, "a moment is drawn on plain black");
  const quote = scenes.find((s) => s.kind === "quote");
  assert.ok(quote && /** @type {any} */ (quote).photo, "the quote card has no picture under it");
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
  // The fly-in map and the route map are different templates: one lands on a pin, the other draws a track.
  const templates = scenes.filter((s) => DESIGNED.includes(s.kind)).map(templateOf);
  for (let i = 1; i < templates.length; i += 1) assert.notEqual(templates[i], templates[i - 1], `${templates[i]} twice running`);
});

test("every picture moves, and never twice with the same move running", () => {
  const pictures = scenes.filter((s) => s.kind === "still" || s.kind === "moment" || s.kind === "quote");
  assert.ok(!scenes.some((s) => s.kind === "chapter"), "a chapter card is drawn over a picture, never alone on black");
  assert.ok(pictures.length >= 3, "the reel must show moving pictures throughout");
  assert.ok(new Set(MOVES.map((m) => m.kind)).size === MOVES.length, "two moves share a name");
  for (const m of MOVES) assert.ok(["inOut", "out", "linear"].includes(m.ease), `${m.kind} has no house easing`);
  assert.ok(MOVES.every((m) => m.kind !== "hold"), "a living photo never holds still");
  // No two pictures in a row use the same move.
  for (let i = 1; i < pictures.length; i += 1) {
    assert.notEqual(/** @type {any} */ (pictures[i]).move, /** @type {any} */ (pictures[i - 1]).move, `${pictures[i].id} repeats the move before it`);
  }
  // And no photograph is used twice.
  const photos = pictures.map((s) => /** @type {any} */ (s).photo);
  assert.equal(new Set(photos).size, photos.length, "a photograph repeats in the reel");
});

test("the map flies from the region to the place, and lands sharp", () => {
  assert.ok(MAP_FLY.wideDeg >= 30 && MAP_FLY.wideDeg <= 90, "the map does not start wide enough to be a fly-in");
  const close = MAP_FLY.wideDeg / MAP_FLY.zoom;
  assert.ok(close >= 10 && close <= 20, `the map lands at ${close.toFixed(1)}° of longitude`);
});

test("the only fade to black is the ending", () => {
  assert.equal(scenes.filter((s) => /** @type {any} */ (s).final).length, 1, "one closing shot");
  assert.ok(/** @type {any} */ (scenes.at(-1)).final, "the closing shot is last, so the fade is never mid-film");
});
