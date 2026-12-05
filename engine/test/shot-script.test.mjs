// The shot scripts: the format's check, the matcher on real narration, and the two wiring promises —
// a Deepwater-like transcript gets beat searches on 80% or more of its shots, and a kit beat reaches the
// renderer's own templates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  BEAT_KINDS, KIT_KINDS, checkShotScript, clockText, matchBeats, matchTokens, sceneFields,
  scriptNamesTopic, scriptsForTopic, shotForBeat, srcForBeat,
} from "../src/shot-script.mjs";
import { graphicFor, isKitShot } from "../../render/graphics/from-shot.mjs";
import { mapPlace } from "../src/timeline.mjs";
import { planVoiceVisuals } from "../src/voice-visuals.mjs";
import { BANK_TOPICS } from "../src/topic-banks.mjs";

const ROOT = new URL("../../", import.meta.url).pathname;
const DIR = join(ROOT, "engine/data/shot-scripts");
const scripts = readdirSync(DIR).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(DIR, f), "utf8")));

const sentences = (text) => text.split(/\n+/).flatMap((p) => p.split(/(?<=[.!?])\s+/)).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 3);

test("eleven shot scripts, each passing its own check", () => {
  assert.equal(scripts.length, 11, `expected 11 scripts, found ${scripts.length}`);
  for (const script of scripts) {
    const checked = checkShotScript(script);
    assert.deepEqual(checked.problems, [], `${script.topic}: ${checked.problems.join("; ")}`);
    assert.ok(checked.stats.beats >= 60, `${script.topic} has only ${checked.stats.beats} beats`);
    assert.ok(checked.stats.kitBeats >= 3, `${script.topic} plans no kit graphic`);
    assert.ok(checked.stats.kindsPerMinute >= 4, `${script.topic}: a minute with ${checked.stats.kindsPerMinute} kinds`);
  }
});

test("a script's own words are the narration's words", () => {
  const deep = scripts.find((s) => s.topic === "deepwater-horizon");
  const script = JSON.parse(readFileSync(join(ROOT, "docs/first-film/deepwater-horizon/script.json"), "utf8"));
  const narration = script.chapters.flatMap((c) => sentences(c.text)).join(" ");
  for (const beat of deep.beats.slice(0, 40)) {
    const words = beat.text.split(/\s+/).slice(0, 5).join(" ");
    assert.ok(narration.includes(words), `beat text is not the narration's: "${words}"`);
  }
});

test("matchTokens reads spoken numbers as the digits the script writes", () => {
  assert.deepEqual(matchTokens("one hundred fourteen people"), matchTokens("114 people"));
  assert.deepEqual(matchTokens("nineteen forty"), matchTokens("1940"));
  assert.deepEqual(matchTokens("two point three million gallons"), matchTokens("2300000 gallons"));
  assert.deepEqual(matchTokens("twenty-eight hundred feet"), matchTokens("2800 feet"));
});

test("matchBeats lines a recording's scenes up with their beats", () => {
  const tacoma = scripts.find((s) => s.topic === "tacoma-narrows");
  const scenes = [
    { sc: "SC0001", narration: "In the summer of nineteen forty, the third-longest suspension bridge in the world opened in Washington State." },
    { sc: "SC0002", narration: "Just four months later, on a windy November morning, its main span of 2800 feet twisted itself apart and fell into Puget Sound." },
  ];
  const matched = matchBeats(scenes, tacoma);
  assert.equal(matched.length, 2);
  for (const m of matched) {
    assert.ok(m.beats.length >= 1, `${m.sc} matched no beat (score ${m.score.toFixed(2)})`);
    const texts = m.beats.map((i) => tacoma.beats[i].text).join(" ").toLowerCase();
    assert.ok(/nineteen forty|2800|twenty-eight hundred/.test(texts), `${m.sc} matched the wrong beats: ${texts}`);
  }
});

