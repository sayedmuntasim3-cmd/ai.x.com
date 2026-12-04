// Run 47229703712: Gemini's first id answered 404 (retired for new users), GitHub Models' catalog read
// "OK", and Workers AI had no route from the runner. Every provider path, with a mocked fetch.
import test from "node:test";
import assert from "node:assert/strict";
import { visionPoolFromEnv, pickVisionIds, clearImageCache } from "./vision-pool.mjs";

function fakeFetch(table, calls = []) {
  return /** @type {any} */ (async (url, init) => {
    calls.push({ url: String(url), body: init?.body });
    const hit = Object.entries(table).filter(([k]) => String(url).includes(k)).sort((a, b) => b[0].length - a[0].length)[0];
    if (!hit) return new Response("not found", { status: 404 });
    const [status, body] = hit[1];
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": String(url).includes("pics.test") ? "image/jpeg" : "application/json" } });
  });
}

const GEMINI_OK = { candidates: [{ content: { parts: [{ text: '{"score":9,"reason":"yes"}' }] } }] };
const GEMINI_LIST = { models: [
  { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-2.5-flash-image", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-3-flash-preview", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] },
  { name: "models/gemini-embedding-001", supportedGenerationMethods: ["embedContent"] },
] };

test("Gemini: image generators and gemma never listed", () => {
  const ids = pickVisionIds(["gemini-2.5-flash", "gemini-2.5-flash-image", "gemini-3-flash-preview", "gemini-flash-latest", "gemma-3-27b-it"], 5);
  assert.deepEqual(ids.sort(), ["gemini-2.5-flash", "gemini-3-flash-preview", "gemini-flash-latest"]);
});

test("Gemini: the newest id and the -latest alias come first, the retired 2.5 last", async () => {
  clearImageCache();
  const calls = [];
  const fetcher = fakeFetch({
    "generativelanguage.googleapis.com/v1beta/models": [200, GEMINI_LIST],
    "v1beta/models/gemini-flash-latest:generateContent": [200, GEMINI_OK],
    "pics.test/a.jpg": [200, "jpegbytes"],
  }, calls);
  const pool = visionPoolFromEnv({ GEMINI_API_KEY: "m" }, { fetch: fetcher, order: ["gemini"] });
  await pool.look("q", "https://pics.test/a.jpg");
  const first = calls.find((c) => c.url.includes(":generateContent"));
  assert.match(first.url, /gemini-flash-latest:generateContent/);
  assert.match(String(first.body), /inline_data/, "the picture goes inline as bytes, not as a URL");
});

test("a 404 on one Gemini id moves to the next id, and the dead id is not asked again", async () => {
  clearImageCache();
  const calls = [];
  const fetcher = fakeFetch({
    "generativelanguage.googleapis.com/v1beta/models": [200, GEMINI_LIST],
    "v1beta/models/gemini-flash-latest:generateContent": [404, '{"error":{"code":404,"message":"This model is no longer available to new users"}}'],
    "v1beta/models/gemini-3-flash-preview:generateContent": [200, GEMINI_OK],
    "pics.test/a.jpg": [200, "jpegbytes"],
  }, calls);
  const pool = visionPoolFromEnv({ GEMINI_API_KEY: "m" }, { fetch: fetcher, order: ["gemini"] });
  assert.equal(await pool.look("q", "https://pics.test/a.jpg"), '{"score":9,"reason":"yes"}');
  assert.equal(pool.status().serving, "gemini");
  const before = calls.filter((c) => c.url.includes("v1beta/models/gemini-flash-latest:generateContent")).length;
  await pool.look("q", "https://pics.test/a.jpg");
  assert.equal(calls.filter((c) => c.url.includes("v1beta/models/gemini-flash-latest:generateContent")).length, before, "the 404 id is skipped on the next ask");
  assert.ok(pool.errors().some((e) => e.status === 404 && /latest/.test(String(e.model))));
});

