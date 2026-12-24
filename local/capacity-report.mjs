#!/usr/bin/env node
/**
 * Capacity report: what each stage of a finished voice film got from the models it asked, read from the run's own job
 * logs, one row a run. It answers "was this film starved, and of what?" with numbers instead of a guess: brain batches,
 * searches written by a brain, pictures the local eyes left unread, archive searches skipped, looks of the finished film,
 * the picture match and the scorecard. Used for docs/CAPACITY.md and for the before/after of the own-model work.
 *
 *   node local/capacity-report.mjs --logs <folder>            <run>-film.log and <run>-finish.log files
 *   node local/capacity-report.mjs --runs 50848013391,...     reads them from GitHub with `gh api` (a signed-in gh)
 *   add --json for the rows as JSON
 *   add --alone 50848013391       is every other film within 0.3 of this one (made alone) on pictures and on the average?
 */
import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

/** First capture group as a number, or null when the log has no such line. @param {string} text @param {RegExp} re @param {number} [i] */
function num(text, re, i = 1) {
  const m = re.exec(text);
  return m ? Number(m[i]) : null;
}

/** GitHub's log lines without their timestamp and without the echoed shell script (those hold every message as source text). @param {string} raw */
export function cleanLog(raw) {
  return String(raw ?? "").split("\n").map((l) => l.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z ?/, "")).filter((l) => !l.startsWith("\u001b[36;1m")).join("\n");
}

/**
 * One film's row. Every field is null when the log does not say it (never 0 for "not measured").
 * @param {string} filmLog @param {string} [finishLog]
 */
export function capacityRow(filmLog, finishLog = "") {
  const f = cleanLog(filmLog), e = cleanLog(finishLog);
  const wm = /wikimedia (\d+) asked \/ (\d+) skipped \/ (\d+) limited/.exec(f);
  const eyes = /^(?:- )?eyes: (\d+) checked locally.*$/m.exec(f);
  const edit = /Edit Director: (?:the free brain answered (\d+) of (\d+) batches|no brain answered)/.exec(f);
  const shots = num(f, /match: \d+ of (\d+) shots show their words/);
  const ours = (/Our own brain planned ([^:]*):/.exec(f)?.[1] ?? "").split(", ");
  const code = /Ran on code, not on a brain \([^)]*\): ([^.]+)\./.exec(f);
  return {
    shots,
    match: num(f, /shots show their words \(([\d.]+)%\)/),
    pictures: num(e, /^- pictures: ([\d.]+)\/10/m),
    average: num(e, /Scorecard: ([\d.]+)\/10/),
    directorBatches: num(f, /Director pass: the free brain wrote (\d+) of \d+ batches/),
    directorOf: num(f, /Director pass: the free brain wrote \d+ of (\d+) batches/),
    editBatches: edit ? Number(edit[1] ?? 0) : null,
    stagesOnCode: code ? code[1].split(",").map((s) => s.trim()).filter((s) => !ours.includes(s)) : [],
    searchesByBrain: num(f, /(\d+) written by the free brain, \d+ from the words/),
    searchesByWords: num(f, /\d+ written by the free brain, (\d+) from the words/),
    criticUnjudged: num(f, /now \d+ fit, \d+ still miss, (\d+) not judged/),
    criticSilent: (f.match(/^(?:- )?Critic: the free brain did not answer a batch/gm) ?? []).length,
    eyesChecked: eyes ? Number(eyes[1]) : null,
    eyesUnread: eyes ? num(eyes[0], /unread (\d+)/) ?? 0 : null,
    eyesSeconds: eyes ? num(eyes[0], /\((\d+) s\)/) : null,
    ownerAiPool: num(f, /topic bank: (\d+) AI illustrations (?:in the niche pool|of \S+ itself)/),
    ownerAiKept: num(f, /the eyes looked at \d+ and kept (\d+)/) ?? num(f, /so (?:the )?(\d+) (?:made for \S+ itself )?are used unseen/),
    wikimediaAsked: wm ? Number(wm[1]) : null,
    wikimediaSkipped: wm ? Number(wm[2]) : null,
    searchCache: /Cache not found for input keys: picture-search-/.test(f) ? "none" : /Cache (?:hit for|restored from)[^\n]*picture-search-/.test(f) ? "restored" : null,
    filmPoolPicks: (f.match(/^(?:- )?Held-ladder \(b2\)/gm) ?? []).length,
    finalLooks: num(e, /shot-check: (\d+) read/),
    ownEyes: /[Oo]ur own eyes: running|Qwen3-VL-2B/.test(f),
    ownBrain: num(f, /Our own brain planned [^:]*: (\d+) questions/),
    finalUnread: num(e, /shot-check: \d+ read.*?(\d+) unread/),
  };
}

