/**
 * The files of the ordered-picture folders (engine/data/owner-library.json `orderedFolders`), matched to their scenes and checked.
 *
 *   ZUPONA_OWN_VISION_URL=http://127.0.0.1:8091/v1 ZUPONA_OUTSIDE=off node local/commissioned-index.mjs [--set <set id>] [--folder <set id>=<drive id>] [--dir <set id>=<local folder>]
 *
 * Writes engine/data/commissioned-files.json (set -> scene -> usable files, best first; the films read it) and a report for the owner.
 * A file takes a scene of ITS OWN set by look (OpenCLIP); unsure, broken, small, not 16:9, a clip not about 10 s or with black or frozen
 * stretches, a near-copy, readable writing or a picture our eyes call another scene: left out and listed. Needs ffmpeg, OpenCLIP, our eyes.
 */
import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { msg } from "../engine/src/messages.mjs";
import { ORDERED_RULE, assignToScenes, fileFault, scenesOfSet, setOf } from "../engine/src/ordered-pictures.mjs";
import { VIDEO, downloadFile, listFolder } from "../engine/src/owner-library.mjs";
import { matchQuestion } from "../render/asset-rank/own-eyes.mjs";
import { eyesPool } from "../render/eyes-pool.mjs";

const run = promisify(execFile);
const FILES = join("engine", "data", "commissioned-files.json");
const REPORT = join("docs", "missions", "pictures10", "commission", "REPORT.txt");
export const TEXT_QUESTION = "Is there large readable writing, a caption or a watermark in this picture? Answer with one word, Yes or No.";
const PICTURE = /\.(jpe?g|png|webp)$/i;

/** Size, length and the black and frozen seconds of a file; null when ffmpeg cannot read it. @param {string} file @param {boolean} video */
export async function measureFile(file, video) {
  try {
    const { stdout } = await run(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file], { timeout: 60_000 });
    const p = JSON.parse(stdout), s = p.streams?.[0];
    if (!s?.width) return null;
    const out = { width: s.width, height: s.height, seconds: video ? Number(p.format?.duration) : 0, black: 0, frozen: 0 };
    if (video) {
      const { stderr } = await run(process.env.FFMPEG_PATH || "ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-an", "-vf", `blackdetect=d=${ORDERED_RULE.blackSeconds}:pix_th=0.06,freezedetect=n=-60dB:d=${ORDERED_RULE.frozenSeconds}`, "-f", "null", "-"], { timeout: 180_000, maxBuffer: 1 << 24 });
      const longest = (/** @type {RegExp} */ re) => Math.max(0, ...[...stderr.matchAll(re)].map((m) => Number(m[1])));
      out.black = longest(/black_duration:\s*([\d.]+)/g);
      // A freeze that runs to the end has a start and no duration.
      const open = [...stderr.matchAll(/freeze_start:\s*([\d.]+)/g)].length > [...stderr.matchAll(/freeze_end:/g)].length;
      const last = Number([...stderr.matchAll(/freeze_start:\s*([\d.]+)/g)].at(-1)?.[1]);
      out.frozen = Math.max(longest(/freeze_duration:\s*([\d.]+)/g), open ? out.seconds - last : 0);
    }
    return out;
  } catch { return null; }
}

/** OpenCLIP: each picture's likeness to each text and its hash. @param {{ id: string, file: string }[]} items @param {string[]} texts @param {string} work */
async function clipLooks(items, texts, work) {
  const req = join(work, "request.json"), ans = join(work, "answer.json");
  await writeFile(req, JSON.stringify({ texts, images: items.map((i) => ({ id: i.id, url: pathToFileURL(resolve(i.file)).href })), cache: work, fetch_workers: 4, fetch_budget_seconds: 600, budget_seconds: 3000 }));
  await run(process.env.ZUPONA_PYTHON ?? "python3", [join("render", "asset-rank", "rank.py"), "score", req, ans], { maxBuffer: 1 << 26, timeout: 3_600_000 });
  return JSON.parse(await readFile(ans, "utf8"));
}

/** Bits that differ between two hex hashes. @param {string} a @param {string} b */
function apart(a, b) {
  if (!a || !b || a.length !== b.length) return 64;
  let n = 0;
  for (let i = 0; i < a.length; i += 1) for (let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); x; x &= x - 1) n += 1;
  return n;
}

