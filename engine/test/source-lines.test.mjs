import test from "node:test";
import assert from "node:assert/strict";
import { sourceFor, asOfFor, sourceLines, placeSourceLines, resolvedOnScreen } from "../src/source-lines.mjs";
import { researchFreshness, qualityHallucination, sentencesOf } from "../src/script-agents.mjs";
import { scorecard, safetyClaims } from "../src/film-score.mjs";

const filler = Array.from({ length: 200 }, (_, i) => ({ id: `E${1000 + i}`, src: "S2", text: `The dam stood in the canyon near the city in year ${i}.` }));
const pack = { builtAt: "2026-12-31T00:00:00Z", sources: [{ id: "S2", tier: 2 }], evidence: [
  { id: "E335", src: "S2", text: "J. David Rogers, inspired by the work of Outland, investigated the failure." },
  { id: "E336", src: "S2", text: "He attributed the failure to the ancient landslide material on which the dam was built." },
  { id: "E312", src: "S2", text: "The death toll is currently estimated to be at least 431." },
  { id: "E587", src: "S2", text: "We were now on the spot where the St. Francis Dam did what it was built never to do." },
  { id: "E800", src: "S2", text: "According to engineers, the deterioration was so deep that repairs would have risked destabilizing that area." },
  ...filler,
] };
const LANDSLIDE = "Researchers later found that the dam's end sat against that old landslide.";

test("a source line needs a page that names the finder of that very claim", () => {
  assert.equal(sourceFor(LANDSLIDE, pack)?.name, "J. David Rogers");
  // The page says "according to engineers": nobody is named, so nothing is shown.
  assert.equal(sourceFor("Engineers said the deterioration was so deep that repairs might destabilize the area.", pack), null);
  assert.equal(sourceFor("Researchers found that the concrete was mixed with river sand.", pack), null);
  assert.equal(sourceFor(LANDSLIDE, { evidence: [] }), null);
});

test("an as-of line needs a page that says it in the present", () => {
  assert.equal(asOfFor("Today, historians believe that at least 431 people died.", pack)?.year, 2026);
  assert.equal(asOfFor("Today, historians believe that at least 900 people died.", pack), null);
  assert.equal(asOfFor("Today, a dam like St. Francis would never be built the same way.", pack), null);
});

test("a finding is answered only while its line is really on the timeline", () => {
  const finding = { role: "research-peer-review", scene: "SC1", detail: `"${LANDSLIDE}" cites a study or experts but names no one` };
  const agents = [{ role: "research-peer-review", findings: [finding] }];
  const lines = sourceLines({ agents, sentences: [{ text: LANDSLIDE, start: 10 }], pack });
  assert.equal(lines[0].text, "SOURCE: J. DAVID ROGERS");
  const r = placeSourceLines([{ id: "a", type: "clip", start: 9, end: 13 }], lines);
  const timeline = { video: r.video, sourceLines: r.placed };
  assert.equal(resolvedOnScreen(finding, "research-peer-review", timeline), true);
  assert.equal(resolvedOnScreen(finding, "research-peer-review", { ...timeline, video: [{ id: "a", type: "clip", start: 9, end: 13 }] }), false);
  const safety = (files) => scorecard(files).dimensions.find((d) => d.id === "safety").score;
  assert.equal(safety({ "agents.json": { agents } }), 9);
  assert.equal(safety({ "agents.json": { agents }, "film.timeline.json": timeline }), 10);
});

test("the three checker errors are gone and the real problems beside them are still caught", () => {
  const line = (narration) => [{ sc: "A", narration }];
  assert.equal(qualityHallucination(line("The official death toll that August was 385.")).length, 0);
  assert.equal(qualityHallucination(line("The answer the county gave was 385.")).length, 1);
  assert.equal(qualityHallucination(line("The death toll rose, and the report was 385.")).length, 1);
  const now = new Date("2026-12-31");
  assert.equal(researchFreshness(line("You will also see the one question that every dam engineer asks today."), { now }).length, 0);
  assert.equal(researchFreshness(line("Every dam engineer asks it today."), { now }).length, 1);
  assert.deepEqual(sentencesOf("A dam like St. Francis would not be built. It failed."), ["A dam like St. Francis would not be built.", "It failed."]);
});

test("safety is scored by severity and rate, and one real false claim still sinks a long film", () => {
  const warn = (code, role = "quality-claim-language") => ({ severity: "warn", role, code });
  const long = (safety, extra = {}) => safetyClaims({ "upload-kit.json": { safety }, "film.timeline.json": { durationSeconds: 1320, video: [] }, ...extra });
  const four = [1, 2, 3, 4].map(() => warn("absolute-claim"));
  assert.ok(long(four).score > 8);
  assert.ok(safetyClaims({ "upload-kit.json": { safety: four }, "film.timeline.json": { durationSeconds: 240 } }).score <= 6);
  assert.ok(long([], { "fact-check.json": { findings: [{ verdict: "wrong" }] } }).score <= 3);
  assert.ok(long([warn("defamation-no-finding", "quality-defamation")]).score <= 3);
  assert.equal(long([], { "fact-check.json": { findings: [{ verdict: "doubtful" }] } }).score, 10);
  assert.equal(safetyClaims({}), null);
});
