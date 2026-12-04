/**
 * Independent release board: aggregates all quality checks and makes a
 * final release decision, independent of the pipeline's own gates. A film
 * is released only when every check passes.
 *
 * Pure: takes the film's check results, aggregates them, and returns a
 * release decision with a full checklist.
 */

/** A check result. @typedef {{ name: string, status: "pass" | "fail" | "warn" | "skip", detail?: string }} Check */

/**
 * Aggregate check results into a release decision.
 * @param {Check[]} checks
 * @returns {{ release: boolean, passed: number, failed: number, warned: number, skipped: number, total: number, checklist: Check[], blockers: string[] }}
 */
export function releaseDecision(checks) {
  const list = Array.isArray(checks) ? checks : [];
  const passed = list.filter((c) => c.status === "pass").length;
  const failed = list.filter((c) => c.status === "fail").length;
  const warned = list.filter((c) => c.status === "warn").length;
  const skipped = list.filter((c) => c.status === "skip").length;
  const blockers = list.filter((c) => c.status === "fail").map((c) => c.name);
  return {
    release: failed === 0,
    passed,
    failed,
    warned,
    skipped,
    total: list.length,
    checklist: list,
    blockers,
  };
}

/**
 * Build a checklist from individual check functions.
 * Each check function returns { name, status, detail }.
 * @param {(() => Check)[]} checkFns
 * @returns {Check[]}
 */
export function runChecks(checkFns) {
  const fns = Array.isArray(checkFns) ? checkFns : [];
  /** @type {any[]} */
  const results = [];
  for (const fn of fns) {
    try {
      const r = fn();
      if (r && r.name) results.push(r);
    } catch (e) {
      results.push({ name: "unknown", status: "fail", detail: String(/** @type {any} */ (e)?.message ?? e) });
    }
  }
  return /** @type {Check[]} */ (results);
}

/**
 * A standard release checklist for a documentary film.
 * @param {{
 *   hasNarration?: boolean,
 *   hasShots?: boolean,
 *   hasTimeline?: boolean,
 *   hasCaptions?: boolean,
 *   hasPackaging?: boolean,
 *   hasRights?: boolean,
 *   hasResearch?: boolean,
 *   hasClaims?: boolean,
 *   openLoopsPaid?: boolean,
 *   hookPasses?: boolean,
 *   noDeadSpots?: boolean,
 * }} o
 * @returns {Check[]}
 */
export function standardChecklist(o = {}) {
  /** @type {any[]} */
  const checks = [];
  /** @param {string} name @param {"pass" | "fail" | "warn" | "skip"} status @param {string} detail */
  const add = (name, status, detail) => { const c = { name, status, detail }; checks.push(c); };
  add("Narration exists", o.hasNarration ? "pass" : "fail", o.hasNarration ? "OK" : "Missing narration");
  add("Shot plan exists", o.hasShots ? "pass" : "fail", o.hasShots ? "OK" : "No shots planned");
  add("Timeline built", o.hasTimeline ? "pass" : "fail", o.hasTimeline ? "OK" : "No timeline");
  add("Captions generated", o.hasCaptions ? "pass" : "warn", o.hasCaptions ? "OK" : "No captions");
  add("Packaging complete", o.hasPackaging ? "pass" : "warn", o.hasPackaging ? "OK" : "No packaging");
  add("Rights cleared", o.hasRights ? "pass" : "fail", o.hasRights ? "OK" : "Rights not cleared");
  add("Research complete", o.hasResearch ? "pass" : "warn", o.hasResearch ? "OK" : "Research incomplete");
  add("Claims verified", o.hasClaims ? "pass" : "warn", o.hasClaims ? "OK" : "Claims unverified");
  add("Open loops paid", o.openLoopsPaid ? "pass" : "fail", o.openLoopsPaid ? "OK" : "Unpaid open loops");
  add("Hook passes", o.hookPasses ? "pass" : "warn", o.hookPasses ? "OK" : "Weak opening hook");
  add("No dead spots", o.noDeadSpots ? "pass" : "warn", o.noDeadSpots ? "OK" : "Dead spots found");
  return /** @type {Check[]} */ (checks);
}
