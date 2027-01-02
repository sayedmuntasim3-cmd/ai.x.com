// The two judges (render/frame-judge-two.mjs) against the eye verdicts in judge-sets.json, and against the
// 600-pair picture exam (eye-exam.json open set / eye-exam-blind.json locked blind set).
// usage:
//   node docs/missions/pictures10/tools/judge-bench.mjs             # old eye verdicts (judge-sets.json)
//   node docs/missions/pictures10/tools/judge-bench.mjs --check     # format check only (CI)
//   node docs/missions/pictures10/tools/judge-bench.mjs --exam      # judges on the open set (400 pairs)
//   node docs/missions/pictures10/tools/judge-bench.mjs --exam --blind --out run/exam-blind.json
// Models (no key, no quota):
// Read: llama-server -m Qwen3VL-4B-Instruct-Q4_K_M.gguf -c 8192 --jinja
// See:  llama-server -m gemma-4-E4B_q4_0-it.gguf --mmproj gemma-4-E4B-it-mmproj.gguf -c 4096 --image-max-tokens 256 --jinja --reasoning-budget 0
//       (huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf)
// Set ZUPONA_OWN_BRAIN_URL and ZUPONA_JUDGE_SEE_URL to their /v1 addresses.
import { mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { judgeUrls, twoJudges, showsLine, joined, JOINED_FROM } from "../../../../render/frame-judge-two.mjs";
import { smallPicture } from "../../../../render/asset-rank/own-eyes.mjs";
import { frameOf } from "../../../../render/last-look.mjs";

const VARIANTS = ["base", "lines", "strict", "reverse"];
const ONE = "\nAnswer with one word, Yes or No.";
const q = (/** @type {string} */ t, /** @type {number} */ n) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, n).replace(/"/g, "'");
const logit = (/** @type {number} */ p) => { const x = Math.min(0.9999, Math.max(0.0001, p)); return Math.log(x / (1 - x)); };

async function share(base, content) {
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(180_000),
    body: JSON.stringify({ messages: [{ role: "user", content }], temperature: 0, max_tokens: 1, logprobs: true, top_logprobs: 20, chat_template_kwargs: { enable_thinking: false } }),
  });
  if (!res.ok) throw new Error(`judge ${res.status}`);
  const body = await res.json();
  const first = body?.choices?.[0];
  const lp = first?.logprobs?.content?.[0];
  let yes = 0, no = 0;
  for (const t of lp?.top_logprobs ?? []) {
    if (/^\s*yes\b/i.test(t.token)) yes += Math.exp(t.logprob);
    else if (/^\s*no\b/i.test(t.token)) no += Math.exp(t.logprob);
  }
  if (!(yes + no)) throw new Error("the judge gave no yes or no");
  return yes / (yes + no);
}

/** Bench-only variants of the judges' question or order (no film threshold is changed). */
async function askVariant(variant, p, image, urls) {
  const [about, place, era] = ABOUT[p.story];
  if (variant === "base") return twoJudges({ line: p.line, title: p.title, about, place, era }, image, urls);
  if (variant === "lines") {
    const r = await showsLine({ line: p.line, title: p.title, about }, image, urls);
    return r ? { fits: r.shows, why: `lines sum ${Math.round(r.sum * 100) / 100}` } : { fits: null, why: "no record title" };
  }
  if (!String(p.title ?? "").trim()) return { fits: null, why: "no record title" };
  const line = q(p.line, 300), title = q(p.title, 160);
  const hasWhere = [place, era].filter(Boolean).join(", ");
  let rq, sq;
  if (variant === "strict") {
    rq = `A documentary about ${about}${hasWhere ? ` (${hasWhere})` : ""}. The narrator says: "${line}"\nA picture's archive record says: "${title}".\nDoes the record name the particular object or action in these words? Answer No if it only names the same event, place, or story.${ONE}`;
    sq = `The narrator of a documentary about ${about} says: "${line}"\nThe picture's archive record says: "${title}".\nLook at the picture. Does it show the very thing these words are about? Answer No if it only shows the same story or place, a title card, a chart, or a page of text.${ONE}`;
  } else {
    rq = `A documentary about ${about}${hasWhere ? ` (${hasWhere})` : ""}.\nA picture's archive record says: "${title}".\nThe narrator says: "${line}"\nJudging by the record only, is this picture of the right place or thing for these words?${ONE}`;
    sq = `A documentary about ${about}.\nThe picture's archive record says: "${title}".\nThe narrator says: "${line}"\nWould a film editor keep this picture under these words: is it of this story, or does it show the very thing said?${ONE}`;
  }
  const small = await smallPicture(image);
  const [read, see] = await Promise.all([share(urls.read, [{ type: "text", text: rq }]), share(urls.see, [{ type: "image_url", image_url: { url: small } }, { type: "text", text: sq }])]);
  const sum = joined(read, see);
  return { fits: sum >= JOINED_FROM, why: `two judges (${variant}), title ${Math.round(read * 1000) / 10}%, picture ${Math.round(see * 1000) / 10}%` };
}

