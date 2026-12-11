#!/usr/bin/env node
/**
 * B3: the faults of a finished film, and the memory the next film reads.
 *
 *   node local/film-faults.mjs --film out/<id>                      (print the faults)
 *   node local/film-faults.mjs --film out/<id> --memory run/picture-memory.json --save
 *   node local/film-faults.mjs --memory run/picture-memory.json     (print the advice and repeats)
 *
 * --film is the path without extension: <film>.timeline.json, <film>.report.json and <film>.sound-score.json are read.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { faultAdvice, filmFaults, normalizeFaultMemory, rememberFilmFaults, repeatFaults } from "../engine/src/film-faults.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d = "") => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? d) : d; };
const read = (/** @type {string} */ f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
const film = arg("--film");
const memoryFile = arg("--memory");
const save = process.argv.includes("--save");

if (!film && !memoryFile) {
  console.error("usage: node local/film-faults.mjs --film out/<id> [--memory run/picture-memory.json --save]");
  process.exit(2);
}

/** @type {any} */
let mem = memoryFile && existsSync(memoryFile) ? normalizeFaultMemory(read(memoryFile)?.filmFaults, read(memoryFile)?.topic) : normalizeFaultMemory(null);

if (film) {
  const timeline = read(`${film}.timeline.json`);
  if (!timeline) { console.error(`No timeline at ${film}.timeline.json`); process.exit(2); }
  const measured = filmFaults(timeline.video ?? [], { report: read(`${film}.report.json`), sound: read(`${film}.sound-score.json`) });
  const repeated = repeatFaults(mem, measured.faults);
  console.log(`${measured.faults.length} fault(s); ${repeated.length} repeat(s) of a fault this topic already measured.`);
  for (const f of measured.faults) console.log(`${repeated.includes(f) ? "REPEAT " : ""}${f.code}: ${f.detail}`);
  if (measured.unmeasured.length) console.log(`not measured: ${measured.unmeasured.join(", ")}`);
  if (save && memoryFile) {
    mem = rememberFilmFaults(mem, { filmId: String(read(`${film}.report.json`)?.filmId ?? ""), faults: measured.faults });
    writeFileSync(memoryFile, JSON.stringify({ filmFaults: mem }));
    console.log(`memory: ${memoryFile} (${mem.films.length} film(s))`);
  }
}

const advice = faultAdvice(mem);
if (advice.length) console.log(`The next film must avoid:\n${advice.map((l) => `- ${l}`).join("\n")}`);
