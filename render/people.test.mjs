import test from "node:test";
import assert from "node:assert/strict";
import { nameCards } from "./people.mjs";

const shot = (id, start, extra = {}) => ({ id, type: "clip", start, end: start + 6, sourceTitle: "Drilling vessel at sea", ...extra });
const say = (...at) => at.map(([text, start]) => ({ text, start }));

test("a person's card: full the first time, the short name in the same colour after, never twice close together", () => {
  const video = [shot("a", 0), shot("b", 6), shot("c", 60)];
  const placed = nameCards(video, [{ name: "Randy Ezell", role: "Toolpusher", colour: "#ffc861" }], say(["Ezell", 1], ["Ezell's", 7], ["Ezell", 61]));
  assert.deepEqual(placed.map((p) => [p.id, p.small]), [["a", false], ["c", true]]);
  assert.deepEqual(video[2].moment.data, { name: "Ezell", small: true, colour: "#ffc861" });
});

test("no name over another card or drawing, and at most four people get a colour", () => {
  const video = [shot("a", 0, { graphic: {} }), ...[1, 2, 3, 4, 5].map((i) => shot(`s${i}`, i * 6))];
  const people = [1, 2, 3, 4, 5].map((i) => ({ name: `Man P${i}`, colour: "#ffffff" }));
  const placed = nameCards(video, people, say(["P1", 1], ["P1", 7], ["P2", 13], ["P3", 19], ["P4", 25], ["P5", 31]));
  assert.equal(placed[0].id, "s1");
  assert.equal(video[5].moment.data.colour, undefined);
});
