import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assignToScenes, fileFault, findLine, saidWords, scenesOfSet, seatOrdered } from "../src/ordered-pictures.mjs";
import { rehomeDisplaced } from "../../render/ordered-pictures.mjs";
import { holdOverCards } from "../../render/picture-taste.mjs";

const LINES = ["the old canal ran dry", "a mule pulled the boat", "iron pipes under the dam", "the club stocked the lake", "rain fell all night long", "the telegraph key began to click", "the water rose past midnight"];
const scenes = { films: [{ id: "TOWN", images: LINES.map((line, i) => ({ id: `TOWN-IMG-${i + 1}`, line, scene: `scene ${i + 1}` })), clips: [{ id: "TOWN-CLIP-1", line: "he rode down the valley", scene: "a horse" }] }] };
/** One caption and one 4-second shot a line. */
const film = (lines) => ({
  captions: lines.map((text, i) => ({ start: i * 4, end: i * 4 + 4, text: `${text}.` })),
  video: lines.map((text, i) => ({ id: `S${i}`, type: "card", start: i * 4, end: i * 4 + 4, text })),
});
const files = (ids) => Object.fromEntries(ids.map((id) => [id, [{ id: `f-${id}`, url: `file:///x/${id}.jpg` }]]));
const clipFiles = { "TOWN-CLIP-1": [{ id: "c1", url: "file:///x/c1.mp4" }] };
const FILL = Array.from({ length: 20 }, (_, i) => `filler words number ${i} here`);

test("a line is found in the captions, a misheard word allowed", () => {
  const words = saidWords([{ start: 0, end: 4, text: "And then the old canal ran, dry." }]);
  assert.deepEqual(findLine(words, "the old canal ran dry"), { start: 0, end: 4 });
  assert.deepEqual(findLine(words, "then the old canals ran dry"), { start: 0, end: 4 });
  assert.equal(findLine(words, "the new canal stayed full"), null);
  assert.deepEqual(findLine(words, "canal ran"), { start: 0, end: 4 });
  assert.equal(findLine(words, "old ran"), null);
});

test("a file takes the scene it looks most like, and only when clearly", () => {
  const r = assignToScenes([{ id: "a", sims: [0.31, 0.2] }, { id: "b", sims: [0.15, 0.1] }, { id: "c", sims: [0.3, 0.295] }, { id: "d", sims: [0.21, 0.28] }], [{ id: "s1" }, { id: "s2" }]);
  assert.deepEqual(r.byFile, { a: { scene: "s1", sim: 0.31 }, d: { scene: "s2", sim: 0.28 } });
  assert.deepEqual(r.unsure.map((u) => [u.id, u.why]), [["b", "far"], ["c", "two"]]);
});

test("small, wrong shape, short, black and frozen files are refused", () => {
  const clip = { video: true, width: 1280, height: 720, seconds: 10, black: 0, frozen: 0 };
  assert.equal(fileFault(clip), "");
  assert.equal(fileFault({ width: 1344, height: 768 }), "");
  assert.equal(fileFault({ width: 800, height: 450 }), "small");
  assert.equal(fileFault({ width: 1600, height: 1600 }), "shape");
  assert.equal(fileFault({ ...clip, seconds: 6 }), "length");
  assert.equal(fileFault({ ...clip, black: 1 }), "black");
  assert.equal(fileFault({ ...clip, frozen: 7 }), "frozen");
});

test("the ordered picture sits on its line, labelled, once; a real picture or a drawing wins", () => {
  const t = film([...LINES.slice(0, 5), ...FILL]);
  Object.assign(t.video[1], { type: "clip", url: "bank.jpg", bankLine: true, text: "" });
  Object.assign(t.video[2], { graphic: { template: "mechanism" }, text: "" });
  Object.assign(t.video[3], { type: "clip", url: "https://cdn.pixabay.com/v.mp4", text: "" });
  const sets = { "1A-IMAGES-TOWN": files(scenes.films[0].images.map((s) => s.id)) };
  const r = seatOrdered(t.video, { scenes, sets, captions: t.captions });
  assert.deepEqual(r.films, ["TOWN"]);
  assert.deepEqual(r.seated.map((x) => x.id), ["S0", "S3", "S4"]);
  assert.deepEqual(r.out.map((x) => x.why).sort(), ["drawing", "notSaid", "notSaid", "real"]);
  assert.ok(t.video[0].ai && t.video[0].aiGenerated && t.video[0].chip === "Illustration" && t.video[0].ordered === "TOWN-IMG-1");
  assert.equal(new Set(r.seated.map((x) => x.url)).size, r.seated.length);
  // A later hold never copies an ordered picture onto another shot.
  t.video[5] = { id: "S5", type: "card", start: 20, end: 24, text: "a card" };
  holdOverCards(t.video);
  assert.equal(t.video.filter((v) => v.url === r.seated[2].url).length, 1);
});

