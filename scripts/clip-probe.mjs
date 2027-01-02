#!/usr/bin/env node
/**
 * Clip probe (pictures stage 4): how many real moving clips the free sources offer a full-length film, and where they are lost.
 * For every N-th sentence of a script, each line's own-word searches (rerank.mjs sentenceQueries, the no-brain path most
 * shots take) are asked for VIDEO from every source the picture step uses, and each returned clip is followed through the
 * gates: licence, the fetch-time width floor (documentary-media-fetch.mjs MIN_VIDEO_WIDTH), and the pre-download refusals
 * (rerank.mjs refusal / notFootage). Prints per source: found, lost by reason, passed, widths; and the share of lines that
 * keep at least one clip. Read-only: no download, nothing written but the report.
 *
 *   node scripts/clip-probe.mjs --script docs/voices/v2/12-teton-dam-v2.txt --every 4 [--json out.json]
 */
import { cleanDvidsKey } from "../engine/src/open-archives-lib.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { classifyLicense, MIN_VIDEO_WIDTH } from "../engine/src/documentary-media-fetch.mjs";
import { internetArchiveProvider, nasaProvider, pexelsProvider, pixabayProvider, wikimediaProvider } from "../engine/src/film-media.mjs";
import { notFootage, realArchive, refusal, sentenceQueries } from "../render/asset-rank/rerank.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const scriptPath = arg("--script", "docs/voices/v2/12-teton-dam-v2.txt");
const every = Math.max(1, Number(arg("--every", "4")));
const perLineQueries = Math.max(1, Number(arg("--queries", "2")));
const world = { country: "United States" };

const text = await readFile(scriptPath, "utf8");
const sentences = text.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.split(" ").length >= 4);
const lines = sentences.filter((_, i) => i % every === 0);

/** @type {any[]} */
const providers = [wikimediaProvider({ perPage: 30 }), nasaProvider({ perPage: 20 }), internetArchiveProvider()];
if (process.env.PIXABAY_API_KEY) providers.push(pixabayProvider({ apiKey: process.env.PIXABAY_API_KEY, perPage: 50 }));
if (process.env.PEXELS_API_KEY) providers.push(pexelsProvider({ apiKey: process.env.PEXELS_API_KEY, perPage: 40 }));
const extra = String(arg("--extra", "")).split(",").filter(Boolean);
for (const id of extra) {
  try { const m = await import(`../engine/src/${id}.mjs`); const p = m.default?.(process.env) ?? null; if (p) providers.push(p); } catch (e) { console.log(`extra ${id}: ${e.message}`); }
}

