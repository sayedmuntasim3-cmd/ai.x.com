import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDrawing, DEFAULT_MODELS, drawPicture, illustrateModels } from "./illustrate.mjs";
import { memoryBucket } from "./neuron-meter.mjs";

test("FLUX.2 first, as a 16:9 multipart call; schnell only when it fails", async () => {
  const calls = [];
  const env = { AI: { run: async (model, input) => { calls.push({ model, input }); if (calls.length === 1) throw new Error("4006: daily allocation used"); return { image: "QUJD" }; } }, FILMS: memoryBucket() };
  const out = await drawPicture(env, { prompt: "a dam spillway", width: 1920, height: 1080 });
  assert.equal(calls[0].model, DEFAULT_MODELS[0]);
  assert.ok(calls[0].input.multipart?.body, "FLUX.2 takes a multipart form");
  assert.match(String(calls[0].input.multipart.contentType), /^multipart\/form-data; boundary=/);
  assert.equal(calls[1].model, "@cf/black-forest-labs/flux-1-schnell");
  assert.deepEqual(calls[1].input, { prompt: "a dam spillway", steps: 8 });
  assert.equal(out.image, "data:image/jpeg;base64,QUJD");
  assert.equal(out.model, "@cf/black-forest-labs/flux-1-schnell");
});

test("a real reference picture is sent to FLUX.2; a non-picture or non-https one is not", async () => {
  const forms = [];
  const env = { AI: { run: async (_m, input) => { forms.push(await new Response(input.multipart.body, { headers: { "content-type": input.multipart.contentType } }).formData()); return { image: "QQ==" }; } }, ILLUSTRATE_MODELS: "@cf/black-forest-labs/flux-2-klein-4b", FILMS: memoryBucket() };
  const get = async (url) => url.endsWith(".jpg") ? new Response(new Uint8Array([0xff, 0xd8, 1, 2]), { headers: { "content-type": "image/jpeg" } }) : new Response("<html>", { headers: { "content-type": "text/html" } });
  const a = await drawPicture(env, { prompt: "p", reference: "https://archive.example/bridge.jpg" }, /** @type {any} */ (get));
  assert.equal(a.referenced, true);
  assert.ok(forms[0].get("input_image_0"));
  assert.equal(forms[0].get("width"), "1920");
  assert.equal(forms[0].get("height"), "1080");
  const b = await drawPicture(env, { prompt: "p", reference: "https://archive.example/page.html" }, /** @type {any} */ (get));
  assert.equal(b.referenced, false);
  assert.equal(forms[1].get("input_image_0"), null);
  await drawPicture(env, { prompt: "p", reference: "http://insecure.example/x.jpg" }, /** @type {any} */ (get));
  assert.equal(forms[2].get("input_image_0"), null);
});

test("every model failing is one error naming each; the model list is a setting", async () => {
  const env = { AI: { run: async () => ({}) }, ILLUSTRATE_MODELS: "@cf/a, nonsense, @cf/b", FILMS: memoryBucket() };
  assert.deepEqual(illustrateModels(env), ["@cf/a", "@cf/b"]);
  await assert.rejects(drawPicture(env, { prompt: "p" }), /@cf\/a: no known price.*@cf\/b: no known price/);
});

test("the Neuron meter: no storage, no drawing; a full day refuses the drawing and bills nothing", async () => {
  let runs = 0;
  const AI = { run: async () => { runs += 1; return { image: "QQ==" }; } };
  await assert.rejects(drawPicture({ AI }, { prompt: "p" }), /no storage/);
  const FILMS = memoryBucket();
  const day = new Date().toISOString().slice(0, 10);
  await FILMS.put(`neurons/${day}/draw-old`, "", { customMetadata: { n: "8450" } });
  await assert.rejects(drawPicture({ AI, FILMS }, { prompt: "p" }), /free share is used/);
  assert.equal(runs, 0, "no model ran once the day was full");
});

test("checkDrawing asks the Worker's vision models about the drawing; no AI or no question is an empty answer", async () => {
  const asked = [];
  const env = { AI: { run: async (model, input) => { asked.push(model); return { response: "Yes. It shows a lighthouse lens." }; } } };
  const answer = await checkDrawing(env, "data:image/jpeg;base64,QUJD", "Does it show a lens?");
  assert.match(answer, /^Yes/);
  assert.ok(asked.length >= 1);
  assert.equal(await checkDrawing({}, "data:image/jpeg;base64,QUJD", "q"), "");
  assert.equal(await checkDrawing(env, "data:image/jpeg;base64,QUJD", ""), "");
});
