// A 60-90 s sample reel of the motion kit (mechanism, geomap, datachart, callout), the depth camera on archive
// stills, and the new transitions, all drawn by the film's own modules. Deepwater Horizon examples; every number
// has its source on screen. Usage:
//   node render/graphics/motion-kit-reel.mjs [--out docs/missions/proof/motion/kit] [--photos <folder with 3 jpg>] [--work <dir>]
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { renderGraphicFile, loadPlaywright } from "./render-graphic.mjs";
import { MECH_PRESETS, presetSpec } from "./motion-kit.mjs";
import { depthMaps, renderDepthShot } from "../depth/depth.mjs";
import { houseLook } from "../look.mjs";

const W = 1920, H = 1080, FPS = 30;

/** The reel's scenes in order; `into` is the xfade that opens the scene (the names the film's own XFADE table maps). */
export const SCENES = /** @type {const} */ ([
  { id: "map-macondo", kind: "graphic", template: "geomap", seconds: 6, data: { lat: 28.74, lon: -88.37, label: "Macondo well", context: "Gulf of Mexico", source: "Deepwater Horizon investigation, 2011" } },
  { id: "photo-dolly", kind: "photo", seconds: 6, move: "dolly", into: ["circleopen", 0.5] },
  { id: "mech-well", kind: "graphic", template: "mechanism", seconds: 8, data: () => presetSpec("well", { source: "Deepwater Horizon investigation, 2011" }), into: ["smoothup", 0.45] },
  { id: "callout-11", kind: "graphic", template: "callout", seconds: 4, data: { value: 11, text: "workers never came home", sub: "20 April 2010, Gulf of Mexico" }, into: ["hblur", 0.4] },
  { id: "mech-cement", kind: "graphic", template: "mechanism", seconds: 8, data: () => presetSpec("cement", { source: "Deepwater Horizon investigation, 2011" }), into: ["fade", 0.3] },
  { id: "bars-crew", kind: "graphic", template: "datachart", seconds: 6, data: { title: "People on the rig", source: "US Coast Guard and BOEMRE joint investigation", items: [{ label: "On board", value: 126, text: "126" }, { label: "Evacuated", value: 115, text: "115" }, { label: "Killed", value: 11, text: "11" }] }, into: ["smoothup", 0.45] },
  { id: "photo-orbit", kind: "photo", seconds: 6, move: "orbit", into: ["circleopen", 0.5] },
  { id: "mech-buckle", kind: "graphic", template: "mechanism", seconds: 8, data: () => presetSpec("buckling"), into: ["hblur", 0.4] },
  { id: "map-piper", kind: "graphic", template: "geomap", seconds: 6, data: { lat: 58.46, lon: 0.25, label: "Piper Alpha", context: "North Sea", source: "Cullen inquiry, 1990" }, into: ["circleopen", 0.5] },
  { id: "photo-rack", kind: "photo", seconds: 6, move: "rack", into: ["fade", 0.3] },
  { id: "callout-87", kind: "graphic", template: "callout", seconds: 4, data: { value: 87, text: "days until the well was capped", sub: "20 April to 15 July 2010" }, into: ["hblur", 0.4] },
]);

/**
 * The proof reel for the 25 curated mechanism drawings: every one of the eleven films' mechanisms, three
 * seconds each, so the whole set runs in 75 s. The film's own presets are the only source.
 */
export function presetScenes() {
  return Object.keys(MECH_PRESETS).map((name) => ({
    id: `mech-${name}`,
    kind: "graphic",
    template: "mechanism",
    seconds: 3,
    data: () => presetSpec(/** @type {any} */ (name), { source: "Schematic; the film's own source line" }),
    into: ["fade", 0.2],
  }));
}

/** Total running time of a scene list after the overlaps. @param {readonly any[]} scenes */
export function reelSeconds(scenes) {
  return scenes.reduce((s, c, i) => s + c.seconds - (i && c.into ? c.into[1] : 0), 0);
}

/** @param {string} a @param {string[]} args */
const ff = (a, args) => execFileSync(a, args, { stdio: ["ignore", "ignore", "pipe"], maxBuffer: 1 << 26 });

