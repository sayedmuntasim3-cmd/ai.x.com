import assert from "node:assert/strict";
import { test } from "node:test";
import { capCardWords, breakCardRuns } from "./card-laws.mjs";
import { cardReadability, templateVariety } from "./film-laws.mjs";

const clip = (id, start) => ({ id, type: "clip", url: `u-${id}`, still: true, start, end: start + 4, move: { kind: "push" } });
const kin = (id, start, text) => ({ id, type: "card", shotType: "kinetic-type", kinetic: true, text, start, end: start + 3 });

test("W3: a card of eight words is cut to seven, and the law no longer finds it", () => {
  const video = [kin("A", 0, "The dam gave way at eleven fifty five that morning")];
  assert.equal(cardReadability(video).long.length, 1);
  const r = capCardWords(video);
  assert.equal(r.shortened.length, 1);
  assert.equal(cardReadability(video).long.length, 0, JSON.stringify(video[0]));
  assert.ok(video[0].said.startsWith("The dam"), "the full sentence stays in said");
});

test("W3: moment data text is capped too, a short card is left alone", () => {
  const video = [{ id: "M", type: "card", start: 0, end: 3, moment: { template: "quote", data: { quote: "one two three four five six seven eight nine ten" } } }, kin("B", 3, "Short card here")];
  capCardWords(video);
  assert.equal(cardReadability(video).long.length, 0);
  assert.equal(video[1].text, "Short card here");
});

test("W3: three kinetic cards in a row become two cards and a held picture; numbers and maps are never touched", () => {
  const video = [clip("P1", 0), kin("K1", 4, "first card words"), kin("K2", 7, "second card words"), kin("K3", 10, "third card words"), clip("P2", 13)];
  assert.ok(templateVariety(video).back.length >= 1 && templateVariety(video).darkRun.length >= 1);
  const r = breakCardRuns(video);
  assert.ok(r.held.length >= 1);
  const v = templateVariety(video);
  assert.equal(v.darkRun.length, 0);
  assert.equal(v.back.length, 0, JSON.stringify(v.back));
  const keep = [clip("P1", 0), { id: "N1", type: "card", counter: { to: 5 }, start: 4, end: 7 }, { id: "N2", type: "card", counter: { to: 6 }, start: 7, end: 10 }, { id: "N3", type: "card", counter: { to: 7 }, start: 10, end: 13 }, clip("P2", 13)];
  assert.equal(breakCardRuns(keep).held.length, 0, "a number is information, not filler");
});

test("W3 r2: kinetic words laid over photographs (type clip, still, url) are pictures, not a run of dark cards", () => {
  const over = (id, start) => ({ id, type: "clip", url: `u-${id}`, still: true, kinetic: true, text: "a caption", start, end: start + 4 });
  const video = [over("K1", 0), over("K2", 4), over("K3", 8), over("K4", 12)];
  const v = templateVariety(video);
  assert.equal(v.back.length, 0);
  assert.equal(v.darkRun.length, 0);
});
