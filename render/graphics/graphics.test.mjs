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
  // 18 designed templates before BIG-11; the date stamp makes 19 (the count guards against a template added without a sample).
  assert.equal(Object.keys(TEMPLATES).length, 19);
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
