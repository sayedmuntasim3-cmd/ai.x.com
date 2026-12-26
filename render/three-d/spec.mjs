// BIG-9 Part 1: the 3D specification the Blender scene builder reads, in the SAME preset ids as the flat
// motion kit (render/graphics/motion-kit.mjs MECH_PRESETS). 3D is a new render PATH for those presets, never
// a second preset list: a 3D spec names one preset id, and a test holds it to the ids the kit already has.
//
// Everything here is pure (no Blender, no browser), so the schema, the budget and the "which clip does the
// film use" rule are tested without a renderer:
//   - norm3d() checks one spec and fills the house defaults (palette, camera, materials);
//   - threeDSpecFor() gives a preset its 3D spec, or null (the film keeps the 2D drawing);
//   - threeDClipFor() gives the film a rendered clip only when it exists AND passed the animation check;
//   - framesFor() / fitsBudget() / chunk() plan a parallel render like render-chunked.yml does.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MECH_PRESETS, cap4 } from "../graphics/motion-kit.mjs";

/** The kit's palette, as the 3D path uses it: navy ground, steel/paper parts, ONE orange accent, red failure. */
export const PALETTE = Object.freeze({
  navy: "#0B1B2E", steel: "#8FA6B8", concrete: "#9AA3A8", rock: "#6E747A", water: "#3FA9C8",
  oil: "#2A2320", cyan: "#4FD1E8", orange: "#F2A93B", red: "#E5533D", paper: "#F1EADB",
});

/** The materials a 3D spec may name (each is a colour plus how it catches light). */
export const MATERIALS = Object.freeze(["steel", "concrete", "rock", "water", "oil", "cyan", "orange", "red", "paper"]);

/** The parametric primitives the builder knows (Part 1's list: beams, rods, plates, nuts, decks, towers, dam body, tank wall, pipe, BOP stack is a stack of boxes). */
export const SHAPES = Object.freeze(["box", "beam", "rod", "pipe", "nut", "bolt", "plate", "deck", "tower", "dam", "sphere", "crack"]);

/** The camera moves the task asks for. `fly-in` is the map move; `cutaway` pushes through the shell of the failing part. */
export const CAMERA_MOVES = Object.freeze(["orbit", "push", "fly-in", "cutaway"]);

/** How the failure step may read: a part breaks off and falls, a crack runs, a member buckles, a deck twists about its long axis (torsion), or fluid flows. */
export const FAILURES = Object.freeze(["rigid-break", "crack", "buckle", "twist", "flow"]);

/** The axis a twist turns about (the part's own long axis). */
export const TWIST_AXES = Object.freeze(["X", "Y", "Z"]);

/** The house look of every 3D clip: thin outlines, low samples + denoise, a schematic's honest note. */
export const LOOK_3D = Object.freeze({ engine: "CYCLES", device: "CPU", samples: 16, denoise: true, outlines: true, resolution: [1920, 1080], fps: 30 });

const num = (/** @type {unknown} */ v) => (typeof v === "number" ? v : Number(v));
const isNum = (/** @type {unknown} */ v) => Number.isFinite(num(v));

/** @param {unknown} v @param {string} what @returns {number[]} */
function vec3(v, what) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(isNum)) throw new Error(`3d ${what}: needs three numbers [x, y, z]`);
  return (/** @type {number[]} */ (v)).map((n) => Number(num(n)));
}

/** @param {unknown} v @param {string} what @param {number} [lo] @param {number} [hi] */
function range(v, what, lo = -Infinity, hi = Infinity) {
  if (!isNum(v)) throw new Error(`3d ${what}: needs a number`);
  const n = num(v);
  if (n < lo || n > hi) throw new Error(`3d ${what}: ${n} is outside ${lo}..${hi}`);
  return n;
}

