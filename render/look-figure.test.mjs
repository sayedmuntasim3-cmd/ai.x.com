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
