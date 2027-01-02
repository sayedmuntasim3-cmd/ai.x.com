/**
 * Which of the owner's library files do films pick or nearly pick? Only those are worth a second, bigger pair of eyes
 * (scripts/library-catalog.mjs recaption). Every narration line the repo holds (shot scripts, the Key Bridge fixture, timelines given
 * with --timeline) and, for the other films we make, the dated and causal sentences of their fact packs, run through the film's own
 * rules (local/library-lines.mjs pickForLines: the thing named, the line's category, nearness to the line); the nearest TOP files of
 * each line go on the list. The old caption's own words are not used to drop a file: they are what is being replaced.
 *
 *   ZUPONA_PYTHON=python3 node scripts/library-recaption-list.mjs [--top 12] [--timeline a.json,b.json] [--out engine/data/library-recaption-ids.json]
 */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs, promisify } from "node:util";
import { LINE_FLOOR, RECORD_LOOKS, SCENE_LOOK, libraryNearFilm, withoutRecords } from "../local/library-lines.mjs";
import { searchIndex } from "../engine/src/owner-index.mjs";
import { THING_PROMPTS, filmThings, thingFits, thingOf } from "../engine/src/owner-choice.mjs";
import { catalogById, rankScore, withCatalog } from "../engine/src/owner-catalog.mjs";
import { categoryBonus, categoryFits, lineCategory } from "../engine/src/owner-category.mjs";
import { loadOwnerIndex } from "./owner-library-index.mjs";

const json = async (/** @type {string} */ f) => JSON.parse(await readFile(f, "utf8"));
const sentences = (/** @type {string} */ t) => String(t).split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 4);

const { values: a } = parseArgs({ options: { top: { type: "string", default: "12" }, timeline: { type: "string", default: "" }, out: { type: "string", default: join("engine", "data", "library-recaption-ids.json") } } });

/** @type {{ topic: string, lines: string[] }[]} */
const films = [];
const scripted = new Set();
for (const f of await readdir(join("engine", "data", "shot-scripts"))) {
  const s = await json(join("engine", "data", "shot-scripts", f));
  scripted.add(f);
  films.push({ topic: s.title, lines: s.beats.flatMap((/** @type {any} */ b) => sentences(b.text)) });
}
for (const f of await readdir(join("engine", "data", "fact-packs"))) {
  if (scripted.has(f)) continue;
  const p = await json(join("engine", "data", "fact-packs", f));
  films.push({ topic: p.subject, lines: [...(p.timeline ?? []), ...(p.causeChain ?? [])].flatMap((x) => sentences(x.text)).filter((l) => l.length < 260).slice(0, 80) });
}
films.push({ topic: "Francis Scott Key Bridge collapse", lines: sentences(await readFile(join("render", "fixtures", "thumbs", "keybridge", "narration.txt"), "utf8")) });
for (const f of a.timeline.split(",").filter(Boolean)) {
  const t = await json(f);
  films.push({ topic: String(t.video.find((/** @type {any} */ v) => v.filmTopic)?.filmTopic ?? ""), lines: sentences(t.captions.map((/** @type {any} */ c) => c.text).join(" ")) });
}

const dir = await mkdtemp(join(tmpdir(), "recaption-"));
await mkdir(dir, { recursive: true });
const whole = [...new Set(films.flatMap((f) => f.lines))];
await writeFile(join(dir, "lines.json"), JSON.stringify({ texts: [...whole, ...THING_PROMPTS, ...RECORD_LOOKS, SCENE_LOOK], images: [], cache: dir, vectors: true, budget_seconds: 600 }));
await promisify(execFile)(process.env.ZUPONA_PYTHON ?? "python3", [join("render", "asset-rank", "rank.py"), "score", join(dir, "lines.json"), join(dir, "answer.json")], { maxBuffer: 64e6, timeout: 900_000 });
const said = await json(join(dir, "answer.json")), index = await loadOwnerIndex();
if (said.model !== index.model) throw new Error(`the index was made with ${index.model}, the lines with ${said.model}`);
const vectors = said.textVectors, extra = vectors.splice(whole.length), things = extra.slice(0, THING_PROMPTS.length);
const catalog = await json(join("engine", "data", "owner-library-catalog.json"));
const graded = withCatalog(index.rows, catalogById(catalog));
const all = withoutRecords(graded.rows.filter((/** @type {any} */ r) => r.ai), extra.slice(THING_PROMPTS.length, -1), extra[extra.length - 1]).map((/** @type {any} */ r) => ({ ...r, thing: thingOf(r.vector, things) }));

const top = Number(a.top), /** @type {Map<string, number>} */ times = new Map();
let asked = 0;
for (const f of films) {
  const vec = f.lines.map((l) => vectors[whole.indexOf(l)]);
  const rows = libraryNearFilm(all, vec), film = filmThings(f.topic, f.lines);
  f.lines.forEach((line, i) => {
    const want = lineCategory(line, f.topic);
    const fits = rows.filter((r) => film.has(r.thing) && thingFits(r.thing, line, f.topic) && (!r.domain || categoryFits(r, want)));
    if (!fits.length) return;
    asked += 1;
    const score = (/** @type {any} */ h) => rankScore(h, 0.02) + (h.row.domain ? categoryBonus(h.row, want) : 0);
    for (const h of searchIndex(fits, vec[i], { floor: LINE_FLOOR, top: 60 }).sort((x, y) => score(y) - score(x)).slice(0, top)) times.set(h.id, (times.get(h.id) ?? 0) + 1);
  });
}
// Asked for by most lines first: if a run is cut short, the files films want most are done.
const ids = [...times].sort((x, y) => y[1] - x[1]).map(([id]) => id);
await writeFile(a.out, JSON.stringify({ made: new Date().toISOString(), films: films.length, lines: whole.length, top, ids }).replace(/","/g, '",\n"'));
console.log(`library-recaption-list: ${films.length} films, ${whole.length} lines, ${asked} with a candidate, ${ids.length} files (of ${graded.rows.length} usable).`);
