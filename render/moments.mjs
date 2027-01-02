#!/usr/bin/env node
/**
 * Find the film's MOMENTS while it is made (22 Dec 2026): the event's own pictures and films, looked at once, the
 * seconds where the thing fails kept at full size in run/moments/ and written to run/moments.json. The cold open
 * (engine/src/cold-open.mjs) opens the film on the surest moving one; the thumbnails (render/voice-thumbnails.mjs) are
 * drawn from the best ones. Runs in the film job beside the picture step, where OpenCLIP is already installed.
 *
 *   node render/moments.mjs --run run [--topic "Teton Dam"]
 *
 * It searches nothing new for a film whose pictures were already searched: it re-reads the run's own answers
 * (candidates-*.json, topic-bank.json, media-*.json), adds Commons' pictures of the topic, and keeps only what the
 * picture's OWN record names (engine/src/moments.mjs onRecord). Free, no key, never fails the film.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { breakPrompts, elsewhere, isDisaster, MOMENT, momentPrompts, momentSources, subjectNoun } from "../engine/src/moments.mjs";
import { KEEP_GREY, runColourise } from "./colorize/colourise.mjs";
import { findThumbPictures } from "./thumb-pictures.mjs";
import { filmTopic, topicSeed } from "./voice-thumbnails.mjs";

const exec = promisify(execFile);
const LOOK = fileURLToPath(new URL("./moments/look.py", import.meta.url));
const POINT = fileURLToPath(new URL("./moments/point.py", import.meta.url));
const CUTOUT = fileURLToPath(new URL("./moments/cutout.py", import.meta.url));
/** IS-Net (Apache-2.0), kept with the other free models in ~/.cache/zupona between runs. */
const CUTOUT_URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx";
const CUTOUT_SHA256 = "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a";
const UA = "ZuponaStudio/1.0 (documentary media search)";
/** One frame every 2 s of an event film; a film is downloaded once, at most this big. */
export const LIMITS = Object.freeze({ everySeconds: 2, filmBytes: 700e6, filmSeconds: 5400, stillBytes: 60e6, parallel: 6 });

/** @param {string} p */
const readJson = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };

/** Every media record inside a run's JSON, whatever its shape. @param {any} o @param {any[]} [out] */
export function mediaRecords(o, out = []) {
  if (Array.isArray(o)) for (const x of o) mediaRecords(x, out);
  else if (o && typeof o === "object") {
    if ((typeof o.mediaUrl === "string" || typeof o.url === "string") && (o.sourcePageUrl || o.title)) out.push(o);
    for (const x of Object.values(o)) if (x && typeof x === "object") mediaRecords(x, out);
  }
  return out;
}

/** @param {string} url @param {string} file @param {number} max bytes @param {number} seconds */
async function download(url, file, max, seconds) {
  for (let k = 0; k < 3; k += 1) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(seconds * 1000) });
      if (res.ok && res.body && Number(res.headers.get("content-length") ?? 0) <= max) { await pipeline(Readable.fromWeb(/** @type {any} */ (res.body)), createWriteStream(file)); return statSync(file).size > 2000; }
      await res.body?.cancel();
      if (res.status !== 429 && res.status < 500) return false;
    } catch { /* asked again below */ }
    await new Promise((r) => setTimeout(r, 4000 * (k + 1)));
  }
  return false;
}

/** The outline model, downloaded once and checked. Null when it cannot be had (thumbnails then light by heat). */
async function cutoutModel() {
  const dir = join(homedir(), ".cache", "zupona", "cutout"), file = process.env.ZUPONA_CUTOUT_MODEL ?? join(dir, "isnet-general-use.onnx");
  if (existsSync(file)) return file;
  mkdirSync(dir, { recursive: true });
  if (!(await download(CUTOUT_URL, `${file}.part`, 250e6, 240))) return null;
  if (createHash("sha256").update(readFileSync(`${file}.part`)).digest("hex") !== CUTOUT_SHA256) { rmSync(`${file}.part`, { force: true }); return null; }
  renameSync(`${file}.part`, file);
  return file;
}

/** Draw every moment's outline beside it (m00.png) and note how clear it is. Never throws. @param {string} run @param {any[]} moments @param {{ python?: string, log?: (l: string) => void }} o */
export async function cutOut(run, moments, o = {}) {
  try {
    const model = await cutoutModel();
    if (!model || !moments.length) return;
    const pairs = moments.flatMap((m) => [join(run, m.file), join(run, m.file.replace(/\.jpg$/, ".png"))]);
    const { stdout } = await exec(o.python ?? "python3", [CUTOUT, model, ...pairs], { timeout: 300e3 });
    for (const [i, r] of JSON.parse(stdout.trim().split("\n").pop() ?? "[]").entries()) moments[i].cutout = { file: moments[i].file.replace(/\.jpg$/, ".png"), share: r.share, sure: r.sure };
  } catch (e) { o.log?.(`moments: no outlines (${String(/** @type {any} */ (e)?.stderr || /** @type {any} */ (e)?.message).trim().split("\n").pop()?.slice(0, 160)})`); }
}

