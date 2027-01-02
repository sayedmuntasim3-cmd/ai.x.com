import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { MOMENT_OPEN } from "../engine/src/cold-open.mjs";
import { inDigits } from "../engine/src/spoken-digits.mjs";
import { applyVisualPlan, keepSceneCuts, planSeconds, spokenAt, stayToSentenceEnd } from "./visual-plan.mjs";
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

import { drawingReceipt, drawingReview, drawingFates, fitPartViews, fitSpokenDrawings } from "./visual-plan.mjs";
import { mergePartStats } from "./part-stats.mjs";
import { putOnPictures } from "./on-picture-plan.mjs";
import { saidMoments } from "./said-drawings.mjs";
import { MOTION_TEMPLATES } from "./graphics/motion-kit.mjs";

test("an unplanned voice keeps its counted units through the five-card cap and part join", () => {
  const captions = [{ words: say("They waited for twelve minutes.", 60) }];
  const requests = [];
  const clips = Array.from({length:25}, (_,i) => ({id:"p"+i, type:"clip", still:true, url:"https://example.org/"+i+".jpg", start:i*5,end:i*5+5,frames:150}));
  const {video} = applyVisualPlan(clips, { moments: saidMoments(captions) }, { captions, requests, source:"spoken" });
  assert.equal(requests.length,1);
  const v = video.find(x => x.id === requests[0].id);
  putOnPictures(video, { captions, max:0, hold:(x,d) => { x.url=d.url; } });
  assert.equal(v.moment.template,"onPicture");
  assert.deepEqual(fitSpokenDrawings(video,requests),[v.id]);
  assert.equal(v.type,"clip");
  assert.equal(v.moment.data.value,12);
  assert.equal(v.moment.template,"span");
  assert.deepEqual(fitSpokenDrawings(video,requests),[]);
  const html = MOTION_TEMPLATES.span.html(v.moment.data,{width:640,height:360,seconds:5,fps:30},true);
  assert.equal(html.match(/class="u"/g).length,12);
  assert.match(html,/\.stage .bgn.*display:none/);
  const stats = {};
  mergePartStats(stats,[],["part.mp4"],()=>JSON.stringify({stats:{drawingReceipts:[drawingReceipt(v)]}}));
  const fate = receipts => drawingFates(requests,video,receipts)[0].fate;
  assert.equal(fate(stats.drawingReceipts),"drawn");
  assert.equal(fate([]),"unverified");
  assert.equal(fate([{...drawingReceipt(v),seconds:3}]),"trimmed");
  assert.equal(fate([{...drawingReceipt(v),data:{value:13}}]),"replaced");
  v.moment.failed=true;
  assert.equal(fate([drawingReceipt(v)]),"replaced");
});

test("a declined cue needs its own free still, spoken anchor, budget and variety", () => {
  const run = (extra={}, neighbours=[], at=50.2, why="next to a card") => {
    const row = { source:"spoken", template:"people", data:{value:11,text:"men"}, at, why };
    const v = {id:"x",start:50,end:55,type:"clip",still:true,url:"pic",...extra};
    const video = [{start:0,end:50},v,...neighbours,{start:neighbours.at(-1)?.end ?? 55,end:180}];
    const ids = fitSpokenDrawings(video,[row]);
    assert.equal(drawingFates([row],video,[])[0].fate,ids.length?"unverified":"refused");
    return ids;
  };
  assert.deepEqual(run(),["x"]);
  for (const extra of [{locked:true},{owner:true},{still:false},{moment:{}},{highlight:{}},{end:59},{chapterTitle:"Title"}]) assert.deepEqual(run(extra),[]);
  assert.deepEqual(run({},[{start:55,end:60,graphic:{template:"people"}}]),[]);
  assert.deepEqual(run({},[],52),[]);
  assert.deepEqual(run({},[],50,"same drawing kind too often"),[]);
  assert.deepEqual(run({},[{start:55,end:157,type:"card"}]),[]);
});

test("a schematic needs the part in this shot, room, an unprotected image and a real receipt", () => {
  const run=(text,extra={},plan={})=>{
    const requests=[], v={id:"v",start:60,end:66,type:"clip",url:"pic",still:true,...extra};
    const video=[{start:0,end:60},v,{start:66,end:130}];
    const captions=[{words:say(text,60)}];
    const ids=fitPartViews(video,captions,requests,plan);
    assert.deepEqual(fitPartViews(video,captions,requests,plan),[]);
    if(ids.length){
      assert.equal(requests.length,1);
      assert.equal(drawingFates(requests,video,[])[0].fate,"unverified");
      assert.equal(drawingFates(requests,video,[drawingReceipt(v)])[0].fate,"drawn");
    }
    return v.graphic?.template;
  };
  const phrase="A mud gas separator";
  assert.equal(run(phrase),"separator");
  assert.equal(run("The blowout preventer"),"preventer");
  for (const text of ["no mud gas separator","a separator","the casing","if a mud gas separator","a rocket thruster","the drill","a blade"]) assert.equal(run(text),undefined);
  for (const extra of [{licence:"owner footage"},{locked:true},{moment:{}},{still:false},{frame:"print"},{end:62},{end:69},{start:20,end:26}]) assert.equal(run(phrase,extra),undefined);
  assert.equal(run(phrase,{}, {never:["separator"]}),undefined);
  assert.equal(run(phrase,{}, {most:{separator:0}}),undefined);
});

test("spoken duration keeps approximation and rejects a range or a different unit",()=>{
  const run=text=>{
    const v={id:"v",start:60,end:66,type:"clip",url:"pic",still:true,visualPlan:true,moment:{template:"onPicture",kind:"number"}};
    fitSpokenDrawings([{start:0,end:60},v],[{id:"v",source:"spoken",template:"span",data:{value:12,text:"minutes"}}],[],[{words:say(text,60)}]);
    return v.graphic?.data;
  };
  assert.equal(run("about twelve minutes").approx,true);
  assert.equal(run("twelve minutes").value,12);
  for(const text of ["over twelve minutes","Nearly twelve minutes","ten to twelve minutes","twelve minutes to noon","twelve hours"]) assert.equal(run(text),undefined);
});

test("a headcount cannot announce a later outcome or turn an estimate into a precise toll",()=>{
  const run=text=>{
    const v={id:"v",start:60,end:66,type:"clip",url:"pic",still:true,visualPlan:true,moment:{template:"onPicture",kind:"number"}};
    fitSpokenDrawings([{start:0,end:60},v],[{id:"v",source:"written",template:"people",data:{value:3,text:"testers, sent home"}}],[],[{words:say(text,60)}]);
    return v.graphic?.data;
  };
  assert.deepEqual(run("A three man team"),{value:3,text:"men"});
  assert.equal(run("about three men"),undefined);
  assert.equal(run("three hours"),undefined);
});

test("blind review samples unique rendered intervals and reports every lost request",()=>{
  const video=Array.from({length:24},(_,id)=>({id,start:id*5,end:id*5+5}));
  const receipts=video.map(v=>({id:v.id,template:"span",seconds:5}));
  const stats={drawingFates:["drawn","refused","unverified","trimmed"].map(fate=>({source:"spoken",fate})),
    drawingReceipts:[...receipts,receipts[0]]};
  const review=drawingReview(video,stats,n=>n-1);
  assert.equal(review.drawnFraction,.25);
  assert.equal(review.delivered,24);
  assert.equal(review.shortfall,0);
  assert.equal(new Set(review.sample.map(s=>s.start)).size,20);
  assert.deepEqual(review.sample[0],{start:115,end:120});
  assert.equal(drawingReview(video,{...stats,drawingReceipts:receipts.slice(0,3)},()=>0).shortfall,17);
  assert.throws(()=>drawingReview(video,{},()=>0),/Joined/);
  assert.throws(()=>drawingReview(video.slice(1),stats,()=>0),/match/);
});

