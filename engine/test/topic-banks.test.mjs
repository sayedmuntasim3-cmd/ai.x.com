import assert from "node:assert/strict";
import test from "node:test";
import { filterBank, qualityOk, bankForTopic, pickFromBank, nextRung, FALLBACK_LADDER } from "../src/topic-banks.mjs";

test("quality filter drops small and bad-licence assets", () => {
  const assets = [
    { id: "a", width: 2000, licence: "CC0-1.0" },
    { id: "b", width: 800, licence: "CC0-1.0" },
    { id: "c", width: 2000, licence: "GARBAGE" },
    { id: "d", width: 2000, licence: "CC0-1.0", watermark: true },
  ];
  const out = filterBank(assets);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, "a");
});

test("video quality uses height", () => {
  assert.equal(qualityOk({ kind: "video", height: 720, licence: "PD" }), true);
  assert.equal(qualityOk({ kind: "video", height: 480, licence: "PD" }), false);
});

test("bankForTopic fuzzy match", () => {
  const banks = { "katrina levees": [{ id: "x", width: 2000, licence: "PD" }] };
  const b = bankForTopic(banks, "katrina");
  assert.equal(b.length, 1);
});

test("pickFromBank skips used", () => {
  const bank = [{ id: "a", width: 2000, licence: "PD" }, { id: "b", width: 2000, licence: "PD" }];
  const used = new Set(["a"]);
  const p = pickFromBank(bank, used);
  assert.equal(p.id, "b");
});

test("fallback ladder order", () => {
  assert.equal(nextRung("topic-bank"), "free-sources");
  assert.equal(nextRung("fallback-card"), null);
  assert.ok(FALLBACK_LADDER.includes("labelled-illustration"));
});
// ---- B1 part 2: the banks themselves -------------------------------------------------------------

import { BANK_ALL, BANK_TOPICS, assetOnTopic, bankLicence, bankMediaResult, bankRelevance, bankStatus, bankProvider, mediaKindOf, rankBankAssets, topicForQuery, bankIndexUrl, bankManifestUrl } from "../src/topic-banks.mjs";

const FIRE = { id: "a".repeat(16), topic: "deepwater-horizon", kind: "photo", title: "Deepwater Horizon on fire", caption: "The rig burns in the Gulf of Mexico", credit: "US Coast Guard", licence: "PUBLIC-DOMAIN", file: "aaa.jpg", width: 1920, height: 1440, year: "2010", place: "Gulf of Mexico", keywords: ["deepwater horizon", "fire"] };
const BOOM = { id: "b".repeat(16), topic: "deepwater-horizon", kind: "photo", title: "Containment boom", caption: "Boom across the Gulf", licence: "CC0-1.0", file: "bbb.jpg", width: 1600, height: 900, year: "2010", keywords: ["boom"] };
const CLIP = { id: "c".repeat(16), topic: "deepwater-horizon", kind: "footage", title: "Offshore platform at sea", licence: "CC-BY", file: "ccc.webm", width: 1920, height: 1080, durationSeconds: 12 };
const WEAK = { id: "d".repeat(16), topic: "deepwater-horizon", kind: "photo", title: "An unrelated beach", licence: "CC0-1.0", file: "ddd.jpg", width: 1920, height: 1080 };

test("every topic has the harvest terms a builder needs", () => {
  assert.equal(BANK_TOPICS.length, 21, "the ten banks plus the six the shot scripts added, plus the Quebec Bridge, Old River, Hoover, Golden Gate and Panama");
  for (const id of ["st-francis-dam", "teton-dam", "silver-bridge", "boston-molasses-flood", "oroville-dam", "johnstown-flood", "quebec-bridge", "old-river-control"]) {
    assert.ok(BANK_TOPICS.some((t) => t.id === id), `${id} needs its bank`);
  }
  for (const t of BANK_TOPICS) {
    assert.match(t.id, /^[a-z0-9-]+$/, t.id);
    assert.ok(t.title && t.aliases.length && t.commonsQueries.length, t.id);
  }
  assert.ok(BANK_TOPICS[0].id === "deepwater-horizon", "the deepest bank is the owner's first subject");
});

