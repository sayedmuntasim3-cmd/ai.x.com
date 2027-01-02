/**
 * Picture taste (owner's note on the Apollo 11 voice film e0b87efb, 28 Nov 2026): a film passed the gate with its
 * pictures small inside black, in tilted white "polaroid" borders, the same moon mosaic six times in a row, a TV
 * logo in the corner and white text on an empty black card. The gate was blind to all of it.
 *
 * Pure measuring on small gray pictures (Uint8Array, one byte per pixel), plus two thin ffmpeg readers:
 *   - contentBox       the real picture inside black / white borders and the jagged black of a stitched mosaic
 *   - framePlan        how a picture of that shape fills a 16:9 frame (cover, pan across, pan down, blur-fill)
 *   - dHash / hamming  a perceptual hash, to find the same picture twice
 *   - cornerLogo       a static high-contrast patch in a corner across the frames of a clip
 *   - logoSource       a broadcaster named in a record's own metadata
 *   - measureTaste     the finished master, shot by shot: filled share, hash, logo, text on black
 */
import { wearRecord } from "../engine/src/credit-chips.mjs";
import { heldFootage, quotedComment } from "../engine/src/split-shots.mjs";
import { spawn } from "node:child_process";
import { LETTERBOX_LOOKS } from "./look.mjs";
import { logoSource, unmarkedStock } from "../engine/src/logo-source.mjs";
import { WINDOW_GAP, sourceWindow } from "../engine/src/footage-variety.mjs";
import { pictureKeys } from "../engine/src/picture-identity.mjs";

export { logoSource };

/** A pixel this dark (or this light) at the picture's edge is border, not picture. */
export const VOID_BLACK = 18;
export const VOID_WHITE = 245;
/** A shot must fill at least this share of the frame with picture (the gate blocks below it). */
export const MIN_FILLED = 0.85;
/**
 * Two shots of DIFFERENT files whose perceptual hashes (of the master's middle frame) are this close show the same picture.
 * Measured on selftest=teton (run 50536700611, 441 pairs at the old 10 bits): pairs of one and the same file sat at 0-5 bits
 * in 53 of 70 cases, while pairs of different files piled up at 6-10 bits (333 of 371: water, mud and sky clips with the
 * same layout). Those were "repeats" only to a 9x8 hash, and the auto-fix re-picked the later shot of each. The same file
 * twice is a repeat whatever the bits (its address says so).
 */
export const SAME_PICTURE_BITS = 6;
/**
 * Two DIFFERENT files whose records (source page, archive number, title: engine/src/picture-identity.mjs) name two different
 * pictures need a closer hash to count: selftest=teton run 50668837745 called nine different photos one picture at 5-6 bits
 * (Jackson Lake Dam, Snake River Gateways, a Pit 4 diversion dam, two river videos), while each different-file pair at 0-1
 * bits was a Commons photo and the bank's copy of it, which the records now name as one.
 */
export const OTHER_RECORD_BITS = 3;
/**
 * What a hash alone says is checked on the pictures themselves (sameSight). Measured on Deepwater 51662354523 and Johnstown
 * 51658502740 (25 Dec 2026), every pair looked at by eye: the film's own vignette is darker at both sides, so every flat
 * picture (sea, haze, a page of text) hashed like every other, 62 of 137 Deepwater "repeats". Two different photographs
 * scored at most 0.33 here; one photograph twice (two files, two crops, a locator drawn on one) at least 0.93.
 */
export const SAME_SIGHT = 0.6;

/** The cut chooser refuses a picture this close to one it already used (looser than the gate: it must also catch crops). */
export const NEAR_COPY_BITS = 14;

/**
 * The pixels that are border: dark or white, and joined to the picture's edge through other such pixels.
 * @param {Uint8Array} gray @param {number} w @param {number} h
 */
export function voidMask(gray, w, h) {
  const mask = new Uint8Array(w * h);
  // Border is flat: a letterbox bar or a paper border has no texture, while dark footage (a night launch, black space) is noisy.
  // Video black is 16 (limited range), so the black limit has a little room.
  const is = (/** @type {number} */ i) => {
    const g = gray[i];
    if (g > VOID_BLACK && g < VOID_WHITE) return false;
    const x = i % w, y = (i - x) / w;
    // At least five of its eight neighbours are the same flat tone (an edge pixel of a bar has five).
    let same = 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (!dx && !dy) continue;
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) { same += 1; continue; }
      if (Math.abs(gray[yy * w + xx] - g) <= 2) same += 1;
    }
    return same >= 5;
  };
  /** @type {number[]} */
  const stack = [];
  const push = (/** @type {number} */ i) => { if (!mask[i] && is(i)) { mask[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x += 1) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y += 1) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const i = /** @type {number} */ (stack.pop());
    const x = i % w, y = (i - x) / w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (y > 0) push(i - w);
    if (y < h - 1) push(i + w);
  }
  // The rim: a dark or white pixel touching border is border too (a bar's edge pixel has texture on one side).
  const rim = [];
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i] || (gray[i] > VOID_BLACK && gray[i] < VOID_WHITE)) continue;
    const x = i % w, y = (i - x) / w;
    for (let dy = -1; dy <= 1 && !mask[i]; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && mask[yy * w + xx]) { rim.push(i); break; }
    }
  }
  for (const i of rim) mask[i] = 1;
  return mask;
}

/** A drawn border (bars, a black ground, a white card) is one level; this share of its dark pixels must sit on it. */
const FLAT_GROUND = 0.9;

/**
 * Whether the border mask is a border somebody drew, not the dark of a night picture. Measured on the frames of
 * Deepwater run 51662354523: a satellite strip's black ground sat 97 % on one level; a night rescue, a gas flare, a man at
 * a screen and a bottle on a navy cloth, all called "unfilled" or "tilted", 23-76 %. Black bars in pairs count whatever
 * lies between them. A white border is not asked: nothing here misread one. Pure.
 * @param {Uint8Array} gray @param {Uint8Array} mask @param {number} w @param {number} h
 */
export function drawnBorder(gray, mask, w, h) {
  const levels = new Uint32Array(256);
  let dark = 0, all = 0;
  for (let i = 0; i < mask.length; i += 1) {
    if (!mask[i]) continue;
    all += 1;
    if (gray[i] <= VOID_BLACK) { dark += 1; levels[gray[i]] += 1; }
  }
  if (dark * 2 < all) return true;
  let mode = 0;
  for (let g = 1; g <= VOID_BLACK; g += 1) if (levels[g] > levels[mode]) mode = g;
  if (levels[mode] + (levels[mode - 1] ?? 0) + (levels[mode + 1] ?? 0) >= dark * FLAT_GROUND) return true;
  // Bars: at least 3 % of the frame, solid at one level, on both of two opposite sides.
  const solid = (/** @type {number} */ lines, /** @type {number} */ long, /** @type {(line: number, k: number) => number} */ at) => {
    const level = gray[at(0, 0)];
    if (level > VOID_BLACK) return false;
    for (let l = 0; l < Math.ceil(lines * 0.03); l += 1) for (let k = 0; k < long; k += 1) if (Math.abs(gray[at(l, k)] - level) > 1) return false;
    return true;
  };
  return (solid(w, h, (l, k) => k * w + l) && solid(w, h, (l, k) => k * w + w - 1 - l))
    || (solid(h, w, (l, k) => l * w + k) && solid(h, w, (l, k) => (h - 1 - l) * w + k));
}

