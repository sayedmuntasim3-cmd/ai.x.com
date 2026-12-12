#!/usr/bin/env node
/**
 * The GitHub Actions verdict after the real master release gate.
 *
 * A film that fails the gate is still delivered to Studio as a marked private draft,
 * so the creator does not lose the work. That draft is not a successful release:
 * when the draft upload succeeds, the Actions run must end red and identify the
 * failure as QUALITY_GATE_BLOCKED. A real render/upload failure keeps its own cause.
 */
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { msg } from "../engine/src/messages.mjs";

/** One searchable Actions identifier for a delivered draft that failed the gate. */
export const QUALITY_GATE_BLOCKED = "QUALITY_GATE_BLOCKED";

/**
 * @param {{ gatePassed: boolean, delivered: boolean }} o
 * @returns {"pass" | "quality-gate-blocked" | "technical-failure"}
 */
export function runVerdict({ gatePassed, delivered }) {
  if (!delivered) return "technical-failure";
  return gatePassed ? "pass" : "quality-gate-blocked";
}

/** @param {{ verdict: string, why?: string }} o */
export function summaryOf({ verdict, why = "" }) {
  if (verdict !== "quality-gate-blocked") return "";
  const m = msg("release.qualityGateBlocked", { why: String(why).slice(0, 300) });
  return `## ${QUALITY_GATE_BLOCKED}\n\n${m.en}\n\n${m.bn}\n`;
}

/**
 * CLI entry point. A technical failure is not relabelled: its earlier workflow
 * step already failed the job, so this step returns zero and adds no false label.
 * @param {string[]} argv
 * @param {{ summaryPath?: string, print?: (line: string) => void }} [deps]
 */
export function main(argv, deps = {}) {
  const print = deps.print ?? ((/** @type {string} */ line) => console.log(line));
  const { values } = parseArgs({
    args: argv,
    options: {
      gate: { type: "string" },
      delivered: { type: "string" },
      why: { type: "string" },
    },
  });
  const gatePassed = values.gate === "yes";
  const delivered = values.delivered === "success";
  const verdict = runVerdict({ gatePassed, delivered });
  const summary = summaryOf({ verdict, why: values.why ?? "" });
  if (!summary) return 0;

  const destination = deps.summaryPath ?? process.env.GITHUB_STEP_SUMMARY;
  if (destination) appendFileSync(destination, summary);
  const m = msg("release.qualityGateBlocked", { why: String(values.why ?? "").slice(0, 300) });
  print(`::error title=${QUALITY_GATE_BLOCKED}::${m.en}`);
  print(summary);
  return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
