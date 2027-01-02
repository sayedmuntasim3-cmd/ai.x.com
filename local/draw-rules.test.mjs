// @ts-check
import test from "node:test";
import assert from "node:assert/strict";
import { act, dated, label, listIn, ruleDrawings, ruleLine } from "./draw-rules.mjs";
import { deepHarvest, DEEP } from "../scripts/bank-for-film.mjs";
import { spokenAt } from "../render/visual-plan.mjs";

test("a list said in one sentence: reasons, purposes and a thing's steps", () => {
  assert.deepEqual(listIn("It fell because it was built with thin margins, it aged badly, and it was not repaired in time."), { k: "parts", head: "Why it fell", items: ["it was built with thin margins", "it aged badly", "it was not repaired in time"] });
  assert.equal(listIn("People bought apartments there to retire, to vacation, and to raise families.")?.head, "Why people bought");
  assert.equal(listIn("Water turns to ice, takes up more room, and the pipe bursts.")?.k, "steps");
  // People doing things one after another, a question, and what did not happen are no drawing.
  assert.equal(listIn("They crawled through the debris, listened for voices, and used dogs."), null);
  assert.equal(listIn("Was it the rain, the salt, or the pool?"), null);
  assert.equal(listIn("If it had been repaired, inspected, and paid for, it would stand."), null);
});

test("labels keep the voice's own words, its not, and fit a box", () => {
  assert.equal(label("it was not repaired in time"), "Not repaired in time");
  assert.equal(label("and the pipe bursts"), "Pipe bursts");
  assert.ok((label("touched every single day by the salt air of the ocean") ?? "").length <= 28);
});

test("dated events: who did what, with the year said in words", () => {
  assert.deepEqual(dated("In twenty eighteen, the condominium association hired an engineering firm, Morabito Consultants, to inspect the building."), { when: "2018", key: 2018 * 12, t: "Association hired firm" });
  assert.equal(dated("At a meeting in November twenty eighteen, residents were told by the town's building official that it was fine.")?.when, "Nov 2018");
  assert.equal(dated("In October twenty twenty, work around the pool could not be finished.")?.t, "Work not finished");
  assert.equal(dated("By the spring of twenty twenty-one, the estimated cost had grown to about fifteen million dollars.")?.t, "Cost had grown");
  assert.equal(dated("In nineteen eighty-two, the National Bureau of Standards tested short sections of the box beam.")?.t, "Bureau tested sections");
  assert.equal(dated("In the summer of nineteen seventy-seven, about eleven inches of rain fell in eight hours.")?.t, "Rain fell");
  // A bare going says nothing; a number of people is no year; a question is no event.
  assert.equal(act("The case went to trial"), null);
  assert.equal(dated("About twenty five people were inside."), null);
  assert.equal(dated("Why was a warning from twenty eighteen still unrepaired in twenty twenty-one?"), null);
});

const STORY = [
  "In twenty eighteen, the condominium association hired an engineering firm to inspect the building.",
  "The report was clear.",
  "At a meeting in November twenty eighteen, residents were told by an official that the building was in very good shape.",
  "Both things were true at once.",
  "In October twenty twenty, work around the pool could not be finished.",
  "By the spring of twenty twenty-one, the estimated cost had grown to about fifteen million dollars.",
  "Everyone was moving toward a repair.", "Nobody knew how little time was left.", "The night was warm.", "The garage was wet.",
  "It fell because it was built with thin margins, it aged badly, and it was not repaired in time.",
].join(" ");

test("ruleDrawings: moments the visual plan can place, each on words the voice says", () => {
  const r = ruleDrawings(STORY);
  assert.deepEqual(r.kept.map(ruleLine), [
    "2018 Association hired firm · Nov 2018 Residents were told · Oct 2020 Work not finished · 2021 Cost had grown",
    "Why it fell: Built with thin margins ; Aged badly ; Not repaired in time",
  ]);
  assert.equal(r.moments[0].graphic.template, "timeline");
  assert.equal(r.moments[0].graphic.data.active, 3);
  assert.equal(r.moments[1].graphic.template, "links");
  // Each moment starts where its quote is said.
  const words = STORY.split(" ").map((text, i) => ({ text, start: i * 0.4 }));
  for (const m of r.moments) assert.notEqual(spokenAt(words, m.quote), null);
  // The timeline is drawn on the last dated sentence, a recap, never before its events are told.
  assert.ok(STORY.indexOf(r.moments[0].quote) > STORY.indexOf("In October twenty twenty"));
});

