#!/usr/bin/env node
/**
 * Look once at every AI illustration of the banks with our own eyes and keep the answers as data, so that no film has to.
 *   ZUPONA_OWN_VISION_URL=http://127.0.0.1:8091/v1 node local/ai-pool-looks.mjs [--topics hyatt-regency-walkway]  [--part 1/2] [--out engine/data/ai-pool-looks.json]
 * Answers already in the file are kept; only new pictures are looked at. The question is the film's own (VET_QUESTION).
 */
import { readFile, writeFile } from "node:fs/promises";
import { aiCandidates, parseVet, VET_QUESTION } from "../engine/src/ai-pool.mjs";
import { bankIndexUrl, bankManifestUrl, bankMediaResult } from "../engine/src/topic-banks.mjs";
import { eyesPool } from "../render/eyes-pool.mjs";
import { OWN_EYES } from "../render/asset-rank/own-eyes.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const out = arg("--out", "engine/data/ai-pool-looks.json");
/** @type {Record<string, string>} */
const looks = await readFile(out, "utf8").then((t) => JSON.parse(t).looks ?? {}, () => ({}));
const wanted = arg("--topics", "").split(",").filter(Boolean);
const topics = wanted.length ? wanted : ((await (await fetch(bankIndexUrl())).json()).topics ?? []).map((/** @type {any} */ t) => t.id);
const pool = eyesPool(process.env, { order: ["own"], log: console.log });
const save = () => writeFile(out, JSON.stringify({ model: OWN_EYES, question: VET_QUESTION, looks }, null, 1) + "\n");
const [part, parts] = arg("--part", "1/1").split("/").map(Number);
let asked = 0, failed = 0, n = 0;
for (const topic of topics) {
  const res = await fetch(bankManifestUrl(topic));
  if (!res.ok) continue;
  for (const c of aiCandidates(topic, [{ topic, manifest: await res.json() }])) {
    if (n++ % parts !== part - 1 || looks[c.asset.id]) continue;
    try { looks[c.asset.id] = (await pool.look(VET_QUESTION, String(bankMediaResult(c.asset, { topic }).mediaUrl ?? ""))).replace(/\s+/g, " ").trim().slice(0, 90); asked += 1; }
    catch (e) { failed += 1; if (failed > 5 && !asked) throw e; }
    if (asked % 10 === 0) await save();
  }
}
await save();
const all = Object.values(looks);
console.log(`${all.length} AI pictures looked at (${asked} now, ${failed} failed); ${all.filter((t) => parseVet(t).ok).length} show a scene for this niche.`);
