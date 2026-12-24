#!/usr/bin/env node
// @ts-check
/**
 * The picture block of a finished film (engine/src/picture-block.mjs), printed and written beside the film.
 *   node local/picture-block.mjs --film out/film [--run run]      (--film: the path without extension)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { blockText, pictureBlock } from "../engine/src/picture-block.mjs";

const read = (/** @type {string} */ f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);

/** The block's inputs from a film's own files. @param {string} film @param {string} run */
export function filmFiles(film, run) {
  return {
    timeline: read(`${film}.timeline.json`), report: read(`${film}.report.json`), judge: read(`${film}.frame-judge.json`), scorecard: read(`${film}.scorecard.json`),
    match: read(join(run, "match-score.json")), media: read(join(run, "media-C1.json")), sharpness: read(join(run, "sharpness.json")),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { film: { type: "string" }, run: { type: "string", default: "run" } } });
  if (!values.film) { console.error("usage: node local/picture-block.mjs --film out/<id> [--run run]"); process.exit(2); }
  const files = filmFiles(values.film, String(values.run));
  if (!files.timeline) { console.log("No timeline: no picture block."); process.exit(0); }
  const block = pictureBlock(files);
  writeFileSync(`${values.film}.pictures.json`, JSON.stringify(block, null, 1));
  console.log(blockText(block));
}