/** A shape's own required fields, checked here so Blender never meets a spec it cannot build. */
const SHAPE_FIELDS = Object.freeze({
  box: ["center", "size"],
  beam: ["from", "to"],
  rod: ["from", "to"],
  pipe: ["from", "to"],
  nut: ["center"],
  bolt: ["center"],
  plate: ["center", "size"],
  deck: ["center", "size"],
  tower: ["center", "height"],
  dam: ["center", "size"],
  sphere: ["center", "radius"],
  crack: ["from", "to"],
});

/**
 * A rigid box/plate translated towards a fixed rod's first end. The second
 * end must initially touch the moving face and remain collinear; use one
 * shared cue/curve instead of two independently animated objects.
 * Schematic scene coordinates only; not a real hoisting specification.
 * @param {any} m @param {any[]} parts
 */
export function normRigidLift(m, parts) {
  if (!m || m.kind !== "anchored-lift") throw new Error("3d rigid motion: unknown kind");
  const part = parts.find(p=>p.id===m.part), rod = parts.find(p=>p.id===m.rod);
  if (!part || !rod || !["box","plate"].includes(part.shape) || rod.shape!=="rod" || part.step!==0 || rod.step!==0)
    throw new Error("3d rigid motion: a visible box/plate and distinct rod are required");
  const strict = (/** @type {unknown} */ v) => typeof v==="number" && Number.isFinite(v);
  if (!strict(m.actionAt) || !strict(m.duration) || m.actionAt<0.65 || m.actionAt>8 || m.duration<0.4 || m.duration>4)
    throw new Error("3d rigid motion: finite in-range action cue and duration required");
  if (!Array.isArray(m.delta) || m.delta.length!==3 || !m.delta.every(strict) || m.delta[0]!==0 || m.delta[1]!==0 || m.delta[2]<=0)
    throw new Error("3d rigid motion: positive vertical translation only");
  const top = [part.center[0], part.center[1], part.center[2]+part.size[2]/2];
  const almost = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a-b)<1e-6;
  if (!rod.to.every((/** @type {number} */ v, /** @type {number} */ i)=>almost(v,top[i])) ||
      !almost(rod.from[0],rod.to[0]) || !almost(rod.from[1],rod.to[1]) ||
      rod.from[2]-rod.to[2]-m.delta[2]<0.05)
    throw new Error("3d rigid motion: rod must touch the moving face and keep a positive length");
  return {kind:"anchored-lift",part:part.id,rod:rod.id,actionAt:m.actionAt,duration:m.duration,delta:[...m.delta]};
}

/**
 * One 3D spec, checked and completed. Throws with the reason, so a bad spec is a test failure or a film
 * that keeps its 2D drawing, never a broken render.
 * @param {string} id the motion-kit preset id this spec reconstructs
 * @param {any} d the spec as written in engine/data/mech-3d.json
 * @returns {any}
 */
