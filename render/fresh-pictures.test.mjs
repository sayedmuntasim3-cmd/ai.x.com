import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshPictures, showings } from "./fresh-pictures.mjs";
import { footageReturns } from "../engine/src/footage-variety.mjs";

const u = (/** @type {string} */ n) => `https://x.org/${n}.jpg`;
const shot = (/** @type {number} */ i, /** @type {string} */ name, more = {}) => ({ id: `SC${i}`, type: "clip", still: true, url: u(name), sourceTitle: name, sourcePageUrl: `https://x.org/p/${name}`, start: i * 5, end: i * 5 + 5, ...more });
const bank = (/** @type {string} */ name, /** @type {string} */ title, more = {}) => ({ url: u(name), title, sourcePageUrl: `https://x.org/p/${name}`, still: true, ...more });
const said = (/** @type {number} */ i, /** @type {string} */ text) => ({ start: i * 5, end: i * 5 + 5, text });

test("a second showing takes an unused picture found for its line; with nothing fitting the repeat stays", () => {
  const video = [shot(0, "rig"), shot(1, "other"), shot(2, "rig"), shot(3, "other")];
  const r = freshPictures(video, { bank: [bank("boom", "a tug at the dock"), bank("rig", "rig")], lines: [{ start: 10, end: 15, options: [{ url: u("boom"), score: 2 }] }] });
  assert.deepEqual(video.map((v) => v.url), [u("rig"), u("other"), u("boom"), u("other")]);
  assert.deepEqual([r.repeats, r.left], [2, 1]);
});

test("without a looked-at pair two telling words of the line are needed, and one is not enough", () => {
  const video = [shot(0, "rig"), shot(1, "other"), shot(2, "rig"), shot(3, "other")];
  freshPictures(video, { bank: [bank("cement", "cement lining of the well"), bank("bird", "cement bird")], captions: [said(2, "the cement lining failed"), said(3, "a cement question")] });
  assert.deepEqual(video.map((v) => v.url), [u("rig"), u("other"), u("cement"), u("other")]);
});

test("a hold is one showing and changes as one; a picture of the days after, a refused one and a fixed shot are left alone", () => {
  const video = [shot(0, "rig"), shot(1, "a"), shot(2, "rig"), shot(3, "rig", { held: true }), shot(4, "a", { coldOpen: true }), shot(5, "rig", { text: "words" })];
  assert.equal(showings(video).length, 5);
  freshPictures(video, {
    bank: [bank("bird", "oiled bird cleanup"), bank("bad", "drill floor"), bank("good", "drill floor crew")], bad: new Set([u("bad")]),
    lines: [{ start: 10, end: 20, options: [{ url: u("bird"), score: 3 }, { url: u("bad"), score: 2.5 }, { url: u("good"), score: 1 }] }], captions: [said(2, "the drill floor"), said(3, "that night")],
  });
  assert.deepEqual(video.map((v) => v.url), [u("rig"), u("a"), u("good"), u("good"), u("a"), u("rig")]);
});

test("a picture that stays on over the next shot is not a return; one that left and came back is", () => {
  const video = [shot(0, "a"), shot(1, "a", { held: true }), shot(2, "b"), shot(3, "a", { held: true })];
  assert.deepEqual(footageReturns(video, 600).shots, ["SC3"]);
});

test("the order of the passes: empty shots are filled first, repeats are replaced after every pass that changes a picture", () => {
  const src = readFileSync(new URL("./render-film.mjs", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("export async function guardTimeline"), src.indexOf("const neighbourPicture"));
  const order = ["seatBankOnLines(", "repairEmptyShots(", "applyVisualEdit(", "applyColdOpen(", "spreadHolds(", "calmHook(", "joinWeakShots(", "explainWeakShots(", "limitHolds(", "afterPicturesToTheirLines(", "freshPictures(", "dropFalseThirds("];
  const at = order.map((call) => body.indexOf(call));
  assert.ok(at.every((x, i) => x > 0 && (!i || x > at[i - 1])), JSON.stringify(at));
});

test("the visual editor is told what was refused, and never re-picks a run of photographs", () => {
  const src = readFileSync(new URL("./render-film.mjs", import.meta.url), "utf8");
  assert.match(src, /applyVisualEdit\(t, o, \{ bad, refuse: repairOpts\.refuse,/);
  assert.doesNotMatch(src, /runExcess\(/);
});

test("the film hands the line pairs to the passes (#686 never ran: the guard was called without them)", () => {
  const src = readFileSync(new URL("./render-film.mjs", import.meta.url), "utf8");
  assert.match(src, /await guardTimeline\(t, \{[^\n]*bankLines: o\.bankLines/);
});
