/**
 * The counters of a film rendered in parts, gathered for the joined report.
 *
 * A part render writes its own report beside its picture (`parts/part-3.part.json`, uploaded with the
 * part), and the join runs on a fresh counter set because it renders no shot. The Apollo film of
 * 28 Nov 2026 (run 46144113525) therefore reported `transitions: 0, designedShots: 0` although its
 * timeline asked for three transitions and one designed moment — the numbers the release gate and the
 * critic read were the join's own zeros, not the film's. Every counter the parts produced is added
 * here, and a part's warnings travel into the film's report, so a black stretch inside one part is
 * named in the report the gate sees.
 */

import { readFileSync } from "node:fs";

/**
 * @param {Record<string, number>} stats the joined render's own counters (mutated)
 * @param {string[]} warnings the joined render's own warnings (mutated)
 * @param {string[]} parts the picture files given to `--join`
 * @param {(file: string, encoding: "utf8") => string} [read] reads a part report (injectable for a test)
 * @returns {string[]} the part reports that were read
 */
export function mergePartStats(stats, warnings, parts, read = readFileSync) {
  /** @type {string[]} */
  const reports = [];
  for (const part of parts ?? []) {
    const beside = String(part).replace(/\.mp4$/i, "") + ".part.json";
    /** @type {any} */
    let report;
    try {
      report = JSON.parse(read(beside, "utf8"));
    } catch {
      // A part without its report (an older artifact, a re-make from a saved film) adds nothing.
      continue;
    }
    for (const key of Object.keys(stats)) {
      const counted = Number(report?.stats?.[key]);
      if (Number.isFinite(counted)) stats[key] += counted;
    }
    for (const line of Array.isArray(report?.warnings) ? report.warnings : []) {
      const text = String(line);
      if (!warnings.includes(text)) warnings.push(text);
    }
    reports.push(beside);
  }
  return reports;
}
