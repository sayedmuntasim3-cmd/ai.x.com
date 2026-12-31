#!/usr/bin/env node
/**
 * The phone proof sheet (A4, 31 Dec 2026): our own three variants at 1280x720, 320x180 and 168x94, with each
 * variant's numbers (salientPct, cap height, contrast, words cover, source px, picture title). No other channel's
 * thumbnail is downloaded or stored (THUMBNAIL-STYLE.md section 9: "No picture of another channel is stored").
 *
 *   node render/thumb-proof-sheet.mjs --ours out --out out/proof-sheet.png
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const exec = promisify(execFile);
const SCRIPT = fileURLToPath(new URL("./thumb-proof-sheet.py", import.meta.url));

/**
 * @param {{ ours: string, out: string, ffmpeg?: string, python?: string }} o
 * @returns {Promise<{ file: string, ours: number }>}
 */
export async function proofSheet(o) {
  if (!existsSync(o.ours)) return { file: "", ours: 0 };
  const { stdout } = await exec(o.python ?? "python3", [SCRIPT, o.ours, o.out], { timeout: 120e3 }).catch((e) => ({ stdout: String(/** @type {any} */ (e)?.stderr || e?.message || "") }));
  const line = String(stdout).trim().split("\n").pop() ?? "";
  try {
    const r = JSON.parse(line);
    if (r?.ok) return { file: String(r.file), ours: Number(r.ours) || 0 };
  } catch { /* fall through */ }
  if (existsSync(o.out)) return { file: o.out, ours: 0 };
  return { file: "", ours: 0 };
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { ours: { type: "string" }, out: { type: "string" } } });
  if (!values.ours || !values.out) { console.error("Usage: node render/thumb-proof-sheet.mjs --ours dir --out sheet.png"); process.exit(2); }
  const r = await proofSheet({ ours: values.ours, out: values.out });
  console.log(r.file ? `proof sheet: ${r.ours} variants at 1280x720, 320x180, 168x94 -> ${r.file}` : "no thumbnail to compare");
  if (!r.file) process.exit(1);
}
