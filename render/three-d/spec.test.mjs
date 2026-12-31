import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DAM_SECTIONS, MECH_PRESETS } from "../graphics/motion-kit.mjs";
import {
  CAMERA_MOVES, FAILURES, MATERIALS, PALETTE, SHAPES, chunk, clipSecondsForBudget, fitsBudget, framesFor,
  norm3d, threeDClipFor, threeDSpecFor, threeDSpecs,
} from "./spec.mjs";
import { blenderCommand, encodeArgs, manifestOf, parseReport } from "./render-3d.mjs";
import { scanFrames, clipHash, FREEZE_TOLERANCE, MIN_RED_SHARE, meanDiff, redShare, threeDVerdict } from "./qc.mjs";

test("every motion-kit preset has a 3D reconstruction, except the flat dam cutaways, and no other preset exists", () => {
  const specs = threeDSpecs();
  // The eight dam cutaways are cross sections: they are drawn in 2D and never ask for a 3D clip.
  for (const id of DAM_SECTIONS) { assert.ok(id in MECH_PRESETS, id); assert.equal(threeDSpecFor(id), null, `${id}: keeps its 2D drawing`); }
  const ids = Object.keys(MECH_PRESETS).filter((id) => !DAM_SECTIONS.includes(id));
  assert.equal(ids.length, 34, "including pier scour and the shield TBM");
  for (const id of ids) assert.ok(specs.has(id), `${id}: has a 3D spec`);
  assert.equal(specs.size, ids.length, "all 3D specs correspond to motion-kit presets");
});

test("every 3D spec is buildable: shapes, materials, camera, failure part and timing", () => {
  for (const [id, s] of threeDSpecs()) {
    assert.ok(s.parts.length >= 1, `${id}: has parts`);
    for (const p of s.parts) {
      assert.ok(SHAPES.includes(p.shape), `${id}: ${p.shape} is one of the builder's primitives`);
      assert.ok(MATERIALS.includes(p.material), `${id}: ${p.material} is a kit material`);
    }
    assert.ok(CAMERA_MOVES.includes(s.camera.move), `${id}: camera move`);
    if (s.failure) {
      assert.ok(FAILURES.includes(s.failure.kind), `${id}: failure kind`);
      if (s.failure.part) assert.ok(s.parts.some((p) => p.id === s.failure.part), `${id}: the failure names a part it has`);
      assert.ok(s.failure.at > 0 && s.failure.at < 1, `${id}: the failure lands inside the clip`);
    }
    assert.equal(s.palette.orange, PALETTE.orange, `${id}: one palette for the whole platform`);
  }
});

test("norm3d refuses what the builder cannot draw", () => {
  const part = [{ id: "a", shape: "box", center: [0, 0, 0], size: [1, 1, 1] }];
  assert.throws(() => norm3d("not-a-preset", { parts: part }), /not a motion-kit preset/);
  assert.throws(() => norm3d("well", { parts: [{ id: "a", shape: "donut", center: [0, 0, 0] }] }), /shape/);
  assert.throws(() => norm3d("well", { parts: [{ id: "a", shape: "box", center: [0, 0], size: [1, 1, 1] }] }), /three numbers/);
  assert.throws(() => norm3d("well", { parts: [{ id: "a", shape: "box", size: [1, 1, 1] }] }), /needs center/);
  assert.throws(() => norm3d("well", { parts: [{ id: "a", shape: "box", center: [0, 0, 0], size: [1, 1, 1], material: "gold" }] }), /material/);
  assert.throws(() => norm3d("well", { parts: [...part, ...part] }), /share the id/);
  assert.throws(() => norm3d("well", { parts: part, failure: { kind: "boom", part: "a" } }), /failure kind/);
  assert.throws(() => norm3d("well", { parts: part, failure: { kind: "crack", part: "ghost" } }), /not in parts/);
});

