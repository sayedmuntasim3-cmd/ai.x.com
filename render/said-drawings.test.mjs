import { test } from "node:test";
import assert from "node:assert/strict";
import { saidDrawings, saidMoments } from "./said-drawings.mjs";
import { applyVisualPlan } from "./visual-plan.mjs";

const clocks = (/** @type {string} */ s) => saidDrawings(s).filter((d) => d.template === "clockface").map((d) => `${d.data.about ? "~" : ""}${d.data.hour}:${String(d.data.minute).padStart(2, "0")}`);
const sizes = (/** @type {string} */ s) => saidDrawings(s).filter((d) => d.template === "toscale").map((d) => `${d.data.about} ${d.data.feet} ${d.data.way} ${d.data.text}`.trim());

test("a clock time said in words is read as the time it names", () => {
  assert.deepEqual(clocks("At about nine forty-one, they closed one of the seals."), ["~9:41"]);
  assert.deepEqual(clocks("At fourteen minutes past ten, the manager sent an email."), ["10:14"]);
  assert.deepEqual(clocks("Around half past five in the morning, the water reached the ocean."), ["~5:30"]);
  assert.deepEqual(clocks("At about a quarter to three came a third."), ["~2:45"]);
  assert.deepEqual(clocks("It was about two and a half minutes to midnight."), []);
  assert.deepEqual(clocks("At seven o'clock, the visitors met."), ["7:00"]);
});

test("what only looks like a time draws no clock", () => {
  for (const s of ["It usually fell apart in fifteen minutes to an hour.", "The company built the tank at five twenty-nine Commercial Street.", "The collapse did not begin at one twenty-two in the morning.",
    "Before eleven o'clock, the sheriffs were warned.", "It took five to nine men.", "About twelve minutes after the first alarm it sounded.", "In nineteen twenty-six the dam was finished."]) assert.deepEqual(clocks(s), [], s);
});

test("a height, a depth and a length in feet keep the voice's own number and its about", () => {
  assert.deepEqual(sizes("It stood about one hundred and ninety-five feet above the stream bed."), ["about 195 up high"]);
  assert.deepEqual(sizes("in about five thousand feet of water, forty miles out"), ["about 5000 down of water"]);
  assert.deepEqual(sizes("The dam was six hundred and sixty-one feet long."), ["661 long long"]);
  assert.deepEqual(sizes("a lone slab more than a hundred feet high"), ["over 100 up high"]);
  assert.deepEqual(sizes("a concrete wall 67 feet long"), ["67 long long"]);
});

test("a range, a height over the sea, a distance down the river and a few feet draw no size", () => {
  for (const s of ["they stopped fourteen to sixteen feet down", "nine hundred and one feet above sea level", "a hundred and fifty feet below the toe of the dam", "a hole three feet deep", "forty cubic feet a second"]) assert.deepEqual(sizes(s), [], s);
});

test("people and stretches of time are counted, an age, a part or a rate is not", () => {
  const counts = (/** @type {string} */ s) => saidDrawings(s).filter((d) => d.data.value).map((d) => `${d.template} ${d.data.value} ${d.data.text}`);
  assert.deepEqual(counts("The explosion killed eleven men."), ["people 11 men"]);
  assert.deepEqual(counts("There were one hundred and twenty-six people on board."), ["people 126 people"]);
  assert.deepEqual(counts("It would flow for eighty-seven days."), ["span 87 days"]);
  for (const s of ["He was forty years old.", "It was built fifty years ago.", "Seven of the eleven men worked below.", "about forty years", "between ten and twelve days", "three men", "forty-one hundred people"]) assert.deepEqual(counts(s), [], s);
});

test("each is placed on its own words, once, and the film keeps its length", () => {
  const text = "The men met on the deck. At seven o'clock, they sat down. They had left the shore at seven o'clock.".split(" ");
  const words = text.map((w, i) => ({ text: w, start: 60 + i * 0.4, end: 60.35 + i * 0.4 }));
  const moments = saidMoments([{ words }]);
  assert.equal(moments.length, 1);
  assert.ok(Math.abs(moments[0].at - (words[6].start - 0.3)) < 0.45);
  const video = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, type: "clip", url: `u${i}`, start: 30 + i * 6, end: 36 + i * 6, frames: 180 }));
  const r = applyVisualPlan(video, { moments }, { captions: [{ words }], fps: 30 });
  assert.equal(r.placed.length, 1);
  assert.equal(r.video.reduce((a, v) => a + v.frames, 0), 1800);
});
