#!/usr/bin/env node
/**
 * Box 15: which modules added for the BIG tasks (BIG-2..BIG-17) does the voice film really reach? Static reachability:
 * every `node <file>.mjs` in the voice film's workflows is an entry point; imports are followed (static `import ... from`,
 * `export ... from` and `import("...")` with a literal path). A module is "called by the voice film" only if an entry
 * point reaches it. Writes docs/missions/round3/WIRING-BIG.md.
 *   node scripts/wiring-check.mjs [--since 2026-12-02] [--out docs/missions/round3/WIRING-BIG.md]
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const ENTRY_WORKFLOWS = ["voice-film.yml", "render-chunked.yml", "voice-master.yml", "voice-stt.yml", "render-3d.yml", "bank-build.yml", "topic-packs.yml"];
const ROOTS = ["engine/src/", "render/", "local/", "worker/"];

/** The files a workflow runs with `node`. @param {string} yml */
export function entryPoints(yml) {
  return [...new Set([...yml.matchAll(/\bnode(?:\s+--[\w-]+(?:=\S+)?)*\s+((?:[\w.-]+\/)*[\w.-]+\.mjs)/g)].map((m) => m[1]))];
}

/** The local files one module imports. @param {string} file @param {string} source */
export function importsOf(file, source) {
  const found = [];
  for (const m of source.matchAll(/(?:import|export)\s[^;'"]*?from\s*["'](\.[^"']+)["']|import\s*\(\s*["'](\.[^"']+)["']\s*\)|import\s*["'](\.[^"']+)["']/g)) {
    const spec = m[1] ?? m[2] ?? m[3];
    const to = normalize(join(dirname(file), spec));
    if (existsSync(to)) found.push(to);
  }
  return found;
}

/** @param {string[]} entries @returns {Set<string>} */
export function reachable(entries) {
  const seen = new Set();
  const stack = entries.filter((e) => existsSync(e));
  while (stack.length) {
    const f = /** @type {string} */ (stack.pop());
    if (seen.has(f)) continue;
    seen.add(f);
    let src = "";
    try { src = readFileSync(f, "utf8"); } catch { continue; }
    for (const to of importsOf(f, src)) if (to.endsWith(".mjs") && !seen.has(to)) stack.push(to);
  }
  return seen;
}

function main() {
  const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const since = arg("--since", "2026-12-02");
  const out = arg("--out", "docs/missions/round3/WIRING-BIG.md");
  const entries = [...new Set(ENTRY_WORKFLOWS.flatMap((w) => (existsSync(`.github/workflows/${w}`) ? entryPoints(readFileSync(`.github/workflows/${w}`, "utf8")) : [])))];
  const reach = reachable(entries);
  const added = execFileSync("git", ["log", `--since=${since}`, "--diff-filter=A", "--name-only", "--format=", "--", ...ROOTS.map((r) => `${r}**.mjs`)], { encoding: "utf8" })
    .split("\n").filter((f) => f && !/\.test\.mjs$/.test(f) && existsSync(f) && !f.startsWith("public/")).sort().filter((f, i, a) => a.indexOf(f) === i);
  const rows = added.map((f) => ({ file: f, wired: reach.has(f) }));
  const yes = rows.filter((r) => r.wired).length;
  const lines = [
    "# WIRING-BIG: modules added since " + since + " and whether the voice film reaches them (Box 15)", "",
    `**${yes} of ${rows.length} modules are called by the voice film** (static reachability from ${entries.length} entry points in ${ENTRY_WORKFLOWS.join(", ")}).`,
    "A module that is reachable can still be a no-op in a given film; `run/coverage.md` (V8 coverage of a real film) is the proof of running.", "",
    "| module | called by the voice film |", "|---|---|", ...rows.map((r) => `| ${r.file} | ${r.wired ? "yes" : "**no**"} |`), "",
  ];
  writeFileSync(out, lines.join("\n"));
  console.log(`wiring: ${yes} of ${rows.length} modules added since ${since} are reached by the voice film`);
  for (const r of rows.filter((x) => !x.wired)) console.log("  no: " + r.file);
}
if (process.argv[1] && process.argv[1].endsWith("wiring-check.mjs")) main();
