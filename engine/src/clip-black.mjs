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

/**
 * A clip window whose median brightness (signalstats YAVG, 16 is black) is under this is mostly night: a dark sky around one
 * light. The finished film reads it as a picture that fills half the frame, black stretches and a "glitch" at each flash of
 * the beam (test film 7, 17 Dec: three Pixabay night lighthouse clips). A ranked spare takes its place when there is one.
 */
export const NIGHT_LUMA = 40;

/** Whether a measured window is too dark to read as a picture. Unmeasured is never too dark. @param {number | null | undefined} luma */
export function tooDark(luma) {
  return luma !== null && luma !== undefined && Number.isFinite(Number(luma)) && Number(luma) < NIGHT_LUMA;
}

/**
 * A still that is almost all black: mean luma under NIGHT_LUMA and even its brighter tenth (YHIGH, the 90th percentile) dark, so no lit
 * part carries it (an unexposed film-negative frame with only dust and the edge print). A night photograph with lamps or a bright sky
 * has a high 90th percentile and is not this. Unmeasured is never dark. @param {{ luma?: number, high?: number } | null | undefined} f
 */
export function darkStill(f) {
  const high = Number(f?.high);
  return tooDark(f?.luma) && Number.isFinite(high) && high < 70;
}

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
  /** @type {{ t: number, luma: number, low?: number, high?: number, min?: number, max?: number, dif?: number, sat?: number, satHigh?: number }[]} */
  const out = [];
  /** @type {any} */
  let cur = null;
  // The spread of the frame's luma (signalstats YLOW/YHIGH = 10th/90th percentile, YMIN/YMAX, YDIF = change
  // from the frame before): what tells a text slate from a picture (see isSlateFrame).
  // SATAVG/SATHIGH: how coloured the frame is, which tells a toned (sepia) black-and-white print from a colour photo (isToned).
  const extra = { YLOW: "low", YHIGH: "high", YMIN: "min", YMAX: "max", YDIF: "dif", SATAVG: "sat", SATHIGH: "satHigh" };
  for (const line of String(text ?? "").split("\n")) {
    const t = /pts_time:([\d.]+)/.exec(line);
    if (t) { if (cur) out.push(cur); cur = { t: Number(t[1]), luma: NaN }; continue; }
    const y = /signalstats\.YAVG=([\d.]+)/.exec(line);
    if (y && cur) { cur.luma = Number(y[1]); continue; }
    const m = /signalstats\.(YLOW|YHIGH|YMIN|YMAX|YDIF|SATAVG|SATHIGH)=([\d.]+)/.exec(line);
    if (m && cur) cur[extra[m[1]]] = Number(m[2]);
  }
  if (cur) out.push(cur);
  return out.filter((f) => Number.isFinite(f.luma));
}

/**
 * A black-and-white print, plain or toned (sepia, cyanotype): every pixel carries little colour. Shown as neutral black and
 * white, so its tint never sits as a colour cast against the film's grade (test film 6, 17 Dec: four archive photos blocked
 * as "warmer/redder than the rest"). A colour photograph keeps its colour. Unmeasured is never toned.
 * @param {{ sat?: number, satHigh?: number } | null | undefined} f one frame from parseLuma
 */
export function isToned(f) {
  const sat = Number(f?.sat), high = Number(f?.satHigh);
  return Number.isFinite(sat) && Number.isFinite(high) && sat < 25 && high < 36;
}

/**
 * The most colour a one-tint print keeps once its tint is taken away (0-128 scale). Measured on the stills of two real films and
 * the St. Francis and Johnstown banks (23 Dec 2026): black-and-white prints 0-1.2, sepia prints 1.5-2.1, 107 colour photographs 2.3 and up.
 */
export const ONE_TINT = 2.2;

/**
 * How much colour a picture has besides one tint. A sepia print is brown everywhere, only stronger or weaker with its light, so its
 * colour follows from its brightness; a photograph's does not (a muddy river under a blue sky). Little colour alone cannot tell them
 * apart: `isToned` called 76 of those 107 colour photographs prints, and pictures of 2016 were drawn black and white.
 * @param {Uint8Array | Buffer} rgb a small copy of the picture, 3 bytes a pixel @returns {number} NaN when there is nothing to read
 */
export function colourBesidesTint(rgb) {
  /** @type {number[][]} */
  let px = [];
  for (let i = 0; i + 2 < (rgb?.length ?? 0); i += 3) {
    const y = 0.299 * rgb[i] + 0.587 * rgb[i + 1] + 0.114 * rgb[i + 2];
    px.push([y / 255, (rgb[i + 2] - y) * 0.564, (rgb[i] - y) * 0.713]);
  }
  // Pure white and black carry no tint, so they say nothing about it.
  const mid = px.filter(([y]) => y > 16 / 255 && y < 240 / 255);
  if (mid.length >= 200) px = mid;
  if (px.length < 16) return NaN;
  const off = [1, 2].map((c) => besidesCurve(px.map((p) => p[0]), px.map((p) => p[c])));
  return px.reduce((n, _, i) => n + Math.hypot(off[0][i], off[1][i]), 0) / px.length;
}

/** A print's colour is weak (under this, 95 % of its pixels) or warm. Measured 24 Dec 2026: scans up to 9.8, blue and green photographs 10 and up. */
export const PRINT_CHROMA = 10;

