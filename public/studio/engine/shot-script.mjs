// Shot scripts: what each beat of a narration must SHOW.
//
// A real documentary editor writes a shot script before touching an archive: one beat per sentence (or
// half-sentence), each beat naming the picture, 3 to 6 exact searches, and what must never appear. This module
// is the format, the check that keeps a script honest, and the matcher that lines the beats up with the
// recording's own scenes (whose wording often differs a little from the written script).
//
// Pure: no fs, no fetch. The scripts themselves live in engine/data/shot-scripts/<topic>.json and are read by
// the film path (local/voice-film.mjs) and passed in.

/** The kinds a beat can ask for. Four kit graphics are drawn by render/graphics/motion-kit.mjs. */
export const BEAT_KINDS = Object.freeze([
  "archive-photo", "archive-video", "map", "mechanism", "datachart", "callout", "location-now", "document", "person",
]);

/** Kinds the motion kit draws (render/graphics/motion-kit.mjs MOTION_TEMPLATES). */
export const KIT_KINDS = Object.freeze(["map", "mechanism", "datachart", "callout"]);

const AVOID = Object.freeze({
  "archive-photo": "modern stock imagery, re-enactment faces, TV or network logos, watermarks, another disaster's wreckage",
  "archive-video": "TV or network logos, watermarked clips, the same clip repeated, modern re-enactments",
  map: "a decorative world map, a globe, a pin on the wrong place",
  mechanism: "a photograph standing in for a mechanism, labels the narration does not say",
  datachart: "made-up numbers, a chart with no source line",
  callout: "a number the narration does not say, a number with no source",
  "location-now": "a postcard view, a stock skyline of another city",
  document: "a forged or unreadable document, a memo the narration does not name",
  person: "a face presented as a named person who is not that person",
});

/**
 * Numbers a beat's graphic may print must have a source. A callout/datachart graphic without one is refused.
 * @param {any} beat @param {number} [index]
 */
export function checkGraphic(beat, index = 0) {
  /** @type {string[]} */
  const problems = [];
  const g = beat?.graphic;
  if (!g) return problems;
  if (!Object.prototype.hasOwnProperty.call(g, "template")) problems.push(`beat ${index + 1}: graphic has no template`);
  if (!g || typeof g !== "object") return problems;
  if (!g.source) problems.push(`beat ${index + 1}: graphic "${g.template}" prints a fact with no source`);
  const inner = g.data ?? g;
  const numbers = JSON.stringify(inner).match(/-?\d+(?:\.\d+)?/g) ?? [];
  // A map's own coordinates are geometry, not a claim; every other number is a fact and needs its source.
  if (g.template !== "geomap" && numbers.length && !g.source) problems.push(`beat ${index + 1}: graphic numbers have no source`);
  return problems;
}

/**
 * Check one shot script against the rules the film path relies on.
 * @param {any} script
 * @returns {{ ok: boolean, problems: string[], stats: { beats: number, words: number, minutes: number, kinds: Record<string, number>, kindsPerMinute: number, kitBeats: number, kitShare: number } }}
 */
