import assert from "node:assert/strict";
import test from "node:test";
import { ACT_LEVELS, actBedAssignments, actGainExpression, fillActBeds } from "../src/sound-score.mjs";
import { HELD, revealRisers, settleSound } from "../src/timeline.mjs";

const acts = [{ id: "calm", start: 0, end: 40 }, { id: "tension", start: 40, end: 100 }, { id: "impact", start: 100, end: 120 }, { id: "aftermath", start: 120, end: 200 }];
const covered = (/** @type {any[]} */ m) => actBedAssignments(acts, m).map((a) => a.coverageSeconds);

test("W2: one cue for the first act only leaves 3 acts bare; fillActBeds gives every act a bed", () => {
  const bare = [{ cue: "M01", start: 0, end: 40 }];
  assert.deepEqual(covered(bare), [40, 0, 0, 0]);
  const out = fillActBeds(bare, acts, ["M01", "M02", "M03"]);
  assert.deepEqual(covered(out), [40, 60, 20, 80]);
  const dominant = actBedAssignments(acts, out).map((a) => a.cue);
  assert.ok(dominant.every((c, i) => i === 0 || c !== dominant[i - 1]), "the bed changes with each act: " + dominant);
});

test("W2: a cue with no file is replaced by a loaded one; covered acts are left alone; one loaded cue still covers everything", () => {
  const out = fillActBeds([{ cue: "M09", start: 0, end: 200 }], acts, ["M01"]);
  assert.deepEqual(covered(out), [40, 60, 20, 80]);
  assert.ok(out.every((m) => m.cue === "M01"));
  const whole = [{ cue: "M01", start: 0, end: 40 }, { cue: "M02", start: 40, end: 100 }, { cue: "M01", start: 100, end: 120 }, { cue: "M03", start: 120, end: 200 }];
  assert.deepEqual(fillActBeds(whole, acts, ["M01", "M02", "M03"]), whole);
  assert.deepEqual(fillActBeds(whole, acts, []), []);
});

test("W2: the acts differ by at least 8 dB in bed level (the loudness range was 1.6 LU)", () => {
  const db = (/** @type {number} */ x) => 20 * Math.log10(x);
  assert.ok(db(ACT_LEVELS.impact) - db(ACT_LEVELS.aftermath) >= 12);
  assert.ok(db(ACT_LEVELS.tension) - db(ACT_LEVELS.calm) >= 3);
  assert.match(actGainExpression([{ id: "aftermath", start: 0, end: 10 }]), /-0.6/);
});

const w = (/** @type {string} */ text, /** @type {number} */ start) => ({ text, start, end: start + 0.4 });
const words = [w("The", 1), w("dam", 1.5), w("stood.", 2), w("It", 20), w("held", 20.5), w("for", 21), w("years.", 21.5), w("Then", 40), w("in", 40.5), w("1976", 41), w("it", 41.5), w("broke.", 42), w("Eleven", 60), w("people", 60.5), w("died.", 61)];
const video = [{ start: 0, end: 30, scene: "SC1" }, { start: 30, end: 62, scene: "SC2" }];

test("W2: a riser climbs into each reveal that carries a number, ends where the line starts, and never doubles", () => {
  const r = revealRisers([], words, video);
  assert.ok(r.length >= 1);
  for (const e of r) { assert.equal(e.token, "AUTO-RISER"); assert.ok(Math.abs(e.end - e.start - 1.6) < 0.01); }
  assert.ok(r.some((e) => Math.abs(e.end - 40) < 0.01), "into the 1976 line");
  assert.ok(r.every((e, i) => i === 0 || e.start - r[i - 1].start >= 28), "30 s apart");
  assert.equal(revealRisers(r, words, video).length, 0, "already there");
});

test("W2: held breaths are 0.6-1.2 s and at most one per 12 s", () => {
  const { breaths } = settleSound([], words, video);
  assert.ok(breaths.length >= 1);
  for (const b of breaths) { const l = b.end - b.start; assert.ok(l >= HELD.min - 1e-9 && l <= HELD.max + 1e-9, String(l)); }
  assert.ok(breaths.every((b, i) => i === 0 || b.start - breaths[i - 1].end >= HELD.every));
});

import { compensateActs } from "../src/sound-score.mjs";
test("W2: the act level never pushes the music up against the voice (level x duck stays the duck)", () => {
  const plan = [{ start: 5, end: 8, gain: 0.03 }, { start: 105, end: 108, gain: 0.03 }, { start: 130, end: 131, gain: 0 }];
  const out = compensateActs(plan, acts);
  assert.ok(Math.abs(out[0].gain * ACT_LEVELS.calm - 0.03) < 1e-9);
  assert.ok(Math.abs(out[1].gain * ACT_LEVELS.impact - 0.03) < 1e-9);
  assert.equal(out[2].gain, 0, "a curtain stays a curtain");
});

import { VOICE_RIDE, voiceRideExpression } from "../src/sound-score.mjs";
import { sidechainOptions, SIDECHAIN } from "../../render/mix.mjs";
test("W2 r2: the voice rides with the act by 4+ dB between the collapse and the aftermath; no acts, no ride", () => {
  assert.equal(voiceRideExpression([]), "1");
  assert.ok(20 * Math.log10(VOICE_RIDE.impact / VOICE_RIDE.aftermath) >= 4);
  assert.match(voiceRideExpression([{ id: "impact", start: 5, end: 9 }]), /0\.26/);
});
test("W2 r2: the sidechain is one set of numbers for film and proof, inside ffmpeg's limits", () => {
  for (const k of /** @type {const} */ (["bed", "fx"])) {
    const c = SIDECHAIN[k];
    assert.ok(c.ratio <= 20 && c.threshold >= 0.00098 && c.attack >= 0.01);
    assert.equal(sidechainOptions(k), `threshold=${c.threshold}:ratio=${c.ratio}:attack=${c.attack}:release=${c.release}:makeup=1`);
  }
});
