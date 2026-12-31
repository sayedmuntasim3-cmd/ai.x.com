import test from "node:test";
import assert from "node:assert/strict";
import { openingTitle, OPENING_TITLE } from "../src/opening-title.mjs";
import { filmMotion } from "../src/film-motion.mjs";
import { hookPictureFloor } from "../src/hook-pictures.mjs";

/** A film of picture shots, `len` seconds each, the first three the cold open; a chapter card at 175 s (Johnstown, run 52797326835). */
const film = (len = 4, until = 200) => {
  const video = [];
  for (let s = 0, i = 0; s < until; s += len, i += 1) video.push({ id: `SC${String(i + 1).padStart(4, "0")}-1`, scene: `SC${String(i + 1).padStart(4, "0")}`, start: s, end: s + len, frames: len * 30, type: "clip", url: `https://example.org/${i}.mp4`, sourceIn: 10, ...(s < 12 ? { coldOpen: true } : {}) });
  const ch = video.find((v) => v.start === 176);
  if (ch) Object.assign(ch, { type: "card", url: null, shotType: "title", text: "The dam was finished in 1853." });
  return video;
};
const captions = [{ start: 0.4, end: 4, text: "On May 31st, 1889, 2,209 people died." }, { start: 4.2, end: 19.6, text: "The water came down the valley." }, { start: 20, end: 40, text: "This is how it happened." }];

test("a film whose first title is at 175 s gets a real title card after the cold open, by 40 s, with a sound hit", () => {
  const video = film();
  const sfx = [{ token: "AUTO-BOOM", kind: "hit", start: 60, end: 62 }];
  const before = filmMotion(video, { captions, sfx });
  assert.equal(before.coldOpen.titleAt, 176);
  assert.equal(before.coldOpen.ok, false);
  const r = openingTitle(video, { subject: "Johnstown Flood", captions, sfx, fps: 30 });
  assert.ok(r.placed);
  const card = video.find((v) => v.openingTitle);
  assert.equal(card.type, "card");
  assert.equal(card.shotType, "title");
  assert.equal(card.text, "Johnstown Flood");
  assert.equal(card.url, null);
  assert.ok(card.start >= 12 && card.start <= OPENING_TITLE.by, `title at ${card.start}`);
  // It lands on a cut that starts a sentence, near 0:20, and the shot keeps its place in time: nothing before it moved.
  assert.equal(card.start, 20);
  assert.deepEqual(video.slice(0, 3).map((v) => [v.start, v.url]), [[0, "https://example.org/0.mp4"], [4, "https://example.org/1.mp4"], [8, "https://example.org/2.mp4"]]);
  assert.ok(sfx.some((e) => e.kind === "hit" && e.start === 20));
  const after = filmMotion(video, { captions, sfx });
  assert.equal(after.coldOpen.ok, true, after.misses.join("; "));
  assert.equal(after.coldOpen.titleAt, 20);
  assert.equal(after.coldOpen.titleHit, true);
  // The film still opens on a moving picture in its first second.
  assert.equal(video[0].type, "clip");
  assert.equal(video[0].start, 0);
  // Idempotent: a second run finds the title and changes nothing.
  const again = openingTitle(video, { subject: "Johnstown Flood", captions, sfx, fps: 30 });
  assert.equal(again.placed, null);
  assert.equal(again.already, 20);
  assert.equal(video.filter((v) => v.openingTitle).length, 1);
});

test("a long shot gives the title its first seconds and plays on after it, from where it would have been", () => {
  const video = film(8);
  const total = video.reduce((n, v) => n + v.frames, 0);
  const urls = new Map(video.map((v) => [v.id, v.url]));
  const r = openingTitle(video, { subject: "Challenger", captions: [], sfx: [], fps: 30 });
  assert.ok(r.placed?.split);
  const i = video.findIndex((v) => v.openingTitle);
  const card = video[i], rest = video[i + 1];
  assert.equal(card.end - card.start, OPENING_TITLE.seconds);
  assert.equal(rest.start, card.end);
  assert.equal(rest.id, r.placed.from);
  assert.equal(rest.url, urls.get(r.placed.from));
  assert.equal(rest.sourceIn, 10 + OPENING_TITLE.seconds);
  assert.equal(video.reduce((n, v) => n + v.frames, 0), total, "no frame gained or lost");
});

