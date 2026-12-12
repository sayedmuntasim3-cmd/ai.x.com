/**
 * W17: one deadline for the whole picture-search phase. Johnstown (run 48729597624) spent 55 minutes on 1,903 remote
 * searches (575 of them NASA, for an 1889 flood) while the topic bank held 385 checked pictures; the step's 60-minute
 * limit then left the eyes no time and the run failed twice. Per-search limits (search-budget.mjs) bound one call, not
 * the sum. After the deadline a search asks only the topic bank (already on our own storage, fast), never a remote
 * archive or stock site; the plan's own picks stay for whatever the bank cannot answer.
 *
 * Pure: the clock is passed in.
 */

/** Minutes the remote searches of one film may run (ZUPONA_SEARCH_PHASE_MINUTES overrides; 0 or less = no deadline). */
export const SEARCH_PHASE_MINUTES = 25;

/**
 * @param {Record<string, string | undefined>} [env]
 * @returns {number} milliseconds, or Infinity for none
 */
export function searchPhaseMs(env = {}) {
  const raw = env.ZUPONA_SEARCH_PHASE_MINUTES;
  const minutes = raw === undefined || raw === "" ? SEARCH_PHASE_MINUTES : Number(raw);
  if (!Number.isFinite(minutes)) return SEARCH_PHASE_MINUTES * 60_000;
  if (minutes <= 0) return Infinity;
  return minutes * 60_000;
}

/**
 * Which providers a search may ask now.
 * @template {{ id: string }} P
 * @param {P[]} providers
 * @param {{ now: number, deadline: number }} t
 * @returns {{ providers: P[], late: boolean }}
 */
export function providersForNow(providers, t) {
  if (t.now < t.deadline) return { providers, late: false };
  return { providers: providers.filter((p) => p.id === "topic-bank"), late: true };
}
