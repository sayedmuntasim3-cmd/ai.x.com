import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { MOMENT_OPEN } from "../engine/src/cold-open.mjs";
import { inDigits } from "../engine/src/spoken-digits.mjs";
import { applyVisualPlan, authoredActionAt, keepSceneCuts, planSeconds, spokenAt, stayToSentenceEnd } from "./visual-plan.mjs";
import { joinWeakShots } from "../engine/src/weak-joins.mjs";

const dir = new URL("../docs/voices/v5/", import.meta.url);
// The script writes its numbers out for the voice: "ninety-six million", "nine forty-one", "half past nine" are 96, 9:41 and 9:30 on a drawing.
const HOUR = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";
const heard = (/** @type {string} */ s) => inDigits(s.replace(/[\s-](million|billion)\b/gi, " | $1").replace(new RegExp(`\\b(${HOUR}) (?=(?:ten|fifteen|twenty|thirty|forty|fifty)\\b)`, "gi"), "$1 | ").replace(/half past/gi, "30 |").replace(/o'clock/gi, "| 00"));
const say = (text, from = 0) => text.split(/\s+/).map((t, i) => ({ text: t, start: from + i * 0.4 }));

for (const file of readdirSync(dir).filter((f) => f.endsWith(".visuals.json"))) test(`${file}: every planned line is in the script, past the opening, names a listed source, and every number it draws is said or checked`, () => {
  const read = (/** @type {string} */ end) => readFileSync(new URL(file.replace(".visuals.json", end), dir), "utf8");
  const plan = JSON.parse(read(".visuals.json"));
  const script = read(".txt"), facts = read(".facts.md");
  const words = say(script);
  const ids = new Set([...facts.matchAll(/^- ([A-Z]\d*) /gm)].map((m) => m[1]));
  // the table's checked rows: a removed row is not a fact
  const known = (`${script} ${inDigits(script)} ${heard(script)} ` + facts.split("\n").filter((l) => /^\|.*\| *(ok|confirmed|fixed|corrected)/i.test(l)).join(" ")).replace(/(\d),(?=\d{3})/g, "$1");
  for (const m of plan.moments) {
    const at = spokenAt(words, m.quote);
    // the fastest narrator says 2.5 words a second here: no drawing in the cold open's window
    // Old River's plan was written before that rule and is left as it was.
    assert.ok(at !== null && (file.startsWith("22-") || at >= MOMENT_OPEN.untilSeconds), m.quote);
    assert.ok(ids.has(m.source), `${m.quote}: ${m.source}`);
    // American spelling in everything the viewer reads.
    assert.doesNotMatch(JSON.stringify(m.graphic), /\b(centres?|centred|modelled|modelling|metres?|litres?|fibres?|colours?|harbours?|neighbours?|labour|armour|behaviour|defences?|travell(ed|ing)|levelled|signalled|mould|analyse[ds]?|organis\w+|centralis\w+|catalogue|storey)\b/i, m.quote);
    const d = m.graphic.data;
    // A row of steps is counted 1, 2, 3: an order, not a fact. Every other number is.
    const steps = m.graphic.template === "timeline" && d.items.every((/** @type {any} */ i, /** @type {number} */ k) => String(i.year) === String(k + 1));
    const kit = [d.value, d.feet, d.text, d.from, d.quote, d.by, ...[d.to ?? []].flat(), ...(d.layers ?? []).map((/** @type {any} */ l) => l.text), ...(d.marks ?? []).map((/** @type {any} */ x) => x.text)];
    const drawn = [...kit, d.title, d.label, d.context, ...(d.items ?? []).map((i) => i.label), ...(d.steps ?? []), ...(d.parts ?? []).map((p) => p.label?.text), ...(d.items ?? []).flatMap((i) => [i.text, steps ? "" : i.year, i.label])].filter(Boolean).join(" ").replace(/(\d),(?=\d{3})/g, "$1");
    // the frame holds four words of a title, a step or a label: more is cut off mid-sentence
    for (const s of [d.title, d.label, d.context, ...(d.items ?? []).map((i) => i.label), ...(d.steps ?? []), ...(d.parts ?? []).map((p) => p.label?.text)].filter(Boolean)) assert.ok(s.split(/\s+/).length <= 4, s);
    for (const n of drawn.match(/\d+/g) ?? []) assert.ok(new RegExp(`\\b${n}\\b`).test(known), `${m.quote}: ${n}`) ;
  }
});

test("the drawing starts on its word, the picture keeps the rest, and no frame is lost", () => {
  const video = [0, 1, 2, 3].map((i) => ({ id: `s${i}`, type: "clip", url: `u${i}`, start: i * 5, end: i * 5 + 5, frames: 150 }));
  const words = say("one two three", 0).concat(say("the sand rolls along the bottom", 7));
  const moment = { quote: "the sand rolls along the bottom", graphic: { template: "mechanism", data: { title: "Sand" } } };
  const r = applyVisualPlan(video, { moments: [moment] }, { captions: [{ words }] });
  assert.equal(r.placed[0].at, 7);
  assert.deepEqual(r.video.map((v) => [v.type, v.start, v.end]), [["clip", 0, 5], ["clip", 5, 7], ["card", 7, 13], ["clip", 13, 15], ["clip", 15, 20]]);
  assert.equal(r.video.reduce((n, v) => n + v.frames, 0), 600);
  assert.equal(r.video[3].sourceIn, 3);
  assert.equal(applyVisualPlan(video, { moments: [{ ...moment, quote: "words that were never said here" }] }, { captions: [{ words }] }).left[0].why, "not said");
});

test("the film workflow hands over every file that stands beside a script", () => {
  const yml = readFileSync(new URL("../.github/workflows/voice-film.yml", import.meta.url), "utf8");
  const beside = new Set(readdirSync(dir).map((f) => /^\d+-.+-v5(\.\w+\.\w+)$/.exec(f)?.[1]).filter(Boolean));
  assert.ok(beside.has(".visuals.json") && beside.has(".facts.md"));
  for (const end of beside) assert.ok(yml.includes(`cp "$src${end}" script${end}`), `the film never gets the script's ${end}`);
});

test("no planned drawing opens a film", () => {
  const video = Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, type: "clip", url: `u${i}`, start: i * 5, end: i * 5 + 5, frames: 150 }));
  const words = say("a concrete wall fell into the river", 1).concat(say("the sand rolls along the bottom", 32));
  const draw = (quote) => ({ quote, graphic: { template: "mechanism", data: { title: "T" } } });
  const r = applyVisualPlan(video, { moments: [draw("a concrete wall fell into the river"), draw("the sand rolls along the bottom")] }, { captions: [{ words }] });
  assert.deepEqual(r.placed.map((p) => p.at), [32]);
  assert.equal(r.left[0].why, "the film's opening");
});

