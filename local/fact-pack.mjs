/**
 * The fact desk: opens real pages about a topic and writes the checked fact file (engine/src/fact-pack.mjs), then holds a
 * script or a recording's words against it (engine/src/fact-check.mjs).
 *
 *   node local/fact-pack.mjs --topic "Teton Dam" [--script draft.txt] [--out dir] [--save]
 *
 * Free sources only, no key and no model: the topic's official reports (engine/data/fact-sources.json), Wikipedia and the
 * pages it cites (official ones first, PDF reports read with pdftotext), and full-text reports on the Internet Archive.
 * One slow or refusing source never stops the desk: what could not be opened is written in `trace`.
 * --save keeps the pack in engine/data/fact-packs/, so the next film on this topic needs no network for its facts.
 */
import { seedTopicFor } from "../engine/src/fact-lookup.mjs";
import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { geocode, placeCandidates } from "../engine/src/gazetteer.mjs";
import { buildFactPack, factWords, sourceTier } from "../engine/src/fact-pack.mjs";
import { factCheck } from "../engine/src/fact-check.mjs";
import { factCheckMarkdown } from "../engine/src/fact-report.mjs";
import { publicUrl, readableText, safeFetch, wikipediaProvider } from "../engine/src/research-desk.mjs";

const DATA = new URL("../engine/data/", import.meta.url);
export const DESK = Object.freeze({ seconds: 90, pages: 22, references: 14, pdfBytes: 90_000_000, htmlBytes: 4_000_000, timeoutMs: 30_000, parallel: 8 });
/** A plain client name: it says what the program is, never whose it is. */
const UA = "DocumentaryResearchDesk/1.0";
/** Every request of the desk carries the plain name, the shared Wikipedia client's included. @param {typeof fetch} get @returns {typeof fetch} */
const named = (get) => /** @type {any} */ ((/** @type {any} */ url, /** @type {any} */ init = {}) => get(url, { ...init, headers: { ...(init.headers ?? {}), "user-agent": UA } }));

/** @typedef {{ url: string, title: string, text: string }} Page */
/** @typedef {{ url: string, outcome: string }} Trace */

/** A PDF's text, read by poppler's pdftotext; null when the tool is not on this machine. @param {Uint8Array} bytes @returns {Promise<string | null>} */
export async function pdfText(bytes) {
  const file = join(tmpdir(), `fact-${process.pid}-${Math.random().toString(36).slice(2)}.pdf`);
  await writeFile(file, bytes);
  try {
    return await new Promise((done) => {
      /** @type {Buffer[]} */
      const parts = [];
      const p = spawn("pdftotext", ["-q", "-enc", "UTF-8", file, "-"], { stdio: ["ignore", "pipe", "ignore"], timeout: 90_000 });
      p.stdout.on("data", (d) => parts.push(d));
      p.on("error", () => done(null));
      p.on("close", (code) => done(code === 0 ? Buffer.concat(parts).toString("utf8") : null));
    });
  } finally { await rm(file, { force: true }); }
}