export function norm3d(id, d) {
  const name = String(d?.preset ?? id ?? "").trim();
  if (!name) throw new Error("3d: preset id is required");
  if (!(name in MECH_PRESETS)) throw new Error(`3d ${name}: not a motion-kit preset (never a second preset list)`);
  if (!Array.isArray(d.parts) || !d.parts.length) throw new Error(`3d ${name}: parts[] is required`);
  const steps = (Array.isArray(d.steps) && d.steps.length ? d.steps : [""]).slice(0, 6).map((/** @type {unknown} */ s) => cap4(String(s ?? "")));
  const n = steps.length;
  const step = (/** @type {unknown} */ s) => Math.min(n - 1, Math.max(0, Math.round(num(s) || 0)));
  const ids = new Set();
  const parts = d.parts.slice(0, 60).map((/** @type {any} */ p, /** @type {number} */ i) => {
    const shape = String(p?.shape ?? "");
    if (!SHAPES.includes(shape)) throw new Error(`3d ${name}: part ${i} shape "${shape}" is not one of ${SHAPES.join(", ")}`);
    const pid = String(p.id ?? `${shape}${i}`);
    if (ids.has(pid)) throw new Error(`3d ${name}: two parts share the id "${pid}"`);
    ids.add(pid);
    for (const f of SHAPE_FIELDS[/** @type {keyof typeof SHAPE_FIELDS} */ (shape)] ?? []) {
      if (p[f] === undefined) throw new Error(`3d ${name}: ${shape} "${pid}" needs ${f}`);
    }
    const out = { ...p, id: pid, shape, step: step(p.step), material: String(p.material ?? "steel") };
    if (!MATERIALS.includes(out.material)) throw new Error(`3d ${name}: part ${pid} material "${out.material}" is not one of ${MATERIALS.join(", ")}`);
    for (const k of ["center", "from", "to"]) if (p[k] !== undefined) out[k] = vec3(p[k], `${name}.${pid}.${k}`);
    if (p.size !== undefined) { const s = vec3(p.size, `${name}.${pid}.size`); if (!s.every((v) => v > 0)) throw new Error(`3d ${name}: part ${pid} size must be positive`); out.size = s; }
    if (p.radius !== undefined) out.radius = range(p.radius, `${name}.${pid}.radius`, 0.001);
    if (p.wall !== undefined) out.wall = range(p.wall, `${name}.${pid}.wall`, 0.001);
    if (p.radialSegments !== undefined || p.smoothSides !== undefined) {
      if (shape !== "pipe") throw new Error(`3d ${name}.${pid}: radial detail belongs to a pipe`);
      if (p.radialSegments !== undefined) out.radialSegments = Math.round(range(p.radialSegments, `${name}.${pid}.radialSegments`, 24, 128));
      if (p.smoothSides !== undefined) out.smoothSides = p.smoothSides === true;
    }
    if (p.arcDegrees !== undefined || p.arcStart !== undefined) {
      if (shape !== "pipe" || p.arcDegrees === undefined) throw new Error(`3d ${name}.${pid}: a partial arc belongs to a pipe`);
      out.arcDegrees = range(p.arcDegrees, `${name}.${pid}.arcDegrees`, 30, 330);
      out.arcStart = range(p.arcStart ?? 0, `${name}.${pid}.arcStart`, -360, 360);
      if (!(out.radius > 0 && out.wall > 0 && out.wall < out.radius)) throw new Error(`3d ${name}.${pid}: a cutaway pipe needs radius and wall, 0 < wall < radius`);
    }
    if (p.reveal !== undefined) {
      if (p.reveal !== "axial" || shape !== "pipe" || out.arcDegrees === undefined || out.step === 0) throw new Error(`3d ${name}.${pid}: an axial reveal needs a later cutaway pipe`);
      out.reveal = "axial";
    }
    if (p.delaySeconds !== undefined) {
      if (out.step===0 || p.reveal==="axial") throw new Error(`3d ${name}.${pid}: a delay belongs to a later ordinary part`);
      out.delaySeconds=range(p.delaySeconds,`${name}.${pid}.delaySeconds`,0,2);
    }
    if (p.height !== undefined) out.height = range(p.height, `${name}.${pid}.height`, 0.001);
    if (p.width !== undefined) out.width = range(p.width, `${name}.${pid}.width`, 0.001);
    if (p.depth !== undefined) out.depth = range(p.depth, `${name}.${pid}.depth`, 0.001);
    if (p.crest !== undefined) out.crest = range(p.crest, `${name}.${pid}.crest`, 0.1, 1);
    if (p.threeWing !== undefined) {
      if (p.threeWing !== true || shape !== "tower" || d.proportions === "measured" || !(out.width > 0 && out.depth > 0))
        throw new Error(`3d ${name}.${pid}: three-wing plan requires a schematic tower with width and depth`);
      out.threeWing = true;
    }
    if (p.jag !== undefined) out.jag = Math.round(range(p.jag, `${name}.${pid}.jag`, 2, 14));
    if (p.label !== undefined) out.label = cap4(String(p.label));
    return out;
  });
  const cam = {
    move: CAMERA_MOVES.includes(String(d.camera?.move)) ? String(d.camera.move) : "orbit",
    from: vec3(d.camera?.from ?? [7.5, -8, 5], `${name}.camera.from`),
    to: vec3(d.camera?.to ?? [3.2, -3.6, 2.4], `${name}.camera.to`),
    target: vec3(d.camera?.target ?? [0, 0, 2], `${name}.camera.target`),
    lens: range(d.camera?.lens ?? 35, `${name}.camera.lens`, 12, 120),
    orbitDeg: range(d.camera?.orbitDeg ?? 10, `${name}.camera.orbitDeg`, 0, 60),
  };
  /** @type {any} */
  let failure = null;
  if (d.failure) {
    const kind = String(d.failure.kind ?? "");
    if (!FAILURES.includes(kind)) throw new Error(`3d ${name}: failure kind "${kind}" is not one of ${FAILURES.join(", ")}`);
    const part = String(d.failure.part ?? "");
    if (part && !ids.has(part)) throw new Error(`3d ${name}: failure names the part "${part}", which is not in parts[]`);
    // The host is the structure the failure happens in (a gusset plate around its crack): it turns red with it,
    // so the failing part the narrator names is the part the eye sees fail.
    const host = String(d.failure.host ?? "");
    if (host && !ids.has(host)) throw new Error(`3d ${name}: failure host "${host}" is not in parts[]`);
    const axis = String(d.failure.axis ?? "X").toUpperCase();
    if (kind === "twist" && !TWIST_AXES.includes(axis)) throw new Error(`3d ${name}: twist axis "${axis}" is not one of ${TWIST_AXES.join(", ")}`);
    failure = { kind, part, host, at: range(d.failure.at ?? 0.7, `${name}.failure.at`, 0, 1), amount: range(d.failure.amount ?? 1, `${name}.failure.amount`, 0, 4), ...(kind === "twist" ? { axis } : {}) };
  }
  const rigidMotion = d.rigidMotion===undefined?undefined:normRigidLift(d.rigidMotion,parts);
  // A qualitative, anchored elastic deflection is not a structural failure or simulation.
  // Normalized time permits a schematic demonstration; no physical displacement is asserted.
  let elasticSway;
  if (d.elasticSway!==undefined) {
    const m=d.elasticSway, part=parts.find(p=>p.id===m?.part);
    if (!part || part.shape!=="tower" || part.threeWing || part.step!==0 || d.proportions==="measured" || ![ "X", "Y" ].includes(m.axis) || rigidMotion || failure)
      throw new Error("3d elastic sway: one visible schematic tower, no failure or lift");
    const at=range(m.at,"elastic sway start",0.15,0.75), peak=range(m.peak,"elastic sway peak",0.35,0.92), end=range(m.end,"elastic sway end",0.5,0.98);
    if (peak-at<0.08 || end-peak<0.08) throw new Error("3d elastic sway: ordered, distinct motion phases required");
    elasticSway={part:part.id,axis:m.axis,at,peak,end,amplitude:range(m.amplitude,"elastic sway illustrative height fraction",0.025,0.14)};
  }

  if (rigidMotion && failure) throw new Error("3d rigid motion: cannot mix a failure step with a lift");
  if (d.surfaceStyle!==undefined && (d.surfaceStyle!=="schematic-grain" || !rigidMotion || d.proportions==="measured")) throw new Error("3d surface style: only an illustrative rigid motion may opt in");
  const labels = (d.labels ?? []).slice(0, 10).map((/** @type {any} */ l) => {
    const n=step(l?.step);
    const delay=l?.delaySeconds===undefined?undefined:range(l.delaySeconds,`${name}.label.delaySeconds`,0,2);
    if(delay>0 && n===0)throw new Error(`3d ${name}: a label delay needs a later step`);
    return {text:cap4(String(l?.text??"")),at:vec3(l?.at??[0,0,0],`${name}.label.at`),step:n,
      ...(delay!==undefined?{delaySeconds:delay}:{}),
      ...(l?.size!==undefined && (rigidMotion || d.proportions!=="measured")?{size:range(l.size,`${name}.label.size`,0.15,0.40)}:{})};
  }).filter((/** @type {any} */ l) => l.text);
  const flows = (d.flows ?? []).slice(0, 8).map((/** @type {any} */ f, /** @type {number} */ i) => {
    const material = String(f?.material ?? "water");
    if (!["water", "oil", "cyan", "orange", "red"].includes(material)) throw new Error(`3d ${name}: flow ${i} material must be water, oil, cyan, orange or red`);
    if (f.continuous !== undefined && typeof f.continuous !== "boolean") throw new Error(`3d ${name}: flow ${i} continuous must be boolean`);
    return {
      id: String(f.id ?? `flow${i}`),
      from: vec3(f.from, `${name}.flow${i}.from`),
      to: vec3(f.to, `${name}.flow${i}.to`),
      count: Math.round(range(f.count ?? 40, `${name}.flow${i}.count`, 1, 400)),
      radius: range(f.radius ?? 0.05, `${name}.flow${i}.radius`, 0.005, 1),
      material,
      step: step(f.step),
      ...(f.continuous===true?{continuous:true}:{}),
    };
  });
  return {
    preset: name,
    title: cap4(String(d.title ?? MECH_PRESETS[/** @type {keyof typeof MECH_PRESETS} */ (name)]?.title ?? "")),
    source: String(d.source ?? "").slice(0, 120),
    steps,
    parts,
    flows,
    labels,
    camera: cam,
    failure,
    // An underground scene (a well, a BOP on the seabed) draws its own ground, so the default slab is off.
    ground: d.ground !== false,
    // The honest note: a reconstruction states whether its proportions are measured.
    proportions: d.proportions === "measured" ? "measured" : "schematic",
    palette: { ...PALETTE, ...(d.palette ?? {}) },
    ...(rigidMotion?{rigidMotion}:{}),
    ...(elasticSway?{elasticSway}:{}),
    ...(d.phaseOnly===true?{phaseOnly:true}:{}),
    ...(d.surfaceStyle?{surfaceStyle:d.surfaceStyle}:{}),
  };
}

