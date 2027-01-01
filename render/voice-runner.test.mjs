import assert from "node:assert/strict";
import { test } from "node:test";
import { workerBrain } from "./voice-runner.mjs";
import { GROQ_TOKENS_PER_MINUTE, promptTokensOf } from "../worker/groq-pacing.mjs";
import { estimateBrainBudget } from "../engine/src/brain-budget.mjs";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deliver, draftReasons, pictureMemory, send } from "./voice-runner.mjs";
import { isKnownBad } from "./picture-memory.mjs";

const REQ = { stage: "V4", system: [{ text: "system" }], messages: [{ role: "user", content: [{ text: "pictures for these scenes" }] }], maxTokens: 4000 };

/** A brain client with a fake clock and sleep, recording every model asked and every wait. */
function harness(fetch, extra = {}) {
  const state = { clock: 1_000_000, sleeps: /** @type {number[]} */ ([]), asked: /** @type {string[]} */ ([]) };
  const brain = workerBrain(
    { site: "https://s", id: "i", ticket: "t", fetch: /** @type {any} */ (async (/** @type {any} */ u, /** @type {any} */ init) => { state.asked.push(JSON.parse(init.body).model); return fetch(init); }) },
    { now: () => state.clock, sleep: async (/** @type {number} */ ms) => { state.sleeps.push(ms); state.clock += ms; }, log: () => {}, ...extra },
  );
  return { brain, state };
}

const ok = (/** @type {any} */ model, /** @type {number} */ tokens) => new Response(JSON.stringify({ text: "planned", model, tokens }), { status: 200 });

test("a busy minute is waited out for the time Groq names (Retry-After), then the same model answers", async () => {
  let n = 0;
  const { brain, state } = harness(() => {
    n += 1;
    if (n === 1) return new Response(JSON.stringify({ error: "rate limit per minute" }), { status: 429, headers: { "retry-after": "7" } });
    return ok("openai/gpt-oss-120b", 1200);
  });
  const r = await brain.call(REQ);
  assert.equal(r.text, "planned");
  assert.deepEqual(state.asked, ["openai/gpt-oss-120b", "openai/gpt-oss-120b"], "the same model was asked again, not the next one");
  assert.deepEqual(state.sleeps, [7500], "waited the 7 s Groq asked for, plus half a second");
  assert.equal(brain.calls.length, 1);
});

test("one brain call never waits longer than its cap in all: it stops with the busy reason, not after hours", async () => {
  const { brain, state } = harness(() => new Response(JSON.stringify({ error: "rate limit per minute" }), { status: 429, headers: { "retry-after": "60" } }), { retries: 50, waitCapMs: 5 * 60_000 });
  await assert.rejects(brain.call(REQ), /stayed busy/);
  assert.ok(state.asked.length < 12, `asked ${state.asked.length} times`);
});

test("the per-minute reset header is used when Retry-After is absent (x-ratelimit-reset-tokens)", async () => {
  let n = 0;
  const { brain, state } = harness(() => {
    n += 1;
    if (n === 1) return new Response("{}", { status: 429, headers: { "x-ratelimit-reset-tokens": "12.5s" } });
    return ok("openai/gpt-oss-120b", 900);
  });
  await brain.call(REQ);
  assert.deepEqual(state.sleeps, [13_000]);
});

test("three busy answers on one model, then the next model in GROQ_MODELS takes the call", async () => {
  const { brain, state } = harness((/** @type {any} */ init) => {
    const model = JSON.parse(init.body).model;
    if (model === "openai/gpt-oss-120b") return new Response(JSON.stringify({ error: "rate limit reached" }), { status: 429, headers: { "retry-after": "10" } });
    return ok("qwen/qwen3.8-27b", 1100);
  });
  const r = await brain.call(REQ);
  assert.equal(r.model, "qwen/qwen3.8-27b");
  assert.deepEqual(state.asked, ["openai/gpt-oss-120b", "openai/gpt-oss-120b", "openai/gpt-oss-120b", "qwen/qwen3.8-27b"]);
  assert.deepEqual(state.sleeps, [10_500, 10_500], "two waits between the three tries");
});