export function checkShotScript(script) {
  /** @type {string[]} */
  const problems = [];
  if (!script || typeof script !== "object") return { ok: false, problems: ["script is not an object"], stats: statsOf([]) };
  if (!script.topic || typeof script.topic !== "string") problems.push("topic is required");
  if (!script.title || typeof script.title !== "string") problems.push("title is required");
  if (!Array.isArray(script.sources) || !script.sources.length) problems.push("sources[] is required (where the facts come from)");
  const beats = Array.isArray(script.beats) ? script.beats : [];
  if (!beats.length) problems.push("beats[] is empty");
  /** @type {Set<string>} */
  const queries = new Set();
  let run = 0, runKind = "";
  beats.forEach((/** @type {any} */ b, /** @type {number} */ i) => {
    const at = `beat ${i + 1}`;
    if (!b || typeof b !== "object") { problems.push(`${at}: not an object`); return; }
    if (!b.text || String(b.text).trim().length < 3) problems.push(`${at}: text (the narration's own words) is required`);
    if (!b.show || String(b.show).trim().length < 3) problems.push(`${at}: show (what is on screen) is required`);
    if (!BEAT_KINDS.includes(b.kind)) problems.push(`${at}: kind "${b.kind}" is not one of ${BEAT_KINDS.join(", ")}`);
    const q = Array.isArray(b.queries) ? b.queries.map((/** @type {any} */ x) => String(x ?? "").trim()).filter(Boolean) : [];
    if (q.length < 3) problems.push(`${at}: ${q.length} quer${q.length === 1 ? "y" : "ies"}, 3 are required`);
    if (q.length > 6) problems.push(`${at}: ${q.length} queries, at most 6`);
    for (const one of q) {
      if (one.length < 3) problems.push(`${at}: query "${one}" is too short to search`);
      const k = one.toLowerCase().replace(/\s+/g, " ").trim();
      if (queries.has(k)) problems.push(`${at}: the picture "${one}" is already planned (the same picture is never planned twice)`);
      queries.add(k);
    }
    if (!b.avoid || String(b.avoid).trim().length < 3) problems.push(`${at}: avoid (what would be wrong here) is required`);
    if (!b.sourceNote || String(b.sourceNote).trim().length < 3) problems.push(`${at}: sourceNote is required`);
    if (KIT_KINDS.includes(b.kind) && !b.graphic) problems.push(`${at}: a ${b.kind} beat needs the graphic's own spec`);
    problems.push(...checkGraphic(b, i));
    // No more than three beats of one kind in a row.
    if (b.kind === runKind) run += 1; else { runKind = b.kind; run = 1; }
    if (run > 3) problems.push(`${at}: four ${b.kind} beats in a row (kinds must change every 3)`);
  });
  const stats = statsOf(beats, script);
  if (stats.minutes >= 1 && stats.kindsPerMinute < 4) problems.push(`a minute with only ${stats.kindsPerMinute} kinds of picture; at least 4 are required`);
  return { ok: problems.length === 0, problems, stats };
}

/**
 * The film's rhythm in one number: the fewest different kinds of picture found in any one minute of
 * narration (145 words). A minute of one kind of picture is the failure this file exists to prevent, so the
 * measure is a minimum, never an average.
 * @param {any[]} beats
 */
export function kindsPerMinute(beats) {
  if (!Array.isArray(beats) || !beats.length) return 0;
  let fewest = Infinity;
  for (let i = 0; i < beats.length; i += 1) {
    const kinds = new Set();
    let w = 0;
    for (let j = i; j < beats.length && w < 145; j += 1) {
      kinds.add(beats[j]?.kind ?? "?");
      w += countWords(beats[j]?.text);
    }
    if (w >= 100) fewest = Math.min(fewest, kinds.size); // the last few seconds are not a minute
  }
  return Number.isFinite(fewest) ? fewest : 0;
}

/** @param {any[]} beats @param {any} [script] */
function statsOf(beats, script) {
  const words = beats.reduce((n, b) => n + countWords(b?.text), 0);
  const minutes = words / 145; // a documentary voice at about 145 words a minute
  /** @type {Record<string, number>} */
  const kinds = {};
  for (const b of beats) kinds[b?.kind ?? "?"] = (kinds[b?.kind ?? "?"] ?? 0) + 1;
  const kitBeats = beats.filter((b) => KIT_KINDS.includes(b?.kind)).length;
  return {
    beats: beats.length,
    words,
    minutes,
    kinds,
    kindsPerMinute: kindsPerMinute(beats),
    kitBeats,
    kitShare: beats.length ? kitBeats / beats.length : 0,
  };
}

/** @param {unknown} text */
function countWords(text) {
  return String(text ?? "").trim().split(/\s+/).filter(Boolean).length;
}

// ----------------------------------------------------------------------------------------------------- numbers
// A recording says "one hundred fourteen" and "nineteen forty"; the script writes 114 and 1940. The matcher
// turns both into the same tokens, so a scene still finds its beats when the voice says a number aloud.

const UNITS = /** @type {Record<string, number>} */ ({ zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 });
const TENS = /** @type {Record<string, number>} */ ({ twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 });
const SCALES = /** @type {Record<string, number>} */ ({ thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 });
const NUM = /^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|trillion|point)$/;