test("a rest of less than half a frame after a drawing is no shot (Old River SC0002-3: 0 frames)", () => {
  const video = [{ id: "A-1", scene: "A", type: "clip", start: 0, end: 100, frames: 3000, sourceIn: 0 }, { id: "B-1", scene: "B", type: "clip", start: 100, end: 107.01, frames: 210, sourceIn: 0 }, { id: "C-1", scene: "C", type: "clip", start: 107.01, end: 120, frames: 390, sourceIn: 0 }];
  const words = say("the gate gave way at noon", 100);
  const r = applyVisualPlan(video, { moments: [{ quote: "the gate gave way", seconds: 7, graphic: { template: "counter", data: { value: 5, label: "gates" } } }] }, { captions: [{ words }], fps: 30 });
  assert.equal(r.placed.length, 1, JSON.stringify(r.left));
  assert.ok(r.video.every((/** @type {any} */ v) => v.frames > 0), JSON.stringify(r.video.map((/** @type {any} */ v) => [v.id, v.frames])));
});

test("a planned drawing may stand beside one designed card, never beside its own kind or two cards", () => {
  const video = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, type: "clip", url: `u${i}`, start: i * 5, end: i * 5 + 5, frames: 150 }));
  const words = say("the sand rolls along the bottom", 40);
  const plan = { moments: [{ quote: "the sand rolls along the bottom", graphic: { template: "mechanism", data: { title: "Sand" } } }] };
  const stat = { type: "card", url: null, shotType: "stat", counter: true, text: "400" };
  const beside = (cards) => applyVisualPlan(video.map((x, i) => ({ ...x, ...cards[i] })), plan, { captions: [{ words }] });
  assert.equal(beside({ 7: { type: "card", url: null, shotType: "kinetic-type", text: "Only words here" } }).placed.length, 1);
  assert.equal(beside({ 7: stat }).placed.length, 1);
  assert.equal(beside({ 7: stat, 6: stat }).left[0].why, "next to a card");
  assert.equal(beside({ 7: { type: "card", url: null, shotType: "diagram", graphic: { template: "mechanism" } } }).left[0].why, "next to a card");
});