test("a separate suspension is traced only over a held still, on an explicit spoken cue",()=>{
  const run=(text,held=true,before=[])=>{
    const v={id:"v",start:60,end:64,type:"clip",still:true,held,url:"photo"};
    const words=[...before,...text.split(" ").map((text,i)=>({text,start:60.4+i*.22}))];
    fitPartViews([{start:0,end:60},v,{start:64,end:70,type:"card"}],[{words}],[]);
    return v.moment?.template;
  };
  const line="Its hangers were separate from the other two walkways.";
  assert.equal(run(line),"independentHangers");
  assert.equal(run(line,false),undefined);
  assert.equal(run(line,true,[{text:"if",start:59.9}]),undefined);
  assert.equal(run("Its hangers were not separate from the other two walkways."),undefined);
  assert.equal(run("The drawing showed the hanger rods."),undefined);
});

test("support drawings follow both spoken landmarks and preserve the original film clock",()=>{
  const samples=[
    ["stackedWalkways","The fourth-floor walkway hung directly above the second-floor walkway.","second-floor"],
    ["throughBeam","The rods pass through steel crossbeams.","crossbeams."],
    ["bearingSeat","Under each beam, a nut and a washer hold the beam up on the threaded rod.","washer"],
    ["deckStringers","A concrete deck laid on steel stringers.","stringers."],
    ["stringerSeat","The stringers rested on the box beams.","box"],
    ["washerReaction","The nut and washer on the rod pushed up under the bottom of the box.","pushed"],
    ["connectionDemand","The load on the beam-to-rod connections roughly doubled.","roughly"]
  ];
  const fit=(text,extra={},plan={},requests=[])=>{
    const v={id:"a",type:"clip",held:true,still:true,url:"image",start:40,end:45,frames:150,...extra};
    const video=[{start:0,end:40},v,{start:45,end:90}];
    const words=text.split(" ").map((text,i)=>({text,start:40+i*.22}));
    const captions=[{words}];
    fitPartViews(video,captions,requests,plan);
    assert.deepEqual(fitPartViews(video,captions,requests,plan),[]);
    assert.deepEqual([v.start,v.end,v.frames,v.url],[40,45,150,"image"]);
    return {v,words,requests};
  };
  for(const [kind,text,detail] of samples){
    const {v,words,requests}=fit(text);
    assert.equal(v.moment?.template,kind);
    assert.equal(v.moment.data.detailAt,words.find(w=>w.text===detail).start-40);
    assert.equal(requests.length,1);
    assert.equal(fit(text,{},{never:[kind]}).v.moment,undefined);
    for(const extra of [{held:false},{owner:true},{locked:true},{visualPlan:true},{still:false},{frame:"print"}])
      assert.equal(fit(text,extra).v.moment,undefined);
    for(const prefix of ["If ","It was disputed whether ","It was not true that "])
      assert.equal(fit(prefix+text).v.moment,undefined);
  }
  const gauge={id:"a",template:"gauges",data:{items:[{text:"1x"},{text:"2x"}]}};
  assert.equal(fit(samples.at(-1)[1],{visualPlan:true},{},[gauge]).v.moment.template,"connectionDemand");
  for(const line of ["The washer failed.","The load doubled.","The steel rods passed near a beam.","The deck. Steel stringers."])
    assert.equal(fit(line).v.moment,undefined);
});

test("a beat split on doubled keeps the comparison on the second hold only",()=>{
  const run=(patch={},prefix="The load on the fourth-floor beam-to-rod connections roughly",requests=true)=>{
    const v={id:"v",type:"clip",start:60,end:63.7,held:true,still:true,url:"same",visualPlan:true,scene:"A"};
    const next={...v,id:"v.2",contiguous:true,start:v.end,end:66.7,...patch};
    const req=requests?[{id:"v",template:"gauges",data:{items:[{text:"1x"},{text:"2x"}]}}]:[];
    const words=[...say(prefix,60),{text:"doubled.",start:63.7}];
    fitPartViews([{start:0,end:60},v,next,{start:66.7,end:130}],[{words}],req);
    assert.equal(v.moment,undefined);
    return next.moment;
  };
  assert.equal(run().template,"connectionDemand");
  assert.equal(run().data.detailAt,0);
  for(const patch of [{url:"other"},{scene:"B"},{contiguous:false},{owner:true},{locked:true},{held:false}])
    assert.equal(run(patch),undefined);
  assert.equal(run({},"If the load on the beam-to-rod connections roughly"),undefined);
  assert.equal(run({},undefined,false),undefined);
});

import {learnedMotion,trainMotion} from "./graphics/motion-learning.mjs";
import {examples} from "./graphics/motion-examples.mjs";

test("motion training is deterministic and supports a new annotated predicate without a renderer edit",()=>{
  const first=trainMotion(examples),second=trainMotion(examples);
  const extended=trainMotion({...examples,up:[...examples.up,"[skyrocketed]"]});
  assert.equal(first(["skyrocketed"]),null);
  assert.equal(extended(["skyrocketed"]).direction,"up");
  for (const [label,rows] of Object.entries(examples)) for(const sentence of rows){
    const words=sentence.replace(/[\[\]]/g,"").split(" ");
    const inferred=first(words);
    assert.deepEqual(inferred,second(words));
    assert.equal(inferred?.direction??"abstain",label,sentence);
  }
});

test("new combinations across five variables preserve the narrated direction and exact cue time",()=>{
  const subjects=[["level","river level"],["pressure","hydraulic pressure"],["load","load on the deck"],["heat","coolant temperature"],["flow","flow rate"]];
  for(const [kind,name] of subjects) for(const [direction,phrases] of [
    ["up",["slowly rose","had already risen","was steadily increasing","suddenly went up"]],
    ["down",["quickly fell","had already fallen","was steadily decreasing","suddenly went down"]]
  ]) for(const phrase of phrases){
    const words=say("The "+name+" "+phrase+".",55);
    const result=learnedMotion(words);
    assert.deepEqual([result?.kind,result?.direction,result?.at],[kind,direction,words.at(-1).start],name+" "+phrase);
  }
  for(const text of ["A false report claimed the pressure rose.","Pressure never increased.","The river rose, then fell.",
    "The lake level might rise.","If the pressure drops.","The load on the beam was thought to have doubled.",
    "The pressure rose?","Political pressure grew.","The pressure was high.","The temperature stopped falling.",
    "The bed of the river rose.","Flow rate remained unchanged.","Water level and temperature rose.",
    "The crew expected the water level to rise.","The pressure went up and down.","The lake had not moved.",
    "The flow rate dropped or rose.","The load on the deck nearly doubled.","The pressure varied.",
    "The wind load increased.","The load on the cable grew.","The axial load doubled.","The deck load built down.","The water level was still low.","The current went down the channel."])
    assert.equal(learnedMotion(say(text)),null,text);
});