test("a bank is asked only for the event it names, never for a mood word", () => {
  const index = { topics: [{ id: "deepwater-horizon", title: "Deepwater Horizon", aliases: ["macondo", "bp oil spill"], assets: 400 }] };
  assert.equal(topicForQuery(index, "The Deepwater Horizon crew watched the pressure rise")?.id, "deepwater-horizon");
  assert.equal(topicForQuery(index, "BP oil spill clean-up on the beach")?.id, "deepwater-horizon");
  assert.equal(topicForQuery(index, "a storm over the Gulf")?.id ?? null, null);
  assert.equal(topicForQuery({}, "Deepwater Horizon") ?? null, null, "no index, no claim");
});

test("the ranking puts the shot's own names and year first", () => {
  const list = rankBankAssets([WEAK, BOOM, FIRE, CLIP], "Deepwater Horizon on fire 2010", { kind: "image" });
  assert.equal(list[0].asset.id, FIRE.id);
  assert.ok(list[0].relevance > list[list.length - 1].relevance);
  assert.ok(list.every((x) => mediaKindOf(x.asset) === "image"), "footage is never offered as a still");
  assert.equal(rankBankAssets([FIRE], "fire", { used: new Set([FIRE.id]) }).length, 0, "a picture already shown is not picked again");
});

test("the clip score is blended, not allowed to float junk to the top", () => {
  const junk = { ...WEAK, clip: 1 };
  const list = rankBankAssets([junk, FIRE], "Deepwater Horizon on fire", { kind: "image" });
  assert.equal(list[0].asset.id, FIRE.id, "a high clip score on an unrelated picture still loses");
  assert.ok(bankRelevance({ ...FIRE, clip: 1 }, "Deepwater Horizon on fire") > bankRelevance(FIRE, "Deepwater Horizon on fire"));
});

test("a bank asset becomes an engine MediaResult with its credit and a licence the film may use", () => {
  const r = bankMediaResult(FIRE, { topic: "deepwater-horizon", baseUrl: "https://x.test" });
  assert.equal(r.source, "topic-bank");
  assert.equal(r.mediaType, "image");
  assert.equal(r.mediaUrl, "https://x.test/api/banks/deepwater-horizon/files/aaa.jpg");
  assert.equal(r.creator, "US Coast Guard");
  assert.match(r.license, /public domain/i);
  assert.equal(bankLicence({ licence: "CC-BY", licenceVersion: "2.0" }).attributionRequired, true);
  // Share-alike with credit since 28 Dec (owner's decision): named, linked and credited like CC BY.
  assert.equal(bankLicence({ licence: "CC-BY-SA", licenceVersion: "3.0" }).license, "CC BY-SA 3.0");
  assert.equal(bankLicence({ licence: "CC-BY-SA" }).attributionRequired, true);
  assert.equal(bankLicence({ licence: "CC-BY-NC" }).license, "Public domain", "an unexpected code never passes as a licence");
});

test("the provider reads the index once, picks the topic, and falls back quietly", async () => {
  const urls = [];
  const index = { topics: [{ id: "deepwater-horizon", title: "Deepwater Horizon", aliases: ["macondo"], assets: 3 }] };
  const manifest = { topic: "deepwater-horizon", assets: [WEAK, BOOM, FIRE] };
  const fetch = async (/** @type {string} */ url) => {
    urls.push(url);
    if (url === bankIndexUrl("https://x.test")) return Response.json(index);
    if (url === bankManifestUrl("deepwater-horizon", "https://x.test")) return Response.json(manifest);
    return new Response("{}", { status: 404 });
  };
  const p = bankProvider({ baseUrl: "https://x.test", fetch, limit: 5 });
  const first = await p.search("the Deepwater Horizon rig on fire", "image");
  const second = await p.search("Deepwater Horizon containment boom", "image");
  assert.equal(first[0].source, "topic-bank");
  assert.equal(first[0].id, `topic-bank:deepwater-horizon:${FIRE.id}`);
  assert.ok(first.length > 0 && second.length > 0);
  assert.equal(urls.filter((u) => u.endsWith("index.json")).length, 1, "the index is read once and kept");
  assert.equal((await p.search("a quiet forest", "image")).length, 0, "another subject gets nothing from this bank");

  const missing = bankProvider({ baseUrl: "https://x.test", fetch: async () => new Response("no", { status: 404 }) });
  assert.deepEqual(await missing.search("Deepwater Horizon", "image"), [], "a 404 bank is no results, not a crash");
});