/** Open one page or PDF. @param {string} url @param {{ fetch?: typeof fetch, signal?: AbortSignal }} [o] @returns {Promise<{ page: Page | null, outcome: string }>} */
export async function openPage(url, o = {}) {
  if (!publicUrl(url)) return { page: null, outcome: "not a public address" };
  try {
    const signal = o.signal ? AbortSignal.any([o.signal, AbortSignal.timeout(DESK.timeoutMs)]) : AbortSignal.timeout(DESK.timeoutMs);
    const res = await safeFetch(/** @type {any} */ (o.fetch ?? fetch), url, { headers: { "user-agent": UA, accept: "text/html,application/pdf,text/plain;q=0.9,*/*;q=0.5" }, signal });
    if (!res.ok) { await res.body?.cancel().catch(() => {}); return { page: null, outcome: `http ${res.status}` }; }
    if (Number(res.headers.get("content-length") ?? 0) > DESK.pdfBytes) { await res.body?.cancel().catch(() => {}); return { page: null, outcome: "too large" }; }
    const bytes = new Uint8Array(await res.arrayBuffer());
    const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    if (isPdf) {
      const text = await pdfText(bytes);
      if (text === null) return { page: null, outcome: "pdf not readable here (pdftotext missing or failed)" };
      if (text.trim().length < 400) return { page: null, outcome: "pdf has no text layer" };
      return { page: { url, title: titleOf(text) || decodeURIComponent(basename(new URL(url).pathname)), text }, outcome: "ok" };
    }
    const html = new TextDecoder().decode(bytes.subarray(0, DESK.htmlBytes));
    const text = /<html|<body|<p[\s>]/i.test(html) ? readableText(html) : html;
    if (text.length < 300) return { page: null, outcome: "no readable text" };
    return { page: { url, title: readableText(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "").trim() || url, text }, outcome: "ok" };
  } catch (e) { return { page: null, outcome: String(/** @type {any} */ (e)?.name === "TimeoutError" ? "timeout" : /** @type {any} */ (e)?.message ?? e).slice(0, 100) }; }
}

/** A report's own title: its first real line. @param {string} text */
const titleOf = (text) => (text.slice(0, 3000).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).find((l) => /[a-z]/i.test(l) && l.length > 12 && l.length < 140 && (l.match(/[A-Za-z]/g) ?? []).length > l.length * 0.7) ?? "");

/**
 * The sources a script's own fact table lists (docs/voices/v5/<name>.facts.md, "## Sources", "- ID name: https://...").
 * @param {string} markdown @returns {{ title: string, url: string }[]}
 */
export function tableSources(markdown) {
  const section = /^## Sources\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(String(markdown))?.[1] ?? "";
  return [...section.matchAll(/^- \S+ (.+?):\s+(https?:\/\/\S+)/gm)].map((m) => ({ title: m[1].trim(), url: m[2].replace(/[.,;)]+$/, "") }));
}

/**
 * The checked statements of a fact table (the "## Table" rows: statement | source | verdict). A row that was removed or has
 * no source is not a fact. @param {string} markdown @returns {string[]}
 */
export function tableStatements(markdown) {
  const section = /^## Table\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(String(markdown))?.[1] ?? "";
  return section.split("\n").map((l) => l.split("|").map((c) => c.trim()))
    .filter((c) => c.length >= 5 && /\bS\d+\b/.test(c[2]) && /^(ok|confirmed|fixed|corrected)\b/i.test(c[3]))
    .map((c) => c[1].replace(/\s*\((?:new|new in v\d)\)/gi, ""));
}

/** The topic's own line in engine/data/fact-sources.json. @param {string} topic @returns {Promise<any>} */
export async function factSeed(topic) {
  let list = [];
  try { list = JSON.parse(await readFile(new URL("fact-sources.json", DATA), "utf8")).topics ?? []; } catch { return null; }
  return seedTopicFor(topic, list);
}

export { seedTopicFor };

/** A pack kept with the code, for a topic already researched. @param {string} topic */
export async function savedFactPack(topic) {
  try {
    const dir = new URL("fact-packs/", DATA);
    const seed = await factSeed(topic);
    const files = (await readdir(dir)).filter((f) => f.endsWith(".json"));
    if (seed && files.includes(`${seed.slug}.json`)) return JSON.parse(await readFile(new URL(`${seed.slug}.json`, dir), "utf8"));
    const slug = slugOf(topic);
    return files.includes(`${slug}.json`) ? JSON.parse(await readFile(new URL(`${slug}.json`, dir), "utf8")) : null;
  } catch { return null; }
}

/** @param {string} t */
const slugOf = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Run jobs a few at a time. @template T @param {(() => Promise<T>)[]} jobs @param {number} n @returns {Promise<T[]>} */
async function pool(jobs, n) {
  /** @type {T[]} */
  const out = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => { while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); } }));
  return out;
}

