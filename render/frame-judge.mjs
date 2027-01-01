#!/usr/bin/env node
/**
 * W14: the judge that watches every frame (engine/src/frame-judge.mjs), as a runner.
 *
 *   node render/frame-judge.mjs --film out/film.mp4 [--timeline out/film.timeline.json] [--run run] [--out out/film.frame-judge]
 *        [--site https://... --id <voice id> --ticket <runner ticket>]
 *
 * It takes one frame every 2 s with ffmpeg (a 32x18 grey thumbnail each: free, no model, no network), measures how much
 * each changes and whether it is black, reads the finished timeline and narration, scores the ten dimensions, writes
 * `<out>.json` + `<out>.md`, and (with a site, id and runner ticket) sends the record to the studio. The record carries
 * picture swaps from the film's own edit pack for the picture orders; the Worker runs them as a re-make, at most twice.
 * It never stops a film: every failure is a warning and a written reason.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { FRAME_STEP_SECONDS, frameJudgeRecord, judgeFrames } from "../engine/src/frame-judge.mjs";
import { combineJudges, measuredFacts, measuredJudge, measuredShotLists } from "../engine/src/measured-judge.mjs";
import { swapsFromOrders } from "../engine/src/judge-revise.mjs";
import { packFromRun } from "./edit-pack.mjs";
import { eyeFrames, judgedFrames } from "./frame-eyes.mjs";
import { belongs, judgeUrls, storyName } from "./frame-judge-two.mjs";
import { EXECUTABLE_ACTIONS, executeOrders } from "./judge-execute.mjs";
import { eyesPool } from "./eyes-pool.mjs";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
const run = promisify(execFile);

const W = 32, H = 18;

/** One grey 32x18 thumbnail per sampled second; `diff` is the mean change since the frame before (0-1). @param {string} film @param {number} [step] */
export function sampleFrames(film, step = FRAME_STEP_SECONDS) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", film, "-vf", `fps=1/${step},scale=${W}:${H},format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 28 });
  if (r.error || r.status !== 0) throw new Error(`ffmpeg could not sample ${film}: ${r.error?.message ?? String(r.stderr).slice(0, 160)}`);
  const buf = r.stdout, n = Math.floor(buf.length / (W * H));
  /** @type {{ t: number, diff: number, black: boolean }[]} */
  const frames = [];
  for (let i = 0; i < n; i += 1) {
    const cur = buf.subarray(i * W * H, (i + 1) * W * H);
    let sum = 0, d = 0;
    for (let k = 0; k < W * H; k += 1) { sum += cur[k]; if (i > 0) d += Math.abs(cur[k] - buf[(i - 1) * W * H + k]); }
    frames.push({ t: Math.round((i * step + step / 2) * 10) / 10, diff: i === 0 ? 1 : d / (W * H * 255), black: sum / (W * H) < 8 });
  }
  return frames;
}

/** @param {string} f */
const readJson = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };

/** The markdown a person reads beside the film. @param {ReturnType<typeof judgeFrames>} r */
export function frameJudgeMarkdown(r) {
  const L = [`# Frame judge: ${r.score === null ? "not measurable" : `${r.score}/10`} (${r.ready ? "Ready" : "not Ready: 8 is the floor, and no dimension under 5"})${/** @type {any} */ (r).basis ? ` — ${/** @type {any} */ (r).basis}` : ""}`, "", `${r.framesSampled} frames, ${r.measured} of 10 dimensions measured.`, ""];
  for (const d of r.dimensions) L.push(`- ${d.id}: ${d.score === null ? "unmeasured" : `${d.score}/10`} — ${d.measure}${d.target ? ` (needs ${d.target}; ${d.source})` : ""}`);
  if (r.fixOrders.length) { L.push("", "## Fix orders"); for (const f of r.fixOrders) L.push(`- [${f.auto ? "auto" : "by a person"}] ${f.dimension} ${f.action} ${f.from}-${f.to} s: ${f.change.en}`); }
  return L.join("\n") + "\n";
}

/**
 * @param {{ film: string, timeline?: string, run?: string, noEyes?: boolean, out?: string, site?: string, id?: string, ticket?: string, log?: (l: string) => void }} o
 */
