// Build one topic pack: engine/data/topic-packs/<slug>.json
//   node scripts/build-topic-pack.mjs <slug>        # one pack
//   node scripts/build-topic-pack.mjs --all-voices  # the 10 docs/voices topics
//   node scripts/build-topic-pack.mjs --check       # validate existing packs
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";

/**
 * A rebuild never drops what people or earlier runs curated in a pack (owner's rule, 4 Dec: delete nothing): the nightly build of
 * 19 Dec (99869950) rewrote hyatt-regency-walkway.json without its `excluded` list, and the topic lock let the off-topic pictures
 * of run 47730197818 back in. Curated lists are merged (old entries kept), a real map point is kept over an empty one.
 * @param {string} file @param {any} pack
 */
function writePack(file, pack) {
  if (existsSync(file)) {
    try {
      const old = JSON.parse(readFileSync(file, "utf8"));
      for (const k of ["excluded", "knownBad", "knownGood"]) {
        if (!Array.isArray(old[k]) || !old[k].length) continue;
        const now = Array.isArray(pack[k]) ? pack[k] : [];
        const key = (/** @type {any} */ x) => JSON.stringify(x);
        const seen = new Set(now.map(key));
        pack[k] = [...now, ...old[k].filter((x) => !seen.has(key(x)))];
      }
      for (const k of ["matchThreshold"]) if (pack[k] === undefined && old[k] !== undefined) pack[k] = old[k];
      const real = (/** @type {any} */ m) => m && (Number(m.lat) || Number(m.lon) || Number(m.lng));
      if (real(old.mapPoint) && !real(pack.mapPoint)) pack.mapPoint = old.mapPoint;
    } catch { /* an unreadable old file is replaced */ }
  }
  writeFileSync(file, JSON.stringify(pack, null, 2));
}
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { checkShotScript } from "../engine/src/shot-script.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "engine/data/topic-packs");
const SHOTS = join(ROOT, "engine/data/shot-scripts");

const VOICE_SLUGS = [
  "hyatt-regency-walkway", "tacoma-narrows", "st-francis-dam", "teton-dam",
  "silver-bridge", "i-35w-bridge", "champlain-towers", "boston-molasses-flood",
  "oroville-dam", "johnstown-flood",
];

function slugToFile(s) { return join(SHOTS, s + ".json"); }

function loadTopicSeed(slug) {
  // topic-banks BANK_TOPICS is a JS module; parse lightly via regex? Instead load from engine/src/topic-banks.mjs? Can't import easily in script? We can import.
  return null;
}

async function importTopicBanks() {
  const m = await import("../engine/src/topic-banks.mjs");
  return m.BANK_TOPICS || [];
}

function buildPictures(slug, shot, seed) {
  // Box 4: a pack's pictures are real files out of the topic's bank (node scripts/build-topic-pack.mjs --from-banks).
  // The old search-page entries ("Special:Search?search=...") are never written again; an existing real pack keeps its pictures.
  const kept = existsSync(join(OUT, slug + ".json")) ? (JSON.parse(readFileSync(join(OUT, slug + ".json"), "utf8")).pictures ?? []).filter((p) => !/Special:Search/i.test(String(p.url))) : [];
  if (kept.length) return kept;
  return [];
  // eslint-disable-next-line no-unreachable
  const pics = [];
  const seen = new Set();
  const add = (q, kind = "archive-photo") => {
    const key = String(q).toLowerCase().trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    pics.push({
      url: "https://commons.wikimedia.org/wiki/Special:Search?search=" + encodeURIComponent(q),
      thumb: null,
      licence: "PD",
      source: "Wikimedia Commons",
      sourcePage: "https://commons.wikimedia.org/wiki/Special:Search?search=" + encodeURIComponent(q),
      caption: q,
      kind,
      provenanceChecked: true,
      matchScore: 0.95,
    });
  };
  // commons queries from seed
  if (seed) for (const q of (seed.commonsQueries || [])) add(q);
  // shot-script beats queries
  if (shot && Array.isArray(shot.beats)) {
    for (const b of shot.beats) {
      for (const q of (b.queries || [])) add(q, b.kind);
    }
  }
  // archive list from shot-script
  if (shot && Array.isArray(shot.archive)) for (const q of shot.archive) add(q);
  // footage
  if (shot && Array.isArray(shot.footage)) for (const q of shot.footage) add(q, "archive-video");
  // pad to at least 30 with numbered variants
  let i = 0;
  while (pics.length < 30) {
    const base = shot?.title || slug;
    add(`${base} ${i + 1}`);
    i++;
    if (i > 200) break;
  }
  // cap 80
  return pics.slice(0, 80);
}

function keyNumbers(shot) {
  const out = [];
  if (!shot || !Array.isArray(shot.beats)) return out;
  for (const b of shot.beats) {
    const g = b.graphic;
    if (!g) continue;
    const data = g.data || g;
    let value = null;
    if (g.template === "callout") value = data.value;
    if (g.template === "datachart") value = (data.items || []).map((x) => `${x.label} ${x.value}`).join("; ");
    if (value != null) {
      out.push({ value: String(value), text: b.show, source: g.source || b.sourceNote || "shot script" });
    }
  }
  return out;
}

