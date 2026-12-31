import assert from "node:assert/strict";
import { test } from "node:test";
import { andJoins, joinAndNumbers, openHead } from "../src/number-join.mjs";
import { inDigits } from "../src/spoken-digits.mjs";
import { spokenNumbers } from "../src/research-crew.mjs";
import { thumbClaims } from "../src/thumb-claims.mjs";
import { joinNumberWords, normalizeTranscript } from "../src/transcript.mjs";

test("one spoken number written as two is joined: the Johnstown toll and its kin", () => {
  assert.equal(joinAndNumbers("When the water went down, 2,200 and nine people were counted dead."), "When the water went down, 2,209 people were counted dead.");
  assert.equal(joinAndNumbers("1,000 and 50 homes"), "1,050 homes");
  assert.equal(joinAndNumbers("100 and twenty-five feet"), "125 feet");
  assert.equal(joinAndNumbers("100 and twenty five feet"), "125 feet");
  assert.equal(joinAndNumbers("$1,000 and 50 in damages"), "$1,050 in damages");
  assert.equal(joinAndNumbers("2,000 and three hundred and six men"), "2,306 men");
  assert.equal(joinAndNumbers("it took 2,200 and nine."), "it took 2,209.");
});

test("numbers that stand side by side stay apart", () => {
  for (const t of [
    "between 200 and 300 people", // the tail is not under the head's place
    "between 1,000 and 50 people", // a range, whatever the sizes
    "in 1889 and 1890", // no empty place
    "the year 1900 and five years later", // four digits with no comma is a year
    "2,200 and nine hundred", // the tail is as big as the head's place
    "one and a half miles", "1 and a half miles",
    "1,000 and 50 thousand", "200 and fifty million", "100 and 5 percent", // the tail goes on into a number of its own
    "2,201 and nine", "250 and five", // no empty place
    "2,200, and nine more", // a comma ends the number
    "At 9:30 and 10", "it fell 300 and rose 20",
  ]) assert.equal(joinAndNumbers(t), t, t);
  assert.equal(openHead("1900"), null);
  assert.equal(openHead("12.00"), null);
  assert.deepEqual(openHead("2,200"), { value: 2200, place: 100, prefix: "" });
  assert.deepEqual(andJoins(["2,200", "and", "nine", "people"]), [{ at: 0, span: 3, value: 2209, text: "2,209" }]);
});

test("inDigits reads both forms of the toll as 2,209, and a spoken year as a year", () => {
  assert.equal(inDigits("2,200 and nine people were counted dead"), "2,209 people were counted dead");
  assert.equal(inDigits("two thousand two hundred and nine people"), "2,209 people");
  assert.equal(inDigits("one hundred and twenty-five feet"), "125 feet");
  assert.equal(inDigits("between two hundred and three hundred people"), "between 200 and 300 people");
  assert.equal(inDigits("in eighteen eighty-nine and eighteen ninety"), "in 1889 and 1890");
  assert.equal(inDigits("one and a half miles"), "one and a half miles");
  // "twenty twenty-five" was read as one sum, 45.
  assert.equal(inDigits("a report released in November of twenty-twenty-five"), "a report released in November of 2025");
  assert.equal(inDigits("twenty twenty"), "2020");
});

test("the research crew reads the joined number with its unit", () => {
  const n = spokenNumbers({ sc: "SC1", start: 0, end: 5, narration: "When the water went down, 2,200 and nine people were counted dead." });
  assert.deepEqual(n.map((x) => [x.value, x.unit]), [[2209, "people"]]);
  const r = spokenNumbers({ sc: "SC1", start: 0, end: 5, narration: "between 1,000 and 50 people" });
  assert.deepEqual(r.map((x) => x.value), [1000, 50]);
  const y = spokenNumbers({ sc: "SC1", start: 0, end: 5, narration: "a report released in November of twenty-twenty-five." });
  assert.deepEqual(y.map((x) => [x.kind, x.value]), [["date", 2025]]);
});

test("the transcript joins the pieces into one word with the first start and the last end; the rest is untouched", () => {
  const w = (/** @type {string} */ text, /** @type {number} */ start, /** @type {number} */ c = 0.9) => ({ text, start, end: start + 0.3, confidence: c });
  const words = [w("went", 0), w("down,", 0.4), w("2,200", 1), w("and", 1.4, 0.6), w("nine", 1.7), w("people", 2.1), w("between", 3), w("200", 3.4), w("and", 3.8), w("300.", 4.1)];
  const out = joinNumberWords(words);
  assert.deepEqual(out.map((x) => x.text), ["went", "down,", "2,209", "people", "between", "200", "and", "300."]);
  assert.deepEqual(out[2], { text: "2,209", start: 1, end: 2, confidence: 0.6 });
  // Through the reader too: our own transcribe.py output, as faster-whisper wrote the Johnstown toll.
  const t = normalizeTranscript({ engine: "faster-whisper", words: [w("When", 0), w("the", 0.3), w("water", 0.6), w("went", 0.9), w("down,", 1.2), w("2", 1.5), w(",200", 1.7), w("and", 2.0), w("nine", 2.3), w("people", 2.6)] });
  assert.equal(t.words.map((x) => x.text).join(" "), "When the water went down, 2,209 people");
});

test("the thumbnail reads the toll the voice said (it was \"2,200 DEAD\" / \"9 DEAD\")", () => {
  assert.deepEqual(thumbClaims("When the water went down, 2,200 and nine people were counted dead.").map((c) => c.words), ["2,209 DEAD"]);
  assert.deepEqual(thumbClaims("When the water went down, two thousand two hundred and nine people were counted dead.").map((c) => c.words), ["2,209 DEAD"]);
});
