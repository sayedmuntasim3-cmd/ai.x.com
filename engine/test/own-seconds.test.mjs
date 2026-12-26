import test from "node:test";
import assert from "node:assert/strict";
import { ownSeconds, replayedShots } from "../src/own-seconds.mjs";

const clip = (id, url, start, end, extra = {}) => ({ id, type: "clip", url, start, end, frames: Math.round((end - start) * 30), sourceIn: 0, ...extra });
const still = (id, start, end, url = `https://x/${id}.jpg`) => clip(id, url, start, end, { still: true });
const A = "https://x/a.mp4";

test("a second showing of a long clip takes a piece not yet shown", async () => {
  const video = [clip("s1", A, 0, 4), still("p", 4, 8), clip("s2", A, 8, 12)];
  assert.deepEqual(replayedShots(video), ["s2"]);
  const r = await ownSeconds(video, { duration: async () => 30 });
  assert.equal(replayedShots(r.video).length, 0);
  assert.equal(r.video[2].sourceIn, 7);
  assert.equal(r.video[2].playsOn, true);
  assert.equal(video[2].sourceIn, 0);
});

test("a short clip does not return at once: an unused spare that fits as well takes the shot", async () => {
  const spares = [{ url: "https://x/p.jpg", still: true, relevance: 9 }, { url: "https://x/weak.jpg", still: true, relevance: 3 }, { url: "https://x/unknown.jpg", still: true }, { url: "https://x/new.jpg", still: true, relevance: 7 }];
  const video = [clip("s1", A, 0, 4), still("p", 4, 8), clip("s2", A, 8, 12, { relevance: 6, spares })];
  const r = await ownSeconds(video, { duration: async () => 5 });
  assert.equal(r.video[2].url, "https://x/new.jpg");
  assert.equal(r.video[2].still, true);
  assert.ok(r.video[2].move);
});

test("with no spare the shots beside it share its seconds, no still past six seconds", async () => {
  const video = [still("p", 0, 4), clip("s1", A, 4, 8), still("q", 8, 12), clip("s2", A, 12, 15.5), still("r", 15.5, 18.5)];
  const r = await ownSeconds(video, { duration: async () => 4 });
  assert.equal(r.video.length, 4);
  assert.deepEqual(r.video.slice(2).map((v) => [v.start, v.end]), [[8, 14], [14, 18.5]]);
});

test("nothing free: the shot stays and is named", async () => {
  const video = [clip("s1", A, 0, 4), { id: "c", type: "card", text: "x", start: 4, end: 8 }, clip("s2", A, 8, 12)];
  const r = await ownSeconds(video, { duration: async () => 4 });
  assert.deepEqual(r.left, ["s2"]);
  assert.equal(r.video.length, 3);
});

test("with no fitting still the clip returns once, three minutes on, and no sooner again", async () => {
  const spares = [{ url: "https://x/weak.jpg", still: true, relevance: 3 }];
  const card = (id, start, end) => ({ id, type: "card", text: "x", start, end });
  const video = [clip("s1", A, 0, 4, { relevance: 6 }), card("c", 4, 200), clip("s2", A, 200, 204, { relevance: 6, spares }), card("d", 204, 400), clip("s3", A, 400, 404, { relevance: 6, spares })];
  const r = await ownSeconds(video, { duration: async () => 4 });
  assert.deepEqual(r.changed.map((c) => [c.id, c.how]), [["s2", "return"]]);
  assert.equal(r.video[2].url, A);
  assert.deepEqual(r.left, ["s3"]);
});
