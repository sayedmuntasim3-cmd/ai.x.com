/**
 * The film doctor: every uploaded voice film is finished with no Claude session and no person. The Worker's own cron
 * trigger (wrangler.jsonc `triggers.crons`, worker/index.mjs `scheduled`) wakes this every 30 minutes, free. It lists the
 * films through the same owner route the studio uses (so a film that went quiet for 20 minutes is first marked stopped by
 * the W15 watchdog there), and starts each FAILED film again through POST /api/voice/:id/retry, which already refuses a film
 * that is running (never two runs of one film). Retry n waits 5, 20, 60 min after the failure (quota and timeout
 * failures wait at least 30 min: a quota day does not refill in 5). After the 3rd retry failed too, one en + bn line stays
 * on the film (voice.doctor.gaveup). Drafts, finished films, films waiting for a person (Quran review, surah) and
 * recordings still uploading are never touched. Its only memory is `voice-doctor/state.json` in the films bucket.
 */
import { doctorGiveUp, handleVoice, isTokenStop } from "./voice-api.mjs";

/**
 * The real cause inside a failed line: the film machine's message is a log tail ("- ... ok. ! The scenes end at 386.69, the recording at
 * 376.87. . If no reason is given..."), and the "! ..." lines are what stopped it. Falls back to the whole text. @param {string} text
 */
export function causeOf(text) {
  const t = String(text ?? "").replace(/\s+/g, " ");
  const bangs = [...t.matchAll(/(?:^|\s)!\s+(.+?)(?=\s!\s|\s\.\s|\sIf no reason|\sDetails:|$)/g)].map((m) => m[1].trim()).filter(Boolean);
  return (bangs.length ? bangs.join(" ") : t).slice(0, 280);
}

export const DOCTOR_MAX_RETRIES = 3;
/** Minutes to wait after a failure before retry number 1, 2, 3. */
export const DOCTOR_WAITS_MIN = Object.freeze([5, 20, 60]);
export const TRANSIENT_MIN = 30;
const TRANSIENT = /quota|429|rate.?limit|resource_exhausted|timed? ?out|timeout|still processing|went quiet|stopped without reporting/i;
export const STATE_KEY = "voice-doctor/state.json";

/**
 * @param {any[]} films the list route's films
 * @param {Record<string, { attempts: number, lastAt?: string, gaveUp?: boolean }>} state
 * @param {number} nowMs
 * @returns {{ retry: { id: string, attempt: number }[], giveUp: { id: string, attempts: number, reason: string, stage?: string, same?: boolean }[], skipped: { id: string, why: string }[], state: Record<string, { attempts: number, lastAt?: string, gaveUp?: boolean }> }}
 */
