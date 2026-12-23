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
import { matchQuestion } from "../render/asset-rank/own-eyes.mjs";
import { loadOwnerIndex } from "../scripts/owner-library-index.mjs";

/**
 * How like its sentence a picture must be. Judged by eye on the empty lines of Old River (23 Dec 2026): at 0.25, on the words of the shot
 * alone, 22 of 50 fitted ("a word for this" got a volcano, "gallon" a filling station). On the whole sentence, at 0.28, inside the film's
 * world and with our eyes' yes, about 12 of 16 did. Fewer pictures, but ones that show the line; the rest keep the old ladder.
 */
export const LINE_FLOOR = 0.28;
/** The part of the library nearest to the film as a whole: a rocket or a filling station is no picture for a river film. */
export const WORLD_SHARE = 0.4;
const LOOKS_A_LINE = 3;

/** Bits that differ between two picture hashes (hex); near-identical takes of one prompt are one picture. @param {string} a @param {string} b */
function apart(a, b) {
  if (!a || a.length !== b.length) return 64;
  let n = 0;
  for (let i = 0; i < a.length; i += 1) for (let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); x; x &= x - 1) n += 1;
  return n;
}

/**
 * An AI-made newspaper, document or plaque is a false record, whatever its label: the replay put a made-up front page about the St. Francis
 * dam under a line on the 1927 flood. One nearer to these than to a plain scene is never offered.
 */
export const RECORD_LOOKS = ["an old newspaper front page with a headline", "a printed document or report page with text", "a memorial plaque with engraved words", "a photograph with a text caption printed on it"];
export const SCENE_LOOK = "a photograph of a place or of people at work";

/** @param {any[]} rows @param {ArrayLike<number>[]} records @param {ArrayLike<number>} scene */
export const withoutRecords = (rows, records, scene) => rows.filter((r) => { const s = dot(r.vector, scene); return records.every((v) => dot(r.vector, v) < s); });

const dot = (/** @type {ArrayLike<number>} */ a, /** @type {ArrayLike<number>} */ b) => { let n = 0; for (let k = 0; k < a.length; k += 1) n += a[k] * b[k]; return n; };

/** The files nearest to all of the film's lines together. @param {any[]} rows @param {ArrayLike<number>[]} vectors @param {number} [share] */
export function filmWorld(rows, vectors, share = WORLD_SHARE) {
  if (!vectors.length) return rows;
  const mean = Array.from({ length: vectors[0].length }, (_, k) => vectors.reduce((n, v) => n + v[k], 0));
  return rows.map((row) => ({ row, near: dot(row.vector, mean) })).sort((a, b) => b.near - a.near).slice(0, Math.ceil(rows.length * share)).map((x) => x.row);
}

/**
 * One checked picture for each line, no picture twice. @param {{ id: string, start: number, end: number, line: string, vector: ArrayLike<number> | null }[]} lines
 * @param {any[]} rows @param {{ look: (question: string, url: string) => Promise<string>, max: number, over?: () => boolean, people?: string[] }} o
 */
export async function pickForLines(lines, rows, o) {
  /** @type {any[]} */
  const out = [], used = [];
  /** @type {Set<string>} */
  const done = new Set();
  const stats = { lines: lines.length, looked: 0, refused: 0, none: 0, notReached: 0 };
  for (const l of lines) {
    // One picture a sentence: the second and third best of the replay were mostly wrong.
    if (!l.vector || done.has(l.line) || claimsFact(l.line, o.people ?? [])) { stats.none += 1; continue; }
    if (out.length >= o.max || o.over?.()) { stats.notReached += 1; continue; }
    // Stills only: a clip needs its own download path in the renderer.
    const hits = searchIndex(rows, l.vector, { floor: LINE_FLOOR, top: 60 })
      .filter((h) => !h.video && !used.some((u) => u.id === h.id || apart(u.phash, h.row.phash) <= 6)).slice(0, LOOKS_A_LINE);
    let got = null;
    for (const h of hits) {
      stats.looked += 1;
      const said = await o.look(matchQuestion(l.line), thumbUrl(h.id)).catch(() => "");
      if (/^\W*yes\b/i.test(said)) { got = { h, sees: said.replace(/^\W*yes\W*/i, "").trim() }; break; }
      stats.refused += 1;
    }
    if (!got) { stats.none += 1; continue; }
    used.push(got.h.row);
    done.add(l.line);
    out.push({ url: thumbUrl(got.h.id, 1920), still: true, title: got.sees || "Illustration", source: "topic-bank", origin: "owner-library", sourcePageUrl: `https://drive.google.com/file/d/${got.h.id}/view`,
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

/** @param {{ run: string, look: ((question: string, url: string) => Promise<string>) | null, log?: (s: string) => void, minutes?: number, people?: string[] }} o */
export async function libraryForLines(o) {
  const log = o.log ?? (() => {});
  if (!o.look) { log("Owner library: no eyes in this job to check a picture against its line, so none is offered."); return null; }
  const media = JSON.parse(await readFile(join(o.run, "media-C1.json"), "utf8"));
  const shots = media.shots ?? [];
  const empty = shots.filter((/** @type {any} */ s) => !s.pick && String(s.sentence || s.heard || "").trim())
    .map((/** @type {any} */ s) => ({ id: String(s.id), start: Number(s.start), end: Number(s.end), line: String(s.sentence || s.heard).trim() }));
  if (!empty.length) { log("Owner library: every shot already has a picture."); return null; }
  const index = await loadOwnerIndex();
  const texts = [...new Set(shots.map((/** @type {any} */ s) => String(s.sentence || s.heard || "").trim()).filter(Boolean))];
  const said = await lineVectors([...texts, ...RECORD_LOOKS, SCENE_LOOK], join(o.run, ".owner-index"));
  if (said.model !== index.model) throw new Error(`the index was made with ${index.model}, the lines with ${said.model}`);
  const extra = said.vectors.splice(texts.length);
  const rows = withoutRecords(filmWorld(index.rows, said.vectors), extra.slice(0, -1), extra[extra.length - 1]);
  const ends = Date.now() + (o.minutes ?? 8) * 60_000;
  const { list, stats } = await pickForLines(empty.map((/** @type {any} */ l) => ({ ...l, vector: said.vectors[texts.indexOf(l.line)] ?? null })), rows,
    { look: o.look, people: o.people, max: Math.floor(shots.length * STRATEGY_RULE.aiShareMax), over: () => Date.now() > ends });
  const file = join(o.run, "topic-bank-ai.json");
  const old = await readFile(file, "utf8").then(JSON.parse, () => []);
  await writeFile(file, JSON.stringify([...list, ...old.filter((/** @type {any} */ e) => !e.for)], null, 1));
  log(`Owner library: ${index.rows.length} files searched for ${stats.lines} line(s) no archive could show; ${list.length} got a picture our eyes accept, ${stats.none} none, ${stats.notReached} not reached (${stats.looked} looks, ${stats.refused} refused).`);
  return { list, stats };
}
