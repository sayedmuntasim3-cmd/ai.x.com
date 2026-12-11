/**
 * W13: the free facts the visual editor needs about one picture: size, whether it is a page of text, and (when
 * tesseract is installed) the text lines with their boxes. Without tesseract the edge-density test still finds
 * text pages; the editor then crops to a middle band instead of the matching line. Zero cost, nothing sent out.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/** A page of text reads as many fine edges over most of the frame, low colour. Measured on a 640-wide gray copy. */
export const TEXT_PAGE = Object.freeze({ edgesMin: 6, coverMin: 0.55, paperMin: 175 });

/**
 * A page of text is fine edges over most of the frame ON PAPER (a bright frame). A photograph has edges everywhere too, but its mean
 * brightness is mid-grey: without this every real photograph of the Hyatt bank (mean 98-165) was classed a text page, cropped as a
 * document and refused as a fill, while the report pages (mean 192+) are the ones that are.
 * @param {{ edges: number, bandShare: number, lum: number }} m
 */
export function isTextPage(m) {
  return Number.isFinite(m.edges) && m.edges >= TEXT_PAGE.edgesMin && m.bandShare >= TEXT_PAGE.coverMin && !(Number.isFinite(m.lum) && m.lum < TEXT_PAGE.paperMin);
}

/** @param {string} tsv tesseract `tsv` output @param {number} W @param {number} H @returns {{ text: string, box: { x: number, y: number, w: number, h: number } }[]} */
export function linesFromTsv(tsv, W, H) {
  /** @type {Map<string, { words: string[], x0: number, y0: number, x1: number, y1: number }>} */
  const by = new Map();
  for (const row of String(tsv).split("\n").slice(1)) {
    const c = row.split("\t");
    if (c.length < 12 || Number(c[10]) < 40 || !c[11].trim()) continue;
    const key = `${c[2]}-${c[3]}-${c[4]}`, [l, t, w, h] = [Number(c[6]), Number(c[7]), Number(c[8]), Number(c[9])];
    const e = by.get(key) ?? { words: [], x0: l, y0: t, x1: l + w, y1: t + h };
    e.words.push(c[11]); e.x0 = Math.min(e.x0, l); e.y0 = Math.min(e.y0, t); e.x1 = Math.max(e.x1, l + w); e.y1 = Math.max(e.y1, t + h);
    by.set(key, e);
  }
  return [...by.values()].map((e) => ({ text: e.words.join(" "), box: { x: e.x0 / W, y: e.y0 / H, w: (e.x1 - e.x0) / W, h: (e.y1 - e.y0) / H } }));
}

/** @param {string} file @param {{ ffmpeg?: string, ffprobe?: string }} [o] */
export async function probePicture(file, o = {}) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg", ffprobe = o.ffprobe ?? "ffprobe";
  const dim = await run(ffprobe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file]).then((r) => r.stdout.trim().split(",").map(Number)).catch(() => [0, 0]);
  const [width, height] = dim;
  const avg = async (/** @type {string} */ vf) => {
    const r = await run(ffmpeg, ["-v", "error", "-i", file, "-vf", `${vf},signalstats,metadata=print:file=-`, "-frames:v", "1", "-f", "null", "-"]).catch((e) => ({ stdout: String(e.stdout ?? "") }));
    return Number(/lavfi\.signalstats\.YAVG=([\d.]+)/.exec(r.stdout)?.[1] ?? NaN);
  };
  const edges = await avg("scale=640:-2,format=gray,edgedetect=low=0.08:high=0.2");
  // coverage: how many of 4 horizontal bands carry edges of their own
  let bands = 0;
  for (let k = 0; k < 4; k += 1) if ((await avg(`scale=640:-2,format=gray,crop=iw:ih/4:0:ih*${k}/4,edgedetect=low=0.08:high=0.2`)) >= TEXT_PAGE.edgesMin * 0.6) bands += 1;
  const lum = await avg("scale=64:-2,format=gray");
  const textHeavy = isTextPage({ edges, bandShare: bands / 4, lum });
  /** @type {any[]} */ let lines = [];
  if (textHeavy) {
    const tsv = await run("tesseract", [file, "-", "--psm", "4", "tsv"], { maxBuffer: 16e6 }).then((r) => r.stdout).catch(() => "");
    if (tsv) lines = linesFromTsv(tsv, width, height);
  }
  return { width, height, edges, lum, textHeavy, lines };
}
