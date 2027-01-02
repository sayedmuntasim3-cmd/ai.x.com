/**
 * The finished plan, checked for a picture that stands before its time or that the sentence never names (engine/src/story-time.mjs).
 * Such a shot takes, in this order: a true picture of the film's own bank that speaks of its line and belongs to that time; a drawing;
 * a true wide view of the thing or its place from that time; the words of the line as a card. It never keeps the wrong one.
 */
import { existsSync, readFileSync } from "node:fs";
import { spokenOver, topicWords, NO_REPEAT_SECONDS } from "../engine/src/blank-shots.mjs";
import { isVideoUrl } from "../engine/src/split-shots.mjs";
import { LIMIT, lendable, put, recordOf } from "./hold-limit.mjs";
import { exemptFromTime, offItsTime, pictureStage, storyTimes } from "../engine/src/story-time.mjs";

/**
 * The full script of a fast test of a few minutes ("script-<name>@<from>-<to>"), else "". The plan and render jobs do not
 * know which test they serve, so the first job leaves the script in the run folder (run/whole-script.txt): without it the rule
 * saw 4 minutes with no blast in them and did nothing (run 53194788324).
 */
export function scriptOfRun(env = process.env, kept = "run/whole-script.txt") {
  const m = /^script-([0-9a-z-]+)@/.exec(String(env.SELFTEST_SCRIPT ?? ""));
  const path = (m && [`docs/voices/v5/${m[1]}.txt`, `docs/voices/v3/${m[1]}.txt`].find((p) => existsSync(p))) || (existsSync(kept) ? kept : "");
  return path ? readFileSync(path, "utf8") : "";
}

/** A view that may stand under any line of its time. */
const WIDE = /\b(?:aerial|sea|ocean|waves|gulf|bay|river|valley|lake|rigs?|drill ?ships?|platform|dam|reservoir|bridge|skyline|harbou?r|coast)\b/i;
/** A chart or a timeline is no view of anything; oil on the water is not the sea before the spill. */
const NOT_A_VIEW = /\b(?:timeline|chart|graph|infographic|map|diagram|oil|slick|sheen|guard|conference|briefing|microphone|speaks|meeting|research|program|milestone|press|officials?|secretary|admiral|president)\b/i;
const view = (/** @type {any} */ e) => { const t = String(e?.title ?? e?.sourceTitle ?? ""); return WIDE.test(t) && !NOT_A_VIEW.test(t); };
const MADE_UP = (/** @type {any} */ e) => e?.aiGenerated || e?.origin === "owner-library" || e?.document === true || e?.elsewhere;
const shows = (/** @type {any} */ v) => Boolean(v && v.type === "clip" && v.url);

/**
 * @param {any[]} video the shots in time order, changed in place
 * @param {{ bank?: any[], captions?: any[], bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (e: any) => boolean,
 *   draw?: (ids: string[]) => string[], keep?: string[] }} o
 * @returns {{ found: number, changed: { id: string, why: string, from: string, by: "bank" | "drawing" | "wide" | "held" | "words" }[], times: ReturnType<typeof storyTimes> }}
 */
