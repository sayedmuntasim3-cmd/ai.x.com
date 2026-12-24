import assert from "node:assert/strict";
import test from "node:test";
import { INDEX_DIM, packIndex, searchIndex, unpackIndex } from "../src/owner-index.mjs";
import { planRefresh } from "../../scripts/owner-library-index.mjs";

/** A vector that points mostly along one axis. @param {number} axis @param {number} [more] */
const vec = (axis, more = 0) => { const v = new Array(INDEX_DIM).fill(0.01); v[axis] = 1; if (more) v[axis + 1] = more; const n = Math.hypot(...v); return v.map((x) => x / n); };
const row = (/** @type {string} */ id, /** @type {any} */ o) => ({ id, folder: "F", video: false, ai: true, width: 448, height: 250, phash: "ab", vector: vec(0), ...o });

test("the index keeps each file's meaning through its JSON and bytes, within a hundredth", () => {
  const rows = [row("a", {}), row("b", { vector: vec(5, 0.4), folder: "G", video: true }), row("c", { ai: false, name: "Deepwater Horizon 2010.mp4" })];
  const { meta, bytes } = packIndex(rows, "m");
  assert.equal(bytes.length, 3 * INDEX_DIM);
  const back = unpackIndex(JSON.parse(JSON.stringify(meta)), Buffer.from(bytes.buffer));
  assert.deepEqual(back.map((r) => [r.id, r.folder, r.video, r.ai, r.name]), [["a", "F", false, true, undefined], ["b", "G", true, true, undefined], ["c", "F", false, false, "Deepwater Horizon 2010.mp4"]]);
  back.forEach((r, i) => assert.ok(rows[i].vector.reduce((s, x, k) => s + x * r.vector[k], 0) > 0.99));
  assert.throws(() => unpackIndex(meta, Buffer.alloc(10)), /do not fit/);
});

test("a search gives the nearest first, says AI, and leaves out a file with no known licence", () => {
  const { meta, bytes } = packIndex([row("near", { vector: vec(5, 0.3) }), row("clip", { vector: vec(5), video: true }), row("far", {}), row("real", { ai: false, name: "x.jpg", vector: vec(5) })], "m");
  const rows = unpackIndex(meta, bytes);
  const hits = searchIndex(rows, vec(5), { floor: 0.5 });
  assert.deepEqual(hits.map((h) => [h.id, h.kind]), [["clip", "ai-clip"], ["near", "ai-illustration"]]);
  assert.ok(searchIndex(rows, vec(5), { floor: 0.5, unlicensed: true }).some((h) => h.id === "real" && h.kind === null));
  assert.equal(searchIndex(rows, vec(5), { videoOnly: true }).length, 1);
});

test("a refresh embeds only new files, and a folder that could not be read keeps its rows", () => {
  const rows = [row("a", {}), row("gone", {}), row("shut", { folder: "G" })];
  const p = planRefresh([{ id: "a" }, { id: "new" }], rows, new Set(["F"]));
  assert.deepEqual([p.keep.map((r) => r.id), p.add.map((f) => f.id)], [["a", "shut"], ["new"]]);
});
