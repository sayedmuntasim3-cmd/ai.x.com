/**
 * Does the Worker's GITHUB_TOKEN still work? A secret that exists can be expired (23 Dec 2026: uploads were
 * saved, every film start answered "Bad credentials 401", and /api/health said github: true).
 * One cheap read of the film workflow, remembered in the isolate so a busy health page asks GitHub
 * a few times an hour at most. The token is only ever sent to api.github.com, never returned or logged.
 */

/** How long an answer is kept: a good token for 10 minutes; a bad one for 1, so a new token shows at once. */
export const TOKEN_TTL_MS = Object.freeze({ ok: 10 * 60_000, bad: 60_000, "no-permission": 60_000, unknown: 60_000 });

/** @type {Map<string, { state: "ok" | "bad" | "no-permission" | "unknown", at: number }>} */
const cache = new Map();

/** For tests. */
export const forgetTokenChecks = () => cache.clear();

/**
 * "ok" GitHub accepts it; "bad" expired or wrong (401); "no-permission" it cannot see the film workflow (403/404);
 * "unknown" GitHub did not answer (never a reason to block a start); "missing" no token or repository set.
 * A read cannot prove the Actions write permission a start needs; a start refused with 403 still says so.
 * @param {any} env @param {{ fetch?: typeof fetch, now?: () => number, fresh?: boolean }} [deps]
 * @returns {Promise<"ok" | "bad" | "no-permission" | "unknown" | "missing">}
 */
export async function githubTokenState(env, deps = {}) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) return "missing";
  const now = (deps.now ?? Date.now)();
  const key = `${env.GITHUB_REPO}\n${env.GITHUB_TOKEN}`;
  const had = cache.get(key);
  if (!deps.fresh && had && now - had.at < TOKEN_TTL_MS[had.state]) return had.state;
  /** @type {"ok" | "bad" | "no-permission" | "unknown"} */
  let state = "unknown";
  try {
    const res = await (deps.fetch ?? fetch)(`https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/voice-film.yml`, {
      headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "zupona-studio" },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 200) state = "ok";
    else if (res.status === 401) state = "bad";
    // A 403 with no calls left is GitHub's rate limit, not the token's permission.
    else if (res.status === 404 || (res.status === 403 && res.headers.get("x-ratelimit-remaining") !== "0")) state = "no-permission";
  } catch { /* GitHub unreachable: unknown */ }
  cache.set(key, { state, at: now });
  return state;
}
