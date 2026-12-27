import test from "node:test";
import assert from "node:assert/strict";
import { designFor, designFill, drawingSubject, isPlainCard } from "./design-fill.mjs";
import { mechanismPresetFor } from "./graphics/motion-kit.mjs";

test("two years become a timeline, one date a date stamp, a stated number a callout, a cited report a document; nothing else is invented", () => {
  assert.equal(designFor("In 1980 the hotel opens, and in 1981 a tea dance fills the atrium.")?.template, "timeline");
  assert.equal(designFor("The walkways fell on July 17, 1981 during the dance.")?.template, "datestamp");
  assert.equal(designFor("One hundred fourteen people died and 216 more were hurt badly.")?.template, "callout");
  assert.equal(designFor("The investigation report found the change was never checked.")?.template, "document");
  assert.equal(designFor("It was a very long and difficult night."), null);
});
test("designFill turns plain cards into graphics and leaves the rest", () => {
  const video = [
    { id: "A", type: "card", shotType: "kinetic-type", start: 0, end: 3, text: "In 1980 the hotel opens, and in 1981 a tea dance fills the atrium." },
    { id: "B", type: "card", shotType: "kinetic-type", start: 3, end: 6, text: "It was a long night." },
    { id: "C", type: "clip", start: 6, end: 9, url: "x" },
  ];
  const r = designFill(video, { captions: [] });
  assert.deepEqual([r.before, r.after], [2, 1]);
  assert.ok(video[0].graphic && isPlainCard(video[1]) && !isPlainCard(video[0]));
});

import { capMechanisms, isFillMechanism } from "./design-fill.mjs";
test("a FILL's mechanism drawing shows at most twice, 60 s apart; the shots over the cap become empty slots", () => {
  const mk = (i, at) => ({ id: `M${i}`, type: "card", shotType: "diagram", mechFill: true, graphic: { template: "mechanism", preset: "hanger-rod-double" }, start: at, end: at + 5, text: "x" });
  const video = [mk(0, 0), mk(1, 30), mk(2, 70), mk(3, 100), mk(4, 150), mk(5, 200)];
  const r = capMechanisms(video);
  assert.equal(r.uses["hanger-rod-double"], 2);
  assert.deepEqual(r.demoted.map((d) => d.id), ["M1", "M3", "M4", "M5"], "M1 is only 30 s after M0; M2 is the second use; the rest are over the cap");
  assert.ok(video[1].type === "card" && !video[1].graphic && video[1].text === "");
});

test("W9: the plan's designed mechanism cards are the explanation: the repeat cap keeps them and still holds the fills", () => {
  const card = (id, at, extra = {}) => ({ id, type: "card", shotType: "diagram", graphic: { template: "mechanism", preset: "tank-fatigue" }, start: at, end: at + 5, text: "x", ...extra });
  // Boston's plan: six designed tank-fatigue cards (one per run of mechanism talk), the last two only 12 s apart.
  const designed = [card("D0", 20), card("D1", 75), card("D2", 110), card("D3", 160), card("D4", 230), card("D5", 242)];
  const fills = [card("F0", 300, { designFill: true }), card("F1", 400, { mechFill: true }), card("F2", 500, { varied: "graphic" })];
  const video = [...designed, ...fills];
  const r = capMechanisms(video);
  assert.deepEqual(r.demoted.map((d) => d.id), ["D5", "F0", "F1", "F2"], "D5 plays 12 s after D4 (back to back); every fill finds the drawing already shown twice");
  assert.deepEqual(r.kept, { designed: 5, fill: 0 });
  assert.equal(r.uses["tank-fatigue"], 5);
  for (const v of video.filter((x) => ["D0", "D1", "D2", "D3", "D4"].includes(x.id))) assert.equal(v.graphic?.template, "mechanism", `${v.id} keeps its drawing`);
  const f = video.find((x) => x.id === "F1");
  assert.ok(!f.graphic && !f.mechFill && f.shotType === "live-video" && f.url === null, "a dropped fill is an empty slot again");
  // A film whose plan has one drawing: a fill may add a second, 60 s away from it, and no third.
  const thin = [card("D0", 30), card("F0", 60, { mechFill: true }), card("F1", 120, { designFill: true }), card("F2", 300, { varied: "graphic" })];
  const t = capMechanisms(thin);
  assert.deepEqual(t.demoted.map((d) => d.id), ["F0", "F2"], "F0 is 30 s from the designed card; F1 is the second use; F2 is over the cap");
  assert.deepEqual(t.kept, { designed: 1, fill: 1 });
  assert.ok(isFillMechanism({ designFill: true }) && isFillMechanism({ mechFill: true }) && isFillMechanism({ varied: "graphic" }) && !isFillMechanism({ graphic: {} }));
});

