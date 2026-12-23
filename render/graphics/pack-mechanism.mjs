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
import { MECH_PRESETS, deniesMechanism } from "./motion-kit.mjs";
import { WATCH_MEASURED } from "../../engine/src/watch-measured.mjs";
import { checkShotScript, scriptsForTopic } from "../../engine/src/shot-script.mjs";
import { scriptWithStats } from "./script-stats.mjs";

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
  // W9: Oroville's own mechanism (DWR forensic team, 2018): the spillway's base erodes and the cut runs back toward the weir's lip. The dam
  // itself was never overtopped, so the "overtopping" drawing (no relief pipes, water over the crest) told it wrong.
  "spillway-headcut": { cue: "spillway erosion cutting back toward the weir", words: ["spillway", "spillways", "erosion", "eroded", "erode", "eroding", "weir", "hillside", "crater", "chute", "lip", "headcut", "uphill", "cutting"] },
  "tank-fatigue": { cue: "metal fatigue at the manhole", words: ["fatigue", "crack", "cracks", "cracked", "tank", "steel", "manhole", "seam", "rivets", "wall", "molasses"] },
});

function deniedDamScene(preset, scene) {
  if (preset !== "overtopping" && preset !== "piping-tunnel") return false;
  return deniesMechanism([scene.text, scene.narration, ...(scene.words ?? []).map(w => w.text)].join(" "));
}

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
    if (deniedDamScene(preset, s)) continue;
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
    if (deniedDamScene(preset, s)) continue;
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
    const hits = deniedDamScene(preset, b) ? 0 : mechanismHits(String(b?.text ?? ""), want);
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
 * @param {{ text?: string, graphic?: any }[]} beats @param {string} preset @param {{ maxGraphics?: number, source?: string }} [opts]
 * @returns {{ beats: any[], runs: number, added: number, skippedForBudget: number }}
 */