/**
 * For the thumbnails (31 Dec 2026, lane T), on the pictures they may take: WHERE the thing broke (`point`, with how sure the eyes are;
 * render/moments/point.py), and a black-and-white one in colour (`colour`, the film's own colouriser). Each is only added when it worked; never throws.
 * @param {string} run @param {any[]} moments @param {string} noun @param {{ python?: string, log?: (l: string) => void, count?: number }} o
 */
export async function forThumbnails(run, moments, noun, o = {}) {
  const best = moments.filter((m) => Number(m.clear ?? 1) >= 0.5 && !(Number(m.people) >= 0.2)).slice(0, o.count ?? 8);
  if (!best.length) return;
  try {
    const file = join(run, "moments", "point.json");
    writeFileSync(file, JSON.stringify({ items: best.map((m) => ({ file: join(run, m.file), ...breakPrompts(noun) })) }));
    const { stdout } = await exec(o.python ?? "python3", [POINT, file], { timeout: 300e3 });
    for (const [i, p] of JSON.parse(stdout.trim().split("\n").pop() ?? "[]").entries()) if (Number.isFinite(p.x)) best[i].point = { x: p.x, y: p.y, r: p.r, sure: p.sure };
  } catch (e) { o.log?.(`moments: no place of the break (${String(/** @type {any} */ (e)?.stderr || /** @type {any} */ (e)?.message).trim().split("\n").pop()?.slice(0, 160)})`); }
  if (process.env.ZUPONA_COLOURISE === "off") return;
  const grey = best.filter((m) => (Number(m.hues) < 6 || Number(m.colour) < 9) && m.kind !== "video" && !KEEP_GREY.test(String(m.title ?? ""))).slice(0, 6);
  if (!grey.length) return;
  try {
    const jobs = grey.map((m) => ({ src: join(run, m.file), dst: join(run, m.file.replace(/\.jpg$/, ".colour.jpg")) }));
    const r = await runColourise(jobs, { work: join(run, "moments"), python: o.python, budget: 180, log: o.log ?? (() => {}) });
    for (const [i, x] of (r.results ?? []).entries()) if (x.coloured) grey[i].colourised = grey[i].file.replace(/\.jpg$/, ".colour.jpg");
  } catch (e) { o.log?.(`moments: the old prints stay black and white (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 160)})`); }
}

/**
 * @param {{ run: string, topic?: string, python?: string, ffmpeg?: string, log?: (l: string) => void, look?: (request: any) => Promise<any>, commons?: boolean }} o
 * @returns {Promise<any>} what run/moments.json holds
 */
