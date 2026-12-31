/** Numbers written out for the voice, read back as digits. Pure (browser + Node). */
import { joinAndNumbers } from "./number-join.mjs";
import { spokenValue } from "./research-crew.mjs";

const SAID = "(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)";
const RUN = new RegExp(`\\b${SAID}(?:[\\s-]+(?:and[\\s-]+)?${SAID})*\\b`, "gi");

/**
 * A narration written out for the voice ("two thousand two hundred and nine people") with its numbers in digits
 * ("2,209 people"), so a toll, a distance or a year can be read off it. "one" alone stays a word. Pure.
 * @param {string} text
 */
export function inDigits(text) {
  // "2,200 and nine" is one number heard in two pieces (Johnstown film, 30 Dec 2026): 2,209, not 2,200 and 9.
  // "seventy\u2011three" (a non-breaking hyphen from a word processor) is one number, not 70 and 3 (Challenger film, 30 Dec 2026).
  return joinAndNumbers(String(text ?? "")).replace(/(?<=[a-z])[\u2010\u2011\u2012](?=[a-z])/gi, "-").replace(RUN, (run, at, all) => {
    // "80 billion" is already a number: its "billion" read alone made 80 into 1,000,000,000 (Teton film, 23 Dec 2026).
    // So is a spoken decimal ("five point five million"), on both sides of its point.
    if (/\d[\s-]$/.test(all.slice(0, at)) && /^(?:hundred|thousand|million|billion)/i.test(run)) return run;
    if (/\bpoint[\s-]$/i.test(all.slice(0, at)) || /^[\s-]point[\s-]/i.test(all.slice(at + run.length))) return run;
    return readRun(run);
  });
}

/** @param {string} words @returns {{ value: number, year: boolean } | null} */
const valueOf = (words) => spokenValue(words.toLowerCase().split(/[\s-]+/).filter((w) => w && w !== "and"));
/** @param {string} words */
const written = (words) => {
  const v = valueOf(words);
  return !v || v.value < 2 ? words : v.year ? String(v.value) : v.value.toLocaleString("en-US");
};

/**
 * One run of number words, with its "and"s read the way they are said: "one hundred and twenty-five" is 125 (the tail
 * fills the hundred's empty places), "two hundred and three hundred" is two numbers (it was read as 20,300), and so is
 * "eighteen eighty-nine and eighteen ninety" (two years).
 * @param {string} run
 */
function readRun(run) {
  const pieces = run.split(/([\s-]+and[\s-]+)/i);
  if (pieces.length === 1) return written(run);
  let out = "", cur = pieces[0];
  for (let k = 1; k < pieces.length; k += 2) {
    const a = valueOf(cur), b = valueOf(pieces[k + 1]);
    const place = a && !a.year && Number.isInteger(a.value) ? 10 ** (/0*$/.exec(String(a.value))?.[0].length ?? 0) : 0;
    if (a && b && !b.year && place >= 100 && b.value < place) cur += pieces[k] + pieces[k + 1];
    else { out += written(cur) + pieces[k]; cur = pieces[k + 1]; }
  }
  return out + written(cur);
}