const FLOORS = [480, 640, 854, 1280, 1920];
/** @type {Record<string, any>} */
const per = {};
const lineHas = { any: 0, archive: 0, stock: 0, anyAt640: 0, archiveAt640: 0 };
const t0 = Date.now();
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
let n = 0;
for (const line of lines) {
  n += 1;
  const queries = sentenceQueries(line, world).slice(0, perLineQueries);
  let has = false, hasArch = false, hasStock = false, has640 = false, hasArch640 = false;
  await Promise.all(providers.map(async (p) => {
    const s = (per[p.id] ??= { asked: 0, failed: 0, found: 0, lost: {}, passed: 0, passedAt640: 0, widths: Object.fromEntries(FLOORS.map((f) => [f, 0])), noWidth: 0, seconds: 0, sample: [] });
    for (const q of queries) {
      const began = Date.now();
      let items = [];
      try { items = await withTimeout(p.search(q, "video", AbortSignal.timeout(25_000)), 30_000); s.asked += 1; } catch { s.failed += 1; }
      s.seconds += (Date.now() - began) / 1000;
      for (const it of items) {
        if (it.mediaType !== "video") continue;
        s.found += 1;
        const w = Number(it.width) || 0;
        if (!w) s.noWidth += 1;
        for (const f of FLOORS) if (w >= f) s.widths[f] += 1;
        const rights = classifyLicense(it);
        const lose = (/** @type {string} */ r) => { s.lost[r] = (s.lost[r] ?? 0) + 1; };
        if (!rights.allowed) { lose("licence"); continue; }
        const c = { ...it, rights };
        // Without the width floor: would this clip pass at 640?
        const r640 = refusal({ ...c, width: w && w >= 640 ? Math.max(w, MIN_VIDEO_WIDTH) : w }, null, world);
        const footage640 = r640 === "thumbnail not seen" && !notFootage(c.title, [q], realArchive(c));
        if (w && w < MIN_VIDEO_WIDTH) lose(`under ${MIN_VIDEO_WIDTH} px (dropped at fetch, not logged)`);
        else {
          const r = refusal(c, null, world);
          if (r !== "thumbnail not seen") lose(r);
          else if (notFootage(c.title, [q], realArchive(c))) lose("not footage");
          else { s.passed += 1; has = true; if (realArchive(c) || !["pixabay", "pexels"].includes(p.id)) hasArch = true; else hasStock = true; if (s.sample.length < 4) s.sample.push(`${q} -> ${String(it.title).slice(0, 70)} (${w}x${it.height})`); }
        }
        if (footage640) { s.passedAt640 += 1; has640 = true; if (!["pixabay", "pexels"].includes(p.id)) hasArch640 = true; }
      }
    }
  }));
  if (has) lineHas.any += 1; if (hasArch) lineHas.archive += 1; if (hasStock) lineHas.stock += 1; if (has640) lineHas.anyAt640 += 1; if (hasArch640) lineHas.archiveAt640 += 1;
  if (n % 10 === 0) console.log(`... ${n}/${lines.length} lines, ${Math.round((Date.now() - t0) / 1000)} s`);
}
const pct = (x) => `${x}/${lines.length} (${Math.round((100 * x) / Math.max(1, lines.length))}%)`;
console.log(`\nClip probe: ${lines.length} of ${sentences.length} sentences (every ${every}), ${perLineQueries} own-word searches each, ${Math.round((Date.now() - t0) / 1000)} s.`);
console.log(`Lines with at least one clip that passes today's gates: ${pct(lineHas.any)} (real archive ${pct(lineHas.archive)}, stock ${pct(lineHas.stock)}).`);
console.log(`Same with the real-archive video floor at 640 px: ${pct(lineHas.anyAt640)} (real archive ${pct(lineHas.archiveAt640)}).`);
for (const [id, s] of Object.entries(per)) {
  console.log(`\n${id}: asked ${s.asked}, failed ${s.failed}, ${Math.round(s.seconds)} s; clips found ${s.found}, passed ${s.passed} (at 640 px: ${s.passedAt640}); no width ${s.noWidth}; width >= ${FLOORS.map((f) => `${f}: ${s.widths[f]}`).join(", ")}`);
  console.log(`  lost: ${Object.entries(s.lost).sort((a, b) => b[1] - a[1]).map(([r, k]) => `${r} ${k}`).join(", ") || "-"}`);
  for (const x of s.sample) console.log(`  e.g. ${x}`);
}
const out = arg("--json", "");
if (out) await writeFile(out, JSON.stringify({ lines: lines.length, lineHas, per }, null, 2));

