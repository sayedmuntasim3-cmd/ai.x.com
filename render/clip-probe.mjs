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
import { BLACK_MIN_SECONDS, SEARCH_AHEAD_SECONDS, parseBlackdetect, parseLuma, planStart } from "../engine/src/clip-black.mjs";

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
    "-vf", `blackdetect=d=${BLACK_MIN_SECONDS}:pix_th=0.10:pic_th=0.98,signalstats,metadata=print:file=-`,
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
  return { start: plan.start, moved: plan.moved, clean: plan.clean, problem: plan.problem, probed: true, luma };
}
