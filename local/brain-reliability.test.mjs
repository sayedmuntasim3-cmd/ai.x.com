import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { neverStopBrain } from "./voice-film.mjs";

const req = (stage) => ({ stage, system: [{ text: "s" }], messages: [{ role: "user", content: [{ text: stage }] }] });
const busy = () => Object.assign(new Error("busy"), { status: 429 });

test("E5: a busy minute (429, not the daily limit) is waited out and answered, not dropped to code", async () => {
  let n = 0;
  const waits = [];
  const b = neverStopBrain({ async call() { n += 1; if (n < 3) throw busy(); return { text: "ok", model: "m" }; } }, { sleep: async (ms) => waits.push(ms) });
  assert.equal((await b.call(req("V3"))).text, "ok");
  assert.deepEqual(waits, [2000, 6000]);
  assert.equal(b.failures.length, 0);
});

test("E5: a stage that still fails is listed with its status and retries, never silent", async () => {
  const b = neverStopBrain({ async call() { throw busy(); } }, { sleep: async () => {}, retries: 1 });
  await assert.rejects(() => b.call(req("V5")));
  assert.deepEqual(b.failures.map((f) => [f.stage, f.status, f.retried]), [["V5", 429, 1]]);
  const big = neverStopBrain({ async call() { throw Object.assign(new Error("big"), { status: 413, tooLarge: true }); } }, { sleep: async () => { throw new Error("must not wait"); } });
  await assert.rejects(() => big.call(req("V4")));
  assert.equal(big.failures[0].retried, 0);
});

test("E5: the answer is cached per request on disk, and a second run asks no model", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bc-"));
  const cacheFile = join(dir, "brain-cache.json");
  let n = 0;
  const inner = { async call() { n += 1; return { text: "answer", model: "m1" }; } };
  const one = neverStopBrain(inner, { cacheFile });
  await one.call(req("V3"));
  assert.ok(JSON.parse(await readFile(cacheFile, "utf8")));
  const two = neverStopBrain(inner, { cacheFile });
  const r = await two.call(req("V3"));
  assert.equal(r.text, "answer");
  assert.equal(n, 1);
  assert.deepEqual(two.cacheHits, [{ stage: "V3" }]);
});
