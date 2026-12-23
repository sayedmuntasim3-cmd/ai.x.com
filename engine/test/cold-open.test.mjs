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

test("moments: the film opens on the breach in its first second, even over a card, and the next stills become other moments", () => {
  const film = { kind: "video", url: "https://archive.org/download/x/x.mp4", page: "https://archive.org/details/x", title: "One Saturday Morning", license: "CC0", width: 640, seconds: 1268 };
  const moments = { moments: [{ id: "m0", ...film, at: 211, score: 1, rank: 0.83 }, { id: "m1", ...film, at: 213, score: 1, rank: 0.82 }, { id: "m2", ...film, at: 989, score: 0.99, rank: 0.8 }, { id: "m3", kind: "image", url: "https://c/b.jpg", page: "https://commons.wikimedia.org/wiki/File:Breach", title: "Breach of Teton Dam", score: 0.99, rank: 0.82, width: 1920, colour: 43 }, { id: "m4", kind: "image", url: "https://c/tiny.jpg", score: 0.99, rank: 0.9, width: 350 }] };
  const video = [{ id: "T", start: 0, end: 3, type: "card", text: "At 11.55", kinetic: true, counter: false }, shot("P", 3, 6, { sourceTitle: "Hoover Dam", credit: "Pixabay", chip: "Pixabay" }), { id: "N", start: 6, end: 9, type: "card", text: "2 minutes" }, shot("S", 9, 14, { still: true }), shot("L", 14, 18)];
  const r = coldOpen(video, { moments });
  assert.deepEqual(r.change?.moments?.map((m) => [m.id, m.moment]), [["T", "m0"], ["P", "m2"], ["S", "m3"]]);
  assert.equal(r.video[0].type, "clip");
  assert.equal(r.video[0].sourceIn, 210);
  assert.equal(r.video[0].kinetic, undefined);
  assert.equal(r.video[1].sourceTitle, "One Saturday Morning", "the picture's own record comes with it");
  assert.notEqual(r.video[1].chip, "Pixabay");
  assert.equal(r.video[2].text, "2 minutes", "the number card stays");
  assert.equal(r.video[2].backdrop, film.url, "over the event, never over black");
  assert.equal(r.video[3].still, true);
  assert.equal(r.video[4].url, video[4].url);
  assert.equal(video[0].type, "card", "the plan given is not changed");
});

test("a clock time is not the opening's hard number; the map's label is only the place", async () => {
  const { numberLine } = await import("../src/shot-plan.mjs");
  assert.equal(numberLine("At 11.55 in the morning, the crest of the dam sagged, and collapsed into the hole."), "");
  assert.match(numberLine("At 7:05 p.m. the walkways fell and 114 people died."), /114 people died/);
  const { mapPlaces } = await import("../src/timeline.mjs");
  assert.equal(mapPlaces('R1 diagram card map "Teton Dam" (43.9141, -111.5352) FX-MAP')[0].label, "Teton Dam");
});

test("no footage of the failure: the film opens on a photograph whose own record names it, never on one that only stands under the line", () => {
  const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {string} */ sourceTitle) => ({ id, type: "clip", still: true, start, end: start + 4, url: `https://upload.wikimedia.org/${id}.jpg`, sourcePageUrl: `https://commons.wikimedia.org/wiki/File:${id}.jpg`, sourceTitle });
  const said = () => "the dam collapsed";
  const r = coldOpen([shot("a", 0, "Canyon survey crew"), shot("b", 100, "Teton Dam memorial plaque after the flood"), shot("c", 200, "Breach of Teton Dam")], { narrationAt: said });
  assert.equal(r.video[0].url, "https://upload.wikimedia.org/c.jpg");
  assert.equal(r.video[0].coldOpen, true);
  assert.equal(coldOpen([shot("a", 0, "Canyon survey crew"), shot("d", 200, "Engineer portrait")], { narrationAt: said }).change, null);
});