test("a used-up day stops with the reset time instead of retrying forever", async () => {
  const { brain, state } = harness(() => new Response(JSON.stringify({ error: "Rate limit reached for requests per day (RPD). Please try again in 2h5m." }), { status: 429, headers: { "retry-after": "7500" } }));
  await assert.rejects(brain.call(REQ), (e) => {
    const err = /** @type {any} */ (e);
    assert.equal(err.daily, true);
    assert.equal(err.status, 429);
    assert.match(err.message, /daily limit is used up/);
    assert.equal(err.wait, "2 h 5 min");
    return true;
  });
  assert.equal(state.asked.length, 3, "each model is asked once; a spent day is never retried");
});

test("the token bucket keeps a synthetic 40-minute run under 8,000 prompt tokens a minute on every model", async () => {
  const budget = await estimateBrainBudget({ minutes: 40 });
  /** @type {{ at: number, model: string, tokens: number }[]} */
  const sent = [];
  const clock = { t: 0 };
  let reply = 0;
  const brain = workerBrain(
    {
      site: "https://s",
      id: "i",
      ticket: "t",
      fetch: /** @type {any} */ (async (/** @type {any} */ _u, /** @type {any} */ init) => {
        const body = JSON.parse(init.body);
        const tokens = promptTokensOf(body.req);
        clock.t += 15_000; // a real answer takes some seconds
        sent.push({ at: clock.t, model: body.model, tokens });
        reply += 1;
        return ok(body.model, tokens);
      }),
    },
    { now: () => clock.t, sleep: async (/** @type {number} */ ms) => { clock.t += ms; }, log: () => {} },
  );
  // Every call of a real 40-minute film, the size the estimator measured, in the order the stages make them.
  let models = 0;
  for (const stage of budget.stages) {
    for (let i = 0; i < stage.calls; i += 1) {
      const chars = Math.round((stage.tokens / stage.calls) * 3.8);
      const req = { stage: stage.stage, system: [{ text: "s".repeat(chars) }], messages: [{ role: "user", content: [{ text: "" }] }], maxTokens: 2000 };
      await brain.call(req);
      models += 1;
    }
  }
  assert.equal(sent.length, budget.requests, "one call per request the estimator counted");
  // No model ever carried more than the free minute inside any 60-second window.
  for (const model of new Set(sent.map((s) => s.model))) {
    const rows = sent.filter((s) => s.model === model);
    for (const row of rows) {
      const inMinute = rows.filter((r) => r.at > row.at - 60_000 && r.at <= row.at).reduce((n, r) => n + r.tokens, 0);
      assert.ok(inMinute <= GROQ_TOKENS_PER_MINUTE, `${model} carried ${inMinute} tokens in the minute ending at ${row.at}`);
    }
  }
  // The pacing costs wall time, not correctness: the film's calls fit inside the film's own length.
  assert.ok(clock.t < 40 * 60_000, `${models} calls took ${Math.round(clock.t / 1000)} s of paced time`);
});


const ID = "11111111-2222-3333-4444-555555555555";

/** A Worker that answers every call, and remembers what the runner said. */
function fakeWorker() {
  /** @type {{ path: string, method: string, body: any }[]} */
  const calls = [];
  const fetch = async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method ?? "GET");
    let body = null;
    try { body = init.body && typeof init.body === "string" ? JSON.parse(init.body) : null; } catch { body = null; }
    calls.push({ path: url.pathname, method, body });
    if (/\/film\/parts\/\d+$/.test(url.pathname)) return Response.json({ partNumber: 1, etag: "e1" });
    if (url.pathname.endsWith("/film")) return Response.json({ partSize: 1 << 20, parts: 1 });
    return Response.json({ ok: true });
  };
  return { calls, fetch };
}

/** @param {any} calls @param {string} suffix */
const callTo = (calls, suffix) => calls.find((c) => c.path.endsWith(suffix) && c.method === "POST");

