/**
 * W15 watchdog: a voice film with no sign of life for 20 minutes is marked stopped (clear en + bn line) and,
 * once, started again by itself. A sign of life is a progress entry or the runner's 5-minute beat
 * (POST /api/voice/:id/progress {stage:"beat"}). A film from a runner that never beat (an older run) is only
 * judged when GitHub says its run is over, so a slow-but-alive old run is never cut.
 * Pure helpers here; the Worker wires them into GET /api/voice/:id (worker/voice-api.mjs).
 */
import { msg } from "../engine/src/messages.mjs";

export const STALL_MS = 20 * 60_000;
/** A GitHub job lives 6 h at most: silence past this means the run is gone, whatever GitHub or the beat says. */
export const DEAD_MS = 7 * 3_600_000;

/** The newest sign of life, in ms (0 when there is none). @param {any} rec */
export function lastSign(rec) {
  const at = (/** @type {any} */ v) => { const t = Date.parse(String(v ?? "")); return Number.isFinite(t) ? t : 0; };
  return Math.max(at(rec?.beatAt), at(rec?.progress?.at(-1)?.at));
}

/** Minutes of silence so far. @param {any} rec @param {number} nowMs */
export const silentMinutes = (rec, nowMs) => Math.max(0, Math.round((nowMs - lastSign(rec)) / 60_000));

/** Is this running film silent past the limit? `ended` = GitHub says the run is over. @param {any} rec @param {number} nowMs @param {boolean} ended */
export function isStalled(rec, nowMs, ended) {
  const last = lastSign(rec);
  if (!last || nowMs - last <= STALL_MS) return false;
  if (nowMs - last > DEAD_MS) return true;
  return Boolean(rec?.beatAt) || ended;
}

/** The failed entry the creator sees, in both languages. @param {any} rec @param {number} nowMs @param {boolean} willRetry */
export function stalledEntry(rec, nowMs, willRetry) {
  const stage = String(rec?.progress?.at(-1)?.stage ?? "started");
  const m = msg(willRetry ? "voice.watchdog.retrying" : "voice.watchdog.stalled", { stage, minutes: silentMinutes(rec, nowMs) });
  return { at: new Date(nowMs).toISOString(), stage, ok: false, message: { en: m.en, bn: m.bn } };
}

/** Stop a stuck run so the new one is not queued behind it (the workflow's group never cancels). @param {any} rec @param {any} env @param {typeof fetch} [f] */
export async function cancelRun(rec, env, f = fetch) {
  const m = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/actions\/runs\/(\d+)$/.exec(rec?.run?.runUrl ?? "");
  if (!m || m[1] !== env.GITHUB_REPO || !env.GITHUB_TOKEN) return false;
  const res = await f(`https://api.github.com/repos/${m[1]}/actions/runs/${m[2]}/cancel`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "zupona-studio" },
  }).catch(() => null);
  return Boolean(res && (res.status === 202 || res.status === 409));
}
