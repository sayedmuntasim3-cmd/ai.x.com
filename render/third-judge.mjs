// @ts-check
/**
 * A stronger judge for the few pictures that matter most: Groq's free qwen3.8-27b looks at one picture and one line at a time.
 *
 * Our own small judges mark many pictures and are too often wrong to be allowed to change one (critic.mjs lastLookActs is off). The free
 * key gives this model 200,000 tokens a day (about 90 pictures; 3 a minute), so it is shown only the opening of the film and the pictures the small
 * judges refused. It costs nothing; without the key, or when the day is used up, nobody is judged and the plan stays as it was.
 */
import { smallPicture } from "./asset-rank/own-eyes.mjs";

export const THIRD = Object.freeze({ model: "qwen/qwen3.8-27b", opening: 180, looks: 50, tries: 2 });

/** @param {{ line: string, before?: string, title: string, about?: string }} s */
export function thirdQuestion(s) {
  const flat = (/** @type {unknown} */ t, /** @type {number} */ n) => String(t ?? "").replace(/\s+/g, " ").replace(/"/g, "'").trim().slice(0, n);
  return `You check the pictures of a documentary${s.about ? ` about ${flat(s.about, 120)}` : ""}.\n`
    + `${s.before ? `Just before, the narrator said: "${flat(s.before, 200)}"\n` : ""}While this picture is on screen the narrator says: "${flat(s.line, 300)}"\n`
    + `The picture's archive record says: "${flat(s.title, 160)}"\n`
    + `Look at the picture. Is it "right" (it shows the thing, place, people or moment said, or the subject of the film at that point of the story), `
    + `"weak" (the same story, but not what is said), or "wrong" (another subject, another place passed off as this one, or a moment of the story that has not happened yet)?\n`
    + `Reply with JSON only: {"sees":"what the picture shows, at most 10 words","verdict":"right"|"weak"|"wrong"}`;
}

/** @param {string} text @returns {{ verdict: "right" | "weak" | "wrong", sees: string } | null} */
export function thirdVerdict(text) {
  const m = /\{[^{}]*"verdict"[^{}]*\}/.exec(String(text ?? ""));
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]), verdict = String(j.verdict ?? "").toLowerCase();
    return ["right", "weak", "wrong"].includes(verdict) ? { verdict: /** @type {any} */ (verdict), sees: String(j.sees ?? "").slice(0, 120) } : null;
  } catch { return null; }
}

/** The day's free pictures are used up: asking again only loses time. */
export class DayUsed extends Error {}

/**
 * One question. A minute's limit is waited out as long as Groq says; a day's limit throws DayUsed.
 * @param {string} question @param {string} image address, file or data URL
 * @param {{ key?: string, fetch?: typeof fetch, picture?: (url: string) => Promise<string>, wait?: (ms: number) => Promise<unknown> }} [o]
 */
export async function askThird(question, image, o = {}) {
  const url = await (o.picture ?? smallPicture)(image);
  const wait = o.wait ?? ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const res = await (o.fetch ?? fetch)("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${o.key ?? process.env.GROQ_API_KEY ?? ""}` }, signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({ model: THIRD.model, temperature: 0, max_tokens: 200, messages: [{ role: "user", content: [{ type: "text", text: question }, { type: "image_url", image_url: { url } }] }] }),
    });
    if (res.status === 429) {
      const said = await res.text().catch(() => "");
      const m = /try again in (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?/i.exec(said);
      const seconds = m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 10;
      if (/per day|RPD|TPD/i.test(said) || seconds > 90) throw new DayUsed(said.slice(0, 160));
      await wait(seconds * 1000 + 500);
      continue;
    }
    if (!res.ok) throw new Error(`groq ${res.status}: ${(await res.text().catch(() => "")).slice(0, 120)}`);
    return String((await res.json())?.choices?.[0]?.message?.content ?? "");
  }
  throw new Error("groq kept saying wait");
}

/**
 * Which shots it looks at, and what it changes. Nothing is changed here: the caller gets the swaps, so it can run beside the small judges.
 * A "wrong" (in the opening a "weak" too: `weakToo`) loses its picture, and only to one this judge called right. The day's limit or the time ends it quietly.
 * @param {any[]} shots pictures on screen, the most important first
 * @param {{ ask: (question: string, image: string) => Promise<string>, frame: (v: any) => Promise<string>, line: (v: any) => { line: string, before?: string },
 *   options: (v: any, used: Set<string>) => any[], used: Set<string>, about?: string, looks?: number, weakToo?: boolean, over?: () => boolean }} o
 * @returns {Promise<{ stats: any, swaps: { shot: string, from: string, to: any }[], looks: any[] }>}
 */
export async function thirdLook(shots, o) {
  const max = o.looks ?? THIRD.looks, over = o.over ?? (() => false);
  const stats = { asked: 0, right: 0, weak: 0, wrong: 0, changed: 0, unread: 0, ended: "" };
  /** @type {{ shot: string, from: string, to: any }[]} */ const swaps = [];
  /** @type {any[]} */ const looks = [];
  let failed = 0;
  const judge = async (/** @type {any} */ v, /** @type {string} */ url, /** @type {string} */ title, /** @type {{ line: string, before?: string }} */ said) => {
    if (stats.asked >= max) { stats.ended ||= "its share of pictures"; return null; }
    if (over()) { stats.ended ||= "time"; return null; }
    stats.asked += 1;
    try {
      const got = thirdVerdict(await o.ask(thirdQuestion({ ...said, title, about: o.about }), await o.frame({ ...v, url })));
      failed = 0;
      if (!got) stats.unread += 1;
      return got;
    } catch (e) {
      stats.unread += 1; failed += 1;
      if (e instanceof DayUsed) stats.ended = "the day's free pictures"; else if (failed >= 4) stats.ended = "its patience (no answers)";
      return null;
    }
  };
  for (const v of shots) {
    if (stats.ended) break;
    const said = o.line(v);
    if (said.line.split(/\s+/).filter(Boolean).length < 3) continue;
    const got = await judge(v, v.url, String(v.sourceTitle ?? ""), said);
    if (!got) continue;
    stats[got.verdict] += 1;
    looks.push({ shot: String(v.id), url: v.url, title: String(v.sourceTitle ?? ""), line: said.line, ...got });
    if (got.verdict === "right" || (got.verdict === "weak" && !o.weakToo)) continue;
    for (const c of o.options(v, o.used).slice(0, THIRD.tries)) {
      const next = await judge(v, c.url, String(c.sourceTitle ?? ""), said);
      if (next?.verdict !== "right") continue;
      swaps.push({ shot: String(v.id), from: v.url, to: c });
      o.used.add(c.url); stats.changed += 1;
      break;
    }
  }
  return { stats, swaps, looks };
}

/** @param {any} s @param {string} what */
export const thirdLine = (s, what) => `Third judge (${what}): ${s.asked} picture(s) looked at, ${s.right} right, ${s.weak} weak, ${s.wrong} wrong, ${s.changed} changed for a right one, ${s.unread} unread${s.ended ? `; it stopped: ${s.ended} used up` : ""}.`;
