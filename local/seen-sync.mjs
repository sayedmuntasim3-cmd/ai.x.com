/**
 * W10b run step: after the eyes chose the pictures, caption them (free eyes, cached per picture id in
 * seen-cache.json), stamp the shots and re-measure picture sync on what the pictures show.
 * Writes film.sync.json (basis "seen+tags+brief") and media-C*.json rows keep their new `seen`. Never stops a film.
 */
import { existsSync } from "node:fs";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { seenSync } from "../engine/src/shot-seen.mjs";

/** @param {string} p @param {any} fb */
const readJson = async (p, fb) => { try { return JSON.parse(await readFile(p, "utf8")); } catch { return fb; } };

/** @param {{ run: string, look: ((q: string, url: string) => Promise<string>) | null, log?: (s: string) => void }} o */
export async function seenSyncRun(o) {
  const log = o.log ?? (() => {});
  const shotsDoc = await readJson(join(o.run, "shots.json"), null);
  const words = await readJson(join(o.run, "words.json"), null);
  if (!Array.isArray(shotsDoc?.shots) || !words) { log("Picture sync on what is seen: shots.json or words.json missing; skipped."); return null; }
  const files = (await readdir(o.run)).filter((f) => /^media-C\d+\.json$/.test(f)).sort();
  /** @type {{ file: string, doc: any }[]} */
  const docs = [];
  for (const f of files) { const doc = await readJson(join(o.run, f), null); if (Array.isArray(doc?.shots)) docs.push({ file: f, doc }); }
  const rows = docs.flatMap((d) => d.doc.shots);
  const cachePath = join(o.run, "seen-cache.json");
  const cache = existsSync(cachePath) ? await readJson(cachePath, {}) : {};
  const before = (await readJson(join(o.run, "film.sync.json"), null))?.accuracy ?? null;
  const r = await seenSync({ shots: shotsDoc.shots, rows, words, look: o.look, cache });
  await writeFile(cachePath, JSON.stringify(cache, null, 1));
  for (const d of docs) await writeFile(join(o.run, d.file), JSON.stringify(d.doc, null, 1));
  await writeFile(join(o.run, "film.sync.json"), JSON.stringify({ ...r, accuracyBeforeEyes: before, items: r.items.slice(0, 400) }, null, 1));
  log(`Picture sync on what is seen: ${r.accuracy === null ? "n/a" : Math.round(r.accuracy * 1000) / 10}% (${r.basis}; before ${before === null ? "n/a" : Math.round(before * 1000) / 10}%); ${r.captions.captioned} new caption(s), ${r.captions.cached} cached, ${r.captions.failed} failed.`);
  return r;
}
