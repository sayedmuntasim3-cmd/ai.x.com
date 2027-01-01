/**
 * The ffmpeg half of the clip black guard (B2): probe the exact window a shot will use, then hand the
 * reading to the pure decision in `engine/src/clip-black.mjs`.
 *
 * Node only — `engine/src` may not import `node:child_process` (the studio serves that folder to a
 * browser), so the spawn lives here, in the renderer's own folder.
 *
 * @module clip-probe
 */
import { spawn } from "node:child_process";
import { parseCropdetect } from "./clip-bars.mjs";
import { emptyStretches, parseSamples } from "./visual-audit.mjs";
import { BLACK_MIN_SECONDS, SEARCH_AHEAD_SECONDS, blackInWindow, parseBlackdetect, parseLuma, planStart } from "../engine/src/clip-black.mjs";

/** @typedef {{ start: number, end: number, duration: number }} BlackRegion */
/** @typedef {(bin: string, args: string[]) => Promise<{ stdout: string, stderr: string }>} Exec */

/** Default runner: a command's stdout and stderr, failing only on a non-zero exit. @param {string} bin @param {string[]} args */
export function capture(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    p.stdout.on("data", (d) => { stdout += d; });
    p.stderr.on("data", (d) => { stderr = (stderr + d).slice(-20000); });
    p.on("error", fail);
    p.on("close", (code) => {
      if (code === 0) ok({ stdout, stderr });
      else fail(new Error(`${bin} exited ${code}: ${stderr.split("\n").slice(-4).join("\n")}`));
    });
  });
}

/**
 * The biggest frame-to-frame change of average brightness in a stretch of a file, every frame read. A real flicker is a
 * step in one or two frames; a pan over a photograph that goes from sky to shade, or a fade, is a long ramp of small
 * steps. Null when the stretch cannot be read.
 * @param {{ file: string, at: number, span: number, ffmpeg?: string, exec?: Exec }} o
 */
export async function biggestStep(o) {
  const { stdout } = await (o.exec ?? capture)(o.ffmpeg ?? "ffmpeg", ["-hide_banner", "-nostats", "-ss", String(Math.max(0, o.at)), "-t", String(Math.max(0.1, o.span)), "-i", o.file, "-an", "-vf", "scale=160:-2,format=yuv420p,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"]).catch(() => ({ stdout: "" }));
  const y = [...String(stdout).matchAll(/YAVG=([\d.]+)/g)].map((m) => Number(m[1]));
  return y.length < 2 ? null : Math.max(...y.slice(1).map((v, i) => Math.abs(v - y[i])));
}
/** A clip whose brightness steps this much between two frames strobes on screen (a warp-tunnel stock loop stepped 24). */
export const STROBE_STEP = 18;

/**
 * The share of a window that is empty picture by the master gate's own rule (render/visual-audit.mjs, not loosened and
 * not stricter): a near-black abstract loop passes the black probe and still reads as "black or empty" in the film.
 * Null when the window cannot be read.
 * @param {{ file: string, at: number, span: number, ffmpeg?: string, exec?: Exec }} o
 */
export async function emptyShare(o) {
  const span = Math.max(0.5, o.span);
  const { stdout } = await (o.exec ?? capture)(o.ffmpeg ?? "ffmpeg", ["-hide_banner", "-nostats", "-ss", String(Math.max(0, o.at)), "-t", String(span), "-i", o.file, "-an", "-vf", "fps=2,scale=320:-2,format=yuv420p,entropy,signalstats,metadata=print:file=-", "-f", "null", "-"]).catch(() => ({ stdout: "" }));
  const samples = parseSamples(String(stdout));
  if (!samples.length) return null;
  const total = samples[samples.length - 1].t;
  return emptyStretches(samples, { step: 0.5, total, fadeIn: -1, fadeOut: -1 }).reduce((n, e) => n + e.seconds, 0) / (total + 0.5);
}