test("a moving drawing stays to the end of its sentence, never past 8 s; a settled chart and a designed neighbor are left alone", () => {
  const words = say("the sand rolls along the bottom and the wall slowly gives way under it.", 40);
  const captions = [{ words: words.map((w) => ({ ...w, end: w.start + 0.4 })) }];
  // In the first 30 s nothing is held.
  const early = [{ id: "c", type: "card", start: 10, end: 13, frames: 90, graphic: { template: "mechanism" } }, { id: "b", type: "clip", url: "v", start: 13, end: 20, frames: 210 }];
  assert.equal(stayToSentenceEnd(early, { captions: [{ words: [{ text: "Gone.", start: 9, end: 19 }] }] }).held.length, 0);
  // Never three cards together: the photo between two cards keeps at least PLAN.keep.
  const tight = [{ id: "p", type: "card", start: 37, end: 40, frames: 90, graphic: { template: "quote" } }, { id: "c", type: "card", start: 40, end: 43, frames: 90, graphic: { template: "mechanism" } },
    { id: "b", type: "clip", url: "v", start: 43, end: 45, frames: 60 }, { id: "q", type: "card", start: 45, end: 48, frames: 90, graphic: { template: "datachart" } }];
  const t = stayToSentenceEnd(tight, { captions: [{ words: [{ text: "Gone.", start: 40, end: 52 }] }] });
  assert.ok(t.video.some((v) => v.id === "b" && v.end - v.start >= 1.19), JSON.stringify(t.video.map((v) => [v.id, v.start, v.end])));
  // A sliver between two cards does not break their run.
  const sliver = [tight[0], { id: "s", type: "clip", url: "s", start: 40, end: 40.1, frames: 3 }, { ...tight[1], start: 40.1 }, tight[2], tight[3]];
  assert.ok(stayToSentenceEnd(sliver, { captions: [{ words: [{ text: "Gone.", start: 40, end: 52 }] }] }).video.some((v) => v.id === "b"));
  // The same when the sentence ends just short of the photo's end, which would take the whole photo.
  const u = stayToSentenceEnd(tight, { captions: [{ words: [{ text: "Gone.", start: 40, end: 44.5 }] }] });
  assert.ok(u.video.some((v) => v.id === "b"), JSON.stringify(u.video.map((v) => [v.id, v.start, v.end])));
  const shots = (template) => [{ id: "a", type: "clip", url: "u", start: 35, end: 40, frames: 150 }, { id: "c", type: "card", start: 40, end: 43, frames: 90, graphic: { template } },
    { id: "b", type: "clip", url: "v", start: 43, end: 46, frames: 90 }, { id: "d", type: "clip", url: "w", start: 46, end: 52, frames: 180, sourceIn: 0 }];
  const r = stayToSentenceEnd(shots("mechanism"), { captions });
  const c = r.video.find((v) => v.id === "c");
  assert.ok(c.end > 45.5 && c.end - c.start <= 8, JSON.stringify(c));
  assert.ok(r.video.every((v, i) => !i || Math.abs(v.start - r.video[i - 1].end) < 1e-6), "no gap");
  assert.ok(r.video.every((v) => v.end - v.start >= 1.19), "no sliver");
  assert.equal(stayToSentenceEnd(shots("datachart"), { captions }).held.length, 0);
  const clocked=shots("mechanism").map(v=>v.id==="c"?{...v,graphic:{...v.graphic,data:{actionEvidence:{timing:"heard",slotSeconds:3}}}}:v);
  assert.deepEqual(stayToSentenceEnd(clocked,{captions}).video,clocked);
  assert.equal(stayToSentenceEnd(clocked,{captions}).held.length,0);
  assert.equal(stayToSentenceEnd(shots("mechanism").map((v) => (v.id === "b" ? { ...v, graphic: { template: "geomap" }, type: "card" } : v)), { captions }).held.length, 0);
});

test("a number card or a place map the film drew by itself gives way to the script's drawing, never to one the film found itself", () => {
  const video = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, type: "clip", url: `u${i}`, start: i * 5, end: i * 5 + 5, frames: 150 }));
  const words = say("the sand rolls along the bottom", 40);
  const drawing = { quote: "the sand rolls along the bottom", graphic: { template: "mechanism", data: { title: "Sand" } } };
  const over = (/** @type {any} */ card, /** @type {any} */ more = {}) => { const v = video.map((x) => ({ ...x })); v[8] = { ...v[8], type: "card", url: null, ...card }; return applyVisualPlan(v, { moments: [{ ...drawing, ...more }] }, { captions: [{ words }] }); };
  for (const card of [{ shotType: "diagram", map: { lat: 1, lon: 2 } }, { shotType: "kinetic-type", counter: true, text: "400" }]) {
    const r = over(card);
    assert.equal(r.placed.length, 1, JSON.stringify(r.left));
    assert.equal(r.video.filter((v) => v.type === "card").length, 1);
    assert.equal(r.video.reduce((n, v) => n + v.frames, 0), 1800);
    assert.equal(over(card, { at: 40 }).left.length, card.map ? 1 : 0);
  }
  assert.equal(over({ shotType: "diagram", map: { lat: 1, lon: 2 }, locked: true }).left[0].why, "another designed shot there");
});

test("a drawing with three steps stays to the end of its explanation, never past the hold limit; others keep the plan's seconds", () => {
  const words = say("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen. nineteen twenty twenty-one.");
  const three = { seconds: 6, graphic: { template: "mechanism", data: { steps: ["a", "b", "c"] } } };
  assert.ok(Math.abs(planSeconds(three, 0, words) - 8) < 0.01);
  assert.ok(planSeconds(three, 0, words) <= 8);
  assert.equal(planSeconds({ seconds: 6, graphic: { template: "geomap", data: {} } }, 0, words), 6);
  assert.equal(planSeconds(three, 0, say("no stop anywhere in these words")), 6);
});

test("a drawing said just before the opening title leaves the title whole", () => {
  const words = ["It", "killed", "eleven", "men.", "And", "it", "burned."].map((text, i) => ({ text, start: 24 + i * 0.5, end: 24.4 + i * 0.5 }));
  const at = (/** @type {number} */ d) => {
    const video = [{ id: "A-1", type: "clip", still: true, url: "a", start: 0, end: 18 + d }, { id: "A-2", type: "clip", still: true, url: "b", start: 18 + d, end: 26 + d }, { id: "B-1", type: "card", shotType: "title", text: "The Film", start: 26 + d, end: 29 + d }, { id: "C-1", type: "clip", still: true, url: "c", start: 29 + d, end: 40 + d }].map((v) => ({ ...v, frames: Math.round((v.end - v.start) * 30) }));
    const captions = [{ words: words.map((w) => ({ ...w, start: w.start + d, end: w.end + d })) }];
    return applyVisualPlan(video, { moments: [{ quote: "killed eleven men", graphic: { template: "people", data: { value: 11, text: "men" } } }] }, { captions, fps: 30 });
  };
  const opening = at(0);
  assert.ok(opening.video.some((v) => v.shotType === "title" && v.start === 26), JSON.stringify(opening.left));
});

