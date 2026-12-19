import assert from "node:assert/strict";
import { test } from "node:test";
import { boxArea, boxOverlap, emptySides, heroWordsFit, heroCrop, heroesFor, paperBorder, saliencyBox } from "../src/thumb-hero.mjs";
import heroes from "../data/thumb-heroes.json" with { type: "json" };

test("the hero crop makes the subject >= 41 % of the frame, keeps >= 80 % of it, never leaves the picture and leaves a strip for the words", () => {
  // The Deepwater fire (3219x2412): the burning rig marked by eye.
  const r = heroCrop({ pw: 3219, ph: 2412, subject: { x0: 0.35, y0: 0.15, x1: 0.8, y1: 0.88 }, minWords: { w: 500, h: 200 } });
  assert.ok(r);
  assert.ok(r.share >= 41 && r.share <= 80, `share ${r.share}`);
  assert.ok(r.kept >= 0.8);
  assert.ok(r.crop.x >= 0 && r.crop.y >= 0 && r.crop.x + r.crop.w <= 3219 && r.crop.y + r.crop.h <= 2412);
  assert.ok(r.sourcePx >= 1280, "real pixels, no enlargement");
  assert.ok(r.side && r.side.x1 - r.side.x0 >= 500);
  assert.equal(boxOverlap(r.subject, r.side), 0, "the words' strip never touches the subject");
});

test("a subject too small or too wide for 50 % and a words strip gives no crop (the caller tries the next picture)", () => {
  assert.equal(heroCrop({ pw: 1920, ph: 1080, subject: { x0: 0.45, y0: 0.45, x1: 0.55, y1: 0.55 }, minWords: { w: 500, h: 200 } }), null);
  assert.equal(heroCrop({ pw: 1920, ph: 1080, subject: { x0: 0, y0: 0, x1: 1, y1: 1 }, minWords: { w: 500, h: 200 } }), null);
});

test("the words fit their room as large as possible, never under the floor", () => {
  const widthOf = (/** @type {string} */ l) => l.length * 0.7;
  const f = heroWordsFit("114 DEAD", { w: 600, h: 400 }, widthOf, { minSize: 150, maxSize: 230, capRatio: 0.73 });
  assert.ok(f && f.size >= 150 && f.w <= 600 && f.h <= 400);
  assert.equal(heroWordsFit("THE WHOLE STRUCTURE FAILED", { w: 300, h: 400 }, widthOf, { minSize: 150, maxSize: 230 }), null);
});

test("saliency finds the bright wreck on a flat ground; a print's paper border is cut away", () => {
  const w = 96, h = 54, rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const i = 3 * (y * w + x);
    const paper = x < 6 || x >= 90 || y < 4 || y >= 50;
    const wreck = x >= 55 && x < 85 && y >= 10 && y < 45;
    const [r, g, b] = paper ? [245, 245, 242] : wreck ? [220, 110, 30] : [40, 50, 60];
    rgb[i] = r; rgb[i + 1] = g; rgb[i + 2] = b;
  }
  const use = paperBorder(rgb, w, h);
  assert.ok(use.x0 > 0.05 && use.x1 < 0.95 && use.y0 > 0.05 && use.y1 < 0.95, JSON.stringify(use));
  const s = saliencyBox(rgb, w, h, use);
  assert.ok(s.box.x0 >= 0.5 && s.box.x1 <= 0.95, JSON.stringify(s.box));
  assert.ok(s.peak.x > 0.55 && s.peak.x < 0.9);
});

test("the empty sides of a frame are listed largest first; the marked heroes are found by topic", () => {
  const sides = emptySides({ x0: 600, y0: 0, x1: 1280, y1: 720 }, 1280, 720);
  assert.equal(sides[0].side, "left");
  assert.ok(boxArea(sides[0]) > 0);
  assert.equal(heroesFor(heroes, "Hyatt Regency walkway collapse, Kansas City, 1981")?.id, "hyatt-regency-walkway");
  assert.equal(heroesFor(heroes, "Deepwater Horizon")?.id, "deepwater-horizon");
  assert.equal(heroesFor(heroes, "Silver Bridge, Point Pleasant"), null);
  for (const t of Object.values(heroes.topics)) for (const hh of t.heroes) {
    if (!hh.subject) continue;
    for (const b of [hh.subject, hh.failure.box]) assert.ok(b.x0 < b.x1 && b.y0 < b.y1 && b.x0 >= 0 && b.y1 <= 1, JSON.stringify(b));
    assert.ok(hh.failure.x >= hh.subject.x0 && hh.failure.x <= hh.subject.x1, "the failure is on the subject");
  }
});

test("a larger trim gives the subject's core: a box inside the full subject box (wide photographs, 18 Dec)", () => {
  const w = 64, h = 36, rgb = new Uint8Array(w * h * 3).fill(90);
  // A wide bright band (the scene) with a brighter block in it (the ruin).
  for (let y = 10; y < 28; y += 1) for (let x = 4; x < 60; x += 1) { const i = 3 * (y * w + x); rgb[i] = 170; rgb[i + 1] = 160; rgb[i + 2] = 150; }
  for (let y = 14; y < 26; y += 1) for (let x = 24; x < 40; x += 1) { const i = 3 * (y * w + x); rgb[i] = 250; rgb[i + 1] = 60; rgb[i + 2] = 20; }
  const full = saliencyBox(rgb, w, h).box, core = saliencyBox(rgb, w, h, undefined, 0.2).box;
  assert.ok(core.x0 >= full.x0 && core.x1 <= full.x1 && core.y0 >= full.y0 && core.y1 <= full.y1);
  assert.ok((core.x1 - core.x0) * (core.y1 - core.y0) < (full.x1 - full.x0) * (full.y1 - full.y0));
});
