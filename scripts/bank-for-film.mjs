#!/usr/bin/env node
/**
 * D1: the film's own topic bank is full BEFORE its pictures are chosen.
 *   node scripts/bank-for-film.mjs --run run --topic "Hyatt Regency walkway collapse"
 * Finds the bank (index), or makes its seed (a topic pack, a built-in seed, or one auto-made from the script's
 * named entities), harvests with scripts/build-bank.mjs, and checks the gate: >= MIN_PICTURES real pictures
 * (default 40). Under the gate it harvests once more, wider. It never stops a film: it prints what it found.
 */
import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DEFAULT_BANK_BASE_URL, bankIndexUrl, bankManifestUrl, bankSeedFromPack, registerSeed, topicForQuery, topicSeed } from "../engine/src/topic-banks.mjs";
import { installRunBank } from "./run-bank.mjs";
import { autoBankSeed, ownSeed } from "../engine/src/bank-seed-auto.mjs";
import { packFileFor, topicPackForQuery } from "../engine/src/topic-packs.mjs";

export const MIN_PICTURES = 40;
const FRESH_MS = 24 * 3600 * 1000;
/** The in-film refresh never holds a film more than this: run 48519607505 spent 63 min here. The nightly bank-build does the full harvest.
 * 8, not 5 (31 Dec): the refresh downloads for 4 minutes and then uploads; at 5 the upload was cut and nothing new reached the film (Surfside, 163 -> 163). */
export const MAX_REFRESH_MS = 8 * 60 * 1000;
/** A film with NO bank at all (a subject nobody curated) may wait longer: Jeddah Tower run 50332736850 spent the whole 5 min searching (22 Commons candidates, slow LOC) and was stopped before any picture was downloaded or uploaded, so the bank stayed empty. The film runs for hours; 12 min once is cheap. */
export const MAX_FIRST_BANK_MS = 12 * 60 * 1000;
/**
 * Pre-production (S2 in docs/ULTIMATE-MASTER.md): a new story's bank is built in full BEFORE the film chooses pictures. Surfside
 * (run 52595262043, 29 Dec): a bank of 163, the 4-minute refresh asked 2 of 23 sources and was stopped before its 17 new pictures were
 * uploaded (163 -> 163), the nightly "all" build reaches one topic a night (Panama Canal, 30 Dec), and the film showed one picture in
 * 348 same-picture pairs. A bank under `below` that was not built in the last day gets a real harvest here: every source asked,
 * downloads for `minutes`, then the upload. A branch's film builds it too: it reads the bank from its own run folder (run-bank.mjs),
 * and a test film with a 9-minute bank said nothing about what main's film would show (runs 53096661503 and 53099089402, 1 Jan).
 * `below` is 250, not 400 (31 Dec): a stocked topic (Deepwater 354, Teton, Johnstown) keeps the short refresh and waits for nobody;
 * the full harvest is for a thin, new story. Measured on Surfside (bank-build run 52926699406): 160 -> 390 in 13 minutes, of which
 * 188 are the owner's own AI pictures (kept apart, never archive): real photographs 159 -> 200 for the film.
 */
export const DEEP = Object.freeze({ below: 250, minutes: 30, killMs: 42 * 60 * 1000 });
/**
 * Whether this film builds its bank in full first. "Built in the last day" does not excuse a bank under the film's gate: a harvest that
 * was stopped leaves a few pictures with today's date, and the next film would take the short refresh. @param {{ token: boolean, before: number, fresh: boolean, env?: Record<string, string | undefined> }} o */
export const deepHarvest = (o) => { const env = o.env ?? process.env; return o.token && o.before < DEEP.below && (!o.fresh || o.before < MIN_PICTURES) && env.ZUPONA_BANK_DEEP !== "off"; };

/** @param {string} base */
async function readIndex(base) {
  try { const r = await fetch(bankIndexUrl(base)); return r.ok ? await r.json() : null; } catch { return null; }
}
/** @param {any} entry */
const count = (entry) => Number(entry?.photos ?? 0) + Number(entry?.footage ?? 0) || Number(entry?.assets ?? 0);

/**
 * The bank's own pictures of the story: the owner's AI illustrations are not among them. Hyatt (run 53096633338): the index said
 * 400 pictures, 347 were AI illustrations and 53 were of the event, so no harvest was asked for. Pure. @param {any} manifest
 */
export const realCount = (manifest) => (manifest?.assets ?? []).filter((/** @type {any} */ a) => !(a?.aiGenerated || a?.kind === "ai-illustration" || a?.library === "owner")).length;

/** @param {string} base @param {any} entry */
async function readReal(base, entry) {
  try {
    const r = await fetch(bankManifestUrl(entry.id, base));
    const m = r.ok ? await r.json() : null;
    return m?.assets?.length ? realCount(m) : null;
  } catch { return null; }
}

/** GitHub's own identity token for the bank (no stored key); null outside Actions. */
async function oidcToken() {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, tok = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !tok) return null;
  try { const r = await fetch(`${url}&audience=zupona-bank`, { headers: { authorization: `bearer ${tok}` } }); return (await r.json()).value || null; } catch { return null; }
}

/** @param {string[]} args @param {Record<string,string>} env */
const harvest = (args, env, ms = MAX_REFRESH_MS) => new Promise((resolve) => {
  const p = spawn(process.execPath, ["scripts/build-bank.mjs", ...args], { stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, ...env } });
  const timer = setTimeout(() => { console.log(`bank: the in-film refresh stops at ${Math.round(ms / 60000)} min; the nightly build finishes the harvest`); p.kill("SIGTERM"); }, ms);
  p.on("close", (c) => { clearTimeout(timer); resolve(c === 0); }); p.on("error", () => { clearTimeout(timer); resolve(false); });
});

