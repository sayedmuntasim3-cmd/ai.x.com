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
 * @param {{ fx?: number, fy?: number, tx?: number, ty?: number }} [at]
 * @param {{ point?: { x: number, y: number }, shown?: { x: number, w: number } }} [seen] filled: where the focal point landed, or where a whole picture sits
 */
function fillFrame(label, w, h, pic, out, at = {}, seen = {}) {
  const pw = Number(pic.width) || w, ph = Number(pic.height) || h;
  const coverScale = Math.max(w / pw, h / ph);
  const cover = coverScale <= 3 && Math.abs(pw / ph - w / h) < 0.75;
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

/**
 * Draw one concept to `file` (1280x720 JPEG) and measure it.
 * @param {{ concept: any, file: string, work: string, font?: string, ffmpeg?: string }} o
 * @returns {Promise<{ id: string, file: string, words: string, concept: string, picture: string, contrast: number, phonePx: number, ring: { x: number, y: number } | null, bytes: number, problems: string[] }>}
 */
export async function composeThumbnail(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const c = o.concept;
  const font = existsSync(BLACK_FONT) ? BLACK_FONT : o.font ?? "";
  const pic = c.picture;
  const seam = c.layout === "seam" ? { top: 930, bottom: 800 } : SEAM;
  // 1. The picture layer alone, cropped around the picture's own focal point.
  const photoMap = await edgeMap(ffmpeg, pic.file).catch(() => null);
  const pf = photoMap && photoMap.length >= 64 * 36 ? focalPoint(photoMap) : { x: W / 2, y: H / 2 };
  const fx = pf.x / W, fy = pf.y / H;
  const layer = join(o.work, `${c.id}.pic.png`);
  /** @type {string[]} */
  let inputs = ["-i", pic.file];
  /** @type {string[]} */
  const graph = [];
  /** @type {{ point?: { x: number, y: number }, shown?: { x: number, w: number } }} */
  const seen = {};
  if (c.layout === "split" && c.before?.file) {
    inputs = [...inputs, "-i", c.before.file];
    // Before on the left, after on the right, each in its own wide half, a leaning seam between them.
    const half = Math.round(W * 0.62);
    graph.push(fillFrame("1:v", half, H, c.before, "bef"), fillFrame("0:v", half, H, pic, "aft", { fx, fy }));
    graph.push(`color=c=0x${PAL.navy}:s=${W}x${H},format=rgba[cv]`);
    graph.push(`[cv][aft]overlay=x=${W - half}:y=0[cva]`);
    graph.push(`color=c=black:s=${W}x${H},format=gray,geq=lum='if(lt(X,${seamX(seam)}),255,0)'[mask]`);
    graph.push(`[bef]pad=${W}:${H}:0:0,format=rgba[befp];[befp][mask]alphamerge[befm];[cva][befm]overlay=0:0[pic]`);
  } else if (c.layout === "seam") {
    // The photograph of the failed part, its focal point left of the seam, turning into a cyan line drawing past it.
    graph.push(fillFrame("0:v", W, H, pic, "ph", { fx, fy, tx: seam.bottom - 280, ty: H * 0.64 }, seen));
    graph.push(`[ph]split[phl][phr]`);
    graph.push(`[phr]scale=640:360,format=gray,edgedetect=low=0.06:high=0.18,dilation,scale=${W}:${H}:flags=bicubic,format=rgba,colorchannelmixer=rr=0.21:rg=0:rb=0:gr=0:gg=0.88:gb=0:br=0:bg=0:bb=0.82,colorkey=black:0.18:0.12[lines]`);
    graph.push(`color=c=0x${PAL.navy}:s=${W}x${H},drawgrid=w=64:h=64:t=1:c=0x${PAL.grid}[paper]`);
    graph.push(`[paper][lines]overlay=0:0[drawing]`);
    graph.push(`color=c=black:s=${W}x${H},format=gray,geq=lum='if(lt(X,${seamX(seam)}),255,0)'[mask]`);
    graph.push(`[phl]format=rgba[phla];[phla][mask]alphamerge[left];[drawing][left]overlay=0:0[pic]`);
  } else {
    graph.push(fillFrame("0:v", W, H, pic, "pic", { fx, fy, tx: W * 0.62, ty: H / 2 }, seen));
  }
  await exec(ffmpeg, ["-v", "error", "-y", ...inputs, "-filter_complex", graph.join(";"), "-map", "[pic]", "-frames:v", "1", layer], { maxBuffer: 1 << 22 });
  // 2. Where the eye lands on the layer, and the words in the other half (top or bottom), left-aligned.
  const map = await edgeMap(ffmpeg, layer).catch(() => null);
  const region = c.layout === "seam" ? { x0: 140, x1: seam.bottom - 40 } : { x0: 200, x1: W - 140 };
  // The picture's own focal point where the crop put it; a picture shown whole is read again on the layer.
  const inside = seen.point && seen.point.x > 120 && seen.point.x < W - 120 && seen.point.y > 110 && seen.point.y < H - 110 ? seen.point : null;
  const eye = inside ?? (map && map.length >= 64 * 36 ? focalPoint(map, { region }) : { x: Math.round(W * 0.66), y: Math.round(H * 0.45) });
  const top = Boolean(c.ring) && eye.y > H * 0.5;
  // A picture shown whole leaves the left for the words; otherwise they may run the frame's width.
  const room = c.layout === "seam" ? seam.bottom - 70 : c.layout === "full" && seen.shown && seen.shown.w < W * 0.7 ? Math.max(560, seen.shown.x - 40) : 1120;
  const { lines, size } = layWords(c.words, room);
  const lineH = Math.round(size * 1.0);
  const textW = Math.min(W - 80, Math.max(...lines.map((l) => l.length)) * size * 0.68 + 40);
  const textY = top ? 44 : H - 50 - lines.length * lineH;
  const textBox = { x: 40, y: textY, w: textW, h: lines.length * lineH + 20 };
  const clear = (/** @type {{ x: number, y: number }} */ p) => !(p.x + 96 > textBox.x && p.x - 96 < textBox.x + textBox.w && p.y + 96 > textBox.y && p.y - 96 < textBox.y + textBox.h);
  const ring = !c.ring ? null : inside && clear(inside) ? inside : (map && map.length >= 64 * 36 ? focalPoint(map, { region, margin: 96, avoid: { x0: textBox.x, y0: textBox.y, x1: textBox.x + textBox.w, y1: textBox.y + textBox.h } }) : eye);
  // 3. The shade behind the words, darker until the measured contrast passes the style's floor.
  const base = join(o.work, `${c.id}.base.png`);
  const draw = async (/** @type {number} */ shade) => {
    const a = Math.round(Math.min(1, shade) * 255).toString(16).padStart(2, "0");
    const g = [`gradients=s=${W}x${H}:c0=0x${PAL.navy}${a}:c1=0x${PAL.navy}00:x0=0:y0=${top ? 0 : H}:x1=${Math.round(W * 0.8)}:y1=${top ? Math.round(H * 0.8) : Math.round(H * 0.2)}:nb_colors=2,format=rgba[shade]`, `[0:v][shade]overlay=0:0[shaded]`];
    if (c.layout !== "full") g.push(`color=c=black@0:s=${W}x${H},format=rgba,geq=r=247:g=243:b=234:a='if(lt(abs(X-${seamX(seam)}),3),255,0)'[seam];[shaded][seam]overlay=0:0[out]`);
    else g.push(`[shaded]null[out]`);
    await exec(ffmpeg, ["-v", "error", "-y", "-i", layer, "-filter_complex", g.join(";"), "-map", "[out]", "-frames:v", "1", base], { maxBuffer: 1 << 22 });
    return boxLuma(ffmpeg, base, textBox);
  };
  let shade = 0.86;
  let lum = await draw(shade);
  for (let k = 0; k < 3 && paperContrast(lum.avg) < CONTRAST_MIN; k += 1) { shade += 0.06; lum = await draw(shade); }
  const contrast = paperContrast(lum.avg);
  // 4. One orange ring on the focal point (with a soft dark edge so it reads on any ground), then the words.
  const layers = [];
  if (ring) {
    const R = 112, T = 10;
    const [r, gg, b] = [0, 2, 4].map((i) => parseInt(PAL.orange.slice(i, i + 2), 16));
    layers.push(`color=c=black@0:s=${W}x${H},format=rgba,geq=r=0:g=0:b=0:a='if(lt(abs(hypot(X-${ring.x},Y-${ring.y})-${R}),${T + 7}),170,0)',gblur=sigma=5[rshadow]`);
    layers.push(`color=c=black@0:s=${W}x${H},format=rgba,geq=r=${r}:g=${gg}:b=${b}:a='if(lt(abs(hypot(X-${ring.x},Y-${ring.y})-${R}),${T}),255,0)'[rline]`);
  }
  const texts = lines.map((line, k) => {
    const tf = join(o.work, `${c.id}.line${k}.txt`);
    writeFileSync(tf, line);
    const last = k === lines.length - 1 && lines.length > 1;
    return `drawtext=expansion=none:fontfile='${esc(font)}':textfile='${esc(tf)}':fontcolor=0x${last ? PAL.cyan : PAL.paper}:fontsize=${size}:borderw=${Math.max(4, Math.round(size / 24))}:bordercolor=0x${PAL.navy}:shadowcolor=black@0.55:shadowx=0:shadowy=8:x=${textBox.x + 10}:y=${textY + k * lineH}`;
  });
  const chain = layers.length ? [...layers, `[0:v][rshadow]overlay=0:0[r1];[r1][rline]overlay=0:0,${texts.join(",")}[t]`] : [`[0:v]${texts.join(",")}[t]`];
  await exec(ffmpeg, ["-v", "error", "-y", "-i", base, "-filter_complex", chain.join(";"), "-map", "[t]", "-frames:v", "1", "-q:v", "2", o.file], { maxBuffer: 1 << 22 });
  // 5. The phone test: the words' height at 168x94, and a phone-size copy to look at.
  const phonePx = Math.round(((size * 94) / H) * 10) / 10;
  await exec(ffmpeg, ["-v", "error", "-y", "-i", o.file, "-vf", "scale=168:94:flags=area", o.file.replace(/\.jpg$/, ".phone.png")]).catch(() => {});
  /** @type {string[]} */
  const problems = [];
  if (contrast < CONTRAST_MIN) problems.push(`words on a ${Math.round(lum.avg)} grey ground measure ${contrast}:1, under ${CONTRAST_MIN}:1`);
  if (phonePx < 12) problems.push(`words are ${phonePx} px tall on a phone, under 12 px`);
  const bytes = existsSync(o.file) ? statSync(o.file).size : 0;
  if (bytes > Number(THUMBNAIL_STYLE.canvas?.maxBytes ?? 2e6)) problems.push(`${bytes} bytes, over YouTube's 2 MB`);
  return { id: c.id, file: o.file, words: lines.join(" "), concept: c.concept, picture: String(pic.title ?? pic.file ?? ""), contrast, phonePx, ring, bytes, problems };
}