// The film's own named subjects (the shots that name the event search the archives first): what each source holds, widest
// first, and what today's width floor drops. Titles only, so a person can judge whether the event's own footage exists.
const NAMED = String(arg("--named", "Teton Dam;Teton Dam failure;Teton Dam collapse 1976;Teton River flood;Rexburg flood;Bureau of Reclamation dam;earth fill dam construction;dam spillway;reservoir filling;dam failure flood;Grand Coulee Dam;Hoover Dam construction")).split(";").filter(Boolean);
if (process.argv.includes("--named-report")) {
  console.log(`\nNamed subjects (video):`);
  for (const q of NAMED) {
    for (const p of providers) {
      let items = [];
      try { items = await withTimeout(p.search(q, "video", AbortSignal.timeout(25_000)), 30_000); } catch (e) { console.log(`  ${q} | ${p.id}: failed ${e.message}`); continue; }
      items = items.filter((it) => it.mediaType === "video");
      const ok = items.filter((it) => classifyLicense(it).allowed);
      const w = (it) => Number(it.width) || 0;
      const keepNow = ok.filter((it) => w(it) >= MIN_VIDEO_WIDTH).length, keep640 = ok.filter((it) => w(it) >= 640).length, noW = ok.filter((it) => !w(it)).length;
      console.log(`  ${q} | ${p.id}: ${items.length} clips, free ${ok.length}, kept today ${keepNow}, at 640 px ${keep640}, no width ${noW}${p.id === "pixabay" || p.id === "pexels" ? "" : `: ${ok.slice(0, 4).map((it) => `"${String(it.title).slice(0, 55)}" ${w(it)}x${it.height ?? "?"}${it.durationSeconds ? ` ${Math.round(it.durationSeconds)}s` : ""}`).join("; ")}`}`);
    }
  }
}

// One archive film's frames, measured (pictures stage 4: the 1976 Teton film filled ~54% of the frame on 11 shots of run
// 50669752386 while cropdetect at limit 24 found no border): the mean of each column and row of a 64x48 grey frame, and what
// cropdetect finds at several limits. --frame <url> --at <s,s,...>
if (arg("--frame", "")) {
  const { spawnSync } = await import("node:child_process");
  for (const at of String(arg("--at", "600")).split(",").map(Number)) {
    const raw = spawnSync("ffmpeg", ["-v", "error", "-ss", String(at), "-i", arg("--frame", ""), "-frames:v", "1", "-vf", "scale=64:48,format=gray", "-f", "rawvideo", "-"], { maxBuffer: 1 << 20 }).stdout;
    if (!raw || raw.length < 64 * 48) { console.log(`frame at ${at}: unreadable`); continue; }
    const col = Array.from({ length: 64 }, (_, x) => Math.round(Array.from({ length: 48 }, (_, y) => raw[y * 64 + x]).reduce((a, b) => a + b, 0) / 48));
    const row = Array.from({ length: 48 }, (_, y) => Math.round(Array.from({ length: 64 }, (_, x) => raw[y * 64 + x]).reduce((a, b) => a + b, 0) / 64));
    console.log(`frame at ${at}: columns ${col.join(" ")}`);
    console.log(`frame at ${at}: rows ${row.join(" ")}`);
    for (const limit of [24, 48, 80, 120]) {
      const err = spawnSync("ffmpeg", ["-hide_banner", "-ss", String(at), "-t", "3", "-i", arg("--frame", ""), "-an", "-vf", `cropdetect=limit=${limit}:round=2:reset=0`, "-f", "null", "-"], { maxBuffer: 1 << 24 }).stderr.toString();
      const all = [...err.matchAll(/crop=\d+:\d+:\d+:\d+/g)].map((m) => m[0]);
      const size = /Video:.*?\b(\d{2,5})x(\d{2,5})\b/.exec(err);
      console.log(`frame at ${at}: cropdetect limit ${limit}: ${all.at(-1) ?? "none"} of ${size ? size[1] + "x" + size[2] : "?"}`);
    }
  }
}

