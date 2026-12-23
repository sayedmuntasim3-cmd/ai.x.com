import { test } from "node:test";
import assert from "node:assert/strict";
import { handleVoice, makeTicket } from "./voice-api.mjs";
import { isStalled, lastSign, STALL_MS } from "./voice-watchdog.mjs";

function bucket() {
  /** @type {Map<string, string>} */
  const f = new Map();
  return {
    f,
    async get(/** @type {string} */ k) { const v = f.get(k); return v === undefined ? null : { size: v.length, text: async () => v }; },
    async put(/** @type {string} */ k, /** @type {any} */ v) { f.set(k, typeof v === "string" ? v : ""); },
    async delete() {},
    async list() { return { objects: [], delimitedPrefixes: [] }; },
  };
}
const ID = "11111111-2222-3333-4444-555555555555";
const OWNER = { authorization: "Bearer owner-token" };
const RUN = "https://github.com/o/r/actions/runs/77";

/** @param {any} env @param {string} method @param {string} path @param {{ body?: any, headers?: any, now: () => number, fetch?: any }} o */
async function call(env, method, path, o) {
  const url = new URL(`https://ai.example.com${path}`);
  const res = await handleVoice(new Request(url, { method, headers: o.headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) }), env, url, { uuid: () => ID, fetch: o.fetch, now: o.now });
  return { status: res?.status, data: await res?.json() };
}

test("pure rules: a beat counts as life; no beat + run still going is never cut", () => {
  const t0 = Date.parse("2026-12-10T10:00:00Z");
  const rec = { progress: [{ at: new Date(t0).toISOString() }], beatAt: new Date(t0 + 60_000).toISOString() };
  assert.equal(lastSign(rec), t0 + 60_000);
  assert.equal(isStalled(rec, t0 + 60_000 + STALL_MS - 1, false), false);
  assert.equal(isStalled(rec, t0 + 60_000 + STALL_MS + 1, false), true);
  const old = { progress: [{ at: new Date(t0).toISOString() }] };
  assert.equal(isStalled(old, t0 + STALL_MS * 3, false), false, "older runner without beats, still running");
  assert.equal(isStalled(old, t0 + STALL_MS * 3, true), true, "its run is over");
});

test("a silent film is stopped, said in en + bn, and started again once", async () => {
  let t = Date.now();
  const env = { FILMS: bucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "g", GITHUB_REPO: "o/r" };
  /** @type {string[]} */ const asked = [];
  const gh = async (/** @type {string} */ u, /** @type {any} */ init) => { asked.push(`${init?.method ?? "GET"} ${u}`); return new Response(null, { status: u.endsWith("/cancel") ? 202 : 204 }); };
  const o = { now: () => t, fetch: gh, headers: OWNER };
  env.FILMS.f.set(`voice/${ID}/voice.json`, JSON.stringify({ id: ID, kind: "narration", ext: "mp3", fileName: "story.mp3", bytes: 5000, topic: "", surah: null, ayat: "", reciter: "", audioKey: `voice/${ID}/audio.mp3`, uploaded: true, createdAt: new Date(t).toISOString(), progress: [] }));
  const ticket = await makeTicket("owner-token", ID, "runner", 3600 * 6, t);
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { now: () => t, body: { stage: "pictures", runUrl: RUN } });
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { now: () => t, body: { stage: "beat" } });
  t += 10 * 60_000;
  assert.equal((await call(env, "GET", `/api/voice/${ID}`, o)).data.status, "running", "10 minutes of silence is fine");
  t += 15 * 60_000;
  const view = (await call(env, "GET", `/api/voice/${ID}`, o)).data;
  assert.ok(asked.includes(`POST https://api.github.com/repos/o/r/actions/runs/77/cancel`), "the stuck run is cancelled");
  assert.ok(asked.some((u) => u.includes("voice-film.yml/dispatches")), "and started again");
  const stopped = view.progress.find((/** @type {any} */ e) => !e.ok);
  assert.match(stopped.message.en, /went quiet at "pictures"/);
  assert.match(stopped.message.bn, /চুপ/);
  assert.equal(view.status, "queued", "the owner sees a fresh start, never a frozen stage");
  // second time: stopped, not started again
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { now: () => t, body: { stage: "pictures", runUrl: RUN } });
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { now: () => t, body: { stage: "beat" } });
  t += 30 * 60_000;
  const before = asked.filter((u) => u.includes("dispatches")).length;
  const second = (await call(env, "GET", `/api/voice/${ID}`, o)).data;
  assert.equal(second.status, "failed");
  assert.equal(asked.filter((u) => u.includes("dispatches")).length, before, "only one automatic retry");
});

test("the film list tells the truth: a days-old 'running' film whose run is gone is shown as stopped, never restarted", async () => {
  const t = Date.parse("2026-12-11T10:00:00Z");
  const b = bucket();
  b.list = async () => ({ objects: [], delimitedPrefixes: [`voice/${ID}/`] });
  const env = { FILMS: b, STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "g", GITHUB_REPO: "o/r" };
  /** @type {string[]} */ const asked = [];
  const gh = async (/** @type {string} */ u, /** @type {any} */ init) => { asked.push(`${init?.method ?? "GET"} ${u}`); return new Response(null, { status: 202 }); };
  const old = new Date(t - 11 * 24 * 3600_000).toISOString();
  b.f.set(`voice/${ID}/voice.json`, JSON.stringify({ id: ID, kind: "narration", ext: "mp3", fileName: "a.mp3", bytes: 5, topic: "St. Francis", audioKey: `voice/${ID}/audio.mp3`, uploaded: true, createdAt: old, beatAt: old, run: { runUrl: RUN }, progress: [{ at: old, stage: "pictures", ok: true, message: { en: "x", bn: "x" } }] }));
  const { data } = await call(env, "GET", "/api/voice", { now: () => t, fetch: gh, headers: OWNER });
  assert.equal(data.films[0].status, "failed");
  assert.match(data.films[0].progress.at(-1).message.en, /Make again/);
  assert.ok(!asked.some((u) => u.includes("dispatches")), "no automatic restart of an old film");
  assert.equal(JSON.parse(b.f.get(`voice/${ID}/voice.json`) ?? "{}").progress.at(-1).ok, false, "saved, so it stays stopped");
});

