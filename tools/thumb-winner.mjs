#!/usr/bin/env node
/**
 * Write down which thumbnail won YouTube's Test & Compare (31 Dec 2026, lane T). No login, no publishing: the owner reads the result in
 * YouTube Studio and somebody types it here. The next films' choice leans a little that way (engine/src/thumb-winners.mjs).
 *
 *   node tools/thumb-winner.mjs VIDEO_ID whole,spot,verdict B      (B won; "none" when YouTube found no winner)
 *   node tools/thumb-winner.mjs VIDEO_ID --from out/thumbnails.json B   (the categories from the film's own record)
 *   node tools/thumb-winner.mjs                                    (show what is learned so far)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { CATEGORIES } from "../engine/src/thumb-score.mjs";
import { categoryWeights, recordTest } from "../engine/src/thumb-winners.mjs";

const FILE = new URL("../engine/data/thumb-winners.json", import.meta.url);
const args = process.argv.slice(2);
const record = JSON.parse(readFileSync(FILE, "utf8"));
const show = (/** @type {any} */ r) => console.log(`${r.tests.length} test(s). Points a category gains: ${JSON.stringify(categoryWeights(r))}`);
if (!args.length) { show(record); process.exit(0); }
try {
  const from = args.indexOf("--from");
  const list = from >= 0 ? JSON.parse(readFileSync(args[from + 1], "utf8")).thumbnails : null;
  const categories = list ? list.map((/** @type {any} */ t) => String(t.category ?? "")) : String(args[1] ?? "").split(",");
  const winner = String(args[args.length - 1]).toUpperCase();
  const bad = categories.filter((/** @type {string} */ c) => !Object.hasOwn(CATEGORIES, c));
  if (bad.length) throw new Error(`unknown category "${bad[0]}"; one of ${Object.keys(CATEGORIES).join(", ")}`);
  const next = recordTest(record, { video: args[0], at: new Date().toISOString().slice(0, 10), categories, winner: winner === "NONE" ? null : winner, ...(list ? { words: list.map((/** @type {any} */ t) => t.words) } : {}) });
  writeFileSync(FILE, `${JSON.stringify(next, null, 1)}\n`);
  show(next);
} catch (e) { console.error(String(/** @type {any} */ (e)?.message ?? e)); process.exit(2); }
