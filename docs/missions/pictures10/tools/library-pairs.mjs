// node library-pairs.mjs <dir with media-C1.json and topic-bank-ai.json> <the film's timeline.json> <out prefix> [per sheet]
// Blind test: for each line the library answered, the picture the film really showed and the library's, side by side in random order.
// <out>-N.jpg are the sheets, <out>.key.json says which side is the library: open it only after judging.
import { execFile } from "node:child_process"; import { mkdir, readFile, writeFile } from "node:fs/promises"; import { promisify } from "node:util";
const run = promisify(execFile), json = async (f) => JSON.parse(await readFile(f, "utf8"));
const [dir, tl, out, per = "12"] = process.argv.slice(2);
const by = new Map((await json(`${dir}/media-C1.json`)).shots.map((s) => [String(s.id), s]));
const video = (await json(tl)).video, t = `${out}.tmp`; await mkdir(t, { recursive: true });
const cover = (v, f) => Math.min(Number(v.end), f.end) - Math.max(Number(v.start), f.start);
const get = async (url, file) => {
  const r = await fetch(url.replace(/sz=w\d+/, "sz=w448"), { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(String(r.status));
  await writeFile(`${file}.raw`, Buffer.from(await r.arrayBuffer()));
  await run("ffmpeg", ["-v", "error", "-y", "-i", `${file}.raw`, "-frames:v", "1", "-vf", "scale=300:200:force_original_aspect_ratio=decrease,pad=304:204:(ow-iw)/2:(oh-ih)/2:gray", `${file}.png`], { timeout: 30000 });
};
const picks = (await json(`${dir}/topic-bank-ai.json`)).filter((x) => x.for), key = [], skipped = {};
const one = async (p) => {
  const was = video.filter((v) => cover(v, p.for) > 0).sort((a, b) => cover(b, p.for) - cover(a, p.for))[0];
  if (!was?.url) { const k = was?.graphic ? "drawing" : (was?.type ?? "nothing"); skipped[k] = (skipped[k] ?? 0) + 1; return; }
  const f = `${t}/${p.for.id}`;
  try { await Promise.all([get(`https://drive.google.com/thumbnail?sz=w448&id=${p.sourcePageUrl.split("/d/")[1].split("/")[0]}`, `${f}.new`), get(was.url, `${f}.old`)]); } catch (e) { skipped.lost = (skipped.lost ?? 0) + 1; return; }
  const s = by.get(p.for.id); key.push({ id: p.for.id, start: p.for.start, left: Math.random() < 0.5 ? "new" : "old", line: s.sentence || s.heard, heard: s.heard, old: was.url, new: p.url });
};
const queue = [...picks]; await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await one(queue.shift()); }));
key.sort((a, b) => a.start - b.start);
await Promise.all(key.map(async (k, i) => {
  k.n = i + 1; const f = `${t}/${k.id}`, right = k.left === "new" ? "old" : "new";
  await writeFile(`${f}.txt`, `${k.n}. ${k.line}`.slice(0, 210).replace(/(.{1,74})(\s|$)/g, "$1\n"));
  await run("ffmpeg", ["-v", "error", "-y", "-i", `${f}.${k.left}.png`, "-i", `${f}.${right}.png`, "-filter_complex", `hstack,pad=620:270:6:0:white,drawtext=textfile='${f}.txt':x=6:y=208:fontsize=15:fontcolor=black:line_spacing=3,format=rgb24`, `${t}/s${String(i).padStart(3, "0")}.png`]);
}));
for (let i = 0, n = 1; i < key.length; i += +per, n += 1) await run("ffmpeg", ["-v", "error", "-y", "-start_number", String(i), "-i", `${t}/s%03d.png`, "-vf", `tile=2x${Math.ceil(Math.min(+per, key.length - i) / 2)}:color=white`, "-frames:v", "1", `${out}-${n}.jpg`]);
await writeFile(`${out}.key.json`, JSON.stringify(key, null, 1));
console.log(`${picks.length} pick(s), ${key.length} pair(s), not compared: ${JSON.stringify(skipped)}`);
