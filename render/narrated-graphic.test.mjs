import test from "node:test";
import assert from "node:assert/strict";
import { narratedGraphic } from "./narrated-graphic.mjs";
import { designFor, designFill, recoveryCard } from "./design-fill.mjs";
import { graphicFor } from "./graphics/from-shot.mjs";

const change = "Pressure rose from 800 to 1,400 PSI.";
const chain = "Heat caused expansion which led to cracks.";
const share = "Forty percent of the farms.";
const clip = { id: "c", type: "clip", start: 4, end: 9, frames: 120, url: "bad", source: "archive" };

test("units, decimal precision and spoken values survive to the chart", () => {
  for (const [s, unit, values] of [
    [change, "PSI", [800, 1400]],
    ["Sales fell from fifty to twenty percent.", "%", [50, 20]],
    ["Speed climbed from 0 mph to 12.50 mph.", "mph", [0, 12.5]],
    ["Output increased from 1980 to 2020 MW.", "MW", [1980, 2020]]
  ]) {
    const g = designFor(s);
    assert.equal(g?.template, "datachart");
    assert.equal(g?.data.unit, unit);
    assert.deepEqual(g?.data.items.map(i => i.value), values);
  }
});

test("a range, mismatch, uncertain statement or negative cannot assert a change", () => {
  for (const s of ["Pressure rose from 20 to 10 PSI.", "Time rose from 5 hours to 20 minutes.",
    "Pressure rose from -1 to 20 PSI.", "Sales grew from 2 to about 10 percent.",
    "Between 5 and 20 PSI.", "Sales fell from 30 to 30 percent.", "Did heat cause expansion?",
    "Heat never caused expansion.", "Heat may have caused expansion.", "101 percent of farms.",
    "Heat caused cracks but not collapse.", "It led to cracks.", "Sales rose from 2 to 5 percent or more."])
    assert.equal(narratedGraphic(s), null, s);
  assert.equal(designFor("Pressure ranged from 800 to 1,400 PSI."), null);
});

test("the same motion templates serve missing assets and failed downloads", () => {
  for (const [text, name] of [[change, "datachart"], [chain, "links"], [share, "share"]]) {
    const captions = [{ start: 0, end: 4, text: "In 1985" }, { start: 4, end: 9, text }];
    const plain = { ...clip, type: "card", url: null };
    designFill([plain], { captions });
    for (const still of [false, true]) {
      const card = recoveryCard({ ...clip, still }, captions);
      assert.equal(graphicFor(card)?.template, name);
      assert.deepEqual(graphicFor(card), graphicFor(plain));
      assert.equal(card?.frames, 120);
      assert.equal(card?.text, text);
      assert.equal(card?.url, undefined);
      assert.equal(card?.source, undefined);
    }
  }
  assert.deepEqual(narratedGraphic(chain)?.data.to, ["expansion", "cracks"]);
  assert.equal(narratedGraphic(share)?.data.value, 40);
});

test("no cross-cut borrowing, replanning protected shots or reusing unrelated media", () => {
  assert.equal(recoveryCard(clip, [{start: 9, end: 15, text: change}]), null);
  for (const extra of [{locked:true}, {owner:true}, {coldOpen:true}, {end:6}, {graphic:{}}, {type:"card"}, {map:{}}])
    assert.equal(recoveryCard({...clip, said:change, ...extra}, []), null);
});

test("plain cards respect speech boundaries, reading time and editorial locks", () => {
  const card = { ...clip, type: "card", url: null, text: chain };
  for (const extra of [{locked:true}, {end:7}, {moment:{}}, {owner:true}, {coldOpen:true}])
    assert.equal(designFill([{...card, ...extra}]).designed.length, 0);
  assert.equal(designFill([card], {captions:[{start:9,end:11,text:change}]}).designed.length, 0);
});

test("reject hypothetical or contradictory animation and require the right subject", () => {
  for (const line of ["The gusset plate did not crack.", "The gusset plate buckled.",
    "The gusset plate might have cracked.", "A crack in the gusset plate was ruled out.",
    "Water pressure lifted the slab.", "Did the column punch through the slab?",
    "The nut didn't pull through the box beam.", "If the gusset plate cracked."])
    assert.notEqual(designFor(line)?.template, "mechanism", line);
  assert.equal(designFor("The pressure was 1,400 PSI.")?.data.value, 1400);
  assert.equal(designFor("Pressure rose to 900 PSI.")?.template, "callout");
});

test("late reconstruction requires one aligned action and obeys film exclusions", () => {
  for (const [text, preset] of [
    ["The gusset plate cracked.", "gusset-plate"],
    ["The weld on the box beam cracked.", "box-beam-weld"],
    ["The column punched through the concrete slab.", "punching-shear"],
    ["The nut pulled through the box beam.", "rod-nut-pull"]]) {
    const cue = {start:4,end:9,text};
    assert.equal(recoveryCard(clip, [cue])?.graphic.preset, preset);
    assert.equal(recoveryCard(clip, [cue], {never:[preset]}), null);
    assert.equal(recoveryCard(clip, [{...cue,start:7}]), null);
    assert.equal(recoveryCard(clip, [cue, {start:4,end:5,text:"Not confirmed."}]), null);
  }
});
