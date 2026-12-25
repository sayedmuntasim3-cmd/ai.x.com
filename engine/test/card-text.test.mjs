import test from "node:test";
import assert from "node:assert/strict";
import { isFragment, shortenCards, wholePhrase, wholeCardText, wordsOf } from "../src/card-text.mjs";

const w = (s, t0 = 0) => s.split(" ").map((text, i) => ({ text, start: t0 + i * 0.4, end: t0 + i * 0.4 + 0.35 }));
const WORDS = [...w("The rods were arranged so that each held one walkway."), ...w("Let's start with the engineering of the connection, because that is where it failed.", 5)];

test("a cut fragment is told from a whole phrase and a key number", () => {
  assert.equal(isFragment("rods were arranged. Let's start with The"), true);
  assert.equal(isFragment("The rods passed through box beams"), true, "no full stop: cut");
  assert.equal(isFragment("The rescue lasted about 14 hours."), false);
  assert.equal(isFragment("114 people"), false, "a key number stays");
});
test("the card shows the whole sentence around the shot's words, in their own casing", () => {
  assert.equal(wholePhrase(WORDS, 0.8, 1.9), "The rods were arranged so that each held one walkway.");
});
test("a long sentence gives the clause that holds the shot's words, never a cut piece", () => {
  const got = wholePhrase(WORDS, 5.2, 7.0);
  assert.ok(got && !/[,;:]$/.test(got) && got.split(" ").length <= 16, got);
});
test("wholeCardText fixes only plain text cards and leaves graphics alone", () => {
  const video = [
    { id: "A", type: "card", start: 0.8, end: 1.9, text: "were arranged so that each" },
    { id: "B", type: "card", start: 0, end: 1, text: "114 people" },
    { id: "C", type: "card", start: 0.8, end: 1.9, text: "were arranged", graphic: { template: "timeline", data: {} } },
  ];
  const r = wholeCardText(video, [{ start: 0, end: 12, text: "x", words: WORDS }]);
  assert.deepEqual(r.fixed.map((f) => f.id), ["A"]);
  assert.equal(video[0].text, "The rods were arranged so that each held one walkway.");
  assert.equal(video[1].text, "114 people");
  assert.equal(video[2].text, "were arranged");
  assert.ok(wordsOf([{ start: 0, end: 1, text: "a b" }]).length === 2);
});

test("two cards in a row that widen to the same sentence become one held card", () => {
  const WORDS2 = [...w("It is still one of the deadliest failures ever."), ...w("Then came the inquiry.", 6)];
  const video = [
    { id: "A", type: "card", start: 0.4, end: 1.4, frames: 30, text: "It is still one" },
    { id: "B", type: "card", start: 2.0, end: 3.4, frames: 30, text: "deadliest failures ever." },
    { id: "C", type: "card", start: 6.2, end: 7.2, frames: 30, text: "Then came the inquiry." },
  ];
  const r = wholeCardText(video, [{ start: 0, end: 8, text: "x", words: WORDS2 }]);
  assert.deepEqual(r.merged, [{ id: "B", into: "A" }]);
  assert.equal(video.length, 2);
  assert.equal(video[0].end, 3.4);
  assert.equal(video[0].frames, 60);
});

test("the title its brief wrote stays the title: never widened to the sentence, never given up as a cut phrase (Deepwater 51662354523)", () => {
  const card = () => ({ id: "SC0004-1", type: "card", shotType: "title", brief: 'R1 title card "Deepwater Horizon well"', text: "Deepwater Horizon well", start: 0, end: 3.5 });
  const captions = [{ start: 0, end: 5, text: "The Deepwater Horizon well burned for two days and sank into water a mile deep." }];
  const video = [card()];
  assert.equal(wholeCardText(video, captions).fixed.length, 0);
  shortenCards(video);
  assert.equal(video[0].text, "Deepwater Horizon well");
  assert.equal(video[0].noPhrase, undefined);
  // The same words as an ordinary card of words are still widened.
  assert.equal(wholeCardText([{ ...card(), shotType: "kinetic-type" }], captions).fixed.length, 1);
});
