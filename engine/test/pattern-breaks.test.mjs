import test from "node:test";
import assert from "node:assert/strict";
import { breakLongPatterns } from "../src/film-motion.mjs";

const video = Array.from({ length: 10 }, (_, i) => ({ start: i * 5, end: i * 5 + 5, type: "clip", shotType: "live-video", scene: "SC1" }));

test("a 50 s run of the same kind of picture gets breaks so no stretch passes 20 s", () => {
  const r = breakLongPatterns(video, { duration: 50, sfx: [{ token: "AUTO-WHOOSH", start: 24.75 }] });
  assert.ok(r.added.length >= 2);
  assert.ok(r.added.some((a) => a.at === 25 && a.transition === "whip"), "a whoosh into the cut makes it a whip");
  const edges = [0, ...r.video.filter((v) => v.transition).map((v) => v.start), 50];
  for (let i = 1; i < edges.length; i += 1) assert.ok(edges[i] - edges[i - 1] <= 20);
  assert.equal(video.filter((v) => v.transition).length, 0, "the input is not changed");
});

test("a film already broken often enough is left alone", () => {
  const mixed = video.map((v, i) => (i % 3 === 0 ? { ...v, still: true, shotType: "archive-photo" } : v));
  assert.equal(breakLongPatterns(mixed, { duration: 50 }).added.length, 0);
});

test("a long stretch whose every cut is a soft dissolve still gets a break (Deepwater 798 kept 33.43 s)", () => {
  const video = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, type: "clip", still: true, start: i * 5, end: i * 5 + 5, ...(i ? { transition: "dissolve" } : {}) }));
  const r = breakLongPatterns(video, { duration: 40 });
  assert.ok(r.added.length >= 1, "a dissolve near the middle becomes a break");
  assert.ok(r.video.some((v) => v.transition === "zoom" || v.transition === "whip"));
});