export async function runFrameJudge(o) {
  const log = o.log ?? ((l) => console.log(l));
  const base = o.out ?? o.film.replace(/\.mp4$/i, ".frame-judge");
  mkdirSync(dirname(base), { recursive: true });
  const timeline = readJson(o.timeline ?? o.film.replace(/\.mp4$/i, ".timeline.json"));
  if (!timeline) throw new Error("the film's timeline file is missing, so there is nothing to read the shots from");
  const dir = dirname(o.film);
  const stem = basename(o.film).replace(/\.mp4$/i, "");
  let frames = sampleFrames(o.film);
  // The eyes (free vision pool, cached): some frames are read against the words said over them. Never stops the judge.
  if (String(process.env.ZUPONA_VISION ?? "on").toLowerCase() !== "off" && !o.noEyes) {
    try {
      const tmp = join(dir, ".frame-eyes.jpg"), two = judgeUrls();
      const shot = async (/** @type {number} */ at, width = 448) => { await run("ffmpeg", ["-v", "error", "-y", "-ss", at.toFixed(2), "-i", o.film, "-frames:v", "1", "-vf", `scale=${width}:-1`, "-q:v", "4", tmp]); return `data:image/jpeg;base64,${readFileSync(tmp).toString("base64")}`; };
      const about = storyName(process.env.TOPIC || readJson(join(o.run ?? "run", "run.json"))?.about?.topic || "", readJson(join(o.run ?? "run", "topic-seed.json")), timeline.captions);
      const both = two ? await judgedFrames({ frames, timeline, frame: (at) => shot(at, 640), log, judge: (s, img) => belongs({ ...s, about }, img, two) }) : null;
      const pool = both?.asked >= 5 ? null : eyesPool(process.env, { log: (l) => log("- " + l) });
      if (both?.asked >= 5) writeFileSync(`${base}.pictures.json`, JSON.stringify(both.frames.filter((f) => typeof f.match === "number"), null, 1));
      const seen = !pool ? both : await eyeFrames({
        frames, timeline, key: `${statSync(o.film).size}`, cacheFile: `${base}.eyes.json`, max: 40, log,
        frame: (at) => shot(at),
        look: async (q, img) => { const x = await pool.look(q, img); return typeof x === "string" ? x : String(/** @type {any} */ (x)?.text ?? /** @type {any} */ (x)?.answer ?? JSON.stringify(x)); },
      });
      frames = seen.frames;
      log(`- Eyes: ${seen.asked} frame(s) read now, ${seen.cached} from the cache, ${seen.unread} unreadable.`);
    } catch (e) { log(`! The eyes did not run: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}`); }
  }
  const sound = readJson(join(dir, `${stem}.sound-score.json`)) ?? readJson(join(dir, "sound-score.json"));
  const thumbs = readJson(join(dir, "thumbnails.json"));
  const kit = readJson(join(dir, "upload-kit.json"));
  const list = Array.isArray(thumbs) ? thumbs : Array.isArray(thumbs?.thumbnails) ? thumbs.thumbnails : null;
  // Where each picture came from, not its file name: two crops of one photograph were counted as two pictures (run 51495794150).
  const packaging = {
    title: typeof kit?.title === "string" ? kit.title : typeof kit?.titles?.[0] === "string" ? kit.titles[0] : typeof kit?.titles?.[0]?.title === "string" ? kit.titles[0].title : undefined,
    thumbnails: list ? { count: list.length, distinctPictures: new Set(list.map((/** @type {any} */ t) => t?.frameFrom || t?.picture || t?.frame || t?.file)).size, styleOk: thumbs?.ok !== false && list.every((/** @type {any} */ t) => t?.ok !== false) } : null,
  };
  const plan = judgeFrames({ timeline, frames, sound, packaging });
  // W19: the measured floor. What the renderer really drew (text cards, picture seconds, repeats, freezes, the gates) holds the
  // score down, and with no vision answer the record says "measured, not watched" instead of trusting the plan.
  const found = { clips: readJson(join(dir, `${stem}.clips-report.json`)), report: readJson(join(dir, `${stem}.report.json`)), proof: readJson(join(dir, `${stem}.proof.json`)), gate: readJson(join(dir, `${stem}.master-gate.json`)), sound: readJson(join(dir, `${stem}.sound-score.json`)) ?? sound, timeline };
  const eyesRead = frames.filter((f) => typeof f.match === "number").length;
  const judged = combineJudges(plan, measuredJudge(measuredFacts(found), measuredShotLists(found)), eyesRead);
  // Picture orders become swaps from the film's own edit pack (built from the run folder; uploaded so the Worker can run them).
  /** @type {any[]} */
  let swaps = [];
  let pack = null;
  if (!judged.ready && o.run && existsSync(o.run)) {
    try { pack = packFromRun(o.run, { filmId: o.id, parts: Number(process.env.PARTS) || 8 }); } catch (e) { log(`! no edit pack, so no picture order can run: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}`); }
    if (pack) {
      const s = swapsFromOrders(judged.fixOrders, pack);
      swaps = s.swaps;
      if (s.skipped.length) log(`- ${s.skipped.length} picture order(s) have no usable alternative and stay listed for a person.`);
    }
  }
  // The orders that are not a picture swap are executed by the modules that own them (render/judge-execute.mjs), and the
  // revised timeline is judged again on paper: a PLANNED score, labelled as such (the pictures change when it is rendered).
  /** @type {any} */
  let executed = null;
  if (!judged.ready && judged.score !== null) {
    try {
      const words = readJson(join(o.run ?? "run", "words.json"))?.words ?? [];
      const ex = executeOrders({ orders: judged.fixOrders.filter((x) => !x.auto), timeline, words, edit: readJson(join(o.run ?? "run", "edit.json")) ?? undefined, titleCandidates: Array.isArray(kit?.titles) ? kit.titles.map((/** @type {any} */ t) => (typeof t === "string" ? t : t?.title)).filter(Boolean) : undefined });
      const planned = judgeFrames({ timeline: ex.timeline, frames: undefined, sound, packaging });
      writeFileSync(`${base}.revised-timeline.json`, JSON.stringify(ex.timeline));
      if (ex.edit) writeFileSync(`${base}.revised-edit.json`, JSON.stringify(ex.edit, null, 1));
      executed = { changes: ex.changes, unrun: ex.unrun, delegated: ex.delegated, title: ex.title, plannedScore: planned.score, plannedFrom: judged.score, note: "planned: re-scored on the revised timeline, not on a rendered film" };
      log(`- Fix orders executed: ${ex.changes.map((c) => c.action).join(", ") || "none"}; planned score ${judged.score} -> ${planned.score}; ${ex.unrun.length} not runnable, ${ex.delegated.length} delegated.`);
      if (ex.delegated.some((d) => d.action === "remake-thumbnails") && existsSync(o.film)) {
        try { await run("node", [join(dirname(fileURLToPath(import.meta.url)), "thumb-guarantee.mjs"), "--film", o.film, "--timeline", o.timeline ?? o.film.replace(/\.mp4$/i, ".timeline.json"), "--run", o.run ?? "run", "--out", dir], { timeout: 600000 }); executed.thumbnailsRemade = true; log("- Thumbnails made again through the permanent style."); }
        catch (e) { log(`! Thumbnails could not be made again: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}`); }
      }
    } catch (e) { log(`! The fix orders could not be executed: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 160)}`); }
  }
  const record = frameJudgeRecord(judged, { swaps, executed, orders: judged.fixOrders.filter((x) => !x.auto && EXECUTABLE_ACTIONS.includes(/** @type {any} */ (x.action))) });
  writeFileSync(`${base}.json`, JSON.stringify({ ...record, orders: judged.fixOrders }, null, 1));
  writeFileSync(`${base}.md`, frameJudgeMarkdown(judged));
  log(`- Frame judge: ${judged.score === null ? "not measurable" : `${judged.score}/10`} (${judged.ready ? "Ready" : "not Ready"}); weakest: ${judged.weaknesses.map((w) => `${w.dimension} ${w.score}`).join(", ") || "none"}; ${swaps.length} picture swap(s) ready.`);
  if (o.site && o.id && o.ticket) {
    const ep = (/** @type {string} */ p) => `${o.site}/api/voice/${o.id}${p}?ticket=${encodeURIComponent(String(o.ticket))}`;
    if (swaps.length && pack) {
      // The Worker keeps the pack it swaps from: it has to be the one these swaps were chosen from.
      const up = await fetch(ep("/edit"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pack) });
      if (!up.ok) { log(`! the edit pack was not saved (${up.status}); the swaps stay listed, not run.`); swaps = []; record.swaps = []; }
    }
    const res = await fetch(ep("/frame-judge"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(record) });
    log(res.ok ? `- Frame judge saved with the film${swaps.length ? "; its picture swaps are being re-made" : ""}.` : `! The studio refused the frame judge record (${res.status}): ${(await res.text()).slice(0, 160)}`);
  }
  return { judged, record, swaps };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { film: { type: "string" }, timeline: { type: "string" }, run: { type: "string" }, out: { type: "string" }, site: { type: "string" }, id: { type: "string" }, ticket: { type: "string" } } });
  if (!values.film) { console.error("Usage: node render/frame-judge.mjs --film out/film.mp4 [--timeline ...] [--run run] [--site ... --id ... --ticket ...]"); process.exit(2); }
  runFrameJudge({ ...values, film: values.film }).catch((e) => { console.log(`::warning::The frame judge did not run: ${String(e?.message ?? e).slice(0, 200)}. The film is delivered and unaffected.`); });
}