export async function findMoments(o) {
  const log = o.log ?? (() => {});
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const dir = join(o.run, "moments");
  const work = join(o.run, ".moments-work");
  mkdirSync(dir, { recursive: true });
  mkdirSync(work, { recursive: true });
  const topic = filmTopic({ topic: o.topic, run: o.run });
  const said = (readJson(join(o.run, "understanding.json"))?.scenes ?? []).map((/** @type {any} */ s) => s.narration ?? "").join(" ");
  const seed = topicSeed(topic);
  const noun = subjectNoun(topic, said), disaster = isDisaster(topic, said);
  /** @param {string} note @param {any} [more] */
  const done = (note, more = {}) => { const r = { at: new Date().toISOString(), topic, noun, disaster, note, seen: 0, moments: [], ...more }; writeFileSync(join(o.run, "moments.json"), JSON.stringify(r, null, 1)); log(`moments: ${note}`); return r; };
  try {
    if (!topic) return done("the film names no topic");
    const found = readdirSync(o.run).filter((f) => /^(candidates-.*|media-.*|topic-bank)\.json$/.test(f)).flatMap((f) => mediaRecords(readJson(join(o.run, f))));
    const { stills, films } = momentSources(found, { topic, seed });
    if (o.commons !== false) {
      // Commons by the event's own name and category (thumb-pictures.mjs), so a film with few searched pictures still has its event's.
      const c = await findThumbPictures({ topic, out: join(work, "commons"), limit: 16, nameFirst: true, log, ...(disaster ? { failed: noun } : {}) }).catch(() => ({ pictures: [] }));
      const more = momentSources(c.pictures.map((p) => ({ ...p, sourcePageUrl: p.page, kind: "image" })), { topic, seed }).stills;
      const have = new Set(stills.map((s) => s.page));
      for (const s of more) if (!have.has(s.page)) stills.push({ ...s, file: c.pictures.find((p) => p.url === s.url)?.file });
    }
    for (let k = stills.length - 1; k >= 0; k -= 1) if (elsewhere(stills[k].title ?? "", topic, said)) stills.splice(k, 1);
    log(`moments: "${topic}" (${disaster ? `a ${noun} that failed` : `a great ${noun}`}): ${stills.length} picture(s) and ${films.length} film(s) whose own record names it`);
    /** @type {Map<string, any>} file -> its source */
    const from = new Map();
    const queue = stills.map((s, i) => ({ s, i }));
    await Promise.all(Array.from({ length: LIMITS.parallel }, async () => {
      for (let q = queue.shift(); q; q = queue.shift()) {
        const file = q.s.file ?? join(work, `still-${q.i}.${(/\.(jpe?g|png|webp|gif|tiff?)(?:$|\?)/i.exec(q.s.url)?.[1] ?? "jpg").toLowerCase()}`);
        if (existsSync(file) || await download(q.s.url, file, LIMITS.stillBytes, 60)) from.set(file, q.s);
      }
    }));
    for (const [i, f] of films.entries()) {
      const movie = join(work, `film-${i}.mp4`), frames = join(work, `frames-${i}`);
      if (f.seconds > LIMITS.filmSeconds || !(await download(f.url, movie, LIMITS.filmBytes, 420))) { log(`moments: "${f.title}" could not be read`); continue; }
      mkdirSync(frames, { recursive: true });
      await exec(ffmpeg, ["-v", "error", "-y", "-i", movie, "-vf", `fps=1/${LIMITS.everySeconds},scale=512:-2`, "-q:v", "4", join(frames, "%05d.jpg")], { timeout: 420e3 }).catch(() => log(`moments: "${f.title}" stopped early`));
      // fps=1/n gives frame k the middle of its own n seconds: (k - 0.5) * n.
      for (const name of readdirSync(frames)) from.set(join(frames, name), { ...f, movie, at: Math.max(0, (Number.parseInt(name, 10) - 0.5) * LIMITS.everySeconds) });
    }
    if (!from.size) return done("no picture or film of the event could be read");
    const request = { ...momentPrompts(noun, disaster), files: [...from.keys()], keep: MOMENT.keep };
    const answer = await (o.look ?? (async (/** @type {any} */ r) => {
      const file = join(work, "look.json");
      writeFileSync(file, JSON.stringify(r));
      const { stdout } = await exec(o.python ?? "python3", [LOOK, file], { timeout: 900e3, maxBuffer: 64e6 });
      return JSON.parse(stdout.trim().split("\n").pop() ?? "{}");
    }))(request);
    /** @type {any[]} */
    const moments = [];
    for (const [k, t] of (answer.top ?? []).filter((/** @type {any} */ t) => t.score >= MOMENT.usable).entries()) {
      const s = from.get(t.file);
      if (!s) continue;
      const file = join(dir, `m${String(k).padStart(2, "0")}.jpg`);
      try {
        // A film's moment comes out again at the film's own size; "thumbnail" keeps the clearest of that second's frames.
        if (s.kind === "video") await exec(ffmpeg, ["-v", "error", "-y", "-ss", Math.max(0, s.at - 0.4).toFixed(2), "-i", s.movie, "-t", "0.9", "-vf", "yadif=deint=interlaced,thumbnail=24", "-frames:v", "1", "-q:v", "1", file]);
        else await exec(ffmpeg, ["-v", "error", "-y", "-i", t.file, "-vf", "scale='min(3200,iw)':-2", "-frames:v", "1", "-q:v", "1", file]);
      } catch { copyFileSync(t.file, file); }
      if (!existsSync(file)) continue;
      const { movie: _movie, file: _file, ...source } = s;
      moments.push({ id: `m${k}`, ...source, file: `moments/m${String(k).padStart(2, "0")}.jpg`, ...Object.fromEntries(["score", "match", "rank", "focus", "heat", "people", "drawn", "clear", "whole", "luma", "contrast", "colour", "hues", "sharp"].map((x) => [x, t[x]])) });
    }
    if (!o.look) { await cutOut(o.run, moments, { python: o.python, log }); await forThumbnails(o.run, moments, noun, { python: o.python, log }); }
    return done(`${moments.length} moment(s) kept of ${answer.seen ?? from.size} pictures looked at; ${moments.filter((m) => m.kind === "video").length} in moving footage`, { seen: answer.seen ?? from.size, moments });
  } catch (error) {
    return done(`not found (${String(/** @type {any} */ (error)?.stderr ?? /** @type {any} */ (error)?.message ?? error).trim().split("\n").pop()?.slice(0, 200)})`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { run: { type: "string" }, topic: { type: "string" }, python: { type: "string" } } });
  if (!values.run) { console.error("Usage: node render/moments.mjs --run run [--topic T]"); process.exit(2); }
  const r = await findMoments({ run: values.run, topic: values.topic, python: values.python, log: (l) => console.log(l) });
  for (const m of r.moments.slice(0, 8)) console.log(`  ${m.id} ${m.score} ${m.kind}${m.at !== undefined ? ` at ${m.at} s` : ""} ${m.title.slice(0, 70)}`);
}
