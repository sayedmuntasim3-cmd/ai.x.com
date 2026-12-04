#!/usr/bin/env node
/**
 * Runs the script coach on the owner's ten recorded narration drafts (docs/voices/*.txt) and saves
 * one report per draft in docs/missions/round3/script-coach/ (BIG-4 part 1).
 *
 *   node local/coach-voices.mjs           write the reports and INDEX.md
 *   node local/coach-voices.mjs --check   fail when a saved report is out of date
 *
 * The engine test engine/test/script-coach.test.mjs runs the same check, so a rule that changes
 * and a report that is not written again fails the build. No brain, no key, no network.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { coachScript, coachReportMarkdown } from "../engine/src/script-coach.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "docs/missions/round3/script-coach");

/** The ten voices, their topic and the hand-written shot script that carries their facts. */
export const VOICES = [
  { file: "01-hyatt-regency.txt", slug: "hyatt-regency", topic: "Hyatt Regency walkway collapse", script: "hyatt-regency-walkway.json" },
  { file: "02-tacoma-narrows.txt", slug: "tacoma-narrows", topic: "Tacoma Narrows Bridge collapse", script: "tacoma-narrows.json" },
  { file: "03-st-francis-dam.txt", slug: "st-francis-dam", topic: "St. Francis Dam failure", script: "st-francis-dam.json" },
  { file: "04-teton-dam.txt", slug: "teton-dam", topic: "Teton Dam failure", script: "teton-dam.json" },
  { file: "05-silver-bridge.txt", slug: "silver-bridge", topic: "Silver Bridge collapse", script: "silver-bridge.json" },
  { file: "06-i35w-bridge.txt", slug: "i35w-bridge", topic: "I-35W Mississippi River bridge collapse", script: "i-35w-bridge.json" },
  { file: "07-champlain-towers-surfside.txt", slug: "champlain-towers", topic: "Champlain Towers South collapse", script: "champlain-towers.json" },
  { file: "08-boston-molasses-flood.txt", slug: "boston-molasses-flood", topic: "Boston Molasses Flood", script: "boston-molasses-flood.json" },
  { file: "09-oroville-dam.txt", slug: "oroville-dam", topic: "Oroville Dam spillway failure", script: "oroville-dam.json" },
  { file: "10-johnstown-flood.txt", slug: "johnstown-flood", topic: "Johnstown Flood", script: "johnstown-flood.json" },
];

const AT = "2026-12-04";

/** The report for one voice, measured now. */
export function reportFor(v) {
  const text = readFileSync(join(ROOT, "docs/voices", v.file), "utf8");
  let shotScript = null;
  try { shotScript = JSON.parse(readFileSync(join(ROOT, "engine/data/shot-scripts", v.script), "utf8")); } catch { shotScript = null; }
  const report = coachScript({ text, topic: v.topic, shotScript, at: AT });
  return { report, markdown: coachReportMarkdown(report, { title: v.topic, topic: v.topic }) };
}

/** INDEX.md: one table row per draft, so the owner sees the ten at once. */
export function indexMarkdown(rows) {
  const lines = [
    "# Script coach reports for the ten recorded drafts (4 Dec 2026)",
    "",
    "Written by `node local/coach-voices.mjs` from the coach in `engine/src/script-coach.mjs`;",
    "the test `engine/test/script-coach.test.mjs` fails when a report is out of date.",
    "Every draft was checked with its own shot script (`engine/data/shot-scripts/`), so its numbers",
    "and years are sourced by the film's own script, not by the coach. The owner's words were never",
    "edited: each mark is advice he accepts or ignores. Read time is 2.4 words a second.",
    "",
    "| Draft | Hook | Loops | Pace | Clarity | Facts | Safety | Marks | Failed rules |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  for (const r of rows) {
    const s = Object.fromEntries(r.report.scores.map((x) => [x.id, x.value]));
    const cell = (v) => (v === null ? "not measured" : `${v}/10`);
    const fail = r.report.marks.filter((m) => m.kind === "fail").length;
    lines.push(`| [${r.slug}](${r.slug}.md) | ${cell(s.hook)} | ${cell(s.loops)} | ${cell(s.pace)} | ${cell(s.clarity)} | ${cell(s.facts)} | ${cell(s.safety)} | ${r.report.marks.length} | ${fail} |`);
  }
  lines.push("");
  lines.push("## What is not measured");
  lines.push("");
  const ids = new Set();
  for (const r of rows) for (const u of r.report.unmeasured) ids.add(u.id);
  if (!ids.size) lines.push("- Nothing: every rule could be measured on every draft.");
  for (const id of ids) {
    const n = rows.filter((r) => r.report.unmeasured.some((u) => u.id === id)).length;
    lines.push(`- ${id}: ${n === rows.length ? `all ${rows.length}` : `${n} of ${rows.length}`} drafts.`);
  }
  lines.push("");
  lines.push("No frame was rendered and no recording was heard: the coach measures the words, not the voice.");
  lines.push("");
  return `${lines.join("\n")}\n`;
}

/** Write (or check) the reports. */
export function writeAll(check = false) {
  const rows = [];
  let drift = [];
  mkdirSync(OUT, { recursive: true });
  for (const v of VOICES) {
    const r = reportFor(v);
    rows.push({ ...v, ...r });
    const path = join(OUT, `${v.slug}.md`);
    if (check) {
      let saved = "";
      try { saved = readFileSync(path, "utf8"); } catch { saved = ""; }
      if (saved !== r.markdown) drift.push(v.slug);
    } else {
      writeFileSync(path, r.markdown);
    }
  }
  const index = indexMarkdown(rows);
  const indexPath = join(OUT, "INDEX.md");
  if (check) {
    let saved = "";
    try { saved = readFileSync(indexPath, "utf8"); } catch { saved = ""; }
    if (saved !== index) drift.push("INDEX.md");
  } else {
    writeFileSync(indexPath, index);
  }
  return { rows, drift };
}

// Only the command line writes or checks the files; an import (the test) does neither.
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replace(/\\/g, "/")}`).href) {
  const check = process.argv.includes("--check");
  const { rows, drift } = writeAll(check);
  if (check) {
    if (drift.length) {
      console.error(`Script coach reports are out of date: ${drift.join(", ")}. Run node local/coach-voices.mjs`);
      process.exit(1);
    }
    console.log("Script coach reports are up to date (10 drafts).");
  } else {
    const all = rows.map((r) => r.report.scores.map((s) => s.value).filter((v) => v !== null).length);
    console.log(`Wrote ${rows.length} script coach reports to docs/missions/round3/script-coach/`);
    console.log(`Measured scores per draft: ${all.join(", ")} of 6`);
  }
}
