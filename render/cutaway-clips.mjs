// Stored cutaways of how a kind of structure works (render/cinema/cutaway.py, specs render/cinema/failures/cut-*.json).
// They live with the stored failure shots (render/failure-clips.mjs: same bank, same card, same fallback). A cutaway
// takes a sentence that already has a flat drawing, when the whole story is about that kind of structure and the line
// says that part. Each shot at most once in a film; the flat drawing stands in when the clip cannot be fetched.

/** Seconds into every clip at which the change starts (EVENT in cutaway.py): it is lined up with the spoken word. */
export const CUTAWAY_EVENT = 1.5;

const count = (/** @type {string} */ text, /** @type {RegExp} */ re) => text.match(new RegExp(re.source, "gi"))?.length ?? 0;
const EARTH = /\b(?:earthen|earth[- ]?fill(?:ed)?|earth dam|earth embankment|embankment dam|rock[- ]?fill(?:ed)?)\b/;
const CONCRETE = /\b(?:concrete (?:gravity |arch )?dam|gravity dam|dam of concrete|concrete wall of the dam)\b/;
const test = (/** @type {RegExp} */ re) => (/** @type {string} */ story) => re.test(story);

/** @param {string} kind @param {(story: string) => boolean} about @param {string[]} scenes @param {Record<string, RegExp>} shots */
const row = (kind, about, scenes, shots) => Object.freeze({
  kind, cutaway: true, label: "SCHEMATIC", seconds: 6, cause: `how a ${kind} works`,
  /** whyNoFailure asks `tells.test(line + facts)`. */
  tells: Object.freeze({ test: about }), scenes: new Set(scenes), shots: Object.freeze(shots),
});

export const CUTAWAYS = Object.freeze({
  "cut-earth-dam": row("earth dam", (s) => count(s, EARTH) > 0 && count(s, EARTH) >= count(s, CONCRETE),
    ["gLayers", "gBreach", "gLevel", "gCut", "gUnder", "gOver", "gGates", "gCrack"], {
      whole: /\bbank of earth\b|\b(?:dam|embankment)\b.*\b(?:built|made|design\w*|earth\w*|rock|across|feet (?:high|tall))\b|\b(?:built|design\w*)\b.*\b(?:dam|embankment)\b/i,
      core: /\b(?:clay )?core\b|\bfilters?\b|\bimpervious\b/i,
      seepage: /\b(?:seep\w*|leak\w*|piping|internal erosion)\b|\bwater\b.*\bthrough (?:the |its )?(?:dam|embankment|rock|fill)\b/i,
      spillway: /\bspillway\b/i,
    }),
  "cut-concrete-dam": row("concrete dam", (s) => count(s, CONCRETE) > 0 && count(s, CONCRETE) > count(s, EARTH),
    ["gLevel", "gUnder", "gBreach", "gCrack", "gSlide", "gLayers"], {
      whole: /\bconcrete\b.*\bdam\b|\bdam\b.*\b(?:concrete|built|feet (?:high|tall))\b|\b(?:built|design\w*)\b.*\bdam\b/i,
      push: /\b(?:water|reservoir)\b.*\b(?:push\w*|press\w*|weigh\w*|force)\b|\b(?:pressure|force) of (?:the )?water\b/i,
      weight: /\b(?:its |own )weight\b|\bweight of (?:the )?(?:dam|concrete)\b|\bheavier\b/i,
      uplift: /\buplift\b|\b(?:water|pressure)\b.*\b(?:under|beneath|from below)\b|\blift\w*\b.*\bdam\b/i,
    }),
  "cut-control-structure": row("river control structure", test(/\bcontrol structure\b/i),
    ["gChannel", "gGates", "gLevel", "gUnder", "gCut", "gPiles", "gSplit", "gBreach", "gSilt"], {
      whole: /\bcontrol structure\b|\bsteel piles\b/i,
      drop: /\b(?:lower|shorter|steeper)\b.*\b(?:river|way|road|route|path|sea|channel)\b|\b(?:river|channel|Atchafalaya)\b.*\b(?:lower|shorter|steeper)\b/i,
      gates: /\bgates?\b/i,
      scour: /\bscour\w*\b|\bundermin\w+|\bhole\b.*\b(?:under|beneath|below)\b|\b(?:under|beneath|below)\b.*\bhole\b/i,
    }),
  // A chain of eyebars is not a wire cable: that bridge is never shown as this one.
  "cut-suspension-bridge": row("suspension bridge", (s) => /\bsuspension (?:bridge|span)\b/i.test(s) && !/\beye-?bars?\b/i.test(s),
    ["gHang", "gWind", "gLoad", "gCrack"], {
      whole: /\bsuspension (?:bridge|span)\b|\btowers\b.*\bcables\b.*\b(?:roadway|deck)\b/i,
      hanger: /\b(?:hangers?|suspenders?|vertical cables?)\b/i,
      cable: /\b(?:main )?cables?\b/i,
      tower: /\b(?:towers?|anchorages?)\b/i,
    }),
  "cut-truss-bridge": row("truss bridge", (s) => /\b(?:deck truss|truss bridge|steel truss|trusses of the bridge)\b/i.test(s) && !/\bsuspension (?:bridge|span)\b/i.test(s),
    ["gLoad", "gJoint", "gCrack"], {
      whole: /\btruss\w*\b/i,
      pull: /\b(?:tension|pull\w*|stretch\w*)\b/i,
      push: /\b(?:compression|push\w*|squeez\w*)\b/i,
      joint: /\b(?:gussets?|joints?|plates?)\b/i,
    }),
  "cut-tall-building": row("tall building", test(/\b(?:skyscraper|high[- ]rise|tall building|\d{2}[- ](?:stor(?:y|ey)|floor) (?:building|tower))\b/i),
    ["gColumns", "gFloors", "gWind", "gLoad", "gPiles"], {
      whole: /\b(?:building|tower|skyscraper)\b.*\b(?:floors|stor(?:ies|eys)|tall|high)\b/i,
      load: /\bcolumns?\b.*\b(?:carr\w+|held|hold\w*|support\w*)\b|\b(?:load|weight)\b.*\b(?:columns?|floors?)\b/i,
      wind: /\bwind\w*\b/i,
      base: /\b(?:foundations?|piles?)\b/i,
    }),
  // The Deepwater film has its own pictures and owner: its story is left to them.
  "cut-oil-well": row("offshore oil well", (s) => /\b(?:oil well|gas well|wellhead|blowout preventer|exploration well)\b/i.test(s) && /\b(?:offshore|sea ?floor|sea ?bed|drilling rig|ocean)\b/i.test(s) && !/\b(?:Deepwater Horizon|Macondo)\b/i.test(s),
    ["gWell", "gPressure"], {
      layers: /\b(?:rock|sea ?floor|sea ?bed)\b.*\b(?:below|under|beneath|deep|feet|drill\w*)\b|\bdrill\w*\b.*\b(?:rock|sea ?floor|sea ?bed)\b/i,
      casing: /\b(?:casing|cement\w*)\b/i,
      mud: /\bmud\b/i,
      bop: /\b(?:blowout preventer|shear rams?|rams)\b/i,
    }),
  "cut-tunnel-boring": row("bored tunnel", test(/\b(?:tunnel[- ]boring machine|TBM|cutter ?head)\b/i),
    ["gRoute", "gStops", "gSize", "gLayers", "gCut", "gPressure", "gLoad"], {
      whole: /\b(?:tunnel[- ]boring machine|TBM)\b/i,
      head: /\b(?:cutter ?head|cutting (?:head|wheel))\b/i,
      spoil: /\b(?:spoil|conveyor|muck)\b/i,
      rings: /\b(?:lining|segments?|concrete rings?)\b/i,
    }),
});