/** The brain stages that decide pictures and cuts. @type {Record<string, string>} */
const PLAN_STAGES = { V3: "the director's pass", V4: "the picture plan", V5: "the Edit Director" };

/**
 * Whether a film ran in saver mode: a model stage finished without the model it asked for. The reasons are listed, so a
 * low score is never read as "the pictures got worse" when the film was simply not looked at. Only what changes the
 * pictures and the edit counts; the other stages done in code are listed beside it (`stagesOnCode`).
 * @param {ReturnType<typeof capacityRow>} r @returns {{ saver: boolean, reasons: string[] }}
 */
export function starved(r) {
  const reasons = [];
  const plan = r.stagesOnCode.filter((s) => PLAN_STAGES[s]);
  if (plan.length) reasons.push(`no brain for ${plan.map((s) => PLAN_STAGES[s]).join(", ")}`);
  if (r.shots && r.criticUnjudged && r.criticUnjudged / r.shots > 0.1) reasons.push(`the critic left ${r.criticUnjudged} of ${r.shots} shots unjudged`);
  if (r.shots && r.eyesUnread && r.eyesUnread / r.shots > 0.1) reasons.push(`local eyes left ${r.eyesUnread} pictures unread (${r.shots} shots)`);
  if (r.wikimediaAsked !== null && r.wikimediaSkipped && r.wikimediaSkipped / (r.wikimediaAsked + r.wikimediaSkipped) > 0.1) reasons.push(`${r.wikimediaSkipped} Wikimedia searches skipped`);
  if (r.ownerAiPool && !r.ownerAiKept) reasons.push(`${r.ownerAiPool} owner pictures not looked at`);
  if (r.finalUnread) reasons.push(`final check could not read ${r.finalUnread} shots`);
  return { saver: reasons.length > 0, reasons };
}

/** How far a film made beside others may be from the one made alone (the task's own line). */
export const SAME = 0.3;

/**
 * Do films made together score the same as one made alone? A film without a score is "unknown", never a pass.
 * @param {{ run: string, row: { pictures: number | null, average: number | null } }} alone
 * @param {{ run: string, row: { pictures: number | null, average: number | null } }[]} together
 */
export function sameAsAlone(alone, together) {
  const gap = (/** @type {number | null} */ a, /** @type {number | null} */ b) => (a === null || b === null ? null : Math.round((a - b) * 100) / 100);
  const films = together.map(({ run: id, row }) => {
    const pictures = gap(row.pictures, alone.row.pictures), average = gap(row.average, alone.row.average);
    return { run: id, pictures, average, same: pictures === null || average === null ? null : Math.abs(pictures) <= SAME && Math.abs(average) <= SAME };
  });
  return { alone: alone.run, films, proven: films.length > 0 && films.every((f) => f.same === true) };
}

/** Spearman rank correlation (ties share their mean rank); null under 3 pairs. @param {[number, number][]} pairs */
export function spearman(pairs) {
  if (pairs.length < 3) return null;
  const rank = (/** @type {number[]} */ v) => { const s = [...v].sort((a, b) => a - b); return v.map((x) => s.indexOf(x) + (s.lastIndexOf(x) - s.indexOf(x)) / 2); };
  const a = rank(pairs.map((p) => p[0])), b = rank(pairs.map((p) => p[1]));
  const mean = (/** @type {number[]} */ v) => v.reduce((x, y) => x + y, 0) / v.length;
  const ma = mean(a), mb = mean(b);
  const cov = a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0);
  const d = Math.sqrt(a.reduce((s, x) => s + (x - ma) ** 2, 0) * b.reduce((s, x) => s + (x - mb) ** 2, 0));
  return d ? Math.round((cov / d) * 100) / 100 : null;
}

