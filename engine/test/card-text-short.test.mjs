import test from "node:test";
import assert from "node:assert/strict";
import { shortCardText, shortenCards, backdropCards } from "../src/card-text.mjs";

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
