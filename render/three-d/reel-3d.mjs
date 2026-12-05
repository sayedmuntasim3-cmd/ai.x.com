// BIG-9 Part 4: the proof reel. One rendered 3D reconstruction per film (the eleven the owner's channel
// makes), plus two 3D map fly-ins, joined with the film's own transitions. It reads the clips the 3D render
// path already produced (render/three-d/render-3d.mjs manifest) and never renders a second time:
//
//   node render/three-d/reel-3d.mjs --clips clips-3d --out docs/missions/proof/3d [--no-maps] [--work <dir>]
//
// A clip that failed its check is left out and named in the report, so the reel is only ever what passed.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { MANIFEST } from "./spec.mjs";
import { loadPlaywright, renderGraphicFile } from "../graphics/render-graphic.mjs";

const W = 1920, H = 1080, FPS = 30;

/** One preset per film, in the order the reel tells them. */
export const FILM_CLIPS = Object.freeze([
  { film: "Hyatt Regency walkways, 1981", preset: "hanger-rod-single" },
  { film: "Tacoma Narrows, 1940", preset: "torsional-flutter" },
  { film: "Silver Bridge, 1967", preset: "eyebar-crack" },
  { film: "I-35W bridge, 2007", preset: "gusset-plate" },
  { film: "Deepwater Horizon, 2010", preset: "bop-stack" },
  { film: "Oroville Dam, 2017", preset: "spillway-headcut" },
  { film: "Johnstown Flood, 1889", preset: "overtopping" },
  { film: "Champlain Towers South, 2021", preset: "punching-shear" },
  { film: "Boston molasses, 1919", preset: "hoop-stress" },
  { film: "Teton Dam, 1976", preset: "piping-tunnel" },
  { film: "St. Francis Dam, 1928", preset: "uplift" },
]);

/** The two map fly-ins the reel proves: the globe to a site, and a route with a flow line on it. */
export const MAP_SHOTS = Object.freeze([
  { id: "map-macondo", seconds: 1.6, data: { lat: 28.74, lon: -88.37, label: "Macondo well", context: "Gulf of Mexico", source: "Deepwater Horizon joint investigation, 2011" } },
  { id: "map-mississippi", seconds: 1.6, data: { lat: 29.95, lon: -90.07, label: "New Orleans", context: "Mississippi", source: "US Army Corps of Engineers", route: [{ lat: 30.6, lon: -89.9 }, { lat: 31.3, lon: -90.4 }], flow: true } },
]);

/**
 * The reel's scenes: a 3D clip for each film that has a passing one, then the map fly-ins. A clip left out
 * of the manifest, or one that failed, is named in `missing` — the reel never stands in with a blank.
 * @param {any} manifest @param {{ clipsDir: string }} o
 */
export function reelScenes(manifest, o) {
  const scenes = [];
  const missing = [];
  for (const f of FILM_CLIPS) {
    const c = manifest?.clips?.[f.preset];
    const file = join(o.clipsDir, String(c?.file ?? `${f.preset}.mp4`));
    if (!c || c.ok !== true || c.qc?.passed !== true || !existsSync(file)) { missing.push(f.preset); continue; }
    scenes.push({ id: `3d-${f.preset}`, kind: "clip", file, seconds: Number(c.seconds) || 6, how: `3D ${f.preset} (${c.secondsPerFrame ?? "?"} s/frame)` });
  }
  for (const m of MAP_SHOTS) scenes.push({ id: m.id, kind: "map", seconds: m.seconds, data: m.data, how: "3D map fly-in" });
  return { scenes, missing };
}

/** The reel's running time after the transitions' overlaps. */
export const reelSeconds = (/** @type {any[]} */ scenes) => scenes.reduce((s, c, i) => s + c.seconds - (i ? 0.4 : 0), 0);

/** @param {string[]} args */
const ff = (args) => {
  try {
    return execFileSync(process.env.FFMPEG ?? "ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"], maxBuffer: 1 << 27 });
  } catch (error) {
    // ffmpeg's own words, not a Buffer dump: a failed join must say why.
    throw new Error(`ffmpeg ${args.slice(0, 6).join(" ")} ...: ${String(/** @type {any} */ (error)?.stderr ?? error).slice(0, 400)}`);
  }
};

