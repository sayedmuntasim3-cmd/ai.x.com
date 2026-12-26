// BIG-9 Part 1: the runner's 3D render path. For each motion-kit preset that has a 3D spec it writes the
// spec, builds and renders it in Blender (build_scene.py), encodes the frames to a clip, measures the seconds
// per frame, checks the clip (render/three-d/qc.mjs) and writes one manifest the film reads. A preset whose
// clip did not render or failed the check keeps its flat drawing: the film never shows a blank.
//
//   node render/three-d/render-3d.mjs --out docs/missions/proof/3d [--only well,cement] [--jobs 4]
//        [--seconds 8] [--fps 30] [--width 1920] [--height 1080] [--samples 16] [--budget 240]
//        [--blender <path to blender>] [--limit N] [--keep-frames] [--no-outlines]
//
// An optional phase key can be rendered via --only cement--placement. After
// inspecting the exact output, record its review with:
//   node render/three-d/render-3d.mjs --out <bank> --review-phase cement--placement --reviewed-sha256 <hash>
// No review field is written automatically by either renderer or QC.
// On a GitHub runner the Blender binary comes from render/three-d/install-blender.sh (see render-3d.yml).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LOOK_3D, MANIFEST, framesFor, requiresContinuousCyanAudit, requiresGateLiftAudit, gateLiftProofMatches, threeDSpecForKey, threeDSpecs } from "./spec.mjs";
import { clipHash, countFrames, qcClip, qcContinuousCyan, qcGateLift } from "./qc.mjs";

/** The builder script, beside this one. */
export const BUILDER = fileURLToPath(new URL("./build_scene.py", import.meta.url));
export const RIGID_LIFT_AUDITOR = fileURLToPath(new URL("./rigid-lift-audit.py", import.meta.url));
export const ANCHOR_AUDITOR = fileURLToPath(new URL("./anchor-audit.py", import.meta.url));
/** The launcher for Blender as a Python module (no Blender install on the machine). */
export const BPY_LAUNCHER = fileURLToPath(new URL("./bpy_launcher.py", import.meta.url));

/**
 * The command that runs the builder: the official Blender binary when one is named (the runner), otherwise
 * Blender as a Python module (`pip install bpy`), which is how a machine without a Blender install renders.
 * @param {{ blender?: string, python?: string, spec: string, out: string, seconds: number, fps: number, width: number, height: number, samples: number, outlines: boolean, limit?: number, startFrame?: number, endFrame?: number }} o
 * @returns {{ cmd: string, args: string[] }}
 */
export function blenderCommand(o) {
  const flags = ["--spec", o.spec, "--out", o.out, "--seconds", String(o.seconds), "--fps", String(o.fps),
    "--width", String(o.width), "--height", String(o.height), "--samples", String(o.samples)];
  if (o.outlines === false) flags.push("--no-outlines");
  if (o.limit) flags.push("--limit", String(o.limit));
  if (o.startFrame) flags.push("--start-frame", String(o.startFrame));
  if (o.endFrame) flags.push("--end-frame", String(o.endFrame));
  if (o.blender) return { cmd: o.blender, args: ["-b", "--factory-startup", "--python", BUILDER, "--", ...flags] };
  return { cmd: o.python ?? "python3", args: [BPY_LAUNCHER, BUILDER, "--", ...flags] };
}

/** Run the optional semantic anchor gate in the same Blender environment. */
export function anchorAuditCommand(/** @type {any} */ o) {
  const flags=["--spec",o.spec,"--targets",o.targets,"--seconds",String(o.seconds),"--fps",String(o.fps)];
  if(o.blender)return {cmd:o.blender,args:["-b","--factory-startup","--python-exit-code","1","--python",ANCHOR_AUDITOR,"--",...flags]};
  return {cmd:o.python??"python3",args:[BPY_LAUNCHER,ANCHOR_AUDITOR,...flags]};
}

