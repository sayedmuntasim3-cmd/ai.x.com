import test from "node:test";
import assert from "node:assert/strict";
import { geocode, mapPointsFor, placeCandidates, topicPlacesFor } from "../src/gazetteer.mjs";

const reply = (results) => async () => ({ ok: true, json: async () => ({ results }) });
const KC = [
  { name: "Kansas City", admin1: "Missouri", country: "United States", latitude: 39.09973, longitude: -94.57857, population: 475378 },
  { name: "Kansas City", admin1: "Kansas", country: "United States", latitude: 39.11417, longitude: -94.62746, population: 156607 },
];
test("a region picks its own city; a bare name takes the largest", async () => {
  assert.equal((await geocode("Kansas City, Kansas", { fetch: reply(KC) })).lat, 39.1142);
  assert.equal((await geocode("Kansas City", { fetch: reply(KC) })).label, "Kansas City, Missouri");
});
test("a region nobody matches is no point at all, never a same-named place elsewhere", async () => {
  assert.equal(await geocode("North End, Boston", { fetch: reply([{ name: "North End", admin1: "Georgia", latitude: 31.2, longitude: -81.4, population: 10 }]) }), null);
  assert.equal(await geocode("", { fetch: reply([]) }), null);
});

test("placeCandidates: the places a narration names, never a sentence's first word", () => {
  const c = placeCandidates("Look at this tower rising out of the desert in Saudi Arabia. In Jeddah the work restarted. For a decade Dubai held the title. Imagine looking down from Jeddah.");
  assert.ok(c.includes("Saudi Arabia") && c.includes("Jeddah") && c.includes("Dubai"), c.join(" | "));
  assert.ok(!c.includes("Look") && !c.includes("Imagine") && !c.includes("In"), c.join(" | "));
});

test("mapPointsFor: only a big, exactly named place; one spot once; a failed lookup is skipped", async () => {
  /** @type {Record<string, any[]>} */
  const db = {
    Jeddah: [{ name: "Jeddah", admin1: "Mecca Region", latitude: 21.49, longitude: 39.186, population: 4697000, feature_code: "PPL" }],
    "Saudi Arabia": [{ name: "Saudi Arabia", latitude: 25, longitude: 45, population: 0, feature_code: "PCLI" }],
    American: [{ name: "Americana", latitude: -22.74, longitude: -47.33, population: 210000, feature_code: "PPL" }],
    Spire: [{ name: "Spire", latitude: 40, longitude: -1, population: 30, feature_code: "PPL" }],
    Jiddah: [{ name: "Jiddah", latitude: 21.49, longitude: 39.186, population: 4697000, feature_code: "PPL" }],
  };
  const fetch = /** @type {any} */ (async (/** @type {string} */ url) => {
    const name = decodeURIComponent(new URL(url).searchParams.get("name") ?? "");
    if (name === "Boom") throw new Error("network");
    return { ok: true, json: async () => ({ results: db[name] ?? [] }) };
  });
  const pts = await mapPointsFor(["Jeddah", "Saudi Arabia", "American", "Spire", "Jiddah", "Boom"], { fetch, cache: new Map() });
  assert.deepEqual(pts.map((p) => p.name), ["Jeddah", "Saudi Arabia"]);
});

// Pictures, Dec 21: the exact spot. The Teton film named Rexburg 4 times, Wilford, Sugar City and the dam itself, and got no map.
const TETON_TEXT = "The Teton Dam was three hundred feet tall. The site was northeast of the town of Rexburg. The flood swept through the town of Wilford first. Then Sugar City, then Salem and Hibbard, then into Rexburg. In Rexburg, logs caught fire. It had been designed by the agency that built Hoover Dam. Water came from Wyoming into Idaho.";

