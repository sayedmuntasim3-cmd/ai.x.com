// With no ordered pictures a film's plan is what it was without this feature.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { loadOrdered } from "./ordered-pictures.mjs";

test("no ordered files: nothing is loaded, with or without the switch", () => {
  assert.equal(loadOrdered({ ZUPONA_ORDERED_FILES: "/nonexistent/files.json" }), null);
  assert.equal(loadOrdered({ ZUPONA_ORDERED_PICTURES: "off" }), null);
});

test("no ordered files: the plan is only touched inside `if (ordered)`", () => {
  const src = readFileSync(new URL("./render-film.mjs", import.meta.url), "utf8");
  for (const call of ["seatOrdered(t.video", "rehomeDisplaced(t.video"]) {
    const at = src.indexOf(call), open = src.lastIndexOf("if (ordered) {", at);
    assert.ok(open > 0 && !src.slice(open, at).includes("\n  }\n"), call);
  }
  // Every other use of the loaded list adds nothing when there is none.
  assert.deepEqual(src.match(/loadOrdered\(\).{0,16}/g).filter((x) => !/^loadOrdered\(\)(\?\.(first|records) \?\? \[\]|;)/.test(x)), []);
});
