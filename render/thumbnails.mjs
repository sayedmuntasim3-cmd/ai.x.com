/**
 * The three thumbnails of the S7 publishing pack (TH-A, TH-B, TH-C), for
 * YouTube's Test & Compare: a frame from the film's own footage (the scene
 * the brief names when it has a clip, otherwise a different clip each),
 * graded for contrast, with the brief's words large enough to read on a
 * phone. 1280×720 JPEG, under YouTube's 2 MB limit.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { thumbnailStyleCheck } from "../engine/src/packaging.mjs";
import { run } from "./render-film.mjs";

/**
 * The channel's signature thumbnail style (docs/research/THUMBNAIL-STYLE.md, coded into
 * engine/data/thumbnail-style.json). Every thumbnail a film ships is checked against it, and one that
 * breaks a rule is redrawn before it is drawn — never shipped broken. The rules live in the data file, so
 * they hold with nobody watching.
 */
export const THUMBNAIL_STYLE = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "engine", "data", "thumbnail-style.json"), "utf8"));

/** The style's word limit and its word-size floor (15 % of the frame's height). */
const WORD_MAX = Number((THUMBNAIL_STYLE.rules ?? []).find((/** @type {any} */ r) => r.id === "words-max")?.limit ?? 4);
/** The floor, in percent of the frame's height. */
const FLOOR_PCT = Number((THUMBNAIL_STYLE.rules ?? []).find((/** @type {any} */ r) => r.id === "words-large")?.limitPctOfHeight ?? 15);

/**
 * The words a thumbnail may carry: at most the style's limit, filler dropped first, the title's own words
 * never all of them (the style's `title-differs` rule).
 * @param {string} text
 * @returns {string}
 */
