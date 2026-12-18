import test from "node:test";
import assert from "node:assert/strict";
import { fillSoundGaps } from "../src/timeline.mjs";

const words = Array.from({ length: 150 }, (_, i) => ({ text: i === 4 ? "began." : i === 60 ? "1928" : "word", start: i * 0.4, end: i * 0.4 + 0.3 }));
const video = Array.from({ length: 13 }, (_, i) => ({ start: i * 4.6, end: i * 4.6 + 4.6, scene: "SC1" }));

test("a long stretch with only the voice gets whooshes into its cuts, about every 9 s", () => {
  const out = fillSoundGaps([], words, video, { duration: 60 });
  assert.ok(out.length >= 4, `only ${out.length}`);
  const t = out.map((e) => e.start);
  for (let i = 1; i < t.length; i += 1) assert.ok(t[i] - t[i - 1] >= 8, "8 s between loud hits");
  assert.ok(t[0] > 2, "never in the first spoken line");
  for (const e of out) assert.ok(!(e.start < 24.3 && e.end > 24), "never on a spoken number");
});

test("a film already full of sound gets nothing new", () => {
  const sfx = Array.from({ length: 8 }, (_, i) => ({ token: "AUTO-IMPACT", kind: "hit", scene: "SC1", start: 3 + i * 8, end: 4 + i * 8 }));
  assert.equal(fillSoundGaps(sfx, words, video, { duration: 60 }).length, sfx.length);
});

test("the soft floor puts a shutter click on archive stills in a stretch still longer than 7 s", () => {
  const stills = video.map((v) => ({ ...v, still: true }));
  // Words with a breath between them (0.2 s), as a real narrator speaks.
  const airy = words.map((w) => ({ ...w, end: w.start + 0.2 }));
  const out = fillSoundGaps([], airy, stills, { duration: 60 });
  const clicks = out.filter((e) => e.token === "AUTO-CLICK");
  assert.ok(clicks.length >= 1, "a click lands");
  const t = out.filter((e) => e.kind !== "bed").map((e) => e.start).sort((a, b) => a - b);
  for (let i = 1; i < t.length; i += 1) assert.ok(t[i] - t[i - 1] <= 9.5, `a ${Math.round(t[i] - t[i - 1])} s silence is left at ${t[i - 1]}`);
  for (const e of clicks) assert.ok(!(e.start < 24.3 && e.end > 24), "never on a spoken number");
  // Clicks are soft: the loud-hit spacing still holds among whooshes, impacts and booms.
  const loud = out.filter((e) => e.token !== "AUTO-CLICK").map((e) => e.start);
  for (let i = 1; i < loud.length; i += 1) assert.ok(loud[i] - loud[i - 1] >= 8);
  // A click never lands over a spoken word; with words packed edge to edge it has no breath to sit in.
  const packed = Array.from({ length: 150 }, (_, i) => ({ text: i === 4 ? "began." : "word", start: i * 0.4, end: i * 0.4 + 0.4 }));
  assert.ok(!fillSoundGaps([], packed, stills, { duration: 60 }).some((e) => e.token === "AUTO-CLICK"));
  for (const e of clicks) assert.ok(!airy.some((w) => e.start < w.end && e.end > w.start), `click at ${e.start} is over a word`);
  // Clicks are no hits: the loud floor still puts whooshes where only clicks sound.
  const onlyClicks = Array.from({ length: 12 }, (_, i) => ({ token: "AUTO-CLICK", kind: "hit", scene: "SC1", start: 3.1 + i * 4.6, end: 3.28 + i * 4.6 }));
  assert.ok(fillSoundGaps(onlyClicks, words, video, { duration: 60 }).some((e) => e.token === "AUTO-WHOOSH"));
  // Moving shots get no click: with no stills the floor adds whooshes only.
  assert.ok(!fillSoundGaps([], words, video, { duration: 60 }).some((e) => e.token === "AUTO-CLICK"));
});
