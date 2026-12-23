#!/usr/bin/env node
/**
 * The check before a voice is made: a plain text script in, advice out. It never edits a word and never stops anything.
 *
 *   node local/script-check.mjs <script.txt> [more.txt]
 *
 * Every number comes from the live modules (read times, safety warnings, the film's beat and hook measures, the
 * spelling list), so it agrees with what the finished film's scorecard will say.
 */
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { safetyAdvice } from "../engine/src/film-safety.mjs";
import { isBeat, practiceMeasures, PRACTICE_TARGETS } from "../engine/src/reference-bar.mjs";
import { DISASTER } from "../engine/src/retention-planner.mjs";
import { BRITISH, DOCTOR, personNames, readLines } from "../engine/src/script-doctor.mjs";

/** Longer than this with no new question, number or person, and the middle is slack. */
export const SLACK_SECONDS = 100;
const JOIN = /^["“']?(But|And|So|Yet|Then|Now)\b/;

const clock = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * The longest stretch with no new question, number or person, among the stretches that touch [from, to].
 * @param {number[]} marks times of the beats, ascending @param {number} duration
 */
function longestGap(marks, duration, from = 0, to = duration) {
  const times = [0, ...marks, duration];
  let best = { seconds: 0, from: 0 };
  for (let i = 1; i < times.length; i += 1) {
    if (times[i] <= from || times[i - 1] >= to) continue;
    const seconds = times[i] - times[i - 1];
    if (seconds > best.seconds) best = { seconds, from: times[i - 1] };
  }
  return { seconds: Math.round(best.seconds), from: Math.round(best.from) };
}

/** @param {string} text */
export function checkScript(text) {
  const lines = readLines(text);
  const duration = lines.length ? lines[lines.length - 1].end : 0;

  const seen = new Set();
  const beats = [];
  for (const l of lines) {
    const fresh = personNames(l.text).filter((n) => !seen.has(n));
    for (const n of fresh) seen.add(n);
    if (l.question || fresh.length || isBeat(l.text)) beats.push(l.at);
  }

  const film = practiceMeasures({ durationSeconds: duration, narration: lines.map((l) => ({ start: l.at, end: l.end, text: l.text })) });
  const first = lines.filter((l) => l.at < DOCTOR.stakeBy);
  const danger = first.find((l) => DISASTER.test(l.text));

  // One scene a sentence, so each warning carries the line's own read time.
  const safety = safetyAdvice(lines.map((l) => ({ sc: String(l.i + 1), start: l.at, narration: l.text })));
  const warnings = safety.findings.filter((f) => f.severity === "warn").map((f) => ({ code: f.code, at: lines[Number(f.scene) - 1].at, line: lines[Number(f.scene) - 1].text, advice: f.advice }));

  const british = [];
  for (const l of lines) for (const word of l.text.match(BRITISH) ?? []) british.push({ word, at: l.at });

  const joins = [];
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const opener = (/** @type {string | undefined} */ s) => JOIN.exec(String(s ?? "").trim())?.[1] ?? null;
  for (let i = 1; i < paragraphs.length; i += 1) {
    const word = opener(paragraphs[i]);
    if (!word) continue;
    const before = paragraphs[i - 1].split(/(?<=[.!?]["”']?)\s+/);
    if (opener(before[0]) === word || opener(before[before.length - 1]) === word) joins.push({ word, paragraph: i + 1, line: paragraphs[i].split(/(?<=[.!?])\s+/)[0] });
  }

  return {
    minutes: Math.round((duration / 60) * 10) / 10,
    words: lines.reduce((n, l) => n + l.words, 0),
    hook: { numberAt: film.firstNumberAt ?? null, dangerAt: danger ? Math.round(danger.at) : null, questionAt: film.firstQuestionAt ?? null },
    gap: longestGap(beats, duration),
    middleGap: longestGap(beats, duration, duration / 3, (2 * duration) / 3),
    safety: { score: Math.max(0, 10 - 2 * warnings.length), warnings },
    british,
    joins,
  };
}

/** @param {ReturnType<typeof checkScript>} r */
export function scriptCheckText(r) {
  const by = DOCTOR.stakeBy;
  const hook = (/** @type {string} */ what, /** @type {number | null} */ at) => (at !== null && at <= by ? `${what} at ${clock(at)}` : at === null ? `NO ${what}` : `NO ${what} (first at ${clock(at)})`);
  const gap = (/** @type {{ seconds: number, from: number }} */ g) => `${g.seconds} s from ${clock(g.from)}${g.seconds > SLACK_SECONDS ? " (TOO LONG)" : ""}`;
  return [
    `Length: ${r.minutes} minutes (${r.words} words at ${DOCTOR.wordsPerSecond} a second)`,
    `First ${by} seconds: ${hook("number", r.hook.numberAt)}, ${hook("danger", r.hook.dangerAt)}, ${hook("question", r.hook.questionAt)}`,
    ...(PRACTICE_TARGETS.hookBySeconds < by && (r.hook.numberAt ?? Infinity) > PRACTICE_TARGETS.hookBySeconds ? [`  the film's scorecard wants a number by ${clock(PRACTICE_TARGETS.hookBySeconds)}`] : []),
    `Longest stretch with no new question, number or person: ${gap(r.gap)}; middle third: ${gap(r.middleGap)}`,
    `Safety: ${r.safety.score}/10, ${r.safety.warnings.length} warning(s)`,
    ...r.safety.warnings.map((w) => `  ${clock(w.at)} ${w.code}: ${w.line}`),
    `British spellings: ${r.british.length ? r.british.map((b) => `${b.word} (${clock(b.at)})`).join(", ") : "none"}`,
    `Repeated joins at paragraph starts: ${r.joins.length || "none"}`,
    ...r.joins.map((j) => `  paragraph ${j.paragraph}: ${j.word}... ${j.line}`),
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = process.argv.slice(2);
  if (!files.length) { console.error("Usage: node local/script-check.mjs <script.txt> [more.txt]"); process.exit(1); }
  for (const f of files) console.log(`${files.length > 1 ? `\n== ${f}\n` : ""}${scriptCheckText(checkScript(await readFile(f, "utf8")))}`);
}
