import test from "node:test";
import assert from "node:assert/strict";

test("a plain card has a slow light moving behind its words, a different one for each card", async () => {
  const { livingCard } = await import("./render-film.mjs");
  const a = livingCard("S012", 1920, 1080, 30);
  const b = livingCard("S013", 1920, 1080, 30);
  assert.equal(a.input[3].startsWith("gradients=s=192x108:r=30:"), true, "drawn small, so it costs about what the flat card did");
  assert.notEqual(a.input[3], b.input[3], "two cards in a row do not share one pattern");
  assert.deepEqual(livingCard("S012", 1920, 1080, 30), a, "the same card draws the same way every render");
  assert.ok(a.filters.includes("scale=1920:1080:flags=bicubic"), "blown up to the film's size");
});
