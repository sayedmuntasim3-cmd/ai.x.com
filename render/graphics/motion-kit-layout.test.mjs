// Layout and counting checks for the motion kit (the Boss's frame-by-frame review): every text has its own
// zone, nothing leaves the 5% title-safe area, bars and counters never show an inconsistent frame.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MOTION_TEMPLATES, MECH_PRESETS, presetSpec } from "./motion-kit.mjs";
import { loadPlaywright } from "./render-graphic.mjs";

const TEXT_SELECTOR = ".kick, .foot > div, .cap, .dg text, .lb, .nv, .num, .ln span, .nm, .co, .cn, .sn i, .sn b, .sn span";
const BARS = { title: "The Decision", source: "US Coast Guard and BOEMRE joint investigation", items: [{ label: "On board", value: 126, text: "126" }, { label: "Evacuated", value: 115, text: "115" }, { label: "Killed", value: 11, text: "11" }] };
import { SECTION_NAMES, OPERATION_NAMES } from "./engineer-kit.mjs";
import {voiceAction} from "./voice-router.mjs";
import {machineExamples} from "./plant-motion.mjs";
const CASES = [
  ...["enter","leave","pass","across"].map(kind=>({name:"flow/"+kind,template:"flowPath",data:{kind,fluid:"drilling mud",object:kind==="pass"?"service tunnel":kind==="across"?"deck":"reactor building",actionAt:1,offset:0,span:5},seconds:5})),
  ...[...machineExamples,"The sluice gate opened and then closed.","A hairline crack appeared on the column.","The load shifted from the girder to the column.","The tank split open.","The crane lifted a beam.","Part of the pool deck collapsed into the parking garage.","The steel column buckled."].map(s=>({name:s,template:"voiceMechanism",data:{drawing:voiceAction(s.split(" ").map((text,start)=>({text,start}))).drawing,actionAt:1,offset:0,span:5},seconds:5})),
  ...["compression","tension","joint","zone","shear","rust","spall"].map(kind=>({name:"study/"+kind,template:"sectionStudy",data:{kind,offset:0,span:5,cue:.1,times:["rust","shear"].includes(kind)?[1,2,3]:[1]},seconds:5})),
  ...OPERATION_NAMES.map(template=>({name:template,template,data:{actionAt:1,label:"≈12,345 ft"},seconds:4})),
  ...["pressure","load","heat","flow","level"].map(kind=>({name:"trend/"+kind,template:"trend",data:{kind,direction:"down",cue:.1,actionAt:1.25},seconds:4})),
  ...SECTION_NAMES.map(template => ({name:template,template,data:{cue:1},seconds:4})),
  ...Object.keys(MECH_PRESETS).map((name) => ({ name: `mechanism/${name}`, template: "mechanism", data: presetSpec(/** @type {any} */ (name), { source: "Deepwater Horizon investigation, 2011" }), seconds: 8 })),
  { name: "geomap", template: "geomap", data: { lat: 28.74, lon: -88.37, label: "Macondo well", context: "Gulf of Mexico", source: "Deepwater Horizon investigation, 2011" }, seconds: 6 },
  { name: "datachart/bars", template: "datachart", data: BARS, seconds: 6 },
  { name: "datachart/line", template: "datachart", data: { title: "Years", source: "Test", items: [{ label: "2010", value: 1 }, { label: "2011", value: 3 }, { label: "2012", value: 2 }] }, seconds: 6 },
  { name: "callout", template: "callout", data: { value: 11, text: "workers never came home", sub: "20 April 2010, Gulf of Mexico" }, seconds: 4 },
  { name: "callout/long", template: "callout", data: { value: "4,900,000", text: "barrels of oil reached the open water of the Gulf", sub: "Source" }, seconds: 4 },
  { name: "people", template: "people", data: { value: 126, text: "people" }, seconds: 4 },
  { name: "span", template: "span", data: { value: 87, text: "days" }, seconds: 4 },
  { name: "clockface", template: "clockface", data: { hour: 11, minute: 57, about: true, text: "around midnight" }, seconds: 5 },
  { name: "calpage", template: "calpage", data: { month: 9, day: 24, year: 1976 }, seconds: 5 },
  { name: "distance", template: "distance", data: { miles: 233, about: "more than", text: "down the valley" }, seconds: 5 },
  { name: "cube/billion", template: "cube", data: { value: 12e9, unit: "gallons", about: "more than" }, seconds: 5 },
  { name: "cube/thousand", template: "cube", data: { value: 230000, unit: "acre-feet", about: "more than" }, seconds: 5 },
  { name: "links/long-row", template: "links", data: { title: "", from: "Drains relieve no pressure", to: ["Water carved hillside crater", "Hillside weaker than drawings", "Investigators found decisions"], row: true }, seconds: 7 },
  { name: "links/long-parts", template: "links", data: { title: "", from: "State Water Project centre", to: ["Water carved hillside crater", "Hillside weaker than drawings", "Investigators found decisions", "Regulators said standard met"] }, seconds: 7 },
  { name: "barriers/long", template: "barriers", data: { title: "", items: [{ label: "Hillside weaker than drawings", held: false }, { label: "Investigators found decisions", held: true }] }, seconds: 7 },
  { name: "callout/money", template: "callout", data: { value: 628000, prefix: "~$", suffix: "", text: "" }, seconds: 5 },
  { name: "callout/billion", template: "callout", data: { value: 12.34, prefix: "~$", suffix: " billion+", text: "" }, seconds: 5 },
  { name: "callout/crowd", template: "callout", data: { value: 575000, prefix: "~", suffix: "", text: "residents" }, seconds: 5 },
  { name: "gauges/speed", template: "gauges", data: { items: [{ label: "Miles an hour", value: 0.667, text: "More than 40" }] }, seconds: 5 },
  { name: "share/hedged", template: "share", data: { value: 20, text: "or just under" }, seconds: 5 },
  { name: "cube/decimals", template: "cube", data: { value: 3190000, unit: "cubic yards", about: "" }, seconds: 5 },
  { name: "toscale/up", template: "toscale", data: { feet: 195, way: "up", about: "about", text: "high" }, seconds: 5 },
  { name: "toscale/deep", template: "toscale", data: { feet: 35000, way: "down", about: "at least", text: "underground" }, seconds: 5 },
  { name: "toscale/long", template: "toscale", data: { feet: 3050, way: "long", about: "about", text: "across" }, seconds: 5 },
  { name: "gauges", template: "gauges", data: { title: "The regulator", items: [{ label: "Engineers", value: 0.14, text: "Too few" }, { label: "Training", value: 0.16, text: "Too little" }, { label: "Rules", value: 1, text: "Behind" }] }, seconds: 6 },
  { name: "trace", template: "trace", data: { title: "Drill pipe pressure", points: [[0, 0.8], [0.2, 0.05], [0.5, 0.75], [0.6, 0.05], [1, 1]], from: "Bled off", to: "Built back up", marks: [{ x: 0.5, text: "Back again" }] }, seconds: 6 },
  { name: "barriers", template: "barriers", data: { items: ["Cement mixture", "Casing design", "Centralizers", "Cement test", "Pressure test"].map((label) => ({ label, held: false })) }, seconds: 6 },
  { name: "depth", template: "depth", data: { layers: [{ kind: "water", text: "5,000 ft of water", part: 5 }, { kind: "rock", text: "13,000 ft of rock", part: 11 }, { kind: "pay", text: "Oil under pressure", part: 2.4 }], hole: 0.93, fluid: "mud" }, seconds: 7 },
  { name: "links", template: "links", data: { from: "What happened?", to: ["Coast Guard", "Safety Board", "BP's own team", "National commission"] }, seconds: 6 },
  { name: "links/row", template: "links", data: { title: "The signal path", row: true, from: "The button", to: ["Damaged cables?", "Blowout preventer"] }, seconds: 6 },
  { name: "share", template: "share", data: { value: 37, text: "" }, seconds: 4 },
];