/** Reports about the subject whose whole text the Internet Archive holds. @param {string} subject @param {any} get @returns {Promise<string[]>} */
async function archiveReports(subject, get) {
  const q = `title:(${factQuery(subject)}) AND mediatype:texts AND format:(DjVuTXT)`;
  const res = await get(`https://archive.org/advancedsearch.php?${new URLSearchParams({ q, rows: "12", output: "json" })}&fl[]=identifier&fl[]=title&fl[]=access-restricted-item&sort[]=downloads+desc`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`http ${res.status}`);
  const docs = (await res.json())?.response?.docs ?? [];
  // A lending-library book is not opened: only items anyone may read.
  return docs.filter((/** @type {any} */ d) => String(d["access-restricted-item"] ?? "") !== "true" && /report|investigat|failure|disaster|collapse|flood|hearing|history|panel|commission/i.test(String(d.title))).slice(0, 3).map((/** @type {any} */ d) => `https://archive.org/download/${d.identifier}/${d.identifier}_djvu.txt`);
}
const factQuery = (/** @type {string} */ s) => s.replace(/[^\w\s-]/g, " ").split(/\s+/).filter((w) => w.length > 2).join(" AND ");

/**
 * Open the topic's pages.
 * @param {{ topic: string, fetch?: typeof fetch, log?: (s: string) => void, seconds?: number , urls?: string[] }} o
 * @returns {Promise<{ pages: Page[], trace: Trace[], seed: any, subject: string, coordinates: { lat: number, lon: number, name: string } | null }>}
 */