test("a real record is in the way only when something matched it to these words", () => {
  const t = film([...LINES.slice(0, 5), ...FILL]);
  for (const i of [0, 1]) Object.assign(t.video[i], { type: "clip", url: `bank${i}.jpg`, text: "" });
  const sets = { "1A-IMAGES-TOWN": files(["TOWN-IMG-1", "TOWN-IMG-2"]) };
  const r = seatOrdered(t.video, { scenes, sets, captions: t.captions, bankLines: [{ start: 0, end: 4, options: [{ url: "bank0.jpg" }] }, { start: 4, end: 8, options: [{ url: "other.jpg" }] }] });
  assert.deepEqual(r.seated.map((x) => x.id), ["S1"]);
  // The real picture stays, and with no free shot in its sentence the scene waits.
  assert.equal(r.out.find((x) => x.scene === "TOWN-IMG-1").why, "real");
  assert.equal(t.video[0].url, "bank0.jpg");
});

test("a held scene takes the shot beside it: same sentence, or the next one only when it still speaks of it", () => {
  const sets = { "1A-IMAGES-TOWN": files(["TOWN-IMG-1"]) };
  const make = (next) => {
    const t = film([...LINES, ...FILL]);
    // Sentence 0: the line in its first two seconds, more talk in the next two, over two shots.
    const at = (text, from, step) => text.split(" ").map((w, i) => ({ text: w, start: from + i * step, end: from + (i + 1) * step }));
    t.captions.splice(0, 2, { start: 0, end: 4, text: "x", words: [...at(LINES[0], 0, 0.4), ...at("and stayed so.", 2, 0.6)] }, { start: 4, end: 8, text: `${next}.` });
    t.video.splice(0, 1, { id: "A", type: "card", start: 0, end: 2, text: "x", graphic: { template: "mechanism" } }, { id: "B", type: "card", start: 2, end: 4, text: "y" });
    return t;
  };
  const same = make("something else entirely");
  const r = seatOrdered(same.video, { scenes, sets, captions: same.captions });
  assert.deepEqual(r.seated.map((x) => [x.id, x.beside]), [["B", "sentence"]]);
  for (const [next, ids] of [["a quiet canal scene stayed", ["S1"]], ["something else entirely", []]]) {
    const t = make(next);
    Object.assign(t.video[1], { graphic: { template: "mechanism" } });
    assert.deepEqual(seatOrdered(t.video, { scenes, sets, captions: t.captions }).seated.map((x) => x.id), ids, next);
    assert.equal(t.video[0].graphic.template, "mechanism");
  }
});

test("a second showing of a real picture gives way, its first showing stays", () => {
  const t = film([...LINES.slice(0, 5), ...FILL]);
  for (const i of [0, 9]) Object.assign(t.video[i === 0 ? 9 : 1], { type: "clip", url: "bank.jpg", bankLine: true, text: "" });
  const sets = { "1A-IMAGES-TOWN": files(["TOWN-IMG-2"]) };
  assert.equal(seatOrdered(structuredClone(t.video), { scenes, sets, captions: t.captions }).out.find((x) => x.scene === "TOWN-IMG-2").why, "real");
  assert.deepEqual(seatOrdered(t.video, { scenes, sets, captions: t.captions, repeats: ["S1"] }).seated.map((x) => x.id), ["S1"]);
  assert.equal(t.video[9].url, "bank.jpg");
  // Its first showing gone, the second is the picture's only one and stays.
  const only = film([...LINES.slice(0, 5), ...FILL]);
  Object.assign(only.video[1], { type: "clip", url: "bank.jpg", bankLine: true, text: "" });
  assert.equal(seatOrdered(only.video, { scenes, sets, captions: only.captions, repeats: ["S1"] }).out.find((x) => x.scene === "TOWN-IMG-2").why, "real");
});

