import test from "node:test";
import assert from "node:assert/strict";
import { borrowedFits, keepToNamedLines, offeredTo } from "../src/bank-lines.mjs";
import { bankFillList, registerSeed } from "../src/topic-banks.mjs";

registerSeed({ id: "zed-creek-flood", title: "Zed Creek flood", aliases: ["zed creek flood"], place: "Saunders, West Virginia", year: "1972", mustSay: ["zed creek flood", "coal camp"], sharedName: { name: "zed creek", with: ["1972"] } });
const asset = (/** @type {string} */ id, /** @type {boolean} */ kindOnly) => ({ id, topic: "zed-creek-flood", kind: "photo", title: kindOnly ? "Company store, Grant Town" : "Zed Creek flood debris", file: `${id}.jpg`, licence: "PUBLIC-DOMAIN", source: "wikimedia", sourceUrl: `https://commons.wikimedia.org/wiki/File:${id}.jpg`, width: 1920, height: 1280, ...(kindOnly ? { kindOnly: true } : {}) });

test("a picture borrowed from another place never stands as the story's own place", () => {
  const [own, borrowed] = bankFillList([asset("own", false), asset("store", true)], "zed-creek-flood");
  assert.equal(own.borrowed, undefined);
  assert.ok(borrowed.borrowed.includes("zed creek") && borrowed.borrowed.includes("saunders"));
  for (const line of ["The Zed Creek coal camps lay below.", "Below the dam, sixteen small towns lay along the creek.", "In most coal camps above Saunders, the company owned the store."]) {
    assert.equal(offeredTo(borrowed, line), false, line);
    assert.equal(offeredTo(own, line), true, line);
  }
  assert.equal(borrowedFits(borrowed.borrowed, "In most coal camps the company owned the store."), true);
});

test("one already on screen under the story's own line gives way to the story's own picture", () => {
  const bank = bankFillList([asset("own", false), asset("store", true)], "zed-creek-flood");
  const video = [{ id: "s1", type: "clip", url: bank[1].url, still: true, start: 0, end: 4, said: "the Zed Creek flood debris" }];
  const r = keepToNamedLines(video, bank);
  assert.equal(r.changed.length, 1);
  assert.equal(video[0].url, bank[0].url);
});
