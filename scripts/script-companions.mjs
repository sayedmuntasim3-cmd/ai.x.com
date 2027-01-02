#!/usr/bin/env node
/**
 * A film started in the studio from a voice our own script made ("Make the film from this voice") got the script's words
 * but not what was prepared with them: its fact table and its hand-matched pictures and drawings (docs/voices/v5/<name>.facts.md,
 * <name>.visuals.json). Only the test runs had them. The words are compared, so any part of a script (its first two
 * minutes, say) finds them, and another text finds nothing.
 *   node scripts/script-companions.mjs --script script.txt [--dir <folder>]
 */
import { copyFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Fewer words than this could be a chance match. */
export const LEAST_WORDS = 60;

const plain = (/** @type {string} */ t) => ` ${t.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** The prepared script that holds this text, word for word, or null. @param {string} text @param {{ name: string, text: string }[]} scripts */
export function preparedScriptOf(text, scripts) {
  const said = plain(text);
  if (said.trim().split(" ").length < LEAST_WORDS) return null;
  return scripts.find((s) => plain(s.text).includes(said))?.name ?? null;
}

/** Copies the companions beside the script; what is already there stays. @param {string} file @param {string} dir @returns {{ name: string | null, copied: string[] }} */
export function bringCompanions(file, dir) {
  if (!existsSync(file) || !existsSync(dir)) return { name: null, copied: [] };
  const names = readdirSync(dir).filter((f) => f.endsWith(".txt"));
  const found = preparedScriptOf(readFileSync(file, "utf8"), names.map((f) => ({ name: f.replace(/(-read)?\.txt$/, ""), text: readFileSync(join(dir, f), "utf8") })));
  const copied = [];
  if (found) for (const end of [".facts.md", ".visuals.json"]) {
    const to = file.replace(/\.txt$/, end);
    if (!existsSync(join(dir, found + end)) || existsSync(to)) continue;
    copyFileSync(join(dir, found + end), to);
    copied.push(found + end);
  }
  return { name: found, copied };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (/** @type {string} */ k, /** @type {string} */ d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
  // The newest scripts first; an older folder only when the newer one does not hold these words.
  const dirs = arg("--dir", "") ? [arg("--dir", "")] : ["docs/voices/v5", "docs/voices/v6"];
  let r = { name: /** @type {string | null} */ (null), copied: /** @type {string[]} */ ([]) };
  for (const dir of dirs) { r = bringCompanions(arg("--script", "script.txt"), dir); if (r.copied.length) break; }
  console.log(r.name ? `The voice reads our script ${r.name}: ${r.copied.join(", ") || "nothing more to bring"}` : "Not one of our prepared scripts: nothing to bring.");
}
