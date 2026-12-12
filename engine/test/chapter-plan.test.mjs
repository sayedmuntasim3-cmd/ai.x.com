import test from "node:test";
import assert from "node:assert/strict";
import { chapterCount, planChapterSections, PLAN } from "../src/chapter-plan.mjs";
import { chaptersFor } from "../src/upload-kit.mjs";

/** A film of `minutes`: a section about every 70 s, a pause before some. */
function film(minutes) {
  const total = minutes * 60;
  const sections = [];
  for (let t = 0, i = 0; t < total - 20; t += 70 + (i % 3) * 5, i++) sections.push({ id: `P${i + 1}`, start: t, end: Math.min(total, t + 66), keywords: [`topic${i % 7}`, "dam", `part${i}`], opening: `Part ${i} of the story begins with a thing that happened at ${i} o'clock.` });
  return { total, sections, scenes: [{ start: 0, end: total, narration: "x" }] };
}

test("a 20-40 minute film gets 6-10 chapters, spread over the whole film, none under 60 s", () => {
  for (const minutes of [20, 25, 30, 35, 40]) {
    const { total, sections, scenes } = film(minutes);
    const { chapters, usable } = chaptersFor({ sections }, scenes, total, { topic: "Johnstown Flood" });
    assert.ok(usable);
    assert.ok(chapters.length >= 6 && chapters.length <= 10, `${minutes} min: ${chapters.length} chapters`);
    assert.equal(chapters[0].at, 0);
    const gaps = chapters.map((c, i) => (chapters[i + 1]?.at ?? total) - c.at);
    assert.ok(gaps.every((g) => g >= PLAN.minSeconds), `${minutes} min gaps ${gaps.join(",")}`);
    // spread: the last chapter starts in the last quarter, the middle chapter near the middle (the old rule bunched them in the first half)
    assert.ok(chapters[chapters.length - 1].at > total * 0.7, `${minutes} min last at ${chapters[chapters.length - 1].at}`);
    assert.ok(chapters.some((c) => Math.abs(c.at - total / 2) < total / 6));
  }
});

test("the count follows the length and stays inside 6-10", () => {
  assert.equal(chapterCount(20 * 60), 6);
  assert.equal(chapterCount(30 * 60), 9);
  assert.equal(chapterCount(60 * 60), 10);
  assert.equal(chapterCount(15 * 60), 6);
});

test("the planner keeps the keywords of the whole span and the first chapter at 0", () => {
  const { total, sections } = film(30);
  const plan = planChapterSections(sections, total);
  assert.equal(plan[0].start, 0);
  assert.ok(plan.every((p) => p.keywords.length >= 1 && p.end > p.start));
  assert.deepEqual(planChapterSections([], 100), []);
});

test("a short film keeps the old rule (a 6-minute film is not forced to 6 chapters)", () => {
  const sections = [0, 87, 130, 215, 237, 320].map((start, i) => ({ id: `P${i}`, start, end: start + 40, keywords: ["walkway", `k${i}`], opening: `The part ${i} of the walkway story.` }));
  const { chapters } = chaptersFor({ sections }, [{ start: 0, end: 395, narration: "x" }], 395, { topic: "Hyatt Regency" });
  assert.equal(chapters.length, 6);
  assert.deepEqual(chapters.map((c) => c.at), [0, 87, 130, 215, 237, 320]);
});
