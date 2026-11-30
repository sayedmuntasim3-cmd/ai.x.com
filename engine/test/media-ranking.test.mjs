import test from "node:test";
import assert from "node:assert/strict";
import { mergeResults, relevanceTier } from "../src/open-archives-lib.mjs";

/** One candidate as the archives return it, with the band the Library search attaches. */
const row = (query, title, score, extra = {}) => ({
  id: `${title}|${score}`,
  source: "nasa",
  title,
  score,
  rankTier: relevanceTier(query, { title, ...extra }),
  pageUrl: `https://example.test/${encodeURIComponent(title)}`,
  fullUrl: `https://example.test/${encodeURIComponent(title)}.jpg`,
  ...extra,
});

const titles = (results) => results.map((r) => r.title);

test("\"Hallo\" ranks a whole-word title above \"Halloween\" (the reported case)", () => {
  const query = "Hallo";
  const fixtures = [
    row(query, "White House Halloween: a child dressed as a clown", 0.95, { source: "nasa" }),
    row(query, "Halloween pumpkins on a porch", 0.9),
    row(query, "Hallo German culture and traditions", 0.62),
    row(query, "Hallo, wie geht es dir?", 0.7),
  ];
  assert.equal(relevanceTier(query, { title: "Halloween" }), 1, "Halloween is a prefix match only");
  assert.equal(relevanceTier(query, { title: "Hallo German culture" }), 4, "Hallo is a whole word");
  assert.deepEqual(titles(mergeResults(fixtures, 10)), [
    "Hallo, wie geht es dir?",
    "Hallo German culture and traditions",
    "White House Halloween: a child dressed as a clown",
    "Halloween pumpkins on a porch",
  ]);
});

test("\"Apollo 11 launch\": the phrase match stays on top, even with a lower quality score", () => {
  const query = "Apollo 11 launch";
  const fixtures = [
    row(query, "Apollo 11 crew portrait", 0.99),
    row(query, "Apollo 11: The Launch", 0.95),
    row(query, "Launch pad 39A before Apollo 11", 0.8),
    row(query, "Apollo 11 Launch, July 1969", 0.5),
  ];
  assert.equal(relevanceTier(query, { title: "Apollo 11 Launch, July 1969" }), 4);
  assert.equal(relevanceTier(query, { title: "Apollo 11: The Launch" }), 3, "all words, not together");
  assert.equal(relevanceTier(query, { title: "Apollo 11 crew portrait" }), 0);
  assert.deepEqual(titles(mergeResults(fixtures, 10)), [
    "Apollo 11 Launch, July 1969",
    "Apollo 11: The Launch",
    "Launch pad 39A before Apollo 11",
    "Apollo 11 crew portrait",
  ]);
});

test("accented words match their unaccented spelling, and tags count one band below the title", () => {
  assert.equal(relevanceTier("Catedral de Sevilla", { title: "Catedral de Sevilla" }), 4);
  assert.equal(relevanceTier("Angel Falls", { title: "Ángel Falls" }), 4);
  assert.equal(relevanceTier("Ángel Falls", { title: "Angel Falls" }), 4);
  assert.equal(relevanceTier("Hallo", { title: "Halloween" }), 1);
  assert.equal(relevanceTier("Angel", { title: "Los Angeles" }), 1, "prefix only, never a whole-word band");
  assert.equal(relevanceTier("Hoover Dam", { title: "Aerial survey", description: "The Hoover Dam in 1936" }), 2);
  assert.equal(relevanceTier("Hoover Dam", { title: "Hoover Dam before the concrete" }), 4);
  assert.equal(relevanceTier("launch", { title: "Launches of 1969" }), 3, "a plain plural is the same word, not the same phrase");
});

test("ties inside a band keep the old quality order", () => {
  const query = "Hallo";
  const fixtures = [
    row(query, "Hallo Austria", 0.71),
    row(query, "Hallo Schweiz", 0.93),
    row(query, "Halloween", 0.99),
  ];
  assert.deepEqual(titles(mergeResults(fixtures, 10)), ["Hallo Schweiz", "Hallo Austria", "Halloween"]);
});

test("mergeResults still ranks rows from older callers that carry no band", () => {
  const rows = [
    { id: "b", source: "nasa", title: "B", score: 0.9, pageUrl: "https://x.test/b", fullUrl: "https://x.test/b.jpg" },
    { id: "a", source: "nasa", title: "A", score: 0.4, pageUrl: "https://x.test/a", fullUrl: "https://x.test/a.jpg" },
  ];
  assert.deepEqual(titles(mergeResults(rows, 10)), ["B", "A"]);
});
