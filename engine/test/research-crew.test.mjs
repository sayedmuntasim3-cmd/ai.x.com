import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCrewGraphics, crewLine, extractSeeables, parseCrewReply, prependSeeableQueries, researchCrew, spokenNumbers, spokenValue, validGraphic } from "../src/research-crew.mjs";

const root = new URL("../../", import.meta.url);
const scene = (sc, narration, start = 0) => ({ sc, start, end: start + 8, narration });
const film = JSON.parse(readFileSync(new URL("docs/first-film/deepwater-horizon/script.json", root), "utf8"));
const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
const dw = sentences(film.chapters.map((c) => c.text).join(" ")).map((n, i) => scene(`SC${String(i + 1).padStart(4, "0")}`, n, i * 8));
const names = (res, kind) => res.flatMap((r) => r.seeables).filter((s) => !kind || s.kind === kind).map((s) => s.name);

test("spoken numbers become digits, years become dates", () => {
  assert.equal(spokenValue(["one", "hundred", "fourteen"])?.value, 114);
  assert.equal(spokenValue(["nineteen", "seventy", "six"])?.value, 1976);
  assert.equal(spokenValue(["two", "thousand", "ten"])?.value, 2010);
  assert.equal(spokenValue(["twenty", "ten"])?.value, 2010);
  assert.equal(spokenValue(["four", "point", "nine", "million"])?.value, 4900000);
  assert.equal(spokenValue(["twenty", "five"])?.value, 25);
  const n = spokenNumbers(scene("SC0001", "It stood three hundred ten feet high and cost a hundred million dollars in nineteen seventy-six."));
  assert.deepEqual(n.map((x) => [x.value, x.unit]), [[310, "feet"], [100000000, "dollars"], [1976, ""]]);
  assert.equal(n[2].kind, "date");
  // "nine-forty" is a time, not 49.
  assert.deepEqual(spokenNumbers(scene("SC0001", "Nine-forty at night the alarm sounded.")), []);
});

test("code only: the Deepwater Horizon script gives the rig, the date, the eleven men, the blowout preventer", () => {
  const res = extractSeeables(dw, { topic: "Deepwater Horizon oil spill" });
  const all = res.flatMap((r) => r.seeables);
  assert.ok(all.some((s) => s.name === "Deepwater Horizon" && s.queries.length >= 1), "the rig is named");
  assert.ok(all.some((s) => s.kind === "date" && /April 20, 2010/.test(s.name)), "the full date");
  assert.ok(all.some((s) => s.kind === "number" && s.value === 11), "eleven men");
  assert.ok(all.some((s) => s.name === "blowout preventer" && s.kind === "mechanism"), "the mechanism");
  const gulf = all.find((s) => s.name === "Gulf of Mexico");
  assert.ok(gulf && gulf.kind === "place");
});

test("every number the crew keeps is in its scene's words; none is invented", () => {
  const res = extractSeeables(dw, { topic: "Deepwater Horizon oil spill" });
  for (const r of res) {
    const sc = dw.find((x) => x.sc === r.sc);
    const said = new Set(spokenNumbers(sc).map((n) => n.value));
    for (const s of r.seeables.filter((x) => x.kind === "number")) assert.ok(said.has(s.value), `${r.sc}: ${s.name} is not said`);
  }
  const g = validGraphic({ type: "callout", text: "999 workers" }, dw[0], new Set([11]));
  assert.equal(g, null, "a number the scene does not say is refused");
  assert.ok(validGraphic({ type: "callout", text: "11 men" }, dw[0], new Set([11])));
  assert.equal(validGraphic({ type: "geomap", lat: 200, lon: 0, label: "Gulf" }, dw[0], new Set()), null);
});

test("real voice transcripts: dates, spoken numbers and places", () => {
  const teton = readFileSync(new URL("docs/voices/04-teton-dam.txt", root), "utf8");
  const sc = sentences(teton).slice(0, 8).map((n, i) => scene(`SC${String(i + 1).padStart(4, "0")}`, n, i * 8));
  const all = extractSeeables(sc, { topic: "Teton Dam" }).flatMap((r) => r.seeables);
  assert.ok(all.some((s) => s.kind === "date" && /June 5, 1976/.test(s.name)));
  assert.ok(all.some((s) => s.kind === "number" && s.value === 11));
  assert.ok(all.some((s) => s.value === 100000000));
  assert.ok(all.some((s) => s.name === "Teton Dam"));
});

