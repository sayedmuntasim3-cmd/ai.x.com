import test from "node:test";
import assert from "node:assert/strict";
import { scoreFilm, filmScoreMarkdown, READY_SCORE } from "../src/film-score.mjs";

const files = {
  "agents.json": { agents: [{ role: "quality-picture-match", note: "10 of 53 lines named by their picture (19 %), stock 9 %", findings: [{ shot: "S1", severity: "warn", reason: "no picture names it" }] }] },
  "sync-audit.json": { share: 0.66, worst: [{ at: 12.76, kind: "number", off: 4.22 }] },
  "attention.json": { score: 20, weak: [{ start: 40, reasons: ["nothing"], changed: false }] },
  "hold.json": { first30: 93, midpoint: 45, target: { first30: 70, midpoint: 50 }, points: [1], below: [100] },
  "sound-score.json": { score: 6.7 },
  "shots.json": { shots: [{ id: "S1", start: 70 }] },
};

test("the score is measured from the film's own files, never rounded up, and names 5 weakest moments", () => {
  const r = scoreFilm(files);
  assert.equal(r.measured, 5);
  assert.ok(r.score !== null && r.score < READY_SCORE && !r.ready);
  assert.ok(r.parts.find((p) => p.id === "picture-match").score < 3);
  assert.deepEqual(r.weakest.map((w) => w.kind).sort(), ["attention", "hold", "picture", "sync"]);
  assert.match(filmScoreMarkdown(r), /weakest moments/);
});

test("a film that clears every floor is Ready; no files means no score, not a made-up one", () => {
  const good = scoreFilm({ "sync-audit.json": { share: 1 }, "attention.json": { score: 95 }, "sound-score.json": { score: 9 } });
  assert.ok(good.ready);
  const none = scoreFilm({});
  assert.equal(none.score, null);
  assert.equal(none.ready, false);
});
