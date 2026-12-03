// The film must not go out with no accents at all just because the free brain was silent. houseEdit() is
// the code's own lean-in on a spoken number; directEdit() uses it only when nothing else punched in.
import assert from "node:assert/strict";
import { test } from "node:test";
import { directEdit, houseEdit } from "../src/shot-plan.mjs";

/** A chapter line in the studio's scene format: id | start-end | title | NARR | fields. */
const line = (/** @type {number} */ id, /** @type {string} */ from, /** @type {string} */ to, /** @type {string} */ narr) =>
  `SC${String(id).padStart(4, "0")} | ${from}-${to} | scene ${id} | NARR: ${narr} | SHOTS: (1) R2 a thing | SRC: x · Q1 "thing"`;

const NUMBERED = [
  line(1, "0:00:00", "0:00:06", "In 1935 the dam was the largest concrete structure on Earth."),
  line(2, "0:00:06", "0:00:12", "The river ran quiet below."),
  line(3, "0:00:12", "0:00:18", "96 workers died in the first year."),
].join("\n");

test("houseEdit leans in on the spoken number, once, inside the scene's own edges", () => {
  const out = houseEdit(NUMBERED);
  assert.equal(out.length, 2, JSON.stringify(out));
  assert.deepEqual(out.map((e) => e.scene), ["SC0001", "SC0003"]);
  const at = Number(out[0].punchIns[0].split(":")[2]);
  assert.ok(at > 0.3 && at < 5.7, `0:00:00.3 < 0:00:0${at} < 0:00:05.7`);
  for (const e of out) assert.equal(e.why, "code: the spoken number lands");
});

test("houseEdit leaves a chapter with no numerals alone: no decoration for its own sake", () => {
  const quiet = [line(1, "0:00:00", "0:00:06", "The river ran quiet below the wall."), line(2, "0:00:06", "0:00:12", "Nothing moved in the heat.")].join("\n");
  assert.deepEqual(houseEdit(quiet), []);
});

test("a silent director still leaves the film with accents, and the validator accepts them", async () => {
  const silent = { call: async () => ({ text: "I cannot answer.", stopReason: "end_turn" }) };
  const cut = await directEdit({ markdown: NUMBERED, chapter: "C1", brain: /** @type {any} */ (silent) });
  assert.equal(cut.stats.punchIns, 2, JSON.stringify(cut.stats));
  assert.equal(cut.stats.dropped, 0, "the code's own accents must not be dropped by the validator");
  assert.equal(cut.fromBrain, 0);
});

test("a director's own punch-ins are never added to by the code", async () => {
  const director = { call: async () => ({ text: '```json\n{"scenes":[{"scene":"SC0002","punchIns":["0:00:08.0"],"why":"the quiet beat"}]}\n```', stopReason: "end_turn" }) };
  const cut = await directEdit({ markdown: NUMBERED, chapter: "C1", brain: /** @type {any} */ (director) });
  assert.equal(cut.stats.punchIns, 1, JSON.stringify(cut.stats));
  assert.equal(cut.edit.scenes.find((/** @type {any} */ s) => s.scene === "SC0002")?.punchIns.length, 1);
  assert.ok(!cut.edit.scenes.some((/** @type {any} */ s) => s.scene === "SC0001"), "no house accent on top of a directed edit");
});
