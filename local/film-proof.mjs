#!/usr/bin/env node
/**
 * Box 12: the proof numbers of a finished film. Reads what the run wrote and prints/writes film.proof.json and film.proof.md.
 *   node local/film-proof.mjs --film out/<id> [--run run]
 * (--film is the path without extension: <film>.timeline.json, <film>.report.json, <film>.sound-score.json are read.)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { proofMarkdown, proofNumbers } from "../engine/src/proof-numbers.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const film = arg("--film", "");
const run = arg("--run", "run");
const read = (/** @type {string} */ f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
if (!film) { console.error("usage: node local/film-proof.mjs --film out/<id> [--run run]"); process.exit(2); }
const timeline = read(`${film}.timeline.json`);
const sharp = read(join(run, "sharpness.json"));
const proof = proofNumbers({
  video: timeline?.video ?? [], captions: timeline?.captions ?? [], sfx: timeline?.sfx ?? [], report: read(`${film}.report.json`), match: read(join(run, "match-score.json")), sound: read(`${film}.sound-score.json`),
  planned: timeline?.video ? { designed: timeline.video.filter((/** @type {any} */ v) => v.shotType && /^(title|kinetic-type|quote|document|timeline|diagram|stat)$/.test(v.shotType)).length } : undefined,
  wordMatch: timeline?.wordMatch ?? null,
  // The chosen pictures that stayed soft (rerank.mjs keptSoft); older runs only had the demoted-candidate count.
  soft: sharp ? (typeof sharp.keptSoft === "number" ? sharp.keptSoft : Math.max(0, sharp.penalised - sharp.replaced)) : null,
});
writeFileSync(`${film}.proof.json`, JSON.stringify(proof, null, 1));
writeFileSync(`${film}.proof.md`, proofMarkdown(proof));
console.log(`proof: ${proof.measured} of ${proof.numbers.length} numbers measured, ${proof.misses.length} missed`);
for (const m of proof.misses) console.log("- " + m);
