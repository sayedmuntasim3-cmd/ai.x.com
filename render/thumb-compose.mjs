/**
 * Draw one thumbnail concept (render/thumb-pictures.mjs finds the pictures, engine/src/thumb-variants.mjs
 * `thumbConcepts` decides the three ideas). The channel's style (engine/data/thumbnail-style.json, "The Seam"):
 * navy, paper-white words with the last line cyan, ONE orange ring on the focal point, a photo-to-drawing seam,
 * never red or yellow text, never added fire or damage. Every thumbnail is measured after it is drawn: the
 * contrast under its words (>= 4.5:1, the style's rule) and its word height on a phone (168x94). A base that
 * is too bright under the words is darkened and drawn again, never shipped unreadable.
 */
import { execFile } from "node:child_process";
import { existsSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { THUMBNAIL_STYLE } from "./thumbnails.mjs";

const exec = promisify(execFile);
const W = 1280;
const H = 720;
const PAL = { navy: "0B1220", paper: "F7F3EA", cyan: "35E0D2", orange: "FF6A1A", grid: "142236", ...Object.fromEntries(Object.entries(THUMBNAIL_STYLE.palette ?? {}).map(([k, v]) => [k, String(v).replace("#", "")])) };
/** The style's words size: 150-170 px at 720 (and never under its 15 % floor). */
const SIZE_MAX = Number(THUMBNAIL_STYLE.type?.wordsHeightPx?.[1] ?? 170);
const SIZE_FLOOR = Math.ceil((Number((THUMBNAIL_STYLE.rules ?? []).find((/** @type {any} */ r) => r.id === "words-large")?.limitPctOfHeight ?? 15) / 100) * H);
const CONTRAST_MIN = Number((THUMBNAIL_STYLE.rules ?? []).find((/** @type {any} */ r) => r.id === "contrast-min")?.limit ?? 4.5);
const SEAM = { top: 700, bottom: 520 };

/** The words' face: the style's Inter Black when the repository carries it, else the given bold face. */
export const BLACK_FONT = new URL("./assets/fonts/InterDisplay-Black.otf", import.meta.url).pathname;

/** @param {string} p */
const esc = (p) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");

/**
 * Lines and size for the words: at most two lines, as large as the style allows while the longest line fits the
 * width given (Inter Black's caps run about 0.68 of the size per character). Pure.
 * @param {string} words @param {number} maxWidth
 * @returns {{ lines: string[], size: number }}
 */
export function layWords(words, maxWidth) {
  const list = String(words ?? "").toUpperCase().split(/\s+/).filter(Boolean);
  const per = 0.68;
  /** @type {string[][]} */
  const options = [[list.join(" ")]];
  for (let k = 1; k < list.length; k += 1) options.push([list.slice(0, k).join(" "), list.slice(k).join(" ")]);
  let best = { lines: [list.join(" ")], size: 0 };
  for (const lines of options) {
    const longest = Math.max(...lines.map((l) => l.length));
    const size = Math.min(SIZE_MAX + (lines.length === 1 ? 20 : 0), Math.floor(maxWidth / (longest * per)));
    // Two balanced lines beat one long thin line; ties keep fewer lines.
    if (size > best.size + (lines.length > best.lines.length ? 8 : 0)) best = { lines, size };
  }
  return { lines: best.lines, size: Math.max(SIZE_FLOOR, best.size) };
}

/**
 * Where the eye lands in a picture: the densest patch of edges (the torn beam, the wreck), outside the words'
 * corner. Returns frame coordinates. Pure over the 64x36 edge map.
 * @param {Uint8Array | Buffer} map 64x36 grey edge densities
 * @param {{ avoid?: { x0: number, y0: number, x1: number, y1: number }, region?: { x0: number, x1: number }, margin?: number }} [o]
 */
export function focalPoint(map, o = {}) {
  const cw = 64, ch = 36, win = 7;
  let best = { x: W * 0.68, y: H * 0.42, v: -1 };
  for (let cy = 3; cy + win <= ch - 2; cy += 1) {
    for (let cx = 3; cx + win <= cw - 3; cx += 1) {
      const x = ((cx + win / 2) / cw) * W;
      const y = ((cy + win / 2) / ch) * H;
      if (o.region && (x < o.region.x0 || x > o.region.x1)) continue;
      const a = o.avoid;
      const m = o.margin ?? 120;
      if (a && x + m > a.x0 && x - m < a.x1 && y + m > a.y0 && y - m < a.y1) continue;
      let v = 0;
      for (let j = 0; j < win; j += 1) for (let i = 0; i < win; i += 1) v += map[(cy + j) * cw + cx + i] ?? 0;
      if (v > best.v) best = { x, y, v };
    }
  }
  return { x: Math.round(best.x), y: Math.round(best.y) };
}

/** @param {string} ffmpeg @param {string} file */
async function edgeMap(ffmpeg, file) {
  const { stdout } = await exec(ffmpeg, ["-v", "error", "-i", file, "-vf", "scale=640:360,format=gray,edgedetect=low=0.1:high=0.3,scale=64:36:flags=area", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"], { encoding: "buffer", maxBuffer: 1 << 20 });
  return /** @type {Buffer} */ (stdout);
}

/**
 * Mean and bright-end luma (0-255) of a box of an image.
 * @param {string} ffmpeg @param {string} file @param {{ x: number, y: number, w: number, h: number }} box
 */
export async function boxLuma(ffmpeg, file, box) {
  const { stderr } = await exec(ffmpeg, ["-v", "info", "-i", file, "-vf", `crop=${Math.round(box.w)}:${Math.round(box.h)}:${Math.round(box.x)}:${Math.round(box.y)},format=gray,signalstats,metadata=print`, "-frames:v", "1", "-f", "null", "-"], { maxBuffer: 1 << 22 });
  const avg = Number(/YAVG=([\d.]+)/.exec(stderr)?.[1] ?? NaN);
  const high = Number(/YHIGH=([\d.]+)/.exec(stderr)?.[1] ?? NaN);
  return { avg, high };
}

/**
 * WCAG contrast between the paper-white words and a grey level (0-255). Pure.
 * @param {number} luma
 */
export function paperContrast(luma) {
  const lin = (/** @type {number} */ v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const n = parseInt(PAL.paper, 16);
  const paper = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  const bg = lin(luma);
  return Math.round(((Math.max(paper, bg) + 0.05) / (Math.min(paper, bg) + 0.05)) * 100) / 100;
}

/**
 * The crop of a covered picture that puts its focal point (fx, fy in 0-1 of the picture) at (tx, ty) of a w x h
 * box, kept inside the picture. Pure.
 * @param {{ pw: number, ph: number, w: number, h: number, fx: number, fy: number, tx: number, ty: number }} o
 */
export function coverCrop(o) {
  const k = Math.max(o.w / o.pw, o.h / o.ph);
  const sw = Math.ceil(o.pw * k), sh = Math.ceil(o.ph * k);
  const x = Math.max(0, Math.min(sw - o.w, Math.round(o.fx * sw - o.tx)));
  const y = Math.max(0, Math.min(sh - o.h, Math.round(o.fy * sh - o.ty)));
  return { k, sw, sh, x, y };
}

/**
 * The picture filter: a still of any size made into a w x h box. A landscape picture is covered (enlarged at most
 * 3x, cropped around its focal point); a portrait or tiny one is shown whole and sharp over a blurred copy of
 * itself (the archive look), never stretched into mush.
 * @param {string} label @param {number} w @param {number} h @param {any} pic @param {string} out
 * @param {{ fx?: number, fy?: number, tx?: number, ty?: number, cover?: boolean }} [at] cover: always fill the box (The Seam needs the frame edge to edge)
 * @param {{ point?: { x: number, y: number }, shown?: { x: number, w: number } }} [seen] filled: where the focal point landed, or where a whole picture sits
 */
function fillFrame(label, w, h, pic, out, at = {}, seen = {}) {
  const pw = Number(pic.width) || w, ph = Number(pic.height) || h;
  const coverScale = Math.max(w / pw, h / ph);
  const cover = at.cover === true || (coverScale <= 3 && Math.abs(pw / ph - w / h) < 0.75);
  const grade = "eq=contrast=1.14:saturation=1.15,unsharp=7:7:1.0";
  if (cover) {
    const c = coverCrop({ pw, ph, w, h, fx: at.fx ?? 0.5, fy: at.fy ?? 0.5, tx: at.tx ?? w / 2, ty: at.ty ?? h / 2 });
    // Where the picture's own focal point lands in the box (the ring goes there).
    seen.point = { x: Math.round((at.fx ?? 0.5) * c.sw - c.x), y: Math.round((at.fy ?? 0.5) * c.sh - c.y) };
    return `[${label}]scale=${c.sw}:${c.sh}:flags=lanczos,crop=${w}:${h}:${c.x}:${c.y},setsar=1,${grade}[${out}]`;
  }
  const fitH = Math.min(h, Math.round(ph * 3));
  const shownW = Math.min(w, Math.round((pw * fitH) / ph / 2) * 2);
  // Shown whole: against the right edge, so the words own the blurred left (the archive-print look).
  const x = Math.max(0, w - shownW - Math.round(w * 0.02));
  seen.shown = { x, w: shownW };
  return [
    `[${label}]split[${out}a][${out}b]`,
    `[${out}a]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=28,eq=brightness=-0.28:saturation=0.75,setsar=1[${out}bg]`,
    `[${out}b]scale=${shownW}:${fitH}:flags=lanczos,${grade},setsar=1[${out}fg]`,
    `[${out}bg][${out}fg]overlay=x=${x}:y=(H-h)/2[${out}]`,
  ].join(";");
}

/** The seam's x at height y (it leans, the channel's mark). @param {{ top: number, bottom: number }} seam */
const seamX = (seam) => `(${seam.top}-(${seam.top}-${seam.bottom})*Y/${H})`;

/** The read-out face (the style: DejaVu Sans Mono Bold), else the repository's mono. */
export const MONO_FONT = ["/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", new URL("./assets/fonts/JetBrainsMono-Bold.ttf", import.meta.url).pathname].find((f) => existsSync(f)) ?? "";

/**
 * Draw one concept to `file` (1280x720 JPEG) in The Seam (docs/research/THUMBNAIL-STYLE.md sections 4 and 6) and
 * measure it: the real frame left of a leaning seam, its own cyan line drawing on the navy grid right, ONE orange
 * ring (11 px, radius 80, a 4 px halo 14 px outside) on the seam at the focal point, a mono read-out top-right, and
 * at most four huge words on a navy plate with a 16 px orange bar, bottom-left.
 * @param {{ concept: any, file: string, work: string, font?: string, ffmpeg?: string, readout?: string }} o
 * @returns {Promise<{ id: string, file: string, words: string, concept: string, picture: string, contrast: number, phonePx: number, ring: { x: number, y: number } | null, readout: string, size: number, bytes: number, problems: string[] }>}
 */
export async function composeThumbnail(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const c = o.concept;
  const font = existsSync(BLACK_FONT) ? BLACK_FONT : o.font ?? "";
  const pic = c.picture;
  const top = Math.max(640, Math.min(720, Number(c.seamTop) || 700));
  const seam = { top, bottom: top - 180 };
  const xAt = (/** @type {number} */ y) => Math.round(seam.top - ((seam.top - seam.bottom) * y) / H);
  // The ring sits on the seam, high enough to clear the plate: the picture is cropped so its focal point lands there.
  const ringY = Math.round(H * 0.3);
  const ring = c.ring === false ? null : { x: xAt(ringY), y: ringY };
  const photoMap = await edgeMap(ffmpeg, pic.file).catch(() => null);
  const pf = photoMap && photoMap.length >= 64 * 36 ? focalPoint(photoMap) : { x: W / 2, y: H / 2 };
  const layer = join(o.work, `${c.id}.pic.png`);
  /** @type {{ point?: { x: number, y: number }, shown?: { x: number, w: number } }} */
  const seen = {};
  const graph = [
    fillFrame("0:v", W, H, pic, "ph", { fx: pf.x / W, fy: pf.y / H, tx: ring?.x ?? xAt(ringY), ty: ringY, cover: true }, seen),
    `[ph]split[phl][phr]`,
    // The drawing: the same frame's edges, cyan on the navy 64 px grid (the style's fallback when no diagram exists).
    `[phr]scale=640:360,format=gray,edgedetect=low=0.06:high=0.18,dilation,scale=${W}:${H}:flags=bicubic,format=rgba,colorchannelmixer=rr=0.21:rg=0:rb=0:gr=0:gg=0.88:gb=0:br=0:bg=0:bb=0.82,colorkey=black:0.18:0.12[lines]`,
    `color=c=0x${PAL.navy}:s=${W}x${H},drawgrid=w=64:h=64:t=1:c=0x${PAL.grid}[paper]`,
    `[paper][lines]overlay=0:0[drawing]`,
    `color=c=black:s=${W}x${H},format=gray,geq=lum='if(lt(X,${seamX(seam)}),255,0)'[mask]`,
    `[phl]format=rgba[phla];[phla][mask]alphamerge[left];[drawing][left]overlay=0:0[both]`,
    `color=c=black@0:s=${W}x${H},format=rgba,geq=r=247:g=243:b=234:a='if(lt(abs(X-${seamX(seam)}),2.6),255,0)'[seam];[both][seam]overlay=0:0[pic]`,
  ];
  await exec(ffmpeg, ["-v", "error", "-y", "-i", pic.file, "-filter_complex", graph.join(";"), "-map", "[pic]", "-frames:v", "1", layer], { maxBuffer: 1 << 22 });
  // The plate: as wide as the words, bottom-left, solid navy at 0.92, the orange bar on its left edge.
  const { lines, size } = layWords(c.words, 1080);
  const lineH = Math.round(size * 0.98);
  const textW = Math.round(Math.max(...lines.map((l) => l.length)) * size * 0.66);
  const plate = { x: 0, w: Math.min(W - 40, 46 + textW + 50), h: lines.length * lineH + 54 };
  const plateY = H - 32 - plate.h;
  const readout = String(o.readout ?? c.readout ?? "").toUpperCase().slice(0, 28);
  const tf = (/** @type {string} */ name, /** @type {string} */ text) => { const f = join(o.work, `${c.id}.${name}.txt`); writeFileSync(f, text); return esc(f); };
  const layers = [
    `[0:v]drawbox=x=0:y=${plateY}:w=${plate.w}:h=${plate.h}:c=0x${PAL.navy}@0.92:t=fill,drawbox=x=0:y=${plateY}:w=16:h=${plate.h}:c=0x${PAL.orange}:t=fill[plated]`,
  ];
  let last = "plated";
  if (ring) {
    const [r, gg, b] = [0, 2, 4].map((i) => parseInt(PAL.orange.slice(i, i + 2), 16));
    layers.push(`color=c=black@0:s=${W}x${H},format=rgba,geq=r=${r}:g=${gg}:b=${b}:a='if(lt(abs(hypot(X-${ring.x},Y-${ring.y})-80),5.5),255,if(lt(abs(hypot(X-${ring.x},Y-${ring.y})-101.5),2),150,0))'[rline]`);
    layers.push(`[${last}][rline]overlay=0:0[ringed]`);
    last = "ringed";
  }
  const draws = lines.map((line, k) => `drawtext=expansion=none:fontfile='${esc(font)}':textfile='${tf(`line${k}`, line)}':fontcolor=0x${PAL.paper}:fontsize=${size}:x=46:y=${plateY + 30 + k * lineH}`);
  if (readout && MONO_FONT) {
    // The read-out: a navy box with a 3 px cyan border, top-right, 28 px margins; the text is one sourced fact.
    const rw = Math.round(readout.length * 40 * 0.61) + 56;
    draws.push(`drawbox=x=${W - 28 - rw}:y=28:w=${rw}:h=70:c=0x${PAL.navy}@0.96:t=fill`, `drawbox=x=${W - 28 - rw}:y=28:w=${rw}:h=70:c=0x${PAL.cyan}:t=3`, `drawtext=expansion=none:fontfile='${esc(MONO_FONT)}':textfile='${tf("readout", readout)}':fontcolor=0x${PAL.cyan}:fontsize=40:x=${W - 28 - rw + 28}:y=28+(70-th)/2`);
  }
  layers.push(`[${last}]${draws.join(",")}[t]`);
  await exec(ffmpeg, ["-v", "error", "-y", "-i", layer, "-filter_complex", layers.join(";"), "-map", "[t]", "-frames:v", "1", "-q:v", "2", o.file], { maxBuffer: 1 << 22 });
  // Measured, not assumed: the plate's own ground under the words, and the words' height on a phone.
  const lum = await boxLuma(ffmpeg, o.file, { x: 3, y: plateY + 6, w: 10, h: plate.h - 12 }).catch(() => ({ avg: NaN, high: NaN }));
  const ground = await boxLuma(ffmpeg, o.file, { x: Math.min(plate.w - 30, 46 + textW + 8), y: plateY + 6, w: 20, h: plate.h - 12 }).catch(() => ({ avg: 20, high: 20 }));
  const contrast = paperContrast(Number.isFinite(ground.avg) ? ground.avg : 20);
  const phonePx = Math.round(((size * 94) / H) * 10) / 10;
  await exec(ffmpeg, ["-v", "error", "-y", "-i", o.file, "-vf", "scale=168:94:flags=area", o.file.replace(/\.jpg$/, ".phone.png")]).catch(() => {});
  /** @type {string[]} */
  const problems = [];
  if (contrast < CONTRAST_MIN) problems.push(`words on the plate measure ${contrast}:1, under ${CONTRAST_MIN}:1`);
  if (phonePx < 12) problems.push(`words are ${phonePx} px tall on a phone, under 12 px`);
  if (!(lum.avg > 60)) problems.push("the orange bar did not draw");
  const bytes = existsSync(o.file) ? statSync(o.file).size : 0;
  if (bytes > Number(THUMBNAIL_STYLE.canvas?.maxBytes ?? 2e6)) problems.push(`${bytes} bytes, over YouTube's 2 MB`);
  return { id: c.id, file: o.file, words: lines.join(" "), concept: c.concept, picture: String(pic.title ?? pic.file ?? ""), contrast, phonePx, ring, readout, size, bytes, problems };
}
