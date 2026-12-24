/**
 * Build or refresh the index of the owner's Drive library (engine/src/owner-index.mjs): list every public folder in full, fetch the
 * small thumbnail of each NEW file (about 42 kB, never the file itself), embed it with rank.py, and write
 * engine/data/owner-library-index.json + .bin. Files already in the index are kept as they are; one that left Drive is dropped only
 * when its folder could be read. No key, no cost.
 *   node scripts/owner-library-index.mjs [--work banks/.owner-index] [--limit 100]     ZUPONA_PYTHON names the Python with OpenCLIP
 */
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { isAiName, listFolder } from "../engine/src/owner-library.mjs";
import { packIndex, thumbUrl, unpackIndex } from "../engine/src/owner-index.mjs";
import { probeImage } from "./bank-sources.mjs";
import { loadLibraryConfig } from "./owner-library-harvest.mjs";

const run = promisify(execFile);
const OUT = join("engine", "data", "owner-library-index");
const BATCH = 1000;

export async function loadOwnerIndex(base = OUT) {
  const [json, bin] = await Promise.all([readFile(`${base}.json`, "utf8"), readFile(`${base}.bin`)]);
  const meta = JSON.parse(json);
  return { model: meta.model, rows: unpackIndex(meta, bin) };
}

/** Which files to embed and which rows to keep. @param {any[]} listed @param {any[]} rows @param {Set<string>} read the folders that could be read */
export function planRefresh(listed, rows, read) {
  const now = new Set(listed.map((f) => f.id)), have = new Set(rows.map((r) => r.id));
  return { keep: rows.filter((r) => now.has(r.id) || !read.has(r.folder)), add: listed.filter((f) => !have.has(f.id)) };
}

/** @param {string} id @param {string} file */
async function fetchThumb(id, file) {
  for (let tries = 0; tries < 4; tries += 1) {
    try {
      const res = await fetch(thumbUrl(id), { signal: AbortSignal.timeout(30_000) });
      if (res.ok && /^image\//.test(res.headers.get("content-type") ?? "")) {
        const buf = Buffer.from(await res.arrayBuffer()), p = probeImage(buf);
        if (!p) return null;
        await writeFile(file, buf);
        return { width: p.width, height: p.height };
      }
      if (res.status === 404) return null;
    } catch { /* asked again below */ }
    await new Promise((r) => setTimeout(r, 1500 * 2 ** tries));
  }
  return null;
}

/** Every file the public folders hold now. @param {any} lib @param {(s: string) => void} log */
async function listAll(lib, log) {
  const folders = [...new Set(Object.values(lib.categories).flatMap((/** @type {any} */ c) => c.folders))];
  const read = new Set(), listed = new Map();
  await Promise.all(folders.map(async (folder) => {
    const l = await listFolder(folder, { max: 100_000, log });
    if (l.private || !l.files.length) { log(`owner index: folder ${folder} could not be read; its rows stay.`); return; }
    read.add(folder);
    for (const f of l.files) if (!listed.has(f.id)) listed.set(f.id, { ...f, folder });
  }));
  return { folders, read, listed: [...listed.values()] };
}

/** Embed files from their small thumbnails. @param {any[]} part @param {string} work @param {any} lib @returns {Promise<{ rows: any[], lost: number, model: string }>} */
async function embed(part, work, lib) {
  await mkdir(join(work, "thumbs"), { recursive: true });
  /** @type {any[]} */ const got = [];
  let n = 0, lost = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (n < part.length) {
      const f = part[n++], file = join(work, "thumbs", `${f.id}.jpg`), size = await fetchThumb(f.id, file);
      if (size) got.push({ f, file, size }); else lost += 1;
    }
  }));
  if (!got.length) return { rows: [], lost, model: "" };
  const req = join(work, "request.json"), ans = join(work, "answer.json");
  await writeFile(req, JSON.stringify({ texts: ["a photo"], images: got.map((g) => ({ id: g.f.id, url: pathToFileURL(resolve(g.file)).href })), cache: work, vectors: true, fetch_workers: 4, fetch_budget_seconds: 300, budget_seconds: 1500 }));
  await run(process.env.ZUPONA_PYTHON ?? "python3", [join("render", "asset-rank", "rank.py"), "score", req, ans], { maxBuffer: 64e6, timeout: 1_800_000 });
  const out = JSON.parse(await readFile(ans, "utf8")), rows = [];
  for (const g of got) {
    const vector = out.vectors?.[g.f.id];
    if (!vector) { lost += 1; continue; }
    rows.push({ id: g.f.id, folder: g.f.folder, video: Boolean(g.f.video), ai: isAiName(g.f.name, lib), name: g.f.name, ...g.size, phash: String(out.images[g.f.id].phash ?? ""), vector });
  }
  return { rows, lost, model: out.model };
}

/** The most new files one film embeds; the rest wait for the next build of the index. */
export const FILM_NEW_MAX = 600;

/**
 * The index as it stands on Drive today: what the owner added since it was built is embedded for this film (not written back).
 * @param {{ model: string, rows: any[] }} index @param {string} work @param {(s: string) => void} [log]
 */
export async function refreshedRows(index, work, log = () => {}) {
  const lib = await loadLibraryConfig(), { read, listed } = await listAll(lib, log);
  const { keep, add } = planRefresh(listed, index.rows, read);
  if (!add.length) return keep;
  const made = await embed(add.slice(0, FILM_NEW_MAX), work, lib);
  if (made.model && made.model !== index.model) throw new Error(`new files embedded with ${made.model}, the index with ${index.model}`);
  if (made.rows.length) log(`Owner library: ${made.rows.length} new file(s) on Drive since the index was built are searched too.`);
  // Stored as bytes in the index; the new ones are made unit length the same way.
  for (const r of made.rows) { const len = Math.hypot(...r.vector) || 1; r.vector = Float32Array.from(r.vector, (/** @type {number} */ x) => x / len); }
  return [...keep, ...made.rows];
}

async function main() {
  const { values: a } = parseArgs({ options: { work: { type: "string", default: join("banks", ".owner-index") }, limit: { type: "string" } } });
  const work = /** @type {string} */ (a.work), lib = await loadLibraryConfig(), old = await loadOwnerIndex().catch(() => ({ model: "", rows: [] }));
  const { folders, read, listed } = await listAll(lib, (s) => console.log(s));
  const { keep, add } = planRefresh(listed, old.rows, read);
  const todo = a.limit ? add.slice(0, Number(a.limit)) : add;
  console.log(`owner index: ${listed.length} files in ${read.size} of ${folders.length} folders; ${keep.length} known, ${todo.length} new.`);
  const rows = [...keep];
  let lost = 0, model = old.model;
  for (let i = 0; i < todo.length; i += BATCH) {
    const made = await embed(todo.slice(i, i + BATCH), work, lib);
    if (model && made.model && model !== made.model) throw new Error(`the index was made with ${model}, not ${made.model}: build it anew`);
    model = made.model || model;
    rows.push(...made.rows);
    lost += made.lost;
    // Written after every batch, so a stopped build goes on from there.
    const { meta, bytes } = packIndex(rows, model);
    await writeFile(`${OUT}.json`, JSON.stringify(meta).replace(/\],\[/g, "],\n["));
    await writeFile(`${OUT}.bin`, bytes);
    console.log(`owner index: ${rows.length} files (${Math.min(i + BATCH, todo.length)} of ${todo.length} new done, ${lost} lost).`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
