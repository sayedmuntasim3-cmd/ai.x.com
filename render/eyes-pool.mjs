/**
 * The eyes of a job that runs on a machine (the film, the self-check, the judge): worker/vision-pool.mjs with what our own
 * eyes need there. The pool itself also runs inside the Cloudflare Worker, which has no ffmpeg and no server of ours.
 */
import { visionPoolFromEnv } from "../worker/vision-pool.mjs";
import { ownLook } from "./asset-rank/own-eyes.mjs";

/** @param {Record<string, any>} [env] @param {Parameters<typeof visionPoolFromEnv>[1]} [o] */
export function eyesPool(env = process.env, o = {}) {
  // A self-test takes nothing from the free days (voice-film.yml sets ZUPONA_OUTSIDE=off). Emptying the keys was not enough:
  // GitHub Models answers to the job's own GITHUB_TOKEN, and the owner's film shares that day too.
  const only = String(env.ZUPONA_OUTSIDE ?? "").toLowerCase() === "off" ? { order: ["own"] } : {};
  return visionPoolFromEnv(env, { ownLook: (/** @type {string} */ question, /** @type {string} */ url) => ownLook(question, url, { env }), ...o, ...only });
}
