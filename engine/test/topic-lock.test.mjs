// J2: topic-locked picture search. Fixture: the Hyatt voice film's timeline (run 47621529965): 16 distinct pictures, most about something else.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { topicLockFor, topicLocked, onTopicShare, lockQueries, stems } from "../src/topic-lock.mjs";
import { PACK_MECH } from "../../render/graphics/pack-mechanism.mjs";

const pack = JSON.parse(readFileSync(new URL("../data/topic-packs/hyatt-regency-walkway.json", import.meta.url), "utf8"));
const lock = topicLockFor(pack, PACK_MECH);
const fx = JSON.parse(readFileSync(new URL("./fixtures/hyatt-blank-shots.json", import.meta.url), "utf8"));

test("J2: the lock is read from the pack: entities, place, mechanism", () => {
  assert.ok(lock.entities.includes("hyatt") && lock.entities.includes("walkway"));
  assert.ok(lock.place.includes("city") && lock.place.includes("missouri"));
  assert.ok(lock.mechanism.includes("rod") && lock.mechanism.includes("beam"));
  assert.equal(topicLockFor(null), null);
});

test("J2: on-topic pictures pass, off-topic stock and other buildings are refused", () => {
  const yes = ["Kansas City Hyatt Regency Walkways Collapse 11.gif", "Hyatt Regency collapse end view.PNG", "Hyatt Regency Crown Center Kansas City MO.jpg", "Hyatt Regency walkway box beam hanger rod detail"];
  const no = ["chairs, empty, concept, desert, business, leadership, insurance", "Hyatt Regency Columbus walkway", "I35W Collapse Salvage Efforts", "Nieuwjaarsspeech Jack Mikkers 2017", "National Bureau of Investigation headquarters Finland", "Halloween 1981 Kennett Missouri USA", "Zoom meeting"];
  for (const t of yes) assert.equal(topicLocked({ title: t }, lock).ok, true, t);
  for (const t of no) assert.equal(topicLocked({ title: t }, lock).ok, false, t);
  assert.equal(topicLocked({ title: "anything", source: "topic-pack" }, lock).ok, true);
  assert.equal(topicLocked({ title: "chairs" }, null).ok, true);
});

test("J2: measured on the Hyatt timeline before the lock: most distinct pictures are off-topic", () => {
  const m = onTopicShare(fx.video, lock);
  console.log(`Hyatt timeline: ${m.onTopic} of ${m.distinct} distinct pictures on-topic (${Math.round(m.share * 100)}%)`);
  assert.equal(m.distinct, 16);
  assert.ok(m.share <= 0.2, `before: ${m.share}`);
});

test("J2: queries carry place, mechanism words of the line, and come first", () => {
  const q = lockQueries(lock, "The second floor walkway hung from the rod and the box beam.");
  assert.ok(q[0].includes("hyatt regency") && q[0].includes("kansas"), q[0]);
  assert.ok(q.some((x) => x.includes("rod") || x.includes("beam")), q.join("|"));
  assert.deepEqual(lockQueries(null, "x"), []);
  assert.deepEqual(stems("The Hyatt walkways"), ["hyatt", "walkway"]);
});

test("J2 measured on the Hyatt timeline: off-topic pictures refused, blank 0, no picture back within 60 s", async () => {
  const { repairEmptyShots, emptyShots, returnsInWindow } = await import("../src/blank-shots.mjs");
  const video = structuredClone(fx.video);
  // The renderer's preflight: the unusable file plus every picture that fails the lock (titles gathered per URL, as render-film does).
  const bad = new Set(fx.bad);
  const by = new Map();
  for (const v of video) if (v.type === "clip" && v.url) { const e = by.get(v.url) ?? { titles: new Set(), page: v.sourcePageUrl }; if (v.sourceTitle) e.titles.add(v.sourceTitle); by.set(v.url, e); }
  for (const [url, e] of by) if (!topicLocked({ title: [...e.titles].join(" "), sourcePageUrl: e.page }, lock).ok) bad.add(url);
  const before = { empty: emptyShots(video, bad).length, returns: returnsInWindow(video, 60, bad).length, offTopicPictures: bad.size - 1 };
  const { repairEmptyShots: fix } = await import("../src/blank-shots.mjs");
  const r = fix(video, { bad, noReturns: true, captions: fx.captions, mech: { preset: "hanger-rod-double", words: ["rod", "rods", "hanger", "beam", "walkway"] }, title: "Hyatt Regency" });
  const after = { empty: emptyShots(video, bad).length, returns: returnsInWindow(video, 60, bad).length };
  const still = onTopicShare(video, lock);
  console.log(`J2 Hyatt: empty ${before.empty} -> ${after.empty}; returns within 60 s ${before.returns} -> ${after.returns}; off-topic pictures refused ${before.offTopicPictures}; on-topic share of distinct pictures 13% -> ${Math.round(still.share * 100)}% (${still.onTopic}/${still.distinct}); repairs`, r.to);
  assert.equal(after.empty, 0);
  assert.equal(after.returns, 0);
  assert.ok(still.offTopic === 0, `off-topic pictures left: ${still.off.map((o) => o.url.slice(-40))}`);
  void repairEmptyShots;
});

test("J2b: run 47730197818 found no pack: the index slug differs from the file name; the file is found and the lock works without a pack too", async () => {
  const { packFileFor, topicPackForQuery } = await import("../src/topic-packs.mjs");
  const names = ["hyatt-regency-walkway", "i-35w-bridge", "tacoma-narrows"];
  const tp = topicPackForQuery("Hyatt Regency walkway collapse, Kansas City, 1981");
  assert.equal(tp.slug, "hyatt-regency-walkway-collapse");
  assert.equal(packFileFor(names, tp.slug), "hyatt-regency-walkway");
  assert.equal(packFileFor(names, "i-35w-bridge"), "i-35w-bridge");
  assert.equal(packFileFor(names, "something-else"), null);
  // No pack file: the index name and aliases plus the typed topic's place and year are enough.
  const bare = topicLockFor({ title: tp.name, shotScript: { aliases: tp.aliases } }, {}, "Hyatt Regency walkway collapse, Kansas City, 1981");
  assert.ok(bare.place.includes("city") && bare.years.includes("1981"));
  assert.equal(topicLocked({ title: "Kansas City Hyatt Regency Walkways Collapse 1.gif" }, bare).ok, true);
  for (const t of ["Hyatt Regency Columbus walkway", "Halloween 1981 Kennett Missouri USA", "chairs, empty, concept, business"]) assert.equal(topicLocked({ title: t }, bare).ok, false, t);
});