test("a drawing never covers the film's title card (Deepwater 51599706635 lost its title to \"eleven people\")", () => {
  const video = [{ id: "A", type: "clip", url: "u", start: 0, end: 24.4 }, { id: "B", type: "card", shotType: "title", text: "Deepwater Horizon", start: 24.4, end: 28 }, { id: "C", type: "clip", url: "u", start: 28, end: 40 }];
  const { video: out, placed } = applyVisualPlan(video, { moments: [{ at: 24.4, quote: "eleven people", seconds: 5, graphic: { template: "people", data: { value: 11 } } }] }, { captions: [] });
  assert.equal(placed.length, 0);
  assert.equal(out.some((v) => v.shotType === "title"), true);
});

test("the editor's transition into a scene stays when a drawing takes the scene's first shot or runs over its start", () => {
  const words = "one two three four five six seven eight nine ten".split(" ").map((text, i) => ({ text, start: 60 + i, end: 60.8 + i }));
  const video = Array.from({ length: 20 }, (_, i) => ({ id: `S${i}-1`, scene: `S${i}`, type: "clip", url: "u", start: i * 6, end: i * 6 + 6, frames: 180, motion: "none", ...([10, 11].includes(i) ? { transition: i === 10 ? "whip" : "zoom" } : {}) }));
  const into = (/** @type {any[]} */ v, /** @type {string} */ scene) => v.find((x) => x.scene === scene)?.transition;
  const plan = (/** @type {string} */ quote, /** @type {any[]} */ v = video) => applyVisualPlan(v, { moments: [{ quote, seconds: 7, graphic: { template: "links", data: { from: "A", to: ["B"] } } }] }, { captions: [{ words }] });
  const start = plan("one two three four");
  assert.equal(start.placed.length, 1);
  assert.equal(start.video.find((v) => v.visualPlan).transition, "whip");
  assert.equal(into(start.video, "S11"), "zoom");
  const flashes = video.map((v, i) => (i === 11 || i === 12 ? { ...v, transition: "flash" } : v));
  const r = plan("one two three four", flashes).video.filter((v) => v.transition === "flash");
  assert.ok(r.every((v, i) => i === 0 || v.start - r[i - 1].start >= 10 || v.start === 72), "no flash is moved next to another");
});

test("a weak first picture given to the shot before leaves its transition to the scene's next shot", () => {
  const was = [
    { id: "A-1", scene: "A", type: "clip", url: "a", start: 40, end: 43, frames: 90, relevance: 0.5 },
    { id: "B-1", scene: "B", type: "clip", url: "b", start: 43, end: 45, frames: 60, relevance: 0.1, transition: "whip" },
    { id: "B-2", scene: "B", type: "clip", url: "c", start: 45, end: 49, frames: 120, relevance: 0.5 },
  ];
  const { video } = joinWeakShots(was);
  assert.deepEqual(video.map((v) => v.id), ["A-1", "B-2"]);
  keepSceneCuts(was, video);
  assert.equal(video[1].transition, "whip");
});

test("authored action uses only an exact heard phrase and its final placed time", () => {
  const quote = "lifted the gates";
  const clock = (start) => quote.split(" ").map((text,i)=>({text,timing:"heard",start:start+i*.2,end:start+(i+1)*.2}));
  assert.equal(authoredActionAt(clock(2.2),quote,0,4.5),2.2);
  assert.equal(authoredActionAt(clock(3),quote,1,5.5),2);
  for (const timing of ["placed","near","estimated",undefined]) {
    assert.equal(authoredActionAt(clock(2.2).map((w,i)=>i===1?{...w,timing}:w),quote,0,5),null);
  }
  assert.equal(authoredActionAt([...clock(1),...clock(2.5)],quote,0,5),null);
  assert.equal(authoredActionAt(clock(.3),quote,0,5),null);
  assert.equal(authoredActionAt(clock(4.4),quote,0,5),null);
  assert.equal(authoredActionAt(clock(2).map((w,i)=>i===1?{...w,estimated:true}:w),quote,0,5),null);
});
test("opt-in authored action passes heard time to existing motion kit, refuses uncertain words", () => {
  const video=Array.from({length:4},(_,i)=>({id:`p${i}`,scene:`s${i}`,type:"clip",url:`u${i}`,still:true,start:30+4*i,end:34+4*i,frames:96}));
  const words=[{text:"the",start:34.6,end:34.8,timing:"heard"},{text:"crane",start:34.8,end:35,timing:"heard"},{text:"lifted",start:36.2,end:36.4,timing:"heard"},{text:"the",start:36.4,end:36.6,timing:"heard"},{text:"gates",start:36.6,end:36.8,timing:"heard"}];
  const g={template:"mechanism",data:{title:"Gate lift",steps:["Hold","Lift"],parts:[]}};
  const moment={at:34.6,quote:"the crane lifted the gates",seconds:4.25,actionQuote:"lifted the gates",graphic:g};
  const r=applyVisualPlan(video,{moments:[moment]},{captions:[{words}],fps:24});
  const shot=r.video.find(v=>v.visualPlan);
  assert.equal(shot.start,34); // short lead sliver absorbed; cue relative to actual start
  assert.ok(Math.abs(shot.graphic.data.actionAt-2.2)<1e-9);
  assert.deepEqual(shot.graphic.data.actionEvidence,{timing:"heard",actionQuote:"lifted the gates",actionAt:shot.graphic.data.actionAt,slotSeconds:shot.end-shot.start});
  const raw={...moment,actionQuote:undefined,graphic:{...g,data:{...g.data,actionEvidence:shot.graphic.data.actionEvidence}}};
  const unsourced=applyVisualPlan(video,{moments:[raw]},{captions:[{words:[]}],fps:24});
  assert.equal(unsourced.video.find(v=>v.visualPlan).graphic.data.actionEvidence,undefined);
  const uncertain=applyVisualPlan(video,{moments:[moment]},{captions:[{words:words.map(w=>({...w,timing:"placed"}))}],fps:24});
  assert.equal(uncertain.placed.length,0);
  assert.equal(uncertain.left[0].why,"action not uniquely heard in placed slot");
  assert.deepEqual(uncertain.video,video);
});