/** Audit the same renderer's rigid lift matrix on every frame before encoding. */
export function rigidLiftAuditCommand(/** @type {any} */ o) {
  const flags=["--spec",o.spec,"--seconds",String(o.seconds),"--fps",String(o.fps)];
  if(o.blender)return {cmd:o.blender,args:["-b","--factory-startup","--python-exit-code","1","--python",RIGID_LIFT_AUDITOR,"--",...flags]};
  return {cmd:o.python??"python3",args:[BPY_LAUNCHER,RIGID_LIFT_AUDITOR,...flags]};
}

/** The report line the builder prints, or null when the build died before it. */
export function parseReport(stdout) {
  const lines = String(stdout).split(/\r?\n/).filter((l) => l.startsWith("RENDER3D_REPORT "));
  if (!lines.length) return null;
  try { return JSON.parse(lines[lines.length - 1].slice("RENDER3D_REPORT ".length)); } catch { return null; }
}

/** The ffmpeg arguments that turn a folder of PNG frames into the clip the film uses. */
export function encodeArgs(dir, out, fps) {
  return ["-v", "error", "-y", "-framerate", String(fps), "-i", join(dir, "%04d.png"), "-frames:v", String(Math.max(1, Math.round(Number(fps) * 600))),
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out];
}

/** The clips a run renders: every preset with a 3D spec, or only the ones named. */
export function clipList(only = []) {
  const specs = threeDSpecs();
  const names = only.length ? only : [...specs.entries()].filter(([,s])=>!s.phaseOnly).map(([k])=>k);
  return names.map((n) => threeDSpecForKey(n)).filter(s=>s&&!s.phaseOnly);
}

/** How many clips one runner can do in parallel (default: one per CPU, at most 4). */
export function jobsFor(/** @type {number | undefined} */ n) {
  const cpus = Number(process.env.NUMBER_OF_PROCESSORS ?? 0) || 2;
  return Math.max(1, Math.min(4, Math.floor(Number(n) || cpus)));
}

/** @param {string} bin @param {string[]} args */
const run = (bin, args) => execFileSync(bin, args, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).toString();

/**
 * Render one spec to a clip, measure it and check it. Returns the manifest entry.
 * @param {any} spec @param {{ out: string, work: string, fps: number, width: number, height: number, samples: number, outlines: boolean,
 *   blender?: string, python?: string, seconds?: number, limit?: number, ffmpeg?: string, keepFrames?: boolean }} o
 */
