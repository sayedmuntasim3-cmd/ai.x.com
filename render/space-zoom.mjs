/**
 * From space to the place: a real satellite zoom onto a map card's point, level by level, each level's picture taking
 * over where the one before has doubled (a web-map tile pyramid: one zoom level up is exactly twice the scale, so the cut
 * between levels does not show). The pictures are Sentinel-2 cloudless 2016 by EOX IT Services (CC BY 4.0, "Contains
 * modified Copernicus Sentinel data 2016"); the 2016 layer is the free one, the later years are non-commercial.
 * The renderer (render/render-film.mjs, a card with `map`) uses it first and keeps its drawn map when the tiles cannot be
 * had. Owner, 19 Dec: "place names -> a zoom from space to the exact place".
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { coastReach } from "./maps.mjs";

export const SPACE_ZOOM = Object.freeze({
  tiles: "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg",
  credit: "Sentinel-2 cloudless 2016 by EOX (CC BY 4.0), contains modified Copernicus Sentinel data",
  from: 4, to: 13, cols: 6, rows: 4, tile: 256, hold: 0.35,
});

/** US states by how close the zoom may end and still show the whole state (web-map level; 6 is about 800 km of height). New York and Washington are left out: a film means the city as often. */
const STATE_LEVEL = Object.freeze({
  4: "alaska", 5: "california texas montana",
  6: "alabama arizona arkansas colorado florida georgia idaho illinois iowa kansas kentucky louisiana maine michigan minnesota mississippi missouri nebraska nevada,new mexico,north carolina,north dakota,oklahoma oregon,south dakota,tennessee utah virginia wisconsin wyoming",
  7: "hawaii indiana maryland ohio pennsylvania,south carolina,west virginia,massachusetts,new hampshire,vermont", 8: "connecticut delaware,new jersey,rhode island",
});
const STATES = new Map(Object.entries(STATE_LEVEL).flatMap(([z, names]) => names.split(",").flatMap((n) => (/^(new|north|south|west|rhode) /.test(n) ? [n] : n.split(" "))).map((n) => [n, Number(z)])));

/**
 * The level a zoom onto a whole state ends at, or null for a spot. Zoomed to a street's scale, "Idaho" was a square on a
 * nameless mountain at the state's centre (Teton run 51181647116).
 * @param {string | undefined} label @returns {number | null}
 */
export const stateLevel = (label) => STATES.get(String(label ?? "").trim().toLowerCase()) ?? null;

/**
 * The level a zoom onto a point at sea ends at, or null on land: the closest one with a coast still in the frame. At a
 * street's scale the open sea is one flat blue, so 8 of the 10 maps of the Deepwater film were an empty plate (run 51461947355).
 * @param {number} lat @param {number} lon @returns {number | null}
 */
export function seaLevel(lat, lon) {
  const reach = coastReach(lon, lat);
  // A bridge or a pier within about 3 km of the shore has its coast in the close view already.
  if (reach === null || reach < 0.03) return null;
  // Half the height seen at the end of the last level: 720 px at 1.6x, under the film's 2.39 bars, and the coast well inside, so it reads as land.
  const half = (1280 / 2.39 / 2 / 1.6) * 0.45;
  const perDegree = (/** @type {number} */ z) => (2 ** z * SPACE_ZOOM.tile) / (360 * Math.cos((lat * Math.PI) / 180));
  let z = SPACE_ZOOM.to;
  while (z > SPACE_ZOOM.from && reach * perDegree(z) > half) z -= 1;
  return z;
}

/**
 * The levels of a map card's zoom: a whole state, a point at sea, or a spot on land.
 * @param {{ lat: number, lon: number, label?: string }} map @returns {{ from?: number, to?: number }}
 */
export function zoomLevels(map) {
  const to = stateLevel(map.label) ?? seaLevel(Number(map.lat), Number(map.lon));
  return to === null || to >= SPACE_ZOOM.to ? {} : { from: 3, to };
}

