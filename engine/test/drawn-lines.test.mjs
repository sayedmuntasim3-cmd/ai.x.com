import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lineKind, lineKinds } from "../src/drawn-lines.mjs";

// [line, must be drawn, "tune" (Deepwater, 37) | "test" (Hyatt and Surfside, 44)], marked by hand from the words.
const rows = JSON.parse(readFileSync(new URL("./fixtures/drawn-lines.json", import.meta.url), "utf8"));

test("the word rules agree with the hand marks", () => {
  const right = rows.filter(([line, drawn]) => lineKind(line).drawn === drawn).length;
  assert.ok(right >= 65, `${right} of ${rows.length}`);
});

test("pressure in the rock must be drawn, a rig on fire need not", () => {
  assert.deepEqual(lineKind("Once the pressure in the rock wins, gas slips in."), { drawn: true, why: "inside" });
  assert.equal(lineKind("The rig burned and then sank into the Gulf.").drawn, false);
});

test("every spoken sentence gets its own time and kind", () => {
  const words = [["The", 0, 0.2], ["rig", 0.2, 0.6], ["sank.", 0.6, 1], ["It", 1.5, 1.7], ["cost", 1.7, 2], ["millions.", 2, 2.5]].map(([text, start, end]) => ({ text, start, end }));
  assert.deepEqual(lineKinds([{ words }]), [{ start: 0, end: 1, line: "The rig sank.", drawn: false, why: "" }, { start: 1.5, end: 2.5, line: "It cost millions.", drawn: true, why: "number" }]);
});