export async function openTopic(o) {
  const get = named(o.fetch ?? fetch);
  const seed = await factSeed(o.topic);
  const subject = seed?.subject ?? String(o.topic).trim();
  /** @type {Trace[]} */
  const trace = [];
  /** @type {Page[]} */
  const pages = [];
  const seen = new Set();
  const until = Date.now() + (o.seconds ?? DESK.seconds) * 1000;
  const open = async (/** @type {string[]} */ urls) => {
    const fresh = urls.filter((u) => { const k = u.replace(/^https?:\/\/(www\.)?/, "").replace(/#.*$/, "").toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
    await pool(fresh.map((url) => async () => {
      const left = until - Date.now();
      if (left < 1000 || pages.length >= DESK.pages) { trace.push({ url, outcome: "skipped (time or page limit)" }); return; }
      const r = await openPage(url, { fetch: get, signal: AbortSignal.timeout(left) });
      trace.push({ url, outcome: r.outcome });
      if (r.page) pages.push(r.page);
    }), DESK.parallel);
  };
  /** @type {{ lat: number, lon: number, name: string } | null} */
  let coordinates = null;
  /** @type {string[]} */
  let references = [];
  const wiki = async () => {
    const w = wikipediaProvider({ fetch: /** @type {any} */ (get), strict: true });
    try {
      const hits = (await w.search(seed ? subject : `${subject}`, 4)).filter((h) => factWords(subject).filter((k) => factWords(h.title + " " + h.snippet).includes(k)).length >= Math.ceil(factWords(subject).length * 0.6)).slice(0, 2);
      for (const h of hits) {
        const read = await /** @type {any} */ (w).read(h);
        trace.push({ url: h.url, outcome: read ? "ok" : "empty" });
        if (!read) continue;
        pages.push({ url: h.url, title: `${read.title} (Wikipedia)`, text: read.text });
        references.push(...read.references);
      }
      if (hits[0]) {
        const r = await get(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", prop: "coordinates", titles: hits[0].title })}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15_000) });
        const c = r.ok ? /** @type {any} */ (await r.json())?.query?.pages?.[0]?.coordinates?.[0] : null;
        if (c) coordinates = { lat: c.lat, lon: c.lon, name: hits[0].title };
      }
    } catch (e) { trace.push({ url: "https://en.wikipedia.org", outcome: String(/** @type {any} */ (e)?.message ?? e).slice(0, 100) }); }
  };
  await Promise.all([open([...(o.urls ?? []), ...(seed?.urls ?? [])]), wiki()]);
  // The article's own references: official records first, then engineering and reference sites; social and shop pages never.
  const key = factWords(subject);
  const names = (/** @type {string} */ u) => key.filter((k) => u.toLowerCase().includes(k)).length;
  const ranked = [...new Set(references)].filter((u) => !/web\.archive\.org|webarchive|\/authorities\/|pubmed|lux\.collections|catalog\.archives\.gov|npgallery|\.(?:jpe?g|png|wmv|mp4)(?:$|\?)/i.test(u) && !/(?:facebook|twitter|x|youtube|instagram|amazon|worldcat|findagrave|pinterest|doi|books\.google|google|jstor|newspapers|proquest|wikimedia|wikidata|imdb|viaf|isni|geohack\.toolforge)\.(?:com|org|gov)/i.test(u)).map((u) => ({ u, tier: sourceTier(u) - Math.min(2, names(u)) })).sort((a, b) => a.tier - b.tier).slice(0, DESK.references).map((x) => x.u);
  await Promise.all([open(ranked), pages.length < 12 ? archiveReports(subject, get).then(open, (e) => { trace.push({ url: "https://archive.org", outcome: String(e?.message ?? e).slice(0, 100) }); }) : null]);
  o.log?.(`fact desk: ${pages.length} pages opened for "${subject}" (${trace.filter((t) => t.outcome !== "ok").length} could not be)`);
  return { pages, trace, seed, subject, coordinates };
}

/**
 * Every place the sources name often, on the map. The site is the article's own point, or its nearest town.
 * @param {Page[]} pages @param {{ near?: string, coordinates?: any, subject: string, fetch?: typeof fetch }} o
 */
export async function placesOf(pages, o) {
  /** @type {any[]} */
  const out = [];
  if (o.coordinates) out.push({ name: o.subject, lat: o.coordinates.lat, lon: o.coordinates.lon, mentions: 0, role: "site", source: "Wikipedia" });
  const text = pages.map((p) => p.text.slice(0, 60_000)).join("\n");
  const names = placeCandidates(text, o.near ? [o.near] : []);
  const count = (/** @type {string} */ n) => text.split(n.split(",")[0]).length - 1;
  const top = [...new Set([...(o.near ? [o.near] : []), ...names])].map((n) => ({ n, c: count(n) })).filter((x) => x.n === o.near || x.c >= 3).sort((a, b) => Number(b.n === o.near) - Number(a.n === o.near) || b.c - a.c).slice(0, 16);
  const home = /,\s*(.+)$/.exec(o.near ?? "")?.[1] ?? "";
  for (const { n, c } of top) {
    try {
      const p = await geocode(n.includes(",") || !home ? n : `${n}, ${home}`, { fetch: o.fetch });
      if (!p || out.some((x) => x.name === n)) continue;
      out.push({ name: n, lat: p.lat, lon: p.lon, mentions: c, role: n === o.near ? (o.coordinates ? "nearest town" : "site") : "named", source: "GeoNames" });
    } catch { /* a place nobody can look up is left out, never guessed */ }
  }
  return out;
}

/**
 * The whole desk for one topic: the saved pack when there is one, else a new one; and the check of the words, when given.
 * @param {{ topic: string, text?: string, scenes?: any[], fetch?: typeof fetch, log?: (s: string) => void, seconds?: number, refresh?: boolean, opened?: Awaited<ReturnType<typeof openTopic>> }} o   opened: pages already opened (a second script on the same topic)
 */
export async function factsFor(o) {
  const saved = o.refresh ? null : await savedFactPack(o.topic);
  let pack = saved, full = saved;
  /** @type {Trace[]} */
  let trace = [];
  if (!pack) {
    const r = o.opened ?? await openTopic(o);
    trace = r.trace;
    const places = await placesOf(r.pages, { near: r.seed?.near, coordinates: r.coordinates, subject: r.subject, fetch: o.fetch });
    const base = { subject: r.subject, slug: r.seed?.slug ?? slugOf(r.subject), pages: r.pages, places };
    pack = buildFactPack(base);
    // In the run that opened the pages, the check reads every sentence, not only the ones the pack keeps.
    full = buildFactPack({ ...base, keepAll: true });
  }
  const check = pack.sources.length && (o.text || o.scenes?.length) ? factCheck({ pack: full, text: o.text, scenes: o.scenes }) : null;
  return { pack, check, trace, saved: Boolean(saved) };
}

/**
 * The desk inside a film run: fresh pages first (the check then reads every sentence), the saved pack when the network
 * gives too little. Writes fact-pack.json, fact-check.json and fact-check.md in the run folder. It never throws.
 * @param {{ topic: string, scenes: any[], out: string, fetch?: typeof fetch, seconds?: number, log?: (s: string) => void }} o
 * @returns {Promise<{ pack: any, check: ReturnType<typeof factCheck> | null, evidence: { text: string, url: string }[], error: string }>}
 */
export async function filmFacts(o) {
  try {
    const saved = await savedFactPack(o.topic);
    let r = await factsFor({ ...o, refresh: true }).catch(() => null);
    if (!r || r.pack.sources.length < Math.max(2, Math.ceil((saved?.sources.length ?? 0) / 2))) r = saved ? await factsFor({ ...o, refresh: false }) : r;
    if (!r?.pack.sources.length) return { pack: null, check: null, evidence: [], error: "no source could be opened" };
    await writeFile(join(o.out, "fact-pack.json"), JSON.stringify({ ...r.pack, trace: r.trace }, null, 1));
    if (r.check) {
      await writeFile(join(o.out, "fact-check.json"), JSON.stringify(r.check, null, 1));
      await writeFile(join(o.out, "fact-check.md"), factCheckMarkdown(r.check, r.pack));
    }
    const url = new Map(r.pack.sources.map((/** @type {any} */ s) => [s.id, s.url]));
    return { pack: r.pack, check: r.check, evidence: r.pack.evidence.map((/** @type {any} */ e) => ({ text: e.text, url: String(url.get(e.src) ?? "") })), error: "" };
  } catch (e) { return { pack: null, check: null, evidence: [], error: String(/** @type {any} */ (e)?.message ?? e).slice(0, 160) }; }
}

async function main() {
  /** @type {Record<string, string | true>} */
  const a = {};
  for (let i = 2; i < process.argv.length; i += 1) { const k = process.argv[i]; if (k.startsWith("--")) { const v = process.argv[i + 1]; if (v && !v.startsWith("--")) { a[k.slice(2)] = v; i += 1; } else a[k.slice(2)] = true; } }
  if (typeof a.topic !== "string") { console.error('Usage: node local/fact-pack.mjs --topic "Teton Dam" [--script draft.txt] [--out dir] [--save] [--refresh]'); process.exit(2); }
  const text = typeof a.script === "string" ? await readFile(a.script, "utf8") : "";
  const r = await factsFor({ topic: a.topic, text, refresh: Boolean(a.refresh), log: (s) => console.log(s) });
  const out = typeof a.out === "string" ? a.out : ".";
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "fact-pack.json"), JSON.stringify({ ...r.pack, trace: r.trace }, null, 1));
  for (const t of r.trace) console.log(`  ${t.outcome.padEnd(12)} ${t.url}`);
  console.log(`${r.pack.subject}: ${r.pack.sources.length} sources (${r.pack.quality.official} official), ${r.pack.numbers.length} figures, ${r.pack.timeline.length} dated events, ${r.pack.causeChain.length} cause steps, ${r.pack.places.length} places, ${r.pack.people.length} people`);
  if (r.check) {
    await writeFile(join(out, "fact-check.json"), JSON.stringify(r.check, null, 1));
    await writeFile(join(out, "fact-check.md"), factCheckMarkdown(r.check, r.pack));
    console.log(`Checked ${r.check.checked} claims:`, JSON.stringify(r.check.counts));
  }
  if (a.save && r.pack.sources.length >= 2) { await writeFile(new URL(`fact-packs/${r.pack.slug}.json`, DATA), JSON.stringify(r.pack) + "\n"); console.log(`saved engine/data/fact-packs/${r.pack.slug}.json`); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