// Shapes the code has not read yet (printed once, never a key): NASA's per-video metadata.json and a DVIDS video asset.
if (process.argv.includes("--shapes")) {
  try {
    const r = await fetch("https://images-api.nasa.gov/search?q=dam&media_type=video&page_size=3");
    const ids = ((await r.json())?.collection?.items ?? []).map((i) => i.data?.[0]?.nasa_id).filter(Boolean);
    for (const id of ids.slice(0, 2)) {
      const m = await fetch(`https://images-assets.nasa.gov/video/${encodeURIComponent(id)}/metadata.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      const sizeKeys = m ? Object.entries(m).filter(([k]) => /width|height|duration|frame ?rate/i.test(k)).slice(0, 12) : [];
      console.log(`NASA metadata.json ${id}: ${m ? JSON.stringify(Object.fromEntries(sizeKeys)) : "unreadable"}`);
      const col = await fetch(`https://images-assets.nasa.gov/video/${encodeURIComponent(id)}/collection.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      console.log(`NASA collection.json ${id}: ${Array.isArray(col) ? col.map((u) => String(u).split("/").pop()).join(", ") : "unreadable"}`);
    }
  } catch (e) { console.log(`NASA shapes: ${e.message}`); }
  // An Internet Archive film's own frames: the derivative thumbnails the archive cuts along the film (names and sizes).
  try {
    const a = await fetch(`https://archive.org/advancedsearch.php?${new URLSearchParams({ q: "Teton Dam AND mediatype:(movies)", "fl[]": "identifier", rows: "3", output: "json" })}`).then((x) => x.json());
    for (const d of (a?.response?.docs ?? []).slice(0, 2)) {
      const m = await fetch(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}`).then((x) => x.json());
      const files = m?.files ?? [];
      const thumbs = files.filter((f) => /thumbnail/i.test(String(f.format)));
      const mp4 = files.filter((f) => /\.mp4$/i.test(String(f.name)));
      console.log(`IA ${d.identifier}: ${thumbs.length} thumbnails, e.g. ${thumbs.slice(0, 4).map((f) => `${f.name} ${f.width ?? "?"}x${f.height ?? "?"}`).join(" | ")} ... ${thumbs.slice(-2).map((f) => f.name).join(" | ")}; mp4: ${mp4.map((f) => `${f.name} ${f.width}x${f.height} ${Math.round(Number(f.size) / 1e6)} MB ${f.length}s fmt=${f.format}`).join(" | ")}`);
    }
  } catch (e) { console.log(`IA thumbs: ${e.message}`); }
  const key = cleanDvidsKey(process.env.DVIDS_API_KEY);
  console.log(`DVIDS key shape: length ${key.length}, ${/^key-[a-z0-9]+$/i.test(key) ? "key-xxxx form" : /^[A-Za-z0-9]+$/.test(key) ? "letters and digits only" : "other characters inside"}`);
  if (key) {
    try {
      const raw = await fetch(`https://api.dvidshub.net/search?${new URLSearchParams({ q: "dam", "type[]": "video", max_results: "5", api_key: key })}`).then((x) => x.text());
      let s = {}; try { s = JSON.parse(raw); } catch { /* printed below */ }
      if (!(s.results ?? []).length) console.log(`DVIDS raw answer (no results): ${raw.replace(new RegExp(key, "g"), "KEY").slice(0, 400)}`);
      const hit = (s.results ?? [])[0];
      console.log(`DVIDS search: ${(s.results ?? []).length} results; first keys: ${hit ? Object.keys(hit).join(",") : "-"}; first: ${hit ? JSON.stringify({ id: hit.id, type: hit.type, width: hit.width, height: hit.height, duration: hit.duration, thumbnail: typeof hit.thumbnail }) : "-"}`);
      if (hit) {
        const a = (await fetch(`https://api.dvidshub.net/asset?${new URLSearchParams({ id: hit.id, api_key: key })}`).then((x) => x.json()))?.results ?? {};
        console.log(`DVIDS asset keys: ${Object.keys(a).join(",")}`);
        const files = [].concat(a.files ?? a.video?.files ?? []);
        console.log(`DVIDS asset files (${files.length}): ${JSON.stringify(files.slice(0, 4).map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, k === "src" ? String(v).replace(/\?.*$/, "").slice(-60) : v]))))}`);
        console.log(`DVIDS asset other: ${JSON.stringify({ duration: a.duration, image: typeof a.image, thumbnail: typeof a.thumbnail, dimensions: a.dimensions, aspect_ratio: a.aspect_ratio, hls_url: typeof a.hls_url })}`);
      }
    } catch (e) { console.log(`DVIDS shapes: ${e.message}`); }
  } else console.log("DVIDS shapes: no DVIDS_API_KEY in this job");
}