test("Old River eddy and scour never draw the wing wall's failure before the spoken break", () => {
  const plan=JSON.parse(readFileSync(new URL("22-old-river-control-v5.visuals.json",dir),"utf8"));
  const eddy=plan.moments.find(m=>m.graphic?.data?.title==="Eddy behind the wall");
  const sand=plan.moments.find(m=>m.graphic?.data?.title==="Sand beneath the wall");
  const fall=plan.moments.find(m=>m.graphic?.data?.title==="Southeast wing wall");
  assert.ok(eddy&&sand&&fall);
  assert.equal(eddy.actionQuote,"eddy formed");
  assert.equal(sand.actionQuote,"lifting the sand");
  assert.equal(fall.actionQuote,"wall went");
  assert.ok(eddy.graphic.data.parts.every(p=>p.failAt===undefined&&p.to===undefined));
  assert.ok(sand.graphic.data.parts.every(p=>p.failAt===undefined));
  assert.equal(fall.graphic.data.parts.filter(p=>p.failAt===1).length,1);
  assert.ok(plan.moments.indexOf(eddy)<plan.moments.indexOf(sand)&&plan.moments.indexOf(sand)<plan.moments.indexOf(fall));
});

test("variety rule uses final placed start and does not block unrelated windows forever",()=>{
  const video=Array.from({length:110},(_,i)=>({id:`v${i}`,type:"clip",url:`u${i}`,still:true,start:i*5,end:i*5+5,frames:150}));
  const g={template:"mechanism",data:{title:"Mechanism",steps:["Hold","Move"],parts:[]}};
  // An already-crowded window from the initial timeline must not reject
  // a later unrelated authored drawing.
  for(const i of [8,10,12,14])video[i]={...video[i],type:"card",graphic:g};
  const later=applyVisualPlan(video,{moments:[{at:400,seconds:5,quote:"later",graphic:g}]});
  assert.equal(later.placed.length,1);
  const inside=applyVisualPlan(video,{moments:[{at:100,seconds:5,quote:"inside",graphic:g}]});
  assert.equal(inside.placed.length,0);assert.equal(inside.left[0].why,"same drawing kind too often");
  const clean=Array.from({length:100},(_,i)=>({id:`p${i}`,type:"clip",url:`u${i}`,start:i*5,end:i*5+5,frames:150}));
  // Same first window: nominal would lie beyond 300s, but absorbing its
  // short lead sliver moves the actual start to 339.8, inside [40,340).
  for(const i of [8,10,12])clean[i]={...clean[i],type:"card",graphic:g};
  const k=68;clean[k]={...clean[k],start:339.8,end:345};clean[k-1]={...clean[k-1],end:339.8};
  const shifted=applyVisualPlan(clean,{moments:[{at:340.3,seconds:5,quote:"shifted",graphic:g}]});
  assert.equal(shifted.placed.length,0);assert.equal(shifted.left[0].why,"same drawing kind too often");
});

test("Old River camera and cement reveals are authored to the actual spoken discovery and completion",()=>{
  const plan=JSON.parse(readFileSync(new URL("22-old-river-control-v5.visuals.json",dir),"utf8"));
  const camera=plan.moments.find(m=>m.graphic?.data?.title==="Under the floor");
  const cement=plan.moments.find(m=>m.graphic?.data?.title==="Filling the hollow");
  assert.equal(camera.actionQuote,"were fish");
  assert.equal(cement.actionQuote,"solid block");
  assert.ok(camera.graphic.data.parts.filter(p=>p.to?.step===0).length===2,"cable and camera body travel together in first phase");
  assert.ok(camera.graphic.data.parts.filter(p=>p.step===1).length===2,"only the fish appear in the discovery phase");
  assert.ok(cement.graphic.data.parts.some(p=>p.to?.step===1),"partial fill expands at the completion cue");
});