test("drawingSubject: with no topic typed, the narration says what the film is about; a tower film gets its tower drawings", () => {
  const tower = "The tower rises. Engineers knew the tower would sway. No tower this tall had stood in the desert.";
  assert.equal(drawingSubject(null, tower), "tower");
  assert.equal(drawingSubject(null, "One tower. A bridge."), "", "one mention is not a subject");
  assert.match(drawingSubject(null, `${tower} It collapsed. The collapse was a disaster. Collapse again.`), /collapse/);
  assert.match(drawingSubject({ entities: ["Jeddah Tower"] }, ""), /Jeddah Tower/);
  const card = { id: "c", type: "card", text: "x", start: 0, end: 4, filmTopic: drawingSubject(null, tower) };
  const r = designFill([card], { captions: [{ start: 0, end: 4, text: "The higher it rises, the harder the wind pushes it sideways." }] });
  assert.equal(r.designed.length, 1);
  assert.equal(/** @type {any} */ (card).graphic.preset, "tower-wind-sway");
});

test("drawingSubject: a dam film with no topic typed is a dam film, so its dam drawings are allowed", () => {
  assert.equal(drawingSubject(null, "The dam. A dam. This dam. That dam. Our dam. It collapsed, collapsed, collapsed."), "dam collapse");
  assert.equal(drawingSubject(null, "A bridge near the dam."), "");
});

test("a cutaway replaces a repeated photograph under a timed line, never the event's own film or the owner's picture", async () => {
  const { planAnimations } = await import("./graphics/animation-plan.mjs");
  const said = "Its core, a band of fine soil packed tight, stops the water.";
  const plan = (/** @type {any} */ extra) => {
    const t = { captions: [{ start: 0, end: 5, text: said }], video: [{ id: "a", type: "clip", start: 0, end: 5, timed: true, still: true, held: true, title: "Idaho", chip: "COLOURISED", url: "https://x/1.jpg", filmTopic: "dam", said, ...extra }] };
    planAnimations(t);
    return /** @type {any} */ (t.video[0]);
  };
  const v = plan({});
  assert.equal(v.graphic?.preset, "earth-dam-core");
  assert.ok(!v.title && !v.chip && !v.url, "nothing of the old picture is left on the drawing");
  assert.equal(plan({ owner: true }).graphic, undefined);
  assert.equal(plan({ still: false, held: false, url: "https://archive.org/download/x/x.mp4" }).graphic, undefined);
});

test("a concrete dam gets no earth-dam cutaway; an earth dam and an unknown one keep it, and the script's own drawing stays", async () => {
  const { damMaterial, dropUntrueDrawings } = await import("./design-fill.mjs");
  const line = "The reservoir began to fill behind the dam that spring.";
  assert.equal(designFor(line, "dam", { structure: "concrete-gravity" })?.template === "mechanism", false);
  for (const structure of ["earth-dam", ""]) assert.equal(designFor(line, "dam", { structure })?.preset, "reservoir-filling");
  assert.equal(damMaterial("The concrete dam stood. A concrete gravity dam holds by weight."), "concrete");
  assert.equal(damMaterial("The earth dam rose. An earthen dam leaks."), "earth-dam");
  assert.equal(damMaterial("The dam broke."), "");
  const card = (id, more) => ({ id, type: "card", shotType: "diagram", start: 0, end: 5, ...more });
  const video = [card("a", { graphic: { template: "mechanism", preset: "key-trench" } }), card("b", { graphic: { template: "mechanism", preset: "abutment-slide" } }), card("c", { visualPlan: true, graphic: { template: "mechanism", preset: "key-trench" } }), card("d", { filmTopic: "dam", text: line })];
  assert.deepEqual(dropUntrueDrawings(video, { structure: "concrete" }), ["a", "d"]);
  assert.equal(video[0].graphic, undefined);
  assert.equal(video[1].graphic.preset, "abutment-slide");
});

test("a report page shows the sentence that cites the report, not the scrap before an initial or a full stop", () => {
  assert.equal(designFor("closely, J. David Rogers, concluded that")?.data.text, "closely, J. David Rogers, concluded that");
  assert.equal(designFor("bomb. A commission appointed by the governor signed its report")?.data.text, "A commission appointed by the governor signed its report");
  assert.equal(designFor("The geologist J. David Rogers concluded that the slide came first.")?.data.text, "The geologist J. David Rogers concluded that the slide came first");
});

