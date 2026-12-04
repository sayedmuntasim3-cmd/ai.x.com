import assert from "node:assert/strict";
import { test } from "node:test";
import { checkOpening, suggestOpening } from "../src/opening-hook.mjs";

test("checkOpening: strong opening passes", () => {
  const shots = [{ id: "SC1-1", type: "title", subject: "The well that failed", start: 0, end: 3, sound: "boom" }];
  const scenes = [{ sc: "SC1", start: 0, end: 5, narration: "At 9:49 PM, the rig exploded. 11 men died." }];
  const r = checkOpening({ shots, scenes });
  assert.equal(r.ok, true);
  assert.equal(r.visualBeat, true);
  assert.equal(r.hasEvent, true);
});

test("checkOpening: no shots fails", () => {
  const r = checkOpening({ shots: [], scenes: [] });
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /no shots/i.test(p)));
});

test("checkOpening: late first shot fails", () => {
  const shots = [{ id: "SC1-1", type: "photo-2.5D", subject: "rig", start: 2, end: 5 }];
  const scenes = [{ sc: "SC1", start: 0, end: 5, narration: "The rig was tall." }];
  const r = checkOpening({ shots, scenes });
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /starts at/i.test(p)));
});

test("checkOpening: weak visual type fails", () => {
  const shots = [{ id: "SC1-1", type: "diagram", subject: "well", start: 0, end: 3 }];
  const scenes = [{ sc: "SC1", start: 0, end: 5, narration: "The well was deep." }];
  const r = checkOpening({ shots, scenes });
  assert.equal(r.visualBeat, false);
});

test("checkOpening: no event fails", () => {
  const shots = [{ id: "SC1-1", type: "title", subject: "Hello", start: 0, end: 3, sound: "boom" }];
  const scenes = [{ sc: "SC1", start: 0, end: 5, narration: "Welcome to this film." }];
  const r = checkOpening({ shots, scenes });
  assert.equal(r.hasEvent, false);
});

test("suggestOpening: already strong", () => {
  const shots = [{ id: "SC1-1", type: "title", start: 0, end: 3 }];
  const r = suggestOpening({ shots });
  assert.ok(r.suggestion.includes("already strong"));
});

test("suggestOpening: no strong shot", () => {
  const shots = [{ id: "SC1-1", type: "diagram", start: 5, end: 8 }];
  const r = suggestOpening({ shots });
  assert.ok(r.suggestion.includes("no strong shot"));
});

test("checkOpening: empty inputs", () => {
  const r = checkOpening({});
  assert.equal(r.ok, false);
  assert.equal(r.firstShot, null);
});