export function planDoctor(films, state, nowMs) {
  /** @type {typeof state} */
  const next = {};
  const retry = [], giveUp = [], skipped = [];
  for (const f of films) {
    const id = String(f.id);
    if (f.selftest) { skipped.push({ id, why: "a self-test film (no recording to start again)" }); continue; }
    if (f.status !== "failed") { skipped.push({ id, why: f.status }); if (state[id] && ["running", "queued", "uploaded"].includes(f.status)) next[id] = state[id]; continue; } // done, draft, review, uploading: not ours; a run in flight keeps its count
    const last = f.progress?.at(-1);
    if (last?.stage === "doctor") { next[id] = { ...(state[id] ?? { attempts: DOCTOR_MAX_RETRIES }), gaveUp: true }; skipped.push({ id, why: "the doctor gave up (3 retries)" }); continue; }
    // A film GitHub refused for a dead token waits for the owner's tap: it is never started by itself.
    if (isTokenStop(last)) { skipped.push({ id, why: "the GitHub token stopped it; the owner starts it" }); continue; }
    // A film that was already delivered (a released film or a marked draft) and then failed is a failed RE-MAKE (the frame
    // judge's revision or a swap): the delivered film is still there. Starting the whole film again only spends the free brain
    // day and makes the same draft (a566fb73 ran 3 times and aa3a82ed 3 times on 19-20 Dec this way). The creator can still
    // start it again by hand (POST /retry).
    if (f.film) { skipped.push({ id, why: "a re-make failed; the delivered film stays and is not made again" }); continue; }
    const st = state[id] ?? { attempts: 0 };
    const reason = String(last?.message?.en ?? "");
    const failedAt = Date.parse(String(last?.at ?? ""));
    if (st.attempts >= DOCTOR_MAX_RETRIES) { giveUp.push({ id, attempts: st.attempts, reason: causeOf(reason) }); next[id] = { ...st, gaveUp: true }; continue; }
    // The same failure twice at the same stage (not a quota or a timeout) is deterministic: a third try cannot change it.
    const fails = (f.progress ?? []).filter((/** @type {any} */ p) => p.ok === false && p.stage !== "doctor");
    const prev = fails.at(-2);
    if (st.attempts >= 1 && prev && last && prev.stage === last.stage && !TRANSIENT.test(reason) && causeOf(prev.message?.en) === causeOf(reason)) {
      giveUp.push({ id, attempts: st.attempts, reason: causeOf(reason), stage: String(last.stage), same: true });
      next[id] = { ...st, gaveUp: true };
      continue;
    }
    const wait = Math.max(DOCTOR_WAITS_MIN[st.attempts] ?? 60, TRANSIENT.test(reason) ? TRANSIENT_MIN : 0) * 60_000;
    next[id] = st;
    if (Number.isFinite(failedAt) && nowMs - failedAt < wait) { skipped.push({ id, why: `waiting ${Math.ceil((wait - (nowMs - failedAt)) / 60000)} more min` }); continue; }
    retry.push({ id, attempt: st.attempts + 1 });
    next[id] = { attempts: st.attempts + 1, lastAt: new Date(nowMs).toISOString() };
  }
  return { retry, giveUp, skipped, state: next };
}

/**
 * One doctor round. @param {any} env @param {{ now?: () => number, fetch?: typeof fetch }} [deps]
 * @returns {Promise<{ retried: string[], gaveUp: string[], failedToStart: string[], skipped: number }>}
 */
export async function runFilmDoctor(env, deps = {}) {
  const now = deps.now ?? Date.now;
  const site = String(env.SITE_URL || "https://ai-x-com.sayedmuntasim3.workers.dev");
  const call = (/** @type {string} */ path, /** @type {string} */ method) => handleVoice(new Request(`${site}${path}`, { method, headers: { authorization: `Bearer ${env.STUDIO_TOKEN}` } }), env, new URL(`${site}${path}`), { now, fetch: deps.fetch });
  const listed = await call("/api/voice", "GET");
  if (!listed || !listed.ok) throw new Error(`the film doctor could not list the films (${listed?.status ?? "no answer"})`);
  const films = /** @type {any} */ (await listed.json()).films ?? [];
  const old = await env.FILMS.get(STATE_KEY).then((/** @type {any} */ o) => (o ? o.text() : "{}")).catch(() => "{}");
  /** @type {Record<string, any>} */
  let state = {};
  try { state = JSON.parse(old) ?? {}; } catch { state = {}; }
  const plan = planDoctor(films, state, now());
  const out = { retried: /** @type {string[]} */ ([]), gaveUp: /** @type {string[]} */ ([]), failedToStart: /** @type {string[]} */ ([]), skipped: plan.skipped.length };
  for (const g of plan.giveUp) if (await doctorGiveUp(env.FILMS, g.id, g.attempts, g.reason, g.same ? g.stage : undefined).catch(() => false)) out.gaveUp.push(g.id);
  for (const r of plan.retry) {
    const res = await call(`/api/voice/${r.id}/retry`, "POST").catch(() => null);
    if (res?.ok) out.retried.push(r.id);
    else { out.failedToStart.push(r.id); plan.state[r.id] = { ...(state[r.id] ?? { attempts: 0 }) }; } // a start that was refused does not use up a retry
  }
  await env.FILMS.put(STATE_KEY, JSON.stringify(plan.state));
  return out;
}