test("a report page over half a sentence shows the whole of it (film 741 read 'Lawyers concluded the federal')", () => {
  const words = "Who paid? Lawyers concluded the federal government was not legally required to pay. President Ford decided it had a moral duty.".split(" ").map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.35 }));
  const captions = [{ start: 0, end: 2.35, text: "Who paid? Lawyers concluded the federal", words: words.slice(0, 6) }, { start: 2.4, end: 9, text: "government was", words: words.slice(6) }];
  const v = { id: "x", type: "card", shotType: "kinetic-type", start: 0.8, end: 2.3, text: "" };
  designFill([v], { captions });
  assert.equal(/** @type {any} */ (v).graphic.data.text, "Lawyers concluded the federal government was not legally required to pay");
  const long = designFor(`The commission concluded that ${"the water had been rising in the wells for weeks and ".repeat(5)}nobody looked.`)?.data.text;
  assert.ok(long.length <= 140 && /\w\u2026$/.test(long), long);
});

test("drawingSubject: the topic's seed names the kind; a tower on a bridge does not hide the bridge; a wrong family stays refused", () => {
  const dwh = "Deepwater Horizon was drilling. The crew of Deepwater Horizon pumped cement into the well.";
  assert.equal(drawingSubject(null, dwh), "oil well");
  assert.equal(mechanismPresetFor("The cement was meant to seal the gap.", { topic: drawingSubject(null, dwh) }), "cement");
  assert.equal(mechanismPresetFor("The water found seepage through the core of the dam.", { topic: drawingSubject(null, dwh) }), null);
  const span = "The bridge and its towers. The bridge deck. The bridge cables on the towers. The bridge again, and the bridge fell near the tower.";
  assert.equal(drawingSubject(null, span), "bridge");
  const shuttle = "Challenger lifted off. Challenger broke apart, and the tank and the tanks and the tank and tanks and tank failed.";
  assert.equal(drawingSubject(null, shuttle), "Space Shuttle Challenger", "a seed with no family keeps other families out");
  assert.equal(mechanismPresetFor("Pressure made the tank wall bulge.", { topic: drawingSubject(null, shuttle) }), null);
  // A script of no known topic: its own words decide.
  assert.equal(drawingSubject(null, "The oil rig. The drilling rig. A blowout. The drill pipe. The wellhead gave way."), "oil well");
  assert.equal(mechanismPresetFor("The weight of that column of mud pushes back against the rock.", { topic: "oil well" }), null);
});

test("bridge and tunnel sections follow the structure, action and explicit exclusions", async () => {
  const { planAnimations } = await import("./graphics/animation-plan.mjs");
  for (const [structure, topic, line, preset, verb] of [
    ["rail-bridge", "Rail bridge", "The current scoured around the bridge pier.", "pier-scour", "scoured"],
    ["metro-tunnel", "Metro tunnel", "A conveyor carried spoil back from the TBM cutterhead.", "shield-tbm", "carried"],
  ]) {
    assert.equal(designFor(line, topic, { structure })?.preset, preset);
    for (const other of ["concrete", "earth-dam", "tower", structure === "rail-bridge" ? "tunnel" : "bridge"])
      assert.equal(designFor(line, topic, { structure: other })?.preset, undefined);
    assert.equal(designFor(line, topic, { structure, never: [preset] })?.preset, undefined);
    const words = line.split(" ").map((text,i) => ({ text, start: 42+i*.3 }));
    const plan = (extra = {}) => {
      const video = [{ id:"a", type:"clip", still:true, held:true, timed:true, start:40, end:46, url:"u", filmTopic:topic, ...extra }];
      planAnimations({ video, captions:[{ start:40, end:46, text:line, words }], structure });
      return /** @type {any} */ (video[0]).graphic;
    };
    assert.equal(plan()?.preset, preset);
    assert.equal(plan()?.data.actionAt, Number(words.find(w=>w.text===verb)?.start)-40);
    assert.equal(plan({ owner:true }), undefined);
  }
});