const ABOUT = {
  "Deepwater Horizon": ["the Deepwater Horizon oil rig disaster", "the Gulf of Mexico, USA", "2010"],
  "Old River": ["the Old River Control Structure on the Mississippi", "Louisiana, USA", "1927 to 2011"],
  Teton: ["the Teton Dam failure", "Idaho, USA", "1976"],
  deepwater: ["the Deepwater Horizon oil rig disaster", "the Gulf of Mexico, USA", "2010"],
  hyatt: ["the Hyatt Regency walkway collapse", "Kansas City, Missouri, USA", "1981"],
  surfside: ["the Champlain Towers South collapse", "Surfside, Florida, USA", "2021"],
  buffalo: ["the Buffalo Creek flood", "West Virginia, USA", "1972"],
  skyway: ["the Sunshine Skyway Bridge collapse", "Tampa Bay, Florida, USA", "1980"],
  johnstown: ["the Johnstown Flood", "Pennsylvania, USA", "1889"],
};
const STORIES = ["deepwater", "hyatt", "surfside", "buffalo", "skyway", "johnstown"];
const LABELS = ["shows", "topic", "wrong", "draw"];
const FAULTS = ["soft", "text", "cartoon", "repeat", "earlylate"];
const PAIR_KEYS = ["id", "story", "line", "picture", "title", "source", "origin", "hard", "label", "faults", "reason"];

