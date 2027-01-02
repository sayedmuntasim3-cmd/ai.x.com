import test from "node:test";
import assert from "node:assert/strict";
import { eventYearIn, coreName, phaseSearches, knownBefore, generalBefore, phaseCounts } from "./bank-phase.mjs";

const topic = { title: "Sunshine Skyway Bridge collapse", year: "1980", place: "Florida" };

test("the event's year is the one of the sentence that tells of it, not the first year", () => {
  assert.equal(eventYearIn("The bridge opened in 1987. Its forerunner collapsed in 1980 when a ship struck it."), "1980");
  assert.equal(eventYearIn("A dam completed in 1953."), "1953");
});

test("the phase searches name the structure and its type, by phase", () => {
  assert.equal(coreName(topic), "Sunshine Skyway Bridge");
  const s = phaseSearches(topic);
  assert.ok(s.own.includes("Sunshine Skyway Bridge construction") && s.own.includes("Sunshine Skyway 1979"));
  assert.ok(s.general.length && s.general.every((q) => /bridge/.test(q)));
});

test("before only by the picture's own date or words; unknown stays unknown", () => {
  assert.equal(knownBefore({ title: "Skyway", year: "1956" }, 1980), true);
  assert.equal(knownBefore({ title: "Skyway", year: "" }, 1980), false);
  assert.equal(knownBefore({ title: "Skyway under construction", year: "" }, 1980), true);
  assert.equal(knownBefore({ title: "Skyway", year: "2019" }, 1980), false);
  assert.equal(knownBefore({ title: "Willow Island, Niagara Falls", year: "1905" }, 1978), false);
  assert.equal(knownBefore({ title: "Skyway", year: "1956", library: "owner" }, 1980), false);
});

test("a general picture is a photograph of the type of structure from the years before", () => {
  const { kinds } = phaseSearches(topic);
  assert.equal(generalBefore({ title: "Suspension bridge cable work", year: "1957" }, kinds, 1980), true);
  assert.equal(generalBefore({ title: "Bus at the bridge station", year: "1957" }, kinds, 1980), false);
  assert.equal(generalBefore({ title: "Bridge poster", year: "1957" }, kinds, 1980), false);
  assert.equal(generalBefore({ title: "Suspension bridge", year: "1890" }, kinds, 1980), false);
  assert.equal(generalBefore({ title: "Steam locomotive", year: "1957" }, kinds, 1980), false);
});

test("counts keep the owner's library out", () => {
  const c = phaseCounts([{ title: "a", year: "1956" }, { title: "b", year: "1956", kindOnly: true }, { title: "c" }, { title: "x", library: "owner" }], 1980);
  assert.deepEqual(c, { before: 1, beforeGeneral: 1, unknown: 1, during: 0, after: 0 });
});

test("a build that learns nothing of the subject keeps what the last one knew", async () => {
  const { asLastKnown, storedStillUsable } = await import("./build-bank.mjs");
  const t = asLastKnown({ title: "X flood", year: "", aliases: ["x flood"], mustSay: ["x flood"] }, { year: "1972", aliases: ["x creek dam"] });
  assert.equal(t.year, "1972");
  assert.ok(t.mustSay.includes("x creek dam"));
  assert.equal(storedStillUsable([{ id: "1", file: "f", title: "x flood", year: "1950", phase: "before" }], { mustSay: ["x flood"] }).length, 1);
});