test("shield conveyor carries evenly spaced spoil toward the finished lining as the face advances", async () => {
  const { sectionFrame } = await import("./graphics/sections.mjs");
  const grains = (t) => [...sectionFrame("shield", t, t).split('stroke-width="2"/>').pop().matchAll(/cx="([^"]+)"/g)].map(m=>Number(m[1])).sort((a,b)=>a-b);
  for (const t of [0, 1.5, 2, 3.9]) {
    const xs = grains(t);
    assert.ok(xs.length > 23);
    assert.ok(xs.slice(1).every((x,i)=>Math.abs(x-xs[i]-3)<1e-6));
    assert.ok(grains(t+.05).some(x=>Math.abs(xs[10]-x-.65)<1e-6));
  }
});

test("seepage alone does not establish a widening erosion channel, even without material metadata", () => {
  const topic = "reservoir dam";
  for (const line of [
    "Clear water seeping through concrete is a dam doing what dams do.",
    "The seepage had hardly changed.",
    "Water was finding a path through the dam.",
    "The seepage carried no soil away.",
    "Engineers ruled out internal erosion.",
    "Internal erosion was possible.",
    "Filters prevent internal erosion.",
    "The steel piping carried water out.",
    "The crew installed steel piping through the dam.",
    "The seepage was clear. A truck carried soil away.",
  ]) {
    assert.notEqual(mechanismPresetFor(line, { topic }), "piping-tunnel", line);
    assert.notEqual(designFor(line, topic)?.preset, "piping-tunnel", line);
  }
  for (const line of ["Internal erosion.", "Piping through the core.", "Seepage carried soil away.", "Water seeping through the dam washed out fine sand."]) {
    assert.equal(designFor(line, topic)?.preset, "piping-tunnel", line);
    assert.notEqual(designFor(line, topic, { structure:"concrete" })?.preset, "piping-tunnel");
    assert.notEqual(designFor(line, "rail bridge")?.preset, "piping-tunnel");
  }
});

test("short timed internal erosion uses two readable stages and keeps the whole channel motion", async () => {
  const { planAnimations } = await import("./graphics/animation-plan.mjs");
  const { graphicFor } = await import("./graphics/from-shot.mjs");
  const { sectionFrame } = await import("./graphics/sections.mjs");
  const { presetSpec } = await import("./graphics/motion-kit.mjs");
  const plan = (over = {}, structure = "earth-dam", cue = .13, never = [], line = "Piping. Internal erosion.") => {
    const shot = { id:"x", start:100, end:100+79/30, frames:79, type:"clip", shotType:"live-video",
      filmTopic:"dam", url:"stock", sourcePageUrl:"https://pixabay.com/videos/", ...over };
    const words = line.split(" ").map((text,i)=>({ text, start:100+[cue,1.25,1.59][i] }));
    const t = { video:[shot], visualPlan:{structure,never}, captions:[{start:100,end:102.63,text:line,words}] };
    planAnimations(t,1);
    return /** @type {any} */ (t.video[0]);
  };
  const v=plan();
  assert.equal(v.graphic?.signature,"piping-tunnel");
  assert.deepEqual([v.start,v.end,v.frames],[100,100+79/30,79]);
  const data=graphicFor(v).data;
  assert.deepEqual(data.steps,["Water seeps in","Soil washes out"]);
  assert.ok(data.parts.every(p=>(p.step??0)<2));
  for(const u of [0,1,1.9,2,1]) assert.equal(sectionFrame(data.section,u,1),sectionFrame("pipe",2*u,1));
  assert.equal(presetSpec("piping-tunnel").steps.length,4);
  assert.equal(graphicFor(plan({end:105,frames:150})).data.steps.length,4);
  for(const s of [plan({owner:true}), plan({frame:"print"}), plan({end:102.4,frames:72}), plan({},"concrete"), plan({},""), plan({},"earth-dam",.75),
    plan({},"earth-dam",.13,["piping-tunnel"]), plan({},"earth-dam",.13,[],"No internal erosion."), plan({sourcePageUrl:"https://archive.org/details/film"})])
    assert.equal(s.type,"clip");
});

