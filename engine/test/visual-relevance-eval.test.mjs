// The measured guard on wrong pictures: the labelled fixture in render/asset-rank/relevance-eval.mjs must
// stay at zero false accepts. A change to any picture gate is only merged when this test passes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CASES, evaluate, verdict } from "../../render/asset-rank/relevance-eval.mjs";

test("no wrong picture is accepted: the labelled fixture stays at zero false accepts", () => {
  const r = evaluate();
  assert.ok(r.total >= 45, `the fixture must keep at least 45 cases, has ${r.total}`);
  assert.equal(r.falseAccepts, 0, `accepted a misleading picture: ${r.wrong.filter((w) => w.got === "accept").map((w) => w.candidate.title).join(" | ")}`);
  assert.equal(r.falseRejects, 0, `refused a correct picture: ${r.wrong.map((w) => `${w.candidate.title} (${w.got})`).join(" | ")}`);
  assert.equal(r.accuracy, 1);
});

test("the owner's own examples are cases, not just intentions", () => {
  const shot = (/** @type {string[]} */ names) => ({ named: true, names });
  // A dam must be THAT dam.
  assert.equal(verdict({ shot: shot(["Hoover Dam"]), candidate: { source: "wikimedia", title: "Aswan High Dam, Egypt.jpg", width: 2400, height: 1350, rights: { allowed: true, licenseId: "CC0-1.0" } } }), "off-subject");
  // A bridge must be THAT bridge.
  assert.equal(verdict({ shot: shot(["Golden Gate Bridge"]), candidate: { source: "wikimedia", title: "London Bridge, Lake Havasu.jpg", width: 2400, height: 1350, rights: { allowed: true, licenseId: "CC0-1.0" } } }), "off-subject");
  // The same name with the other spelling of its accents still names the place.
  assert.equal(verdict({ shot: shot(["Bogotá"]), candidate: { source: "wikimedia", title: "Bogota, Colombia, 1950.jpg", width: 2400, height: 1350, rights: { allowed: true, licenseId: "CC0-1.0" } } }), "accept");
  assert.equal(verdict({ shot: shot(["Zürich"]), candidate: { source: "wikimedia", title: "Zurich Hauptbahnhof, 1935.jpg", width: 2400, height: 1350, rights: { allowed: true, licenseId: "CC0-1.0" } } }), "accept");
});

test("every gate has cases, so none can be loosened without a failing test", () => {
  const r = evaluate();
  const gates = Object.keys(r.byGate);
  for (const gate of ["subject", "country", "footage", "person", "rights"]) assert.ok(gates.includes(gate), `no case exercises the ${gate} gate`);
  for (const [gate, n] of Object.entries(r.byGate)) assert.ok(n.cases >= 3, `${gate} has only ${n.cases} case(s)`);
});

test("the fixture is the labelled set itself: every case states what an editor would say", () => {
  for (const c of CASES) {
    assert.match(c.gate, /^(subject|country|footage|person|rights)$/);
    assert.ok(typeof c.candidate?.title === "string" && c.candidate.title.length > 0);
    assert.ok(c.expect === "accept" || typeof c.expect === "string");
  }
});
