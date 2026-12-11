#!/usr/bin/env node
/**
 * The GitHub run's own verdict after the release gate (R1).
 *
 * The finish job always delivers a blocked film to the studio as a marked draft, so the creator keeps the
 * film. That upload is not a pass: this module says what the run itself must conclude, and the workflow's
 * last step turns a delivered draft into a failed Actions run with the identifier QUALITY_GATE_BLOCKED.
 *
 *   node render/quality-verdict.mjs --gate no --delivered success [--why "critic.relevance"]
 *
 * The gate step's own output is the single source of truth (never a second gate). A real render/upload
 * failure is left to the workflow's generic failure handler: it is never relabelled as a quality block.
 * Exit code 1 only for a deliberate quality block; 0 lets the step pass (the run keeps its real cause).
 */
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { msg } from "../engine/src/messages.mjs";

/** The one searchable identifier of a failed quality verdict. */
export const QUALITY_GATE_BLOCKED = "QUALITY_GATE_BLOCKED";

/**
 * What the run must conclude.
 * @param {{ gatePassed: boolean, delivered: boolean }} o
 * @returns {"pass" | "quality-gate-blocked" | "technical-failure"}
 */
export function runVerdict({ gatePassed, delivered }) {
  if (gatePassed) return "pass";
  // The gate said no and the draft reached the studio: the film is safe, the run must still be red.
  // Otherwise the upload itself failed; that failure is the run's own cause and stays the generic one.
  return delivered ? "quality-gate-blocked" : "technical-failure";
}

/**
 * The GitHub step summary of a deliberate quality block, in English and Bangla. Empty for any other verdict.
 * @param {{ verdict: string, why?: string }} o
 */
export function summaryOf({ verdict, why = "" }) {
  if (verdict !== "quality-gate-blocked") return "";
  const m = msg("release.qualityGateBlocked", { why });
  return `## ${QUALITY_GATE_BLOCKED}\n\n${m.en}\n\n${m.bn}\n`;
}

/**
 * @param {string[]} argv
 * @param {{ summaryPath?: string, print?: (line: string) => void }} [deps]
 * @returns {number} the exit code
 */
export function main(argv, deps = {}) {
  const print = deps.print ?? ((/** @type {string} */ l) => console.log(l));
  const { values } = parseArgs({ args: argv, options: { gate: { type: "string" }, delivered: { type: "string" }, why: { type: "string" } } });
  const verdict = runVerdict({ gatePassed: values.gate === "yes", delivered: values.delivered === "success" });
  const text = summaryOf({ verdict, why: values.why ?? "" });
  if (text) {
    const out = deps.summaryPath ?? process.env.GITHUB_STEP_SUMMARY;
    if (out) appendFileSync(out, text);
    print(`::error title=${QUALITY_GATE_BLOCKED}::${msg("release.qualityGateBlocked", { why: values.why ?? "" }).en}`);
    print(text);
    return 1;
  }
  // A pass, or a technical failure that keeps its own cause: this step must not fail the run for it.
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
