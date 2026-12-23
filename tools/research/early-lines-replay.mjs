/**
 * Replay the writing of a recorded film's picture searches with and without the early start (local/early-lines.mjs): are the
 * searches the same, and how long does the film still wait for them?
 *
 *   node tools/research/early-lines-replay.mjs --run <run folder of a voice-film artifact> [--idle 524] [--seconds 7.5] [--speed 60]
 *
 * --idle: seconds the brain is free while the first picture pass runs; --seconds: one question with four asked at once (both measured in
 * run 51214479875). A stand-in answers each question by its own text, so only a changed question can change a search. No network, no model.
 */
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyCrewGraphics } from "../../engine/src/research-crew.mjs";
import { planShots } from "../../engine/src/shot-plan.mjs";
import { earlyLines } from "../../local/early-lines.mjs";
import { ownBrain } from "../../local/own-brain.mjs";
import { planMediaShots, writeQueries } from "../../render/asset-rank/rerank.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d = "") => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const run = arg("--run"), idle = Number(arg("--idle", "524")), seconds = Number(arg("--seconds", "7.5")), speed = Number(arg("--speed", "60"));
if (!run) { console.error("Give --run <folder>."); process.exit(2); }
const json = async (/** @type {string} */ f) => JSON.parse(await readFile(join(run, f), "utf8"));
const wait = (/** @type {number} */ s) => new Promise((r) => setTimeout(r, (s * 1000) / speed));
const [u, beats, shots, words, craft, crew, subject] = await Promise.all(["understanding.json", "beats.json", "shots.json", "words.json", "craft-targets.json", "research-crew.json", "subject.json"].map((f) => json(f).catch(() => ({}))));
const markdown = await readFile(join(run, "pictures.md"), "utf8");
const real = () => planMediaShots(shots, words.words, null);

const stem = (/** @type {string} */ q) => createHash("sha1").update(q).digest("hex").replace(/[^a-f]/g, "");
const brain = () => ownBrain({ url: "http://replay/v1", minutes: 1e6, fetch: /** @type {any} */ (async (/** @type {any} */ _u, /** @type {any} */ init) => {
  const q = JSON.parse(init.body).messages[1].content;
  await wait(seconds);
  return new Response(JSON.stringify({ choices: [{ message: { content: `dam ${stem(q)}; river ${stem(q)}; ${q.split(" ").slice(0, 3).join(" ")}` } }] }));
}) });
const write = async (/** @type {any} */ own) => {
  const t = Date.now(), before = own.stats.asked;
  const w = await writeQueries({ brain: own, shots: real(), world: beats.world ?? {}, topic: undefined });
  return { minutes: ((Date.now() - t) * speed) / 60_000, asked: own.stats.asked - before, queries: JSON.stringify([...w.queries]) };
};

const dir = await mkdtemp(join(tmpdir(), "early-lines-"));
try {
  const before = await write(brain());
  const first = brain();
  const early = earlyLines({ own: first, words: words.words, world: beats.world, plan: () => {
    const p = planShots({ markdown, scenes: u.scenes, beats: beats.beats, world: beats.world, genre: beats.genre, topic: subject.subject ?? "", structure: u.structure, rhythm: craft.rhythm });
    return /** @type {any} */ (crew.seeables ? applyCrewGraphics(p, crew.seeables).shots : p.shots);
  }, log: (l) => console.log(l) });
  await wait(idle);
  await early.stop();
  await first.save(join(dir, "answers.json"));
  const next = brain(); // the next step is another process: it reads the file
  await next.load(join(dir, "answers.json"));
  const after = await write(next);
  console.log(`before: ${before.asked} questions, the film waits ${before.minutes.toFixed(1)} min`);
  console.log(`early: ${after.asked} questions left, the film waits ${after.minutes.toFixed(1)} min`);
  console.log(`searches of ${shots.shots.length} planned shots: ${before.queries === after.queries ? "identical" : "DIFFERENT"}`);
} finally { await rm(dir, { recursive: true, force: true }); }