test("a shot query that never names the event still gets the film's bank (filmText)", async () => {
  const index = { topics: [{ id: "deepwater-horizon", title: "Deepwater Horizon", aliases: ["macondo"], assets: 3 }] };
  // Its own record names the spill, as this topic now asks (mustSay).
  const manifest = { topic: "deepwater-horizon", assets: [WEAK, { ...BOOM, caption: "Boom across the Gulf, Deepwater Horizon response" }, FIRE] };
  const fetch = async (/** @type {string} */ url) => url === bankIndexUrl("https://x.test") ? Response.json(index)
    : url === bankManifestUrl("deepwater-horizon", "https://x.test") ? Response.json(manifest) : new Response("{}", { status: 404 });
  const bare = bankProvider({ baseUrl: "https://x.test", fetch });
  assert.equal((await bare.search("containment boom", "image")).length, 0, "without the film's topic the shot query finds no bank");
  const film = bankProvider({ baseUrl: "https://x.test", fetch, filmText: "Deepwater Horizon, 2010" });
  assert.ok((await film.search("containment boom", "image")).length > 0);
  assert.equal(await film.topicOf("containment boom"), "deepwater-horizon");
});

test("a film can tell a missing bank from an empty one before it runs", () => {
  const index = { topics: [{ id: "challenger", title: "Space Shuttle Challenger", aliases: ["challenger"], assets: 0 }] };
  assert.deepEqual(bankStatus(index, "Challenger: the booster that was never meant to fly"), { known: true, built: false, topic: "challenger", assets: 0 });
  assert.equal(bankStatus({ topics: [] }, "someone else's story").known, false);
});

test("a picture titled with another event is not this film's (Key Bridge 2024 in the Hyatt 1981 film)", async () => {
  const { otherEventOf } = await import("../src/topic-banks.mjs");
  assert.equal(otherEventOf("Key Bridge Response 2024 b-roll Salvage crews", "Hyatt Regency walkway collapse, Kansas City, 1981"), "francis-scott-key-bridge");
  assert.equal(otherEventOf("I-35W bridge collapse Minneapolis", "Hyatt Regency walkway collapse"), "i-35w-bridge");
  assert.equal(otherEventOf("Hyatt Regency Kansas City lobby", "Hyatt Regency walkway collapse"), "");
  assert.equal(otherEventOf("Gulf of Mexico shoreline", "Deepwater Horizon, 2010"), "");
  assert.equal(otherEventOf("Francis Runner grandcoulee.jpg", "St. Francis Dam failure, 1928"), "francis-turbine", "a turbine named Francis is not the dam");
  assert.equal(otherEventOf("St. Francis Dam, 1928", "St. Francis Dam failure, 1928"), "");
});

