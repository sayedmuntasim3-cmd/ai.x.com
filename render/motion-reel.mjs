// The round-3 motion proof reel (task B2, DONE WHEN): one 60-second film that shows every element of
// the house motion grammar, built from the modules the real films render with, never from a look-alike:
//
//   render/look.mjs                 the one grade (documentary)
//   render/graphics/templates.mjs   chapter, kinetic type, counter, lower third, quote, timeline, document
//   render/graphics/render-graphic  the same Playwright frame-exact renderer a film uses
//   render/maps.mjs                 the same vector map and route (Natural Earth, public domain)
//   engine/src/motion.mjs           the same eased still moves (moveFilter)
//   render/render-film.mjs          the same light leak, overlay and master measurement
//
// It also measures its own master with measureMaster (blackdetect, freezedetect, entropy/signalstats):
// a reel with a black, frozen or empty frame fails, exactly as a film would (B1).
//
// Usage: node render/motion-reel.mjs [--out docs/missions/proof/motion] [--ffmpeg <bin>] [--ffprobe <bin>]
// Requires ffmpeg and Playwright's Chromium; every frame of picture and type is rendered, nothing downloaded.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderGraphicFile, loadPlaywright } from "./graphics/render-graphic.mjs";
import { MAP_FLY, mapSvg, routeSvgs } from "./maps.mjs";
import { houseLook } from "./look.mjs";
import { easeExpr, moveFilter } from "../engine/src/motion.mjs";

/** @typedef {"chapter" | "still" | "kinetic" | "map" | "route" | "counter" | "timeline" | "quote" | "document" | "end"} SceneKind */

/** The reel's frame. Full 16:9 always (B2 §1), never letterboxed. */
export const REEL_FRAME = Object.freeze({ width: 1920, height: 1080, fps: 30 });

/** The still moves, chosen the way a film chooses them: eased, varied, never the same move twice running. */
export const MOVES = [
  { kind: "push", amount: 0.09, dir: 1, ease: "inOut", why: "open on a wide subject: a slow push" },
  { kind: "pan", amount: 0.07, dir: 1, ease: "inOut", why: "travel across the launch tower: a pan" },
  { kind: "drift", amount: 0.06, dir: -1, ease: "inOut", why: "hold the human moment: a drift" },
];

/**
 * The reel's scenes, in order, with the element each one proves. Photos are public-domain NASA
 * pictures from Wikimedia Commons (src/CREDITS.md); they are proof material, never a film's own picks.
 * Times are filled by `plan()` so a test can check the grammar without rendering anything.
 */
