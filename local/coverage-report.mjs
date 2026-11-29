/**
 * Which module really ran in a film (task A2).
 *
 * A module nobody calls is not built: two round-2 PRs were merged half-wired. Static imports say what
 * *could* run; this reads the V8 coverage a film's own Node processes write (NODE_V8_COVERAGE) and
 * says what *did* run, one line per file under render/, engine/src/, worker/ and local/.
 *
 * In a film run (.github/workflows/voice-film.yml sets NODE_V8_COVERAGE and calls this with --film):
 *   node local/coverage-report.mjs --dir "$RUNNER_TEMP/v8cov" --root . --out run/coverage.md
 *
 * The report is a table, so a film's own artifact answers "did the edit pack / the agents / the
 * moments / the rerank really run?" without reading code.
 */

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** The folders whose modules the film must really run, in the order the film touches them. */
export const TRACKED = ["render/", "engine/src/", "worker/", "local/"];

/**
 * Every coverage file in a folder (V8 writes one JSON per process, named by pid and timestamp).
 * @param {string} dir @returns {any[]}
 */
export function readCoverage(dir) {
  /** @type {any[]} */
  const all = [];
  /** @param {string} d */
  const walk = (d) => {
    let entries;
    try {
      entries = readdirSync(d);
    } catch {
      return;
    }
    for (const name of entries) {
      const file = join(d, name);
      const info = statSync(file);
      if (info.isDirectory()) walk(file);
      else if (name.endsWith(".json")) {
        try {
          const parsed = JSON.parse(readFileSync(file, "utf8"));
          // Node writes each process's coverage as `{ result: [...], timestamp }` (NODE_V8_COVERAGE), not as a
          // bare array. Reading only the array shape is why the first film's report said "Modules seen: 0"
          // (run 46211929431) although every process had written its file: both shapes are read here.
          const entries = Array.isArray(parsed) ? parsed : parsed?.result;
          if (Array.isArray(entries)) all.push(...entries);
        } catch {
          // A process killed mid-write leaves an unreadable file: it adds nothing, never an error.
        }
      }
    }
  };
  walk(dir);
  return all;
}

/**
 * A file is "ran" when at least one of its functions has a range that executed (count > 0). A module
 * that was imported but whose body never ran (a branch the film did not take) stays "imported only".
 * @param {any[]} entries
 * @param {{ root?: string }} [o]
 * @returns {{ file: string, ran: boolean }[]}
 */
export function summarize(entries, o = {}) {
  const root = resolve(o.root ?? ".");
  /** @type {Map<string, boolean>} */
  const seen = new Map();
  for (const entry of entries) {
    const url = String(entry?.url ?? "");
    if (!url.startsWith("file:")) continue;
    let path;
    try {
      path = fileURLToPath(url);
    } catch {
      continue;
    }
    const rel = relative(root, path).split("\\").join("/");
    if (rel.startsWith("..") || !TRACKED.some((prefix) => rel.startsWith(prefix))) continue;
    if (rel.includes(".test.") || rel.startsWith("public/")) continue;
    const ran = (entry.functions ?? []).some((/** @type {any} */ f) => (f?.ranges ?? []).some((/** @type {any} */ r) => Number(r?.count) > 0));
    seen.set(rel, Boolean(seen.get(rel)) || ran);
  }
  return [...seen.entries()].map(([file, ran]) => ({ file, ran })).sort((a, b) => a.file.localeCompare(b.file));
}

/** @param {{ file: string, ran: boolean }[]} rows */
export function toMarkdown(rows) {
  const ranRows = rows.filter((r) => r.ran);
  const idle = rows.filter((r) => !r.ran);
  const lines = [
    "# Which module ran in this film (V8 coverage)",
    "",
    `Modules seen: ${rows.length}. Ran: ${ranRows.length}. Imported but never ran: ${idle.length}.`,
    "",
    "| module | ran in this film |",
    "| --- | --- |",
    ...rows.map((r) => `| \`${r.file}\` | ${r.ran ? "yes" : "no"} |`),
    "",
  ];
  return lines.join("\n");
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const args = process.argv.slice(2);
  const value = (/** @type {string} */ name) => {
    const at = args.indexOf(name);
    return at >= 0 ? args[at + 1] : undefined;
  };
  const dir = value("--dir");
  const out = value("--out");
  if (!dir) {
    console.error("Give --dir <coverage folder> (NODE_V8_COVERAGE writes it) and optionally --out <file.md>.");
    process.exit(2);
  }
  const rows = summarize(readCoverage(dir), { root: value("--root") ?? "." });
  const markdown = toMarkdown(rows);
  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(out, markdown);
  }
  console.log(markdown);
  if (!rows.length) {
    console.error("No module under render/, engine/src/, worker/ or local/ was covered: was NODE_V8_COVERAGE set?");
    process.exit(1);
  }
}
