// A shot whose picture cannot be downloaded must never leave black in the film (Apollo 28 Nov: 3.5 s of
// black at 15.1 s; Chicago self-test 29 Nov: shot SC0008-1 black). Its brief goes on the paper card.

import assert from "node:assert/strict";
import test from "node:test";

import { applyStandInCard, standInCard } from "./fallback-card.mjs";

test("a shot with no words of its own keeps its brief on the paper card", () => {
  assert.deepEqual(standInCard({ text: "", brief: "R3 ships", type: "clip" }), { text: "R3 ships", style: "paper" });
});

test("a shot that already had words keeps them and its own look", () => {
  assert.deepEqual(standInCard({ text: "The river turned", style: "plain" }), { text: "The river turned", style: "plain" });
});

test("no brief: the title stands in, and the card is still the light paper one", () => {
  assert.deepEqual(standInCard({ text: "  ", title: "Deepwater Horizon" }), { text: "Deepwater Horizon", style: "paper" });
});

test("nothing to say: the card is still paper, never the renderer's black ground", () => {
  assert.deepEqual(standInCard({}), { text: "", style: "paper" });
});

test("applying it changes the shot in place", () => {
  const shot = { text: "", brief: "R1 kinetic-type card", type: "clip" };
  applyStandInCard(shot);
  assert.equal(shot.text, "R1 kinetic-type card");
  assert.equal(shot.style, "paper");
});