export function picturesToTheirTime(video, o = {}) {
  const captions = o.captions ?? [], times = storyTimes(captions, scriptOfRun()), bad = o.bad ?? new Set();
  const byUrl = new Map((o.bank ?? []).map((e) => [String(e?.url ?? e?.mediaUrl ?? ""), e]));
  /** The sentences a shot hears, whole: half a sentence does not say what it is about. */
  const lineOf = (/** @type {any} */ v) => {
    const heard = captions.filter((c) => Number(c.start) < Number(v.end) - 0.3 && Number(c.end) > Number(v.start) + 0.3);
    if (!heard.length) return String(v.said ?? "");
    let a = captions.indexOf(heard[0]), b = captions.indexOf(heard.at(-1));
    while (a > 0 && !/[.?!]["')\]]?\s*$/.test(captions[a - 1].text)) a -= 1;
    while (b < captions.length - 1 && !/[.?!]["')\]]?\s*$/.test(captions[b].text)) b += 1;
    return captions.slice(a, b + 1).map((c) => c.text).join(" ");
  };
  const why = (/** @type {any} */ v, /** @type {any} */ e, /** @type {string} */ line) => offItsTime(e, line, Number(v.start), times);
  const wrongs = video.filter((v) => shows(v) && !(o.keep ?? []).includes(String(v.id)))
    .map((v) => ({ v, line: lineOf(v), why: why(v, { ...byUrl.get(String(v.url)), sourceTitle: v.sourceTitle ?? v.title }, lineOf(v)) }))
    .filter((x) => x.why && !(x.v.owner || x.v.locked));
  const off = new Set(wrongs.map((x) => x.v));
  // Every picture that stands only by one of the three exemptions (story-time.mjs), so that it can be looked at.
  const exempt = video.filter((v) => shows(v)).flatMap((v) => {
    const e = { ...byUrl.get(String(v.url)), sourceTitle: v.sourceTitle ?? v.title }, line = lineOf(v);
    if (times.eventAt === null || why(v, e, line)) return [];
    const place = Number(v.start) < times.eventAt ? 0 : Number(v.start) < Number(times.afterAt) ? 1 : 2;
    const kind = pictureStage(e, times.year) > place ? exemptFromTime(e, line, place) : "";
    return kind ? [{ id: String(v.id), kind, title: String(e.sourceTitle ?? "") }] : [];
  });
  /** @type {Map<string, number[]>} */ const at = new Map();
  const mark = (/** @type {any} */ v) => at.set(String(v.url), [...(at.get(String(v.url)) ?? []), Number(v.start)]);
  for (const v of video) if (shows(v) && !off.has(v)) mark(v);
  const free = (/** @type {string} */ url, /** @type {number} */ start, /** @type {number} */ most) => (at.get(url)?.length ?? 0) < most && !(at.get(url) ?? []).some((s) => Math.abs(s - start) < NO_REPEAT_SECONDS);
  const usable = (o.bank ?? []).map((e) => ({ e, url: String(e?.url ?? e?.mediaUrl ?? "") }))
    .filter(({ e, url }) => url && e.still !== false && lendable(url) && !isVideoUrl(url) && !bad.has(url) && !o.refuse?.(url) && (!o.accept || o.accept(e)))
    .map((x) => ({ ...x, words: new Set(topicWords(`${x.e.title ?? ""} ${x.e.caption ?? ""}`)) }));
  const pool = usable.filter((x) => !MADE_UP(x.e));
  // A word half the bank carries ("oil", "gulf") chooses nothing.
  /** @type {Map<string, number>} */ const common = new Map();
  for (const p of pool) for (const w of p.words) common.set(w, (common.get(w) ?? 0) + 1);
  const telling = (/** @type {string} */ w) => (common.get(w) ?? 0) <= Math.max(3, pool.length / 10);
  /** @type {{ id: string, why: string, from: string, by: any }[]} */ const changed = [];
  const take = (/** @type {any} */ x, /** @type {any} */ p, /** @type {"bank" | "wide"} */ by) => {
    const from = String(x.v.sourceTitle ?? x.v.url);
    put(x.v, { ...p.e, url: p.url }); delete x.v.contiguous; delete x.v.held; off.delete(x.v); mark(x.v);
    changed.push({ id: String(x.v.id), why: x.why, from, by });
  };
  const best = (/** @type {any} */ x, /** @type {(p: any) => number} */ score, /** @type {number} */ most, from = pool) => {
    let found = null, high = 0;
    for (const p of from) {
      if (!free(p.url, Number(x.v.start), most) || why(x.v, p.e, x.line)) continue;
      const s = score(p) - (at.get(p.url)?.length ?? 0) * 0.5;
      if (s > high) { found = p; high = s; }
    }
    return found;
  };
  let left = wrongs;
  // 1: a picture that speaks of the line. Two of its words, or one that is rare in the bank, and never seen yet.
  left = left.filter((x) => {
    const need = new Set(topicWords(spokenOver(captions, Number(x.v.start), Number(x.v.end))));
    const p = best(x, (c) => { let n = 0; for (const w of c.words) if (need.has(w) && telling(w)) n += 1; return n; }, 1);
    if (p) take(x, p, "bank");
    return !p;
  });
  // 2: a drawing.
  if (left.length && o.draw) {
    const drawn = new Set(o.draw(left.map((x) => String(x.v.id))));
    for (const x of left) if (drawn.has(String(x.v.id))) changed.push({ id: String(x.v.id), why: x.why, from: String(x.v.sourceTitle ?? ""), by: "drawing" });
    left = left.filter((x) => !drawn.has(String(x.v.id)));
  }
  // The film's own good pictures of the sea, the rig or the place, from its stock too.
  const own = video.filter((v) => shows(v) && !off.has(v) && lendable(String(v.url)) && view(v))
    .map((v) => ({ e: recordOf(v), url: String(v.url), words: new Set() }));
  // 4: a true wide view of that time, at most three times in the film. 5: the good picture before it stays. 6: the words.
  for (const x of left) {
    const v = video.find((s) => String(s.id) === String(x.v.id)) ?? x.v;
    // A view stands under any line, so it must itself be of the line's time: no exception for a line on the inquiry.
    const place = times.eventAt === null || Number(v.start) >= Number(times.afterAt) ? 2 : Number(v.start) < times.eventAt ? 0 : 1;
    const ofItsTime = (/** @type {any} */ c) => view(c.e) && pictureStage(c.e, times.year) <= place;
    const p = best({ ...x, v }, (c) => (ofItsTime(c) ? 2 : 0), 3, [...pool, ...own])
      ?? best({ ...x, v }, (c) => (ofItsTime(c) ? 20 : 0), 6, [...pool, ...own]);
    if (p) { take({ ...x, v }, p, "wide"); continue; }
    const i = video.indexOf(v), prev = video[i - 1];
    if (shows(prev) && !off.has(prev) && byUrl.has(String(prev.url)) && lendable(String(prev.url)) && !prev.smallDocument && Number(v.end) - Number(prev.start) <= LIMIT && !why(v, { ...byUrl.get(String(prev.url)), sourceTitle: prev.sourceTitle }, x.line)) {
      const from = String(v.sourceTitle ?? v.url);
      put(v, recordOf(prev)); Object.assign(v, { held: true, contiguous: true });
      changed.push({ id: String(v.id), why: x.why, from, by: "held" }); off.delete(v); continue;
    }
    const words = spokenOver(captions, Number(v.start), Number(v.end));
    const from = String(v.sourceTitle ?? v.url);
    for (const f of ["still", "spares", "split", "highlight", "moment", "punchIns", "move", "held", "contiguous", "smallDocument", "sourceTitle", "sourcePageUrl", "licence", "creator", "crop", "focus", "frame", "speed", "sourceIn", "chip", "title"]) delete v[f];
    Object.assign(v, { type: "card", url: null, motion: "none", shotType: "kinetic-type", style: "plain", text: words || x.line });
    changed.push({ id: String(v.id), why: x.why, from, by: "words" });
  }
  return { found: wrongs.length, changed, times, exempt };
}
