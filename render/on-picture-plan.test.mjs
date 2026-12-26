import test from "node:test";
import assert from "node:assert/strict";
import { isReading, cardFigure, putOnPictures, slideLabels, wordHeardAt, MAX_LABEL_SETS, MAX_NUMBER_CARDS } from "./on-picture-plan.mjs";

const card = (id, start, template, data, more = {}) => ({ id, scene: "S1", type: "card", start, end: start + 5, frames: 150, said: "", graphic: { template, data }, ...more });
const photo = (id, start, more = {}) => ({ id, scene: "S1", type: "clip", url: `https://upload.wikimedia.org/${id}.jpg`, sourceTitle: `Photo of the site ${id}`, start, end: start + 5, frames: 150, still: true, ...more });
const hold = (v, d) => { v.url = d.url; v.sourceTitle = d.sourceTitle; };
const said = (...lines) => lines.map(([start, text]) => ({ start, end: start + 3, text, words: text.split(" ").map((w, i) => ({ text: w, start: start + i * 0.4 })) }));

test("a dial needs a figure and a unit", () => {
  assert.equal(isReading({ text: "Not reliable", label: "Cutting this pipe" }), false);
  assert.equal(isReading({ text: "9:00", label: "Start" }), false);
  assert.equal(isReading({ text: "About 90", label: "Miles an hour" }), true);
  assert.equal(isReading({ text: "1,400 psi", label: "Drill pipe" }), true);
});

test("a wordy dial becomes one label on its subject's picture; a dial with one reading keeps only that dial", () => {
  const video = [photo("a", 0, { sourceTitle: "Emergency shear ram on the deck" }), card("g", 5, "gauges", { items: [{ label: "Emergency test", value: 0, text: "Not required" }] }), photo("b", 10), card("m", 15, "gauges", { items: [{ label: "Drill pipe", value: 0.5, text: "1,400 psi" }, { label: "Kill line", value: 0, text: "Zero" }] })];
  putOnPictures(video, { hold, captions: said([5, "An emergency test was not required."]) });
  assert.equal(video[1].graphic, undefined);
  assert.deepEqual(video[1].moment.data.items.map((i) => i.text), ["Emergency test: Not required"]);
  assert.equal(video[1].moment.data.title, undefined);
  assert.equal(video[3].graphic.data.items.length, 1);
});

test("labels about a fault: only on a picture naming the thing, never over people, only when heard", () => {
  const data = { items: [{ label: "Heavy mud", held: false }, { label: "Cement", held: true }, { label: "Seals", held: true }] };
  const captions = said([5, "Without the heavy mud only cement and seals hold."]);
  const run = (title) => { const video = [photo("a", 0, { sourceTitle: title }), card("b", 5, "barriers", data)]; putOnPictures(video, { hold, captions, subject: ["Horizon"] }); return video[1]; };
  const good = run("Mixing drilling mud");
  assert.equal(good.moment.data.items.length, 2, "never more than two");
  assert.equal(good.moment.data.items[0].at, undefined, "no pointer without a known place");
  assert.equal(run("Horizon at the well site").moment, undefined, "the film's topic is not the card's subject");
  assert.equal(run("Officers inspect the mud").moment, undefined);
  assert.equal(run("Mud on the beach, pixabay", ).type, "clip");
  const silent = [photo("a", 0, { sourceTitle: "Mixing drilling mud" }), card("b", 5, "barriers", data)];
  putOnPictures(silent, { hold, captions: said([5, "Nothing of the kind is spoken."]) });
  assert.equal(silent[1].moment, undefined);
  const none = [card("b", 0, "barriers", data)];
  assert.deepEqual(putOnPictures(none, { hold, captions }).kept, ["b"], "no picture at all: the card stays");
});

test("a label arrives on its spoken word", () => {
  assert.equal(wordHeardAt("They said: safe", { start: 10, end: 15 }, said([9.2, "so they said it was safe"])), 0);
  assert.equal(wordHeardAt("Lawsuit", { start: 10, end: 15 }, said([11, "a lawsuit"])), 1.4);
  assert.equal(wordHeardAt("Lawsuit", { start: 10, end: 15 }, said([20, "a lawsuit"])), null);
});

test("at most eight label sets, never two within a minute", () => {
  const video = [], captions = [];
  for (let i = 0; i < 30; i += 1) { video.push(photo(`p${i}`, i * 40, { sourceTitle: "The relief well" }), card(`l${i}`, i * 40 + 5, "links", { from: "Plan", to: ["Relief well"] })); captions.push(...said([i * 40 + 5, "a relief well"])); }
  putOnPictures(video, { hold, captions });
  const at = video.filter((v) => v.moment).map((v) => v.start);
  assert.equal(at.length, MAX_LABEL_SETS);
  assert.ok(at.every((t, i) => !i || t - at[i - 1] >= 60));
});

