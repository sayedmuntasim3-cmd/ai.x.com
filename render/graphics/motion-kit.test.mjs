import { test } from "node:test";
import assert from "node:assert/strict";
import { MOTION_TEMPLATES, MECH_PRESETS, normMechanism, mechanismPresetFor, presetSpec, cap4, lines4, PARTS, isoProject, isoSlab, beatTime, labelWidth, mechanismLabels } from "./motion-kit.mjs";
import { graphicFor, fillGraphicFor } from "./from-shot.mjs";
import { loadPlaywright } from "./render-graphic.mjs";
import { transitionFor } from "../../engine/src/timeline.mjs";
import { houseLook } from "../look.mjs";
import { SCENES, reelSeconds, presetScenes } from "./motion-kit-reel.mjs";
import { qcAnimation, safeBox, boxOverflow, marginProblem, frozenReport, collisionReport, layoutReport } from "./animation-fx-qc.mjs";
import { readFileSync, readdirSync } from "node:fs";
import { groundLook } from "./ground-look.mjs";

const F = { width: 1920, height: 1080, fps: 30, seconds: 6 };
const PRIMS = {
  title: "Primitives",
  source: "Test source",
  steps: ["Load arrives", "Member gives way", "Backup holds"],
  parts: [
    ...PARTS.beam({ x: 12, y: 30, len: 46, label: { text: "Box beam", x: 14, y: 28 } }),
    ...PARTS.column({ x: 70, y: 30, height: 30, lean: 5, step: 1, failAt: 2 }),
    ...PARTS.rod({ x1: 20, y1: 20, x2: 60, y2: 20 }),
    ...PARTS.plate({ x: 100, y: 60, width: 40, height: 10 }),
    ...PARTS.bolt({ cx: 70, cy: 58 }),
    ...PARTS.nut({ cx: 76, cy: 58 }),
    ...PARTS.weld({ x1: 20, y1: 62, x2: 40, y2: 62 }),
    ...PARTS.cable({ x1: 100, y1: 30, x2: 140, y2: 30 }),
    ...PARTS.deck({ x: 12, y: 66, width: 60 }),
    ...PARTS.tower({ x: 100, y: 24, width: 16, height: 36 }),
    ...PARTS.damBody({ x: 12, y: 12, width: 30, height: 14 }),
    ...PARTS.spillwayChute({ x: 46, y: 12, width: 20, drop: 14 }),
    ...PARTS.crack({ x: 22, y: 36, len: 18 }),
    ...PARTS.pressureArrow({ x1: 34, y1: 46, x2: 34, y2: 40 }),
    ...PARTS.loadArrow({ x: 88, y: 6, n: 3 }),
    ...isoSlab({ x: 120, y: 64, w: 20, h: 10, d: 8 }),
  ],
};

const wordsOnScreen = (/** @type {string} */ html) => [...html.matchAll(/<(?:div class="(?:cap|nm|ln)"[^>]*|text class="[lvx]"[^>]*|span)>(?:<span>)?([^<]+)</g)].map((m) => m[1]);

test("cap4 and lines4: never more than four words on a line", () => {
  assert.equal(cap4("one two three four five six"), "one two three four");
  assert.deepEqual(lines4("a b c d e f g h i"), ["a b c d", "e f g h", "i"]);
});

test("mechanism: bad specs are refused, good ones are completed", () => {
  assert.throws(() => normMechanism(/** @type {any} */ ({ parts: [] })), /parts/);
  assert.throws(() => normMechanism({ steps: ["a"], parts: [{ kind: "path", d: "M0,0 L1,1", to: { d: "M0,0 L1,1 L2,2", step: 0 } }] }), /same number/);
  const m = normMechanism({ steps: ["one two three four five", "b"], parts: [{ kind: "rect", step: 9, x: 0, y: 0, width: 1, height: 1, label: { text: "a b c d e f", x: 1, y: 1 } }] });
  assert.equal(m.n, 2);
  assert.equal(m.steps[0], "one two three four");
  assert.equal(m.parts[0].step, 1, "a step past the end is clamped, not lost");
  assert.equal(m.parts[0].label?.text, "a b c d");
});

