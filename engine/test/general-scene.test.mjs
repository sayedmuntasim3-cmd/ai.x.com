import test from "node:test";
import assert from "node:assert/strict";
import { generalStillsOnCards, labelGeneral, namesWhoWhereWhen, offeredTo, sceneWordFits } from "../src/bank-lines.mjs";

const console_ = { url: "u1", still: true, title: "A driller's console on an offshore rig", borrowed: ["deepwater horizon"] };

test("a general picture stands under a line that names the thing its record shows", () => {
  assert.ok(sceneWordFits(console_, "The driller watched the pressure."));
  assert.ok(offeredTo(console_, "the driller watched the pressure on the console."));
  assert.ok(!offeredTo(console_, "The weather stayed calm all evening."));
});

test("never under what happened, a name, a place or an exact date", () => {
  for (const line of [
    "The driller watched as the well blew out.", "That night the drill pipe broke.", "The driller Jason Anderson watched.",
    "Anderson watched the console.", "The crew drilled off Louisiana.", "The driller logged it on April 20.", "At 9:49 the driller looked at the console.",
    "The crew shouted as the alarms went off on the drill floor.",
  ]) assert.ok(!sceneWordFits(console_, line), line);
  assert.ok(namesWhoWhereWhen("They were drilling in the Gulf."));
  assert.ok(!namesWhoWhereWhen("He checked the gauges. Then the crew kept drilling."));
});

test("a bare card takes it once, and every shot showing it says it is representative", () => {
  const video = [
    { id: "a", type: "card", kinetic: true, text: "", start: 0, end: 4 },
    { id: "b", type: "card", kinetic: true, text: "", start: 4, end: 8 },
  ];
  const captions = [{ start: 0, end: 4, text: "The driller watched the pressure." }, { start: 4, end: 8, text: "The driller watched again." }];
  const got = generalStillsOnCards(video, [console_], { captions });
  assert.deepEqual(got.map((x) => x.id), ["a"]);
  assert.equal(labelGeneral(video, [console_]), 1);
  assert.equal(video[0].chip, "Representative image");
  video[0].url = "own";
  labelGeneral(video, [console_]);
  assert.equal(video[0].chip, "");
});
