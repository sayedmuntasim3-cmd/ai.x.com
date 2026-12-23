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
  return String(text ?? "").replace(RUN, (run) => {
    const v = spokenValue(run.toLowerCase().split(/[\s-]+/).filter((w) => w !== "and"));
    return !v || v.value < 2 ? run : v.year ? String(v.value) : v.value.toLocaleString("en-US");
  });
}
