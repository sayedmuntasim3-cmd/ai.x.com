#!/usr/bin/env node
/**
 * The upload kit again, from a finished film's own run folder (its words and structure), with the current
 * title code: ranked titles from the film's facts and each thumbnail paired with the title it is tested with.
 * Writes <out>/upload-kit.redo.json and .md beside the redrawn thumbnails (.github/workflows/thumbs-redo.yml);
 * the film's own kit is never overwritten.
 *
 *   node render/kit-redo.mjs --run run --out redo
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { kitMarkdown, uploadKit } from "../engine/src/upload-kit.mjs";
import { musicCreditsFromRun } from "./music-kit.mjs";
import { filmTopic, topicSeed } from "./voice-thumbnails.mjs";

/** @param {string} file */
const readJson = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };

/**
 * @param {{ run: string, out: string }} o
 * @returns {ReturnType<typeof uploadKit> | null}
 */
export function kitRedo(o) {
  const understanding = readJson(join(o.run, "understanding.json"));
  const old = readJson(join(o.run, "upload-kit.json"));
  const scenes = understanding?.scenes ?? [];
  if (!scenes.length) return null;
  // The event's own name (the bank's, when the film had one), never an old title in its place.
  const known = filmTopic({ run: o.run });
  const topic = String(understanding?.topic || topicSeed(known)?.title || known || old?.title || "").trim();
  // The drawn thumbnails' own words, when the redo drew them, so the pairs are the ones on the pictures.
  const drawn = readJson(join(o.out, "thumbnails.json"));
  const briefs = (drawn?.thumbnails ?? []).map((/** @type {any} */ t) => ({ id: t.id, words: t.words }));
  // BIG-10 Part 3: the score's credit lines, read from the run's own music folder (the kit is rebuilt after the render,
  // when the licensed tracks or the synth score exist) — so the description credits every track automatically.
  const music = musicCreditsFromRun(join(o.run, "music"));
  const kit = uploadKit({ topic, scenes, structure: understanding?.structure, candidates: [...(old?.titles ?? []), topic], ...(briefs.length === 3 ? { thumbnailBriefs: briefs } : {}), ...(music.length ? { music } : {}) });
  writeFileSync(join(o.out, "upload-kit.redo.json"), JSON.stringify({ title: kit.title, titles: kit.titles, pairs: kit.pairs, thumbnails: kit.thumbnails, refusedTitles: kit.refusedTitles }, null, 1));
  writeFileSync(join(o.out, "upload-kit.redo.md"), kitMarkdown(kit));
  return kit;
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { run: { type: "string" }, out: { type: "string" } } });
  if (!values.run || !values.out) { console.error("Usage: node render/kit-redo.mjs --run run --out redo"); process.exit(2); }
  const kit = kitRedo({ run: values.run, out: values.out });
  if (!kit) { console.log("no scenes in the run folder: nothing to redo"); process.exit(0); }
  console.log(`title: ${kit.title}`);
  for (const p of kit.pairs) console.log(`${p.thumbnail} "${p.words}" + ${p.title}`);
}
