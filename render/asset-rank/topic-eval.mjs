#!/usr/bin/env node
/** Precision/recall of picture acceptance on the hand-labelled Hyatt set, BEFORE (the old text gates) and AFTER (+ topicGate).
 *   node render/asset-rank/topic-eval.mjs */
import { readFileSync } from "node:fs";
import { notFootage, strangerAsSubject, aboutNames } from "./rerank.mjs";
import { otherEventOf } from "../../engine/src/topic-banks.mjs";
import { topicGate } from "../../engine/src/topic-gate.mjs";

const set = JSON.parse(readFileSync(new URL("./fixtures/hyatt-labelled.json", import.meta.url), "utf8"));
const old = (r) => !(notFootage(r.title, [r.sentence]) || strangerAsSubject(r.sentence, r.title) || otherEventOf(r.title, set.topic));
const now = (r) => old(r) && !topicGate(r, { topic: set.topic, sentence: r.sentence, queries: [r.sentence] });
function score(accept) {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (const r of set.rows) { const a = accept(r), on = r.label === "on"; if (a && on) tp++; else if (a) fp++; else if (on) fn++; else tn++; }
  return { accepted: tp + fp, tp, fp, fn, tn, precision: tp + fp ? +(tp / (tp + fp)).toFixed(2) : 0, recall: +(tp / (tp + fn)).toFixed(2) };
}
export const result = { before: score(old), after: score(now) };
if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(result, null, 1));
