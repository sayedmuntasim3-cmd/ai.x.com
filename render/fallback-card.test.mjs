// A shot whose picture cannot be downloaded must never leave black in the film (Apollo 28 Nov: 3.5 s of
// black at 15.1 s; Chicago self-test 29 Nov: shot SC0008-1 black). Its brief goes on the paper card.

import assert from "node:assert/strict";
import test from "node:test";

import { applyStandInCard, standInCard } from "./fallback-card.mjs";

test("a planner brief never reaches the screen: only its quoted words do", () => {
  assert.deepEqual(standInCard({ text: "", brief: "R3 work, 2010", type: "clip" }), { text: "", style: "paper" });
  assert.deepEqual(standInCard({ text: "", brief: "R3 ships", title: "Deepwater Horizon" }), { text: "Deepwater Horizon", style: "paper" });
  assert.deepEqual(standInCard({ text: "", brief: 'R1 kinetic-type card "None of this was hidden."' }), { text: "None of this was hidden.", style: "paper" });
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
  const shot = { text: "", brief: 'R1 kinetic-type card "the rig is on fire"', type: "clip" };
  applyStandInCard(shot);
  assert.equal(shot.text, "the rig is on fire");
  assert.equal(shot.style, "paper");
});
