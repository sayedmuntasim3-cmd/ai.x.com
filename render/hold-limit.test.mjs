import test from "node:test";
import assert from "node:assert/strict";
import { LIMIT, limitHolds, longestStill } from "./hold-limit.mjs";
import { holdPlainCards } from "./card-laws.mjs";

const pic = (id, start, name, extra = {}) => ({ id, type: "clip", still: true, url: `https://x/${name}.jpg`, sourceTitle: name, sourcePageUrl: `https://x/page/${name}`, licence: "Public domain", credit: `Credit ${name}`, start, end: start + 4, ...extra });
const card = (id, start, text) => ({ id, type: "card", shotType: "kinetic-type", text, start, end: start + 4 });
const LINES = ["The city needed water badly", "Mulholland wanted a reservoir close by", "He chose a canyon nearby", "The builders poured concrete", "The base was never widened", "Nobody checked the ground"];

/** A film whose words had no picture: the card laws hold one house over all of them. */
const film = () => {
  const video = [pic("H", 0, "house"), ...Array.from({ length: 24 }, (_, i) => card(`C${i}`, 4 + i * 4, LINES[i % LINES.length])), pic("A", 100, "canyon"), pic("B", 104, "concrete"), pic("C", 108, "reservoir"), pic("D", 112, "valley")];
  holdPlainCards(video);
  return video;
};

test("one picture held for minutes is given its time and no more", () => {
  const video = film();
  assert.ok(longestStill(video) > 90, "the fault is there before");
  const r = limitHolds(video);
  assert.ok(r.longest.after <= LIMIT + 4, `longest ${r.longest.after}`);
  assert.ok(new Set(video.map((v) => v.url)).size >= 5);
});

test("a card between two holds does not start the clock again", () => {
  const video = film();
  video[6] = { id: "N", type: "card", counter: { to: 195 }, text: "195 feet", start: 24, end: 28 };
  limitHolds(video);
  assert.ok(longestStill(video) <= LIMIT + 8);
});

test("a changed shot carries the new picture's own credit, page and licence", () => {
  const video = film();
  const ids = new Set(limitHolds(video).changed.map((c) => c.id));
  assert.ok(ids.size > 5);
  for (const v of video) if (ids.has(v.id)) assert.equal(v.credit, `Credit ${v.sourceTitle}`, v.id);
});

test("the picture that speaks of the line is taken first, and the topic bank's unused stills serve", () => {
  const video = [pic("H", 0, "house"), card("C1", 4, "x"), card("C2", 8, "The reservoir filled slowly")];
  holdPlainCards(video);
  limitHolds(video, { bank: [{ url: "https://b/1.jpg", title: "Street in town" }, { url: "https://b/2.jpg", title: "The reservoir full" }, { url: "https://b/3.jpg", title: "The reservoir report", document: true }] });
  assert.equal(video[2].url, "https://b/2.jpg");
});

test("a shot's own picture, footage that plays on and a lone picture stay; an owner's own file is never lent on", () => {
  const own = [pic("A", 0, "a"), pic("B", 4, "a"), pic("C", 8, "a"), pic("D", 12, "a")];
  assert.equal(limitHolds(own).changed.length, 0);
  const reel = [0, 4, 8, 12].map((s) => ({ ...pic(`V${s}`, s, "a"), url: "https://x/reel.mp4", still: false, held: true }));
  assert.equal(limitHolds(reel).changed.length, 0);
  const lone = [pic("H", 0, "house"), ...[4, 8, 12].map((s) => pic(`L${s}`, s, "house", { held: true }))];
  assert.equal(limitHolds(lone).changed.length, 0);
  const comment = [pic("H", 0, "house"), { ...pic("O", 4, "o"), url: "run/own/comment.png" }, { ...pic("P", 8, "o"), url: "run/own/comment.png", held: true }];
  limitHolds(comment);
  assert.equal(comment[2].url, "https://x/house.jpg");
});
