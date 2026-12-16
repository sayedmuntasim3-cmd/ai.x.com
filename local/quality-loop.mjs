#!/usr/bin/env node
/**
 * The quality loop in the finish job (engine/src/quality-loop.mjs): reads the same files as the scorecard step,
 * fixes what this job can fix, re-scores with the same scorecard, and writes out/film.quality-loop.json (its `record`
 * goes to the Craft Ledger with `voice-runner ledger --loop`) and .md. Never blocks the film.
 *
 *   node local/quality-loop.mjs --film out/film --run run [--ledger run/craft-ledger.json]
 *
 * Prints `kit: changed` when the upload kit was rewritten (the workflow then sends the extras again).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { scorecard } from "../engine/src/film-score.mjs";
import { parseLedger } from "../engine/src/craft-memory.mjs";
import { loopMarkdown, loopRecord, runLoop } from "../engine/src/quality-loop.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const film = arg("--film", "");
const run = arg("--run", "run");
if (!film) { console.error("usage: node local/quality-loop.mjs --film out/film [--run run] [--ledger run/craft-ledger.json]"); process.exit(2); }

/** @type {Record<string, any>} */
const files = {};
/** @type {Record<string, string>} */
const paths = {};
// Same order as local/film-quality-report.mjs --scorecard: run/ first, the finished film's folder wins.
for (const dir of [run, dirname(film)]) {
  if (!existsSync(dir)) continue;
  for (const n of readdirSync(dir)) if (n.endsWith(".json")) { try { files[n] = JSON.parse(readFileSync(join(dir, n), "utf8")); paths[n] = join(dir, n); } catch { /* half-written */ } }
}
const ledgerPath = arg("--ledger", join(run, "craft-ledger.json"));
const ledger = existsSync(ledgerPath) ? parseLedger(readFileSync(ledgerPath, "utf8")).ledger : null;
const narration = (files["understanding.json"]?.scenes ?? []).map((/** @type {any} */ s) => s?.narration ?? s?.text ?? "").join(" ");

const kitBefore = JSON.stringify(files["upload-kit.json"] ?? null);
const fjName = files["film.frame-judge.json"] ? "film.frame-judge.json" : "frame-judge.json";
const r = runLoop(files, scorecard, { ledger, narration });
const kitChanged = JSON.stringify(files["upload-kit.json"] ?? null) !== kitBefore;
if (kitChanged && paths["upload-kit.json"]) {
  writeFileSync(paths["upload-kit.json"], JSON.stringify(files["upload-kit.json"], null, 1));
  if (paths[fjName]) writeFileSync(paths[fjName], JSON.stringify(files[fjName], null, 1));
}
const { card, ...rest } = r;
writeFileSync(`${film}.quality-loop.json`, JSON.stringify({ ...rest, record: loopRecord(r) }, null, 1));
const md = loopMarkdown(r);
writeFileSync(`${film}.quality-loop.md`, md + "\n");
console.log(md);
if (kitChanged) console.log("kit: changed");