/** A long archive film opens on its leader, titles and dedication (the 1976 Teton film: a full screen of yellow words). */
export const FILM_HEAD = Object.freeze({ longer: 300, under: 20, start: 90 });
/** The in-point a long film may really use: its head is skipped when nothing chose a later moment. Pure. @param {number} at @param {number | null | undefined} duration */
export const pastTitles = (at, duration) => (Number(duration) > FILM_HEAD.longer && !(Number(at) >= FILM_HEAD.under) ? FILM_HEAD.start : Math.max(0, Number(at) || 0));

/** A file's length in seconds, or null. @param {{ file: string, ffmpeg?: string, exec?: Exec }} o */
export async function clipDuration(o) {
  const { stderr } = await (o.exec ?? capture)(o.ffmpeg ?? "ffmpeg", ["-hide_banner", "-i", o.file, "-t", "0", "-f", "null", "-"]).catch(() => ({ stderr: "" }));
  const d = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(String(stderr));
  return d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : null;
}

/** The same rule from numbers already measured. Pure. @param {unknown} url @param {number} height the clip's own height */
export const isSmallEventClip = (url, height) => /\/api\/banks\//.test(String(url ?? "")) && height > 0 && height < 720;

/**
 * Whether a clip is a bank's hand-picked footage of the event: the only bank video under 720 lines (topic-banks.mjs qualityOk).
 * It has no room for a closer frame, so the renderer leaves out every cut and move that would enlarge it. A person looked at each
 * one, and the guards misread them: night around a fire as burned-in bars (640 px cut to 384), a rescue at night as a logo.
 * @param {{ url: unknown, file: string, ffmpeg?: string, exec?: Exec }} o
 */
export async function smallEventClip(o) {
  if (!isSmallEventClip(o.url, 1)) return false;
  const { stderr } = await (o.exec ?? capture)(o.ffmpeg ?? "ffmpeg", ["-hide_banner", "-i", o.file, "-t", "0", "-f", "null", "-"]).catch(() => ({ stderr: "" }));
  const size = /Video:.*?\b(\d{2,5})x(\d{2,5})\b/.exec(String(stderr));
  return isSmallEventClip(o.url, Number(size?.[2]) || 0);
}

/**
 * Probe one region of a clip: black stretches, the frames' luma, and the source's length.
 *
 * `-ss` sits before `-i`, so every time the probe reports is relative to `at`; this adds `at` back so the
 * caller works in the clip's own clock (the same clock as `sourceIn`).
 *
 * @param {{ file: string, at: number, span: number, ffmpeg?: string, exec?: Exec }} o
 * @returns {Promise<{ regions: BlackRegion[], frames: { t: number, luma: number }[], duration: number | null, span: number }>}
 */
export async function probeClipWindow(o) {
  const at = Math.max(0, Number(o.at) || 0);
  const span0 = Math.max(0.5, Number(o.span) || SEARCH_AHEAD_SECONDS);
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const exec = (o.exec ?? capture);
  const args = [
    "-hide_banner", "-nostats",
    ...(at > 0 ? ["-ss", String(at)] : []),
    "-t", String(span0),
    "-i", o.file,
    "-an",
    "-vf", `format=yuv420p,blackdetect=d=${BLACK_MIN_SECONDS}:pix_th=0.10:pic_th=0.98,signalstats,metadata=print:file=-`,
    "-f", "null", "-",
  ];
  const { stdout, stderr } = await exec(ffmpeg, args);
  const regions = parseBlackdetect(stderr).map((r) => ({ ...r, start: r.start + at, end: r.end + at }));
  const frames = parseLuma(stdout).map((f) => ({ ...f, t: f.t + at }));
  // The clip's length, when ffmpeg printed it (the probe's own -t can hide the tail, so this is a hint only).
  const dur = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(stderr);
  const duration = dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : null;
  // How much of the clip this probe actually saw, starting at `at`: a decision may not walk past it.
  const span = Math.max(0, Math.min(span0, duration === null ? span0 : Math.max(0, duration - at)));
  return { regions, frames, duration, span };
}