/** Where the 3D specs live (one file, keyed by preset id). */
export const SPEC_FILE = fileURLToPath(new URL("../../engine/data/mech-3d.json", import.meta.url));

/** @type {Map<string, any> | null} */
let cache = null;

/**
 * Every 3D spec, normalized, keyed by preset id. A spec file that names an unknown preset throws here:
 * the presets are the kit's, not a second list.
 * @param {string} [file]
 * @returns {Map<string, any>}
 */
export function threeDSpecs(file = SPEC_FILE) {
  if (cache && file === SPEC_FILE) return cache;
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const out = new Map();
  for (const [id, d] of Object.entries(raw.presets ?? {})) out.set(id, norm3d(id, d));
  if (file === SPEC_FILE) cache = out;
  return out;
}

/**
 * A preset's 3D spec, or null when it has none yet (the film then keeps the flat drawing).
 * @param {string} preset @param {{ source?: string }} [o]
 */
export function threeDSpecFor(preset, o = {}) {
  const s = threeDSpecs().get(String(preset));
  if (!s) return null;
  return { ...structuredClone(s), ...(o.source ? { source: String(o.source).slice(0, 120) } : {}) };
}

/** An opt-in phase of an existing preset. It never expands the default preset list. */
export function threeDSpecForKey(/** @type {string} */ key) {
  const [preset, phase, extra] = String(key ?? "").split("--");
  if (extra !== undefined || !preset) return null;
  if (phase === undefined) return threeDSpecFor(preset);
  if (!/^[a-z][a-z-]*$/.test(phase) || !(preset in MECH_PRESETS)) return null;
  const raw = JSON.parse(readFileSync(SPEC_FILE, "utf8"));
  const base=raw.presets?.[preset], d = base?.phases?.[phase];
  if (!d) return null;
  // A phase-only preset can share its static geometry with the explicitly
  // authored phase. Normalization still produces the complete render spec.
  if(d.inheritBase===true && base.phaseOnly!==true)return null;
  const normalized = norm3d(preset, { ...(d.inheritBase===true?base:{}), ...d, preset, ...(d.inheritBase===true?{phaseOnly:false}:{}) });
  // A phase is not a full failure. The placement phase also cannot show
  // an inherited gas flow that the narration hasn't established.
  if (normalized.failure || (phase === "placement" && normalized.flows.length)) return null;
  const supplied=d.anchorTargets ?? {};
  const leaders=normalized.parts.filter((p)=>p.id.endsWith("-leader"));
  /** @type {Record<string,{part:string,endpoint:string}>} */ const anchorTargets={};
  if (Object.keys(supplied).length!==leaders.length) return null;
  for (const leader of leaders) {
    const rule=supplied[leader.id];
    if (leader.shape!=="rod" || !rule || !["from","to"].includes(rule.endpoint) ||
        !normalized.parts.some((p)=>p.id===rule.part && !p.id.endsWith("-leader"))) return null;
    anchorTargets[leader.id]={part:rule.part,endpoint:rule.endpoint};
  }
  const spec = { ...normalized, bankKey: `${preset}--${phase}`, fillPhase: phase, anchorTargets };
  return { ...spec, phaseSpecSha256:createHash("sha256").update(JSON.stringify(spec)).digest("hex") };
}

