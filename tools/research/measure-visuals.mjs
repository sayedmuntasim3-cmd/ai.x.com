#!/usr/bin/env node
/**
 * The visual recipe of the niche's best films, measured from free, public data (round 3, BIG-6 part 1).
 *
 *   node tools/research/measure-visuals.mjs [--data engine/data/craft-ledger.json] [--out docs/research/data/engineering-visuals.json]
 *        [--limit 30] [--from 0] [--to 0] [--print]
 *
 * For every reference film it reads:
 *   - YouTube's public storyboard sprites (the frame grid the player draws for seek previews), one frame
 *     every few seconds; the frame-to-frame jump of each cell gives the cuts, so a film's shot length;
 *   - the public caption track where one exists: words a minute and the first number on screen;
 *   - the local eyes (render/asset-rank/local-eyes.py, a small open model on CPU, no key) on sampled frames:
 *     the picture class (real event archive, map, diagram, text card, document, face, stock).
 *
 * BIG-8 part 1 adds the holding measures to the SAME recipe, from the SAME stills and captions: the first
 * stake, the promise kept from the title, open loops and their payoffs, re-hook spacing, the longest stretch
 * with no new fact or no visual change, pattern interrupts, the clocks the narration counts, and the ending.
 * Sound hits and silence beats need the audio track and are named `unmeasured`, never guessed.
 *
 * It writes one recipe per film ({ videoId: { shotSeconds, graphicsShare, archiveShare, stockShare,
 * firstNumberAtSec, disasterShownAtSec, wordsPerMinute, firstStakeAtSec, promiseKeptAtSec, ... } }); `tools/research/build-craft-ledger.mjs
 * --visuals <that file>` puts the numbers into engine/data/craft-ledger.json, and removes them from
 * `unmeasured` only where they were really read. Nothing is downloaded from YouTube as a video: only the
 * storyboard stills and the caption text are fetched, which the platform's own player serves publicly.
 *
 * Needs `yt-dlp`, `ffmpeg` and (for the picture classes) the local eyes with Pillow/transformers. When one
 * is missing it says so and writes only what it could measure; exit 2 when nothing could be measured.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { classOfKind, cutsFromDiffs, cuesFromVtt, disasterShownAt, recipeOf, storyboardFrames, storyboardSpec } from "../../engine/src/visual-recipe.mjs";

const LEDGER = "engine/data/craft-ledger.json";
const OUT = "docs/research/data/engineering-visuals.json";
const EYES = "render/asset-rank/local-eyes.py";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/** Run a program and return its exit code, stdout and stderr. @param {string} bin @param {string[]} args @returns {Promise<{ code: number, out: Buffer, err: string }>} */
function run(bin, args) {
  return new Promise((ok) => {
    let p;
    try {
      p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    } catch (error) {
      ok({ code: 127, out: Buffer.alloc(0), err: String(error) });
      return;
    }
    /** @type {Buffer[]} */ const out = [];
    let err = "";
    p.stdout?.on("data", (/** @type {Buffer} */ d) => out.push(d));
    p.stderr?.on("data", (/** @type {Buffer} */ d) => { err += d; });
    p.on("error", (error) => ok({ code: 127, out: Buffer.alloc(0), err: String(error.message ?? error) }));
    p.on("close", (code) => ok({ code: code ?? 1, out: Buffer.concat(out), err }));
  });
}

/** @param {string} bin */
async function have(bin) {
  const r = await run(bin, ["-version"]);
  if (r.code === 0) return true;
  const w = await run("which", [bin]);
  return w.code === 0;
}

/**
 * The film's storyboard spec and caption track, from the public page the player itself uses (yt-dlp when it
 * is installed, the plain watch page otherwise). Returns null when neither answers.
 * @param {string} videoId
 */