/**
 * The scene cuts ffmpeg found in a clip's log: the `pts_time` of every frame whose change passed the
 * threshold (`select=gt(scene,...),showinfo`). Read purely, so the cut list can be tested without ffmpeg.
 * @param {string} stderr
 * @returns {number[]} seconds, ascending, one per cut
 */
export function parseSceneCuts(stderr) {
  /** @type {number[]} */
  const cuts = [];
  for (const m of String(stderr ?? "").matchAll(/pts_time:\s*([0-9]+(?:\.[0-9]+)?)/g)) {
    const t = Number(m[1]);
    if (Number.isFinite(t) && t >= 0 && (!cuts.length || t > cuts[cuts.length - 1] + 0.05)) cuts.push(t);
  }
  return cuts;
}

/**
 * Where the archive's own footage starts: the first scene cut after a short head, so a cut never begins in the
 * middle of a shot (and never on a leader card). 0 when the clip has no usable cut, which the caller then
 * treats as "no scene reading" and keeps its own in-point.
 * @param {number[]} cuts @param {{ after?: number, before?: number }} [o]
 */
export function firstSceneAfter(cuts, o = {}) {
  const after = Number(o.after ?? 5);
  const before = Number(o.before ?? 90);
  const sorted = [...(cuts ?? [])].filter((t) => Number.isFinite(t)).sort((a, b) => a - b);
  return sorted.find((t) => t >= after && t <= before) ?? 0;
}

/**
 * Ask ffmpeg for a clip's scene cuts (BIG-10 Part 2): one pass, no frames written. A probe that cannot run
 * returns no cuts, never a guess.
 * @param {{ file: string, ffmpeg?: string, exec?: Exec, span?: number, threshold?: number }} o
 */
export async function detectSceneCuts(o) {
  const threshold = Number(o.threshold ?? 0.3);
  const span = Number(o.span ?? 0);
  const from = Math.max(0, Number(o.from) || 0);
  const args = [
    "-hide_banner", "-nostats",
    ...(from > 0 ? ["-ss", String(from)] : []),
    ...(span > 0 ? ["-t", String(span)] : []),
    "-i", o.file,
    "-an",
    "-vf", `select='gt(scene,${threshold})',showinfo`,
    "-f", "null", "-",
  ];
  try {
    const { stderr } = await (o.exec ?? capture)(o.ffmpeg ?? "ffmpeg", args);
    return from > 0 ? parseSceneCuts(stderr).map((t) => t + from) : parseSceneCuts(stderr);
  } catch {
    return [];
  }
}

/**
 * Where held footage may play on from: where it stopped, or as late as the file still has `need` seconds. Past the file's end
 * the probe finds no clean window and the shot would become a card.
 * @param {{ file: string, at: number, need: number, ffprobe?: string, exec?: Exec }} o
 */
export async function insideClip(o) {
  try {
    const { stdout } = await (o.exec ?? capture)(o.ffprobe ?? "ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", o.file]);
    const seconds = Number(String(stdout).trim());
    if (!(seconds > 0)) return o.at;
    return Math.round(Math.max(0, Math.min(o.at, seconds - o.need - 0.2)) * 100) / 100;
  } catch { return o.at; }
}

/**
 * The window a shot may use: `sourceIn` when it is clean, the next clean window when it is not.
 * A probe that cannot run is not a licence to use a black frame — the caller is told, once.
 *
 * @param {{ file: string, at: number, need: number, ffmpeg?: string, exec?: Exec, span?: number, limit?: number }} o
 * @returns {Promise<{ start: number, moved: boolean, clean: boolean, problem: string, probed: boolean }>}
 */