test("placeCandidates: towns after 'the town of', a sentence-opening 'In', a list of stops, and a structure named in full", () => {
  const c = placeCandidates(TETON_TEXT, ["Teton Dam"]);
  for (const n of ["Teton Dam", "Rexburg", "Wilford", "Sugar City", "Salem", "Hoover Dam", "Idaho", "Wyoming"]) assert.ok(c.includes(n), `${n} in ${c.join(" | ")}`);
  assert.equal(c[0], "Teton Dam", "the subject first");
  assert.ok(!placeCandidates("Teton Dam held. Teton River ran. The Teton crew left.").includes("Teton"), "a bare 'Teton' is the structure, not a second place");
  assert.ok(placeCandidates("Idaho Falls is in Idaho.").includes("Idaho"), "a town named after the state never swallows the state");
});

test("mapPointsFor: inside the story's region a small town counts and beats a bigger namesake; a structure gets its own spot", async () => {
  const H = (name, admin1, lat, lon, population, feature_code = "PPL") => ({ name, admin1, latitude: lat, longitude: lon, population, feature_code });
  /** @type {Record<string, any[]>} */
  const db = {
    Idaho: [H("Idaho", "Idaho", 44.5, -114.25, 1_800_000, "ADM1")],
    Rexburg: [H("Rexburg", "Idaho", 43.826, -111.79, 29_000)],
    Wilford: [H("Wilford", "Idaho", 43.92, -111.68, 500), H("Wilford", "Somerset", 51.2, -2.9, 300)],
    Salem: [H("Salem", "Oregon", 44.94, -123.04, 175_000), H("Salem", "Idaho", 43.89, -111.75, 300)],
    Nowhere: [H("Nowhere", "Texas", 30, -97, 50)],
  };
  /** @type {Record<string, { lat: number, lon: number }>} */
  const wiki = { "Teton Dam": { lat: 43.9067, lon: -111.5389 }, "Hoover Dam": { lat: 36.0156, lon: -114.7378 } };
  const fetch = /** @type {any} */ (async (/** @type {string} */ url) => {
    const u = new URL(url);
    if (u.hostname === "en.wikipedia.org") {
      const t = u.searchParams.get("titles") ?? "";
      const c = wiki[t];
      return { ok: true, json: async () => ({ query: { pages: [c ? { title: t, coordinates: [c] } : { title: t, missing: true }] } }) };
    }
    return { ok: true, json: async () => ({ results: db[u.searchParams.get("name") ?? ""] ?? [] }) };
  });
  const pts = await mapPointsFor(["Rexburg", "Idaho", "Wilford", "Salem", "Hoover Dam", "Nowhere"], { fetch, cache: new Map(), topic: ["Teton Dam"] });
  const by = Object.fromEntries(pts.map((p) => [p.name, p]));
  assert.deepEqual(by["Teton Dam"] && [by["Teton Dam"].lat, by["Teton Dam"].source], [43.9067, "Wikipedia coordinates"], "the dam itself, from Wikipedia");
  assert.ok(by.Rexburg && by.Wilford && by.Idaho, pts.map((p) => p.name).join(" | "));
  assert.equal(by.Wilford.context, "Idaho", "a small town says its region");
  assert.equal(by.Salem.lat, 43.89, "Salem, Idaho, not Salem, Oregon");
  assert.ok(!by["Hoover Dam"], "a dam named in passing, far from the story, gets no map");
  assert.ok(!by.Nowhere, "a small place outside the story's region gets no map");
  const none = await mapPointsFor(["Wilford"], { fetch, cache: new Map() });
  assert.deepEqual(none, [], "with no region, a small town is not mapped (it could be any Wilford)");
});