export function renderClip(spec, o) {
  const name = spec.bankKey ?? spec.preset;
  const seconds = Number(o.seconds ?? 8);
  const frames = framesFor(seconds, o.fps);
  const framesDir = join(o.work, `${name}-frames`);
  const specFile = join(o.work, `${name}.json`);
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });
  writeFileSync(specFile, JSON.stringify(spec, null, 2));
  const entry = { preset: name, ok: false, file: `${name}.mp4`, seconds, frames, expectedFrames: frames,
    ...(spec.fillPhase ? { basePreset:spec.preset, fillPhase:spec.fillPhase, phaseSpecSha256:spec.phaseSpecSha256, width:o.width, height:o.height, fps:o.fps,
      // The step-one reveal uses the builder's existing equal-window timing.
      phaseStartSeconds:spec.rigidMotion?.actionAt ?? (0.5 + Math.max(0.1, (seconds - 1.3) / spec.steps.length)) } : {}) };
  try {
    if(spec.rigidMotion){
      const audit=rigidLiftAuditCommand({...o,spec:specFile,seconds});
      const line=run(audit.cmd,audit.args).split(/\r?\n/).find(x=>x.startsWith("RIGID_LIFT_AUDIT "));
      const measured=line?JSON.parse(line.slice("RIGID_LIFT_AUDIT ".length)):null;
      if(!measured||measured.passed!==true||measured.frames!==frames)throw new Error("3D rigid lift audit failed");
      entry.rigidLiftAudit={...measured,specSha256:spec.phaseSpecSha256??createHash("sha256").update(JSON.stringify(spec)).digest("hex")};
    }
    if (spec.fillPhase && Object.keys(spec.anchorTargets??{}).length) {
      const targets=join(o.work,`${name}-anchors.json`);
      writeFileSync(targets,JSON.stringify(spec.anchorTargets,null,2));
      const audit=anchorAuditCommand({...o,spec:specFile,targets,seconds});
      const line=run(audit.cmd,audit.args).split(/\r?\n/).find(x=>x.startsWith("ANCHOR_AUDIT "));
      const result=line?JSON.parse(line.slice("ANCHOR_AUDIT ".length)):null;
      const checks=Object.keys(spec.anchorTargets).length*8;
      if(!result || result.checks!==checks || result.pass!==checks ||
          !(result.dynamicChecks>0) || result.dynamicPass!==result.dynamicChecks)throw new Error("3D leader anchor audit failed");
      entry.anchorAudit={passed:true,checks,dynamicPassed:true,dynamicChecks:result.dynamicChecks,phaseSpecSha256:spec.phaseSpecSha256};
    }
    const cmd = blenderCommand({ ...o, spec: specFile, out: framesDir, seconds });
    const t0 = Date.now();
    const out = run(cmd.cmd, cmd.args);
    const wall = (Date.now() - t0) / 1000;
    const report = parseReport(out);
    entry.renderSeconds = Number((report?.renderSeconds ?? wall).toFixed(2));
    entry.secondsPerFrame = Number((report?.secondsPerFrame ?? wall / frames).toFixed(3));
    entry.samples = report?.samples ?? o.samples;
    entry.outlines = report?.outlines ?? o.outlines;
    entry.cameraMove = report?.cameraMove ?? spec.camera.move;
    const written = countFrames(framesDir);
    entry.framesRendered = written;
    if (!written) throw new Error("Blender wrote no frames");
    if (written !== frames) throw new Error(`Blender wrote ${written} frames, the slot needs ${frames}`);
    const file = join(o.out, `${name}.mp4`);
    run(o.ffmpeg ?? "ffmpeg", encodeArgs(framesDir, file, o.fps));
    const qc = qcClip({ file, expectedFrames: frames, fps: o.fps, seconds, failureAt: spec.failure ? spec.failure.at : null, ffmpeg: o.ffmpeg });
    entry.qc = qc;
    entry.bytes = statSync(file).size;
    entry.hash = clipHash(file);
    if (spec.fillPhase || spec.rigidMotion) entry.sha256 = createHash("sha256").update(readFileSync(file)).digest("hex");
    if (entry.rigidLiftAudit) entry.rigidLiftAudit.assetSha256=entry.sha256;
    if(requiresContinuousCyanAudit(spec)){
      const flowAudit=qcContinuousCyan({file,expectedFrames:frames,fps:o.fps,phaseStartSeconds:entry.phaseStartSeconds,ffmpeg:o.ffmpeg});
      entry.flowAudit={...flowAudit,assetSha256:entry.sha256,phaseSpecSha256:spec.phaseSpecSha256};
      if(!flowAudit.passed)throw new Error(flowAudit.findings.join("; "));
    }
    if(requiresGateLiftAudit(spec)){
      const gateLiftAudit=qcGateLift({file,expectedFrames:frames,fps:o.fps,phaseStartSeconds:entry.phaseStartSeconds,ffmpeg:o.ffmpeg});
      entry.gateLiftAudit={...gateLiftAudit,assetSha256:entry.sha256,phaseSpecSha256:spec.phaseSpecSha256};
      if(!gateLiftAudit.passed)throw new Error(gateLiftAudit.findings.join("; "));
    }
    // reviewedSha256 is intentionally not generated here. Once the exact
    // decoded clip is reviewed, its manifest/file must use the hash-versioned
    // phase filename; a newer clip cannot hit a stale path-based film cache.
    entry.passed = qc.passed;
    if (qc.passed) entry.ok = entry.bytes > 2048;
    else entry.why = qc.findings.join("; ");
    if (!o.keepFrames) rmSync(framesDir, { recursive: true, force: true });
    return entry;
  } catch (error) {
    entry.why = String(error instanceof Error ? error.message : error).slice(0, 300);
    return entry;
  }
}

