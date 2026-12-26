/**
 * Which bank picture fits which empty line (engine/src/bank-lines.mjs), written to topic-bank-lines.json for the renderer. Run after the eyes
 * have chosen. OpenCLIP (render/asset-rank/rank.py) on this machine; nothing outside is asked.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { bankOptions, offeredTo } from "../engine/src/bank-lines.mjs";

const json = async (/** @type {string} */ f, /** @type {any} */ none) => readFile(f, "utf8").then(JSON.parse, (e) => { if (none === undefined) throw e; return none; });

/**
 * Every shot with words, with the words of its whole sentence: an empty shot needs a picture, and so does a second showing of one
 * (render/fresh-pictures.mjs). @param {any[]} shots
 */
export const askedLines = (shots) => (shots ?? []).filter((s) => String(s.sentence || s.heard || "").trim())
  .map((s) => ({ id: String(s.id), start: Number(s.start), end: Number(s.end), line: String(s.sentence || s.heard).trim() }));

/** @param {any} req @returns {Promise<any>} */
async function rank(req) {
  const dir = await mkdtemp(join(tmpdir(), "bank-lines-"));
  await writeFile(join(dir, "req.json"), JSON.stringify(req));
  const python = process.env.ZUPONA_RANK_PYTHON ?? process.env.ZUPONA_PYTHON ?? "python3";
  await promisify(execFile)(python, [fileURLToPath(new URL("../render/asset-rank/rank.py", import.meta.url)), "score", join(dir, "req.json"), join(dir, "ans.json")], { maxBuffer: 1 << 26, timeout: 600_000 });
  return json(join(dir, "ans.json"));
}

/** @param {{ run: string, log?: (s: string) => void, rank?: (req: any) => Promise<any> }} o */
export async function bankLinesRun(o) {
  const log = o.log ?? (() => {});
  const bank = (await json(join(o.run, "topic-bank.json"), [])).filter((/** @type {any} */ e) => e?.url && e.still !== false && e.aiGenerated !== true && !e.says);
  const lines = askedLines((await json(join(o.run, "media-C1.json"))).shots);
  if (!bank.length || !lines.length) { log(`Bank by line: nothing to do (${bank.length} bank picture(s), ${lines.length} line(s) of the film).`); return null; }
  const said = [...new Set(lines.map((l) => l.line))];
  const told = bank.map((/** @type {any} */ e) => `${e.title ?? ""}. ${e.caption ?? ""}`.slice(0, 240));
  const a = await (o.rank ?? rank)({ texts: [...said, ...told], images: bank.map((/** @type {any} */ e, /** @type {number} */ i) => ({ id: String(i), url: e.url })),
    cache: process.env.ZUPONA_RANK_CACHE || undefined, vectors: true, fetch_workers: 6, fetch_budget_seconds: 120, budget_seconds: 300 });
  const shown = bank.map((/** @type {any} */ _, /** @type {number} */ i) => a.vectors?.[String(i)] ?? null);
  const seen = shown.filter(Boolean).length;
  if (!seen) throw new Error(`none of the ${bank.length} bank pictures could be opened`);
  const options = bankOptions({ line: a.textVectors.slice(0, said.length), shown, told: a.textVectors.slice(said.length) });
  const out = lines.map((l) => ({ ...l, options: options[said.indexOf(l.line)].filter((x) => offeredTo(bank[x.picture], l.line)).map((x) => ({ url: bank[x.picture].url, score: x.score })) })).filter((l) => l.options.length);
  await writeFile(join(o.run, "topic-bank-lines.json"), JSON.stringify(out, null, 1));
  log(`Bank by line: ${out.length} of ${lines.length} line(s) of the film have a real bank picture that fits (${seen} of ${bank.length} pictures looked at).`);
  return out;
}

// The film workflow picks its pictures in a step of its own (render/asset-rank/rerank.mjs), not through local/voice-film.mjs: it calls this file.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf("--run");
  if (at < 0 || !process.argv[at + 1]) { console.error("Usage: node local/bank-lines.mjs --run <run folder>"); process.exit(2); }
  bankLinesRun({ run: process.argv[at + 1], log: (line) => console.log("- " + line) })
    .catch((e) => { console.log(`! The bank could not be matched to the lines (${String(e?.message ?? e).slice(-300)}); the repair fills them.`); process.exitCode = 1; });
}
