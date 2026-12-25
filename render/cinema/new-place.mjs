// A place the studio can film from its name alone: node render/cinema/new-place.mjs "St. Francis Dam" [--out file.json]
// Wikipedia's coordinate, the free USGS ground under it (United States only), and three camera moves that find their own path
// (auto_camera.py). It shows the place as it is TODAY: nothing that happened there is invented.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { placeForTopic, placeId, placeName } from "./cinema-shots.mjs";
import { wikiSpot } from "../../engine/src/gazetteer.mjs";

const DATA = new URL("../../engine/data/cinema/", import.meta.url);
const LOOKS = JSON.parse(readFileSync(new URL("teton-dam.json", DATA), "utf8")).looks;

/** USGS heights and aerial photographs cover the United States: the lower 48, Alaska and Hawaii. @param {number} lat @param {number} lon */
export const onUsgs = (lat, lon) =>
  (lat > 24.4 && lat < 49.1 && lon > -124.9 && lon < -66.8) || (lat > 54 && lat < 71.5 && lon > -168 && lon < -130) || (lat > 18.8 && lat < 22.4 && lon > -160.4 && lon < -154.7);

/** The spec of a place nobody planned. @param {string} name @param {{ lat: number, lon: number }} spot */
export function autoPlace(name, spot) {
  const LAND = "(?:canyon|valley|gorge)";
  const shot = (/** @type {string} */ id, /** @type {string} */ look, /** @type {number} */ seconds, /** @type {string[]} */ say, /** @type {any} */ adjust) =>
    ({ id, look, seconds, camera: id, shake: 0.2, say, ...(adjust ? { adjust } : {}) });
  return {
    id: placeId(name), title: name, today: true, lat: spot.lat, lon: spot.lon, half: 1000, far: { half: 16000, zoom: 13 }, looks: LOOKS,
    facts: { coordinate: "Wikipedia", ground: "USGS 3DEP heights and aerial photographs (public domain): the place today" },
    aliases: [name.toLowerCase()],
    // Quiet lines about the land itself. Never the event: this is the place as it stands today, in daylight.
    shots: [
      shot("arrive", "gold", 7, [`(?:drove|went|came) up (?:a|the) ${LAND}`, `(?:chose|picked|selected) (?:[a-z]+ ){0,4}${LAND}`, `(?:in|into|above) (?:a|the) (?:narrow |deep |remote )?${LAND}`], { exposure: 0.1 }),
      shot("round", "noon", 7, [`(?:walked|walk|studied|surveyed) the ${LAND}`, `${LAND} (?:walls|had|was|is)`, `side of the (?:${LAND}|dam|river)`, "hillsides?"]),
      shot("down", "noon", 6, ["(?:never|not) rebuilt", "(?:still stands?|remains?|ruins?) (?:[a-z]+ ){0,4}today", "today (?:[a-z]+ ){0,6}(?:remains?|ruins?|stands?|visit|visitors)", `empty ${LAND}`, "miles (?:north|south|east|west|northwest|northeast|southwest|southeast) of"]),
    ],
  };
}

const PACKS = new URL("../../engine/data/fact-packs/", import.meta.url);
/** The site's coordinate in the studio's own checked fact packs. @param {string} name */
export function packSpot(name) {
  const id = placeId(placeName(name));
  for (const f of readdirSync(PACKS).filter((x) => x.endsWith(".json"))) {
    const site = (JSON.parse(readFileSync(new URL(f, PACKS), "utf8")).places ?? []).find((/** @type {any} */ p) => p.role === "site" && placeId(placeName(p.name)) === id);
    if (site && Number.isFinite(site.lat) && Number.isFinite(site.lon)) return { lat: Number(site.lat), lon: Number(site.lon) };
  }
  return null;
}

/** @param {string} name @param {{ fetch?: typeof fetch, waits?: number[] }} [o] */
export async function findPlace(name, o = {}) {
  let miss = "";
  /** @type {{ lat: number, lon: number } | null} */
  let spot = packSpot(name);
  // Wikipedia turns shared machines away for a while (429): a few patient asks, only while it is busy.
  for (const wait of [0, ...(o.waits ?? [15_000, 45_000])]) {
    if (spot || (wait && !miss)) break;
    if (wait) await new Promise((r) => setTimeout(r, wait));
    miss = "";
    spot = await wikiSpot(name, { fetch: o.fetch, onMiss: (why) => { miss = why; } });
  }
  if (!spot) return { ok: false, busy: Boolean(miss), why: miss ? `Wikipedia did not answer (${miss}); ask again later` : "Wikipedia gives no coordinate for exactly this name" };
  if (!onUsgs(spot.lat, spot.lon)) return { ok: false, why: "outside the United States: no free USGS ground" };
  return { ok: true, why: "", spec: autoPlace(name, spot) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const name = process.argv[2], at = process.argv.indexOf("--out");
  if (!name) { console.error('Usage: node render/cinema/new-place.mjs "Place name" [--out file.json]'); process.exit(2); }
  // --ask: the workflow's way in. A place already planned keeps its plan; either way its id is written for plan.py.
  const ask = process.argv.indexOf("--ask"), known = placeForTopic(name);
  if (ask > 0 && known) { writeFileSync(process.argv[ask + 1], JSON.stringify({ id: known.id })); console.log(`${name}: already planned as ${known.id}.`); process.exit(0); }
  const r = await findPlace(name);
  if (!r.ok || !r.spec) { console.error(`${name}: ${r.why}.`); process.exit(1); }
  const file = at > 0 ? process.argv[at + 1] : new URL(`${r.spec.id}.json`, DATA);
  if (existsSync(file)) { console.error(`${r.spec.id} is already planned; left as it is.`); process.exit(1); }
  writeFileSync(file, JSON.stringify(r.spec, null, 1) + "\n");
  if (ask > 0) writeFileSync(process.argv[ask + 1], JSON.stringify({ id: r.spec.id }));
  console.log(`${name}: ${r.spec.lat}, ${r.spec.lon}`);
}
