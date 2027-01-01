// @ts-check
/**
 * Two free judges, one answer: does this picture belong under this line? The record judge reads the picture's archive title
 * (Qwen3-VL-4B, the job's own brain, no image), the picture judge looks at the picture and its record together (Gemma 4 E4B).
 * Measured on 56 pictures of two films (Hyatt and Surfside, labelled by eye, 1 Jan 2027; 0.5 is a coin): the frame judge's old
 * question without the film's name 0.52, the picture judge without the record 0.61, the record alone 0.81, both joined 0.87.
 * Until then a title alone could pass a picture: a white car in Surfside stood under "the association hired an engineering firm".
 * The questions are the ones measured: change one and measure again (docs/missions/pictures10/tools/judge-bench.mjs).
 */
import { BANK_TOPICS, topicForQuery } from "../engine/src/topic-banks.mjs";
import { smallPicture, yesShare } from "./asset-rank/own-eyes.mjs";

export const JUDGE_UNDER = 0.05;
const ONE = "\nAnswer with one word, Yes or No.";

/** The two servers of this job, or null when either is missing. @param {Record<string, string | undefined>} [env] */
export function judgeUrls(env = process.env) {
  const url = (/** @type {string} */ k) => String(env[k] ?? "").trim().replace(/\/+$/, "");
  const read = url("ZUPONA_OWN_BRAIN_URL"), see = url("ZUPONA_JUDGE_SEE_URL");
  return read && see ? { read, see } : null;
}

/** What can go wrong with a thing people built, as a story's name says it. */
const WENT_WRONG = /\b(collapse|explosion|fire|flood|crash|derailment|spill|blowout|sinking|landslide|leak|failure|disaster)s?\b/gi;
/**
 * The film's story as the judges hear it: its name, place and year. With "Champlain Towers Surfside" alone they told a right picture from a
 * wrong one 0.78 of the time, with the whole name better; and until 1 Jan 2027 the last look gave them no name at all ("this story").
 * A name that does not say what happened gets the script's own word for it, the one it says most ("Champlain Towers South collapse").
 * @param {string} topic @param {any} [seed] the film's own seed (run/topic-seed.json) or the bank's @param {any[]} [captions]
 */
