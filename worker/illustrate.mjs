import { askWorkersVision, pictureBytes } from "./vision-relay.mjs";
/**
 * The free drawing route shared by /api/illustrate and /api/voice/:id/illustrate (phase 2, Dec 16).
 * Before: FLUX.1 schnell, 4 steps, a square 1024 picture. Now: FLUX.2 [klein] first (a 16:9 frame up to
 * 1920 wide, and it can follow a real reference picture), schnell only when it fails. The models are a
 * comma list in ILLUSTRATE_MODELS, so a better one is a setting, not code. Each call runs inside the
 * Workers AI daily allocation; the caller caps a film at 15 % drawings.
 */
import { imageNeurons, neuronMeter } from "./neuron-meter.mjs";

export const DEFAULT_MODELS = ["@cf/black-forest-labs/flux-2-klein-4b", "@cf/black-forest-labs/flux-1-schnell"];
const REF_MAX_BYTES = 1_500_000;

/** @param {any} env */
export function illustrateModels(env) {
  const list = String(env?.ILLUSTRATE_MODELS ?? "").split(",").map((s) => s.trim()).filter((s) => s.startsWith("@cf/"));
  return list.length ? list : DEFAULT_MODELS;
}

/** A reference picture the model may follow: https only, a picture, under 1.5 MB. @param {string} url @param {typeof fetch} get */
async function referenceBlob(url, get) {
  if (!/^https:\/\//.test(String(url ?? ""))) return null;
  try {
    const res = await get(url, { headers: { "user-agent": "ZuponaStudio/1.0 (documentary renderer)" }, signal: AbortSignal.timeout(8000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(jpeg|png|webp)/.test(type)) return null;
    const buf = await res.arrayBuffer();
    return buf.byteLength <= REF_MAX_BYTES ? new Blob([buf], { type }) : null;
  } catch { return null; }
}

/**
 * Draws one picture. Returns { model, image } (a JPEG data URL) or throws with every model's error.
 * @param {any} env @param {{ prompt: string, width?: number, height?: number, reference?: string | null }} req @param {typeof fetch} [get]
 */
export async function drawPicture(env, req, get = fetch) {
  const width = Math.max(256, Math.min(1920, Math.round(Number(req.width) || 1920)));
  const height = Math.max(256, Math.min(1920, Math.round(Number(req.height) || 1080)));
  // Every drawing books its Neurons first (worker/neuron-meter.mjs), so the day never passes the free share
  // and nothing can be billed. Without storage there is no meter, and no drawing.
  if (!env?.FILMS) throw new Error("drawing is off: no storage for the Neuron meter, so it cannot stay free");
  const meter = neuronMeter(env.FILMS, { cap: env.NEURON_CAP });
  const errors = [];
  let ref;
  for (const model of illustrateModels(env)) {
    let booking;
    try {
      if (/flux-2/.test(model) && ref === undefined) ref = req.reference ? await referenceBlob(req.reference, get) : null;
      booking = await meter.reserve(imageNeurons(model, width, height, Boolean(ref) && /flux-2/.test(model)), "draw");
      if (!booking.ok) { errors.push(`${model}: ${booking.reason}; not drawn, nothing billed`); continue; }
      /** @type {any} */
      let out;
      if (/flux-2/.test(model)) {
        const form = new FormData();
        form.append("prompt", req.prompt);
        form.append("width", String(width));
        form.append("height", String(height));
        if (ref) form.append("input_image_0", ref, "reference.jpg");
        const body = new Response(form);
        out = await env.AI.run(model, { multipart: { body: body.body, contentType: body.headers.get("content-type") } });
      } else {
        out = await env.AI.run(model, { prompt: req.prompt, steps: 8 });
      }
      const b64 = out?.image;
      if (b64) return { model, referenced: Boolean(ref) && /flux-2/.test(model), image: `data:image/jpeg;base64,${b64}` };
      errors.push(`${model}: no image`);
    } catch (e) { errors.push(`${model}: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}`); }
  }
  throw new Error(errors.join("; "));
}

/**
 * The free Workers AI eyes on a drawing just made, asked the caller's question ("Yes or No first ..."): the runner of a
 * self-test has no eyes of its own, so the Worker that drew the picture looks at it once. One look per drawing.
 * @param {any} env @param {string} image a data: URL @param {string} question
 * @returns {Promise<string>} the eyes' answer, or "" when they could not look
 */
export async function checkDrawing(env, image, question) {
  if (!env?.AI?.run || !question || !image) return "";
  try {
    const picture = await pictureBytes(image);
    const out = await askWorkersVision(env.AI, { question: String(question).slice(0, 2000), picture });
    return String(out?.text ?? "");
  } catch { return ""; }
}
