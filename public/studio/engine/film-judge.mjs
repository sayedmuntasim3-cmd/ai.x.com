/**
 * The reference judge (D1): our own finished film watched with EXACTLY the eyes the platform already uses
 * on winning films (`engine/src/youtube-watch.mjs`: same schema, same prompt shape), then scored out of 100
 * against the medians Gemini measured in those winners (`engine/src/watch-measured.mjs`), with the five
 * biggest gaps, each naming the stage and the file that has to change.
 *
 * Pure and tested: no network, no keys. The runner that uploads the film to Gemini's free Files API and asks
 * the question is `render/film-judge.mjs`. A check whose measure is missing is "unmeasured" and is left OUT of
 * the score (never counted as a pass, never as a zero): a film is never punished for something nobody measured.
 *
 * Advisory, like the reference bar: nothing here blocks a film or moves a gate.
 */
import { behindTheBest } from "./craft-ledger.mjs";
import { msg } from "./messages.mjs";
import { WATCH_MEASURED } from "./watch-measured.mjs";
import { filmRecipe } from "./film-recipe.mjs";
import { validateWatch, WATCH_SCHEMA } from "./youtube-watch.mjs";

/** The models that accept a video file, tried in this order (free tier: one request each, never a loop). */
export const JUDGE_MODELS = Object.freeze(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
/** The judge asked the same question of the winners, plus: this is our film, do not flatter it. */
export const JUDGE_PROMPT = [
  "Watch this documentary film from start to end and measure it. Answer ONLY with the JSON that the schema asks for.",
  "Count, do not guess: use the timeline of the film. Seconds are from 0:00 of the film. Shares are fractions of running time and should add up to about 1 (use 0 for what is absent).",
  "hookText must be the exact words spoken in the first 30 seconds. If you cannot hear or see something, use 0 or an empty list rather than inventing it.",
  "This is a film we made. Do not flatter it: the numbers are compared with the best films in the same niche.",
].join("\n");

/** The schema the judge answers with: the winners' schema, unchanged (a different question could not compare). */
export const JUDGE_SCHEMA = WATCH_SCHEMA;

/** @param {unknown} v */
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const clamp = (/** @type {number} */ v, /** @type {number} */ lo = 0, /** @type {number} */ hi = 1) => Math.min(hi, Math.max(lo, v));
const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;

/**
 * The numbers a film is judged against: the medians of the measured winners where they exist, the reference
 * bar's floor where they do not (and every target says which it is, so no number looks measured when it is not).
 * @param {{ n?: number, summary?: any } | null | undefined} measured
 */
export function referenceTargets(measured = WATCH_MEASURED) {
  // W16: the judge reads the same recipe the planner plans to (film-recipe.mjs), so one film is never planned to one
  // number and judged against another. The judge's own limits (never above these caps) stay here.
  const r = filmRecipe(measured);
  const cap = (/** @type {number} */ v, /** @type {number} */ hi) => Math.min(hi, v);
  return {
    films: r.films,
    firstNumberAtSec: { value: cap(r.firstNumberBySec.value, 30), source: r.firstNumberBySec.source },
    firstStakeAtSec: { value: cap(r.firstStakeBySec.value, 60), source: r.firstStakeBySec.source },
    shotSeconds: { value: cap(r.shot.median, 12), source: r.shot.source },
    graphicsShare: { value: cap(r.graphics.median, 0.8), source: r.graphics.source },
    chapterGapSeconds: { value: cap(r.chapterGapSeconds.value, 300), source: r.chapterGapSeconds.source },
    firstRevealAt: { value: cap(r.reveal.first.value, 0.6), source: r.reveal.first.source },
    lastRevealAt: { value: cap(r.reveal.last.value, 0.9), source: r.reveal.last.source },
  };
}

/** The audio and ending measures a finished film's own report carries. @param {any} report */
function reportMeasures(report) {
  const m = report?.critic?.measures ?? report?.measures ?? {};
  const num = (/** @type {any} */ v) => (isNum(Number(v)) && v !== null && v !== "" ? Number(v) : null);
  return {
    lufs: num(m.integratedLufs ?? report?.audio?.integratedLufs ?? report?.audio?.lufs),
    silence: num(m.longestSilence ?? report?.audio?.longestSilence),
    lra: num(m.lra ?? report?.audio?.lra),
    endingSources: num(m.endingSourceCount ?? report?.endingSourceCount ?? report?.critic?.endingSources),
  };
}

/** Where each gap has to be fixed: the pipeline stage and the file that owns it. */
const OWNER = Object.freeze({
  hook: { stage: "words and shot plan", file: "local/voice-film.mjs" },
  cuts: { stage: "shot plan", file: "local/voice-film.mjs" },
  graphics: { stage: "render", file: "render/render-film.mjs" },
  pacing: { stage: "shot plan", file: "local/voice-film.mjs" },
  shape: { stage: "shot plan", file: "local/voice-film.mjs" },
  ending: { stage: "render", file: "render/render-film.mjs" },
  loudness: { stage: "mix", file: "render/mix.mjs" },
  silence: { stage: "mix", file: "render/mix.mjs" },
  lra: { stage: "mix", file: "render/mix.mjs" },
});

/**
 * One check: points earned out of its maximum, and why. `earned: null` means the film's reports (or the
 * model's answer) do not carry this measure: it is left out of the score, never guessed.
 * @typedef {{ id: string, label: string, max: number, earned: number | null, value: number | null, target: number | null, unit: string }} Check
 */

/**
 * Judge one film. `watch` is a validated answer (validateWatch) — the same shape stored for the winners.
 * `craft` is the craft ledger's measured targets (CRAFT_TARGETS): our chapter cadence and length against the
 * niche's best films, printed as "behind the best by X" (a measure either side did not take is left out).
 * @param {{ watch: any, report?: any, measured?: { n?: number, summary?: any } | null, craft?: any }} o
 * @returns {{ score: number | null, outOf: number, points: { earned: number, possible: number }, targets: ReturnType<typeof referenceTargets>, checks: Check[], gaps: { id: string, label: string, stage: string, file: string, lost: number, value: number | null, target: number | null, unit: string, text: { en: string, bn: string } }[], behind: { id: string, value: number, target: number, unit: string, by: number, text: { en: string, bn: string } }[] }}
 */
export function judgeFilm({ watch, report = null, measured = WATCH_MEASURED, craft = null }) {
  const t = referenceTargets(measured);
  const audio = reportMeasures(report);
  const length = isNum(watch?.lengthSeconds) && watch.lengthSeconds > 0 ? watch.lengthSeconds : null;
  /** @type {Check[]} */
  const checks = [];

  // 1. Hook (20): the first sourced number and the first stake are the two things the winners do in the first minute.
  const hookNumber = isNum(watch?.firstNumberAtSec) ? clamp(t.firstNumberAtSec.value / Math.max(watch.firstNumberAtSec, t.firstNumberAtSec.value)) : null;
  const hookStake = isNum(watch?.firstStakeAtSec) ? clamp(t.firstStakeAtSec.value / Math.max(watch.firstStakeAtSec, t.firstStakeAtSec.value)) : null;
  const hookEarned = hookNumber === null && hookStake === null ? null : Math.round(10 * (hookNumber ?? 0) + 10 * (hookStake ?? 0));
  checks.push({ id: "hook", label: "the hook: a sourced number and a stake early", max: 20, earned: hookEarned, value: isNum(watch?.firstNumberAtSec) ? r1(watch.firstNumberAtSec) : null, target: r1(t.firstNumberAtSec.value), unit: "s" });

  // 2. Cut rate (15): average seconds per shot against the winners' median.
  checks.push({ id: "cuts", label: "a cut as often as the winners", max: 15, earned: isNum(watch?.avgShotSeconds) ? Math.round(15 * clamp(t.shotSeconds.value / Math.max(watch.avgShotSeconds, t.shotSeconds.value))) : null, value: isNum(watch?.avgShotSeconds) ? r1(watch.avgShotSeconds) : null, target: r1(t.shotSeconds.value), unit: "s/shot" });

  // 3. Graphics (15): the share of the film that explains with a map, diagram or counter.
  const gfx = watch?.shares?.mapsDiagramsAnimation;
  checks.push({ id: "graphics", label: "maps and diagrams, as the winners use them", max: 15, earned: isNum(gfx) ? Math.round(15 * clamp(gfx / Math.max(t.graphicsShare.value, 0.01))) : null, value: isNum(gfx) ? Math.round(gfx * 100) : null, target: Math.round(t.graphicsShare.value * 100), unit: "%" });

  // 4. Pacing (15): the longest stretch of the film without a chapter turn.
  const turns = Array.isArray(watch?.chapterTurnsSec) ? watch.chapterTurnsSec.filter(isNum).sort((/** @type {number} */ a, /** @type {number} */ b) => a - b) : [];
  const marks = [0, ...turns, ...(length ? [length] : [])].filter((v, i, a) => i === 0 || v > a[i - 1]);
  let longestGap = null;
  for (let i = 1; i < marks.length; i += 1) longestGap = Math.max(longestGap ?? 0, marks[i] - marks[i - 1]);
  checks.push({ id: "pacing", label: "a chapter turn at the winners' pace", max: 15, earned: longestGap === null ? null : Math.round(15 * clamp(t.chapterGapSeconds.value / Math.max(longestGap, t.chapterGapSeconds.value))), value: longestGap === null ? null : Math.round(longestGap), target: Math.round(t.chapterGapSeconds.value), unit: "s" });

  // 5. Shape (15): the reveal lands where the winners land it — half on the first reveal, half on the last.
  const reveals = Array.isArray(watch?.revealsSec) ? watch.revealsSec.filter(isNum).sort((/** @type {number} */ a, /** @type {number} */ b) => a - b) : [];
  const firstReveal = length && reveals.length ? reveals[0] / length : null;
  const lastReveal = length && reveals.length ? reveals[reveals.length - 1] / length : null;
  const near = (/** @type {number} */ v, /** @type {number} */ target) => clamp(1 - Math.abs(v - target) / 0.2);
  const shapeEarned = firstReveal === null || lastReveal === null ? null : Math.round(7.5 * near(firstReveal, t.firstRevealAt.value) + 7.5 * near(lastReveal, t.lastRevealAt.value));
  checks.push({ id: "shape", label: "the reveal lands where the winners land it", max: 15, earned: shapeEarned, value: firstReveal === null ? null : Math.round(firstReveal * 100), target: Math.round(t.firstRevealAt.value * 100), unit: "%" });

  // 6. Ending (10): the last 30 s names its sources (from the film's own report; a film that does not report them is unmeasured).
  checks.push({ id: "ending", label: "the ending names its sources", max: 10, earned: audio.endingSources === null ? null : Math.round(10 * clamp(audio.endingSources / 3)), value: audio.endingSources, target: 3, unit: "sources" });

  // 7. Sound (10): loudness inside -15..-13 LUFS (6) and no silence over 0.8 s (4).
  const lufsPart = audio.lufs === null ? null : audio.lufs >= -15 && audio.lufs <= -13 ? 6 : Math.round(6 * clamp(1 - (audio.lufs < -15 ? -15 - audio.lufs : audio.lufs + 13) / 3));
  const silencePart = audio.silence === null ? null : audio.silence <= 0.8 ? 4 : Math.round(4 * clamp(0.8 / audio.silence));
  const soundEarned = lufsPart === null && silencePart === null ? null : Math.round((lufsPart ?? 0) + (silencePart ?? 0));
  checks.push({ id: "sound", label: "the sound is at the house standard", max: 10, earned: soundEarned, value: audio.lufs, target: -14, unit: "LUFS" });

  // 8. Dynamics (10): the loudness range the measured winners carry. Folded from the unmerged
  // voice-quality module: it is the measure the owner's own 3-minute film failed (1.9 LU). A film whose
  // report carries no LRA is unmeasured here, never scored zero.
  checks.push({ id: "lra", label: "the mix has the dynamics of the winners", max: 10, earned: audio.lra === null ? null : Math.round(10 * clamp(audio.lra / 3.5)), value: audio.lra, target: 3.5, unit: "LU" });

  const measuredChecks = checks.filter((c) => c.earned !== null);
  const earned = measuredChecks.reduce((n, c) => n + (c.earned ?? 0), 0);
  const possible = measuredChecks.reduce((n, c) => n + c.max, 0);
  const score = possible ? Math.round((100 * earned) / possible) : null;

  // The five biggest gaps, biggest loss first. Each names the stage and the file that must change.
  /** @type {any[]} */
  const gaps = [];
  for (const c of measuredChecks) {
    const lost = c.max - (c.earned ?? 0);
    if (lost <= 0) continue;
    // Sound can fail on two different things; name the one that cost more.
    if (c.id === "sound") {
      const loudnessWorse = (lufsPart ?? 6) <= (silencePart ?? 4);
      const id = loudnessWorse ? "loudness" : "silence";
      const ownSound = OWNER[id] ?? { stage: "mix", file: "render/mix.mjs" };
      const text = msg(`judge.gap.${id}`, { value: (loudnessWorse ? c.value : audio.silence) ?? 0, target: (loudnessWorse ? c.target : 0.8) ?? 0 });
      gaps.push({ id: c.id, label: c.label, stage: ownSound.stage, file: ownSound.file, lost, value: loudnessWorse ? c.value : audio.silence, target: loudnessWorse ? c.target : 0.8, unit: loudnessWorse ? "LUFS" : "s", text });
      continue;
    }
    const own = OWNER[/** @type {keyof typeof OWNER} */ (c.id)] ?? { stage: "pipeline", file: "local/voice-film.mjs" };
    gaps.push({ id: c.id, label: c.label, stage: own.stage, file: own.file, lost, value: c.value, target: c.target, unit: c.unit, text: msg(`judge.gap.${c.id}`, { value: c.value ?? 0, target: c.target ?? 0 }) });
  }
  gaps.sort((a, b) => b.lost - a.lost);
  // The craft ledger's own comparison: our longest chapter gap and our length against the niche's best films.
  const behind = craft ? behindTheBest({ chapterSeconds: longestGap, minutes: length === null ? null : length / 60 }, craft) : [];
  return {
    score,
    outOf: 100,
    points: { earned, possible },
    targets: t,
    checks,
    gaps: gaps.slice(0, 5).map(({ lost, ...g }) => g),
    behind,
  };
}

/**
 * The release decision, made in one place (folded from the unmerged release-board module): a film is
 * released only when the critic passes AND the judge scores at least 8 out of 10. The checklist names
 * every check that failed, so the release is an answer with reasons, not a mood.
 * @param {{ judge?: { score: number | null, outOf?: number } | null, critic?: { verdict?: string } | null }} [o]
 * @returns {{ release: boolean, checklist: { name: string, status: "pass" | "fail" | "skip", detail: string }[], blockers: string[] }}
 */
export function judgeRelease(o = {}) {
  const judge = o.judge ?? null;
  const critic = o.critic ?? null;
  const outOf = judge?.outOf ?? 100;
  const score = typeof judge?.score === "number" ? judge.score : null;
  const target = Math.round(outOf * 0.8);
  /** @type {{ name: string, status: "pass" | "fail" | "skip", detail: string }[]} */
  const checklist = [];
  checklist.push(score === null ? { name: "D1 judge score", status: "skip", detail: "the film was not judged" } : { name: "D1 judge score", status: score >= target ? "pass" : "fail", detail: `${score}/${outOf}, the floor is ${target}/${outOf} (8/10)` });
  const verdict = critic?.verdict ?? null;
  checklist.push(verdict === null ? { name: "critic verdict", status: "skip", detail: "the film has no critic report" } : { name: "critic verdict", status: verdict === "pass" ? "pass" : "fail", detail: verdict === "pass" ? "the critic passes the film" : "the critic blocks the film" });
  const blockers = checklist.filter((c) => c.status === "fail").map((c) => c.name);
  return { release: blockers.length === 0 && checklist.every((c) => c.status !== "skip"), checklist, blockers };
}

/**
 * Check a judge record before the Worker stores it (a runner's answer is data, not a promise).
 * @param {unknown} body
 * @returns {{ ok: true, value: any } | { ok: false, error: string }}
 */
export function checkJudgeRecord(body) {
  const b = /** @type {any} */ (body);
  if (!b || typeof b !== "object" || Array.isArray(b)) return { ok: false, error: "The judge record must be an object." };
  if (!Number.isInteger(b.score) || b.score < 0 || b.score > 100) return { ok: false, error: "score must be a whole number from 0 to 100." };
  if (typeof b.at !== "string" || !Number.isFinite(Date.parse(b.at))) return { ok: false, error: "at must be the time of the judgment." };
  if (typeof b.model !== "string" || !b.model.trim()) return { ok: false, error: "model is missing." };
  if (!Array.isArray(b.gaps) || b.gaps.length > 5) return { ok: false, error: "gaps must be a list of at most 5." };
  for (const g of b.gaps) {
    if (!g || typeof g.id !== "string" || typeof g.stage !== "string" || typeof g.file !== "string") return { ok: false, error: "a gap must name its id, stage and file." };
    if (!g.text || typeof g.text.en !== "string" || typeof g.text.bn !== "string" || !g.text.en.trim() || !g.text.bn.trim()) return { ok: false, error: "a gap must carry its text in English and Bangla." };
  }
  if (!Array.isArray(b.checks)) return { ok: false, error: "checks are missing." };
  if (!b.watch || typeof b.watch !== "object" || !validateWatch(b.watch).ok) return { ok: false, error: "the watch record failed its check." };
  return { ok: true, value: b };
}

/** A judge record as the film's page needs it: the score and the gaps, in both languages. @param {any} judge */
export function judgeForPage(judge) {
  if (!judge) return null;
  return { score: judge.score, outOf: judge.outOf ?? 100, at: judge.at ?? null, gaps: (judge.gaps ?? []).slice(0, 5).map((/** @type {any} */ g) => ({ id: g.id, stage: g.stage, file: g.file, text: g.text })), unmeasured: (judge.checks ?? []).filter((/** @type {any} */ c) => c.earned === null).length };
}

/** The score trend, one line per Pacific day (the same day boundary Gemini's quota uses). @param {any[]} judges */
export function judgeTrend(judges) {
  /** @type {Map<string, number[]>} */
  const days = new Map();
  for (const j of judges ?? []) {
    if (!j || !Number.isInteger(j.score) || typeof j.at !== "string" || !Number.isFinite(Date.parse(j.at))) continue;
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(j.at));
    const list = days.get(day);
    if (list) list.push(j.score); else days.set(day, [j.score]);
  }
  return [...days.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, scores]) => ({ day, films: scores.length, average: Math.round((scores.reduce((n, s) => n + s, 0) / scores.length) * 10) / 10, best: Math.max(...scores) }));
}