async function main() {
  const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const allPresets = process.argv.includes("--presets");
  const scenes = allPresets ? presetScenes() : SCENES;
  const out = resolve(arg("--out", allPresets ? "docs/missions/proof/motion/presets" : "docs/missions/proof/motion/kit"));
  const work = resolve(arg("--work", join(tmpdir(), "zupona-kit-reel")));
  const photos = resolve(arg("--photos", "docs/missions/proof/motion/src"));
  const pics = ["Apollo_11_Launch.jpg", "Apollo_11_rollout.jpg", "Apollo_11_Eagle.jpg"]; // public-domain NASA stills already in the repo (src/CREDITS.md)
  mkdirSync(out, { recursive: true }); mkdirSync(work, { recursive: true });
  const pw = loadPlaywright();
  if (!pw) throw new Error("playwright is not installed");
  const browser = await pw.chromium.launch();
  const report = [];
  const files = [];
  let photo = 0;
  for (const sc of scenes) {
    const t0 = Date.now();
    const file = join(work, `${sc.id}.mp4`);
    const frames = Math.round(sc.seconds * FPS);
    let how = "";
    if (sc.kind === "graphic") {
      const data = typeof sc.data === "function" ? sc.data() : sc.data;
      await renderGraphicFile({ template: /** @type {any} */ (sc.template), data, width: W, height: H, fps: FPS, frames, file, out: "", browser });
      how = `${sc.template}`;
    } else {
      const src = join(photos, pics[photo % pics.length]); photo += 1;
      const maps = await depthMaps({ src, dir: join(work, `${sc.id}-depth`), width: W, height: H });
      if (!maps) throw new Error(`${src}: the depth step found the picture flat`);
      await renderDepthShot({ maps, move: { kind: sc.move, dir: 1, strength: 1 }, width: W, height: H, fps: FPS, frames, out: file, look: houseLook("forensic") });
      how = `depth ${sc.move} on ${pics[(photo - 1) % pics.length]}`;
    }
    const seconds = (Date.now() - t0) / 1000;
    report.push({ id: sc.id, seconds: sc.seconds, renderSeconds: Number(seconds.toFixed(1)), how });
    files.push(file);
    console.log(`${sc.id}: ${seconds.toFixed(1)} s (${how})`);
  }
  await browser.close();
  // One filter graph: each scene opens with its transition over the end of the one before.
  const inputs = files.flatMap((f) => ["-i", f]);
  let graph = "", last = "[0:v]", at = scenes[0].seconds;
  for (let i = 1; i < scenes.length; i += 1) {
    const [name, d] = scenes[i].into ?? ["fade", 0.2];
    const label = i === scenes.length - 1 ? "[v]" : `[x${i}]`;
    graph += `${last}[${i}:v]xfade=transition=${name}:duration=${d}:offset=${(at - d).toFixed(3)}${label};`;
    at += scenes[i].seconds - d; last = label;
  }
  const film = join(out, allPresets ? "presets-reel.mp4" : "kit-reel.mp4");
  const t1 = Date.now();
  ff("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", graph.replace(/;$/, ""), "-map", "[v]", "-r", String(FPS), "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-maxrate", "6M", "-bufsize", "12M", "-pix_fmt", "yuv420p", "-movflags", "+faststart", film]);
  const total = reelSeconds(scenes);
  const sheet = join(out, allPresets ? "presets-reel.sheet.jpg" : "kit-reel.sheet.jpg");
  const every = 2.5;
  ff("ffmpeg", ["-v", "error", "-y", "-i", film, "-vf", `fps=1/${every},scale=480:-2,tile=6x${Math.ceil(total / every / 6)}`, "-frames:v", "1", "-q:v", "3", sheet]);
  writeFileSync(join(out, allPresets ? "presets-reel.json" : "kit-reel.json"), JSON.stringify({ seconds: Number(total.toFixed(1)), bytes: statSync(film).size, assemblySeconds: Number(((Date.now() - t1) / 1000).toFixed(1)), scenes: report }, null, 2));
  console.log(`reel ${total.toFixed(1)} s, ${(statSync(film).size / 1e6).toFixed(1)} MB -> ${film}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
