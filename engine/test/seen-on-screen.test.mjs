import test from "node:test";
import assert from "node:assert/strict";
import { attentionCurve } from "../src/retention-proxy.mjs";
import { filmMotion } from "../src/film-motion.mjs";

test("an explanation scene's drawing counts as movement", () => {
  const video = [{ start: 0, end: 5, type: "card", shotType: "diagram", url: null, motion: "none", graphic: { template: "explainScene" } }];
  assert.ok(attentionCurve({ video, durationSeconds: 5 }).windows[0].reasons.includes("movement"));
});

test("a number the voice says in words opens the film like one in digits", () => {
  const video = [{ id: "a", start: 0, end: 4, type: "clip", url: "x" }, { id: "t", start: 4, end: 8, type: "card", shotType: "title" }];
  const said = (text) => filmMotion(video, { captions: [{ start: 0, end: 4, text }], sfx: [] }).coldOpen;
  assert.equal(said("fifty-one men were working").momentAt, 0);
  assert.equal(said("one day on the river").momentAt, null);
});
