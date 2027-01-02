import test from "node:test";
import assert from "node:assert/strict";
import { offItsTime, storyTimes, pictureStage, firstYear } from "../engine/src/story-time.mjs";
import { picturesToTheirTime } from "./story-time.mjs";

const said = [
  [0, "On April twentieth, twenty ten, the rig exploded."], [65, "Drilling is a battle with pressure."], [300, "The crew ran a test."],
  [600, "Then gas found a spark and it ignited."], [660, "Men ran for the boats."], [700, "Oil began gushing from the pipe."], [760, "Ships towed booms."],
].map(([start, text]) => ({ start, end: start + 5, text }));

test("the story turns where it happens, and again where it tells what followed", () => {
  assert.deepEqual(storyTimes(said), { eventAt: 600, afterAt: 700, year: 2010 });
  assert.equal(firstYear("in nineteen seventy six the dam"), 1976);
  assert.deepEqual(storyTimes([{ start: 0, end: 5, text: "Engineers design bridges." }]).eventAt, null);
});

test("no later picture before its time, unless nothing is said to happen", () => {
  const times = storyTimes(said);
  const slick = { title: "Oil slick off Louisiana", year: "2010" };
  const fire = { title: "The rig on fire", year: "2010" };
  assert.equal(offItsTime(slick, "Drilling is a battle with pressure.", 65, times), "aftermath before it happens");
  assert.equal(offItsTime(fire, "Drilling is a battle with pressure.", 65, times), "event before it happens");
  assert.equal(offItsTime(fire, "Men ran for the boats.", 660, times), "");
  assert.equal(offItsTime(slick, "Oil began gushing from the pipe.", 700, times), "");
  assert.equal(offItsTime({ title: "Drill floor, 2008", year: "2008" }, "The crew ran a test.", 300, times), "");
  assert.equal(offItsTime({ title: "BP protest in Jackson Square" }, "The oil spread.", 760, times), "protest");
  assert.equal(offItsTime({ title: "Navy airship" }, "Ships towed booms.", 760, times), "airship");
  assert.equal(pictureStage({ title: "pipe, steel, drill, floor, work, crew, sea", year: "2015" }, 2010), 0);
});

test("the shot takes a true picture of its time, then a drawing, then words; never the wrong one", () => {
  const url = (/** @type {string} */ n) => `https://x/${n}.jpg`;
  const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {string} */ n, /** @type {string} */ title) => ({ id, start, end: start + 5, type: "clip", url: url(n), sourceTitle: title });
  const video = [shot("a", 65, "slick", "Oil slick"), shot("b", 300, "slick", "Oil slick")];
  const bank = [
    { url: url("slick"), title: "Oil slick", year: "2010" },
    { url: url("rig"), title: "The drilling rig at sea in 2008, pressure", year: "2008" },
  ];
  const r = picturesToTheirTime(video, { bank, captions: said, draw: () => [] });
  assert.equal(r.found, 2);
  assert.ok(video.every((v) => v.url !== url("slick")));
  assert.equal(video[0].url, url("rig"));
});

test("a later job finds the whole script in the run folder", async () => {
  const { scriptOfRun } = await import("./story-time.mjs");
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const kept = `${mkdtempSync(`${tmpdir()}/st-`)}/whole-script.txt`;
  writeFileSync(kept, "the whole story");
  assert.equal(scriptOfRun({}, kept), "the whole story");
  assert.equal(scriptOfRun({}, `${kept}.missing`), "");
});