/** Visible text boxes (clipped by overflow:hidden parents, faded ones skipped) at time t. @param {any} page @param {number} t */
const measureText = (page, t) => page.evaluate(([sel, time]) => {
  /** @type {any} */ (window).__seek(time);
  const out = [];
  for (const el of document.querySelectorAll(sel)) {
    let op = 1, r = el.getBoundingClientRect();
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      op *= Number(getComputedStyle(n).opacity);
      if (n !== el && n !== document.body && getComputedStyle(n).overflow === "hidden") { const c = n.getBoundingClientRect(); r = { left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top, c.top), bottom: Math.min(r.bottom, c.bottom) }; }
    }
    if (op < 0.2 || r.right <= r.left || r.bottom <= r.top || !(el.textContent ?? "").trim()) continue;
    out.push({ text: (el.textContent ?? "").trim().slice(0, 30), l: r.left, r: r.right, t: r.top, b: r.bottom });
  }
  return out;
}, [TEXT_SELECTOR, t]);

const overlap = (/** @type {any} */ a, /** @type {any} */ b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;

test("layout: no two texts overlap and none leaves the 5% title-safe area, at every sampled frame of every preset", { skip: !loadPlaywright(), timeout: 240000 }, async () => {
  const W = 960, H = 540;
  const browser = await loadPlaywright().chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    for (const c of CASES) {
      await page.goto("about:blank");
      await page.setContent(/** @type {any} */ (MOTION_TEMPLATES[/** @type {"mechanism"} */ (c.template)]).html(c.data, { width: W, height: H, fps: 30, seconds: c.seconds }));
      for (let t = 0; t <= c.seconds; t += 0.25) {
        const boxes = await measureText(page, t);
        for (const b of boxes) assert.ok(b.l >= W * 0.05 - 1 && b.r <= W * 0.95 + 1 && b.t >= H * 0.05 - 1 && b.b <= H * 0.95 + 1, `${c.name} @${t}s: "${b.text}" is outside the 5% safe area (${Math.round(b.l)},${Math.round(b.t)},${Math.round(b.r)},${Math.round(b.b)})`);
        for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) assert.ok(!overlap(boxes[i], boxes[j]), `${c.name} @${t}s: "${boxes[i].text}" overlaps "${boxes[j].text}"`);
      }
    }
    await page.close();
  } finally { await browser.close(); }
});

