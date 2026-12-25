import { test } from "node:test";
import assert from "node:assert/strict";
import { GEOMAP, MAP_STYLE } from "./motion-kit.mjs";
import { mapSvg, projectPoint } from "../maps.mjs";

const FRAME = { width: 1920, height: 1080, fps: 30, seconds: 8 };
const TACOMA = { lat: 47.27, lon: -122.55, label: "Tacoma Narrows", context: "Washington", source: "FWA report, 1941" };

test("the fly-in opens on the globe, then the country, then the site", () => {
  assert.deepEqual([...MAP_STYLE.spans], [300, 60, 13], "globe, country, site: each span inside the one before");
  const html = GEOMAP.html(TACOMA, FRAME);
  for (let i = 0; i < 3; i += 1) assert.match(html, new RegExp(`class="ly l${i}"`), `layer ${i} is drawn`);
  assert.match(html, /"S":3/, "the page knows it has three stages");
  assert.equal(MAP_STYLE.windows.length, 3);
  assert.ok(MAP_STYLE.windows[0][0] < MAP_STYLE.windows[1][0] && MAP_STYLE.windows[1][0] < MAP_STYLE.windows[2][0], "the stages follow each other");
});

test("a shot with no room for the fly-in keeps the one-raster zoom", () => {
  const html = GEOMAP.html({ ...TACOMA, fly: "none" }, FRAME);
  assert.equal((html.match(/class="ly l/g) ?? []).length, 1);
  assert.match(html, /"S":1/);
});

test("a route is drawn on the site's own projection, from the pin to the places it names", () => {
  const html = GEOMAP.html({ ...TACOMA, route: [{ lat: 47.6, lon: -122.33 }], flow: true }, FRAME);
  assert.match(html, /class="rt"/);
  assert.match(html, /class="rtr"/);
  assert.match(html, /pathLength="1"/);
  assert.match(html, /"route":true/);
  const center = projectPoint({ lat: 47.27, lon: -122.55, width: 1920, height: 1080, spanDeg: 13 }, 47.27, -122.55);
  assert.equal(Math.round(center.x), 960);
  assert.equal(Math.round(center.y), 540);
});

test("a place returns in the same style every time: the drawing is a pure function of the place", () => {
  const a = GEOMAP.html(TACOMA, FRAME);
  const b = GEOMAP.html({ ...TACOMA }, FRAME);
  assert.equal(a, b, "the same place, the same map, in this film and the next");
  assert.equal(mapSvg({ lat: 47.27, lon: -122.55, width: 400, height: 300, spanDeg: 13 }), mapSvg({ lat: 47.27, lon: -122.55, width: 400, height: 300, spanDeg: 13 }));
});

test("a bad coordinate is refused, never drawn somewhere else", () => {
  assert.throws(() => GEOMAP.html({ lat: 120, lon: 0 }, FRAME), /lat and lon/);
});

test("the flight lasts a share of the clip, and a map with names reaches the site in time to be read", () => {
  const plain = GEOMAP.html(TACOMA, FRAME), named = GEOMAP.html({ ...TACOMA, span: 0.3, places: [{ lat: 47.3, lon: -122.5, name: "Town" }] }, FRAME);
  assert.match(plain, /D\.W\[i\]\.map\(\(x\)=>x\*T\)/, "windows are shares of the clip, not seconds");
  assert.ok(named.includes(JSON.stringify(MAP_STYLE.readWindows).slice(1, -1)));
  assert.ok(MAP_STYLE.readWindows[2][0] + MAP_STYLE.fade <= 0.45);
  assert.ok(MAP_STYLE.readWindows[1][1] >= MAP_STYLE.readWindows[2][0], "no empty moment between two stages");
});
