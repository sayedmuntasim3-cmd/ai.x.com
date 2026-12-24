import test from "node:test";
import assert from "node:assert/strict";
import { replaceRepeats } from "../src/owner-repeat.mjs";
import { aboutTheReal, filmNames } from "../src/owner-choice.mjs";
import { labelAiShots } from "../src/owner-library.mjs";
import { aiPictures } from "../src/kit-credits.mjs";

const shot = (id, start, url, more = {}) => ({ id, type: "clip", url, still: true, start, end: start + 5, ...more });
const pick = (url, start) => ({ url, licence: "OWNER-LIBRARY", title: "water", aiGenerated: true, for: { id: url, start, end: start + 5 } });

test("the third showing inside ten minutes takes the line's own library picture, labelled", () => {
  const video = [shot("a", 0, "u"), shot("b", 30, "v"), shot("c", 60, "u"), shot("d", 90, "w"), shot("e", 120, "u")];
  const r = replaceRepeats(video, [pick("lib", 120)], { aiShareMax: 0.3 });
  assert.deepEqual(r.changed.map((c) => c.id), ["e"]);
  assert.equal(video[4].chip, "Illustration");
  assert.equal(video[4].aiGenerated, true);
  assert.equal(video[2].url, "u");
});

test("a repeat stays when the line speaks of the real event, or the picture was chosen for another line", () => {
  const video = [shot("a", 0, "u"), shot("b", 30, "v"), shot("c", 60, "u"), shot("d", 90, "w"), shot("e", 120, "u")];
  assert.equal(replaceRepeats(video, [pick("lib", 120)], { narrationAt: () => "He had tested the dam." }).changed.length, 0);
  assert.equal(replaceRepeats(video, [pick("lib", 500)]).changed.length, 0);
});

test("a line about the real event, a real person or a real place gets no AI picture", () => {
  const names = filmNames(["The water rose behind Mulholland's wall.", "Concrete is strong."]);
  for (const line of ["Mulholland built it.", "He had never failed.", "In 1928 the night was quiet.", "Water filled the valley.", "The dam held.", "Workers packed cracks with oakum.", "Why did a dam fail?"]) assert.equal(aboutTheReal(line, names), true, line);
  for (const line of ["Concrete holds well when it is squeezed.", "Water finds its way into rock.", "Engineers open valves to lower a reservoir.", "Dams are built with drains in the foundation."]) assert.equal(aboutTheReal(line, names), false, line);
});

test("a neighbour that holds a library picture is labelled too, and the upload kit counts it", () => {
  const video = [shot("a", 0, "lib", { ai: true, aiGenerated: true, chip: "Illustration" }), shot("b", 5, "lib", { chip: "drive.google.com" }), shot("c", 10, "real", { chip: "loc.gov" })];
  assert.deepEqual(labelAiShots(video, [{ url: "lib", aiGenerated: true }, { url: "real" }]), ["b"]);
  assert.equal(aiPictures(video), 2);
  assert.equal(video[2].chip, "loc.gov");
});