/**
 * @param {{ text?: string, topic?: string, subject?: string, base?: string, min?: number, log?: (s: string) => void, out?: string }} o
 */
export async function ensureTopicBank(o) {
  const log = o.log ?? ((s) => console.log(s));
  const base = o.base || process.env.BANK_BASE_URL || DEFAULT_BANK_BASE_URL;
  const min = o.min ?? MIN_PICTURES;
  const text = String(o.text ?? ""), topic = String(o.topic ?? "");
  // No topic typed: the film's own subject (voice-visuals.mjs filmSubject) names the bank and its seed.
  const named = topic || String(o.subject ?? "").trim();
  const idx = await readIndex(base);
  const found = topicForQuery(idx, topic) ?? topicForQuery(idx, named) ?? topicForQuery(idx, text.slice(0, 600));
  const before = (found ? await readReal(base, found) : null) ?? count(found);
  if (found && before >= min && Date.now() - Date.parse(found.updatedAt ?? 0) < FRESH_MS) {
    log(`bank: ${found.id} has ${before} pictures, fresh (gate ${min}): no harvest needed`);
    return { id: found.id, title: found.title ?? found.id, before, after: before, gate: true, harvested: false };
  }
  /** @type {any} */
  let seed = found ? topicSeed(found.id) : null;
  if (!seed) {
    try {
      const tp = topicPackForQuery(named || text.slice(0, 600));
      if (tp) {
        const dir = new URL("../engine/data/topic-packs/", import.meta.url);
        const names = (await readdir(dir)).filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5));
        const file = packFileFor(names, tp.slug ?? tp.id ?? "");
        if (file) seed = bankSeedFromPack(JSON.parse(await readFile(new URL(`${file}.json`, dir), "utf8")));
      }
    } catch { /* falls to the auto seed */ }
  }
  if (!seed) { seed = autoBankSeed(text, named); if (seed) log(`bank: no pack for this film; seed made from the script: ${seed.title} (${seed.aliases.length} names, ${seed.commonsQueries.length} searches)`); }
  if (!seed) { log("bank: no topic could be named from the script; nothing to harvest"); return { id: found?.id ?? "", before, after: before, gate: before >= min, harvested: false }; }
  const dir = join(o.out ?? "run", "bank-seed");
  await mkdir(dir, { recursive: true });
  // The film's later steps know the story by this (scripts/run-bank.mjs): whose picture to trust, and the topic lock.
  const auto = /** @type {any} */ (seed).auto === true;
  if (auto) { await writeFile(join(o.out ?? "run", "topic-seed.json"), JSON.stringify(ownSeed(seed), null, 1)); registerSeed(ownSeed(seed)); }
  const seedFile = join(dir, `${seed.id}.json`);
  await writeFile(seedFile, JSON.stringify(seed, null, 1));
  const token = await oidcToken();
  const env = token ? { STUDIO_TOKEN: token } : {};
  // The site takes a bank only from main: a branch's film keeps its own in the run folder (scripts/run-bank.mjs) and loses no time asking.
  const taken = Boolean(token) && (process.env.GITHUB_REF ?? "refs/heads/main") === "refs/heads/main";
  const up = [...(taken ? [] : ["--no-upload"]), "--no-owner-library"];
  if (!token) log("bank: no identity token here; harvesting without upload (the film reads it from this run)");
  const fresh = Boolean(found) && Date.now() - Date.parse(found?.updatedAt ?? 0) < FRESH_MS;
  const deep = deepHarvest({ token: Boolean(token), before, fresh });
  log(deep ? `bank: ${seed.id} has ${before} pictures (a new story's bank, under ${DEEP.below}): the full pre-production harvest runs first, every source, up to ${DEEP.minutes} min of downloads, then the film` : `bank: ${seed.id} has ${before} pictures, harvesting (gate ${min})`);
  await harvest(["--seed-file", seedFile, "--topic", seed.id, "--limit", "400", "--minutes", deep ? String(DEEP.minutes) : before === 0 ? "9" : "4", "--base", base, "--out", join(dir, "banks"), ...up], env, deep ? DEEP.killMs : before === 0 ? MAX_FIRST_BANK_MS : MAX_REFRESH_MS);
  // What this run harvested is read from its own folder where the site could not take it (a branch's film, or an upload cut short).
  await installRunBank(o.out ?? "run", { log });
  const entry = topicForQuery(await readIndex(base), seed.id) ?? topicForQuery(await readIndex(base), named || seed.title);
  const after = (entry ? await readReal(base, entry) : null) ?? count(entry);
  if (after < min) log(`bank: only ${after} pictures, under the gate ${min}: the nightly bank-build harvests wider (the film does not wait)`);
  log(`bank: ${seed.id} ${before} -> ${after} pictures; gate ${after >= min ? "passed" : "NOT passed"} (${min})`);
  return { id: seed.id, title: seed.title, before, after, gate: after >= min, harvested: true, deep };
}

async function main() {
  const a = process.argv.slice(2), get = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : ""; };
  const run = get("--run") || "run";
  let text = get("--text");
  if (!text) { try { const u = JSON.parse(await readFile(join(run, "understanding.json"), "utf8")); text = (u.scenes ?? []).map((s) => String(s?.narration ?? s?.text ?? "")).join(" "); } catch { /* none */ } }
  const r = await ensureTopicBank({ text, topic: get("--topic"), out: run, min: Number(get("--min")) || MIN_PICTURES });
  console.log(JSON.stringify(r));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.log("bank: skipped: " + (e?.message ?? e)); });
