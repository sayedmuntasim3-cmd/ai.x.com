#!/usr/bin/env node
/**
 * The craft ledger, built from free, legal data (round 3, BIG-2 part 1).
 *
 *   node tools/research/build-craft-ledger.mjs [--data docs/research/data/engineering-reference-videos.json]
 *        [--at YYYY-MM-DD] [--min 30] [--print]
 *
 * Writes:
 *   engine/data/craft-ledger.json      every reference film measured, each number with its id and day
 *   engine/src/craft-targets.mjs       the targets the planner imports (CRAFT_TARGETS)
 *   docs/research/CRAFT_LEDGER.md      the set and the targets, for a reader
 *
 * The data file holds public YouTube metadata only (views, length, chapter timings, description opening):
 * no video is downloaded and nobody's captions are re-uploaded. A measure that file does not carry is null
 * and named in `unmeasured`; nothing is guessed. `--print` prints the summary and writes nothing.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { CRAFT, buildLedger, ledgerJson, targetsModuleText, UNMEASURED } from "../../engine/src/craft-ledger.mjs";

const DATA = "docs/research/data/engineering-reference-videos.json";
const LEDGER = "engine/data/craft-ledger.json";
const MODULE = "engine/src/craft-targets.mjs";
const DOC = "docs/research/CRAFT_LEDGER.md";

const pct = (/** @type {number | null} */ v) => (v === null ? "not measured" : `${Math.round(v * 100)}%`);
const plain = (/** @type {number | null} */ v, /** @type {string} */ unit = "") => (v === null ? "not measured" : `${Math.round(v * 10) / 10}${unit}`);

/** @param {any} ledger */
function markdown(ledger) {
  const t = ledger.targets;
  const rows = ledger.films.map((/** @type {any} */ f) => `| ${f.videoId} | ${f.channel} | ${f.minutes} | ${Math.round(f.viewsPerDay)} | ${f.titleWords} | ${f.chapters} | ${f.chapterSeconds ?? "—"} | ${pct(f.chapterQuestionShare)} |`);
  const formulas = Object.entries(t.formulas).filter(([, share]) => share >= 0.15).sort((a, b) => b[1] - a[1]).map(([name, share]) => `${name} ${Math.round(share * 100)}%`).join(", ") || "not measured";
  return [
    "# The craft ledger: the niche's best films, measured [measured]",
    "",
    `Written by \`tools/research/build-craft-ledger.mjs\` (weekly, \`youtube-watch.yml\`) on **${ledger.at}** from \`${ledger.source}\`.`,
    `The reference set: **${ledger.selected.films}** films (needs ${CRAFT.minFilms}), ${CRAFT.minMinutes}-${CRAFT.maxMinutes} minutes, the highest views per day, at most ${CRAFT.perChannel} per channel, ${ledger.selected.channels} channels.`,
    "Public metadata and chapter timings only: no video was downloaded and nobody's work was re-uploaded.",
    "",
    "## Targets the planner reads",
    "",
    "| Measure | Target | Films |",
    "|---|---|---|",
    `| Title words, median | ${plain(t.titleWords)} | ${t.films} |`,
    `| Title with a number or a year | ${pct(t.titleNumberShare)} | ${t.films} |`,
    `| Title as a question | ${pct(t.titleQuestionShare)} | ${t.films} |`,
    `| Title formulas (share of titles) | ${formulas} | ${t.films} |`,
    `| Chapter length, median | ${plain(t.chapterSeconds, " s")} | ${t.films} |`,
    `| Chapters, median | ${plain(t.chapters)} | ${t.films} |`,
    `| Minutes per chapter, median | ${plain(t.minutesPerChapter)} | ${t.films} |`,
    `| Chapter titles that are questions | ${pct(t.chapterQuestionShare)} | ${t.films} |`,
    `| Film minutes, median | ${plain(t.minutes)} | ${t.films} |`,
    `| Views per day, median | ${plain(t.viewsPerDay)} | ${t.films} |`,
    "",
    "## Not measured (the free data does not carry it)",
    "",
    ...ledger.unmeasured.map((/** @type {any} */ u) => `- ${u.id}: ${u.why}`),
    "",
    "## The films",
    "",
    "| Video id | Channel | Minutes | Views/day | Title words | Chapters | Chapter s | Question chapter titles |",
    "|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");
}

function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: { data: { type: "string", default: DATA }, at: { type: "string" }, min: { type: "string" }, print: { type: "boolean", default: false } },
  });
  const data = resolve(String(values.data));
  if (!existsSync(data)) {
    console.error(`No data at ${data}`);
    return 2;
  }
  const rows = JSON.parse(readFileSync(data, "utf8"));
  const list = Array.isArray(rows) ? rows : Array.isArray(rows?.videos) ? rows.videos : [];
  if (!list.length) {
    console.error(`${data} holds no video rows.`);
    return 2;
  }
  const { ledger, notes } = buildLedger(list, { at: values.at ?? new Date().toISOString().slice(0, 10), source: String(values.data), min: values.min ? Number(values.min) : undefined });
  for (const n of notes) console.log(`${n.code}: ${JSON.stringify(n.params)}`);
  console.log(`Reference set: ${ledger.selected.films} films (${ledger.selected.channels} channels) of ${ledger.selected.candidates} candidates; ${CRAFT.minFilms} needed.`);
  console.log(`Targets: chapter ${ledger.targets.chapterSeconds ?? "not measured"} s, title ${ledger.targets.titleWords ?? "not measured"} words.`);
  if (values.print) return ledger.selected.films ? 0 : 1;

  const written = [
    [LEDGER, ledgerJson(ledger)],
    [MODULE, targetsModuleText(ledger)],
    [DOC, markdown(ledger)],
  ];
  for (const [file, text] of written) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  // The studio serves a copy of engine/src (npm run sync makes it, this keeps a run on its own honest).
  if (existsSync("public/studio/engine")) copyFileSync(MODULE, "public/studio/engine/craft-targets.mjs");
  console.log(`Wrote ${LEDGER}, ${MODULE}, ${DOC}.`);
  console.log(`Unmeasured: ${Object.keys(UNMEASURED).join(", ")}.`);
  return ledger.selected.films >= CRAFT.minFilms ? 0 : 1;
}

process.exitCode = main();