/** @param {{ run: string, row: ReturnType<typeof capacityRow> }[]} rows */
export function table(rows) {
  const q = (/** @type {any} */ x) => (x === null || x === undefined ? "?" : String(x));
  const head = "| Run | Match % | Pictures | Average | Brain: director | Brain: edit | Searches by brain / by words | Local eyes read / unread | Wikimedia asked / skipped | Search cache | Owner AI pictures used | Final check read / unread |\n|---|---|---|---|---|---|---|---|---|---|---|---|";
  return [head, ...rows.map(({ run: id, row: r }) => `| ${id} | ${q(r.match)} | ${q(r.pictures)} | ${q(r.average)} | ${q(r.directorBatches)}/${q(r.directorOf)} | ${q(r.editBatches)} | ${q(r.searchesByBrain)} / ${q(r.searchesByWords)} | ${q(r.eyesChecked)} / ${q(r.eyesUnread)} | ${q(r.wikimediaAsked)} / ${q(r.wikimediaSkipped)} | ${q(r.searchCache)} | ${q(r.ownerAiKept)} of ${q(r.ownerAiPool)} | ${q(r.finalLooks)} / ${q(r.finalUnread)} |`)].join("\n");
}

/** @param {string} id @param {string} repo */
async function fromGithub(id, repo) {
  const gh = async (/** @type {string} */ path) => (await run("gh", ["api", path], { maxBuffer: 1 << 28 })).stdout;
  const jobs = JSON.parse(await gh(`repos/${repo}/actions/runs/${id}/jobs?per_page=100`)).jobs ?? [];
  const log = async (/** @type {string} */ name) => { const j = jobs.find((/** @type {any} */ x) => x.name === name); return j ? gh(`repos/${repo}/actions/jobs/${j.id}/logs`) : ""; };
  const [film, finish] = await Promise.all([log("film"), log("finish")]);
  return { film, finish };
}

async function main() {
  const arg = (/** @type {string} */ k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ""; };
  /** @type {{ run: string, row: ReturnType<typeof capacityRow> }[]} */
  const rows = [];
  if (arg("--logs")) {
    const dir = arg("--logs");
    for (const name of (await readdir(dir)).filter((n) => n.endsWith("-film.log")).sort()) {
      const id = name.replace("-film.log", "");
      rows.push({ run: id, row: capacityRow(await readFile(join(dir, name), "utf8"), await readFile(join(dir, `${id}-finish.log`), "utf8").catch(() => "")) });
    }
  } else if (arg("--runs")) {
    const repo = arg("--repo") || process.env.GITHUB_REPOSITORY || "sayedmuntasim3-cmd/ai.x.com";
    const ids = [...new Set([...arg("--runs").split(","), arg("--alone")].map((s) => s.trim()).filter(Boolean))];
    const logs = await Promise.all(ids.map((id) => fromGithub(id, repo)));
    ids.forEach((id, i) => rows.push({ run: id, row: capacityRow(logs[i].film, logs[i].finish) }));
  } else { console.error("Give --logs <folder> or --runs <id,id>."); process.exitCode = 2; return; }
  if (process.argv.includes("--json")) { console.log(JSON.stringify(rows.map((r) => ({ run: r.run, ...r.row, ...starved(r.row) })), null, 1)); return; }
  console.log(table(rows));
  const alone = rows.find((r) => r.run === arg("--alone"));
  if (process.argv.includes("--alone") && !alone) { console.error(`No log of the film made alone (${arg("--alone") || "no run id given"}): nothing was compared.`); process.exitCode = 2; }
  if (alone) {
    const v = sameAsAlone(alone, rows.filter((r) => r !== alone));
    for (const f of v.films) console.log(`- ${f.run} beside ${v.alone} (alone): pictures ${f.pictures ?? "?"}, average ${f.average ?? "?"}: ${f.same === null ? "no score, unknown" : f.same ? `within ${SAME}` : `more than ${SAME} apart`}`);
    console.log(v.proven ? "- Proven: every film made together scores the same as the one made alone." : "- Not proven.");
  }
  for (const r of rows) { const s = starved(r.row); console.log(`- ${r.run}: ${s.saver ? `saver mode: ${s.reasons.join("; ")}` : "full strength"}`); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
