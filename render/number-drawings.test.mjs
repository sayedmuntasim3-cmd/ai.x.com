import { test } from "node:test";
import assert from "node:assert/strict";
import { countedDrawing, drawNumbers, varyNumberPairs } from "./number-drawings.mjs";
import { MOTION_TEMPLATES } from "./graphics/motion-kit.mjs";
import { graphicFor, isKitShot } from "./graphics/from-shot.mjs";
import { overItsPicture } from "./render-film.mjs";

const card = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ s, /** @type {string} */ text, more = {}) => ({ id, type: "card", shotType: "kinetic-type", kinetic: true, counter: true, text, start, end: start + s, frames: Math.round(s * 30), ...more });
const clip = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ s, more = {}) => ({ id, type: "clip", url: id, start, end: start + s, frames: Math.round(s * 30), ...more });

test("only a whole count the card says is drawn: people, a stretch of time, a percentage", () => {
  assert.deepEqual(countedDrawing("11 men"), { template: "people", data: { value: 11, text: "men" } });
  assert.deepEqual(countedDrawing("87 days"), { template: "span", data: { value: 87, text: "days" } });
  assert.deepEqual(countedDrawing("37 percent"), { template: "share", data: { value: 37, text: "" } });
  for (const no of ["1 million dollars", "4.9 million barrels", "2 miles", "128,000 dollars", "1,517 people", "1 day", "60 families", "April 20", "2010", "", "0.5 percent", "140 percent"]) assert.equal(countedDrawing(no), null, no);
});

test("every counted drawing holds exactly as many marks as the number", () => {
  const f = { width: 1280, height: 720, fps: 30, seconds: 4 };
  const marks = (/** @type {"people" | "span"} */ t, /** @type {number} */ n) => (/** @type {any} */ (MOTION_TEMPLATES[t]).html({ value: n, text: "x" }, f).match(/class="u"/g) ?? []).length;
  for (const n of [2, 3, 11, 20, 21, 87, 115, 126, 200]) assert.equal(marks("people", n), n);
  for (const n of [2, 12, 40, 87, 120]) assert.equal(marks("span", n), n);
  assert.equal((/** @type {any} */ (MOTION_TEMPLATES.share).html({ value: 37 }, f).match(/class="u"/g) ?? []).length, 100);
  assert.throws(() => /** @type {any} */ (MOTION_TEMPLATES.people).html({ value: 11.5 }, f));
});

test("a flash of a card takes its time from the picture after it, no frame is lost and the footage keeps its place", () => {
  const video = [clip("a", 0, 5), card("n", 5, 1.5, "15 workers"), clip("b", 6.5, 6, { sourceIn: 10 }), clip("c", 12.5, 4)];
  const { video: out, drawn } = drawNumbers(video);
  assert.equal(drawn.length, 1);
  assert.equal(out[1].end, 9); assert.equal(out[2].start, 9); assert.equal(out[2].sourceIn, 12.5);
  assert.equal(out.reduce((n, v) => n + v.frames, 0), video.reduce((n, v) => n + v.frames, 0));
  assert.equal(video[1].end, 6.5, "the input is not changed");
  assert.equal(graphicFor(out[1])?.template, "people"); assert.equal(isKitShot(out[1]), true);
});

test("too short, too often or already drawn: the card stays as it was", () => {
  assert.equal(drawNumbers([clip("a", 0, 5), card("n", 5, 1, "11 men"), clip("b", 6, 3)]).drawn.length, 0);
  const many = Array.from({ length: 6 }, (_, k) => [card(`n${k}`, k * 20, 4, `${k + 3} days`), clip(`p${k}`, k * 20 + 4, 16)]).flat();
  assert.equal(drawNumbers(many).drawn.length, 3);
  const same = Array.from({ length: 4 }, (_, k) => [card(`s${k}`, k * 400, 4, "11 men"), clip(`q${k}`, k * 400 + 4, 396)]).flat();
  assert.equal(drawNumbers(same).drawn.length, 2);
  assert.equal(drawNumbers([card("n", 5, 4, "11 men")], { keep: ["n"] }).drawn.length, 0);
});

test("two readable number cards back to back are drawn two ways, not one look twice", () => {
  const video = [clip("a", 0, 4), card("n1", 4, 3.4, "60,900 feet"), card("n2", 7.4, 1.3, "60 gallons"), clip("b", 8.7, 4), card("n3", 12.7, 2.9, "88 miles"), card("n4", 15.6, 2.7, "$400 million dollars")];
  assert.deepEqual(varyNumberPairs(video).drawn, ["n1", "n3"]);
  assert.deepEqual(video[1].graphic.data, { value: 60900, prefix: "", suffix: "", text: "feet" });
  assert.ok(isKitShot(video[1]) && !video[1].counter && video[2].counter);
  assert.deepEqual(varyNumberPairs([card("x", 0, 1.2, "5 miles"), card("y", 1.2, 1.2, "6 miles")]).drawn, [], "no drawing on a card too short for it");
});

test("a quote, a counter and a title keep the picture chosen to sit behind them", () => {
  const v = { type: "card", backdrop: "https://x/y.jpg" };
  for (const template of ["kinetic", "datestamp", "quote", "counter", "chapter"]) assert.ok(overItsPicture({ template }, v), template);
  assert.ok(!overItsPicture({ template: "quote" }, { type: "card" }) && !overItsPicture({ template: "mechanism" }, v) && !overItsPicture({ template: "quote" }, { ...v, style: "paper" }));
});
