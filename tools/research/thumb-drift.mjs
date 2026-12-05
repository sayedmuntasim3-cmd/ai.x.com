#!/usr/bin/env node
/**
 * Thumbnail style drift (report only, never a change). Every Monday the craft ledger's newest top films are fetched
 * from i.ytimg.com and measured the way our hero check measures ours: the subject box share (saliency,
 * engine/src/thumb-hero.mjs), the luma contrast and the colour saturation. The medians are compared with the
 * baseline the style was set from (engine/data/thumbnail-style.json "topBaseline", 5 Dec 2026, 30 outliers).
 * A drift is REPORTED (step summary and a warning); the style changes only with the owner's yes (CLAUDE.md, 5 Dec).
 *
 *   node tools/research/thumb-drift.mjs [--ids a,b,c] [--baseline]   (--baseline prints the numbers to store)
 */
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs, promisify } from "node:util";
import { boxArea, saliencyBox } from "../../engine/src/thumb-hero.mjs";

const exec = promisify(execFile);
const root = new URL("../../", import.meta.url).pathname;

/** @param {number[]} v */
const median = (v) => { const s = [...v].filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN; };

/**
 * The measures of one thumbnail file. @param {string} file @param {string} [ffmpeg]
 * @returns {Promise<{ subjectPct: number, contrast: number, saturation: number }>}
 */
export async function measureThumb(file, ffmpeg = "ffmpeg") {
  const { stdout } = await exec(ffmpeg, ["-v", "error", "-i", file, "-vf", "scale=96:54:flags=area,format=rgb24", "-frames:v", "1", "-f", "rawvideo", "-"], { encoding: "buffer", maxBuffer: 1 << 20 });
  const rgb = /** @type {Buffer} */ (stdout);
  const s = saliencyBox(rgb, 96, 54);
  let mean = 0, sat = 0;
  const L = [];
  for (let i = 0; i < 96 * 54; i += 1) {
    const r = rgb[3 * i], g = rgb[3 * i + 1], b = rgb[3 * i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    L.push(l); mean += l;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sat += mx ? (mx - mn) / mx : 0;
  }
  mean /= L.length;
  const sd = Math.sqrt(L.reduce((t, l) => t + (l - mean) ** 2, 0) / L.length);
  return { subjectPct: Math.round(boxArea(s.box) * 1000) / 10, contrast: Math.round(sd * 10) / 10, saturation: Math.round((sat / L.length) * 1000) / 10 };
}

/**
 * The drift between this week's medians and the baseline: a measure that moved more than its tolerance. Pure.
 * @param {{ subjectPct: number, contrast: number, saturation: number }} now
 * @param {{ subjectPct: number, contrast: number, saturation: number, tolerance?: Record<string, number> }} base
 */
export function driftOf(now, base) {
  const tol = { subjectPct: 10, contrast: 8, saturation: 8, ...(base.tolerance ?? {}) };
  return /** @type {const} */ (["subjectPct", "contrast", "saturation"]).filter((k) => Math.abs(now[k] - base[k]) > tol[k]).map((k) => `${k}: ${base[k]} -> ${now[k]} (tolerance ${tol[k]})`);
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { ids: { type: "string" }, baseline: { type: "boolean" } } });
  const style = JSON.parse(readFileSync(join(root, "engine/data/thumbnail-style.json"), "utf8"));
  const ledger = JSON.parse(readFileSync(join(root, "engine/data/craft-ledger.json"), "utf8"));
  const ids = values.ids ? values.ids.split(",") : (ledger.films ?? []).map((/** @type {any} */ f) => f.videoId).filter(Boolean).slice(0, 30);
  const work = join(root, ".thumb-drift");
  mkdirSync(work, { recursive: true });
  /** @type {{ subjectPct: number, contrast: number, saturation: number }[]} */
  const rows = [];
  for (const id of ids) {
    const res = await fetch(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`).catch(() => null);
    if (!res?.ok) continue;
    const f = join(work, `${id}.jpg`);
    writeFileSync(f, Buffer.from(await res.arrayBuffer()));
    // hqdefault is 4:3 with black bars: the 16:9 middle is the thumbnail.
    const g = join(work, `${id}.169.png`);
    await exec("ffmpeg", ["-v", "error", "-y", "-i", f, "-vf", "crop=iw:iw*9/16", g]).catch(() => {});
    rows.push(await measureThumb(g).catch(() => ({ subjectPct: NaN, contrast: NaN, saturation: NaN })));
  }
  const now = { subjectPct: median(rows.map((r) => r.subjectPct)), contrast: median(rows.map((r) => r.contrast)), saturation: median(rows.map((r) => r.saturation)) };
  if (values.baseline) { console.log(JSON.stringify({ ...now, films: rows.length, at: new Date().toISOString().slice(0, 10) })); process.exit(0); }
  const base = style.topBaseline;
  const drift = base ? driftOf(now, base) : ["no baseline stored"];
  const lines = [`### Thumbnail style drift (report only)`, `${rows.length} top thumbnails measured: subject box ${now.subjectPct}% (median), contrast ${now.contrast}, saturation ${now.saturation}%.`, base ? `Baseline ${base.at}: subject ${base.subjectPct}%, contrast ${base.contrast}, saturation ${base.saturation}%.` : "", drift.length ? `DRIFT: ${drift.join("; ")}. The style is unchanged; the owner decides (CLAUDE.md, 5 Dec 2026).` : "No drift: the style still matches the top thumbnails."];
  console.log(lines.filter(Boolean).join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.filter(Boolean).join("\n\n")}\n`, { flag: "a" });
  if (drift.length) console.log(`::warning::Thumbnail style drift: ${drift.join("; ")}`);
}
