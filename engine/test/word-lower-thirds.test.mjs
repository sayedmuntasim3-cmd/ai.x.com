import assert from "node:assert/strict";
import test from "node:test";
import { namedMoments, namedPlaceMaps, wordLowerThirds, planWordMatches, snapShotsToWords, wordPictureMatch, wordsUnderShots } from "../src/word-lower-thirds.mjs";

const words = [
  { start: 0, end: 0.3, text: "The" }, { start: 0.3, end: 0.6, text: "walkways" }, { start: 0.6, end: 0.9, text: "fell." },
  { start: 1.2, end: 1.5, text: "In" }, { start: 1.5, end: 1.9, text: "Kansas" }, { start: 1.9, end: 2.2, text: "City" },
  { start: 2.6, end: 3, text: "114" }, { start: 3, end: 3.3, text: "died." },
];

const video = [
  { id: "S1-1", scene: "S1", type: "clip", url: "https://x/1.jpg", start: 0, end: 1.05, frames: 32, brief: "walkway in a hotel atrium", chip: "", title: "" },
  { id: "S1-2", scene: "S1", type: "clip", url: "https://x/2.jpg", start: 1.05, end: 2.5, frames: 43, brief: "kansas city skyline", chip: "", title: "" },
  { id: "S1-3", scene: "S1", type: "clip", url: "https://x/3.jpg", start: 2.5, end: 3.6, frames: 33, brief: "empty lobby", chip: "", title: "" },
];

test("a cut inside a word moves back to that word, and the frames move between the two shots", () => {
  const r = snapShotsToWords(video, words, 30);
  const second = r.video[1];
  assert.equal(second.start, 1.5, "the cut goes to the word the picture is about ('Kansas')");
  assert.equal(r.video[0].end, 1.5);
  
  
  const total = r.video.reduce((n, v) => n + v.frames, 0);
  assert.equal(total, 32 + 43 + 33, "the scene keeps every frame");
});

test("a cut the writer timed by hand, or onto another scene, keeps its place", () => {
  const timed = video.map((v, i) => (i === 1 ? { ...v, timed: true } : v));
  assert.equal(snapShotsToWords(timed, words, 30).video[1].start, 1.05);
  const other = video.map((v, i) => (i === 1 ? { ...v, scene: "S2" } : v));
  assert.equal(snapShotsToWords(other, words, 30).video[1].start, 1.05);
});

test("the words under a shot are the words spoken in it", () => {
  assert.deepEqual(wordsUnderShots(video, words).map((ws) => ws.map((w) => w.text)), [["The", "walkways", "fell."], ["In", "Kansas", "City"], ["114", "died."]]);
});

test("the match counts a picture whose own record shares a word with its shot, and the gate floor is 80%", () => {
  const m = wordPictureMatch(video, words);
  assert.equal(m.shots, 3);
  assert.equal(m.matched, 2, "the walkway and skyline briefs share a word; the empty lobby does not");
  assert.equal(m.share, 66.7);
  assert.equal(m.floor, 80);
  assert.equal(m.ok, false);
  assert.deepEqual(m.misses.map((x) => x.id), ["S1-3"]);
});

test("C3 plans the cut, the lower-third at a named place and the number, and measures the result", () => {
  // The label needs a picture that names it (pictureNames).
  const plan = planWordMatches(video.map((v, i) => (i === 1 ? { ...v, sourceTitle: `${v.sourceTitle ?? ""} Kansas City` } : v)), words, { fps: 30 });
  assert.ok(plan.moved >= 1, `${plan.moved} cuts moved onto their word`);
  assert.deepEqual(plan.thirds.map((t) => t.text), ["Kansas City", "114 died"]);
  assert.ok(["person", "place"].includes(plan.thirds[0].kind), plan.thirds[0].kind);
  assert.equal(plan.thirds[1].kind, "number");
  assert.equal(plan.video[1].title, "Kansas City");
  assert.equal(plan.match.shots, 3);
  const mapPoint = { lat: 39.08, lon: -94.58, label: "Kansas City" };
  const mapped = planWordMatches([
    { id: "C1", scene: "S1", type: "card", start: 0, end: 2, frames: 60, text: "Kansas City", chip: "", title: "" },
  ], words, { mapPoint });
  assert.equal(mapped.maps.length, 1);
  assert.deepEqual(mapped.video[0].map, mapPoint);
});

test("namedPlaceMaps: a plain card that says a place gets its map; at most twice, 45 s apart; a drawing keeps its drawing", () => {
  const W = (t, at) => ({ start: at, end: at + 0.4, text: t });
  const words = [W("in", 1), W("Jeddah", 1.5), W("Jeddah", 11), W("Jeddah", 51), W("Jeddah", 101), W("Jeddah", 151), W("Dubai", 201)];
  const card = (id, s) => ({ id, type: "card", text: "x", start: s, end: s + 4 });
  const video = [card("a", 0), card("b", 10), card("c", 50), { ...card("d", 100), graphic: { template: "mechanism" } }, card("e", 150), card("f", 200), { id: "g", type: "clip", url: "u", start: 210, end: 214 }];
  const pts = [{ name: "Jeddah", label: "Jeddah", lat: 21.49, lon: 39.19 }, { name: "Dubai", label: "Dubai", lat: 25.08, lon: 55.31 }];
  const r = namedPlaceMaps(video, words, pts);
  assert.deepEqual(r.maps.map((m) => m.id), ["a", "c", "f"], "Jeddah at 0 and 50 (10 s is too close, the third is over the cap), Dubai at 200");
  assert.equal(r.video[3].map, undefined, "the mechanism card keeps its drawing");
  assert.deepEqual(namedPlaceMaps(video, words, []).maps, []);
});

