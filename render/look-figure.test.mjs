import test from "node:test";
import assert from "node:assert/strict";
import { lookForShot } from "./look.mjs";

test("a report figure is not given a film-stock look; a dated photograph still is", () => {
  const fig = lookForShot({ type: "clip", still: true, brief: "R2 the 1981 collapse", sourceTitle: "NBSIR 82-2465 Figure 12 walkway connection" }, "documentary");
  assert.equal(fig.era, "house");
  const photo = lookForShot({ type: "clip", still: true, brief: "R2 the 1981 collapse", sourceTitle: "Aerial view of the hotel" }, "documentary");
  assert.notEqual(photo.era, "graphics");
  assert.ok(photo.year === 1981);
});

test("W4: every graded picture, whatever its era or source, ends with the same vignette and grain", async () => {
  const { lookForShot, FINISH } = await import("./look.mjs");
  const shots = [
    { type: "clip", still: true, year: 1925, sourceTitle: "Old print" }, // sepia
    { type: "clip", still: true, year: 1975 }, // faded
    { type: "clip", year: 2020, sourceTitle: "Stock footage" }, // modern
    { type: "clip", sourceTitle: "undated" }, // house
  ];
  for (const look of ["documentary", "forensic", "steel", "cinematic"]) {
    for (const v of shots) {
      const r = lookForShot(v, look);
      assert.ok(r.filter.endsWith(FINISH), `${look}/${r.era}: ${r.filter}`);
      assert.equal((r.filter.match(/vignette=/g) ?? []).length, 1, "one vignette, never two");
      assert.equal((r.filter.match(/noise=/g) ?? []).length, 1, "one grain, never two");
    }
  }
  assert.equal(lookForShot({ type: "card" }, "documentary").filter, "", "our own graphics stay clean");
});

test("a picture that keeps the flag of the words once laid over it is graded like every picture; a typed card stays clean", () => {
  // Teton film 727: 108 of 299 picture shots kept `kinetic: true` and went ungraded; the same photograph was loud, then calm, at one cut.
  const photo = { type: "clip", still: true, url: "x.jpg", colourised: true };
  assert.equal(lookForShot({ ...photo, kinetic: true }, "steel").filter, lookForShot(photo, "steel").filter);
  assert.notEqual(lookForShot({ ...photo, kinetic: true }, "steel").filter, "");
  assert.equal(lookForShot({ type: "card", kinetic: true, text: "Eleven people died." }, "steel").filter, "", "a typed card is our own graphic");
});
