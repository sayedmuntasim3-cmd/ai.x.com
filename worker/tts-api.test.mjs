import { test } from "node:test";
import assert from "node:assert/strict";
import { checkTtsRequest, handleTts, TTS_MAX_WORDS } from "./tts-api.mjs";

function fakeBucket() {
  /** @type {Map<string, Uint8Array>} */
  const files = new Map();
  const obj = (/** @type {Uint8Array} */ b) => ({ size: b.byteLength, body: new Blob([b]).stream(), text: async () => new TextDecoder().decode(b) });
  return {
    files,
    async get(/** @type {string} */ k) { const b = files.get(k); return b ? obj(b) : null; },
    async put(/** @type {string} */ k, /** @type {any} */ v) { files.set(k, typeof v === "string" ? new TextEncoder().encode(v) : v); },
  };
}

const ID = "11111111-2222-3333-4444-555555555555";
const OWNER = { authorization: "Bearer owner-token" };

/** @param {any} env @param {string} method @param {string} path @param {{ headers?: Record<string, string>, body?: any, fetch?: any, now?: () => number }} [o] */
async function call(env, method, path, o = {}) {
  const url = new URL(`https://ai.example.com${path}`);
  const body = o.body === undefined ? undefined : o.body instanceof Uint8Array ? o.body : JSON.stringify(o.body);
  const res = await handleTts(new Request(url, { method, headers: o.headers, body }), env, url, { uuid: () => ID, fetch: o.fetch, now: o.now });
  assert.ok(res, `no response for ${method} ${path}`);
  const type = res.headers.get("content-type") ?? "";
  return { status: res.status, data: type.startsWith("application/json") ? await res.json() : type.startsWith("text/") ? await res.text() : new Uint8Array(await res.arrayBuffer()) };
}