test("a draft is delivered marked, with the critic's plain reasons in both languages", async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-runner-"));
  const file = join(dir, "film.mp4");
  writeFileSync(file, Buffer.alloc(4096, 1));
  const w = fakeWorker();
  const blocks = [
    { code: "critic.relevance", en: "42% of the shots are relevant to the words; 80% is the floor.", bn: "শটের ৪২% কথার সঙ্গে প্রাসঙ্গিক।" },
    { code: "critic.designed", en: "0.4 designed moments a minute; 1.2 is the floor.", bn: "প্রতি মিনিটে ০.৪টি ডিজাইন করা মুহূর্ত।" },
  ];
  await deliver({ site: "https://ai.example.com", id: ID, ticket: "ticket", fetch: w.fetch }, file, { seconds: 2400, review: false, draft: true, blocks });

  const opened = callTo(w.calls, "/film");
  assert.ok(opened, "the film upload was opened");
  assert.deepEqual(opened.body, { bytes: 4096, draft: true, blocks });
  const done = callTo(w.calls, "/progress");
  assert.ok(done);
  const finished = w.calls.filter((c) => c.path.endsWith("/progress") && c.body?.stage === "done");
  assert.equal(finished.length, 1);
  assert.equal(finished[0].body.params.draft, 1, "the studio is told it is a draft");
  assert.equal(finished[0].body.params.minutes, 40);
});

test("a released film is delivered exactly as before: no draft, no reasons", async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-runner-"));
  const file = join(dir, "film.mp4");
  writeFileSync(file, Buffer.alloc(2048, 2));
  const w = fakeWorker();
  await deliver({ site: "https://ai.example.com", id: ID, ticket: "ticket", fetch: w.fetch }, file, { seconds: 600, review: false });
  const opened = callTo(w.calls, "/film");
  assert.deepEqual(opened?.body, { bytes: 2048 });
  const finished = w.calls.filter((c) => c.path.endsWith("/progress") && c.body?.stage === "done");
  assert.equal("draft" in (finished[0].body.params ?? {}), false);
});

test("a Worker call that never answers is cut off and tried again, so a film never waits forever", async () => {
  let calls = 0;
  /** @type {any} */
  const hang = (_url, init) => {
    calls += 1;
    if (calls > 1) return Promise.resolve(new Response(JSON.stringify({ text: "ok" }), { status: 200 }));
    return new Promise((_r, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason)));
  };
  const keep = setTimeout(() => {}, 10_000); // AbortSignal.timeout's timer does not hold the event loop open
  const r = await send({ site: "https://x.test", id: "v", ticket: "t", fetch: hang, timeoutMs: 50 }, "/brain", {});
  clearTimeout(keep);
  assert.equal(r.text, "ok");
  assert.equal(calls, 2);
});

test("topic search cache: read merges under this run's own entries; save keeps only non-empty searches; stale R2 data is ignored", async () => {
  const { searchCache } = await import("./voice-runner.mjs");
  const { readFileSync, existsSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(), "sc-"));
  const file = join(dir, "search-cache.json");
  const now = Date.parse("2026-12-11T10:00:00Z");
  let stored = { version: 1, topic: "hyatt", savedAt: "2026-12-10T10:00:00Z", entries: { "video|px|walkway": [{ id: "a" }], "video|px|lobby": [{ id: "b" }] } };
  /** @type {any[]} */ const puts = [];
  const f = /** @type {any} */ (async (/** @type {string} */ u, /** @type {any} */ init) => {
    if (init?.method === "PUT") { puts.push(JSON.parse(init.body)); stored = JSON.parse(init.body); return new Response("{}", { status: 200 }); }
    return new Response(JSON.stringify(stored), { status: 200 });
  });
  const c = { site: "https://s", id: "i", ticket: "t", fetch: f };
  writeFileSync(file, JSON.stringify({ "video|px|walkway": [{ id: "mine" }], "video|px|empty": [] }));
  const r = await searchCache(c, { topic: "Hyatt", file, now });
  assert.equal(r.fromR2, 2);
  const merged = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(merged["video|px|walkway"][0].id, "mine", "this run's entry wins");
  assert.equal(merged["video|px|lobby"][0].id, "b", "an earlier film's search is reused");
  const saved = await searchCache(c, { topic: "Hyatt", file, save: true, now });
  assert.equal(saved.entries, 2, "the empty search is not kept");
  assert.ok(puts[0].entries["video|px|lobby"]);
  // 20 days later the stored cache is stale: only this run's file remains
  stored = { ...stored, savedAt: "2026-11-20T10:00:00Z" };
  writeFileSync(file, JSON.stringify({ "video|px|new": [{ id: "n" }] }));
  const stale = await searchCache(c, { topic: "Hyatt", file, now });
  assert.equal(stale.fromR2, 0);
  assert.ok(existsSync(file));
});

