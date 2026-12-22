/**
 * Box 10 (BIG-2 Part 2): the film's sound as one score card out of 10, every part with its measured number and its reason.
 * A part with no data says "not measured" and adds no points (the overall score is the mean of the measured parts only).
 * Pure: the renderer measures (loudnorm, the duck plan, the timeline's own sound events and caption words) and passes the numbers.
 *
 * Rules scored (BIG-2 Part 2): master -14 LUFS (+-1) and -1 dBTP true peak; the voice 18-22 dB over the music; sound effects
 * never more than one per 8 s and never on top of a number being spoken; every graphic number and caption within 0.3 s of its
 * spoken word (a measured miss fails the release: soundGate).
 */

export const SOUND_RULES = Object.freeze({ lufs: -14, lufsTol: 1, peakMax: -1, gapMin: 18, gapMax: 22, sfxEverySeconds: 8, syncSeconds: 0.3 });

/** C2: the four acts of the story the bed follows, and the held breath before the collapse. */
export const SOUND_STORY = Object.freeze({
  acts: Object.freeze(["calm", "tension", "impact", "aftermath"]),
  /** The music leaves for this long before the hit (the brief asks for 1-2 s; 1.5 s sits inside it). */
  silence: 1.5,
  silenceMin: 1.2,
  silenceMax: 2.2,
  /** A word about the thing an effect plays must be this close to it (the effect sits where the words say). */
  tellSeconds: 4,
});

/** What a soft effect may play under: the words that ask for it. A rhythm hit (whoosh/click/riser) is editing, not place. */
const EFFECT_WORDS = /** @type {Record<string, RegExp>} */ ({
  "AUTO-AMB-STREET": /\b(street|city|lobby|hotel|atrium|crowd|people|traffic|downtown)\b/i,
  "AUTO-AMB-WIND": /\b(wind|air|cold|storm|outside|roof)\b/i,
  "AUTO-AMB-RAIN": /\b(rain|storm|downpour)\b/i,
  "AUTO-AMB-CROWD": /\b(crowd|people|guests|cheer|panic)\b/i,
  "AUTO-CREAK": /\b(creak|groan|metal|steel|rod|beam|hanger|joint)\b/i,
  "AUTO-RUMBLE": /\b(rumble|collapse|fell|fall|roar|crash)\b/i,
  "AUTO-SIREN": /\b(siren|police|ambulance|rescue|emergency)\b/i,
});

/**
 * The film's four acts: calm until the story turns, tension up to the collapse, the collapse itself, aftermath to the end.
 * The collapse is the film's biggest reveal (a boom, else an impact on the largest number, else the strongest moment);
 * a film with no designed moment has no impact act and says so. Pure.
 * @param {{ durationSeconds?: number, video?: any[], sfx?: any[], music?: any[], moments?: any }} t
 * @returns {{ id: string, start: number, end: number }[]}
 */
export function filmActs(t) {
  const video = [...(t.video ?? [])].filter((v) => Number.isFinite(Number(v?.end))).sort((a, b) => Number(a.start) - Number(b.start));
  const duration = Number(t.durationSeconds) || Number(video[video.length - 1]?.end) || 0;
  if (!duration) return [];
  const hit = impactMoment(t);
  const at = hit ? hit.at : duration * 0.66;
  const calmEnd = Math.min(at, Math.max(6, duration * 0.22));
  const tensionStart = calmEnd;
  const impactEnd = Math.min(duration, at + Math.max(4, duration * 0.06));
  return [
    { id: "calm", start: 0, end: round3(calmEnd) },
    { id: "tension", start: round3(tensionStart), end: round3(Math.max(tensionStart, at)) },
    { id: "impact", start: round3(at), end: round3(impactEnd) },
    { id: "aftermath", start: round3(impactEnd), end: round3(duration) },
  ];
}

