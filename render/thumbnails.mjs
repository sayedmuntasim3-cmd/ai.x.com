/**
 * The three thumbnails of the S7 publishing pack (TH-A, TH-B, TH-C), for
 * YouTube's Test & Compare: a frame from the film's own footage (the scene
 * the brief names when it has a clip, otherwise a different clip each),
 * graded for contrast, with the brief's words large enough to read on a
 * phone. 1280×720 JPEG, under YouTube's 2 MB limit.
 */
import { existsSync, mkdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "./render-film.mjs";

/**
 * @typedef {{ id: string, words: string, image: string, scenes: string[] }} ThumbnailBrief
 * @typedef {import("../engine/src/timeline.mjs").Timeline} Timeline
 */

/**
 * Read the thumbnail table of S7 (rows "| TH-A | ... |").
 * @param {string} s7
 * @returns {ThumbnailBrief[]}
 */
export function thumbnailBriefs(s7) {
  const rows = s7.split("\n").filter((l) => /^\s*\|/.test(l)).map((l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()));
  const header = rows.find((r) => r.some((c) => /^words$/i.test(c)));
  const col = (/** @type {RegExp} */ re, /** @type {number} */ fallback) => { const i = header ? header.findIndex((c) => re.test(c)) : -1; return i >= 0 ? i : fallback; };
  const words = col(/^words$/i, 3);
  const image = col(/^image$/i, 2);
  const source = col(/^source$/i, 4);
  return rows.filter((r) => /^TH-[A-Z]$/.test(r[0] ?? "")).map((r) => ({
    id: r[0],
    words: (r[words] ?? "").replace(/^["“]|["”]$/g, "").trim(),
    image: r[image] ?? "",
    scenes: [...new Set(`${r[image] ?? ""} ${r[source] ?? ""}`.match(/\bSC\d{4,5}\b/g) ?? [])],
  })).filter((b) => b.words);
}

/**
 * @param {{ briefs: ThumbnailBrief[], timeline: Timeline, fetchClip: (url: string) => Promise<string>, outBase: string, workDir?: string, font?: string, ffmpeg?: string }} o
 * @returns {Promise<{ id: string, file: string, frameFrom: string, bytes: number }[]>}
 */
export async function renderThumbnails(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const clips = o.timeline.video.filter((v) => v.type === "clip" && v.url);
  const used = new Set();
  const out = [];
  mkdirSync(join(o.outBase, ".."), { recursive: true });
  for (const [k, b] of o.briefs.entries()) {
    // The scene the brief names, else a clip no other thumbnail uses, spread across the film.
    let seg = clips.find((v) => b.scenes.includes(v.scene) && !used.has(v.url));
    if (!seg && clips.length) {
      const spread = clips.filter((v) => !used.has(v.url));
      seg = spread[Math.floor(((k + 0.5) / Math.max(1, o.briefs.length)) * spread.length)] ?? spread[0];
    }
    if (seg) used.add(seg.url);
    /** @type {string[]} */
    let input;
    let from = "card";
    if (seg?.url) {
      try {
        const file = await o.fetchClip(seg.url);
        // A photograph has one frame: seeking into it would leave nothing to draw.
        input = seg.still ? ["-i", file] : ["-ss", String(Math.min(2, (seg.end - seg.start) / 2).toFixed(2)), "-i", file];
        from = seg.scene;
      } catch {
        input = ["-f", "lavfi", "-i", "color=c=0x0b110e:s=1280x720"];
      }
    } else {
      input = ["-f", "lavfi", "-i", "color=c=0x0b110e:s=1280x720"];
    }
    const lines = wrap(b.words.toUpperCase(), 14);
    const longest = Math.max(...lines.map((l) => l.length));
    const size = Math.round(Math.min(150, 1100 / Math.max(6, longest) * 1.7));
    const lineH = Math.round(size * 1.08);
    const esc = (/** @type {string} */ p) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
    // The look documentary thumbnails use now: a punchy, sharpened frame, a dark fade behind the words,
    // white lines with the last (the payoff) in yellow, thick black outline, readable at phone size.
    const words = lines.map((line, k) => {
      const textFile = o.workDir ? join(o.workDir, `thumb.${b.id}.${k}.txt`) : `${o.outBase}.${b.id}.${k}.txt`;
      writeFileSync(textFile, line);
      const last = k === lines.length - 1 && lines.length > 1;
      return `drawtext=expansion=none:fontfile='${esc(o.font ?? "")}':textfile='${esc(textFile)}':fontcolor=${last ? "0xFFD23F" : "0xFFFFFF"}:fontsize=${size}:borderw=${Math.round(size / 13)}:bordercolor=black:shadowcolor=black@0.6:shadowx=4:shadowy=6:x=64:y=h-64-${(lines.length - k) * lineH}`;
    });
    const graph = [
      "[0]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1,eq=contrast=1.2:saturation=1.2:brightness=-0.02,unsharp=5:5:0.9,vignette=PI/3.6[pic]",
      "gradients=s=1280x720:c0=0x00000000:c1=0x000000D0:x0=0:y0=300:x1=0:y1=720:nb_colors=2,format=rgba[shade]",
      `[pic][shade]overlay=format=auto${o.font ? "," + words.join(",") : ""}`,
    ].join(";");
    const file = `${o.outBase}.${b.id}.jpg`;
    await run(ffmpeg, ["-v", "error", "-y", ...input, "-filter_complex", graph, "-frames:v", "1", "-q:v", "3", file + ".part.jpg"]);
    renameSync(file + ".part.jpg", file);
    out.push({ id: b.id, file, frameFrom: from, bytes: existsSync(file) ? statSync(file).size : 0 });
  }
  return out;
}

/**
 * Read a rendered thumbnail and report whether its text is legible at mobile
 * size (168×94): the white words on the dark plate must reach 3:1.
 * Node-only (uses sharp); call from render/, never from engine/src/.
 * @param {string} imagePath
 * @returns {Promise<{ ok: boolean, problems: string[], contrastRatio: number | null }>}
 */
export async function thumbnailReadable(imagePath) {
  try {
    const sharp = (await import("sharp")).default;
    const { data, info } = await sharp(imagePath).raw().toBuffer({ resolveWithObject: true });
    const width = info.width ?? 1280;
    const height = info.height ?? 720;
    const lum = (/** @type {number} */ r, /** @type {number} */ g, /** @type {number} */ b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    let textSum = 0, textCount = 0;
    for (let y = Math.round(height * 0.4); y < Math.round(height * 0.6); y += 4) {
      for (let x = Math.round(width * 0.3); x < Math.round(width * 0.7); x += 4) {
        const idx = (y * width + x) * (info.channels ?? 4);
        if (idx + 2 < data.length) { textSum += lum(data[idx], data[idx + 1], data[idx + 2]); textCount++; }
      }
    }
    let bgSum = 0, bgCount = 0;
    for (let y = Math.round(height * 0.75); y < height; y += 4) {
      for (let x = Math.round(width * 0.1); x < Math.round(width * 0.9); x += 4) {
        const idx = (y * width + x) * (info.channels ?? 4);
        if (idx + 2 < data.length) { bgSum += lum(data[idx], data[idx + 1], data[idx + 2]); bgCount++; }
      }
    }
    const textLum = textCount ? textSum / textCount : 0.5;
    const bgLum = bgCount ? bgSum / bgCount : 0.5;
    const L1 = Math.max(textLum, bgLum);
    const L2 = Math.min(textLum, bgLum);
    const contrastRatio = (L1 + 0.05) / (L2 + 0.05);
    const problems = [];
    if (contrastRatio < 3.0) problems.push(`contrast ${contrastRatio.toFixed(2)} is below 3.0`);
    return { ok: problems.length === 0, problems, contrastRatio: Number(contrastRatio.toFixed(2)) };
  } catch (e) {
    return { ok: false, problems: [e instanceof Error ? e.message : "could not read thumbnail"], contrastRatio: null };
  }
}

/** @param {string} text @param {number} n */
function wrap(text, n) {
  const lines = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + " " + w).length > n) { lines.push(line); line = w; } else line = line ? line + " " + w : w;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}
