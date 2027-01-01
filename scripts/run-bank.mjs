/**
 * The bank a film harvested for itself, read from its own run folder.
 *
 * The site takes a bank only from main's films, and an upload can be cut short: a film on a branch about a story nobody prepared
 * harvested for twelve minutes and then saw none of it. The address of a bank picture stays the site's; where the run folder has that
 * very file, it is read from there, and the site's index is completed with this run's own bank. Loaded with `node --import`, it does
 * the same for every step that reads pictures (.github/workflows/voice-film.yml).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { bankIndexEntry, registerSeed } from "../engine/src/topic-banks.mjs";

const PICTURE = /\/api\/banks\/([a-z0-9-]+)\/(?:files\/)?([A-Za-z0-9._-]+)$/;
const json = (/** @type {string} */ f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const TYPES = /** @type {Record<string, string>} */ ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", webm: "video/webm", ogv: "video/ogg" });

/** The run folder's own copy of a bank picture, or "". @param {unknown} url @param {string} [run] */
export function runBankFile(url, run = "run") {
  const m = PICTURE.exec(String(url ?? "").split(/[?#]/)[0]);
  const file = m ? join(run, "bank-seed", "banks", m[1], "files", m[2]) : "";
  return file && existsSync(file) ? file : "";
}

/**
 * The site's index with this run's own bank in it, when that bank holds more than the site's. Pure.
 * @param {any} index @param {any} manifest @param {any} seed
 */
export function withRunBank(index, manifest, seed) {
  const topics = [...(index?.topics ?? [])], at = topics.findIndex((t) => t.id === manifest.topic);
  const entry = bankIndexEntry({ id: manifest.topic, title: manifest.title, aliases: manifest.aliases ?? seed?.aliases ?? [], year: manifest.year, place: manifest.place }, manifest.assets, manifest.builtAt);
  if (at >= 0 && Number(topics[at].assets ?? 0) >= manifest.assets.length) return index;
  if (at >= 0) topics[at] = entry; else topics.push(entry);
  return { ...(index ?? { version: 1 }), topics };
}

/** @param {string} run @param {{ log?: (s: string) => void }} [o] @returns {Promise<boolean>} whether this run has a bank of its own */
export async function installRunBank(run = "run", o = {}) {
  const seed = json(join(run, "topic-seed.json"));
  if (!seed) return false;
  registerSeed(seed);
  const manifest = json(join(run, "bank-seed", "banks", seed.id, "manifest.json"));
  if (!manifest?.assets?.length) return false;
  const g = /** @type {any} */ (globalThis);
  if (g.__zuponaRunBank === run) return true;
  g.__zuponaRunBank = run;
  const site = globalThis.fetch;
  /** @type {Promise<boolean> | null} */ let ours = null;
  const index = async (/** @type {any} */ input, /** @type {any} */ init) => {
    const res = await site(input, init).catch(() => null);
    return withRunBank(res?.ok ? await res.json().catch(() => null) : null, manifest, seed);
  };
  const asJson = (/** @type {any} */ x) => new Response(JSON.stringify(x), { headers: { "content-type": "application/json" } });
  globalThis.fetch = /** @type {typeof fetch} */ (async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = String(init?.method ?? (/** @type {any} */ (input))?.method ?? "GET").toUpperCase();
    if (method === "GET" && url.includes("/api/banks/")) {
      if (/\/api\/banks\/index\.json$/.test(url)) return asJson(await index(input, init));
      if (url.endsWith(`/api/banks/${seed.id}/manifest.json`)) {
        ours ??= index("https://ai-x-com.sayedmuntasim3.workers.dev/api/banks/index.json", undefined).then((i) => i.topics.find((/** @type {any} */ t) => t.id === seed.id)?.updatedAt === manifest.builtAt);
        if (await ours) return asJson(manifest);
      }
      const file = runBankFile(url, run);
      if (file) return new Response(readFileSync(file), { headers: { "content-type": TYPES[file.split(".").pop() ?? ""] ?? "application/octet-stream" } });
    }
    return site(input, init);
  });
  o.log?.(`bank: this run's own harvest is read from its folder (${manifest.assets.length} pictures of ${manifest.title})`);
  return true;
}
