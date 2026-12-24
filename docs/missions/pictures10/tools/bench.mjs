#!/usr/bin/env node
/**
 * Replay bench: a saved film's picture readings again, with the code of this checkout, without a render.
 *
 *   node docs/missions/pictures10/tools/bench.mjs <run id | dir> [...] [--pixels | --replan] [--cache <dir>]
 *
 * A run id's two small artifacts (voice-<id>, voice-<id>-film: under 100 MB) are fetched once with `gh`. --pixels also fetches the
 * film itself (500-900 MB) and measures it again: same pictures, logos, unfilled shots, cast, pictures out of place.
 * --replan makes the film's plan again with THIS checkout's passes (render-film --write-timeline, about 8 minutes for a
 * 30-minute film, no render): fetches prep-<voice> (about 1 GB; kept a day or two by GitHub) and reads the new plan.
 * Readings that need drawn pixels (T6, T14, T17) are then "n/m". The pictures step (search and choice) is not run again.
 * A dir is one already laid out as <dir>/out/film.timeline.json and <dir>/run/ (a film's own artifacts, or your own plan).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { blockText, pictureBlock } from "../../../../engine/src/picture-block.mjs";
import { filmFiles } from "../../../../local/picture-block.mjs";
import { critique } from "../../../../render/critic.mjs";
import { measureTaste } from "../../../../render/picture-taste.mjs";
import { measureAgents } from "../../../../render/film-agents.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, args: process.argv.slice(2), options: { pixels: { type: "boolean" }, replan: { type: "boolean" }, cache: { type: "string", default: join(process.env.TMPDIR ?? "/tmp", "picture-bench") }, repo: { type: "string", default: "sayedmuntasim3-cmd/ai.x.com" } } });
if (!positionals.length) { console.error("usage: bench.mjs <run id | dir> [...] [--pixels]"); process.exit(2); }

const gh = (args, o = {}) => execFileSync("gh", args, { maxBuffer: 2 ** 31 - 1, ...o });

/** Fetch and unpack one artifact into dir (once). */
function artifact(a, dir) {
  if (existsSync(join(dir, `.${a.id}`))) return;
  mkdirSync(dir, { recursive: true });
  const zip = join(dir, `${a.id}.zip`);
  execFileSync("bash", ["-c", `gh api "repos/$1/actions/artifacts/$2/zip" > "$3"`, "-", values.repo, String(a.id), zip]);
  execFileSync("unzip", ["-q", "-o", zip, "-d", dir]);
  rmSync(zip);
  writeFileSync(join(dir, `.${a.id}`), "");
}

function folderOf(runId) {
  const dir = join(values.cache, runId);
  const list = JSON.parse(gh(["api", `repos/${values.repo}/actions/runs/${runId}/artifacts?per_page=100`])).artifacts;
  const find = (re) => list.find((a) => re.test(a.name) && !a.expired);
  const json = find(/^voice-[0-9a-f-]{36}$/), out = find(/^voice-[0-9a-f-]{36}-film$/);
  if (!json || !out) throw new Error(`run ${runId}: its artifacts are gone or not made yet`);
  // voice-<id> holds run/…, voice-<id>-film holds out/…
  artifact(json, dir);
  artifact(out, dir);
  if (values.pixels) {
    const film = find(/^film-[0-9a-f-]{36}$/);
    if (!film) throw new Error(`run ${runId}: the film artifact is gone`);
    artifact(film, join(dir, "out"));
  }
  if (values.replan) {
    const prep = find(/^prep-[0-9a-f-]{36}$/);
    if (!prep) throw new Error(`run ${runId}: the prep artifact is gone (GitHub keeps it a short time)`);
    artifact(prep, join(dir, "prep"));
  }
  return dir;
}

/** The plan again, by this checkout's render-film, in a copy-free way: it only writes into <dir>/prep/plan. */
function replan(dir) {
  const prep = resolve(dir, "prep");
  if (!existsSync(join(prep, "run", "words.json"))) throw new Error(`${dir}: no prep/run/words.json`);
  const voice = ["run/master/dry.wav", "run/teaser-voice.wav", "in.wav"].find((f) => existsSync(join(prep, f)));
  if (!voice) throw new Error(`${dir}: no voice file in prep`);
  for (const d of ["plan", "music", "sfx"]) mkdirSync(join(prep, d), { recursive: true });
  const script = fileURLToPath(new URL("../../../../render/render-film.mjs", import.meta.url));
  const log = execFileSync("node", [script, "--run", "run", "--one-track", voice, "--words", "run/words.json", "--music", "music", "--sfx", "sfx", "--pictures", "run/own", "--width", "1920", "--height", "1080", "--fps", "30", "--write-timeline", "plan/timeline.json", "--work", ".render"], { cwd: prep, maxBuffer: 2 ** 28, encoding: "utf8" });
  writeFileSync(join(prep, "plan", "plan.log"), log);
  return join(prep, "plan", "timeline.json");
}

for (const what of positionals) {
  const t0 = Date.now();
  const dir = existsSync(what) ? what : folderOf(what);
  const film = join(dir, "out", "film");
  const files = filmFiles(film, join(dir, "run"));
  if (values.replan) {
    // A new plan is not the finished film: nothing measured on the old pixels may be read into it.
    files.timeline = JSON.parse(readFileSync(replan(dir), "utf8"));
    files.report = files.judge = files.scorecard = null;
  }
  if (!files.timeline) throw new Error(`${dir}: no out/film.timeline.json`);
  const report = files.report ?? {};
  let taste = report.taste ?? null, agents = report.agents ?? null;
  if (values.pixels) {
    const mp4 = `${film}.mp4`;
    if (!existsSync(mp4)) throw new Error(`${dir}: no out/film.mp4 (found: ${readdirSync(join(dir, "out")).join(", ")})`);
    taste = await measureTaste(mp4, files.timeline, {});
    agents = { ...(report.agents ?? {}), results: (await measureAgents(mp4, files.timeline, {}))?.results ?? [] };
  }
  // The critic's readings again, by today's critic.
  const critic = values.replan ? undefined : critique(files.timeline, report, { voiceFilm: true, relevance: files.timeline.video.map((v) => (Number.isFinite(v.relevance) ? v.relevance : NaN)), ...(taste ? { taste } : {}), ...(agents ? { agents } : {}) });
  const block = pictureBlock({ ...files, taste, report: critic ? { ...report, critic } : null });
  console.log(`\n${what} (${Math.round((Date.now() - t0) / 1000)} s${values.pixels ? ", pixels measured again" : values.replan ? ", a new plan by this checkout" : ""})`);
  console.log(blockText(block));
  writeFileSync(join(dir, "pictures.json"), JSON.stringify(block, null, 1));
}
