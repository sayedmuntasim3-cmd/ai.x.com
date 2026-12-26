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
import { FACT_ROLES } from "../engine/src/film-score.mjs";
import { runScriptAgents } from "../engine/src/script-agents.mjs";
import { isBeat, practiceMeasures, PRACTICE_TARGETS } from "../engine/src/reference-bar.mjs";
import { DISASTER } from "../engine/src/retention-planner.mjs";
import { BRITISH, DOCTOR, personNames, readLines } from "../engine/src/script-doctor.mjs";

/** Longer than this with no new question, number or person, and the middle is slack. */
export const SLACK_SECONDS = 100;
/**
 * How a film opens, from docs/research/YOUTUBE-RULES.md sections 4, 5 and 13 (25 Dec): the average viewer of the channel's first upload
 * left at the end of a 35-second lecture that came before any question. Seconds.
 */
export const OPENING = Object.freeze({ questionBy: 20, personBy: 60, lectureMax: 15, watch: 120 });
const DANGER = /\b(?:holes?|digging|shook|shak\w+|warn\w*|menace|threat\w*|danger\w*|leak\w*|crack\w*|kill\w*|could fall|wash(?:ed)? away|disappear\w*)\b/i;
/** Two capitals that are no person: a sentence's first word, a month, a place, the event's own name. */
const NOT_A_PERSON = /^(?:In|On|At|By|From|So|Then|And|But|The|Near|For|When|After|Before)\b|\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Flood|Horizon|Orleans|Rouge|Angeles|Francisquito|Company|Club|Nevada)\b/;
const DRY = /\b(?:feet|foot|miles?|tons?|acres?|yards?|meters?)\b[^.?!]{0,20}\b(?:tall|high|long|wide|deep|thick)\b/i;
const CHEAP = /\b(?:furthermore|in conclusion|catastrophic\w*|delv(?:e|es|ing)|testament to|crucial\w*|it is worth noting|unprecedented|in this (?:video|film)|welcome back|(?:like and )?subscribe)\b/gi;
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

/**
 * The opening rules on a script's own lines.
 * @param {ReturnType<typeof readLines>} lines
 */
export function openingRules(lines) {
  const alive = (/** @type {typeof lines[number]} */ l) => l.question || l.stake || l.heat > 0 || DISASTER.test(l.text) || DANGER.test(l.text) || (l.person && !l.named) || personNames(l.text).some((n) => !NOT_A_PERSON.test(n));
  let lecture = { seconds: 0, from: 0 }, from = -1, row = 0, inRow = null;
  for (const l of lines.filter((x) => x.at < OPENING.watch)) {
    if (alive(l)) from = -1;
    else {
      if (from < 0) from = l.at;
      if (l.end - from > lecture.seconds) lecture = { seconds: l.end - from, from };
    }
    row = l.question ? row + 1 : 0;
    if (row >= 3 && inRow === null) inRow = l.at;
  }
  const person = lines.find((l) => personNames(l.text).some((n) => !NOT_A_PERSON.test(n)));
  return {
    questionAt: lines.find((l) => l.question)?.at ?? null,
    personAt: person?.at ?? null,
    lecture: { seconds: Math.round(lecture.seconds), from: Math.round(lecture.from) },
    questionsInRow: inRow,
    dry: lines.filter((l) => l.at < OPENING.personBy && DRY.test(l.text) && !l.stake && !DISASTER.test(l.text) && !DANGER.test(l.text)).map((l) => ({ at: l.at, line: l.text })),
    cheap: lines.flatMap((l) => (l.text.match(CHEAP) ?? []).map((word) => ({ word: word.toLowerCase(), at: l.at }))),
  };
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

  // The scorecard's third reading: the film's fact checks, 10 minus 1 a finding. Safety is the lowest reading.
  const spoken = lines.map((l) => ({ sc: String(l.i + 1), start: l.at, narration: l.text }));
  const found = [...runScriptAgents(spoken).results, { role: "quality-defamation", findings: safety.findings.filter((f) => f.role === "quality-defamation") }]
    .filter((r) => FACT_ROLES.includes(r.role)).flatMap((r) => r.findings);
  const facts = found.map((f) => ({ role: f.role, at: lines[Number(f.scene) - 1].at, line: lines[Number(f.scene) - 1].text }));
  const filmScore = Math.max(0, 10 - 2 * warnings.length), factScore = Math.max(0, 10 - facts.length);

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
    opening: openingRules(lines),
    gap: longestGap(beats, duration),
    middleGap: longestGap(beats, duration, duration / 3, (2 * duration) / 3),
    safety: { score: Math.min(filmScore, factScore), filmScore, factScore, warnings, facts },
    british,
    joins,
  };
}

/** @param {ReturnType<typeof checkScript>} r */
export function scriptCheckText(r) {
  const by = DOCTOR.stakeBy;
  const hook = (/** @type {string} */ what, /** @type {number | null} */ at) => (at !== null && at <= by ? `${what} at ${clock(at)}` : at === null ? `NO ${what}` : `NO ${what} (first at ${clock(at)})`);
  const gap = (/** @type {{ seconds: number, from: number }} */ g) => `${g.seconds} s from ${clock(g.from)}${g.seconds > SLACK_SECONDS ? " (TOO LONG)" : ""}`;
  const o = r.opening;
  const late = (/** @type {string} */ what, /** @type {number | null} */ at, /** @type {number} */ limit) => (at !== null && at <= limit ? `${what} at ${clock(at)}` : `NO ${what} by ${clock(limit)}${at === null ? "" : ` (first at ${clock(at)})`}`);
  return [
    `Length: ${r.minutes} minutes (${r.words} words at ${DOCTOR.wordsPerSecond} a second)`,
    `First ${by} seconds: ${hook("number", r.hook.numberAt)}, ${hook("danger", r.hook.dangerAt)}, ${hook("question", r.hook.questionAt)}`,
    ...(PRACTICE_TARGETS.hookBySeconds < by && (r.hook.numberAt ?? Infinity) > PRACTICE_TARGETS.hookBySeconds ? [`  the film's scorecard wants a number by ${clock(PRACTICE_TARGETS.hookBySeconds)}`] : []),
    `Opening rules: ${late("question", o.questionAt, OPENING.questionBy)}, ${late("named person", o.personAt, OPENING.personBy)}, longest lecture in the first ${OPENING.watch / 60} minutes ${o.lecture.seconds} s${o.lecture.seconds > OPENING.lectureMax ? ` from ${clock(o.lecture.from)} (TOO LONG: put a person, a danger or a clock in it)` : ""}`,
    ...(o.questionsInRow === null ? [] : [`  ${clock(o.questionsInRow)} three questions in a row: ask one, tell the rest`]),
    ...o.dry.map((d) => `  ${clock(d.at)} a dry measurement, viewers leave here: ${d.line}`),
    ...(o.cheap.length ? [`  words that sound made by a machine: ${o.cheap.map((c) => `${c.word} (${clock(c.at)})`).join(", ")}`] : []),
    `Longest stretch with no new question, number or person: ${gap(r.gap)}; middle third: ${gap(r.middleGap)}`,
    `Safety: ${r.safety.score}/10 (film safety ${r.safety.filmScore}, ${r.safety.warnings.length} warning(s); fact checks ${r.safety.factScore}, ${r.safety.facts.length} finding(s))`,
    ...r.safety.warnings.map((w) => `  ${clock(w.at)} ${w.code}: ${w.line}`),
    ...r.safety.facts.map((f) => `  ${clock(f.at)} ${f.role}: ${f.line}`),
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
