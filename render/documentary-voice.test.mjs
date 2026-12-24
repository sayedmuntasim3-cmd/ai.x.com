import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { documentaryTakes, takeCap, takeFault } from "./documentary-voice.mjs";

test("documentary takes keep every word, stay short and pause longer between paragraphs", () => {
  const input = `The dam held. Then it did not.\n\n${Array(9).fill("One more sentence of exactly eight words here.").join(" ")}\n\n${Array(130).fill("word").join(" ")}, ${Array(30).fill("end").join(" ")}.`;
  const takes = documentaryTakes(input);
  assert.equal(takes.map((t) => t.text).join(" "), input.replace(/\s+/g, " "));
  assert.ok(takes.every((t) => t.text.split(" ").length <= 60));
  assert.deepEqual(takes.slice(0, 3).map((t) => t.gap), [0.65, 0.35, 0.65]);
  assert.deepEqual(documentaryTakes(" \n\n "), []);
});

test("a take of an impossible length is a fault whatever was heard; a normal one is judged by its words", () => {
  const text = Array(40).fill("word").join(" ");
  assert.equal(takeFault(text, 16, 0.02), 0.02);
  assert.equal(takeFault(text, 0, 0), 1, "ran into its cap");
  assert.equal(takeFault(text, 5, 0), 1, "words were skipped");
  assert.equal(takeFault("Barely.", 1.2, 0), 0);
  assert.equal(takeFault("Barely.", 12, 0), 1);
  assert.ok(takeCap(text) > 40 * 60 / 85, "the cap never cuts a slow but valid read");
});

test("the reference voice is in the repository", () => {
  assert.ok(existsSync(new URL("./voices/documentary-reference.flac", import.meta.url)));
});