/** The trend as plain markdown lines for the daily health report. @param {any[]} judges */
export function judgeTrendMarkdown(judges) {
  const rows = judgeTrend(judges);
  if (!rows.length) return ["## Judge scores", "", "- No judged film yet: render/film-judge.mjs runs at the end of each film."];
  return ["## Judge scores (out of 100, against the measured winners)", "", ...rows.map((r) => `- ${r.day}: ${r.films} film${r.films === 1 ? "" : "s"}, average ${r.average}, best ${r.best}`)];
}

const AUTO_START = "<!-- d1:auto:start -->";
const AUTO_END = "<!-- d1:auto:end -->";

/**
 * GAPS.md: the biggest gap of every judged film as one task line, newest first, so the next session or the
 * Boss has a job. Hand-written notes outside the auto block are kept exactly as they are.
 * @param {any[]} judges @param {string} [previous]
 */
export function gapsFileText(judges, previous = "") {
  /** @type {Map<string, any>} */
  const byFilm = new Map();
  for (const j of [...(judges ?? [])].sort((a, b) => String(b.at).localeCompare(String(a.at)))) {
    if (!j || typeof j.filmId !== "string" || !Array.isArray(j.gaps) || !j.gaps.length) continue;
    if (!byFilm.has(j.filmId)) byFilm.set(j.filmId, j);
  }
  const lines = [];
  for (const j of [...byFilm.values()].slice(0, 40)) {
    const g = j.gaps[0];
    const day = String(j.at).slice(0, 10);
    lines.push(`- [ ] ${day} · film ${j.filmId} · score ${j.score}/100 · ${g.text?.en ?? g.id} (\`${g.stage}\`, \`${g.file}\`)`);
    for (const extra of j.gaps.slice(1)) lines.push(`  - also: ${extra.text?.en ?? extra.id} (\`${extra.stage}\`, \`${extra.file}\`)`);
  }
  const auto = [AUTO_START, "## Written by the judge (do not edit inside these markers)", "", ...(lines.length ? lines : ["- Nothing judged yet."]), AUTO_END].join("\n");
  const start = previous.indexOf(AUTO_START);
  const end = previous.indexOf(AUTO_END);
  if (start >= 0 && end > start) return previous.slice(0, start) + auto + previous.slice(end + AUTO_END.length);
  const head = previous.trim() ? `${previous.trimEnd()}\n\n` : "# Gaps the judge found (round 3, D1)\n\nEvery finished film is watched by Gemini with the winners' own schema and scored against their medians; the biggest gap of each film becomes one task line below. Fix the cause in the file the line names; never lower a gate.\n\n";
  return `${head}${auto}\n`;
}
