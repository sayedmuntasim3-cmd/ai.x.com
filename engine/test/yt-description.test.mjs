import assert from "node:assert/strict";
import { test } from "node:test";
import { formatTimestamp, buildChapters, generateDescription, shortDescription } from "../src/yt-description.mjs";

test("formatTimestamp: seconds only", () => {
  assert.equal(formatTimestamp(65), "1:05");
});

test("formatTimestamp: hours", () => {
  assert.equal(formatTimestamp(3661), "1:01:01");
});

test("buildChapters: creates chapters from scenes", () => {
  const scenes = [
    { start: 0, end: 60, title: "Introduction" },
    { start: 90, end: 180, title: "The collapse" },
    { start: 200, end: 300, title: "Investigation" },
  ];
  const ch = buildChapters(scenes);
  assert.ok(ch.length >= 2);
  assert.equal(ch[0].time, 0);
});

test("buildChapters: empty scenes", () => {
  const ch = buildChapters([]);
  assert.equal(ch.length, 1);
  assert.equal(ch[0].time, 0);
});

test("generateDescription: includes chapters", () => {
  const desc = generateDescription({
    title: "The Bridge That Fell",
    description: "A documentary about the Tacoma Narrows Bridge collapse.",
    scenes: [
      { start: 0, end: 60, title: "The storm" },
      { start: 120, end: 180, title: "The collapse" },
    ],
    tags: ["engineering", "disaster"],
    channelName: "Zupona",
  });
  assert.ok(desc.includes("CHAPTERS:"));
  assert.ok(desc.includes("0:00"));
  assert.ok(desc.includes("#engineering"));
  assert.ok(desc.includes("Subscribe to Zupona"));
});

test("generateDescription: includes sources", () => {
  const desc = generateDescription({
    title: "Test",
    sources: [{ title: "NTSB Report", url: "https://example.com" }],
  });
  assert.ok(desc.includes("SOURCES:"));
  assert.ok(desc.includes("NTSB Report"));
});

test("shortDescription: truncates", () => {
  const long = "A".repeat(300);
  const short = shortDescription({ description: long });
  assert.ok(short.length <= 280);
  assert.ok(short.endsWith("..."));
});