test("a bank picture whose title names the card is preferred to the neighbour", () => {
  const video = [photo("a", 0), card("b", 5, "barriers", { items: [{ label: "Cement", held: false }, { label: "Casing seal", held: true }] })];
  putOnPictures(video, { hold, captions: said([5, "cement and casing seal"]), bank: [{ url: "https://x.org/seal.jpg", title: "Cement and casing seal on the rig floor" }] });
  assert.equal(video[1].url, "https://x.org/seal.jpg");
  assert.deepEqual(video[1].moment.data.items.map((i) => i.state), ["bad", "ok"]);
});

test("a numbered step loses its number, a date keeps it", () => {
  assert.deepEqual(slideLabels({ template: "timeline", data: { items: [{ year: "1", label: "Close valves" }, { year: "1971", label: "Lawsuit" }] } }).items, [{ text: "Close valves" }, { text: "1971 · Lawsuit" }]);
});

test("the same figure or quote never stands on two cards in a row", () => {
  assert.equal(cardFigure({ template: "kinetic", data: { text: "1.8 million gallons" } }).key, cardFigure({ template: "callout", data: { value: 1800000 } }).key);
  const video = [photo("a", 0), card("k", 5, "kinetic", { text: "100,000 people" }), card("c", 10, "callout", { value: 100000, text: "people" }), photo("b", 15),
    card("q", 40, "quote", { quote: "Water is coming through in monumental amounts." }), card("r", 45, "quote", { quote: "The north side is caving in, water is coming through in monumental amounts" })];
  const r = putOnPictures(video, { hold });
  assert.deepEqual(r.repeats, ["k", "r"]);
  assert.equal(video[1].moment, undefined);
  assert.equal(video[2].type, "card");
});

test("at most five full-screen number cards, the strongest stake kept", () => {
  const video = [];
  for (let i = 0; i < 8; i += 1) video.push(photo(`p${i}`, i * 30 + 50), card(`n${i}`, i * 30 + 55, "span", { value: i + 2, text: "weeks" }));
  video.push(photo("z", 400), card("dead", 405, "people", { value: 11, text: "men killed" }));
  const r = putOnPictures(video, { hold });
  assert.equal(video.filter((v) => v.type === "card").length, MAX_NUMBER_CARDS);
  assert.equal(video.at(-1).type, "card");
  assert.equal(r.numbers.length, 4);
  assert.equal(video.find((v) => v.id === r.numbers[0]).moment.data.note, "weeks");
});

test("a drawn size keeps its place among the five", () => {
  const video = [photo("p", 0)];
  for (let i = 0; i < 6; i += 1) video.push(card(`d${i}`, 30 * i + 50, "people", { value: 10 + i, text: "men killed" }), photo(`q${i}`, 30 * i + 55));
  video.push(card("size", 400, "toscale", { feet: 661, text: "long" }));
  putOnPictures(video, { hold });
  assert.equal(video.at(-1).type, "card");
});

test("a bound or rounded quantity survives the real kinetic-to-picture label", () => {
  for (const [text, number, note, key] of [
    ["more than 88 miles", "more than 88", "miles", "88"],
    ["about 400 million dollars", "about 400 million", "dollars", "400000000"],
    ["more than 1 million hours", "more than 1 million", "hours", "1000000"],
    ["about 40 and 60 gallons a minute", "about 40", "and 60 gallons a minute", "40&60"],
  ]) assert.deepEqual(cardFigure({ template: "kinetic", data: { text } }), { number, note, key });
});


test("paired approximate callouts are distinct from their first number", () => {
  const f = text => cardFigure({ template: "kinetic", data: { text } });
  assert.equal(f("about 1 million and 2 million dollars").key,"1000000&2000000");
  assert.notEqual(f("about 40 and 60 gallons a minute").key,f("about 40 gallons a minute").key);
  const video=[photo("p",0),card("a",5,"kinetic",{text:"about 40 gallons a minute"}),card("b",10,"kinetic",{text:"about 40 and 60 gallons a minute"}),photo("q",15)];
  assert.deepEqual(putOnPictures(video,{hold}).repeats,[]);
  const duplicate=[photo("p",0),card("a",5,"kinetic",{text:"about 40 and 60 gallons a minute"}),card("b",10,"kinetic",{text:"about 40 and 60 gallons a minute"}),photo("q",15)];
  assert.deepEqual(putOnPictures(duplicate,{hold}).repeats,["b"]);
});
