// BOSS 12 (18 Dec 2026): an auto-fix round joined without the one plan and lost Phase 4. Run 50322966865: the card
// "12 billion gallons" stayed at 8.833 s while "12" is said at 10.44 s (sync 10 -> 6). The join's own path now lands it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyLandNumbers } from "./render-film.mjs";

const words = [["Its", 9.06, 9.38], ["reservoir", 9.38, 9.88], ["held", 9.88, 10.44], ["12", 10.44, 10.84], ["billion", 10.84, 11.28], ["gallons", 11.28, 11.72], ["of", 11.72, 12], ["water", 12, 12.32]];
const timeline = () => ({
  fps: 30,
  captions: [{ words: words.map(([text, start, end]) => ({ text, start, end })) }],
  sfx: [{ start: 8.833, end: 9.5, kind: "hit" }],
  video: [
    { id: "SC0001-3", type: "clip", start: 4.866666666666666, end: 8.833333333333334, frames: 119 },
    { id: "SC0002-1", type: "card", shotType: "kinetic-type", text: "12 billion gallons", counter: true, start: 8.833333333333334, end: 12.2, frames: 101 },
    { id: "SC0002-2", type: "clip", start: 12.2, end: 15.533333333333333, frames: 100 },
  ],
});

test("the number card from run 50322966865 lands on the word that says it, and its hit moves with it", () => {
  const t = timeline();
  const lines = [];
  assert.equal(applyLandNumbers(t, (l) => lines.push(l)), 1);
  const card = t.video[1];
  assert.ok(Math.abs(card.start - 10.44) <= 0.3, `card at ${card.start}`);
  assert.equal(t.video[0].end, card.start);
  assert.equal(t.video[0].frames + card.frames, 119 + 101);
  assert.ok(Math.abs(t.sfx[0].start - card.start) < 0.01);
  assert.match(lines[0], /Numbers on the word: 1/);
});

test("a card already on its word is left alone", () => {
  const t = timeline();
  t.video[0].end = 10.367; t.video[0].frames = 165; t.video[1].start = 10.367; t.video[1].frames = 55;
  assert.equal(applyLandNumbers(t, () => {}), 0);
  assert.equal(t.video[1].start, 10.367);
});

test("every auto-fix re-draw and re-join reads the one plan, made again from the fixed picks", () => {
  const yml = readFileSync(new URL("../.github/workflows/render-chunked.yml", import.meta.url), "utf8");
  const round = yml.slice(yml.indexOf("for round in"), yml.indexOf("# The rounds travel with the report"));
  assert.match(round, /--write-timeline plan\/timeline\.round\.json/);
  assert.match(round, /"\$\{plan\[@\]\}" --part/);
  assert.match(round, /"\$\{plan\[@\]\}" --join/);
});