async function main() {
  const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const clipsDir = resolve(arg("--clips", "clips-3d"));
  const out = resolve(arg("--out", "docs/missions/proof/3d"));
  const work = resolve(arg("--work", join(tmpdir(), "zupona-3d-reel")));
  const withMaps = !process.argv.includes("--no-maps");
  mkdirSync(out, { recursive: true });
  mkdirSync(work, { recursive: true });
  const manifestFile = join(clipsDir, MANIFEST);
  if (!existsSync(manifestFile)) throw new Error(`no manifest at ${manifestFile}: render the clips first (render-3d.yml)`);
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  const { scenes, missing } = reelScenes(manifest, { clipsDir });
  if (missing.length) console.log(`left out (no passing clip): ${missing.join(", ")}`);
  if (!scenes.length) throw new Error("the manifest has no passing clip: nothing to prove");

  const files = [];
  const report = [];
  let browser = null;
  for (const sc of scenes) {
    const t0 = Date.now();
    const file = join(work, `${sc.id}.mp4`);
    if (sc.kind === "clip") {
      // The clip is exactly the frames it was rendered at; the reel takes it as it is.
      ff(["-v", "error", "-y", "-i", sc.file, "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(FPS), file]);
    } else if (withMaps) {
      const pw = loadPlaywright();
      if (!pw) throw new Error("playwright is not installed: the two map fly-ins cannot be drawn (run with --no-maps to prove the 3D clips alone)");
      browser = await pw.chromium.launch();
      await renderGraphicFile({ template: "geomap", data: sc.data, width: W, height: H, fps: FPS, frames: Math.round(sc.seconds * FPS), file, out: "", browser });
      await browser.close();
      browser = null;
    } else continue;
    files.push(file);
    report.push({ id: sc.id, seconds: sc.seconds, how: sc.how, secondsToBuild: Number(((Date.now() - t0) / 1000).toFixed(1)) });
    console.log(`${sc.id}: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  if (!files.length) throw new Error("nothing rendered");

  // One filter graph: each scene opens with the film's own fade over the end of the one before.
  const inputs = files.flatMap((f) => ["-i", f]);
  let graph = "", last = "[0:v]";
  const kept = report.map((r) => ({ ...r }));
  let at = kept[0].seconds;
  for (let i = 1; i < files.length; i += 1) {
    const d = 0.4;
    const label = i === files.length - 1 ? "[v]" : `[x${i}]`;
    graph += `${last}[${i}:v]xfade=transition=fade:duration=${d}:offset=${(at - d).toFixed(3)}${label};`;
    at += kept[i].seconds - d; last = label;
  }
  const reel = join(out, "3d-reel.mp4");
  const t1 = Date.now();
  if (files.length === 1) {
    // One scene is still a reel (a single clip proved): no graph to join, only the reel's own encode.
    ff(["-v", "error", "-y", "-i", files[0], "-r", String(FPS), "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", reel]);
  } else {
    ff(["-v", "error", "-y", ...inputs, "-filter_complex", graph.replace(/;$/, ""), "-map", "[v]", "-r", String(FPS), "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-maxrate", "8M", "-bufsize", "16M", "-pix_fmt", "yuv420p", "-movflags", "+faststart", reel]);
  }
  const total = reelSeconds(kept);
  const sheet = join(out, "3d-reel.sheet.jpg");
  ff(["-v", "error", "-y", "-i", reel, "-vf", `fps=1/2.5,scale=480:-2,tile=6x${Math.max(1, Math.ceil(total / 2.5 / 6))}`, "-frames:v", "1", "-q:v", "3", sheet]);
  writeFileSync(join(out, "3d-reel.json"), JSON.stringify({
    seconds: Number(total.toFixed(1)),
    bytes: statSync(reel).size,
    assemblySeconds: Number(((Date.now() - t1) / 1000).toFixed(1)),
    clips: manifest.rendered,
    leftOut: missing,
    maps: withMaps,
    scenes: kept,
  }, null, 2));
  console.log(`reel ${total.toFixed(1)} s, ${(statSync(reel).size / 1e6).toFixed(1)} MB -> ${reel}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