test("learned cues pass through shot protections, pacing, repeat limits and actual drawing receipts",()=>{
  const run=(patch={},plan={},before=[])=>{
    const shot={id:"subject",type:"clip",url:"bank",start:60,end:66,frames:180,still:true,held:true,...patch};
    const after={...shot,id:"repeat",start:90,end:96};
    const video=[{start:0,end:60},shot,{start:66,end:90},after,{start:96,end:130}];
    const words=[...before,...say("The coolant temperature steadily rose.",60),...say("The coolant temperature steadily rose.",90)];
    const requests=[];
    fitPartViews(video,[{words}],requests,plan);
    assert.equal(after.moment,undefined);
    return {shot,requests,video};
  };
  const {shot,requests,video}=run();
  assert.equal(shot.moment.template,"trend");
  assert.equal(requests[0].model,"motion-v1");
  assert.equal(shot.moment.data.kind,"heat");
  assert.ok(Math.abs(shot.moment.data.actionAt-1.6)<.001);
  assert.equal(drawingFates(requests,video,[])[0].fate,"unverified");
  assert.equal(drawingFates(requests,video,[drawingReceipt(shot)])[0].fate,"drawn");
  for(const patch of [{held:false},{still:false},{owner:true},{locked:true},{visualPlan:true},{contiguous:true},{frame:"print"},{chip:"owned"}])
    assert.equal(run(patch).shot.moment,undefined);
  for(const plan of [{never:["trend"]},{never:["heat"]},{most:{trend:0}}])assert.equal(run({},plan).shot.moment,undefined);
});

test("the six source scripts exercise the trained planner independently of film IDs",()=>{
  // Sentence-level probe on a held still, not a rendered-film score.
  const actual=[];
  for(const file of readdirSync(dir).filter(f=>f.endsWith("v5.txt")).sort()){
    const script=readFileSync(new URL(file,dir),"utf8");
    for(const sentence of script.split(/(?<=[.!?])\s+|\n/)){
      const words=sentence.trim().split(/\s+/).map((text,i)=>({text,start:60+i*.23}));
      const v={id:"anonymous",type:"clip",url:"a",still:true,held:true,start:60,end:67};
      const requests=[];
      fitPartViews([{start:0,end:60},v,{start:67,end:150}],[{words}],requests);
      if(v.moment?.template==="trend")actual.push([file.slice(0,2),v.moment.data.kind,v.moment.data.direction]);
    }
  }
  for(const item of [["22","level","down"],["23","level","up"],["24","level","up"],["25","level","down"],["26","pressure","up"]])
    assert.ok(actual.some(hit=>hit.join()===item.join()),item.join());
});

test("a denial or qualification outside the cut cannot create a confident cue",()=>{
  for(const extra of [{start:55,text:"Unless"},{start:65.1,text:"instead"},{start:65.1,text:"and"}]){
    const v={id:"x",type:"clip",held:true,still:true,url:"x",start:60,end:65};
    const words=[...say("The reactor temperature dropped",60),extra].sort((a,b)=>a.start-b.start);
    fitPartViews([{start:0,end:60},v,{start:65,end:120}],[{words}],[]);
    assert.equal(v.moment,undefined);
  }
});

const narratedDrop="The slab is forced down around a column until a cone of concrete breaks free and the slab drops.";
function studyTrial(text=narratedDrop,patch={},plan={},cuts=[60,63,65,68]){
  const words=say(text,60.1);
  const video=[{start:0,end:60},...cuts.slice(1).map((end,i)=>({
    type:"clip",id:"part"+i,url:"image",still:true,held:true,start:cuts[i],end,
    frames:Math.round(30*(end-cuts[i])),...(i===1?patch:{})
  })),{start:cuts.at(-1),end:150}];
  const clock=video.map(v=>[v.id,v.start,v.end,v.frames,v.url]);
  const requests=[];
  fitPartViews(video,[{words}],requests,plan);
  assert.deepEqual(video.map(v=>[v.id,v.start,v.end,v.frames,v.url]),clock);
  return {video,words,requests};
}
test("a continuous slab section survives three separate render parts on one speech clock",()=>{
  const {requests,video,words}=studyTrial();
  assert.equal(requests.length,3);
  for(const r of requests){
    assert.equal(r.data.kind,"shear");
    assert.equal(r.data.offset,r.at-60);
    assert.deepEqual(r.data.times,["down","breaks","drops."].map(word=>words.find(w=>w.text===word).start-60));
  }
  assert.deepEqual(fitPartViews(video,[{words}],requests),[]);
  assert.equal(requests.length,3);
  const receipts=video.slice(1,-1).map(drawingReceipt);
  assert.deepEqual(drawingFates(requests,video,receipts).map(r=>r.fate),["drawn","drawn","drawn"]);
  receipts.splice(1,1);
  assert.equal(drawingFates(requests,video,receipts)[1].fate,"unverified");
});
test("a missing stage, adverse context or protected middle cut cancels the whole sequence",()=>{
  for(const patch of [{owner:true},{locked:true},{map:{}},{still:false},{title:"Evidence"},{still:true,held:false},
    {transition:"whip"},{graphic:{template:"people"}},{visualPlan:true},{shotType:"document"}])
    assert.equal(studyTrial(narratedDrop,patch).requests.length,0,JSON.stringify(patch));
  for(const text of ["Imagine "+narratedDrop,"If "+narratedDrop,narratedDrop.replace("breaks free","remains intact"),
    narratedDrop.replace("drops.","does not drop."),narratedDrop.replace("drops.","drops?"),"Concrete cracks.","A column fell."])
    assert.equal(studyTrial(text).requests.length,0,text);
  for(const plan of [{never:["punching-shear"]},{most:{sectionStudy:0}},{never:["shear"]}])
    assert.equal(studyTrial(narratedDrop,{},plan).requests.length,0);
});
test("a concept does not imply collapse, rust does not imply spalling, and the verbs are timed",()=>{
  for(const [text,kind] of [["This is called punching shear.","zone"],["A slab rests on a column.","joint"],
    ["Concrete resists compression.","compression"],["Reinforcing bars carry tension.","tension"],
    ["The concrete spalled.","spall"],["When moisture reaches rebar in concrete, the rebar corrodes.","rust"]]){
    const {requests}=studyTrial(text,{}, {},[60,kind==="rust"?64.5:62.6]);
    assert.deepEqual(requests.map(r=>r.data.kind),[kind],text);
  }
});
test("a learned direction split between two pictures runs once, and a reversal is refused",()=>{
  for(const subject of ["coolant temperature","river level","deck load","flow rate","hydraulic pressure"]){
    const {requests}=studyTrial("The "+subject+" steadily increased.",{},{},[60,61.3,63]);
    assert.deepEqual(requests.map(r=>r.data.direction),["up","up"],subject);
    assert.ok(requests[1].data.offset>1);
    assert.equal(studyTrial("The "+subject+" rose then fell.",{},{},[60,61.3,63]).requests.length,0);
  }
});

test("ten known sentences on 100 seeded cut patterns each, including a silent tail, denials and owner protection",()=>{
  let seed=719;
  const roll=()=>((seed=seed*16807%2147483647)/2147483647);
  let counts={},bad=0,no=0;
  const lines=[
   ["pressure","The hydraulic pressure steadily increased."],
   ["flow","The flow rate gradually dropped."],
   ["heat","The reactor temperature quickly rose."],
   ["level","The water level slowly fell."],
   ["load","The deck load steadily increased."],
   ["tension","Reinforcing bars in concrete carry tensile forces."],
   ["rust","When moisture reaches rebar in concrete, the rebar corrodes."],
   ["joint","The slab rests on a column."],
   ["shear","The slab is pushed down around the column until a cone of concrete breaks free and the slab drops."],
   ["spall","Engineers call the flaking of concrete spalling."]];
  for(let [kind,original] of lines)for(let n=0;n<100;n++){
   let t=60.1;
   let words=original.split(' ').map(text=>{let start=t;t+=.22+.23*roll();return {text,start}});
   let end=Math.max(62.9,t+1.1),edge=61+roll()*(end-62);
   const id="case"+n;
   const video=[{start:0,end:60},...[{start:60,end:edge},{start:edge,end}].map((v,i)=>({...v,id:id+i,type:"clip",still:true,held:true,url:"bank"})),{start:end,end:180}];
   const check=(line,locked=false)=>{
    const v=structuredClone(video);if(locked)v[2].owner=true;
    const r=[];fitPartViews(v,[{words:line}],r);if(locked)assert.ok(!v[2].graphic);
    assert.deepEqual(v.map(x=>[x.start,x.end,x.url]),video.map(x=>[x.start,x.end,x.url]));
    return r;
   };
   let res=check(words);
   if(res.length){counts[kind]=(counts[kind]||0)+1;for(let r of res){
     if(r.data.kind!==kind)bad++;
     if(r.template==="trend"&&r.data.direction!==( /dropped|fell/.test(original)?"down":"up"))bad++;
   }}else no++;
   check(words,true);
   if(check([{text:'If',start:60.02},...words]).length)bad++;
  }
  assert.equal(bad,0);
  assert.equal(no,0);
  assert.deepEqual(Object.values(counts),Array(10).fill(100));
});

