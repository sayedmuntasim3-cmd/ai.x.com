#!/usr/bin/env node
/**
 * Box 15: the style, story-arc and licence checks (engine/src/doc-style.mjs, story-arch.mjs, license-check.mjs) run on every
 * finished voice film. Each is reported with its own measured numbers; a check with no data is "not measured". The
 * aggregate in film-quality.mjs is NOT used: it counts a missing dimension as 0, which would be a guess.
 *   node local/film-quality-report.mjs --film out/film [--run run]
 * With --scorecard it instead reads every judge's file in out/ and run/ together and writes the 13-dimension scorecard
 * (engine/src/film-score.mjs scorecard) as <film>.scorecard.json and .md. It never blocks the film.
 *   node local/film-quality-report.mjs --film out/film --run run --scorecard
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { FACT_ROLES, scorecard, scorecardMarkdown } from "../engine/src/film-score.mjs";
import { secondReading, secondReadingMarkdown, secondReadingNotes, srtLines } from "../engine/src/second-reading.mjs";
import { analyzeStyle } from "../engine/src/doc-style.mjs";
import { checkSources } from "../engine/src/license-check.mjs";
import { checkArc } from "../engine/src/story-arch.mjs";

/**
 * @param {{ timeline?: any, scenes?: { sc?: string, start: number, end: number, narration?: string, text?: string }[] | null }} f
 */
export function filmQuality(f) {
  const video = f.timeline?.video ?? [];
  const scenes = f.scenes ?? [];
  const shots = video.map((/** @type {any} */ v) => ({ type: v.shotType ?? (v.type === "clip" ? (v.still ? "photo-2.5D" : "live-video") : v.type), start: v.start, end: v.end }));
  const style = video.length && scenes.length ? analyzeStyle({ shots, scenes }) : null;
  const arc = scenes.length ? checkArc({ scenes }) : null;
  const sources = video.filter((/** @type {any} */ v) => v.url).map((/** @type {any} */ v) => ({ url: v.url, license: v.licence ?? "" }));
  const licence = sources.length ? checkSources(sources) : null;
  return {
    style: style ? { measured: true, score: style.score, problems: style.problems } : { measured: false, reason: "no timeline or scenes" },
    arc: arc ? { measured: true, ok: arc.ok, problems: arc.problems } : { measured: false, reason: "no scenes" },
    licence: licence ? { measured: true, safe: licence.safe, unsafe: licence.unsafe, needsAttribution: licence.needsAttribution, total: licence.total, problems: licence.problems.slice(0, 5) } : { measured: false, reason: "no picture shots" },
  };
}

/**
 * The safety score's fact findings as log lines: a count per agent and code, then up to `each` examples of each. Pure.
 * @param {any} agents agents.json @param {number} [each]
 * @returns {string[]}
 */
export function factFindingLines(agents, each = 3) {
  const list = Array.isArray(agents) ? agents : Array.isArray(agents?.agents) ? agents.agents : [];
  const facts = list.filter((/** @type {any} */ a) => FACT_ROLES.includes(a?.role) && Array.isArray(a.findings) && a.findings.length);
  if (!facts.length) return [];
  /** @type {Map<string, any[]>} */
  const by = new Map();
  for (const a of facts) for (const f of a.findings) { const k = `${a.role} ${f?.code ?? "finding"}`; by.set(k, [...(by.get(k) ?? []), f]); }
  const out = [`Fact findings behind the safety score (${facts.reduce((n, /** @type {any} */ a) => n + a.findings.length, 0)}):`];
  for (const [k, fs] of [...by.entries()].sort((a, b) => b[1].length - a[1].length)) {
    out.push(`  ${k}: ${fs.length}`);
    for (const f of fs.slice(0, each)) out.push(`    ${f?.scene ?? "?"}: ${String(f?.detail ?? "").slice(0, 160)}`);
  }
  return out;
}

function main() {
  const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const film = arg("--film", ""); const run = arg("--run", "run");
  if (!film) { console.error("usage: node local/film-quality-report.mjs --film out/film [--run run]"); process.exit(2); }
  const read = (/** @type {string} */ f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
  if (process.argv.includes("--scorecard")) {
    /** @type {Record<string, any>} */
    const files = {};
    // run/ first, then the finished film's own folder: where both hold a file, the finished film's copy is the one read.
    for (const dir of [run, dirname(film)]) {
      if (!existsSync(dir)) continue;
      for (const n of readdirSync(dir)) if (n.endsWith(".json")) { try { files[n] = JSON.parse(readFileSync(join(dir, n), "utf8")); } catch { /* a half-written file is not evidence */ } }
    }
    const card = scorecard(files);
    const second = secondReading(files, existsSync(`${film}.srt`) ? srtLines(readFileSync(`${film}.srt`, "utf8")) : []);
    writeFileSync(`${film}.scorecard.json`, JSON.stringify({ ...card, second }, null, 1));
    writeFileSync(`${film}.scorecard.md`, `${scorecardMarkdown(card)}\n${secondReadingMarkdown(second)}`);
    console.log(card.verdict.en);
    if (card.withoutHouseRules != null) console.log(`Without house-rule scores: ${card.withoutHouseRules}/10 over ${card.withoutHouseRulesOf} dimensions (the honest average).`);
    for (const d of card.dimensions) console.log(`- ${d.id}: ${d.score === null ? "not measured" : `${d.score}/10`}${d.weakest ? ` (${d.weakest})` : ""}`);
    for (const n of secondReadingNotes(second)) console.log(`- ${n.en}`);
    // The fact findings behind the safety score, by kind, with a few of each: the Oroville film (29 Dec) scored safety 0 on
    // "45 findings" and no log said which, so nobody could tell a real error from a style warning.
    for (const line of factFindingLines(files["agents.json"] ?? files["film.agents.json"])) console.log(line);
    return;
  }
  const u = read(join(run, "understanding.json"));
  const scenes = (u?.scenes ?? []).map((/** @type {any} */ s) => ({ sc: s.sc, start: Number(s.start), end: Number(s.end), narration: s.narration ?? s.text ?? "" }));
  const q = filmQuality({ timeline: read(`${film}.timeline.json`), scenes });
  writeFileSync(`${film}.quality.json`, JSON.stringify(q, null, 1));
  console.log(`quality: style ${q.style.measured ? `${q.style.score}/100` : "not measured"}, arc ${q.arc.measured ? (q.arc.ok ? "ok" : `${q.arc.problems.length} problem(s)`) : "not measured"}, licences ${q.licence.measured ? `${q.licence.safe} of ${q.licence.total} safe` : "not measured"}`);
}
if (process.argv[1] && process.argv[1].endsWith("film-quality-report.mjs")) main();