test("namedPlaceMaps: the first time a place is said over a picture of 3 s or more, that shot becomes its globe fly-in (Dec 19)", () => {
  const W = (t, at) => ({ start: at, end: at + 0.4, text: t });
  const words = [W("the", 0.5), W("Johnstown", 1), W("valley", 2), W("Johnstown", 30)];
  const clip = (id, s, e) => ({ id, type: "clip", url: `u-${id}`, sourceTitle: "dam", licence: "PD", start: s, end: e });
  const r = namedPlaceMaps([clip("a", 0, 4), clip("b", 29, 31)], words, [{ name: "Johnstown", label: "Johnstown, Pennsylvania", lat: 40.33, lon: -78.92 }]);
  assert.deepEqual(r.maps.map((m) => m.id), ["a"]);
  assert.equal(r.video[0].type, "card");
  assert.equal(r.video[0].url, null);
  assert.deepEqual(r.video[0].map, { lat: 40.33, lon: -78.92, label: "Johnstown, Pennsylvania" });
  assert.equal(r.video[1].type, "clip", "the second mention keeps its picture");
  assert.equal(namedPlaceMaps([clip("a", 0, 2)], words, [{ name: "Johnstown", lat: 40.33, lon: -78.92 }]).maps.length, 0, "a 2 s shot is too short for the fly-in");
});

test("namedPlaceMaps: real archive film of the event keeps its place; one map at a time; a town's map names its region (Dec 21)", () => {
  const W = (t, at) => ({ start: at, end: at + 0.4, text: t });
  const words = [W("Wilford", 1), W("Sugar", 6), W("City", 6.5), W("Rexburg", 11), W("Rexburg", 40)];
  const clip = (id, s, e, extra = {}) => ({ id, type: "clip", url: `https://pixabay.com/${id}.mp4`, start: s, end: e, ...extra });
  const film = clip("a", 0, 5, { url: "https://archive.org/download/teton/teton.mp4" });
  const pts = [{ name: "Wilford", lat: 43.92, lon: -111.68, context: "Idaho" }, { name: "Sugar City", lat: 43.87, lon: -111.75 }, { name: "Rexburg", lat: 43.83, lon: -111.79 }];
  const r = namedPlaceMaps([film, clip("b", 5, 9), clip("c", 10, 14), clip("d", 39, 43)], words, pts);
  assert.equal(r.video[0].type, "clip", "the 1976 film stays");
  assert.deepEqual(r.maps.map((m) => m.id), ["b", "d"], "Sugar City at 5 s; Rexburg waits until 39 s, 20 s after the last map");
  assert.equal(r.video[1].map.context, undefined);
  const w = namedPlaceMaps([clip("x", 0, 5)], words, pts);
  assert.deepEqual(w.video[0].map, { lat: 43.92, lon: -111.68, label: "Wilford", context: "Idaho" });
});

test("namedPlaceMaps: a shot longer than the film's longest-shot limit never becomes a map; the place waits for its next shot", () => {
  const W = (t, at) => ({ start: at, end: at + 0.4, text: t });
  const clip = (id, s, e) => ({ id, type: "clip", url: `https://pixabay.com/${id}.mp4`, start: s, end: e });
  // The Teton film of run 51138636404 was held: its Teton Dam map ran 7.6 s (limit 6 s).
  const r = namedPlaceMaps([clip("long", 0, 7.6), clip("next", 30, 35)], [W("Teton", 1), W("Dam", 1.4), W("Teton", 31), W("Dam", 31.4)], [{ name: "Teton Dam", lat: 43.91, lon: -111.54 }]);
  assert.deepEqual(r.maps.map((m) => m.id), ["next"]);
  // Beside a map the plan already has, no second one: the two would merge into one long card.
  const planned = { id: "crew", type: "card", start: 35, end: 39, map: { lat: 43.91, lon: -111.54, label: "Teton Dam" } };
  assert.deepEqual(namedPlaceMaps([clip("next", 30, 35), planned], [W("Teton", 31), W("Dam", 31.4)], [{ name: "Teton Dam", lat: 43.91, lon: -111.54 }]).maps, []);
});