/** Share of border pixels in a picture (0 = all picture). @param {Uint8Array} gray @param {number} w @param {number} h */
export function voidShare(gray, w, h) {
  const m = voidMask(gray, w, h);
  let n = 0;
  for (let i = 0; i < m.length; i += 1) n += m[i];
  return n / m.length;
}

/**
 * Whether any trimmed side of a content box is a straight border edge: along that side, at least half of the lines
 * reach the same depth of border (within a pixel). A letterbox bar does; a night sky's horizon does not. Pure.
 * @param {Uint8Array} mask @param {number} w @param {number} h @param {{ x0: number, y0: number, x1: number, y1: number }} b
 */
export function straightSide(mask, w, h, b) {
  /** @param {number} lines @param {number} reach @param {(line: number, k: number) => number} at */
  const straight = (lines, reach, at) => {
    /** @type {Map<number, number>} */
    const seen = new Map();
    for (let l = 0; l < lines; l += 1) {
      let d = 0;
      while (d < reach && mask[at(l, d)]) d += 1;
      seen.set(d, (seen.get(d) ?? 0) + 1);
    }
    let best = 0;
    for (const [d] of seen) if (d > 0) best = Math.max(best, (seen.get(d - 1) ?? 0) + (seen.get(d) ?? 0) + (seen.get(d + 1) ?? 0));
    return best / lines >= 0.5;
  };
  if (b.y0 > 0 && straight(w, h, (x, d) => d * w + x)) return true;
  if (b.y1 < h && straight(w, h, (x, d) => (h - 1 - d) * w + x)) return true;
  if (b.x0 > 0 && straight(h, w, (y, d) => y * w + d)) return true;
  if (b.x1 < w && straight(h, w, (y, d) => y * w + (w - 1 - d))) return true;
  return false;
}

/** A side's trim may exceed its straight band by this many pixels (of a 128-256 px measuring frame). */
const BAND_SLACK = 2;

/**
 * Whether the bands are a border somebody drew: two opposite ones of one tone (both white or both dark), or one that
 * keeps its depth on 95 % of its lines. Pure.
 * @param {Uint8Array} gray @param {Uint8Array} mask @param {number} w @param {number} h @param {{ top: number, bottom: number, left: number, right: number }} band
 */
export function drawnSides(gray, mask, w, h, band) {
  const sides = {
    top: { lines: w, reach: h, at: (/** @type {number} */ x, /** @type {number} */ d) => d * w + x },
    bottom: { lines: w, reach: h, at: (/** @type {number} */ x, /** @type {number} */ d) => (h - 1 - d) * w + x },
    left: { lines: h, reach: w, at: (/** @type {number} */ y, /** @type {number} */ d) => y * w + d },
    right: { lines: h, reach: w, at: (/** @type {number} */ y, /** @type {number} */ d) => y * w + (w - 1 - d) },
  };
  const white = (/** @type {keyof typeof sides} */ name) => {
    const s = sides[name];
    let light = 0, all = 0;
    for (let l = 0; l < s.lines; l += 1) if (mask[s.at(l, 0)]) { all += 1; if (gray[s.at(l, 0)] >= VOID_WHITE) light += 1; }
    return light * 2 > all;
  };
  const ruled = (/** @type {keyof typeof sides} */ name) => {
    const s = sides[name], depths = [];
    for (let l = 0; l < s.lines; l += 1) { let d = 0; while (d < s.reach && mask[s.at(l, d)]) d += 1; depths.push(d); }
    const mid = [...depths].sort((a, b) => a - b)[depths.length >> 1];
    return mid > 0 && depths.filter((d) => Math.abs(d - mid) <= 1).length >= depths.length * 0.95;
  };
  for (const [a, b] of /** @type {const} */ ([["left", "right"], ["top", "bottom"]])) if (band[a] && band[b] && white(a) === white(b)) return true;
  return /** @type {const} */ (["top", "bottom", "left", "right"]).some((name) => band[name] && ruled(name));
}

/**
 * How deep a straight border band runs on each side: the commonest depth of the border mask along that side (within a pixel),
 * or 0 when fewer than half of the lines agree and few touch the border at all (a patch of shadow, a wandering horizon), or Infinity
 * for a ragged edge that borders almost every line (a stitched mosaic). Pure.
 * @param {Uint8Array} mask @param {number} w @param {number} h
 * @returns {{ top: number, bottom: number, left: number, right: number }}
 */
export function bandDepths(mask, w, h) {
  /** @param {number} lines @param {number} reach @param {(line: number, k: number) => number} at */
  const depth = (lines, reach, at) => {
    /** @type {Map<number, number>} */
    const seen = new Map();
    for (let l = 0; l < lines; l += 1) {
      let d = 0;
      while (d < reach && mask[at(l, d)]) d += 1;
      seen.set(d, (seen.get(d) ?? 0) + 1);
    }
    let best = 0, bestN = 0, touching = 0;
    for (const [d, n0] of seen) { if (d > 0) touching += n0; const n = (seen.get(d - 1) ?? 0) + (seen.get(d) ?? 0) + (seen.get(d + 1) ?? 0); if (d > 0 && n > bestN) { best = d; bestN = n; } }
    // A straight band: its depth. A jagged edge that borders nearly every line (a stitched mosaic): no limit. Patches touching a few lines: 0.
    if (bestN / lines >= 0.5) return best + 1;
    return touching / lines >= 0.8 ? Infinity : 0;
  };
  return {
    top: depth(w, h, (x, d) => d * w + x), bottom: depth(w, h, (x, d) => (h - 1 - d) * w + x),
    left: depth(h, w, (y, d) => y * w + d), right: depth(h, w, (y, d) => y * w + (w - 1 - d)),
  };
}

/**
 * The real picture inside its borders, as the largest box with (almost) no border in it, in fractions of the whole
 * picture: starts at the bounding box of the non-border pixels and sheds the edge strip with the most border until
 * the box is clean. A picture with no border keeps the whole frame. When the box would shrink under a third of the
 * picture (a night scene, a blown-out sky) the picture is not trimmed at all: that dark or light is its content.
 * @param {Uint8Array} gray @param {number} w @param {number} h @param {{ clean?: number, floor?: number }} [o]
 * @returns {{ x: number, y: number, w: number, h: number, trimmed: boolean, void: number }}
 */
