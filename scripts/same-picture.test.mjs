import assert from "node:assert/strict";
import test from "node:test";
import { mountBox, samePairs } from "./same-picture.mjs";
import { locMaster } from "./build-bank.mjs";

/** A made-up photograph: blocks of grey from a seed, so that two seeds are two pictures. */
function scene(seed, w = 200, h = 150, crop = 0, light = 0) {
  const data = new Uint8Array(w * h * 3);
  let s = seed;
  const cells = Array.from({ length: 14 * 14 }, () => (s = (s * 48271) % 2147483647) % 220);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const u = crop + (x / w) * (1 - 2 * crop), v = crop + (y / h) * (1 - 2 * crop);
    data.fill(cells[Math.floor(v * 14) * 14 + Math.floor(u * 14)] + light, (y * w + x) * 3, (y * w + x) * 3 + 3);
  }
  return { w, h, data };
}

test("a second scan of one photograph (smaller, lighter, trimmed) is found; another photograph is not", () => {
  assert.deepEqual(samePairs([scene(7), scene(99), scene(7, 160, 120, 0.04, 25)]), [[0, 2]]);
});

test("the photograph inside a mount is found; a picture without a mount has none", () => {
  const inner = scene(11, 120, 90), card = { w: 200, h: 150, data: new Uint8Array(200 * 150 * 3).fill(235) };
  for (let y = 0; y < 90; y += 1) card.data.set(inner.data.subarray(y * 360, y * 360 + 360), ((y + 30) * 200 + 40) * 3);
  const box = mountBox(card);
  assert.ok(box);
  [0.2, 0.2, 0.8, 0.8].forEach((v, i) => assert.ok(Math.abs(box[i] - v) < 0.03, `side ${i}: ${box[i]}`));
  assert.equal(mountBox(scene(11)), null);
});

test("the large master beside a Library of Congress service picture", () => {
  assert.equal(locMaster("https://tile.loc.gov/storage-services/service/pnp/stereo/1s00000/1s08889v.jpg"), "https://tile.loc.gov/storage-services/master/pnp/stereo/1s00000/1s08889u.tif");
  assert.equal(locMaster("https://tile.loc.gov/image-services/iiif/service:pnp:stereo:1s00000:1s08889/full/!1920,1920/0/default.jpg"), "https://tile.loc.gov/storage-services/master/pnp/stereo/1s00000/1s08889u.tif");
  assert.equal(locMaster("https://upload.wikimedia.org/a/b.jpg"), null);
});