export async function safeClipWindow(o) {
  const at = Math.max(0, Number(o.at) || 0);
  const need = Math.max(0.1, Number(o.need) || 0.1);
  const span = Math.max(need, Number(o.span) || Math.min(need + SEARCH_AHEAD_SECONDS, 120));
  /** @type {Awaited<ReturnType<typeof probeClipWindow>>} */
  let probe;
  try {
    probe = await probeClipWindow({ file: o.file, at, span, ffmpeg: o.ffmpeg, exec: o.exec });
  } catch (error) {
    return { start: at, moved: false, clean: false, problem: `the clip could not be probed (${String(/** @type {any} */ (error)?.message ?? error).slice(0, 160)})`, probed: false };
  }
  const plan = planStart(probe, { from: at, need, limit: o.limit ?? SEARCH_AHEAD_SECONDS });
  // The window's own mid-tone (0-255): the exposure match of BIG-11 Part 1 pulls every picture toward the film's one
  // mid-grey from this measure, so a cut between two sources never jumps in brightness. Null when unmeasured.
  const ys = probe.frames.map((f) => Number(f.luma)).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  const luma = ys.length ? ys[Math.floor(ys.length / 2)] : null;
  return { start: plan.start, moved: plan.moved, clean: plan.clean, problem: plan.problem, probed: true, luma, held: heldWindow(probe.frames, plan.start, need) };
}

/** A frame this close to the one before it (8-bit luma, mean) is the same picture: freezedetect's own -60 dB. */
export const HELD_DIF = 0.25;

/**
 * Whether the footage itself stands still through a window: a title banner or a locked frame with nothing in it
 * moving. Run 51181647116 froze twice on one (a NASA banner "time lapse", 2.4-2.7 s each). Unmeasured is not held.
 * @param {{ t: number, dif?: number }[]} frames @param {number} start @param {number} need
 */
export function heldWindow(frames, start, need) {
  // The first frame of the window is compared with what came before it, so it says nothing about the window.
  const inside = (frames ?? []).filter((f) => f.t >= start - 0.001 && f.t < start + need).slice(1).map((f) => Number(f.dif));
  return inside.length >= 10 && inside.every((d) => Number.isFinite(d) && d < HELD_DIF);
}

/**
 * Box 8 (BIG-17 Part 2), the pure choice: given a similarity per sampled second of a clip (frame t is the second t..t+1),
 * the scene cuts and the black stretches, the start of the best `seconds`-long window. A window with black inside is
 * dropped; the start snaps to the last scene cut at most 1.5 s before it (never in the middle of a dissolve), when the
 * window still fits. Returns null when no window can be read.
 * @param {{ sims: number[], seconds: number, cuts?: number[], regions?: BlackRegion[], duration?: number | null }} o
 * @returns {{ sourceIn: number, score: number, cutAt: number | null } | null}
 */
export function pickBestWindow(o) {
  const sims = (o.sims ?? []).map(Number);
  const need = Math.max(0.5, Number(o.seconds) || 0.5);
  const total = Number.isFinite(Number(o.duration)) && Number(o.duration) > 0 ? Number(o.duration) : sims.length;
  if (sims.length < 1 || !sims.every(Number.isFinite)) return null;
  const width = Math.min(sims.length, Math.max(1, Math.round(need)));
  /** @type {{ start: number, score: number } | null} */
  let best = null;
  for (let s = 0; s + width <= sims.length; s += 1) {
    if (blackInWindow(o.regions ?? [], s, need).length) continue;
    const mean = sims.slice(s, s + width).reduce((a, b) => a + b, 0) / width;
    if (!best || mean > best.score + 1e-9) best = { start: s, score: mean };
  }
  if (!best) return null;
  let start = best.start;
  const cut = [...(o.cuts ?? [])].filter((c) => c <= start && start - c <= 1.5).pop() ?? null;
  if (cut !== null && cut + need <= total && !blackInWindow(o.regions ?? [], cut, need).length) start = cut;
  return { sourceIn: Math.round(start * 100) / 100, score: Math.round(best.score * 1000) / 1000, cutAt: cut };
}