export function storyName(topic, seed, captions) {
  const name = plainName(topic, seed), head = name.replace(/ \(.*$/, "");
  if (!head || head.search(WENT_WRONG) >= 0) return name;
  /** @type {Map<string, number>} */ const said = new Map();
  for (const m of (captions ?? []).map((c) => c.text).join(" ").matchAll(WENT_WRONG)) said.set(m[1].toLowerCase(), (said.get(m[1].toLowerCase()) ?? 0) + 1);
  const [word, times] = [...said].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  return times ? `${head} ${word}${name.slice(head.length)}` : name;
}

/** @param {string} topic @param {any} seed */
function plainName(topic, seed) {
  const t = String(topic ?? "").replace(/\s+/g, " ").trim(), s = seed?.title ? seed : topicForQuery(BANK_TOPICS, t);
  if (!s?.title) return t;
  const where = [s.place, s.year].map((x) => String(x ?? "").trim()).filter((x) => x && !String(s.title).includes(x)).join(", ");
  return `${s.title}${where ? ` (${where})` : ""}`;
}

const quoted = (/** @type {string} */ t, /** @type {number} */ n) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, n).replace(/"/g, "'");

/** @param {{ line: string, title: string, about?: string, place?: string, era?: string }} s */
export function judgeQuestions(s) {
  const about = s.about || "this story", line = quoted(s.line, 300);
  const where = [s.place, s.era].filter(Boolean).join(", ");
  return {
    read: `A documentary about ${about}${where ? ` (${where})` : ""}. The narrator says: "${line}"\nA picture's archive record says: "${quoted(s.title, 160)}".\nJudging by the record only, is this picture of the right place or thing for these words?${ONE}`,
    see: `The narrator of a documentary about ${about} says: "${line}"\nThe picture's archive record says: "${quoted(s.title, 160)}".\nWould a film editor keep this picture under these words: is it of this story, or does it show the very thing said?${ONE}`,
  };
}

/**
 * The second question (1 Jan 2027). The first one's yes includes "is it of this story", so a picture of the topic alone passed: by eye 12 of 37
 * pictures of Deepwater run 53097949687 showed their line, 14 only the topic. Here the picture judge sees no record and no story name, and the
 * record judge is asked for the very thing said.
 * @param {{ line: string, title: string, about?: string }} s
 */
export function lineQuestions(s) {
  const line = quoted(s.line, 300);
  return {
    see: `A narrator says: "${line}"\nLook only at the picture. Can you see in it the main thing these words are about?${ONE}`,
    read: `A documentary about ${s.about || "this story"}. The narrator says: "${line}"\nA picture's archive record says: "${quoted(s.title, 160)}".\nDoes the record name the particular object or action in these words? Answer No if it only names the same event or place.${ONE}`,
  };
}
/**
 * From this sum of the two logits on a picture shows what its line says. Set on 37 hand-labelled frames, checked on 44 others of two other films:
 * area under the curve 0.85 there (the first question 0.79); 7 of 12 line pictures found, 2 of 32 others taken for one.
 */
export const SHOWS_FROM = -2.68;

/**
 * Does the picture show what the line says, not only the story it is from? Null when a judge gave no answer.
 * @param {{ line: string, title: string, about?: string }} shot @param {string} image
 * @param {{ read: string, see: string, fetch?: typeof fetch, picture?: (url: string) => Promise<string> }} o
 * @returns {Promise<{ shows: boolean, sum: number } | null>}
 */
export async function showsLine(shot, image, o) {
  if (!String(shot.title ?? "").trim()) return null;
  try {
    const fetcher = o.fetch ?? fetch, q = lineQuestions(shot), small = await (o.picture ?? smallPicture)(image);
    const [read, see] = await Promise.all([share(o.read, [{ type: "text", text: q.read }], fetcher), share(o.see, [{ type: "image_url", image_url: { url: small } }, { type: "text", text: q.see }], fetcher)]);
    const sum = logit(see) + logit(read);
    return { shows: sum >= SHOWS_FROM, sum };
  } catch { return null; }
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

const logit = (/** @type {number} */ p) => { const x = Math.min(0.9999, Math.max(0.0001, p)); return Math.log(x / (1 - x)); };
/** The two shares as one number: the picture judge leads, the record judge tips. From JOINED_FROM on a picture belongs. @param {number} read @param {number} see */
export const joined = (read, see) => logit(see) + 0.15 * logit(read);
export const JOINED_FROM = -2.88;
/** A picture put in another's place has to be a clear yes. */
export const SURE_FROM = -1.9;

/**
 * Both judges on one picture, or null when either gave no answer. @param {{ line: string, title: string, about?: string, place?: string, era?: string }} shot
 * @param {string} image address, file or data URL @param {{ read: string, see: string, fetch?: typeof fetch, picture?: (url: string) => Promise<string> }} o
 * @returns {Promise<{ ok: boolean, sum: number, read: number, see: number } | null>}
 */
export async function belongs(shot, image, o) {
  if (!String(shot.title ?? "").trim()) return null;
  try { return await bothJudges(shot, image, o); } catch { return null; }
}

/** @param {any} shot @param {string} image @param {any} o */
async function bothJudges(shot, image, o) {
  const fetcher = o.fetch ?? fetch, q = judgeQuestions(shot);
  const small = await (o.picture ?? smallPicture)(image);
  const [read, see] = await Promise.all([share(o.read, [{ type: "text", text: q.read }], fetcher), share(o.see, [{ type: "image_url", image_url: { url: small } }, { type: "text", text: q.see }], fetcher)]);
  const sum = joined(read, see);
  // On the scale the last look reads: the cut stands at JUDGE_UNDER (5 %), a clear yes (SURE_FROM) at 50 %.
  return { ok: sum >= JOINED_FROM, sum, read, see, sure: 1 / (1 + Math.exp(-3 * (sum - SURE_FROM))) };
}

/**
 * The same answer shape as critic.judgePicture. `why` says how sure the two are together and each judge's own share.
 * A picture with no record title, or a judge that fails, is unread and never refused.
 * @param {{ line: string, title: string, about?: string, place?: string, era?: string }} shot
 * @param {string} image address, file or data URL
 * @param {{ read: string, see: string, fetch?: typeof fetch, picture?: (url: string) => Promise<string> }} o
 * @returns {Promise<{ fits: boolean | null, sees: string, why: string }>}
 */
export async function twoJudges(shot, image, o) {
  if (!String(shot.title ?? "").trim()) return { fits: null, sees: "", why: "no record title" };
  try {
    const b = await bothJudges(shot, image, o);
    const pct = (/** @type {number} */ p) => `${Math.round(p * 1000) / 10}%`;
    const { sure } = b;
    return { fits: b.ok, sees: "", why: `two judges, ${Math.round(sure * 100)}% sure of yes (title ${pct(b.read)}, picture ${pct(b.see)})` };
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
