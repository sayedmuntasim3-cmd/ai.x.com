import { inDigits } from "../engine/src/spoken-digits.mjs";

// Only complete, affirmative clauses. An amount is not a date, a change
// in percent is not a population share, and a range is not a trend.
const amount = "(\\d{1,3}(?:,\\d{3})+|\\d{1,9})(\\.\\d{1,3})?";
const unit = "(%|percent|psi|bar|kPa|MPa|mph|km/h|meters|feet|miles|seconds|minutes|hours|days|dollars|tons|tonnes|kg|MW|kW|million|billion)";
const change = new RegExp("^([a-z][a-z -]{1,32}?) (rose|grew|climbed|increased|fell|dropped|declined|decreased) from " +
  amount + " ?"+unit+"? to "+amount+" ?"+unit+"$", "i");
const unsafe = /\b(?:no|not|never|neither|nor|unlikely|false|denied|disputed|suspected|potential|claim|claimed|claims|believed|believe|prevented|avoided|doubted|suggested|perhaps|probably|possibly|uncertain|none|without|if|unless|may|might|could|would|should|can|apparently|allegedly|alleged|possible|hypothetical|reported|estimated|about|roughly|nearly|almost|around|over|under|approximately|only|at least|at most|more than|less than|up to|between|or)\b/i;

/** @param {string} line */
export function narratedGraphic(line) {
  const s = line.trim().replace(/\s+/g, " ").replace(/\.$/, "");
  if (!s || s.length > 150 || unsafe.test(s)) return null;
  const cause = /^([a-z -]+?) (?:caused|led to|triggered|resulted in) ([a-z -]+)$/i.exec(s);
  if (cause) {
    const [from, ...to] = [cause[1], ...cause[2].split(/ which (?:caused|led to|triggered|resulted in) /i)];
    if (to.length <= 2 && [from, ...to].every(x => /^[a-z]+(?:[ -][a-z]+){0,3}$/i.test(x) &&
      x.length <= 24 && !/\b(?:and|but|it|they|this|that|which|caused|led|triggered|resulted|what|why|how|whether)\b/i.test(x)))
      return { template: "links", data: { from, to, row: true } };
  }
  if (!/\b(?:of|from)\b/i.test(s)) return null;
  const digits = inDigits(s);
  const share = /^(\d{1,3}) ?(?:%|percent) of ((?:the )?[a-z-]+(?: [a-z-]+){0,3})$/i.exec(digits);
  if (share && +share[1] > 0 && +share[1] <= 100 && share[2].length <= 20 &&
      !/\b(?:and|but|to|from|was|were|is|are|had|has|have|by|in|with|for|the$)\b/i.test(share[2]))
    return { template: "share", data: { value: +share[1], text: "of " + share[2] } };
  const m = change.exec(digits);
  if (!m) return null;
  const [, title, verb, a, ad = "", u, b, bd = "", end] = m;
  const units = (x = "") => x.toLowerCase() === "percent" ? "%" : x;
  if (title.length > 24 || (u && units(u) !== units(end))) return null;
  const items = [a + ad, b + bd].map((text, i) => ({
    label: i ? "After" : "Before", value: Number(text.replaceAll(",", "")), text
  }));
  const delta = items[1].value - items[0].value;
  if (!delta || items.some(x => x.value > 999999999 || x.text.length > 12) ||
      (delta > 0) !== /^(rose|grew|climbed|increased)$/i.test(verb)) return null;
  return { template: "datachart", data: { title: title + " (" + units(end) + ")", unit: units(end), items, kind: "bars" } };
}

// Late substitutions are deliberately stricter than a planned illustration.
// The supplied clips depict a crack, a separation or a specific slab failure.
const cue = new Map([
  ["gusset-plate", /^(?:(?:the |a )?(?:steel )?gusset plate (?:cracked|fractured)|a crack (?:spread|ran) across the gusset plate)$/i],
  ["box-beam-weld", /^(?:the )?(?:weld (?:in|on) the box beam|box[- ]beam weld) (?:cracked|fractured)$/i],
  ["rod-nut-pull", /^(?:the )?nut (?:pulled|tore) through the box beam$/i],
  ["punching-shear", /^(?:the )?column punched through the (?:concrete )?slab$/i]
]);

/** @param {string} preset @param {string} text */
export function matchesFailure(preset, text) {
  return cue.get(preset)?.test(text.trim().replace(/\s+/g, " ").replace(/\.$/, "")) ?? false;
}

/** @param {string} text */
export function uncertainFailure(text) {
  return /\b(?:no|not|never|without|denied|disputed|suspected|possible|possibly|might|may|could|would|if|unless|unlikely|perhaps|prevented|avoided|neither|nor|hypothetical|uncertain|whether|allegedly)\b/i.test(text) || /[?]|\b(?:didn|wasn|isn|couldn|wouldn|hasn|hadn)['’]t\b|\b(?:ruled out|risk of|test for|intact|unbroken|remained stable|simulation of a possible)\b/i.test(text);
}
