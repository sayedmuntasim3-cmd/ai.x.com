import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSegment, cutSegment } from "./segment-text.mjs";

test("parses a window and a plain name", () => {
  assert.deepEqual(parseSegment("26-deepwater-horizon-v5@0-4"), { name: "26-deepwater-horizon-v5", from: 0, to: 4 });
  assert.deepEqual(parseSegment("26-deepwater-horizon-v5@12.5-16"), { name: "26-deepwater-horizon-v5", from: 12.5, to: 16 });
  assert.deepEqual(parseSegment("23-teton-dam-v5"), { name: "23-teton-dam-v5", from: null, to: null });
  assert.equal(parseSegment("x@4-2"), null);
  assert.equal(parseSegment("x@0-30"), null);
  assert.equal(parseSegment("../x"), null);
});

test("cuts whole paragraphs, opening first", () => {
  const p = (n) => Array(n).fill("word").join(" ");
  const text = [p(156), p(156), p(156), p(156)].join("\n\n");
  const a = cutSegment(text, 0, 2);
  assert.equal(a.paragraphs, 2);
  assert.equal(a.start, 0);
  const b = cutSegment(text, 1, 3);
  assert.equal(b.paragraphs, 2);
  assert.equal(b.start, 1);
});

test("a real v5 opening comes out at 3-5 minutes", () => {
  const t = readFileSync(new URL("../docs/voices/v5/26-deepwater-horizon-v5.txt", import.meta.url), "utf8");
  const r = cutSegment(t, 0, 4);
  assert.ok(r.minutes >= 3 && r.minutes <= 5.5, String(r.minutes));
  assert.ok(r.text.startsWith("On the night of April twentieth"));
});
