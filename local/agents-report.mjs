/**
 * E0: write the agent report card of a finished voice film.
 *   node local/agents-report.mjs --run run --out out [--coverage run/coverage.md] [--write run]
 * Reads every JSON in --run and --out (the film's own files), the V8 coverage table and brain-calls /
 * brain-coverage, and writes agents-report.json + agents-report.md. Never fails the film (exit 0).
 */
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join, basename } from "node:path";
import { buildAgentsReport, agentsReportMarkdown } from "../engine/src/agents-report.mjs";

/** @param {string} dir @returns {Promise<Record<string, any>>} */
async function readFolder(dir) {
  /** @type {Record<string, any>} */
  const out = {};
  let names = [];
  try { names = await readdir(dir); } catch { return out; }
  for (const n of names) {
    try {
      if (n.endsWith(".json")) out[n] = JSON.parse(await readFile(join(dir, n), "utf8"));
      else if (/\.(srt|vtt|md)$/.test(n)) out[n] = true;
    } catch { /* unreadable file: not evidence */ }
  }
  return out;
}

/** @param {string} md @returns {Set<string>|null} */
export function modulesFromCoverage(md) {
  if (!md) return null;
  const s = new Set();
  for (const m of md.matchAll(/^\| `([^`]+)` \| yes \|/gm)) s.add(m[1]);
  return s.size ? s : null;
}

async function main() {
  const a = process.argv.slice(2);
  const val = (/** @type {string} */ k, /** @type {string} */ d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  const run = val("--run", "run");
  const outDir = val("--out", "out");
  const files = { ...(await readFolder(outDir)), ...(await readFolder(run)) };
  const cov = await readFile(val("--coverage", join(run, "coverage.md")), "utf8").catch(() => "");
  const report = buildAgentsReport({
    files,
    ranModules: modulesFromCoverage(cov),
    brainCalls: files["brain-calls.json"],
    codeStages: files["brain-coverage.json"]?.ranOnCode,
    resumedStages: files["brain-coverage.json"]?.resumed,
  });
  const dest = val("--write", run);
  await mkdir(dest, { recursive: true });
  await writeFile(join(dest, "agents-report.json"), JSON.stringify(report, null, 1));
  await writeFile(join(dest, "agents-report.md"), agentsReportMarkdown(report));
  console.log(`Agent report card: ${report.measured}/${report.total} measured, ${report.withQuality} with a quality number, ${report.realBrain} on a real model.`);
  for (const f of report.failing.slice(0, 8)) console.log("! " + f);
}

if (process.argv[1] && basename(process.argv[1]) === "agents-report.mjs") main().catch((e) => { console.log("! agent report card failed: " + String(e?.message ?? e)); });