test("Deepwater analogy shows a moving cap, not a spray through a closed cap; kick has an entry",()=>{
  const plan=JSON.parse(readFileSync(new URL("26-deepwater-horizon-v5.visuals.json",dir),"utf8"));
  const soda=plan.moments.find(m=>m.graphic?.data?.title==="A bottle of soda");
  const kick=plan.moments.find(m=>m.graphic?.data?.title==="A kick");
  assert.equal(soda.actionQuote,"Loosen the cap");
  assert.equal(soda.graphic.data.parts.filter(p=>p.label?.text==="The cap"&&p.to?.step===1).length,1);
  assert.equal(soda.graphic.data.parts.some(p=>p.step===2),false);
  assert.doesNotMatch(JSON.stringify(soda.graphic.data),/sprays out/i);
  assert.equal(kick.actionQuote,"gas start to slip");
  assert.ok(kick.graphic.data.flows.some(f=>f.step===1));
  assert.ok(kick.graphic.data.parts.filter(p=>p.step>0).every(p=>p.tone==="cyan"));
});

test("Deepwater deck gas illustration does not assign an engine location or ignition mechanism",()=>{
  const plan=JSON.parse(readFileSync(new URL("26-deepwater-horizon-v5.visuals.json",dir),"utf8"));
  const m=plan.moments.find(m=>m.graphic?.data?.title==="Gas on deck");
  assert.equal(m.seconds,4.5);
  assert.doesNotMatch(JSON.stringify(m.graphic.data),/engine|ignition/i);
  assert.equal(m.graphic.data.steps.length,1);
  assert.ok(m.graphic.data.flows.length===2);
});

test("Deepwater foam cement displays the reported approximate design densities, not invented gauges",()=>{
  const plan=JSON.parse(readFileSync(new URL("26-deepwater-horizon-v5.visuals.json",dir),"utf8"));
  const m=plan.moments.find(m=>m.graphic?.data?.title==="Planned cement density");
  assert.equal(m.graphic.template,"datachart");
  assert.equal(m.seconds,4.5);
  // Preserve the source comparison before the redundant centralizer chart;
  // the earlier mechanism already explains that hardware.
  const extraChart=plan.moments.find(x=>x.graphic.template==="datachart"&&x.graphic.data.title==="Centralizers");
  assert.ok(plan.moments.indexOf(m)<plan.moments.indexOf(extraChart));
  const d=m.graphic.data;
  assert.equal(d.kind,"bars");
  assert.equal(d.unit,"lb/gal (approx.)");
  assert.deepEqual(d.items.map(x=>[x.label,x.value,x.text]),[["Base slurry",16.7,"16.7"],["Nitrogen foam",14.5,"14.5"]]);
  assert.match(d.source,/National Commission/);
  assert.doesNotMatch(JSON.stringify(d),/stability|likely poor|gauge/i);
});

test("cinema footage from an earlier planning pass does not consume the authored mechanism quota",()=>{
  const fps=30;
  const video=Array.from({length:70},(_,i)=>({id:`s${i}`,scene:`SC${i}`,type:"clip",url:"fixture.mp4",start:i*5,end:i*5+5,frames:150}));
  const phrases=[["show the gate move",40],["the sand is eroded",120],["the room has drawings",150],["the wall went away",200],["the fourth mechanical action",250]];
  const captions=[{words:phrases.flatMap(([q,t])=>say(q,t))}];
  const mechanism=(quote,title)=>({quote,seconds:5,graphic:{template:"mechanism",data:{title}}});
  const plan={moments:[mechanism(phrases[0][0],"Gate"),mechanism(phrases[1][0],"Sand"),mechanism(phrases[3][0],"Wall"),mechanism(phrases[4][0],"Fourth")]};
  const room={quote:phrases[2][0],at:150,seconds:5,graphic:{template:"mechanism",data:{title:"Room",cinema:{room:true,place:"rooms",shot:"drawings",url:"fixture-room.mp4",seconds:5}}}};
  const first=applyVisualPlan(video,{moments:[room]},{captions,fps});
  assert.equal(first.placed.length,1);
  const baseline=applyVisualPlan(video,plan,{captions,fps});
  const after=applyVisualPlan(first.video,plan,{captions,fps});
  assert.deepEqual(after.placed.map(x=>x.quote),baseline.placed.map(x=>x.quote));
  assert.deepEqual(after.placed.map(x=>x.quote),phrases.filter((_,i)=>[0,1,3].includes(i)).map(x=>x[0]));
  assert.equal(after.left[0].why,"same drawing kind too often");
  assert.equal(after.video.filter(v=>v.graphic?.data?.cinema).length,1);
  assert.equal(after.video.reduce((n,v)=>n+v.frames,0),video.reduce((n,v)=>n+v.frames,0));
});

test("Deepwater blind-shear-ram explanation follows the intended action, not the actual failed closure",()=>{
  const plan=JSON.parse(readFileSync(new URL("26-deepwater-horizon-v5.visuals.json",dir),"utf8"));
  const m=plan.moments.find(m=>m.graphic?.data?.title==="Blind shear ram");
  assert.match(m.quote,/blind shear ram/);
  assert.equal(m.actionQuote,"designed to cut");
  assert.equal(m.graphic.data.steps[1],"Intended cut and seal");
  assert.equal(m.graphic.data.parts.filter(p=>p.to?.step===1).length,5);
  assert.equal(m.graphic.data.parts.find(p=>p.label?.text==="Shear blades").to.step,1);
  assert.ok(m.graphic.data.parts.some(p=>p.step===1&&p.label?.text==="Intended seal"));
  assert.ok(m.graphic.data.parts.every(p=>p.tone!=="red"&&p.failAt===undefined));
});

