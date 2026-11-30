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