test("mapPointsFor: with only the topic's own spot as anchor (no states in the geocoder), nearby towns count and far namesakes never do", async () => {
  const H = (name, admin1, lat, lon, population, feature_code = "PPL") => ({ name, admin1, latitude: lat, longitude: lon, population, feature_code });
  /** @type {Record<string, any[]>} */
  const db = {
    Rexburg: [H("Rexburg", "Idaho", 43.826, -111.79, 27_663, "PPLA2"), H("Rexburg", "Mississippi", 33, -90, 0)],
    Salem: [H("Salem", "Tamil Nadu", 11.65, 78.16, 917_414), H("Salem", "Oregon", 44.94, -123.04, 175_535, "PPLA")],
    "Jackson Lake Dam": [H("Jackson Lake Dam", "Arkansas", 35, -92, 0, "DAM")],
  };
  const wiki = { "Teton Dam": { lat: 43.9097, lon: -111.5392 }, "Jackson Lake Dam": { lat: 43.8576, lon: -110.5896 } };
  const fetch = /** @type {any} */ (async (/** @type {string} */ url) => {
    const u = new URL(url);
    if (u.hostname === "en.wikipedia.org") { const t = u.searchParams.get("titles") ?? ""; const c = /** @type {any} */ (wiki)[t]; return { ok: true, json: async () => ({ query: { pages: [c ? { title: t, coordinates: [c] } : { title: t, missing: true }] } }) }; }
    return { ok: true, json: async () => ({ results: db[u.searchParams.get("name") ?? ""] ?? [] }) };
  });
  const pts = await mapPointsFor(["Rexburg", "Salem", "Jackson Lake Dam"], { fetch, cache: new Map(), topic: ["Teton Dam"] });
  assert.deepEqual(pts.map((p) => p.name), ["Teton Dam", "Rexburg", "Jackson Lake Dam"], "Salem, Tamil Nadu and Salem, Oregon are both far from the story");
  assert.equal(pts[2].lat, 43.8576, "the dam's own spot, not an Arkansas namesake");
});

test("the film's own subject anchors the maps with no topic lock (a topic without a pack)", () => {
  assert.deepEqual(topicPlacesFor(["Teton Dam"], null), ["Teton Dam"]);
  assert.deepEqual(topicPlacesFor([undefined, ""], { place: [], entities: ["teton", "dam"], placeText: "The Teton Dam" }), ["Teton Dam"]);
  assert.deepEqual(topicPlacesFor([undefined], null), []);
});

test("the event's own spot keeps a namesake town off the map (Willow Island, Nebraska; run 53088882068)", async () => {
  const at = (/** @type {number} */ latitude, /** @type {number} */ longitude, /** @type {string} */ admin1, name = "Willow Island") => ({ name, latitude, longitude, admin1, population: 90, feature_code: "PPL" });
  const fetch = /** @type {any} */ (async (/** @type {string} */ url) => ({ ok: true, json: async () => ({ results: { "Willow Island": [at(40.8886, -100.0715, "Nebraska"), at(39.3584, -81.3082, "West Virginia")], west: [at(39.6784, -80.6698, "West Virginia", "West")] }[new URL(url).searchParams.get("name") ?? ""] ?? [] }) }));
  const pts = await mapPointsFor(["Willow Island", "west"], { fetch, cache: new Map(), anchor: { lat: 39.3672, lon: -81.2915 } });
  assert.deepEqual(pts.map((p) => [p.name, p.context]), [["Willow Island", "West Virginia"]]);
});

test("the story's state settles a town's name when nothing else does (Man, West Virginia; run 53099089402)", async () => {
  const man = (/** @type {string} */ admin1, /** @type {number} */ population) => ({ name: "Man", latitude: 7, longitude: -7, admin1, population, feature_code: "PPLA" });
  const ask = (/** @type {any[]} */ results) => /** @type {any} */ (async () => ({ ok: true, json: async () => ({ results }) }));
  assert.deepEqual(await mapPointsFor(["Man"], { fetch: ask([man("Montagnes", 241969)]), cache: new Map(), region: "West Virginia" }), []);
  const pts = await mapPointsFor(["Man"], { fetch: ask([man("Montagnes", 241969), man("West Virginia", 700)]), cache: new Map(), region: "West Virginia" });
  assert.deepEqual(pts.map((p) => p.context), ["West Virginia"]);
});
