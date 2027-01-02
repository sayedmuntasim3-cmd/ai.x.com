import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { FONTS, COLOR, ease, brandCss, GRADE } from "./brand/brand.mjs";

test("brand: two fonts on disk, one accent, a grade pair", () => {
  for (const f of Object.values(FONTS)) for (const w of f.weights) assert.ok(existsSync(f.file(w)), f.file(w));
  assert.match(COLOR.accent, /^#[0-9A-F]{6}$/i);
  assert.ok(GRADE.warm && GRADE.cool);
  const css = brandCss();
  assert.match(css, /Zupona Display/);
  assert.match(css, /--accent:#F2A93B/);
});

test("brand: one easing family, monotone from 0 to 1", () => {
  for (const k of /** @type {const} */ (["out", "inOut"])) {
    assert.equal(ease(k, 0), 0);
    assert.ok(Math.abs(ease(k, 1) - 1) < 1e-6);
    let last = 0;
    for (let p = 0.05; p <= 1; p += 0.05) { const y = ease(k, p); assert.ok(y >= last - 1e-9); last = y; }
  }
  assert.ok(ease("out", 0.3) > 0.6, "ease-out arrives fast");
  assert.ok(Math.abs(ease("inOut", 0.5) - 0.5) < 0.02, "in-out is symmetric");
});

import { TEMPLATES, accentWord } from "./templates.mjs";
import { graphicFor } from "./from-shot.mjs";
import { counterParts } from "../render-film.mjs";
import { SAMPLES } from "./samples.mjs";

const F = { width: 1920, height: 1080, fps: 30, seconds: 4 };

test("templates: every one makes a self-contained page with a seek function and no CSS animation", () => {
  // 18 designed templates before BIG-11; the date stamp makes 19, the place view 20 (the count guards against a template added without a sample).
  assert.equal(Object.keys(TEMPLATES).length, 20);
  for (const [name, data] of SAMPLES) {
    const html = /** @type {any} */ (TEMPLATES[name]).html(data, F);
    assert.match(html, /window\.__seek=function\(t\)/, name);
    assert.doesNotMatch(html, /@keyframes|transition:/, name);
    assert.doesNotMatch(html, /src=["']https?:|url\(https?:/, `${name} needs no network`);
  }
});

test("templates: text is escaped and never invented", () => {
  const html = TEMPLATES.kinetic.html({ text: "<script>x</script> & more" }, F);
  assert.doesNotMatch(html, /<script>x<\/script>/);
  const doc = TEMPLATES.document.html({ text: "Only these words." }, F);
  assert.doesNotMatch(doc, /class="mast"/, "no made-up masthead when none is given");
  assert.equal(accentWord("The river that built an empire"), "empire");
});

test("from-shot: the existing FX fields choose the template, everything else falls back", () => {
  assert.equal(graphicFor({ type: "card", counter: true, text: "2,300,000 people" }, { counterParts })?.data.value, 2300000);
  assert.equal(graphicFor({ type: "card", kinetic: true, text: "The empire fell" })?.template, "kinetic");
  assert.deepEqual(graphicFor({ type: "card", text: "“Veni, vidi, vici.” — Julius Caesar" })?.data, { quote: "Veni, vidi, vici.", by: "Julius Caesar" });
  assert.equal(graphicFor({ type: "card", shotType: "document", style: "paper", text: "Signed in 1215", highlight: "1215" })?.template, "document");
  assert.equal(graphicFor({ type: "card", style: "paper", text: "Signed in 1215", highlight: "1215" }), null);
  assert.equal(graphicFor({ type: "card", chapterTitle: "Chapter 2 · The Long Winter", text: "" })?.data.kicker, "Chapter 2");
  assert.notEqual(graphicFor({ type: "card", chapterTitle: "Chapter 2 · Winter", text: "The snow came early" })?.template, "chapter", "a card's own words are kept");
  assert.equal(graphicFor({ type: "card", shotType: "kinetic-type", text: "The snow came early" })?.template, "kinetic");
  assert.equal(graphicFor({ type: "card", shotType: "quote", text: "No surrender" })?.data.quote, "No surrender");
  assert.equal(graphicFor({ type: "clip", title: "Runnymede, 1215", url: "u" })?.alpha, true);
  assert.equal(graphicFor({ type: "card", text: "plain words" }), null);
  assert.equal(graphicFor({ type: "card", kinetic: true, text: "x", chart: { title: "", bars: [] } }), null);
  assert.equal(graphicFor({ type: "black" }), null);
  assert.equal(graphicFor({ type: "card", graphic: { template: "timeline", data: { items: [] } } })?.template, "timeline");
  assert.equal(graphicFor({ type: "card", graphic: { template: "nope", data: {} }, text: "a" }), null);
});

import { depthGraph, depthMoveFor } from "../depth/depth.mjs";

test("depth: every move stays inside the photo (displacement + pan < overscan margin)", () => {
  const maps = { dir: "/x", plate: /** @type {[number, number]} */ ([2150, 1210]), amount: 127 };
  for (const kind of /** @type {const} */ (["dolly", "orbit", "rack"])) for (const dir of /** @type {const} */ ([1, -1])) for (const strength of [0.35, 1, 1.4]) {
    const g = depthGraph(maps, { kind, dir, strength }, { width: 1920, height: 1080, fps: 30, frames: 150 });
    assert.ok(g.safe, `${kind} ${dir} ${strength}: ${g.amp}+${g.pan} < ${g.margin}`);
    assert.match(g.graph, /crop=1920:1080/);
    assert.match(g.graph, /t\/4\.967/, "eased over the whole shot, frame-exact");
  }
  assert.match(depthGraph(maps, { kind: "rack", dir: 1, strength: 1 }, { width: 1920, height: 1080, fps: 30, frames: 150 }).graph, /maskedmerge/);
});

test("depth: the Edit Director's move picks the camera", () => {
  assert.equal(depthMoveFor({ kind: "pan", dir: -1, amount: 0.09 }, 0).kind, "orbit");
  assert.equal(depthMoveFor({ kind: "hold", amount: 0 }, 0).kind, "rack");
  assert.deepEqual([0, 1, 2].map((i) => depthMoveFor(undefined, i).kind), ["dolly", "orbit", "rack"]);
});

// A wedged browser page or an ffmpeg that stops reading must fail the graphic in bounded time (the render then
// draws the ffmpeg card), never hang the film: the CI hang of PR #68 sat in exactly these waits.
import { renderGraphic } from "./render-graphic.mjs";
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** A fake browser: `evaluate` can be made to never answer; every screenshot is 1 MB (more than a pipe holds). */
function fakeBrowser({ wedged = false } = {}) {
  const closed = { ctx: 0 };
  const page = {
    setContent: async () => {},
    evaluate: async () => (wedged ? new Promise(() => {}) : undefined),
    screenshot: async () => Buffer.alloc(1 << 20),
  };
  return { closed, browser: { newContext: async () => ({ newPage: async () => page, close: async () => { closed.ctx += 1; } }) } };
}

/** A stand-in ffmpeg: a shell script (it never reads its input, or it exits at once). @param {string} body */
function fakeFfmpeg(dir, body) {
  const f = join(dir, "ffmpeg.sh");
  writeFileSync(f, `#!/bin/sh\n${body}\n`);
  chmodSync(f, 0o755);
  return f;
}

test("graphics: a page that never answers fails in bounded time and the page is closed", { timeout: 20_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-graphic-"));
  try {
    const { browser, closed } = fakeBrowser({ wedged: true });
    const t0 = Date.now();
    await assert.rejects(renderGraphic({ template: "kinetic", data: { text: "Hoover Dam" }, out: join(dir, "g.mp4"), frames: 3, browser, ffmpeg: fakeFfmpeg(dir, "cat > /dev/null"), timeoutMs: 400 }), /did not finish in time/);
    assert.ok(Date.now() - t0 < 5_000);
    assert.equal(closed.ctx, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("graphics: an ffmpeg that stops reading (the pipe never drains) fails in bounded time", { timeout: 20_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-graphic-"));
  try {
    const { browser } = fakeBrowser();
    const t0 = Date.now();
    await assert.rejects(renderGraphic({ template: "kinetic", data: { text: "Hoover Dam" }, out: join(dir, "g.mp4"), frames: 5, browser, ffmpeg: fakeFfmpeg(dir, "exec sleep 30"), timeoutMs: 600 }), /did not finish in time/);
    assert.ok(Date.now() - t0 < 5_000);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("graphics: an ffmpeg that exits at once is reported as a failed encode, never an unhandled pipe error", { timeout: 20_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-graphic-"));
  try {
    const { browser } = fakeBrowser();
    await assert.rejects(renderGraphic({ template: "kinetic", data: { text: "Hoover Dam" }, out: join(dir, "g.mp4"), frames: 5, browser, ffmpeg: fakeFfmpeg(dir, "echo broken >&2; exit 1"), timeoutMs: 5_000 }), /ffmpeg graphic encode failed: broken/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// A graphic is written to a temp file of its own, checked, then renamed: a killed or cut-off render
// never leaves a half-written graphic.mp4 that a later encode reads ("moov atom not found", PR #73's CI).
import { renderGraphicFile } from "./render-graphic.mjs";
import { readdirSync } from "node:fs";

test("graphics: ffmpeg killed mid-render leaves no file behind, final or temp", { timeout: 20_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-graphic-"));
  try {
    const { browser } = fakeBrowser();
    // Writes the start of a file to its output, then is killed.
    const ffmpeg = fakeFfmpeg(dir, 'for a; do last="$a"; done; head -c 4096 /dev/urandom > "$last"; kill -9 $$');
    const file = join(dir, "card-graphic.mp4");
    await assert.rejects(renderGraphicFile({ template: "kinetic", data: { text: "Hoover Dam" }, out: "", file, frames: 5, browser, ffmpeg, timeoutMs: 5_000 }), /ffmpeg graphic encode failed/);
    assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith(".mp4")), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("graphics: an encode that ends but is not a playable video is refused and deleted (checked with ffprobe)", { timeout: 20_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-graphic-"));
  try {
    const file = join(dir, "card-graphic.mp4");
    const render = async (/** @type {any} */ o) => { writeFileSync(o.out, Buffer.alloc(2048, 7)); return { out: o.out, frames: 5, alpha: false }; };
    await assert.rejects(renderGraphicFile({ template: "kinetic", data: {}, out: "", file }, { render }), /not a playable video/);
    assert.deepEqual(readdirSync(dir), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("graphics: two shots with the same graphic share one render; a finished file is reused", async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-graphic-"));
  try {
    const file = join(dir, "card-graphic.mp4");
    let renders = 0;
    const render = async (/** @type {any} */ o) => { renders += 1; await new Promise((r) => setTimeout(r, 50)); writeFileSync(o.out, "ok"); return { out: o.out, frames: 5, alpha: false }; };
    const probe = async () => true;
    const both = await Promise.all([renderGraphicFile({ template: "kinetic", data: {}, out: "", file }, { render, probe }), renderGraphicFile({ template: "kinetic", data: {}, out: "", file }, { render, probe })]);
    assert.deepEqual(both, [file, file]);
    assert.equal(renders, 1);
    assert.deepEqual(readdirSync(dir), ["card-graphic.mp4"]);
    await renderGraphicFile({ template: "kinetic", data: {}, out: "", file }, { render, probe });
    assert.equal(renders, 1, "the finished file is used as it is");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("B3 diagrams: the mechanism in the sentence picks the template and takes its labels from the voice", async () => {
  const { diagramFor } = await import("./templates.mjs");
  const { graphicFor } = await import("./from-shot.mjs");
  for (const [line, want] of /** @type {const} */ ([
    ["The blowout preventer should have sealed the well.", "bop"],
    ["The cement barrier behind the casing had failed.", "cement"],
    ["The ship struck the pier at twelve knots.", "pier"],
    ["The bridge span took the load across two towers.", "bridge"],
    ["Water reached the dam's spillway by noon.", "dam"],
    ["The floors collapsed one after another.", "collapse"],
    ["An O-ring in the joint had lost its seal.", "rocket"],
    ["A crack grew across the section.", "crack"],
    ["The well took a gas kick at 5,000 metres.", "well"],
  ])) {
    const d = diagramFor(line);
    assert.ok(d, line);
    assert.equal(d.template, want, line);
    assert.ok(d.data.label && line.includes(d.data.label.split(" ")[0]), `the label is the voice's own words: ${d.data.label}`);
    assert.equal(d.data.caption, line);
  }
  assert.equal(diagramFor("They moved to the city that summer."), null, "no mechanism, no diagram");
  // The render path draws a diagram card as the template, not as a plain card.
  const g = graphicFor({ type: "card", shotType: "diagram", text: "The blowout preventer closed too late." });
  assert.equal(g?.template, "bop");
  assert.equal(g?.alpha, false);
  // No mechanism in the words: the sentence is still a designed graphic (kinetic type), never a plain or held card.
  assert.equal(graphicFor({ type: "card", shotType: "diagram", text: "They moved to the city." })?.template, "kinetic");
});

import { fillGraphicFor } from "./from-shot.mjs";

test("fillGraphicFor: a graphic stands in for a repeating picture only where the line supports one", () => {
  assert.equal(fillGraphicFor("It was a quiet evening in the lobby.")?.template, undefined, "nothing in the line to draw");
  assert.equal(fillGraphicFor("The weight hung on the buckling columns, compressed far past what they could take.")?.template, "mechanism");
  const n = fillGraphicFor("Within seconds 114 people were dead and more than 200 were hurt.");
  assert.equal(n?.template, "callout");
  assert.equal(n?.data.value, 114);
  assert.match(n?.data.text, /^people/);
  assert.equal(fillGraphicFor("On the evening of July 17, 1981, the lobby was full.")?.template, undefined, "a year is a date, not a quantity");
  const p = fillGraphicFor("Losses reached 40 percent of the budget that year.");
  assert.equal(p?.data.suffix, "%");
});

test("graphics: a first encode that is not playable is tried again with PNG frames, and the reason is kept", async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-graphic-"));
  try {
    const file = join(dir, "card-graphic.mp4");
    /** @type {boolean[]} */ const tries = [];
    const render = async (/** @type {any} */ o) => { tries.push(Boolean(o.png)); writeFileSync(o.out, o.png ? "good" : "bad"); return { out: o.out, frames: 5, alpha: false }; };
    const probe = async (/** @type {string} */ f) => (await import("node:fs")).readFileSync(f, "utf8") === "good";
    assert.equal(await renderGraphicFile({ template: "callout", data: {}, out: "", file }, { render, probe }), file);
    assert.deepEqual(tries, [false, true]);
    const file2 = join(dir, "two-graphic.mp4");
    await assert.rejects(renderGraphicFile({ template: "callout", data: {}, out: "", file: file2 }, { render, probe: async () => false }), /jpeg frames: not playable.*png frames: not playable/);
    assert.deepEqual(readdirSync(dir), ["card-graphic.mp4"]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// The real thing, end to end (browser + ffmpeg + ffprobe), as the film render calls it. Every unit test above uses a stand-in;
// this one would have shown that no designed card could be drawn on the CI runner (Hyatt film 477c6f27).
const { loadPlaywright } = await import("./render-graphic.mjs");
const { spawnSync } = await import("node:child_process");
const haveFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0 && spawnSync("ffprobe", ["-version"]).status === 0;
test("graphics (real browser + ffmpeg): a callout and a timeline render to playable videos", { skip: !loadPlaywright() || !haveFfmpeg, timeout: 180_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-graphic-real-"));
  const pw = loadPlaywright();
  let browser;
  try {
    try { browser = await pw.chromium.launch(); } catch (error) { return void console.log(`no browser to launch here (${error instanceof Error ? error.message.split("\n")[0] : error})`); }
    for (const [template, data] of /** @type {[any, any][]} */ ([["callout", { value: 114, prefix: "", suffix: "", text: "people died", sub: "" }], ["timeline", { items: [{ year: "1980", label: "the hotel opens" }, { year: "1981", label: "the walkways fall" }], active: 1 }]])) {
      const file = join(dir, `${template}-graphic.mp4`);
      await renderGraphicFile({ template, data, out: "", file, frames: 12, width: 640, height: 360, fps: 30, browser });
      const n = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", file], { encoding: "utf8" }).stdout.trim();
      assert.equal(Number(n), 12, `${template}: 12 frames encoded`);
    }
  } finally {
    await browser?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("graphicWords: a graphic-only card keeps its facts as words when the browser cannot draw it", async () => {
  const { graphicWords } = await import("./from-shot.mjs");
  assert.equal(graphicWords({ template: "callout", data: { value: 114, prefix: "", suffix: "", text: "people died and", sub: "" } }), "114 people died and");
  assert.equal(graphicWords({ template: "callout", data: { value: 60, suffix: "%", text: "of the load" } }), "60% of the load");
  assert.equal(graphicWords({ template: "timeline", data: { items: [{ year: "1980", label: "the hotel opens" }, { year: "1981", label: "a tea dance" }] } }), "1980 the hotel opens · 1981 a tea dance");
  assert.equal(graphicWords({ template: "quote", data: { quote: "It held.", by: "An engineer" } }), "“It held.” — An engineer");
  assert.equal(graphicWords(null), "");
});

test("fillGraphicFor: the callout label never ends on a loose word (Hyatt film: \"people died and\", \"of the load that\")", () => {
  assert.equal(fillGraphicFor("In the end 114 people died and hundreds more were hurt.")?.data.text, "people died");
  assert.equal(fillGraphicFor("The rod carried 60 percent of the load that the design")?.data.text, "of the load");
});

test("the collapse graphic's page builds (its seek script had unescaped template holes: 'fall is not defined')", async () => {
  const { TEMPLATES } = await import("./templates.mjs");
  const html = TEMPLATES.collapse.html({ caption: "the walkways fall" }, 0);
  assert.match(String(html), /\$\{fall\*/);
});

test("SC0069-1 selects the two suspended spans only when the fall is narrated", async () => {
  const { diagramFor } = await import("./templates.mjs");
  const topic = "Hyatt Regency walkway collapse";
  const v = { type: "card", shotType: "diagram", filmTopic: topic, text: "The second-floor and fourth-floor walkways fell." };
  const g = graphicFor(v, { counterParts });
  assert.equal(g?.template, "collapse");
  assert.equal(g?.data.walkwayPair, true);
  for (const line of ["The third-floor walkway remained.", "The walkways never fell.", "The fourth floor was open."]) {
    assert.equal(diagramFor(line, { topic }), null);
  }
  assert.equal(diagramFor("The floors collapsed one after another.")?.template, "collapse");
});

test("collapse executes every seek and rewinds, including the generic floor animation", () => {
  for (const walkwayPair of [true, false]) {
    const html = TEMPLATES.collapse.html({ walkwayPair }, { width: 640, height: 360, fps: 30, seconds: 138 / 30 });
    const script = String(html).split("<script>")[1].split("</script>")[0];
    const attrs = new Map();
    const element = (/** @type {string} */ id) => ({
      dataset: {}, appendChild() {},
      setAttribute(/** @type {string} */ name, /** @type {string} */ value) { attrs.set(id + name, value); },
    });
    const floors = Array.from({ length: 6 }, (_, i) => element(String(i)));
    const doc = { getElementById: () => null, querySelector: element, querySelectorAll: () => floors, createElementNS: () => element("") };
    const seek = new Function("window", "document", script + ";return window.__seek;")({}, doc);
    const sample = (/** @type {number} */ i) => { seek(i / 30); return JSON.stringify([...attrs]); };
    const frames = Array.from({ length: 138 }, (_, i) => sample(i));
    assert.ok(new Set(frames).size > 90);
    assert.doesNotMatch(frames.join(""), /NaN|Infinity/);
    if (walkwayPair) {
      assert.equal(attrs.get("#uppertransform"), "translate(0 644)");
      assert.equal(attrs.get("#lowertransform"), "translate(0 718)");
    }
    assert.equal(sample(71), frames[71]);
  }
});

test("SC0069-1 encodes all 138 frames in Chromium", { skip: !loadPlaywright() || !haveFfmpeg, timeout: 180_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-walkway-"));
  const browser = await loadPlaywright().chromium.launch();
  try {
    const file = join(dir, "walkway.mp4");
    await renderGraphicFile({ template: "collapse", data: { walkwayPair: true }, out: "", file, frames: 138, width: 640, height: 360, fps: 30, browser });
    const n = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", file], { encoding: "utf8" });
    assert.equal(n.stdout.trim(), "138");
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an oil-well drawing is never drawn for another subject (Hyatt SC0007-2: 'builders were under pressure' drew drill pipe and a cement barrier)", async () => {
  const { diagramFor } = await import("./templates.mjs");
  const { mechanismPresetFor } = await import("./motion-kit.mjs");
  const line = "and builders were under pressure to finish quickly.";
  assert.equal(diagramFor(line, { topic: "hyatt regency walkway skywalk collapse kansa city" }), null);
  assert.equal(diagramFor(line, { topic: "" }), null, "an unknown topic draws no well");
  assert.equal(diagramFor(line, { topic: "deepwater horizon macondo blowout" })?.template, "well", "its own film still gets it");
  assert.equal(diagramFor(line)?.template, "well", "no topic given at all keeps the old behaviour for old callers");
  assert.equal(mechanismPresetFor("The pressure built below the cement barrier.", { topic: "hyatt regency walkway" }), null);
  assert.equal(mechanismPresetFor("The pressure built below the cement barrier.", { topic: "deepwater horizon" }), "cement");
  assert.equal(mechanismPresetFor("Two rod sets hung the second floor walkway.", { topic: "hyatt regency walkway" }) !== null, true, "the walkway's own drawings stay");
});

import { composeMechanism } from "./compose-mechanism.mjs";
import { planAnimations, animationAudit } from "./animation-plan.mjs";
import { layoutReport } from "./animation-fx-qc.mjs";
import { MECHANISM } from "./motion-kit.mjs";

const voiceShot = (i, said, props={}) => ({
  id:"cut-"+i, scene:"s", shot:i+1, start:i*4, end:i*4+4, frames:48,
  type:"clip", still:true, url:"local-still", text:"", title:"", chip:"", said, ...props
});

test("new topics compose from the spoken relation, with safe labels in both orientations of change", () => {
  for (const line of [
    "The crane lifted a segment.", "The workers lowered the beam.", "The beam sagged.",
    "The shaft buckled.", "The rail expanded.", "The rod contracted.", "The cable snapped.",
    "The slab cracked.", "The foundation settled.", "The pier shifted sideways.",
    "Water flowed over the spillway.", "Coolant flowed through the pipe.",
    "The walls resisted the liquid pressing outward.", "Water under the dam pushes upward.",
    "Loads shifted from the deck onto the pier.",
    "Steam flowed from the reactor through the turbine to the condenser."
  ]) {
    const g=composeMechanism(line);
    assert.equal(g?.template,"mechanism",line);
    assert.equal(layoutReport(g.data).ok,true,line);
    assert.match(MECHANISM.html(g.data,{width:1280,height:720,fps:24,seconds:5}),/Schematic, not to scale/);
  }
  const g=composeMechanism("Water flowed from the reservoir through the valve to the tunnel.");
  assert.deepEqual(g.data.steps,["From reservoir","Through valve","To tunnel"]);
  assert.equal(g.data.flows.length,2);
  assert.notEqual(composeMechanism("The rail expanded.").signature,composeMechanism("The rail contracted.").signature);
});

test("unknown or contested causes and unrelated pictures do not get invented reconstructions", () => {
  for (const text of ["They denied the report.", "If the girder sagged, it could fail.",
    "The cable never snapped.", "The rail expanded and the cable snapped.",
    "It was rumored that the foundation settled.", "Water flowed from the tank to the tank.",
    "Engineers were under pressure to finish.", "The tower might have moved."])
    assert.equal(composeMechanism(text),null,text);
  const video=[voiceShot(0,"The NTSB recommended reviewing designs for gusset plate problems.")];
  planAnimations({video});
  assert.equal(video[0].type,"clip");
});

test("the animation plan respects edits, shot duration, repeated actions, footage and the seconds budget", () => {
  const said="The girder sagged.";
  for(const props of [{timed:true},{chapterTitle:"Chapter"},{still:false},{moment:{}},{map:{}},{locked:true},{graphic:{template:"callout"}}]){
    const v=voiceShot(0,said,props),video=[v];
    planAnimations({video});
    assert.equal(video[0],v);
  }
  const video=[voiceShot(0,said),voiceShot(1,"Interlude."),voiceShot(2,said),voiceShot(3,"The rail expanded.",{end:13})];
  const t={video};
  const decisions=planAnimations(t);
  assert.deepEqual(decisions.map(x=>x.reason),["added","repeat","short"]);
  assert.equal(video[0].frames,48);
  const before=JSON.stringify(t);
  planAnimations(t);
  assert.equal(JSON.stringify(t),before);
  const budget=planAnimations({video:[voiceShot(0,said),voiceShot(1,"", {graphic:{template:"callout"}})]});
  assert.equal(budget[0].reason,"budget");
});

test("unresolved explanations remain visible after repair, with zero planned animation seconds", () => {
  const t={video:[voiceShot(0,"Cavitation damaged the impeller."),voiceShot(1,"",{type:"card",shotType:"diagram",text:"The unknown process."})]};
  const audit=animationAudit(t,planAnimations(t),graphicFor);
  assert.equal(audit.plannedSeconds,0);
  assert.deepEqual(audit.gaps.map(x=>x.id).sort(),["cut-0","cut-1"]);
});

test("timed captions survive real plan, JSON reload and chunk render without a source picture", {skip:!haveFfmpeg||!loadPlaywright(),timeout:60000}, async()=>{
  const {renderFilm}=await import("../render-film.mjs");
  const {readFileSync,readdirSync}=await import("node:fs");
  const dir=mkdtempSync(join(tmpdir(),"voice-plan-"));
  try {
    const timeline={width:480,height:270,fps:12,durationSeconds:4,frames:48,video:[voiceShot(0,"")],
      narration:[],music:[],sfx:[],notes:[],stats:{clips:1,cards:0,black:0,scenes:1},
      captions:[{start:0,end:1.6,text:"The girder",words:[{text:"The",start:0,end:.2},{text:"girder",start:.2,end:1}]},
        {start:1.6,end:4,text:"sagged.",words:[{text:"sagged.",start:1.6,end:3}]}]};
    const planFile=join(dir,"plan.json"),outFile=join(dir,"cut.mp4");
    const options={workDir:dir,guard:true,outFile,requireGraphics:true,fetchClip:async()=>{throw Error("unexpected request");}};
    await renderFilm({...options,timeline,planFile});
    const saved=JSON.parse(readFileSync(planFile,"utf8"));
    assert.equal(saved.video[0].graphic.data.actionAt,1.6);
    assert.equal(saved.animationPlan.plannedSeconds,4);
    const render={...options,timeline:saved,canonical:true,part:{index:0,count:1}};
    const report=await renderFilm(render);
    assert.equal(report.stats.designedShots,1);
    assert.equal(report.stats.animationFallbacks,0);
    assert.equal(report.stats.blankShots.found,0);
    const frames=spawnSync("ffprobe",["-v","error","-select_streams","v:0","-count_packets","-show_entries","stream=nb_read_packets","-of","csv=p=0",outFile],{encoding:"utf8"});
    assert.equal(Number(frames.stdout.trim()),48);
    // A cached file can be playable, the right length, and still lose a whole second.
    const folder=join(dir,"segments");
    const file=readdirSync(folder).find(name=>/^00000-.*\.mp4$/.test(name));
    assert.ok(file);
    const broken=spawnSync("ffmpeg",["-v","error","-y","-f","lavfi","-i","testsrc2=size=480x270:rate=12:duration=4",
      "-vf","drawbox=c=black:t=fill:enable='between(t,1,2)'","-threads","1",join(folder,file)]);
    assert.equal(broken.status,0,String(broken.stderr));
    const repaired=await renderFilm({...render,timeline:JSON.parse(readFileSync(planFile,"utf8"))});
    assert.equal(repaired.stats.designedShots,1);
    assert.equal(repaired.stats.animationFallbacks,0);
    assert.ok(repaired.warnings.some(w=>String(w).includes("retrying with a separate cache")));
    const {isBlankSegment}=await import("../blank-check.mjs");
    const check=await isBlankSegment({file:outFile,seconds:4,animation:true});
    assert.equal(check.blank||check.frozen||check.truncated,false);
    await assert.rejects(renderFilm({...render,graphics:false}),/required animation unavailable/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test("word alignment changes the geometry on the spoken verb, also after a backwards seek", {skip:!loadPlaywright()}, async()=>{
  const browser=await loadPlaywright().chromium.launch();
  try {
    const p=await browser.newPage();
    const {data}=composeMechanism("The girder sagged.");
    await p.setContent(MECHANISM.html({...data,actionAt:2.8},{width:640,height:360,fps:24,seconds:5}));
    const pathAt=t=>p.evaluate(time=>{
      window.__seek(time);
      return document.querySelector("[data-d1]").getAttribute("d");
    },t);
    assert.equal(await pathAt(2.7),await pathAt(0));
    assert.notEqual(await pathAt(3.4),await pathAt(2.7));
    assert.equal(await pathAt(0),await pathAt(2.8));
  } finally {await browser.close();}
});

test("a playable graphic missing its final step cannot enter the cache", {skip:!haveFfmpeg}, async()=>{
  const dir=mkdtempSync(join(tmpdir(),"short-graphic-"));
  try {
    const file=join(dir,"shot.mp4");
    const render=async o=>{
      assert.equal(spawnSync("ffmpeg",["-v","error","-y","-f","lavfi","-i","color=blue:s=128x72:r=10","-frames:v","3",o.out]).status,0);
    };
    await assert.rejects(renderGraphicFile({template:"mechanism",file,frames:12},{render}),/not a playable video/);
    assert.equal(existsSync(file),false);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test("the planner distinguishes a reported fracture from its initiation",()=>{
  const found=composeMechanism("New fractures were noticed in the dam.");
  assert.equal(found.data.steps[1],"Fracture detected");
  assert.equal(composeMechanism("It cracks the concrete around it.").data.title,"Fracture");
  assert.equal(composeMechanism("The pipe might have cracked the concrete."),null);
});

test("the 3D route fits a complete cycle into a longer shot and avoids extreme slowdowns", {skip:!haveFfmpeg||!loadPlaywright(),timeout:60000}, async()=>{
  const {renderFilm}=await import("../render-film.mjs");
  const dir=mkdtempSync(join(tmpdir(),"voice-3d-"));
  try {
    const clip=join(dir,"gusset-plate.mp4");
    const made=spawnSync("ffmpeg",["-v","error","-f","lavfi","-i","color=red:s=320x180:r=12:d=1","-f","lavfi","-i","color=blue:s=320x180:r=12:d=1","-filter_complex","[0:v][1:v]concat=n=2:v=1:a=0","-c:v","libx264",clip]);
    assert.equal(made.status,0);
    const {clipHash}=await import("../three-d/qc.mjs");
    const {statSync}=await import("node:fs");
    const entry={ok:true,file:"gusset-plate.mp4",seconds:2,frames:24,expectedFrames:24,
      bytes:statSync(clip).size,hash:clipHash(clip),qc:{passed:true,frames:24,expectedFrames:24}};
    writeFileSync(join(dir,"manifest.json"),JSON.stringify({look:{fps:12},clips:{"gusset-plate":entry}}));
    const v=voiceShot(0,"",{type:"card",url:null,still:false,shotType:"diagram",graphic:{template:"mechanism",preset:"gusset-plate"}});
    const timeline={width:320,height:180,fps:12,durationSeconds:4,frames:48,video:[v],narration:[],music:[],sfx:[],notes:[],captions:[],stats:{clips:0,cards:1}};
    const outFile=join(dir,"part.mp4");
    const opts={workDir:dir,timeline,canonical:true,outFile,threeDClips:dir,part:{index:0,count:1},requireGraphics:true};
    const report=await renderFilm(opts);
    assert.equal(report.stats.threeDShots,1);
    const color=t=>spawnSync("ffmpeg",["-v","error","-ss",String(t),"-i",outFile,"-frames:v","1","-vf","scale=1:1,format=rgb24","-f","rawvideo","-"]).stdout;
    const a=color(.4),b=color(2.6);
    assert.ok(a[0]>a[2] && b[2]>b[0],"the second half cannot replay the first");
    timeline.video[0].frames=60;timeline.video[0].end=5;timeline.frames=60;timeline.durationSeconds=5;
    const long=await renderFilm(opts);
    assert.equal(long.stats.threeDShots,0);
    assert.equal(long.stats.designedShots,1);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test("cross-topic rehearsal covers every authored script without changing authored graphics or slot lengths",async()=>{
  const {readFileSync}=await import("node:fs");
  const dir=new URL("../../engine/data/shot-scripts/",import.meta.url);
  let beats=0,added=0,unresolved=0;
  // Synthetic six-second stills isolate language matching from image search.
  // These are opportunities, not a measurement of finished film quality.
  for (const file of readdirSync(dir).filter(f=>f.endsWith(".json"))) {
    const s=JSON.parse(readFileSync(new URL(file,dir),"utf8"));
    if(!s.beats) continue;
    const video=s.beats.map((b,i)=>voiceShot(i,b.text,{start:i*6,end:i*6+6,frames:72,
      type:b.graphic?"card":"clip",still:!b.graphic,graphic:b.graphic,filmTopic:s.title}));
    const original=structuredClone(video);
    const decisions=planAnimations({video});
    for (const [i,v] of video.entries()) {
      if(original[i].graphic) assert.deepEqual(v,original[i],file);
      assert.equal(v.frames,72);
      if(v.animationPlanned) assert.equal(layoutReport(v.graphic.data).ok,true,file);
    }
    beats+=video.length;
    added+=decisions.filter(d=>d.reason==="added").length;
    unresolved+=decisions.filter(d=>d.reason==="unresolved").length;
  }
  assert.ok(beats>0 && added>0);
  console.log("Synthetic script rehearsal",{beats,added,unresolved});
});

test("full camera push keeps the step caption safe on short, medium and long shots", {skip:!loadPlaywright()}, async()=>{
  const {qcAnimation}=await import("./animation-fx-qc.mjs");
  const browser=await loadPlaywright().chromium.launch();
  try {
    const {data}=composeMechanism("Steam flowed from the reactor through the turbine to the condenser.");
    for(const seconds of [3,5,8]){
      const result=await qcAnimation({template:"mechanism",data,browser,width:960,height:540,seconds,samples:4});
      assert.equal(result.ok,true,result.problems.join(", "));
    }
  } finally {await browser.close();}
});

test("fillGraphicFor: a time of day or a loose joining word never becomes a number card", () => {
  for (const t of ["Between 9.30 and 10, a wet spot appeared on the dam.", "By 9 o 'clock, it had grown fast.", "Between 7.30 and 8 in the morning, workers saw muddy water", "By 10 in the morning the hole was there."]) assert.notEqual(fillGraphicFor(t)?.template, "callout", t);
  assert.equal(fillGraphicFor("In the end, 11 people died that day.")?.data.value, 11);
  assert.equal(fillGraphicFor("The wall leaned 9.5 inches out of line.")?.data.value, 9.5, "a measured decimal stays");
});

test("graphicFor: a counter card with a date is designed type, a real count still counts", async () => {
  const { graphicFor } = await import("./from-shot.mjs");
  const { counterParts } = await import("../render-film.mjs");
  const card = (/** @type {string} */ text) => graphicFor({ type: "card", style: "plain", counter: true, text }, { counterParts });
  assert.equal(card("On the morning of Saturday, June 5th")?.template, "kinetic");
  assert.equal(card("111,000 acres")?.template, "counter");
});

import { verifyDiagramMotion } from "./render-graphic.mjs";

test("timed drawings reject empty, frozen and label-only motion and repair cached failures", {skip:!haveFfmpeg},async()=>{
  const dir=mkdtempSync(join(tmpdir(),"diagram-motion-"));
  try{
    const file=join(dir,"operation.mp4");
    const spec={template:"blockedRam",data:{actionAt:.5},fps:12,frames:24,file,out:""};
    const encode=(path,filter)=>{
      const result=spawnSync("ffmpeg",["-v","error","-y","-f","lavfi","-i","color=black:s=320x180:r=12:d=2","-vf",filter,"-threads","1",path]);
      assert.equal(result.status,0,result.stderr.toString());
    };
    const fixed="drawbox=x=120:y=80:w=40:h=40:color=white:t=fill";
    const flash=x=>",drawbox=x="+x+":y=40:w=24:h=24:color=yellow:t=fill:enable='lt(mod(n,4),2)'";
    encode(file,fixed+",drawbox=color=black:t=fill:enable='eq(n,14)'");
    await assert.rejects(verifyDiagramMotion(file,spec),/empty drawing at frame 14/);
    encode(file,fixed+flash(260));
    await assert.rejects(verifyDiagramMotion(file,spec),/frozen drawing/);
    const tries=[];
    const render=async o=>{
      tries.push(Boolean(o.png));
      encode(o.out,fixed+flash(o.png?130:260));
      return {out:o.out,frames:24,alpha:false};
    };
    await renderGraphicFile(spec,{render});
    await renderGraphicFile(spec,{render});
    assert.deepEqual(tries,[false,true]);
    await assert.rejects(verifyDiagramMotion(file,{...spec,frames:25}),/incomplete/);
    await assert.rejects(verifyDiagramMotion(file,{...spec,data:{actionAt:2}}),/outside/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("a named person keeps one look: his colour, the role and place once, then only the short name", async () => {
  const { TEMPLATES } = await import("./templates.mjs");
  const f = { width: 1280, height: 720, fps: 30, seconds: 5 };
  const first = TEMPLATES.lowerThird.html({ name: "Randy Ezell", role: "Senior toolpusher", where: "On the drill floor", colour: "#ffd589" }, f);
  const later = TEMPLATES.lowerThird.html({ name: "Ezell", role: "Senior toolpusher", where: "On the drill floor", colour: "#ffd589", small: true }, f);
  assert.ok(first.includes("On the drill floor") && first.includes("#ffd589"));
  assert.ok(!later.includes('class="where"') && !later.includes('class="role"') && later.includes("#ffd589"));
});

test("the place view says it is a 3D reconstruction, below the letterbox bar", async () => {
  const { TEMPLATES } = await import("./templates.mjs");
  const html = TEMPLATES.placeview.html({ view: "deepwater-rig-night", label: "Drill floor", spot: { x: 0.5, y: 0.5, w: 0.2, h: 0.2 } }, { width: 1280, height: 720, fps: 30, seconds: 5, bar: 0.1 });
  assert.ok(html.includes('<div class="recon">3D reconstruction</div>') && html.includes("top:14.00%"));
});
