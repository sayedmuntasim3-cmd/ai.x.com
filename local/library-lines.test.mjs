import assert from "node:assert/strict";
import test from "node:test";
import { applyStrategy } from "../engine/src/photo-poor.mjs";
import { INDEX_DIM } from "../engine/src/owner-index.mjs";
import { filmWorld, pickForLines, withoutRecords } from "./library-lines.mjs";

const axis = (/** @type {number} */ k) => Float32Array.from({ length: INDEX_DIM }, (_, i) => (i === k ? 1 : 0));
const file = (/** @type {string} */ id, /** @type {number} */ k, /** @type {any} */ o = {}) => ({ id, folder: "F", video: false, ai: true, width: 448, height: 299, phash: id.repeat(8), vector: axis(k), ...o });
const line = (/** @type {string} */ id, /** @type {number} */ k, /** @type {number} */ at, text = "Water ran down the face of the dam.") => ({ id, start: at, end: at + 4, line: text, vector: axis(k) });
const yes = (/** @type {string} */ sees) => `Yes, ${sees}`, no = "No, a hotel";

test("each empty line gets the nearest library picture our eyes accept, and no picture twice", async () => {
  const rows = [file("a", 1), file("b", 1), file("c", 2), file("d", 3, { video: true }), file("e", 3, { ai: false, name: "real.jpg" })];
  /** @type {string[]} */ const asked = [];
  const look = async (/** @type {string} */ _q, /** @type {string} */ url) => { asked.push(url); return url.includes("id=a&") ? no : yes("a wet dam"); };
  const { list, stats } = await pickForLines([line("S1", 1, 0), line("S2", 1, 10, "It ran again."), line("S3", 2, 20, "The gates."), line("S4", 3, 30, "The wall."), line("S6", 1, 35), line("S5", 2, 40, "Eleven people died that night.")], rows, { look, max: 10 });
  assert.deepEqual(list.map((p) => [p.for.id, /id=(\w)/.exec(p.url)?.[1]]), [["S1", "b"], ["S3", "c"]], "S2 finds only the refused one left; S4 only a clip and an unlicensed file; S5 claims a loss");
  assert.ok(list.every((p) => p.aiGenerated === true && p.kind === "ai-illustration" && p.origin === "owner-library"));
  assert.equal(stats.none, 4, "S6 is the same sentence as S1: one picture a sentence");
  assert.equal(asked.length, 4);
  const late = await pickForLines([line("S1", 1, 0)], rows, { look, max: 10, over: () => true });
  assert.deepEqual([late.list.length, late.stats.notReached], [0, 1]);
});

test("on a word card, the picture checked for its line comes before a photo picked by least use, and stands nowhere else", () => {
  const card = (/** @type {string} */ id, /** @type {number} */ at) => ({ id, type: "card", start: at, end: at + 4, text: "the water" });
  const photos = [{ url: "p1" }, { url: "p2" }], ai = [{ url: "lib", title: "a wet dam", for: { id: "S2", start: 10, end: 14 } }];
  const r = applyStrategy([card("S1", 0), card("S2", 10)], { photos, ai, aiShareMax: 0.5 });
  assert.deepEqual(r.video.map((v) => [v.url, v.ai === true, v.chip]), [["p1", false, undefined], ["lib", true, "Illustration"]]);
  const without = applyStrategy([card("S1", 0)], { ai, aiShareMax: 1 });
  assert.deepEqual(without.changes, [], "a picture made for another line never fills this one");
  const loss = applyStrategy([card("S2", 10)], { ai, aiShareMax: 1, narrationAt: () => "Eleven people died." });
  assert.deepEqual(loss.changes, []);
});

test("only the part of the library near the film's own lines is searched", () => {
  const rows = [file("a", 1), file("b", 2), file("r", 9)];
  assert.deepEqual(filmWorld(rows, [axis(1), axis(1), axis(2)], 0.6).map((x) => x.id), ["a", "b"]);
  assert.equal(filmWorld(rows, []).length, 3);
  assert.deepEqual(withoutRecords(rows, [axis(9)], axis(1)).map((x) => x.id), ["a"], "nearer to a newspaper than to a scene, or no nearer to a scene: out");
});