test("a brain only adds: invented names and numbers are dropped, valid searches come first", async () => {
  const sc = [scene("SC0001", "The blowout preventer failed on April 20th, 2010 and eleven men died aboard the Deepwater Horizon.")];
  const reply = JSON.stringify([{ sc: "SC0001", seeables: [
    { kind: "mechanism", name: "blowout preventer", queries: ["blowout preventer Deepwater Horizon NTSB figure", "BOP stack diagram 2013"], graphic: { type: "mechanism", text: "blowout preventer" } },
    { kind: "person", name: "Captain Kurt Kuchta", queries: ["Kurt Kuchta"] },
    { kind: "number", name: "115 workers", queries: [] },
    { kind: "number", name: "11 men", queries: [], graphic: { type: "callout", text: "11 men" } },
  ] }]);
  const calls = [];
  const brain = { call: async (req) => { calls.push(req.stage); return { text: reply }; } };
  const out = await researchCrew({ brain, scenes: sc, topic: "Deepwater Horizon" });
  assert.deepEqual(calls, ["RC"]);
  const all = out.scenes[0].seeables;
  assert.ok(!all.some((s) => /Kuchta|115/.test(s.name)), "never invent");
  assert.equal(out.dropped, 2);
  const bop = all.find((s) => s.name === "blowout preventer");
  assert.equal(bop.queries[0], "blowout preventer Deepwater Horizon NTSB figure");
  assert.ok(!bop.queries.some((q) => /2013/.test(q)), "a year the film never says is not searched");
  assert.equal(bop.graphic.type, "mechanism");
  // No brain, a brain that fails and a brain that answers nonsense all leave the code result standing.
  const none = await researchCrew({ scenes: sc, topic: "Deepwater Horizon" });
  const broken = await researchCrew({ brain: { call: async () => { throw Object.assign(new Error("x"), { status: 429 }); } }, scenes: sc, topic: "Deepwater Horizon" });
  const junk = await researchCrew({ brain: { call: async () => ({ text: "no json here" }) }, scenes: sc, topic: "Deepwater Horizon" });
  assert.equal(none.brainUsed, false);
  assert.ok(none.scenes[0].seeables.length >= 3);
  assert.ok(broken.stopped);
  assert.equal(junk.scenes[0].seeables.length, none.scenes[0].seeables.length);
  assert.deepEqual(parseCrewReply("```json\n[{\"sc\":\"SC0001\",\"seeables\":[]}]\n```"), [{ sc: "SC0001", seeables: [] }]);
});

test("exact queries go first in each shot's group and the planner's queries stay after them", () => {
  const line = 'SC0001 | 0:00:00.0-0:00:08.0 | NARRATION: x | SHOTS: (1) R2 rig (2) R2 sea | SRC: rig · Q1 "oil rig" Q2 "platform"; sea · Q1 "gulf water"';
  const seeables = [{ name: "Deepwater Horizon", queries: ["Deepwater Horizon aerial", "Deepwater Horizon USCG"] }, { name: "Gulf of Mexico", queries: ["Gulf of Mexico NOAA"] }].map((s, i) => ({ ...s, kind: i ? "place" : "object" }));
  const r = prependSeeableQueries(line, seeables);
  assert.equal(r.shots, 2);
  assert.match(r.line, /rig · Q1 "Deepwater Horizon aerial" Q2 "Deepwater Horizon USCG" Q3 "oil rig" Q4 "platform"/);
  assert.match(r.line, /sea · Q1 "Gulf of Mexico NOAA" Q2 "gulf water"/);
  assert.equal(prependSeeableQueries(line, []).line, line);
});

