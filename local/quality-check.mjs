#!/usr/bin/env node
/**
 * Quality check for model stages (BIG-5 Part 2).
 *
 * Input: a JSONL file with one object per line: { "line": "<voice line>", "output": "<model answer or JSON>" }.
 * (Optional "before": true to mark a baseline run.)
 *
 * Criteria (code-checkable):
 *   - valid JSON (output parses as JSON),
 *   - names and numbers present in the line (every name/number in the output appears in the line),
 *   - queries specific (output has a non-empty "query"/"queries" field with >= 2 words),
 *   - no invented facts (self-check: names/numbers in output all present in line).
 *
 * Usage: node local/quality-check.mjs --input results.jsonl
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { selfCheck, extractNames, extractNumbers } from "../engine/src/self-check.mjs";

const { values } = parseArgs({ options: { input: { type: "string" } } });
const input = values.input;
if (!input) { console.error("usage: node local/quality-check.mjs --input results.jsonl"); process.exit(1); }

const lines = readFileSync(input, "utf8").split(/\n/).filter(Boolean);
let n = 0, validJson = 0, namesOk = 0, numsOk = 0, queriesSpecific = 0, noInvented = 0;
for (const raw of lines) {
  const rec = JSON.parse(raw);
  n++;
  const line = String(rec.line ?? "");
  const out = rec.output;
  let parsed = null;
  try { parsed = typeof out === "string" ? JSON.parse(out) : out; } catch { parsed = null; }
  if (parsed !== null) validJson++;
  // names/numbers present
  const outText = typeof out === "string" ? out : JSON.stringify(out ?? "");
  const sc = selfCheck(outText, line);
  if (sc.names.length === 0) namesOk++;
  if (sc.numbers.length === 0) numsOk++;
  // queries specific
  const q = parsed?.query ?? parsed?.queries ?? parsed?.searchQuery;
  const qStr = Array.isArray(q) ? q.join(" ") : String(q ?? "");
  if (qStr.trim().split(/\s+/).length >= 2) queriesSpecific++;
  if (sc.invented.length === 0) noInvented++;
}

const pct = (x) => (n ? Math.round((x / n) * 1000) / 10 : 0);
console.log(JSON.stringify({
  lines: n,
  validJson: { count: validJson, pct: pct(validJson) },
  namesPresent: { count: namesOk, pct: pct(namesOk) },
  numbersPresent: { count: numsOk, pct: pct(numsOk) },
  queriesSpecific: { count: queriesSpecific, pct: pct(queriesSpecific) },
  noInventedFacts: { count: noInvented, pct: pct(noInvented) },
}, null, 2));
