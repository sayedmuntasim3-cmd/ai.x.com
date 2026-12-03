import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkThumbnailPlan, contrastRatio } from "../src/thumbnail-style.mjs";

const style = JSON.parse(readFileSync(new URL("../data/thumbnail-style.json", import.meta.url), "utf8"));
const good = { words: "THE TEST SAID SAFE", wordHeightPct: 22, subjectPct: 60, focalPoints: 1, ringCount: 1, textPairs: [{ fg: "#F7F3EA", bg: "#0B1220" }, { fg: "#35E0D2", bg: "#0B1220" }], title: "How one misread pressure check sank a rig", datum: { text: "11 LOST", source: "Presidential Commission" }, phone: { words: true, seam: true, ring: true } };

test("palette contrast matches the research numbers", () => {
  assert.ok(Math.abs(contrastRatio("#F7F3EA", "#0B1220") - 16.9) < 0.3);
  assert.ok(Math.abs(contrastRatio("#FF6A1A", "#0B1220") - 6.5) < 0.3);
});
test("a plan that follows The Seam passes", () => {
  const r = checkThumbnailPlan(good, style);
  assert.deepEqual(r.broken, []); assert.equal(r.score, 100);
});
test("every broken rule is listed with its measured reason", () => {
  const r = checkThumbnailPlan({ ...good, words: "THE TEST SAID SAFE TONIGHT", wordHeightPct: 8, subjectPct: 20, focalPoints: 3, ringCount: 2, textPairs: [{ fg: "#777777", bg: "#888888" }], title: "the test said safe tonight", datum: { text: "9 LOST" }, phone: { words: true, seam: false, ring: true }, redYellowText: true, face: true, addedFx: true }, style);
  const ids = r.broken.map((b) => b.id).sort();
  assert.deepEqual(ids, ["added-fx", "contrast-min", "no-datum-without-source", "one-focal-point", "one-ring", "phone-test", "red-yellow-text", "shock-face", "subject-min", "title-differs", "words-large", "words-max"]);
  assert.ok(r.broken.every((b) => b.reason.length > 10));
  assert.equal(r.ok, false);
});