test("a reconstruction stands beside a title or a drawing it would run into, instead of being dropped (film 752)", () => {
  const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ end, /** @type {any} */ more = {}) => ({ id, scene: id, type: "clip", url: id, start, end, frames: Math.round((end - start) * 30), ...more });
  const video = [shot("open", 0, 4.9, { visualPlan: true, graphic: { template: "mechanism", data: { cinema: {} } } }), shot("stock", 4.9, 10.8), shot("drawing", 10.8, 13.1, { type: "card", graphic: { template: "mechanism", data: {} } }),
    shot("a", 13.1, 22), shot("b", 22, 29.7), shot("title", 29.7, 33.2, { type: "card", shotType: "title", chapterTitle: true }), shot("c", 33.2, 41), shot("d", 41, 50)];
  const cinema = (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds) => ({ at, quote: id, seconds, graphic: { template: "mechanism", data: { title: "", steps: [""], cinema: { shot: id, url: "u", seconds } } } });
  const r = applyVisualPlan(video, { moments: [cinema("low", 5.5, 7), cinema("rock", 26.5, 5), cinema("tall", 30, 7)] }, { fps: 30 });
  assert.deepEqual(r.left, []);
  const at = Object.fromEntries(r.video.filter((v) => v.graphic?.data?.cinema?.shot).map((v) => [v.graphic.data.cinema.shot, [v.start, v.end]]));
  assert.ok(at.low[1] <= 10.8 && at.low[1] - at.low[0] >= 4.5, JSON.stringify(at));
  assert.ok(at.rock[1] <= 29.7 + 1e-6 && at.rock[1] - at.rock[0] >= 4.5 - 1e-6 && at.rock[0] >= 24, JSON.stringify(at));
  assert.ok(Math.abs(at.tall[0] - 33.2) < 1e-6, JSON.stringify(at));
  assert.ok(r.video.some((v) => v.id === "title" && v.end - v.start > 3.4) && r.video.some((v) => v.id === "drawing"));
  assert.equal(r.video.reduce((n, v) => n + v.frames, 0), 1500);
  // Where there is no room at all it still gives way.
  assert.equal(applyVisualPlan([shot("x", 0, 20, { visualPlan: true }), shot("y", 20, 22), shot("z", 22, 40, { visualPlan: true })], { moments: [cinema("low", 21, 6)] }, { fps: 30 }).left[0].why, "another designed shot there");

});

test("a reconstruction keeps to its own length and leaves the picture under it time to be seen", () => {
  const video = [{ id: "a", type: "clip", url: "a", start: 0, end: 10, frames: 300 }, { id: "b", type: "clip", url: "b", start: 10, end: 16.6, frames: 198 }, { id: "c", type: "clip", url: "c", start: 16.6, end: 30, frames: 402 }];
  const r = applyVisualPlan(video, { moments: [{ at: 10, quote: "it broke", seconds: 6, graphic: { template: "mechanism", data: { title: "", steps: [""], cinema: { shot: "fall", url: "u", seconds: 6 } } } }] }, { fps: 30 });
  const i = r.video.findIndex((v) => v.graphic?.data?.cinema), v = r.video[i], next = r.video[i + 1];
  assert.ok(v.end - v.start <= 6 && v.end - v.start >= 4.5, `${v.end - v.start}`);
  assert.ok(next.end - next.start >= 1.2 - 1e-6, `${next.end - next.start}`);
  assert.equal(r.video.reduce((n, x) => n + x.frames, 0), 900);
});

test("cinema cap survives the later sentence hold and the heard chronology reset", () => {
  const shot = (id,start,end,extra={}) => ({id,type:"clip",url:id,start,end,frames:Math.round((end-start)*30),...extra});
  const video = [shot("a",0,40),shot("b",40,48),shot("c",48,60)];
  const m={at:40,quote:"event",seconds:8,graphic:{template:"mechanism",data:{steps:[""],cinema:{shot:"fall",url:"u",seconds:10,phaseStart:40,phaseEnd:46.5}}}};
  const r=applyVisualPlan(video,{moments:[m]},{fps:30});
  const after=stayToSentenceEnd(r.video,{fps:30,captions:[{words:[{text:"event",start:40,end:40.5},{text:"continued.",start:47.7,end:48}]}]});
  assert.equal(r.placed.length,1);
  assert.deepEqual(after.video.map(v=>[v.start,v.end]),[[0,40],[40,46],[46,48],[48,60]]);
  assert.deepEqual(after.held,[]);
  assert.equal(after.video.reduce((n,v)=>n+v.frames,0),1800);
});

test("a capped reconstruction neither absorbs a designed map nor rewinds the following source clip", () => {
  const shot = (id,start,end,extra={}) => ({id,type:"clip",url:id,start,end,frames:Math.round((end-start)*30),...extra});
  const map=shot("map",46.1,47.5,{type:"card",map:{lat:1}});
  const video=[shot("a",0,40),shot("b",40,46.1,{sourceIn:3}),map,shot("c",47.5,60)];
  const m={at:40,quote:"event",seconds:6,graphic:{template:"mechanism",data:{steps:[""],cinema:{shot:"fall",url:"u",seconds:10,phaseStart:40,phaseEnd:46.5}}}};
  const r=applyVisualPlan(video,{moments:[m]},{fps:30});
  assert.equal(r.placed.length,1,JSON.stringify(r.left));
  const [a,cinema,tail,keptMap,c]=r.video;
  assert.ok(Math.abs(cinema.end-44.9)<1e-7);
  assert.ok(Math.abs(tail.end-tail.start-1.2)<1e-7);
  assert.ok(Math.abs(tail.sourceIn-7.9)<1e-7);
  assert.deepEqual(keptMap,map);
  assert.deepEqual([a,c],[video[0],video[3]]);
  assert.equal(r.video.reduce((n,v)=>n+v.frames,0),1800);
});