test("a short trailing action cannot borrow an unrelated picture or the next sentence",()=>{
  const words=say("The river level rose.",60.1);
  for (const reason of ["new picture","new words","protected","transition"]){
    const video=[{start:0,end:60},{id:"a",type:"clip",still:true,held:true,url:"a",start:60,end:61.5},
      {id:"b",type:"clip",still:true,held:true,url:reason==="new picture"?"b":"a",start:61.5,end:63.2,
       transition:reason==="transition"?"whip":undefined,locked:reason==="protected"},{start:63.2,end:140}];
    const line=reason==="new words"?[...words,...say("Elsewhere.",61.6)]:words;
    assert.deepEqual(fitPartViews(video,[{words:line}],[]),[],reason);
  }
});

import {voiceAction,trainActions,narratedActionClauses,reviewVoice} from "./graphics/voice-router.mjs";
import {actions} from "./graphics/voice-actions.mjs";
import {voiceScenes} from "./graphics/voice-scenes.mjs";

test("reviewed examples transfer to unseen component and date combinations at the exact verb",()=>{
  for(const prefix of ["","In 2000, ","In 2008, ","In 2019, ","In Japan, ","Near Osaka, "])
    for(const [subject,kind,object,trigger] of [
      ["seawater rushed into the turbine hall.","enter","turbine hall","rushed"],
      ["water slowly drained from the basement.","leave","basement","drained"],
      ["coolant was pumped through the pipe.","pass","pipe","pumped"],
      ["gas spread across the deck.","across","deck","spread"],
      ["the bridge girder sagged.","sag","girder","sagged"],
      ["the supporting column suddenly buckled.","buckle","column","buckled"],
      ["a suspension cable snapped.","separate","cable","snapped"],
      ["the tunnel lining fractured.","fracture","lining","fractured"],
      ["a steel rod grew longer.","extend","rod","grew"],
      ["the rails slowly contracted.","shorten","rail","contracted"],
      ["the crew hoisted a precast segment into place.","hoist","segment","hoisted"],
      ["the caisson was lowered into position.","lower","caisson","lowered"],
      ["the deck shifted sideways.","lateral","deck","shifted"],
      ["a foundation slowly subsided.","settle","foundation","subsided"],
      ["a section of the ceiling fell into the station.","partial","ceiling","fell"]
    ]){
      const words=say(prefix+subject,60),r=voiceAction(words);
      assert.deepEqual([r?.kind,r?.object,r?.at],[kind,object,words.find(w=>w.text.startsWith(trigger)).start],prefix+subject);
    }
});
test("opposite actions, metaphor, plans, qualifications and ambiguous speakers never supply a drawing",()=>{
  for(const s of ["Water never entered the tunnel.","Did water enter the basement?","The cable might snap.",
    "The bridge tolls fell.","The deck of cards was lifted.","The joint account was closed.","The tower crane fell.",
    "The column of smoke buckled.","The crew raised concerns.","The decision was reversed.","The steel cable buckled.",
    "The pipe was inspected.","The rail expanded in a simulation.","The crane lifted people.",
    "Water rushed into the building and drained from the basement.","If a pump stopped, and water entered the station.",
    "The warning was disputed, and oil leaked from the pipe.","The pipe ruptured, but that was false.",
    "Water rushed toward the tunnel.","The whole building was damaged.","The wall almost collapsed.",
    "The engineers feared this. Water flooded the hall.","The prototype was tested. The crane might lift a beam.",
    "Water poured out of the pipes","Water rushed into the sea.","The soil was wet."]){
    assert.deepEqual([...narratedActionClauses(say(s,60))].filter(x=>x.event),[],s);
  }
  for(const s of ["The tower crane fell.","The bridge tolls fell.","Water pressure in the building fell.",
    "The dam inspection failed.","A flood rushed into the basement.","The tower lights suddenly fell."])
    assert.deepEqual(voiceScenes([{words:say(s,60)}]),[],s);
  for(const s of ["The tower collapsed.","The bridge finally gave way.","The dam failed."])
    assert.equal(voiceScenes([{words:say(s,60)}]).length,1,s);
});
test("a reviewed predicate learns a new phrasing without changing the renderer or the shipped table",()=>{
  const approved={...actions,enter:[...actions.enter,"[trickled] into"]};
  const next=trainActions(approved);
  for(const name of ["chamber","garage","engine room"]){
    const w=say("Rainwater trickled into the "+name+".",60);
    assert.equal(voiceAction(w),undefined);
    assert.equal(next(w).object,name);
    assert.equal(next(w).kind,"enter");
    assert.equal(next(say("Rainwater never trickled into the "+name+".",60)),undefined);
  }
  assert.throws(()=>trainActions({...approved,leave:[...actions.leave,"[trickled] into"]}),/Conflicting/);
});
test("separate speaker clauses, retain the actual action clock and record protected and missing opportunities",()=>{
  const words=say("The pumps stopped, and seawater rushed into the garage.",60);
  const line=[...narratedActionClauses(words)].find(v=>v.event);
  assert.equal(line.event.at,words[5].start);
  const t={captions:[{words}],video:[{start:0,end:60},{type:"clip",still:true,held:true,id:"p",url:"file",start:60,end:65},{start:65,end:130}]};
  const req=[];
  assert.equal(reviewVoice(t).cues[0].status,"unplaced");
  fitPartViews(t.video,t.captions,req);
  assert.equal(req[0].model,"voice-actions-v1");
  assert.equal(req[0].at+req[0].data.actionAt,line.event.at);
  assert.equal(reviewVoice(t).cues[0].status,"planned");
  t.video[1].moment.failed=true;
  assert.equal(reviewVoice(t).cues[0].status,"unplaced");
  assert.ok(reviewVoice({...t,captions:[{words:say("The valve jammed.",60)}]}).review.length);
});
test("word timing, protected material, repeat budget and adjacent cuts constrain learned actions",()=>{
  const text="In 2019, seawater rushed into the station.";
  const run=(patch={},plan={})=>studyTrial(text,patch,plan,[60,61.9,64]).requests;
  const list=run();
  assert.deepEqual(list.map(r=>r.template),["flowPath","flowPath"]);
  assert.equal(list[0].data.actionAt,list[1].data.actionAt);
  for(const patch of [{owner:true},{locked:true},{still:false},{chapterTitle:"Title"},{graphic:{}},{transition:"wipe"}])
    assert.equal(run(patch).length,0);
  for(const plan of [{never:["station"]},{never:["flowPath"]},{most:{enter:0}}])
    assert.equal(run({},plan).length,0);
  assert.equal(studyTrial("The crane hoisted the girder.",{}, {},[60,63.5]).requests[0].template,"voiceMechanism");
});

