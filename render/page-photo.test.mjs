import test from "node:test";
import assert from "node:assert/strict";
import { isReportPage, onPhoto, pagePhoto, pagePhotos } from "./page-photo.mjs";

/** A white page with dark boxes. @param {number[][]} boxes [x, y, w, h] in pixels */
const page = (boxes, w = 256, h = 340, ink = 90) => {
  const g = new Uint8Array(w * h).fill(245);
  for (const [x, y, bw, bh] of boxes) for (let r = y; r < y + bh; r += 1) for (let c = x; c < x + bw; c += 1) g[r * w + c] = ink;
  return /** @type {const} */ ([g, w, h]);
};
const TYPE = Array.from({ length: 30 }, (_, i) => [40 + (i % 15) * 12, 170 + Math.floor(i / 15) * 8, 7, 3]);

test("a report page is shown for its first photograph, not its paper, its caption or its second photograph", () => {
  const p = page([[50, 20, 150, 110], ...TYPE, [50, 200, 150, 110]]);
  assert.equal(pagePhotos(...p).length, 2);
  const f = pagePhoto(...p);
  assert.ok(f && Math.abs(f.x - 50 / 256) < 0.02 && Math.abs(f.y - 20 / 340) < 0.02 && Math.abs(f.w - 150 / 256) < 0.03 && Math.abs(f.h - 110 / 340) < 0.03, JSON.stringify(f));
  assert.equal(onPhoto({ x: 0.3, y: 0.1, w: 0.2, h: 0.2 }, f), true);
  assert.equal(onPhoto({ x: 0.1, y: 0.45, w: 0.8, h: 0.15 }, f), false, "a framing on the caption");
});

test("a page of type, a drawing in lines and a picture that fills its page stay whole", () => {
  assert.equal(pagePhoto(...page(TYPE)), null);
  assert.equal(pagePhoto(...page([[40, 40, 180, 2], [40, 40, 2, 250], [220, 40, 2, 250], [40, 290, 180, 2]])), null);
  assert.equal(pagePhoto(...page([[2, 2, 252, 300]])), null);
});

test("only a scanned page's own address counts", () => {
  assert.equal(isReportPage({ sourcePageUrl: "https://archive.org/details/investigationofk143mars/page/n61" }), true);
  assert.equal(isReportPage({ sourcePageUrl: "https://archive.org/details/some-photo" }), false);
});