/** @type {Map<string, Promise<boolean>>} */
const scorers = new Map();
/** Whether this python can load the frame scorer; asked once. @param {string} python @param {Exec} exec */
export function canScore(python, exec) {
  let known = scorers.get(python);
  if (!known) {
    // find_spec, not import: loading torch just to ask would cost seconds in every render process.
    known = Promise.resolve(exec(python, ["-c", "import importlib.util,sys;sys.exit(0 if importlib.util.find_spec('open_clip') else 1)"])).then(() => true, () => false);
    scorers.set(python, known);
  }
  return known;
}

/**
 * Box 8 (BIG-17 Part 2): the seconds of a clip that show the shot's own sentence. Scene cuts are found, one frame a
 * second is taken (120 at most), every frame is scored against the sentence with the same OpenCLIP rank.py uses, black
 * windows are dropped, and the best `seconds` window is returned. A clip that cannot be read returns
 * `{ ok: false, reason }` and the caller keeps its old rule (and says so).
 * @param {{ file: string, seconds: number, sentence: string, ffmpeg?: string, python?: string, exec?: Exec, maxFrames?: number, from?: number,
 *   score?: (files: string[], sentence: string) => Promise<number[] | null>, tmp?: string }} o
 * @returns {Promise<{ ok: true, sourceIn: number, score: number, cutAt: number | null, framesRead: number } | { ok: false, reason: string }>}
 */