export function withMechanismCards(beats, preset, opts = {}) {
  const cue = /** @type {Record<string, { cue: string }>} */ (PACK_MECH)[preset]?.cue;
  if (!cue || !Array.isArray(beats)) return { beats, runs: 0, added: 0, skippedForBudget: 0 };
  const out = beats.map((b) => ({ ...b }));
  const runs = mechanismRuns(beats, preset);
  const want = new Set(/** @type {Record<string, { words: string[] }>} */ (PACK_MECH)[preset].words);
  // A run that already animates a mechanism (a hand-written card, of this preset or a closer one) is explained: nothing is added.
  // W9: an existing graphic is never overwritten (St. Francis lost its hand-drawn abutment card and a map to the added uplift cards):
  // the card goes on the run's best beat when that beat is free, else on the run's free beat that names the mechanism most.
  const explained = (/** @type {{ from: number, to: number }} */ r) => out.slice(r.from, r.to + 1).some((b) => isAnimatedMechanism(b?.graphic));
  const slot = (/** @type {{ from: number, to: number, best: number }} */ r) => {
    if (!out[r.best]?.graphic) return r.best;
    const free = [];
    for (let i = r.from; i <= r.to; i += 1) if (!out[i]?.graphic) free.push(i);
    return free.sort((x, y) => mechanismHits(String(out[y]?.text ?? ""), want) - mechanismHits(String(out[x]?.text ?? ""), want) || x - y)[0] ?? -1;
  };
  const open = runs.filter((r) => !explained(r) && slot(r) >= 0);
  const room = Number.isFinite(opts.maxGraphics) ? Math.max(0, /** @type {number} */ (opts.maxGraphics) - beats.filter((b) => b?.graphic).length) : Infinity;
  const chosen = new Set([...open].sort((a, b) => b.hits - a.hits || a.from - b.from).slice(0, room));
  const skippedForBudget = open.length - chosen.size;
  let added = 0;
  for (const run of runs) {
    if (!chosen.has(run)) continue;
    const at = slot(run);
    // The beat becomes a mechanism beat: engine/src/shot-script.mjs shotForBeat draws only kind "mechanism" as an R1 diagram,
    // so a graphic on an archive-photo beat was planned as a photograph and the diagram never reached the film.
    // The card's words are the cue alone: the plan line is read back to a preset by its words (mechanismPresetFor), and the cue is the
    // text that maps back to THIS preset; the preset's step captions added to it read as another drawing (uplift's "Water seeps under" -> piping).
    out[at] = { ...out[at], kind: "mechanism", graphic: { template: "mechanism", type: "mechanism", preset, title: cue, text: cue, ...(opts.source ? { source: opts.source } : {}), data: { title: cue, ...(opts.source ? { source: opts.source } : {}) } } };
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
  // The card names the script's own first source, as a stat card does (checkShotScript: a graphic never prints a fact with no source).
  const source = String(script?.sources?.[0] ?? "").trim();
  const r = withMechanismCards(script.beats, preset, { maxGraphics: Math.floor(script.beats.length * CARD_SHARE), ...(source ? { source } : {}) });
  return { script: { ...script, beats: r.beats }, added: r.added, skippedForBudget: r.skippedForBudget };
}

/**
 * W9: a hand-written script with the pack's mechanism cards and stated figures, kept inside the shot script's own rules
 * (engine/src/shot-script.mjs checkShotScript: no four beats of one kind in a row, four kinds of picture in every minute).
 * Each added card is kept only while the script still passes, mechanism cards first, then the figures in film order; a
 * card that would break a rule leaves its beat as it was. Pure.
 * @param {any} script @param {string | null | undefined} preset
 * @returns {{ script: any, added: number, refused: number }}
 */
export function packScript(script, preset) {
  if (!Array.isArray(script?.beats)) return { script, added: 0, refused: 0 };
  const full = scriptWithStats(scriptWithMechanism(script, preset).script, { maxGraphics: Math.floor(script.beats.length * CARD_SHARE) }).script;
  const beats = script.beats.map((/** @type {any} */ b) => ({ ...b }));
  const changed = full.beats.map((/** @type {any} */ b, /** @type {number} */ i) => i).filter((/** @type {number} */ i) => full.beats[i].graphic && full.beats[i].graphic !== script.beats[i].graphic);
  const order = [...changed.filter((/** @type {number} */ i) => full.beats[i].graphic.template === "mechanism"), ...changed.filter((/** @type {number} */ i) => full.beats[i].graphic.template !== "mechanism")];
  // The raw script is held to the same rules only when it passes them itself (a script that already breaks one cannot be "kept" passing).
  const strict = checkShotScript(script).ok;
  let added = 0, refused = 0;
  for (const i of order) {
    const was = beats[i];
    beats[i] = full.beats[i];
    if (strict && !checkShotScript({ ...script, beats }).ok) { beats[i] = was; refused += 1; } else added += 1;
  }
  return { script: { ...script, beats }, added, refused };
}

/**
 * W9: the shot scripts a voice film reads, with the topic pack's mechanism cards and stated figures on the topic's OWN script.
 * The hand-written scripts in engine/data/shot-scripts/ are the same as the packs', and the film used to add the pack's
 * cards only when no such file existed, so the ten topics with a file never got them (Boston, Johnstown and Silver Bridge
 * stayed at their raw 9-10% graphic beats). The topic's script is enriched where it is (packScript); with no script of its
 * own, the pack's script is added, enriched, when it passes the check. Pure: the scripts passed in are not changed.
 * @param {any[]} scripts the checked scripts on disk @param {any} pack the topic pack (shotScript, mechPreset) @param {string} topic
 * @returns {any[]}
 */
export function scriptsWithPack(scripts, pack, topic) {
  const list = Array.isArray(scripts) ? [...scripts] : [];
  if (!pack) return list;
  const own = scriptsForTopic(list, String(topic ?? ""));
  if (own.length) return list.map((s) => (own.includes(s) ? packScript(s, pack.mechPreset).script : s));
  if (pack.shotScript && checkShotScript(pack.shotScript).ok) list.push(packScript(pack.shotScript, pack.mechPreset).script);
  return list;
}