export async function playerOf(videoId) {
  const id = String(videoId);
  const dlp = await run("yt-dlp", ["-J", "--skip-download", "--no-warnings", `https://www.youtube.com/watch?v=${id}`]);
  if (dlp.code === 0) {
    try {
      const j = JSON.parse(dlp.out.toString("utf8"));
      const spec = j?.storyboards?.playerStoryboardSpecRenderer?.spec ?? null;
      const subs = j?.automatic_captions?.en ?? j?.subtitles?.en ?? [];
      const vtt = Array.isArray(subs) ? subs.find((/** @type {any} */ s) => /vtt/.test(String(s?.ext))) ?? subs[0] : null;
      return { spec, captionUrl: vtt?.url ?? null, durationSeconds: Number(j?.duration) || null };
    } catch { /* fall through to the page */ }
  }
  const page = await run("curl", ["-s", "-A", UA, `https://www.youtube.com/watch?v=${id}`]);
  if (page.code !== 0) return null;
  const html = page.out.toString("utf8");
  const spec = /"playerStoryboardSpecRenderer":\{"spec":"(.*?)"/.exec(html)?.[1]?.replace(/\\u0026/g, "&").replace(/\\\//g, "/") ?? null;
  const captionUrl = /"baseUrl":"(https:\/\/www\.youtube\.com\/api\/timedtext[^"]+)"/.exec(html)?.[1]?.replace(/\\u0026/g, "&").replace(/\\\//g, "/") ?? null;
  return spec ? { spec, captionUrl, durationSeconds: null } : null;
}

/**
 * One sheet of storyboard stills as 8x8 luma signatures, one per cell: the cheap, decoder-free way to see a cut.
 * @param {string} url @param {number} cols @param {number} rows @param {number} cw @param {number} ch
 * @returns {Promise<number[][] | null>} one 64-number signature per cell, in reading order
 */