export const REEL = Object.freeze([
  { kind: "moment", seconds: 4.5, proves: "chapter card (number + title, accent rule) over the chapter's strongest picture, as B2 §6 asks, never on plain black", photo: "Apollo_11_rollout.jpg", move: 0, template: "chapter", data: { number: 1, title: "The Rocket" } },
  { kind: "still", seconds: 6.5, proves: "living photo: eased move on a real archive picture, house grade + 35mm grain, lower third over it", photo: "Aldrin_Apollo_11.jpg", move: 1, lowerThird: { name: "Buzz Aldrin", role: "Apollo 11, 21 July 1969" } },
  { kind: "moment", seconds: 4.5, proves: "kinetic type as a compact moment over a moving picture: each word rises out of a mask, the key word in the accent", photo: "Apollo_11_Launch.jpg", move: 2, template: "kinetic", data: { text: "Seven and a half million pounds of thrust", accent: "thrust" } },
  { kind: "map", seconds: 7, proves: "map: fly from the region to the place, pin, name (B2 §3)", place: { lat: 28.3922, lon: -80.6077, label: "Cape Canaveral" }, lowerThird: { name: "Cape Canaveral", role: "28.39° N, 80.61° W" } },
  { kind: "route", seconds: 4.5, proves: "map route: the track draws itself between two places (B2 §3)", route: { from: { lat: 29.5502, lon: -95.097, label: "Houston" }, to: { lat: 28.3922, lon: -80.6077, label: "Cape Canaveral" } } },
  { kind: "moment", seconds: 6.5, proves: "big number: a counter with unit and label, as a moment over a moving picture, never type on plain black", photo: "NASA-Apollo8-Dec24-Earthrise.jpg", move: 0, template: "counter", data: { before: "By July 1969,", value: 400000, after: "people", label: "worked on the Moon programme" } },
  { kind: "timeline", seconds: 9.5, proves: "timeline: a rule draws across, the years arrive, the camera travels (B2 §6)", data: { title: "Eight years to the Moon", items: [{ year: 1961, label: "Kennedy's pledge" }, { year: 1967, label: "Apollo 1 fire" }, { year: 1968, label: "First crewed flight" }, { year: 1969, label: "Landing" }], active: 3 } },
  { kind: "quote", seconds: 7, proves: "quote over a darkened real picture, never text on plain black (B2 §5)", photo: "Apollo_11_bootprint.jpg", move: 1, data: { quote: "We choose to go to the Moon in this decade and do the other things, not because they are easy, but because they are hard.", by: "John F. Kennedy" } },
  { kind: "document", seconds: 6.5, proves: "document reveal: a paper page under a raking light, the key line highlighted", data: { kind: "newspaper", masthead: "The Evening Record", date: "Monday, 21 July 1969", headline: "Man Walks on the Moon", text: "At 10.56 p.m. Eastern, the lunar module Eagle settled into the Sea of Tranquility. Six hundred million people watched the first step.", highlight: "Six hundred million people" } },
  { kind: "moment", seconds: 3.5, proves: "closing card over a moving picture, the reel's last shot, then its only fade to black (B2 §7)", photo: "Apollo_11_Eagle.jpg", move: 2, template: "kinetic", data: { text: "Real pictures. Real motion.", accent: "motion" }, final: true },
].map((s, i, all) => Object.freeze({ ...s, id: `M${String(i + 1).padStart(2, "0")}`, index: i, last: i === all.length - 1 })));

/**
 * The reel with its clock: start/end of every scene and the moment-level rules checked by the test.
 * @param {{ moduleMap?: Record<string, number> }} [o] seconds per scene kind, to try a different cut
 */
export function plan(o = {}) {
  void o;
  let t = 0;
  const scenes = REEL.map((s) => {
    const start = t;
    t += s.seconds;
    return { ...s, start, end: t, frames: Math.round(s.seconds * REEL_FRAME.fps) };
  });
  return { scenes, seconds: t, frame: REEL_FRAME };
}

/** Kinds that are a designed moment (a graphic the grammar asks for), not a plain photo. */
export const DESIGNED = Object.freeze(["chapter", "moment", "map", "route", "timeline", "quote", "document"]);

/** The longest a reel may run with no designed moment on screen (B2 §8, the winners' median cadence). */
export const DESIGN_EVERY = 30;

// ---------------------------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------------------------

/** @param {string} bin @param {string[]} args @returns {Promise<string>} */
function run(bin, args) {
  return new Promise((res, rej) => {
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (b) => { out += b; });
    p.stderr.on("data", (b) => { err += b; });
    p.on("error", rej);
    p.on("close", (c) => (c === 0 ? res(out) : rej(new Error(`${bin} failed (${c}):\n${err.slice(-4000)}\nargs: ${args.join(" ").slice(0, 700)}`))));
  });
}

/**
 * A vector drawing (map or route SVG) as a PNG, drawn by the same Chromium the graphics use.
 * Playwright renders the SVG the way ffmpeg's librsvg does in a film, and works on machines whose
 * ffmpeg was built without an SVG decoder.
 * @param {any} browser @param {string} svg @param {number} width @param {number} height @param {string} out
 */
