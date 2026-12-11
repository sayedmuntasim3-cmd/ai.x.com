import test from "node:test";
import assert from "node:assert/strict";
import { geocode } from "../src/gazetteer.mjs";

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