export async function signaturesOf(url, cols, rows, cw, ch) {
  const file = join(tmpdir(), `sb-${Math.random().toString(36).slice(2)}.jpg`);
  const get = await run("curl", ["-s", "-A", UA, "-o", file, url]);
  if (get.code !== 0 || !existsSync(file)) return null;
  // 8 x 8 block means per cell: decode at a quarter of the cell size, then average the blocks in JS.
  const w = Math.max(8, cols * 8), h = Math.max(8, rows * 8);
  const raw = await run("ffmpeg", ["-v", "error", "-i", file, "-vf", `scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"]);
  rmSync(file, { force: true });
  if (raw.code !== 0 || raw.out.length < w * h) return null;
  const px = raw.out;
  /** @type {number[][]} */
  const out = [];
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    /** @type {number[]} */
    const sig = [];
    for (let by = 0; by < 8; by += 1) for (let bx = 0; bx < 8; bx += 1) {
      let sum = 0, n = 0;
      const x0 = Math.floor((c * 8 + bx) * (w / (cols * 8))), x1 = Math.max(x0 + 1, Math.floor((c * 8 + bx + 1) * (w / (cols * 8))));
      const y0 = Math.floor((r * 8 + by) * (h / (rows * 8))), y1 = Math.max(y0 + 1, Math.floor((r * 8 + by + 1) * (h / (rows * 8))));
      for (let y = y0; y < Math.min(y1, h); y += 1) for (let x = x0; x < Math.min(x1, w); x += 1) { sum += px[y * w + x]; n += 1; }
      sig.push(n ? sum / n : 0);
    }
    out.push(sig);
  }
  return out;
}

/** Mean absolute difference of two signatures. @param {number[]} a @param {number[]} b */
export function sigDiff(a, b) {
  let s = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) s += Math.abs(a[i] - b[i]);
  return s / Math.max(1, Math.min(a.length, b.length));
}

/**
 * The local eyes' class for a set of stills (the sampled storyboard frames, written as small PNGs).
 * Returns null when the eyes cannot run (no Pillow / no model), so a class share is never invented.
 * @param {{ at: number, file: string }[]} stills
 * @param {string} subject
 * @returns {Promise<{ at: number, kind: string, class: string }[] | null>}
 */
async function classesOf(stills, subject) {
  if (!stills.length || !existsSync(EYES)) return null;
  const dir = join(tmpdir(), `eyes-${Math.random().toString(36).slice(2)}`);
  mkdirSync(dir, { recursive: true });
  const req = join(dir, "req.json"), out = join(dir, "out.json");
  writeFileSync(req, JSON.stringify({ model: "HuggingFaceTB/SmolVLM-500M-Instruct", batch: 4, size: 384, items: stills.map((s, i) => ({ id: String(i), url: s.file, subject })) }));
  const r = await run("python3", [EYES, "--req", req, "--out", out]);
  if (r.code !== 0 || !existsSync(out)) { rmSync(dir, { recursive: true, force: true }); return null; }
  try {
    const j = JSON.parse(readFileSync(out, "utf8"));
    const items = Array.isArray(j.items) ? j.items : [];
    rmSync(dir, { recursive: true, force: true });
    return stills.map((s, i) => {
      const kind = String(items[i]?.kind ?? "").trim();
      return { at: s.at, kind, class: kind ? classOfKind(kind) : "unknown" };
    });
  } catch {
    rmSync(dir, { recursive: true, force: true });
    return null;
  }
}

/**
 * One film's recipe. Every step degrades honestly: no storyboard, no cuts; no captions, no words a minute;
 * no eyes, no class shares. What could not be read is named in `unread`.
 * @param {string} videoId @param {{ title?: string, durationSeconds?: number | null }} meta
 */
export async function measureFilm(videoId, meta = {}) {
  const player = await playerOf(videoId);
  if (!player) return { videoId, unread: ["storyboard: the public page did not answer"], recipe: recipeOf({}) };
  const levels = storyboardSpec(player.spec ?? "");
  const level = levels.slice().sort((a, b) => b.frames - a.frames)[0] ?? null;
  const unread = [];
  /** @type {number[]} */
  let diffs = [];
  let frames = 0;
  let completeCadence = false;
  /** @type {{ at: number, file: string }[]} */
  const stills = [];
  const work = join(tmpdir(), `sb-${String(videoId).replace(/[^\w-]/g, "")}-${Date.now()}`);
  if (!level) {
    unread.push("storyboard: no spec");
  } else {
    const all = storyboardFrames(level);
    // Count only actual decoded frames, not the number promised in the spec.
    const sheets = [...new Set(all.map((f) => f.sheet))];
    /** @type {Map<number, number[][]>} */ const sigs = new Map();
    for (const sheet of sheets) {
      const first = all.find((f) => f.sheet === sheet);
      if (!first) continue;
      const got = await signaturesOf(first.sheetUrl, level.cols, level.rows, level.width, level.height);
      if (got) sigs.set(sheet, got);
    }
    if (!sigs.size) unread.push("storyboard: the stills could not be downloaded or decoded (ffmpeg missing?)");
    const per = level.cols * level.rows;
    /** @type {number[][]} */
    const ordered = [];
    for (const f of all) {
      const cell = sigs.get(f.sheet)?.[f.index - (f.sheet - 1) * per];
      ordered.push(cell ?? []);
    }
    frames = ordered.filter((signature) => signature.length === 64).length;
    completeCadence = frames === all.length && frames >= 2 && level.intervalSeconds <= 1;
    if (frames !== all.length) unread.push(`storyboard: only ${frames}/${all.length} signatures decoded; cadence unknown`);
    if (level.intervalSeconds > 1) unread.push(`storyboard: ${level.intervalSeconds}s sampling cannot measure editorial shot cadence or longest hold`);
    diffs = [];
    if (completeCadence) for (let i = 1; i < ordered.length; i += 1) diffs.push(sigDiff(ordered[i - 1], ordered[i]));
    // Sampled stills for the eyes: 24 across the film, every Nth frame, written with ffmpeg's crop.
    mkdirSync(work, { recursive: true });
    const step = Math.max(1, Math.floor(all.length / 24));
    for (let i = 0, n = 0; i < all.length; i += step, n += 1) {
      const f = all[i];
      if (!f.sheetUrl) continue;
      const file = join(work, `f${String(n).padStart(2, "0")}.png`);
      const sheetFile = join(work, `s${f.sheet}.jpg`);
      if (!existsSync(sheetFile)) {
        const g = await run("curl", ["-s", "-A", UA, "-o", sheetFile, f.sheetUrl]);
        if (g.code !== 0) continue;
      }
      const crop = await run("ffmpeg", ["-v", "error", "-y", "-i", sheetFile, "-vf", `crop=${f.w}:${f.h}:${f.x}:${f.y}`, "-frames:v", "1", file]);
      if (crop.code === 0 && existsSync(file)) stills.push({ at: f.at, file });
    }
  }
  const classes = await classesOf(stills, String(meta.title ?? ""));
  if (stills.length && !classes) unread.push("picture classes: the local eyes did not run (python3 + Pillow/transformers)");
  /** @type {any[] | null} */
  let cues = null;
  if (player.captionUrl) {
    const sub = await run("curl", ["-s", "-A", UA, player.captionUrl]);
    if (sub.code === 0) {
      const parsed = cuesFromVtt(sub.out.toString("utf8"));
      if (parsed.length) cues = parsed; else unread.push("captions: the track was empty");
    } else unread.push("captions: the track could not be downloaded");
  } else unread.push("captions: no public English track");
  const durationSeconds = Number(meta.durationSeconds ?? player.durationSeconds) || null;
  const cuts = completeCadence && diffs.length ? cutsFromDiffs(diffs) : null;
  const recipe = recipeOf({
    frames,
    durationSeconds,
    cuts,
    // BIG-8 part 1: the same frames' jump sizes say which cuts are big enough to be a pattern interrupt,
    // and the title says when the film keeps the promise its thumbnail made.
    diffs: completeCadence ? diffs : null,
    title: String(meta.title ?? ""),
    classes: classes ? classes.map((c) => c.class) : null,
    cues,
    disasterAt: classes ? disasterShownAt(classes) : null,
  });
  rmSync(work, { recursive: true, force: true });
  return { videoId, recipe, unread };
}

async function main() {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { data: { type: "string", default: LEDGER }, out: { type: "string", default: OUT }, limit: { type: "string" }, print: { type: "boolean", default: false } } });
  const data = resolve(String(values.data));
  if (!existsSync(data)) { console.error(`No ledger at ${data}`); return 2; }
  const raw = JSON.parse(readFileSync(data, "utf8"));
  const films = Array.isArray(raw?.films) ? raw.films : Array.isArray(raw) ? raw : [];
  if (!films.length) { console.error(`${data} holds no films.`); return 2; }
  const limit = values.limit ? Number(values.limit) : (raw?.targets?.visualFilms ? films.length : Math.min(films.length, 30));
  const ffmpeg = await have("ffmpeg");
  if (!ffmpeg) console.error("ffmpeg is not installed: the storyboard stills cannot be decoded, only captions can be read.");
  /** @type {Record<string, any>} */
  const out = {};
  /** @type {{ videoId: string, unread: string[] }[]} */
  const missed = [];
  let read = 0;
  for (const f of films.slice(0, limit)) {
    const id = String(f.videoId ?? f.id ?? "");
    if (!id) continue;
    const m = await measureFilm(id, { title: f.title, durationSeconds: f.minutes ? Number(f.minutes) * 60 : null });
    out[id] = m.recipe;
    if (m.recipe.shotSeconds !== null || m.recipe.wordsPerMinute !== null) read += 1; else missed.push({ videoId: id, unread: m.unread });
    console.log(`${id}: ${m.recipe.shotSeconds ?? "—"} s/shot, ${m.recipe.graphicsShare === null ? "—" : Math.round(m.recipe.graphicsShare * 100) + "%"} graphics, ${m.recipe.wordsPerMinute ?? "—"} wpm${m.unread.length ? ` (${m.unread.join("; ")})` : ""}`);
  }
  console.log(`Read ${read} of ${films.slice(0, limit).length} films; ${missed.length} could not be read.`);
  if (values.print) return read ? 0 : 2;
  writeFileSync(resolve(String(values.out)), `${JSON.stringify({ version: 1, at: new Date().toISOString().slice(0, 10), source: "public storyboard sprites + timedtext track", films: out, unread: missed }, null, 1)}\n`);
  console.log(`Wrote ${values.out}. Merge it with: node tools/research/build-craft-ledger.mjs --visuals ${values.out}`);
  return read ? 0 : 2;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  main().then((code) => { process.exitCode = code; }, (error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}

export const PATHS = { LEDGER, OUT };