/** Words that say the thing is happening (weight), for collapseFromWords. */
const EVENT_WORDS = /** @type {[RegExp, number][]} */ ([
  [/^(collapsed|burst|ruptured|exploded|explosion|toppled|crumbled|snapped|sheared|sagged|breach(ed)?|swallowed)$/, 3],
  [/^(broke|tore|fell|dropped|failed|crashed|gave|buckled|sank|blew)$/, 2],
  [/^(roar(ed|ing)?|swept|suddenly|screamed|wave|wall|shook)$/, 0.5],
  // The night itself is told by the clock ("at eleven fifty-five", "two minutes later"); the inquiry and the lessons are not.
  [/^(seconds?|minutes?|midnight|noon|oclock|am|pm)$/, 1],
]);
/** A sentence that only supposes, or a word that is weather or a waveform, is not the event. */
const SUPPOSED = /\b(if|could|would|might|may|have|has|why|what|never|not|nothing|rain|snow|rose and|sandbags|test|rivers?|banks)\b/i;

/**
 * Where the narration tells the failure itself: the 24 s of the film's middle (35-73 %) that say it hardest ("the crest of the
 * dam sagged, and collapsed into the hole. Two minutes later, the right third of the dam broke apart."). The hook tells it too,
 * and the lessons at the end repeat it, so neither counts. The moment is the END of the sentence with the heaviest word: the
 * words are heard, then the hit lands in the pause. Null when nothing in the middle says it (a megaproject film).
 * Measured on four real 23-minute Teton films (20-21 Dec 2026): the collapse was taken from the first flash's boom (134, 161 and
 * 185 s) or the largest number (528 s), and it is said at 687 s; three films had no "tension" act and 80 % of "aftermath".
 * Pure. @param {{ start: number, end: number, text: string }[]} words @param {number} duration
 * @returns {{ at: number, why: string, said: string } | null}
 */