test("norm3d keeps the kit's honest defaults: schematic, outlined, captions of four words", () => {
  const s = norm3d("well", { parts: [{ id: "a", shape: "box", center: [0, 0, 0], size: [1, 1, 1] }], steps: ["this is a very long caption line"] });
  assert.equal(s.proportions, "schematic", "a reconstruction says when it is not measured");
  assert.equal(s.ground, true);
  assert.equal(s.steps[0], "this is a very", "a caption never runs past four words");
  assert.equal(s.camera.move, "orbit");
  assert.deepEqual(s.palette.navy, PALETTE.navy);
});

test("the 3D spec of a preset can carry the film's own source line", () => {
  const s = threeDSpecFor("gusset-plate", { source: "NTSB, 2008" });
  assert.equal(s.source, "NTSB, 2008");
  assert.equal(s.proportions, "measured", "the gusset plate's half inch is from the report");
  assert.equal(threeDSpecFor("nonexistent"), null, "a preset without a 3D spec keeps its drawing");
});

test("the budget decides the clip length, never the other way round", () => {
  assert.equal(framesFor(8, 30), 240);
  assert.ok(fitsBudget({ frames: 240, secondsPerFrame: 0.5, budgetSeconds: 240 }));
  assert.ok(!fitsBudget({ frames: 240, secondsPerFrame: 2, budgetSeconds: 240 }));
  // 240 s of render at 1 s/frame and 30 fps is 8 s of clip.
  assert.equal(clipSecondsForBudget({ secondsPerFrame: 1, budgetSeconds: 240, fps: 30 }), 8);
  assert.equal(clipSecondsForBudget({ secondsPerFrame: 100, budgetSeconds: 240, fps: 30 }), 3, "never below three seconds");
  assert.equal(chunk([1, 2, 3, 4, 5], 2).length, 2);
  assert.deepEqual(chunk([1, 2, 3, 4], 4), [[1], [2], [3], [4]]);
});

test("the film uses a clip only when it rendered AND passed the check", () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-3d-test-"));
  try {
    assert.equal(threeDClipFor("well", { dir }), null, "no manifest, no clip");
    writeFileSync(join(dir, "well.mp4"), Buffer.alloc(4096));
    const manifest = (clips) => writeFileSync(join(dir, "manifest.json"), JSON.stringify({ clips }));
    manifest({ well: { ok: true, file: "well.mp4", seconds: 6, qc: { passed: false } } });
    assert.equal(threeDClipFor("well", { dir }), null, "a clip that failed the check is not used");
    const entry = { ok: true, file: "well.mp4", seconds: 6, bytes: 4096,
      hash: clipHash(join(dir, "well.mp4")), frames: 180, expectedFrames: 180,
      qc: { passed: true, frames: 180, expectedFrames: 180 } };
    manifest({ well: entry });
    assert.equal(threeDClipFor("well", { dir })?.file, join(dir, "well.mp4"));
    for (const mismatch of [{ seconds: 0 }, { frames: 90 }, { bytes: 4000 }, { hash: undefined },
      { qc: { ...entry.qc, black: 1 } }, { qc: { ...entry.qc, findings: ["frozen"] } },
      { qc: { ...entry.qc, passed: false } }, {file: "../well.mp4"}]) {
      manifest({ well: { ...entry, ...mismatch } });
      assert.equal(threeDClipFor("well", { dir }), null);
    }
    manifest({ well: entry });
    writeFileSync(join(dir, "well.mp4"), Buffer.alloc(4096, 42));
    assert.equal(threeDClipFor("well", { dir }), null, "a different clip of the same size fails");
    rmSync(join(dir, "well.mp4"));
    assert.equal(threeDClipFor("well", { dir }), null, "a manifest entry without its file is not used");
    mkdirSync(join(dir, "sub"), { recursive: true });
    assert.equal(threeDClipFor("well", { dir: "" }), null, "no folder, no clip");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the check finds a freeze, a wrong length and a failure that stays cold", () => {
  assert.ok(meanDiff(Buffer.from([0, 0, 0]), Buffer.from([3, 0, 0])) === 1);
  assert.ok(meanDiff(Buffer.from([0, 0, 0]), Buffer.from([0, 0, 0])) < FREEZE_TOLERANCE);
  const red = Buffer.alloc(300);
  for (let i = 0; i < 300; i += 3) { red[i] = 229; red[i + 1] = 83; red[i + 2] = 61; }
  assert.ok(redShare(red) > 0.9);
  assert.ok(redShare(Buffer.alloc(300)) < MIN_RED_SHARE);
  const moving = { frames: 180, expectedFrames: 180, diffs: Array(8).fill(6), redAfterFailure: 0.2, failureExpected: true, samples: 9 };
  assert.equal(threeDVerdict(moving).passed, true);
  assert.match(threeDVerdict({ ...moving, diffs: [0, 0, 0, 0, 0, 0, 0, 0] }).findings.join(" "), /freezes/);
  assert.match(threeDVerdict({ ...moving, frames: 100 }).findings.join(" "), /100 frames/);
  assert.match(threeDVerdict({ ...moving, redAfterFailure: 0 }).findings.join(" "), /never turns red/);
});

