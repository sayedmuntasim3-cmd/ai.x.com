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
import { FREEZE_TOLERANCE, MIN_RED_SHARE, meanDiff, redShare, threeDVerdict } from "./qc.mjs";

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
    manifest({ well: { ok: true, file: "well.mp4", seconds: 6, qc: { passed: true } } });
    assert.equal(threeDClipFor("well", { dir })?.file, join(dir, "well.mp4"));
    manifest({ well: { ok: true, file: "missing.mp4", seconds: 6, qc: { passed: true } } });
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

test("a full-failure 3D bank clip cannot override a partial-phase mechanism",async()=>{
  const {threeDClipForShot,MANIFEST}=await import("./spec.mjs");
  const dir=mkdtempSync(join(tmpdir(),"zupona-phase-3d-"));
  try {
    const clips={};for(const preset of ["well","cement"]) {
      writeFileSync(join(dir,preset+".mp4"),Buffer.alloc(4096));
      clips[preset]={ok:true,file:preset+".mp4",seconds:6,qc:{passed:true}};
    }
    writeFileSync(join(dir,MANIFEST),JSON.stringify({clips}));
    for (const [preset,fillPhase] of [["well","inflow"],["cement","placement"]]) {
      const v={type:"card",graphic:{template:"mechanism",preset}};
      assert.ok(threeDClipForShot(v,{dir}),"full-sequence clip remains usable");
      assert.equal(threeDClipForShot({...v,graphic:{...v.graphic,data:{fillPhase}}},{dir}),null);
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("a schematic cutaway is a validated partial arc of the existing pipe primitive", () => {
  const pipe={id:"cement-ring",shape:"pipe",from:[0,0,-2],to:[0,0,2],radius:1,wall:.4,arcDegrees:220,arcStart:-20};
  const p=norm3d("cement",{parts:[pipe]}).parts[0];
  assert.equal(p.arcDegrees,220);
  assert.equal(p.arcStart,-20);
  for(const bad of [
    {...pipe,arcDegrees:360},{...pipe,arcDegrees:0},{...pipe,wall:1},{...pipe,wall:0},
    {...pipe,radius:undefined},{...pipe,arcStart:720},{...pipe,shape:"rod"}
  ]) assert.throws(()=>norm3d("cement",{parts:[bad]}),/arc|outside|cutaway/);
  const full=norm3d("cement",{parts:[{...pipe,arcDegrees:undefined,arcStart:undefined,radialSegments:72,smoothSides:true}]}).parts[0];
  assert.equal(full.arcDegrees,undefined);
  assert.equal(full.radialSegments,72);
  assert.equal(full.smoothSides,true);
  const reveal=norm3d("cement",{steps:["casing","cement"],parts:[{...pipe,step:1,reveal:"axial"}]}).parts[0];
  assert.equal(reveal.reveal,"axial");
  assert.throws(()=>norm3d("cement",{parts:[{...pipe,reveal:"axial"}]}),/axial reveal/);
  assert.throws(()=>norm3d("cement",{steps:["casing","cement"],parts:[{...pipe,step:1,reveal:"unknown"}]}),/axial reveal/);
  assert.throws(()=>norm3d("cement",{parts:[{...pipe,radialSegments:200}]}),/outside/);
  assert.throws(()=>norm3d("cement",{parts:[{id:"rod",shape:"rod",from:[0,0,0],to:[0,0,1],radialSegments:48}]}),/radial detail/);
});

test("opt-in 3D placement keeps the original preset list and requires exact reviewed clip and spoken cue", async () => {
  const {threeDSpecForKey,threeDClipForShot,MANIFEST}=await import("./spec.mjs");
  const {clipList}=await import("./render-3d.mjs");
  const {createHash}=await import("node:crypto");
  const s=threeDSpecForKey("cement--placement");
  assert.equal(s.preset,"cement");
  assert.equal(s.bankKey,"cement--placement");
  assert.equal(s.fillPhase,"placement");
  assert.equal(s.failure,null);
  assert.deepEqual(s.flows,[]);
  assert.equal(s.parts.find(x=>x.id==="cement-annulus").reveal,"axial");
  const inflow=threeDSpecForKey("well--inflow");
  assert.equal(inflow.bankKey,"well--inflow");
  assert.equal(inflow.failure,null);
  assert.equal(inflow.flows[0].continuous,true);
  assert.equal(Object.keys(inflow.anchorTargets).length,2);
  assert.equal(threeDSpecForKey("cement--unknown"),null);
  assert.equal(clipList().length,[...threeDSpecs().values()].filter(s=>!s.phaseOnly).length,"default CI renders only ordinary presets");
  assert.deepEqual(clipList(["cement--placement"]).map(x=>x.bankKey),["cement--placement"]);
  const dir=mkdtempSync(join(tmpdir(),"zupona-phase-asset-"));
  try {
    const bytes=Buffer.alloc(4096,7);
    const reviewedSha256=createHash("sha256").update(bytes).digest("hex");
    const file=`cement--placement-${reviewedSha256.slice(0,16)}.mp4`;
    writeFileSync(join(dir,file),bytes);
    const entry={ok:true,qc:{passed:true},basePreset:"cement",fillPhase:"placement",file,width:1280,height:720,fps:24,seconds:7,phaseStartSeconds:3.35,sha256:reviewedSha256,phaseSpecSha256:s.phaseSpecSha256,anchorAudit:{passed:true,checks:24,dynamicPassed:true,dynamicChecks:410,phaseSpecSha256:s.phaseSpecSha256}};
    const shot={type:"card",start:305.833,end:312.833,graphic:{template:"mechanism",preset:"cement",data:{fillPhase:"placement",actionAt:3.65}}};
    const put=(e)=>writeFileSync(join(dir,MANIFEST),JSON.stringify({clips:{"cement--placement":e}}));
    put(entry);
    assert.equal(threeDClipForShot(shot,{dir}),null,"unreviewed clip cannot enter film");
    put({...entry,reviewedSha256});
    assert.ok(threeDClipForShot(shot,{dir}),"correct phase, reviewed bytes, duration and grounded cue");
    for(const bad of [
      {...entry,reviewedSha256,width:640},
      {...entry,reviewedSha256,fps:12},
      {...entry,reviewedSha256,fillPhase:"inflow"},
      {...entry,reviewedSha256,phaseSpecSha256:"0".repeat(64)},
      {...entry,reviewedSha256,anchorAudit:undefined},
      {...entry,reviewedSha256,anchorAudit:{...entry.anchorAudit,checks:23}},
      {...entry,reviewedSha256,anchorAudit:{...entry.anchorAudit,dynamicPassed:false}},
      {...entry,reviewedSha256,file:"cement.mp4"},
      {...entry,reviewedSha256,file:"cement--placement.mp4"},
      {...entry,reviewedSha256,seconds:4},
      {...entry,reviewedSha256,phaseStartSeconds:1},
      {...entry,reviewedSha256:"0".repeat(64)}
    ]) {put(bad);assert.equal(threeDClipForShot(shot,{dir}),null);}
    put({...entry,reviewedSha256});
    assert.equal(threeDClipForShot({...shot,graphic:{...shot.graphic,data:{fillPhase:"placement"}}},{dir}),null,"no exact ASR cue");
    assert.equal(threeDClipForShot({...shot,end:310},{dir}),null,"slot duration mismatch");
    writeFileSync(join(dir,file),Buffer.alloc(4096,8));
    assert.equal(threeDClipForShot(shot,{dir}),null,"review cannot follow changed bytes");
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("reviewing a phase checks actual video and versions the explicitly reviewed bytes", async (t) => {
  const {spawnSync}=await import("node:child_process");
  if(spawnSync("ffmpeg",["-version"]).status!==0 || spawnSync("ffprobe",["-version"]).status!==0){t.skip("video decoders missing");return;}
  const {reviewPhaseAsset}=await import("./render-3d.mjs"), {threeDSpecForKey}=await import("./spec.mjs");
  const {createHash}=await import("node:crypto"), {readFileSync,existsSync}=await import("node:fs");
  const dir=mkdtempSync(join(tmpdir(),"zupona-phase-review-")), key="cement--placement";
  try {
    const file=key+".mp4";
    assert.equal(spawnSync("ffmpeg",["-v","error","-f","lavfi","-i","testsrc2=s=1280x720:r=24:d=2","-c:v","libx264","-preset","ultrafast",join(dir,file)]).status,0);
    const sha256=createHash("sha256").update(readFileSync(join(dir,file))).digest("hex");
    const phaseSpecSha256=threeDSpecForKey(key).phaseSpecSha256;
    const entry={ok:true,qc:{passed:true},basePreset:"cement",fillPhase:"placement",phaseSpecSha256,file,width:1280,height:720,fps:24,seconds:2,phaseStartSeconds:.85,sha256,anchorAudit:{passed:true,checks:24,dynamicPassed:true,dynamicChecks:410,phaseSpecSha256}};
    const save=(e)=>writeFileSync(join(dir,"manifest.json"),JSON.stringify({clips:{[key]:e}}));
    save(entry);
    assert.throws(()=>reviewPhaseAsset(key,dir,"0".repeat(64)),/metadata|bytes/);
    save({...entry,anchorAudit:undefined});
    assert.throws(()=>reviewPhaseAsset(key,dir,sha256),/anchor audit/);
    save({...entry,width:1920});
    assert.throws(()=>reviewPhaseAsset(key,dir,sha256),/dimensions/);
    save(entry);
    const out=reviewPhaseAsset(key,dir,sha256);
    assert.equal(out.reviewedSha256,sha256);
    assert.equal(out.file,`${key}-${sha256.slice(0,16)}.mp4`);
    assert.ok(existsSync(join(dir,out.file)) && existsSync(join(dir,file)));
    assert.equal(out.qc.frames,48);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("the anchor check uses the same Blender binary or bpy launcher",async()=>{
  const {anchorAuditCommand}=await import("./render-3d.mjs");
  const opts={spec:"a.json",targets:"anchors.json",seconds:7,fps:24};
  const b=anchorAuditCommand({...opts,blender:"blender"});
  assert.equal(b.cmd,"blender");assert.ok(b.args.includes("--python-exit-code"));
  assert.ok(b.args.some(x=>x.endsWith("anchor-audit.py")));
  const p=anchorAuditCommand({...opts,python:"python3"});
  assert.equal(p.cmd,"python3");assert.ok(p.args[0].endsWith("bpy_launcher.py"));
});


test("a later annotation may wait for its target material; frame range preserves the full timing",()=>{
  const rod={id:"leader",shape:"rod",from:[0,0,0],to:[1,0,0],step:1,delaySeconds:.375};
  const s=norm3d("cement",{steps:["casing","cement"],parts:[rod],labels:[{text:"Cement",at:[1,0,0],step:1,delaySeconds:.375}]});
  assert.equal(s.parts[0].delaySeconds,.375);assert.equal(s.labels[0].delaySeconds,.375);
  assert.throws(()=>norm3d("cement",{parts:[{...rod,step:0}]}),/delay/);
  assert.throws(()=>norm3d("cement",{parts:[{...rod,delaySeconds:undefined}],labels:[{text:"Cement",step:0,delaySeconds:.375}]}),/label delay/);
  const cmd=blenderCommand({blender:"blender",spec:"s.json",out:"frames",seconds:7,fps:24,width:1280,height:720,samples:24,outlines:false,startFrame:76,endFrame:168});
  for(const [k,v] of [["--seconds","7"],["--start-frame","76"],["--end-frame","168"]]) assert.equal(cmd.args[cmd.args.indexOf(k)+1],v);
});

test("continuous flow is an explicit optional behavior, without changing old specs", () => {
  const flow={id:"fluid",from:[0,0,0],to:[0,0,2],material:"cyan",step:1};
  const raw={steps:["well","inflow"],parts:[{id:"casing",shape:"pipe",from:[0,0,0],to:[0,0,2],radius:0.6,wall:0.1}],flows:[flow]};
  assert.equal(norm3d("well",raw).flows[0].continuous,undefined);
  assert.equal(norm3d("well",{...raw,flows:[{...flow,continuous:false}]}).flows[0].continuous,undefined);
  assert.equal(norm3d("well",{...raw,flows:[{...flow,continuous:true}]}).flows[0].continuous,true);
  assert.throws(()=>norm3d("well",{...raw,flows:[{...flow,continuous:"true"}]}),/continuous must be boolean/);
});

test("decoded continuous cyan gate rejects premature, delayed, and vanishing flow", async () => {
  const {continuousCyanVerdict,cyanFlowCount}=await import("./qc.mjs");
  const fps=24,phaseStartSeconds=1.6,expectedFrames=84;
  const counts=Array.from({length:84},(_,i)=>i>=42?90:2);
  const check=(a)=>continuousCyanVerdict({counts:a,fps,phaseStartSeconds,expectedFrames});
  assert.equal(check(counts).passed,true);
  assert.equal(cyanFlowCount(Uint8Array.from([86,231,245,140,205,225,0,0,0])),1);
  assert.equal(check(counts.map((c,i)=>i===8?90:c)).passed,false);
  assert.equal(check(counts.map((c,i)=>i<54?2:c)).passed,false);
  assert.equal(check(counts.map((c,i)=>i>79?2:c)).passed,false);
  assert.equal(check(counts.slice(0,-1)).passed,false);
});

test("reviewed well inflow route requires same-asset decoded continuous-flow audit", async () => {
  const {threeDSpecForKey,threeDClipForShot,MANIFEST}=await import("./spec.mjs");
  const {createHash}=await import("node:crypto");
  const x=threeDSpecForKey("well--inflow"),dir=mkdtempSync(join(tmpdir(),"zupona-well-flow-"));
  try {
    const bytes=Buffer.alloc(4096,7),sha=createHash("sha256").update(bytes).digest("hex");
    const file=`well--inflow-${sha.slice(0,16)}.mp4`;
    writeFileSync(join(dir,file),bytes);
    const entry={ok:true,qc:{passed:true},basePreset:"well",fillPhase:"inflow",file,width:1280,height:720,fps:24,seconds:3.5,
      phaseStartSeconds:1.6,sha256:sha,reviewedSha256:sha,phaseSpecSha256:x.phaseSpecSha256,
      anchorAudit:{passed:true,checks:16,dynamicPassed:true,dynamicChecks:168,phaseSpecSha256:x.phaseSpecSha256}};
    const flowAudit={version:1,passed:true,frames:84,fps:24,phaseStartSeconds:1.6,assetSha256:sha,phaseSpecSha256:x.phaseSpecSha256};
    const shot={type:"card",start:722.59,end:726.09,graphic:{template:"mechanism",preset:"well",data:{fillPhase:"inflow",actionAt:1.94}}};
    const put=(e)=>writeFileSync(join(dir,MANIFEST),JSON.stringify({clips:{"well--inflow":e}}));
    put(entry);assert.equal(threeDClipForShot(shot,{dir}),null);
    put({...entry,flowAudit});assert.ok(threeDClipForShot(shot,{dir}));
    for(const bad of [{...flowAudit,assetSha256:"0".repeat(64)},{...flowAudit,phaseSpecSha256:"0".repeat(64)},{...flowAudit,passed:false},{...flowAudit,frames:83},{...flowAudit,phaseStartSeconds:1.3}]){
      put({...entry,flowAudit:bad});assert.equal(threeDClipForShot(shot,{dir}),null);
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("optional rigid lift accepts only one grounded, collinear, non-collapsing anchored pair", async()=>{
  const {normRigidLift}=await import("./spec.mjs");
  const parts=[{id:"part",shape:"box",center:[0,0,1],size:[1,1,2],step:0},
    {id:"cable",shape:"rod",from:[0,0,4],to:[0,0,2],step:0}];
  const m={kind:"anchored-lift",part:"part",rod:"cable",actionAt:2.26,duration:1.15,delta:[0,0,1.22]};
  assert.deepEqual(normRigidLift(m,parts),m);
  const spec=norm3d("well",{parts,rigidMotion:m,surfaceStyle:"schematic-grain",labels:[{text:"Lift",at:[0,0,4],size:.30}]});
  assert.deepEqual(spec.rigidMotion,m);assert.equal(spec.surfaceStyle,"schematic-grain");assert.equal(spec.labels[0].size,.30);
  assert.equal(norm3d("well",{parts}).rigidMotion,undefined);
  for(const bad of [{...m,kind:"scale"},{...m,part:"cable"},{...m,rod:"missing"},
    {...m,actionAt:null},{...m,actionAt:"2.26"},{...m,duration:NaN},{...m,delta:[.1,0,1]},
    {...m,delta:[0,0,2]},{...m,delta:[0,0,-1]},{...m,delta:[0,0,Infinity]}])
    assert.throws(()=>normRigidLift(bad,parts),/3d rigid motion/);
  assert.throws(()=>normRigidLift(m,[parts[0],{...parts[1],to:[0,0,1.8]}]),/touch/);
  assert.throws(()=>normRigidLift(m,[parts[0],{...parts[1],from:[1,0,4]}]),/touch/);
  assert.throws(()=>norm3d("well",{parts,rigidMotion:m,failure:{kind:"rigid-break",part:"part"}}),/cannot mix/);
  assert.throws(()=>norm3d("well",{parts,surfaceStyle:"schematic-grain"}),/surface style/);
});
test("the rigid lift audit uses exact Blender environment and full clip clock", async()=>{
  const {rigidLiftAuditCommand}=await import("./render-3d.mjs");
  const o={spec:"spec.json",seconds:4.25,fps:24};
  const a=rigidLiftAuditCommand({...o,blender:"blender"});
  assert.equal(a.cmd,"blender");assert.ok(a.args.some(x=>x.endsWith("rigid-lift-audit.py")));
  assert.deepEqual(a.args.slice(-6),["--spec","spec.json","--seconds","4.25","--fps","24"]);
  const b=rigidLiftAuditCommand({...o,python:"python"});
  assert.equal(b.cmd,"python");assert.ok(b.args.some(x=>x.endsWith("rigid-lift-audit.py")));
  assert.deepEqual(b.args.slice(-6),a.args.slice(-6));
});

test("gate lift decoded QC measures relative vertical motion, rejecting premature, absent or lost movement", async()=>{
  const {gateLiftMeasure,gateLiftVerdict}=await import("./qc.mjs");
  const frame=Buffer.alloc(640*360*3);
  const rgb=(x,y,r,g,b)=>{const i=(y*640+x)*3;frame[i]=r;frame[i+1]=g;frame[i+2]=b;};
  for(let y=170;y<240;y++)for(let x=310;x<330;x++)rgb(x,y,75,155,185);
  for(let x=250;x<280;x++)rgb(x,172,120,255,255);
  assert.deepEqual(gateLiftMeasure(frame),{relativeRise:2,support:30,panelHeight:70});
  assert.equal(gateLiftMeasure(Buffer.alloc(frame.length)),null);
  const rows=Array.from({length:102},(_,i)=>({relativeRise:i<62?2:2+Math.min(68,(i-61)*3),support:30,panelHeight:70}));
  const o={rows,fps:24,phaseStartSeconds:2.26,expectedFrames:102};
  assert.equal(gateLiftVerdict(o).passed,true);
  for(const bad of [rows.map((x,i)=>i===40?{...x,relativeRise:20}:x),rows.map(x=>({...x,relativeRise:2})),rows.map((x,i)=>i>95?{...x,relativeRise:2}:x),rows.map((x,i)=>i===30?null:x),rows.slice(1)])assert.equal(gateLiftVerdict({...o,rows:bad}).passed,false);
});

test("a rigid lift review binds source cue, all-frame geometry and decoded pixels to exactly reviewed bytes",async()=>{
  const {gateLiftProofMatches,requiresGateLiftAudit}=await import("./spec.mjs");
  const sha="a".repeat(64),specSha="b".repeat(64);
  const p={specSha256:specSha,slotSeconds:4.23,actionAt:2.26};
  const base={seconds:4.25,fps:24,phaseStartSeconds:2.26,reviewedSha256:sha,
    rigidLiftAudit:{passed:true,frames:102,specSha256:specSha,assetSha256:sha,maxConnectionError:4e-7,maxAnchorError:9e-8,maxScaleError:0,maxAxisError:0,preCueMaxRise:0,maxBackwards:0,finalRiseError:1e-7},
    gateLiftAudit:{version:1,passed:true,frames:102,fps:24,phaseStartSeconds:2.26,phaseSpecSha256:specSha,assetSha256:sha,earlyMax:1,onsetSeconds:2.58,finalRise:68,minSupport:28}};
  assert.ok(gateLiftProofMatches(base,p));
  for(const bad of [{...base,rigidLiftAudit:undefined},{...base,rigidLiftAudit:{...base.rigidLiftAudit,assetSha256:"c"}},
    {...base,rigidLiftAudit:{...base.rigidLiftAudit,maxConnectionError:.02}},
    {...base,gateLiftAudit:{...base.gateLiftAudit,assetSha256:"c"}},
    {...base,gateLiftAudit:{...base.gateLiftAudit,earlyMax:15}},
    {...base,gateLiftAudit:{...base.gateLiftAudit,finalRise:1}}])assert.equal(gateLiftProofMatches(bad,p),false);
  assert.equal(gateLiftProofMatches(base,{...p,actionAt:1.2}),false);
  assert.equal(gateLiftProofMatches(base,{...p,specSha256:"c"}),false);
  assert.equal(requiresGateLiftAudit({preset:"well",fillPhase:"inflow",rigidMotion:{kind:"anchored-lift"},surfaceStyle:"schematic-grain"}),false);
  assert.equal(requiresGateLiftAudit({preset:"low-sill-gate",fillPhase:"lift",rigidMotion:{kind:"anchored-lift"},surfaceStyle:"schematic-grain"}),true);
});

test("pile foundation cuts away the default slab so the buried supports stay visible",()=>{
  const s=threeDSpecFor("pile-foundation");
  assert.equal(s.ground,false,"default z=0 slab would hide every underground pile");
  assert.equal(s.proportions,"schematic");
  const piles=s.parts.filter(p=>/^p[1-4]$/.test(p.id));
  assert.equal(piles.length,4,"illustrative cutaway only, not an actual count");
  assert.ok(s.parts.every(p=>p.step===0),"completed structure is present throughout; labels and load cues reveal, never a floating tower");
  for(const p of piles){
    assert.equal(p.from[2],-.6);
    assert.ok(p.to[2]<p.from[2]);
  }
  assert.equal(s.labels.find(l=>l.text==="Piles (illustrative)").size,.38);
  assert.ok(s.flows.every(f=>f.continuous),"symbolic load paths remain visible until the shot ends");
  assert.throws(()=>norm3d("pile-foundation",{parts:[{id:"x",shape:"box",center:[0,0,0],size:[1,1,1]}],labels:[{text:"Oversize",at:[0,0,1],size:1}]}),/label.size/);
});

test("concrete pump schematic shows a connected cutaway path instead of airborne material",()=>{
 const s=threeDSpecFor("concrete-pump"),pump=s.parts.find(p=>p.id==="pump");
 const parts=["supply","bend","riser"].map(id=>s.parts.find(p=>p.id===id));
 assert.equal(s.proportions,"schematic");
 assert.equal(s.ground,false);
 assert.ok(s.parts.every(p=>p.step===0),"the connected equipment exists throughout the conceptual explanation");
 assert.equal(parts[0].from[0],pump.center[0]+pump.size[0]/2);
 assert.deepEqual(parts[0].from.slice(1),pump.center.slice(1));
 assert.deepEqual(parts[0].to,parts[1].from);
 assert.deepEqual(parts[1].to,parts[2].from);
 assert.equal(parts[2].to[2],s.parts.find(p=>p.id==="tower").height);
 assert.ok(parts.every(p=>p.shape==="pipe"&&p.arcDegrees===180));
 for(let i=0;i<parts.length;i++){
   const f=s.flows[i],p=parts[i];
   assert.deepEqual(f.from,p.from);assert.deepEqual(f.to,p.to);
   assert.ok(f.continuous && f.step===2);
   // The deterministic visual jitter in build_flows is bounded by 2.4 particle radii on each axis.
   // Avoid drawing particles beyond the inner cutaway radius, even with worst-case jitter.
   assert.ok(f.radius*(1+Math.sqrt(3)*2.4)<=p.radius-p.wall);
 }
 assert.ok(s.labels.some(l=>l.text==="Intended height"),"do not imply the historical tower already reached it");
});

test("elastic tower sway is illustrative and separate from structural failure", async () => {
  const {clipList}=await import("./render-3d.mjs");
  const {threeDClipForShot}=await import("./spec.mjs");
  const s=threeDSpecFor("tower-wind-sway");
  assert.equal(s.elasticSway.part,"tower");
  assert.equal(s.phaseOnly,true,"no generic bank until a spoken-phase placement is verified");
  assert.deepEqual(clipList(["tower-wind-sway"]),[]);
  const dir=mkdtempSync(join(tmpdir(),"sway-proto-"));
  try {
    writeFileSync(join(dir,"tower-wind-sway.mp4"),Buffer.alloc(4096));
    writeFileSync(join(dir,"manifest.json"),JSON.stringify({clips:{"tower-wind-sway":{ok:true,file:"tower-wind-sway.mp4",seconds:6,qc:{passed:true}}}}));
    assert.equal(threeDClipForShot({type:"card",graphic:{template:"mechanism",preset:"tower-wind-sway",data:{}}},{dir}),null);
  } finally {rmSync(dir,{recursive:true,force:true});}
  assert.equal(s.proportions,"schematic");
  assert.equal(s.failure,null);
  assert.ok(s.labels.some(l=>l.text==="Sway exaggerated"));
  assert.ok(s.elasticSway.at<s.elasticSway.peak && s.elasticSway.peak<s.elasticSway.end);
  assert.throws(()=>norm3d("tower-wind-sway",{...s,proportions:"measured"}),/elastic sway/);
  assert.throws(()=>norm3d("tower-wind-sway",{...s,failure:{kind:"buckle",part:"tower"}}),/elastic sway/);
  assert.throws(()=>norm3d("tower-wind-sway",{...s,elasticSway:{...s.elasticSway,at:.7,peak:.6}}),/ordered/);
  assert.throws(()=>norm3d("tower-wind-sway",{...s,elasticSway:{...s.elasticSway,amplitude:1}}),/outside/);
  assert.throws(()=>norm3d("tower-wind-sway",{...s,elasticSway:{...s.elasticSway,part:"ground"}}),/elastic sway/);
});

test("tapered tower is one connected schematic plan rather than three isolated towers or wind claim", () => {
  const s=threeDSpecFor("tapered-tower");
  assert.equal(s.parts.length,1);
  assert.equal(s.parts[0].threeWing,true);
  assert.equal(s.parts[0].step,0);
  assert.ok(s.parts[0].crest<1);
  assert.equal(s.flows.length,0);
  assert.equal(s.failure,null);
  assert.equal(s.proportions,"schematic");
  assert.throws(()=>norm3d("tapered-tower",{...s,proportions:"measured"}),/three-wing plan/);
  assert.throws(()=>norm3d("tapered-tower",{...s,parts:[{...s.parts[0],shape:"box",size:[1,1,1]}]}),/three-wing plan/);
  assert.throws(()=>norm3d("tapered-tower",{...s,elasticSway:{part:"body",axis:"X",at:.3,peak:.6,end:.9,amplitude:.05}}),/elastic sway/);
});
