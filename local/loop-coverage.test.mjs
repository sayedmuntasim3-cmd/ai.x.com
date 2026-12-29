import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loopCoverage, scriptScenes } from "./loop-coverage.mjs";

test("a question answered at once holds nothing; one held to a later answer holds the windows between", () => {
  const filler = (n) => Array.from({ length: n }, (_, i) => `The crew checked gauge number ${i + 1} and wrote it down.`).join(" ");
  const quick = `Why did the spillway crack? Because water got under the slab. ${filler(40)}`;
  const held = `Why did the spillway crack? ${filler(40)} The spillway cracked because water got under the slab.`;
  assert.ok(loopCoverage(quick).share < 0.05);
  const h = loopCoverage(held);
  assert.ok(h.share > 0.8, `held share ${h.share}`);
  assert.equal(h.loops[0].paidAt !== null, true);
});

test("the scenes carry one timed sentence each, so the ledger reads the script as the film's words", () => {
  const s = scriptScenes("One two three. Four five?", 2);
  assert.equal(s.length, 2);
  assert.equal(s[0].words.length, 3);
  assert.ok(s[1].start > s[0].end);
});

test("the Deepwater v5 script holds an open question for most of its running time (it held 1 % before 29 Dec)", () => {
  const r = loopCoverage(readFileSync(new URL("../docs/voices/v5/26-deepwater-horizon-v5.txt", import.meta.url), "utf8"), { wps: 2.8 });
  assert.ok(r.share >= 0.6, `share ${r.share}`);
});
