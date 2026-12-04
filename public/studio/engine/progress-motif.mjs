/**
 * Progress motif: a recurring visual element (a scale, a counter, a gauge)
 * that appears at key moments throughout the film so the viewer always
 * knows where they are. neo's Empire State Building is the model: one
 * familiar thing, shown again and again at different scales.
 *
 * Pure: identifies a motif from the film's topic and narration, decides
 * where it should appear, and checks it appears enough times.
 */

/** Patterns that suggest a measurable quantity the film could use as a motif. */
const QUANTITY = /(\d[\d,]*(?:\.\d+)?)\s*(percent|%|million|billion|trillion|crore|lakh|thousand|feet|metres?|meters?|kilometres?|kilometers?|tonnes?|tons?|days?|hours?|minutes?|seconds?|metres?|miles?)/gi;

/** Well-known scale references a documentary can anchor to. */
const SCALES = Object.freeze([
  { name: "Empire State Building", metres: 381, unit: "metres" },
  { name: "Eiffel Tower", metres: 330, unit: "metres" },
  { name: "Burj Khalifa", metres: 828, unit: "metres" },
  { name: "Statue of Liberty", metres: 93, unit: "metres" },
  { name: "football field", metres: 100, unit: "metres" },
  { name: "Mount Everest", metres: 8849, unit: "metres" },
  { name: "Boeing 747", metres: 70, unit: "metres" },
  { name: "Olympic swimming pool", metres: 50, unit: "metres" },
]);

/**
 * Extract the key quantities from the film's narration.
 * @param {string} narration
 * @returns {{ value: number, unit: string, raw: string }[]}
 */
export function extractQuantities(narration) {
  const text = String(narration ?? "");
  const out = [];
  const seen = new Set();
  for (const m of text.matchAll(QUANTITY)) {
    const raw = m[0].trim();
    const value = parseFloat(m[1].replace(/,/g, ""));
    const unit = m[2].toLowerCase().replace(/s$/, "");
    if (!Number.isFinite(value) || value <= 0) continue;
    const key = `${value}|${unit}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ value, unit, raw });
  }
  return out;
}

/**
 * Pick the best scale reference for a quantity.
 * @param {number} value @param {string} unit
 * @returns {{ name: string, factor: number } | null}
 */
export function bestScale(value, unit) {
  const u = unit.toLowerCase().replace(/s$/, "");
  if (!["metre", "meter", "feet", "kilometre", "kilometer", "mile"].includes(u)) return null;
  let metres = value;
  if (u === "feet") metres = value * 0.3048;
  else if (u === "kilometre" || u === "kilometer") metres = value * 1000;
  else if (u === "mile") metres = value * 1609.34;
  if (metres < 5) return null;
  let best = null;
  let bestRatio = Infinity;
  for (const s of SCALES) {
    const ratio = Math.max(metres / s.metres, s.metres / metres);
    if (ratio < bestRatio) { bestRatio = ratio; best = s; }
  }
  if (!best || bestRatio > 100) return null;
  return { name: best.name, factor: Math.round((metres / best.metres) * 10) / 10 };
}

/**
 * Identify a progress motif from the film's topic and narration.
 * @param {{ topic?: string, scenes?: { narration?: string, text?: string }[] }} o
 * @returns {{ type: "scale" | "counter" | "gauge" | "none", label: string, reference: string | null, factor: number | null, quantities: { value: number, unit: string, raw: string }[] }}
 */
export function identifyMotif(o = {}) {
  const scenes = Array.isArray(o.scenes) ? o.scenes : [];
  const narration = scenes.map((s) => s.narration ?? s.text ?? "").join(" ");
  const quantities = extractQuantities(narration);

  let bestScaleRef = null;
  let bestQuantity = null;
  for (const q of quantities) {
    const scale = bestScale(q.value, q.unit);
    if (scale && (!bestScaleRef || scale.factor < (bestScaleRef.factor ?? Infinity))) {
      bestScaleRef = scale;
      bestQuantity = q;
    }
  }

  if (bestScaleRef && bestQuantity) {
    return {
      type: "scale",
      label: `${bestQuantity.raw} = ${bestScaleRef.factor}x ${bestScaleRef.name}`,
      reference: bestScaleRef.name,
      factor: bestScaleRef.factor,
      quantities,
    };
  }

  if (quantities.length > 0) {
    const counts = new Map();
    for (const q of quantities) {
      const key = q.raw;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] >= 2) {
      return {
        type: "counter",
        label: top[0],
        reference: null,
        factor: null,
        quantities,
      };
    }
  }

  return { type: "none", label: "", reference: null, factor: null, quantities };
}

/**
 * Decide where the motif should appear: at resets, interrupts, and the midpoint.
 * Returns scene indices where the motif should be inserted.
 * @param {{ scenes?: { start: number, end: number, narration?: string }[], motif?: ReturnType<typeof identifyMotif> }} [o]
 * @returns {number[]}
 */
export function motifPlacements(o = {}) {
  const scenes = Array.isArray(o.scenes) ? o.scenes : [];
  if (!scenes.length || !o.motif || o.motif.type === "none") return [];

  const total = scenes[scenes.length - 1]?.end ?? 0;
  if (total <= 0) return [];

  const placements = [];
  const mid = total / 2;
  let midIdx = scenes.findIndex((s) => s.start >= mid);
  if (midIdx < 0) midIdx = Math.floor(scenes.length / 2);
  placements.push(midIdx);

  const interval = 180;
  for (let t = interval; t < total; t += interval) {
    const idx = scenes.findIndex((s) => s.start >= t);
    if (idx >= 0 && !placements.includes(idx)) placements.push(idx);
  }

  if (!placements.includes(0)) placements.unshift(0);

  return [...new Set(placements)].sort((a, b) => a - b);
}

/**
 * Check the motif appears enough times in the shot plan.
 * @param {{ motif?: ReturnType<typeof identifyMotif>, placements?: number[], minAppearances?: number }} [o]
 * @returns {{ ok: boolean, appearances: number, minRequired: number, problems: string[] }}
 */
export function checkMotif(o = {}) {
  const placements = Array.isArray(o.placements) ? o.placements : [];
  const minRequired = o.minAppearances ?? 3;
  const problems = [];
  if (!o.motif || o.motif.type === "none") {
    problems.push("no motif identified");
  }
  if (placements.length < minRequired) {
    problems.push(`motif appears ${placements.length} times, at least ${minRequired} required`);
  }
  return {
    ok: problems.length === 0,
    appearances: placements.length,
    minRequired,
    problems,
  };
}
