/**
 * W14 part 2: the eyes for the frame judge. Some of the sampled frames (at most `max`, spread evenly over the film) are shown
 * to the free vision pool with the words said over them (render/shot-check.mjs asks the same question, so the answers mean the
 * same); each answer becomes `match` 1 / 0.5 / 0 and a caption of what the frame shows. Answers are CACHED on disk by film
 * size, second and words, so a second round or a re-run never asks again. Never stops anything: a frame that cannot be read
 * simply carries no `match`, and the judge leaves the eyes out when fewer than 5 frames were read.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spokenOver } from "../engine/src/blank-shots.mjs";
import { buildQuestion, parseVerdict } from "./shot-check.mjs";

const SCORE = { yes: 1, partly: 0.5, no: 0 };

/**
 * @param {{ frames: { t: number }[], timeline: any, topic?: string, max?: number, key: string, cacheFile?: string,
 *   frame: (at: number) => Promise<string | null>, look: (question: string, image: string) => Promise<string>, log?: (l: string) => void }} o
 * @returns {Promise<{ frames: any[], asked: number, cached: number, unread: number }>}
 */
export async function eyeFrames(o) {
  const log = o.log ?? (() => {});
  /** @type {Record<string, { fits: string, saw: string }>} */
  let cache = {};
  if (o.cacheFile && existsSync(o.cacheFile)) { try { cache = JSON.parse(readFileSync(o.cacheFile, "utf8")); } catch { cache = {}; } }
  const step = Math.max(1, Math.ceil(o.frames.length / (o.max ?? 40)));
  const chosen = new Set(o.frames.filter((_, i) => i % step === 0).map((f) => f.t));
  let asked = 0, cached = 0, unread = 0, streak = 0;
  const out = [];
  for (const f of o.frames) {
    if (!chosen.has(f.t)) { out.push(f); continue; }
    const said = spokenOver(o.timeline?.captions ?? [], f.t, f.t + 0.01);
    if (said.split(/\s+/).filter(Boolean).length < 3) { out.push(f); continue; }
    const id = createHash("sha1").update(`${o.key}|${f.t}|${said}`).digest("hex").slice(0, 16);
    let v = cache[id];
    if (v) cached += 1;
    else if (streak >= 5) { unread += 1; out.push(f); continue; } // five unreadable in a row: every free eye is out for now, stop asking
    else {
      const img = await o.frame(f.t).catch(() => null);
      const reply = img ? await o.look(buildQuestion(said, o.topic ?? ""), img).catch((/** @type {any} */ e) => { log(`frame-eyes: ${f.t}s not read: ${String(e?.message ?? e).slice(0, 80)}`); return ""; }) : "";
      const parsed = parseVerdict(reply);
      if (!parsed) { unread += 1; streak += 1; out.push(f); continue; }
      streak = 0;
      v = cache[id] = parsed;
      asked += 1;
    }
    out.push({ ...f, match: SCORE[/** @type {"yes" | "partly" | "no"} */ (v.fits)] ?? 0, saw: v.saw });
  }
  if (o.cacheFile) { try { writeFileSync(o.cacheFile, JSON.stringify(cache)); } catch { /* a cache that cannot be written only costs a second ask */ } }
  return { frames: out, asked, cached, unread };
}