import {trialActions} from "./graphics/voice-router.mjs";
test("trial annotations report gains and losses on a whole voice without storing narration",()=>{
  const words=say("Water entered the tunnel. Oil trickled into the engine room. Water never trickled into the station.",60);
  const result=trialActions(words,{enter:["[trickled] into"]});
  assert.equal(result.added.length,1);
  assert.deepEqual([result.added[0].object,result.added[0].fluid],["engine room","oil"]);
  assert.deepEqual(result.lost,[]);
  assert.deepEqual(trialActions(words,{}),{added:[],lost:[]});
  assert.throws(()=>trialActions(words,{invent:["[built]"]}));
});

test("a place, test, or figure of speech is not evidence of a disaster",()=>{
  for(const s of ["The pressure inside the reactor building fell.","The price of steel for the bridge fell.",
    "A flood of complaints hit the company.","In a test, the tower collapsed.","The company that owned the building collapsed.",
    "A heat wave struck the city.","The tower fell silent.","A wave of panic swept the region.",
    "The power surge hit the transformer.","The dam failed to open the gates.","The bridge fell into disrepair."])
    assert.deepEqual(voiceScenes([{words:say(s)}]),[],s);
  for(const s of ["The north tower suddenly collapsed.","The suspension bridge fell into the river.",
    "The flood swept through the valley.","A wall of water struck the coast.","The second wave hit the harbor."])
    assert.equal(voiceScenes([{words:say(s)}]).length,1,s);
});

test("a named structure or a location qualifier keeps its own event, never the pressure reading",()=>{
  for(const s of ["The center of the Northern Crossing Bridge broke apart.",
    "The South Fork Dam gave way.","The Austin Dam in Pennsylvania failed.",
    "A dam above the town gave way.","Fifty minutes after the dam failed, the road closed."])
    assert.equal(voiceScenes([{words:say(s)}]).length,1,s);
  for(const s of ["Pressure in the Northern Crossing Bridge fell.","The price of repairs to the South Fork Dam fell."])
    assert.deepEqual(voiceScenes([{words:say(s)}]),[],s);
});

test("only one recent, compatible subject licenses a pronoun at its own verb",()=>{
  for(const [subject,ref,verb,kind,obj] of [
    ["The steel cable","It","snapped","separate","cable"],
    ["Both columns","They","buckled","buckle","column"],
    ["The girder","It","sagged","sag","girder"],
    ["The pipes","They","ruptured","separate","pipe"],
    ["The slab","It","dropped","descend","slab"],
    ["The foundation","It","settled","settle","foundation"]
  ])for(const state of ["intact","under load","stable","in place","damaged"])
    for(const gap of [.22,.5,1,2]){
      const before=say(subject+(ref==="It"?" was ":" were ")+state+".",60);
      const after=say(ref+" "+verb+".",before.at(-1).start+gap);
      const hits=[...narratedActionClauses(before.concat(after))].filter(x=>x.event);
      assert.equal(hits.length,1,subject);
      const e=hits[0].event;
      assert.deepEqual([e.kind,e.object,e.at,e.basis],[kind,obj,after[1].start,"previous subject"]);
    }
  for(const s of ["The cable and beam were intact. It snapped.","The cable was under tension. They snapped.",
    "The cables were intact. It snapped.","The cable was intact. Nothing changed. It snapped.",
    "The cable was under tension. It never snapped.","The cable was allegedly intact. It snapped.",
    "The cable was intact. It almost snapped.","The cable was intact. It snapped?",
    "In a simulation, the column buckled.","The walkway fell silent.","The tank split open in theory.",
    "The loads remained. They shifted onto the columns.","Beam cracks.","The beam was intact. It flooded the tunnel."])
    assert.ok(![...narratedActionClauses(say(s))].some(x=>x.event),s);
  const stale=say("The cable was intact.").concat(say("It snapped.",4));
  assert.ok(![...narratedActionClauses(stale)].some(x=>x.event));
});

test("one reviewed action generalizes within its direction and conflicting labels abstain",()=>{
  const rows={...actions,enter:[...actions.enter,"[trickled] into"]};
  const read=trainActions(rows);
  for(const verb of ["trickles","was trickling","began to trickle","is trickling"])
    for(const place of ["garage","tunnel","station","turbine hall"]){
      const words=say("Water "+verb+" into the "+place+".");
      const e=read(words);
      assert.deepEqual([e.kind,e.object,e.at],["enter",place,words.find(w=>w.text.startsWith("trick")).start]);
      assert.equal(read(say("Water "+verb+" from the "+place+".")),undefined);
    }
  const conflict=trainActions({...rows,leave:[...actions.leave,"[trickles] into"]});
  assert.equal(conflict(say("Water was trickling into the garage.")),undefined);
});

test("passive flooding, spillway overflow and load transfer preserve roles and time",()=>{
  for(const s of ["The station was flooded by seawater.","The station was inundated with seawater."]){
    const e=voiceAction(say(s));
    assert.deepEqual([e.kind,e.fluid,e.object,e.at],["enter","seawater","station",say(s)[3].start]);
  }
  assert.equal(voiceAction(say("The station was flooded by complaints.")),undefined);
  assert.equal(voiceAction(say("Water flowed over the emergency spillway.")).kind,"overflow");
  const a=voiceAction(say("The load shifted from the girder to the column."));
  assert.deepEqual([a.kind,a.source,a.receiver],["transfer","girder","column"]);
  const words=say("The loads that those two connections had carried did not disappear. They shifted onto the neighboring connections, which were not strong enough to take them.");
  const e=[...narratedActionClauses(words)].at(-1).event;
  assert.deepEqual([e.kind,e.source,e.receiver,e.at],["transfer","connections","connections",words.find(w=>w.text==="shifted").start]);
  assert.deepEqual(e.drawing.steps,["Initial load","Load shifts"]);
});

test("resolved transfer survives adjacent cuts with one clock and honors the source exclusion",()=>{
  const before=say("The loads that those two connections had carried did not disappear.",55);
  const words=say("They shifted onto the neighboring connections, which were not strong enough to take them.",60);
  const run=plan=>{
    const video=[{start:0,end:60},...[60,63].map(start=>({id:String(start),start,end:start+3,type:"clip",url:"still",still:true,held:true})),{start:66,end:160}];
    const req=[],captions=[{words:before},{words}];
    fitPartViews(video,captions,req,plan);
    return {req,captions,video};
  };
  const t=run({});
  assert.deepEqual(t.req.map(x=>[x.data.kind,x.data.offset,x.data.source]),[["transfer",0,"connections"],["transfer",3,"connections"]]);
  assert.ok(t.req.every(x=>x.at-x.data.offset+x.data.actionAt===words[1].start));
  assert.equal(reviewVoice(t).cues[0].status,"planned");
  assert.equal(run({never:["connections"]}).req.length,0);
});

