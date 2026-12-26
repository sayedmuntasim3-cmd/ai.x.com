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

import { TEMPLATES, accentWord, kineticPairTiming } from "./templates.mjs";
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

test("short paired measurements group the source words and reserve readable dwell", () => {
  const text="about 40 and 60 gallons a minute";
  const T=62/30; // actual old Teton rate card's corrected timing replay
  const timing=kineticPairTiming(text,T);
  assert.equal(timing.split,2);
  assert.ok(T-timing.fade-timing.secondEnd>1,"whole phrase has at least one settled second");
  assert.equal(kineticPairTiming("about 40 gallons a minute",T),null);
  assert.equal(kineticPairTiming(text,4),null);
  assert.equal(kineticPairTiming("about 1 million and 2 million dollars",T).split,3);
  const html=TEMPLATES.kinetic.html({text},{...F,seconds:T});
  assert.match(html,/const pair=\{"split":2,/);
  assert.ok(html.includes("gallons")&&html.includes("minute"));
});

test("kinetic paired measurement seek runs its actual HTML frame script deterministically",async()=>{
  const {runInNewContext}=await import("node:vm");
  const text="about 40 and 60 gallons a minute", T=62/30;
  const words=text.split(" ").map(()=>({firstChild:{style:{}}}));
  const line={style:{}},glow={style:{}},window={};
  const html=TEMPLATES.kinetic.html({text},{...F,seconds:T});
  const src=/<script>([\s\S]*?)<\/script>/.exec(html)[1];
  const document={getElementById:()=>null,querySelector:s=>s===".line"?line:s===".glow"?glow:null,querySelectorAll:s=>s===".w"?words:[]};
  runInNewContext(src,{document,window});
  const frame=i=>{window.__seek(i/30);return JSON.stringify({line:line.style,words:words.map(x=>x.firstChild.style)})};
  let settled=0;
  for(let i=0;i<62;i++){frame(i);if(line.style.opacity==="1"&&words.every(x=>x.firstChild.style.filter==="blur(0px)"))settled++}
  assert.ok(settled>=30,`settled frames: ${settled}`);
  const a=frame(35);frame(2);assert.equal(frame(35),a,"rewind must reproduce the same state");
  frame(10);assert.equal(words[0].firstChild.style.opacity,"1");assert.equal(words[2].firstChild.style.opacity,"0");
  frame(30);assert.ok(words.every(x=>x.firstChild.style.opacity==="1"));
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

test("automatic well/cement fill cannot depict a failure from a named component or tentative description", () => {
  const topic = "oil well collapse";
  // Replayed 728 SC0209-1 and other actual narration contexts.
  for (const line of [
    "A late well, a cement job that seemed to go well, a test result with a ready explanation.",
    "The cement job was designed by the contractor.",
    "The cement sealed the gap and a channel could have opened, letting gas escape.",
    "If the cement and seals are good, nothing comes in. The pressure stays steady.",
    "The well was late and the cement job was thought to be good.",
    "The crew had to test the well before deciding what to do.",
    "The cement sealed the gap. Gas escaped before a channel opened.",
    "Pressure built in the well, but the seal had not failed.",
    "The cement sealed the gap. A channel opened. Gas escaped through an unrelated valve.",
    "The seal held the well shut. Pressure rose elsewhere. The seal failed.",
  ]) assert.notEqual(fillGraphicFor(line, topic)?.template, "mechanism", line);
  // A positive, ordered description can still choose the existing full preset.
  assert.equal(fillGraphicFor("The cement sealed the gap. A channel opened, and gas escaped through it.", topic)?.preset, "cement");
  assert.equal(fillGraphicFor("The seal held the well shut. Pressure built below. The seal failed.", topic)?.preset, "well");
  // Other topics and numeric graphics retain their existing behavior.
  assert.equal(fillGraphicFor("The weight hung on the buckling columns, compressed far past what they could take.")?.preset, "buckling");
  assert.equal(fillGraphicFor("The well cost 40 million dollars.", topic)?.template, "callout");
  // Deliberately authored graphics retain the designer's chosen mechanism.
  assert.equal(graphicFor({type:"card",graphic:{template:"mechanism",preset:"cement"}})?.data.steps.at(-1), "Gas escapes");
});

test("phase-limited automatic oil-well diagrams keep preset caps after serialization", async () => {
  const topic = "Deepwater Horizon oil rig";
  const normalize = (line) => {
    const planned = fillGraphicFor(line,topic);
    assert.ok(planned);
    const restored = graphicFor(JSON.parse(JSON.stringify({type:"card",graphic:planned})));
    assert.ok(restored);
    assert.equal(restored.data.fillPhase,planned.data.fillPhase);
    assert.deepEqual(restored.data.steps,planned.data.steps);
    assert.equal(restored.data.flows.length,0);
    assert.equal(restored.data.parts.some(p=>p.failAt!==undefined),false);
    return planned;
  };
  const cement = normalize("Cement is pumped down to seal the bottom of the hole.");
  assert.equal(cement.preset,"cement");
  assert.equal(cement.data.fillPhase,"placement");
  assert.deepEqual(cement.data.steps,["Casing in rock","Cement around casing"]);
  assert.equal(cement.data.parts.some(p=>p.label?.text==="Gas channel"),false);
  const well = normalize("From that moment oil and gas were flowing into the well.");
  assert.equal(well.preset,"well");
  assert.equal(well.data.fillPhase,"inflow");
  assert.equal(normalize("They believed the well was sealed. From that moment, oil and gas were flowing into the well.").data.fillPhase,"inflow");
  assert.deepEqual(well.data.steps,["Well cross-section","Oil and gas enter"]);
  assert.equal(well.data.parts.some(p=>p.label?.text==="Cement barrier"),false);
  assert.equal(fillGraphicFor("If cement is pumped down to seal the hole.",topic),null);
  assert.equal(fillGraphicFor("Gas could have been flowing into the well.",topic),null);
});

test("existing repeat-repair path falls back without inventing a cement failure, and keeps an explicit failure graphic", async () => {
  const {enforceVariety} = await import("../../engine/src/footage-variety.mjs");
  const {designFor} = await import("../design-fill.mjs");
  const topic = "oil well collapse";
  const vague = "A late well, a cement job that seemed to go well, a test result with a ready explanation.";
  const verified = "The cement sealed the gap. A channel opened, and gas escaped through it.";
  const video = ["a","b","a"].map((url,i)=>({id:`SC${i+1}-1`,type:"clip",url,start:4*i,end:4*i+4,frames:120,sourceIn:0}));
  const replay = (text) => enforceVariety(video,{fps:30,captions:[{start:8,end:12,text}],fillGraphic:(said)=>fillGraphicFor(said,topic)});
  const bad = replay(vague);
  assert.equal(bad.report.replaced.graphic,0);
  assert.equal(bad.video[2].type,"clip");
  assert.ok(bad.video[2].url);
  assert.deepEqual(bad.report.unresolved,[]);
  assert.equal(designFor(vague,topic),null);
  const good = replay(verified);
  assert.equal(good.report.replaced.graphic,1);
  assert.equal(good.video[2].graphic.preset,"cement");
  assert.equal(designFor(verified,topic)?.preset,"cement");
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
  const {readFileSync}=await import("node:fs");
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
    const clip=join(dir,"girder.mp4");
    const made=spawnSync("ffmpeg",["-v","error","-f","lavfi","-i","color=red:s=320x180:r=12:d=1","-f","lavfi","-i","color=blue:s=320x180:r=12:d=1","-filter_complex","[0:v][1:v]concat=n=2:v=1:a=0","-c:v","libx264",clip]);
    assert.equal(made.status,0);
    writeFileSync(join(dir,"manifest.json"),JSON.stringify({clips:{"gusset-plate":{ok:true,file:"girder.mp4",seconds:2,qc:{passed:true}}}}));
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

test("authored Deepwater explanations keep phase evidence and existing timing requests", async () => {
  const {readFileSync}=await import("node:fs");
  const {planGraphic}=await import("../visual-plan.mjs");
  const p=JSON.parse(readFileSync(new URL("../../docs/voices/v5/26-deepwater-horizon-v5.visuals.json",import.meta.url),"utf8"));
  for (const [quote,title,actionQuote] of [
    ["Then came the centralizers", "Casing centralizers","keep the casing"],
    ["The idea is simple. You reduce the pressure","Negative pressure test","reduce the pressure"],
    ["The drill pipe had buckled and moved off center","Pipe buckling","buckled and moved"],
  ]) {
    const m=p.moments.find(x=>x.quote.startsWith(quote));
    assert.ok(m);
    assert.ok(m.seconds>=4&&m.seconds<=8);
    assert.equal(m.actionQuote,actionQuote);
    const g=planGraphic(m);
    assert.equal(g.template,"mechanism");
    assert.equal(g.data.title,title);
    assert.equal(g.data.steps.length,3);
    assert.equal(g.data.actionAt,undefined,"resolve from the actual heard phrase at placement, not an old fixed clock");
    assert.equal(layoutReport(g.data,{width:1280,height:720}).ok,true);
    assert.doesNotMatch(JSON.stringify(g.data),/No cement|Cement misses gap|A leak enters|Leak builds pressure|Cannot seal|Blades miss center/i);
  }
});
