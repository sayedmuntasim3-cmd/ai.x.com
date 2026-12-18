import test from "node:test";
import assert from "node:assert/strict";
import { topicGate } from "../src/topic-gate.mjs";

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
