/**
 * Stage 3 (pictures sharp and clear): a still that would be shown soft is enlarged by the platform's own upscaler
 * (render/sharpen/upscale.py: Real-ESRGAN general x4v3, BSD-3-Clause, run with onnxruntime on the CPU) before it is
 * framed and moved. No outside AI, no key, no quota: the weights come once from the model's own GitHub release
 * (checked by SHA-256) and are kept in ~/.cache/zupona/sharpen.
 *
 * Measured before this (sharpness audit of the 23-min Teton film, run 50536700611): 48% of the picture time was sharp,
 * 35% soft and 17% blurry; the soft stills were bank scans and pictures enlarged to fill the frame.
 *
 * Any failure (no Python, no onnxruntime, a slow picture) keeps the original picture: the film never waits on this.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const WEIGHTS_URL = "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-general-x4v3.pth";
export const WEIGHTS_SHA256 = "8dc7edb9ac80ccdc30c3a5dca6616509367f05fbc184ad95b731f05bece96292";
/** How many stills one render process may upscale (each takes ~5-20 s on a 4-core runner). */
export const MAX_PER_RENDER = Number(process.env.ZUPONA_SHARPEN_MAX ?? 60);
/** Seconds one render process may spend upscaling (a part has ~25 shots; Teton part 1 spent 715 s on 18 stills before the SOFT_EFF rule). */
export const MAX_SECONDS = Number(process.env.ZUPONA_SHARPEN_SECONDS ?? 420);
const TIMEOUT_MS = 150_000;

/** @param {string} cmd @param {string[]} args @param {number} timeout @returns {Promise<string>} */
function run(cmd, args, timeout) {
  return new Promise((ok, fail) => execFile(cmd, args, { timeout, maxBuffer: 1 << 22 }, (e, out, err) => (e ? fail(new Error(String(err || e.message).slice(-300))) : ok(String(out)))));
}

let modelPromise = /** @type {Promise<string | null> | null} */ (null);

/** The ONNX model file, built once from the checked weights. Null when it cannot be had (the film keeps its pictures). @param {{ python?: string, log?: (s: string) => void }} [o] */
export function sharpenModel(o = {}) {
  if (modelPromise) return modelPromise;
  modelPromise = (async () => {
    const dir = process.env.ZUPONA_SHARPEN_DIR ?? join(homedir(), ".cache", "zupona", "sharpen");
    const onnx = join(dir, "realesr-general-x4v3.onnx");
    if (existsSync(onnx) && statSync(onnx).size > 1_000_000) return onnx;
    try {
      mkdirSync(dir, { recursive: true });
      const pth = join(dir, "realesr-general-x4v3.pth");
      if (!existsSync(pth) || createHash("sha256").update(readFileSync(pth)).digest("hex") !== WEIGHTS_SHA256) {
        const r = await fetch(WEIGHTS_URL, { signal: AbortSignal.timeout(60_000) });
        if (!r.ok) throw new Error(`weights: HTTP ${r.status}`);
        const buf = Buffer.from(await r.arrayBuffer());
        if (createHash("sha256").update(buf).digest("hex") !== WEIGHTS_SHA256) throw new Error("weights: checksum does not match");
        writeFileSync(pth + ".part", buf);
        renameSync(pth + ".part", pth);
      }
      await run(o.python ?? "python3", [join(HERE, "upscale.py"), "build", pth, onnx + ".part"], 120_000);
      renameSync(onnx + ".part", onnx);
      return onnx;
    } catch (error) {
      o.log?.(`Sharpen: the upscaler is off for this render (${error instanceof Error ? error.message.slice(0, 160) : error}); stills keep their own pixels.`);
      return null;
    }
  })();
  return modelPromise;
}

/** Pictures already found sharp enough in this render (by content and frame size). */
const sharpAlready = new Set();
/** Pictures being enlarged now. Two neighbouring shots of one picture used to write the same half-made PNG at once, and one read it
 * broken ("ffmpeg exited 69", run 51244825434: SC0134-2 and SC0160-2 became text cards); the second now waits for the first. */
