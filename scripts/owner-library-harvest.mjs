/**
 * The owner's Drive library as bank candidates (engine/src/owner-library.mjs). Called by build-bank.mjs for every topic.
 * No key: public folders only. A folder that is not shared logs ONE line and the build goes on without it.
 * Each picture is downloaded (size cap, decode check), cached between runs, and tagged by the free local eyes
 * (OpenCLIP, render/asset-rank/rank.py) against the niche vocabulary plus the topic's own `things`, so the
 * topic gate and the shot planner can match it to a sentence. Without Python/OpenCLIP the file name words are the tags.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { MAX_PICTURE_WIDTH, MAX_UPLOAD_BYTES, fitImage, probeImage } from "./bank-sources.mjs";
import { SHARE_LINE, downloadFile, foldersForTopic, libraryAsset, listFolder, matchReels, OWNER_LIBRARY } from "../engine/src/owner-library.mjs";

const run = promisify(execFile);

export async function loadLibraryConfig(file = join("engine", "data", "owner-library.json")) {
  try { return { ...OWNER_LIBRARY, ...JSON.parse(await readFile(file, "utf8")) }; } catch { return { ...OWNER_LIBRARY }; }
}

/**
 * Tag pictures with OpenCLIP: the three best vocabulary labels of each. Returns {} when the eyes cannot run.
 * @param {{ id: string, file: string }[]} items @param {string[]} labels @param {{ cache: string, python?: string, log?: (s: string) => void }} o
 * @returns {Promise<Record<string, string[]>>}
 */
export async function tagPictures(items, labels, o) {
  if (!items.length || !labels.length || String(process.env.ZUPONA_LIBRARY_EYES ?? "on").toLowerCase() === "off") return {};
  try {
    const sim = await eyeSims(items, labels.map((l) => `a picture of ${l}`), { ...o, name: "request" });
    /** @type {Record<string, string[]>} */
    const tags = {};
    for (const [id, sims] of Object.entries(sim)) {
      const ranked = /** @type {number[]} */ (sims).map((s, i) => ({ s, l: labels[i] })).sort((a, b) => b.s - a.s);
      tags[id] = ranked.slice(0, 3).map((r) => r.l);
    }
    return tags;
  } catch (e) {
    o.log?.(`  owner library: local eyes not run (${String(/** @type {any} */ (e)?.message ?? e).split("\n")[0].slice(0, 120)}); file-name words are the tags`);
    return {};
  }
}

/**
 * OpenCLIP similarity of each picture to each text (render/asset-rank/rank.py score). Throws when the eyes cannot run.
 * @param {{ id: string, file: string }[]} items @param {string[]} texts
 * @param {{ cache: string, python?: string, name?: string }} o
 * @returns {Promise<Record<string, number[]>>} picture id -> one similarity per text
 */
export async function eyeSims(items, texts, o) {
  const python = o.python ?? process.env.ZUPONA_PYTHON ?? "python3";
  const dir = join(o.cache, "eyes");
  await mkdir(dir, { recursive: true });
  const req = join(dir, `${o.name ?? "request"}.json`);
  const ans = join(dir, `${o.name ?? "request"}.answer.json`);
  await writeFile(req, JSON.stringify({
    texts,
    images: items.map((i) => ({ id: i.id, url: pathToFileURL(resolve(i.file)).href })),
    cache: dir, fetch_workers: 4, fetch_budget_seconds: 300, budget_seconds: 900,
  }));
  await run(python, [join("render", "asset-rank", "rank.py"), "score", req, ans], { maxBuffer: 64e6, timeout: 1_200_000 });
  const out = JSON.parse(await readFile(ans, "utf8"));
  return out.sim ?? {};
}

/**
 * Reels in a folder that has a reel manifest (owner-library.json reelManifests): which prompt each came from, by look.
 * Logs one line per manifest (matched N of M; the missing prompt numbers) and writes reel-report-<name>.json in the cache.
 * @param {{ f: any, where: any, file: string }[]} got @param {any} lib
 * @param {{ cache: string, python?: string, sims?: (items: any[], texts: string[], o: any) => Promise<Record<string, number[]>>, dir?: string }} o
 * @returns {Promise<Record<string, { n: number, words: string, scene?: string, sim: number, variant: boolean }>>} reel file id -> its prompt
 */
