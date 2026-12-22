import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KIND_QUESTION, ownVisionUrl, runOwnEyes, yesShare } from "./own-eyes.mjs";
import { decide, runLocalEyes } from "./eyes.mjs";
import { visionPoolFromEnv } from "../../worker/vision-pool.mjs";
import { knownLook, VET_QUESTION } from "../../engine/src/ai-pool.mjs";

const probs = (yes) => ({ choices: [{ message: { content: "Yes" }, logprobs: { content: [{ top_logprobs: [{ token: "Yes", logprob: Math.log(yes) }, { token: " no", logprob: Math.log(1 - yes) }] }] } }] });
/** A server that says yes with the given probability for each picture; it keeps what it was asked. */
function server(table, asked = []) {
  return async (_url, init) => {
    const body = JSON.parse(init.body), [pic, text] = body.messages[0].content;
    asked.push([pic.image_url.url, text.text]);
    const say = table[pic.image_url.url];
    if (say === undefined) return new Response("bad picture", { status: 400 });
    return Response.json(text.text === KIND_QUESTION ? { choices: [{ message: { content: "Concrete dam" } }] } : probs(say));
  };
}
const picture = async (/** @type {string} */ u) => `pic:${u}`;
const URL_ = "http://127.0.0.1:1/v1";

test("yesShare reads the probability of Yes against No, and is null when the model says neither", () => {
  assert.equal(Math.round(yesShare(probs(0.4)) * 100), 40);
  assert.equal(yesShare({ choices: [{ logprobs: { content: [{ top_logprobs: [{ token: "The", logprob: 0 }] }] } }] }), null);
  assert.equal(yesShare({}), null);
});

test("runOwnEyes: one look and one name a picture; the picture is sent first; a bad picture is unread, never a No", async () => {
  /** @type {any[]} */ const asked = [];
  const got = await runOwnEyes([{ id: "1", url: "a", subject: "a dam" }, { id: "2", url: "b", subject: "a ship" }, { id: "3", url: "a", subject: "a river" }, { id: "4", url: "broken", subject: "x" }], { url: URL_, fetch: /** @type {any} */ (server({ "pic:a": 0.8, "pic:b": 0.05 }, asked)), picture, cache: "" });
  assert.deepEqual(got.get("1"), { yn: "Yes.", kind: "Concrete dam", ok: true, p: got.get("1")?.p });
  assert.equal(got.get("2")?.yn, "No.");
  assert.equal(got.get("4")?.ok, false);
  assert.equal(decide(/** @type {any} */ (got.get("4")), "x").ok, null);
  assert.equal(asked.filter(([p, q]) => p === "pic:a" && q === KIND_QUESTION).length, 1, "a picture is named once");
  assert.deepEqual(asked.slice(0, 2).map(([p]) => p), ["pic:a", "pic:a"], "the same picture's questions run in a row");
});

test("runOwnEyes: the next film reuses every answer, also with no server left", async () => {
  const cache = join(await mkdtemp(join(tmpdir(), "own-eyes-")), "looks.jsonl");
  const items = [{ id: "1", url: "a", subject: "a dam" }];
  await runOwnEyes(items, { url: URL_, fetch: /** @type {any} */ (server({ "pic:a": 0.8 })), picture, cache });
  const stats = {};
  const again = await runOwnEyes(items, { url: URL_, fetch: /** @type {any} */ (async () => { throw new Error("gone"); }), picture, cache, stats });
  assert.equal(again.get("1")?.yn, "Yes.");
  assert.deepEqual(stats, { asked: 0, reused: 1, unreadable: 0 });
});

test("runOwnEyes: it stops at its time and leaves the rest unanswered", async () => {
  let clock = 0;
  const items = ["a", "b", "c"].map((u) => ({ id: u, url: u, subject: "a dam" }));
  const slow = server({ "pic:a": 0.8, "pic:b": 0.8, "pic:c": 0.8 });
  const got = await runOwnEyes(items, { url: URL_, fetch: /** @type {any} */ (async (/** @type {any} */ u, /** @type {any} */ i) => { clock += 30_000; return slow(u, i); }), picture, cache: "", timeoutSeconds: 75, now: () => clock });
  assert.deepEqual([...got.keys()], ["a", "b"]);
});

test("runLocalEyes: our own eyes look when the job serves them; when they are gone SmolVLM looks", async () => {
  const items = [{ id: "1", url: "a", subject: "a dam" }], env = { ZUPONA_OWN_VISION_URL: `${URL_}/` };
  assert.equal(ownVisionUrl(env), URL_);
  let python = 0;
  const runner = /** @type {any} */ (async () => { python += 1; throw new Error("no python"); });
  const got = await runLocalEyes(items, { env, runner, own: /** @type {any} */ (async () => new Map([["1", { yn: "Yes.", kind: "Dam", ok: true }]])) });
  assert.equal(got.get("1")?.yn, "Yes.");
  assert.equal(python, 0);
  /** @type {string[]} */ const log = [];
  await assert.rejects(runLocalEyes(items, { env, runner, own: /** @type {any} */ (async () => { throw new Error("server gone"); }), log: (l) => log.push(l) }), /no python/);
  assert.equal(python, 1);
  assert.match(log[0], /server gone/);
});

test("the pool: our own eyes answer first, the free tiers only when they cannot, and a second opinion never comes from them", async () => {
  /** @type {string[]} */ const calls = [];
  let up = true;
  const fetcher = /** @type {any} */ (async (/** @type {string} */ u, /** @type {any} */ init) => {
    calls.push(u);
    if (u.startsWith(URL_)) {
      if (!up) return new Response("down", { status: 503 });
      const c = JSON.parse(init.body).messages[0].content;
      assert.equal(c[0].type, "image_url", "the picture goes first");
      assert.equal(c[0].image_url.url, "small:pic");
      return Response.json({ choices: [{ message: { content: "own" } }] });
    }
    if (u.endsWith("/models")) return Response.json({ data: [{ id: "pixtral-12b" }] });
    if (u.includes("mistral")) return Response.json({ choices: [{ message: { content: "outside" } }] });
    return new Response("x", { headers: { "content-type": "image/jpeg" } });
  });
  const pool = visionPoolFromEnv({ ZUPONA_OWN_VISION_URL: URL_, MISTRAL_API_KEY: "k" }, { fetch: fetcher, ownPicture: async () => "small:pic" });
  assert.equal(pool.order[0], "own");
  assert.equal(await pool.look("q", "pic"), "own");
  assert.equal(calls.length, 1);
  assert.equal(await pool.outsideLook("q", "https://x/pic.jpg"), "outside");
  up = false;
  assert.equal(await pool.look("q", "https://x/pic.jpg"), "outside");
  const none = visionPoolFromEnv({ MISTRAL_API_KEY: "k" }, { fetch: fetcher });
  assert.equal(await none.look("q", "https://x/pic.jpg"), "outside", "without a server nothing changes");
});

test("knownLook: a picture already seen is not looked at again; a new one is; with no eyes it is a failed look", async () => {
  let asked = 0;
  const look = async () => { asked += 1; return "No, a shop"; };
  const known = knownLook({ a: "Yes, flood" }, (u) => u, look);
  assert.equal(await known(VET_QUESTION, "a"), "Yes, flood");
  assert.equal(await known(VET_QUESTION, "b"), "No, a shop");
  assert.equal(asked, 1);
  await assert.rejects(knownLook({}, (u) => u, null)(VET_QUESTION, "b"));
});