test("assetOnTopic: a namesake (another city's Hyatt Regency, algae, a contact sheet) is not the Hyatt walkway's picture", async () => {
  const { assetOnTopic, bankProvider } = await import("../src/topic-banks.mjs");
  const own = { id: "a", kind: "photo", title: "Figure 5.30 a", caption: "This photographs shows a side view of one of the collapsed walkways.", sourceUrl: "https://commons.wikimedia.org/wiki/File:Figure_5.30_a_-_NARA_-_70172364.jpg", keywords: ["Hyatt Regency walkway collapse"], width: 1920, height: 1516, licence: "PUBLIC-DOMAIN" };
  const skyline = { ...own, id: "b", title: "Views from Liberty Memorial 6119", caption: "Views from Liberty Memorial, The Westin Kansas City at Crown Center", sourceUrl: "x" };
  const tahoe = { ...own, id: "c", title: "Hyatt Regency Lake Tahoe Resort", caption: "Pool at the Hyatt Regency Lake Tahoe", sourceUrl: "https://commons.wikimedia.org/wiki/File:Tahoe.jpg" };
  const algae = { ...own, id: "d", title: "Spirogyra sp.", caption: "30 Jul 2022", sourceUrl: "y" };
  const byCategory = { ...own, id: "e", title: "Figure 5.7", caption: "a beam section", sourceUrl: "z", categories: ["Hyatt Regency walkway collapse"] };
  assert.equal(assetOnTopic(own, "hyatt-regency-walkway"), true);
  assert.equal(assetOnTopic(skyline, "hyatt-regency-walkway"), false, "a Crown Center view is not the walkways");
  assert.equal(assetOnTopic(byCategory, "hyatt-regency-walkway"), true);
  assert.equal(assetOnTopic(tahoe, "hyatt-regency-walkway"), false);
  assert.equal(assetOnTopic({ ...own, title: "Ford B1076 NLGRF photo contact sheet (1976-08-15)", caption: "Republican National Convention, Kansas City, Missouri", sourceUrl: "q" }, "hyatt-regency-walkway"), false, "the city alone is not the hotel");
  assert.equal(assetOnTopic(algae, "hyatt-regency-walkway"), false, "the copied keyword is not the picture's own record");
  assert.equal(assetOnTopic(algae, { id: "bare" }), true, "a topic without mustSay keeps every asset");
  assert.equal(assetOnTopic({ ...own, title: "Herbarium sheet, Teton River" }, "teton-dam"), false, "a specimen sheet that carries the place's name is not a scene");
  assert.equal(assetOnTopic({ ...own, title: "Untitled view", caption: "", sourceUrl: "q", categories: [], fromArticle: true }, "teton-dam"), true, "the event article's own picture need not repeat the name");
  const p = bankProvider({ topic: "hyatt-regency-walkway", manifest: { topic: "hyatt-regency-walkway", assets: [own, tahoe, algae] } });
  const got = await p.search("Hyatt Regency walkway collapse", "image");
  assert.deepEqual(got.map((r) => r.id), ["topic-bank:hyatt-regency-walkway:a"]);
});

test("bankTrusted: the film's own bank picture named in its own record is trusted; a namesake or another source is not", async () => {
  const { bankTrusted, bankMediaResult } = await import("../src/topic-banks.mjs");
  const film = "Hyatt Regency walkway collapse, Kansas City, 1981";
  const fig = bankMediaResult({ id: "a", title: "Figure 5.30 a", caption: "This photographs shows a side view of one of the collapsed walkways.", licence: "PUBLIC-DOMAIN" }, { topic: "hyatt-regency-walkway" });
  assert.equal(bankTrusted(fig, film), true);
  // The caption is also the title of a numbered file, so the namesake is built from its own record.
  const pool = bankMediaResult({ id: "a", title: "Figure 5.30 a", caption: "Pool at the Hyatt Regency Lake Tahoe", licence: "PUBLIC-DOMAIN" }, { topic: "hyatt-regency-walkway" });
  assert.equal(bankTrusted(pool, film), false);
  assert.equal(bankTrusted({ ...fig, source: "wikimedia" }, film), false);
  assert.equal(bankTrusted({ ...fig, bankTopic: "deepwater-horizon" }, film), false);
  const dw = bankMediaResult({ id: "b", title: "Deepwater Horizon fire, 21 April 2010" }, { topic: "deepwater-horizon" });
  assert.equal(bankTrusted(dw, "Deepwater Horizon"), true);
  assert.equal(bankTrusted({ ...dw, title: "oil rig at sea" }, "Deepwater Horizon"), false);
});

test("box 1: a record whose own category names the event is trusted; another Hyatt or plain stock is not", async () => {
  const { bankTrusted, recordTrusted, bankMediaResult } = await import("../src/topic-banks.mjs");
  const film = "Hyatt Regency walkway collapse, Kansas City, 1981";
  const fig = bankMediaResult({ id: "a", title: "Figure 5.6", caption: "Scope and content: rods and beams.", categories: ["Hyatt Regency walkway collapse", "PD US NIST"], file: "a.jpg" }, { topic: "hyatt-regency-walkway" });
  assert.deepEqual(fig.categories, ["Hyatt Regency walkway collapse", "PD US NIST"]);
  assert.equal(bankTrusted(fig, film), true);
  assert.equal(recordTrusted({ source: "wikimedia", title: "File:x.jpg", categories: ["Hyatt Regency walkway collapse"] }, film), true);
  assert.equal(recordTrusted({ source: "wikimedia", title: "Hyatt Regency Lake Tahoe lobby" }, film), false);
  assert.equal(recordTrusted({ source: "pixabay", title: "hyatt regency walkway collapse" }, film), false);
});