test("mechanism presets: each is a drawable, labelled schematic that says it is not to scale", () => {
  for (const name of Object.keys(MECH_PRESETS)) {
    const html = /** @type {any} */ (MOTION_TEMPLATES.mechanism).html(presetSpec(/** @type {any} */ (name), { source: "Test source" }), F);
    assert.match(html, /window\.__seek=function\(t\)/, name);
    assert.match(html, /Schematic, not to scale/, name);
    assert.match(html, /Source: Test source/, name);
    assert.doesNotMatch(html, /@keyframes|transition:/, name);
    assert.doesNotMatch(html, /src=["']https?:|url\(https?:/, `${name} needs no network`);
    for (const line of wordsOnScreen(html)) assert.ok(line.trim().split(/\s+/).length <= 4, `${name}: "${line}" is over 4 words`);
  }
});

test("mechanismPresetFor: the sentence picks the drawing; the preventer keeps its older one", () => {
  assert.equal(mechanismPresetFor("Pressure from the well pushed up the riser."), "well");
  assert.equal(mechanismPresetFor("The cement barrier failed."), "cement");
  assert.equal(mechanismPresetFor("The column buckled under the load."), "buckling");
  assert.equal(mechanismPresetFor("The blowout preventer closed too late."), null);
  assert.equal(mechanismPresetFor("They moved to the city."), null);
});

test("geomap: the world is one vector map, the pin is a page element, and a bad place is refused", () => {
  const html = /** @type {any} */ (MOTION_TEMPLATES.geomap).html({ lat: 28.74, lon: -88.37, label: "Macondo well site in the Gulf", source: "Test" }, F);
  // BIG-9 Part 3: the fly-in is three vector layers (globe, country, site); fly "none" keeps exactly one.
  assert.equal((html.match(/class="ly l\d"/g) ?? []).length, 3);
  const one = /** @type {any} */ (MOTION_TEMPLATES.geomap).html({ lat: 28.74, lon: -88.37, label: "Macondo", fly: "none" }, F);
  assert.equal((one.match(/class="ly l\d"/g) ?? []).length, 1);
  assert.match(html, /<svg xmlns/);
  assert.match(html, /Macondo well site in/);
  assert.doesNotMatch(html, /Macondo well site in the/, "the label is cut to four words");
  assert.match(html, /Natural Earth/);
  assert.doesNotMatch(html, /#bef264/, "the house palette, not the old green");
  assert.throws(() => /** @type {any} */ (MOTION_TEMPLATES.geomap).html({ lat: 99, lon: 0 }, F), /lat and lon/);
});

test("datachart: bars for labels, a line for years, numbers only from the items", () => {
  const bars = /** @type {any} */ (MOTION_TEMPLATES.datachart).html({ title: "People on the rig", source: "USCG", items: [{ label: "On board", value: 126 }, { label: "Killed", value: 11 }] }, F);
  assert.match(bars, /class="row"/);
  assert.match(bars, /Source: USCG/);
  const line = /** @type {any} */ (MOTION_TEMPLATES.datachart).html({ title: "Years", items: [{ label: "2010", value: 1 }, { label: "2011", value: 3 }, { label: "2012", value: 2 }] }, F);
  assert.match(line, /id="ln"/);
  assert.throws(() => /** @type {any} */ (MOTION_TEMPLATES.datachart).html({ items: [{ label: "a", value: 1 }] }, F), /at least two/);
  assert.throws(() => /** @type {any} */ (MOTION_TEMPLATES.datachart).html({ items: [{ label: "a", value: "x" }, { label: "b", value: 2 }] }, F), /at least two/);
});

test("callout: a number counts up and its words stay at four a line", () => {
  const html = /** @type {any} */ (MOTION_TEMPLATES.callout).html({ value: "4,900,000", text: "barrels of oil reached the open water of the Gulf", sub: "Source" }, F);
  assert.equal((html.match(/class="ln"/g) ?? []).length, 3);
  for (const line of wordsOnScreen(html)) assert.ok(line.trim().split(/\s+/).length <= 4, line);
  assert.throws(() => /** @type {any} */ (MOTION_TEMPLATES.callout).html({ value: "many" }, F), /number/);
});

test("from-shot: the plan reaches the kit (diagram, chart, map) and keeps its fallbacks", () => {
  assert.equal(graphicFor({ type: "card", shotType: "diagram", text: "Pressure from the well pushed up the riser." })?.template, "mechanism");
  assert.equal(graphicFor({ type: "card", shotType: "diagram", text: "The blowout preventer closed too late." })?.template, "bop");
  const chart = graphicFor({ type: "card", text: "Crew", chart: { title: "Crew", bars: [{ label: "On board", value: 126, text: "126" }, { label: "Killed", value: 11, text: "11" }] } });
  assert.equal(chart?.template, "datachart");
  assert.equal(chart?.data.source, "the film's source ledger");
  assert.equal(graphicFor({ type: "card", text: "Macondo", map: { lat: 28.74, lon: -88.37, label: "Macondo" } })?.template, "geomap");
  assert.equal(graphicFor({ type: "card", text: "Route", map: { lat: 1, lon: 1, label: "A", to: { lat: 2, lon: 2, label: "B" } } }), null, "a route keeps its two-pin drawing");
  assert.equal(graphicFor({ type: "card", text: "x", graphic: { template: "callout", data: { value: 11, text: "workers lost" } } })?.template, "callout", "the plan can name a kit template outright");
});

test("transitions, grade and reel: iris, wipe and blur are read; the forensic grade exists; the reel runs 60 to 90 s", () => {
  assert.equal(transitionFor("iris into the site"), "iris");
  assert.equal(transitionFor("wipe"), "wipe");
  assert.equal(transitionFor("blur transition"), "blur");
  assert.equal(transitionFor("hard cut"), null);
  assert.match(houseLook("forensic"), /colorbalance=.*vignette/);
  assert.notEqual(houseLook("forensic"), houseLook("documentary"));
  const s = reelSeconds(SCENES);
  assert.ok(s >= 60 && s <= 90, `${s}`);
});

test("browser: a mechanism draws on, a failing part turns red, a morph reaches its end shape", { skip: !loadPlaywright() }, async () => {
  const browser = await loadPlaywright().chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.setContent(/** @type {any} */ (MOTION_TEMPLATES.mechanism).html(presetSpec("buckling"), { width: 640, height: 360, fps: 30, seconds: 6 }));
    const at = (/** @type {number} */ t) => page.evaluate((x) => { /** @type {any} */ (window).__seek(x); const c = document.querySelector('path.p[data-d1]'); const col = document.querySelector('.p'); return { off: Number(/** @type {any} */ (col).style.strokeDashoffset), d: c?.getAttribute("d"), stroke: /** @type {any} */ (c).style.stroke }; }, t);
    const start = await at(0.1), end = await at(5.9);
    assert.ok(start.off > 0.9, "nothing is drawn at the start");
    assert.equal(end.off, 0, "the part is fully drawn at the end");
    assert.equal(end.d, "M80,72 C80,56 97,38 80,21", "the column has buckled");
    assert.match(end.stroke, /229|e5533d/i, "the failed part is red");
  } finally { await browser.close(); }
});

test("kit graphics: every one drifts (a slow push over its whole length), so a held card is never frozen", () => {
  const f = { width: 1920, height: 1080, fps: 30, seconds: 8 };
  const html = [
    /** @type {any} */ (MOTION_TEMPLATES.callout).html({ value: 40, text: "percent of the well" }, f),
    /** @type {any} */ (MOTION_TEMPLATES.mechanism).html(presetSpec(/** @type {any} */ (Object.keys(MECH_PRESETS)[0])), f),
  ];
  for (const h of html) {
    assert.match(h, /st\.style\.transform='scale\('\+\(1\+0\.024\*t\/T\)/);
    assert.match(h, /window\.__seek=function\(t\)/);
  }
});

test("isKitShot: a kit card is a kit shot; footage, lower thirds and chapter cards are not", async () => {
  const { isKitShot } = await import("./from-shot.mjs");
  assert.equal(isKitShot({ type: "card", graphic: { template: "callout", data: { value: 3, text: "x" } } }), true);
  assert.equal(isKitShot({ type: "card", chart: { bars: [{ label: "a", value: 1 }, { label: "b", value: 2 }] }, source: "x" }), true);
  assert.equal(isKitShot({ type: "card", kit: true }), true);
  assert.equal(isKitShot({ type: "card", chapterTitle: "Chapter 2 · X" }), false);
  assert.equal(isKitShot({ type: "clip", chapterTitle: "Chapter 2 · X", graphic: { template: "callout", data: { value: 3 } } }), false);
  assert.equal(isKitShot({ type: "clip", title: "A name" }), false);
});

test("mechanism primitives: every part draws, and the isometric camera is a pure projection", () => {
  assert.deepEqual(isoProject(10, 20, 6), { x: 15.2, y: 18.5 });
  assert.deepEqual(isoProject(10, 20, 6), { x: 15.2, y: 18.5 }, "the same point projects the same way every render");
  assert.deepEqual(isoProject(10, 20), { x: 10, y: 20 }, "no depth is the front face itself");
  const m = normMechanism(PRIMS);
  assert.equal(m.parts.length, 21, "every builder hands back a part, and a tower hands back two");
  const html = /** @type {any} */ (MOTION_TEMPLATES.mechanism).html(PRIMS, F);
  assert.match(html, /<polygon/, "the nut, the dam body and the isometric faces are polygons");
  assert.match(html, /<circle/, "the bolt is a circle");
  assert.match(html, /data-fail="2"/, "the column that gives way is marked");
  assert.match(html, /data-d1=/, "the column leans when it fails");
  assert.match(html, /Schematic, not to scale/);
  assert.match(html, /Source: Test source/);
  assert.doesNotMatch(html, /@keyframes|transition:/);
  for (const line of wordsOnScreen(html)) assert.ok(line.trim().split(/\s+/).length <= 4, line);
});

test("mechanism camera, reveal, beat and split: the page carries the move, and a wrong value is refused", () => {
  const html = /** @type {any} */ (MOTION_TEMPLATES.mechanism).html({ ...PRIMS, cam: { orbit: 2, push: 0.03 }, reveal: "exploded", beat: { hold: 1.5, label: "the nut pulls through" } }, F);
  assert.match(html, /"cam":\{"orbit":2,"push":0.03\}/);
  assert.match(html, /"reveal":"exploded"/);
  assert.match(html, /class="fz">the nut pulls through</, "the freeze label is on the frame");
  assert.match(html, /D\.beat&&D\.beat\.hold>0/, "the label only shows while the drawing is held");
  assert.throws(() => normMechanism({ ...PRIMS, reveal: "glow" }), /reveal must be one of/);
  assert.throws(() => normMechanism({ steps: ["a"], parts: [{ kind: "rect", reveal: "outside" }] }), /shell/);
  assert.equal(normMechanism({ steps: ["a"], parts: [{ kind: "rect", reveal: "shell" }] }).reveal, null, "a part may be shell or core without the drawing revealing");
  const split = /** @type {any} */ (MOTION_TEMPLATES.mechanism).html({ title: "Hyatt Regency", source: "NBS 1982", split: { before: { ...PRIMS, steps: ["Single rod"] }, after: PRIMS } }, F);
  assert.match(split, /class="pane pL"/);
  assert.match(split, /class="pane pR"/);
  assert.match(split, /drawPane\('\.pL'/);
  assert.match(split, /Before/);
  assert.match(split, /After/);
  assert.match(split, /Schematic, not to scale/);
  assert.equal((split.match(/class="dg"/g) ?? []).length, 2, "two drawings, one before and one after");
});

test("beatTime: a freeze beat holds the failing frame, labels it, then resumes", () => {
  assert.deepEqual(beatTime(3, 4, 1.5), { t: 3, frozen: false });
  assert.deepEqual(beatTime(4.5, 4, 1.5), { t: 4, frozen: true });
  assert.deepEqual(beatTime(6, 4, 1.5), { t: 4.5, frozen: false }, "the drawing carries on where it held");
  assert.deepEqual(beatTime(6, 4, 0), { t: 6, frozen: false }, "a beat without a hold never freezes");
  assert.deepEqual(beatTime(6, 4), { t: 4.8, frozen: false }, "a hold defaults to 1.2 s");
});

test("the 25 mechanism presets: one for every mechanism of the eleven films, all drawable", () => {
  assert.equal(Object.keys(MECH_PRESETS).length, 42, "includes pier scour, shield tunnelling and the eight dam cutaways");
  const routes = {
    "hanger rod": "hanger-rod-single",
    "two rod sets": "hanger-rod-double",
    "box beam weld seam": "box-beam-weld",
    "the nut under the load": "rod-nut-pull",
    "torsional flutter twist": "torsional-flutter",
    "plate girder stiffness": "deck-stiffness",
    "eyebar crack": "eyebar-crack",
    "a chain link and pin": "eyebar-pin",
    "gusset plate joint": "gusset-plate",
    "truss load path": "truss-load-path",
    "punching shear slab": "punching-shear",
    "rebar corrosion rust": "rebar-corrosion",
    "fatigue at the manhole": "tank-fatigue",
    "tank wall bulges": "hoop-stress",
    "piping through the core": "piping-tunnel",
    "water overtops the dam": "overtopping",
    "uplift under the dam": "uplift",
    "weak schist abutment slides": "abutment-slide",
    "mud weight drilling window": "drilling-window",
  };
  for (const [sentence, preset] of Object.entries(routes)) assert.equal(mechanismPresetFor(sentence), preset, sentence);
  assert.equal(mechanismPresetFor("The blowout preventer closed too late."), null, "the BOP keeps its older drawing");
});

test("every shot script's mechanism beat names a curated preset", () => {
  const dir = new URL("../../engine/data/shot-scripts/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  assert.equal(files.length, 11);
  for (const f of files) {
    const script = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    const mechs = script.beats.filter((/** @type {any} */ b) => b.kind === "mechanism");
    assert.ok(mechs.length >= 1, `${f} explains a mechanism`);
    for (const b of mechs) {
      // The BOP is deliberately the one exception: its older, more detailed drawing stays.
      if (/blowout preventer/i.test(b.text)) continue;
      assert.ok(b.graphic?.preset in MECH_PRESETS, `${f}: "${b.text.slice(0, 50)}" has a curated preset`);
    }
  }
});

test("proof reel: all 42 drawings, about 118 s of them, sourced by the film's own preset", () => {
  const scenes = presetScenes();
  assert.equal(scenes.length, 42);
  assert.equal(Math.round(reelSeconds(scenes)), 118, "42 x 3 s minus the 41 xfade overlaps");
  assert.deepEqual(new Set(scenes.map((s) => s.id)).size, 42);
  for (const s of scenes) assert.ok(s.template === "mechanism" && typeof s.data === "function");
});

test("animation-fx-qc: report the worst visible mid-shot crop even if the last frame is safe", async () => {
  const { runInNewContext } = await import("node:vm");
  let time = 0;
  const label = (textContent, visible, left) => ({
    textContent, checkVisibility: () => visible,
    getBoundingClientRect: () => ({ left, top: 100, right: left + 100, bottom: 130 }),
  });
  // Inject a deterministic page to exercise the real seek and measurement callbacks without Chromium.
  const page = {
    async setContent() {},
    evaluate(fn, arg) {
      return runInNewContext(`(${fn})(arg)`, {
        arg, window: { __seek(t) { time = t; } },
        document: { querySelectorAll(selector) {
          if (selector === "[data-fail]") return [];
          const left = time < 1 || time > 3.5 ? 100 : time < 2 ? 10 : 0;
          return [label("Spillway", true, left), label("Hidden", false, -20)];
        } },
      });
    },
    screenshot: () => Buffer.from(String(time)),
    async close() {},
  };
  const report = await qcAnimation({ template: "mechanism", data: PRIMS, browser: { newPage: () => page },
    width: 960, height: 540, seconds: 4.05, samples: 5 });
  assert.equal(report.ok, false);
  assert.deepEqual(report.margin, ["Spillway: 48 px outside the left safe edge at 2.05s"]);
});

test("animation-fx-qc: the safe box, its overflow and frozen-frame maths", () => {
  const safe = safeBox(1920, 1080);
  assert.deepEqual(safe, { left: 96, top: 54, right: 1824, bottom: 1026 });
  assert.deepEqual(boxOverflow({ left: 90, top: 60, right: 1800, bottom: 1000 }, safe), { left: 6, top: 0, right: 0, bottom: 0 });
  assert.equal(marginProblem({ label: "a line", box: { left: 95, top: 60, right: 1800, bottom: 1000 } }, safe), null, "one pixel of push drift is allowed");
  assert.match(String(marginProblem({ label: "a line", box: { left: 40, top: 60, right: 1800, bottom: 1000 } }, safe)), /56 px outside the left/);
  assert.deepEqual(frozenReport(["a", "b", "c"]), { samples: 3, frozen: 0, longestFreeze: 0, moving: true });
  assert.deepEqual(frozenReport(["a", "a", "b", "b", "b"]), { samples: 5, frozen: 3, longestFreeze: 2, moving: true });
  assert.equal(frozenReport(["a", "a", "a"]).moving, false);
});

test("browser: the camera turns the drawing and an x-ray drops the shell", { skip: !loadPlaywright() }, async () => {
  const browser = await loadPlaywright().chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    const parts = PRIMS.parts.map((p, i) => ({ ...p, reveal: i % 2 ? "core" : "shell" }));
    await page.setContent(/** @type {any} */ (MOTION_TEMPLATES.mechanism).html({ ...PRIMS, parts, cam: { orbit: 3, push: 0 }, reveal: "xray" }, { width: 640, height: 360, fps: 30, seconds: 6 }));
    const at = (/** @type {number} */ t, /** @type {string} */ sel) => page.evaluate(([x, q]) => { /** @type {any} */ (window).__seek(x); const e = document.querySelector(q); return { transform: e?.style.transform ?? "", opacity: e?.style.opacity ?? "" }; }, [t, sel]);
    const shell = '[data-rev="shell"]';
    const early = await at(0.2, shell), late = await at(5, shell);
    assert.ok(Number(late.opacity) < Number(early.opacity) - 0.4, "the shell fades to an outline in an x-ray");
    const cam = await at(5, "svg.dg");
    assert.match(cam.transform, /rotate\(/, "the camera turns the drawing");
  } finally { await browser.close(); }
});

// --------------------------------------------------------------------------------- the reel's layout gate
// The boss's read of the 25-preset reel (5 Dec): labels collide ("One rod" over "Atrium ceiling",
// "BOP stack"/"Shear rams") and words are cut at the edge ("ising water" at the left of "Rising water").
// animation-fx-qc now measures exactly that, without a browser, and this test is the gate.

test("the layout gate fails a label that sits on another, and one that is cut at the edge", () => {
  const stacked = { parts: [
    { kind: "rect", x: 60, y: 30, width: 40, height: 20, label: { text: "BOP stack", x: 104, y: 40 } },
    { kind: "rect", x: 60, y: 40, width: 40, height: 6, label: { text: "Shear rams", x: 104, y: 42 } },
  ] };
  const a = layoutReport(stacked);
  assert.equal(a.ok, false, "two labels two units apart is a collision");
  assert.ok(a.collisions.some((c) => /BOP stack/.test(c) && /Shear rams/.test(c)), a.collisions.join("; "));
  // The "Rising water" crop: a label anchored at its end, close to the left edge, leaves the safe area.
  const cropped = { parts: [{ kind: "arrow", x1: 40, y1: 30, x2: 10, y2: 30, label: { text: "Rising water", x: 18, y: 26, anchor: "end" } }] };
  const b = layoutReport(cropped);
  assert.equal(b.ok, false);
  assert.match(b.margin.join(" "), /Rising water.*left/);
  // A clean drawing passes.
  assert.equal(layoutReport({ parts: [{ kind: "rect", x: 60, y: 40, width: 20, height: 10, label: { text: "Beam", x: 84, y: 46 } }] }).ok, true);
});

test("the collision measure only counts a real overlap", () => {
  const box = (left, top, right, bottom) => ({ text: `${left}`, box: { left, top, right, bottom } });
  assert.deepEqual(collisionReport([box(0, 0, 100, 30), box(0, 32, 100, 60)]), [], "labels that merely sit above each other do not collide");
  assert.equal(collisionReport([box(0, 0, 100, 30), box(0, 20, 100, 60)]).length, 1, "a real overlap of a third of a line is a collision");
});

test("every one of the 25 drawings: no label collision, every label inside the title-safe area", () => {
  /** @type {string[]} */
  const bad = [];
  for (const name of Object.keys(MECH_PRESETS)) {
    for (const [width, height] of [[1920, 1080], [1280, 720]]) {
      const r = layoutReport(presetSpec(/** @type {any} */ (name)), { width, height });
      if (!r.ok) bad.push(`${name} ${width}x${height}: ${[...r.collisions, ...r.margin].join("; ")}`);
    }
  }
  assert.deepEqual(bad, [], bad.join("\n"));
});

test("every drawing carries the camera and the freeze beat on its failing step (BIG-3 polish)", () => {
  for (const name of Object.keys(MECH_PRESETS)) {
    const spec = presetSpec(/** @type {any} */ (name));
    assert.ok(spec.cam && (spec.cam.orbit || spec.cam.push), `${name} has no camera move`);
    const fails = (spec.parts ?? []).some((p) => p.failAt !== undefined);
    if (fails) {
      assert.ok(spec.beat, `${name} fails a part but has no freeze beat`);
      assert.ok(spec.beat.hold > 0, `${name} holds for no time`);
      const step = (spec.parts ?? []).find((p) => p.failAt !== undefined)?.failAt;
      assert.equal(spec.beat.at, step, `${name} freezes on a different step than the failure`);
    }
    // A preset that asks for its own camera keeps it.
    assert.ok(normMechanism({ ...spec }).cam.orbit <= 4);
  }
  // The label measure is proportional: a longer label is wider than a short one.
  assert.ok(labelWidth("Rising water") > labelWidth("Wind"));
  assert.ok(mechanismLabels(presetSpec("bop-stack")).every((b) => b.box.right > b.box.left));
});

test("W9: a mechanism drawing is never another subject's: a condo collapse gets no dam uplift, a dam gets no bridge drawing", () => {
  const foundation = "The foundation sat on soft ground underneath the pool deck.";
  assert.equal(mechanismPresetFor(foundation, { topic: "Champlain Towers South collapse" }), null);
  assert.equal(mechanismPresetFor(foundation, { topic: "St. Francis Dam failure" }), "uplift");
  assert.equal(mechanismPresetFor(foundation), "uplift", "no topic known: the keyword rule as before");
  assert.equal(mechanismPresetFor("A gusset plate was too thin.", { topic: "Teton Dam failure" }), null);
  assert.equal(mechanismPresetFor("A gusset plate was too thin.", { topic: "I-35W bridge collapse" }), "gusset-plate");
  assert.equal(mechanismPresetFor("The slab punches through at the column.", { topic: "Champlain Towers South collapse" }), "punching-shear");
});

test("megaproject drawings: a tower film's own line picks how it is built; never for a collapse film or an unknown topic", () => {
  const T = { topic: "Jeddah Tower" };
  assert.equal(mechanismPresetFor("Wind The higher a building rises, the harder it becomes to control the forces trying to push it sideways.", T), "tower-wind-sway");
  assert.equal(mechanismPresetFor("Each pile is about 1.8 meters in diameter and", T), "pile-foundation");
  assert.equal(mechanismPresetFor("At ground level, pumping concrete is routine.", T), "concrete-pump");
  assert.equal(mechanismPresetFor("Concrete is only one part of the operation. Cranes, climbing formwork,", T), "climbing-formwork");
  assert.equal(mechanismPresetFor("The building gradually tapers as it rises. This three-legged geometry helps", T), "tapered-tower");
  assert.equal(mechanismPresetFor("Then comes the outer skin. Thousands of facade panels must", T), "facade-panels");
  assert.equal(mechanismPresetFor("The elevators climb in stages through a sky lobby.", T), "elevator-zones");
  assert.equal(mechanismPresetFor("Wind pushed the tower sideways.", { topic: "Champlain Towers South collapse" }), null, "a collapse film keeps its own drawings");
  assert.equal(mechanismPresetFor("Wind pushed the tower sideways."), null, "an unknown topic draws no megaproject");
  assert.equal(mechanismPresetFor("Water pressure built up under the dam foundation.", { topic: "St. Francis Dam" }), "uplift", "a dam film's foundation stays the dam's");
  assert.equal(mechanismPresetFor("Imagine looking down at Jeddah and the Red Sea.", T), null, "a line that explains nothing gets no drawing");
});

test("voice fill selects supported cutaways only in their own subject", () => {
  const bridge = "The river scoured the bed around the bridge pier.";
  const tunnel = "A conveyor carried spoil back from the TBM cutterhead.";
  assert.equal(fillGraphicFor(bridge, "Rail bridge").preset, "pier-scour");
  assert.equal(fillGraphicFor(tunnel, "Crossrail tunnel").preset, "shield-tbm");
  assert.equal(fillGraphicFor(bridge, "Concrete dam"), null);
  assert.equal(fillGraphicFor(tunnel, "Rail bridge"), null);
  assert.equal(fillGraphicFor("The water never overtopped the dam.", "Oroville Dam"), null);
  assert.equal(fillGraphicFor("No internal erosion was observed.", "Teton Dam"), null);
  assert.doesNotMatch(JSON.stringify(presetSpec("overtopping")), /South Fork|relief pipes/i);
});

test("cutaways seek identically after rewind and animate independently of captions", {skip: !loadPlaywright()}, async () => {
  const browser = await loadPlaywright().chromium.launch();
  try {
    for (const key of ["overtopping", "piping-tunnel", "shield-tbm", "pier-scour"]) {
      const page = await browser.newPage();
      await page.setContent(MOTION_TEMPLATES.mechanism.html(presetSpec(key), F));
      const frame = time => page.evaluate(t => {
        window.__seek(t);
        return document.querySelector(".section").innerHTML;
      }, time);
      const start = await frame(.5), end = await frame(5.8);
      assert.ok(start.length > 500);
      assert.notEqual(start, end);
      assert.doesNotMatch(end, /NaN|Infinity|undefined/);
      assert.equal(await frame(.5), start);
      await page.close();
    }
  } finally { await browser.close(); }
});

test("a dam film's lines get their own cutaway, and never one that shows the opposite", async () => {
  const { damLine, DAM_SECTIONS, presetSpec } = await import("./motion-kit.mjs");
  const topic = "dam collapse";
  const is = (text) => damLine(text, { topic });
  assert.equal(is("Its core, a band of fine soil packed tight in the middle, is so dense that water can barely pass."), "earth-dam-core");
  assert.equal(is("Workers pumped in a cement mixture to fill the cracks."), "grout-curtain");
  assert.equal(is("Water had found a path through the cracked rhyolite, under and around the curtain."), "rock-bypass");
  assert.equal(is("The filters catch the soil particles and stop erosion before it can grow."), "filter-zone");
  assert.equal(is("The rock walls held some of the weight."), "soil-arching");
  assert.equal(is("The reservoir rose about three feet a day."), "reservoir-filling");
  assert.notEqual(is("These trenches were supposed to block water from going around the ends of the dam."), "rock-bypass");
  assert.equal(is("There were no filters to catch the soil particles."), null, "the drawing shows a filter working");
  assert.equal(damLine("The filters catch the soil particles.", { topic: "bridge" }), null, "another film's subject");
  for (const k of DAM_SECTIONS) for (const s of presetSpec(k).steps) assert.ok(String(s).split(/\s+/).length <= 4, `${k}: "${s}" is cut on screen`);
});

test("geomap: a place at sea ends with its coast in the frame and lit; a place on land is drawn as before", () => {
  const G = /** @type {any} */ (MOTION_TEMPLATES.geomap);
  const last = (/** @type {string} */ html) => html.slice(html.indexOf('class="ly l2"'));
  const sea = last(G.html({ lat: 25, lon: -90, label: "Gulf of Mexico" }, F));
  assert.match(sea, /<path d="M[^"]+" fill="[^"]+" stroke="#(?!3a6a86)[^"]+" stroke-width="[^"]+" stroke-linejoin/, "the coast is lit");
  const closest = (/** @type {string} */ html) => { const w = F.width * 4, h = F.height * 4; let n = 0; for (const m of html.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)) if (+m[1] > 0 && +m[1] < w && +m[2] > 0 && +m[2] < h) n += 1; return n; };
  assert.ok(closest(sea) > 20, "land points stand inside the frame");
  const land = last(G.html({ lat: 29.76, lon: -95.37, label: "Houston" }, F));
  assert.match(land, /stroke="#3a6a86"/, "on land only the home country is lit");
});


test("actual St Francis plans: a falling reservoir or pressure must not move the dam body", () => {
  const source = JSON.parse(readFileSync(new URL("../../docs/voices/v5/25-st-francis-dam-v5.visuals.json", import.meta.url), "utf8"));
  for (const title of ["The level drops", "Foundation drains"]) {
    const d = source.moments.find((m) => m.graphic?.data?.title === title).graphic.data;
    const m = normMechanism(d), result = groundLook(m);
    if (title === "The level drops") {
      assert.equal(result.waves.length, 0, "morphing reservoir has no stale static wave");
      assert.equal(m.parts[1].to?.step, 1);
      assert.equal(result.streams.length, 0);
    } else assert.ok(result.waves.length, "keep the authored water surface");
    assert.equal(result.from, -1, title);
    assert.ok(result.moves.every((x) => x === null), title);
    if (title === "Foundation drains") assert.ok(result.streams.length, "keep the authored drainage flow");
  }
  const base = source.moments.find((m) => m.graphic?.data?.title === "The level drops").graphic.data;
  const physical = normMechanism({ ...base, parts: base.parts.map((p, i) => i === 1 ? {kind:"rect", x:8,y:32,width:62,height:38,tone:"cyan",step:0,fill:.22,label:p.label} : p), steps: ["Evening gauge", "Dam collapses", "Water goes where?"] });
  const g = groundLook(physical);
  assert.equal(g.from, 1, "a later ambiguous phrase cannot override the named physical action");
  assert.ok(g.moves.some(Boolean), "a named collapse still moves a solid body");
  const no = normMechanism({ ...base, steps: ["Pressure falls", "Reservoir drops", "It falls in"] });
  assert.ok(groundLook(no).moves.every((x) => x === null), "no solid subject, no inferred body motion");
});


test("actual authored diagrams: cyan tools, dimensions, cement and levels are not running water", () => {
  const plan = (topic, title) => JSON.parse(readFileSync(new URL(`../../docs/voices/v5/${topic}-v5.visuals.json`, import.meta.url), "utf8")).moments.find((m) => m.graphic?.data?.title === title).graphic.data;
  const check = (topic, title) => groundLook(normMechanism(plan(topic, title)));
  assert.deepEqual(check("26-deepwater-horizon", "Casing centralizers").streams, [], "solid centralizer arms");
  assert.deepEqual(check("25-st-francis-dam", "Ten relief wells").streams, [], "ten pipes and one dimension line are not eleven flow paths");
  const cement = check("22-old-river-control", "Filling the hollow");
  assert.equal(cement.tex[3], "fill", "cement in the source step, not water");
  assert.equal(cement.waves.length, 0);
  const bed = check("22-old-river-control", "A rising bed");
  assert.deepEqual(bed.streams, [], "a morphing level must not leave a running stroke behind");
  assert.equal(bed.waves.length, 1, "the separate low valley retains its water");
  const drain = check("25-st-francis-dam", "Foundation drains");
  assert.deepEqual(drain.streams, [6], "the explicit drain arrow still flows");
  assert.equal(drain.waves.length, 1);
  assert.deepEqual(check("25-st-francis-dam", "Where the mud began").streams, [2, 4], "authored water arrow and flow remain");
  assert.equal(check("23-teton-dam", "Springs appear").waves.length, 1, "markers do not acquire tiny fake water surfaces");
});


// The authored water level actually drops, without moving the dam geometry.
test("browser: authored St Francis reservoir morph descends on every frame and the dam stays fixed", {skip: !loadPlaywright()}, async () => {
  const source = JSON.parse(readFileSync(new URL("../../docs/voices/v5/25-st-francis-dam-v5.visuals.json", import.meta.url), "utf8"));
  const m = source.moments.find(m=>m.graphic?.data?.title==="The level drops");
  const browser=await loadPlaywright().chromium.launch();
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];page.on("pageerror",e=>errors.push(String(e)));
    await page.setContent(MOTION_TEMPLATES.mechanism.html(m.graphic.data,{width:1280,height:720,fps:30,seconds:m.seconds}));
    const result=await page.evaluate(()=>{
      const p=document.querySelector(".p[data-d1]"), dam=[...document.querySelectorAll(".p")].find(e=>e.getAttribute("d")==="M70,24 L78,24 L108,70 L70,70 Z");
      if(!p||!dam)throw Error("the real source geometry is missing");
      const states=[];
      for(let f=0;f<180;f++){window.__seek(f/30);states.push({water:p.getAttribute("d"),dam:dam.getAttribute("d"),transform:dam.getAttribute("transform")});}
      window.__seek(0);
      return {states,rewind:p.getAttribute("d"),title:globalThis.eval("D.title"),moves:document.querySelectorAll(".gl-go").length};
    });
    assert.equal(result.title,"The level drops");assert.deepEqual(errors,[]);assert.equal(result.moves,0);
    const vals=result.states.map(x=>x.water.match(/-?\d*\.?\d+/g).map(Number));
    assert.equal(vals[0][1],32);assert.equal(vals.at(-1)[1],44);
    assert.ok(vals.every((v,i)=>v[0]===8&&v[2]===70&&v[3]===v[1]&&v[4]===70&&v[5]===70&&v[6]===8&&v[7]===70&&(i===0||v[1]>=vals[i-1][1])));
    assert.ok(result.states.every(x=>x.dam===result.states[0].dam&&x.transform===result.states[0].transform));
    assert.equal(result.rewind,result.states[0].water);
  } finally {await browser.close()}
});
