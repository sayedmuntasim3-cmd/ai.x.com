import assert from "node:assert/strict";
import { test } from "node:test";
import { claimLedger, claimLedgerMarkdown, packFigures, claimValue } from "../src/claim-ledger.mjs";

const pack = {
  slug: "hyatt-regency-walkway", title: "The Hyatt Regency walkway collapse",
  keyNumbers: [{ value: "114", text: "114 people were killed", source: "National Bureau of Standards, 1982" }, { value: "2700", text: "square feet", source: "NBS report, 1982" }],
  timeline: [{ step: 1, text: "On the evening of July 17, 1981, about 1,600 people packed the lobby of a new hotel in Kansas City, Missouri." }],
};
const scenes = [
  { sc: "SC0001", start: 0, narration: "On the evening of July 17, 1981, about 1,600 people packed the lobby of a hotel in Kansas City, Missouri." },
  { sc: "SC0002", start: 10.56, narration: "One hundred fourteen people were killed when the walkways fell." },
];
const crew = [
  { sc: "SC0001", seeables: [{ kind: "place", name: "Kansas City", queries: ["Kansas City 1981"], value: undefined }] },
  { sc: "SC0002", seeables: [{ kind: "number", name: "114 people", value: 114, at: 11.2 }, { kind: "number", name: "114", value: 114, at: 12 }] },
];

test("a figure the topic pack carries its citation for is supported; what nothing backs is marked for review", () => {
  const l = claimLedger({ scenes, crew, pack });
  const killed = l.claims.find((c) => c.value === 114);
  assert.ok(killed, "the 114 claim is recorded");
  assert.equal(killed.state, "supported");
  assert.match(killed.source, /National Bureau of Standards/);
  assert.equal(killed.count, 2, "the same claim twice in the film is one entry");
  assert.deepEqual(killed.scenes, ["SC0002"]);
  const place = l.claims.find((c) => c.claim === "Kansas City");
  assert.equal(place?.state, "supported", "the pack names the place");
  assert.equal(l.needsReview, 0);
  assert.equal(l.share, 1);
});

test("with no pack, no claim is called supported: everything the voice says is marked for review, nothing is dropped", () => {
  const l = claimLedger({ scenes, crew, pack: null });
  assert.equal(l.checked, 2);
  assert.equal(l.supported, 0);
  assert.equal(l.needsReview, 2);
  assert.equal(l.share, 0);
  assert.ok(l.claims.every((c) => c.state === "needs-review" && c.why.includes("no source")));
  assert.match(claimLedgerMarkdown(l), /2 need review/);
});

test("a search that found an item marks its claim sourced, and the tags of a script-owned scene are read too", () => {
  const l = claimLedger({ scenes, crew: [{ sc: "SC0001", seeables: [], tags: [{ kind: "place", name: "Kansas City", queries: ["x"] }] }], pack: null, sources: { "Kansas City": "https://commons.wikimedia.org/wiki/File:Kansas_City.jpg" } });
  assert.equal(l.claims.length, 1);
  assert.equal(l.claims[0].state, "sourced");
  assert.match(l.claims[0].source, /commons\.wikimedia\.org/);
});

test("claimValue reads figures in the shapes the packs write, and refuses text with no figure", () => {
  assert.equal(claimValue("114"), 114);
  assert.equal(claimValue("2,700"), 2700);
  assert.equal(claimValue("1.6 million"), 1600000);
  assert.equal(claimValue("square feet"), null);
  assert.deepEqual(packFigures(pack).map((f) => f.value), [114, 2700]);
  assert.equal(claimLedger({}).note.length > 0, true, "an empty film says so instead of claiming zero claims");
  assert.equal(claimLedgerMarkdown(claimLedger({ scenes, crew, pack })).split("\n")[0], "# Claim ledger");
});
