import test from "node:test";
import assert from "node:assert/strict";
import { canonicalQuery, laneSearch } from "./search-lanes.mjs";

test("near-identical queries share one key", () => {
  assert.equal(canonicalQuery("The walkways collapsing in the hotel lobby"), canonicalQuery("hotel lobby, walkway collapsed"));
  assert.notEqual(canonicalQuery("hotel lobby"), canonicalQuery("hotel roof"));
});

const prov = (id, layer, capacity, windowSeconds) => ({ id, layer, rate: { capacity, windowSeconds } });
const px = prov("pixabay", 2, 100, 60), pe = prov("pexels", 2, 200, 3600), wm = prov("wikimedia", 1, 60, 60);

test("fast lanes run at once; the slow lane is asked only when they found too little, with a short wait", async () => {
  const waits = [];
  const fetchShot = async (ps, wait) => { waits.push([ps[0].id, wait]); return { candidates: Array.from({ length: ps[0].id === "pexels" ? 5 : 2 }, (_, i) => ({ id: `${ps[0].id}${i}`, layer: ps[0].layer })) }; };
  const few = await laneSearch([px, pe, wm], fetchShot, { enough: 6 });
  assert.deepEqual(few.map((c) => c.id), ["wikimedia0", "wikimedia1", "pixabay0", "pixabay1", "pexels0", "pexels1", "pexels2", "pexels3", "pexels4"], "layer 1 first, then the providers' order; nothing lost");
  assert.deepEqual(waits.find((w) => w[0] === "pexels"), ["pexels", 20_000], "never a long queue behind the slow provider");
  waits.length = 0;
  const rich = await laneSearch([px, pe, wm], fetchShot, { enough: 3 });
  assert.equal(rich.length, 4);
  assert.ok(!waits.some((w) => w[0] === "pexels"), "two good candidates already: the slow provider is skipped");
});

test("a failing lane costs only itself", async () => {
  const fetchShot = async (ps) => { if (ps[0].id === "pixabay") throw new Error("boom"); return { candidates: [{ id: "w", layer: 1 }] }; };
  assert.deepEqual((await laneSearch([px, wm], fetchShot)).map((c) => c.id), ["w"]);
});