test("the intentional opening continues to a landed guarded cue rather than flashing stock", () => {
  const clip=(id,start,end,extra={})=>({id,type:"clip",url:id,start,end,frames:Math.round(end*30)-Math.round(start*30),...extra});
  const video=[clip("a",0,4.297),clip("b",4.297,5.675),clip("c",5.675,8.43),clip("d",8.43,10.78),clip("e",10.78,13.13),clip("f",13.13,20)];
  const m=(shot,at,seconds,phaseStart,opens=false)=>({at,quote:opens?"(the opening)":"event",seconds,opens,graphic:{template:"mechanism",data:{steps:[""],cinema:{shot,url:"u",seconds:10,phaseStart,phaseEnd:20}}}});
  const r=applyVisualPlan(video,{moments:[m("opening",0,4.87,0,true),m("low",4.87,6,4.87)]},{fps:30});
  const [a,b]=r.video;
  assert.equal(a.graphic.data.cinema.shot,"opening");
  assert.equal(b.graphic.data.cinema.shot,"low");
  assert.equal(a.end,b.start);
  assert.ok(b.start>=4.87 && a.frames<=180);
  assert.equal(r.video.reduce((sum,v)=>sum+v.frames,0),600);
});

test("the short Gulf Coast overview lets the viewer read the regional label before the narrated coast sentence ends", () => {
  const p=JSON.parse(readFileSync(new URL("../docs/voices/v5/26-deepwater-horizon-v5.visuals.json",import.meta.url),"utf8"));
  const m=p.moments.find(x=>x.quote==="Oil reached the coasts of the Gulf states");
  assert.equal(m.graphic.template,"geomap");
  assert.deepEqual([m.graphic.data.fly,m.graphic.data.span,m.graphic.data.lat,m.graphic.data.lon],["none",13,29.6,-88.8]);
  assert.equal(m.graphic.data.context,"Oil came ashore");
});

// Film 755's original intro cue fell inside the title, and the 60,900-ft
// auto-counter then occupied the actual distances. Use the same authored
// drawing inside the distance sentence, preserving the title and rate.
test("Teton spring diagram shows the two heard distances without taking the title or flow-rate card",()=>{
  const plan=JSON.parse(readFileSync(new URL("23-teton-dam-v5.visuals.json",dir),"utf8"));
  const m=plan.moments.find(x=>x.graphic?.data?.title==="Springs appear");
  assert.equal(m.quote,"about six hundred and nine hundred feet downstream");
  const video=[
    [608.56,609.2,"clip","lead"],[609.2,611.813,"card","title"],[611.813,612.915,"clip","canyon"],[612.915,617.27,"card","distance"],[617.27,620.64,"card","rate"],[620.64,624.01,"clip","next"]
  ].map(([a,b,type,id])=>({id,type,start:Number(a),end:Number(b),frames:Math.round(Number(b)*30)-Math.round(Number(a)*30),shotType:id==="title"?"title":"kinetic-type",counter:id==="distance"||id==="rate",text:id==="distance"?"900 feet":id==="rate"?"60 gallons a minute":String(id),url:type==="clip"?"fixture:"+id:null}));
  const words=[["about",613.49],["six",613.73],["hundred",613.93],["and",614.33],["nine",614.69],["hundred",614.921],["feet",615.29],["downstream",615.67],["of",616.19],["the",616.53],["dam.",616.67],["They",617.61],["were",617.75],["running",617.87],["at",618.11],["about",618.41],["forty",618.67],["and",619.13],["sixty",619.41],["gallons",619.81],["a",620.09],["minute.",620.35]].map(([text,start])=>({text:String(text),start:Number(start),end:Number(start)+.1,timing:["six","nine","hundred"].includes(String(text))?"placed":"heard"}));
  const result=applyVisualPlan(video,{moments:[m]},{captions:[{words}],fps:30});
  assert.equal(result.placed.length,1);
  const card=result.video.find(v=>v.visualPlan);
  assert.deepEqual([card.start,card.end,card.frames],[612.915,617.27,131]);
  // The word file marks both number groups as placed, not individually heard.
  // Do not claim a frame-specific action cue or weaken the existing guard.
  assert.equal(card.graphic.data.actionAt,undefined);
  assert.equal(authoredActionAt(words,"six hundred and nine hundred",612.915,617.27),null);
  assert.deepEqual(card.graphic.data.parts.filter(p=>/^(600|900) ft$/.test(p.label?.text??"")).map(p=>p.label.text),["600 ft","900 ft"]);
  assert.equal(card.graphic.data.steps[1],"Approximate distances");
  assert.equal(result.video.find(v=>v.id==="title").end,611.813);
  assert.equal(result.video.find(v=>v.id==="rate").text,"60 gallons a minute");
  assert.equal(result.video.reduce((n,v)=>n+v.frames,0),video.reduce((n,v)=>n+v.frames,0));
});