test("a later picture stands under an earlier line only when its own record makes it true there", () => {
  const times = { eventAt: 100, afterAt: 200, year: 2010 };
  const out = (title, caption, origin, line, start = 90) => offItsTime({ title, caption, origin, year: "2010" }, line, start, times);
  const portrait = "Miles Ezell sworn in at the Deepwater Horizon hearing";
  assert.equal(out(portrait, "", "wikimedia", "At twenty past nine, Ezell called the drill floor."), "");
  assert.notEqual(out(portrait, "", "wikimedia", "At twenty past nine, the phone rang."), "");
  assert.notEqual(out("Oath at the Deepwater Horizon hearing", "", "wikimedia", "Ezell called the drill floor."), "");
  assert.equal(out("The bottom of the Macondo well", "Joint investigation drawing of the shoe track, July 2011.", "report", "Cement seals the bottom."), "");
  assert.notEqual(out("ROV Deepwater Horizon BOP", "Camera picture of the leak, April 22, 2010.", "wikimedia", "They closed a ram."), "");
  const hull = "The burned-out Deepwater Horizon rig low in the water";
  assert.equal(out(hull, "April 22, 2010", "report", "The rig rolled over and sank.", 150), "");
  assert.notEqual(out(hull, "April 22, 2010", "report", "Men ran to the lifeboats.", 90), "");
  assert.notEqual(out(hull, "April 22, 2010", "report", "The wreck of an older rig is a warning.", 90), "");
});

// Johnstown test film (2 Jan 2027): the bank list dropped the photograph's year, so the ruins of 1889 stood under the days before the flood.
test("a photograph of the ruins does not stand before the flood, once the bank says its year", async () => {
  const { bankFillList } = await import("../engine/src/topic-banks.mjs");
  const [e] = bankFillList([{ id: "x", file: "x.jpg", kind: "photo", source: "loc", title: "The Johnstown calamity. In the path of ruin", licence: "PUBLIC-DOMAIN", year: "1889" }], "johnstown-flood");
  assert.equal(e.year, "1889");
  const times = { eventAt: 600, afterAt: 700, year: 1889, old: true };
  assert.equal(offItsTime(e, "The town went about its work.", 300, times), "aftermath before it happens");
  assert.equal(offItsTime(e, "The town lay in ruin.", 760, times), "");
  assert.equal(pictureStage({ title: "Teton Dam Break", year: "1976" }, 1976), 1);
  assert.equal(pictureStage({ title: "The lake behind the South Fork Dam before it broke", year: "1889" }, 1889), 0);
});

test("a story of long ago takes no photograph of our own age, unless the line speaks of today", () => {
  const river = { title: "Conemaugh River in Johnstown 20260725", year: "2026" };
  const told = [{ start: 0, end: 5, text: "In eighteen eighty nine a dam stood above Johnstown." }];
  const times = storyTimes(told);
  assert.equal(times.old, true);
  assert.equal(offItsTime(river, "The river ran low that spring.", 30, times), "a picture of another age");
  assert.equal(offItsTime(river, "Today the river runs quietly.", 30, times), "");
  assert.equal(offItsTime({ title: "Johnstown 1889 after the great flood", year: "2007" }, "The river ran low that spring.", 30, times), "");
  assert.equal(storyTimes([{ start: 0, end: 5, text: "The bridge opened in 1928." }, { start: 5, end: 9, text: "It fell in 2007." }]).old, undefined);
});

test("a hand-picked quiet view of our own age keeps no date, so it still stands before the blast", async () => {
  const { bankFillList, BANK_TOPICS } = await import("../engine/src/topic-banks.mjs");
  const pick = /** @type {any} */ (BANK_TOPICS.find((t) => t.id === "deepwater-horizon")).picks[0];
  const asset = (/** @type {string} */ id, /** @type {string} */ sourceUrl) => ({ id, file: `${id}.jpg`, kind: "photo", source: "wikimedia", title: "The sea off Louisiana", licence: "PUBLIC-DOMAIN", year: "2010", sourceUrl });
  const [quiet, plain] = bankFillList([asset("a", pick[2]), asset("b", "https://commons.wikimedia.org/wiki/File:Other.jpg")], "deepwater-horizon");
  assert.equal(quiet.year, undefined);
  assert.equal(plain.year, "2010");
});