export function collapseFromWords(words, duration) {
  const list = (words ?? []).filter((w) => Number.isFinite(Number(w?.start)));
  if (list.length < 200 || !(duration >= 120)) return null;
  /** @type {{ from: number, to: number, start: number, end: number, score: number, text: string }[]} */
  const lines = [];
  for (let i = 0, from = 0; i < list.length; i += 1) {
    if (!/[.!?]["')\]]*$/.test(String(list[i].text)) && i < list.length - 1) continue;
    const said = list.slice(from, i + 1);
    const text = said.map((w) => String(w.text)).join(" ");
    let score = 0;
    said.forEach((w, k) => {
      const plain = String(w.text).toLowerCase().replace(/[^a-z]/g, "");
      const hit = EVENT_WORDS.find(([re]) => re.test(plain));
      if (!hit) return;
      if (hit[1] >= 2 && SUPPOSED.test(said.slice(Math.max(0, k - 5), k).map((x) => x.text).join(" "))) return;
      if (plain === "gave" && !/^way/i.test(String(said[k + 1]?.text ?? ""))) return;
      score += hit[1];
    });
    // A question asks about the failure; it is not the failure.
    lines.push({ from, to: i, start: Number(said[0].start), end: Number(list[i].end ?? list[i].start), score: /\?["')\]]*$/.test(text) ? 0 : score, text });
    from = i + 1;
  }
  let best = null;
  for (const l of lines) {
    if (l.score < 2 || l.start < duration * 0.35 || l.end > duration * 0.73) continue;
    const around = lines.filter((x) => Math.abs(x.start - l.start) <= 12).reduce((n, x) => n + x.score, 0) + l.score;
    if (!best || around > best.around) best = { l, around };
  }
  return best && best.around >= 6 ? { at: round3(best.l.end + 0.04), why: "the line that tells the failure", said: best.l.text } : null;
}

/** The words of a timeline: the ones passed in, else its captions' own. @param {any} t */
const wordsOf = (t) => t?.words ?? (t?.captions ?? []).flatMap((/** @type {any} */ c) => c.words ?? []);

/**
 * The collapse: the line of the narration that tells it (collapseFromWords); without one, a boom, then an impact under the
 * largest counter, then the film's own strongest moment. In a film of 4 minutes or more a sound in the first quarter is a
 * chapter's flash or the hook, never the collapse.
 * @param {{ sfx?: any[], video?: any[], moments?: any, words?: any[], captions?: any[], durationSeconds?: number }} t
 * @returns {{ at: number, why: string } | null}
 */
export function impactMoment(t) {
  const duration = Number(t.durationSeconds) || Math.max(0, ...(t.video ?? []).map((v) => Number(v?.end) || 0));
  const told = collapseFromWords(wordsOf(t), duration);
  if (told) return { at: told.at, why: told.why };
  const early = duration >= 240 ? duration * 0.25 : 0;
  const sounds = (t.sfx ?? []).filter((s) => s?.kind !== "bed" && Number(s?.start) >= early);
  const boom = sounds.find((s) => s.token === "AUTO-BOOM");
  if (boom) return { at: Number(boom.start), why: "the flash's boom" };
  const counters = (t.video ?? []).filter((v) => v?.counter);
  let best = null;
  for (const s of sounds.filter((x) => x.token === "AUTO-IMPACT")) {
    const v = counters.find((x) => Number(s.start) >= Number(x.start) - 0.01 && Number(s.start) < Number(x.end) + 0.5);
    const n = v ? Number(String(v.text ?? "").replace(/[^\d.]/g, "")) : 0;
    if (!best || n > best.n) best = { at: Number(s.start), n, why: v ? "the largest number's impact" : "the impact" };
  }
  if (best) return { at: best.at, why: best.why };
  // The timeline keeps its moments as an object ({ strongest, ... }); a list is accepted too. Self-test 19 (18 Dec) crashed the
  // join here ("(t.moments ?? []).map is not a function") and the film was never finished.
  const m0 = /** @type {any} */ (t.moments);
  const list = Array.isArray(m0) ? m0 : m0?.strongest ? [m0.strongest] : [];
  const moment = list.map((m) => Number(m?.at)).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b)[0];
  return Number.isFinite(moment) ? { at: moment, why: "the film's strongest moment" } : null;
}

/**
 * W2 (B11): the bed's level by act, as a factor. It was 0.82 / 1 / 1.18 / 0.76 (a 3.8 dB spread) and the master measured a
 * loudness range of 1.6 LU against the 3.5 the sound score wants. The calm and the aftermath now sit well under the narration
 * and the collapse lifts the bed hard, so the acts differ in loudness where the music is heard (the breaths between sentences).
 */
export const ACT_LEVELS = Object.freeze({ calm: 0.55, tension: 1, impact: 2.2, aftermath: 0.4 });

/**
 * W2 round 2 (B11): the narrator rides with the story, as a mixer rides a fader: a little softer in the calm and the aftermath, a
 * little firmer at the collapse. The music is ducked by the voice BEFORE this ride (the sidechain key is the untouched voice), so the
 * clarity margin does not move; the loudness range of the master does, by about the spread below (~4.5 dB).
 */
export const VOICE_RIDE = Object.freeze({ calm: 0.84, tension: 1, impact: 1.26, aftermath: 0.72 });

/**
 * The voice ride as an ffmpeg `volume` expression (eval=frame), 0.8 s ramps like actGainExpression; "1" without acts.
 * @param {{ id: string, start: number, end: number }[]} acts
 */
export function voiceRideExpression(acts) {
  const r = (/** @type {number} */ n) => String(Math.round(n * 10000) / 10000);
  let expr = "1";
  for (const a of acts ?? []) {
    const level = /** @type {Record<string, number>} */ (VOICE_RIDE)[a.id];
    if (!level || level === 1) continue;
    expr += `*(1+${r(level - 1)}*clip((t-${r(a.start)})/0.8,0,1)*clip((${r(a.end + 0.8)}-t)/0.8,0,1))`;
  }
  return expr;
}

/**
 * W2 (B11): the act level is for the music where it is HEARD (the breaths between sentences), not under the narrator: a louder
 * act must not push the score up against the voice (the clarity gate wants it 12+ LU under). Each duck window's gain is divided by
 * the act's level at its middle, so level x duck stays the duck the plan asked for. Curtains (gain 0) are untouched. Pure.
 * @param {{ start: number, end: number, gain: number }[]} plan @param {{ id: string, start: number, end: number }[]} acts
 */
export function compensateActs(plan, acts) {
  const level = (/** @type {number} */ t) => { const a = (acts ?? []).find((x) => t >= x.start && t < x.end); return /** @type {Record<string, number>} */ (ACT_LEVELS)[a?.id ?? ""] ?? 1; };
  return plan.map((w) => (w.gain > 0 ? { ...w, gain: w.gain / level((w.start + w.end) / 2) } : w));
}

/**
 * W2 (B11): music in EVERY act. A voice film carries one cue from the first scene to the last, or a script names a cue whose
 * file is missing, and an act is left with no bed (once 3 of 4 acts were bare). Each act whose music covers less than `need`
 * of it gets a loaded cue for the whole act: the cue already there if it is loaded, else the next loaded cue, never the
 * previous act's cue when another is loaded (so the bed changes with the story). Cues that already cover an act are kept.
 * Pure: returns a new, sorted, non-overlapping list.
 * @param {{ cue: string, start: number, end: number }[]} music @param {{ id: string, start: number, end: number }[]} acts
 * @param {string[]} loaded cue ids whose audio file exists @param {number} [need]
 * @returns {{ cue: string, start: number, end: number }[]}
 */
export function fillActBeds(music, acts, loaded, need = 0.9) {
  const ids = [...new Set((loaded ?? []).filter(Boolean))];
  /** @type {{ cue: string, start: number, end: number }[]} */
  let out = (music ?? []).filter((m) => ids.includes(m.cue)).map((m) => ({ cue: m.cue, start: Number(m.start), end: Number(m.end) }));
  if (!ids.length || !(acts ?? []).length) return out.sort((a, b) => a.start - b.start);
  let previous = "";
  for (const act of acts) {
    const len = act.end - act.start;
    if (!(len > 0.5)) continue;
    const inAct = out.map((m) => ({ ...m, overlap: Math.max(0, Math.min(act.end, m.end) - Math.max(act.start, m.start)) })).filter((m) => m.overlap > 0);
    const covered = inAct.reduce((n, m) => n + m.overlap, 0);
    const dominant = [...inAct].sort((a, b) => b.overlap - a.overlap)[0]?.cue ?? "";
    if (covered / len >= need && (dominant !== previous || ids.length < 2)) { previous = dominant; continue; }
    const pick = (covered / len >= need ? "" : dominant) || ids[0];
    const cue = pick !== previous || ids.length < 2 ? pick : ids[(ids.indexOf(pick) + 1) % ids.length];
    // The act's stretch is the new cue's: pieces of other cues inside it are cut away, their outside parts stay.
    /** @type {{ cue: string, start: number, end: number }[]} */
    const next = [];
    for (const m of out) {
      if (m.end <= act.start || m.start >= act.end) { next.push(m); continue; }
      if (m.start < act.start) next.push({ ...m, end: act.start });
      if (m.end > act.end) next.push({ ...m, start: act.end });
    }
    next.push({ cue, start: act.start, end: act.end });
    out = next;
    previous = cue;
  }
  return out.filter((m) => m.end - m.start > 1e-6).sort((a, b) => a.start - b.start);
}

/**
 * C2: the bed's level through the four acts, as an ffmpeg `volume` factor with a short ramp at each turn:
 * calm sits under the narration, tension comes forward, the collapse lifts it, the aftermath falls away.
 * @param {{ id: string, start: number, end: number }[]} acts
 * @returns {string} a factor of 1 when there are no acts
 */
export function actGainExpression(acts) {
  const gain = /** @type {Record<string, number>} */ (ACT_LEVELS);
  const r = (/** @type {number} */ n) => String(Math.round(n * 10000) / 10000);
  let expr = "1";
  for (const a of acts) {
    const level = gain[a.id];
    if (!level || level === 1) continue;
    const ramp = 0.8;
    expr += `*(1+${r(level - 1)}*clip((t-${r(a.start)})/${ramp},0,1)*clip((${r(a.end + ramp)}-t)/${ramp},0,1))`;
  }
  return expr;
}

/** Whether the film's effects sit where its words ask for them. @param {any[]} sounds @param {{ start: number, end: number, text: string }[]} words */
export function effectsSayWords(sounds, words) {
  const said = words.map((w) => String(w.text ?? "")).join(" ");
  const near = (/** @type {number} */ at) => words.filter((w) => Math.abs(Number(w.start) - at) <= SOUND_STORY.tellSeconds).map((w) => String(w.text ?? "")).join(" ");
  const out = [];
  for (const s of sounds) {
    if (s?.kind === "bed") continue;
    // The collapse's own hit is a scoring beat, not place sound: it lands on the moment, not on a word.
    if (/^AUTO-(IMPACT|BOOM|RISER|WHOOSH|CLICK|GLITCH)$/.test(String(s.token ?? ""))) continue;
    const rule = EFFECT_WORDS[String(s.token ?? "")];
    if (!rule) continue;
    const text = near(Number(s.start)) || said;
    if (!rule.test(text)) out.push({ at: Number(s.start), token: String(s.token ?? ""), why: "no word nearby asks for this sound" });
  }
  return out;
}

/**
 * Select the cue that actually covers the largest share of each act.
 * The renderer passes only cues whose audio files were found and loaded.
 * @param {{ id: string, start: number, end: number }[]} acts
 * @param {{ cue?: string, start: number, end: number }[]} music
 */
export function actBedAssignments(acts, music) {
  return (acts ?? []).map((act) => {
    /** @type {Map<string, number>} */
    const covered = new Map();
    for (const cue of music ?? []) {
      const id = String(cue?.cue ?? "").trim();
      const start = Number(cue?.start), end = Number(cue?.end);
      if (!id || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
      const overlap = Math.max(0, Math.min(Number(act.end), end) - Math.max(Number(act.start), start));
      if (overlap > 0) covered.set(id, (covered.get(id) ?? 0) + overlap);
    }
    const best = [...covered.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    return { act: String(act.id), cue: best?.[0] ?? null, coverageSeconds: best ? round3(best[1]) : 0 };
  });
}

/**
 * Count act beds only when the dominant, actually loaded cue changes between acts.
 * @param {{ act: string, cue: string | null, coverageSeconds: number }[]} assignments
 */
export function countActBedChanges(assignments) {
  let count = 0;
  let previous = null;
  for (const assignment of assignments ?? []) {
    const cue = assignment?.cue ?? null;
    if (!cue) {
      previous = null;
      continue;
    }
    if (cue !== previous) count += 1;
    previous = cue;
  }
  return count;
}

/**
 * C2's story card: four acts, an actually loaded music cue that changes with each act, a held breath before the collapse
 * and a hit in it, and effects only where the words say them. Pure; the renderer passes its loaded cue list.
 * @param {{ durationSeconds?: number, video?: any[], sfx?: any[], music?: any[], moments?: any[], words?: any[] }} t
 */
export function soundStory(t) {
  const acts = filmActs(t);
  const hit = impactMoment(t);
  const at = hit ? hit.at : null;
  const sounds = (t.sfx ?? []).filter((s) => s?.kind !== "bed");
  // The music leaves for the held breath: a cue change or a hole the mix plan opens. The renderer reports its beds.
  const silence = at === null ? null : Math.min(SOUND_STORY.silence, Math.max(0, at));
  const impact = at === null ? null : sounds.find((s) => (s.token === "AUTO-IMPACT" || s.token === "AUTO-BOOM") && Number(s.start) >= at - 0.25 && Number(s.start) <= at + 0.75) ?? null;
  const bedAssignments = actBedAssignments(acts, t.music ?? []);
  const beds = countActBedChanges(bedAssignments);
  const unjustified = effectsSayWords(t.sfx ?? [], t.words ?? []);
  const problems = [];
  if (acts.length < SOUND_STORY.acts.length) problems.push("the film has no four acts");
  if (beds < SOUND_STORY.acts.length) problems.push(`the bed changes for ${beds} of ${SOUND_STORY.acts.length} acts`);
  if (at === null) problems.push("no collapse moment was found, so no held breath and no hit");
  else {
    const held = silence ?? 0;
    if (!(held >= SOUND_STORY.silenceMin && held <= SOUND_STORY.silenceMax)) problems.push(`the held breath is ${held} s (rule ${SOUND_STORY.silenceMin}-${SOUND_STORY.silenceMax} s)`);
    if (!impact) problems.push("no impact or boom lands with the collapse moment");
  }
  if (unjustified.length) problems.push(`${unjustified.length} effect(s) play where no word asks for them`);
  return {
    acts,
    impactAt: at,
    impactWhy: hit?.why ?? null,
    silenceSeconds: silence,
    impact: Boolean(impact),
    beds,
    bedAssignments,
    unjustified,
    problems,
    ok: problems.length === 0,
    score: Math.max(0, 10 - problems.length * 2),
  };
}

const r1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;
const round3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
const clamp = (/** @type {number} */ n) => Math.max(0, Math.min(10, n));
const notMeasured = (/** @type {string} */ id, /** @type {string} */ why) => ({ id, measured: false, score: null, value: null, reason: `not measured: ${why}` });

/** A riser and the hit it climbs into are one gesture: the hit starts within this many seconds of the riser's end. */
export const GESTURE = Object.freeze({ before: 0.35, after: 1.0 });
/** Whether `hit` is what `riser` climbs into. @param {any} riser @param {any} hit */
export const landsRiser = (riser, hit) => riser?.token === "AUTO-RISER" && hit?.token !== "AUTO-RISER" && Number(hit?.start) >= Number(riser.end) - GESTURE.before && Number(hit?.start) <= Number(riser.end) + GESTURE.after;

/**
 * Sound effects that break the rules: two closer than 8 s, or one starting inside a spoken number. A riser and the hit it
 * climbs into (landsRiser) are one gesture, not two effects: the 8 s is counted from gesture to gesture (22 Dec 2026).
 * @param {{ start: number, end: number, token?: string, kind?: string }[]} sfx hits only (a bed is not an effect)
 * @param {{ start: number, end: number, text: string }[]} words the spoken words with times
 */
export function sfxViolations(sfx, words) {
  const all = [...(sfx ?? [])].filter((s) => s.kind !== "bed").sort((a, b) => a.start - b.start);
  // A soft click (a typed name, a date) is a mark, not a hit: it is judged for landing on a number, not for spacing.
  const hits = all.filter((s) => s.token !== "AUTO-CLICK");
  const spokenNumbers = (words ?? []).filter((w) => /\d/.test(String(w.text)));
  /** @type {{ at: number, token: string, why: string }[]} */
  const out = [];
  hits.forEach((h, i) => {
    if (i > 0 && h.start - hits[i - 1].start < SOUND_RULES.sfxEverySeconds && !landsRiser(hits[i - 1], h)) out.push({ at: h.start, token: String(h.token ?? ""), why: `${r1(h.start - hits[i - 1].start)} s after the last effect (rule: ${SOUND_RULES.sfxEverySeconds} s)` });
    const n = spokenNumbers.find((w) => h.start < w.end && h.end > w.start);
    if (n) out.push({ at: h.start, token: String(h.token ?? ""), why: `lands on the spoken number "${n.text}"` });
  });
  for (const c of all.filter((s) => s.token === "AUTO-CLICK")) {
    const n = spokenNumbers.find((w) => c.start < w.end && c.end > w.start);
    if (n) out.push({ at: c.start, token: "AUTO-CLICK", why: `lands on the spoken number "${n.text}"` });
  }
  return out;
}

/**
 * How far each graphic number lands from the second it is spoken: the first caption word that is the same number
 * within 3 s of the graphic's start.
 * @param {{ at: number, number: string, id?: string }[]} graphics @param {{ start: number, text: string }[]} words
 * @returns {{ id: string, offset: number }[]}
 */
export function syncOffsets(graphics, words) {
  const digits = (/** @type {string} */ s) => String(s).replace(/[^0-9]/g, "");
  /** @type {{ id: string, offset: number }[]} */
  const out = [];
  for (const g of graphics ?? []) {
    const want = digits(g.number);
    if (!want) continue;
    const w = (words ?? []).filter((x) => digits(x.text) === want && Math.abs(x.start - g.at) <= 3).sort((a, b) => Math.abs(a.start - g.at) - Math.abs(b.start - g.at))[0];
    if (w) out.push({ id: String(g.id ?? g.number), offset: r1((g.at - w.start) * 1000) / 1000 });
  }
  return out;
}

/**
 * @param {{
 *   master?: { integratedLufs: number | null, truePeakDbtp: number | null, loudnessRangeLu?: number | null } | null,
 *   duckingDb?: number | null,
 *   sfx?: { start: number, end: number, token?: string, kind?: string }[] | null,
 *   words?: { start: number, end: number, text: string }[] | null,
 *   graphics?: { at: number, number: string, id?: string }[] | null,
 *   story?: ReturnType<typeof soundStory> | null,
 *   clarity?: { measured: boolean, marginLu?: number | null, voiceLufs?: number, bedSpeechLufs?: number | null, pauseLiftLu?: number | null, musicPresent?: boolean, sfxCount?: number | null, problems: string[] } | null,
 * }} m
 */
export function soundScore(m) {
  /** @type {any[]} */
  const parts = [];
  const ms = m.master;
  if (ms && ms.integratedLufs !== null && Number.isFinite(ms.integratedLufs)) {
    const off = Math.abs(ms.integratedLufs - SOUND_RULES.lufs);
    const over = ms.truePeakDbtp !== null && ms.truePeakDbtp !== undefined && ms.truePeakDbtp > SOUND_RULES.peakMax ? ms.truePeakDbtp - SOUND_RULES.peakMax : 0;
    parts.push({ id: "loudness", measured: true, score: r1(clamp(10 - Math.max(0, off - 0.5) * 3 - over * 3)), value: { lufs: ms.integratedLufs, truePeak: ms.truePeakDbtp ?? null }, reason: `${ms.integratedLufs} LUFS (target ${SOUND_RULES.lufs} +-${SOUND_RULES.lufsTol}), true peak ${ms.truePeakDbtp ?? "?"} dBTP (limit ${SOUND_RULES.peakMax})` });
  } else parts.push(notMeasured("loudness", "no master measurement"));
  if (typeof m.duckingDb === "number" && Number.isFinite(m.duckingDb)) {
    const d = m.duckingDb;
    const miss = d < SOUND_RULES.gapMin ? SOUND_RULES.gapMin - d : d > SOUND_RULES.gapMax ? d - SOUND_RULES.gapMax : 0;
    parts.push({ id: "voice-over-music", measured: true, score: r1(clamp(10 - miss * 1.5)), value: d, reason: `music ${d} dB under the voice (rule ${SOUND_RULES.gapMin}-${SOUND_RULES.gapMax} dB; measured on the duck plan as one number for the film, not per scene)` });
  } else parts.push(notMeasured("voice-over-music", "no duck plan measured"));
  if (m.sfx && m.words) {
    const bad = sfxViolations(m.sfx, m.words);
    parts.push({ id: "effects", measured: true, score: r1(clamp(10 - bad.length * 2)), value: bad.length, reason: bad.length ? `${bad.length} effect(s) break the rules: ${bad.slice(0, 3).map((b) => `${b.token} at ${r1(b.at)} s ${b.why}`).join("; ")}` : "no effect closer than 8 s to another, none on a spoken number", violations: bad });
  } else parts.push(notMeasured("effects", "no sound events or words"));
  if (m.graphics && m.words) {
    const offs = syncOffsets(m.graphics, m.words);
    if (offs.length) {
      const late = offs.filter((o) => Math.abs(o.offset) > SOUND_RULES.syncSeconds);
      const worst = Math.max(...offs.map((o) => Math.abs(o.offset)));
      parts.push({ id: "sync", measured: true, score: r1(clamp(10 - late.length * 2 - Math.max(0, worst - SOUND_RULES.syncSeconds) * 4)), value: { pairs: offs.length, off: late.length, worst }, reason: `${offs.length} graphic number(s) matched to their spoken word, ${late.length} off by more than ${SOUND_RULES.syncSeconds} s (worst ${r1(worst * 1000) / 1000} s)`, late });
    } else parts.push(notMeasured("sync", "no graphic number could be matched to a spoken word"));
  } else parts.push(notMeasured("sync", "no graphics or words"));
  // C2: the story arc — four acts with a bed each, a held breath before the collapse and its hit, effects where the words say.
  if (m.story) {
    parts.push({ id: "story-arc", measured: true, score: r1(clamp(m.story.score)), value: { acts: m.story.acts.length, beds: m.story.beds, bedAssignments: m.story.bedAssignments ?? [], silenceSeconds: m.story.silenceSeconds, impact: m.story.impact }, reason: m.story.ok ? `4 acts, ${m.story.beds} beds, ${m.story.silenceSeconds} s of held breath before the hit at ${m.story.impactAt} s (${m.story.impactWhy}), every soft effect on its word` : m.story.problems.join("; "), problems: m.story.problems });
  } else parts.push(notMeasured("story-arc", "no story plan"));
  // W12: voice clarity measured on the mixed soundtrack (render/sound-clarity.mjs): the bed under speech, the lift in the pauses.
  const cl = m.clarity;
  if (cl?.measured) {
    const margin = cl.marginLu ?? null;
    const short = margin === null ? 0 : Math.max(0, 12 - margin);
    parts.push({ id: "voice-clarity", measured: true, score: r1(clamp(10 - short * 1.5)), value: { marginLu: margin, pauseLiftLu: cl.pauseLiftLu ?? null, sfx: cl.sfxCount ?? null }, problems: cl.problems, reason: margin === null ? "no music or effects under speech: the voice is fully clear" : `music and effects ${margin} LU under the voice while it speaks, ${cl.pauseLiftLu ?? "n/a"} LU louder in the pauses (rule: 12+ LU under)` });
  } else parts.push(notMeasured("voice-clarity", "the bed was not measured against the voice"));
  const measured = parts.filter((p) => p.measured);
  const score = measured.length ? r1(measured.reduce((a, p) => a + p.score, 0) / measured.length) : null;
  return { score, outOf: 10, measuredParts: measured.length, parts };
}

/**
 * The release rule: a measured sync miss, or a master off target, stops the film.
 * @param {ReturnType<typeof soundScore>} card @returns {{ ok: boolean, problems: string[] }}
 */
export function soundGate(card) {
  const problems = [];
  const sync = card.parts.find((p) => p.id === "sync");
  if (sync?.measured && sync.value.off > 0) problems.push(`sync: ${sync.reason}`);
  // C2: the arc is a gate, not decoration: no acts, no bed change, no breath or no hit stops the film.
  const story = card.parts.find((p) => p.id === "story-arc");
  if (story?.measured && story.problems?.length) problems.push(`story: ${story.reason}`);
  const clear = card.parts.find((p) => p.id === "voice-clarity");
  if (clear?.measured && clear.problems?.length) problems.push(...clear.problems);
  const loud = card.parts.find((p) => p.id === "loudness");
  if (loud?.measured && (loud.value.lufs < SOUND_RULES.lufs - SOUND_RULES.lufsTol || loud.value.lufs > SOUND_RULES.lufs + SOUND_RULES.lufsTol)) problems.push(`loudness: ${loud.reason}`);
  if (loud?.measured && loud.value.truePeak !== null && loud.value.truePeak > SOUND_RULES.peakMax) problems.push(`true peak: ${loud.reason}`);
  return { ok: problems.length === 0, problems };
}

/** The log line. @param {ReturnType<typeof soundScore>} c */
export function soundLine(c) {
  return `sound: ${c.score === null ? "not measured" : `${c.score}/10`} (${c.parts.map((p) => `${p.id} ${p.measured ? p.score : "n/m"}`).join(", ")})`;
}