test("a small free figure whose own record names the event passes the quality gate as a document; a small photo of something else does not", async () => {
  const { qualityOk, bankFillList } = await import("../src/topic-banks.mjs");
  const base = { kind: "photo", licence: "PD", width: 400, height: 300 };
  assert.equal(qualityOk({ ...base, smallDocument: true }), true);
  assert.equal(qualityOk({ ...base }), false);
  assert.equal(qualityOk({ ...base, smallDocument: true, width: 200 }), false, "under 320 px is never kept");
  const list = bankFillList([{ id: "a", file: "a.png", kind: "photo", source: "wikimedia", title: "Hyatt Regency collapse support", licence: "CC-BY", smallDocument: true }], "hyatt-regency-walkway");
  assert.equal(list[0].document, true);
  assert.equal(list[0].photo, false, "a figure is not a photograph of the event");
});

test("Old River: the loose words old, river and control never let another place in (film 51231653336)", () => {
  const own = (/** @type {string} */ title) => assetOnTopic({ title }, "old-river-control");
  assert.ok(own("Old River Control Structure aerial view"));
  assert.ok(own("Morganza Spillway gates open, 2011"));
  for (const other of ["Ruins of an old tower, 1630 drawing", "St. Louis World's Fair exhibit", "Swift River dam, Massachusetts", "Old lock on the river at Keokuk", "Control room, Newark"]) assert.ok(!own(other), other);
  assert.ok(!assetOnTopic({ title: "Atchafalaya painting" }, { mustSay: ["atchafalaya"], refuse: ["painting"] }), "a file a person refused stays out");
});

test("the Deepwater bank keeps the spill's own files, never cooking oil, spacecraft or deep sea animals", () => {
  const on = (/** @type {any} */ a) => assetOnTopic({ keywords: ["Deepwater Horizon", "oil slick"], ...a }, "deepwater-horizon");
  assert.equal(on({ title: "Oil Leak from Damaged Well in Gulf of Mexico", caption: "Oil from the Deepwater Horizon rig" }), true);
  assert.equal(on({ title: "wok, frying pan, onion", caption: "oil spill boom" }), false);
  assert.equal(on({ title: "SpaceX Demo-2 Splashdown", caption: "Gulf of Mexico" }), false);
  assert.equal(on({ title: "Aplysina fulva", caption: "The Mesophotic and Deep Benthic Communities (MDBC) project, Deepwater Horizon settlement" }), false);
  assert.equal(on({ title: "BP’s Deepwater Horizon rig on fire in the Gulf of Mexico. (15010938489)", caption: "" }), false, "it shows oil burnt on open water");
});

test("a neighbourhood's name counts only for a picture of the period", () => {
  const at = (/** @type {string} */ year) => assetOnTopic({ title: "Hanover Street, North End", year }, "boston-molasses-flood");
  assert.equal(at("1912"), true);
  assert.equal(at("2011"), false);
  assert.equal(at(""), false);
  assert.equal(assetOnTopic({ title: "Boston molasses area map", year: "" }, "boston-molasses-flood"), false);
  assert.equal(assetOnTopic({ title: "Great Molasses Flood marker", year: "2011" }, "boston-molasses-flood"), true);
});

test("a subject heading is not the street", () => {
  assert.equal(assetOnTopic({ title: "Trafalgar Square", description: "plazas commercial streets England", year: "1908" }, "boston-molasses-flood"), false);
});

test("a stock clip is the event only by the event's own name, and half the rivers of America are not Johnstown's (25 Dec)", async () => {
  const { assetOnTopic } = await import("../src/topic-banks.mjs");
  const on = (title, sourceUrl) => assetOnTopic({ title, sourceUrl }, "johnstown-flood");
  assert.equal(on("dam, drought, aerial, drone, reservoir, dry lakebed", "https://pixabay.com/videos/id-89765/"), false);
  assert.equal(on("Best Practices for Backcountry Camping (Big South Fork National River)", "https://archive.org/details/nps-video-biso"), false);
  assert.equal(on("South Fork Rivanna Dam", "https://commons.wikimedia.org/wiki/File:South_Fork_Rivanna_Dam.png"), false);
  assert.equal(on("Looking across the lakebed", "https://commons.wikimedia.org/wiki/File:Looking_across_the_lakebed.JPG"), true, "the park's own photographs stay");
  assert.equal(on("The remains of the South Fork Dam", "https://commons.wikimedia.org/x"), true);
  assert.equal(on("Johnstown, Pennsylvania from the air", "https://pixabay.com/videos/id-1/"), true);
});

