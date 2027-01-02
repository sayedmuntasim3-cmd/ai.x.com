import { pressureWords, isPressure } from "./explain-scenes-pressure.mjs";
// Stage 3 of docs/ANIMATION-10-FINAL.md: one drawing built up over 12-60 seconds while the voice explains how a thing works or how it
// broke. Pure code, no model and no outside AI: the film's own words, with their times, decide which cut-away (render/explain-scenes.mjs)
// is drawn, what happens in it and when. Several shots share one drawing and one clock, so each cut is a new camera on the same scene.
import { SCENES } from "./explain-scenes.mjs";
import { wordSentences } from "../engine/src/screen-beats.mjs";
import { LAW, templateOf, isStill, overPicture } from "./film-laws.mjs";
import { keepSceneCuts } from "./visual-plan.mjs";
import { fitsForReal } from "../engine/src/ordered-pictures.mjs";

export const SEQUENCE = Object.freeze({
  template: "explainScene", least: 10, most: 60, actions: 3, replayActions: 2,
  /** Seconds of film between two explanations. */
  apart: 4.5,
  /** A sentence that says nothing drawable may stand inside an explanation ("Think of a pipe that freezes in winter."): so many, so long. */
  quietSentences: 6, quietSeconds: 21,
  /** With nothing new to show for this long, the film's own pictures come back `settle` seconds after the last change, until the next one. */
  hole: 9.5, settle: 4,
  shotLeast: 2.6, shotMost: 6.4, shotAim: 5.2, after: 30, keep: 1.2, perFilm: 0.3,
});
const CAN = /\b(?:can|could|may|might|would|if|whether|risk of|threatens? to|likely)\b/i;
const DENY = /\b(?:not|never|no|nobody|nothing|without|neither|nor|cannot)\b|n['’]t\b/i;
/** "Picture a heavy book standing on a table": until the voice names the real thing again, what is said is said of the book. */
const ANALOGY = /^(?:now,? )?(?:picture|imagine|think of|consider)\b(?! (?:the|this|that) )|\b(?:it is|it's|it was|is|was|just) like (?:a|an|the)\b/i;
/** The actions that finish a scene; a ship that has struck does not leave port again. */
const END = /^(?:falls|breach|burst|wave|fails|blow|vent|jet|hits)$/;
const LOOK_AHEAD = /\b(?:by the end of this film|you will (?:see|learn|understand)|in this film|coming up)\b/i;

/** What a sentence says of one scene: each action with the second of the word that says it. @param {any} s @param {any} scene */
export function actionsIn(s, scene) {
  if (/\?["”']?$/.test(s.text) || LOOK_AHEAD.test(s.text)) return [];
  const found = [];
  for (const [a, x] of Object.entries(scene.actions)) {
    const m = /** @type {any} */ (x).re.exec(s.text);
    if (!m) continue;
    // What is denied did not happen: a "not" just before the words, or among them, unless the action is itself the "not".
    const clause = s.text.slice(0, m.index).split(/[,;:]| but | and /).pop() ?? "";
    if (!/** @type {any} */ (x).neg && (DENY.test(clause) || DENY.test(m[0]))) continue;
    const maybe = CAN.test(`${clause} ${m[0]}`) || (/** @type {any} */ (x).fail && CAN.test(s.text.slice(0, m.index)));
    const end = m.index + m[0].length;
    // The change starts on the last heavy word of the phrase, not on its first small one.
    const w = s.words.filter((/** @type {any} */ k) => k.from < end && k.from + k.text.length > m.index);
    // An if-clause may precede a comma and govern several later verbs.
    // Keep a hypothetical well test visually distinct from an observed leak.
    const conditional = scene === SCENES.deepWell && (maybe || /\bif\b/i.test(s.text.slice(0, m.index)));
    const surface = a === "wet" && scene === SCENES.concreteSlab
      ? { rain: /soaked by rain/i.test(m[0]), standing: /sat|stood|pooled|collected|ponded|standing/i.test(m[0]) } : {};
    found.push({ a, ...surface, ...(conditional ? { conditional: true } : {}), at: (w[Math.floor(w.length / 2)] ?? s.words[0]).start, ...(maybe && /** @type {any} */ (x).fail ? { ghost: true } : {}) });
  }
  return found.sort((x, y) => x.at - y.at);
}

/** East is drawn on the right: the view is up the valley. The side the voice says went first is the side that goes. @param {string} text */
function valleyFacts(text) {
  const said = [...text.matchAll(/\b(east|west|north|south|left|right)(?:ern)? (?:side|end|bank|abutment)\b/gi)].map((m) => m[1].toLowerCase());
  const push = /\b(east|west|north|south|left|right)(?:ern)? (?:end|side)\b[^.]{0,40}\. (?:once )?that (?:end|side) (?:gave|broke|failed)/i.exec(text);
  const block = /\bblock broke (?:from|off) the (east|west|north|south|left|right)(?:ern)? (?:end|side)\b/i.exec(text);
  const pairs = /** @type {Record<string, [string, string]>} */ ({ east: ["west", "east"], west: ["west", "east"], north: ["south", "north"], south: ["south", "north"], left: ["left", "right"], right: ["left", "right"] });
  const first = (push?.[1] ?? block?.[1] ?? "").toLowerCase();
  const pair = pairs[first || said[0]];
  // The scene breaks its right end first; the other way round the whole picture is mirrored, with its labels.
  const flip = Boolean(pair && first && pair[0] === first);
  const name = (/** @type {string} */ k) => (said.includes(k) ? `${k[0].toUpperCase()}${k.slice(1)} side` : "");
  return { flip, sides: pair ? (flip ? [name(pair[1]), name(pair[0])] : [name(pair[0]), name(pair[1])]) : ["", ""], slide: /\b(?:old|ancient|huge)\b[^.]{0,20}\blandslide\b/i.test(text), ...(pair && !first ? { unsided: true } : {}) };
}

/** Cut an explanation into shots: at a sentence or an action where one stands near, never longer than the film's own law. @param {number} start @param {number} end @param {number[]} marks */
export function shotCuts(start, end, marks) {
  const cuts = [start];
  while (end - cuts[cuts.length - 1] > SEQUENCE.shotMost) {
    const at = cuts[cuts.length - 1], left = end - at;
    const hi = Math.min(at + SEQUENCE.shotMost, end - SEQUENCE.shotLeast), aim = left < 2 * SEQUENCE.shotAim ? at + left / 2 : at + SEQUENCE.shotAim;
    const near = marks.filter((m) => m >= at + SEQUENCE.shotLeast && m <= hi).sort((a, b) => Math.abs(a - aim) - Math.abs(b - aim))[0];
    cuts.push(near ?? Math.min(hi, aim));
  }
  return [...cuts, end];
}

/**
 * Every explanation the voice gives that a scene can draw, longest story first, none overlapping.
 * @param {any[]} words @param {{ topic?: string, never?: string[] }} [o]
 */
export function planSequences(words, o = {}) {
  const S = wordSentences(words);
  const whole = `${o.topic ?? ""} ${S.map((s) => s.text).join(" ")}`;
  /** @type {{ name: string, scene: any, told: any[][] }[]} */
  const read = [];
  for (const [name, scene] of Object.entries(SCENES)) {
    if (o.never?.includes(name) || o.never?.includes(SEQUENCE.template)) continue;
    // A dam scene belongs to a film about a dam, not to one that names a dam once.
    if ((whole.match(new RegExp(scene.about.source, "gi")) ?? []).length < 4) continue;
    // Which kind of dam, bridge or tank: said at least twice in the film, else the scene is not this film's.
    if (scene.film && (whole.match(new RegExp(scene.film.source, "gi")) ?? []).length < 2) continue;
    if (isPressure(name)) {
      // Questions and analogy are explicitly illustrated only for reviewed wording.
      const lines = S.map(pressureWords);
      const found = new Set(lines.flat().map(c => c.a));
      const reviewed = ["section","panel","climb","lining","hidden","layers","bottle","loss","rFloor","rCabin","rCall","rBlast","rBridge","rBoats","rGas","rGone","rHeli","rButton"].some(a => found.has(a));
      if (reviewed || ["push","weight","counter"].every(a => found.has(a))) {
        const generic = new Set(["push","weight","counter"]);
        read.push({ name, scene, told: lines.map(row => row.filter(c => scene.actions[c.a] && (reviewed || generic.has(c.a)))) });
      }
      continue;
    }
    let aside = false;
    const told = S.map((s) => {
      if (ANALOGY.test(s.text)) { aside = true; return []; }
      if (aside && !scene.about.test(s.text)) return [];
      aside = false;
      return actionsIn(s, scene);
    });
    read.push({ name, scene, told });
  }
  /** @type {any[]} */
  const out = [];
  const taken = (/** @type {any} */ s, name = "") => out.some((x) => {
    // Consecutive reels of one reviewed drawing are a single explanation.
    const gap = isPressure(name) && isPressure(x.scene) ? 0 : SEQUENCE.apart;
    return s.start < x.end + gap && x.start < s.end + gap;
  });
  const worth = (/** @type {any} */ q) => q.cues.length * 4 + (q.end - q.start) - q.holes.reduce((/** @type {number} */ n, /** @type {number[]} */ [a, b]) => n + b - a, 0) + (SCENES[q.scene].replay ? 40 : 0);
  // The best explanation first; the rest is read again without its sentences, so a neighbour starts a sentence later instead of being lost.
  for (;;) {
    const best = read.flatMap((r) => groups(S, r, o.topic ?? "", s => taken(s, r.name))).sort((a, b) => Number(isPressure(b.scene)) - Number(isPressure(a.scene)) || worth(b) - worth(a) || a.start - b.start)[0];
    if (!best) return out.sort((a, b) => a.start - b.start);
    out.push(best);
  }
}

/** The explanations one scene finds in the sentences no other has. @param {any[]} S @param {{ name: string, scene: any, told: any[][] }} r @param {string} topic @param {(s: any) => boolean} taken */
function groups(S, { name, scene, told }, topic, taken) {
  /** @type {any[]} */
  const all = [];
  for (let i = 0; i < S.length; i += 1) {
    if (!told[i].length || taken(S[i])) continue;
    let last = i, full = 0;
    for (let j = i + 1; j < S.length; j += 1) {
      if (S[j].end - S[i].start > SEQUENCE.most || taken(S[j])) { if (!taken(S[j])) full = j; break; }
      if (isPressure(name) && told[j].some(c => ["bottle", "loss", "seal", "hidden", "section", "climb"].includes(c.a))
          && S[last].end - S[i].start >= SEQUENCE.least) break;
      // Leave unrelated photographed passages to the film.
      if (isPressure(name) && name !== "pressureRig" && !told[j].length && !told[j+1]?.length) break;
      // After the end of the story a word about its beginning opens a new drawing: weight is not laid on a deck that has already fallen.
      if (told[j].length && told.slice(i, j).flat().some((c) => END.test(c.a) && !c.ghost) && told[j].every((/** @type {any} */ c) => !scene.actions[c.a].fail)) break;
      // An inspection changes viewpoint from the damage forming to how it can be found.
      if (told[j].some(c => c.a === "hidden" || c.a === "weaken") && told.slice(i, j).flat().some(c => c.a === "spall")) break;
      if (told[j].length) { last = j; continue; }
      if (j - last > SEQUENCE.quietSentences || S[j].end - S[last].end > SEQUENCE.quietSeconds) break;
    }
    // The time is up just before the story ends, and the end alone is too short to be a drawing of its own: begin one thing later, so that
    // the dam still opens ("The front began to slump. The top sank, ... and the dam opened": Buffalo Creek lost its last sentence).
    if (full) {
      const rest = [];
      for (let j = full, quiet = 0; j < S.length && quiet < 3; j += 1) { if (told[j].length) { rest.push(...told[j]); quiet = 0; } else quiet += 1; }
      if (rest.some((c) => END.test(c.a) && !c.ghost) && new Set(rest.map((c) => c.a)).size < SEQUENCE.actions && !told.slice(i, last + 1).flat().some((c) => END.test(c.a))) continue;
    }
    const text = S.slice(i, last + 1).map((s) => s.text).join(" ");
    /** @type {any[]} */
    const cues = [];
    for (const c of told.slice(i, last + 1).flat()) {
      const before = cues.find((x) => x.a === c.a);
      if (!before) cues.push({ ...c });
      // First "it can slide", later "it slid": from then on it is no longer a possibility.
      else if ((before.ghost || before.conditional) && !c.ghost && !c.conditional) {
        delete before.ghost; delete before.conditional;
        Object.assign(before, c);
      }
    }
    cues.sort((a, b) => a.at - b.at);
    // A drawing in which nothing new happens is a still picture: where the voice only repeats or adds what cannot be drawn, the film's own
    // pictures come back, until the next thing that happens (St Francis, 917 s: 40 s on "The wet rock weakens").
    /** @type {[number, number][]} */
    const holes = [];
    const lineOf = (/** @type {number} */ at) => S.slice(i, last + 1).findLast((s) => s.start <= at + 1e-6) ?? S[i];
    cues.slice(1).forEach((c, k) => {
      if (c.at - cues[k].at <= SEQUENCE.hole) return;
      const from = Math.min(Math.max(lineOf(cues[k].at).end, cues[k].at + SEQUENCE.settle), cues[k].at + SEQUENCE.shotMost), to = lineOf(c.at).start;
      if (to - from >= SEQUENCE.shotLeast) holes.push([from, to]);
    });
    const start = S[i].start, end = Math.min(S[last].end, Math.max(lineOf(cues[cues.length - 1].at).end, cues[cues.length - 1].at + SEQUENCE.settle));
    if (new Set(cues.map((c) => c.a)).size >= (scene.replay ? SEQUENCE.replayActions : SEQUENCE.actions) && end - start - holes.reduce((n, [a, b]) => n + b - a, 0) >= SEQUENCE.least && scene.about.test(`${topic} ${text}`)
        && (!scene.need || scene.need.test(text)) && (!scene.replay || cues.some((c) => scene.actions[c.a].fail && !c.ghost))) {
      const facts = name === "damAcrossValley" ? valleyFacts(text) : scene.facts ? { facts: scene.facts(`${topic} ${S.map((s) => s.text).join(" ")}`) } : {};
      // Which side went first is never guessed.
      if (!(/** @type {any} */ (facts).unsided)) all.push({ scene: name, start, end, holes, cues, marks: [...S.slice(i + 1, last + 1).map((s) => s.start), ...cues.map((c) => c.at - 0.15)], text, ...facts });
    }
    i = last;
  }
  return all;
}

/** The camera of each shot: the first one wide, then on what the voice has just said, a wide one at the end. @param {any} q @param {number[]} cuts */
export function cameras(q, cuts, visit = 0) {
  const scene = SCENES[q.scene], n = cuts.length - 1;
  return Array.from({ length: n }, (_, i) => {
    const from = cuts[i], to = cuts[i + 1];
    const c = [...q.cues].reverse().find((x) => x.at < to - 0.8);
    // A return opens on the named component. Only the lens changes: the
    // cue clock still controls every action, including hypothetical ones.
    if (visit && c) {
      const [x, y, zoom] = scene.actions[c.a].focus;
      // A general drawing carries its names near the edges: its second look comes closer only a little.
      const detail = Math.min(2.65, zoom * (q.general ? 1.07 : visit % 2 ? 1.22 : 1.09));
      return { from: from - q.start, to: to - q.start, x: q.flip ? 1600 - x : x, y, z: i % 2 ? Math.max(1, detail * .78) : detail };
    }
    const [fx, y, z] = c && i > 0 ? scene.actions[c.a].focus : [800, 450, 1];
    const x = q.flip ? 1600 - fx : fx;
    // Two shots on one action are two views of it, never the same framing twice.
    const before = i > 1 ? [...q.cues].reverse().find((k) => k.at < from - 0.8) : null;
    const wide = i === n - 1 && n > 2 && !(c && c.at > from);
    return { from: from - q.start, to: to - q.start, x: wide ? 800 : x, y: wide ? 450 : y, z: wide ? 1 : before && c && before.a === c.a ? Math.max(1, z * 0.76) : z };
  });
}

// `owner` marks the owner's own file. The licence text does not: "Share-alike licence: ... (owner's 28 Dec decision)" is a Commons picture.
/** A drawing of a bare number (a year, an hour, a crowd, a span) gives way to a real photograph that was matched to those words. */
const NUMBER_CARD = /^g(?:Date|Clock|People|Time)$/;
const matched = (/** @type {any} */ v) => v.still && fitsForReal(v) && Boolean(v.bankLine || v.eyes?.fits === true);
const plain = (/** @type {any} */ v) => !(v.coldOpen || v.chapterTitle || v.locked || v.owner || v.shotType === "title" || v.comment || v.graphic?.data?.cinema || v.graphic?.data?.failure || v.visualPlan && v.graphic?.template === "cinema");
const designed = (/** @type {any} */ v) => Boolean(v) && v.type !== "black" && Boolean(templateOf(v) || v.type === "card") && !isStill(v) && !overPicture(v);

/**
 * Put the explanations into a film's picture list. What the film made by itself gives way; the opening, a title, a chapter, the owner's own
 * and a filmed reconstruction do not: the explanation goes on after them, on the same clock.
 * @param {any[]} video not changed @param {any[]} sequences @param {{ fps?: number, duration?: number, requests?: any[], perFilm?: number }} [o]
 */
export function applySequences(video, sequences, o = {}) {
  const fps = o.fps ?? 30, frame = (/** @type {number} */ t) => Math.round(t * fps), snap = (/** @type {number} */ t) => frame(t) / fps;
  let out = video.map((v) => ({ ...v }));
  const duration = o.duration ?? Math.max(0, ...video.map((v) => Number(v.end) || 0));
  let room = duration * (o.perFilm ?? SEQUENCE.perFilm);
  /** @type {any[]} */ const placed = [];
  /** @type {any[]} */ const left = [];
  // Keep chronological sequence IDs but allocate scarce time to the
  // strongest narrated failure first. A conditional never wins a slot.
  const ranked = sequences.map((q, k) => {
    const live = q.cues.filter((/** @type {any} */ c) => !c.ghost && !c.conditional);
    const failures = live.filter((/** @type {any} */ c) => SCENES[q.scene]?.actions[c.a]?.fail);
    const seconds = q.end - q.start - q.holes.reduce((/** @type {number} */ n, /** @type {number[]} */ [a,b]) => n+b-a, 0);
    const score = q.start >= SEQUENCE.after && seconds >= 20 && seconds <= 60 && failures.length && live.length >= 4
      ? failures.length * 10 + live.length : 0;
    return { q, k, score };
  });
  const best = ranked.reduce((a,b) => b.score > (a?.score ?? 0) ? b : a, /** @type {typeof ranked[number] | undefined} */ (undefined));
  // A stored 3D shot of the failure is the best drawing there is: it takes its sentence first, and the prepared ones go round it.
  // The moment of failure comes before a cutaway of how the thing works.
  const stored = (/** @type {any} */ q) => (q.failure ? (String(q.failure.sequence).startsWith("cut-") ? 1 : 2) : 0);
  const order = [...ranked].sort((a, b) => stored(b.q) - stored(a.q) || Number(b === best) - Number(a === best));
  order.forEach(({ q: q0, k }) => {
    const skip = (/** @type {string} */ why) => left.push({ scene: q0.scene, at: q0.start, why });
    // Keep source footage on the lead-in to the next illustration, or return
    // to it once the last named action has had time to read. Never remove a cue.
    const reviewed = isPressure(q0.scene);
    const first = q0.cues[0]?.at ?? q0.start, last = q0.cues.at(-1)?.at ?? q0.end;
    const lead = reviewed && first - q0.start >= SEQUENCE.keep && q0.cues[0]?.a !== "climb" ? first : q0.start;
    const tail = reviewed && q0.cues[0]?.a !== "climb" && q0.end - last >= SEQUENCE.keep + 1.7 ? last + 1.7 : q0.end;
    const pad = reviewed ? 0 : 0.35;
    const q = { ...q0, start: snap(Math.max(lead, 0)), end: snap(Math.min(tail + pad, duration)) };
    // Preserve the original cue clock across the protected opening.
    if (q.start < SEQUENCE.after && (!isPressure(q.scene) || q.end <= SEQUENCE.after)) return skip("the film's opening");

    // The stretches of it that nothing protected stands in.
    /** @type {[number, number][]} */
    let free = [[Math.max(q.start, SEQUENCE.after), q.end]];
    const shown = q.end - free[0][0] - q.holes.reduce((/** @type {number} */ n, /** @type {number[]} */ [a, b]) => n + Math.max(0,Math.min(b,q.end)-Math.max(a,free[0][0])), 0);
    if (shown - 10 > room) return skip("enough explained in this film");
    const closed = [...q.holes.map((/** @type {number[]} */ [a, b]) => ({ start: snap(a), end: snap(b) })), ...out.filter((v) => !plain(v) || NUMBER_CARD.test(q.scene) && matched(v))];
    for (const v of closed) if (v.start < q.end && v.end > q.start) free = free.flatMap(([a, b]) => /** @type {[number, number][]} */ ([[a, Math.min(b, v.start)], [Math.max(a, v.end), b]]).filter(([x, y]) => y - x > 0 && (y <= v.start || x >= v.end || v.end <= a || v.start >= b)));
    free = free.filter(([a, b]) => b - a >= SEQUENCE.shotLeast);
    if (free.reduce((n, [a, b]) => n + b - a, 0) < Math.max(q.general ? SEQUENCE.shotLeast : SEQUENCE.least * 0.8, shown * 0.6)) return skip("a title or a filmed shot stands there");
    // A neighbour that starts between two frames keeps its own start: the cut goes to it, never to the frame beside it (a gap or an overlap).
    const edge = (/** @type {number} */ t) => free.flat().find((e) => Math.abs(e - t) < 1 / fps) ?? snap(t);
    const cuts = [...new Set([q.start, ...free.flatMap(([a, b]) => shotCuts(a, b, q.marks).map(edge)), q.end])].sort((a, b) => a - b);
    const shots = cameras(q, cuts, placed.filter(p => p.scene === q.scene && p.at < q.start).length), id = `EX${k + 1}`, span = q.end - q.start;
    const spec = { scene: q.scene, sequence: id, span, shots, cues: q.cues.map((/** @type {any} */ c) => ({ ...c, at: Math.max(0, c.at - q.start) })), ...(q.facts ?? {}), ...(q.sides ? { flip: q.flip, sides: q.sides, slide: q.slide } : {}), ...(q.failure ? { failure: q.failure } : {}) };
    const next = out.flatMap((v) => {
      /** @type {any[]} */
      let parts = [{ ...v }];
      for (const [a, b] of free) parts = parts.flatMap((p) => {
        if (p.end <= a + 1e-6 || p.start >= b - 1e-6) return [p];
        const piece = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ tail) => ({ ...p, id: tail ? `${p.id}-${tail}` : p.id, start: x, end: y, frames: frame(y) - frame(x), ...(p.type === "clip" && !p.still ? { sourceIn: (Number(p.sourceIn) || 0) + (x - p.start) * (Number(p.speed) || 1) } : {}), ...(x > p.start ? { transition: undefined } : {}) });
        return [...(a - p.start > 1e-6 ? [piece(p.start, a, "")] : []), ...(p.end - b > 1e-6 ? [piece(b, p.end, "after")] : [])];
      });
      return parts;
    });
    // A rest too short to be seen is given to the explanation's neighbour picture, or left out of the explanation when there is none.
    const cards = shots.map((s, i) => ({ s, i, from: edge(q.start + s.from), to: edge(q.start + s.to) })).filter(({ from, to }) => to > from && free.some(([a, b]) => from >= a - 1e-3 && to <= b + 1e-3)).map(({ i, from, to }) => {
      const host = out.find((v) => from >= v.start - 1e-3 && from < v.end) ?? out[0], data = { ...spec, offset: from - q.start };
      return { id: `${host.scene ?? host.id}-${id}-${i + 1}`, scene: host.scene, type: "card", shotType: "diagram", start: from, end: to, frames: frame(to) - frame(from), url: null, sourcePageUrl: null, licence: null,
        motion: "none", title: "", chip: "", text: "", said: q.text, style: "plain", visualPlan: true, sequence: id, filmTopic: host.filmTopic, graphic: { template: SEQUENCE.template, data, signature: `sequence:${id}:${i + 1}` } };
    });
    const tried = [...next, ...cards].filter((v) => v.frames === undefined || v.frames > 0).sort((a, b) => a.start - b.start);
    mendSlivers(tried, new Set(next.filter((v) => { const w = out.find((x) => v.start >= x.start - 1e-6 && v.end <= x.end + 1e-6); return w && v.end - v.start < w.end - w.start - 1e-3; })), fps);
    if (tooManyCards(tried, id)) return skip("next to other cards");
    out = tried;
    const seconds = cards.reduce((n, c) => n + c.end - c.start, 0);
    room -= seconds;
    for (const c of cards) o.requests?.push({ source: "sequence", index: k, template: SEQUENCE.template, seconds: c.end - c.start, at: c.start, id: c.id, data: structuredClone(c.graphic.data) });
    placed.push({ id, scene: q.scene, at: q.start, seconds, shots: cards.length, actions: q.cues.map((/** @type {any} */ c) => c.a + (c.ghost ? "?" : "")) });
  });
  keepSceneCuts(video, out);
  return { video: out, placed: placed.sort((a,b) => a.at-b.at), left };
}

/** Seconds a card of words needs to be read. */
const WORDS_READ = 2.5;

/** A picture left with under SEQUENCE.keep seconds beside an explanation gives them to the picture on its other side. @param {any[]} list @param {Set<any>} cut the shots this explanation cut shorter @param {number} fps */
function mendSlivers(list, cut, fps) {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const v = list[i];
    // The rest of a card of words is half a sentence nobody can read in time ("It expands. Think of a pipe that freezes", 1.3 s).
    const wordsRest = v.type === "card" && !v.graphic && cut.has(v);
    if (v.sequence || !plain(v) || v.end - v.start >= (wordsRest ? WORDS_READ : SEQUENCE.keep) || !(list[i - 1]?.sequence || list[i + 1]?.sequence)) continue;
    const beside = list[i - 1]?.sequence ? list[i + 1] : list[i - 1];
    if (!beside || beside.sequence || !plain(beside) || beside.type !== "clip" || (beside.end - beside.start) + (v.end - v.start) > 6) {
      if (!wordsRest) continue;
      // No picture to take it: the drawing holds that long.
      const held = list[i - 1]?.sequence ? list[i - 1] : list[i + 1];
      if (held === list[i - 1]) held.end = v.end; else { held.graphic.data.offset = Math.max(0, held.graphic.data.offset - (held.start - v.start)); held.start = v.start; }
      held.frames = Math.round(held.end * fps) - Math.round(held.start * fps);
      list.splice(i, 1);
      continue;
    }
    if (beside.start < v.start) beside.end = v.end; else { if (!beside.still) beside.sourceIn = Math.max(0, (Number(beside.sourceIn) || 0) - (beside.start - v.start) * (Number(beside.speed) || 1)); beside.start = v.start; }
    beside.frames = Math.round(beside.end * fps) - Math.round(beside.start * fps);
    list.splice(i, 1);
  }
}

/** Whether an explanation (one card to the eye) and the cards beside it make a longer run than the film law allows. @param {any[]} list @param {string} id */
function tooManyCards(list, id) {
  const a = list.findIndex((v) => v.sequence === id), b = list.findLastIndex((v) => v.sequence === id);
  let run = 1;
  for (let i = a - 1; designed(list[i]); i -= 1) run += 1;
  for (let i = b + 1; designed(list[i]); i += 1) run += 1;
  return run > LAW.cardRun;
}
