// A word-only judgment is not an instrument reading; share this in planning and rendering.
const UNIT = /%|°|\$|£|€|\b(?:percent|psi|bar|pascals?|mph|miles?(?: an hour| per hour)?|km\/h|kph|knots|feet|foot|ft|inch(?:es)?|met(?:er|re)s?|km|gallons?|barrels?|litres?|liters?|acre-?feet|cubic (?:feet|yards|met(?:er|re)s)|cfs|tons?|tonnes?|pounds?|kg|degrees?|volts?|rpm|hz|decibels?|seconds?|minutes?|hours?|days?)\b/i;
/** @param {{text?:unknown,label?:unknown}} it */
export const isReading = it => /\d/.test(String(it?.text ?? "")) && UNIT.test(`${it?.text ?? ""} ${it?.label ?? ""}`);
/** A source-author explicitly chose one of two comparative visual subjects, not a disguised gauge. @param {any} d */
export const isQualitativeComparison = d => ["rock-flow","soil-erosion"].includes(d?.comparison) && Array.isArray(d?.items) && d.items.length === 2 && d.items.every(it=>String(it?.label??"").trim() && String(it?.text??"").trim() && !isReading(it));
