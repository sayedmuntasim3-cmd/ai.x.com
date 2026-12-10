import test from "node:test";
import assert from "node:assert/strict";
import { budgetCuts } from "../engine/src/cut-budget.mjs";
import { cutsPerMinute, STANDARD } from "./critic.mjs";

// The critic's own counter agrees with the budget: a dense 3.4 s film (the Hyatt voice measured 22 cuts in its busiest minute).
test("after the cut budget the critic's busiest minute is within its frenetic limit", () => {
  const video = [];
  for (let t = 0, n = 0; t < 400; t += 3.4, n += 1) {
    const end = Math.min(400, t + 3.4);
    video.push({ id: `SC${n}-1`, start: Math.round(t * 1000) / 1000, end: Math.round(end * 1000) / 1000, frames: Math.round((end - t) * 30), type: "clip" });
  }
  const before = Math.max(...cutsPerMinute(video).map((m) => m.cuts));
  assert.ok(before > STANDARD.freneticCuts, `fixture must start over the limit (${before})`);
  const { video: after } = budgetCuts(video, { fps: 30 });
  const busiest = Math.max(...cutsPerMinute(after).map((m) => m.cuts));
  assert.ok(busiest <= STANDARD.freneticCuts, `busiest minute ${busiest}`);
  assert.ok(busiest >= 10, "still a lively cut rate");
});
