#!/usr/bin/env node
/**
 * A re-make from a saved edit pack has no picture planning step, so its run folder held no topic-bank.json and no topic-lock.json: the
 * renderer then had no bank to fill empty shots from, and a Champlain film rendered 54 of 84 shots as plain text cards (run 49092343416),
 * while the same film's first plan (run 49080082278, bank 158 pictures) had 3 of 110. This writes the same two files the first run wrote
 * (local/voice-film.mjs): the topic's picture list from the bank (real pictures only) and the topic lock with the pack's map point.
 *   node scripts/run-bank-and-lock.mjs --topic "<film topic>" --out run
 */
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { assetOnTopic, bankClipList, bankFillList, bankIndexUrl, bankManifestUrl, topicForQuery } from "../engine/src/topic-banks.mjs";
import { packFileFor, topicPackForQuery } from "../engine/src/topic-packs.mjs";
import { autoBankSeed } from "../engine/src/bank-seed-auto.mjs";
import { topicLockFor } from "../engine/src/topic-lock.mjs";
import { PACK_MECH } from "../render/graphics/pack-mechanism.mjs";

/**
 * @param {{ topic: string, out: string, harvest?: boolean, fetch?: typeof fetch, log?: (l: string) => void }} o
 * @returns {Promise<{ bank: number, lock: boolean, pack: string | null }>}
 */
export async function writeBankAndLock(o) {
  const log = o.log ?? ((l) => console.log(l));
  const f = o.fetch ?? fetch;
  let topic = String(o.topic ?? "").trim();
  await mkdir(o.out, { recursive: true });
  // No topic typed: the subject the first run named (run/bank-gate.json is not here in a re-make), else the film's own words
  // (run/words.json, written from the edit pack) give the same subject, so the re-make reads the same bank as the first run.
  /** @type {string} */
  let words = "";
  if (!topic) {
    try { words = String(JSON.parse(await readFile(join(o.out, "words.json"), "utf8"))?.text ?? ""); } catch { words = ""; }
    const seed = autoBankSeed(words);
    topic = seed?.title ?? "";
    if (topic) log(`run bank: no topic typed; the film's own words name it "${topic}"`);
  }
  if (!topic) { log("run bank: no topic, nothing written"); return { bank: 0, lock: false, pack: null }; }
  let pack = null, lockSource = null;
  // A pack file that the pack index does not list (champlain-towers.json) is still the topic's pack when its name is in the topic's words;
  // a daily/owner label ("07-champlain-towers-surfside") names the topic with hyphens and a number.
  try {
    const dir = new URL("../engine/data/topic-packs/", import.meta.url);
    const words = ` ${topic.toLowerCase().replace(/^\d+[-_ ]+/, "").replace(/[-_]+/g, " ")} `;
    const names = (await readdir(dir)).filter((n) => n.endsWith(".json") && n !== "index.json").map((n) => n.slice(0, -5)).sort((a, b) => b.length - a.length);
    const hit = names.find((n) => words.includes(n.replace(/-/g, " ")));
    if (hit) pack = JSON.parse(await readFile(new URL(`${hit}.json`, dir), "utf8"));
  } catch { pack = null; }
  const tp = pack ? null : (topicPackForQuery(topic) ?? topicPackForQuery(topic.replace(/^\d+[-_ ]+/, "").replace(/[-_]+/g, " ")));
  if (tp) {
    try {
      const dir = new URL("../engine/data/topic-packs/", import.meta.url);
      const names = (await readdir(dir)).filter((n) => n.endsWith(".json") && n !== "index.json").map((n) => n.slice(0, -5));
      const file = packFileFor(names, String(tp.slug));
      if (file) pack = JSON.parse(await readFile(new URL(`${file}.json`, dir), "utf8"));
    } catch { pack = null; }
    if (!pack) lockSource = { title: tp.name, shotScript: { aliases: tp.aliases ?? [] } };
  }
  const lock = topicLockFor(pack ?? lockSource, PACK_MECH, topic);
  const mp = /** @type {any} */ (pack)?.mapPoint;
  const mapPoint = mp && Number.isFinite(Number(mp.lat)) && Number.isFinite(Number(mp.lon)) && (Number(mp.lat) !== 0 || Number(mp.lon) !== 0) ? { label: String(mp.label ?? ""), lat: Number(mp.lat), lon: Number(mp.lon) } : null;
  if (lock) await writeFile(join(o.out, "topic-lock.json"), JSON.stringify(mapPoint ? { ...lock, mapPoint } : lock, null, 1));
  let bank = 0;
  try {
    let idx = await (await f(bankIndexUrl())).json();
    let bt = topicForQuery(idx, topic) ?? (words ? topicForQuery(idx, words.slice(0, 30000)) : null);
    // A film with no topic and no bank yet (the first run's own harvest did not land, or this is the first re-make): harvest it now,
    // inside bank-for-film's fixed time budget, then read the index again.
    if (!bt && words && o.harvest) {
      try {
        const { ensureTopicBank } = await import("./bank-for-film.mjs");
        await ensureTopicBank({ text: words, subject: topic, out: o.out, log });
        idx = await (await f(bankIndexUrl())).json();
        bt = topicForQuery(idx, topic) ?? topicForQuery(idx, words.slice(0, 30000));
      } catch (e) { log("run bank: harvest skipped: " + (/** @type {any} */ (e)?.message ?? e)); }
    }
    if (bt) {
      const man = await (await f(bankManifestUrl(bt.id))).json();
      const assets = (Array.isArray(man?.assets) ? man.assets : []).filter((/** @type {any} */ a) => assetOnTopic(a, bt.id) && a?.aiGenerated !== true && a?.kind !== "ai-illustration");
      // The film's own words decide whether another structure of the story is offered at all.
      let said = words;
      if (!said) { try { said = String(JSON.parse(await readFile(join(o.out, "words.json"), "utf8"))?.text ?? ""); } catch { said = ""; } }
      const list = bankFillList(assets, bt.id, said);
      await writeFile(join(o.out, "topic-bank.json"), JSON.stringify(list, null, 1));
      await writeFile(join(o.out, "topic-clips.json"), JSON.stringify(bankClipList(assets, bt.id), null, 1));
      bank = list.length;
    }
  } catch (e) { log("run bank: bank list skipped: " + (/** @type {any} */ (e)?.message ?? e)); }
  log(`run bank: ${bank} bank picture(s), topic lock ${lock ? "written" : "none"}${pack ? `, pack ${pack.slug}` : ""}`);
  return { bank, lock: Boolean(lock), pack: pack ? String(pack.slug) : null };
}

async function main() {
  const a = process.argv.slice(2), get = (/** @type {string} */ k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : ""; };
  await writeBankAndLock({ topic: get("--topic"), out: get("--out") || "run", harvest: true });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => console.log("run bank: skipped: " + (e?.message ?? e)));