export function contentBox(gray, w, h, o = {}) {
  const clean = o.clean ?? 0.004;
  const floor = o.floor ?? 0.15;
  const mask = voidMask(gray, w, h);
  let total = 0;
  for (let i = 0; i < mask.length; i += 1) total += mask[i];
  const whole = { x: 0, y: 0, w: 1, h: 1, trimmed: false, void: total / (w * h) };
  if (total / (w * h) < 0.01) return whole;
  // Summed-area table of the border mask, to count border inside any box in O(1).
  const sat = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) { row += mask[y * w + x]; sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row; }
  }
  const count = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1) => (x1 <= x0 || y1 <= y0 ? 0 : sat[y1 * (w + 1) + x1] - sat[y0 * (w + 1) + x1] - sat[y1 * (w + 1) + x0] + sat[y0 * (w + 1) + x0]);
  let x0 = 0, y0 = 0, x1 = w, y1 = h;
  // The bounding box of the non-border pixels first.
  while (y0 < y1 && count(0, y0, w, y0 + 1) === w) y0 += 1;
  while (y1 > y0 && count(0, y1 - 1, w, y1) === w) y1 -= 1;
  while (x0 < x1 && count(x0, 0, x0 + 1, h) === h) x0 += 1;
  while (x1 > x0 && count(x1 - 1, 0, x1, h) === h) x1 -= 1;
  const area = () => (x1 - x0) * (y1 - y0);
  while (area() > 0 && count(x0, y0, x1, y1) / area() > clean && area() / (w * h) > floor) {
    const bw = x1 - x0, bh = y1 - y0;
    const density = [count(x0, y0, x0 + 1, y1) / bh, count(x1 - 1, y0, x1, y1) / bh, count(x0, y0, x1, y0 + 1) / bw, count(x0, y1 - 1, x1, y1) / bw];
    const worst = density.indexOf(Math.max(...density));
    if (worst === 0) x0 += 1; else if (worst === 1) x1 -= 1; else if (worst === 2) y0 += 1; else y1 -= 1;
  }
  if (area() / (w * h) <= floor) return whole;
  // A bar or a paper border ends on a straight line; a flat night sky or a dark sea ends on a horizon that wanders. Test
  // film 9 (17 Dec): three night lighthouse clips read as "fills 61-74% of the frame" and were swapped and marked down.
  if (!straightSide(mask, w, h, { x0, y0, x1, y1 })) return whole;
  // W3 round 2: a side is trimmed only as deep as its own straight band. Dark shadow, black water or a vignette that merely touches
  // the picture's edge made the shedding loop above cut a quarter of a full-frame archive photograph away (run 50332059096: SC0002-2,
  // SC0005-1 and 20 more were "unfilled" at 27-74 % though the frames fill the picture). Only a bar or a paper border is a band.
  const band = bandDepths(mask, w, h);
  // A border somebody drew has a partner of the same tone on the opposite side (bars, paper margins), or, alone, is ruled
  // straight across (a caption strip). One flat side with a broken edge is the picture's own white sky or dark water
  // (2 Jan 2027: the frame rule refused 101 of 732 bank photographs, the damaged blowout preventer, the robot's screen
  // and the Old River structure itself among them; of 20 looked at, nearly all were whole).
  if (!drawnSides(gray, mask, w, h, band)) return whole;
  x0 = Math.min(x0, band.left + BAND_SLACK); y0 = Math.min(y0, band.top + BAND_SLACK);
  x1 = Math.max(x1, w - band.right - BAND_SLACK); y1 = Math.max(y1, h - band.bottom - BAND_SLACK);
  const box = { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h, trimmed: x0 > 0 || y0 > 0 || x1 < w || y1 < h, void: total / (w * h) };
  return box;
}

/**
 * A tilted satellite strip: the picture lies slanted on pure black, so black wedges stand at two or more corners and no
 * crop of bars removes them (NASA ASTER pictures, Deepwater film 711). A night photograph's black is noisy and is not
 * two flat wedges whose width changes from line to line.
 * @param {Uint8Array} gray @param {number} w @param {number} h
 */
export function tiltedStrip(gray, w, h) {
  let black = 0;
  for (let i = 0; i < gray.length; i += 1) if (gray[i] <= 4) black += 1;
  if (black / gray.length < 0.12 || black / gray.length > 0.65) return false;
  // How far the black reaches in from a side, on a line near the top and on one near the bottom.
  const reach = (/** @type {number} */ y, /** @type {boolean} */ right) => {
    let n = 0;
    while (n < w && gray[y * w + (right ? w - 1 - n : n)] <= 4) n += 1;
    return n / w;
  };
  const top = Math.round(h * 0.08), mid = Math.round(h * 0.5), bottom = Math.round(h * 0.92);
  // A slanted edge: the reach changes steadily from top to bottom; a bar's does not.
  const slanted = [false, true].filter((right) => {
    const [a, b, c] = [reach(top, right), reach(mid, right), reach(bottom, right)];
    return Math.abs(a - c) >= 0.06 && Math.max(a, c) >= 0.1 && b >= Math.min(a, c) && b <= Math.max(a, c);
  });
  if (slanted.length === 2) return true;
  // A straight wedge in a corner: the reach shrinks evenly going away from the corner. A round light on black bends it.
  const wedges = [false, true].flatMap((right) => [false, true].filter((low) => {
    const [a, b, c] = [0.04, 0.2, 0.36].map((k) => reach(Math.round((low ? 1 - k : k) * (h - 1)), right));
    return a >= 0.1 && a < 0.9 && a - c >= 0.06 && b <= a && b >= c && Math.abs(b - (a + c) / 2) <= 0.015;
  }));
  return wedges.length >= 2;
}

/**
 * A photograph scanned on its archive card: a flat dark mount all round, pale paper on it with handwriting and a typed
 * caption, the photograph inside (Teton, Bureau of Reclamation scans: "CN 549-147-4491" stood on screen). Returns the
 * photograph's box in fractions of the scan, or null for anything that is not clearly such a card.
 * @param {Uint8Array} gray @param {number} w @param {number} h
 * @returns {{ x: number, y: number, w: number, h: number } | null}
 */
export function mountedPrint(gray, w, h) {
  const rim = Math.max(1, Math.round(Math.min(w, h) * 0.015));
  const sides = [
    (/** @type {number} */ i, /** @type {number} */ d) => gray[d * w + i], (i, d) => gray[(h - 1 - d) * w + i],
    (i, d) => gray[i * w + d], (i, d) => gray[i * w + w - 1 - d],
  ].map((at, s) => {
    const out = [];
    for (let d = 0; d < rim; d += 1) for (let i = 0; i < (s < 2 ? w : h); i += 1) out.push(at(i, d));
    return out;
  });
  const lower = [...sides[1], ...sides[2], ...sides[3]].sort((a, b) => a - b);
  const tone = lower[Math.floor(lower.length / 2)];
  if (!(tone >= 20 && tone <= 110)) return null; // black is a border contentBox already trims; a light side is sky or paper
  const mount = (/** @type {number} */ v) => Math.abs(v - tone) <= 18;
  // Three sides: the fourth may carry binder holes or the scanner's white edge (the Teton cards' top).
  if (sides.filter((px) => px.filter(mount).length / px.length >= 0.75).length < 3) return null;
  const paper = (/** @type {number} */ v) => v >= 228; // cream and white card; a pale sky or flood water stays under it
  if (gray.filter(paper).length / gray.length < 0.08) return null;
  // The longest run of lines that are mostly photograph, first down, then across, then down again inside those columns.
  const run = (/** @type {number} */ n, /** @type {(i: number) => number} */ share) => {
    let best = [0, 0], from = -1;
    for (let i = 0; i <= n; i += 1) {
      if (i < n && share(i) >= 0.45) { if (from < 0) from = i; continue; }
      if (from >= 0 && i - from > best[1] - best[0]) best = [from, i];
      from = -1;
    }
    return best;
  };
  // A tighter tone than the sides': the mount is flat, and the dark streets of the photograph are not the mount.
  const photo = (/** @type {number} */ x, /** @type {number} */ y) => Math.abs(gray[y * w + x] - tone) > 7 && !paper(gray[y * w + x]);
  const share = (/** @type {number} */ a, /** @type {number} */ b, /** @type {(i: number) => boolean} */ is) => { let n = 0; for (let i = a; i < b; i += 1) if (is(i)) n += 1; return b > a ? n / (b - a) : 0; };
  let [y0, y1] = run(h, (y) => share(0, w, (x) => photo(x, y)));
  const [x0, x1] = run(w, (x) => share(y0, y1, (y) => photo(x, y)));
  [y0, y1] = run(h, (y) => share(x0, x1, (x) => photo(x, y)));
  const box = { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h };
  // Too small to be the card's photograph, or so large that there is no card to take away.
  return box.w * box.h >= 0.2 && box.w * box.h <= 0.8 ? box : null;
}

