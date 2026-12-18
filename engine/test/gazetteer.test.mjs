import test from "node:test";
import assert from "node:assert/strict";
import { geocode, mapPointsFor, placeCandidates } from "../src/gazetteer.mjs";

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