test("onset phrases keep the fluid and a hairline crack never draws a split member",()=>{
  for(const [text,kind,fluid,object,verb] of [
    ["In 1993, rainwater started pouring into the service tunnel.","enter","rainwater","service tunnel","pouring"],
    ["Groundwater began seeping through the opening.","pass","groundwater","opening","seeping"],
    ["The basement filled with muddy water.","enter","muddy water","basement","filled"],
    ["The chamber filled with steam.","enter","steam","chamber","filled"],
    ["The tunnel was flooded with muddy water.","enter","muddy water","tunnel","flooded"]
  ]){
    const e=voiceAction(say(text));
    assert.deepEqual([e.kind,e.fluid,e.object,e.action],[kind,fluid,object,verb]);
  }
  const crack=voiceAction(say("A hairline crack opened along the beam."));
  assert.deepEqual([crack.kind,crack.object,crack.action,crack.basis],["fracture","beam","opened","hairline"]);
  assert.equal(crack.drawing.parts.filter(x=>x.step===1).length,1);
  for(const s of ["A hairline crack might have formed on the pier.","The station filled with people.",
    "Water cut a path through the dam.","The tunnel never filled with water.","The beam appeared to crack."])
    assert.equal(voiceAction(say(s)),undefined,s);
});

import { templateVariety } from "./film-laws.mjs";
import { shotFates } from "./shot-fates.mjs";
import { SUPPORT_PATH } from "./graphics/support-path.mjs";

function supportFixture({count="Two",support="columns",deck="deck",head=count,action="shifted",edit=()=>{},plan={}}={}) {
  const story = [
    count+" joints between "+support+" and the "+deck+" failed.",
    "Over the next three weeks, cracks grew.",
    "The loads that those "+head.toLowerCase()+" joints had carried did not disappear.",
    "They "+action+" onto the neighboring joints."
  ];
  const words=story.join(" ").split(" ").map((text,i)=>({text,start:60+i*.5}));
  const video=[{start:0,end:60},...Array.from({length:6},(_,i)=>({id:"s"+i,type:"clip",url:"stock",still:true,
    held:true,start:60+3*i,end:63+3*i})),{start:78,end:180}];
  edit(video);
  const requests=[];
  fitPartViews(video,[{words}],requests,plan);
  return {parts:requests.filter(r=>r.template==="supportPath"),video,words};
}

test("paired interface failures retain the same state across independent cuts and domains",()=>{
  for (const [count,support,deck,n] of [["Two","columns","slab",2],["Three","piers","span",3],["Four","columns","platform",4]]) {
    const {parts,video,words}=supportFixture({count,support,deck});
    assert.equal(parts.length,6);
    assert.equal(templateVariety(video).crowded.length,0);
    for (const {data,at} of parts) {
      assert.equal(data.count,n);
      assert.equal(at-data.offset+data.failed,words.find(w=>w.text==="failed.").start);
      assert.equal(at-data.offset+data.shifted,words.find(w=>w.text==="shifted").start);
      assert.equal(data.inset.value,3);
      assert.match(SUPPORT_PATH.html(data,{width:1280,height:720}),/NOT TO SCALE/);
    }
    assert.deepEqual(fitPartViews(video,[{words}],[]),[]);
    for (const v of video.slice(1,-1)) v.moment.data.offset=0;
    assert.ok(templateVariety(video).crowded.length);
  }
});

test("no linked view from mismatched counts, non-events or protected actions",()=>{
  for (const args of [{head:"Three"},{action:"never shifted"},{action:"might have shifted"},
      {plan:{never:["transfer"]}},{plan:{most:{supportPath:0}}},{support:"girders"}])
    assert.equal(supportFixture(args).parts.length,0);
  for (const guard of [{locked:true},{owner:true},{visualPlan:true},{chart:true},{licence:"Owner"},{transition:"slide"}])
    assert.equal(supportFixture({edit:v=>Object.assign(v[2],guard)}).parts.length,0);
});

test("request time credits a shared receipt only once and exposes the biggest losses",()=>{
  const {summary}=shotFates([],[],{drawingFates:[
    {id:"a",seconds:5,actual:4,fate:"trimmed"},
    {id:"a",seconds:4,actual:4,fate:"drawn"},
    {seconds:8,fate:"refused",why:"hook"},
    {seconds:2,fate:"refused",why:"hook"},
    {fate:"unverified"}
  ]});
  assert.deepEqual(summary.drawingSeconds,{requested:19,credited:4,untimed:1,topLosses:[
    {reason:"hook",seconds:10},{reason:"shared receipt",seconds:4},{reason:"trimmed",seconds:1}
  ]});
});

import { timedStudies } from "../local/draw-rules.mjs";
import { fitStudies } from "./graphics/study-fit.mjs";
import { continuityIssues } from "./graphics/visual-verification.mjs";
import { loadPlaywright } from "./graphics/render-graphic.mjs";

const studyExamples=[
"The original design called for one long rod on each hanger.",
"Under each beam, a nut and a washer hold the beam up on the threaded rod.",
"The rods pass through steel crossbeams that carry the floor.",
"Each link in the chain was a long steel bar, called an eyebar, with a round hole at each end.",
"The deck began to twist, with one side rising while the other fell.",
"Where the water slows down, the soil drops.",
"It holds water because the center, called the core, is made of material that water cannot easily pass through.",
"A gravity dam holds back water mostly by being heavy.",
"The sheer mass of concrete resists the push of the water.",
"A full tank holds an enormous amount of stored energy.",
"Investigators had to work out what the bridge was supposed to be, what it actually was.",
"The team ruled out some popular explanations.",
"It is a list of margins that were too thin, of weights that crept up, and of steel that rusted.",
"It carries its load every second of every day, and it fails when the load becomes greater than what is left.",
"They collected samples of the aircraft.",
"They compared the original drawings with the real structure.",
"They tested the concrete and measured the steel.",
"Investigators used computer models to test the design.",
"The board released its technical findings.",
"The original design did not meet the building codes.",
"The building as built did not follow its own blueprints.",
"The bridge had inadequate margins of safety.",
"It had very little extra strength in reserve.",
"Later changes and additions to the pool deck added weight.",
"One failure causes another, and another, until much more falls than the first piece.",
"It found that vibration from nearby construction was not the cause.",
"The floors in this building were flat concrete slabs, resting directly on columns, with no beams between them.",
"The deck had a waterproofing layer under its surface to keep the water out of the slab.",
"The waterproofing had not been sloped, so rainwater sat on it instead of draining away.",
"And rust takes up more room than steel.",
"Corrosion of the rebar in the concrete weakened it.",
"At those joints, they are connected by large flat steel sheets called gusset plates.",
"Inspection photographs from June two thousand three later showed that some gusset plates were bowed.",
"The main section was a steel truss, a framework of triangles built to carry weight.",
"They tried to unclog the spillway, where the grate and the fish trap were blocked with debris.",
"They put a fish screen across the spillway.",
"For the first time since nineteen sixty-eight, water flowed over the emergency spillway.",
"A spillway at one end carried flood water around the dam.",
"When he got back, the water was still rising at a startling rate.",
"Gas expands enormously as it rises, because the pressure around it falls.",
"The weight of that column of mud pushes back against the pressure in the rock.",
"Then the heavy mud is replaced with lighter seawater.",
"The crew holds them down with heavy drilling mud filling the well.",
"Water poured into the service tunnel through a crack.",
"The pumps removed water from the basement."
]
const studyWords=s=>s.split(" ").map((text,i)=>({text,start:60+i*.42,end:60+i*.42+.35}));
const studyRows=studyExamples.map(s=>timedStudies(studyWords(s))[0]);