test("a shared name is not the event: Surfside, Apollo and Key Bridge namesakes stay out of the bank (run 52985660615)", () => {
  const T = (/** @type {string} */ title, /** @type {string} */ id, caption = "") => assetOnTopic({ title, caption, kind: "image" }, id);
  for (const t of ["Sunrise at Surfside, Nantucket", "The \"Surfside,\" Gloucester, Mass.", "Margarita Sierra 1961", "Surfside Beach (Aruba)", "Airman's Medal and ribbon in presentation case", "Publix surfside fl", "Miami Beach - Ronald Manor Apartment Hotel, Surfside, Florida"]) assert.equal(T(t, "champlain-towers", "surfside 6"), false, t);
  for (const t of ["Surfside condominium collapse photo from Miami-Dade Fire Rescue 2", "Champlain Towers South (87th Terrace view, Surfside, Miami, FL)"]) assert.equal(T(t, "champlain-towers"), true, t);
  assert.equal(T("Apollo und Daphne II", "apollo-11"), false);
  assert.equal(T("DHS Secretary Alejandro Mayorkas Visits Surfside Condo Collapse Site (51390531)", "champlain-towers"), false, "an official's visit is not the event");
  assert.equal(T("President Biden Visit (53635680568)", "francis-scott-key-bridge", "Francis Scott Key Bridge"), false);
  assert.equal(T("AS11-42-6243 - Apollo 11", "apollo-11"), true);
  assert.equal(T("Aeroplane view of the Key Bridge and Georgetown College", "francis-scott-key-bridge"), false);
  assert.equal(T("Challenger Glacier crevasses", "challenger"), false);
});

test("a file whose title is only a number says what its caption says, number kept", async () => {
  const { saysTitle } = await import("../src/topic-banks.mjs");
  assert.equal(saysTitle({ title: "Figure 5.6", caption: "Scope and content: This photographs shows the damaged second and fourth floor walkways, along with debris from the fall. General notes: x" }), "The damaged second and fourth floor walkways, along with debris from the fall (Figure 5.6)");
  assert.equal(saysTitle({ title: "Figure 1", caption: "\u2014 Teton Dam location map." }), "Teton Dam location map (Figure 1)");
  assert.match(String(saysTitle({ title: "KSC-2011-1236", caption: "CAPE CANAVERAL, Fla. -- A crowd lays roses and pays their respects." })), /^A crowd lays roses/);
  assert.equal(saysTitle({ title: "E69728", caption: "The following information is on the negative sleeve" }), null);
  assert.equal(saysTitle({ title: "Hyatt Regency collapse floor view", caption: "a b c d" }), null);
  assert.equal(bankMediaResult({ id: "x", title: "Figure 3.8", caption: "Details of walkway stringers.", sourceUrl: "https://archive.org/x" }, { topic: "hyatt-regency-walkway" }).title, "Details of walkway stringers (Figure 3.8)");
});

test("BANK_ALL gives every usable still of the bank, not the best few for some words", async () => {
  const one = (i) => ({ id: `p${i}`, kind: "photo", source: "wikimedia", file: `p${i}.jpg`, title: i ? `Open water oil burn ${i}` : "Deepwater Horizon rig", caption: "Deepwater Horizon", width: 1920, height: 1280, licence: "PDM-1.0", sourceUrl: `https://commons.wikimedia.org/wiki/File:p${i}.jpg`, topic: "deepwater-horizon", bankTrusted: true });
  const assets = Array.from({ length: 40 }, (_, i) => one(i));
  const bank = bankProvider({ topic: "deepwater-horizon", manifest: { topic: "deepwater-horizon", assets }, index: { topics: [] } });
  assert.equal((await bank.search("oil burn", "image")).length, 24);
  assert.equal((await bank.search(BANK_ALL, "image")).length, 40);
  assert.equal((await bank.search(BANK_ALL, "video")).length, 0);
});
