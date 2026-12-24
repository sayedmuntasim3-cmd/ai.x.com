import assert from "node:assert/strict";
import test from "node:test";
import { REDRAW_SHARE, shotsToRedraw, MATCH_FLOOR, SIM_SHOWS, scoreShot, summariseMatch } from "../src/match-score.mjs";
import { msg, say } from "../src/messages.mjs";

/** A fixture film of 20 shots: 17 show their words, 2 are held loops, 1 is a wrong picture. */
function fixtureRows() {
  /** @type {any[]} */
  const rows = [];
  for (let i = 0; i < 20; i += 1) {
    const held = i >= 17 && i < 19;
    const pick = i === 19 ? { mediaType: "image", title: "sunset" } : { mediaType: "image", title: "walkway", bankTrusted: i % 2 === 0 };
    const m = scoreShot({ pick, held, similarity: i === 19 ? 0.12 : 0.27, namesLine: null, wantKind: "image" });
    rows.push({ id: `s${i}`, held, ...m, score: (m.similarity ?? 0) + (m.namesEvent ? 1 : 0) });
  }
  return rows;
}

test("box 5: a trusted real picture or a clear OpenCLIP match shows its words; a held loop or a weak picture does not", () => {
  assert.equal(scoreShot({ pick: { mediaType: "image", bankTrusted: true }, similarity: 0.1, namesLine: null }).shows, true);
  assert.equal(scoreShot({ pick: { mediaType: "image" }, similarity: SIM_SHOWS, namesLine: null }).shows, true);
  assert.equal(scoreShot({ pick: { mediaType: "image" }, similarity: SIM_SHOWS - 0.05, namesLine: false }).shows, false);
  assert.equal(scoreShot({ pick: { mediaType: "image", bankTrusted: true }, held: true, similarity: 0.3, namesLine: true }).shows, false);
  assert.equal(scoreShot({ pick: { mediaType: "image" }, similarity: 0.3, namesLine: null, wantKind: "video" }).kindFit, false);
});

test("box 5: the fixture film scores 17 of 20 = 85%, below the 90% floor, and the gate message is in English and Bengali", () => {
  const sum = summariseMatch(fixtureRows());
  assert.equal(sum.matched, 17);
  assert.equal(sum.share, 85);
  assert.equal(sum.ok, false);
  assert.equal(sum.floor, MATCH_FLOOR);
  const params = { matched: sum.matched, shots: sum.shots, share: sum.share, floor: sum.floor, worst5: sum.worst5.join(", ") };
  assert.match(say(msg("match.below", params), "en"), /17 of 20 shots/);
  assert.match(say(msg("match.below", params), "bn"), /২|20|17/);
  assert.equal(summariseMatch(fixtureRows().slice(0, 17)).ok, true);
});

test("a placed video pick keeps its kind in `kind` (mediaType is deleted): it fits a video shot (test film 23)", () => {
  const m = scoreShot({ pick: { id: "pixabay:1", kind: "video", title: "lighthouse, sea" }, similarity: 0.25, namesLine: false, wantKind: "video" });
  assert.equal(m.kindFit, true);
  assert.equal(m.shows, true);
  assert.equal(scoreShot({ pick: { id: "x", kind: "image" }, similarity: 0.3, namesLine: false, wantKind: "video" }).kindFit, false);
});

test("a drawing stands in only for a real picture of something else, worst first, never for a stated fact, and for few shots", () => {
  const rows = [
    { index: 0, line: "a troubled record on safety", shows: false, similarity: 0.177, fact: false },
    { index: 1, line: "bubbles rise", shows: false, similarity: 0.1, fact: false },
    { index: 2, line: "the rig in the Gulf", shows: true, similarity: 0.3, fact: false },
    { index: 3, line: "eleven men died", shows: false, similarity: 0.05, fact: true },
    { index: 4, line: "", shows: false, similarity: 0.01, fact: false },
  ];
  assert.deepEqual(shotsToRedraw(rows, 100), [1, 0]);
  assert.deepEqual(shotsToRedraw(rows, 9), [1]);
  assert.equal(REDRAW_SHARE < 0.2, true);
});
