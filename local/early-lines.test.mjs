import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { planVoiceVisuals } from "../engine/src/voice-visuals.mjs";
import { understandVoice } from "../engine/src/voice-understand.mjs";
import { writeQueries, planMediaShots } from "../render/asset-rank/rerank.mjs";
import { earlyLines } from "./early-lines.mjs";
import { ownBrain, withOwnBrain } from "./own-brain.mjs";

const words = Array.from({ length: 60 }, (_, i) => ({ text: i % 10 === 9 ? `wall${i}.` : `word${i}`, start: i, end: i + 0.9 }));
const shot = (n, start, end) => ({ id: `SC0001-${n}`, scene: "SC0001", start, end, type: "archival-video" });
const plan = [shot(1, 0, 10), shot(2, 10, 20), shot(3, 20, 30), shot(4, 30, 40)];
const model = (asked, delay = 0) => ownBrain({ url: "http://x/v1", fetch: async (_u, init) => {
  const q = JSON.parse(init.body).messages[1].content;
  asked.push(q);
  if (delay) await new Promise((r) => setTimeout(r, delay));
  return new Response(JSON.stringify({ choices: [{ message: { content: `${q.split(" ").slice(0, 2).join(" ")}; dam wall` } }] }));
} });
const real = async (own, shots) => writeQueries({ brain: own, shots: planMediaShots({ shots }, words, null), world: {}, topic: "Teton Dam" });

test("the later step finds the early answers, asks only the changed line, and writes the same searches", async () => {
  const dir = await mkdtemp(join(tmpdir(), "early-"));
  try {
    const first = [], file = join(dir, "a.json"), own = model(first);
    const early = earlyLines({ own, words, topic: "Teton Dam", plan: () => plan });
    await new Promise((r) => setTimeout(r, 60));
    await early.stop();
    await own.save(file);
    assert.equal(first.length, 4);
    const moved = [...plan.slice(0, 3), shot(4, 32, 42)];
    const later = [], plain = [], next = model(later);
    assert.equal(await next.load(file), 4);
    const got = await real(next, moved), alone = await real(model(plain), moved);
    assert.deepEqual(got, alone);
    assert.deepEqual([later.length, plain.length], [1, 4]);
    await writeFile(file, JSON.stringify({ model: "another", answers: [["a", "b"]] }));
    assert.equal(await model([]).load(file), 0);
    assert.equal(await model([]).load(join(dir, "none.json")), 0);
    assert.ok((await readFile(file, "utf8")).length);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("stop ends it at the question on its way, and so do 60% of the brain's minutes", async () => {
  const asked = [], early = earlyLines({ own: model(asked, 20), words, plan: () => plan });
  await new Promise((r) => setTimeout(r, 25));
  await early.stop();
  const n = asked.length;
  assert.ok(n >= 1 && n < 4, String(n));
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(asked.length, n);
  const none = [], own = model(none);
  own.stats.seconds = own.limitSeconds * 0.7;
  const tired = earlyLines({ own, words, plan: () => plan });
  await new Promise((r) => setTimeout(r, 20));
  await tired.stop();
  assert.equal(none.length, 0);
});

test("an early plan that breaks is said in the log and stops nothing", async () => {
  const said = [], early = earlyLines({ own: model([]), words, plan: () => { throw new Error("no beats"); }, log: (l) => said.push(l) });
  await early.stop();
  assert.match(said.join("\n"), /not written \(no beats\)/);
});

test("early work is only for a film our own brain answers", async () => {
  const own = model([]);
  assert.equal(withOwnBrain(null, own).ownOnly(), true);
  const outside = { model: "x", call: async () => { throw Object.assign(new Error("day over"), { daily: true }); } };
  const b = withOwnBrain(outside, own);
  assert.equal(b.ownOnly(), false);
  await b.call({ stage: "V6" }).catch(() => {});
  assert.equal(b.ownOnly(), true);
});

test("the plan is handed over before the pictures are searched, and a caller that breaks does not stop them", async () => {
  const order = [];
  const said = "The dam stood above the river for one summer. Before noon the dam wall broke and the water ran down the valley. Nobody downstream had more than an hour to leave.".split(" ");
  const { scenes } = understandVoice({ transcript: { language: "en", words: said.map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.35 })) }, totalSeconds: said.length * 0.4 });
  const provider = { id: "p", layer: 1, kinds: ["image", "video"], cacheTtlSeconds: 1, rate: { capacity: 0, windowSeconds: 0 }, search: async () => { order.push("search"); return []; } };
  const r = await planVoiceVisuals({ scenes, topic: "Teton Dam", brain: null, providers: [provider], onPlan: (p) => { order.push(p.markdown.includes("SC0001") ? "plan" : "?"); throw new Error("x"); } });
  assert.equal(order[0], "plan");
  assert.ok(order.includes("search"));
  assert.ok(r.chapterMedia);
});