/** Run `fn` over `items` with at most `limit` at a time, keeping the order. */
export async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

/**
 * The render's own manifest: what the film reads. `clips[preset].ok` is the only permission the film needs.
 * @param {any[]} entries @param {{ fps: number, width: number, height: number, samples: number, secondsPerFrame?: number }} meta
 */
export function manifestOf(entries, meta) {
  const clips = {};
  for (const e of entries) {
    if (!e) continue;
    const { preset, ...rest } = e;
    clips[preset] = rest;
  }
  return {
    tool: "Zupona 3D render path (BIG-9)",
    generated: new Date().toISOString(),
    look: { ...LOOK_3D, ...meta },
    clips,
    rendered: entries.filter((e) => e?.ok).length,
    failed: entries.filter((e) => e && !e.ok).map((e) => ({ preset: e.preset, why: e.why })),
  };
}

/**
 * Join the manifests of several render groups into one: the collect job's only job. A clip that one group
 * failed stays failed; a preset is never "ok" just because another group did not render it.
 * @param {string[]} dirs @param {{ fps: number, width: number, height: number, samples: number }} [meta]
 */
export function mergeManifests(dirs, meta = { fps: LOOK_3D.fps, width: LOOK_3D.resolution[0], height: LOOK_3D.resolution[1], samples: LOOK_3D.samples }) {
  const clips = {};
  for (const dir of dirs) {
    const file = join(dir, MANIFEST);
    if (!existsSync(file)) continue;
    const m = JSON.parse(readFileSync(file, "utf8"));
    for (const [name, clip] of Object.entries(m.clips ?? {})) {
      if (!(name in clips) || (clip.ok && !clips[name].ok)) clips[name] = clip;
    }
  }
  const list = Object.entries(clips).map(([preset, c]) => ({ preset, ...c }));
  return manifestOf(list, meta);
}

/** Copy the group manifests' clips into one folder beside the merged manifest. */
export function collectClips(dirs, out) {
  mkdirSync(out, { recursive: true });
  for (const dir of dirs) {
    if (!existsSync(join(dir, MANIFEST))) continue;
    for (const f of readdirSync(dir)) if (f.endsWith(".mp4")) copyFileSync(join(dir, f), join(out, f));
  }
}

/** Record an explicit review of an exact locally rendered phase asset. The
 * caller supplies the SHA-256 after inspecting the decoded animation; this
 * function checks the bytes and technical gate, it does not review content. */
