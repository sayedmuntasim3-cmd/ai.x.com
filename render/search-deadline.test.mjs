import test from "node:test";
import assert from "node:assert/strict";
import { SEARCH_PHASE_MINUTES, providersForNow, searchPhaseMs } from "./search-deadline.mjs";

const all = [{ id: "topic-bank" }, { id: "wikimedia" }, { id: "nasa" }, { id: "pexels" }];

test("W17: before the deadline every provider is asked", () => {
  const r = providersForNow(all, { now: 1000, deadline: 2000 });
  assert.equal(r.late, false);
  assert.equal(r.providers.length, 4);
  assert.deepEqual(providersForNow(all, { now: 2000, deadline: 2000 }).providers.map((p) => p.id), ["topic-bank"], "the deadline is closed at its exact boundary");
});

test("W17: after the deadline only the topic bank is asked (Johnstown: 1,903 remote calls, 55 min, became bank-only)", () => {
  const r = providersForNow(all, { now: 3000, deadline: 2000 });
  assert.equal(r.late, true);
  assert.deepEqual(r.providers.map((p) => p.id), ["topic-bank"]);
});

test("W17: after the deadline with no bank nothing remote is asked", () => {
  const r = providersForNow([{ id: "wikimedia" }], { now: 3000, deadline: 2000 });
  assert.equal(r.providers.length, 0);
});

test("W17: the phase length defaults to 25 min, can be set, and 0 turns it off", () => {
  assert.equal(searchPhaseMs({}), SEARCH_PHASE_MINUTES * 60_000);
  assert.equal(searchPhaseMs({ ZUPONA_SEARCH_PHASE_MINUTES: "10" }), 600_000);
  assert.equal(searchPhaseMs({ ZUPONA_SEARCH_PHASE_MINUTES: "0" }), Infinity);
  assert.equal(searchPhaseMs({ ZUPONA_SEARCH_PHASE_MINUTES: "x" }), SEARCH_PHASE_MINUTES * 60_000, "a typo cannot disable the deadline");
  assert.equal(providersForNow(all, { now: 9e15, deadline: Infinity }).late, false);
});
