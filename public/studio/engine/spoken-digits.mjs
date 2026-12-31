/** Numbers written out for the voice, read back as digits. Pure (browser + Node). */
import { spokenValue } from "./research-crew.mjs";

const SAID = "(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)";
const RUN = new RegExp(`\\b${SAID}(?:[\\s-]+(?:and[\\s-]+)?${SAID})*\\b`, "gi");

/**
 * A narration written out for the voice ("two thousand two hundred and nine people") with its numbers in digits
 * ("2,209 people"), so a toll, a distance or a year can be read off it. "one" alone stays a word. Pure.
 * @param {string} text
 */
export function inDigits(text) {
  // "seventy\u2011three" (a non-breaking hyphen from a word processor) is one number, not 70 and 3 (Challenger film, 30 Dec 2026).
  return String(text ?? "").replace(/(?<=[a-z])[\u2010\u2011\u2012](?=[a-z])/gi, "-").replace(RUN, (run, at, all) => {
    // "80 billion" is already a number: its "billion" read alone made 80 into 1,000,000,000 (Teton film, 23 Dec 2026).
    // So is a spoken decimal ("five point five million"), on both sides of its point.
    if (/\d[\s-]$/.test(all.slice(0, at)) && /^(?:hundred|thousand|million|billion)/i.test(run)) return run;
    if (/\bpoint[\s-]$/i.test(all.slice(0, at)) || /^[\s-]point[\s-]/i.test(all.slice(at + run.length))) return run;
    const v = spokenValue(run.toLowerCase().split(/[\s-]+/).filter((w) => w !== "and"));
    return !v || v.value < 2 ? run : v.year ? String(v.value) : v.value.toLocaleString("en-US");
  });
}
