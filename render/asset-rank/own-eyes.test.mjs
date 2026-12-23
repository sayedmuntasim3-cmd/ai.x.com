import test from "node:test";
import assert from "node:assert/strict";
import { eyesPool } from "../eyes-pool.mjs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KIND_QUESTION, ownLook, ownVisionUrl, plainQuestion, runOwnEyes, yesShare } from "./own-eyes.mjs";
import { decide, runLocalEyes } from "./eyes.mjs";
import { visionPoolFromEnv } from "../../worker/vision-pool.mjs";
import { knownLook, parseVet, VET_QUESTION } from "../../engine/src/ai-pool.mjs";
import { drawingQuestion } from "../../engine/src/illustration.mjs";
import { parseFit, pictureQuestion } from "../critic.mjs";
import { buildQuestion, parseVerdict } from "../shot-check.mjs";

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

test("ownLook: each stage's question becomes one word read by its probability, and the answer comes back in the stage's own format", async () => {
  /** @type {any[]} */ const asked = [];
  const o = { url: URL_, picture, fetch: /** @type {any} */ (server({ "pic:good": 0.9, "pic:unsure": 0.3, "pic:bad": 0.05 }, asked)) };
  const critic = pictureQuestion("The dam gave way.", { demonym: "American" });
  assert.equal(parseFit(await ownLook(critic, "good", o))?.fits, true);
  assert.equal(parseFit(await ownLook(critic, "unsure", o))?.fits, false);
  assert.match(asked[0][1], /The dam gave way[\s\S]*Answer with one word, Yes or No\.$/);
  assert.doesNotMatch(asked[0][1], /JSON/);
  const check = buildQuestion("The dam gave way.", "Teton Dam");
  assert.deepEqual(parseVerdict(await ownLook(check, "good", o)), { fits: "yes", saw: "Concrete dam" });
  assert.equal(parseVerdict(await ownLook(check, "unsure", o))?.fits, "partly");
  assert.equal(parseVerdict(await ownLook(check, "bad", o))?.fits, "no");
  assert.deepEqual(parseVet(await ownLook(VET_QUESTION, "good", o)), { ok: true, what: "Concrete dam" });
  assert.match(await ownLook(drawingQuestion("The dam gave way.", "Teton Dam"), "bad", o), /^No, /);
});

test("ownLook: a question it was never measured on is refused, so the next eyes answer", async () => {
  await assert.rejects(ownLook('Score 0-10 as JSON {"score":N}', "good", { url: URL_, picture }), (/** @type {any} */ e) => e.single === true);
  assert.equal(plainQuestion("Name the picture's main thing."), null);
});

test("the pool: our own eyes answer first, the free tiers only when they cannot, and a second opinion never comes from them", async () => {
  let up = true;
  const fetcher = /** @type {any} */ (async (/** @type {string} */ u) => {
    if (u.endsWith("/models")) return Response.json({ data: [{ id: "pixtral-12b" }] });
    if (u.includes("mistral")) return Response.json({ choices: [{ message: { content: "outside" } }] });
    return new Response("x", { headers: { "content-type": "image/jpeg" } });
  });
  const own = async () => { if (!up) throw new Error("server gone"); return "own"; };
  const pic = "https://x/pic.jpg";
  const pool = visionPoolFromEnv({ ZUPONA_OWN_VISION_URL: URL_, MISTRAL_API_KEY: "k" }, { fetch: fetcher, ownLook: own });
  assert.equal(pool.order[0], "own");
  assert.equal(await pool.look("q", pic), "own");
  assert.equal(await pool.outsideLook("q", pic), "outside");
  assert.equal(await pool.look("q", pic), "own", "an outside second opinion does not put the outside eyes first");
  assert.equal(await pool.model("q", [pic, pic]), "outside", "several pictures in one question go outside");
  up = false;
  assert.equal(await pool.look("q", pic), "outside");
  assert.equal(await visionPoolFromEnv({ MISTRAL_API_KEY: "k" }, { fetch: fetcher, ownLook: own }).look("q", pic), "outside", "without a server nothing changes");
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

test("with the outside models turned off (a self-test) only our own eyes are asked, even though the job holds a GitHub token", async () => {
  const env = { ZUPONA_OUTSIDE: "off", GITHUB_TOKEN: "job", GROQ_API_KEY: "k", ZUPONA_VISION_ENDPOINT: "https://site/vision" };
  /** @type {string[]} */ const asked = [];
  const pool = eyesPool(env, { fetch: /** @type {any} */ (async (/** @type {any} */ u) => { asked.push(String(u)); return Response.json({}); }) });
  assert.deepEqual(pool.order, ["own"]);
  await assert.rejects(pool.look("Does it fit?", "https://x/p.jpg"));
  await assert.rejects(pool.outsideLook("Does it fit?", "https://x/p.jpg"));
  assert.deepEqual(asked, []);
  assert.ok(eyesPool({ GITHUB_TOKEN: "job" }).order.includes("github"));
});
