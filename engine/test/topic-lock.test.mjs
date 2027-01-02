// J2: topic-locked picture search. Fixture: the Hyatt voice film's timeline (run 47621529965): 16 distinct pictures, most about something else.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generalThings, topicLockFor, topicLocked, onTopicShare, lockQueries, stems, strangerRecord, eventBeforeItsTime } from "../src/topic-lock.mjs";
import { topicPackForQuery } from "../src/topic-packs.mjs";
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

test("J4: excluded pictures are refused even from the bank; the bank's own pictures pass", () => {
  const withEx = topicLockFor(pack, PACK_MECH);
  assert.ok(withEx.excluded.length >= 10, "the pack flags the off-topic pictures run 47730197818 showed");
  assert.equal(topicLocked({ title: "x", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Halloween_1981_Kennett_Missouri_USA.jpg" }, withEx).ok, false);
  assert.match(topicLocked({ title: "x", mediaUrl: "https://cdn.pixabay.com/video/2016/04/05/2709-161671404_large.mp4", sourcePageUrl: "https://pixabay.com/videos/id-2709/" }, withEx).why, /excluded/);
  assert.equal(topicLocked({ title: "Figure 5.4", source: "topic-bank" }, withEx).ok, true);
  assert.ok(pack.knownBad !== undefined, "nothing deleted from the pack");
});

test("J4 measured on the Hyatt timeline: plain cards fall under 15% when the topic's own bank (44 report figures) is offered", async () => {
  const { repairEmptyShots, plainCardShare } = await import("../src/blank-shots.mjs");
  const { designFill } = await import("../../render/design-fill.mjs");
  const run = (extra) => {
    const video = structuredClone(fx.video);
    const bad = new Set(fx.bad);
    const by = new Map();
    for (const v of video) if (v.type === "clip" && v.url) { const e = by.get(v.url) ?? { titles: new Set(), page: v.sourcePageUrl }; if (v.sourceTitle) e.titles.add(v.sourceTitle); by.set(v.url, e); }
    const exLock = topicLockFor(pack, PACK_MECH);
    for (const [url, e] of by) if (!topicLocked({ title: [...e.titles].join(" "), sourcePageUrl: e.page, mediaUrl: url }, exLock).ok) bad.add(url);
    repairEmptyShots(video, { window: 60, bad, noReturns: true, extra, accept: (c) => topicLocked(c, exLock).ok, captions: fx.captions, mech: { preset: "hanger-rod-double", words: ["rod", "rods", "hanger", "beam", "walkway"] }, title: "Hyatt Regency" });
    // The plan's next step: what no picture fits is drawn from its own words (render/design-fill.mjs), as guardTimeline does after the fill.
    designFill(video, { captions: fx.captions });
    return { video, share: plainCardShare(video) };
  };
  // The bank as C1 harvests it: the report's figures, each with the report's own caption (here a stand-in list of 44 captions of that shape).
  const figures = Array.from({ length: 44 }, (_, i) => ({ url: `https://ai-x-com.sayedmuntasim3.workers.dev/api/banks/hyatt-regency-walkway/files/fig${i}.jpg`, still: true, title: `Figure ${5 + Math.floor(i / 10)}.${i % 10 + 1}`, caption: ["side view of the collapsed walkway", "the hanger rod and box beam detail", "damaged second and fourth floor walkways", "the atrium after the collapse"][i % 4], source: "topic-bank" }));
  const before = run([]);
  const after = run(figures);
  console.log(`J4 Hyatt: plain cards ${Math.round(before.share.share * 100)}% (${before.share.plain}/${before.share.total}) -> ${Math.round(after.share.share * 100)}% (${after.share.plain}/${after.share.total}) with 44 bank figures`);
  assert.ok(after.share.share < 0.15, `cards ${after.share.share}`);
  assert.ok(after.share.share < before.share.share);
  const pics = new Set(after.video.filter((v) => v.type === "clip").map((v) => v.url));
  assert.ok(pics.size >= 30, `distinct pictures ${pics.size}`);
});

test("a general picture passes when it names two engineering things of the narration, and claims no disaster or other place", () => {
  const said = "The drilling rig pumped mud down the pipe to the offshore well. An explosion at the refinery killed fifteen workers. The oil began to flow.";
  const l = topicLockFor({ title: "Deepwater Horizon explosion" }, {}, "Deepwater Horizon explosion, Gulf of Mexico, 2010", said);
  for (const title of ["oil rig, offshore, platform, sea", "refinery, oil, industry, night, pipes", "drilling rig, workers, pipe"]) assert.equal(topicLocked({ title }, l).ok, true, title);
  for (const title of ["Oil rig on fire, offshore", "Piper Alpha oil rig disaster", "meeting, business, oil, well", "oil painting", "sunset, sea, waves"]) assert.equal(topicLocked({ title }, l).ok, false, title);
  assert.equal(topicLocked({ title: "oil rig, offshore" }, topicLockFor({ title: "Deepwater Horizon explosion" })).ok, false, "without the narration the lock is as strict as before");
});

test("a general picture names a definite thing, not only an industry", () => {
  const l = topicLockFor({ title: "Deepwater Horizon explosion" }, {}, "", "The drill went through rock to oil and gas. The rig stood over the well.");
  assert.equal(topicLocked({ title: "oil, gas, industry, business park" }, l).ok, false);
  assert.deepEqual(generalThings({ title: "drill, rig, oil, sky" }, l), ["drill", "rig"]);
  assert.equal(generalThings({ title: "Deepwater Horizon on fire" }, l), null);
});

test("A one-word title of a kind of event makes no lock; the subject's full name in a row is on topic", () => {
  assert.equal(topicLockFor({ title: "Flood", shotScript: { aliases: ["flood"] } }, PACK_MECH, "Old River Control Structure 1973 flood"), null);
  const dw = topicLockFor({ title: "Deepwater Horizon explosion" }, PACK_MECH, "Deepwater Horizon");
  assert.equal(topicLocked({ title: "Deepwater Horizon offshore drilling unit on fire" }, dw).ok, true);
  assert.equal(topicLocked({ title: "Coast Guard Cutter James on patrol" }, dw).ok, false);
});

test("Another subject's archive record is a stranger; a view of the film's own river is not", () => {
  const said = "In 1973 the Mississippi nearly left its bed in Louisiana. Captain Shreve cut the loop.";
  for (const t of ["Chicopee River, Red Bridge dam, Ludlow", "VIEW OF INTERIOR AND CENTRAL CONTROL PANEL, OLD KEOKUK LOCK", "A-3 Test Stand construction update", "Home Movie: Norma Sanders Collection"]) assert.equal(strangerRecord({ title: t }, said), true, t);
  for (const t of ["Mississippi River Delta", "Ancient Courses Mississippi River Meander Belt", "View of Louisiana from orbit"]) assert.equal(strangerRecord({ title: t }, said), false, t);
});

test("A generic one-word pack is not the pack of a longer topic", () => {
  assert.equal(topicPackForQuery("Old River Control Structure 1973 flood"), null);
  assert.equal(topicPackForQuery("Flood")?.slug, "flood");
  assert.equal(topicPackForQuery("Chernobyl disaster 1986")?.slug, "chernobyl-disaster");
});

test("time: the event's footage never sits on a line about an earlier year or what came before it", () => {
  const teton = "Teton Dam failure 1976";
  const line = "In 1973, the rock showed its hand.";
  for (const t of ["Teton 1976 flood", "Teton Dam collapse, June 5", "Aftermath of the 1976 flood in Rexburg", "Teton Dam, 1976"]) assert.equal(eventBeforeItsTime({ title: t }, line, teton), true, t);
  for (const t of ["Teton Dam under construction", "Teton River canyon", "Flood control outlet works", "The 1927 flood in Mississippi", "Geologists drilling, 1973"]) assert.equal(eventBeforeItsTime({ title: t }, line, teton), false, t);
  assert.equal(eventBeforeItsTime({ title: "Teton Dam collapse" }, "Months before the dam failed, engineers saw wet rock.", teton), true);
  for (const l of ["On June 5, 1976, the wall gave way.", "From 1973 to 1976 the rock kept leaking.", "The water tore through the dam."]) assert.equal(eventBeforeItsTime({ title: "Teton 1976 flood" }, l, teton), false, l);
  assert.equal(eventBeforeItsTime({ title: "Teton 1976 flood" }, line, "Teton Dam"), false, "a topic with no year has no guard");
});

test("a record that names the film's own structure is not a stranger, though it is one built thing", () => {
  const own = ["Old River Control Structure", "low sill structure", "old river control"];
  const said = "In 1973 the Mississippi nearly left its bed in Louisiana.";
  assert.equal(strangerRecord({ title: "Low Sill Structure and lock, aerial" }, said, own), false);
  assert.equal(strangerRecord({ title: "Old River Auxillary Control Structure" }, said, own), false);
  assert.equal(strangerRecord({ title: "OLD CENTRAL CONTROL STATION, LOCK - Mississippi River" }, said, own), true);
  assert.equal(strangerRecord({ title: "OLD KEOKUK LOCK" }, said, own), true);
});

test("one word cannot be both the subject and the place: another Surfside is refused, the collapse is kept (run 52985660615)", () => {
  const l = topicLockFor({ title: "Champlain Towers South", shotScript: { aliases: ["surfside"] } }, PACK_MECH, "Champlain Towers, Surfside, Florida, 2021");
  for (const t of ["Surfside Cafe, Rotherslade", "Sunrise at Surfside, Nantucket", "View of Surfside Townsite at Sunrise"]) assert.equal(topicLocked({ title: t }, l).ok, false, t);
  for (const t of ["Surfside condominium collapse photo from Miami-Dade Fire Rescue 6", "Champlain Towers South, Surfside"]) assert.equal(topicLocked({ title: t }, l).ok, true, t);
});

test("a story whose place shares its name is locked by the words beside the name", () => {
  const l = topicLockFor({ title: "Willow Island disaster", placeText: "Willow Island, West Virginia", sharedName: { name: "willow island", with: ["west virginia", "1978", "cooling tower"] }, shotScript: { aliases: ["pleasants power station"] }, timeline: [{ text: "1978" }] }, {}, "Willow Island disaster");
  for (const t of ["Willow Tree Farm, Sunk Island", "Willow Island Lock and Dam", "Seed on Willow Island in Alaska"]) assert.equal(topicLocked({ title: t }, l).ok, false, t);
  for (const t of ["Willow Island cooling tower collapse 1978", "Pleasants Power Station, Belmont, West Virginia"]) assert.equal(topicLocked({ title: t }, l).ok, true, t);
});

test("another thing of the same name in the same state is not the story (run 53099089402)", () => {
  const l = topicLockFor({ title: "Buffalo Creek flood", placeText: "Buffalo Creek, West Virginia", sharedName: { name: "buffalo creek", with: ["west virginia", "1972"] }, shotScript: { aliases: [] }, timeline: [{ text: "1972" }] }, {}, "Buffalo Creek flood");
  for (const t of ["BRIDGE PLATE - Buffalo Creek Bridge, U.S. Route 19, spanning Buffalo Creek, West Virginia", "North Fork of Crazy Woman Creek Bridge, Buffalo, Johnson County, Wyoming"]) assert.equal(topicLocked({ title: t }, l).ok, false, t);
  for (const t of ["Slag heap on Buffalo Creek near Man and Logan, West Virginia", "Buffalo Creek Bridge destroyed by the flood, West Virginia"]) assert.equal(topicLocked({ title: t }, l).ok, true, t);
});
