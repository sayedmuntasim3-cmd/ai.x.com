// The free eyes must never be one provider deep: Groq's used-up day (or a model id Groq retired)
// moves the look to the next free tier, model names come from the provider's own list at run time,
// and the real error is kept, never replaced by "the free vision model stopped answering".
import test from "node:test";
import assert from "node:assert/strict";
import { visionPoolFromEnv, looksLikeVision, pickVisionIds, clearImageCache } from "./vision-pool.mjs";
import { scorePicture, createVisionCache } from "../engine/src/vision-picker.mjs";

/** A fetch that answers from a table of URL -> { status, body }. */
function fakeFetch(table, calls = []) {
  return /** @type {any} */ (async (url, init) => {
    calls.push({ url: String(url), body: init?.body });
    // The longest matching key wins, so a list URL never swallows the model call that shares its prefix.
    const hit = Object.entries(table).filter(([k]) => String(url).includes(k)).sort((a, b) => b[0].length - a[0].length)[0];
    if (!hit) return new Response("not found", { status: 404 });
    const [status, body] = hit[1];
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
}

const GROQ_LIST = { data: [{ id: "openai/gpt-oss-120b" }, { id: "meta-llama/llama-4-scout-17b-16e-instruct" }, { id: "qwen/qwen3.8-27b" }] };

test("only vision model ids survive the provider's list", () => {
  assert.equal(looksLikeVision("meta-llama/llama-4-scout-17b-16e-instruct"), true);
  assert.equal(looksLikeVision("openai/gpt-oss-120b"), false, "a text-only writer is not an eye");
  assert.equal(looksLikeVision("text-embedding-3-small"), false);
  assert.deepEqual(pickVisionIds(GROQ_LIST.data.map((m) => m.id)), ["meta-llama/llama-4-scout-17b-16e-instruct", "qwen/qwen3.8-27b"], "a retired id is never assumed; qwen3.8-27b read a picture on Groq (10 Dec) and is an eye");
  // A list that prefixes every id with "models/" is read the same way the API wants it back.
  assert.deepEqual(pickVisionIds(["models/gemini-2.5-flash", "models/gemini-2.5-flash-lite"]), ["gemini-2.5-flash", "gemini-2.5-flash-lite"]);
});

test("Groq's used-up day moves the look to Gemini; the film still gets its score", async () => {
  clearImageCache();
  const calls = [];
  const fetcher = fakeFetch({
    "api.groq.com/openai/v1/models": [200, GROQ_LIST],
    "api.groq.com/openai/v1/chat/completions": [429, "rate limit exceeded: requests per day (RPD) for llama-4-scout"],
    "generativelanguage.googleapis.com/v1beta/models": [200, { models: [{ name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] }] }],
    "generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent": [200, { candidates: [{ content: { parts: [{ text: '{"score":9,"reason":"a wellhead on fire"}' }] } }] }],
    "pics.test/wellhead.jpg": [200, "jpegbytes"],
  }, calls);
  const pool = visionPoolFromEnv({ GROQ_API_KEY: "g", GEMINI_API_KEY: "m" }, { fetch: fetcher });
  const r = await scorePicture(null, { sentence: "The wellhead burns.", candidates: [{ id: "fire", previewUrl: "https://pics.test/wellhead.jpg" }] }, { look: pool.look, cache: createVisionCache() });
  assert.equal(r.pick?.id, "fire");
  assert.equal(r.bestScore, 9);
  assert.equal(pool.status().serving, "gemini");
  assert.ok(pool.errors().some((e) => e.provider === "groq" && e.status === 429), "Groq's real 429 is kept");
});

test("a retired Groq model is named in the error, then the next free tier answers", async () => {
  clearImageCache();
  const calls = [];
  const fetcher = fakeFetch({
    "api.groq.com/openai/v1/models": [200, GROQ_LIST],
    "api.groq.com/openai/v1/chat/completions": [404, "model `meta-llama/llama-4-scout-17b-16e-instruct` has been decommissioned"],
    "generativelanguage.googleapis.com/v1beta/models": [200, { models: [{ name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] }] }],
    "generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent": [200, { candidates: [{ content: { parts: [{ text: '{"score":8,"reason":"the rig"}' }] } }] }],
    "pics.test/rig.jpg": [200, "jpegbytes"],
  }, calls);
  const pool = visionPoolFromEnv({ GROQ_API_KEY: "g", GEMINI_API_KEY: "m" }, { fetch: fetcher });
  assert.equal(await pool.look("Does this show the rig?", "https://pics.test/rig.jpg"), '{"score":8,"reason":"the rig"}');
  const retired = pool.errors().find((e) => e.provider === "groq");
  assert.match(retired.message, /decommissioned|404/);
  assert.match(retired.model, /llama-4-scout/);
});

