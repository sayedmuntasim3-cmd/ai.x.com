import assert from "node:assert/strict";
import test from "node:test";
import { DYNAMICS, biggestReveal, dropWindows, dynamicGainExpression, subtractWindows, swellAt, swellWindows, withDrops } from "./dynamics.mjs";
import { MIX, gainPlan, musicGainAt } from "./mix.mjs";
import { SYNTH, licenceRecord } from "./sfx-synth.mjs";

test("windows subtract: a swell never overlaps the voice", () => {
  assert.deepEqual(subtractWindows([{ start: 10, end: 14 }], [{ start: 11, end: 12 }]), [{ start: 10, end: 11 }, { start: 12, end: 14 }]);
  assert.deepEqual(subtractWindows([{ start: 10, end: 14 }], [{ start: 0, end: 20 }]), []);
  assert.deepEqual(subtractWindows([{ start: 10, end: 14 }], [{ start: 20, end: 30 }]), [{ start: 10, end: 14 }]);
});

test("swells open the film, each chapter card and the end: full in the silence, a small lift under the voice", () => {
  const video = [{ start: 0, end: 5 }, { start: 30, end: 38, chapterTitle: "Chapter 2" }, { start: 50, end: 60 }];
  const clear = swellWindows(video, []);
  assert.deepEqual(clear.map((w) => [w.start, w.end, w.amount]), [[0, 3.2, 2], [30, 33.2, 2], [56, 60, 2]]);
  const talking = swellWindows(video, [{ start: 31, end: 40 }, { start: 0, end: 4 }]);
  assert.ok(talking.some((w) => w.start === 30 && w.end === 31 && w.amount === DYNAMICS.swell));
  assert.ok(talking.some((w) => w.start === 31 && w.amount === DYNAMICS.swellUnderVoice), "under the voice the lift is small");
  assert.ok(DYNAMICS.swellUnderVoice < DYNAMICS.swell);
  assert.equal(swellAt(10, clear), 1);
  assert.ok(Math.abs(swellAt(1.5, clear) - DYNAMICS.swell) < 1e-9);
  assert.deepEqual(swellWindows([], []), []);
});

test("the biggest reveal is a flash's boom, else the largest counter; none when there is none", () => {
  const video = [{ start: 10, end: 14, counter: true, text: "11" }, { start: 50, end: 54, counter: true, text: "4,000,000" }];
  const sounds = [{ token: "AUTO-IMPACT", start: 10.05 }, { token: "AUTO-IMPACT", start: 50.05 }];
  assert.equal(biggestReveal(sounds, video).at, 50.05);
  assert.equal(biggestReveal([...sounds, { token: "AUTO-BOOM", start: 30 }], video).why, "flash reveal");
  assert.equal(biggestReveal([{ token: "AUTO-WHOOSH", start: 3 }], video), null);
  assert.equal(biggestReveal([{ token: "AUTO-BOOM", start: 3, kind: "bed" }], video), null);
});

test("the drop is 2 s of near-silence ending on the hit, and the music really is that quiet there", () => {
  const w = dropWindows({ at: 50 });
  assert.deepEqual(w, [{ start: 48, end: 50 }]);
  assert.deepEqual(dropWindows({ at: 0.3 }), [], "too close to the start to drop");
  const plan = withDrops(gainPlan({ voice: [] }), w);
  const quiet = musicGainAt(49, plan);
  assert.ok(quiet <= MIX.music * 0.05, `music left at the drop's middle: ${quiet}`);
  assert.equal(musicGainAt(40, plan), MIX.music, "full level outside it");
  assert.ok(musicGainAt(50.0 + MIX.release + 0.01, plan) > MIX.music * 0.95, "back after the hit");
});

test("the expression carries the swell and the drop", () => {
  const e = dynamicGainExpression(withDrops(gainPlan({ voice: [] }), [{ start: 48, end: 50 }]), [{ start: 30, end: 33.2, amount: 2 }]);
  assert.match(e, /^0\.3\*\(1-0\.97/);
  assert.match(e, /\*\(1\+1\*clip\(\(t-30\)\/0\.6,0,1\)/);
});

test("the new sounds are really synthesised (ffmpeg), audible, and their licence file is written", async (t) => {
  const { spawnSync } = await import("node:child_process");
  if (spawnSync("ffmpeg", ["-version"]).status !== 0) return t.skip("ffmpeg is not installed");
  const { mkdtempSync, existsSync, readFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { synthSounds } = await import("./sfx-synth.mjs");
  const dir = mkdtempSync(join(tmpdir(), "synth-"));
  const files = await synthSounds(dir);
  for (const token of ["AUTO-RUMBLE", "AUTO-CREAK", "AUTO-AMB-OCEAN", "AUTO-AMB-RIG", "AUTO-AMB-INDUSTRIAL"]) {
    assert.ok(existsSync(files[token]), token);
    const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", files[token], "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
    const max = Number(/max_volume: (-?[\d.]+) dB/.exec(r.stderr)?.[1]);
    assert.ok(max > -40 && max <= 0, `${token} is audible and not clipped: ${max} dB`);
  }
  assert.equal(JSON.parse(readFileSync(join(dir, "LICENCES.json"), "utf8")).length, Object.keys(SYNTH).length);
});

test("every synthesised sound carries its licence", () => {
  const rows = licenceRecord();
  assert.equal(rows.length, Object.keys(SYNTH).length);
  assert.ok(rows.every((r) => /CC0/.test(r.licence) && r.attribution === false));
  for (const t of ["AUTO-RUMBLE", "AUTO-CREAK", "AUTO-AMB-OCEAN", "AUTO-AMB-RIG", "AUTO-AMB-INDUSTRIAL"]) assert.ok(SYNTH[t], t);
});
