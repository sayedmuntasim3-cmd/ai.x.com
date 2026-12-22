import assert from "node:assert/strict";
import { test } from "node:test";
import { factSentences, measuresIn } from "../src/fact-measures.mjs";
import { buildFactPack, causeStage, withFacts } from "../src/fact-pack.mjs";
import { factCheck } from "../src/fact-check.mjs";
import { factCheckMarkdown, factLines } from "../src/fact-report.mjs";
import { claimLedger } from "../src/claim-ledger.mjs";

const official = "The Miller Dam in Idaho was 305 feet high. Miller Dam failed on June 5, 1976, at 11:57 a.m. during its first filling. Eleven people died in the Miller Dam flood. The Independent Panel concluded that the most probable cause of the failure of Miller Dam was internal erosion of the core in the key trench. The Bureau paid claims of 322 million dollars after the Miller Dam failure.";
const press = "Miller Dam, a 305-foot earthfill dam, collapsed on June 5, 1976. The Miller Dam disaster killed 11 people and left thousands homeless. Robert Hayes, project engineer, called the sheriff that morning. It was suspected at first that an earthquake caused the Miller Dam collapse.";
const pages = [{ url: "https://www.usbr.gov/miller.html", title: "Miller Dam", text: official }, { url: "https://www.example-news.com/miller", title: "The day the dam broke", text: press }];
const pack = buildFactPack({ subject: "Miller Dam", pages, places: [{ name: "Miller Dam", lat: 43.9, lon: -111.5, role: "site" }], at: "2026-12-22" });

test("spoken and written figures read as the same value", () => {
  const v = (/** @type {string} */ t) => measuresIn(t).map((m) => [m.dim, m.value]);
  assert.deepEqual(v("The dam was three hundred and five feet tall."), v("The dam was 305 feet tall."));
  assert.equal(measuresIn("It cost three hundred and twenty-two million dollars.")[0].value, 322e6);
  const d = measuresIn("It failed on June fifth, nineteen seventy-six.")[0];
  assert.deepEqual([d.year, d.month, d.day], [1976, 6, 5]);
  assert.equal(factSentences("Mr. Hayes ran. He was 5 ft. from the edge.").length, 2);
});

test("the pack keeps its sources, gives the cause in the source's words and drops a theory that was only suspected", () => {
  assert.equal(pack.sources.length, 2);
  assert.equal(pack.sources[0].tier, 1);
  const height = pack.numbers.find((n) => n.value === 305);
  assert.equal(height?.sources.length, 2, "two sites, one fact");
  assert.ok(pack.timeline.some((t) => t.date === "1976-06-05"));
  assert.ok(pack.causeChain.some((c) => /internal erosion/.test(c.text)));
  assert.ok(!pack.causeChain.some((c) => /earthquake/.test(c.text)));
  assert.ok(pack.people.some((p) => p.name === "Robert Hayes" && /engineer/.test(p.role)));
  assert.equal(causeStage("The most probable cause was internal erosion of the core."), "mechanism");
});

test("a right line is confirmed with its page, a wrong one is listed, and the owner's words stay as they are", () => {
  const scenes = [{ sc: "SC1", start: 0, narration: "The Miller Dam was three hundred and five feet high." }, { sc: "SC2", start: 9, narration: "The Miller Dam was two hundred and fifty feet high. Eleven people died in the Miller Dam flood." }];
  const before = JSON.stringify(scenes);
  const c = factCheck({ pack, scenes });
  assert.equal(JSON.stringify(scenes), before);
  const by = (/** @type {number} */ v) => c.findings.find((f) => f.value === v);
  assert.equal(by(305)?.verdict, "confirmed");
  assert.match(by(305)?.source?.url ?? "", /^https:/);
  assert.ok(["wrong", "doubtful"].includes(by(250)?.verdict ?? ""), by(250)?.verdict);
  assert.equal(by(11)?.verdict, "confirmed");
  const md = factCheckMarkdown(c, pack);
  assert.match(md, /305/);
  assert.match(factLines(c), /250|two hundred and fifty/);
});

test("nothing found is said as not found, never as wrong", () => {
  const c = factCheck({ pack, text: "The town bought ninety-one tractors that spring." });
  assert.ok(c.findings.every((f) => f.verdict === "unsourced"));
});

test("withFacts fills only what the topic pack leaves empty, and stands in for a missing pack", () => {
  const hand = { slug: "miller", title: "Miller Dam", keyNumbers: [{ value: "11", text: "dead", source: "Panel" }], mapPoint: { label: "", lat: 0, lon: 0 }, timeline: [{ text: "own words" }] };
  const w = withFacts(hand, pack);
  assert.deepEqual(w.keyNumbers[0], hand.keyNumbers[0]);
  assert.ok(w.keyNumbers.slice(1).every((/** @type {any} */ k) => /^https:/.test(k.url)));
  assert.equal(w.mapPoint.lat, 43.9);
  assert.deepEqual(w.timeline, hand.timeline);
  assert.equal(withFacts({ ...hand, mapPoint: { lat: 1, lon: 2 } }, pack).mapPoint.lat, 1);
  assert.equal(withFacts(null, pack).title, "Miller Dam");
  assert.equal(withFacts(hand, null), hand);
});

test("the claim ledger takes a figure from the fact check and a name from an opened page, not from our own shot script", () => {
  const scenes = [{ sc: "SC1", start: 0, narration: "The Miller Dam was two hundred and fifty feet high, said Clara Voss." }];
  const crew = [{ sc: "SC1", seeables: [{ kind: "number", name: "250 feet", value: 250 }, { kind: "person", name: "Clara Voss" }, { kind: "place", name: "Idaho" }] }];
  const own = { keyNumbers: [{ value: "250", text: "feet", source: "ours" }], timeline: [{ text: "Clara Voss said so." }] };
  const l = claimLedger({ scenes, crew, pack: own, check: factCheck({ pack, scenes }), evidence: pages.map((p) => ({ text: p.text, url: p.url })) });
  const state = (/** @type {string} */ n) => l.claims.find((c) => c.claim === n)?.state;
  assert.equal(state("250 feet"), "needs-review");
  assert.equal(state("Clara Voss"), "needs-review");
  assert.equal(state("Idaho"), "supported");
});
