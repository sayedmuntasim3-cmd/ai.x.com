import test from "node:test";
import assert from "node:assert/strict";
import { shortCardText, shortenCards, backdropCards, cleanCardText } from "../src/card-text.mjs";
import { unphrasedToPictures } from "../../render/card-laws.mjs";
import { overItsPicture } from "../../render/render-film.mjs";

const wc = (s) => s.split(/\s+/).length;
test("short cards keep the numbers and names, in spoken order, at most 7 words, no dangling end", () => {
  const cases = [
    "And for three of those years, its owners had been warned in writing that something was wrong.",
    "At 1.22 in the morning on June 24, 2021, a 12-story building collapsed in Surfside.",
    "It was part of a three-building complex, and it had 136 units.",
    "One of them died shortly after arriving at the hospital.",
  ];
  for (const c of cases) {
    const s = shortCardText(c);
    assert.ok(wc(s) <= 7 && wc(s) >= 3, s);
    assert.ok(!/\b(and|of|the|a|to|in)$/i.test(s.replace(/[.,]$/, "")), s);
    assert.ok(c.toLowerCase().includes(s.toLowerCase().replace(/[.,]$/, "")), `"${s}" is a run of the sentence`);
  }
  assert.match(shortCardText(cases[1]), /1\.22|June 24|12-story|2021|Surfside/);
  assert.equal(shortCardText("Champlain Towers South."), "Champlain Towers South.");
});
test("shortenCards leaves designed cards alone and keeps the full sentence in `said`", () => {
  const v = [
    { id: "a", type: "card", text: "One of them died shortly after arriving at the hospital.", start: 0, end: 4 },
    { id: "b", type: "card", text: "A very long label on a paper card that must stay as it is for the reader", style: "paper", start: 4, end: 8 },
    { id: "c", type: "card", text: "114 people died in this long sentence of ten words total", counter: true, start: 8, end: 12 },
  ];
  const r = shortenCards(v);
  assert.equal(r.shortened.length, 1);
  assert.equal(v[0].said, "One of them died shortly after arriving at the hospital.");
  assert.ok(wc(v[0].text) <= 7);
  assert.equal(v[1].text.startsWith("A very long label"), true);
});
test("a words card gets the neighbouring picture as its backdrop, else the next unused pool picture", () => {
  const v = [
    { id: "p", type: "clip", url: "u1", start: 0, end: 4 },
    { id: "c1", type: "card", text: "Cards need pictures", start: 4, end: 8 },
    { id: "c2", type: "card", text: "Another card here", start: 8, end: 12 },
    { id: "c3", type: "card", text: "And a third card", start: 12, end: 16 },
  ];
  const r = backdropCards(v, { pool: [{ url: "p1" }, { url: "p2" }] });
  assert.equal(v[1].backdrop, "u1");
  assert.equal(v[2].backdrop, "p1");
  assert.equal(v[3].backdrop, "p2");
  assert.equal(r.bare, 0);
  assert.equal(backdropCards([{ id: "x", type: "card", text: "alone" }], {}).bare, 1);
});
test("a date stamp and a number set as type also get a picture behind them; a drawing keeps its own ground", () => {
  // Run 51286365009: SC0051-1 and SC0154-2 (date stamps) and twelve number cards stood as a few small words on black.
  const pic = (id, url, start) => ({ id, type: "clip", url, start, end: start + 4 });
  const v = [
    pic("a", "u1", 0), { id: "SC0051-1", type: "card", shotType: "datestamp", text: "Then, in 1973, the rock showed its hand.", start: 4, end: 9, graphic: { template: "datestamp", data: { date: "1973", label: "the rock showed its hand" } } },
    pic("b", "u2", 9), { id: "SC0014-3", type: "card", shotType: "kinetic-type", counter: true, text: "12 miles", start: 13, end: 16 },
    pic("c", "u3", 16), { id: "SC0049-1", type: "card", shotType: "diagram", text: "The grout curtain", start: 20, end: 26, graphic: { template: "mechanism", data: {} } },
  ];
  backdropCards(v);
  assert.equal(v[1].backdrop, "u1");
  assert.equal(v[3].backdrop, "u2");
  assert.equal(v[5].backdrop, undefined);
  assert.equal(overItsPicture({ template: "datestamp" }, v[1]), true);
  assert.equal(overItsPicture({ template: "kinetic" }, v[3]), true);
  assert.equal(overItsPicture({ template: "mechanism" }, { backdrop: "u" }), false);
  assert.equal(overItsPicture({ template: "datestamp" }, {}), false, "with no picture found the drawn card stays as it was");
});

test("a card is cut only at a clause edge; a sentence with no whole short phrase gives its moment to a picture", () => {
  assert.equal(cleanCardText("They did not know how deep the hole was."), "");
  assert.equal(cleanCardText("The dam that was in danger was also the thing that was protecting everybody else."), "");
  assert.equal(cleanCardText("or whether the structure was standing in open water, on bare steel legs."), "The structure was standing in open water");
  assert.equal(cleanCardText("had"), "");
  const v = [
    { id: "p", type: "clip", url: "u1.jpg", sourcePageUrl: "page", licence: "CC BY 2.0", start: 0, end: 4 },
    { id: "c", type: "card", text: "They did not know how deep the hole was.", start: 4, end: 8, frames: 120 },
    { id: "d", type: "card", text: "A wall had fallen", start: 8, end: 12, frames: 120 },
  ];
  shortenCards(v);
  backdropCards(v);
  assert.deepEqual(unphrasedToPictures(v), ["c"]);
  assert.equal(v[1].type, "clip");
  assert.equal(v[1].url, "u1.jpg");
  assert.equal(v[1].sourcePageUrl, "page");
  assert.equal(v[1].text, "");
  assert.equal(v[1].said, "They did not know how deep the hole was.");
  assert.equal(v[2].type, "card");
  assert.equal(v.some((x) => "noPhrase" in x), false);
});
