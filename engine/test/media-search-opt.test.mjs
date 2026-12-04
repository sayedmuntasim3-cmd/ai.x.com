import assert from "node:assert/strict";
import { test } from "node:test";
import { optimizeQuery, relevanceScore, rankMedia } from "../src/media-search-opt.mjs";

test("optimizeQuery: returns queries for nasa", () => {
  const q = optimizeQuery("Tacoma Narrows Bridge collapse", "nasa");
  assert.ok(q.length > 0);
  assert.ok(q.length <= 8);
});

test("optimizeQuery: returns queries for dvids", () => {
  const q = optimizeQuery("bridge construction", "dvids");
  assert.ok(q.length > 0);
  assert.ok(q.includes("construction") || q.includes("bridge"));
});

test("optimizeQuery: fallback for unknown source", () => {
  const q = optimizeQuery("test topic", "unknown-source");
  assert.ok(q.length > 0);
});

test("relevanceScore: high for matching title", () => {
  const score = relevanceScore({ title: "Tacoma Narrows Bridge collapse engineering" }, "Tacoma Narrows Bridge collapse");
  assert.ok(score >= 60, `got ${score}`);
});

test("relevanceScore: low for unrelated", () => {
  const score = relevanceScore({ title: "Cat video" }, "Tacoma Narrows Bridge collapse");
  assert.ok(score < 40, `got ${score}`);
});

test("rankMedia: sorts by relevance", () => {
  const results = [
    { title: "Cat video" },
    { title: "Tacoma Narrows Bridge collapse engineering" },
  ];
  const ranked = rankMedia(results, "Tacoma Narrows Bridge collapse");
  assert.equal(ranked[0].result.title, "Tacoma Narrows Bridge collapse engineering");
});