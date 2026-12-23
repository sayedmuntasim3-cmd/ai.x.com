// Topic rehearsal: a script goes through the voice film's OWN planning stages (understand() and pictures() of
// voice-film.mjs: scenes, subject, shot plan, search words, cold open, chapters, title, graphics, safety) with no
// recording, no rendering, no outside brain and no network. The words get made-up times at a narrator's pace.
// Usage: node local/topic-rehearsal.mjs script.txt [more.txt] [--topic "Teton Dam"] [--out dir] [--json]
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { placeCandidates } from "../engine/src/gazetteer.mjs";
import { pictures, understand } from "./voice-film.mjs";

/** About 150 words a minute, with a breath after a sentence and a longer one between paragraphs. @param {string} text */
export function timedWords(text) {
  /** @type {{ text: string, start: number, end: number }[]} */
  const words = [];
  let t = 0.2;
  const r = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
  for (const para of String(text).split(/\n\s*\n/)) {
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const long = 0.16 + Math.min(w.length, 14) * 0.035;
      words.push({ text: w, start: r(t), end: r(t + long) });
      t += long + (/[.!?]["')\]]?$/.test(w) ? 0.45 : /[,;:]$/.test(w) ? 0.15 : 0.02);
    }
    t += 0.5;
  }
  return { words, seconds: r(t + 0.5) };
}

/** The files the planning stages leave in a run folder, read back. @param {string} dir */
async function readRun(dir) {
  const json = (/** @type {string} */ f) => readFile(join(dir, f), "utf8").then(JSON.parse, () => null);
  const text = (/** @type {string} */ f) => readFile(join(dir, f), "utf8").catch(() => "");
  return {
    understanding: await json("understanding.json"), beats: await json("beats.json"), shots: await json("shots.json"),
    crew: await json("research-crew.json"), agents: await json("agents-plan.json"), packaging: await json("packaging.json"),
    kit: await json("upload-kit.json"), chapters: await json("s3-chapters.json"), lock: await json("topic-lock.json"),
    subject: await json("subject.json"), loops: await json("open-loops.json"), claims: await json("claim-ledger.json"),
    pictures: await text("pictures.md"), edit: await json("edit-C1.json"),
  };
}

/**
 * Plan one script. @param {string} script @param {{ topic?: string, out?: string }} [o]
 * @returns {Promise<{ ok: boolean, log: string[], places: string[], run: Awaited<ReturnType<typeof readRun>>, error: string }>}
 */
export async function rehearse(script, o = {}) {
  const dir = o.out ?? await mkdtemp(join(tmpdir(), "rehearsal-"));
  await mkdir(dir, { recursive: true });
  const { words, seconds } = timedWords(script);
  const transcript = { engine: "rehearsal", language: "en", words };
  /** @type {string[]} */
  const log = [];
  const real = { log: console.log, fetch: globalThis.fetch };
  console.log = (...a) => { log.push(a.join(" ")); };
  // Nothing leaves this machine: a stage that reaches for the network gets an error, as on a day with none.
  globalThis.fetch = async (url) => { throw new Error(`rehearsal: no network (${String(url).slice(0, 80)})`); };
  let ok = false, error = "";
  try {
    const u = await understand({ out: dir, transcript, totalSeconds: seconds, kind: "narration" });
    if (!u.ok) error = u.problems.join("; ") || "understanding failed";
    else {
      const p = await pictures({ out: dir, understanding: u, media: false, brain: null, ...(o.topic ? { topic: o.topic } : {}) });
      ok = p?.ok !== false;
      for (const m of /** @type {any} */ (p)?.messages ?? []) log.push(String(m?.en ?? m));
      if (!ok) error = (/** @type {any} */ (p)?.problems ?? []).join("; ");
    }
  } catch (e) {
    error = String(/** @type {any} */ (e)?.stack ?? e);
  } finally {
    console.log = real.log;
    globalThis.fetch = real.fetch;
  }
  const run = await readRun(dir);
  if (!o.out) await rm(dir, { recursive: true, force: true });
  return { ok, log, places: placeCandidates(script, run.lock?.place ?? []), run, error };
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const args = process.argv.slice(2);
  const flag = (/** @type {string} */ n) => { const i = args.indexOf(n); return i < 0 ? undefined : args.splice(i, 2)[1]; };
  const topic = flag("--topic"), out = flag("--out");
  for (const file of args.filter((a) => !a.startsWith("--"))) {
    const dir = out ? join(out, basename(file, ".txt")) : undefined;
    const started = Date.now();
    const r = await rehearse(await readFile(file, "utf8"), { ...(topic ? { topic } : {}), ...(dir ? { out: dir } : {}) });
    if (dir) await writeFile(join(dir, "rehearsal.log"), r.log.join("\n") + "\n");
    console.log(`${basename(file)}: ${r.ok ? "planned" : "FAILED " + r.error.split("\n")[0]} in ${Math.round((Date.now() - started) / 1000)} s, ${r.run.shots?.shots?.length ?? 0} shots`);
  }
}