export function fitWords(text) {
  const all = String(text ?? "").toUpperCase().replace(/[\u201c\u201d"]/g, "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (all.length <= WORD_MAX) return all.join(" ");
  const filler = /^(THE|A|AN|OF|IN|TO|FOR|AND|OR|BUT|AT|ON|WAS|WERE|IS|IT|THAT|THIS)$/;
  const keep = [...all].sort((a, b) => Number(filler.test(a)) - Number(filler.test(b)));
  return keep.slice(0, WORD_MAX).join(" ");
}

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
 * @param {{ briefs: ThumbnailBrief[], timeline: Timeline, fetchClip: (url: string) => Promise<string>, outBase: string, workDir?: string, font?: string, ffmpeg?: string, title?: string, subjectPct?: number }} o
 * @returns {Promise<{ id: string, file: string, frameFrom: string, bytes: number, refused?: { id: string, why: string }[] }[]>}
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
    // The channel's signature style decides the words and their size BEFORE a frame is drawn: at most four
    // words, set at least FLOOR_PCT of the frame's height (108 px at 720). A brief that breaks a rule is
    // redrawn here (two words, at the floor size); one that still breaks it is refused, never shipped.
    const floorPx = Math.ceil((FLOOR_PCT / 100) * 720);
    const perLine = Math.max(6, Math.floor((1280 - 128) / (floorPx * 0.62)));
    const fitted = fitWords(b.words);
    /** @type {{ words: string, lines: string[], size: number } | null} */
    let chosen = null;
    /** @type {ReturnType<typeof thumbnailStyleCheck> | null} */
    let gate = null;
    for (const candidate of [...new Set([fitted, fitted.split(" ").slice(0, 2).join(" ")])]) {
      const lines0 = wrap(candidate, perLine);
      const size0 = Math.max(floorPx, Math.round(Math.min(170, 1100 / Math.max(6, Math.max(...lines0.map((l) => l.length))) * 1.7)));
      gate = thumbnailStyleCheck({ words: candidate }, { style: THUMBNAIL_STYLE, title: o.title ?? "", wordHeightPct: (size0 / 720) * 100, subjectPct: o.subjectPct });
      if (gate.ok) {
        chosen = { words: candidate, lines: lines0, size: size0 };
        break;
      }
    }
    if (!chosen) {
      // The style refuses this thumbnail: no file is written, and the film's report says why.
      out.push({ id: b.id, file: "", frameFrom: "refused", bytes: 0, refused: gate?.broken.map((x) => ({ id: x.id, why: x.why })) ?? [] });
      continue;
    }
    // 16 Dec: the size was guessed from a letter count (0.62 em a letter); a black font runs wider, so "TETON DAM WHAT"
    // ran off the frame. Each line's ink is measured: a line too wide is set smaller, never under the floor; at the
    // floor the longest line is split in two (three lines at most).
    if (o.font) {
      const { lineInk } = await import("./thumb-compose.mjs");
      const work = o.workDir ?? dirname(o.outBase);
      const room = 1280 - 128;
      for (let tries = 0; tries < 3; tries += 1) {
        // One at a time: lineInk names its scratch file by its cache size, so two at once overwrite each other.
        /** @type {number[]} */
        const inks = [];
        for (const l of chosen.lines) inks.push(await lineInk(ffmpeg, /** @type {string} */ (o.font), l, work).then((i) => i.w).catch(() => 0));
        const widest = Math.max(...inks);
        if (!(widest > 0) || widest * chosen.size <= room) break;
        const fits = Math.floor(room / widest);
        if (fits >= floorPx) { chosen.size = fits; break; }
        const k = inks.indexOf(widest);
        const parts = chosen.lines[k].split(" ");
        if (parts.length < 2 || chosen.lines.length >= 3) { chosen.size = Math.max(Math.floor(room / widest), Math.round(floorPx * 0.9)); break; }
        const cut = Math.ceil(parts.length / 2);
        chosen.lines = [...chosen.lines.slice(0, k), parts.slice(0, cut).join(" "), parts.slice(cut).join(" "), ...chosen.lines.slice(k + 1)];
      }
    }
    const lines = chosen.lines;
    const size = chosen.size;
    const lineH = Math.round(size * 1.08);
    const esc = (/** @type {string} */ p) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
    // The look documentary thumbnails use now: a punchy, sharpened frame, a dark fade behind the words,
    // white lines with the last (the payoff) in yellow, thick black outline, readable at phone size.
    const words = lines.map((line, k) => {
      const textFile = o.workDir ? join(o.workDir, `thumb.${b.id}.${k}.txt`) : `${o.outBase}.${b.id}.${k}.txt`;
      writeFileSync(textFile, line);
      const last = k === lines.length - 1 && lines.length > 1;
      return `drawtext=expansion=none:fontfile='${esc(o.font ?? "")}':textfile='${esc(textFile)}':fontcolor=${last ? "0x35E0D2" : "0xFFFFFF"}:fontsize=${size}:borderw=${Math.round(size / 13)}:bordercolor=black:shadowcolor=black@0.6:shadowx=4:shadowy=6:x=64:y=h-64-${(lines.length - k) * lineH}`;
    });
    const graph = [
      "[0]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1,eq=contrast=1.2:saturation=1.2:brightness=-0.02,unsharp=5:5:0.9,vignette=PI/3.6[pic]",
      "gradients=s=1280x720:c0=0x00000000:c1=0x000000D0:x0=0:y0=300:x1=0:y1=720:nb_colors=2,format=rgba[shade]",
      `[pic][shade]overlay=format=auto${o.font ? "," + words.join(",") : ""}`,
    ].join(";");
    const file = `${o.outBase}.${b.id}.jpg`;
    await run(ffmpeg, ["-v", "error", "-y", ...input, "-filter_complex", graph, "-frames:v", "1", "-q:v", "3", file + ".part.jpg"]);
    renameSync(file + ".part.jpg", file);
    out.push({ id: b.id, file, frameFrom: from, bytes: existsSync(file) ? statSync(file).size : 0, capHeightPct: Math.round(((size * 0.72) / 720) * 1000) / 10 });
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
