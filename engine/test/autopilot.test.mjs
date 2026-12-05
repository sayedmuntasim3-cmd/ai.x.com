import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { runAutopilot, draftMessage, AUTOPILOT_MAX_ROUNDS, AUTOPILOT_PASS_SCORE } from "../src/autopilot.mjs";

describe("autopilot", () => {
  it("returns immediately when score already passes", async () => {
    const r = await runAutopilot({ score: () => 85, fixes: [] });
    assert.equal(r.score, 85);
    assert.equal(r.draft, false);
    assert.equal(r.rounds.length, 0);
  });

  it("runs fix rounds when below threshold", async () => {
    let score = 60;
    const r = await runAutopilot({
      score: () => score,
      fixes: [[() => { score = 70; return Promise.resolve({ ok: true }); }]],
      maxRounds: 2,
    });
    assert.equal(r.rounds.length, 2);
    assert.equal(r.draft, true);
  });

  it("stops early when score reaches threshold", async () => {
    let score = 60;
    const r = await runAutopilot({
      score: () => score,
      fixes: [[() => { score = 85; return Promise.resolve({ ok: true }); }]],
      maxRounds: 2,
    });
    assert.equal(r.rounds.length, 1);
    assert.equal(r.draft, false);
    assert.equal(r.score, 85);
  });

  it("draft message carries reasons in both languages", () => {
    const m = draftMessage(["hook too late", "too few cuts"]);
    assert.ok(m.en.includes("hook too late"));
    assert.ok(m.bn.includes("hook too late"));
  });

  it("constants are correct", () => {
    assert.equal(AUTOPILOT_MAX_ROUNDS, 2);
    assert.equal(AUTOPILOT_PASS_SCORE, 80);
  });
});
