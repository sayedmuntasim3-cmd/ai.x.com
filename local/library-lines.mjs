/**
 * The owner's library for the lines no archive could show. Before 23 Dec 2026 such a shot became a word card, and the photo-poor step
 * then put the least used bank photo on it without reading the line (143 shots of Old River run 51360071052); the owner's 12,369
 * pictures were never reached. Here each empty shot's line searches the whole index (engine/src/owner-index.mjs), our own eyes check
 * the best few against the line, and what they accept goes to topic-bank-ai.json with the time it belongs to. photo-poor.mjs keeps its
 * own rules on top: at most 30 % of the film, the chip "Illustration", and never on a line that claims a person or a loss.
 */
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { searchIndex, thumbUrl } from "../engine/src/owner-index.mjs";
import { OWNER_LICENCE } from "../engine/src/owner-library.mjs";
import { STRATEGY_RULE, claimsFact } from "../engine/src/photo-poor.mjs";
import { judgePicture } from "../render/critic.mjs";
import { loadOwnerIndex } from "../scripts/owner-library-index.mjs";

/** A picture under this likeness to its line is not offered (rerank.mjs holds free archives to the same floor). */
export const LINE_FLOOR = 0.25;
const LOOKS_A_LINE = 3;

/** Bits that differ between two picture hashes (hex); near-identical takes of one prompt are one picture. @param {string} a @param {string} b */
function apart(a, b) {
  if (!a || a.length !== b.length) return 64;
  let n = 0;
  for (let i = 0; i < a.length; i += 1) for (let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); x; x &= x - 1) n += 1;
  return n;
}

/**
 * One checked picture for each line, no picture twice. @param {{ id: string, start: number, end: number, line: string, vector: ArrayLike<number> | null }[]} lines
 * @param {any[]} rows @param {{ look: (question: string, url: string) => Promise<string>, max: number, over?: () => boolean, people?: string[], world?: any }} o
 */
export async function pickForLines(lines, rows, o) {
  /** @type {any[]} */
  const out = [], used = [];
  const stats = { lines: lines.length, looked: 0, refused: 0, none: 0, notReached: 0 };
  for (const l of lines) {
    if (!l.vector || claimsFact(l.line, o.people ?? [])) { stats.none += 1; continue; }
    if (out.length >= o.max || o.over?.()) { stats.notReached += 1; continue; }
    // Stills only: a clip needs its own download path in the renderer.
    const hits = searchIndex(rows, l.vector, { floor: LINE_FLOOR, top: 60 })
      .filter((h) => !h.video && !used.some((u) => u.id === h.id || apart(u.phash, h.row.phash) <= 6)).slice(0, LOOKS_A_LINE);
    let got = null;
    for (const h of hits) {
      stats.looked += 1;
      const v = await judgePicture(o.look, { sentence: l.line, imageUrl: thumbUrl(h.id), world: o.world });
      if (v.fits === true) { got = { h, v }; break; }
      stats.refused += 1;
    }
    if (!got) { stats.none += 1; continue; }
    used.push(got.h.row);
    out.push({ url: thumbUrl(got.h.id, 1920), still: true, title: got.v.sees || "Illustration", source: "topic-bank", origin: "owner-library", sourcePageUrl: `https://drive.google.com/file/d/${got.h.id}/view`,
      licence: OWNER_LICENCE, kind: got.h.kind, aiGenerated: true, sim: Math.round(got.h.sim * 1000) / 1000, for: { id: l.id, start: l.start, end: l.end } });
  }
  return { list: out, stats };
}

/** The lines' vectors from the model the index was made with (rank.py). @param {string[]} texts @param {string} dir */
async function lineVectors(texts, dir) {
  await mkdir(dir, { recursive: true });
  const req = join(dir, "lines.json"), ans = join(dir, "lines.answer.json");
  await writeFile(req, JSON.stringify({ texts, images: [], cache: dir, vectors: true, budget_seconds: 240 }));
  await promisify(execFile)(process.env.ZUPONA_PYTHON ?? "python3", [join("render", "asset-rank", "rank.py"), "score", req, ans], { maxBuffer: 64e6, timeout: 400_000 });
  const a = JSON.parse(await readFile(ans, "utf8"));
  return { model: a.model, vectors: a.textVectors };
}

/** @param {{ run: string, look: ((question: string, url: string) => Promise<string>) | null, log?: (s: string) => void, minutes?: number, people?: string[], world?: any }} o */
export async function libraryForLines(o) {
  const log = o.log ?? (() => {});
  if (!o.look) { log("Owner library: no eyes in this job to check a picture against its line, so none is offered."); return null; }
  const media = JSON.parse(await readFile(join(o.run, "media-C1.json"), "utf8"));
  const shots = media.shots ?? [];
  const empty = shots.filter((/** @type {any} */ s) => !s.pick && String(s.sentence || s.heard || "").trim())
    .map((/** @type {any} */ s) => ({ id: String(s.id), start: Number(s.start), end: Number(s.end), line: String(s.heard || s.sentence).trim() }));
  if (!empty.length) { log("Owner library: every shot already has a picture."); return null; }
  const index = await loadOwnerIndex();
  const said = await lineVectors(empty.map((/** @type {any} */ l) => l.line), join(o.run, ".owner-index"));
  if (said.model !== index.model) throw new Error(`the index was made with ${index.model}, the lines with ${said.model}`);
  const ends = Date.now() + (o.minutes ?? 8) * 60_000;
  const { list, stats } = await pickForLines(empty.map((/** @type {any} */ l, /** @type {number} */ i) => ({ ...l, vector: said.vectors[i] })), index.rows,
    { look: o.look, people: o.people, world: o.world, max: Math.floor(shots.length * STRATEGY_RULE.aiShareMax), over: () => Date.now() > ends });
  const file = join(o.run, "topic-bank-ai.json");
  const old = await readFile(file, "utf8").then(JSON.parse, () => []);
  await writeFile(file, JSON.stringify([...list, ...old.filter((/** @type {any} */ e) => !e.for)], null, 1));
  log(`Owner library: ${index.rows.length} files searched for ${stats.lines} line(s) no archive could show; ${list.length} got a picture our eyes accept, ${stats.none} none, ${stats.notReached} not reached (${stats.looked} looks, ${stats.refused} refused).`);
  return { list, stats };
}
