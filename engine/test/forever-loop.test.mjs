import assert from "node:assert/strict";
import test from "node:test";
import { biggestMiss, loopStopped, nextVoice, roundRow, roundsFrom } from "../src/forever-loop.mjs";

const voices = ["01-hyatt-regency.txt", "02-tacoma-narrows.txt", "03-st-francis-dam.txt", "log-01.txt"];

test("box 15: the loop takes the voices in order and starts over after the last", () => {
  assert.equal(nextVoice(voices, []), "01-hyatt-regency.txt");
  assert.equal(nextVoice(voices, [{ voice: "01-hyatt-regency.txt" }]), "02-tacoma-narrows.txt");
  assert.equal(nextVoice(voices, [{ voice: "03-st-francis-dam.txt" }]), "01-hyatt-regency.txt");
  assert.equal(nextVoice(["log-01.txt"], []), null);
});

test("box 15: it stops only after 3 films in a row score 9 or more; an unmeasured round breaks the streak", () => {
  assert.equal(loopStopped([{ score: 9.2 }, { score: 9 }]), false);
  assert.equal(loopStopped([{ score: 8 }, { score: 9.1 }, { score: 9.4 }, { score: 9 }]), true);
  assert.equal(loopStopped([{ score: 9.5 }, { score: null }, { score: 9.5 }]), false);
});

test("box 15: the biggest miss names its owner file, and a round is written and read back", () => {
  assert.deepEqual(biggestMiss({ misses: ["distinctPictures: 8 distinct (target >= 0.9); fix in render/asset-rank/rerank.mjs", "freezes: 2; fix in engine/src/motion.mjs"] }), { miss: "distinctPictures: 8 distinct (target >= 0.9); fix in render/asset-rank/rerank.mjs", owner: "render/asset-rank/rerank.mjs" });
  assert.equal(biggestMiss({ misses: [] }), null);
  const row = roundRow({ round: 1, voice: "01-hyatt-regency.txt", run: 12345, score: 6.4, misses: 4, fix: "sharpness in the picture choice", pr: 293 });
  assert.equal(row, "| 1 | 01-hyatt-regency.txt | 12345 | 6.4 | 4 | sharpness in the picture choice | 293 |");
  const md = `# PROOF-LOG\n\n## Forever loop (Box 15): one row per round\n\n| round | voice | run | score | misses | fix | PR |\n|---|---|---|---|---|---|---|\n${row}\n`;
  assert.deepEqual(roundsFrom(md), [{ round: 1, voice: "01-hyatt-regency.txt", score: 6.4 }]);
});