test("search-cache endpoint: runner ticket only; round trip per topic", async () => {
  const env = { FILMS: bucket(), STUDIO_TOKEN: "owner-token" };
  env.FILMS.f.set(`voice/${ID}/voice.json`, JSON.stringify({ id: ID, kind: "narration", ext: "mp3", audioKey: `voice/${ID}/audio.mp3`, uploaded: true, createdAt: new Date().toISOString(), progress: [] }));
  const t = Date.now();
  const ticket = await makeTicket("owner-token", ID, "runner", 3600, t);
  const denied = await call(env, "GET", `/api/voice/${ID}/search-cache?topic=hyatt`, { now: () => t, headers: OWNER });
  assert.equal(denied.status, 401);
  const put = await call(env, "PUT", `/api/voice/${ID}/search-cache?topic=Hyatt&ticket=${ticket}`, { now: () => t, body: { version: 1, entries: { "video|p|q": [{ id: 1 }] } } });
  assert.equal(put.status, 200);
  const got = await call(env, "GET", `/api/voice/${ID}/search-cache?topic=hyatt&ticket=${ticket}`, { now: () => t });
  assert.deepEqual(got.data.entries["video|p|q"], [{ id: 1 }]);
  const bad = await call(env, "PUT", `/api/voice/${ID}/search-cache?topic=hyatt&ticket=${ticket}`, { now: () => t, body: { nothing: 1 } });
  assert.equal(bad.status, 400);
});

test("a long film rendering its parts (no beat there) is never cut while GitHub says a render job is working", async () => {
  let t = Date.now();
  const env = { FILMS: bucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "g", GITHUB_REPO: "o/r" };
  /** @type {string[]} */ const asked = [];
  let rendering = true;
  const gh = async (/** @type {string} */ u, /** @type {any} */ init) => {
    asked.push(`${init?.method ?? "GET"} ${u}`);
    if (u.includes("/jobs")) return new Response(JSON.stringify({ jobs: [{ name: "film", status: "completed" }, { name: "render / join", status: rendering ? "in_progress" : "completed" }] }), { status: 200 });
    return new Response(null, { status: u.endsWith("/cancel") ? 202 : 204 });
  };
  const o = { now: () => t, fetch: gh, headers: OWNER };
  env.FILMS.f.set(`voice/${ID}/voice.json`, JSON.stringify({ id: ID, kind: "narration", ext: "mp3", fileName: "story.mp3", bytes: 5000, topic: "", surah: null, ayat: "", reciter: "", audioKey: `voice/${ID}/audio.mp3`, uploaded: true, createdAt: new Date(t).toISOString(), progress: [] }));
  const ticket = await makeTicket("owner-token", ID, "runner", 3600 * 6, t);
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { now: () => t, body: { stage: "pictures", runUrl: RUN } });
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { now: () => t, body: { stage: "beat" } });
  t += 40 * 60_000;
  assert.equal((await call(env, "GET", `/api/voice/${ID}`, o)).data.status, "running", "40 silent minutes inside the join is fine");
  assert.ok(!asked.some((u) => u.endsWith("/cancel")), "the rendering run is not cancelled");
  rendering = false;
  const view = (await call(env, "GET", `/api/voice/${ID}`, o)).data;
  assert.ok(asked.some((u) => u.endsWith("/cancel")), "once no render job works and the beat is silent, it is stopped as before");
  assert.notEqual(view.status, "running");
});

test("a film waiting for a free runner is not cut and started again", async () => {
  let t = Date.now();
  const env = { FILMS: bucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "g", GITHUB_REPO: "o/r" };
  /** @type {string[]} */ const asked = [];
  const gh = async (/** @type {string} */ u, /** @type {any} */ init) => {
    asked.push(`${init?.method ?? "GET"} ${u}`);
    if (u.includes("/jobs")) return new Response(JSON.stringify({ jobs: [{ name: "film", status: "completed" }, { name: "render / plan", status: "queued" }] }), { status: 200 });
    return new Response(null, { status: 204 });
  };
  env.FILMS.f.set(`voice/${ID}/voice.json`, JSON.stringify({ id: ID, kind: "narration", ext: "mp3", fileName: "a.mp3", bytes: 5, audioKey: `voice/${ID}/audio.mp3`, uploaded: true, createdAt: new Date(t).toISOString(), beatAt: new Date(t).toISOString(), run: { runUrl: RUN }, progress: [{ at: new Date(t).toISOString(), stage: "render", ok: true, message: { en: "x", bn: "x" } }] }));
  t += 60 * 60_000;
  const view = (await call(env, "GET", `/api/voice/${ID}`, { now: () => t, fetch: gh, headers: OWNER })).data;
  assert.equal(view.status, "running");
  assert.ok(!asked.some((u) => u.includes("dispatches") || u.endsWith("/cancel")), "neither cancelled nor started again");
});