test("a long film's search cache over the limit is cut and saved in seconds, the newest searches kept", async () => {
  const { searchCache, SEARCH_CACHE_MAX_BYTES } = await import("./voice-runner.mjs");
  const file = join(mkdtempSync(join(tmpdir(), "sc-long-")), "search-cache.json");
  const row = [{ id: "x".repeat(20_000) }];
  writeFileSync(file, JSON.stringify(Object.fromEntries(Array.from({ length: 4000 }, (_, i) => [`video|px|search ${i}`, row]))));
  let body = "";
  const f = /** @type {any} */ (async (/** @type {string} */ _u, /** @type {any} */ init) => {
    if (init?.method === "PUT") body = init.body;
    return new Response("{}", { status: 200 });
  });
  const t0 = Date.now();
  const saved = await searchCache({ site: "https://s", id: "i", ticket: "t", fetch: f }, { topic: "Apollo 11", file, save: true });
  assert.ok(Date.now() - t0 < 15_000, "writing the cache again for every dropped search took over 15 minutes in a 47-minute film");
  const kept = JSON.parse(body).entries;
  assert.equal(Object.keys(kept).length, saved.entries);
  assert.ok(body.length <= SEARCH_CACHE_MAX_BYTES && body.length > SEARCH_CACHE_MAX_BYTES - 50_000, "filled to the limit, never over");
  assert.ok(kept["video|px|search 3999"] && !kept["video|px|search 0"], "the oldest go first");
});

test("a burned-in logo the master check found is remembered against its file, so the next film refuses it", async () => {
  /** @type {any} */
  let saved = null;
  const f = /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ init) => {
    if (init?.method === "PUT") { saved = JSON.parse(init.body); return new Response("{}", { status: 200 }); }
    return new Response("{}", { status: 404 });
  });
  const dir = mkdtempSync(join(tmpdir(), "memory-"));
  const url = "https://cdn.pixabay.com/video/2023/11/21/190035-887039339_large.mp4";
  const report = { taste: { logos: [{ id: "SC0152-2", corner: "top-right", share: 0.04, url }] } };
  const done = await pictureMemory({ site: "https://ai.example.com", id: "x", ticket: "t", fetch: f }, { topic: "Teton Dam", save: join(dir, "none.json"), report });
  assert.equal(done.findings, 1);
  assert.ok(isKnownBad(saved, url));
});

test("a master failure reaches the studio alongside the critic, even when three reasons already exist", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-draft-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "film.report.json");
  const gate = join(dir, "film.master-gate.json");
  const report = { critic: { findings: ["a", "b", "c"].map(code => ({ severity: "block", code })) } };
  const message = { en: "Incomplete", bn: "অসম্পূর্ণ" };
  writeFileSync(gate, JSON.stringify({ status: "draft", findings: [{ code: "master.tracks", severity: "block", message }] }));
  const { blocks, codes } = draftReasons(path, report);
  assert.equal(blocks.length, 3);
  assert.deepEqual(blocks[0], { code: "master.tracks", ...message });
  assert.deepEqual(codes, ["master.tracks", "a", "b", "c"]);
  writeFileSync(gate, "{");
  assert.deepEqual(draftReasons(path, report).codes, ["a", "b", "c"]);
});
