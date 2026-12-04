/**
 * Free eyes for the film runner, through the Worker's own Workers AI binding (env.AI).
 *
 * The runner (a hosted job) has no Cloudflare key, but it holds the voice ticket; the route
 * POST /api/voice/:id/vision (worker/voice-api.mjs) hands one picture and one question to this
 * module, which asks a Workers AI vision model and returns the text. Free tier: 10,000 neurons a
 * day for the whole account, so one film may ask at most VISION_RELAY_CAP times.
 *
 * Models, in order (each is tried until one answers):
 *   @cf/meta/llama-3.2-11b-vision-instruct  (needs a one-time licence "agree" call; done here)
 *   @cf/llava-hf/llava-1.5-7b-hf
 */

/**
 * Looks per film, from Cloudflare's published Workers AI pricing (developers.cloudflare.com/workers-ai/platform/pricing,
 * read 4 Dec 2026): llama-3.2-11b-vision-instruct costs 4,410 neurons per million input tokens and 61,493 per million
 * output tokens; the free allowance is 10,000 neurons a day (resets 00:00 UTC).
 * One look, worst case: a 4-tile picture is about 6,500 input tokens (28.7 neurons) and the answer is capped at
 * 150 tokens (9.2 neurons) = about 38 neurons; a typical look (one tile, a short answer) is about 11.
 * 90 looks a film = 3,420 neurons worst case, so a film uses at most a third of the day and two films fit.
 * Remote eyes are only the second opinion (hook and disagreements, render/asset-rank/eyes.mjs), so 90 is plenty.
 */
export const VISION_NEURONS_PER_LOOK_WORST = 38;
export const VISION_RELAY_CAP = 90;
export const VISION_RELAY_MODELS = Object.freeze(["@cf/meta/llama-3.2-11b-vision-instruct", "@cf/llava-hf/llava-1.5-7b-hf"]);
const MAX_PICTURE_BYTES = 4 * 1024 * 1024;

/** The bytes and data URL of a picture given as a data: URL or an http(s) URL. @param {string} src @param {typeof fetch} fetcher */
export async function pictureBytes(src, fetcher = fetch) {
  const s = String(src ?? "");
  const m = /^data:([^;,]+);base64,([\s\S]+)$/.exec(s);
  if (m) {
    const bin = atob(m[2]);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    if (bytes.byteLength > MAX_PICTURE_BYTES) throw Object.assign(new Error("picture too large"), { status: 413 });
    return { bytes, mime: m[1], dataUrl: s };
  }
  if (!/^https?:\/\//i.test(s)) throw Object.assign(new Error("give a data: or https: picture"), { status: 400 });
  const res = await fetcher(s);
  if (!res.ok) throw Object.assign(new Error(`picture ${res.status}`), { status: 400 });
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > MAX_PICTURE_BYTES) throw Object.assign(new Error("picture empty or too large"), { status: 413 });
  const mime = String(res.headers?.get?.("content-type") ?? "").split(";")[0] || "image/jpeg";
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { bytes, mime, dataUrl: `data:${mime};base64,${btoa(bin)}` };
}

/** Read the text out of whatever shape a Workers AI vision model answers in. @param {any} out */
export function visionText(out) {
  if (typeof out === "string") return out;
  return String(out?.response ?? out?.description ?? out?.result?.response ?? out?.text ?? "").trim();
}

/**
 * Ask Workers AI about one picture.
 * @param {{ run: (model: string, input: any) => Promise<any> }} ai
 * @param {{ question: string, picture: { bytes: Uint8Array, dataUrl: string }, models?: readonly string[] }} o
 * @returns {Promise<{ text: string, model: string }>}
 */
export async function askWorkersVision(ai, { question, picture, models = VISION_RELAY_MODELS }) {
  const errors = [];
  for (const model of models) {
    const inputs = /llama-3\.2/.test(model)
      ? [
        { messages: [{ role: "user", content: [{ type: "text", text: question }, { type: "image_url", image_url: { url: picture.dataUrl } }] }], max_tokens: 150 },
        { prompt: question, image: [...picture.bytes], max_tokens: 150 },
      ]
      : [{ prompt: question, image: [...picture.bytes], max_tokens: 150 }];
    for (const input of inputs) {
      let licence = false;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const text = visionText(await ai.run(model, input));
          if (text) return { text, model };
          errors.push(`${model}: empty answer`);
          break;
        } catch (e) {
          const m = String(/** @type {any} */ (e)?.message ?? e);
          // Meta's model refuses until the licence is agreed once on the account: agree, then ask again.
          if (!licence && /llama-3\.2/.test(model) && /agree|licen[cs]e/i.test(m)) {
            licence = true;
            try { await ai.run(model, { prompt: "agree" }); } catch { /* the agree call itself may echo the licence text */ }
            continue;
          }
          errors.push(`${model}: ${m.slice(0, 160)}`);
          break;
        }
      }
    }
  }
  throw Object.assign(new Error(`Workers AI vision did not answer: ${errors.slice(0, 4).join("; ")}`), { status: 502 });
}