test("a Gemini id whose free day is used up moves to the next model, not out of Gemini", async () => {
  clearImageCache();
  const fetcher = fakeFetch({
    "generativelanguage.googleapis.com/v1beta/models": [200, GEMINI_LIST],
    "v1beta/models/gemini-flash-latest:generateContent": [429, '{"error":{"message":"You exceeded your current quota, GenerateRequestsPerDayPerProjectPerModel-FreeTier"}}'],
    "v1beta/models/gemini-3-flash-preview:generateContent": [200, GEMINI_OK],
    "pics.test/a.jpg": [200, "jpegbytes"],
  });
  const pool = visionPoolFromEnv({ GEMINI_API_KEY: "m" }, { fetch: fetcher, order: ["gemini"] });
  assert.match(await pool.look("q", "https://pics.test/a.jpg"), /score/);
  assert.deepEqual(pool.status().spent, [], "Gemini as a whole is not spent");
});

test("GitHub Models: the catalog shape is read, the job's token is the key, the picture goes as a data URL", async () => {
  clearImageCache();
  const calls = [];
  const fetcher = fakeFetch({
    "models.github.ai/catalog/models": [200, [
      { id: "openai/gpt-4.1-mini", supported_input_modalities: ["text", "image"] },
      { id: "openai/text-embedding-3-small", supported_input_modalities: ["text"] },
    ]],
    "models.github.ai/inference/chat/completions": [200, { choices: [{ message: { content: '{"score":8,"reason":"ok"}' } }] }],
    "pics.test/a.jpg": [200, "jpegbytes"],
  }, calls);
  const pool = visionPoolFromEnv({ GITHUB_TOKEN: "ghs_x" }, { fetch: fetcher, order: ["github"] });
  assert.match(await pool.look("q", "https://pics.test/a.jpg"), /score/);
  const chat = calls.find((c) => c.url.includes("inference/chat/completions"));
  assert.match(String(chat.body), /"model":"openai\/gpt-4.1-mini"/);
  assert.match(String(chat.body), /data:image\/jpeg;base64,/);
});

test("GitHub Models: a catalog that answers plain 'OK' no longer ends the provider; it is recorded and known ids are tried", async () => {
  clearImageCache();
  const fetcher = fakeFetch({
    "models.github.ai/catalog/models": [200, "OK"],
    "models.github.ai/inference/chat/completions": [200, { choices: [{ message: { content: '{"score":7,"reason":"ok"}' } }] }],
    "pics.test/a.jpg": [200, "jpegbytes"],
  });
  const pool = visionPoolFromEnv({ GITHUB_TOKEN: "ghs_x" }, { fetch: fetcher, order: ["github"] });
  assert.match(await pool.look("q", "https://pics.test/a.jpg"), /score/);
  assert.ok(pool.errors().some((e) => /catalog unreadable/.test(e.message)), "the unreadable catalog is recorded plainly");
});

test("Workers AI from the runner: one picture goes to the Worker's vision route; a batch is left to other providers", async () => {
  clearImageCache();
  const calls = [];
  const fetcher = fakeFetch({
    "worker.test/api/voice/v1/vision": [200, { text: '{"score":6,"reason":"close"}', model: "@cf/meta/llama-3.2-11b-vision-instruct" }],
    "pics.test/a.jpg": [200, "jpegbytes"],
  }, calls);
  const pool = visionPoolFromEnv({ ZUPONA_VISION_ENDPOINT: "https://worker.test/api/voice/v1/vision?ticket=runner.1.x" }, { fetch: fetcher, order: ["workers-ai"] });
  assert.match(await pool.look("q", "https://pics.test/a.jpg"), /score/);
  const post = calls.find((c) => c.url.includes("/vision?ticket="));
  assert.match(String(post.body), /"image":"data:image\/jpeg;base64,/);
  await assert.rejects(() => pool.model("batch", ["https://pics.test/a.jpg", "https://pics.test/a.jpg"]), /one picture at a time/);
});

test("Workers AI through the binding: known vision ids are tried when no account search token exists", async () => {
  clearImageCache();
  const ran = [];
  const AI = { run: async (model) => { ran.push(model); return { response: '{"score":8,"reason":"binding"}' }; } };
  const pool = visionPoolFromEnv({ AI }, { fetch: fakeFetch({ "pics.test/a.jpg": [200, "x"] }), order: ["workers-ai"] });
  assert.match(await pool.look("q", "https://pics.test/a.jpg"), /binding/);
  assert.equal(ran[0], "@cf/meta/llama-3.2-11b-vision-instruct");
});
