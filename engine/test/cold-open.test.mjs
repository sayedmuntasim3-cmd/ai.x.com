import { test } from "node:test";
import assert from "node:assert/strict";
import { coldOpen } from "../src/cold-open.mjs";

const shot = (id, start, end, x = {}) => ({ id, start, end, type: "clip", url: `https://cdn.pixabay.com/${id}.mp4`, sourcePageUrl: `https://pixabay.com/videos/${id}`, brief: "", ...x });

test("cold open: the first picture shows the real footage of the collapse, a few seconds before the later shot's window", () => {
  const video = [
    shot("SC0001-1", 0, 4, { brief: "On the morning of June fifth a survey crew noticed muddy water", still: true }),
    shot("SC0002-1", 4, 9, { brief: "The dam was 305 feet tall" }),
    shot("SC0090-1", 700, 706, { brief: "At 11:57 the crest collapsed and a wall of water burst into the canyon", url: "https://archive.org/download/one/one.mp4", sourcePageUrl: "https://archive.org/details/one", sourceIn: 600, licence: "PD" }),
  ];
  const r = coldOpen(video);
  assert.equal(r.change?.id, "SC0001-1");
  assert.equal(r.video[0].url, "https://archive.org/download/one/one.mp4");
  assert.equal(r.video[0].sourceIn, 593);
  assert.equal(r.video[0].still, undefined);
  assert.equal(r.video[2].sourceIn, 600, "the climax shot itself is untouched");
});

test("cold open: stock footage of a flood never opens the film; nothing changes", () => {
  const video = [shot("A", 0, 4, { brief: "a crew noticed water" }), shot("B", 300, 305, { brief: "the dam collapsed" })];
  const r = coldOpen(video);
  assert.equal(r.change, null);
  assert.equal(r.video[0].url, video[0].url);
});

test("cold open: a card opening is left to the hook; the first picture shot within 8 s is used", () => {
  const video = [{ id: "T", start: 0, end: 3, type: "card", text: "11 DEAD" }, shot("P", 3, 7, { brief: "June 5 1976" }), shot("C", 400, 405, { brief: "the dam failed", url: "https://archive.org/download/x/x.mp4", sourcePageUrl: "https://archive.org/details/x", sourceIn: 30 })];
  const r = coldOpen(video);
  assert.equal(r.video[0].type, "card");
  assert.equal(r.change?.id, "P");
  assert.equal(r.video[1].sourceIn, 23);
});
