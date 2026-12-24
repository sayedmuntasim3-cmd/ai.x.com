import assert from "node:assert/strict";
import test from "node:test";
import { blockText, judged, looksOfMedia, pictureBlock, returnsBoth } from "../src/picture-block.mjs";

const shot = (id, url, o = {}) => ({ id, type: "clip", url, start: 0, end: 5, sourcePageUrl: "p", ...o });
const media = { shots: [{ scene: "SC0001", shot: 1, pick: { mediaUrl: "a.jpg" }, why: { critic: { fits: true, sees: "rig" } } }, { scene: "SC0001", shot: 2, pick: { mediaUrl: "b.jpg" }, why: { critic: { fits: false } } }, { scene: "SC0002", shot: 1, pick: { mediaUrl: "c.jpg" }, why: {} }] };

test("a picture is judged only when the eyes looked at it for this shot's own line", () => {
  // a.jpg was asked for SC0001-1: the same file on another shot was never asked for that line.
  const r = judged([shot("SC0001-1.2", "a.jpg"), shot("SC0001-2", "b.jpg"), shot("SC0003-1", "a.jpg"), shot("SC0002-1", "c.jpg"), { id: "k", type: "card", url: null }], looksOfMedia(media));
  assert.deepEqual(r, { shots: 4, judged: 2, unjudged: ["SC0003-1", "SC0002-1"], wrong: ["SC0001-2"] });
});

test("the last look's own mark counts", () => {
  assert.deepEqual(judged([shot("SC0009-1", "z.jpg", { eyes: { fits: true } })], []).unjudged, []);
});

test("the block has every target T1-T21; what no file holds is not measured, never a pass", () => {
  const b = pictureBlock({ timeline: { video: [shot("SC0001-1", "a.jpg")] } });
  assert.deepEqual(b.rows.map((r) => r.id), Array.from({ length: 21 }, (_, i) => `T${i + 1}`));
  for (const id of ["T1", "T6", "T9", "T12", "T14", "T15", "T16", "T20", "T21"]) {
    const r = b.rows.find((x) => x.id === id);
    assert.equal(r.value, null, id);
    assert.equal(r.ok, null, id);
  }
  assert.match(blockText(b), /=== PICTURES T1-T21 ===[\s\S]*T21 +n\/m/);
});

test("repeats are counted both ways: a picture that stays on is a return by the old rule only", () => {
  const at = (id, url, start, o = {}) => ({ id, type: "clip", url, start, end: start + 5, ...o });
  assert.deepEqual(returnsBoth([at("a", "x.jpg", 0), at("b", "x.jpg", 5, { held: true }), at("c", "y.jpg", 10), at("d", "x.jpg", 15)]), { every: 2, noHolds: 1 });
});
