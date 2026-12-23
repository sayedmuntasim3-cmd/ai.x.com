import { test } from "node:test";
import assert from "node:assert/strict";
import { areaOf, draftVerdict } from "../src/draft-verdict.mjs";

test("a draft is told in plain words: good, weak, one next step, in both languages", () => {
  const v = draftVerdict(["critic.relevance", "critic.black"], true);
  assert.equal(v?.en.length, 3);
  assert.match(v.en[0], /^Good: .*sound/);
  assert.match(v.en[1], /^Weak: pictures, the screen/);
  assert.match(v.en[2], /Swap a shot/);
  assert.match(v.bn[1], /^দুর্বল: ছবিগুলো/);
});

test("with only the three shown reasons nothing is called good; unknown codes say nothing", () => {
  assert.equal(draftVerdict(["critic.law.cardRun"], false)?.en.length, 2);
  assert.equal(draftVerdict(["something.else"], true), null);
  assert.equal(areaOf("critic.quiet"), "voice");
});
