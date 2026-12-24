// The two judges (render/frame-judge-two.mjs) against the eye verdicts in judge-sets.json.
// usage: ZUPONA_OWN_BRAIN_URL=.../v1 ZUPONA_JUDGE_SEE_URL=.../v1 node docs/missions/pictures10/tools/judge-bench.mjs
// Read: llama-server -m Qwen3VL-4B-Instruct-Q4_K_M.gguf -c 8192 --jinja
// See:  llama-server -m gemma-4-E4B_q4_0-it.gguf --mmproj gemma-4-E4B-it-mmproj.gguf -c 4096 --image-max-tokens 256 --jinja --reasoning-budget 0
//       (huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { judgeUrls, twoJudges } from "../../../../render/frame-judge-two.mjs";
import { frameOf } from "../../../../render/last-look.mjs";

const ABOUT = { "Deepwater Horizon": ["the Deepwater Horizon oil rig disaster", "the Gulf of Mexico, USA", "2010"], "Old River": ["the Old River Control Structure on the Mississippi", "Louisiana, USA", "1927 to 2011"], Teton: ["the Teton Dam failure", "Idaho, USA", "1976"] };
const rows = JSON.parse(readFileSync(new URL("judge-sets.json", import.meta.url))).rows;
// --as-timeline <dir>: the blind set as a saved plan, for render/last-look.mjs itself.
if (process.argv[2] === "--as-timeline") {
  const dir = process.argv[3];
  const blind = rows.filter((r) => r.set === "blind");
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/timeline.json`, JSON.stringify({
    video: blind.map((r, i) => ({ id: `SC${String(i).padStart(4, "0")}-1`, type: "clip", still: true, url: r.picture, sourceTitle: r.title, sourceIn: r.sourceIn, start: i * 4, end: i * 4 + 4 })),
    captions: blind.map((r, i) => ({ start: i * 4, end: i * 4 + 4, text: r.line })),
  }));
  process.exit(0);
}
const urls = judgeUrls();
if (!urls) { console.error("set ZUPONA_OWN_BRAIN_URL and ZUPONA_JUDGE_SEE_URL"); process.exit(2); }
const count = {};
const started = Date.now();
let asked = 0, titleRefused = 0;
for (const r of rows) {
  const [about, place, era] = ABOUT[r.topic];
  let said;
  try { said = await twoJudges({ line: r.line, title: r.title, about, place, era }, await frameOf({ url: r.picture, sourceIn: r.sourceIn, start: 0, end: 3 }), urls); }
  catch (e) { said = { fits: null, why: String(e.message ?? e) }; }
  if (said.fits !== null) { asked += 1; if (/^two judges/.test(said.why)) titleRefused += 1; }
  const c = ((count[r.set] ??= {})[r.eye] ??= { all: 0, refused: 0, unread: 0 });
  c.all += 1;
  if (said.fits === false) c.refused += 1;
  if (said.fits === null) c.unread += 1;
}
for (const [set, c] of Object.entries(count)) console.log(set, Object.entries(c).map(([eye, n]) => `${eye} ${n.refused}/${n.all}${n.unread ? ` (${n.unread} unread)` : ""}`).join(", "));
console.log(`${titleRefused} of ${asked} needed the picture judge`);
console.log(`${((Date.now() - started) / 1000 / rows.length).toFixed(1)} s a picture (with downloads)`);