/** The point's place in the tile pyramid at zoom z: tile x/y with their fractions (Web Mercator). @param {number} lat @param {number} lon @param {number} z */
export function tileXY(lat, lon, z) {
  const n = 2 ** z;
  const la = Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n };
}

/**
 * The tiles of one level, a cols x rows block around the point, and where the point falls inside the block (pixels).
 * @param {number} lat @param {number} lon @param {number} z @param {{ cols?: number, rows?: number, tile?: number }} [o]
 */
export function levelGrid(lat, lon, z, o = {}) {
  const cols = o.cols ?? SPACE_ZOOM.cols, rows = o.rows ?? SPACE_ZOOM.rows, size = o.tile ?? SPACE_ZOOM.tile;
  const p = tileXY(lat, lon, z);
  const x0 = Math.floor(p.x - cols / 2 + 0.5), y0 = Math.floor(p.y - rows / 2 + 0.5);
  const n = 2 ** z;
  const tiles = [];
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) tiles.push({ z, x: (((x0 + c) % n) + n) % n, y: Math.max(0, Math.min(n - 1, y0 + r)), col: c, row: r });
  return { tiles, point: { x: (p.x - x0) * size, y: (p.y - y0) * size }, width: cols * size, height: rows * size };
}

/**
 * The crop of a level centred on the point, at the frame's shape and one fixed size for every level: the next level at 1x
 * must show exactly what this one shows at 2x, so no level may be cropped wider than another. With a 6x4 block the point
 * sits within half a tile of the middle, so 1280 px wide (720 high at 16:9) always fits.
 * @param {{ point: { x: number, y: number }, width: number, height: number }} g @param {number} aspect @param {number} [width]
 */
export function centreCrop(g, aspect, width = 1280) {
  const w = Math.floor(width / 2) * 2, h = Math.floor(width / aspect / 2) * 2;
  const x = Math.round(g.point.x - w / 2), y = Math.round(g.point.y - h / 2);
  if (x < 0 || y < 0 || x + w > g.width || y + h > g.height) throw new Error(`the point is too near the block's edge for a ${w}x${h} crop`);
  return { x, y, w, h };
}

/** @param {string} bin @param {string[]} args */
function run(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok(undefined) : fail(new Error(err.slice(-300)))));
  });
}