test("an existing title in the opening is kept; nothing is placed without a subject or a free picture", () => {
  const early = film();
  Object.assign(early[6], { type: "card", url: null, shotType: "title", text: "Key Bridge" });
  assert.equal(openingTitle(early, { subject: "Key Bridge" }).already, 24);
  assert.equal(openingTitle(film(), { subject: "" }).placed, null);
  // Only drawings, owner pictures and numbers after the open: none of them is taken.
  const busy = film().map((v) => (v.start >= 12 && v.start <= 40 ? { ...v, graphic: { template: "mechanism" } } : v));
  const r = openingTitle(busy, { subject: "Teton Dam" });
  assert.equal(r.placed, null);
  assert.match(r.why, /no picture shot/);
  const owner = film().map((v) => (v.start >= 12 && v.start <= 40 ? { ...v, fileHash: "abc" } : v));
  assert.equal(openingTitle(owner, { subject: "Teton Dam" }).placed, null);
});

test("a title moment laid over a picture by the words gives way to the card, and it is the shot preferred", () => {
  const video = film();
  Object.assign(video[8], { moment: { kind: "title", data: { title: "Johnstown" } } });
  const r = openingTitle(video, { subject: "Johnstown", captions });
  assert.equal(r.placed?.at, 32);
  assert.equal(video.filter((v) => v.moment?.kind === "title").length, 0);
});

test("the hook picture floor never turns the title card into a picture", () => {
  const video = [0, 3, 6, 9, 12, 15, 18, 21, 24, 27].map((s, i) => ({ id: `S${i}`, start: s, end: s + 3, type: "card", text: i === 7 ? "Johnstown" : "They came to dance", ...(i === 7 ? { shotType: "title" } : {}) }));
  const photos = Array.from({ length: 20 }, (_, i) => ({ url: `p${i}.jpg`, title: `p${i}` }));
  const r = hookPictureFloor(video, { photos });
  const title = r.video.find((v) => v.id === "S7");
  assert.equal(title.type, "card");
  assert.equal(title.shotType, "title");
  assert.ok(r.changes.length > 0);
});

test("the title names the subject the shot plan wrote, then the film's topic; never the drawings' words or a sentence", async () => {
  const { titleSubject } = await import("../src/opening-title.mjs");
  const lost = [{ id: "SC0005-1", type: "clip", url: "x.jpg", brief: 'R1 title card "Johnstown Flood"', filmTopic: "dam collapse" }];
  assert.equal(titleSubject(lost, { topic: "something else" }), "Johnstown Flood");
  assert.equal(titleSubject([{ id: "A", filmTopic: "dam collapse" }], { topic: "zupona-f1-st-francis-dam-1928-full (2)" }), "St. Francis Dam");
  assert.equal(titleSubject([{ id: "A", filmTopic: "dam collapse" }]), "");
});

test("a plain words card after the open takes the title first (no picture lost); a number card or a drawing never does", () => {
  const video = film();
  Object.assign(video[6], { type: "card", url: null, shotType: "kinetic-type", kinetic: true, text: "Nobody listened." });
  Object.assign(video[4], { type: "card", url: null, shotType: "kinetic-type", kinetic: true, text: "2,209 people died." });
  const pictures = video.filter((v) => v.type === "clip").length;
  const r = openingTitle(video, { subject: "Johnstown Flood", captions, sfx: [] });
  assert.equal(r.placed?.from, video[6].id);
  assert.equal(video[6].shotType, "title");
  assert.equal(video[6].text, "Johnstown Flood");
  assert.equal(video[6].kinetic, undefined);
  assert.equal(video[4].text, "2,209 people died.");
  assert.equal(video.filter((v) => v.type === "clip").length, pictures, "every picture stays");
});