const env = () => ({ FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" });
const okFetch = () => { /** @type {any[]} */ const calls = []; const f = async (/** @type {string} */ u, /** @type {any} */ i) => { calls.push({ u, body: JSON.parse(i.body) }); return new Response(null, { status: 204 }); }; return Object.assign(f, { calls }); };

test("the request is checked: text, a length limit, one of the five voices (messages in en and bn)", () => {
  assert.equal(checkTtsRequest({ text: "Hello there", narrator: "zupona-narrator-rim" }).ok, true);
  assert.equal(checkTtsRequest({ text: "Hello there", narrator: "zupona-narrator-jisan" }).ok, true);
  const empty = /** @type {any} */ (checkTtsRequest({ text: "  ", narrator: "zupona-narrator-jisan" }));
  assert.equal(empty.ok, false);
  assert.ok(empty.error.en && empty.error.bn);
  assert.equal(checkTtsRequest({ text: "Hi", narrator: "am_michael" }).ok, false);
  assert.equal(checkTtsRequest({ text: "word ".repeat(TTS_MAX_WORDS + 1), narrator: "zupona-narrator-jisan" }).ok, false);
  assert.equal(checkTtsRequest({ text: "word ".repeat(3500), narrator: "zupona-narrator-rim" }).ok, true);
});

test("only the studio key starts a voice; a good request is stored and the workflow is started", async () => {
  const e = env();
  const f = okFetch();
  assert.equal((await call(e, "POST", "/api/tts", { body: { text: "Hi", narrator: "zupona-narrator-jisan" } })).status, 401);
  const r = await call(e, "POST", "/api/tts", { headers: OWNER, body: { text: "Hello world.", narrator: "zupona-narrator-rim" }, fetch: f });
  assert.equal(r.status, 202);
  assert.equal(r.data.status, "queued");
  assert.equal(r.data.words, 2);
  assert.equal(f.calls.length, 1);
  assert.match(f.calls[0].u, /workflows\/narrate-text\.yml\/dispatches$/);
  assert.equal(f.calls[0].body.inputs.narrator, "zupona-narrator-rim");
  assert.equal(f.calls[0].body.inputs.tts_id, ID);
  assert.equal(new TextDecoder().decode(e.FILMS.files.get(`tts/${ID}/text.txt`)), "Hello world.");
  assert.equal((await call(e, "POST", "/api/tts", { headers: OWNER, body: { text: "", narrator: "zupona-narrator-rim" } })).status, 400);
});

test("a long script (3,500 words) is accepted", async () => {
  const e = env();
  const r = await call(e, "POST", "/api/tts", { headers: OWNER, body: { text: "word ".repeat(3500), narrator: "zupona-narrator-jisan" }, fetch: okFetch() });
  assert.equal(r.status, 202);
  assert.equal(r.data.estimateSeconds, Math.round(3500 / 2.4));
});

test("the runner (ticket) reads the text, reports, and sends the MP3; the owner then plays it", async () => {
  const e = env();
  const f = okFetch();
  await call(e, "POST", "/api/tts", { headers: OWNER, body: { text: "Hello world.", narrator: "zupona-narrator-jisan" }, fetch: f });
  const ticket = f.calls[0].body.inputs.ticket;
  assert.equal((await call(e, "GET", `/api/tts/${ID}/text`)).status, 401);
  assert.equal((await call(e, "GET", `/api/tts/${ID}/text?ticket=${ticket}`)).data, "Hello world.");
  await call(e, "POST", `/api/tts/${ID}/progress?ticket=${ticket}`, { body: { status: "running" } });
  assert.equal((await call(e, "GET", `/api/tts/${ID}`, { headers: OWNER })).data.status, "running");
  assert.equal((await call(e, "GET", `/api/tts/${ID}/audio`, { headers: OWNER })).status, 404);
  const mp3 = new Uint8Array([0xff, 0xfb, 1, 2, 3]);
  assert.equal((await call(e, "PUT", `/api/tts/${ID}/audio?ticket=${ticket}`, { headers: { "x-seconds": "12.4" }, body: mp3 })).status, 200);
  const done = await call(e, "GET", `/api/tts/${ID}`, { headers: OWNER });
  assert.equal(done.data.status, "done");
  assert.equal(done.data.seconds, 12);
  assert.match(done.data.message.bn, /১|২|সেকেন্ড/);
  assert.deepEqual([...(await call(e, "GET", `/api/tts/${ID}/audio`, { headers: OWNER })).data], [...mp3]);
  assert.equal((await call(e, "GET", `/api/tts/${ID}/audio`)).status, 401);
});

test("a failed run says why; a voice machine that never answers times out", async () => {
  const e = env();
  const f = okFetch();
  let t = Date.parse("2026-12-18T10:00:00Z");
  await call(e, "POST", "/api/tts", { headers: OWNER, body: { text: "Hi there", narrator: "zupona-narrator-jisan" }, fetch: f, now: () => t });
  const ticket = f.calls[0].body.inputs.ticket;
  await call(e, "POST", `/api/tts/${ID}/progress?ticket=${ticket}`, { body: { status: "failed", error: "no model" }, now: () => t });
  const failed = await call(e, "GET", `/api/tts/${ID}`, { headers: OWNER, now: () => t });
  assert.equal(failed.data.status, "failed");
  assert.match(failed.data.message.en, /no model/);
  const e2 = env();
  await call(e2, "POST", "/api/tts", { headers: OWNER, body: { text: "Hi there", narrator: "zupona-narrator-jisan" }, fetch: okFetch(), now: () => t });
  t += 101 * 60_000;
  assert.equal((await call(e2, "GET", `/api/tts/${ID}`, { headers: OWNER, now: () => t })).data.status, "failed");
});

test("GitHub not connected: the text is saved and the page is told", async () => {
  const e = env();
  delete /** @type {any} */ (e).GITHUB_TOKEN;
  const r = await call(e, "POST", "/api/tts", { headers: OWNER, body: { text: "Hi there", narrator: "zupona-narrator-jisan" } });
  assert.equal(r.status, 503);
  assert.equal(r.data.status, "failed");
  assert.ok(r.data.message.bn);
});

test("a dead GitHub token: Text → Voice says it plainly in both languages, never GitHub's raw answer", async () => {
  const dead = async () => new Response('{"message":"Bad credentials"}', { status: 401 });
  const r = await call(env(), "POST", "/api/tts", { headers: OWNER, body: { text: "Hello world.", narrator: "zupona-narrator-rim" }, fetch: dead });
  assert.equal(r.status, 502);
  assert.match(r.data.message.en, /text is saved.*GITHUB_TOKEN/);
  assert.match(r.data.message.bn, /লেখা নিরাপদে/);
  assert.doesNotMatch(JSON.stringify(r.data), /Bad credentials/);
});

test("new all-rounders are separate IDs; their selected styles reach the runner, originals keep the old request", async () => {
  for (const narrator of ["zupona-narrator-jisan", "zupona-narrator-rim"]) {
    for (const style of ["conversation", "explain", "news", "story", "promotion"]) {
      const f = okFetch();
      const r = await call(env(), "POST", "/api/tts", { headers: OWNER, body: { text: "Hello world.", narrator, style }, fetch: f });
      assert.equal(r.status, 202);
      assert.equal(r.data.style, style);
      assert.equal(f.calls[0].body.inputs.narrator, narrator);
      assert.equal(f.calls[0].body.inputs.style, style);
    }
    const f = okFetch();
    await call(env(), "POST", "/api/tts", { headers: OWNER, body: { text: "Hello world.", narrator }, fetch: f });
    assert.equal(f.calls[0].body.inputs.style, "conversation");
    assert.equal(checkTtsRequest({ text: "Hello", narrator, style: "arbitrary" }).ok, false);
  }
});

test("the documentary voice reaches the runner with a ticket and a wait long enough for its big model, and takes no style", async () => {
  const f = okFetch();
  const narrator = "zupona-documentary";
  const r = await call(env(), "POST", "/api/tts", { headers: OWNER, body: { text: "Hello world.", narrator }, fetch: f });
  assert.equal(r.status, 202);
  assert.equal(f.calls[0].body.inputs.narrator, narrator);
  assert.equal(Object.hasOwn(f.calls[0].body.inputs, "style"), false);
  assert.equal(checkTtsRequest({ text: "Hello", narrator, style: "story" }).ok, false);
  // A 40-minute read takes hours on a free machine: it is still working when a small voice would have failed.
  const e = env(), id = r.data.id;
  let t = Date.now();
  await call(e, "POST", "/api/tts", { headers: OWNER, body: { text: "Hello world.", narrator }, fetch: okFetch(), now: () => t });
  t += 300 * 60_000;
  assert.equal((await call(e, "GET", `/api/tts/${id}`, { headers: OWNER, now: () => t })).data.status, "queued");
  t += 60 * 60_000;
  assert.equal((await call(e, "GET", `/api/tts/${id}`, { headers: OWNER, now: () => t })).data.status, "failed");
});

test("only the owner's five voices are accepted for a new voice", () => {
  for (const narrator of ["zupona-documentary", "zupona-narrator-jisan", "zupona-phonon-easton", "zupona-narrator-rim", "zupona-narrator-f2"]) assert.equal(checkTtsRequest({ text: "Hello", narrator }).ok, true, narrator);
  for (const narrator of ["zupona-narrator-1", "zupona-narrator-2", "zupona-narrator-f1", "zupona-qwen-jisan"]) assert.equal(checkTtsRequest({ text: "Hello", narrator }).ok, false, narrator);
  assert.equal(checkTtsRequest({ text: "Hello", narrator: "zupona-phonon-easton", style: "story" }).ok, false, "Emon has no styles");
});


test("Maya starts the existing Kokoro narration route with the exact original Ember id, no style override", async () => {
  const f = okFetch();
  const r = await call(env(), "POST", "/api/tts", { headers: OWNER, body: { text: "Hello world.", narrator: "zupona-narrator-f2" }, fetch: f });
  assert.equal(r.status, 202);
  assert.equal(f.calls[0].body.inputs.narrator, "zupona-narrator-f2");
  assert.equal(Object.hasOwn(f.calls[0].body.inputs, "style"), false);
  assert.equal(checkTtsRequest({text:"Hello",narrator:"zupona-narrator-f2",style:"story"}).ok,false);
});
