// B3: a film's faults, written into the memory the next film reads. The measurement fixture is the shape of a
// real voice film (ten shots, one still held too long, two pictures that come back inside a minute); the second
// run must repeat none of the faults the planning step can fix.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  applyFaultPlan,
  emptyFaultMemory,
  faultAdvice,
  filmFaults,
  mergeFaultMemory,
  normalizeFaultMemory,
  rememberFilmFaults,
  repeatFaults,
} from "../src/film-faults.mjs";
import { emptyMemory, mergeMemory, normalizeMemory } from "../../render/picture-memory.mjs";

const clip = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ seconds, /** @type {string} */ url, /** @type {any} */ extra = {}) =>
  ({ id, start, end: start + seconds, frames: Math.round(seconds * 30), type: "clip", url, ...extra });
const fixture = () => [
  clip("A", 0, 12, "u1", { still: true }), // a still held 12 s
  clip("B", 12, 4, "u1", { spares: [{ url: "u9" }] }), // u1 comes back 12 s later
  clip("C", 16, 4, "u2"),
  clip("D", 20, 4, "u3"),
  clip("E", 24, 4, "u2", { spares: [{ url: "u10" }] }), // u2 comes back 8 s later
  clip("F", 28, 4, "u4"),
  clip("G", 32, 4, "u5"),
  clip("H", 36, 4, "u6"),
  clip("I", 40, 4, "u7"),
  clip("J", 44, 4, "u8"),
];

test("B3: the fixture's faults are measured, and a second run repeats them until the plan fixes them", () => {
  const first = filmFaults(fixture());
  assert.equal(first.byCode["still-over-6"], 1);
  assert.equal(first.byCode["repeated-picture"], 2);
  assert.equal(first.faults.length, 3);
  assert.equal(first.byCode["card-share"], undefined, "no cards in this fixture");
  assert.deepEqual(first.unmeasured.sort(), ["blank-frame", "off-topic-picture", "sound-under-6"]);

  const mem = rememberFilmFaults(emptyFaultMemory("hyatt"), { filmId: "f1", faults: first.faults, at: "2026-12-07T00:00:00.000Z" });
  assert.equal(mem.films.length, 1);
  assert.equal(mem.byCode["still-over-6"], 1);
  const second = filmFaults(fixture());
  const repeats = repeatFaults(mem, second.faults);
  console.log(`faults repeating on the second run: ${repeats.length} -> `, "after the plan");
  assert.equal(repeats.length, 3, "an untouched second run repeats every fault the memory knows");

  const plan = applyFaultPlan(fixture(), second.faults, { fps: 30 });
  assert.deepEqual(plan.fixed.map((f) => f.code).sort(), ["repeated-picture", "still-over-6"]);
  const third = filmFaults(plan.video);
  assert.equal(third.faults.length, 0, third.faults.map((f) => f.detail).join("; "));
  assert.equal(repeatFaults(mem, third.faults).length, 0);
  console.log(`faults repeating on the second run: ${repeats.length} -> 0`);
  // The plan keeps every frame and gives each still beat its own move.
  assert.equal(plan.video.reduce((n, v) => n + Number(v.frames), 0), fixture().reduce((n, v) => n + Number(v.frames), 0));
  const a = plan.video.filter((v) => String(v.id).startsWith("A"));
  assert.equal(a.length, 2);
  assert.notDeepEqual([a[0].move.kind, a[0].move.dir], [a[1].move.kind, a[1].move.dir]);
});

test("B3: every fault code is measured, and a code with no measurement is named, never counted as a pass", () => {
  const video = [
    clip("A", 0, 4, "u1"), clip("B", 4, 4, "u2"), clip("C", 8, 4, "u3"), clip("D", 12, 4, "u4"),
    clip("E", 16, 4, "u5"), clip("F", 20, 4, "u6"), clip("G", 24, 4, "u7"), clip("H", 28, 4, "u8"),
    clip("I", 32, 4, "u9"), { id: "K1", start: 36, end: 40, frames: 120, type: "card", text: "one" },
    { id: "K2", start: 40, end: 44, frames: 120, type: "card", text: "two" },
  ];
  const measured = filmFaults(video, {
    report: { master: { black: [{ start: 17, end: 18 }] } },
    match: { worst5: ["C"] },
    sound: { score: 5.4 },
  });
  assert.deepEqual(measured.unmeasured, []);
  assert.equal(measured.byCode["blank-frame"], 1);
  assert.equal(measured.byCode["off-topic-picture"], 1);
  assert.equal(measured.byCode["card-share"], 1, "2 of 11 shots are cards");
  assert.equal(measured.byCode["sound-under-6"], 1);
  assert.equal(measured.ok, false);
  assert.match(measured.faults.find((f) => f.code === "blank-frame").detail, /17.0 to 18.0 s/);
});

test("B3: the memory survives storage, merges with a stored copy, and tells the next film what to avoid", () => {
  const a = rememberFilmFaults(emptyFaultMemory("hyatt"), { filmId: "f1", faults: [{ code: "still-over-6", detail: "x" }], at: "2026-12-01T00:00:00.000Z" });
  const b = rememberFilmFaults(emptyFaultMemory("hyatt"), { filmId: "f2", faults: [{ code: "card-share", detail: "y" }], at: "2026-12-02T00:00:00.000Z" });
  const merged = mergeFaultMemory(a, b);
  const stored = normalizeFaultMemory(JSON.parse(JSON.stringify(merged)), "hyatt");
  assert.deepEqual(stored.byCode, { "still-over-6": 1, "card-share": 1 });
  assert.equal(stored.films.length, 2);
  assert.deepEqual(faultAdvice(stored).sort(), ["keep cards under a tenth of the shots", "never hold a still past six seconds"]);
  // The picture memory carries the same block, so one file is read at the start of the next film.
  const memory = normalizeMemory(JSON.parse(JSON.stringify({ ...emptyMemory("hyatt"), filmFaults: stored })), "hyatt");
  assert.deepEqual(memory.filmFaults.byCode, stored.byCode);
  assert.deepEqual(mergeMemory(emptyMemory("hyatt"), memory).filmFaults.byCode, stored.byCode);
});

test("B3: an empty memory and a garbage memory are still safe", () => {
  assert.deepEqual(normalizeFaultMemory(null).films, []);
  assert.deepEqual(normalizeFaultMemory({ films: "no", byCode: [] }).byCode, {});
  assert.deepEqual(repeatFaults(emptyFaultMemory(), [{ code: "sound-under-6", detail: "x" }]), []);
});
