import { test } from "node:test";
import assert from "node:assert/strict";
import { GENERAL_BANK, GENERAL_CLIPS, generalFor, generalOnCards } from "../src/general-clips.mjs";
import { BANK_TOPICS, GENERAL_SEED, bankClipList, topicForQuery } from "../src/topic-banks.mjs";
import { clipAssets } from "../../scripts/build-bank.mjs";

const seed = GENERAL_SEED;
const clips = bankClipList(clipAssets(seed).map((a) => ({ ...a, file: `${a.id}.mp4`, durationSeconds: a.excerptSeconds })), GENERAL_BANK);
const o = { year: 2010, names: ["Deepwater", "Horizon"] };

test("every general clip reaches the film's clip list, and no script picks its bank as the story", () => {
  assert.equal(clips.length, GENERAL_CLIPS.length);
  assert.equal(topicForQuery(BANK_TOPICS, "general engineering footage of a dam"), null);
  for (const c of GENERAL_CLIPS) assert.ok(c[5] >= 4 && c[5] <= 12 && c[9].general.since < c[9].general.until && c[9].general.says, c[0]);
});

test("offered for a line of its kind, never for the event or an older story", () => {
  assert.ok(generalFor("It floated over the well, in water a mile deep.", clips, o).length);
  for (const line of ["The rig exploded over deep water.", "The Deepwater Horizon floated on the sea.", "Eleven men never came home from the sea."])
    assert.deepEqual(generalFor(line, clips, o), [], line);
  assert.deepEqual(generalFor("The boat crossed the water.", clips, { year: 1860, names: [] }), []);
  assert.deepEqual(generalFor("The boat crossed the water.", clips, { names: [] }), []);
});

test("only a bare word card takes one, once each", () => {
  const card = (id, start) => ({ id, type: "card", shotType: "kinetic-type", style: "plain", text: "under deep water", start, end: start + 3 });
  const video = [card("a", 40), card("b", 43), { id: "c", type: "clip", url: "x.mp4", start: 46, end: 49 }];
  const done = generalOnCards(video, clips, o);
  assert.equal(done.length, new Set(video.slice(0, 2).map((v) => v.url).filter(Boolean)).size);
  assert.ok(done.length >= 1);
  assert.equal(video[0].type, "clip");
  assert.equal(video[0].general, true);
  assert.equal(video[2].url, "x.mp4");
});

test("a whole bridge, dam or rig never stands under words for the story's own one", () => {
  const titles = (line, year) => generalFor(line, clips, { year, names: [] }).map((e) => e.title);
  assert.ok(!titles("So how does the bridge stay up over the canyon?", 1980).includes("Steel arch bridge over a canyon"));
  assert.ok(!titles("The rig floated in deep water.", 2010).includes("Offshore rig with cranes at sea"));
});