test("a Deepwater-like transcript gets beat searches on 80% or more of its shots", () => {
  const deep = scripts.find((s) => s.topic === "deepwater-horizon");
  const script = JSON.parse(readFileSync(join(ROOT, "docs/first-film/deepwater-horizon/script.json"), "utf8"));
  const lines = script.chapters.flatMap((c) => sentences(c.text));
  // A recording's own scenes: two written sentences each, some numbers said as digits.
  const scenes = [];
  for (let i = 0; i < lines.length; i += 2) {
    const narration = lines.slice(i, i + 2).join(" ")
      .replace(/one hundred fourteen/gi, "114").replace(/nineteen forty/gi, "1940")
      .replace(/two and a half miles/gi, "2.5 miles").replace(/forty-one miles/gi, "41 miles");
    scenes.push({ sc: `SC${String(scenes.length + 1).padStart(4, "0")}`, narration });
  }
  const matched = matchBeats(scenes, deep);
  let covered = 0, total = 0;
  for (let i = 0; i < scenes.length; i += 1) {
    const beats = matched[i].beats.map((k) => deep.beats[k]).filter(Boolean);
    if (beats.length) { covered += beats.length; total += beats.length; }
    else total += 1; // the existing planner would keep one shot for this scene
  }
  assert.ok(covered / total >= 0.8, `only ${covered} of ${total} shots matched a beat (${Math.round((covered / total) * 100)}%)`);
});

test("sceneFields writes one shot and one SRC group per beat, with times that ascend", () => {
  const hyatt = scripts.find((s) => s.topic === "hyatt-regency-walkway");
  const beats = hyatt.beats.filter((b) => !KIT_KINDS.includes(b.kind)).slice(0, 4);
  const fields = sceneFields({ start: 10, end: 22 }, beats, { title: hyatt.title });
  const shots = fields.SHOTS.split(/;\s*/);
  const groups = fields.SRC.split(/;\s*/);
  assert.equal(shots.length, beats.length);
  assert.equal(groups.length, beats.length);
  const starts = shots.map((s) => s.match(/^(\d+:\d\d:\d\d\.\d{3})/)?.[1]).filter(Boolean);
  assert.equal(starts.length, beats.length, "every shot carries its time");
  for (let i = 1; i < starts.length; i += 1) assert.ok(starts[i] > starts[i - 1], "times ascend");
  assert.ok(clockText(10) === "0:00:10.000");
  for (const group of groups) assert.ok((group.match(/Q\d/g) ?? []).length >= 3, `a shot with fewer than 3 searches: ${group}`);
});