/** Frames a clip of `seconds` at `fps` (the builder renders exactly this many). */
export const framesFor = (seconds, fps = LOOK_3D.fps) => Math.max(1, Math.round(Number(seconds) * Number(fps)));

/** True when a clip's measured render time fits the film's time budget. */
export function fitsBudget(o) {
  const frames = num(o.frames), spf = num(o.secondsPerFrame), budget = num(o.budgetSeconds);
  if (!(frames > 0) || !(spf > 0) || !(budget > 0)) return false;
  return frames * spf <= budget;
}

/**
 * The longest clip that still fits the budget, so a slow machine renders a shorter 3D shot instead of
 * missing its slot: at least `minSeconds`, at most `maxSeconds`, on a whole frame.
 */
export function clipSecondsForBudget(o) {
  const fps = num(o.fps ?? LOOK_3D.fps);
  const spf = Math.max(1e-3, num(o.secondsPerFrame));
  const budget = num(o.budgetSeconds);
  const min = num(o.minSeconds ?? 3), max = num(o.maxSeconds ?? 10);
  const wanted = Math.floor(budget / spf / fps);
  return Math.max(min, Math.min(max, Math.max(0, wanted)));
}

/** Split a list into `n` balanced parts, the way render-chunked.yml hands clips to runners. */
export function chunk(list, n) {
  const k = Math.max(1, Math.min(list.length || 1, Math.floor(Number(n) || 1)));
  return Array.from({ length: k }, (_, i) => list.filter((_, j) => j % k === i));
}

