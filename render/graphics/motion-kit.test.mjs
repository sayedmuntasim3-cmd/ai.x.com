import { test } from "node:test";
import assert from "node:assert/strict";
import { MOTION_TEMPLATES, MECH_PRESETS, normMechanism, mechanismPresetFor, presetSpec, cap4, lines4 } from "./motion-kit.mjs";
import { graphicFor } from "./from-shot.mjs";
import { loadPlaywright } from "./render-graphic.mjs";
import { transitionFor } from "../../engine/src/timeline.mjs";
import { houseLook } from "../look.mjs";
import { SCENES, reelSeconds } from "./motion-kit-reel.mjs";

const F = { width: 1920, height: 1080, fps: 30, seconds: 6 };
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
  assert.match(html, /id="world"/);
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
