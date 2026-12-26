import test from "node:test";
import assert from "node:assert/strict";
import { isReading, numberOf, putOnPictures, slideLabels, MAX_NUMBER_CARDS } from "./on-picture-plan.mjs";

const card = (id, start, template, data, more = {}) => ({ id, scene: "S1", type: "card", start, end: start + 5, frames: 150, said: "", graphic: { template, data }, ...more });
const photo = (id, start, more = {}) => ({ id, scene: "S1", type: "clip", url: `https://upload.wikimedia.org/${id}.jpg`, sourceTitle: `Photo of the site ${id}`, start, end: start + 5, frames: 150, still: true, ...more });
const hold = (v, d) => { v.url = d.url; v.sourceTitle = d.sourceTitle; };

test("a dial needs a figure and a unit", () => {
  assert.equal(isReading({ text: "Not reliable", label: "Cutting this pipe" }), false);
  assert.equal(isReading({ text: "9:00", label: "Start" }), false);
  assert.equal(isReading({ text: "About 90", label: "Miles an hour" }), true);
  assert.equal(isReading({ text: "1,400 psi", label: "Drill pipe" }), true);
});

test("a wordy dial becomes labels on the picture; a dial with one reading keeps only that dial", () => {
  const video = [photo("a", 0), card("g", 5, "gauges", { items: [{ label: "Emergency test", value: 0, text: "Not required" }] }), photo("b", 10), card("m", 15, "gauges", { items: [{ label: "Drill pipe", value: 0.5, text: "1,400 psi" }, { label: "Kill line", value: 0, text: "Zero" }] })];
  putOnPictures(video, { hold });
  assert.equal(video[1].type, "clip");
  assert.equal(video[1].graphic, undefined);
  assert.deepEqual(video[1].moment.data.items, [{ text: "Emergency test: Not required" }]);
  assert.equal(video[3].type, "card");
  assert.equal(video[3].graphic.data.items.length, 1);
});

test("box, step and barrier cards go onto a true picture; with only a stock picture it plays alone", () => {
  const data = { from: "One test", to: ["Unsafe", "Safe"] };
  const video = [photo("a", 0), card("l", 5, "links", data)];
  putOnPictures(video, { hold });
  assert.equal(video[1].moment.template, "onPicture");
  assert.equal(video[1].moment.data.items[0].at, undefined, "no pointer without a known place");
  const stock = [photo("p", 0, { url: "https://cdn.pixabay.com/video/sea.mp4" }), card("l", 5, "links", data)];
  putOnPictures(stock, { hold });
  assert.equal(stock[1].type, "clip");
  assert.equal(stock[1].moment, undefined);
  const none = [card("l", 0, "links", data)];
  assert.deepEqual(putOnPictures(none, { hold }).kept, ["l"], "no picture at all: the card stays");
});

test("a bank picture whose title names the card is preferred to the neighbour", () => {
  const video = [photo("a", 0), card("b", 5, "barriers", { items: [{ label: "Cement", held: false }, { label: "Casing seal", held: true }] })];
  putOnPictures(video, { hold, bank: [{ url: "https://x.org/seal.jpg", title: "Cement and casing seal on the rig floor" }] });
  assert.equal(video[1].url, "https://x.org/seal.jpg");
  assert.deepEqual(video[1].moment.data.items.map((i) => i.state), ["bad", "ok"]);
});

test("a numbered step loses its number, a date keeps it", () => {
  assert.deepEqual(slideLabels({ template: "timeline", data: { items: [{ year: "1", label: "Close valves" }, { year: "1971", label: "Lawsuit" }] } }).items, [{ text: "Close valves" }, { text: "1971 · Lawsuit" }]);
});

test("the same figure or quote never stands on two cards in a row", () => {
  assert.equal(numberOf({ template: "kinetic", data: { text: "1.8 million gallons" } }).key, numberOf({ template: "callout", data: { value: 1800000 } }).key);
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