/** The 3D clips that ship with the repo (rendered by render-3d.yml, checked by render/three-d/qc.mjs). */
export const DEFAULT_CLIPS_DIR = fileURLToPath(new URL("../../engine/data/clips-3d/", import.meta.url));

/** The manifest a render writes beside its clips. */
export const MANIFEST = "manifest.json";

/** The specific reviewed cyan particle phase gets a decoded continuity gate. */
export const requiresContinuousCyanAudit=(/** @type {any} */ spec)=>spec?.fillPhase==="inflow" && spec?.preset==="well" &&
  spec.flows?.some((/** @type {any} */ f)=>f.continuous===true&&f.material==="cyan");

/** Only the separately reviewed Low Sill layout may use its specific pixel audit. */
export const requiresGateLiftAudit=(/** @type {any} */ spec)=>spec?.preset==="low-sill-gate" && spec?.fillPhase==="lift" &&
  spec?.rigidMotion?.kind==="anchored-lift" && spec?.surfaceStyle==="schematic-grain";

/** Source-clock evidence and reviewed geometry/pixels must describe the same asset. */
export function gateLiftProofMatches(/** @type {any} */ clip, /** @type {any} */ p) {
  const a=clip?.rigidLiftAudit,g=clip?.gateLiftAudit;
  const frames=Math.round(Number(clip?.seconds)*Number(clip?.fps));
  const metrics=["maxConnectionError","maxAnchorError","maxScaleError","maxAxisError","preCueMaxRise","maxBackwards","finalRiseError"];
  return a?.passed===true&&a.frames===frames&&a.specSha256===p.specSha256&&a.assetSha256===clip.reviewedSha256&&
    metrics.every(k=>Number.isFinite(a[k])&&Math.abs(a[k])<1e-5)&&
    g?.passed===true&&g.version===1&&g.frames===frames&&g.fps===clip.fps&&
    g.phaseStartSeconds===clip.phaseStartSeconds&&g.phaseSpecSha256===p.specSha256&&
    g.assetSha256===clip.reviewedSha256&&Number.isFinite(g.earlyMax)&&g.earlyMax<=4&&
    Number.isFinite(g.onsetSeconds)&&g.onsetSeconds>=clip.phaseStartSeconds&&g.onsetSeconds<=clip.phaseStartSeconds+.64&&
    Number.isFinite(g.finalRise)&&g.finalRise>=30&&Number.isFinite(g.minSupport)&&g.minSupport>=8&&
    Math.abs(clip.phaseStartSeconds*p.slotSeconds/clip.seconds-p.actionAt)<=.15;
}