test("layout measurement sees a collision (two texts in one place)", { skip: !loadPlaywright() }, async () => {
  const browser = await loadPlaywright().chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
    await page.setContent(`<div class="kick" style="position:absolute;left:30px;top:30px">ONE</div><div class="cap" style="position:absolute;left:30px;top:32px">TWO</div><script>window.__seek=()=>{}</script>`);
    const boxes = await measureText(page, 0);
    assert.equal(boxes.length, 2);
    assert.ok(overlap(boxes[0], boxes[1]));
  } finally { await browser.close(); }
});

test("datachart bars count up together: every frame shows the same share of every final value, ending on the finals", { skip: !loadPlaywright() }, async () => {
  const browser = await loadPlaywright().chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.setContent(/** @type {any} */ (MOTION_TEMPLATES.datachart).html(BARS, { width: 640, height: 360, fps: 30, seconds: 6 }));
    const finals = [126, 115, 11];
    for (let t = 0; t <= 6; t += 0.1) {
      const shown = await page.evaluate((x) => { /** @type {any} */ (window).__seek(x); return [...document.querySelectorAll(".nv")].map((e) => Number((e.textContent ?? "").replace(/,/g, "")) || 0); }, t);
      const share = shown[0] / finals[0]; // the biggest bar carries the least rounding
      for (let i = 0; i < shown.length; i += 1) assert.ok(Math.abs(shown[i] - share * finals[i]) <= 0.6 + 0.01 * finals[i], `@${t}s: ${shown.join("/")} is not proportional to ${finals.join("/")}`);
    }
    const end = await page.evaluate(() => { /** @type {any} */ (window).__seek(5.9); return [...document.querySelectorAll(".nv")].map((e) => e.textContent); });
    assert.deepEqual(end, ["126", "115", "11"]);
  } finally { await browser.close(); }
});

test("callout: the label is on screen with the number, and the count lands on the final value", { skip: !loadPlaywright() }, async () => {
  const browser = await loadPlaywright().chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.setContent(/** @type {any} */ (MOTION_TEMPLATES.callout).html({ value: 11, text: "workers never came home" }, { width: 640, height: 360, fps: 30, seconds: 4 }));
    for (let t = 0; t <= 4; t += 0.1) {
      const s = await page.evaluate((x) => { /** @type {any} */ (window).__seek(x); const n = /** @type {any} */ (document.querySelector(".num")); return { n: Number(n.style.opacity), l: [...document.querySelectorAll(".ln")].map((e) => Number(/** @type {any} */ (e).style.opacity)) }; }, t);
      if (s.n > 0.5) assert.ok(s.l.every((o) => o > 0), `@${t}s: the number is up but its label is not`);
    }
    const end = await page.evaluate(() => { /** @type {any} */ (window).__seek(3); return document.querySelector(".num")?.textContent; });
    assert.equal(end, "11");
  } finally { await browser.close(); }
});

test("connection demand starts on the comparison word, lands at twice the baseline and rewinds", {skip: !loadPlaywright()}, async()=>{
  const browser=await loadPlaywright().chromium.launch();
  try {
    const page=await browser.newPage();
    await page.setContent(MOTION_TEMPLATES.connectionDemand.html({cue:.3,detailAt:2},{width:960,height:540,seconds:4,fps:30},true));
    const height=t=>page.evaluate(time=>{
      window.__seek(time);
      return Number(document.querySelector("#demand").getAttribute("height"));
    },t);
    assert.equal(await height(1.99),0);
    const mid=await height(2.3);
    assert.ok(mid>0 && mid<42);
    assert.equal(await height(3.5),42);
    assert.equal(await height(2.3),mid);
    assert.equal(await height(0),0);
  } finally { await browser.close(); }
});