/** @param {"open" | "blind"} which */
export function loadExam(which) {
  const name = which === "blind" ? "../eye-exam-blind.json" : "../eye-exam.json";
  return JSON.parse(readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8"));
}

/** Format check of the exam files and the self-check report. Returns a list of faults (empty = good).
 * @param {any} open @param {any} blind @param {any} selfCheck */
export function checkExam(open, blind, selfCheck) {
  const errors = [];
  const err = (/** @type {string} */ m) => errors.push(m);
  if (open?.set !== "open") err("eye-exam.json: set must be open");
  if (blind?.set !== "blind") err("eye-exam-blind.json: set must be blind");
  if (!/nobody may tune/i.test(String(blind?.lock ?? ""))) err("eye-exam-blind.json: lock notice must say nobody may tune on it");
  if (!/open set/i.test(String(open?.lock ?? ""))) err("eye-exam.json: lock notice must say it is the open set");
  const a = Array.isArray(open?.pairs) ? open.pairs : [];
  const b = Array.isArray(blind?.pairs) ? blind.pairs : [];
  if (a.length !== 400) err(`open set has ${a.length} pairs, expected 400`);
  if (b.length !== 200) err(`blind set has ${b.length} pairs, expected 200`);
  const all = [...a, ...b];
  const ids = new Set();
  for (const p of all) {
    for (const k of PAIR_KEYS) if (!(k in p)) err(`${p?.id ?? "?"}: missing ${k}`);
    if (ids.has(p.id)) err(`${p.id}: duplicate id`);
    ids.add(p.id);
    if (!STORIES.includes(p.story)) err(`${p.id}: unknown story ${p.story}`);
    if (typeof p.line !== "string" || p.line.length < 20) err(`${p.id}: line too short`);
    if (typeof p.picture !== "string" || !/^https?:\/\//.test(p.picture)) err(`${p.id}: picture must be an http address`);
    if (!LABELS.includes(p.label)) err(`${p.id}: bad label ${p.label}`);
    if (!Array.isArray(p.faults) || p.faults.some((/** @type {string} */ f) => !FAULTS.includes(f))) err(`${p.id}: bad faults`);
    if (typeof p.reason !== "string" || p.reason.length < 6) err(`${p.id}: reason too short`);
    if (typeof p.hard !== "boolean") err(`${p.id}: hard must be true or false`);
  }
  const seen = new Set(b.map((p) => p.id));
  for (const p of a) if (seen.has(p.id)) err(`${p.id}: in both sets`);
  for (const s of STORIES) {
    const n = all.filter((p) => p.story === s).length;
    if (n !== 100) err(`story ${s} has ${n} pairs, expected 100`);
    const nb = b.filter((p) => p.story === s).length;
    if (nb !== 33 && nb !== 34) err(`blind story ${s} has ${nb} pairs, expected 33 or 34`);
  }
  const hard = all.filter((p) => p.hard === true).length;
  if (hard < 120) err(`only ${hard} hard pairs, expected at least 120`);
  if (typeof blind?.labelledBy !== "string" || !/95/.test(blind.labelledBy)) err("labelledBy must report the self-check result");
  if (!selfCheck || selfCheck.labelled !== 100) err("self-check report must have labelled 100");
  else {
    if (!(selfCheck.agreed >= 0 && selfCheck.agreed <= 100)) err("self-check agreed must be 0..100");
    if (selfCheck.agreementPct !== Math.round((selfCheck.agreed / selfCheck.labelled) * 100)) err("self-check agreementPct does not match agreed/labelled");
    if (!Array.isArray(selfCheck.disagreed) || selfCheck.disagreed.length !== selfCheck.labelled - selfCheck.agreed) err("self-check disagreed list must hold every disagreement");
  }
  return errors;
}

/** @param {any[]} pairs */
export function summarize(pairs) {
  /** @type {Record<string, {right: number, thrown: number, wrong: number, letThrough: number, unread: number}>} */
  const out = {};
  const add = (/** @type {string} */ k, /** @type {string} */ label, /** @type {boolean | null} */ fits) => {
    const c = (out[k] ??= { right: 0, thrown: 0, wrong: 0, letThrough: 0, unread: 0 });
    if (fits === null) { c.unread += 1; return; }
    if (label === "shows") { c.right += 1; if (fits === false) c.thrown += 1; }
    else { c.wrong += 1; if (fits === true) c.letThrough += 1; }
  };
  return { add, out };
}

export function examTableRows(/** @type {any[]} */ results) {
  const { add, out } = summarize(results);
  for (const r of results) {
    add(`story:${r.story}`, r.label, r.fits);
    for (const f of r.faults ?? []) add(`fault:${f}`, r.label, r.fits);
  }
  return out;
}

function runCheck() {
  let open, blind, selfCheck;
  try { open = loadExam("open"); blind = loadExam("blind"); selfCheck = JSON.parse(readFileSync(fileURLToPath(new URL("../eye-exam-selfcheck.json", import.meta.url)), "utf8")); }
  catch (e) { console.error(`exam files cannot be read: ${String(/** @type {any} */ (e)?.message ?? e)}`); process.exit(1); }
  const errors = checkExam(open, blind, selfCheck);
  if (errors.length) { for (const e of errors) console.error(`EXAM: ${e}`); process.exit(1); }
  const all = [...open.pairs, ...blind.pairs];
  const count = (/** @type {string} */ k, /** @type {string} */ v) => all.filter((p) => p[k] === v).length;
  console.log(`exam ok: ${open.pairs.length} open + ${blind.pairs.length} blind = ${all.length} pairs, 100 per story, ${all.filter((p) => p.hard).length} hard`);
  console.log(`labels: ${LABELS.map((l) => `${l} ${count("label", l)}`).join(", ")}`);
  console.log(`faults: ${FAULTS.map((f) => `${f} ${all.filter((p) => p.faults.includes(f)).length}`).join(", ")}`);
  console.log(`self-check: ${selfCheck.agreed}/${selfCheck.labelled} agreed (${selfCheck.agreementPct}%), ${selfCheck.disagreed.length} disagreements removed`);
}

function variantArg() {
  const at = process.argv.indexOf("--variant");
  const v = at > 0 ? process.argv[at + 1] : "base";
  if (!VARIANTS.includes(v)) { console.error(`unknown variant ${v}; use ${VARIANTS.join(", ")}`); process.exit(2); }
  return v;
}

async function runExam() {
  const blindRun = process.argv.includes("--blind");
  const variant = variantArg();
  const exam = loadExam(blindRun ? "blind" : "open");
  const urls = judgeUrls();
  if (!urls) { console.error("set ZUPONA_OWN_BRAIN_URL and ZUPONA_JUDGE_SEE_URL"); process.exit(2); }
  let pairs = exam.pairs;
  const shardAt = process.argv.indexOf("--shard");
  if (shardAt > 0) {
    const [i, n] = String(process.argv[shardAt + 1]).split("/").map(Number);
    if (!(n > 0 && i >= 0 && i < n)) { console.error("bad --shard, use i/n"); process.exit(2); }
    pairs = pairs.filter((_, idx) => idx % n === i);
  }
  const results = [];
  const started = Date.now();
  for (const p of pairs) {
    let said;
    try {
      said = await askVariant(variant, p, await frameOf({ url: p.picture, sourceIn: 0, start: 0, end: 3 }), urls);
    } catch (e) {
      said = { fits: null, why: String(/** @type {any} */ (e)?.message ?? e).slice(0, 120) };
    }
    results.push({ id: p.id, story: p.story, label: p.label, faults: p.faults, fits: said.fits, why: said.why });
  }
  const rows = examTableRows(results);
  const table = (/** @type {string} */ prefix) => Object.entries(rows)
    .filter(([k]) => k.startsWith(prefix))
    .map(([k, c]) => `${k.slice(prefix.length)}: right thrown ${c.thrown}/${c.right} (${c.right ? Math.round((100 * c.thrown) / c.right) : 0}%), wrong let through ${c.letThrough}/${c.wrong} (${c.wrong ? Math.round((100 * c.letThrough) / c.wrong) : 0}%), unread ${c.unread}`);
  console.log(`exam ${exam.set} ${variant}${shardAt > 0 ? ` shard ${process.argv[shardAt + 1]}` : ""}: ${results.length} pairs, ${((Date.now() - started) / 1000 / results.length).toFixed(1)} s a pair`);
  for (const line of [...table("story:"), ...table("fault:")]) console.log(line);
  const outAt = process.argv.indexOf("--out");
  if (outAt > 0 && process.argv[outAt + 1]) {
    mkdirSync(dirname(process.argv[outAt + 1]) || ".", { recursive: true });
    writeFileSync(process.argv[outAt + 1], JSON.stringify({ set: exam.set, variant, ranAt: new Date().toISOString(), results }, null, 1));
  }
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** Merge shard results: --merge <dir> --out-prefix run/exam → run/exam-<set>-<variant>.json + run/exam-summary.json */
function runMerge() {
  const dirAt = process.argv.indexOf("--merge");
  const outAt = process.argv.indexOf("--out-prefix");
  const dir = process.argv[dirAt + 1];
  const prefix = outAt > 0 ? process.argv[outAt + 1] : "run/exam";
  /** @type {Map<string, any>} */
  const groups = new Map();
  for (const file of walk(dir).filter((f) => f.endsWith(".json"))) {
    let d;
    try { d = JSON.parse(readFileSync(file, "utf8")); } catch { continue; }
    if (!d?.set || !Array.isArray(d.results)) continue;
    const key = `${d.set}:${d.variant ?? "base"}`;
    const g = groups.get(key) ?? { set: d.set, variant: d.variant ?? "base", results: [] };
    g.results.push(...d.results);
    groups.set(key, g);
  }
  mkdirSync(prefix.replace(/\/[^/]*$/, "") || ".", { recursive: true });
  /** @type {Record<string, any>} */
  const summary = {};
  for (const [key, g] of [...groups.entries()].sort()) {
    const seen = new Set();
    g.results = g.results.filter((/** @type {any} */ r) => !seen.has(r.id) && seen.add(r.id)).sort((/** @type {any} */ a, /** @type {any} */ b) => String(a.id).localeCompare(String(b.id)));
    const rows = examTableRows(g.results);
    const totals = { right: 0, thrown: 0, wrong: 0, letThrough: 0, unread: 0 };
    // The story rows hold every pair once; the fault rows are the same pairs again, and adding both counted pairs twice.
    for (const [, c] of Object.entries(rows).filter(([k]) => k.startsWith("story:"))) { totals.right += c.right; totals.thrown += c.thrown; totals.wrong += c.wrong; totals.letThrough += c.letThrough; totals.unread += c.unread; }
    const outFile = `${prefix}-${g.set}-${g.variant}.json`;
    writeFileSync(outFile, JSON.stringify({ set: g.set, variant: g.variant, results: g.results }, null, 1));
    summary[key] = { set: g.set, variant: g.variant, pairs: g.results.length, ...totals, mistakes: totals.thrown + totals.letThrough };
    console.log(`MERGE ${key}: ${g.results.length} pairs, right thrown ${totals.thrown}/${totals.right}, wrong let through ${totals.letThrough}/${totals.wrong}, unread ${totals.unread}, mistakes ${totals.thrown + totals.letThrough}`);
  }
  writeFileSync(`${prefix}-summary.json`, JSON.stringify(summary, null, 1));
}

if (process.argv.includes("--check")) { runCheck(); process.exit(0); }
if (process.argv.includes("--merge")) { runMerge(); process.exit(0); }
if (process.argv.includes("--exam")) { await runExam(); process.exit(0); }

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