/**
 * The number a run of number words names, and where the run ends. "two point three million" -> 2300000,
 * "one hundred fourteen" -> 114, "nineteen forty" -> 1940.
 * @param {string[]} w @param {number} i
 */
function spokenRun(w, i) {
  let total = 0, current = 0, fracDigits = "", point = false, saw = false, words = 0;
  let j = i;
  for (; j < w.length; j += 1) {
    const t = w[j];
    if (/^\d[\d,]*$/.test(t)) {
      const n = Number(t.replace(/,/g, ""));
      if (!Number.isFinite(n)) break;
      saw = true; words += 1;
      if (point) fracDigits += String(n);
      else current = current === 0 ? n : current + n;
      continue;
    }
    if (t === "point") { if (!saw || point) break; point = true; continue; }
    if (t === "hundred") { if (!saw) break; current = (current || 1) * 100; continue; }
    if (t in SCALES) { if (!saw) break; total += (current + (fracDigits ? Number(`0.${fracDigits}`) : 0)) * SCALES[t]; current = 0; fracDigits = ""; point = false; continue; }
    if (t in TENS) {
      if (point) break;
      if (saw && words === 1 && current >= 10 && current < 100) current = current * 100 + TENS[t]; // "nineteen forty"
      else current += TENS[t];
      saw = true; words += 1; continue;
    }
    if (t in UNITS) {
      if (point) { fracDigits += String(UNITS[t]); saw = true; words += 1; continue; }
      // "nineteen forty": two spoken tens with no hundred between them are a year (1940).
      if (saw && words === 1 && current >= 10 && current < 100 && UNITS[t] >= 10 && UNITS[t] < 100) current = current * 100 + UNITS[t];
      else current += UNITS[t];
      saw = true; words += 1;
      continue;
    }
    break;
  }
  if (!saw) return null;
  const frac = fracDigits ? Number(`0.${fracDigits}`) : 0;
  return { text: String(total + current + frac), whole: Math.round(total + current + frac), hasFraction: frac > 0, next: j };
}

/**
 * A text as the tokens the matcher compares: lower case, punctuation gone, numbers in digits. "Nineteen
 * forty" -> 1940, "one hundred fourteen" -> 114, "two point three million" -> 2300000 (the same digits the
 * script writes).
 * @param {string} text
 * @returns {string[]}
 */