const FAILING = /\b(?:snap\w*|broke|broken|collaps\w+|fell|failed|gave way|ripp\w+|tore|burst|destroyed|fractur\w+|split)\b/i;

/** Never more than this many in one film, and never two close together: a cutaway is a treat, not wallpaper. */
export const CUTAWAY_MOST = 8, CUTAWAY_APART = 2;

/**
 * Give stored cutaways to the sentences that already have a drawing of the same thing. `told[i]` is sentence i's drawing
 * (or null); an entry that carries a stored shot already keeps it. Returns a new list.
 * @param {any[]} told @param {{ text: string }[]} sentences @param {string} story topic, narration and facts
 */
export function withCutaways(told, sentences, story) {
  const out = [...told];
  const used = new Set(out.filter((t) => t?.failure).map((t) => `${t.failure.sequence}:${t.failure.shot}`));
  const rows = Object.entries(CUTAWAYS).filter(([, r]) => r.tells.test(story));
  let given = [...used].filter((k) => k.startsWith("cut-")).length, last = -Infinity;
  out.forEach((t, i) => {
    if (t?.failure) { last = i; return; }
    if (!t || t.scene === "none" || given >= CUTAWAY_MOST || i - last <= CUTAWAY_APART || out.slice(i + 1, i + 1 + CUTAWAY_APART).some((x) => x?.failure)) return;
    // A moment of failure is not how the thing works: its own drawing (or stored failure shot) keeps it.
    if (FAILING.test(sentences[i].text)) return;
    for (const [sequence, r] of rows) {
      if (!r.scenes.has(t.scene)) continue;
      // The most particular part first; the whole thing only when no part is named.
      const shot = Object.keys(r.shots).sort((a, b) => Number(a === "whole") - Number(b === "whole")).find((s) => !used.has(`${sequence}:${s}`) && r.shots[s].test(sentences[i].text));
      if (!shot) continue;
      used.add(`${sequence}:${shot}`);
      out[i] = { ...t, failure: { sequence, shot } };
      given += 1; last = i;
      return;
    }
  });
  return out;
}

/**
 * The clip's clock bent so that its change starts when the word is spoken: the quiet lead-in takes `cue` seconds, the
 * rest fills the sentence. Returns the ffmpeg setpts expression.
 * @param {number} cue @param {number} span seconds the sentence's drawing lasts @param {number} clipSeconds
 */
export function cutawayClock(cue, span, clipSeconds) {
  const at = Math.min(Math.max(cue, 0.5), Math.max(0.5, Math.min(CUTAWAY_EVENT * 2.5, span * 0.6)));
  const rest = Math.min(2, Math.max(0.8, (span - at) / (clipSeconds - CUTAWAY_EVENT)));
  return `'if(lt(PTS-STARTPTS,${CUTAWAY_EVENT}/TB),(PTS-STARTPTS)*${(at / CUTAWAY_EVENT).toFixed(5)},${at.toFixed(3)}/TB+(PTS-STARTPTS-${CUTAWAY_EVENT}/TB)*${rest.toFixed(5)})'`;
}