test("a learned direction stays hidden until the voice, changes the diagram and seeks backwards exactly", {skip:!loadPlaywright()},async()=>{
  const browser=await loadPlaywright().chromium.launch();
  try {
    const page=await browser.newPage({viewport:{width:960,height:540}});
    for(const kind of ["level","pressure","flow","heat","load"]) for(const direction of ["up","down"]){
      await page.goto("about:blank");
      await page.setContent(MOTION_TEMPLATES.trend.html({kind,direction,cue:.2,actionAt:2},{width:960,height:540,seconds:5,fps:30},true));
      const read=time=>page.evaluate(t=>{
        window.__seek(t);
        const q=document.querySelector("#direction");
        return [q.textContent,Number(q.style.opacity),document.querySelector("#moving").outerHTML];
      },time);
      const before=await read(1.99),end=await read(4.5);
      assert.equal(before[1],0);
      assert.equal(end[0],direction==="up"?"Rising":"Falling");
      assert.equal(end[1],1);
      assert.notEqual(before[2],end[2]);
      assert.deepEqual(await read(1.99),before);
    }
  } finally {await browser.close();}
});

test("adjacent workers draw the same state and camera at the boundary, even after rewind",{skip:!loadPlaywright()},async()=>{
  const browser=await loadPlaywright().chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:960,height:540}});
    for(const [template,details] of [["sectionStudy",{kind:"shear",times:[.8,1.6,3]}],
      ["sectionStudy",{kind:"rust",times:[.8,1.6,3]}],["trend",{kind:"flow",direction:"up",actionAt:1.4}]]){
      async function frame(offset,t){
        await page.goto("about:blank");
        await page.setContent(MOTION_TEMPLATES[template].html({...details,span:5,cue:.1,offset},{width:960,height:540,seconds:5-offset,fps:30},true));
        return page.evaluate(time=>{
          window.__seek(2.8);window.__seek(time);
          return [document.querySelector(".stage").style.transform,document.querySelector(".dg").outerHTML];
        },t);
      }
      assert.deepEqual(await frame(0,2),await frame(2,0));
      if(details.kind==="shear"){
        assert.match((await frame(2,.99))[1],/id="wings"[^>]*translate\(0 0\)/);
        assert.match((await frame(2,2.8))[1],/id="wings"[^>]*translate\(0 15\)/);
      }
    }
  }finally{await browser.close();}
});

test("a spoken flow respects direction and its clock across cuts without inventing a level",{skip:!loadPlaywright()},async()=>{
  const b=await loadPlaywright().chromium.launch();
  try{
    const page=await b.newPage({viewport:{width:800,height:450}});
    for(const kind of ["enter","leave","pass","across"]){
      const frame=async(offset,time)=>{
        await page.goto("about:blank");
        await page.setContent(MOTION_TEMPLATES.flowPath.html({kind,object:"tunnel",fluid:"water",offset,span:5,actionAt:1.5},{width:800,height:450,fps:30,seconds:5-offset},true));
        return page.evaluate(t=>{
          window.__seek(2.8);window.__seek(t);
          return [document.getElementById("current").style.opacity,document.getElementById("stream").getAttribute("d"),document.querySelector(".stage").style.transform];
        },time);
      };
      assert.equal((await frame(0,1.49))[0],"0");
      assert.deepEqual(await frame(0,2),await frame(2,0));
      assert.equal((await frame(2,2))[1],kind==="leave"?"M115 45H23":kind==="enter"?"M23 45H115":"M23 45H137");
    }
  } finally {await b.close();}
});

test("well operations reveal results on cue and can rewind exactly", {skip:!loadPlaywright()},async()=>{
  const browser=await loadPlaywright().chromium.launch();
  try {
    const page=await browser.newPage();
    for(const kind of OPERATION_NAMES){
      await page.goto("about:blank");
      await page.setContent(MOTION_TEMPLATES[kind].html({actionAt:1,label:"≈5,000 ft"},{width:640,height:360,fps:24,seconds:4},true));
      const frames=await page.evaluate(()=>[0,.8,2,3.9,0].map(t=>{
        /** @type {any} */ (window).__seek(t);
        return [document.querySelector(".dg").innerHTML,document.querySelector("#result").style.opacity];
      }));
      assert.equal(frames[1][1],"0",kind);
      assert.equal(frames[2][1],"1",kind);
      assert.notEqual(frames[0][0],frames[3][0],kind);
      assert.deepEqual(frames[4],frames[0],kind);
    }
  } finally { await browser.close(); }
});
