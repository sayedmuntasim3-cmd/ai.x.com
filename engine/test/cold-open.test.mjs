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
  const early = coldOpen([shot("Q", 0, 4, { brief: "a crew" }), shot("C", 400, 405, { brief: "the dam failed", url: "https://archive.org/download/x/x.mp4", sourcePageUrl: "https://archive.org/details/x", sourceIn: 10 })]);
  assert.equal(early.video[0].sourceIn, 10, "3 s in would sit in the film's opening titles: the climax window itself");
});

test("teaser line: the voice cold open picks the collapse, not the contract's number (Teton run 50656075581)", async () => {
  const { pickTeaser } = await import("../src/teaser-voice.mjs");
  const lines = ["The story starts with a river and a promise.", "In December of nineteen seventy-one, a construction contract worth about thirty-nine million dollars was awarded.", "Engineers worked on the canyon walls for years.", "At eleven fifty-five in the morning, the crest of the dam sagged and collapsed into the hole.", "The water moved down the valley.", "Months later the inquiry began its work.", "Its report was long.", "The end came slowly."];
  let t = 0; const words = [];
  for (let k = 0; k < 40; k += 1) for (const w of "Filler words fill the first minute of the film here.".split(" ")) { words.push({ text: w, start: t, end: t + 0.36 }); t += 0.4; }
  for (const line of [...lines, ...Array(40).fill("Closing words fill the last part of the film now.")]) for (const w of line.split(" ")) { words.push({ text: w, start: t, end: t + 0.36 }); t += 0.4 + (/[.]$/.test(w) ? 0.3 : 0); }
  assert.match(pickTeaser(words)?.text ?? "", /collapsed/);
});