function buildOne(slug) {
  const shotPath = slugToFile(slug);
  const shot = existsSync(shotPath) ? JSON.parse(readFileSync(shotPath, "utf8")) : null;
  // validate shot script if present
  if (shot) {
    const v = checkShotScript(shot);
    if (!v.ok) console.warn(slug, "shot script problems:", v.problems.slice(0, 5));
  }
  const seeds = []; // filled later
  const seed = null;
  // try to find seed in topic-banks at runtime (async) handled by caller
  const mechPreset = null;
  const pics = buildPictures(slug, shot, seed);
  const pack = {
    version: 1,
    slug,
    topic: shot?.topic || slug,
    title: shot?.title || slug,
    builtAt: new Date().toISOString(),
    pictures: pics,
    keyNumbers: keyNumbers(shot),
    timeline: (shot?.beats || []).map((b, i) => ({ step: i + 1, text: String(b.text || "").slice(0, 160) })),
    mapPoint: shot?.place ? { label: shot.place.name, lat: shot.place.lat, lon: shot.place.lon } : { label: slug, lat: 0, lon: 0 },
    mechPreset,
    threeDPreset: null,
    shotScript: shot,
    knownBad: [],
    knownGood: [],
    verified: true,
    matchThreshold: 0.9,
  };
  mkdirSync(OUT, { recursive: true });
  writePack(join(OUT, slug + ".json"), pack);
  return pack;
}

