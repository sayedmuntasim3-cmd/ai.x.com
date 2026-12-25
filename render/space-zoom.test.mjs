import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { centreCrop, levelGrid, restZoom, spaceZoom, seaLevel, stateLevel, tileXY, zoomLevels } from "./space-zoom.mjs";

test("tileXY: Web Mercator tile coordinates", () => {
  const p = tileXY(0, 0, 1);
  assert.deepEqual([p.x, p.y], [1, 1]);
  const teton = tileXY(43.9097, -111.5372, 13);
  assert.equal(Math.floor(teton.x), 1557); // (68.4628 / 360) * 8192 = 1557.9
  assert.ok(teton.y > 2900 && teton.y < 3000);
});

test("levelGrid and centreCrop: the point at the centre of one fixed-size crop at every level", () => {
  for (let z = 4; z <= 13; z += 1) {
    const g = levelGrid(43.9097, -111.5372, z);
    assert.equal(g.tiles.length, 24);
    const c = centreCrop(g, 16 / 9);
    assert.deepEqual([c.w, c.h], [1280, 720]);
    assert.ok(Math.abs(c.x + c.w / 2 - g.point.x) <= 1 && Math.abs(c.y + c.h / 2 - g.point.y) <= 1);
  }
});

test("spaceZoom builds an mp4 of the asked length from tiles", { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 }, async () => {
  // A relative folder, as on the render runners (".render/cards/space"): all five zooms of run 51111684763 failed on it.
  process.chdir(mkdtempSync(join(tmpdir(), "sz-")));
  const dir = join(".render", "space");
  const fetchTile = async (/** @type {string} */ url, /** @type {string} */ file) => {
    const z = Number(/\/g\/(\d+)\//.exec(url)?.[1] ?? 0);
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=0x${(z * 20).toString(16).padStart(2, "0")}6040:s=256x256`, "-frames:v", "1", file]);
    if (r.status !== 0) throw new Error("tile");
  };
  const out = await spaceZoom({ lat: 43.9097, lon: -111.5372, frames: 48, fps: 24, width: 640, height: 360, dir, fetchTile, from: 10, to: 12 });
  assert.ok(existsSync(out));
  const n = spawnSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames,width,height", "-of", "csv=p=0", out], { encoding: "utf8" }).stdout.trim();
  assert.equal(n, "640,360,48");
});

test("a whole state ends far out; a town, a dam and a name that is also a city zoom to the spot", () => {
  assert.equal(stateLevel("Idaho"), 6);
  assert.equal(stateLevel("texas"), 5);
  assert.equal(stateLevel("West Virginia"), 7);
  assert.equal(stateLevel("Rhode Island"), 8);
  for (const spot of ["Idaho Falls", "Teton Dam", "New York", "Washington", "", undefined]) assert.equal(stateLevel(spot), null);
  for (let z = 3; z <= 8; z += 1) for (const [lat, lon] of [[44.07, -114.74], [64, -152], [19.9, -155.6]]) assert.doesNotThrow(() => centreCrop(levelGrid(lat, lon, z), 16 / 9));
});

test("two shots of one place drawn at once get one whole zoom", { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "sz2-"));
  let fetched = 0;
  const fetchTile = async (/** @type {string} */ _url, /** @type {string} */ file) => {
    fetched += 1;
    assert.equal(spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x406040:s=256x256", "-frames:v", "1", file]).status, 0);
  };
  const o = { lat: 31.0768, lon: -91.5979, frames: 48, fps: 24, width: 320, height: 180, dir, fetchTile, from: 11, to: 12 };
  const [a, b] = await Promise.all([spaceZoom(o), spaceZoom(o)]);
  assert.equal(a, b);
  assert.equal(fetched, 48); // 24 tiles a level, each once
});

test("a place at sea keeps a coast in the frame; a place on land still ends at the street's scale", () => {
  const rig = Number(seaLevel(28.7366, -88.3659)), gulf = Number(seaLevel(25, -90));
  assert.ok(rig <= 9 && rig >= 7, `the rig, 66 km off Louisiana, ended at level ${rig}`);
  assert.ok(gulf < rig, "the middle of the gulf stays farther out than the rig");
  assert.equal(seaLevel(29.7604, -95.3698), null);
  assert.deepEqual(zoomLevels({ lat: 28.7366, lon: -88.3659, label: "Deepwater Horizon" }), { from: 3, to: rig });
  assert.deepEqual(zoomLevels({ lat: 29.7604, lon: -95.3698, label: "Houston" }), {});
  assert.deepEqual(zoomLevels({ lat: 37.8199, lon: -122.4783, label: "Golden Gate Bridge" }), {}, "a bridge over water by the shore keeps its close view");
  assert.deepEqual(zoomLevels({ lat: 44, lon: -114, label: "Idaho" }), { from: 3, to: 6 });
});

test("the zoom never stands still: it slows at 1.5x and is still closing in at its last frame", () => {
  const at = (/** @type {number} */ on, /** @type {number} */ n, /** @type {number} */ per) => {
    const m = /lt\(on,([\d.]+)\),pow\(2,on\/([\d.]+)\),1\.5\+0\.1\*\(on-[\d.]+\)\/([\d.]+)\)/.exec(restZoom(n, per));
    assert.ok(m);
    return on < Number(m[1]) ? 2 ** (on / Number(m[2])) : 1.5 + (0.1 * (on - Number(m[1]))) / Number(m[3]);
  };
  for (const [n, per] of [[110, 20], [90, 35], [40, 2]]) {
    for (let on = 1; on < n; on += 1) assert.ok(at(on, n, per) > at(on - 1, n, per), `frame ${on} of ${n}`);
    assert.ok(Math.abs(at(n - 1, n, per) - 1.6) < 0.001, "ends as close as before, so a coast at sea stays in view");
  }
});
