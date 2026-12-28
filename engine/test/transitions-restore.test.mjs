import test from "node:test";
import assert from "node:assert/strict";
import { restoreAskedTransitions } from "../src/transitions.mjs";

test("what the Edit Director asked for is put back on the cut into its scene; never on a dip, the first shot or a refused one; one flash in 30 s", () => {
  const shot = (id, scene, start, extra = {}) => ({ id, scene, start, end: start + 4, ...extra });
  const video = [shot("A-1", "SC1", 0), shot("B-1-V3", "SC2", 4), shot("C-2", "SC3", 8, { fadeIn: 0.5 }), shot("D-1", "SC4", 12, { governed: "flash" }),
    shot("E-1", "SC5", 16), shot("E-2", "SC5", 20), shot("G-1", "SC7", 30), shot("F-1", "SC6", 50)];
  const edits = [{ scenes: [{ scene: "SC1", transition: "whip" }, { scene: "SC2", transition: "zoom" }, { scene: "SC3", transition: "slide" }, { scene: "SC4", transition: "flash" },
    { scene: "SC5", transition: "flash" }, { scene: "SC7", transition: "glitch" }, { scene: "SC6", transition: "flash" }] }];
  const { restored } = restoreAskedTransitions(video, edits);
  assert.deepEqual(restored.map((r) => `${r.shot} ${r.kind}`), ["B-1-V3 zoom", "E-1 flash", "F-1 flash"]);
  assert.equal(video[0].transition, undefined, "the film's first shot");
  assert.equal(video[2].transition, undefined, "a dip");
  assert.equal(video[3].transition, undefined, "refused by the motion rules");
  assert.equal(video[5].transition, undefined, "only the cut into the scene");
  assert.equal(video[6].transition, undefined, "a glitch 14 s after a flash is refused");
  assert.equal(video[6].governed, "glitch", "and recorded as refused");
});
