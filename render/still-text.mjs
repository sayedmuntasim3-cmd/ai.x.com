/**
 * Credit lines, watermarks and stock marks burned into a still photograph ("Wikimedia Commons", "© Getty Images",
 * "Photo: Jane Doe", a stock site's name across the picture), found before the still is framed.
 *
 * The owner, 25 Dec 2026: "why do Wikimedia and brand names stay on the pictures? clear them away". The platform's own
 * corner credits are already off (engine/src/credit-chips.mjs screenCredits, PR #714). This handles the second kind, text
 * in the picture's own pixels. The clip guard (render/clip-logo.mjs) looks at moving clips only, and the critic's corner
 * detector (picture-taste.mjs cornerLogo) needs a bright solid mark in a corner, so a thin credit line under an archive
 * photograph reached the screen. The still is read with tesseract (installed on every render part, free, no key).
 * A band of credit text at the top or bottom is cut away; text across the middle refuses the picture (a spare or the
 * neighbour's picture takes the shot). Words that belong to the subject (a sign on the dam, a ship's name) are not
 * credit words, so they stay.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { linesFromTsv } from "../local/doc-probe.mjs";

const run = promisify(execFile);

/** Words that are never part of the subject: an archive, a stock site, a licence, a copyright or photo credit, an address. */
export const CREDIT_WORDS = /\b(?:wiki(?:media|pedia)|commons|getty(?:\s?images)?|shutterstock|alamy|istock(?:photo)?|dreamstime|depositphotos|123rf|adobe\s?stock|bigstock(?:photo)?|pond5|storyblocks|pixabay|pexels|unsplash|copyright|all\s+rights\s+reserved|creative\s?commons|public\s+domain|courtesy(?:\s+of)?|photo(?:graph)?\s*(?:by|credit)|licen[cs]ed?)\b|\b(?:photo(?:graph)?|credit|image)\s*:|©|\(c\)\s*\d{4}|\bcc[\s-]?by\b|\bwww\.|https?:|\.(?:com|org|net|gov)\b/i;

/** How far from the edge a band of credit text may start and still be cut away, and the least of the picture kept. */
export const STILL_TEXT = Object.freeze({ band: 0.28, margin: 0.015, keep: 0.72 });

/**
 * The credit lines among the text lines read off a picture. Pure.
 * @param {{ text: string, box: { x: number, y: number, w: number, h: number } }[]} lines boxes as fractions of the picture
 * @returns {{ text: string, box: { x: number, y: number, w: number, h: number } }[]}
 */
export function creditLines(lines) {
  return (lines ?? []).filter((l) => CREDIT_WORDS.test(String(l?.text ?? "")) && l?.box && Number.isFinite(l.box.y) && Number.isFinite(l.box.h));
}

/**
 * What to do with a picture that carries credit text. Pure.
 * "crop": every credit line sits in the top or the bottom band, and cutting that band away keeps enough of the picture.
 * "refuse": a credit line sits across the middle, or both bands hold one and too little would be left.
 * @param {{ text: string, box: { x: number, y: number, w: number, h: number } }[]} credits creditLines of the picture
 * @returns {{ action: "keep" } | { action: "crop", crop: { x: number, y: number, w: number, h: number }, text: string } | { action: "refuse", text: string, boxes: { x: number, y: number, w: number, h: number }[] }}
 */
export function stillTextAction(credits) {
  if (!credits?.length) return { action: "keep" };
  const { band, margin, keep } = STILL_TEXT;
  const text = credits.map((c) => c.text).join(" | ").slice(0, 120);
  const bottom = credits.filter((c) => c.box.y >= 1 - band);
  const top = credits.filter((c) => c.box.y + c.box.h <= band);
  const boxes = credits.map((c) => c.box);
  if (bottom.length + top.length < credits.length) return { action: "refuse", text, boxes };
  const y0 = top.length ? Math.min(1, Math.max(...top.map((c) => c.box.y + c.box.h)) + margin) : 0;
  const y1 = bottom.length ? Math.max(0, Math.min(...bottom.map((c) => c.box.y)) - margin) : 1;
  const h = y1 - y0;
  if (h < keep) return { action: "refuse", text, boxes };
  return { action: "crop", crop: { x: 0, y: Number(y0.toFixed(4)), w: 1, h: Number(h.toFixed(4)) }, text };
}

