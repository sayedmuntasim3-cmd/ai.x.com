import { test } from "node:test";
import assert from "node:assert/strict";
import { drawingQuestion, sceneIllustrator, scenePrompt } from "../src/illustration.mjs";

test("scenePrompt draws what the shot should show, never people or writing, and says the era for history", () => {
  const p = scenePrompt({ subject: "R2 workers on the South Fork Dam", place: "Johnstown, Pennsylvania", era: "1889", historic: true });
  assert.match(p, /^on the South Fork Dam, Johnstown, Pennsylvania, as it looked in 1889\./);
  assert.doesNotMatch(p.split(".")[0], /workers/);
  assert.match(p, /photorealistic colour reconstruction/, "the owner asked for vivid present-day-looking pictures (19 Dec), not grey archive");
  assert.match(p, /No people in focus, no faces, no writing/);
  assert.match(scenePrompt({ subject: "offshore drilling rig at night" }), /realistic wide documentary photograph/);
  assert.equal(scenePrompt({ subject: "  " }), "");
});

test("drawingQuestion asks Yes/No first about the line and drawing errors", () => {
  const q = drawingQuestion("The dam gave way at ten past three.", "South Fork Dam");
  assert.match(q, /Answer Yes or No first/);
  assert.match(q, /garbled writing/);
  assert.match(q, /South Fork Dam/);
});

test("sceneIllustrator posts the prompt, a 1920x1080 frame and the reference", async () => {
  let sent;
  const draw = sceneIllustrator({ endpoint: "https://site/api/voice/x/illustrate?ticket=t", fetch: /** @type {any} */ (async (url, init) => { sent = { url, body: JSON.parse(init.body) }; return Response.json({ image: "data:image/jpeg;base64,QQ==", model: "m" }); }) });
  const out = await draw({ prompt: "p", reference: "https://a/b.jpg" });
  assert.deepEqual(sent.body, { prompt: "p", width: 1920, height: 1080, reference: "https://a/b.jpg" });
  assert.equal(out.model, "m");
  const bad = sceneIllustrator({ endpoint: "https://s/i", fetch: /** @type {any} */ (async () => Response.json({ error: "quota" }, { status: 502 })) });
  await assert.rejects(bad({ prompt: "p" }), /502: quota/);
});

test("sceneIllustrator asks for a fresh token per drawing, sends the check and returns the Worker's answer", async () => {
  let n = 0; const seen = [];
  const draw = sceneIllustrator({ endpoint: "https://s/api/illustrate", checks: true, token: async () => `t${++n}`, fetch: /** @type {any} */ (async (_u, init) => { seen.push({ auth: init.headers.authorization, body: JSON.parse(init.body) }); return Response.json({ image: "data:image/jpeg;base64,QQ==", model: "m", answer: "Yes. A lighthouse lens." }); }) });
  assert.equal(draw.checks, true);
  const a = await draw({ prompt: "p", check: "Does it show a lens?" });
  await draw({ prompt: "q" });
  assert.deepEqual(seen.map((s) => s.auth), ["Bearer t1", "Bearer t2"]);
  assert.equal(seen[0].body.check, "Does it show a lens?");
  assert.equal("check" in seen[1].body, false);
  assert.equal(a.answer, "Yes. A lighthouse lens.");
  assert.equal(sceneIllustrator({ endpoint: "https://s/i" }).checks, false);
});