/**
 * One set: its files measured, matched and looked at.
 * @param {string} set @param {{ id: string, name: string, file: string | null, video: boolean, url?: string }[]} files `file` null: nothing could be downloaded
 * @param {any} scenes @param {{ work: string, looks?: typeof clipLooks, look: ((q: string, url: string) => Promise<string>) | null, measure?: typeof measureFile, frame?: (file: string, at: number, out: string) => Promise<void> }} o
 */
export async function indexSet(set, files, scenes, o) {
  const clip = Boolean(setOf(set)?.clip), list = scenesOfSet(scenes, set).filter((s) => s.line);
  const frame = o.frame ?? (async (file, at, out) => { await run(process.env.FFMPEG_PATH || "ffmpeg", ["-v", "error", "-y", ...(at ? ["-ss", String(at)] : []), "-i", file, "-frames:v", "1", "-vf", "scale=448:-2", out], { timeout: 60_000 }); });
  await mkdir(o.work, { recursive: true });
  /** @type {{ name: string, why: string }[]} */ const left = [];
  /** @type {any[]} */ const good = [];
  for (const f of files) {
    const size = f.file ? (await stat(f.file).catch(() => null))?.size ?? 0 : 0;
    if (!size || !f.file) { left.push({ name: f.name, why: "empty" }); continue; }
    if (f.video !== clip) { left.push({ name: f.name, why: "kind" }); continue; }
    const m = await (o.measure ?? measureFile)(f.file, f.video);
    const fault = m ? fileFault({ ...m, video: f.video }) : "broken";
    if (!m || fault) { left.push({ name: f.name, why: fault }); continue; }
    // A clip is judged by three of its frames, a picture by itself.
    const frames = [];
    for (const at of f.video ? [1, 5, 9] : [0]) {
      const out = join(o.work, `${f.id}-${at}.jpg`);
      await frame(f.file, at, out);
      frames.push(out);
    }
    good.push({ ...f, ...m, frames });
  }
  if (!good.length || !list.length) return { scenes: {}, left, missing: list.map((s) => s.id), files: files.length, good: 0 };
  // The scene's leading year means nothing to the eyes.
  const seen = await (o.looks ?? clipLooks)(good.flatMap((g) => g.frames.map((/** @type {string} */ file, /** @type {number} */ i) => ({ id: `${g.id}#${i}`, file }))), list.map((s) => s.scene.replace(/^\d{4}s?(-\d{4})?\.\s*/, "").replace(/\|/g, ",")), o.work);
  for (const g of good) {
    const rows = g.frames.map((/** @type {string} */ _, /** @type {number} */ i) => seen.sim?.[`${g.id}#${i}`]).filter(Boolean);
    g.sims = rows.length ? rows[0].map((/** @type {number} */ _, /** @type {number} */ k) => rows.reduce((n, r) => n + r[k], 0) / rows.length) : [];
    g.phash = seen.images?.[`${g.id}#${Math.floor(g.frames.length / 2)}`]?.phash ?? "";
  }
  const { byFile, unsure } = assignToScenes(good, list, {});
  for (const u of unsure) left.push({ name: good.find((g) => g.id === u.id)?.name ?? u.id, why: u.why });
  /** @type {Record<string, any[]>} */ const out = {};
  /** @type {string[]} */ const kept = [];
  for (const g of good.filter((x) => byFile[x.id]).sort((a, b) => byFile[b.id].sim - byFile[a.id].sim)) {
    const { scene, sim } = byFile[g.id];
    if (kept.some((h) => apart(h, g.phash) <= ORDERED_RULE.nearBits)) { left.push({ name: g.name, why: "twin" }); continue; }
    if (o.look) {
      const url = `data:image/jpeg;base64,${(await readFile(g.frames[Math.floor(g.frames.length / 2)])).toString("base64")}`;
      if (/^\W*yes\b/i.test(await o.look(TEXT_QUESTION, url))) { left.push({ name: g.name, why: "writing" }); continue; }
      if (!/^\W*yes\b/i.test(await o.look(matchQuestion(list.find((s) => s.id === scene)?.scene ?? ""), url))) { left.push({ name: g.name, why: "scene" }); continue; }
    }
    kept.push(g.phash);
    (out[scene] ??= []).push({ id: g.id, sim, width: g.width, height: g.height, ...(clip ? { seconds: Math.round(g.seconds * 10) / 10 } : {}), ...(g.url ? { url: g.url } : {}) });
  }
  return { scenes: out, left, missing: list.map((s) => s.id).filter((id) => !out[id]), files: files.length, good: Object.values(out).reduce((n, x) => n + x.length, 0) };
}