export async function bestWindow(o) {
  const { mkdtemp, readdir, rm, writeFile, readFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join, dirname } = await import("node:path");
  const exec = o.exec ?? capture;
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const maxFrames = Math.min(120, o.maxFrames ?? 120);
  // Pictures stage 4: a part of a long archive film (engine/src/film-media.mjs filmParts) is looked for near its own frame,
  // not in the film's first two minutes (`from`, seconds); the answer is in the film's own seconds.
  const from = Math.max(0, Number(o.from) || 0);
  // A machine without the scoring model fails after decoding two minutes of every clip (W1: the render machines);
  // it is asked once, before anything is decoded. The answer is the same: the old in-point stays.
  if (!o.score && !(await canScore(o.python ?? "python3", exec))) return { ok: false, reason: "this machine has no scoring model (open_clip)" };
  const dir = await mkdtemp(join(o.tmp ?? tmpdir(), "bestwin-"));
  try {
    const cuts = (await detectSceneCuts({ file: o.file, ffmpeg, exec, span: maxFrames, from })).map((t) => t - from);
    await exec(ffmpeg, ["-hide_banner", "-nostats", ...(from > 0 ? ["-ss", String(from)] : []), "-i", o.file, "-an", "-vf", "fps=1,scale=384:-2", "-frames:v", String(maxFrames), "-q:v", "4", join(dir, "f%03d.jpg")]);
    const files = (await readdir(dir)).filter((f) => f.endsWith(".jpg")).sort().map((f) => join(dir, f));
    if (!files.length) return { ok: false, reason: "no frame could be read from the clip" };
    const sims = await (o.score ?? defaultScore(o.python ?? "python3", dir, { writeFile, readFile, join, dirname, exec }))(files, o.sentence);
    if (!sims || sims.length !== files.length) return { ok: false, reason: "the frames could not be scored against the sentence" };
    const probe = await probeClipWindow({ file: o.file, at: from, span: Math.min(maxFrames, files.length), ffmpeg, exec }).catch(() => null);
    const regions = (probe?.regions ?? []).map((/** @type {any} */ r) => ({ ...r, start: r.start - from, end: r.end - from }));
    const win = pickBestWindow({ sims, seconds: o.seconds, cuts, regions, duration: probe?.duration ? probe.duration - from : files.length });
    if (!win) return { ok: false, reason: "every window of the clip holds black" };
    return { ok: true, ...win, sourceIn: Math.round((win.sourceIn + from) * 100) / 100, cutAt: win.cutAt === null ? null : win.cutAt + from, framesRead: files.length };
  } catch (error) {
    const text = String(/** @type {any} */ (error)?.message ?? error);
    const missing = /No module named '?([\w.]+)/.exec(text);
    return { ok: false, reason: missing ? `No module named ${missing[1]}` : text.slice(0, 160) };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** The most seconds one render process (one part of a long film) spends looking for the best window of its clips. */
export const BEST_WINDOW_BUDGET_SECONDS = 240;

/**
 * Keeps the best-window search cheap (measured 23 Dec: about 18 s for a 60 s clip on 4 cores, about 105 clips in a
 * 23-minute film). The search stops for the rest of this process when the machine has no open_clip (every try would
 * fail the same way: 105 log lines in run 51181647116) or the time budget is spent. Each says so once, then clips
 * keep the timeline's in-point.
 * @param {{ budgetSeconds?: number, now?: () => number, log?: (line: string) => void, find?: typeof bestWindow }} [o]
 */
export function windowPicker(o = {}) {
  const budget = o.budgetSeconds ?? BEST_WINDOW_BUDGET_SECONDS;
  const now = o.now ?? Date.now;
  const log = o.log ?? console.log;
  const find = o.find ?? bestWindow;
  let spent = 0;
  let off = false;
  /** @param {Parameters<typeof bestWindow>[0]} q @returns {Promise<number | null>} the in-point, or null to keep the old one */
  return async (q) => {
    if (off) return null;
    if (spent >= budget) {
      off = true;
      log(`clip window: the ${budget} s budget for this part is spent; the other clips keep their in-points.`);
      return null;
    }
    const t = now();
    const best = await find(q);
    spent += (now() - t) / 1000;
    if (best.ok) return best.sourceIn;
    if (/open_clip|No module/i.test(best.reason)) {
      off = true;
      log("clip window: this machine has no open_clip, so no clip is searched; every clip keeps its in-point.");
    } else log(`clip window: ${q.file.split("/").pop()} not read (${best.reason}); the old in-point stays.`);
    return null;
  };
}

/** The default scorer: render/asset-rank/rank.py on file:// frames, one similarity per frame. */
function defaultScore(/** @type {string} */ python, /** @type {string} */ dir, /** @type {any} */ io) {
  return async (/** @type {string[]} */ files, /** @type {string} */ sentence) => {
    const script = new URL("./asset-rank/rank.py", import.meta.url).pathname;
    const req = io.join(dir, "req.json"), ans = io.join(dir, "ans.json");
    await io.writeFile(req, JSON.stringify({ texts: [sentence], images: files.map((f, i) => ({ id: String(i), url: `file://${f}` })), cache: io.join(dir, "cache") }));
    await io.exec(python, [script, "score", req, ans]);
    const out = JSON.parse(await io.readFile(ans, "utf8"));
    return files.map((_, i) => Number(out?.sim?.[String(i)]?.[0]));
  };
}

/**
 * Pictures stage 4: an archive film often carries its own black matte or pillarbox inside the frame (the 1976 Teton film filled
 * 47% of the frame on two shots of test run 50648002900). cropdetect's answers over a short stretch, the most common box kept. Pure.
 * @param {string} stderr ffmpeg's cropdetect log @returns {{ w: number, h: number, x: number, y: number } | null}
 */
// One reader of ffmpeg cropdetect lines for both bar fixes: render/clip-bars.mjs owns it.
export { parseCropdetect };
/** A matte worth cutting: the picture inside is under this share of the frame, but still a real picture (not a black frame). */
export const MATTE = Object.freeze({ under: 0.9, over: 0.3, seconds: 3, limit: 40, edge: 0.995 });
/**
 * The crop filter that removes a clip's own black border at this window, or "" (none found, or the probe failed).
 * @param {{ file: string, at: number, ffmpeg?: string, exec?: Exec }} o
 */
export async function matteCrop(o) {
  try {
    const { stderr } = await (o.exec ?? capture)(o.ffmpeg ?? "ffmpeg", ["-hide_banner", "-nostats", ...(o.at > 0 ? ["-ss", String(o.at)] : []), "-t", String(MATTE.seconds), "-i", o.file, "-an", "-vf", "cropdetect=limit=24:round=2:reset=0", "-f", "null", "-"]);
    const box = parseCropdetect(stderr);
    const size = /Stream #.*Video:.*?\b(\d{2,5})x(\d{2,5})\b/.exec(String(stderr));
    if (!box || !size) return "";
    const share = (box.w * box.h) / (Number(size[1]) * Number(size[2]));
    return share < MATTE.under && share > MATTE.over && box.w / box.h > 1 ? `crop=${box.w}:${box.h}:${box.x}:${box.y}` : "";
  } catch {
    return "";
  }
}

/** An old colour film's fade: the window's mean chroma (Cb, Cr) this far from neutral 128 is a cast, not the scene. */
export const FADE = Object.freeze({ cast: 8, keep: 0.8 });
/** Median of signalstats UAVG / VAVG lines. Pure. @param {string} stdout */
export function chromaMeans(stdout) {
  const med = (/** @type {number[]} */ xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const u = [...String(stdout ?? "").matchAll(/lavfi\.signalstats\.UAVG=([\d.]+)/g)].map((m) => Number(m[1]));
  const v = [...String(stdout ?? "").matchAll(/lavfi\.signalstats\.VAVG=([\d.]+)/g)].map((m) => Number(m[1]));
  const mu = med(u), mv = med(v);
  return mu === null || mv === null ? null : { u: mu, v: mv };
}
/**
 * Pictures stage 4: what a real archive film needs before it is framed, from ONE short read of the shot's window: its own black matte
 * cut away (cropdetect) and a faded colour film's cast taken back toward neutral (test run 50656075581: 9 shots "warmer/redder than the
 * rest"). The cast fix shifts the window's mean chroma by FADE.keep of its distance from 128 (lutyuv: every ffmpeg has it). A probe
 * that fails returns no filter. @param {{ file: string, at: number, ffmpeg?: string, exec?: Exec }} o @returns {Promise<string[]>}
 */
export async function archiveFilmFix(o) {
  try {
    // limit 40: an old film transfer's edge is dark grey, not black (clip probe on the 1976 Teton film, run 50841997358: cropdetect
    // at 24 found 636-638 of 640 columns, at 48 a 6-10 px dark edge left and right that the cover scale kept as two dark lines).
    const { stdout, stderr } = await (o.exec ?? capture)(o.ffmpeg ?? "ffmpeg", ["-hide_banner", "-nostats", ...(o.at > 0 ? ["-ss", String(o.at)] : []), "-t", String(MATTE.seconds), "-i", o.file, "-an", "-vf", `cropdetect=limit=${MATTE.limit}:round=2:reset=0,signalstats,metadata=print:file=-`, "-f", "null", "-"]);
    const out = [];
    const box = parseCropdetect(stderr);
    const size = /Stream #.*Video:.*?\b(\d{2,5})x(\d{2,5})\b/.exec(String(stderr));
    if (box && size) {
      const share = (box.w * box.h) / (Number(size[1]) * Number(size[2]));
      // An archive film's thin film edge is trimmed too (share up to MATTE.edge), not only a wide matte.
      if (share < MATTE.edge && share > MATTE.over && box.w / box.h > 1) out.push(`crop=${box.w}:${box.h}:${box.x}:${box.y}`);
    }
    const c = chromaMeans(stdout);
    if (c && Math.abs(c.u - 128) + Math.abs(c.v - 128) > FADE.cast) {
      const du = Math.round((c.u - 128) * FADE.keep * 10) / 10, dv = Math.round((c.v - 128) * FADE.keep * 10) / 10;
      out.push(`lutyuv=u='clip(val-(${du}),16,240)':v='clip(val-(${dv}),16,240)'`);
    }
    return out;
  } catch {
    return [];
  }
}
