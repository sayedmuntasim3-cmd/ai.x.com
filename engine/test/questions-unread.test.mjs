import { test } from "node:test";
import assert from "node:assert/strict";
import { renderedAttention } from "../src/retention-proxy.mjs";
import { scorecard } from "../src/film-score.mjs";

const video = Array.from({ length: 12 }, (_, i) => ({ start: i * 5, end: i * 5 + 5, type: "clip", shotType: "live-video", url: `u${i}` }));

test("questions nobody could read leave the reading as it was, marked, and the film is not Ready on them", () => {
  const read = renderedAttention({ video, durationSeconds: 60 });
  const unread = renderedAttention({ video, durationSeconds: 60, questionsUnread: true });
  assert.equal(unread.outOf10, read.outOf10);
  assert.deepEqual(unread.unmeasured, ["open question"]);
  assert.ok(!unread.lacking.includes("question"));
  const card = scorecard({ "attention-seen.json": unread });
  assert.equal(card.ready, false);
  assert.ok(card.notes.some((n) => /not measured \(no brain/.test(n.en)));
  assert.match(String(card.dimensions.find((d) => d.id === "retention")?.weakest), /open question: not measured/);
});
