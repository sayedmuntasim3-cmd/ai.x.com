import test from "node:test";
import assert from "node:assert/strict";
import { LOGO_KEEP, clipLogo, cropAway, lookTimes } from "./clip-logo.mjs";

const W = 128, H = 72;
/** A moving picture (soft waves that drift each frame) with an optional still mark in a corner. */
function frame(seed, mark) {
  const g = new Uint8Array(W * H);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) g[y * W + x] = Math.round(120 + 50 * Math.sin((x + seed * 9) / 6) + 30 * Math.cos((y + seed * 5) / 7));
  if (mark) for (let y = 4; y < 14; y += 1) for (let x = W - 26; x < W - 4; x += 1) g[y * W + x] = (x + y) % 2 ? 255 : 0;
  return { gray: g, w: W, h: H };
}

test("cropAway cuts the named corner away and keeps the opposite one", () => {
  assert.equal(cropAway("top-right"), `crop=iw*${LOGO_KEEP}:ih*${LOGO_KEEP}:0:ih*0.24`);
  assert.equal(cropAway("bottom-left"), `crop=iw*${LOGO_KEEP}:ih*${LOGO_KEEP}:iw*0.24:0`);
  assert.equal(cropAway("top-left"), `crop=iw*${LOGO_KEEP}:ih*${LOGO_KEEP}:iw*0.24:ih*0.24`);
  assert.equal(cropAway("bottom-right"), `crop=iw*${LOGO_KEEP}:ih*${LOGO_KEEP}:0:0`);
  assert.equal(cropAway(""), "");
});

test("lookTimes reads the first, middle and last moment of the window", () => {
  assert.deepEqual(lookTimes(10, 4), [10.15, 12, 13.85]);
  assert.deepEqual(lookTimes(0, 0.4).map((t) => Math.round(t * 100) / 100), [0.1, 0.2, 0.3]);
});

test("clipLogo finds a still mark in a moving clip, and not in a clean one or in a corner the film covers", async () => {
  let k = 0;
  const marked = await clipLogo({ file: "x", at: 0, need: 3, grab: async () => frame(++k, true) });
  assert.equal(marked.found, true);
  assert.equal(marked.corner, "top-right");
  const clean = await clipLogo({ file: "x", at: 0, need: 3, grab: async () => frame(++k, false) });
  assert.equal(clean.found, false);
  const covered = await clipLogo({ file: "x", at: 0, need: 3, skip: new Set(["top-right"]), grab: async () => frame(++k, true) });
  assert.equal(covered.found, false);
});