test("45 spoken studies preserve labels in the same sentence, with no hypothetical action",()=>{
  assert.equal(new Set(studyRows.map(r=>r.kind)).size,45);
  for(const [i,r] of studyRows.entries()){
    const text=studyExamples[i];
    assert.equal(text,r.text);
    assert.ok(text.toLowerCase().includes(r.label) && text.toLowerCase().includes(r.detail));
    assert.ok(r.at<=r.cue && r.cue<=r.reveal && r.reveal<r.end);
    for(const prefix of ["Imagine that ","This claim was disputed. ","What if ","It might be false. "])
      assert.deepEqual(timedStudies(studyWords(prefix+text)),[]);
    assert.deepEqual(timedStudies(studyWords(text.replace(".","?"))),[]);
  }
  const seal=studyRows.find(r=>r.kind==="seal");
  assert.equal(studyWords(seal.text).find(w=>w.text==="water").start,seal.reveal);
  for (const s of ["No water flowed over the spillway.","The pumps never removed water from the basement.",
      "They found that wind was the cause.","The design met the building codes.","The bridge almost failed.",
      "Water might have entered the service tunnel.","Pressure to finish the project was rising."])
    assert.deepEqual(timedStudies(studyWords(s)),[]);
});

test("studies keep independent cut clocks, guards and join receipts",()=>{
  const words=studyWords("The original design did not meet the building codes.");
  const clips=[{start:0,end:60},...[0,1].map(i=>({id:"v"+i,type:"clip",still:true,url:"stock",held:true,
      start:60+2*i,end:62+2*i})),{start:64,end:150}];
  for(const flag of ["owner","locked","evidence","manual","sequence","visualPlan","chapterTitle","graphic","moment","chip","coldOpen"]){
    const v=structuredClone(clips),req=[];v[2][flag]=true;
    fitPartViews(v,[{words}],req);
    assert.equal(req.filter(x=>x.source==="study").length,0,flag);
  }
  for(const plan of [{never:["studies"]},{never:["code"]},{most:{comparisonStudy:0}}])
    assert.deepEqual(fitStudies(clips,words,plan,99,v=>!!v.id),[]);
  const req=[];
  fitPartViews(clips,[{words}],req);
  assert.equal(req.length,2);
  assert.equal(req[0].data.label,"did not meet");
  assert.equal(req[0].at,req[1].at-req[1].data.offset);
  assert.deepEqual(fitPartViews(clips,[{words}],req),[]);
  const stats={drawingReceipts:clips.map(drawingReceipt)};
  assert.deepEqual(continuityIssues({video:clips},stats),[]);
  stats.drawingReceipts.splice(2,1);
  assert.ok(continuityIssues({video:clips},stats).length);
});