test("a lower-third is readable on its own: names, dates and counted numbers, never the word that opens a sentence", () => {
  const say = (text) => text.split(" ").map((t, i) => ({ start: i, end: i + 0.8, text: t }));
  const read = (text) => namedMoments(say(text)).map((m) => m.text);
  assert.deepEqual(read("It broke. And by noon the water came. So they ran."), []);
  assert.deepEqual(read("On Saturday, June 5th, 1976, a crew saw water."), ["June 5, 1976"]);
  assert.deepEqual(read("It fell on June 5 1976."), ["June 5, 1976"]);
  assert.deepEqual(read("At 11.55 in the morning, the crest sagged."), ["11:55 a.m."]);
  assert.deepEqual(read("About 80 billion gallons left. Then 11 of them stayed."), ["80 billion gallons"]);
  assert.deepEqual(read("They studied the Geology. The Bureau of Reclamation built it near Idaho Falls."), ["Geology", "Bureau of Reclamation", "Idaho Falls"]);
});

test("a name is shown once in a film, and the sentence's first word is known from the shot before", () => {
  const say = "the Teton Dam broke. Water ran on. The Teton Dam was new".split(" ").map((t, i) => ({ start: i, end: i + 0.8, text: t }));
  const clip = (id, start, end) => ({ id, type: "clip", url: "u", sourceTitle: "Teton Dam, Idaho", start, end });
  const r = wordLowerThirds([clip("a", 0, 4), clip("b", 4, 7), clip("c", 7, 12)], say);
  assert.deepEqual(r.thirds.map((t) => [t.id, t.text]), [["a", "Teton Dam"]]);
});

test("the film's own map needs the place's name, is shown a few times at most, and never labels itself with a search", async () => {
  const { placeMaps } = await import("../src/word-lower-thirds.mjs");
  const lines = ["the river rose", "Old River held", "Old River again", "Old River once more", "Old River still", "Old River yet"];
  const video = lines.map((_, i) => ({ id: `c${i}`, type: "card", start: i * 70, end: i * 70 + 4 }));
  const words = lines.flatMap((line, i) => line.split(" ").map((text, j) => ({ text, start: i * 70 + j, end: i * 70 + j + 0.5 })));
  const r = placeMaps(video, words, { lat: 31, lon: -91, label: "Old River Control Structure 1973 flood" });
  assert.deepEqual(r.maps.map((m) => m.id), ["c1", "c2", "c3"]);
  assert.equal(r.video[1].map.label, "Old River Control Structure");
  assert.equal(r.video[0].map, undefined);
});

test("a name is written only over a picture that shows it: no \"Hoover Dam\" over the St. Francis Dam", async () => {
  const { pictureNames, dropFalseThirds, wordLowerThirds: thirds } = await import("../src/word-lower-thirds.mjs");
  const on = (text, kind, sourceTitle) => pictureNames({ text, kind }, { sourceTitle });
  assert.equal(on("Hoover Dam", "person", "The St. Francis Dam"), false);
  assert.equal(on("Pacific Ocean", "place", "A street in Santa Paula after the flood"), false);
  assert.equal(on("St. Francis Dam", "place", "Remains of the Saint Francis Dam"), true);
  assert.equal(on("William Mulholland", "person", "Mulholland reading, 1913"), true);
  assert.equal(on("William Mulholland", "person", "The St. Francis Dam"), false);
  assert.equal(on("March 12, 1928", "date", "A street"), true);
  const say = "we look at Hoover Dam today and Hoover Dam held".split(" ").map((text, i) => ({ text, start: i, end: i + 0.8 }));
  const r = thirds([{ id: "a", type: "clip", url: "x", sourceTitle: "The St. Francis Dam", start: 0, end: 6 }, { id: "b", type: "clip", url: "y", sourceTitle: "Hoover Dam under construction", start: 6, end: 11 }], say);
  assert.deepEqual(r.thirds.map((t) => [t.id, t.text]), [["b", "Hoover Dam"]], "the name waits for its own picture");
  r.video[1].sourceTitle = "The St. Francis Dam";
  r.video[0].title = "Chapter one";
  assert.deepEqual(dropFalseThirds(r.video), ["b: Hoover Dam"]);
  assert.deepEqual(r.video.map((v) => v.title), ["Chapter one", ""]);
});

test("the dot of \"St.\" or an initial does not end a name", async () => {
  const { namedMoments: named } = await import("../src/word-lower-thirds.mjs");
  const say = (t) => t.split(" ").map((text, i) => ({ text, start: i, end: i + 0.8 }));
  assert.deepEqual(named(say("they built the St. Francis Dam here")).map((m) => m.text), ["St. Francis Dam"]);
  assert.deepEqual(named(say("the geologist J. David Rogers said so")).map((m) => m.text), ["J. David Rogers"]);
  assert.deepEqual(named(say("he asked J. about it")).map((m) => m.text), []);
});

test("wordPictureMatch: the plan's brief is no record of a picture that has its own title", () => {
  const video = [{ id: "a", type: "clip", url: "u", start: 0, end: 2, sourceTitle: "Boats on the sea", brief: "the shipyard in Korea" }];
  const words = [{ start: 0, end: 1, text: "shipyard" }];
  assert.equal(wordPictureMatch(video, words).matched, 0);
  assert.equal(wordPictureMatch([{ ...video[0], sourceTitle: "Korean shipyard" }], words).matched, 1);
});