test("the film path uses the script: planVoiceVisuals cuts its scenes into the beats' shots", async () => {
  const deep = scripts.find((s) => s.topic === "deepwater-horizon");
  const script = JSON.parse(readFileSync(join(ROOT, "docs/first-film/deepwater-horizon/script.json"), "utf8"));
  const lines = script.chapters.flatMap((c) => sentences(c.text)).slice(0, 8);
  const scenes = lines.map((narration, i) => ({
    sc: `SC${String(i + 1).padStart(4, "0")}`,
    start: i * 8,
    end: i * 8 + 7.5,
    narration,
    words: narration.split(/\s+/).map((text, k) => ({ text, start: i * 8 + k * 0.4, end: i * 8 + k * 0.4 + 0.35 })),
  }));
  const r = await planVoiceVisuals({ scenes, topic: "Deepwater Horizon", shotScripts: [deep] });
  assert.ok(r.shotScript, "the plan reports the shot script it used");
  assert.equal(r.shotScript.topic, "deepwater-horizon");
  assert.ok(r.shotScript.matchedShots / r.shotScript.totalShots >= 0.8, `${r.shotScript.matchedShots}/${r.shotScript.totalShots} shots matched`);
  assert.ok(r.messages.includes(`shot script: ${r.shotScript.matchedShots} of ${r.shotScript.totalShots} shots matched a beat (deepwater-horizon)`));
  const first = r.markdown.split("\n")[0];
  assert.ok(/\| SRC: Q1 "/.test(first), first);
  assert.ok(/\| SHOTS: \d+:\d\d:\d\d\.\d{3}-/.test(first), "the scene is cut into timed shots");
});

test("every kind in a script is a kind the format knows", () => {
  for (const script of scripts) for (const b of script.beats) assert.ok(BEAT_KINDS.includes(b.kind), `${script.topic}: ${b.kind}`);
});

test("a kit beat becomes a shot the renderer draws: mechanism preset, map, chart, stat", () => {
  const deep = scripts.find((s) => s.topic === "deepwater-horizon");
  const cement = deep.beats.find((b) => b.graphic?.preset === "cement");
  assert.ok(cement, "the Deepwater script asks for the cement mechanism");
  const shot = shotForBeat(cement, { title: deep.title });
  assert.equal(shot.kit, true);
  const g = graphicFor({ type: "card", shotType: shot.type, text: shot.text.replace(/^R1\s+diagram\s+/, "") });
  assert.ok(g, "the cement beat draws a graphic");
  assert.equal(g.template, "mechanism");
  assert.ok(Array.isArray(g.data.parts) && g.data.parts.length > 3);

  const mapBeat = deep.beats.find((b) => b.kind === "map");
  const mapShot = shotForBeat(mapBeat, { title: deep.title });
  assert.match(mapShot.text, /locator/);
  const mapGraphic = graphicFor({ type: "card", text: "", map: mapPlace(mapShot.text) });
  assert.equal(mapGraphic.template, "geomap");
  assert.ok(Number.isFinite(mapGraphic.data.lat));

  const statBeat = { kind: "callout", show: "people died", queries: ["a", "b", "c"], text: "114 people died", graphic: { template: "callout", source: "NBS, 1982", data: { value: "114", text: "people died" } } };
  const statShot = shotForBeat(statBeat);
  assert.equal(statShot.type, "stat");
  const statGraphic = graphicFor({ type: "card", shotType: "stat", text: "114 people died" });
  assert.equal(statGraphic.template, "callout");
  assert.equal(statGraphic.data.value, 114);
  assert.equal(isKitShot({ type: "card", shotType: "stat", text: "114 people died" }), true);
});

test("a mechanism preset the kit owns is not copied into every script", () => {
  const deep = scripts.find((s) => s.topic === "deepwater-horizon");
  const presets = deep.beats.filter((b) => b.graphic?.preset).map((b) => b.graphic.preset);
  assert.ok(presets.includes("well") || presets.includes("cement"), `presets used: ${presets.join(", ")}`);
  for (const preset of presets) assert.ok(["well", "cement", "buckling"].includes(preset));
});

test("srcForBeat gives the renderer's own SRC form, the beat's queries first", () => {
  const beat = { queries: ['Macondo well "depth"', "Deepwater Horizon", "Gulf of Mexico map"] };
  const src = srcForBeat(beat);
  assert.equal(src, `Q1 "Macondo well 'depth'" Q2 "Deepwater Horizon" Q3 "Gulf of Mexico map"`);
});

test("scripts match a film's topic by its aliases, not by a guess", () => {
  const all = scripts;
  assert.equal(scriptsForTopic(all, "The Hyatt Regency walkways, Kansas City 1981")[0].topic, "hyatt-regency-walkway");
  assert.equal(scriptsForTopic(all, "Deepwater Horizon")[0].topic, "deepwater-horizon");
  assert.equal(scriptsForTopic(all, "a film about bread").length, 0);
  assert.ok(scriptNamesTopic(all[0], all[0].title));
});

test("the six topics that had no bank now have one, with real Commons searches", () => {
  for (const id of ["st-francis-dam", "teton-dam", "silver-bridge", "boston-molasses-flood", "oroville-dam", "johnstown-flood"]) {
    const topic = BANK_TOPICS.find((t) => t.id === id);
    assert.ok(topic, `${id} is missing from BANK_TOPICS`);
    assert.ok(topic.commonsQueries.length >= 5, `${id}: ${topic.commonsQueries.length} Commons searches`);
    assert.ok(topic.locQueries.length >= 2, `${id}: no location searches`);
    assert.ok(topic.commonsCategories.length >= 1, `${id}: no Commons category`);
  }
});

test("pictureFewShots: real lines from other films' scripts, in the scene-line shape, never the film's own", async () => {
  const { pictureFewShots } = await import("../src/shot-script.mjs");
  const mk = (topic, n) => ({ topic, aliases: [topic], beats: Array.from({ length: n }, (_, i) => ({ text: `${topic} line ${i}`, show: "archive photograph: the rig", kind: "archive-photo", queries: [`${topic} rig`, `${topic} fire`] })) });
  const ex = pictureFewShots([mk("Deepwater Horizon", 4), mk("Hyatt Regency walkway collapse", 4)], "Hyatt Regency walkway collapse", 3);
  assert.ok(ex.length >= 1);
  for (const e of ex) {
    assert.doesNotMatch(e.input, /Hyatt/);
    assert.match(e.output, /^ANCHOR: .+ \| SHOTS: \(1\) R2 .+ \| SRC: Q1 ".+" Q2 ".+"$/);
  }
  assert.deepEqual(pictureFewShots([], "x"), []);
});