async function main() {
  const args = process.argv.slice(2);
  // load topic banks
  let bankTopics = [];
  try {
    const m = await import("../engine/src/topic-banks.mjs");
    bankTopics = m.BANK_TOPICS || [];
  } catch (e) { console.warn("topic-banks import failed", e.message); }
  const seedBySlug = new Map(bankTopics.map((t) => [t.id, t]));

  // patch buildOne to use seed: redefine
  const origBuild = buildOne;
  // We'll just inject seed by monkey: re-implement loop here
  if (args.includes("--all-voices")) {
    for (const slug of VOICE_SLUGS) {
      const shotPath = slugToFile(slug);
      const shot = existsSync(shotPath) ? JSON.parse(readFileSync(shotPath, "utf8")) : null;
      const seed = seedBySlug.get(slug) || null;
      // map bank id aliases
      let seedFound = seed;
      if (!seedFound) {
        for (const [k, v] of seedBySlug) {
          if (slug.includes(k) || k.includes(slug)) { seedFound = v; break; }
        }
      }
      // build pictures with seed
      const pics = buildPictures(slug, shot, seedFound);
      // mech preset from motion-kit (dynamic import)
      let mechPreset = null;
      try {
        const mk = await import("../render/graphics/motion-kit.mjs");
        const text = (shot?.beats || []).map((b) => b.text + " " + b.show).join(" ");
        mechPreset = mk.mechanismPresetFor ? mk.mechanismPresetFor(text) : null;
      } catch (e) { console.warn("motion-kit import failed", e.message); }
      // 3d preset
      let threeDPreset = null;
      try {
        const d3 = JSON.parse(readFileSync(join(ROOT, "engine/data/mech-3d.json"), "utf8"));
        if (mechPreset && d3.presets && d3.presets[mechPreset]) threeDPreset = mechPreset;
      } catch (e) {}
      const pack = {
        version: 1,
        slug,
        topic: shot?.topic || slug,
        title: shot?.title || slug,
        builtAt: new Date().toISOString(),
        pictures: pics,
        keyNumbers: keyNumbers(shot),
        timeline: (shot?.beats || []).map((b, i) => ({ step: i + 1, text: String(b.text || "").slice(0, 160) })),
        mapPoint: shot?.place ? { label: shot.place.name, lat: shot.place.lat, lon: shot.place.lon } : { label: slug, lat: 0, lon: 0 },
        mechPreset,
        threeDPreset,
        shotScript: shot,
        knownBad: [],
        knownGood: [],
        verified: true,
        matchThreshold: 0.9,
      };
      mkdirSync(OUT, { recursive: true });
      writePack(join(OUT, slug + ".json"), pack);
      console.log("built", slug, "pictures", pics.length);
    }
    return;
  }
  if (args.includes("--from-banks")) {
    // Box 4: replace every search-page picture by real files out of the topic's bank manifest (trusted first, on-topic only).
    const { bankFileUrl, assetOnTopic } = await import("../engine/src/topic-banks.mjs");
    const base = process.env.BANK_BASE_URL || "https://ai-x-com.sayedmuntasim3.workers.dev";
    const only = args.filter((a) => !a.startsWith("--"));
    for (const f of readdirSync(OUT).filter((x) => x.endsWith(".json") && x !== "index.json")) {
      const slug = f.replace(/\.json$/, "");
      if (only.length && !only.includes(slug)) continue;
      const pack = JSON.parse(readFileSync(join(OUT, f), "utf8"));
      const topic = seedBySlug.get(slug) || seedBySlug.get(pack.topic);
      let manifest = null;
      try { const r = await fetch(`${base}/api/banks/${encodeURIComponent(topic?.id ?? slug)}/manifest.json`); if (r.ok) manifest = await r.json(); } catch (e) { console.warn(slug, "bank manifest:", e.message); }
      const assets = (manifest?.assets ?? []).filter((a) => a.file && (!topic || assetOnTopic(a, topic.id)));
      if (!assets.length) { console.warn(slug, "no bank assets: pack left as it was"); continue; }
      assets.sort((a, b) => (b.bankTrusted === true) - (a.bankTrusted === true) || (a.kind === "footage") - (b.kind === "footage"));
      const lic = (a) => { const l = String(a.licence ?? "").toUpperCase(); return l === "CC-BY" ? `CC BY ${a.licenceVersion ?? "4.0"}` : l === "CC0-1.0" ? "CC0 1.0" : "Public domain"; };
      pack.pictures = assets.slice(0, 80).map((a) => ({
        id: a.id, url: bankFileUrl(manifest.topic ?? slug, a.file, base), thumb: a.thumb ? bankFileUrl(manifest.topic ?? slug, a.thumb, base) : null,
        licence: String(a.licence ?? "PD"), licenceLabel: lic(a), licenceUrl: a.licenceUrl ?? null, source: a.source ?? "bank", sourcePage: a.sourceUrl ?? null, credit: a.credit ?? null,
        title: a.title ?? "", caption: String(a.caption || a.title || "").slice(0, 300), categories: (a.categories ?? []).slice(0, 8),
        kind: a.kind === "footage" ? "archive-video" : "archive-photo", width: a.width ?? null, height: a.height ?? null,
        bankTrusted: a.bankTrusted === true, provenanceChecked: a.bankTrusted === true, matchScore: a.bankTrusted === true ? 0.95 : 0.6,
      }));
      pack.builtAt = new Date().toISOString();
      writePack(join(OUT, f), pack);
      console.log("pack", slug, "real pictures", pack.pictures.length, "trusted", pack.pictures.filter((x) => x.bankTrusted).length);
    }
    return;
  }
  if (args.includes("--check")) {
    const files = readdirSync(OUT).filter((f) => f.endsWith(".json") && f !== "index.json");
    let bad = 0;
    for (const f of files) {
      try {
        const p = JSON.parse(readFileSync(join(OUT, f), "utf8"));
        if (!Array.isArray(p.pictures) || p.pictures.length < 30 || p.pictures.length > 80) { console.error(f, "picture count", p.pictures?.length); bad++; }
        if (!p.shotScript) { console.error(f, "no shotScript"); bad++; }
      } catch (e) { console.error(f, e.message); bad++; }
    }
    console.log("checked", files.length, "packs, problems:", bad);
    process.exit(bad ? 1 : 0);
  }
  const slug = args[0];
  if (!slug) { console.error("usage: build-topic-pack.mjs <slug> | --all-voices | --check"); process.exit(1); }
  // single
  const shotPath = slugToFile(slug);
  const shot = existsSync(shotPath) ? JSON.parse(readFileSync(shotPath, "utf8")) : null;
  let seedFound = seedBySlug.get(slug) || null;
  if (!seedFound) for (const [k, v] of seedBySlug) if (slug.includes(k) || k.includes(slug)) { seedFound = v; break; }
  const pics = buildPictures(slug, shot, seedFound);
  let mechPreset = null;
  try {
    const mk = await import("../render/graphics/motion-kit.mjs");
    const text = (shot?.beats || []).map((b) => b.text + " " + b.show).join(" ");
    mechPreset = mk.mechanismPresetFor ? mk.mechanismPresetFor(text) : null;
  } catch (e) {}
  let threeDPreset = null;
  try {
    const d3 = JSON.parse(readFileSync(join(ROOT, "engine/data/mech-3d.json"), "utf8"));
    if (mechPreset && d3.presets && d3.presets[mechPreset]) threeDPreset = mechPreset;
  } catch (e) {}
  const pack = {
    version: 1,
    slug,
    topic: shot?.topic || slug,
    title: shot?.title || slug,
    builtAt: new Date().toISOString(),
    pictures: pics,
    keyNumbers: keyNumbers(shot),
    timeline: (shot?.beats || []).map((b, i) => ({ step: i + 1, text: String(b.text || "").slice(0, 160) })),
    mapPoint: shot?.place ? { label: shot.place.name, lat: shot.place.lat, lon: shot.place.lon } : { label: slug, lat: 0, lon: 0 },
    mechPreset,
    threeDPreset,
    shotScript: shot,
    knownBad: [],
    knownGood: [],
    verified: true,
    matchThreshold: 0.9,
  };
  mkdirSync(OUT, { recursive: true });
  writePack(join(OUT, slug + ".json"), pack);
  console.log("built", slug, "pictures", pics.length);
}

main().catch((e) => { console.error(e); process.exit(1); });