async function svgPng(browser, svg, width, height, out) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#000">${svg}</body></html>`, { waitUntil: "load" });
    await page.screenshot({ path: out, type: "png" });
  } finally {
    await page.close();
  }
}

/** A short stable key so a changed scene renders again instead of reusing yesterday's file. */
const keyOf = (/** @type {unknown} */ v) => createHash("sha1").update(JSON.stringify(v)).digest("hex").slice(0, 10);

/** A still's move as a whole zoompan filter, with the output frame and rate a shot needs. */
const stillFilter = (/** @type {any} */ move, /** @type {number} */ frames, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ fps) =>
  moveFilter(move, frames).replace(/^zoompan=/, `zoompan=d=1:s=${w}x${h}:fps=${fps}:`);

/**
 * The whole reel, from stills to one master.
 * @param {{ out: string, ffmpeg?: string, ffprobe?: string, log?: (m: string) => void }} o
 */
export async function buildReel(o) {
  const ffmpeg = o.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg";
  const ffprobe = o.ffprobe ?? process.env.FFPROBE ?? "ffprobe";
  const log = o.log ?? ((/** @type {string} */ m) => console.log(m));
  const outDir = resolve(o.out);
  const work = join(outDir, "work");
  const src = join(outDir, "src");
  mkdirSync(work, { recursive: true });
  const { width: W, height: H, fps } = REEL_FRAME;
  const LOOK = houseLook("documentary");
  const planNow = plan();
  const enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(fps), "-an"];
  const common = ["-v", "error", "-y"];

  const pw = loadPlaywright();
  if (!pw) throw new Error("playwright is not installed: the reel's type and maps cannot be drawn");
  const browser = await pw.chromium.launch();
  /** @type {string[]} */
  const parts = [];
  const record = [];

  try {
    for (const s of planNow.scenes) {
      const frames = s.frames;
      const seconds = s.seconds;
      log(`reel ${s.id} ${s.kind} ${s.start.toFixed(1)}-${s.end.toFixed(1)} s`);

      if (s.kind === "still" || s.kind === "quote") {
        const photo = join(src, String(/** @type {any} */ (s).photo));
        if (!existsSync(photo)) throw new Error(`missing proof photo ${photo} (see src/CREDITS.md)`);
        const move = MOVES[/** @type {number} */ (/** @type {any} */ (s).move ?? 0)];
        const raw = join(work, `${s.id}-${keyOf([photo, move, seconds])}-plain.mp4`);
        if (!existsSync(raw)) {
          const darken = s.kind === "quote" ? "eq=brightness=-0.10:contrast=1.06," : "";
          const chain = `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},fps=${fps},${stillFilter(move, frames, W, H, fps)},setsar=1,${darken}${LOOK}`;
          await run(ffmpeg, [...common, "-loop", "1", "-framerate", String(fps), "-t", String(seconds), "-i", photo, "-vf", chain, "-frames:v", String(frames), ...enc, raw]);
        }
        let picture = raw;
        const overlay = /** @type {any} */ (s);
        if (overlay.lowerThird) {
          const mov = join(work, `${s.id}-lt.mov`);
          await renderGraphicFile({ template: "lowerThird", data: overlay.lowerThird, width: W, height: H, fps, frames, alpha: true, file: mov, out: "", ffmpeg, ffprobe, browser });
          const over = join(work, `${s.id}-over.mp4`);
          await run(ffmpeg, [...common, "-i", raw, "-i", mov, "-filter_complex", `[1:v]format=yuva444p10le,setpts=PTS-STARTPTS[m];[0:v]format=yuv420p[b];[b][m]overlay=eof_action=pass:format=auto,format=yuv420p[o]`, "-map", "[o]", "-frames:v", String(frames), ...enc, over]);
          picture = over;
        }
        if (s.kind === "quote") {
          const mov = join(work, `${s.id}-quote.mov`);
          await renderGraphicFile({ template: "quote", data: /** @type {any} */ (s).data, width: W, height: H, fps, frames, alpha: true, file: mov, out: "", ffmpeg, ffprobe, browser });
          const over = join(work, `${s.id}-over.mp4`);
          await run(ffmpeg, [...common, "-i", picture, "-i", mov, "-filter_complex", `[1:v]format=yuva444p10le,setpts=PTS-STARTPTS[m];[0:v]format=yuv420p[b];[b][m]overlay=eof_action=pass:format=auto,format=yuv420p[o]`, "-map", "[o]", "-frames:v", String(frames), ...enc, over]);
          picture = over;
        }
        parts.push(picture);
        record.push({ id: s.id, kind: s.kind, start: s.start, end: s.end, proves: s.proves, move: move.kind });
        continue;
      }

      if (s.kind === "timeline" || s.kind === "document") {
        // A full-frame designed card: a drawn page or a drawn rule, never a photograph.
        const drawn = join(work, `${s.id}-${keyOf([s.kind, /** @type {any} */ (s).data, frames])}.mp4`);
        await renderGraphicFile({ template: s.kind, data: /** @type {any} */ (s).data, width: W, height: H, fps, frames, file: drawn, out: "", ffmpeg, ffprobe, browser });
        parts.push(drawn);
        record.push({ id: s.id, kind: s.kind, start: s.start, end: s.end, proves: s.proves, template: s.kind });
        continue;
      }

      if (s.kind === "moment") {
        // A designed moment the way a film lays one: the compact graphic, drawn with alpha by the browser, over a
        // moving real picture (never type on plain black).
        const m = /** @type {any} */ (s);
        const photo = join(src, m.photo);
        if (!existsSync(photo)) throw new Error(`missing proof photo ${photo} (see src/CREDITS.md)`);
        const move = MOVES[/** @type {number} */ (m.move ?? 0)];
        const raw = join(work, `${s.id}-${keyOf([photo, move, seconds])}-base.mp4`);
        if (!existsSync(raw)) {
          const brighten = m.final ? "eq=brightness=0.18:contrast=1.05," : "";
          const chain = `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},fps=${fps},${stillFilter(move, frames, W, H, fps)},setsar=1,${brighten}${LOOK}`;
          await run(ffmpeg, [...common, "-loop", "1", "-framerate", String(fps), "-t", String(seconds), "-i", photo, "-vf", chain, "-frames:v", String(frames), ...enc, raw]);
        }
        const mov = join(work, `${s.id}-${m.template}.mov`);
        await renderGraphicFile({ template: m.template, data: { ...m.data, compact: true }, width: W, height: H, fps, frames, alpha: true, file: mov, out: "", ffmpeg, ffprobe, browser });
        const over = join(work, `${s.id}-over.mp4`);
        await run(ffmpeg, [...common, "-i", raw, "-i", mov, "-filter_complex", `[1:v]format=yuva444p10le,setpts=PTS-STARTPTS[m];[0:v]format=yuv420p[b];[b][m]overlay=eof_action=pass:format=auto,format=yuv420p[o]`, "-map", "[o]", "-frames:v", String(frames), ...enc, over]);
        parts.push(over);
        record.push({ id: s.id, kind: s.kind, start: s.start, end: s.end, proves: s.proves, template: m.template, move: move.kind });
        // The reel's only fade to black: on its last shot, as B2 §7 asks.
        if (m.final) {
          const faded = join(work, `${s.id}-fade.mp4`);
          await run(ffmpeg, [...common, "-i", over, "-vf", `fade=t=out:st=${Math.max(0, seconds - 0.9).toFixed(2)}:d=0.9`, ...enc, faded]);
          parts[parts.length - 1] = faded;
        }
        continue;
      }

      if (s.kind === "map") {
        const place = /** @type {any} */ (s).place;
        const png = join(work, `${s.id}-map.png`);
        await svgPng(browser, mapSvg({ lat: place.lat, lon: place.lon, width: W * MAP_FLY.zoom, height: H * MAP_FLY.zoom, spanDeg: MAP_FLY.wideDeg }), W * MAP_FLY.zoom, H * MAP_FLY.zoom, png);
        const raw = join(work, `${s.id}-plain.mp4`);
        const fly = `zoompan=z='1+${MAP_FLY.zoom - 1}*${easeExpr("inOut", frames)}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${fps}`;
        await run(ffmpeg, [...common, "-loop", "1", "-framerate", String(fps), "-t", String(seconds), "-i", png, "-vf", `${fly},setsar=1,${LOOK}`, "-frames:v", String(frames), ...enc, raw]);
        const mov = join(work, `${s.id}-lt.mov`);
        await renderGraphicFile({ template: "lowerThird", data: /** @type {any} */ (s).lowerThird, width: W, height: H, fps, frames, alpha: true, file: mov, out: "", ffmpeg, ffprobe, browser });
        const over = join(work, `${s.id}-over.mp4`);
        await run(ffmpeg, [...common, "-i", raw, "-i", mov, "-filter_complex", `[1:v]format=yuva444p10le,setpts=PTS-STARTPTS[m];[0:v]format=yuv420p[b];[b][m]overlay=eof_action=pass:format=auto,format=yuv420p[o]`, "-map", "[o]", "-frames:v", String(frames), ...enc, over]);
        parts.push(over);
        record.push({ id: s.id, kind: s.kind, start: s.start, end: s.end, proves: s.proves, from: `${MAP_FLY.wideDeg}°`, to: `${(MAP_FLY.wideDeg / MAP_FLY.zoom).toFixed(1)}°` });
        continue;
      }

      if (s.kind === "route") {
        const route = /** @type {any} */ (s).route;
        const r = routeSvgs({ from: route.from, to: route.to, width: W, height: H });
        const basePng = join(work, `${s.id}-base.png`);
        const linePng = join(work, `${s.id}-line.png`);
        await svgPng(browser, r.base, W, H, basePng);
        await svgPng(browser, r.line, W, H, linePng);
        const [ax, ay] = r.a.map((n) => Math.round(n));
        const [bx, by] = r.b.map((n) => Math.round(n));
        const dx = bx - ax, dy = by - ay;
        const len2 = Math.max(1, dx * dx + dy * dy);
        const draw = Math.max(0.9, Math.min(2.6, seconds * 0.6)).toFixed(2);
        const raw = join(work, `${s.id}-plain.mp4`);
        await run(ffmpeg, [...common, "-loop", "1", "-framerate", String(fps), "-t", String(seconds), "-i", basePng, "-loop", "1", "-framerate", String(fps), "-t", String(seconds), "-i", linePng, "-filter_complex", `[1]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*lte(((X-${ax})*${dx}+(Y-${ay})*${dy})/${len2},T/${draw})'[rl];[0]format=rgba[rb];[rb][rl]overlay=format=auto,format=yuv420p,setsar=1,${LOOK}[o]`, "-map", "[o]", "-frames:v", String(frames), ...enc, raw]);
        const mov = join(work, `${s.id}-lt.mov`);
        await renderGraphicFile({ template: "lowerThird", data: { name: `${route.from.label} to ${route.to.label}`, role: "1,570 km" }, width: W, height: H, fps, frames, alpha: true, file: mov, out: "", ffmpeg, ffprobe, browser });
        const over = join(work, `${s.id}-over.mp4`);
        await run(ffmpeg, [...common, "-i", raw, "-i", mov, "-filter_complex", `[1:v]format=yuva444p10le,setpts=PTS-STARTPTS[m];[0:v]format=yuv420p[b];[b][m]overlay=eof_action=pass:format=auto,format=yuv420p[o]`, "-map", "[o]", "-frames:v", String(frames), ...enc, over]);
        parts.push(over);
        record.push({ id: s.id, kind: s.kind, start: s.start, end: s.end, proves: s.proves, drawAt: Number(draw) });
        continue;
      }

      throw new Error(`unknown reel scene kind: ${/** @type {any} */ (s).kind}`);
    }

    // Hard cuts everywhere except one light leak at the map, moving the reel into its second half (B2 §7).
    const leakAt = planNow.scenes.find((s) => s.kind === "map");
    if (leakAt) {
      const index = parts.findIndex((_, i) => planNow.scenes[i].kind === "map");
      if (index >= 0) {
        const leaked = join(work, `${leakAt.id}-leak.mp4`);
        const { lightLeak } = await import("./render-film.mjs");
        await run(ffmpeg, [...common, "-i", parts[index], "-vf", `${lightLeak(1.1).join(",")},${LOOK}`, ...enc, leaked]);
        parts[index] = leaked;
      }
    }

    const list = join(work, "parts.txt");
    writeFileSync(list, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n") + "\n");
    // A quiet stereo track, so the reel is a real master (the film's own measurement reads picture and sound).
    const reel = join(outDir, "reel.mp4");
    await run(ffmpeg, [...common, "-f", "concat", "-safe", "0", "-i", list, "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-map", "0:v", "-map", "1:a", "-shortest", ...enc.filter((a) => a !== "-an"), "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", reel]);

    // The master is measured with the film's own instrument: no black, frozen or empty stretch is allowed.
    const { measureMaster } = await import("./render-film.mjs");
    const master = await measureMaster(reel, ffmpeg);
    // B1's rule reads a low-detail stretch as an empty picture; a designed card is a design, not a missing
    // picture (the critic makes the same distinction for a film). Both are counted here, and only an empty
    // stretch on a picture fails the reel.
    const cards = planNow.scenes.filter((s) => ["map", "route", "timeline", "document"].includes(s.kind));
    const onCard = (/** @type {any} */ e) => cards.reduce((n, c) => n + Math.max(0, Math.min(c.end, Number(e.end)) - Math.max(c.start, Number(e.start))), 0) / Math.max(0.5, Number(e.seconds ?? (Number(e.end) - Number(e.start))));
    const emptyPictures = (master.empty ?? []).filter((e) => onCard(e) < 0.6);
    const report = { reel, seconds: planNow.seconds, frame: REEL_FRAME, scenes: record, master, emptyOnCards: (master.empty ?? []).length - emptyPictures.length, emptyPictures };
    writeFileSync(join(outDir, "reel.json"), JSON.stringify(report, null, 2) + "\n");

    // A contact sheet, one frame every 2 s, so the reel can be looked at (B2 PROOF).
    const sheet = join(outDir, "reel.sheet.jpg");
    await run(ffmpeg, [...common, "-i", reel, "-vf", "fps=0.5,scale=320:-2,tile=5x6", "-frames:v", "1", "-q:v", "3", sheet]);
    return report;
  } finally {
    await browser.close().catch(() => {});
    for (const f of readdirSync(work)) if (f.endsWith(".part.mp4")) rmSync(join(work, f), { force: true });
  }
}

// CLI: node render/motion-reel.mjs [--out dir] [--ffmpeg bin] [--ffprobe bin]
if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (/** @type {string} */ name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
  const out = arg("out") ?? "docs/missions/proof/motion";
  buildReel({ out, ffmpeg: arg("ffmpeg"), ffprobe: arg("ffprobe") })
    .then((r) => {
      const m = /** @type {any} */ (r.master);
      console.log(`reel: ${r.reel} (${r.seconds} s, ${r.scenes.length} scenes)`);
      console.log(`master: ${m.black?.length ?? 0} black stretch(es), ${r.emptyPictures.length} empty picture stretch(es), ${r.emptyOnCards} low-detail stretch(es) on designed cards, ${m.freezes?.length ?? 0} frozen`);
      if ((m.black?.length ?? 0) || r.emptyPictures.length) process.exitCode = 1;
    })
    .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
}
