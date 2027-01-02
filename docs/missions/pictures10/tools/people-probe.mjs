// People at work for the general-footage bank: Pixabay video search, 720 lines or more, one thumbnail each on numbered sheets
// to be looked at before a row is added. node docs/missions/pictures10/tools/people-probe.mjs <out dir> (PIXABAY_API_KEY set)
import { mkdirSync, writeFileSync } from "node:fs";

const out = process.argv[2] ?? "run/people";
const key = process.env.PIXABAY_API_KEY;
if (!key) throw new Error("PIXABAY_API_KEY is not set");
const QUERIES = ["oil worker helmet", "dock worker", "hand turning valve", "pressure gauge hand", "control room operator", "control panel lever hand",
  "boots metal stairs", "welder", "engineer blueprint", "hand picking up phone", "man walking dark corridor", "rescue team", "firefighters walking",
  "night shift worker", "factory worker silhouette", "construction workers", "technician inspecting pipes", "ship crew deck", "miner helmet",
  "typing report office hands", "signing documents hands", "meeting engineers hard hat", "radio walkie talkie worker", "flashlight inspection", "helicopter crew"];
mkdirSync(`${out}/thumbs`, { recursive: true });
const found = [], seen = new Set();
for (const q of QUERIES) {
  const res = await fetch(`https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&per_page=20&video_type=film&safesearch=true`);
  if (!res.ok) { console.log(`pixabay "${q}": ${res.status}`); continue; }
  let kept = 0;
  for (const v of (await res.json()).hits ?? []) {
    const best = [v.videos?.large, v.videos?.medium, v.videos?.small].filter((f) => f?.url && f.height >= 720 && f.width >= f.height).sort((a, b) => a.height - b.height)[0];
    if (kept >= 7 || seen.has(v.id) || !best || v.duration < 5 || v.isAiGenerated) continue;
    const thumb = await fetch(best.thumbnail ?? v.videos?.tiny?.thumbnail);
    if (!thumb.ok) continue;
    seen.add(v.id);
    kept += 1;
    const n = found.length + 1;
    writeFileSync(`${out}/thumbs/${String(n).padStart(3, "0")}.jpg`, Buffer.from(await thumb.arrayBuffer()));
    found.push({ n, q, id: v.id, page: v.pageURL, url: best.url, width: best.width, height: best.height, seconds: v.duration, user: v.user, tags: v.tags });
  }
  console.log(`${q}: ${kept}`);
}
writeFileSync(`${out}/people.json`, JSON.stringify(found, null, 1));
console.log(`${found.length} candidates`);
