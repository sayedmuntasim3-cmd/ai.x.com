#!/usr/bin/env node
// Fills the topic packs' mapPoint (0,0 means "not set") from the pack's place, with a cached free geocoder, so the GEOMAP
// zoom map can stand where a picture does not. Only a pack with lat 0 and lon 0 is touched; nothing is removed.
//   node scripts/fill-map-points.mjs [--dry]
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { geocode } from "../engine/src/gazetteer.mjs";
import { bankSeedFromPack, topicSeed } from "../engine/src/topic-banks.mjs";

const dir = join("engine", "data", "topic-packs");
const cacheFile = join("engine", "data", "gazetteer-cache.json");
// The pack's place as a city-and-state a geocoder can tell apart, where the seed's place is a state, a river or a district
// ("Washington" is the state of the Tacoma bridge, not the capital). City level: the zoom map shows the region, not the pin's street.
const PLACE = { "tacoma-narrows": "Tacoma, Washington", "boston-molasses-flood": "Boston, Massachusetts", "st-francis-dam": "Santa Clarita, California", "teton-dam": "Rexburg, Idaho" };
const dry = process.argv.includes("--dry");
/** @type {Record<string, any>} */
let cache = {};
try { cache = JSON.parse(await readFile(cacheFile, "utf8")); } catch { cache = {}; }
for (const f of (await readdir(dir)).filter((n) => n.endsWith(".json") && n !== "index.json")) {
  const path = join(dir, f);
  const pack = JSON.parse(await readFile(path, "utf8"));
  const mp = pack.mapPoint;
  if (mp && (Number(mp.lat) !== 0 || Number(mp.lon) !== 0)) { console.log(`${f}: already set`); continue; }
  const seed = topicSeed(pack.slug) ?? bankSeedFromPack(pack);
  const place = String(PLACE[pack.slug] ?? pack.place ?? seed?.place ?? "").trim();
  if (!place) { console.log(`${f}: the pack names no place`); continue; }
  cache[place] ??= await geocode(place).catch(() => null);
  const g = cache[place];
  if (!g) { console.log(`${f}: "${place}" not found`); continue; }
  console.log(`${f}: "${place}" -> ${g.label} (${g.lat}, ${g.lon})`);
  if (!dry) await writeFile(path, JSON.stringify({ ...pack, mapPoint: { label: g.label, lat: g.lat, lon: g.lon } }, null, 2) + "\n");
  await new Promise((r) => setTimeout(r, 400));
}
if (!dry) await writeFile(cacheFile, JSON.stringify(cache, null, 1) + "\n");