export async function matchOwnerReels(got, lib, o) {
  /** @type {Record<string, any>} */
  const out = {};
  const manifests = Object.entries(lib.reelManifests ?? {}).filter(([k, v]) => k !== "note" && typeof v === "string");
  if (!manifests.length || String(process.env.ZUPONA_LIBRARY_EYES ?? "on").toLowerCase() === "off") return out;
  /** @type {Map<string, string[]>} manifest file -> folder ids */
  const byFile = new Map();
  for (const [folderId, file] of manifests) byFile.set(file, [...(byFile.get(file) ?? []), folderId]);
  for (const [file, folderIds] of byFile) {
    const clips = got.filter((g) => g.f.video && folderIds.includes(g.where.folderId));
    if (!clips.length) continue;
    let man;
    try { man = JSON.parse(await readFile(join(o.dir ?? join("engine", "data", "reel-manifests"), file), "utf8")); } catch { console.log(`  owner reels: manifest ${file} not readable`); continue; }
    const reels = Array.isArray(man.reels) ? man.reels : [];
    if (!reels.length) continue;
    let sims;
    try { sims = await (o.sims ?? eyeSims)(clips.map((g) => ({ id: g.f.id, file: g.file })), reels.map((r) => String(r.scene || r.words).slice(0, 300)), { ...o, name: `reels-${man.name ?? "manifest"}` }); }
    catch (e) { console.log(`  owner reels ${man.name ?? file}: eyes not run (${String(/** @type {any} */ (e)?.message ?? e).split("\n")[0].slice(0, 120)}); reels keep their eye tags`); continue; }
    const m = matchReels(sims, reels);
    Object.assign(out, m.byReel);
    const variants = Object.values(m.byReel).filter((r) => r.variant).length;
    console.log(`  owner reels ${man.name ?? file}: ${clips.length} reels; matched ${m.matched.length} of ${reels.length} prompts (${variants} second takes, ${m.unmatched.length} unmatched); missing prompts: ${m.missing.join(",") || "none"}`);
    await writeFile(join(o.cache, `reel-report-${man.name ?? "manifest"}.json`), JSON.stringify({ manifest: file, folders: folderIds, reels: clips.length, matched: m.matched, missing: m.missing, unmatched: m.unmatched, byReel: Object.fromEntries(clips.map((g) => [g.f.name, m.byReel[g.f.id] ?? null])) }, null, 1)).catch(() => {});
  }
  return out;
}

/**
 * @param {any} topic @param {any} o build options (o.out) @param {any} stats
 * @param {{ fetch?: typeof fetch, lib?: any, python?: string }} [x] test hooks
 */
/**
 * One frame of a clip (at 2 s, or its first) as a JPEG, with the clip's size and length; null when ffmpeg cannot read it.
 * @param {Buffer} buf @param {string} frameFile where the frame is written (the local eyes read it there)
 * @returns {Promise<{ frame: Buffer, frameFile: string, width: number | null, height: number | null, duration: number | null } | null>}
 */
