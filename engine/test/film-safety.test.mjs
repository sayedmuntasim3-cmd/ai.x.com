import assert from "node:assert/strict";
import { test } from "node:test";
import { privacyAdvice, refusesVictimPicture, safetyAdvice } from "../src/film-safety.mjs";

const at = (narration, sc = "SC0001", start = 0) => [{ sc, start, end: start + 10, narration }];

test("safetyAdvice: an accusation about a named person with no finding is advice, with its timecode", () => {
  const r = safetyAdvice(at("Ramesh Babu cheated the city and walked away."), { entities: [{ name: "Ramesh Babu" }] });
  const f = r.findings.find((x) => x.role === "quality-defamation");
  assert.ok(f, "the claim is found");
  assert.equal(f.code, "defamation-no-finding");
  assert.equal(f.severity, "warn");
  assert.equal(f.stamp, "0:00");
  assert.match(f.advice, /finding|cut the sentence/);
  assert.equal(r.ok, false);
});

test("safetyAdvice: a finding makes the same accusation safe", () => {
  const r = safetyAdvice(at("A court later ruled that Ramesh Babu cheated the city."), { entities: [{ name: "Ramesh Babu" }] });
  assert.equal(r.findings.filter((x) => x.role === "quality-defamation").length, 0);
});

test("safetyAdvice: a graphic death is advised, never edited, and the words stay", () => {
  const narration = "The men were burned alive inside the chamber.";
  const r = safetyAdvice(at(narration));
  assert.ok(r.findings.some((f) => f.code === "graphic-death"));
  assert.equal(r.findings.every((f) => !("words" in f)), true, "a finding never carries rewritten words");
});

test("safetyAdvice: an absolute claim with no source is found, and attributed it passes", () => {
  assert.ok(safetyAdvice(at("It was the worst failure the country had ever built.")).findings.some((f) => f.code === "absolute-claim"));
  assert.equal(safetyAdvice(at("It was the worst failure the country had ever built, a regulator's audit found.")).findings.filter((f) => f.code === "absolute-claim").length, 0);
});

test("safetyAdvice: the timecode follows the sentence inside the scene", () => {
  const r = safetyAdvice(at("The pour began in 1963. The men were burned alive hours later.", "SC0002", 30));
  const f = r.findings.find((x) => x.code === "graphic-death");
  assert.ok(f);
  assert.equal(f.scene, "SC0002");
  assert.ok(f.at > 30, `the finding sits after the scene's start (${f.at})`);
  assert.equal(f.stamp, "0:54");
});

test("safetyAdvice: a clean transcript passes every role", () => {
  const r = safetyAdvice(at("In 1963 the engineers poured concrete into soft ground."));
  assert.equal(r.findings.length, 0);
  assert.equal(r.ok, true);
  assert.equal(r.roles.length, 3);
  assert.match(r.markdown, /No line needs advice/);
});

test("a victim's picture is refused, and a privacy note names the people who need a release", () => {
  assert.equal(refusesVictimPicture("the victims were carried out"), true);
  assert.equal(refusesVictimPicture("the engineers poured concrete"), false);
  const p = privacyAdvice([{ name: "Ramesh Babu" }]);
  assert.match(p.advice, /release/);
  assert.deepEqual(p.names, ["Ramesh Babu"]);
});

test("safetyAdvice: a named official body that made the finding is not an accusation without a record", () => {
  const scenes = [{ sc: "S1", start: 0, narration: "The Missouri Licensing Board found the engineers who approved the final drawings guilty of gross negligence." }];
  assert.equal(safetyAdvice(scenes, { entities: [{ name: "Missouri Licensing Board" }] }).findings.filter((f) => f.code === "defamation-no-finding").length, 0);
  const bare = [{ sc: "S1", start: 0, narration: "Jack Smith was negligent and corrupt." }];
  assert.equal(safetyAdvice(bare, {}).findings.filter((f) => f.code === "defamation-no-finding").length, 1);
});

test("safetyAdvice: a denied or legal use of the word is not an accusation (Johnstown: 'without a showing of negligence')", () => {
  const scenes = [{ sc: "S1", start: 0, narration: "Strict liability in America holds a person responsible even without a showing of negligence." }];
  assert.equal(safetyAdvice(scenes, { entities: [{ name: "America" }] }).findings.filter((f) => f.code === "defamation-no-finding").length, 0);
});

test("safetyAdvice: the legal standard 'required proof of negligence' accuses no one; a named negligent party still is advice (Johnstown film, 30 Dec 2026)", () => {
  const def = (/** @type {string} */ t) => safetyAdvice(at(t)).findings.filter((f) => f.code === "defamation-no-finding").length;
  assert.equal(def("At the time, American courts, usually required proof of negligence before anyone, could be held liable for damage."), 0);
  assert.equal(def("The South Fork Club was negligent and Benjamin Ruff lied about the dam."), 1);
  assert.equal(def("There was proof of negligence by the South Fork Club."), 1);
});
