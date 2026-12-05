/**
 * The newspaper close-up (BIG-10 Part 1): a real front page from the papers of the day, cropped to the
 * headline that names the event and pushed in on it, with the masthead and the date line still in frame.
 *
 * Pure (browser + Node): ALTO OCR XML in, crop geometry out. ffmpeg does the cutting, in
 * scripts/build-bank.mjs, so the bank holds the close-up as the asset itself and the film's ordinary
 * slow push (`stillMove` in render/render-film.mjs) lands on the words. Nothing here draws a fake
 * newspaper: a page that cannot be read is left whole, and a designed "headline card" is the fallback
 * the renderer already has (render/graphics/templates.mjs, template "document", kind "newspaper").
 *
 * @module newspaper-shot
 */

/** Only the top of a page holds the headline of the day; everything under it is columns of body type. */
export const HEADLINE_ZONE = 0.55;
/** The strip whose biggest type is the paper's own masthead (its name, and usually its date line). */
export const MASTHEAD_ZONE = 0.16;

/** @typedef {{ x: number, y: number, w: number, h: number }} Box fractions of the page (0..1) */
/** @typedef {{ headline: string, masthead: string, box: Box, page: { width: number, height: number } }} AltoHeadline */
/** @typedef {{ x: number, y: number, w: number, h: number }} PixelBox */

/**
 * One attribute out of a tag's own text, whatever the attribute order.
 * @param {string} tag @param {string} name
 */
function attr(tag, name) {
  const m = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i").exec(tag) ?? new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`, "i").exec(tag);
  return m ? m[1] : "";
}

/** @param {string} value */
const num = (value) => {
  const n = Number(String(value).replace(/[^0-9.+-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** One decoded ALTO string's text (the OCR escapes the same five characters XML does). @param {string} s */
const textOf = (s) => String(s ?? "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim();

/** @typedef {{ text: string, x: number, y: number, w: number, h: number, font: number }} AltoLine */

/**
 * Every text line of an ALTO page, in pixels, with the size of the type that sets it.
 * @param {string} xml
 * @returns {AltoLine[]}
 */
export function altoLines(xml) {
  /** @type {AltoLine[]} */
  const lines = [];
  for (const block of String(xml ?? "").match(/<TextLine\b[^>]*>[\s\S]*?<\/TextLine>/gi) ?? []) {
    const open = /^<TextLine\b[^>]*>/i.exec(block)?.[0] ?? "";
    const strings = block.match(/<String\b[^>]*\/?>(?:<\/String>)?/gi) ?? [];
    const words = strings.map((s) => textOf(attr(s, "CONTENT"))).filter(Boolean);
    if (!words.length) continue;
    const font = Math.max(...strings.map((s) => num(attr(s, "HEIGHT"))));
    const x = num(attr(open, "HPOS"));
    const y = num(attr(open, "VPOS"));
    const w = num(attr(open, "WIDTH"));
    const h = Math.max(num(attr(open, "HEIGHT")), font);
    if (!(w > 0 && h > 0)) continue;
    lines.push({ text: words.join(" "), x, y, w, h, font: font || h });
  }
  return lines;
}

/**
 * The headline, the masthead and the headline's box out of one ALTO OCR file (the page the Library of
 * Congress publishes beside every Chronicling America scan). Null when the OCR names nothing: a page
 * whose type could not be read is used whole, never guessed at.
 * @param {string} xml
 * @returns {AltoHeadline | null}
 */
export function parseAltoHeadline(xml) {
  const pageTag = /<Page\b[^>]*>/i.exec(String(xml ?? ""))?.[0] ?? "";
  const width = num(attr(pageTag, "WIDTH")) || 0;
  const height = num(attr(pageTag, "HEIGHT")) || 0;
  const lines = altoLines(xml).filter((l) => l.text.length >= 3);
  if (!lines.length) return null;

  const top = Math.min(...lines.map((l) => l.y));
  const pageH = height || Math.max(...lines.map((l) => l.y + l.h));
  const pageW = width || Math.max(...lines.map((l) => l.x + l.w));
  if (!(pageH > 0 && pageW > 0)) return null;

  // The masthead: the biggest type in the paper's own name strip at the top of the page.
  const mastheadLines = lines.filter((l) => l.y - top <= pageH * MASTHEAD_ZONE);
  const masthead = [...mastheadLines].sort((a, b) => b.font - a.font || a.y - b.y)[0] ?? null;

  // The headline: the biggest type below the masthead, in the top half, long enough to be words.
  const body = lines.filter((l) => l !== masthead && l.y - top <= pageH * HEADLINE_ZONE && l.text.length >= 8);
  const headline = [...body].sort((a, b) => b.font - a.font || a.y - b.y)[0] ?? null;
  if (!headline) return null;

  const box = {
    x: Math.max(0, Math.min(0.98, headline.x / pageW)),
    y: Math.max(0, Math.min(0.98, (headline.y - top) / pageH)),
    w: Math.max(0.02, Math.min(1, headline.w / pageW)),
    h: Math.max(0.01, Math.min(1, headline.h / pageH)),
  };
  return { headline: headline.text, masthead: masthead && masthead !== headline ? masthead.text : "", box, page: { width: pageW, height: pageH } };
}

/**
 * The pixels a close-up keeps from a scanned page: from the top edge (so the masthead and the date line
 * stay on screen) down past the headline, wide enough to hold the whole headline line and a little air.
 * @param {Box} box @param {number} width @param {number} height
 * @param {{ padX?: number, padBottom?: number }} [o] padding as fractions of the page
 * @returns {PixelBox | null} null when the page has no size to cut
 */
export function newspaperCrop(box, width, height, o = {}) {
  const W = Math.floor(Number(width) || 0);
  const H = Math.floor(Number(height) || 0);
  if (!(W > 0 && H > 0) || !box) return null;
  const padX = o.padX ?? 0.03;
  const padBottom = o.padBottom ?? 0.05;
  const x0 = Math.max(0, box.x - padX);
  const x1 = Math.min(1, box.x + box.w + padX);
  const y1 = Math.min(1, box.y + box.h + padBottom);
  const px = Math.floor(x0 * W);
  const py = 0;
  const pw = Math.max(2, Math.floor((x1 - x0) * W));
  const ph = Math.max(2, Math.floor(y1 * H));
  return { x: px, y: py, w: Math.min(pw, W - px), h: Math.min(ph, H - py) };
}

/**
 * The ffmpeg filter that cuts the close-up out of the page and scales it to at least `minWidth` wide
 * (the renderer frames it after this; a headline strip is wider than it is tall, which is the point).
 * @param {PixelBox} crop @param {{ minWidth?: number, maxWidth?: number }} [o]
 */
export function newspaperCropFilter(crop, o = {}) {
  const minWidth = Math.ceil(o.minWidth ?? 1920);
  const maxWidth = Math.ceil(o.maxWidth ?? 3840);
  const up = Math.min(maxWidth, Math.max(minWidth, crop.w));
  return `crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=${up}:-2:flags=lanczos`;
}

/**
 * The date line a newspaper shot is labelled with in the film's report: the page's own date and paper,
 * never an invented one.
 * @param {{ newspaperName?: string, newspaperDate?: string, pageNumber?: number | string }} asset
 */
export function newspaperDateLine(asset) {
  const name = String(asset?.newspaperName ?? "").trim();
  const date = String(asset?.newspaperDate ?? "").trim();
  const page = Number(asset?.pageNumber ?? 0);
  const parts = [name, date, page > 0 ? `page ${page}` : ""].filter(Boolean);
  return parts.join(", ");
}
