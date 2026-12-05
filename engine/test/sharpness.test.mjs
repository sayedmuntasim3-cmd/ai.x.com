import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { toGrayscale, laplacianVariance, sharpnessDelta } from "../src/sharpness.mjs";

describe("sharpness", () => {
  it("laplacianVariance is 0 for a flat image", () => {
    const img = { width: 5, height: 5, gray: new Float32Array(25).fill(128) };
    assert.equal(laplacianVariance(img), 0);
  });

  it("laplacianVariance is > 0 for an image with edges", () => {
    const gray = new Float32Array(25);
    for (let i = 0; i < 25; i += 1) gray[i] = i % 2 === 0 ? 0 : 255;
    const img = { width: 5, height: 5, gray };
    assert.ok(laplacianVariance(img) > 0);
  });

  it("toGrayscale converts RGBA to luminance", () => {
    const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]);
    const g = toGrayscale(rgba, 2, 1);
    assert.equal(g.length, 2);
    assert.ok(Math.abs(g[0] - 76.245) < 0.1);
    assert.ok(Math.abs(g[1] - 149.685) < 0.1);
  });

  it("sharpnessDelta reports improved when after is sharper", () => {
    const flat = { width: 5, height: 5, gray: new Float32Array(25).fill(128) };
    const edgy = { width: 5, height: 5, gray: new Float32Array(25) };
    for (let i = 0; i < 25; i += 1) edgy.gray[i] = i % 2 === 0 ? 0 : 255;
    const d = sharpnessDelta(flat, edgy);
    assert.equal(d.improved, true);
    assert.ok(d.after > d.before);
  });
});
