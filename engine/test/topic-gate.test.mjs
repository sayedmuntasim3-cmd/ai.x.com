import test from "node:test";
import assert from "node:assert/strict";
import { placeBound, topicGate, otherStructure } from "../src/topic-gate.mjs";

const ctx = { topic: "Hyatt Regency walkway collapse, Kansas City, 1981", sentence: "The rods passed through box beams.", queries: ["hanger rod box beam connection"] };
test("the Hyatt run's wrong pictures are refused", () => {
  for (const t of ["Hyatt Regency Columbus walkway - DPLA.jpg", "National Bureau of Investigation headquarters Jokiniemi, Vantaa Finland.jpg",
    "Drawing, Design for Rectangular Library Table.jpg", "Halloween 1981 Kennett Missouri USA.jpg", "wooden chairs in fog", "Nieuwjaarsspeech Jack Mikkers 2017.webm", "People work in the channel.jpg"])
    assert.notEqual(topicGate({ title: t }, ctx), "", t);
});
test("pictures about the event or the mechanism pass", () => {
  assert.equal(topicGate({ title: "Hyatt Regency walkway collapse aftermath, Kansas City, 1981.jpg" }, ctx), "");
  assert.equal(topicGate({ title: "Box beam and hanger rod connection detail, NBS report figure 5.30" }, ctx), "");
});
test("generic stock passes when the sentence names it", () => {
  assert.equal(topicGate({ title: "crowd at the tea dance" }, { ...ctx, sentence: "A crowd filled the atrium for the tea dance at the Hyatt." }), "");
});
test("no record means no verdict", () => assert.equal(topicGate({}, ctx), ""));

// The measured guard (A1): the Hyatt labelled set must stay at precision 1.0 with no on-topic picture lost.
test("Hyatt labelled set: precision 0.35 -> 1.00, recall stays 1.00", async () => {
  const { result } = await import("../../render/asset-rank/topic-eval.mjs");
  assert.equal(result.before.precision, 0.35);
  assert.equal(result.after.precision, 1);
  assert.equal(result.after.recall, 1);
  assert.ok(result.after.fp === 0, `${result.after.fp} off-topic pictures still accepted`);
});

test("Dec 17: a place the film names anywhere is its own place; one it never names is still another place", () => {
  const ctx = { topic: "The Golden Gate Bridge: spanning the strait they said could not be bridged", sentence: "The towers rose from the water", queries: ["bridge tower construction"], film: "In San Francisco, the towers rose from the water" };
  assert.equal(topicGate({ title: "Golden Gate Bridge tower under construction, San Francisco, 1935" }, ctx), "");
  assert.equal(topicGate({ title: "Golden Gate Bridge tower under construction, San Francisco, 1935" }, { ...ctx, film: "" }), "another place");
  assert.equal(topicGate({ title: "Fog over the bay, San Francisco" }, ctx), "off-topic");
  assert.equal(topicGate({ title: "Bridge tower in Seattle, construction" }, ctx), "another place");
});

test("Dec 18: a film about a kind of thing takes its pictures from anywhere; an event or named structure keeps its place", () => {
  const ctx = { topic: "Fresnel lens and the lighthouse", sentence: "Keepers climbed hundreds of steps to light the lamps", queries: ["lighthouse keeper"], film: "The first great one stood at Alexandria in Egypt" };
  assert.equal(placeBound(ctx.topic), false);
  assert.equal(topicGate({ title: "Portland Head Light, lighthouse keeper's house, Cape Elizabeth, Maine" }, ctx), "");
  for (const t of ["Hyatt Regency walkway collapse, Kansas City, 1981", "The Golden Gate Bridge: spanning the strait", "Hoover Dam", "Teton Dam failure", "Lighthouses of Maine", "St. Francis Dam disaster"])
    assert.equal(placeBound(t), true, t);
  assert.equal(placeBound("How arch dams hold back a river"), false);
});

test("a dam, bridge or airport with a name the film never says is another place; the film's own one is not", () => {
  // The owner's JFK Terminal One film (run 50541376449): its misses were other airports.
  const film = "Welcome to the story of JFK's 19 billion dollar transformation. The new terminal at the airport will include 23 gates.";
  assert.equal(otherStructure("Ishigaki airport gates area", film), "Ishigaki");
  assert.equal(otherStructure("On the way to the Gate, Terminal 3 - O'Hare International", film), "O'Hare");
  assert.equal(otherStructure("New Fare Gates at Sutphin Blvd-Archer Av-JFK Airport", film), "");
  assert.equal(otherStructure("Terminal 1 construction crane", film), "");
  const teton = "The Teton Dam on the Teton River in Idaho failed on June 5 1976. Rexburg flooded.";
  assert.equal(otherStructure("Grand Coulee Dam spillway", teton), "Coulee");
  assert.equal(otherStructure("Teton Dam failure 1976", teton), "");
  assert.equal(otherStructure("Hoover Dam aerial", `${teton} It was taller than Hoover Dam.`), "", "a dam the film names is its own comparison");
  assert.equal(otherStructure("Golden Gate Bridge at dusk", teton), "", "a kind the film never speaks of is not judged here");
  assert.equal(topicGate({ title: "Ishigaki airport gates area" }, { topic: "", sentence: "the airport gates", film }), "another place");
});

test("an obstruction chart or a blueprint shows a line only when the line speaks of a chart, map, plan or drawing", () => {
  const c = { title: "Airport obstruction chart, OC 610, John F. Kennedy International Airport" };
  assert.equal(topicGate(c, { topic: "JFK airport terminal", sentence: "Every movement of equipment must be carefully planned around flights.", queries: ["JFK airport construction"] }), "generic stock");
  assert.equal(topicGate(c, { topic: "JFK airport terminal", sentence: "The airport's old charts show the runways.", queries: ["JFK airport chart"] }), "");
});
