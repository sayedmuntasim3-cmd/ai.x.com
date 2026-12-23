/**
 * Replay the picture searches of a recorded film with and without early searches (render/asset-rank/early-search.mjs): does
 * every shot get the same candidates, and how much sooner?
 *
 *   node tools/research/early-search-replay.mjs --run <run folder of a voice-film artifact> [--speed 30] [--batch 150]
 *
 * The providers answer from the run's own search-cache.json at their real pace and limits, every clock divided by --speed; a question
 * the run never asked gets no pictures. --batch is how many seconds the brain takes for twenty shots. The harvested archives are left
 * out: early searches never ask them. No network, no model.
 */
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rerankRun } from "../../render/asset-rank/rerank.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d = "") => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const run = arg("--run"), speed = Number(arg("--speed", "30")), batch = Number(arg("--batch", "150"));
if (!run) { console.error("Give --run <folder>."); process.exit(2); }
const recorded = JSON.parse(await readFile(join(run, "search-cache.json"), "utf8"));
const media = JSON.parse(await readFile(join(run, "media-C1.json"), "utf8"));
const beats = JSON.parse(await readFile(join(run, "beats.json"), "utf8"));
const wait = (/** @type {number} */ seconds) => new Promise((r) => setTimeout(r, (seconds * 1000) / speed));

/** @type {Map<string, any[]>} */
const answers = new Map();
for (const [key, list] of Object.entries(recorded)) {
  const [kind, , query] = key.split("|");
  for (const c of list) { const k = `${c.source}|${kind}|${query}`; answers.set(k, [...(answers.get(k) ?? []), c]); }
}
/** @type {Record<string, number>} */
let live = {};
const provider = (/** @type {string} */ id, /** @type {1 | 2} */ layer, /** @type {number} */ capacity, /** @type {number} */ seconds) => ({
  id, layer, kinds: ["video", "image"], cacheTtlSeconds: 1, rate: { capacity, windowSeconds: 60 / speed },
  async search(/** @type {string} */ query, /** @type {string} */ kind) {
    live[id] = (live[id] ?? 0) + 1;
    await wait(seconds);
    return (answers.get(`${id}|${kind}|${query}`) ?? []).map((c) => ({ ...c }));
  },
});
const brain = { call: async (/** @type {any} */ req) => {
  const ids = [...String(req.messages[0].content[0].text).matchAll(/^(SC\d+-\d+) \|/gm)].map((m) => m[1]);
  await wait(batch);
  const byId = new Map(media.shots.map((/** @type {any} */ s) => [s.id, s]));
  return { text: ids.map((id) => { const s = byId.get(id); return s?.queriesBy === "brain" ? `${id}: ${s.queries.slice(-3).join(" ; ")}` : ""; }).join("\n") };
} };

async function film(/** @type {string} */ early) {
  const dir = await mkdtemp(join(tmpdir(), "early-"));
  live = {};
  try {
    for (const f of ["media-C1.json", "beats.json", "shots.json", "words.json", "understanding.json", "s3-chapters.json"]) await cp(join(run, f), join(dir, f)).catch(() => {});
    const began = Date.now();
    /** @type {string[]} */
    const said = [];
    const r = /** @type {any} */ (await rerankRun({
      run: dir, topic: beats.topic, brain, searchOnly: true, log: (l) => { if (/^(Early|Search lanes)/.test(l)) said.push(l); },
      sources: { stock: [provider("pixabay", 2, 80, 1.2)], archives: [provider("wikimedia", 1, 60, 3.5), provider("met", 1, 80, 0.4), provider("artic", 1, 60, 0.3)] },
      env: { ZUPONA_EARLY_SEARCH: early, ZUPONA_HARVEST: "off", ZUPONA_LANE_WAIT_MS: String(30_000 / speed), ZUPONA_RETRY_BUDGET_MS: String(360_000 / speed) },
    }));
    return { minutes: ((Date.now() - began) * speed) / 60_000, live: { ...live }, said, ...r };
  } finally { await rm(dir, { recursive: true, force: true }); }
}

const off = await film("off"), on = await film("on");
for (const [name, f] of /** @type {[string, any][]} */ ([["before", off], ["early", on]])) console.log(`${name}: ${f.minutes.toFixed(1)} film minutes, ${f.left} searches never asked, live calls ${JSON.stringify(f.live)}\n  ${f.said.join("\n  ")}`);
let same = 0, more = 0, lost = 0, queries = 0;
off.shots.forEach((/** @type {any} */ a, /** @type {number} */ i) => {
  const b = on.shots[i];
  if (JSON.stringify(a.queries) === JSON.stringify(b.queries)) queries += 1;
  if (JSON.stringify(a.candidates) === JSON.stringify(b.candidates)) same += 1;
  else if (a.candidates.every((/** @type {string} */ c) => b.candidates.includes(c))) more += 1;
  else lost += 1;
});
console.log(`${off.shots.length} shots: same searches ${queries}; same candidates in the same order ${same}; the same and more ${more}; missing some ${lost}.`);