test("same-scene lead and erosion answer share one canvas without moving the next cut", async () => {
  const {planAnimations}=await import("./graphics/animation-plan.mjs");
  const {sectionFrame}=await import("./graphics/sections.mjs");
  const {graphicFor}=await import("./graphics/from-shot.mjs");
  const play=(lead={},answer={},intro="Both pointed to the same thing.")=>{
    const a=100,b=a+79/30,c=a+158/30;
    const clip={type:"clip",url:"stock",scene:"x",filmTopic:"dam"};
    const card={type:"card",shotType:"kinetic-type",scene:"x"};
    const video=[
      {...clip,id:"a",start:95,end:a,frames:150},
      {...card,id:"b",start:a,end:b,frames:79,transition:"blur",...lead},
      {...clip,id:"c",start:b,end:c,frames:79,...answer},
      {...card,id:"d",start:c,end:c+3,frames:90,text:"Think of a sandcastle."},
      {...clip,id:"e",start:c+3,end:c+8,frames:150}
    ];
    const captions=[{start:a,end:b,text:intro,words:intro.split(" ").map((text,i)=>({text,start:a+.2+i*.24}))},
      {start:b,end:c,text:"Piping. Internal erosion.",words:["Piping.","Internal","erosion."].map((text,i)=>({text,start:b+[.13,1.25,1.59][i]}))}];
    planAnimations({video,captions,structure:"earth-dam"},1);
    return video;
  };
  const video=play();
  assert.deepEqual(video.map(v=>v.id),["a","c","d","e"]);
  const v=video[1], data=graphicFor(v).data;
  assert.deepEqual([v.start,v.frames,v.end,v.transition],[100,158,video[2].start,"blur"]);
  assert.equal(data.section,"pipe-reveal");
  assert.equal(sectionFrame(data.section,1.99,2),sectionFrame("pipe",0,2));
  assert.equal(sectionFrame(data.section,4,5),sectionFrame("pipe",4,5));
  for(const v of [play({locked:true}),play({owner:true}),play({scene:"other"}),play({frame:"print"}),
    play({},{transition:"blur"}),play({},{owner:true}),play({},{},"The reservoir was full.")])
    assert.deepEqual(v.map(s=>s.id),["a","b","c","d","e"]);
});

test("a rhetorical twist never tears down a bridge and windows do not animate wind",()=>{
  const route=(line,topic)=>mechanismPresetFor(line,{topic});
  const phrase="Now here is the twist. This tower was";
  for(const topic of ["tower","bridge","",undefined]) assert.equal(route(phrase,topic),null);
  for(const line of ["The windows looked out over the sea.","A winding road led to the tower.","The tower had a twist in its plan.","They moved the crane sideways.","The tower never swayed."])
    assert.equal(route(line,"tower"),null,line);
  assert.equal(route("The tower began to sway in the wind.","tower"),"tower-wind-sway");
  assert.equal(route("Now here is the twist. The deck twisted in the wind and tore apart.","Tacoma Narrows bridge"),"torsional-flutter");
  assert.equal(route("The deck did not twist in the wind.","bridge"),null);
  assert.equal(route("The deck twisted in the wind but remained intact.","bridge"),null);
  assert.equal(route("Engineers prevented torsional flutter.","bridge"),null);
  assert.equal(route("How do you build without letting the wind take control?","tower"),"tower-wind-sway");
  assert.equal(route("The gate twisted in the wind.","bridge"),null);
  assert.equal(route("The torsional flutter of the bridge deck.","bridge"),"torsional-flutter");
});

test("a location, structural member or unspecified erosion cannot establish a failure", () => {
  for (const line of ["The design avoids relying on many conventional columns.", "Fireboats poured water on the rig. Columns",
    "The drill pipe had buckled and moved off center.", "The strut did not buckle.", "A column of smoke rose above the ship.",
    "The columns were inspected. A pipe buckled.", "Engineers worked to prevent column buckling."])
    assert.notEqual(mechanismPresetFor(line), "buckling", line);
  for (const line of ["The column buckled under load.", "The buckling columns compressed.", "The strut began to buckle."])
    assert.equal(mechanismPresetFor(line), "buckling", line);
  assert.equal(mechanismPresetFor("The drill pipe had buckled. The pressure changed.", { topic: "Deepwater" }), null);
  const route = (line) => mechanismPresetFor(line, { topic: "Dam failure" });
  for (const line of ["The family went to bed in the cottage under the dam.", "Where the foundation is bad,",
    "The erosion speeds up.", "The spillway opened.", "Erosion was found. The spillway was clear.",
    "No uplift under the dam.", "They prevented spillway erosion.", "They sealed the cracks in the foundation."])
    assert.equal(route(line), null, line);
  assert.equal(route("Water pressure built up under the dam foundation."), "uplift");
  assert.equal(route("Water under the dam pushes up."), "uplift");
  assert.equal(route("The spillway eroded back toward the lip."), "spillway-headcut");
  assert.equal(route("A headcut moved upstream along the spillway."), "spillway-headcut");
});
