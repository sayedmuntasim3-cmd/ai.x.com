import { test } from "node:test";
import assert from "node:assert/strict";
import { judgeFrames } from "../src/frame-judge.mjs";
import { reviseLoop, swapsFromOrders } from "../src/judge-revise.mjs";
import { weakFilm } from "./fixtures/judge-films.mjs";

/** A pack for the weak film: every picture shot has the pick and two alternatives, one of them real archive. */
function packOf(film) {
  return {
    shots: film.timeline.video.map((s, i) => ({
      id: s.id, start: s.start, end: s.end,
      pick: { id: `stock:${i}`, licence: "CC0-1.0", mediaUrl: "https://x/1.mp4", sourcePageUrl: s.sourcePageUrl },
      candidates: [
        { id: `stock:${i}`, licence: "CC0-1.0", mediaUrl: "https://x/1.mp4", sourcePageUrl: s.sourcePageUrl },
        { id: `alt:${i}`, licence: "CC0-1.0", mediaUrl: "https://x/2.mp4", sourcePageUrl: `https://www.pexels.com/photo/alt${i}` },
        { id: `arch:${i}`, licence: "CC0-1.0", mediaUrl: "https://x/3.mp4", sourcePageUrl: `https://commons.wikimedia.org/wiki/File:arch${i}` },
      ],
    })),
  };
}

test("picture orders become swaps from the shot's own alternatives; archive orders pick archive", () => {
  const film = weakFilm();
  const r = judgeFrames(film);
  const { swaps } = swapsFromOrders(r.fixOrders, packOf(film));
  assert.ok(swaps.length > 0);
  assert.ok(swaps.every((s) => /^(alt|arch):/.test(s.candidateId)));
  const arch = r.fixOrders.find((o) => o.action === "repick-archive");
  for (const id of arch?.shots ?? []) {
    const s = swaps.find((x) => x.shotId === id);
    if (s) assert.match(s.candidateId, /^arch:/);
  }
  assert.equal(new Set(swaps.map((s) => s.shotId)).size, swaps.length);
});

test("an order with no usable alternative is reported, never invented", () => {
  const { swaps, skipped } = swapsFromOrders([{ dimension: "pictureWord", action: "repick", shots: ["SC9999-1"], auto: true }], { shots: [] });
  assert.equal(swaps.length, 0);
  assert.equal(skipped[0].why, "not in the edit pack");
});

test("one revision round lifts the Hyatt-shaped film's score (before -> after) and lists what is left", async () => {
  let film = weakFilm();
  const pack = packOf(film);
  const remake = async (/** @type {any[]} */ swaps) => {
    for (const s of swaps) {
      const shot = film.timeline.video.find((v) => v.id === s.shotId);
      const cand = pack.shots.find((p) => p.id === s.shotId).candidates.find((c) => c.id === s.candidateId);
      pack.shots.find((p) => p.id === s.shotId).pick = cand;
      shot.sourcePageUrl = cand.sourcePageUrl; shot.url = cand.sourcePageUrl + "/img"; shot.relevance = 0.34;
    }
  };
  const loop = await reviseLoop({ judge: async () => judgeFrames(film), pack: async () => pack, remake });
  console.log(`before ${loop.first.score}/10 -> after ${loop.last.score}/10; rounds ${JSON.stringify(loop.rounds)}`);
  assert.ok(loop.rounds.length >= 1 && loop.rounds.length <= 2);
  assert.ok(/** @type {number} */ (loop.last.score) > /** @type {number} */ (loop.first.score) + 0.5);
  const arch = (r) => r.dimensions.find((d) => d.id === "archive").score;
  assert.ok(arch(loop.last) > arch(loop.first));
  assert.equal(loop.ready, false, "motion, graphics, hook and sound orders are not picture swaps, so the film is honestly not Ready");
  assert.ok(loop.last.fixOrders.some((o) => !o.auto));
});

test("the loop stops at 2 rounds, when the score does not rise, and when the budget is used", async () => {
  const film = weakFilm();
  const pack = packOf(film);
  let n = 0;
  const flat = await reviseLoop({ judge: async () => judgeFrames(film), pack: async () => pack, remake: async () => { n += 1; } });
  assert.equal(n, 1);
  assert.equal(flat.rounds[0].stoppedBecause, "the score did not rise");
  const late = await reviseLoop({ judge: async () => judgeFrames(film), pack: async () => pack, remake: async () => { n += 1; }, startedAt: 0, now: () => 5 * 3600 * 1000 });
  assert.equal(late.rounds[0].stoppedBecause, "time budget used");
  assert.equal(n, 1);
  let i = 0;
  const climbing = await reviseLoop({ judge: async () => ({ score: 3 + i, ready: false, fixOrders: [{ dimension: "pictureWord", action: "repick", shots: [film.timeline.video[i].id, film.timeline.video[i + 1].id], auto: true }] }), pack: async () => pack, remake: async () => { i += 1; } });
  assert.equal(climbing.rounds.length, 2);
});
