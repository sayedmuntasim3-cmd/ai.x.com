/**
 * Agent exam: each picture-chain agent scored against ground truth labelled from real runs (Hyatt Regency 1981,
 * runs 48623848529, 48648667489, 48670780051). Pure and offline: the labels live in engine/data/agent-exam/*.json.
 * Every exam returns { agent, n, accuracy, errors: { kind: count }, wrong: [...] } so a change can be kept or
 * dropped on a number, and the top error kinds say what to fix.
 */
import { queryProblems } from "./query-guard.mjs";

/** @param {{ rows: { query: string, label: string, error?: string }[], subject: string }} set */
export function examQueries(set) {
  let ok = 0;
  /** @type {Record<string, number>} */
  const errors = {};
  const wrong = [];
  for (const r of set.rows) {
    const got = queryProblems(r.query, set.subject);
    const verdict = got.length ? "bad" : "good";
    if (verdict === r.label) ok++;
    else { const k = r.label === "bad" ? `missed-${r.error}` : `wrongly-refused-${got[0]}`; errors[k] = (errors[k] ?? 0) + 1; wrong.push({ query: r.query, label: r.label, error: r.error ?? "", got }); }
  }
  return { agent: "query-writer-guard", n: set.rows.length, accuracy: Math.round((1000 * ok) / set.rows.length) / 10, errors, wrong };
}
