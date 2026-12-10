import test from "node:test";
import assert from "node:assert/strict";
import { PACK, scoreTitleAgainstLedger, titleShortlist, pairCheck, endScreen } from "../src/packaging-plus.mjs";
import { uploadKit, titleCheck } from "../src/upload-kit.mjs";

const market = {
  patterns: { titleFormulas: [{ name: "why-it-failed", lift: 1.5 }, { name: "how-why-what-opener", lift: 1.0 }], titleChars: { winnersMedian: 56 } },
  topics: [{ id: "a", title: "Hyatt Regency walkway", measured: true, reason: "r" }, { id: "b", title: "Oroville spillway crisis (2017)", measured: true, reason: "7 films" }, { id: "c", title: "Thin topic", measured: false, reason: "x" }],
};

test("a title over 60 characters is refused with its length", () => {
  const long = "Why the Hyatt Regency Walkway Collapse in Kansas City Killed 114 People";
  const s = scoreTitleAgainstLedger(long, market, { check: titleCheck });
  assert.equal(s.ok, false);
  assert.ok(s.problems.some((p) => /cuts titles over 60/.test(p)));
});

test("the ledger changes the order of passing titles, never the rules", () => {
  const r = titleShortlist(["Why the Dam Failed in 1928", "The Dam, 1928: a story", "The Dam Scam Exposed in 1928"], market, { stake: "s", check: titleCheck });
  assert.equal(r.titles[0].title, "Why the Dam Failed in 1928");
  assert.ok(r.refused.some((x) => /Scam/.test(x.title)), "an accusation with no finding stays refused");
});

test("the shortlist is at most five and says when it is short", () => {
  const c = Array.from({ length: 9 }, (_, i) => `Why Bridge ${i} Fell in 19${50 + i}`);
  const r = titleShortlist(c, market, {});
  assert.equal(r.titles.length, PACK.shortlist);
  assert.equal(titleShortlist(c.slice(0, 2), market, {}).short, true);
});

test("a thumbnail that repeats the title's words fails the pair check", () => {
  const bad = pairCheck("How A Small Change Killed 114 People", [{ id: "A", words: "114 DEAD" }, { id: "B", words: "A SMALL CHANGE" }, { id: "C", words: "THEY CAME TO DANCE" }]);
  assert.equal(bad.ok, false);
  assert.equal(bad.repeats.length, 2);
  const good = pairCheck("The Hyatt Regency Collapse, 1981: What Really Happened", [{ id: "A", words: "114 DEAD" }, { id: "C", words: "THEY CAME TO DANCE" }]);
  assert.equal(good.ok, true);
});

test("the end screen sits in the last 20 s and suggests another measured topic", () => {
  const e = endScreen({ durationSeconds: 395, topic: "Hyatt Regency walkway collapse, Kansas City, 1981", market });
  assert.equal(e.startsAt, 375);
  assert.equal(e.stamp, "6:15");
  assert.equal(e.next?.id, "b");
  assert.match(e.descriptionLine, /^Next: Oroville/);
  assert.equal(endScreen({ durationSeconds: 10, market: { topics: [] } }).next, null);
});

const scenes = [
  { sc: "S1", start: 0, end: 20, narration: "On July 17, 1981, 114 people died when two walkways fell in the Hyatt Regency lobby in Kansas City." },
  { sc: "S2", start: 20, end: 60, narration: "A small change to the hanger rods doubled the load on one connection." },
  { sc: "S3", start: 60, end: 100, narration: "Investigators found the box beam could hold only sixty percent of the load." },
  { sc: "S4", start: 100, end: 140, narration: "The engineers lost their licences after the hearing." },
];

test("uploadKit with a market: title within 60, five titles, no thumbnail repeats the title, end screen, Next line", () => {
  const kit = uploadKit({ topic: "Hyatt Regency walkway collapse, Kansas City, 1981", scenes, durationSeconds: 140, market, thumbnailBriefs: [{ id: "TH-A", words: "114 DEAD" }, { id: "TH-B", words: "THEY CAME TO DANCE" }, { id: "TH-C", words: "SIXTY PERCENT" }] });
  assert.ok([...kit.title].length <= PACK.titleMaxChars);
  assert.ok(kit.shortlist.length >= 1);
  assert.equal(kit.pairChecks.ok, true, kit.pairChecks.repeats.join(";"));
  assert.equal(kit.endScreen.startsAt, 120);
  assert.match(kit.description, /\nNext: /);
  for (const c of ["title-60", "thumbnail-not-title"]) assert.equal(kit.checks.find((x) => x.code === c)?.ok, true, c);
  assert.ok(kit.chapters.length === 0 || kit.chapters[0].stamp === "0:00");
});

test("uploadKit without a market is unchanged (no new fields filled)", () => {
  const kit = uploadKit({ topic: "Hyatt", scenes, durationSeconds: 140 });
  assert.deepEqual(kit.shortlist, []);
  assert.equal(kit.endScreen, null);
  assert.equal(kit.pairChecks, null);
});