export function matchTokens(text) {
  const raw = String(text ?? "").toLowerCase().normalize("NFKC")
    .replace(/[’']s\b/g, "")
    .replace(/(\d)[,](?=\d{3}\b)/g, "$1")
    .replace(/[^\p{L}\p{N}.]+/gu, " ")
    .trim().split(/\s+/).filter(Boolean);
  /** @type {string[]} */
  const out = [];
    for (let i = 0; i < raw.length;) {
    const w = raw[i];
    if (/^\d/.test(w)) {
      let digits = w.replace(/^\.+|\.+$/g, "");
      const n = Number(digits.replace(/,/g, ""));
      const scale = raw[i + 1];
      // A written "2.3 million" is the same number the voice says: 2300000.
      if (Number.isFinite(n) && scale in SCALES) { out.push(String(Math.round(n * SCALES[/** @type {keyof typeof SCALES} */ (scale)]))); i += 2; continue; }
      out.push(digits);
      i += 1;
      continue;
    }
    if (NUM.test(w)) {
      const run = spokenRun(raw, i);
      if (run) { out.push(String(run.whole)); i = run.next; continue; }
    }
    out.push(w.replace(/^\.+|\.+$/g, ""));
    i += 1;
  }
  return out.filter(Boolean);
}

const STOP = new Set("a an the and or but of to in on at by for from with that this these those it its is are was were be been being we us our you your he she they them their his her not no can will shall have has had who which what when where how all any so as than then there here do did does about above across against along among around into onto over under upon through throughout toward towards up down out off near past since until via within without if because while whether yet nor just too also very much many most more less some such own same other another each every".split(" "));

/** The words that carry the meaning of a beat: no small words, no duplicates. @param {string} text */
export function contentTokens(text) {
  return [...new Set(matchTokens(text).filter((t) => !STOP.has(t) && t.length > 1))];
}

/**
 * How well a beat covers a scene: the share of the scene's content words the beat also has, plus the share of
 * the beat the scene has (a short beat inside a long scene still matches well).
 * @param {string[]} beatTokens @param {string[]} sceneTokens
 */
export function overlap(beatTokens, sceneTokens) {
  if (!beatTokens.length || !sceneTokens.length) return 0;
  const set = new Set(beatTokens);
  let hit = 0;
  for (const t of sceneTokens) if (set.has(t)) hit += 1;
  return (hit / sceneTokens.length) * 0.7 + (hit / beatTokens.length) * 0.3;
}

/**
 * Line the beats up with the recording's scenes. The recording's wording differs a little from the script
 * ("nine forty" for "nine-forty", a dropped clause), so the match is by content words and moves forward: a
 * scene takes the next one to four beats that cover it best, never a beat an earlier scene already used.
 * @param {{ sc: string, narration: string }[]} scenes
 * @param {any} script
 * @returns {{ sc: string, beats: number[], score: number }[]}
 */
export function matchBeats(scenes, script) {
  const beats = Array.isArray(script?.beats) ? script.beats : [];
  const beatTokens = beats.map((/** @type {any} */ b) => contentTokens(b?.text ?? ""));
  /** @type {{ sc: string, beats: number[], score: number }[]} */
  const out = [];
  let cursor = 0;
  /**
   * The best window of beats for a scene, searching [from, to).
   * @param {string[]} tokens @param {number} from @param {number} to @param {number} bias
   */
  const bestWindow = (tokens, from, to, bias) => {
    let best = { start: cursor, size: 0, score: 0 };
    for (let start = Math.max(0, from); start < Math.min(beats.length, to); start += 1) {
      for (let size = 1; size <= 4 && start + size <= beats.length; size += 1) {
        const window = beatTokens.slice(start, start + size).flat();
        const score = overlap(window, tokens);
        // The same window further from where the film was loses a little, so the beats stay in order.
        const penalty = Math.abs(start - bias) * 0.01 + (size - 1) * 0.005;
        if (score - penalty > best.score) best = { start, size, score: score - penalty };
      }
    }
    return best;
  };
  for (const scene of scenes) {
    const tokens = contentTokens(scene.narration ?? "");
    // A scene is 1 to 4 beats; look a little ahead when the recording merged or split a sentence.
    let best = bestWindow(tokens, cursor - 1, cursor + 5, cursor);
    // A recording that skips or re-orders a passage: the same scene can still find its beat further on.
    if (best.score < 0.28) {
      const wider = bestWindow(tokens, 0, beats.length, cursor);
      if (wider.score > best.score + 0.08) best = wider;
    }
    if (best.score >= 0.2 && best.size) {
      out.push({ sc: scene.sc, beats: Array.from({ length: best.size }, (_, k) => best.start + k), score: best.score });
      cursor = best.start + best.size;
    } else {
      out.push({ sc: scene.sc, beats: [], score: best.score });
    }
  }
  return out;
}

/** h:mm:ss.mmm, the form scene lines use for shot times. @param {number} t */
export function clockText(t) {
  const ms = Math.round(Math.max(0, t) * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return `${h}:${String(m).padStart(2, "0")}:${((ms % 60000) / 1000).toFixed(3).padStart(6, "0")}`;
}

/**
 * A beat as the shot text a scene line carries, and the TYPE the renderer needs.
 * - mechanism: an R1 card typed "diagram"; the words name the preset (well, cement, buckling).
 * - map: an R1 card that says "locator" with the place's coordinates; the timeline draws the geomap.
 * - datachart: an R1 card whose own text says FX-CHART, with the chart's words.
 * - callout: an R1 card typed "stat", its words carrying the number and its label.
 * - every other kind: an R2 (a named, dated picture) or R3 (illustrative footage) shot.
 * @param {any} beat
 * @param {{ title?: string }} [o]
 * @returns {{ text: string, type: string | null, kit: boolean }}
 */
export function shotForBeat(beat, o = {}) {
  const title = String(o.title ?? "the film");
  const quoted = (/** @type {unknown} */ s) => `"${String(s ?? "").replace(/"/g, "'").slice(0, 120)}"`;
  if (beat?.kind === "mechanism") {
    const g = beat.graphic?.data ?? beat.graphic ?? {};
    const steps = Array.isArray(g.steps) ? g.steps.slice(0, 3).join(", ") : "";
    const words = [g.title, steps].filter(Boolean).join(": ");
    return { text: `R1 diagram ${quoted(words || beat.show)}`, type: "diagram", kit: true };
  }
  if (beat?.kind === "map") {
    const g = beat.graphic?.data ?? beat.graphic ?? {};
    const lat = Number(g.lat), lon = Number(g.lon);
    const label = String(g.label ?? beat.show ?? title).replace(/"/g, "'");
    const at = Number.isFinite(lat) && Number.isFinite(lon) ? ` (${lat}, ${lon})` : "";
    return { text: `R1 locator ${quoted(label)}${at}`, type: null, kit: true };
  }
  if (beat?.kind === "datachart") {
    const g = beat.graphic?.data ?? beat.graphic ?? {};
    const bars = (Array.isArray(g.items) ? g.items : []).map((/** @type {any} */ it) => `${it.label} ${it.value}`).join(" · ");
    return { text: `R1 FX-CHART ${quoted(bars || beat.show)}`, type: null, kit: true };
  }
  if (beat?.kind === "callout") {
    const g = beat.graphic?.data ?? beat.graphic ?? {};
    const value = String(g.value ?? "").replace(/[^\d.]/g, "");
    const words = `${value} ${g.text ?? beat.show}`.trim();
    return { text: `R1 stat ${quoted(words)}`, type: "stat", kit: true };
  }
  const rung = beat?.kind === "archive-photo" || beat?.kind === "document" || beat?.kind === "person" ? "R2" : "R3";
  const label = beat?.kind === "location-now" ? "present-day view" : String(beat?.kind ?? "archive").replace(/-/g, " ");
  const show = String(beat?.show ?? "");
  // A show line already says what it is ("archive photograph: ..."); a plain one gets the kind's label.
  const prefixed = /^(archive|moving|a page|the place|the people|a locator|present-day)/i.test(show) ? show : `${label}: ${show}`;
  return { text: `${rung} ${prefixed}`.slice(0, 220), type: null, kit: false };
}

/** The searches a shot asks for, as an SRC group for one shot. @param {any} beat */
export function srcForBeat(beat) {
  const q = (Array.isArray(beat?.queries) ? beat.queries : []).map((/** @type {any} */ x) => String(x).replace(/"/g, "'")).slice(0, 6);
  return q.map((/** @type {string} */ one, /** @type {number} */ i) => `Q${i + 1} "${one}"`).join(" ");
}

/**
 * The fields for one scene line, when the scene matched beats: the scene is cut into one shot per beat, each
 * beat's own searches first. Times are proportional to the beats' word counts inside the scene.
 * @param {{ start: number, end: number }} scene
 * @param {any[]} beats
 * @param {{ title?: string }} [o]
 * @returns {{ SHOTS: string, SRC: string, TYPE: string, ANCHOR: string, LOOK: string }}
 */
export function sceneFields(scene, beats, o = {}) {
  const total = beats.reduce((n, b) => n + Math.max(1, countWords(b?.text)), 0) || 1;
  const span = Math.max(0.001, scene.end - scene.start);
  let at = scene.start;
  const shots = [];
  const groups = [];
  const types = [];
  for (const b of beats) {
    const start = at;
    const share = (Math.max(1, countWords(b?.text)) / total) * span;
    at = Math.min(scene.end, start + share);
    const shot = shotForBeat(b, o);
    shots.push(`${clockText(start)}-${clockText(at)} ${shot.text}`);
    groups.push(srcForBeat(b) || `Q1 "${String(b?.show ?? o.title ?? "archive")}"`);
    types.push(shot.type ?? "");
  }
  // A TYPE list holds one entry per shot; an empty slot is a picture shot, so trailing empties are trimmed.
  while (types.length && !types[types.length - 1]) types.pop();
  const look = beats.some((/** @type {any} */ b) => KIT_KINDS.includes(String(b?.kind)))
    ? "archival, slow push; the kit graphics drift"
    : "archival, slow push-in";
  return {
    SHOTS: shots.join("; "),
    SRC: groups.join("; "),
    TYPE: types.join("; "),
    ANCHOR: String(beats[0]?.show ?? o.title ?? "").slice(0, 120),
    LOOK: look,
  };
}

/** The topic a film is about, when a script's aliases name it. @param {any} script @param {string} text */
/**
 * Build a shot-script skeleton from a narration script. Pure: splits the text into beats
 * (one per sentence), fills the required fields with placeholders the research crew and
 * one free-brain pass will complete (queries, graphics). Validates with checkShotScript.
 * @param {any} o
 * @returns {any}
 */
export function scriptToShotScript(o) {
  o = o || {};
  const topic = String(o.topic ?? "").trim() || "untitled";
  const title = String(o.title ?? topic).trim();
  const sources = Array.isArray(o.sources) && o.sources.length ? o.sources : ["the film's own research crew"];
  const sentences = String(o.text ?? "").split(/(?<=[.!?])\s+/).map((/** @type {string} */ s) => s.trim()).filter((/** @type {string} */ s) => s.length > 3);
  const beats = sentences.map((s, i) => ({
    text: s,
    show: s.slice(0, 80),
    kind: "archive-photo",
    queries: [`${topic} ${i + 1}`, s.split(/\s+/).slice(0, 4).join(" "), `${topic} history ${i + 1}`],
    avoid: "modern stock imagery, re-enactment faces, TV or network logos, watermarks",
    sourceNote: "from the owner's draft narration",
  }));
  return { topic, title, sources, beats };
}

/** @param {any} script @param {any} text */
export function scriptNamesTopic(script, text) {
  const hay = String(text ?? "").toLowerCase();
  if (!hay) return false;
  const names = [script?.topic, script?.title, ...(Array.isArray(script?.aliases) ? script.aliases : [])].filter(Boolean).map((x) => String(x).toLowerCase());
  return names.some((n) => n.length >= 4 && hay.includes(n));
}

/** Every script that names this film's topic. @param {any[]} scripts @param {string} topic */
export function scriptsForTopic(scripts, topic) {
  return (Array.isArray(scripts) ? scripts : []).filter((s) => scriptNamesTopic(s, topic));
}

/**
 * Few-shot examples for the picture plan (V4), from the hand-written shot scripts of OTHER films (BIG-5 Part 2):
 * the model sees how a real line becomes what is seen and the archive searches, in the scene-line shape it must
 * answer in. Never the film's own script (that one already decides its scenes). Picks beats that name a concrete
 * archive item (R2), spread across the scripts. Pure.
 * @param {any[]} scripts @param {string} [topic] @param {number} [n]
 * @returns {{ input: string, output: string }[]}
 */
export function pictureFewShots(scripts, topic = "", n = 3) {
  const others = (Array.isArray(scripts) ? scripts : []).filter((s) => !topic || !scriptNamesTopic(s, topic));
  /** @type {{ input: string, output: string }[]} */
  const out = [];
  for (let round = 0; out.length < n && round < 6; round++) {
    for (const s of others) {
      if (out.length >= n) break;
      const beats = (Array.isArray(s?.beats) ? s.beats : []).filter((/** @type {any} */ b) => b?.text && b?.show && Array.isArray(b?.queries) && b.queries.length >= 2);
      const b = beats[round * 3];
      if (!b) continue;
      const real = /archive|photo|document|report|newspaper|newsreel|map|drawing|diagram/i.test(`${b.kind ?? ""} ${b.show}`);
      const qs = b.queries.slice(0, 2).map((/** @type {any} */ q, /** @type {number} */ i) => `Q${i + 1} "${String(q)}"`).join(" ");
      out.push({ input: String(b.text), output: `ANCHOR: ${b.show} | SHOTS: (1) ${real ? "R2" : "R3"} ${b.show} | SRC: ${qs}` });
    }
  }
  return out;
}