/** The report the owner reads, in Bangla and English. @param {Record<string, Awaited<ReturnType<typeof indexSet>> | { private: true }>} sets */
export function reportText(sets) {
  const say = (/** @type {"bn" | "en"} */ lang) => Object.entries(sets).flatMap(([set, r]) => {
    if ("private" in r) return [msg("ordered.private", { set })[lang]];
    const why = (/** @type {string} */ w) => msg(`ordered.why.${w}`)[lang];
    return [msg("ordered.set", { set, good: r.good, files: r.files, have: Object.keys(r.scenes).length, scenes: Object.keys(r.scenes).length + r.missing.length })[lang],
      ...(r.missing.length ? [msg("ordered.missing", { list: r.missing.join(", ") })[lang]] : []),
      ...r.left.map((x) => `  - ${x.name}: ${why(x.why)}`), ""];
  }).join("\n");
  return `${say("bn")}\n---\n\n${say("en")}\n`;
}

async function main() {
  const { values: a } = parseArgs({ options: { set: { type: "string", multiple: true }, folder: { type: "string", multiple: true }, dir: { type: "string", multiple: true }, out: { type: "string", default: FILES }, report: { type: "string", default: REPORT }, work: { type: "string", default: ".commissioned" }, "no-eyes": { type: "boolean" } } });
  const pairs = (/** @type {string[] | undefined} */ list) => Object.fromEntries((list ?? []).map((x) => [x.slice(0, x.indexOf("=")), x.slice(x.indexOf("=") + 1)]));
  const lib = JSON.parse(await readFile(join("engine", "data", "owner-library.json"), "utf8"));
  const scenes = JSON.parse(await readFile(join("engine", "data", "commissioned-scenes.json"), "utf8"));
  const dirs = pairs(a.dir), folders = { ...(lib.orderedFolders ?? {}), ...pairs(a.folder) };
  const asked = a.set ?? [...new Set([...Object.keys(dirs), ...Object.keys(folders).filter((k) => k !== "note" && folders[k])])];
  const eyes = a["no-eyes"] ? null : eyesPool(process.env, { log: (/** @type {string} */ s) => console.log("- " + s) });
  const out = await readFile(a.out, "utf8").then(JSON.parse, () => ({ version: 1, sets: {} }));
  /** @type {Record<string, any>} */ const report = {};
  for (const set of asked) {
    if (!setOf(set) || !scenesOfSet(scenes, set).some((s) => s.line)) { console.log(`- ${set}: its scenes have no script line (shared) or are unknown; not indexed.`); continue; }
    const work = join(a.work, set);
    await mkdir(join(work, "files"), { recursive: true });
    /** @type {{ id: string, name: string, file: string | null, video: boolean, url?: string }[]} */ const files = [];
    if (dirs[set]) {
      for (const name of (await readdir(dirs[set])).filter((n) => PICTURE.test(n) || VIDEO.test(n)).sort()) {
        const file = resolve(dirs[set], name);
        files.push({ id: name.replace(/\.\w+$/, ""), name, file, video: VIDEO.test(name), url: pathToFileURL(file).href });
      }
    } else if (folders[set]) {
      const listing = await listFolder(folders[set], { max: 2000, log: (s) => console.log("- " + s) });
      if (listing.private) { report[set] = { private: true }; continue; }
      for (const f of listing.files) {
        const file = join(work, "files", `${f.id}.${/\.(\w+)$/.exec(f.name)?.[1] ?? "bin"}`);
        let have = (await stat(file).catch(() => null))?.size ?? 0;
        if (!have) { const buf = await downloadFile(f.id, { maxBytes: 100 * 1024 * 1024 }).catch(() => null); if (buf) { await writeFile(file, buf); have = buf.length; } }
        files.push({ id: f.id, name: f.name, file: have ? file : null, video: f.video === true });
      }
    } else continue;
    const r = await indexSet(set, files, scenes, { work, look: eyes ? eyes.look : null });
    report[set] = r;
    out.sets[set] = r.scenes;
    console.log(`- ${set}: ${r.good} of ${r.files} file(s) usable, ${Object.keys(r.scenes).length} scene(s) covered, ${r.missing.length} missing.`);
  }
  if (!Object.keys(report).length) { console.log("- No set folder is named yet; nothing written."); return; }
  await writeFile(a.out, JSON.stringify(out, null, 1) + "\n");
  await writeFile(a.report, reportText(report));
  console.log(`- ${a.out} and ${a.report} written.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
