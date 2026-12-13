import test from "node:test";
import assert from "node:assert/strict";
import { aiCandidates, spread, parseVet, vetPool } from "../src/ai-pool.mjs";

const ai = (id) => ({ id, kind: "ai-illustration", aiGenerated: true, file: `owner-ai-${id}.webp` });
test("own AI pictures first, else the first other bank that has any", () => {
  const champ = { topic: "champlain-towers", manifest: { assets: [{ id: "p", kind: "photo" }] } };
  const hyatt = { topic: "hyatt-regency-walkway", manifest: { assets: [ai("a"), ai("b")] } };
  const r = aiCandidates([champ, hyatt]);
  assert.equal(r.length, 2);
  assert.equal(r[0].from, "hyatt-regency-walkway");
  assert.equal(aiCandidates([hyatt, champ])[0].from, "hyatt-regency-walkway");
  assert.deepEqual(aiCandidates([champ]), []);
});
test("spread is even and deterministic", () => {
  const l = Array.from({ length: 100 }, (_, i) => i);
  assert.deepEqual(spread(l, 4), [0, 25, 50, 75]);
  assert.deepEqual(spread([1, 2], 5), [1, 2]);
});
test("parseVet: only a leading yes passes", () => {
  assert.deepEqual(parseVet("Yes, collapsed overpass"), { ok: true, what: "collapsed overpass" });
  assert.equal(parseVet("No, a flower shop").ok, false);
  assert.equal(parseVet("Maybe yes").ok, false);
});
test("vetPool keeps the yes pictures, survives a failing look, never throws", async () => {
  const cands = Array.from({ length: 6 }, (_, i) => ({ asset: ai(String(i)), from: "x" }));
  const look = async (q, url) => { if (url.endsWith("3")) throw new Error("429"); return url.endsWith("1") || url.endsWith("4") ? "No, flowers" : "Yes, rescue crew"; };
  const r = await vetPool(cands, look, { url: (c) => `u/${c.asset.id}`, n: 6 });
  assert.equal(r.kept.length, 3);
  assert.equal(r.failed, 1);
  assert.equal(r.looked, 5);
});
