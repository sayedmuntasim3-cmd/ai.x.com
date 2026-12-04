import assert from "node:assert/strict";
import { test } from "node:test";
import { thumbnailText, thumbnailVariants, thumbnailCheck } from "../src/thumb-variants.mjs";

test("thumbnailText: extracts 2-4 impactful words", () => {
  const text = thumbnailText("The Bridge That Fell in Tacoma");
  assert.ok(text.length <= 26);
  assert.ok(text.length > 0);
});

test("thumbnailText: empty title", () => {
  assert.equal(thumbnailText(""), "");
});

test("thumbnailVariants: returns 2 variants", () => {
  const r = thumbnailVariants({ title: "The Bridge That Fell" });
  assert.equal(r.variants.length, 2);
  assert.equal(r.variants[0].name, "object-only");
  assert.equal(r.variants[1].name, "face-style");
});

test("thumbnailCheck: passes valid thumbnail", () => {
  const r = thumbnailCheck({ text: "BRIDGE FELL", wordCount: 2, hasContrast: true });
  assert.equal(r.ok, true);
});

test("thumbnailCheck: fails too many words", () => {
  const r = thumbnailCheck({ text: "THE BRIDGE THAT FELL IN TACOMA WASHINGTON", wordCount: 6, hasContrast: true });
  assert.equal(r.ok, false);
  assert.ok(r.problems.length > 0);
});