/**
 * A rendered clip for a preset, but only when it exists AND passed the animation check (a clip that froze
 * or lost its red failure is not used; the film keeps the 2D drawing). Null otherwise.
 * @param {string} preset @param {{ dir?: string, phase?: { basePreset: string, fillPhase: string, slotSeconds: number, actionAt: number, specSha256: string, anchorChecks: number, continuousCyan?: boolean, gateLift?: boolean } }} [o]
 * @returns {{ file: string, seconds: number, qc: any } | null}
 */
export function threeDClipFor(preset, o = {}) {
  // W9: with no directory named, the clips checked in at engine/data/clips-3d are used (rendered once by render-3d.yml;
  // a preset is the same drawing in every film, so no film renders anything). A missing or failing clip is still null.
  const dir = o.dir ?? (process.env.ZUPONA_3D_CLIPS || DEFAULT_CLIPS_DIR);
  if (!dir) return null;
  const file = join(dir, MANIFEST);
  if (!existsSync(file)) return null;
  let manifest;
  try { manifest = JSON.parse(readFileSync(file, "utf8")); } catch { return null; }
  const clip = manifest?.clips?.[String(preset)];
  if (!clip || clip.ok !== true || clip.qc?.passed !== true) return null;
  const mp4 = join(dir, String(clip.file ?? `${preset}.mp4`));
  if (!existsSync(mp4) || statSync(mp4).size < 2048) return null;
  if (o.phase) {
    const p = o.phase, seconds = Number(clip.seconds), cue = Number(clip.phaseStartSeconds);
    // Require the exact, separately reviewed phase asset and a close narration
    // cue. The hash-versioned filename also prevents the renderer's existing
    // path-based cache from reusing a reviewed clip after the asset changes.
    if (clip.basePreset !== p.basePreset || clip.fillPhase !== p.fillPhase || clip.phaseSpecSha256 !== p.specSha256 ||
        clip.file !== `${preset}-${String(clip.reviewedSha256 ?? "").slice(0,16)}.mp4` || !(Number(clip.width) >= 1280) || !(Number(clip.height) >= 720) ||
        !(Number(clip.fps) >= 24) || !Number.isFinite(seconds) || seconds <= 0 ||
        !Number.isFinite(p.slotSeconds) || p.slotSeconds <= 0 ||
        Math.abs(seconds - p.slotSeconds) > 0.5 ||
        !Number.isFinite(cue) || cue < 0 || cue > seconds ||
        !Number.isFinite(p.actionAt) || p.actionAt < 0 || p.actionAt > p.slotSeconds ||
        Math.abs(cue * p.slotSeconds / seconds - p.actionAt) > 0.5 ||
        !/^[a-f0-9]{64}$/.test(String(clip.reviewedSha256 ?? "")) || clip.sha256 !== clip.reviewedSha256) return null;
    if (p.anchorChecks && (clip.anchorAudit?.passed!==true || clip.anchorAudit?.checks!==p.anchorChecks ||
        clip.anchorAudit?.dynamicPassed!==true || !(clip.anchorAudit?.dynamicChecks>0) ||
        clip.anchorAudit?.phaseSpecSha256!==p.specSha256)) return null;
    if (p.continuousCyan && (clip.flowAudit?.version!==1 || clip.flowAudit?.passed!==true ||
        clip.flowAudit?.frames!==Math.round(seconds*clip.fps)||clip.flowAudit?.fps!==clip.fps||
        clip.flowAudit?.phaseStartSeconds!==cue||clip.flowAudit?.phaseSpecSha256!==p.specSha256 ||
        clip.flowAudit?.assetSha256!==clip.reviewedSha256)) return null;
    if (p.gateLift && !gateLiftProofMatches(clip,p)) return null;
    if (createHash("sha256").update(readFileSync(mp4)).digest("hex") !== clip.reviewedSha256) return null;
  }
  return { file: mp4, seconds: Number(clip.seconds) || 0, qc: clip.qc };
}

