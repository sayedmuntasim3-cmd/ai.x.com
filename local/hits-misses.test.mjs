import test from "node:test";
import assert from "node:assert/strict";
import { has, measure, pairs, load } from "../tools/research/hits-misses.mjs";

const v = (title, ratio, seconds = 600) => ({ title, ratio, seconds, day: "Mon", hour: 11, chapters: 0 });

test("a pair is right when the hit scores higher; a tie counts half, as a coin does", () => {
  const vids = [v("a", 3, 1800), v("b", 0.2, 600), v("c", 0.3, 1800)];
  assert.deepEqual(pairs(vids, (x) => x.seconds), { right: 1.5, n: 2, hits: 1, misses: 2 });
});

test("a feature is judged inside each channel, and counted in hits and in misses", () => {
  const vids = [...Array(4)].flatMap(() => [v("worst one", 4), v("plain", 0.25)]);
  const m = measure([{ videos: vids }], { re: "worst" });
  assert.equal(m.up, 1);
  assert.equal(m.inHits, 1);
  assert.equal(m.inMisses, 0);
  assert.ok(has({ minMinutes: 10 }, v("x", 1, 600)));
});

test("the committed data loads: every video has a finite ratio to its neighbours", () => {
  const channels = load();
  assert.equal(channels.length, 12);
  assert.ok(channels.every((c) => c.videos.every((x) => Number.isFinite(x.ratio))));
});