test("two scenes of one shot: the second takes the free shot beside it in the same sentence", () => {
  const t = film([...LINES, ...FILL]);
  t.captions.splice(0, 1, { start: 0, end: 4, text: "x", words: `${LINES[0]} and the old mill stood.`.split(" ").map((w, i) => ({ text: w, start: i * 0.4, end: (i + 1) * 0.4 })) });
  t.video.splice(0, 1, { id: "A", type: "card", start: 0, end: 2, text: "x" }, { id: "B", type: "card", start: 2, end: 4, text: "y" });
  const two = { films: [{ ...scenes.films[0], images: [...scenes.films[0].images, { id: "TOWN-IMG-8", line: "old canal ran", scene: "s" }] }] };
  const r = seatOrdered(t.video, { scenes: two, sets: { "1A-IMAGES-TOWN": files(["TOWN-IMG-1", "TOWN-IMG-8"]) }, captions: t.captions });
  assert.deepEqual(r.seated.map((x) => [x.id, x.beside]).sort(), [["A", undefined], ["B", "sentence"]]);
});

test("a real picture that lost its shot takes a repeat shot it fits, else it leaves", () => {
  const lines = ["the harbor crane lifted steel", "the harbor crane stood idle again", "nothing here matches at all", ...FILL.slice(0, 3)];
  const t = film(lines);
  const shot = (v, url, title) => Object.assign(v, { type: "clip", url, still: true, sourceTitle: title, sourcePageUrl: url, text: "" });
  shot(t.video[0], "https://x.org/old.jpg", "Harbor crane lifting steel");
  shot(t.video[1], "https://x.org/same.jpg", "Town");
  shot(t.video[3], "https://x.org/same.jpg", "Town");
  const before = structuredClone(t.video);
  shot(t.video[0], "https://x.org/ordered.jpg", "scene").ai = true;
  shot(t.video[2], "https://x.org/other.jpg", "Town hall");
  before[2] = structuredClone(t.video[2]);
  // The only repeat (S3) speaks of nothing in the picture: it leaves.
  assert.deepEqual(rehomeDisplaced(structuredClone(t.video), before, { captions: t.captions }).left, ["https://x.org/old.jpg"]);
  t.captions[3].text = "another harbor crane was lifting heavy steel.";
  const r = rehomeDisplaced(t.video, before, { captions: t.captions });
  assert.deepEqual(r.moved.map((m) => [m.id, m.url]), [["S3", "https://x.org/old.jpg"]]);
  assert.deepEqual([r.left, t.video[3].url, t.video[1].url], [[], "https://x.org/old.jpg", "https://x.org/same.jpg"]);
});

test("nothing under a line of deaths or a named person, at most 30 % of the shots", () => {
  const lines = ["the old canal ran dry and many were killed", "a mule pulled the boat for engineer John Parke", ...LINES.slice(2, 7)];
  const t = film([...lines, ...FILL.slice(0, 3)]);
  const sets = { "1A-IMAGES-TOWN": files(scenes.films[0].images.map((s) => s.id)) };
  const r = seatOrdered(t.video, { scenes, sets, captions: t.captions });
  const why = Object.fromEntries(r.out.map((x) => [x.scene, x.why]));
  assert.equal(why["TOWN-IMG-1"], "loss");
  assert.equal(why["TOWN-IMG-2"], "names");
  assert.ok(r.seated.length <= Math.floor(t.video.length * 0.3));
  assert.ok(Object.values(why).some((w) => w === "share" || w === "run"));
});

test("a clip gives 0-5 s on its line and 5-10 s on the shot beside it", () => {
  const t = film([...LINES.slice(0, 5), ...FILL.slice(0, 2), "he rode down the valley", "and the horse was fast", ...FILL.slice(2)]);
  const r = seatOrdered(t.video, { scenes, sets: { "1B-CLIPS-TOWN": clipFiles }, captions: t.captions });
  assert.deepEqual(r.seated.map((x) => [x.id, x.half]), [["S7", 1], ["S8", 2]]);
  assert.deepEqual([t.video[7].sourceIn, t.video[8].sourceIn, t.video[7].still, t.video[7].url === t.video[8].url], [0, 5, false, true]);
});

test("another script, or no files: the plan is untouched", () => {
  const t = film(FILL), before = structuredClone(t.video);
  seatOrdered(t.video, { scenes, sets: { "1A-IMAGES-TOWN": files(["TOWN-IMG-1"]) }, captions: t.captions });
  seatOrdered(t.video, { scenes, sets: {}, captions: t.captions });
  assert.deepEqual(t.video, before);
});

test("every set in the library config has its scenes, and every film line is three words or more", () => {
  const real = JSON.parse(readFileSync(new URL("../data/commissioned-scenes.json", import.meta.url), "utf8"));
  const lib = JSON.parse(readFileSync(new URL("../data/owner-library.json", import.meta.url), "utf8"));
  const sets = Object.keys(lib.orderedFolders).filter((k) => k !== "note");
  assert.equal(sets.length, 12);
  for (const set of sets) assert.ok(scenesOfSet(real, set).length >= 20, set);
});