/**
 * How a picture of this shape fills the frame, with no black and no border:
 *   cover      its shape is near the frame's: scale up and crop (a camera's crop), toward the subject
 *   pan-across a very wide panorama: full height, a slow pan across its width
 *   pan-down   a tall portrait: full width, a slow pan down part of its height
 *   blur-fill  the content is too small to fill the frame sharply: the last resort, over a blurred copy of itself
 * @param {{ width: number, height: number }} content the content box in pixels @param {number} frameAspect @param {{ minWidth?: number }} [o]
 * @returns {{ mode: "cover" | "pan-across" | "pan-down" | "blur-fill", ratio: number }}
 */
export function framePlan(content, frameAspect, o = {}) {
  const ratio = content.width / content.height / frameAspect;
  if (content.width < (o.minWidth ?? 320) || content.height < 180) return { mode: "blur-fill", ratio };
  if (ratio > 1.7) return { mode: "pan-across", ratio };
  if (ratio < 0.6) return { mode: "pan-down", ratio };
  return { mode: "cover", ratio };
}

const NOT_A_NAME = /\b(dam|river|valley|canyon|creek|lake|bay|city|town|county|street|road|bridge|tunnel|tower|building|house|station|plant|school|company|railroad|track|tracks|aqueduct|reservoir|structure|section|fountain|memorial|power|san|santa|saint|los|new|fort|mount)\b/i;
/** Does the picture's own title say it is a picture of a person ("William Mulholland, 1924", "Portrait of ...")? @param {unknown} title */
export function showsPerson(title) {
  const t = String(title ?? "").trim();
  if (/\bportrait\b/i.test(t)) return true;
  const name = /^(?:(?:Dr|Mr|Mrs|Miss|Gen|Col|Capt|Prof)\.? )?\p{Lu}\p{Ll}+(?: \p{Lu}\.)?(?: \p{Lu}[\p{L}'’-]+){1,2}(?=$|[,;(]| \p{Ll})/u.exec(t);
  return Boolean(name && !NOT_A_NAME.test(name[0]));
}

/**
 * Where the subject is, as the centre of the picture's detail (gradient energy) inside the box, in fractions of the
 * box (0..1), so a crop keeps faces and machines rather than sky. Pulled halfway to the middle: a crop should not hug an edge.
 * @param {Uint8Array} gray @param {number} w @param {number} h @param {{ x: number, y: number, w: number, h: number }} box
 */
export function subjectCentre(gray, w, h, box) {
  const x0 = Math.floor(box.x * w), y0 = Math.floor(box.y * h), x1 = Math.ceil((box.x + box.w) * w), y1 = Math.ceil((box.y + box.h) * h);
  let sx = 0, sy = 0, sum = 0;
  for (let y = y0 + 1; y < y1 - 1; y += 1) for (let x = x0 + 1; x < x1 - 1; x += 1) {
    const i = y * w + x;
    const g = Math.abs(gray[i + 1] - gray[i - 1]) + Math.abs(gray[i + w] - gray[i - w]);
    sx += g * (x - x0); sy += g * (y - y0); sum += g;
  }
  if (!sum) return { x: 0.5, y: 0.5 };
  const cx = sx / sum / (x1 - x0), cy = sy / sum / (y1 - y0);
  return { x: 0.5 + (cx - 0.5) / 2, y: 0.5 + (cy - 0.5) / 2 };
}

/**
 * A 64-bit difference hash of a gray picture (area-averaged to 9x8), as 16 hex digits. Robust to scale, grade and light noise.
 * @param {Uint8Array} gray @param {number} w @param {number} h
 */
export function dHash(gray, w, h) {
  const gw = 9, gh = 8;
  const cell = new Float64Array(gw * gh);
  for (let cy = 0; cy < gh; cy += 1) for (let cx = 0; cx < gw; cx += 1) {
    const xa = Math.floor((cx * w) / gw), xb = Math.max(xa + 1, Math.floor(((cx + 1) * w) / gw));
    const ya = Math.floor((cy * h) / gh), yb = Math.max(ya + 1, Math.floor(((cy + 1) * h) / gh));
    let s = 0, n = 0;
    for (let y = ya; y < yb; y += 1) for (let x = xa; x < xb; x += 1) { s += gray[y * w + x]; n += 1; }
    cell[cy * gw + cx] = s / n;
  }
  let bits = 0n;
  for (let y = 0; y < gh; y += 1) for (let x = 0; x < gw - 1; x += 1) bits = (bits << 1n) | (cell[y * gw + x] < cell[y * gw + x + 1] ? 1n : 0n);
  return bits.toString(16).padStart(16, "0");
}

/** Hamming distance of two 16-digit hashes. @param {string} a @param {string} b */
export function hamming(a, b) {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`), n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
}

/**
 * How alike two gray frames of one size are once soft shading (vignette, haze, a gradient sky) is taken out: each pixel less the
 * mean around it, then the best normalised correlation over a zoom and a shift (the two showings move differently, and two files
 * may be cropped differently). The bottom-left, where the film writes its own title and source, is left out. 1 is the same detail.
 * @param {{ gray: Uint8Array, w: number, h: number }} a @param {{ gray: Uint8Array, w: number, h: number }} b @returns {number} -1..1
 */
export function sameSight(a, b) {
  const W = 64, H = 36, R = 4;
  const detail = (/** @type {{ gray: Uint8Array, w: number, h: number }} */ f) => {
    const small = new Float64Array(W * H), out = new Float64Array(W * H);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const xa = Math.floor((x * f.w) / W), xb = Math.max(xa + 1, Math.floor(((x + 1) * f.w) / W));
      const ya = Math.floor((y * f.h) / H), yb = Math.max(ya + 1, Math.floor(((y + 1) * f.h) / H));
      let s = 0;
      for (let j = ya; j < yb; j += 1) for (let i = xa; i < xb; i += 1) s += f.gray[j * f.w + i];
      small[y * W + x] = s / ((xb - xa) * (yb - ya));
    }
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      let s = 0, n = 0;
      for (let j = Math.max(0, y - R); j <= Math.min(H - 1, y + R); j += 1) for (let i = Math.max(0, x - R); i <= Math.min(W - 1, x + R); i += 1) { s += small[j * W + i]; n += 1; }
      out[y * W + x] = small[y * W + x] - s / n;
    }
    return out;
  };
  const p = detail(a), q = detail(b);
  const score = (/** @type {number} */ zoom, /** @type {number} */ dx, /** @type {number} */ dy) => {
    let sp = 0, sq = 0, pp = 0, qq = 0, pq = 0, n = 0;
    for (let y = 2; y < H - 2; y += 1) for (let x = 2; x < W - 2; x += 1) {
      if (y > H * 0.78 && x < W * 0.5) continue;
      const X = (x - (W - 1) / 2) * zoom + (W - 1) / 2 + dx, Y = (y - (H - 1) / 2) * zoom + (H - 1) / 2 + dy;
      if (X < 0 || Y < 0 || X >= W - 1 || Y >= H - 1) continue;
      const x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, i = y0 * W + x0;
      const u = p[y * W + x], v = q[i] * (1 - fx) * (1 - fy) + q[i + 1] * fx * (1 - fy) + q[i + W] * (1 - fx) * fy + q[i + W + 1] * fx * fy;
      sp += u; sq += v; pp += u * u; qq += v * v; pq += u * v; n += 1;
    }
    if (n < W * H * 0.5) return -1;
    const vp = pp - (sp * sp) / n, vq = qq - (sq * sq) / n;
    return vp > 0 && vq > 0 ? (pq - (sp * sq) / n) / Math.sqrt(vp * vq) : -1;
  };
  let best = -1, at = [1, 0, 0];
  for (const z of [0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.11, 1.18, 1.25]) for (let dx = -8; dx <= 8; dx += 2) for (let dy = -6; dy <= 6; dy += 2) {
    const v = score(z, dx, dy);
    if (v > best) { best = v; at = [z, dx, dy]; }
  }
  const [z0, x0, y0] = at;
  for (const z of [-0.025, -0.012, 0, 0.012, 0.025]) for (let dx = x0 - 1.5; dx <= x0 + 1.5; dx += 0.5) for (let dy = y0 - 1.5; dy <= y0 + 1.5; dy += 0.5) best = Math.max(best, score(z0 + z, dx, dy));
  return best;
}

/**
 * Pictures that appear twice: every pair of items whose hashes are within `bits`. An item with a `held` flag (a shot that
 * deliberately holds the nearest strong pick) and one with no hash are not compared. A pair that only the hash calls the same
 * (two files, no record that names one picture) must also look the same (sameSight), where the frames are at hand.
 * @template {{ id: string, hash?: string | null, held?: boolean, url?: string | null, window?: number[] | null, keys?: string[], frame?: { gray: Uint8Array, w: number, h: number } }} T
 * @param {T[]} items in film order @param {number} [bits]
 * @returns {{ a: string, b: string, bits: number, consecutive: boolean, sameFile?: boolean, sameRecord?: boolean }[]}
 */
export function repeatedPictures(items, bits = SAME_PICTURE_BITS) {
  /** @type {{ a: string, b: string, bits: number, consecutive: boolean, sameFile?: boolean, sameRecord?: boolean }[]} */
  const out = [];
  for (let i = 0; i < items.length; i += 1) {
    const a = items[i];
    if (a.held || (!a.hash && !fileOf(a.url))) continue;
    for (let j = i + 1; j < items.length; j += 1) {
      const b = items[j];
      if (b.held || (!b.hash && !fileOf(b.url))) continue;
      // The beats of one shot ("SC0002-1", "SC0002-1.2", "SC0002-1.3": pacing.mjs and film-faults.mjs split a long shot
      // into camera moves on the same take) are one picture on screen, not a repeat (test film 10, 18 Dec).
      if (String(a.id).replace(/\.\d+$/, "") === String(b.id).replace(/\.\d+$/, "")) continue;
      const d = a.hash && b.hash ? hamming(a.hash, b.hash) : 64;
      // The same file is the same picture, unless both are separate windows of one long clip (other footage to a viewer).
      const sameFile = Boolean(fileOf(a.url)) && fileOf(a.url) === fileOf(b.url) && (!a.window || !b.window || !(a.window[1] + WINDOW_GAP <= b.window[0] || b.window[1] + WINDOW_GAP <= a.window[0]));
      if (!sameFile && fileOf(a.url) && fileOf(a.url) === fileOf(b.url)) continue;
      // Records that name one picture make it a repeat at any distance; records that name two need OTHER_RECORD_BITS.
      const ka = a.keys ?? [], kb = b.keys ?? [];
      const sameRecord = ka.length > 0 && kb.some((k) => ka.includes(k));
      const otherRecord = !sameRecord && ka.length > 0 && kb.length > 0;
      const byHash = () => d <= (otherRecord ? Math.min(bits, OTHER_RECORD_BITS) : bits) && (!a.frame || !b.frame || sameSight(a.frame, b.frame) >= SAME_SIGHT);
      if (sameFile || sameRecord || byHash()) out.push({ a: a.id, b: b.id, bits: d, consecutive: j === i + 1, ...(sameFile ? { sameFile } : {}), ...(sameRecord && !sameFile ? { sameRecord } : {}) });
    }
  }
  return out;
}

/** A picture's file, without the query a source adds (utm tags, tickets), lower case; "" when there is none. @param {unknown} url */
export function fileOf(url) {
  const u = String(url ?? "").trim();
  if (!/^https?:\/\//i.test(u)) return "";
  return u.replace(/[?#].*$/, "").toLowerCase();
}

/**
 * The corners where the film draws its OWN text over a clip (render/render-film.mjs): the lower-third `title` and the source
 * `chip` sit bottom-left (x = 6 % of the width, 85-90 % down), a chapter's number and title top-left, a time jump's year
 * top-right, and a designed lower-third moment bottom-left. A still box of white text there is our own overlay, not a TV logo:
 * selftest=teton (run 50536700611) called 20 of its 27 "logos" bottom-left, on a film with 140 lower-thirds.
 * @param {any} v the shot @returns {Set<string>}
 */
export function ownOverlayCorners(v) {
  const out = new Set();
  if (String(v?.title ?? "").trim() || String(v?.chip ?? "").trim()) out.add("bottom-left");
  if (v?.moment && !v.moment.failed && /lower|place|date|name/i.test(`${v.moment.template ?? ""} ${v.moment.kind ?? ""}`)) out.add("bottom-left");
  if (String(v?.creditTop ?? "").trim()) out.add("top-left");
  if (v?.chapterTitle || (v?.moment && !v.moment.failed && /chapter/i.test(String(v.moment.template ?? "")))) out.add("top-left");
  if (v?.dateStamp) out.add("top-right");
  return out;
}

/**
 * A burned-in corner logo across the frames of one clip: a corner patch whose strong edges stay put in every frame while
 * the rest of the picture moves. A still picture (nothing moves) never counts: a logo is only told from the picture by the picture moving.
 * @param {{ gray: Uint8Array, w: number, h: number }[]} frames at least 3, spread over the clip
 * @param {{ corner?: number, edge?: number, share?: number, motion?: number, still?: number, skip?: Set<string>, also?: { gray: Uint8Array, w: number, h: number }[] }} [o]
 * skip: corners the film covers with its own text. also: more frames of the same clip; a mark's edge must be there in them
 * too. Three frames of a flower field or of water agree by chance often enough to read as a mark (16 of 16 flags on film
 * 51181647116 had no logo); a real mark stays in every frame. Brightness, motion and the tripod test stay on `frames`.
 * @returns {{ found: boolean, corner: string, share: number, motion: number }}
 */
export function cornerLogo(frames, o = {}) {
  const none = { found: false, corner: "", share: 0, motion: 0 };
  if (frames.length < 3) return none;
  const skip = o.skip ?? new Set();
  const { w, h } = frames[0];
  const pw = Math.max(4, Math.round(w * (o.corner ?? 0.24))), ph = Math.max(4, Math.round(h * (o.corner ?? 0.24)));
  const edge = o.edge ?? 36;
  const corners = /** @type {[string, number, number][]} */ ([["top-left", 0, 0], ["top-right", w - pw, 0], ["bottom-left", 0, h - ph], ["bottom-right", w - pw, h - ph]]);
  // How much the picture outside the corners moves between frames (mean absolute difference, 0-255).
  let motion = 0, m = 0;
  for (let k = 1; k < frames.length; k += 1) for (let y = ph; y < h - ph; y += 1) for (let x = pw; x < w - pw; x += 1) { motion += Math.abs(frames[k].gray[y * w + x] - frames[k - 1].gray[y * w + x]); m += 1; }
  motion = m ? motion / m : 0;
  if (motion < (o.motion ?? 6)) return { ...none, motion: Math.round(motion * 10) / 10 };
  let best = { corner: "", share: 0 };
  for (const [name, cx, cy] of corners) {
    // The film's own lower-third, chip, chapter title or year sits in this corner of this shot: not a logo of the picture.
    if (skip.has(name)) continue;
    // A tripod shot (rocks, a shore, a building that stand still while the sea or sky moves) leaves most of a corner still:
    // that is the scene, not a logo. A logo is a small still mark with the picture moving around it (test film 5, 17 Dec:
    // six Pixabay lighthouse clips were called "TV logos" by the still shore in their lower corners).
    let still = 0;
    for (let y = cy; y < cy + ph; y += 1) for (let x = cx; x < cx + pw; x += 1) {
      let lo = 255, hi = 0;
      for (const f of frames) { const v = f.gray[y * w + x]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
      if (hi - lo < 12) still += 1;
    }
    if (still / (pw * ph) > (o.still ?? 0.45)) continue;
    let strong = 0;
    for (let y = cy + 1; y < cy + ph - 1; y += 1) for (let x = cx + 1; x < cx + pw - 1; x += 1) {
      let every = true, lo = 255, hi = 0;
      for (const f of frames) {
        const i = y * w + x;
        const g = Math.abs(f.gray[i + 1] - f.gray[i - 1]) + Math.abs(f.gray[i + w] - f.gray[i - w]);
        if (g < edge) { every = false; break; }
        lo = Math.min(lo, f.gray[i]); hi = Math.max(hi, f.gray[i]);
      }
      if (every && hi - lo < 28 && (o.also ?? []).every((f) => Math.abs(f.gray[y * w + x + 1] - f.gray[y * w + x - 1]) + Math.abs(f.gray[(y + 1) * w + x] - f.gray[(y - 1) * w + x]) >= edge)) strong += 1;
    }
    const share = strong / (pw * ph);
    if (share > best.share) best = { corner: name, share };
  }
  return { found: best.share >= (o.share ?? 0.03), corner: best.corner, share: Math.round(best.share * 1000) / 1000, motion: Math.round(motion * 10) / 10 };
}

/**
 * A card that is white text on an empty black screen (filler): a plain card (no designed graphic, no paper look, no map or chart)
 * whose frame is almost all black.
 * @param {any} v the shot @param {number} darkShare share of pixels at or under luma 30
 */
export function textOnBlack(v, darkShare) {
  // A title card is designed typography (a heading with its accent rule), not the narrator's sentence on black.
  return plainCard(v) && String(v.shotType) !== "title" && darkShare >= 0.9;
}

/** A card with no designed graphic, paper look, map, chart or counter: plain text on the card's own ground. @param {any} v */
export function plainCard(v) {
  return String(v.type) === "card" && !v.graphic && v.style !== "paper" && !v.map && !v.chart && !v.counter && !v.chapterTitle && !v.moment;
}

/** A shot the edit made on purpose to be small, dark or empty. @param {any} v */
function deliberate(v) {
  return Boolean(v.chart || v.map || v.counter || v.kinetic || v.chapterTitle || v.graphic || v.style === "paper" || String(v.type) === "card" || String(v.type) === "black");
}

/** @param {string} bin @param {string[]} args @returns {Promise<Buffer>} */
function bytes(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "ignore"] });
    /** @type {Buffer[]} */
    const out = [];
    p.stdout.on("data", (d) => out.push(d));
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok(Buffer.concat(out)) : fail(new Error(`${bin} exited ${code}`))));
  });
}

/**
 * One picture as a small gray image (the same size whatever its shape: fractions are what matter).
 * @param {string} file @param {{ ffmpeg?: string, w?: number, h?: number }} [o]
 * @returns {Promise<{ gray: Uint8Array, w: number, h: number }>}
 */
export async function grayOf(file, o = {}) {
  const w = o.w ?? 256, h = o.h ?? 144;
  const buf = await bytes(o.ffmpeg ?? "ffmpeg", ["-v", "error", "-i", file, "-frames:v", "1", "-vf", `scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"]);
  return { gray: new Uint8Array(buf.buffer, buf.byteOffset, w * h), w, h };
}

/** Frames spread over a clip in which a corner mark's edge must persist. */
const LOGO_FRAMES = 8;

/**
 * The crop that leaves out the film's OWN 2.39:1 bars (looks "cinematic" and "ember" wear them on every shot, render-film.mjs).
 * They were read as a border around each picture: a film in one of those two styles had every shot "unfilled" at 75 % of the
 * frame (run 51231653336: 325 shots), so it could never pass and its repair rounds went to pictures with nothing wrong. A
 * picture that is small INSIDE the bars is still found. Empty for a film without bars.
 * @param {any} timeline
 */
export function insideBars(timeline) {
  const w = Number(timeline?.width) || 1920, h = Number(timeline?.height) || 1080;
  const bar = LETTERBOX_LOOKS.includes(String(timeline?.look ?? "")) ? Math.max(0, Math.round((h - w / 2.39) / 2)) : 0;
  return bar ? `crop=iw:ih*${(1 - (2 * bar) / h).toFixed(4)}:0:ih*${(bar / h).toFixed(4)},` : "";
}

/**
 * The finished master, measured shot by shot at 4 frames a second (128x72 gray): how much of each picture shot is
 * picture (not black or white border), its perceptual hash, a burned-in logo in clips, and text on an empty black card.
 * @param {string} file @param {any} timeline @param {{ ffmpeg?: string, fps?: number }} [o]
 */
export async function measureTaste(file, timeline, o = {}) {
  const fps = o.fps ?? 4, w = 128, h = 72;
  const buf = await bytes(o.ffmpeg ?? "ffmpeg", ["-v", "error", "-i", file, "-an", "-vf", `fps=${fps}:round=up,${insideBars(timeline)}scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"]);
  const size = w * h;
  const count = Math.floor(buf.length / size);
  const frame = (/** @type {number} */ i) => ({ gray: new Uint8Array(buf.buffer, buf.byteOffset + i * size, size), w, h });
  const read = tasteOfFrames(timeline?.video ?? [], count, frame, fps);
  // Read again, seek and full range, before a shot is called unfilled. In the pass above black stays at video level 16
  // and every clipped shadow is one level, so a night picture looks like a drawn ground; spread to 0-255 it does not.
  const unfilled = [];
  for (const u of read.unfilled) {
    const v = (timeline?.video ?? []).find((/** @type {any} */ x) => String(x.id) === u.id);
    const from = Number(v.start) + 0.15, span = Math.max(0.25, Number(v.end) - 0.15 - from);
    const full = await bytes(o.ffmpeg ?? "ffmpeg", ["-v", "error", "-ss", String(from), "-t", String(span), "-i", file, "-an", "-vf", `fps=${fps}:round=up,${insideBars(timeline)}scale=${w}:${h}:flags=area:in_range=tv:out_range=pc,format=gray`, "-f", "rawvideo", "-"]);
    const n = Math.floor(full.length / size);
    let drawn = 0;
    for (let i = 0; i < n; i += 1) { const g = new Uint8Array(full.buffer, full.byteOffset + i * size, size); if (drawnBorder(g, voidMask(g, w, h), w, h)) drawn += 1; }
    if (!n || drawn * 2 >= n) unfilled.push(u);
  }
  return { ...read, unfilled };
}

/**
 * The measuring itself, on frames already read (so a test needs no ffmpeg).
 * @param {any[]} video the shots @param {number} count frames @param {(i: number) => { gray: Uint8Array, w: number, h: number }} frame @param {number} fps
 */
export function tasteOfFrames(video, count, frame, fps) {
  /** @type {{ id: string, filled: number, url?: string | null }[]} */
  const unfilled = [];
  /** @type {{ id: string, corner: string, share: number, url?: string | null }[]} */
  const logos = [];
  /** @type {{ id: string, at: number, text?: string }[]} */
  const cards = [];
  /** @type {{ id: string, hash: string | null, held: boolean, url: string | null, window: number[] | null, keys: string[], frame: { gray: Uint8Array, w: number, h: number } }[]} */
  const hashes = [];
  let measured = 0;
  for (const v of video) {
    const a = Math.max(0, Math.ceil((Number(v.start) + 0.15) * fps)), b = Math.min(count - 1, Math.floor((Number(v.end) - 0.15) * fps));
    if (b < a) continue;
    const idx = Array.from({ length: b - a + 1 }, (_, k) => a + k);
    const id = String(v.id);
    if (plainCard(v)) {
      const f = frame(idx[Math.floor(idx.length / 2)]);
      let dark = 0;
      for (let i = 0; i < f.gray.length; i += 1) if (f.gray[i] <= 30) dark += 1;
      if (textOnBlack(v, dark / f.gray.length)) cards.push({ id, at: Number(v.start), text: String(v.text ?? "").slice(0, 60) });
    }
    if (deliberate(v) || String(v.type) !== "clip") continue;
    measured += 1;
    // Filled = the clean picture box inside its borders (a night scene or a dark sky is its own content, never "border").
    const fills = idx.map((i) => { const f = frame(i); const b = contentBox(f.gray, f.w, f.h, { floor: 0.15 }); return b.trimmed ? b.w * b.h : 1; }).sort((x, y) => x - y);
    const filled = fills[Math.floor(fills.length / 2)];
    if (filled < MIN_FILLED) unfilled.push({ id, filled: Math.round(filled * 1000) / 1000, url: v.url ?? null });
    const f = frame(idx[Math.floor(idx.length / 2)]);
    // A frame with almost no detail (a dark fade, a flat sky) hashes like every other one: it never counts as a repeat.
    let sum = 0, sq = 0;
    for (let i = 0; i < f.gray.length; i += 1) { sum += f.gray[i]; sq += f.gray[i] * f.gray[i]; }
    const mean = sum / f.gray.length, sd = Math.sqrt(Math.max(0, sq / f.gray.length - mean * mean));
    hashes.push({ id, hash: sd >= 14 ? dHash(f.gray, f.w, f.h) : null, held: Boolean(v.held || v.reused || v.contiguous), url: v.url ?? null, window: sourceWindow(v), keys: pictureKeys({ sourcePageUrl: v.sourcePageUrl, title: v.sourceTitle, mediaUrl: v.url }), frame: f });
    if (!v.still && idx.length >= 3 && !unmarkedStock(v.url)) {
      const picks = [idx[0], idx[Math.floor(idx.length / 2)], idx[idx.length - 1]].map(frame);
      const also = Array.from({ length: Math.min(LOGO_FRAMES, idx.length) }, (_, k) => frame(idx[Math.round((k * (idx.length - 1)) / (Math.min(LOGO_FRAMES, idx.length) - 1))]));
      const logo = cornerLogo(picks, { skip: ownOverlayCorners(v), also });
      if (logo.found) logos.push({ id, corner: logo.corner, share: logo.share, url: v.url ?? null });
    }
  }
  return { unfilled, logos, cards, repeats: repeatedPictures(hashes), measured };
}

/** @param {string} bin @param {string[]} args @returns {Promise<void>} */
function runQuiet(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok() : fail(new Error(`${bin} exited ${code}: ${err.slice(-200)}`))));
  });
}

/** Plates being made right now, by final path: shots of one picture are prepared at the same time. @type {Map<string, Promise<void>>} */
const PLATES_IN_FLIGHT = new Map();

/**
 * The plate at `base`, made once. The shots of one picture are prepared concurrently and share the plate's name, so a second
 * shot used to see the file ALREADY THERE while the first one's ffmpeg was still writing it and read half a PNG ("Invalid data
 * found when processing input", CI test 364, 11 Dec 2026). It is now written under a private name and renamed into place only
 * when whole, and callers of the same plate wait for the one writer.
 * @param {string} base @param {(tmp: string) => Promise<unknown>} make writes the plate to the path it is given
 */
export async function ensurePlate(base, make) {
  const { existsSync, renameSync, unlinkSync } = await import("node:fs");
  if (existsSync(base)) return;
  let job = PLATES_IN_FLIGHT.get(base);
  if (!job) {
    const tmp = base.replace(/(\.[a-z0-9]+)$/i, `.${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.part$1`);
    job = (async () => {
      try {
        await make(tmp);
        renameSync(tmp, base);
      } catch (error) {
        // ffmpeg can leave a partial private plate; never let a failed render poison a retry.
        try { if (existsSync(tmp)) unlinkSync(tmp); } catch { /* preserve the original render error */ }
        throw error;
      }
    })().finally(() => PLATES_IN_FLIGHT.delete(base));
    PLATES_IN_FLIGHT.set(base, job);
  }
  await job;
}

/**
 * A still picture made ready to fill a W x H frame: its real content box is measured and cut out (no black, no white
 * border, no jagged mosaic edge), then framed by its shape (framePlan). `cover` and `blur-fill` come back as one plate for the
 * renderer's zoom-and-pan; the two pans come back as a plate and the crop filter that moves across it.
 * @param {{ src: string, dir: string, key: string, width: number, height: number, frames: number, index: number, ffmpeg?: string, smallDocument?: boolean, person?: boolean, band?: number }} o band: the share of the height between the film's own bars
 * @returns {Promise<{ mode: "cover" | "pan-across" | "pan-down" | "blur-fill" | "portrait", plate: string, filter: string | null, content: { width: number, height: number }, trimmed: boolean }>}
 */
export async function prepareStill(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const { existsSync } = await import("node:fs");
  const { join } = await import("node:path");
  const img = await grayOf(o.src, { ffmpeg });
  const card = mountedPrint(img.gray, img.w, img.h);
  const box = card ? { ...card, trimmed: true } : contentBox(img.gray, img.w, img.h);
  const [pw, ph] = (await bytes("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", o.src])).toString().trim().split("x").map(Number);
  const even = (/** @type {number} */ n) => Math.max(2, Math.round(n / 2) * 2);
  // Never wider than the file: 4757 px rounded up to 4758 and ffmpeg refused the crop, so a sound picture was lost ("could not be
  // downloaded", St. Francis run 51416961984, which held the film back).
  const cw = Math.min(even(box.w * pw), Math.floor(pw / 2) * 2), ch = Math.min(even(box.h * ph), Math.floor(ph / 2) * 2), cx = Math.min(pw - cw, even(box.x * pw)), cy = Math.min(ph - ch, even(box.y * ph));
  const crop = box.trimmed ? `crop=${cw}:${ch}:${Math.max(0, cx)}:${Math.max(0, cy)},` : "";
  const content = { width: box.trimmed ? cw : pw, height: box.trimmed ? ch : ph };
  // A small figure that is a document (smallDocument): always framed on a page behind it, at about 60 % of the frame, never cropped to fill it.
  const plan = o.smallDocument ? { mode: /** @type {const} */ ("blur-fill"), ratio: content.width / content.height / (o.width / o.height) } : framePlan(content, o.width / o.height);
  const subject = subjectCentre(img.gray, img.w, img.h, box);
  const W = o.width, H = o.height, N = Math.max(1, o.frames);
  const base = join(o.dir, `${o.key}-${plan.mode}${o.smallDocument ? "-doc" : ""}${box.trimmed ? "-t" : ""}.png`);
  const p = `min(1\\,n/${N})`;
  // Never zero speed at either end (BIG-5 Part 1): a soft ease blended with a constant glide, the same as engine/src/motion.mjs easeExpr.
  const smooth = `(0.6*${p}+0.4*(3*${p}*${p}-2*${p}*${p}*${p}))`;
  const forward = o.index % 2 === 0;
  // A tall picture of a person is never cropped to the frame's width: the eyes left the picture (St. Francis run 51416961984, three
  // times). Its upper two thirds, head included, stand whole between the bars, over a blurred copy of itself.
  if (o.person && !o.smallDocument && content.width < content.height) {
    const W2 = W * 2, H2 = H * 2, tall = Math.min(1, Math.max(content.width / content.height, 0.68)), high = even(H2 * (o.band ?? 1) * 0.95);
    const plate = base.replace(/-[a-z]+(-t)?\.png$/, "-portrait$1.png");
    await ensurePlate(plate, (tmp) => runQuiet(ffmpeg, ["-v", "error", "-y", "-i", o.src, "-frames:v", "1", "-filter_complex", `[0]${crop}split=2[bg][fg];[bg]scale=${W2}:${H2}:force_original_aspect_ratio=increase,crop=${W2}:${H2},boxblur=40:2,eq=brightness=-0.1:saturation=0.8[bgb];[fg]crop=iw:trunc(ih*${tall.toFixed(3)}/2)*2:0:0,scale=-2:${high}:flags=lanczos[fgs];[bgb][fgs]overlay=(W-w)/2:(H-h)/2,setsar=1`, tmp]));
    return { mode: "portrait", plate, filter: null, content, trimmed: box.trimmed };
  }
  if (plan.mode === "cover") {
    const W2 = W * 2, H2 = H * 2;
    await ensurePlate(base, (tmp) => runQuiet(ffmpeg, ["-v", "error", "-y", "-i", o.src, "-frames:v", "1", "-vf", `${crop}scale=${W2}:${H2}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W2}:${H2}:x='max(0,min(iw-${W2},${subject.x.toFixed(3)}*iw-${W2 / 2}))':y='max(0,min(ih-${H2},${subject.y.toFixed(3)}*ih-${H2 / 2}))',setsar=1`, tmp]));
    return { mode: "cover", plate: base, filter: null, content, trimmed: box.trimmed };
  }
  if (plan.mode === "pan-across") {
    await ensurePlate(base, (tmp) => runQuiet(ffmpeg, ["-v", "error", "-y", "-i", o.src, "-frames:v", "1", "-vf", `${crop}scale='min(16000,trunc(iw*${H}/ih/2)*2)':${H}:flags=lanczos,setsar=1`, tmp]));
    return { mode: "pan-across", plate: base, filter: `crop=${W}:${H}:x='(iw-${W})*${forward ? smooth : `(1-${smooth})`}':y=0`, content, trimmed: box.trimmed };
  }
  if (plan.mode === "pan-down") {
    await ensurePlate(base, (tmp) => runQuiet(ffmpeg, ["-v", "error", "-y", "-i", o.src, "-frames:v", "1", "-vf", `${crop}scale=${W}:'min(16000,trunc(ih*${W}/iw/2)*2)':flags=lanczos,setsar=1`, tmp]));
    // A short way, never the whole height: a full-height pan ran a portrait of a dam down into its rubble foreground and ended
    // there (Old River, run 51360071052, 0:25). It starts at the top, or ends at the bottom when the detail sits low.
    const travel = `min(ih-${H}\\,${Math.round(H * 0.35)})`;
    return { mode: "pan-down", plate: base, filter: `crop=${W}:${H}:x=0:y='${subject.y > 0.65 ? `(ih-${H}-${travel})+` : ""}${travel}*${smooth}'`, content, trimmed: box.trimmed };
  }
  // Last resort: the content is too small to fill the frame sharply; it sits over a blurred copy of itself.
  const W2 = W * 2, H2 = H * 2;
  await ensurePlate(base, (tmp) => runQuiet(ffmpeg, ["-v", "error", "-y", "-i", o.src, "-frames:v", "1", "-filter_complex", `[0]${crop}split=2[bg][fg];[bg]scale=${W2}:${H2}:force_original_aspect_ratio=increase,crop=${W2}:${H2},boxblur=30:2,eq=brightness=-0.07:saturation=0.8[bgb];[fg]scale=${o.smallDocument ? Math.round(W2 * 0.62) : W2}:${o.smallDocument ? Math.round(H2 * 0.62) : H2}:force_original_aspect_ratio=decrease[fgs];[bgb][fgs]overlay=(W-w)/2:(H-h)/2,setsar=1`, tmp]));
  return { mode: "blur-fill", plate: base, filter: null, content, trimmed: box.trimmed };
}

/** A plain card made into its neighbour's picture, held and moving. @param {any} v @param {any} donor */
export function standAsPicture(v, donor) {
  Object.assign(v, { type: "clip", url: donor.url, sourcePageUrl: donor.sourcePageUrl ?? null, licence: donor.licence ?? null, ...heldFootage(donor, v), held: true, motion: "push", text: "", title: "", kinetic: false });
  wearRecord(v, donor);
  delete v.relevance;
}

/**
 * Plain text cards (white words on an empty black ground) become the nearest picture held, moving (owner's rule: never an empty
 * black card as filler). The donor is the nearest picture shot, the one before first; the words stay in the captions. A card with
 * a designed look (graphic, paper, map, chart, counter, chapter title) is left alone.
 * @param {any[]} video the timeline's shots, changed in place @param {{ kinetic?: boolean, keep?: (v: any) => boolean }} [o] kinetic: a kinetic-type card is filler too (a voice film's cards are); keep: a card the renderer will draw as a designed graphic stays a card @returns {string[]} ids of the cards that were replaced
 */
export function holdOverCards(video, o = {}) {
  const pictured = (/** @type {any} */ v) => String(v?.type) === "clip" && v.url && !v.ordered && !quotedComment(v);
  /** @type {string[]} */
  const out = [];
  video.forEach((v, i) => {
    if (!plainCard(v) || v.url || (v.kinetic && !o.kinetic) || o.keep?.(v)) return;
    let donor = null;
    for (let d = 1; d < video.length && !donor; d += 1) donor = [video[i - d], video[i + d]].find(pictured) ?? null;
    if (!donor) return;
    standAsPicture(v, donor);
    out.push(String(v.id));
  });
  return out;
}