test("a scene the shot script owns keeps its own query first and still gets the crew's exact queries", () => {
  // The form engine/src/shot-script.mjs sceneFields writes: no "label · " prefix.
  const line = 'SC0001 | 0:00:00.0-0:00:10.5 | NARRATION: x | SHOTS: (1) 0:00:00.0-0:00:10.5 R1 locator | SRC: Q1 "Hyatt Regency Kansas City location map" Q2 "Crown Center Kansas City aerial"';
  const seeables = [{ kind: "place", name: "Kansas City", queries: ["Kansas City 1981", "Kansas City aerial"] }];
  const r = prependSeeableQueries(line, seeables, { first: "line" });
  assert.equal(r.shots, 1);
  // The script's search stays Q1, the crew follows, and nothing repeats.
  assert.match(r.line, /SRC: Q1 "Hyatt Regency Kansas City location map" Q2 "Crown Center Kansas City aerial" Q3 "Kansas City 1981" Q4 "Kansas City aerial"$/);
  assert.doesNotMatch(r.line, /·/);
  // A query both sides ask for is written once.
  const same = prependSeeableQueries(line, [{ kind: "place", name: "Kansas City", queries: ["Crown Center Kansas City aerial"] }], { first: "line" });
  assert.equal(same.shots, 0);
  assert.equal(same.line, line);
  // The crew's own form still labels each group.
  const labelled = prependSeeableQueries('SC0002 | 0:00:11.0-0:00:20.0 | NARRATION: y | SHOTS: (1) R3 city | SRC: city · Q1 "city night"', seeables, { first: "line" });
  assert.match(labelled.line, /city · Q1 "city night" Q2 "Kansas City 1981" Q3 "Kansas City aerial"/);
});

test("the crew line counts a scene's tags, so a film whose finds were kept does not read as zero", () => {
  const crew = { scenes: [{ sc: "SC0001", seeables: [], tags: [{ kind: "place", name: "Kansas City", queries: ["a"] }] }, { sc: "SC0002", seeables: [{ kind: "object", name: "rod", queries: ["b"] }] }] };
  assert.match(crewLine(crew, 3, 0), /^research crew: 2 seeables, 3 shots got exact queries, 0 graphics$/);
});

test("one picture shot of a scene may become a kit graphic, never the only picture, never over the share", () => {
  const sc = scene("SC0001", "The well was two and a half miles long and the rig stood three hundred ninety-six feet tall.");
  const crew = [{ sc: "SC0001", seeables: [{ kind: "number", name: "396 feet", queries: [], at: 4, unit: "feet", value: 396, graphic: { type: "callout", text: "396 feet" } }] }];
  const md = 'SC0001 | 0:00:00.0-0:00:08.0 | NARRATION: x | SHOTS: (1) 0:00:00.0-0:00:03.0 R2 rig (2) 0:00:03.0-0:00:05.5 R2 well (3) 0:00:05.5-0:00:08.0 R2 sea | SRC: a · Q1 "a" | TYPE: archival-video; archival-video; archival-video';
  const shots = [["SC0001-1", 0, 3], ["SC0001-2", 3, 5.5], ["SC0001-3", 5.5, 8]].map(([id, start, end]) => ({ id, scene: "SC0001", start, end, seconds: end - start, type: "archival-video", rung: "R2", subject: "x" }));
  const out = applyCrewGraphics({ markdown: md, shots }, crew);
  assert.equal(out.graphics, 1);
  assert.deepEqual(out.ids, ["SC0001-2"]);
  assert.match(out.markdown, /\(2\) 0:00:03.0-0:00:05.5 R1 kinetic-type card "396 feet"/);
  assert.match(out.markdown, /TYPE: archival-video; kinetic-type; archival-video/);
  assert.match(out.markdown, /FX: FX-COUNTER/);
  assert.equal(shots[1].type, "archival-video", "the input is not changed");
  // A scene with only one picture keeps it.
  const one = applyCrewGraphics({ markdown: md, shots: shots.slice(0, 1) }, crew);
  assert.equal(one.graphics, 0);
  assert.match(crewLine({ scenes: crew }, 2, out.graphics), /^research crew: 1 seeables, 2 shots got exact queries, 1 graphics$/);
  assert.ok(sc.narration.length);
});