export function reviewPhaseAsset(
  /** @type {string} */ key, /** @type {string} */ dir, /** @type {string} */ reviewedSha256,
  /** @type {{ffmpeg?:string,ffprobe?:string}} */ o = {}) {
  const spec=threeDSpecForKey(key);
  if (!spec?.fillPhase || !/^[a-f0-9]{64}$/.test(reviewedSha256)) throw new Error("Review requires an existing phase key and exact reviewed SHA-256");
  const manifestFile=join(dir,MANIFEST), manifest=JSON.parse(readFileSync(manifestFile,"utf8")), e=manifest.clips?.[key];
  const versioned=`${key}-${reviewedSha256.slice(0,16)}.mp4`;
  if (!e || e.ok!==true || e.qc?.passed!==true || e.sha256!==reviewedSha256 ||
      e.basePreset!==spec.preset || e.fillPhase!==spec.fillPhase || e.phaseSpecSha256!==spec.phaseSpecSha256 ||
      ![`${key}.mp4`, versioned].includes(e.file) || !(e.width>=1280 && e.height>=720 && e.fps>=24) ||
      !(e.seconds>0 && Number.isFinite(e.phaseStartSeconds) && e.phaseStartSeconds>=0 && e.phaseStartSeconds<=e.seconds))
    throw new Error("Unverified phase metadata or unsuitable render");
  const anchorChecks=Object.keys(spec.anchorTargets).length*8;
  if(anchorChecks && (e.anchorAudit?.passed!==true || e.anchorAudit?.checks!==anchorChecks ||
      e.anchorAudit?.dynamicPassed!==true || !(e.anchorAudit?.dynamicChecks>0) ||
      e.anchorAudit?.phaseSpecSha256!==spec.phaseSpecSha256))throw new Error("Missing or mismatched 3D leader anchor audit");
  const input=join(dir,e.file);
  if(createHash("sha256").update(readFileSync(input)).digest("hex")!==reviewedSha256)throw new Error("Reviewed clip bytes do not match");
  const probe=JSON.parse(run(o.ffprobe??"ffprobe",["-v","error","-select_streams","v:0","-show_entries","stream=width,height,r_frame_rate","-of","json",input])).streams?.[0];
  const [num,den]=String(probe?.r_frame_rate??"").split("/").map(Number);
  if(probe?.width!==e.width||probe?.height!==e.height||!Number.isFinite(num/den)||Math.abs(num/den-e.fps)>.01)throw new Error("Actual clip dimensions or frame rate differ from the manifest");
  const qc=qcClip({file:input,expectedFrames:framesFor(e.seconds,e.fps),fps:e.fps,seconds:e.seconds,failureAt:null,ffmpeg:o.ffmpeg});
  if(!qc.passed)throw new Error(`Phase clip failed actual QC: ${qc.findings.join("; ")}`);
  let flowAudit;
  if(requiresContinuousCyanAudit(spec)){
    const expectedPhase=.5+Math.max(.1,(e.seconds-1.3)/spec.steps.length);
    if(Math.abs(e.phaseStartSeconds-expectedPhase)>.001)throw new Error("Incorrect continuous-flow phase timing");
    const measured=qcContinuousCyan({file:input,expectedFrames:framesFor(e.seconds,e.fps),fps:e.fps,phaseStartSeconds:e.phaseStartSeconds,ffmpeg:o.ffmpeg});
    if(!measured.passed)throw new Error(`Phase clip failed continuous-flow QC: ${measured.findings.join("; ")}`);
    flowAudit={...measured,assetSha256:reviewedSha256,phaseSpecSha256:spec.phaseSpecSha256};
  }
  let gateLiftAudit;
  if(spec.rigidMotion){
    if(!requiresGateLiftAudit(spec)||Math.abs(e.phaseStartSeconds-spec.rigidMotion.actionAt)>.001)throw new Error("Incorrect rigid lift phase");
    const measured=qcGateLift({file:input,expectedFrames:framesFor(e.seconds,e.fps),fps:e.fps,phaseStartSeconds:e.phaseStartSeconds,ffmpeg:o.ffmpeg});
    if(!measured.passed)throw new Error(`Phase clip failed gate lift QC: ${measured.findings.join("; ")}`);
    gateLiftAudit={...measured,assetSha256:reviewedSha256,phaseSpecSha256:spec.phaseSpecSha256};
    if(!gateLiftProofMatches({...e,reviewedSha256,gateLiftAudit},{specSha256:spec.phaseSpecSha256,slotSeconds:e.seconds,actionAt:spec.rigidMotion.actionAt}))
      throw new Error("Missing or mismatched rigid lift geometry proof");
  }
  if(e.file!==versioned)copyFileSync(input,join(dir,versioned));
  const reviewed={...e,file:versioned,qc,reviewedSha256,...(flowAudit?{flowAudit}:{}),...(gateLiftAudit?{gateLiftAudit}:{})};
  manifest.clips[key]=reviewed;
  writeFileSync(manifestFile+".review-tmp",JSON.stringify(manifest,null,2));
  renameSync(manifestFile+".review-tmp",manifestFile);
  return reviewed;
}