export async function clipFrame(buf, frameFile) {
  const run = promisify(execFile);
  const input = `${frameFile}.clip`;
  try {
    await writeFile(input, buf);
    let duration = null;
    try {
      const { stdout } = await run(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", input], { timeout: 60_000 });
      duration = Number(String(stdout).trim()) || null;
    } catch { /* the length stays unknown */ }
    for (const at of duration && duration > 3 ? ["2"] : ["0"]) {
      await run(process.env.FFMPEG_PATH || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", at, "-i", input, "-frames:v", "1", "-vf", `scale='min(${MAX_PICTURE_WIDTH},iw)':-2`, "-q:v", "3", frameFile], { timeout: 120_000 });
    }
    const frame = await readFile(frameFile);
    const probe = probeImage(frame);
    return probe ? { frame, frameFile, width: probe.width ?? null, height: probe.height ?? null, duration } : null;
  } catch {
    return null;
  }
}

/**
 * A clip over the Worker's file limit, made smaller (H.264, at most 1920 wide, no sound, faststart) so it can go up.
 * Meta AI clips run 4-18 MB for 10 s; 12 of the first 100 in "Engineering clip" were over 12 MB (Dec 17).
 * @param {Buffer} buf @param {string} work a scratch path @returns {Promise<Buffer | null>}
 */
export async function shrinkClip(buf, work) {
  const run = promisify(execFile);
  const input = `${work}.in.mp4`, output = `${work}.small.mp4`;
  try {
    await writeFile(input, buf);
    for (const crf of ["26", "30"]) {
      await run(process.env.FFMPEG_PATH || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", input, "-vf", "scale='min(1920,iw)':-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", crf, "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", output], { timeout: 180_000 });
      const small = await readFile(output);
      if (small.length <= MAX_UPLOAD_BYTES) return small;
    }
    return null;
  } catch {
    return null;
  }
}

export async function harvestOwnerLibrary(topic, o, stats, x = {}) {
  const lib = x.lib ?? (await loadLibraryConfig());
  // --library-folder <id> (build-bank): only these folders, e.g. to check the owner's new reels without the whole library.
  const only = Array.isArray(o.libraryFolders) && o.libraryFolders.length ? new Set(o.libraryFolders.map(String)) : null;
  const all = foldersForTopic(topic, lib);
  const folders = only ? [...all.filter((w) => only.has(w.folderId)), ...[...only].filter((id) => !all.some((w) => w.folderId === id)).map((id) => ({ category: "owner", folderId: id }))] : all;
  if (!folders.length) return [];
  const cache = process.env.ZUPONA_LIBRARY_CACHE || join(o.out ?? "banks", ".owner-library");
  await mkdir(join(cache, "files"), { recursive: true });
  /** @type {{ f: any, where: any, buf: Buffer, probe: any, file: string, thumb?: Buffer }[]} */
  const got = [];
  const seenIds = new Set();
  let privateFolders = 0;
  // x.downloadUntil: no new download after it; what is cached or already fetched is still used.
  let later = 0;
  for (const where of folders) {
    const listing = await listFolder(where.folderId, { fetch: x.fetch, max: lib.maxPerFolder, log: (s) => console.log(`  ${s}`) });
    if (listing.private) { privateFolders += 1; continue; }
    for (const f of listing.files) {
      if (seenIds.has(f.id)) continue;
      seenIds.add(f.id);
      const file = join(cache, "files", `${f.id}.bin`);
      let buf = null;
      if (existsSync(file)) buf = await readFile(file).catch(() => null);
      if (!buf && Date.now() > (x.downloadUntil ?? Infinity)) { later += 1; continue; }
      if (!buf) {
        // A clip goes up as it is, so it must fit the Worker's file limit; a picture over it is shrunk below.
        try { const got1 = await downloadFile(f.id, { fetch: x.fetch, maxBytes: f.video ? 40 * 1024 * 1024 : lib.maxFileBytes }); buf = got1 ? Buffer.from(got1) : null; }
        catch (e) { stats.errors.push(`owner library ${f.id}: ${/** @type {any} */ (e)?.message ?? e}`); continue; }
        if (!buf) { stats.refusedSize += 1; continue; }
        if (f.video && buf.length > MAX_UPLOAD_BYTES) {
          const small = await (x.shrinkClip ?? shrinkClip)(buf, join(cache, "files", f.id));
          if (!small) { stats.refusedSize += 1; continue; }
          buf = small;
        }
        await writeFile(file, buf);
      }
      if (f.video) {
        // Dec 17: a clip (the owner's Meta AI clips). Its frame at 2 s is the thumbnail the eyes and OpenCLIP look at.
        const clip = await (x.clipFrame ?? clipFrame)(buf, join(cache, "files", `${f.id}.frame.jpg`));
        if (!clip) { stats.refusedNotPicture += 1; continue; }
        got.push({ f, where, buf, probe: { width: clip.width, height: clip.height, durationSeconds: clip.duration, ext: (/\.(\w+)$/.exec(f.name)?.[1] ?? "mp4").toLowerCase() }, file: clip.frameFile, thumb: clip.frame });
        continue;
      }
      let probe = probeImage(buf);
      if (!probe) { stats.refusedNotPicture += 1; continue; }
      if (probe.width > MAX_PICTURE_WIDTH || buf.length > MAX_UPLOAD_BYTES) {
        const fit = await fitImage(buf);
        if (fit) { buf = fit.buf; probe = { width: fit.width ?? probe.width, height: fit.height ?? probe.height, ext: "jpg" }; }
        else if (buf.length > MAX_UPLOAD_BYTES) { stats.refusedSize += 1; continue; }
      }
      got.push({ f, where, buf, probe, file });
    }
  }
  if (later) console.log(`  owner library: ${later} files left for the next run (download time used)`);
  if (privateFolders && !got.length) { console.log(`  ${SHARE_LINE}`); return []; }
  const vocab = [...new Set([...(lib.vocabulary ?? []), ...(topic.things ?? []).map(String)])];
  const tags = await tagPictures(got.map((g) => ({ id: g.f.id, file: g.file })), vocab, { cache, python: x.python, log: (s) => console.log(s) });
  const reels = await matchOwnerReels(got, lib, { cache, python: x.python, sims: x.sims });
  const out = got.map((g) => {
    const a = libraryAsset(g.f, g.where, g.probe, tags[g.f.id] ?? [], reels[g.f.id] ?? null);
    // A generated illustration is never an archive-small claim; a 1024 px one may still serve a still (qualityOk wants 1280 or archiveSmall).
    const small = (g.probe.width ?? 0) < 1280 && (g.probe.width ?? 0) >= 768;
    return { ...a, archiveSmall: small, buffer: g.buf, ...(g.thumb ? { thumbBuffer: g.thumb, ext: g.probe.ext } : {}), sha1: createHash("sha1").update(g.buf).digest("hex") };
  });
  const ai = out.filter((a) => a.aiGenerated).length;
  const clips = out.filter((a) => a.thumbBuffer).length;
  console.log(`  owner library: ${out.length} files imported (${clips} clips; ${ai} AI-made, ${out.length - ai} real), ${Object.keys(tags).length} tagged by the local eyes`);
  return out;
}
