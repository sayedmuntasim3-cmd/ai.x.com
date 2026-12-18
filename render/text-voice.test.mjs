import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_PARAGRAPH_WORDS, paragraphsOf, scriptOf } from "./text-voice.mjs";
import { scriptLines } from "./daily-voice.mjs";

test("blank lines make paragraphs; single line breaks are one paragraph", () => {
  assert.deepEqual(paragraphsOf("One.\nStill one.\n\nTwo."), ["One. Still one.", "Two."]);
});

test("a 3,500-word text with no breaks is cut at sentence ends, no word lost", () => {
  const sentence = "The bridge held for forty years before the cables finally gave way. ";
  const text = sentence.repeat(Math.ceil(3500 / 12));
  const paras = paragraphsOf(text);
  assert.ok(paras.length > 30);
  for (const p of paras) { assert.ok(p.split(/\s+/).length <= MAX_PARAGRAPH_WORDS); assert.match(p, /\.$/); }
  assert.equal(paras.join(" ").split(/\s+/).length, text.trim().split(/\s+/).length);
});

test("the script file is what daily-voice reads: one scene a paragraph", () => {
  const lines = scriptLines(scriptOf("A.\n\nB.\n\nC."));
  assert.equal(lines.length, 3);
  assert.equal(lines[1].text, "B.");
});
