// Every subject of the niche goes through the voice film's planning stages (local/topic-rehearsal.mjs), with no topic
// typed, as most of the owner's films arrive. A few seconds; no network, no brain, no render.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { nothingFailed } from "../engine/src/moments.mjs";
import { rehearse } from "./topic-rehearsal.mjs";

const read = (/** @type {string} */ path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const owner = (/** @type {string} */ n) => `docs/voices/v2-doctor/${n}-v2.txt`;
const made = (/** @type {string} */ n) => `engine/test/fixtures/topics/${n}.txt`;

/** script, the subject its words name */
const SCRIPTS = [
  [owner("11-johnstown-flood"), "Johnstown Flood"], [owner("12-teton-dam"), "Teton Dam"], [owner("13-oroville-dam"), "Oroville Dam"],
  [owner("14-deepwater-horizon"), "Deepwater Horizon well"], [owner("15-silver-bridge"), "Silver Bridge"], [owner("16-i35w-bridge"), "I-35W bridge"],
  [owner("17-st-francis-dam"), "St. Francis Dam"], [owner("18-champlain-towers-surfside"), "Champlain Towers"],
  [owner("19-boston-molasses-flood"), "North End tank"], [owner("20-tacoma-narrows"), "Tacoma Narrows Bridge"],
  [made("millau-viaduct"), "Millau Viaduct"], [made("gotthard-base-tunnel"), "Gotthard Base Tunnel"], [made("ocean-ranger"), "Ocean Ranger rig"],
];
const BUILT = new Set(["Millau Viaduct", "Gotthard Base Tunnel"]);
/** Names of one film's subject that must not reach another unless its own words say them. */
const OTHERS = ["Teton", "South Fork", "Oroville", "Mulholland", "Deepwater", "Surfside", "Tacoma"];

test("every subject of the niche passes the planning stages under its own name, place and wording", async () => {
  for (const [path, subject] of SCRIPTS) {
    const script = await read(path);
    const r = await rehearse(script);
    assert.ok(r.ok, `${path}: ${r.error}`);
    assert.ok(r.run.shots.shots.length > 10, `${path}: no shot plan`);
    assert.doesNotMatch(r.log.join("\n"), /could not run|crew failed|crewFailed/i, path);
    assert.equal(r.run.subject?.subject, subject, `${path}: subject`);
    const world = r.run.beats.world;
    assert.ok(["", "United States"].includes(world.country), `${path}: country ${world.country}`);
    assert.ok(["", "dollars"].includes(world.currency), `${path}: money ${world.currency}`);
    const kit = r.run.kit;
    const packaged = [kit.title, ...kit.titles, ...kit.tags, ...kit.hashtags, kit.pinnedComment, ...kit.thumbnails.map((/** @type {any} */ t) => t.words)].join(" | ");
    assert.doesNotMatch(kit.title, /\b(?:January|February|June|Bureau|Mulholland)\b/, `${path}: title`);
    for (const name of OTHERS.filter((n) => !script.includes(n))) assert.ok(!packaged.includes(name), `${path}: "${name}" leaked into the packaging`);
    assert.equal(nothingFailed("", script), BUILT.has(subject), `${path}: did something fail`);
    if (BUILT.has(subject)) assert.doesNotMatch(packaged, /disaster|went wrong|failure|what really happened|warning|died/i, `${path}: disaster wording on a film where nothing failed`);
  }
});

test("a near miss is no calm building story, and another event's dead are never its title or thumbnail", async () => {
  const script = await read("docs/voices/v3/21-old-river-control.txt");
  const topic = "Old River Control Structure and the Mississippi River";
  const r = await rehearse(script, { topic });
  assert.ok(r.ok, r.error);
  assert.equal(nothingFailed(topic, script), false);
  const kit = r.run.kit;
  const packaged = [kit.title, ...kit.titles, ...kit.thumbnails.map((/** @type {any} */ t) => t.words)].join(" | ");
  assert.doesNotMatch(packaged, /500|died|dead|killed/i, "the 1927 flood's toll on a film about 1973");
});
