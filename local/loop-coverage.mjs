#!/usr/bin/env node
// How much of a script's running time holds an open question the voice will answer: the "evidenced question" share
// of the film's attention ruler (engine/src/retention-proxy.mjs attentionCurve), measured on the script before any
// voice is recorded. The winners' reference holds a question open in 93 % of 5-second windows; Deepwater v5 held 3 %
// (film 797, 28 Dec), because every question was answered in the next sentence.
//
//   node local/loop-coverage.mjs docs/voices/v5/26-deepwater-horizon-v5.txt [--wps 2.4] [--json]
//
// Timings are estimated from the word count (wps words a second; the self-test voice speaks about 2.3), so the share
// is a guide for the writer, not the film's own measure. Pure apart from reading the file.
import { readFileSync } from "node:fs";
import { identifyLoops, PAY_WITHIN_SECONDS } from "../engine/src/open-loops.mjs";

/**
 * Sentences of a script as timed scenes, one scene a sentence.
 * @param {string} text @param {number} wps
 */
export function scriptScenes(text, wps = 2.4) {
  const parts = String(text).replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+|(?<=[.!?]["\u201d\u2019])\s+(?=[A-Z])/).filter(Boolean);
  let t = 0;
  return parts.map((p, i) => {
    const toks = p.split(/\s+/);
    const words = toks.map((w, k) => ({ text: w, start: t + k / wps, end: t + (k + 1) / wps }));
    const scene = { sc: `S${String(i + 1).padStart(4, "0")}`, start: t, end: t + toks.length / wps, narration: p, words };
    t = scene.end + 0.25;
    return scene;
  });
}

/**
 * The share of 5-second windows inside an open, answered question, and the loops behind it.
 * @param {string} text @param {{ wps?: number, window?: number }} [o]
 */
export function loopCoverage(text, o = {}) {
  const scenes = scriptScenes(text, o.wps ?? 2.4);
  const duration = scenes.length ? scenes[scenes.length - 1].end : 0;
  const loops = identifyLoops(scenes);
  const paid = loops.filter((l) => l.paid && typeof l.paidAt === "number" && l.paidAt > l.openedAt);
  const step = o.window ?? 5;
  let open = 0, n = 0;
  for (let s = 0; s + step <= duration + 1e-9; s += step) { n += 1; if (paid.some((l) => l.openedAt <= s && Number(l.paidAt) >= s + step)) open += 1; }
  return { duration: Math.round(duration), windows: n, open, share: n ? open / n : 0, loops: loops.map((l) => ({ id: l.id, at: Math.round(l.openedAt), paidAt: l.paidAt === null ? null : Math.round(l.paidAt), held: l.paidAt === null ? null : Math.round(l.paidAt - l.openedAt), question: l.question })) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) { console.error("usage: node local/loop-coverage.mjs <script.txt> [--wps 2.4] [--json]"); process.exit(2); }
  const wi = process.argv.indexOf("--wps");
  const r = loopCoverage(readFileSync(file, "utf8"), { wps: wi > 0 ? Number(process.argv[wi + 1]) : 2.4 });
  if (process.argv.includes("--json")) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  console.log(`${file}: ${Math.round(r.share * 100)} % of ${r.windows} five-second windows hold an open question that is answered (estimate, ${r.duration} s; reference 93 %, an answer counts within ${PAY_WITHIN_SECONDS} s).`);
  for (const l of r.loops) console.log(`  ${l.id} at ${l.at} s ${l.paidAt === null ? "NOT ANSWERED" : `answered at ${l.paidAt} s (held ${l.held} s)`}: ${l.question}`);
}