/** @param {string} url @param {string} file */
async function download(url, file) {
  const res = await fetch(url, { headers: { "user-agent": "ZuponaStudio/1.0 (documentary maps)" }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`tile HTTP ${res.status}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

/**
 * The zoom as an mp4 of exactly `frames` frames: one segment per level, each doubling in scale (an exponential zoom, which
 * reads as an even speed), then a short hold on the place. Cached by point, size and length.
 * @param {{ lat: number, lon: number, frames: number, fps: number, width: number, height: number, dir: string, ffmpeg?: string, fetchTile?: (url: string, file: string) => Promise<void>, from?: number, to?: number }} o
 * @returns {Promise<string>} the mp4's path
 */
export function spaceZoom(o) {
  // Two shots of one place with one length ask for the same file at the same time (shots are drawn three at once): the
  // second waits for the first. Drawing both wrote over each other's pieces and left a zoom of 41 frames in place of 140.
  const key = [o.dir, o.lat.toFixed(4), o.lon.toFixed(4), o.frames, o.fps, o.width, o.height, o.from, o.to].join("|");
  const busy = drawing.get(key) ?? drawZoom(o).finally(() => drawing.delete(key));
  drawing.set(key, busy);
  return busy;
}

/**
 * The last level's zoom over its `n` frames: as fast as the levels before it up to 1.5x, then slowly on to 1.6x at the last frame.
 * @param {number} n @param {number} per @returns {string} an ffmpeg expression of `on`
 */
export function restZoom(n, per) {
  const slow = Math.min(per * Math.log2(1.5), n - 2);
  return `if(lt(on,${slow.toFixed(2)}),pow(2,on/${per}),1.5+0.1*(on-${slow.toFixed(2)})/${(n - 1 - slow).toFixed(2)})`;
}

/** Zooms being drawn now. @type {Map<string, Promise<string>>} */
const drawing = new Map();

/** @param {Parameters<typeof spaceZoom>[0]} o @returns {Promise<string>} */
async function drawZoom(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const from = o.from ?? SPACE_ZOOM.from, to = o.to ?? SPACE_ZOOM.to;
  const key = createHash("sha1").update(JSON.stringify({ lat: o.lat.toFixed(4), lon: o.lon.toFixed(4), f: o.frames, fps: o.fps, w: o.width, h: o.height, from, to, v: 2 })).digest("hex").slice(0, 16);
  mkdirSync(o.dir, { recursive: true });
  const out = join(o.dir, `space-${key}.mp4`);
  if (existsSync(out)) return out;
  const get = o.fetchTile ?? download;
  const levels = [];
  for (let z = from; z <= to; z += 1) {
    const g = levelGrid(o.lat, o.lon, z);
    const files = [];
    for (const t of g.tiles) {
      const f = join(o.dir, `tile-${t.z}-${t.x}-${t.y}.jpg`);
      if (!existsSync(f)) await get(SPACE_ZOOM.tiles.replace("{z}", String(t.z)).replace("{x}", String(t.x)).replace("{y}", String(t.y)), f);
      files.push(f);
    }
    const crop = centreCrop(g, o.width / o.height);
    const level = join(o.dir, `level-${key}-${z}.png`);
    const layout = g.tiles.map((t) => `${t.col * SPACE_ZOOM.tile}_${t.row * SPACE_ZOOM.tile}`).join("|");
    await run(ffmpeg, ["-v", "error", "-y", ...files.flatMap((f) => ["-i", f]), "-filter_complex", `${files.map((_, i) => `[${i}]scale=${SPACE_ZOOM.tile}:${SPACE_ZOOM.tile},setsar=1[t${i}]`).join(";")};${files.map((_, i) => `[t${i}]`).join("")}xstack=inputs=${files.length}:layout=${layout},crop=${crop.w}:${crop.h}:${crop.x}:${crop.y}`, "-frames:v", "1", level]);
    levels.push(level);
  }
  // Frames: an equal share of the zoom for every level, the hold on the last.
  const hold = Math.max(1, Math.round(o.frames * SPACE_ZOOM.hold));
  const per = Math.max(2, Math.floor((o.frames - hold) / levels.length));
  const parts = [];
  for (let i = 0; i < levels.length; i += 1) {
    const last = i === levels.length - 1;
    const n = last ? o.frames - per * (levels.length - 1) : per;
    const part = join(o.dir, `zoom-${key}-${i}.mp4`);
    // Up to 2x over this level's share (2^(on/per)), then the next level starts at 1x on the same ground; the last level
    // slows at 1.5x and creeps to 1.6x until its last frame: held still, a dark sea was a frozen picture (Deepwater 51779704511).
    const zexpr = last ? restZoom(n, per) : `pow(2,on/${per})`;
    await run(ffmpeg, ["-v", "error", "-y", "-loop", "1", "-i", levels[i], "-vf", `scale=${o.width * 2}:${o.height * 2}:flags=lanczos,zoompan=z='${zexpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${o.width}x${o.height}:fps=${o.fps},setsar=1,format=yuv420p`, "-frames:v", String(n), "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", part]);
    parts.push(part);
  }
  const list = join(o.dir, `zoom-${key}.txt`);
  // ffmpeg reads these names from the list's own folder: a relative work folder (".render" on every runner) must not be joined twice.
  writeFileSync(list, parts.map((p) => `file '${basename(p)}'`).join("\n"));
  await run(ffmpeg, ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", `${out}.part.mp4`]);
  renameSync(`${out}.part.mp4`, out);
  return out;
}
