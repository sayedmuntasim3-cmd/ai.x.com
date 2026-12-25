/** What Deepwater film 51599706635 showed: a frozen spare photograph, impacts on drawings, photographs read as text pages, an undated 1930 photograph. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { movedStill } from "../src/still-moves.mjs";
import { shakeOnImpacts, softenGraphicHits } from "../src/impact-shake.mjs";
import { nameWornPictures } from "../src/shot-look-name.mjs";
import { yearOfShot } from "../src/era.mjs";
import { impactSync, motionBreath } from "../src/motion.mjs";

test("a photograph that takes a refused clip's place while it is drawn moves", () => {
  const v = { id: "a", type: "clip", still: true, frames: 52, start: 0, end: 1.733, motion: "none" };
  Object.assign(v, movedStill(v, 30));
  assert.equal(motionBreath([v]).frozen.length, 0);
  assert.equal(v.motion, "push");
});

test("an impact on a finished drawing becomes a whoosh; on a picture it stays and shakes", () => {
  const video = [
    { id: "p", type: "clip", url: "u", start: 0, end: 5 },
    { id: "d", type: "card", shotType: "diagram", start: 5, end: 11, graphic: { template: "mechanism", data: {} } },
  ];
  const sfx = [{ token: "AUTO-IMPACT", kind: "hit", start: 2, end: 3.1 }, { token: "AUTO-BOOM", kind: "hit", start: 5, end: 7.4 }, { token: "SFX-RIVER", kind: "bed", start: 5, end: 11 }];
  assert.equal(softenGraphicHits(sfx, video), 1);
  assert.deepEqual(sfx.map((s) => s.token), ["AUTO-IMPACT", "AUTO-WHOOSH", "SFX-RIVER"]);
  assert.equal(impactSync(sfx, shakeOnImpacts(video, sfx).video).missing.length, 0);
});

test("a photograph on a former card's shot is named a picture; a card, and a picture with words, keep their name", () => {
  const video = [{ type: "clip", url: "u", shotType: "kinetic-type", text: "" }, { type: "card", shotType: "kinetic-type", text: "11 deaths" }, { type: "clip", url: "u", shotType: "document", text: "A letter" }];
  assert.equal(nameWornPictures(video), 1);
  assert.deepEqual(video.map((v) => v.shotType), ["archival-video", "kinetic-type", "document"]);
});

test("a title that ends in the photograph's whole date dates it; a year of the event in a title does not", () => {
  assert.equal(yearOfShot({ sourceTitle: "Drilling outfit, hole #117, Belchertown, Mass., Mar. 22, 1930" }), 1930);
  assert.equal(yearOfShot({ sourceTitle: "Memorial of the 1889 flood" }), null);
  assert.equal(yearOfShot({ sourceTitle: "Ruins on May 31, 1889 seen from the memorial" }), null);
});
