import assert from "node:assert/strict";
import test from "node:test";
import { OWNERS, proofMarkdown, proofNumbers } from "../src/proof-numbers.mjs";

test("box 12: the proof numbers of a fixture film, each miss naming the file that owns it", () => {
  const video = [
    ...Array.from({ length: 10 }, (_, i) => ({ start: i * 3, url: `https://p/${i % 8}.jpg` })), // 10 pictures, 8 distinct, all in the first 30 s
    { start: 31, graphic: { template: "geomap" } }, { start: 40, counter: true },
  ];
  const p = proofNumbers({
    video, planned: { designed: 3 }, report: { stats: { designedPlanned: 3, designedShots: 2, threeDShots: 0 }, master: { black: [{ start: 12, end: 13 }], freezes: [], verdict: "pass" } },
    match: { share: 85, matched: 17, shots: 20 }, sound: { parts: [{ id: "sync", measured: true, value: { off: 0 }, reason: "3 graphic number(s) matched" }] }, soft: 2,
  });
  const by = Object.fromEntries(p.numbers.map((n) => [n.id, n]));
  assert.equal(by.distinctPictures.value, 0.8);
  assert.equal(by.distinctPictures.ok, false);
  assert.equal(by.namesSubject.ok, false);
  assert.equal(by.blackFrames.value, 1);
  assert.equal(by.freezes.ok, true);
  assert.equal(by.cardsDrawn.ok, false, "3 planned, 2 drawn");
  assert.equal(by.firstThirtyCuts.value, 9);
  assert.equal(by.syncOffsets.ok, true);
  assert.equal(by.masterGate.ok, true);
  assert.equal(by.softPictures.ok, false);
  assert.equal(by.openingTitleCard.ok, true);
  assert.equal(by.avgShotSeconds.ok, true);
  assert.equal(by.longestShotSeconds.value, 9, "the shot at 31 s runs 9 s to the next cut");
  assert.equal(by.longestShotSeconds.ok, false);
  assert.equal(by.repeatsWithin60.value, 2, "two of the eight pictures come back inside 60 s");
  // B1: the motion numbers are part of the proof, measured or "not measured", never an unearned pass.
  assert.equal(by.patternBreaksPerMinute.value, 3);
  assert.equal(by.patternBreaksPerMinute.ok, false, "the one 31 s stretch without a break is over the 30 s law");
  assert.equal(by.coldOpenHook.ok, false, "no dramatic moment and no title in this fixture");
  assert.equal(by.longestStillSeconds.ok, null, "the fixture has no stills, so the still law is not measured");
  assert.equal(p.measured, 15);
  assert.equal(p.misses.length, 9);
  assert.equal(proofNumbers({ video: [{ start: 0, end: 4, type: "card", shotType: "title" }] }).numbers.find((n) => n.id === "openingTitleCard")?.ok, false);
  assert.ok(p.misses.every((m) => /fix in [a-z/.-]+\.m?js/.test(m)));
  assert.match(p.misses[0], new RegExp(OWNERS.distinctPictures.replace(/[./]/g, "\\$&")));
  assert.match(proofMarkdown(p), /\| softPictures \| 2 \| 0 left \| NO \|/);
});

test("box 12: a number the run did not write is not measured and never a pass", () => {
  const p = proofNumbers({});
  assert.equal(p.measured, 0);
  assert.equal(p.misses.length, 0);
  assert.ok(p.numbers.every((n) => n.ok === null && /^not measured/.test(n.reason)));
});

test("the beats of one shot (SC0002-1, SC0002-1.2) are one picture shot, not a repeat", () => {
  const video = [{ id: "SC0002-1", url: "https://p/a.jpg" }, { id: "SC0002-1.2", url: "https://p/a.jpg" }, { id: "SC0003-1", url: "https://p/b.jpg" }, { id: "SC0004-1", url: "https://p/a.jpg" }]
    .map((v, i) => ({ ...v, start: i * 3 }));
  const by = Object.fromEntries(proofNumbers({ video }).numbers.map((n) => [n.id, n]));
  assert.equal(by.distinctPictures.value, 0.667, "3 shots, 2 distinct pictures");
});

test("distinctPictures: a held picture (contiguous) shows no new picture and is not a picture shot of its own", () => {
  const u = "https://x/a.jpg";
  const p = proofNumbers({ video: [{ id: "SC1-1", start: 0, url: u }, { id: "SC1-2", start: 4, url: u, contiguous: true }, { id: "SC2-1", start: 8, url: "https://x/b.jpg" }] });
  const d = p.numbers.find((n) => n.id === "distinctPictures");
  assert.equal(d?.value, 1);
  const r = p.numbers.find((n) => n.id === "repeatsWithin60");
  assert.equal(r?.value, 0);
});

test("opening cuts do not count the opening frame or a continuous take split into beats", () => {
  const video = [
    { start: 0, end: 3, type: "clip", url: "a", still: true },
    { start: 3, end: 6, type: "clip", url: "a", still: true },
    { start: 6, end: 9, type: "clip", url: "b", sourceIn: 10 },
    { start: 9, end: 12, type: "clip", url: "b", sourceIn: 13 },
    { start: 12, end: 31, type: "clip", url: "c", sourceIn: 0 },
    { start: 31, end: 35, type: "clip", url: "d" },
  ];
  const n = proofNumbers({ video }).numbers.find(n => n.id === "firstThirtyCuts");
  assert.equal(n.value, 2);
  assert.equal(n.ok, false);
  assert.match(n.reason, /not a rendered cut count/);
});

test("cards drawn: the renderer's own planned and drawn counts, 3D included, and a card found empty is not a drawn card", () => {
  const video = [{ id: "A", start: 0, graphic: {} }, { id: "B", start: 4, graphic: {} }, { id: "C", start: 8, url: "u", counter: true }];
  const cards = (/** @type {any} */ stats, /** @type {any[]} */ findings = []) => {
    const n = proofNumbers({ video, planned: { designed: 1 }, report: { stats, agents: { results: [{ findings }] } } }).numbers.find((x) => x.id === "cardsDrawn");
    assert.ok(n);
    return n;
  };
  assert.equal(cards({ designedPlanned: 2, designedShots: 1, threeDShots: 1 }).ok, true);
  assert.match(cards({ designedPlanned: 2, designedShots: 2 }).reason, /until 25 Dec 2026: 3 of 1/);
  assert.equal(cards({ designedPlanned: 2, designedShots: 1 }).ok, false, "a lost card is a miss");
  const empty = (/** @type {string} */ shot, severity = "block") => [{ code: "critic.diagram", severity, shot }];
  assert.equal(cards({ designedPlanned: 2, designedShots: 2 }, empty("B")).ok, false);
  assert.equal(cards({ designedPlanned: 2, designedShots: 2 }, empty("B", "warn")).ok, true, "only the edge warning");
  assert.equal(cards({ designedPlanned: 2, designedShots: 2 }, empty("C")).ok, true, "a picture is not a drawn card");
  assert.equal(cards({ designedShots: 2 }).ok, null, "no planned count: not measured, never a pass");
});