test("the runner's command, report and encode are the same on a Blender install and on the bpy module", () => {
  const base = { spec: "/w/s.json", out: "/w/frames", seconds: 6, fps: 30, width: 1920, height: 1080, samples: 6, outlines: true };
  const bin = blenderCommand({ ...base, blender: "/opt/blender/blender" });
  assert.equal(bin.cmd, "/opt/blender/blender");
  assert.deepEqual(bin.args.slice(0, 5), ["-b", "--factory-startup", "--python", bin.args[3], "--"]);
  assert.ok(bin.args.some((a) => a.endsWith("build_scene.py")));
  const mod = blenderCommand({ ...base, python: "/tmp/bpyenv/bin/python" });
  assert.equal(mod.cmd, "/tmp/bpyenv/bin/python");
  assert.ok(mod.args[0].endsWith("bpy_launcher.py"));
  assert.ok(mod.args.includes("--samples") && mod.args.includes("6"));
  assert.ok(!mod.args.includes("--no-outlines"));
  assert.ok(blenderCommand({ ...base, blender: "b", outlines: false }).args.includes("--no-outlines"));
  assert.deepEqual(parseReport("noise\nRENDER3D_REPORT {\"frames\": 180}\n"), { frames: 180 });
  assert.equal(parseReport("nothing"), null);
  const enc = encodeArgs("/w/frames", "/w/well.mp4", 30);
  assert.ok(enc.includes("libx264"));
  assert.equal(enc[enc.length - 1], "/w/well.mp4");
  const man = manifestOf([{ preset: "well", ok: true, qc: { passed: true } }, { preset: "cement", ok: false, why: "budget" }], { fps: 30 });
  assert.equal(man.rendered, 1);
  assert.equal(man.clips.well.ok, true);
  assert.deepEqual(man.failed, [{ preset: "cement", why: "budget" }]);
});

test("W9: the shipped clips are used by default; a failed or missing clip keeps the flat drawing", async () => {
  const { threeDClipFor, threeDClipForShot, DEFAULT_CLIPS_DIR } = await import("./spec.mjs");
  const old = process.env.ZUPONA_3D_CLIPS;
  delete process.env.ZUPONA_3D_CLIPS;
  try {
    assert.ok(threeDClipFor("hanger-rod-double"), "Hyatt's doubled-load hanger has a checked clip");
    assert.ok(threeDClipFor("box-beam-weld"));
    assert.ok(threeDClipFor("rod-nut-pull") && threeDClipFor("hanger-rod-single"), "the red failing part now passes the animation check");
    for (const topic of ["punching-shear", "gusset-plate", "uplift"]) assert.ok(threeDClipFor(topic), `${topic} has a checked clip`);
    assert.equal(threeDClipFor("eyebar-crack"), null, "a preset with no checked clip keeps the 2D drawing");
    assert.ok(threeDClipForShot({ type: "card", graphic: { template: "mechanism", preset: "hanger-rod-double" } }));
    assert.equal(threeDClipForShot({ type: "card", graphic: { template: "callout" } }), null);
    assert.ok(DEFAULT_CLIPS_DIR.endsWith("engine/data/clips-3d/"));
    process.env.ZUPONA_3D_CLIPS = "/nonexistent";
    assert.equal(threeDClipFor("hanger-rod-double", { dir: "/nonexistent" }), null);
  } finally { if (old === undefined) delete process.env.ZUPONA_3D_CLIPS; else process.env.ZUPONA_3D_CLIPS = old; }
});

