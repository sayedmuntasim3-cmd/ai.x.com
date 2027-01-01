// @ts-check
/**
 * Two free judges that must both say no before a picture is marked "does not show its line" (docs/missions/pictures10/d1.md):
 * the record judge reads the picture's archive title (Qwen3-VL-4B, the job's own brain, no image), the picture judge looks
 * (Gemma 4 E4B). The title is asked first; most pictures never need the second. Both under JUDGE_UNDER = refused.
 * The questions are the ones measured: change one and measure again (docs/missions/pictures10/tools/judge-bench.mjs).
 */
import { smallPicture, yesShare } from "./asset-rank/own-eyes.mjs";

export const JUDGE_UNDER = 0.05;
const ONE = "\nAnswer with one word, Yes or No.";

/** The two servers of this job, or null when either is missing. @param {Record<string, string | undefined>} [env] */
export function judgeUrls(env = process.env) {
  const url = (/** @type {string} */ k) => String(env[k] ?? "").trim().replace(/\/+$/, "");
  const read = url("ZUPONA_OWN_BRAIN_URL"), see = url("ZUPONA_JUDGE_SEE_URL");
  return read && see ? { read, see } : null;
}

const quoted = (/** @type {string} */ t, /** @type {number} */ n) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, n).replace(/"/g, "'");

/** @param {{ line: string, title: string, about?: string, place?: string, era?: string }} s */
export function judgeQuestions(s) {
  const about = s.about || "this story", line = quoted(s.line, 300);
  const where = [s.place, s.era].filter(Boolean).join(", ");
  return {
    read: `A documentary about ${about}${where ? ` (${where})` : ""}. The narrator says: "${line}"\nA picture's archive record says: "${quoted(s.title, 160)}".\nJudging by the record only, is this picture of the right place or thing for these words?${ONE}`,
    see: `The narrator of a documentary about ${about} says: "${line}"\nDoes this picture show the thing, place or action said?${ONE}`,
  };
}

async function share(base, content, fetcher) {
  const res = await fetcher(`${base}/chat/completions`, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(180_000),
    body: JSON.stringify({ messages: [{ role: "user", content }], temperature: 0, max_tokens: 1, logprobs: true, top_logprobs: 20, chat_template_kwargs: { enable_thinking: false } }),
  });
  if (!res.ok) throw new Error(`judge ${res.status}`);
  const p = yesShare(await res.json());
  if (p === null) throw new Error("the judge gave no yes or no");
  return p;
}

/**
 * The same answer shape as critic.judgePicture. `why` says the higher of the two shares, so a refusal reads as sure; a refusal
 * also says each judge's own share.
 * A picture with no record title, or a judge that fails, is unread and never refused.
 * @param {{ line: string, title: string, about?: string, place?: string, era?: string }} shot
 * @param {string} image address, file or data URL
 * @param {{ read: string, see: string, fetch?: typeof fetch, picture?: (url: string) => Promise<string> }} o
 * @returns {Promise<{ fits: boolean | null, sees: string, why: string }>}
 */
export async function twoJudges(shot, image, o) {
  const fetcher = o.fetch ?? fetch;
  if (!String(shot.title ?? "").trim()) return { fits: null, sees: "", why: "no record title" };
  try {
    const q = judgeQuestions(shot);
    const r = await share(o.read, [{ type: "text", text: q.read }], fetcher);
    if (r >= JUDGE_UNDER) return { fits: true, sees: "", why: `record judge, ${Math.round(r * 100)}% sure of yes` };
    const small = await (o.picture ?? smallPicture)(image);
    const s = await share(o.see, [{ type: "image_url", image_url: { url: small } }, { type: "text", text: q.see }], fetcher);
    const pct = (/** @type {number} */ p) => `${Math.round(p * 1000) / 10}%`;
    return { fits: s >= JUDGE_UNDER, sees: "", why: `two judges, ${Math.round(Math.max(r, s) * 100)}% sure of yes (title ${pct(r)}, picture ${pct(s)})` };
  } catch (e) {
    return { fits: null, sees: "", why: String(/** @type {any} */ (e)?.message ?? e).slice(0, 120) };
  }
}

/** The record judge alone: how sure it is that a picture of this title fits these words, or null. @param {{ line: string, title: string, about?: string }} shot @param {{ read: string, fetch?: typeof fetch }} o */
export const recordShare = (shot, o) => share(o.read, [{ type: "text", text: judgeQuestions(shot).read }], o.fetch ?? fetch).catch(() => null);

/** From this share on the picture judge says somebody is there (measured, docs/missions/pictures10/d9.md). */
export const ANYONE_FROM = 0.5;

/**
 * "Is there any person?" asked of the picture judge, when the 2B eyes are not in the job (render/last-look.mjs).
 * @param {string} question @param {string} url @param {{ see: string, fetch?: typeof fetch, picture?: (url: string) => Promise<string> }} o
 */
export async function seeAnyone(question, url, o) {
  const small = await (o.picture ?? smallPicture)(url);
  const p = await share(o.see, [{ type: "image_url", image_url: { url: small } }, { type: "text", text: question }], o.fetch ?? fetch);
  return `${p >= ANYONE_FROM ? "Yes" : "No"}, ${Math.round(p * 1000) / 10}%`;
}