const IN_FLIGHT = new Map();

/** @type {{ checked: number, upscaled: number, sharpEnough: number, failed: number, seconds: number, effBefore: number[], effAfter: number[] }} */
export const sharpenStats = { checked: 0, upscaled: 0, sharpEnough: 0, failed: 0, seconds: 0, effBefore: [], effAfter: [] };

/**
 * The picture to frame: `src` itself when it already holds the detail a frame of `width` x `height` needs, else a
 * copy enlarged by the upscaler (cached in `dir`). Never throws.
 * @param {string} src @param {{ dir: string, width: number, height: number, python?: string, log?: (s: string) => void }} o
 * @returns {Promise<string>}
 */
export async function sharpenStill(src, o) {
  // Off when asked, and inside the test runner unless a test turns it on (tests never download the weights).
  const flag = String(process.env.ZUPONA_SHARPEN ?? (process.env.NODE_TEST_CONTEXT ? "off" : "on")).toLowerCase();
  if (flag === "off") return src;
  if (sharpenStats.upscaled + sharpenStats.failed >= MAX_PER_RENDER || sharpenStats.seconds >= MAX_SECONDS) return src;
  const model = await sharpenModel(o);
  if (!model) return src;
  let key;
  try { key = createHash("sha1").update(readFileSync(src)).update(`${o.width}x${o.height}`).digest("hex").slice(0, 20); } catch { return src; }
  const out = join(o.dir, `${key}-sharp.png`);
  if (existsSync(out)) return out;
  if (sharpAlready.has(key)) return src;
  const going = IN_FLIGHT.get(out);
  // The waiter keeps its own source file: `src` may be a different path with the same content.
  if (going) return (await going) ? out : src;
  const job = enlarge(src, out, key, model, o).finally(() => IN_FLIGHT.delete(out));
  IN_FLIGHT.set(out, job);
  return (await job) ? out : src;
}

/** Writes the enlarged picture to `out`; true when it is there. Never throws. @param {string} src @param {string} out @param {string} key @param {string} model @param {{ width: number, height: number, python?: string, log?: (s: string) => void }} o */
async function enlarge(src, out, key, model, o) {
  sharpenStats.checked += 1;
  try {
    const rep = JSON.parse((await run(o.python ?? "python3", [join(HERE, "upscale.py"), "run", model, src, out + ".part.png", String(o.width), String(o.height)], TIMEOUT_MS)).trim().split("\n").pop() ?? "{}");
    if (!rep.done) { sharpenStats.sharpEnough += 1; sharpAlready.add(key); return false; }
    renameSync(out + ".part.png", out);
    sharpenStats.upscaled += 1;
    sharpenStats.seconds += Number(rep.seconds) || 0;
    if (Number.isFinite(rep.eff)) sharpenStats.effBefore.push(rep.eff);
    if (Number.isFinite(rep.eff_after)) sharpenStats.effAfter.push(rep.eff_after);
    o.log?.(`Sharpen: ${rep.w}x${rep.h} (detail ${rep.eff ?? "?"} px) upscaled to ${rep.out?.join("x")} (detail ${rep.eff_after ?? "?"} px) in ${rep.seconds} s.`);
    return true;
  } catch (error) {
    sharpenStats.failed += 1;
    o.log?.(`Sharpen: kept the original picture (${error instanceof Error ? error.message.slice(0, 160) : error}).`);
    return false;
  }
}

/** One line for the render log. */
export function sharpenSummary() {
  const s = sharpenStats;
  const med = (/** @type {number[]} */ a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
  return `Sharpen: ${s.checked} still(s) checked, ${s.upscaled} upscaled by the platform's own model (detail median ${med(s.effBefore) ?? "-"} -> ${med(s.effAfter) ?? "-"} px), ${s.sharpEnough} already sharp, ${s.failed} kept as they were; ${Math.round(s.seconds)} s.`;
}