test("when every free tier fails, the error names each one's own words", async () => {
  const fetcher = fakeFetch({
    "api.groq.com/openai/v1/models": [401, "invalid api key"],
    "api.mistral.ai/v1/models": [401, "Unauthorized"],
    "pics.test/a.jpg": [200, "jpegbytes"],
  });
  const pool = visionPoolFromEnv({ GROQ_API_KEY: "g", MISTRAL_API_KEY: "m" }, { fetch: fetcher });
  await assert.rejects(() => pool.look("Does this show a rig?", "https://pics.test/a.jpg"), (e) => {
    assert.match(e.message, /Groq/);
    assert.match(e.message, /Mistral/);
    assert.doesNotMatch(e.message, /stopped answering/);
    return true;
  });
  assert.equal(pool.status().serving, null);
});

test("an unreadable model list is an error with the list's own status, not a silent skip", async () => {
  const fetcher = fakeFetch({ "openrouter.ai/api/v1/models": [500, "upstream down"] });
  const pool = visionPoolFromEnv({ OPENROUTER_API_KEY: "k" }, { fetch: fetcher });
  await assert.rejects(() => pool.look("q", "https://pics.test/a.jpg"), /could not look/);
  const bad = pool.errors()[0];
  assert.equal(bad.provider, "openrouter");
  assert.equal(bad.status, 500);
  assert.match(pool.describe(), /openrouter/i);
});

test("one picture question per key, and a provider without a key is only a note", async () => {
  const calls = [];
  const fetcher = fakeFetch({ "api.mistral.ai/v1/models": [200, { data: [{ id: "pixtral-12b-2409" }] }], "pics.test/z.jpg": [200, "j" ] }, calls);
  const pool = visionPoolFromEnv({ MISTRAL_API_KEY: "k" }, { fetch: fetcher });
  await assert.rejects(() => pool.look("q", "https://pics.test/z.jpg"));
  assert.ok(!calls.some((c) => c.url.includes("api.groq.com")), "no Groq call without a Groq key");
});

test("GitHub Models answering a plain 'OK ' is off for the run after one call, said once, and the next tier answers", async () => {
  clearImageCache();
  const calls = [];
  const logs = [];
  const fetcher = fakeFetch({
    "models.github.ai/catalog/models": [200, [{ id: "openai/gpt-4o-mini", supported_input_modalities: ["text", "image"] }, { id: "meta/llama-3.2-11b-vision-instruct", supported_input_modalities: ["text", "image"] }]],
    "models.github.ai/inference/chat/completions": [200, "OK "],
    "generativelanguage.googleapis.com/v1beta/models": [200, { models: [{ name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] }] }],
    "generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent": [200, { candidates: [{ content: { parts: [{ text: '{"score":8,"reason":"the atrium"}' }] } }] }],
    "pics.test/a.jpg": [200, "jpegbytes"],
    "pics.test/b.jpg": [200, "jpegbytes"],
  }, calls);
  const pool = visionPoolFromEnv({ GITHUB_TOKEN: "t", GEMINI_API_KEY: "m" }, { fetch: fetcher, order: ["github", "gemini"], log: (l) => logs.push(l) });
  assert.match(await pool.look("score it", "https://pics.test/a.jpg"), /atrium/);
  await pool.look("score it", "https://pics.test/b.jpg");
  const chats = calls.filter((c) => c.url.includes("models.github.ai/inference/chat")).length;
  assert.equal(chats, 1, "one plain answer is enough: no second model, no second picture");
  assert.equal(logs.filter((l) => /GitHub Models.*off for this run/i.test(l)).length, 1);
});

test("Groq's qwen/qwen3.8-27b counts as a vision model (it read a picture on 10 Dec); a speech model still does not", async () => {
  const { looksLikeVision } = await import("./vision-pool.mjs");
  assert.equal(looksLikeVision("qwen/qwen3.8-27b"), true);
  assert.equal(looksLikeVision("whisper-large-v3"), false);
  assert.equal(looksLikeVision("openai/gpt-oss-120b"), false);
});

test("a batch of more than 3 pictures skips Groq without a call (its 3-picture limit); Gemini reads it", async () => {
  clearImageCache();
  const calls = [];
  const fetcher = fakeFetch({
    "api.groq.com/openai/v1/models": [200, GROQ_LIST],
    "api.groq.com/openai/v1/chat/completions": [400, "Too many images provided. This model supports up to 3 images"],
    "generativelanguage.googleapis.com/v1beta/models": [200, { models: [{ name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] }] }],
    "generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent": [200, { candidates: [{ content: { parts: [{ text: "1: 8" }] } }] }],
    "pics.test/a.jpg": [200, "jpegbytes"],
  }, calls);
  const pool = visionPoolFromEnv({ GROQ_API_KEY: "g", GEMINI_API_KEY: "m" }, { fetch: fetcher });
  const text = await pool.model("score", ["https://pics.test/a.jpg", "https://pics.test/a.jpg", "https://pics.test/a.jpg", "https://pics.test/a.jpg"]);
  assert.equal(text, "1: 8");
  assert.ok(!calls.some((c) => c.url.includes("chat/completions")), "no 400 call to Groq");
  assert.ok(!pool.errors().some((e) => e.provider === "groq"), "the skip is not an error");
});
