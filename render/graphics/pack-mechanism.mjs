/**
 * T5: the topic pack names its failure mechanism (mechPreset); the voice film must draw THAT animation on the line that explains it.
 * mechanismPresetFor() only fires when a line happens to use the kit's words, so the pack's own preset was never forced. Here
 * each preset has a cue (words the kit maps back to the same preset) and the words that mark the explaining line; the best
 * scene is turned into a "mechanism" seeable that applyCrewGraphics (engine/src/research-crew.mjs) draws as a diagram card.
 * Pure. Presets without a cue are left to the old keyword rule.
 *
 * B2: the card must be an ANIMATED drawing, not a still card: it carries `template: "mechanism"` and the pack's
 * `preset`, so the motion kit draws it step by step (render/graphics/motion-kit.mjs). A cue with no preset was a
 * static diagram; `isAnimatedMechanism` is the one test of whether a graphic really animates.
 */
import { MECH_PRESETS } from "./motion-kit.mjs";
import { WATCH_MEASURED } from "../../engine/src/watch-measured.mjs";

/** preset -> { cue: the card text (maps back to the preset), words: spoken words that mark the explaining line } */
export const PACK_MECH = Object.freeze({
  "hanger-rod-double": { cue: "two rod sets doubled the load on the box beam", words: ["rod", "rods", "hanger", "hangers", "box", "beam", "nut", "washer", "weld", "doubled", "double", "load", "ceiling", "walkway"] },
  "torsional-flutter": { cue: "wind twist: torsional flutter", words: ["twist", "twisting", "twisted", "flutter", "torsion", "oscillation", "oscillating", "wind", "deck", "stiffness"] },
  "overtopping": { cue: "water overtopping the dam", words: ["overtopped", "overtopping", "over", "top", "spillway", "crest", "water", "flood", "rose", "embankment"] },
  "piping-tunnel": { cue: "seepage piping through the core of the dam", words: ["seepage", "seep", "leak", "leaking", "piping", "core", "clay", "tunnel", "eroded", "erosion", "dam"] },
  "rebar-corrosion": { cue: "rust: rebar corrosion", words: ["rust", "rusted", "corrosion", "corroded", "rebar", "steel", "salt", "concrete", "decay", "cracks"] },
  "punching-shear": { cue: "the slab punches through at the column", words: ["slab", "punching", "punched", "shear", "column", "columns", "floor", "floors", "pancake", "collapsed"] },
  "eyebar-crack": { cue: "eyebar crack at the pin hole", words: ["eyebar", "eyebars", "link", "links", "chain", "pin", "pins", "crack", "cracked", "brittle", "fracture", "fractured", "suspension"] },
  "gusset-plate": { cue: "undersized gusset plate at the joint", words: ["gusset", "gussets", "plate", "plates", "joint", "joints", "truss", "thick", "undersized", "bowed", "connection", "connections"] },
  "uplift": { cue: "water uplift under the dam foundation", words: ["uplift", "foundation", "underneath", "beneath", "pressure", "saturated", "rock", "abutment", "schist", "reservoir", "dam"] },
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
  return { sc: best.sc, seeables: [mechanismSeeable(preset, m.cue, best.at)] };
}

/** One animated mechanism seeable for the kit's preset. @param {string} preset @param {string} cue @param {number} at */
function mechanismSeeable(preset, cue, at) {
  return { kind: "mechanism", name: preset, queries: [], at, graphic: { type: "mechanism", template: "mechanism", preset, text: cue, title: cue }, by: "code" };
}

/** Does this graphic animate? A mechanism card with a preset the kit knows, drawn in two or more steps. @param {any} graphic */
export function isAnimatedMechanism(graphic) {
  if (!graphic || (graphic.template !== "mechanism" && graphic.type !== "mechanism")) return false;
  const spec = typeof graphic.preset === "string" ? /** @type {any} */ (MECH_PRESETS)[graphic.preset] : null;
  return Boolean(spec && Array.isArray(spec.parts) && spec.parts.length > 0 && (spec.steps?.length ?? 0) >= 2);
}

/**
 * Every scene whose narration holds at least two of the preset's marker words, in film order.
 * @param {{ sc: string, start?: number, narration?: string, words?: { text: string, start: number }[] }[]} scenes
 * @param {string} preset
 * @returns {{ sc: string, seeables: any[] }[]}
 */
export function packMechanismScenes(scenes, preset) {
  const m = /** @type {Record<string, { cue: string, words: string[] }>} */ (PACK_MECH)[preset];
  if (!m || !Array.isArray(scenes)) return [];
  const want = new Set(m.words);
  const norm = (/** @type {string} */ w) => w.toLowerCase().replace(/[^a-z]/g, "");
  // A plural or an inflection still names the same thing: "walkways" is "walkway".
  const inWant = (/** @type {string} */ w) => want.has(w) || (w.endsWith("s") && want.has(w.slice(0, -1)));
  const out = [];
  for (const s of scenes) {
    const toks = s.words?.length ? s.words.map((w) => ({ w: norm(String(w.text)), at: Number(w.start) })) : String(s.narration ?? "").split(/\s+/).map((w) => ({ w: norm(w), at: Number(s.start) }));
    const seen = new Set(toks.map((t) => t.w).filter(inWant));
    if (seen.size < 2) continue;
    const first = toks.find((t) => inWant(t.w));
    out.push({ sc: s.sc, seeables: [mechanismSeeable(preset, m.cue, first ? first.at : Number(s.start ?? 0))] });
  }
  return out;
}

/**
 * The crew's scenes with the pack's mechanism put first in the scene that explains it (one scene only; the crew's own seeables stay after it).
 * @param {{ sc: string, seeables: any[] }[]} crewScenes @param {any[]} scenes @param {string | null | undefined} preset
 */
export function withPackMechanism(crewScenes, scenes, preset) {
  const adds = preset ? packMechanismScenes(scenes, preset) : [];
  if (!adds.length) return crewScenes;
  const byScene = new Map(crewScenes.map((c) => [String(c.sc), c]));
  const out = [...crewScenes];
  for (const add of adds) {
    const has = byScene.get(String(add.sc));
    if (!has) { out.push(add); continue; }
    const at = out.indexOf(has);
    out[at] = { ...has, seeables: [...add.seeables, ...has.seeables] };
  }
  return out;
}

/** @param {string} text @param {Set<string>} want */
function mechanismHits(text, want) {
  const norm = (/** @type {string} */ w) => w.toLowerCase().replace(/[^a-z]/g, "");
  const inWant = (/** @type {string} */ w) => want.has(w) || (w.endsWith("s") && want.has(w.slice(0, -1)));
  return new Set(String(text ?? "").split(/\s+/).map(norm).filter(inWant)).size;
}

/**
 * Every run of consecutive beats that talk about the mechanism, with the beat that best names it. A run is one
 * explanation, so one animated diagram opens it; six diagrams on six sentences is a slideshow, not a film.
 * @param {{ text?: string }[]} beats @param {string} preset
 * @returns {{ from: number, to: number, best: number, hits: number }[]}
 */
export function mechanismRuns(beats, preset) {
  const m = /** @type {Record<string, { cue: string, words: string[] }>} */ (PACK_MECH)[preset];
  if (!m || !Array.isArray(beats)) return [];
  const want = new Set(m.words);
  /** @type {{ from: number, to: number, best: number, hits: number }[]} */
  const runs = [];
  let cur = null;
  beats.forEach((b, i) => {
    const hits = mechanismHits(String(b?.text ?? ""), want);
    if (hits >= 2) {
      if (!cur) cur = { from: i, to: i, best: i, hits };
      else { cur.to = i; if (hits > cur.hits) { cur.best = i; cur.hits = hits; } }
    } else if (cur) { runs.push(cur); cur = null; }
  });
  if (cur) runs.push(cur);
  return runs;
}

/**
 * Put one animated mechanism diagram on every run of mechanism talk, where that run names it best. Existing
 * graphics are kept; a beat that already animates this preset is not duplicated.
 * W9: `opts.maxGraphics` is the film's card budget: the diagrams added never take the film's graphic beats (those it
 * already has plus these) past it; the runs with most mechanism words get the room first.
 * @param {{ text?: string, graphic?: any }[]} beats @param {string} preset @param {{ maxGraphics?: number }} [opts]
 * @returns {{ beats: any[], runs: number, added: number, skippedForBudget: number }}
 */
export function withMechanismCards(beats, preset, opts = {}) {
  const cue = /** @type {Record<string, { cue: string }>} */ (PACK_MECH)[preset]?.cue;
  if (!cue || !Array.isArray(beats)) return { beats, runs: 0, added: 0, skippedForBudget: 0 };
  const out = beats.map((b) => ({ ...b }));
  const runs = mechanismRuns(beats, preset);
  let room = Number.isFinite(opts.maxGraphics) ? Math.max(0, /** @type {number} */ (opts.maxGraphics) - beats.filter((b) => b?.graphic).length) : Infinity;
  const chosen = new Set(runs.filter((r) => !(out[r.best] && isAnimatedMechanism(out[r.best].graphic) && out[r.best].graphic.preset === preset)).sort((a, b) => b.hits - a.hits || a.from - b.from).slice(0, room));
  const skippedForBudget = runs.length - chosen.size - runs.filter((r) => out[r.best] && isAnimatedMechanism(out[r.best].graphic) && out[r.best].graphic.preset === preset).length;
  let added = 0;
  for (const run of runs) {
    if (!chosen.has(run)) continue;
    if (out[run.best] && isAnimatedMechanism(out[run.best].graphic) && out[run.best].graphic.preset === preset) continue;
    out[run.best] = { ...out[run.best], graphic: { template: "mechanism", type: "mechanism", preset, title: cue, text: cue, data: { title: cue, steps: /** @type {any} */ (MECH_PRESETS)[preset].steps ?? [] } } };
    added += 1;
  }
  return { beats: out, runs: runs.length, added, skippedForBudget };
}

/**
 * B2's number: how many mechanism sentences are explained by an animated mechanism diagram. A sentence is covered
 * when its run has an animated diagram of the pack's preset on one of its beats.
 * @param {{ text?: string, graphic?: any }[]} beats @param {string} preset
 * @returns {{ sentences: number, covered: number, share: number, runs: number, animatedRuns: number }}
 */
export function mechanismCoverage(beats, preset) {
  const runs = mechanismRuns(beats, preset);
  const sentences = runs.reduce((n, r) => n + (r.to - r.from + 1), 0);
  let covered = 0;
  let animatedRuns = 0;
  for (const run of runs) {
    let ok = false;
    for (let i = run.from; i <= run.to; i += 1) {
      const g = beats?.[i]?.graphic;
      if (isAnimatedMechanism(g)) ok = true;
    }
    if (ok) { animatedRuns += 1; covered += run.to - run.from + 1; }
  }
  return { sentences, covered, share: sentences ? Math.round((covered / sentences) * 1000) / 1000 : 0, runs: runs.length, animatedRuns };
}

/** W9: animated explanatory graphics are not the static text cards the 15% cap is for; the winning films' measured ceiling for maps + diagrams + animation (WATCH_MEASURED) bounds them. */
export const CARD_SHARE = /** @type {number} */ (WATCH_MEASURED.targets.graphicsShare[1]);

/**
 * W9: a topic pack's hand-written shot script with the pack's animated mechanism on every run of mechanism talk,
 * inside the card budget. The film used to draw only the 2 hand-placed cards; the script is what the voice film reads.
 * @param {{ beats?: any[] } & Record<string, any>} script @param {string | null | undefined} preset
 */
export function scriptWithMechanism(script, preset) {
  if (!preset || !Array.isArray(script?.beats)) return { script, added: 0, skippedForBudget: 0 };
  const r = withMechanismCards(script.beats, preset, { maxGraphics: Math.floor(script.beats.length * CARD_SHARE) });
  return { script: { ...script, beats: r.beats }, added: r.added, skippedForBudget: r.skippedForBudget };
}