test("W9: every topic pack's 3D preset is its own mechanism, and the voice-script topics' drawings carry their story", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const dir = new URL("../../engine/data/topic-packs/", import.meta.url);
  const packs = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "index.json").map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
  const specs = threeDSpecs();
  for (const p of packs) {
    // A pack the nightly build drafted from a niche seed (19 Dec: 1864 Washington Arsenal and nine more) has no mechanism yet:
    // no 3D clip is promised for it, so there is nothing to check until its mechanism is chosen.
    if (p.mechPreset == null && p.threeDPreset == null) continue;
    assert.equal(p.threeDPreset, p.mechPreset, `${p.slug}: the 3D clip is the film's own mechanism (Silver Bridge and I-35W said rebar-corrosion)`);
    assert.ok(specs.has(p.threeDPreset), `${p.slug}: ${p.threeDPreset} has a 3D spec CI can render`);
  }
  // The presets of the voice-script topics with no checked clip yet: each names its parts on screen, turns a part red when it fails,
  // and its failing part or host is large enough to pass the red check (rod-nut-pull failed at 0.1 wide).
  for (const id of ["eyebar-crack", "tank-fatigue", "overtopping", "piping-tunnel", "torsional-flutter", "spillway-headcut"]) {
    const s = specs.get(id);
    assert.ok(s.labels.length >= 3, `${id}: labels tell the story`);
    assert.ok(s.labels.every((l) => l.step <= s.steps.length - 1));
    assert.ok(s.failure && (s.failure.host || s.failure.kind !== "crack"), `${id}: a crack has a host that turns red with it`);
    const red = s.parts.find((p) => p.id === (s.failure.host || s.failure.part));
    assert.ok(red && ((red.size && Math.max(...red.size) >= 2) || (red.radius ?? 0) >= 1 || red.shape === "dam"), `${id}: the red part is big enough to read`);
  }
  // Tacoma's deck twists about its long axis (torsion); it does not bend.
  assert.deepEqual([specs.get("torsional-flutter").failure.kind, specs.get("torsional-flutter").failure.axis], ["twist", "X"]);
  assert.throws(() => norm3d("torsional-flutter", { parts: [{ id: "d", shape: "box", center: [0, 0, 0], size: [1, 1, 1] }], failure: { kind: "twist", part: "d", axis: "W" } }), /twist axis/);
  // Silver Bridge: two eyebars per link, a pin through the eyes, the crack on the side the camera sees.
  const eb = specs.get("eyebar-crack");
  assert.ok(eb.parts.filter((p) => p.shape === "box" && /^bar/.test(p.id)).length === 4 && eb.parts.some((p) => p.id === "pin"));
  const crack = eb.parts.find((p) => p.id === "crack");
  assert.ok(crack.from[1] < -0.55 - 0.08, "the crack sits on the face toward the camera (it used to sit on the back face)");
});

test("inspect frames between sample points and reject incomplete decodes", () => {
  const size = 64 * 36 * 3;
  const stream = Array.from({length: 90}, (_, i) => Buffer.alloc(size, 60 + i));
  assert.deepEqual(scanFrames(Buffer.concat(stream), 30).findings, []);
  stream[5].fill(0);
  assert.equal(scanFrames(Buffer.concat(stream), 30).black, 1);
  for (let i=25; i<52; i++) stream[i].fill(70);
  assert.ok(scanFrames(Buffer.concat(stream), 30).longest >= 25);
  for (const n of [0, 30, size+1]) assert.throws(() => scanFrames(Buffer.alloc(n),30));
  assert.equal(threeDVerdict({frames:0, expectedFrames:0, samples:3, diffs:[Infinity, Infinity],
    redAfterFailure:NaN, failureExpected:true}).passed, false);
});
