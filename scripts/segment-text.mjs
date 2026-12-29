#!/usr/bin/env node
// Fast test (29 Dec): cut a whole script down to a few minutes, whole paragraphs only, so a self-test
// "script-<name>@<from>-<to>" runs the same film path on 3-5 minutes instead of 25-60 and is scored in the same 13
// dimensions. Minutes are counted from words at the studio narrator's pace (story style, about 156 words a minute,
// measured on the six long voices of 28 Dec); the film's own clock may differ by a few seconds a minute.
import { readFileSync, writeFileSync } from "node:fs";

export const WORDS_PER_MINUTE = 156;

/** "26-deepwater-horizon-v5@0-4" -> { name, from: 0, to: 4 }; no "@" -> the whole script (from/to null). */
export function parseSegment(value) {
  const m = /^([0-9a-z-]+?)(?:@(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?))?$/.exec(String(value ?? ""));
  if (!m) return null;
  if (m[2] === undefined) return { name: m[1], from: null, to: null };
  const from = Number(m[2]), to = Number(m[3]);
  if (!(to > from) || to - from > 15) return null;
  return { name: m[1], from, to };
}

/** Whole paragraphs that start inside [from, to) minutes; the first paragraph at or after `from` always comes. */
export function cutSegment(text, from, to, wpm = WORDS_PER_MINUTE) {
  const paras = String(text).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const out = [];
  let words = 0, start = null, end = 0;
  for (const p of paras) {
    const at = words / wpm;
    const n = p.split(/\s+/).length;
    words += n;
    if (at < from - 1e-9) continue;
    if (out.length && at >= to) break;
    if (start === null) start = at;
    out.push(p);
    end = words / wpm;
  }
  return { text: out.join("\n\n") + "\n", paragraphs: out.length, of: paras.length, start: start ?? 0, end, minutes: end - (start ?? 0) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , inFile, outFile, from, to] = process.argv;
  const r = cutSegment(readFileSync(inFile, "utf8"), Number(from), Number(to));
  if (!r.paragraphs) { console.error("No paragraph starts in that window."); process.exit(1); }
  writeFileSync(outFile, r.text);
  console.log(`Segment: paragraphs ${r.paragraphs} of ${r.of}, minutes ${r.start.toFixed(1)}-${r.end.toFixed(1)} of the script (about ${r.minutes.toFixed(1)} min at ${WORDS_PER_MINUTE} wpm).`);
}
