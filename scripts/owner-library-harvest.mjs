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
import { SHARE_LINE, downloadFile, foldersForTopic, libraryAsset, listFolder, OWNER_LIBRARY } from "../engine/src/owner-library.mjs";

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
  const python = o.python ?? process.env.ZUPONA_PYTHON ?? "python3";
  const dir = join(o.cache, "eyes");
  await mkdir(dir, { recursive: true });
  const req = join(dir, "request.json");
  const ans = join(dir, "answer.json");
  await writeFile(req, JSON.stringify({
    texts: labels.map((l) => `a picture of ${l}`),
    images: items.map((i) => ({ id: i.id, url: pathToFileURL(resolve(i.file)).href })),
    cache: dir, fetch_workers: 4, fetch_budget_seconds: 300, budget_seconds: 900,
  }));
  try {
    await run(python, [join("render", "asset-rank", "rank.py"), "score", req, ans], { maxBuffer: 64e6, timeout: 1_200_000 });
    const out = JSON.parse(await readFile(ans, "utf8"));
    /** @type {Record<string, string[]>} */
    const tags = {};
    for (const [id, sims] of Object.entries(out.sim ?? {})) {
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
 * @param {any} topic @param {any} o build options (o.out) @param {any} stats
 * @param {{ fetch?: typeof fetch, lib?: any, python?: string }} [x] test hooks
 */
export async function harvestOwnerLibrary(topic, o, stats, x = {}) {
  const lib = x.lib ?? (await loadLibraryConfig());
  const folders = foldersForTopic(topic, lib);
  if (!folders.length) return [];
  const cache = process.env.ZUPONA_LIBRARY_CACHE || join(o.out ?? "banks", ".owner-library");
  await mkdir(join(cache, "files"), { recursive: true });
  /** @type {{ f: any, where: any, buf: Buffer, probe: any, file: string }[]} */
  const got = [];
  const seenIds = new Set();
  let privateFolders = 0;
  for (const where of folders) {
    const listing = await listFolder(where.folderId, { fetch: x.fetch, max: lib.maxPerFolder, log: (s) => console.log(`  ${s}`) });
    if (listing.private) { privateFolders += 1; continue; }
    for (const f of listing.files) {
      if (seenIds.has(f.id)) continue;
      seenIds.add(f.id);
      const file = join(cache, "files", `${f.id}.bin`);
      let buf = null;
      if (existsSync(file)) buf = await readFile(file).catch(() => null);
      if (!buf) {
        try { const got1 = await downloadFile(f.id, { fetch: x.fetch, maxBytes: lib.maxFileBytes }); buf = got1 ? Buffer.from(got1) : null; }
        catch (e) { stats.errors.push(`owner library ${f.id}: ${/** @type {any} */ (e)?.message ?? e}`); continue; }
        if (!buf) { stats.refusedSize += 1; continue; }
        await writeFile(file, buf);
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
  if (privateFolders && !got.length) { console.log(`  ${SHARE_LINE}`); return []; }
  const vocab = [...new Set([...(lib.vocabulary ?? []), ...(topic.things ?? []).map(String)])];
  const tags = await tagPictures(got.map((g) => ({ id: g.f.id, file: g.file })), vocab, { cache, python: x.python, log: (s) => console.log(s) });
  const out = got.map((g) => {
    const a = libraryAsset(g.f, g.where, g.probe, tags[g.f.id] ?? []);
    // A generated illustration is never an archive-small claim; a 1024 px one may still serve a still (qualityOk wants 1280 or archiveSmall).
    const small = (g.probe.width ?? 0) < 1280 && (g.probe.width ?? 0) >= 768;
    return { ...a, archiveSmall: small, buffer: g.buf, sha1: createHash("sha1").update(g.buf).digest("hex") };
  });
  const ai = out.filter((a) => a.aiGenerated).length;
  console.log(`  owner library: ${out.length} pictures imported (${ai} AI illustrations, ${out.length - ai} real), ${Object.keys(tags).length} tagged by the local eyes`);
  return out;
}