/**
 * The 3D clip a film shot may use: only a "mechanism" card whose preset has a rendered, checked clip. Every
 * other shot, and every preset without a passing clip, returns null and keeps the flat drawing.
 * @param {any} v a VideoSegment (engine/src/timeline.mjs) @param {{ dir?: string }} [o]
 */
export function threeDClipForShot(v, o = {}) {
  if (!v || v.type !== "card") return null;
  const g = v.graphic;
  if (!g || g.template !== "mechanism" || !g.preset) return null;
  // A partial phase keeps the preset for repeat limits. Only a separately
  // reviewed phase bank key with a grounded action cue may override 2D.
  if (g.data?.fillPhase) {
    const preset = String(g.preset), phase = String(g.data.fillPhase);
    const key = `${preset}--${phase}`;
    const phaseSpec = threeDSpecForKey(key);
    if (!phaseSpec || !Number.isFinite(g.data.actionAt)) return null;
    const gateLift=requiresGateLiftAudit(phaseSpec);
    if (phaseSpec.rigidMotion) {
      const e=g.data.actionEvidence;
      if(!gateLift || e?.timing!=="heard" || e.actionQuote!=="lifted the gates" || e.actionAt!==g.data.actionAt ||
         !Number.isFinite(e.slotSeconds)||Math.abs(e.slotSeconds-(Number(v.end)-Number(v.start)))>.05) return null;
    }
    return threeDClipFor(key, { ...o, phase: {basePreset:preset,fillPhase:phase,
      slotSeconds:Number(v.end)-Number(v.start),actionAt:g.data.actionAt,specSha256:phaseSpec.phaseSpecSha256,anchorChecks:Object.keys(phaseSpec.anchorTargets).length*8,continuousCyan:requiresContinuousCyanAudit(phaseSpec),gateLift} });
  }
  // Rigid motion is never allowed through the ordinary pre-rendered preset bank.
  // A reviewed source-clock route must be explicit; until then keep 2D.
  if (String(g.preset)==="low-sill-gate" || threeDSpecs().get(String(g.preset))?.phaseOnly || threeDSpecs().get(String(g.preset))?.rigidMotion) return null;
  return threeDClipFor(String(g.preset), o);
}

/** The folder a render writes into, and the film reads from (one place, so the wiring cannot drift). */
export const clipsDir = (/** @type {string} */ work) => join(work, "clips");
