import assert from "node:assert/strict";
import { test } from "node:test";
import { captionVocabulary, formatCaptionText, formatCaptions, uncaptionedWords } from "../src/captions.mjs";
import { captionsForVoice, toVtt } from "../src/timeline.mjs";

/** @param {string} text @param {number} start @param {number} end */
const w = (text, start, end) => ({ text, start, end });

test("a number the recogniser split around its comma reads as one number", () => {
  assert.equal(formatCaptionText("400 , 000 people"), "400,000 people");
  assert.equal(formatCaptionText("400 ,000 people"), "400,000 people");
  assert.equal(formatCaptionText("1 , 500 metres"), "1,500 metres");
});

test("a clock time reads as a clock time only when the words say a time", () => {
  assert.equal(formatCaptionText("at 9 32 the bridge began to move"), "at 9:32 the bridge began to move");
  assert.equal(formatCaptionText("it was 9 32 pm"), "it was 9:32 pm");
  assert.equal(formatCaptionText("by 11 05 the wind had turned"), "by 11:05 the wind had turned");
  // Two plain numbers with no time word near them stay as they were said.
  assert.equal(formatCaptionText("in 1967 500 people came"), "in 1967 500 people came");
});

test("a word split by the recogniser rejoins only when the recording uses the joined form", () => {
  const { vocab } = captionVocabulary([w("will", 0, 0.2), w("the", 0.2, 0.3), w("machine", 0.3, 0.6), w("hold", 0.6, 0.8), w("together", 0.8, 1.1)]);
  assert.equal(formatCaptionText("will the machine hold to gether", { vocab }), "will the machine hold together");
  // No joined form anywhere in the film: the words are left exactly as heard, never guessed.
  assert.equal(formatCaptionText("hold to gether", { vocab: new Set() }), "hold to gether");
});

test("a name the film capitalises elsewhere is capitalised everywhere", () => {
  const { names } = captionVocabulary([w("the", 0, 0.1), w("Tacoma", 0.1, 0.4), w("Narrows", 0.4, 0.7), w("bridge", 0.7, 1)]);
  assert.equal(formatCaptionText("the tacoma narrows bridge", { names }), "the Tacoma Narrows bridge");
  // A word only ever capitalised as a sentence's first word is not treated as a name.
  const plain = captionVocabulary([w("Galloping", 0, 0.3)]);
  assert.deepEqual([...plain.names], []);
  assert.equal(formatCaptionText("galloping", { names: plain.names }), "galloping");
});

test("no caption line starts with punctuation", () => {
  assert.equal(formatCaptionText(", and then it fell"), "and then it fell");
  assert.equal(formatCaptionText("— the wind won"), "the wind won");
  assert.equal(formatCaptionText("... silence"), "silence");
});

test("formatting never changes a word's time or order", () => {
  const words = [w("400", 0, 0.4), w(",", 0.4, 0.45), w("000", 0.45, 0.9), w("people", 0.9, 1.3)];
  const [caption] = formatCaptions([{ start: 0, end: 1.3, text: "400 ,000 people", words }], words);
  assert.equal(caption.text, "400,000 people");
  assert.deepEqual(caption.words.map((/** @type {any} */ x) => [x.start, x.end]), [[0, 0.4], [0.4, 0.45], [0.45, 0.9], [0.9, 1.3]]);
  assert.deepEqual(caption.words.map((/** @type {any} */ x) => x.text), ["400", ",", "000", "people"]);
});

test("every spoken word belongs to a caption through the pauses", () => {
  // Two long sentences with a 0.8 s pause: the first caption is held across it, as the film does.
  const words = [
    w("the", 0, 0.2), w("deck", 0.2, 0.5), w("twisted", 0.5, 1), w("and", 1, 1.2), w("the", 1.2, 1.4), w("whole", 1.4, 1.7), w("span", 1.7, 2),
    w("then", 2.8, 3.1), w("it", 3.1, 3.2), w("turned", 3.2, 3.6), w("over", 3.6, 3.9), w("and", 3.9, 4.1), w("fell", 4.1, 4.4), w("away", 4.4, 4.8),
  ];
  const captions = captionsForVoice(words, 5);
  assert.deepEqual(uncaptionedWords(words, captions), []);
  assert.ok(captions.length >= 2, "the words are split into more than one caption");
  assert.equal(captions[0].end, captions[1].start, "the pause is held, not left empty");
  assert.equal(captions.at(-1).end, 5, "the last caption stays up to the end of the film");
});

test("the caption track is written as WebVTT with the same cues as the film", () => {
  const vtt = toVtt([{ start: 0, end: 1.5, text: "the wind won" }, { start: 3725.25, end: 3727, text: "and the deck fell" }]);
  assert.ok(vtt.startsWith("WEBVTT\n\n"));
  assert.match(vtt, /00:00:00\.000 --> 00:00:01\.500\nthe wind won/);
  assert.match(vtt, /01:02:05\.250 --> 01:02:07\.000\nand the deck fell/);
});