test("all field views draw within the frame, seek backwards and keep negation until spoken",{skip:!loadPlaywright()},async()=>{
  const browser=await loadPlaywright().chromium.launch();
  try{
    const p=await browser.newPage({viewport:{width:640,height:360}});
    const errors=[];p.on("pageerror",e=>errors.push(e.message));
    for (const r of studyRows){
      const d={...r,offset:0,span:r.end-r.at,cue:r.cue-r.at,reveal:r.reveal-r.at};
      const html=MOTION_TEMPLATES[r.family+"Study"].html(d,{width:640,height:360,fps:30,seconds:d.span},true);
      await p.goto("about:blank");
      await p.setContent(html);
      const check=await p.evaluate(()=>{
        const seek=t=>{window.__seek(t);return document.querySelector("#scene")?.innerHTML ?? document.querySelector("canvas").toDataURL()};
        const last=seek(D.span-.01);
        const safe=[...document.querySelectorAll("text")].filter(x=>x.textContent).every(x=>{
          const b=x.getBoundingClientRect();return b.left>20 && b.right<620 && b.top>10 && b.bottom<350;
        });
        const first=seek(0);
        seek(Math.max(0,D.reveal-.05));
        const hidden=D.kind!=="exclude" || ["label","detail"].every(id=>document.getElementById(id).style.opacity==="0");
        return {safe,hidden,reproducible:last===seek(D.span-.01),drawn:first.length>80};
      });
      assert.deepEqual(check,{safe:true,hidden:true,reproducible:true,drawn:true},r.kind);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
});
import { trackDrawings } from "./shot-fates.mjs";
test("track maps and repairs once, and never pay for missing receipts or text",()=>{
  const video=[{type:"card",id:"map",start:50,end:55,map:{lat:26,lon:12}},
    {type:"card",id:"people",start:55,end:60,graphic:{template:"people",data:{value:8}}},
    {type:"card",id:"words",start:60,end:64,graphic:{template:"quote",data:{}}}];
  const requests=[];
  trackDrawings(video,requests,"initial");
  trackDrawings(video,requests,"repair");
  assert.deepEqual(requests.map(r=>r.source),["map","number"]);
  const receipt=drawingReceipt(video[0]);
  const after=[video[0],{...video[1],graphic:null}];
  const rows=drawingFates(requests,after,[receipt]);
  assert.deepEqual(rows.map(r=>r.fate),["drawn","text-only"]);
  const ledger=shotFates([],after,{drawingFates:rows},requests);
  assert.equal(ledger.drawings[0].source,"map");
  assert.equal(ledger.summary.drawingSeconds.credited,5);
  assert.equal(drawingFates(requests,video,[])[0].fate,"unverified");
  assert.equal(drawingFates(requests,[{...video[0],type:"black"}],[])[0].fate,"black");
  assert.equal(drawingFates(requests,[{id:"joined",start:45,end:60}],[])[0].fate,"merged");
});

test("a timed section can wait for a title, never for its first action",()=>{
  const video=[{start:0,end:90,type:"clip"},{start:90,end:93,type:"card",shotType:"title"},{start:93,end:120,type:"clip"}];
  const fit=times=>applyVisualPlan(video,{moments:[{source:"picture-gap",at:92,seconds:5,graphic:{template:"sectionStudy",data:{times}}}]},{source:"written"});
  assert.equal(fit([.7]).placed.length,0);
  assert.deepEqual(fit([1.5]).video[2].graphic.data.times,[.5]);
});

test("gap accounting clips a receipt at scene cuts, with no credit for missing or black time",()=>{
  const video=[
    {id:"v",type:"clip",start:0,end:7,moment:{at:2,seconds:4,template:"span"}},
    {id:"b",type:"black",start:7,end:8},
    {id:"c",type:"card",start:8,end:9,graphic:{template:"document"}}
  ];
  const gaps=[{sc:"a",start:0,end:4},{sc:"b",start:4,end:10}];
  const stats={drawingReceipts:[drawingReceipt(video[0])]};
  const audit=shotFates([],video,stats,[],gaps);
  assert.deepEqual(audit.pictureGaps.map(g=>g.drawn),[2,2]);
  assert.deepEqual(audit.summary.gapSeconds,{scenes:2,drawn:4,unverified:1,other:3,textOnly:1,black:1});
  assert.equal(shotFates([],video,{},[],gaps).summary.gapSeconds.unverified,5);
});

test("a stated inquiry can follow debate, but speculation and a missing agency cannot name one",()=>{
  const line="NIST opened a full technical investigation.";
  const run=prefix=>timedStudies(studyWords(prefix+line));
  assert.equal(run("Both theories had critics. ")[0]?.label,"NIST");
  assert.deepEqual(run("Perhaps both theories had critics. "),[]);
  assert.deepEqual(run("Imagine this. "),[]);
  assert.deepEqual(timedStudies(studyWords("They opened a full technical investigation.")),[]);
});

test("keep the source document, drawing only the later model clause and accounting for lost time",()=>{
  const video=[{start:0,end:60,type:"clip"},{start:60,end:64,type:"clip",docMoment:true},
    {start:64,end:68,type:"clip"},{start:68,end:125,type:"clip"}];
  const plan={moments:[{at:60,seconds:7.8,source:"picture-gap",continuation:{review:64,model:66,end:68},
    graphic:{template:"evidenceStudy",data:{study:true,kind:"sample",cue:.5,reveal:2}}}]};
  const requests=[];
  const cut=applyVisualPlan(video,plan,{source:"written",requests});
  assert.equal(cut.video[1].docMoment,true);
  assert.equal(cut.video[2].graphic.data.kind,"reviewModel");
  assert.equal(cut.video[2].graphic.data.reveal,2);
  assert.equal(requests[0].seconds,7.8);
  for(const protectedShot of [{manual:true},{shotType:"quote",text:'"original"'}]){
    const next=video.map((v,i)=>i===2?{...v,...protectedShot}:v);
    assert.equal(applyVisualPlan(next,plan,{source:"written"}).placed.length,0);
  }
});

test("a share-alike photograph is not the owner's own file, his library still is", async () => {
  const { ownersFile } = await import("./visual-plan.mjs");
  assert.equal(ownersFile({ licence: "Share-alike licence: credit the author and name the licence (owner's 28 Dec decision)." }), false);
  assert.equal(ownersFile({ licence: "Owner's library" }), true);
  assert.equal(ownersFile({}), false);
});

import { beatSplit } from "../engine/src/split-shots.mjs";
import { continueBeatMoments } from "./visual-plan.mjs";

test("a long still keeps one overlay clock through cuts, JSON and independent chunks",()=>{
  const moment={id:"ON-x",at:60.5,seconds:12,template:"onPicture",kind:"labels"};
  const v={id:"x",type:"clip",still:true,url:"image",start:60,end:75,frames:450,moment};
  const cuts=beatSplit([v],{fps:30}).video;
  assert.ok(cuts.length>=3);
  const parts=JSON.parse(JSON.stringify(continueBeatMoments(cuts,30)));
  let frames=0;
  for (const part of parts){
    if(frames>=375) assert.equal(part.moment,undefined);
    else assert.equal(part.moment.sourceFrame??0,Math.max(0,frames-15));
    frames+=part.frames;
  }
  assert.equal(frames,450);
  assert.equal(moment.sourceFrame,undefined);
  assert.deepEqual(continueBeatMoments(structuredClone(parts),30),parts);
});

test("completed overlays stay off and distinct moments sharing a name do not inherit offsets",()=>{
  const moment={at:10,seconds:2,template:"onPicture"};
  const a={start:10,end:14,frames:120,moment};
  const b={start:14,end:18,frames:120,moment,contiguous:true};
  const c={start:18,end:22,frames:120,moment:{...moment,at:18},contiguous:true};
  continueBeatMoments([a,b,c],30);
  assert.equal(b.moment,undefined);
  assert.equal(c.moment.sourceFrame,undefined);
});

test("late machine views require the entire spoken operation, a measured cue and available time",()=>{
  const run=(line,extra={},plan={})=>{
    const v={id:"m",start:60,end:66,url:"photo",type:"clip",still:true,...extra};
    const requests=[];
    fitPartViews([{start:0,end:60},v,{start:66,end:140}], [{words:say(line,60)}], requests,plan);
    return v.graphic;
  };
  const line="The drill pipe had buckled and moved off center.";
  const g=run(line);
  assert.equal(g.data.simulation,"pipe-offset");
  assert.ok(Math.abs(g.data.eventAt-2.4)<.001);
  assert.equal(run(line,{still:false}),undefined);
  assert.equal(run(line,{locked:true}),undefined);
  assert.equal(run(line,{}, {never:["pipe-offset","drillPipe"]}),undefined);
  assert.equal(run("The drill pipe never moved off center."),undefined);
  assert.equal(run("A battery").template,"battery");
  assert.equal(run("Its two control pods had both been wired wrongly."),undefined);
});

test("a device name split across beats belongs only to the continuous picture",()=>{
  const run=(url,word)=>{
    const before={id:"m",scene:"s",start:60,end:64,type:"clip",still:true,url:"rig"};
    const v={id:"m.2",scene:"s",start:64,end:68,type:"clip",contiguous:true,still:true,url};
    fitPartViews([{start:0,end:60},before,v,{start:68,end:140}], [{words:[{text:word,start:63.8},...say("gas separator.",64)]}], []);
    return v.graphic?.template;
  };
  assert.equal(run("rig","mud"),"separator");
  assert.equal(run("boat","mud"),undefined);
  assert.equal(run("rig","mud."),undefined);
});

import { operationCues } from "./graphics/voice-scenes.mjs";

test("well operations anchor the spoken action and require affirmative, timed evidence",()=>{
  const read=text=>operationCues([{words:say(text,60)}]);
  const [depth]=read("It was drilling a well called About, in about five thousand feet of water, about fifty miles off the coast of Louisiana.");
  assert.equal(depth.at,63.2);
  assert.equal(depth.label,"≈5,000 ft");
  const fault="Its two control pods had both been wired wrongly.";
  const battery="In one, the miswiring had drained a battery.";
  assert.equal(read(fault+" "+battery)[0].template,"podDischarge");
  for(const text of [battery,"It is false that "+fault+" "+battery,fault+" A. B. C. "+battery,
    "If the kill line read zero.","The kill line did not read zero.","The gas was rising.",
    "The shear ram could not fully close on the pipe in that position."])
    assert.deepEqual(read(text),[],text);
  assert.deepEqual(operationCues([{words:say("The kill line read zero.").map(w=>({...w,estimated:true}))}]),[]);
});

test("well drawings preserve locks, plans and elapsed action time",()=>{
  const run=(patch={},plan={})=>{
    const shot={id:"operation",type:"clip",url:"bank",start:60,end:66,frames:180,still:true,held:true,...patch};
    fitPartViews([{start:0,end:60},shot,{start:66,end:130}],[{words:say("The kill line read zero.",60)}],[],plan);
    return shot.moment;
  };
  assert.equal(run().template,"lineReading");
  assert.ok(Math.abs(run().data.actionAt-1.6)<.001);
  for(const patch of [{still:false},{locked:true},{owner:true},{end:62}])assert.equal(run(patch),undefined);
  for(const plan of [{never:["lineReading"]},{most:{lineReading:0}}])assert.equal(run({},plan),undefined);
});

test("review and delivery exclude late starts, spent source frames and invalid durations",()=>{
  const shot={id:"a",type:"clip",start:10,end:15,moment:{template:"span",at:12,seconds:5}};
  const req=[{id:"a",template:"span",seconds:5}];
  const receipt=drawingReceipt(shot,undefined,24);
  const fates=r=>drawingFates(req,[shot],[r]);
  assert.equal(receipt.seconds,3);
  assert.equal(fates(receipt)[0].fate,"trimmed");
  assert.deepEqual(drawingReview([shot],{drawingFates:fates(receipt),drawingReceipts:[receipt]},()=>0).sample,[{start:12,end:15}]);
  const tail=drawingReceipt({...shot,moment:{...shot.moment,at:7,sourceFrame:96}},undefined,24);
  assert.equal(tail.seconds,1);
  for(const seconds of [undefined,NaN,0,Infinity,10]) assert.equal(fates({...receipt,seconds})[0].fate,"unverified");
});

test("a script's drawing whose line runs into a designed shot waits for it instead of being dropped", () => {
  const video = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, type: "clip", url: `u${i}`, start: i * 5, end: i * 5 + 5, frames: 150 }));
  Object.assign(video[8], { type: "card", url: null, shotType: "diagram", map: { lat: 1, lon: 2 }, locked: true });
  const words = say("the sand rolls along the bottom", 42);
  const r = applyVisualPlan(video, { moments: [{ quote: "the sand rolls along the bottom", graphic: { template: "mechanism", data: { title: "Sand" } } }] }, { captions: [{ words }] });
  assert.equal(r.placed.length, 1, JSON.stringify(r.left));
  assert.equal(r.placed[0].at, 45);
});