async function main() {
  const arg = (/** @type {string} */ k, /** @type {any} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  if (process.argv.includes("--review-phase")) {
    const key=arg("--review-phase",""), hash=arg("--reviewed-sha256","");
    const reviewed=reviewPhaseAsset(key,resolve(arg("--out","clips-3d")),hash);
    console.log(`Reviewed phase: ${reviewed.file}`);
    return;
  }
  // The collect job: several render groups, one manifest the film reads.
  if (process.argv.includes("--merge")) {
    const dirs = String(arg("--merge", "")).split(",").map((s) => s.trim()).filter(Boolean);
    const out = resolve(arg("--out", "clips-3d"));
    collectClips(dirs, out);
    const manifest = mergeManifests(dirs);
    writeFileSync(join(out, MANIFEST), JSON.stringify(manifest, null, 2));
    console.log(`${manifest.rendered}/${Object.keys(manifest.clips).length} clips ok -> ${join(out, MANIFEST)}`);
    if (!manifest.rendered) process.exit(1);
    return;
  }
  const flag = (/** @type {string} */ k) => process.argv.includes(k);
  const out = resolve(arg("--out", "docs/missions/proof/3d"));
  const work = resolve(arg("--work", join(out, ".work")));
  const fps = Number(arg("--fps", String(LOOK_3D.fps)));
  const width = Number(arg("--width", String(LOOK_3D.resolution[0])));
  const height = Number(arg("--height", String(LOOK_3D.resolution[1])));
  const samples = Number(arg("--samples", String(LOOK_3D.samples)));
  const seconds = Number(arg("--seconds", "8"));
  const budget = Number(arg("--budget", "240"));
  const outlines = !flag("--no-outlines");
  const keepFrames = flag("--keep-frames");
  const only = String(arg("--only", "")).split(",").map((s) => s.trim()).filter(Boolean);
  const limit = Number(arg("--limit", "0")) || undefined;
  const blender = arg("--blender", process.env.BLENDER_BIN || "");
  const ffmpeg = process.env.FFMPEG ?? "ffmpeg";
  mkdirSync(out, { recursive: true });
  mkdirSync(work, { recursive: true });

  const specs = clipList(only);
  if (!specs.length) { console.error("render-3d: no preset with a 3D spec"); process.exit(1); }

  // Measure the machine once on a short probe, then give every clip the longest slot the budget allows.
  const probe = renderClip(specs[0], { out: join(work, "probe"), work: join(work, "probe"), fps, width, height, samples, outlines, blender, python: arg("--python", undefined), limit: limit ?? 3, seconds: 1, ffmpeg, keepFrames: false });
  mkdirSync(join(work, "probe"), { recursive: true });
  const spf = probe.secondsPerFrame ?? 0;
  const slot = spf > 0 ? Math.min(seconds, Math.max(3, Math.floor(budget / spf / fps))) : seconds;
  console.log(`machine: ${spf || "?"} s/frame at ${width}x${height}/${samples} samples -> ${slot} s slots (budget ${budget} s each)`);

  const entries = await pool(specs, jobsFor(Number(arg("--jobs", "0")) || undefined), (spec, i) => {
    const entry = renderClip(spec, { out, work, fps, width, height, samples, outlines, blender, python: arg("--python", undefined), seconds: slot, limit, ffmpeg, keepFrames });
    console.log(`${i + 1}/${specs.length} ${spec.preset}: ${entry.ok ? "ok" : "FAILED"} ${entry.secondsPerFrame ?? "?"} s/frame${entry.why ? ` (${entry.why})` : ""}`);
    return entry;
  });
  const manifest = manifestOf(entries, { fps, width, height, samples, secondsPerFrame: spf, seconds: slot });
  writeFileSync(join(out, MANIFEST), JSON.stringify(manifest, null, 2));
  console.log(`${manifest.rendered}/${entries.length} clips ok -> ${join(out, MANIFEST)}`);
  if (!manifest.rendered) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
