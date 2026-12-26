import { test } from "node:test";
import assert from "node:assert/strict";
import { DayUsed, askThird, thirdLook, thirdQuestion, thirdVerdict } from "./third-judge.mjs";

const shots = ["a", "b", "c"].map((id, i) => ({ id, url: `u-${id}`, sourceTitle: id, start: i * 4, end: i * 4 + 4 }));
const base = () => ({ frame: async (/** @type {any} */ v) => v.url, line: () => ({ line: "the crew pumped heavy mud" }), used: new Set(["u-a", "u-b", "u-c"]) });
const answer = (/** @type {string} */ verdict) => JSON.stringify({ sees: "something", verdict });

test("only a wrong picture is changed, and only for one the judge calls right", async () => {
  /** @type {Record<string, string>} */ const say = { "u-a": "right", "u-b": "wrong", "u-c": "weak", n1: "weak", n2: "right", n3: "wrong" };
  const r = await thirdLook(shots, { ...base(), ask: async (_q, image) => answer(say[image]), options: () => [{ url: "n1" }, { url: "n2" }] });
  assert.deepEqual(r.swaps.map((s) => [s.shot, s.from, s.to.url]), [["b", "u-b", "n2"]]);
  assert.equal(shots[1].url, "u-b");
  const opening = await thirdLook(shots, { ...base(), weakToo: true, ask: async (_q, image) => answer(say[image]), options: (_v, used) => [{ url: "n2" }, { url: "n3" }].filter((c) => !used.has(c.url)) });
  assert.deepEqual(opening.swaps.map((x) => x.shot), ["b"]);
  assert.equal(r.stats.asked, 5);
});

test("the day's limit and its own share end it, and nothing is changed", async () => {
  const used = await thirdLook(shots, { ...base(), ask: async () => { throw new DayUsed("per day"); }, options: () => [] });
  assert.equal(used.stats.asked, 1);
  assert.match(used.stats.ended, /day/);
  const share = await thirdLook(shots, { ...base(), looks: 2, ask: async () => answer("wrong"), options: () => [{ url: "n1" }] });
  assert.equal(share.stats.asked, 2);
  assert.equal(share.swaps.length, 0);
});

test("a minute's limit is waited out, a day's limit is not", async () => {
  const replies = [{ status: 429, ok: false, text: async () => "Please try again in 12.5s" }, { status: 200, ok: true, json: async () => ({ choices: [{ message: { content: answer("right") } }] }) }];
  /** @type {number[]} */ const waited = [];
  const o = { key: "k", picture: async () => "data:image/jpeg;base64,AA", wait: async (/** @type {number} */ ms) => { waited.push(ms); } };
  assert.equal(thirdVerdict(await askThird("q", "x", { ...o, fetch: /** @type {any} */ (async () => replies.shift()) }))?.verdict, "right");
  assert.deepEqual(waited, [13000]);
  await assert.rejects(askThird("q", "x", { ...o, fetch: /** @type {any} */ (async () => ({ status: 429, ok: false, text: async () => "Rate limit reached on requests per day (RPD). Please try again in 14m2s" })) }), DayUsed);
});

test("the question carries the line, the record and the film; an odd answer is no verdict", () => {
  const q = thirdQuestion({ line: 'he said "go"', title: "A rig", about: "the well" });
  assert.match(q, /about the well/);
  assert.match(q, /he said 'go'/);
  assert.equal(thirdVerdict("I think it is fine"), null);
  assert.equal(thirdVerdict('{"verdict":"maybe"}'), null);
});
