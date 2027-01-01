// Is each owner-library picture right for its line? The blind pairs (library-pairs.mjs) only ask "ours or the film's", and only
// where the film had a picture; films now show ours on lines that had none (1 Jan 2027: the side-by-side upgrade is off). This asks the
// plain question a viewer asks: does this picture show what is being said, or does it mislead? One picture a tile, numbered, with its line.
//
//   node library-truth.mjs film <dir with a film's artifacts> <out prefix> <label>       the owner-library shots a finished film showed
//   node library-truth.mjs picks <dir with media-C1.json and topic-bank-ai.json> <out prefix> <label>   a replay's picks
//
// <out>-N.jpg are the sheets (12 tiles), <out>.key.json says which file, caption and line each tile is. Nothing is judged here.
import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile), json = async (/** @type {string} */ f) => JSON.parse(await readFile(f, "utf8"));
const [mode, dir, out, label = ""] = process.argv.slice(2);
const driveId = (/** @type {string} */ u) => (String(u ?? "").match(/[?&]id=([\w-]{20,})/) ?? String(u ?? "").match(/\/d\/([\w-]{20,})/) ?? [])[1] ?? "";
const catalog = new Map((await json(join("engine", "data", "owner-library-catalog.json"))).items.map((/** @type {any} */ f) => [f.id, f]));

/** @param {string} d @returns {Promise<string[]>} */
async function walk(d) {
  /** @type {string[]} */ const all = [];
  for (const e of await readdir(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) all.push(...await walk(p)); else all.push(p); }
  return all;
}

/** @type {{ n?: number, label: string, start: number, end: number, line: string, id: string, caption: string, by: string, title: string, topic: string, judged?: any }[]} */
const tiles = [];
if (mode === "film") {
  // The timeline: whichever kept JSON holds the longest list of timed shots with addresses (as library-proof.yml finds it).
  let best = { file: "", n: 0, t: /** @type {any} */ (null) };
  for (const f of (await walk(dir)).filter((p) => p.endsWith(".json"))) {
    if ((await stat(f)).size > 60e6) continue;
    try {
      const j = await json(f), v = Array.isArray(j?.video) ? j.video : null;
      const n = v ? v.filter((x) => x?.url && Number.isFinite(Number(x.start))).length : 0;
      if (n > best.n && Array.isArray(j.captions)) best = { file: f, n, t: j };
    } catch { /* not JSON we know */ }
  }
  if (!best.t) throw new Error(`no timeline with captions under ${dir}`);
  const topic = String(best.t.video.find((/** @type {any} */ v) => v.filmTopic)?.filmTopic ?? "");
  for (const v of best.t.video) {
    const id = driveId(v.url ?? "") || driveId(v.previewUrl ?? "");
    if (!id || !catalog.has(id)) continue;
    const s = Number(v.start), e = Number(v.end);
    const line = best.t.captions.filter((/** @type {any} */ c) => Number(c.end) > s + 0.2 && Number(c.start) < e - 0.2).map((/** @type {any} */ c) => String(c.text)).join(" ").replace(/\s+/g, " ").trim();
    const c = catalog.get(id);
    tiles.push({ label, start: s, end: e, line, id, caption: String(c.caption ?? ""), by: String(c.captionBy ?? "2B"), title: String(v.title ?? ""), topic });
  }
  console.log(`library-truth: ${best.file}: ${best.n} shots, ${tiles.length} from the owner's library (${topic}).`);
} else if (mode === "picks") {
  const shots = new Map((await json(join(dir, "media-C1.json"))).shots.map((/** @type {any} */ s) => [String(s.id), s]));
  for (const p of (await json(join(dir, "topic-bank-ai.json"))).filter((/** @type {any} */ x) => x.for)) {
    const id = driveId(p.sourcePageUrl) || driveId(p.url), s = shots.get(String(p.for.id)), c = catalog.get(id) ?? {};
    tiles.push({ label, start: Number(p.for.start), end: Number(p.for.end), line: String(s?.sentence || s?.heard || ""), id, caption: String(c.caption ?? ""), by: String(c.captionBy ?? "2B"), title: String(p.title ?? ""), topic: "", ...(p.judged ? { judged: p.judged } : {}) });
  }
  console.log(`library-truth: ${tiles.length} pick(s) in ${dir}.`);
} else throw new Error("library-truth: film | picks");

tiles.sort((a, b) => a.start - b.start);
const t = `${out}.tmp`;
await mkdir(t, { recursive: true });
/** @type {typeof tiles} */ const kept = [];
let lost = 0;
for (const k of tiles) {
  const f = join(t, `${kept.length}`);
  try {
    const r = await fetch(`https://drive.google.com/thumbnail?sz=w640&id=${k.id}`, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(String(r.status));
    await writeFile(`${f}.raw`, Buffer.from(await r.arrayBuffer()));
    k.n = kept.length + 1;
    await writeFile(`${f}.txt`, `${k.n}. ${k.line}`.slice(0, 300).replace(/(.{1,62})(\s|$)/g, "$1\n"));
    await run("ffmpeg", ["-v", "error", "-y", "-i", `${f}.raw`, "-frames:v", "1", "-vf",
      `scale=480:300:force_original_aspect_ratio=decrease,pad=488:304:(ow-iw)/2:(oh-ih)/2:gray,pad=488:410:0:0:white,drawtext=textfile='${f}.txt':x=6:y=310:fontsize=15:fontcolor=black:line_spacing=3,format=rgb24`,
      join(t, `s${String(kept.length).padStart(3, "0")}.png`)], { timeout: 60000 });
    kept.push(k);
  } catch (e) { lost += 1; console.log(`library-truth: ${k.id}: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 100)}`); }
}
const per = 12;
for (let i = 0, n = 1; i < kept.length; i += per, n += 1)
  await run("ffmpeg", ["-v", "error", "-y", "-start_number", String(i), "-i", join(t, "s%03d.png"), "-vf", `tile=3x${Math.ceil(Math.min(per, kept.length - i) / 3)}:color=white:padding=6`, "-frames:v", "1", `${out}-${n}.jpg`]);
await writeFile(`${out}.key.json`, JSON.stringify(kept, null, 1));
console.log(`library-truth: ${kept.length} tile(s), ${lost} picture(s) could not be fetched.`);