test("a line said twice (the teaser) is drawn once, at its later telling", () => {
  const line = "Water turns to ice, takes up more room, and the pipe bursts.";
  const fill = Array.from({ length: 12 }, (_, i) => `The winter went on for week ${["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"][i]}.`).join(" ");
  const r = ruleDrawings(`${line} ${fill} ${line}`);
  assert.deepEqual(r.kept.map((c) => [c.k, c.lo]), [["steps", 13]]);
});

test("a new story's bank is built in full first, only where the site takes it", () => {
  const main = { GITHUB_REF: "refs/heads/main" };
  assert.equal(deepHarvest({ token: true, before: 163, fresh: false, env: main }), true);
  assert.equal(deepHarvest({ token: true, before: 354, fresh: false, env: main }), false);
  assert.equal(deepHarvest({ token: true, before: DEEP.below, fresh: false, env: main }), false);
  assert.equal(deepHarvest({ token: true, before: 163, fresh: true, env: main }), false);
  // A stopped harvest leaves a few pictures dated today: still a thin new story.
  assert.equal(deepHarvest({ token: true, before: 26, fresh: true, env: main }), true);
  assert.equal(deepHarvest({ token: false, before: 163, fresh: false, env: main }), false);
  assert.equal(deepHarvest({ token: true, before: 163, fresh: false, env: { GITHUB_REF: "refs/heads/test" } }), true, "a branch's film reads the bank from its run folder, so it builds it too");
  assert.equal(deepHarvest({ token: true, before: 163, fresh: false, env: { ...main, ZUPONA_BANK_DEEP: "off" } }), false);
});

import { materialSection, timedDrawings } from "./draw-rules.mjs";
import { MOTION_TEMPLATES } from "../render/graphics/motion-kit.mjs";
const timed = (/** @type {string} */ text, from=45) => text.split(" ").map((text,i)=>({text,start:from+i*.35,end:from+i*.35+.3}));

test("a teaser does not consume the later explanation and a model choice does not turn off rules",()=>{
  const line="Water turns to ice, takes up more room, and the pipe bursts.";
  const brain={quote:"A different scene.",source:"narration",seconds:5};
  const plan=timedDrawings([...timed(line,0),...timed(line,75)],[{sc:"s",start:74,end:84,graphic:{kind:"quote"}}],[brain]);
  assert.equal(plan.moments[0],brain);
  assert.deepEqual(plan.moments.slice(1).map(m=>[m.at,m.source,m.sc]),[[75,"picture-gap","s"]]);
  assert.equal(timedDrawings(timed(line),[],[{...brain,quote:line}]).moments.length,1);
});

test("physical sections preserve denial and refuse speculation or a changed subject",()=>{
  assert.deepEqual(materialSection("The roof was not sloped, so water pooled on it.")?.steps,["roof","not sloped","water"]);
  for(const text of ["If the roof was not sloped, so water pooled on it.","The roof was not sloped, so water did not pool on it.","The cracks might let in more water.","The cracks let in more water?","The inspector denied the cracks let in more water."]){
    assert.equal(materialSection(text),null);
  }
  assert.equal(timedDrawings(timed("Rust inside a concrete slab is not.")).moments.length,0);
});

test("new diagrams compile in the existing renderer and cost direction is never inferred from a subject",()=>{
  const gaps=[{start:40,end:120,graphic:{kind:"document"}}];
  const plan=timedDrawings(timed("A crack in a wall is easy to see. Rust inside a concrete slab is not. Costs fell. The cracks let in more water."),gaps);
  assert.deepEqual(plan.moments.map(m=>m.graphic.template),["sectionStudy","trend","mechanism"]);
  assert.equal(plan.moments[1].graphic.data.direction,"down");
  for(const m of plan.moments){
    const tpl=/** @type {any} */ (MOTION_TEMPLATES)[m.graphic.template];
    assert.match(tpl.html(m.graphic.data,{width:1280,height:720,fps:30,seconds:m.seconds}),/__seek/);
  }
  assert.equal(timedDrawings(timed("Costs did not rise. Costs could fall."),gaps).moments.length,0);
  assert.equal(timedDrawings(timed("Costs went up.")).moments.length,0);
});
