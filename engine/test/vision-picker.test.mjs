// D2 — a picture is chosen only after a free vision model agrees it shows the sentence.
// The model is mocked here: a launch line must keep the launch photo and refuse the Moon-surface one,
// several shots must go out in one request per batch, and a second ask for the same (picture, sentence)
// must cost nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { VISION_MIN_SCORE, createVisionCache, scorePicture, scorePictures } from "../src/vision-picker.mjs";

const LAUNCH = { id: "launch", title: "Apollo 11 lifts off from Pad 39A", previewUrl: "https://pics.test/launch.jpg" };
const MOON = { id: "moon", title: "Astronaut beside the flag on the Moon", previewUrl: "https://pics.test/moon.jpg" };

/** A look that answers from a table of scores by image URL. */
const lookFrom = (table, calls = { n: 0, urls: [] }) => ({
  calls,
  look: async (_question, url) => {
    calls.n += 1;
    calls.urls.push(url);
    return JSON.stringify({ score: table[url] ?? 5, reason: `mock for ${url}` });
  },
});

test("a launch sentence keeps the launch photo and rejects the Moon-surface photo", async () => {
  const mock = lookFrom({ [LAUNCH.previewUrl]: 9, [MOON.previewUrl]: 3 });
  const shot = { id: "SC0003-2", sentence: "The rocket lifts off from Pad 39A at 9:32 in the morning.", candidates: [MOON, LAUNCH] };
  const r = await scorePicture(null, shot, { look: mock.look, cache: createVisionCache() });
  assert.equal(r.pick?.id, "launch");
  assert.equal(r.bestScore, 9);
  assert.deepEqual(r.rejected.map((c) => c.id), ["moon"]);
  const moon = r.scores.find((s) => s.candidate.id === "moon");
  assert.ok(moon.score < VISION_MIN_SCORE, `the Moon photo scored ${moon.score}`);
});

test("a picture under 7 is never picked, even when it is the best offered", async () => {
  const mock = lookFrom({ [LAUNCH.previewUrl]: 6, [MOON.previewUrl]: 5 });
  const r = await scorePicture(null, { sentence: "The rocket lifts off from Pad 39A.", candidates: [MOON, LAUNCH] }, { look: mock.look, cache: createVisionCache() });
  assert.equal(r.pick, null);
  assert.equal(r.rejected.length, 2);
});

test("an unreadable answer is unknown, never a zero", async () => {
  const look = async () => "I could not look at that picture.";
  const r = await scorePicture(null, { sentence: "A wellhead under pressure.", candidates: [LAUNCH] }, { look, cache: createVisionCache() });
  assert.equal(r.pick, null);
  assert.equal(r.scores[0].score, null);
  assert.equal(r.rejected.length, 0, "an unknown verdict must not ban the picture");
});

test("several shots go out in batches and every shot is scored", async () => {
  const shots = Array.from({ length: 5 }, (_, i) => ({
    id: `SC000${i}-1`,
    sentence: `Shot number ${i}.`,
    candidates: [{ id: `c${i}`, previewUrl: `https://pics.test/${i}.jpg` }],
  }));
  let calls = 0;
  const model = async (prompt, images) => {
    calls += 1;
    assert.ok(Array.isArray(images) && images.length >= 1, "a batch carries its pictures");
    assert.match(prompt, /Score 0-10/);
    return JSON.stringify({ shots: images.map((url) => ({ key: "b", scores: [{ index: 0, score: 8, reason: `saw ${url}` }] })) });
  };
  const r = await scorePictures(model, shots, { cache: createVisionCache(), batch: 2 });
  assert.equal(r.length, 5);
  assert.equal(calls, 3, `5 shots at 2 a request is 3 requests, got ${calls}`);
  for (const shot of r) {
    assert.equal(shot.pick?.id, shot.scores[0].candidate.id);
    assert.equal(shot.bestScore, 8);
  }
});

test("a verdict is cached per (picture, sentence): the second ask costs nothing", async () => {
  const mock = lookFrom({ [LAUNCH.previewUrl]: 9, [MOON.previewUrl]: 2 });
  const cache = createVisionCache();
  const shot = { sentence: "The rocket lifts off from Pad 39A.", candidates: [MOON, LAUNCH] };
  await scorePicture(null, shot, { look: mock.look, cache });
  assert.equal(mock.calls.n, 2);
  const again = await scorePicture(null, shot, { look: mock.look, cache });
  assert.equal(mock.calls.n, 2, "the cache re-used both verdicts");
  assert.equal(again.pick?.id, "launch");
  assert.equal(again.bestScore, 9);
  // The same picture over a different sentence is a different question, and is asked again.
  await scorePicture(null, { sentence: "They walked on the Moon.", candidates: [MOON, LAUNCH] }, { look: mock.look, cache });
  assert.equal(mock.calls.n, 4);
});