/**
 * Whether the picture's colour can be a print's at all: faint, or warm like sepia. A sea seen from the air is blue all over and
 * follows its light like a tint does, so `colourBesidesTint` alone took it for a print (Deepwater film 711: 14 colour
 * photographs counted as prints).
 * @param {Uint8Array | Buffer} rgb a small copy of the picture, 3 bytes a pixel
 */
export function printTint(rgb) {
  const chroma = [];
  let cb = 0, cr = 0;
  for (let i = 0; i + 2 < (rgb?.length ?? 0); i += 3) {
    const y = 0.299 * rgb[i] + 0.587 * rgb[i + 1] + 0.114 * rgb[i + 2];
    const u = (rgb[i + 2] - y) * 0.564, v = (rgb[i] - y) * 0.713;
    cb += u;
    cr += v;
    chroma.push(Math.hypot(u, v));
  }
  chroma.sort((a, b) => a - b);
  return (chroma[Math.floor(chroma.length * 0.95)] ?? 0) < PRINT_CHROMA || (cr > 0 && cb < 0);
}

/** What is left of `c` after the best curve a + by + dy² through it. @param {number[]} y @param {number[]} c @returns {number[]} */
function besidesCurve(y, c) {
  const rows = [0, 1, 2].map((i) => [...[0, 1, 2].map((j) => y.reduce((n, v) => n + v ** (i + j), 0) + (i === j ? 1e-9 : 0)), y.reduce((n, v, k) => n + v ** i * c[k], 0)]);
  for (let i = 0; i < 3; i += 1) {
    const best = [i, i + 1, i + 2].filter((r) => r < 3).sort((a, b) => Math.abs(rows[b][i]) - Math.abs(rows[a][i]))[0];
    [rows[i], rows[best]] = [rows[best], rows[i]];
    for (let r = 0; r < 3; r += 1) if (r !== i) { const f = rows[r][i] / rows[i][i]; for (let k = i; k < 4; k += 1) rows[r][k] -= f * rows[i][k]; }
  }
  const [a, b, d] = rows.map((r, i) => r[3] / r[i]);
  return c.map((v, k) => v - (a + b * y[k] + d * y[k] * y[k]));
}

/**
 * A text slate, not a picture (film 477c6f27, Hyatt: ~20 shots were the opening slates of DVIDS b-roll videos,
 * white words on black, "Key Bridge Response 2024 b-roll / Salvage crews use hydraulic shears ..."). A slate is
 * one flat ground (90 % of its pixels within a few luma steps of each other) broken only by thin lettering far
 * brighter (or darker) than the ground. A night scene has mid tones. (Frame-to-frame change, YDIF, is not
 * used: a compressed static slate reads 7-9 on it, as much as slow footage.)
 * Needs the spread readings; a frame without them is never called a slate.
 * @param {{ luma: number, low?: number, high?: number, min?: number, max?: number, dif?: number }} f
 */
export function isSlateFrame(f) {
  const { low, high, min, max } = f ?? {};
  if (![low, high, min, max].every(Number.isFinite)) return false;
  const flat = high - low <= SLATE.flat;
  const letters = max - high >= SLATE.letters || low - min >= SLATE.letters;
  return flat && letters;
}

/** The slate rule's numbers (8-bit luma): ground spread, lettering contrast. */
export const SLATE = Object.freeze({ flat: 10, letters: 100, paper: 200 });

/** The share of probed frames that are text slates. @param {any[]} frames */
export function slateShare(frames) {
  const usable = (frames ?? []).filter((f) => Number.isFinite(f?.luma));
  if (!usable.length) return null;
  return usable.filter(isSlateFrame).length / usable.length;
}

/**
 * The same question of a still. On a light ground, thin dark lines are a drawing, a map or a plate of a report, not a video's
 * title card: Old River run 53158469078 threw out five engineering drawings as "text slates", held one picture twice and
 * blocked the film. A still is a slate only when its ground is dark or mid.
 * @param {any[]} frames
 */
export function stillSlateShare(frames) {
  return slateShare((frames ?? []).map((f) => (Number(f?.low) >= SLATE.paper ? { ...f, max: f.low, min: f.low } : f)));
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
  const slates = slateShare((probe?.frames ?? []).filter((f) => f.t >= start - 0.05 && f.t < start + need));
  if (slates !== null && slates > 0.05) return `${Math.round(slates * 100)} % of the window's frames are a text slate, not a picture`;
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
  // The window asked for is judged itself even when it ends a hair past what was probed: a clip's length less the shot's,
  // rounded to a hundredth, can land above `reach`, and no window was tried at all. Deepwater run 51662354523 refused two
  // clean opening clips that way, with an empty reason, and held one still for 10 seconds instead.
  if (!best.problem && from <= reach + 0.05) return { start: Math.round(from * 100) / 100, moved: false, clean: true, problem: "", tried: 1 };
  if (!best.problem) best.problem = "the window runs past the end of the clip";
  for (let start = from; start <= Math.min(last, from + limit) + 1e-6; start += step) {
    tried += 1;
    const problem = windowProblem(probe, start, need);
    if (!problem) return { start: Math.round(start * 100) / 100, moved: start > from + 1e-6, clean: true, problem: "", tried };
    const inside = blackInWindow(probe?.regions ?? [], start, need).reduce((n, r) => n + (Math.min(r.end, start + need) - Math.max(r.start, start)), 0);
    if (inside < best.dark) best = { start: Math.round(start * 100) / 100, clean: false, problem, dark: inside };
  }
  return { start: best.start, moved: best.start > from + 1e-6, clean: false, problem: best.problem, tried };
}

