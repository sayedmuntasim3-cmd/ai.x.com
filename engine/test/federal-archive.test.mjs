import assert from "node:assert/strict";
import { test } from "node:test";
import { FEDERAL_CHANNELS, FEDERAL_MOTION, channelMap, federalMotion, parseIsoDuration, watchRows } from "../src/federal-archive.mjs";

/** One `videos.list` item in the shape the Data API returns it. */
const item = (/** @type {string} */ id, /** @type {string} */ channelId, /** @type {string} */ duration, /** @type {any} */ o = {}) => ({
  id,
  snippet: { title: o.title ?? "A film", channelId, channelTitle: o.channel ?? "An archive", publishedAt: "2010-06-01T00:00:00Z" },
  contentDetails: { duration },
  statistics: { viewCount: String(o.views ?? 1000) },
  status: { embeddable: o.embeddable ?? true, privacyStatus: o.privacy ?? "public" },
});

const channels = new Map([
  ["UC1", { archive: "CSB", name: "U.S. Chemical Safety Board" }],
  ["UC2", { archive: "NASA", name: "NASA" }],
]);

test("a YouTube duration is read as seconds, and a broken one as zero", () => {
  assert.equal(parseIsoDuration("PT1M30S"), 90);
  assert.equal(parseIsoDuration("PT2H"), 7200);
  assert.equal(parseIsoDuration("PT45S"), 45);
  assert.equal(parseIsoDuration("P0D"), 0);
  assert.equal(parseIsoDuration(""), 0);
  assert.equal(parseIsoDuration(undefined), 0);
});

test("the archives are the ones §7 names, and each says what it owns", () => {
  const archives = FEDERAL_CHANNELS.map((c) => c.archive);
  for (const named of ["CSB", "USCG", "NOAA", "BOEM", "DVIDS"]) assert.ok(archives.includes(named), `${named} is searched`);
  for (const c of FEDERAL_CHANNELS) {
    assert.match(c.handle, /^@[\w-]+$/, `${c.archive} has a handle`);
    assert.ok(c.owns.length > 20, `${c.archive} says what its footage shows`);
  }
});

test("only an archive's own public, embeddable, long-enough film counts as §7 motion", () => {
  const rows = federalMotion([
    item("AAAAAAAAAAA", "UC1", "PT6M", { title: "CSB animation: the blowout preventer" }),
    item("BBBBBBBBBBB", "UC2", "PT20S", { title: "A 20 s clip" }),          // too short to cut a shot from
    item("CCCCCCCCCCC", "UC1", "PT6M", { embeddable: false }),             // the archive forbids embedding
    item("DDDDDDDDDDD", "UC9", "PT6M", { title: "A reupload by somebody else" }), // not the archive itself
    item("EEEEEEEEEEE", "UC2", "PT10M", { privacy: "unlisted" }),          // not public
  ], channels);
  assert.deepEqual(rows.map((r) => r.archive), ["CSB"]);
  assert.equal(rows[0].id, "AAAAAAAAAAA");
  assert.equal(rows[0].seconds, 360);
  assert.equal(rows[0].url, "https://www.youtube.com/watch?v=AAAAAAAAAAA");
  assert.ok(FEDERAL_MOTION.minSeconds >= 30);
});

test("the watcher's rows keep the watcher's own floors: 1M views, 8 to 45 minutes, English", () => {
  const rows = watchRows([
    item("FFFFFFFFFFF", "UC9", "PT40M", { title: "Deepwater Horizon: the full story", views: 2_500_000, channel: "Plainly Difficult" }),
    item("GGGGGGGGGGG", "UC9", "PT40M", { title: "Deepwater Horizon", views: 900_000 }),        // under a million
    item("HHHHHHHHHHH", "UC9", "PT5M", { title: "Deepwater Horizon in five minutes", views: 4_000_000 }), // too short
    item("IIIIIIIIIII", "UC9", "PT40M", { title: "डीपवॉटर होराइज़न", views: 3_000_000 }),        // not English
    item("JJJJJJJJJJJ", "UC9", "PT40M", { title: "Deepwater Horizon documentary", views: 1_100_000, embeddable: false }),
    item("KKKKKKKKKKK", "UC9", "PT13M", { title: "5 Monster Waves Caught On Camera", views: 26_000_000 }), // the genre, not the topic
    item("FFFFFFFFFFF", "UC9", "PT40M", { title: "Deepwater Horizon: the full story", views: 2_500_000 }), // the same film twice
  ], channels);
  assert.deepEqual(rows.map((r) => r.id), ["FFFFFFFFFFF"]);
  assert.equal(rows[0].durationSeconds, 2400);
  assert.equal(rows[0].pillar, "engineering-disaster");
  assert.equal(rows[0].views, 2_500_000);
});

test("a handle is matched to its channel id, and a stranger's channel is not federal", () => {
  const map = channelMap([
    { id: "UC1", snippet: { customUrl: "@uscsb", title: "USCSB" } },
    { id: "UC2", snippet: { customUrl: "@NASA", title: "NASA" } },
    { id: "UC3", snippet: { customUrl: "@somechannel", title: "Somebody" } },
  ]);
  assert.equal(map.get("UC1")?.archive, "CSB");
  assert.equal(map.get("UC2")?.archive, "NASA");
  assert.equal(map.has("UC3"), false);
});