/**
 * Read a still's text lines with tesseract. Small pictures are read at twice their size, so a thin credit line is legible.
 * Never throws: no tesseract, or any failure, reads as no text (the picture is left as it is).
 * @param {string} file @param {{ ffmpeg?: string, ffprobe?: string, tesseract?: string, dir?: string }} [o]
 * @returns {Promise<{ text: string, box: { x: number, y: number, w: number, h: number } }[] | null>} null when tesseract could not run
 */
export async function readStillText(file, o = {}) {
  const ffprobe = o.ffprobe ?? "ffprobe", tesseract = o.tesseract ?? "tesseract", ffmpeg = o.ffmpeg ?? "ffmpeg";
  try {
    const [W, H] = (await run(ffprobe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file])).stdout.trim().split(",").map(Number);
    if (!(W > 0 && H > 0)) return null;
    let src = file, scale = 1;
    if (W < 1600 && o.dir) {
      scale = 2;
      src = `${o.dir}/still-text-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
      await run(ffmpeg, ["-v", "error", "-y", "-i", file, "-vf", `scale=${W * 2}:${H * 2}:flags=lanczos`, "-frames:v", "1", src]);
    }
    const tsv = (await run(tesseract, [src, "-", "--psm", "11", "tsv"], { maxBuffer: 16e6, timeout: 60_000 })).stdout;
    return linesFromTsv(tsv, W * scale, H * scale);
  } catch {
    return null;
  }
}

/** Room left around a credit line when it is blurred, as a share of the picture. */
export const BLUR_PAD = 0.02;

/**
 * The ffmpeg filter graph that blurs each credit line's box (padded, kept inside the picture). Pure.
 * @param {{ x: number, y: number, w: number, h: number }[]} boxes fractions of the picture
 * @returns {string} "" when there is nothing to blur
 */
export function blurGraph(boxes) {
  const f = (/** @type {number} */ n) => Math.min(1, Math.max(0, n)).toFixed(4);
  const parts = (boxes ?? []).filter((b) => b && b.w > 0 && b.h > 0).map((b) => {
    const x = Math.max(0, b.x - BLUR_PAD), y = Math.max(0, b.y - BLUR_PAD);
    return { x, y, w: Math.min(1 - x, b.w + 2 * BLUR_PAD), h: Math.min(1 - y, b.h + 2 * BLUR_PAD) };
  });
  if (!parts.length) return "";
  let graph = "", last = "0:v";
  parts.forEach((b, i) => {
    graph += `[0:v]crop=trunc(iw*${f(b.w)}/2)*2:trunc(ih*${f(b.h)}/2)*2:trunc(iw*${f(b.x)}):trunc(ih*${f(b.y)}),boxblur=luma_radius=min(w\\,h)/5:luma_power=3:chroma_radius=min(cw\\,ch)/5:chroma_power=3[b${i}];`;
    graph += `[${last}][b${i}]overlay=trunc(main_w*${f(b.x)}):trunc(main_h*${f(b.y)})[o${i}];`;
    last = `o${i}`;
  });
  return graph.replace(/;$/, "").replace(new RegExp(`\\[o${parts.length - 1}\\]$`), "");
}

/**
 * Blur the credit lines of a still that has no spare to take its shot: a blurred strip reads as part of the picture,
 * a credit line does not. Returns the blurred file, or the source itself when the blur could not be made.
 * @param {string} src @param {{ x: number, y: number, w: number, h: number }[]} boxes @param {string} dir @param {string} [ffmpeg]
 */
export async function blurStillText(src, boxes, dir, ffmpeg = "ffmpeg") {
  const graph = blurGraph(boxes);
  if (!graph) return src;
  const out = `${dir}/still-text-blur-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
  try {
    await run(ffmpeg, ["-v", "error", "-y", "-i", src, "-filter_complex", graph, "-frames:v", "1", out]);
    return out;
  } catch {
    return src;
  }
}
