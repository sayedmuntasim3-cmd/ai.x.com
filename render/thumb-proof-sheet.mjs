#!/usr/bin/env node
/**
 * The phone-size proof (BIG-7 PART 2): our three thumbnails next to five top-channel thumbnails of the niche, each
 * at 320x180 (a phone's home feed), in one sheet to look at honestly. Free: the top thumbnails are YouTube's own
 * public images (i.ytimg.com), used only for this comparison and never published.
 *
 *   node render/thumb-proof-sheet.mjs --ours out --out out/proof-sheet.png [--top id,id,id,id,id]
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs, promisify } from "node:util";

const exec = promisify(execFile);
/** The default five: the biggest disaster/engineering outliers of our coding (docs/research/data/thumbnail-coding-2026-12.json). */
export const TOP_FIVE = Object.freeze(["BtJUbTa8q0M", "DT6KJIARP9U", "4Tq6jSwGzHk", "Z4oiYtvavTY", "wk6Qr6OO5Xo"]);

/**
 * @param {{ ours: string, out: string, top?: string[], ffmpeg?: string, fetch?: typeof fetch }} o
 * @returns {Promise<{ file: string, ours: number, top: number }>}
 */
export async function proofSheet(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const get = o.fetch ?? fetch;
  const work = join(o.ours, ".proof");
  mkdirSync(work, { recursive: true });
  const ours = ["A", "B", "C"].map((k) => join(o.ours, `thumb-${k}.jpg`)).filter((f) => existsSync(f));
  /** @type {string[]} */
  const top = [];
  for (const id of o.top ?? TOP_FIVE) {
    for (const size of ["maxresdefault", "hqdefault"]) {
      const res = await get(`https://i.ytimg.com/vi/${id}/${size}.jpg`).catch(() => null);
      if (!res?.ok) continue;
      const f = join(work, `${id}.jpg`);
      writeFileSync(f, Buffer.from(await res.arrayBuffer()));
      top.push(f);
      break;
    }
  }
  const tiles = [...ours, ...top];
  if (!tiles.length) return { file: "", ours: 0, top: 0 };
  // Two rows of up to 5 tiles at 320x180 with an 8 px gutter on the feed's dark grey; ours first, marked by an orange line.
  const cols = 4;
  const rows = Math.ceil(tiles.length / cols);
  const parts = tiles.map((_, i) => `[${i}:v]scale=320:180:flags=area:force_original_aspect_ratio=increase,crop=320:180,setsar=1${i < ours.length ? ",drawbox=x=0:y=176:w=320:h=4:c=0xFF6A1A:t=fill" : ""}[t${i}]`);
  const layout = tiles.map((_, i) => `${8 + (i % cols) * 328}_${8 + Math.floor(i / cols) * 188}`).join("|");
  const W = 8 + cols * 328, H = 8 + rows * 188;
  const graph = [...parts, `color=c=0x0f0f0f:s=${W}x${H}[bg]`, `${tiles.map((_, i) => `[t${i}]`).join("")}xstack=inputs=${tiles.length}:layout=${layout}:fill=0x0f0f0f[g]`, `[bg][g]overlay=0:0:shortest=1[out]`];
  await exec(ffmpeg, ["-v", "error", "-y", ...tiles.flatMap((t) => ["-i", t]), "-filter_complex", graph.join(";"), "-map", "[out]", "-frames:v", "1", o.out], { maxBuffer: 1 << 22 });
  return { file: o.out, ours: ours.length, top: top.length };
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { ours: { type: "string" }, out: { type: "string" }, top: { type: "string" } } });
  if (!values.ours || !values.out) { console.error("Usage: node render/thumb-proof-sheet.mjs --ours dir --out sheet.png [--top id,id]"); process.exit(2); }
  const r = await proofSheet({ ours: values.ours, out: values.out, top: values.top ? values.top.split(",") : undefined });
  console.log(r.file ? `proof sheet: ${r.ours} of ours (orange underline) beside ${r.top} top-channel thumbnails at 320x180 -> ${r.file}` : "no thumbnail to compare");
}
