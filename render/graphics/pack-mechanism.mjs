/**
 * T5: the topic pack names its failure mechanism (mechPreset); the voice film must draw THAT animation on the line that explains it.
 * mechanismPresetFor() only fires when a line happens to use the kit's words, so the pack's own preset was never forced. Here
 * each preset has a cue (words the kit maps back to the same preset) and the words that mark the explaining line; the best
 * scene is turned into a "mechanism" seeable that applyCrewGraphics (engine/src/research-crew.mjs) draws as a diagram card.
 * Pure. Presets without a cue are left to the old keyword rule.
 */

/** preset -> { cue: the card text (maps back to the preset), words: spoken words that mark the explaining line } */
export const PACK_MECH = Object.freeze({
  "hanger-rod-double": { cue: "two rod sets doubled the load on the box beam", words: ["rod", "rods", "hanger", "hangers", "box", "beam", "nut", "washer", "weld", "doubled", "double", "load", "ceiling", "walkway"] },
  "torsional-flutter": { cue: "wind twist: torsional flutter", words: ["twist", "twisting", "twisted", "flutter", "torsion", "oscillation", "oscillating", "wind", "deck", "stiffness"] },
  "overtopping": { cue: "water overtopping the dam", words: ["overtopped", "overtopping", "over", "top", "spillway", "crest", "water", "flood", "rose", "embankment"] },
  "piping-tunnel": { cue: "seepage piping through the core of the dam", words: ["seepage", "seep", "leak", "leaking", "piping", "core", "clay", "tunnel", "eroded", "erosion", "dam"] },
  "rebar-corrosion": { cue: "rust: rebar corrosion", words: ["rust", "rusted", "corrosion", "corroded", "rebar", "steel", "salt", "concrete", "decay", "cracks"] },
  "punching-shear": { cue: "the slab punches through at the column", words: ["slab", "punching", "punched", "shear", "column", "columns", "floor", "floors", "pancake", "collapsed"] },
  "tank-fatigue": { cue: "metal fatigue at the manhole", words: ["fatigue", "crack", "cracks", "cracked", "tank", "steel", "manhole", "seam", "rivets", "wall", "molasses"] },
});

/**
 * The scene whose narration holds most of the preset's marker words, and the time of the first one.
 * @param {{ sc: string, start?: number, narration?: string, words?: { text: string, start: number }[] }[]} scenes
 * @param {string} preset
 * @returns {{ sc: string, seeables: any[] } | null}
 */
export function packMechanismScene(scenes, preset) {
  const m = /** @type {Record<string, { cue: string, words: string[] }>} */ (PACK_MECH)[preset];
  if (!m || !Array.isArray(scenes)) return null;
  const want = new Set(m.words);
  const norm = (/** @type {string} */ w) => w.toLowerCase().replace(/[^a-z]/g, "");
  let best = /** @type {{ sc: string, hits: number, at: number } | null} */ (null);
  for (const s of scenes) {
    const toks = (s.words?.length ? s.words.map((w) => ({ w: norm(String(w.text)), at: Number(w.start) })) : String(s.narration ?? "").split(/\s+/).map((w) => ({ w: norm(w), at: Number(s.start) })));
    const seen = new Set(toks.map((t) => t.w).filter((w) => want.has(w)));
    if (!seen.size) continue;
    const first = toks.find((t) => want.has(t.w));
    if (!best || seen.size > best.hits) best = { sc: s.sc, hits: seen.size, at: first ? first.at : Number(s.start ?? 0) };
  }
  if (!best || best.hits < 2) return null;
  return { sc: best.sc, seeables: [{ kind: "mechanism", name: preset, queries: [], at: best.at, graphic: { type: "mechanism", text: m.cue }, by: "code" }] };
}

/**
 * The crew's scenes with the pack's mechanism put first in the scene that explains it (one scene only; the crew's own seeables stay after it).
 * @param {{ sc: string, seeables: any[] }[]} crewScenes @param {any[]} scenes @param {string | null | undefined} preset
 */
export function withPackMechanism(crewScenes, scenes, preset) {
  const add = preset ? packMechanismScene(scenes, preset) : null;
  if (!add) return crewScenes;
  const has = crewScenes.some((c) => c.sc === add.sc);
  if (!has) return [...crewScenes, add];
  return crewScenes.map((c) => (c.sc === add.sc ? { ...c, seeables: [...add.seeables, ...c.seeables] } : c));
}
