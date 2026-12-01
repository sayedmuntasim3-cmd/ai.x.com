// @ts-nocheck
/**
 * No clip is used until its own trimmed window is proven free of black and of empty (near-black) frames.
 *
 * Why: the first real film after #144 had two black stretches at 39.5 s and 64 s — black frames living
 * INSIDE two Wikimedia WebM clips, past the point where the picker looked at a thumbnail. The critic
 * caught them after the render; the mission says they must never reach the cut. So before a clip is fed
 * to ffmpeg, the exact window the shot will use (`-ss sourceIn`, the shot's own length) is probed with
 * `blackdetect` plus the B1 luma rule (`signalstats` YAVG: a non-designed frame under 12 is unusable
 * picture, not a night scene). If black is inside, the in-point moves to the next clean window in the
 * source; if there is none, the caller takes the next candidate.
 *
 * This module is pure (browser + Node, like every engine/src module): it reads blackdetect's log, reads
 * the frames' luma, and decides which window may be used. The ffmpeg call that produces the log lives in
 * render/clip-probe.mjs, which the renderer (Node only) uses.
 *
 * @module clip-black
 */

/** A frame this dark (mean luma, 0-255) is black picture, not a night scene (the critic's own number). */
export const DARK_LUMA = 12;

/** A black stretch shorter than this is a blink in the source, not a used black frame. */
export const BLACK_MIN_SECONDS = 0.08;

/** A probe this long after the in-point, so a move has somewhere to go. */
export const SEARCH_AHEAD_SECONDS = 30;

/** How far the in-point steps when the first window is dirty. */
export const MOVE_STEP_SECONDS = 0.5;

/**
 * The black stretches in blackdetect's log, in seconds.
 * `black_start:39.5 black_end:41 black_duration:1.5`
 * @param {string} text @returns {{ start: number, end: number, duration: number }[]}
 */
export function parseBlackdetect(text) {
  const out = [];
  const re = /black_start:\s*([\d.]+)\s+black_end:\s*([\d.]+)\s+black_duration:\s*([\d.]+)/g;
  let m;
  while ((m = re.exec(String(text ?? "")))) {
    const start = Number(m[1]);
    const end = Number(m[2]);
    const duration = Number(m[3]);
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) out.push({ start, end, duration: Number.isFinite(duration) ? duration : end - start });
  }
  return out;
}

/**
 * The frames' own brightness from `metadata=print:file=-` (signalstats YAVG), and where each came from.
 * @param {string} text @returns {{ t: number, luma: number }[]}
 */
export function parseLuma(text) {
  /** @type {{ t: number, luma: number }[]} */
  const out = [];
  /** @type {{ t: number, luma: number } | null} */
  let cur = null;
  for (const line of String(text ?? "").split("\n")) {
    const t = /pts_time:([\d.]+)/.exec(line);
    if (t) { if (cur) out.push(cur); cur = { t: Number(t[1]), luma: NaN }; continue; }
    const y = /signalstats\.YAVG=([\d.]+)/.exec(line) ?? /lavfi\.signalstats\.YAVG=([\d.]+)/.exec(line);
    if (y && cur) cur.luma = Number(y[1]);
  }
  if (cur) out.push(cur);
  return out.filter((f) => Number.isFinite(f.luma));
}

/** The share of probed frames that are black picture. @param {{ luma: number }[]} frames @param {number} [darkLuma] */
export function darkShare(frames, darkLuma = DARK_LUMA) {
  const usable = (frames ?? []).filter((f) => Number.isFinite(f.luma));
  if (!usable.length) return null;
  return usable.filter((f) => f.luma < darkLuma).length / usable.length;
}

/** Whether a black stretch overlaps the window [start, start + need). @param {{ start: number, end: number }[]} regions */
export function blackInWindow(regions, start, need) {
  const end = start + Math.max(0, need);
  return (regions ?? []).filter((r) => r.end > start - 1e-6 && r.start < end + 1e-6 && r.end - r.start >= BLACK_MIN_SECONDS);
}

/**
 * Why a window cannot be used, or "" when it is clean. Pure: the same rule the renderer applies.
 * @param {{ regions: { start: number, end: number }[], frames?: { t: number, luma: number }[], duration?: number | null }} probe
 * @param {number} start @param {number} need
 */
export function windowProblem(probe, start, need) {
  const inside = blackInWindow(probe?.regions ?? [], start, need);
  if (inside.length) return `${inside.length} black stretch${inside.length === 1 ? "" : "es"} inside the window (starts ${inside[0].start.toFixed(2)} s in the clip)`;
  const share = darkShare((probe?.frames ?? []).filter((f) => f.t >= start - 0.05 && f.t < start + need));
  if (share !== null && share > 0.25) return `${Math.round(share * 100)} % of the window's frames are black picture`;
  return "";
}

/**
 * The cleanest start for a shot, at or after `from`: the first window with no black, else the window with
 * the least black. Pure, so the decision is tested without ffmpeg.
 * @param {{ regions: { start: number, end: number }[], frames?: { t: number, luma: number }[], duration?: number | null, span?: number | null }} probe
 * @param {{ from: number, need: number, step?: number, limit?: number }} o
 * @returns {{ start: number, moved: boolean, clean: boolean, problem: string, tried: number }}
 */
export function planStart(probe, o) {
  const from = Math.max(0, Number(o.from) || 0);
  const need = Math.max(0.1, Number(o.need) || 0.1);
  const step = Math.max(0.05, Number(o.step ?? MOVE_STEP_SECONDS));
  const limit = Number.isFinite(Number(o.limit)) ? Number(o.limit) : SEARCH_AHEAD_SECONDS;
  const duration = Number(probe?.duration);
  const span = Number(probe?.span);
  // The search may not walk past what was actually probed: a window after the probe's end is unverified,
  // and an unverified window is not a clean one.
  const reach = Number.isFinite(duration) && duration > need ? duration - need : Number.isFinite(span) && span > need ? span - need : from + limit;
  const last = Math.min(from + limit, reach);
  let best = { start: from, clean: false, problem: windowProblem(probe, from, need), dark: Infinity };
  let tried = 0;
  for (let start = from; start <= Math.min(last, from + limit) + 1e-6; start += step) {
    tried += 1;
    const problem = windowProblem(probe, start, need);
    if (!problem) return { start: Math.round(start * 100) / 100, moved: start > from + 1e-6, clean: true, problem: "", tried };
    const inside = blackInWindow(probe?.regions ?? [], start, need).reduce((n, r) => n + (Math.min(r.end, start + need) - Math.max(r.start, start)), 0);
    if (inside < best.dark) best = { start: Math.round(start * 100) / 100, clean: false, problem, dark: inside };
  }
  return { start: best.start, moved: best.start > from + 1e-6, clean: false, problem: best.problem, tried };
}

