/**
 * Few-shot examples for model stages (Part 2).
 *
 * Examples are drawn from real good outputs: the shot scripts in engine/data, the craft ledger, and
 * Boss-reviewed scenes. This module only formats them into a prompt block; the caller supplies the
 * examples (so they can be loaded from disk or inlined).
 */

/**
 * Render a list of examples into a prompt block.
 * @param {{ input: any, output: any }[]} examples
 * @param {{ inputLabel?: string, outputLabel?: string, max?: number }} [o]
 * @returns {string}
 */
export function fewShotBlock(examples, o = {}) {
  const inputLabel = o.inputLabel ?? "Input";
  const outputLabel = o.outputLabel ?? "Output";
  const max = Number.isFinite(o.max) ? o.max : examples.length;
  const list = Array.isArray(examples) ? examples.slice(0, max) : [];
  if (!list.length) return "";
  const lines = ["Examples (follow this shape exactly):"];
  for (const ex of list) {
    lines.push(`---`);
    lines.push(`${inputLabel}: ${typeof ex.input === "string" ? ex.input : JSON.stringify(ex.input)}`);
    lines.push(`${outputLabel}: ${typeof ex.output === "string" ? ex.output : JSON.stringify(ex.output)}`);
  }
  lines.push(`---`);
  return lines.join("\n");
}

/**
 * Wrap a base prompt with few-shot examples and a strict JSON reminder.
 * @param {string} basePrompt
 * @param {{ input: any, output: any }[]} examples
 * @param {{ schema?: object }} [o]
 * @returns {string}
 */
export function withFewShot(basePrompt, examples, o = /** @type {any} */ ({})) {
  const oo = /** @type {any} */ (o ?? {});
  const block = fewShotBlock(examples, { inputLabel: oo.inputLabel, outputLabel: oo.outputLabel, max: oo.max });
  const schema = o.schema ? `\nRespond with JSON matching this schema: ${JSON.stringify(o.schema)}` : "";
  return [basePrompt, block, schema, "Answer only with valid JSON. No prose, no markdown fences."].filter(Boolean).join("\n\n");
}

export default { fewShotBlock, withFewShot };
