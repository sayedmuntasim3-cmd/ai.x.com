#!/usr/bin/env node
/**
 * Duplicate guard: the same exported function name defined in two files is how one job gets written twice.
 * Scans engine/src, render, worker, local and scripts (not tests, not the studio's synced copy) and fails when
 * a name is exported from more than one file and is not in scripts/dup-guard.allow.json.
 * The allowlist only shrinks: an entry whose name is no longer duplicated also fails, so it is removed.
 * Usage: node scripts/dup-guard.mjs            (check; exit 1 on a new or stale duplicate)
 *        node scripts/dup-guard.mjs --list     (print every duplicate and its files)
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");
const DIRS = ["engine/src", "render", "worker", "local", "scripts"];
const SKIP = /(\.test\.mjs$|^node_modules|\/node_modules\/|\/assets\/|\/samples\/)/;
/** Names that are meant to repeat (every module of a kind exports it). */
const SAME_BY_DESIGN = new Set(["default", "main", "run"]);

/** @param {string} dir @returns {string[]} */
function files(dir) {
  /** @type {string[]} */
  const out = [];
  let names = [];
  try { names = readdirSync(dir); } catch { return out; }
  for (const n of names) {
    const p = join(dir, n);
    const rel = relative(ROOT, p);
    if (SKIP.test(rel)) continue;
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (p.endsWith(".mjs")) out.push(p);
  }
  return out;
}

/** Every exported function name per file. @param {string} src */
export function exportedFunctions(src) {
  const names = new Set();
  for (const m of src.matchAll(/^export\s+(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  return names;
}

/** @param {Record<string, string>} sources path -> text @returns {Record<string, string[]>} name -> files */
export function findDuplicates(sources) {
  /** @type {Record<string, string[]>} */
  const byName = {};
  for (const [path, text] of Object.entries(sources)) for (const n of exportedFunctions(text)) (byName[n] ??= []).push(path);
  return Object.fromEntries(Object.entries(byName).filter(([n, f]) => f.length > 1 && !SAME_BY_DESIGN.has(n)));
}

/**
 * @param {Record<string, string[]>} dups @param {string[]} allowed
 * @returns {{ fresh: string[], stale: string[] }}
 */
export function judge(dups, allowed) {
  const allow = new Set(allowed);
  return { fresh: Object.keys(dups).filter((n) => !allow.has(n)).sort(), stale: allowed.filter((n) => !(n in dups)).sort() };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  /** @type {Record<string, string>} */
  const sources = {};
  for (const d of DIRS) for (const f of files(join(ROOT, d))) sources[relative(ROOT, f)] = readFileSync(f, "utf8");
  const dups = findDuplicates(sources);
  if (process.argv.includes("--list")) {
    for (const [n, f] of Object.entries(dups).sort()) console.log(`${n}\n   ${f.join("\n   ")}`);
    console.log(`\n${Object.keys(dups).length} duplicated names`);
    process.exit(0);
  }
  const allowed = JSON.parse(readFileSync(join(ROOT, "scripts/dup-guard.allow.json"), "utf8")).allowed;
  const { fresh, stale } = judge(dups, allowed);
  for (const n of fresh) console.error(`NEW duplicate "${n}": already exported in ${dups[n].join(", ")}. Extend the existing one instead of writing a second.`);
  for (const n of stale) console.error(`STALE allowlist entry "${n}": no longer duplicated; remove it from scripts/dup-guard.allow.json (the list only shrinks).`);
  if (fresh.length || stale.length) process.exit(1);
  console.log(`dup-guard: ${Object.keys(dups).length} known duplicates, none new.`);
}
