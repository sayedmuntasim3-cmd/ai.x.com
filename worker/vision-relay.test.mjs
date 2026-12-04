import test from "node:test";
import assert from "node:assert/strict";
import { askWorkersVision, pictureBytes, visionText, VISION_RELAY_CAP } from "./vision-relay.mjs";

const PIC = `data:image/jpeg;base64,${btoa("jpegbytes")}`;

test("a data: picture becomes bytes; a bad source is a 400", async () => {
  const p = await pictureBytes(PIC);
  assert.equal(p.bytes.byteLength, 9);
  await assert.rejects(() => pictureBytes("file:///etc/passwd"), (e) => e.status === 400);
});

test("llama-3.2 first; the one-time licence is agreed, then the question is asked again", async () => {
  const seen = [];
  let agreed = false;
  const ai = { run: async (model, input) => {
    seen.push([model, Object.keys(input).join(",")]);
    if (input.prompt === "agree") { agreed = true; return {}; }
    if (!agreed) throw new Error("5016: Prior to using this model, you need to submit the prompt 'agree' to accept the Meta licence");
    return { response: "a wellhead" };
  } };
  const out = await askWorkersVision(ai, { question: "q", picture: await pictureBytes(PIC) });
  assert.equal(out.text, "a wellhead");
  assert.equal(out.model, "@cf/meta/llama-3.2-11b-vision-instruct");
  assert.ok(seen.some(([, k]) => k === "prompt"), "agree call made");
});

test("llava answers when llama does not", async () => {
  const ai = { run: async (model) => { if (/llama/.test(model)) throw new Error("model unavailable"); return { description: "a rig" }; } };
  const out = await askWorkersVision(ai, { question: "q", picture: await pictureBytes(PIC) });
  assert.deepEqual([out.text, out.model], ["a rig", "@cf/llava-hf/llava-1.5-7b-hf"]);
  assert.equal(visionText({ result: { response: " x " } }), "x");
  assert.ok(VISION_RELAY_CAP > 0 && VISION_RELAY_CAP * 38 <= 3500);
});

test("when no model answers, the real errors are named", async () => {
  const ai = { run: async () => { throw new Error("neurons exhausted"); } };
  await assert.rejects(async () => askWorkersVision(ai, { question: "q", picture: await pictureBytes(PIC) }), /did not answer.*neurons exhausted/);
});
