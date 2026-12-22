/**
 * The mix plan of a film's music: low under the narrator's voice, gone in
 * the breath before a designed hit, back on the cut.
 *
 * Two things are planned here, and both are measured by the critic (M6):
 *  - ducking: the music drops while the narrator speaks, so the words are
 *    never fought by the score;
 *  - curtains: the music leaves (with the effects that belong to the moment)
 *    for a beat before a chapter's riser lands or a flash hits, so the reveal
 *    arrives out of silence instead of on top of a wall of sound.
 *
 * The plan becomes one ffmpeg volume expression (eval=frame), so the duck is
 * smooth (a ramp, not a step) and the same numbers can be checked by tests.
 */

/** @typedef {{ start: number, end: number }} Window */
/** @typedef {{ start: number, end: number, gain: number }} GainWindow */

export const MIX = Object.freeze({
  /** The music's level under the whole film (a gain, not dB). */
  music: 0.3,
  /** What is left of it while the narrator speaks: -20 dB, the middle of the 18-22 dB gap the sound score asks for (T4: it was -14 dB, which scored 4/10). */
  duck: 0.1,
  /** Seconds the music takes to fall and to come back. */
  attack: 0.12,
  release: 0.28,
});

/**
 * W2 round 2 (B11): the sidechain filters that keep music and effects under the narrator (the plan's own duck is the 18-22 dB
 * the sound score reads; this is the extra, measured part). The measured clarity margin (bed vs voice while it speaks) was 6 LU
 * against the gate's 12: the music bed at 12:1 / threshold 0.03 and effects at 6:1 left too much under speech.
 * Both are built here so the film (render-film.mjs) and the proof (local/sound-proof.mjs) use the same numbers.
 */
export const SIDECHAIN = Object.freeze({
  bed: { threshold: 0.003, ratio: 20, attack: 4, release: 400 },
  fx: { threshold: 0.003, ratio: 20, attack: 4, release: 400 },
});
/** @param {"bed" | "fx"} which @returns {string} the ffmpeg sidechaincompress options */
export function sidechainOptions(which) {
  const c = SIDECHAIN[which];
  return `threshold=${c.threshold}:ratio=${c.ratio}:attack=${c.attack}:release=${c.release}:makeup=1`;
}

/**
 * The master's loudness target. -14 LUFS integrated, -1.5 dBTP true peak (the platform's own numbers).
 * LRA is a ceiling, not a goal: it is the range the film was cut with, and a master keeps it.
 */
export const MASTER = Object.freeze({ I: -14, TP: -1.5, LRA: 11 });

/**
 * loudnorm's own measurement of a soundtrack (its JSON on stderr), or null when it could not be read
 * (near-silence yields NaN, and a master must not be built from NaN).
 * @param {string} text
 * @returns {{ input_i: number, input_tp: number, input_lra: number, input_thresh: number, target_offset: number } | null}
 */
export function parseLoudnorm(text) {
  // loudnorm's JSON is flat and is followed by ffmpeg's own summary lines, so the first object is the measurement.
  const m = /\{[\s\S]*?\}/.exec(String(text ?? ""));
  if (!m) return null;
  let j; // @ts-ignore the measurement's own field names are loudnorm's
  try { j = JSON.parse(m[0]); } catch { return null; }
  const num = (/** @type {string} */ k) => { const v = Number(j[k]); return Number.isFinite(v) ? v : null; };
  const out = { input_i: num("input_i"), input_tp: num("input_tp"), input_lra: num("input_lra"), input_thresh: num("input_thresh"), target_offset: num("target_offset") ?? 0 };
  if (out.input_i === null || out.input_tp === null || out.input_lra === null || out.input_thresh === null) return null;
  return /** @type {{ input_i: number, input_tp: number, input_lra: number, input_thresh: number, target_offset: number }} */ (out);
}

/**
 * The second pass of a two-pass master: ONE static gain over the whole film, so the dynamics the film
 * was cut with survive. One-pass `loudnorm` works in dynamic mode (a gain that moves with time); on a
 * real film it re-levelled the whole soundtrack and the master measured LRA 0.6 LU — a wall of sound.
 * @param {{ input_i: number, input_tp: number, input_lra: number, input_thresh: number, target_offset: number } | null} m
 * @param {{ I?: number, TP?: number, LRA?: number }} [target]
 * @returns {string} the filter, or "" when the measurement is unusable
 */
export function linearLoudnorm(m, target = MASTER) {
  if (!m) return "";
  return `loudnorm=I=${target.I}:TP=${target.TP}:LRA=${target.LRA}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true:print_format=summary`;
}

/** How far the narrator's peaks may stand over the narrator's own loudness (dB) before the mix. */
export const VOICE_CREST = 10;

/**
 * The voice's peak control, before anything is mixed: a fast limiter at the voice's own loudness + VOICE_CREST. The self-test
 * voice measured -20.8 LUFS with peaks at -0.1 dBFS; carrying a 20 dB crest to a -14 LUFS master needs 9 dB of limiting on the
 * finished film, and that is what flattened it. Controlled here, the act's ride and the breaths come after the limiter and
 * survive. "" when the voice is already controlled or could not be measured.
 * @param {{ input_i: number, input_tp: number } | null} m the voice's own loudnorm measurement
 * @param {number} [lost] dB of loudness the limiter took with the peaks (measured), given back so the voice stands as far over the
 *   music as it did and keys the duck as hard (without it films 545 and 578 lost 5-7 LU of clarity: 18.7 -> 11.9)
 */
export function voicePeakFilter(m, lost = 0) {
  if (!m || m.input_tp - m.input_i <= VOICE_CREST) return "";
  const limit = Math.max(0.0625, Math.min(1, 10 ** ((m.input_i + VOICE_CREST) / 20)));
  return `alimiter=limit=${limit.toFixed(4)}:attack=5:release=80:level=disabled:latency=1${lost > 0 ? `,volume=${Math.min(lost, 6).toFixed(2)}dB` : ""}`;
}

/**
 * The master (22 Dec 2026): ONE gain over the whole film, then a true-peak limiter for the few peaks that gain lifts over the
 * ceiling. `loudnorm linear=true` was meant to be that, but ffmpeg leaves linear mode without a word when the gain would push the
 * true peak over TP: it prints "Normalization Type: Dynamic" and re-levels the film second by second. That is what every real
 * film got: a mix of 5.1 LU went in and 2.4 LU came out (films 545 and 578, 20-21 Dec), and the critic read "a wall of sound".
 * loudnorm is still used when its one gain fits under the ceiling, because then it IS linear.
 * @param {{ input_i: number, input_tp: number, input_lra: number, input_thresh: number, target_offset: number } | null} m
 * @param {{ I?: number, TP?: number, LRA?: number }} [target] @param {{ extraDb?: number, rate?: number }} [o] extraDb: what a measured pass fell short by
 * @returns {string} the filter, or "" when the measurement is unusable
 */
export function staticMaster(m, target = MASTER, o = {}) {
  if (!m) return "";
  const I = target.I ?? MASTER.I, TP = target.TP ?? MASTER.TP, extra = o.extraDb ?? 0;
  const gain = I - m.input_i + extra;
  if (!extra && m.input_tp + gain <= TP && m.input_lra <= (target.LRA ?? MASTER.LRA)) return linearLoudnorm(m, target);
  // 0.5 dB under the ceiling: the AAC encoder adds a little of its own. Limited at 4x the rate, so the peaks between samples count.
  const limit = 10 ** ((TP - 0.5) / 20);
  const rate = o.rate ?? 44100;
  return `volume=${gain.toFixed(2)}dB,aresample=${rate * 4},alimiter=limit=${limit.toFixed(4)}:attack=4:release=60:level=disabled:latency=1,aresample=${rate}`;
}

/** A curtain is the music out: the riser climbs into the cut, the hit lands in the hole. */
export const CURTAINS = Object.freeze({ riser: { lead: 0.08, tail: 0.3 }, boom: { lead: 0.35, tail: 0.12 } });

/**
 * Merge windows that touch or are closer than `gap` seconds, so one duck is one
 * ramp instead of a stutter, and the expression stays short.
 * @param {Window[]} windows @param {number} [gap]
 * @returns {Window[]}
 */
export function mergeWindows(windows, gap = 0.12) {
  const sorted = windows.filter((w) => w.end > w.start).map((w) => ({ start: Math.max(0, w.start), end: Math.max(0, w.end) })).sort((a, b) => a.start - b.start);
  /** @type {Window[]} */
  const out = [];
  for (const w of sorted) {
    const last = out[out.length - 1];
    if (last && w.start <= last.end + gap) last.end = Math.max(last.end, w.end);
    else out.push({ ...w });
  }
  return out;
}

/**
 * The stretches where the narrator speaks: the music ducks under each.
 * A piece can be longer than its recording (a scene the voice does not fill); then the duck ends with
 * the words, so the score comes back for the rest of the scene instead of staying low over silence.
 * @param {{ start: number, end: number, file: string | null, spokenSeconds?: number | null }[]} pieces
 * @returns {Window[]}
 */
export function voiceWindows(pieces) {
  return mergeWindows(pieces.filter((p) => p.file).map((p) => {
    const spoken = Number(p.spokenSeconds);
    const end = Number.isFinite(spoken) && spoken > 0 ? Math.min(p.end, p.start + spoken) : p.end;
    return { start: p.start, end };
  }), 0.3);
}

/** How a pause in one recording is found: quieter than this for at least this long (local/sound-proof.mjs uses the same). */
export const PAUSES = Object.freeze({ noiseDb: -38, minSeconds: 0.35, merge: 0.3 });

/**
 * The stretches where one recording speaks, from ffmpeg's silencedetect report on it: the music ducks under these and
 * breathes in the pauses between. A one-track film had a single piece from 0:00 to the end, so the music sat 20 dB
 * down for the whole film and never came up between sentences (16 Dec: loudness range 1.5 LU, "a wall of sound").
 * Pure. @param {string} report silencedetect's stderr @param {number} duration
 * @returns {Window[]}
 */
export function speechFromSilences(report, duration) {
  const sil = [...String(report).matchAll(/silence_start: (-?[\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)].map((m) => ({ start: Math.max(0, +m[1]), end: +m[2] }));
  /** @type {Window[]} */
  const spoken = [];
  let at = 0;
  for (const g of sil) { if (g.start > at) spoken.push({ start: at, end: g.start }); at = Math.max(at, g.end); }
  if (duration > at) spoken.push({ start: at, end: duration });
  return mergeWindows(spoken.filter((w) => w.end - w.start > 0.05), PAUSES.merge);
}

/**
 * Where the music leaves completely before a designed moment: a riser into a
 * chapter's first shot (the cut is at the end of the riser) and a flash's boom.
 * @param {{ token: string, start: number, end: number, kind?: string }[]} sounds
 * @returns {Window[]}
 */
export function curtainWindows(sounds) {
  /** @type {Window[]} */
  const out = [];
  for (const s of sounds) {
    if (s.kind === "bed") continue;
    if (s.token === "AUTO-RISER") out.push({ start: s.start - CURTAINS.riser.lead, end: s.end + CURTAINS.riser.tail });
    else if (s.token === "AUTO-BOOM") out.push({ start: s.start - CURTAINS.boom.lead, end: s.end + CURTAINS.boom.tail });
  }
  return mergeWindows(out, 0.2);
}

/**
 * Every window the music's gain changes in, as absolute gains.
 * A curtain wins over a duck: the music is out, wherever a voice happens to be.
 * @param {{ voice?: Window[], curtains?: Window[], music?: number, duck?: number }} p
 * @returns {GainWindow[]}
 */
export function gainPlan(p = {}) {
  const music = p.music ?? MIX.music;
  const duck = p.duck ?? MIX.duck;
  /** @type {GainWindow[]} */
  const out = (p.voice ?? []).map((w) => ({ ...w, gain: music * duck }));
  for (const w of p.curtains ?? []) out.push({ ...w, gain: 0 });
  return out.sort((a, b) => a.start - b.start);
}

/**
 * The music's gain through the film, as an ffmpeg expression for
 * `volume=...:eval=frame`. Ramps in and out of every window.
 * @param {GainWindow[]} plan @param {{ music?: number, attack?: number, release?: number }} [o]
 * @returns {string}
 */
export function musicGainExpression(plan, o = {}) {
  const music = o.music ?? MIX.music;
  const attack = o.attack ?? MIX.attack;
  const release = o.release ?? MIX.release;
  if (!plan.length) return String(music);
  const r = (/** @type {number} */ n) => String(Math.round(n * 10000) / 10000);
  let expr = String(music);
  for (const w of plan) {
    const target = Math.max(0, Math.min(music, w.gain));
    if (music <= 0 || target >= music) continue;
    const depth = Math.round((1 - target / music) * 10000) / 10000;
    expr += `*(1-${depth}*clip((t-${r(w.start)})/${r(attack)},0,1)*clip((${r(w.end + release)}-t)/${r(release)},0,1))`;
  }
  return expr;
}

/**
 * The same gain in JavaScript, sample by sample, so a test can prove the plan
 * does what the expression says (the expression is the renderer's copy of this).
 * @param {number} t @param {GainWindow[]} plan @param {{ music?: number, attack?: number, release?: number }} [o]
 */
export function musicGainAt(t, plan, o = {}) {
  const music = o.music ?? MIX.music;
  const attack = o.attack ?? MIX.attack;
  const release = o.release ?? MIX.release;
  let gain = music;
  for (const w of plan) {
    const target = Math.max(0, Math.min(music, w.gain));
    if (target >= music) continue;
    const down = Math.min(1, Math.max(0, (t - w.start) / attack));
    const up = Math.min(1, Math.max(0, (w.end + release - t) / release));
    gain *= 1 - (1 - target / music) * down * up;
  }
  return gain;
}

/**
 * Whether the music follows the cut (M5): a chapter's turn is marked by a new
 * cue, or by a riser that lands on it, and the score covers most of the film.
 * Measured, not assumed, so the report can say where it does not.
 * @param {{ music?: { cue: string, start: number, end: number }[], video?: { start: number, chapterTitle?: string }[], sfx?: { token: string, start: number, end: number }[] }} t
 * @returns {{ cues: number, coveredShare: number, turns: { at: number, marked: boolean }[], unmarked: number[] }}
 */
export function scoreReport(t = {}) {
  const music = [...(t.music ?? [])].sort((a, b) => a.start - b.start);
  const total = Math.max(0, ...music.map((m) => m.end), ...(t.video ?? []).map((v) => v.start));
  const covered = music.reduce((n, m) => n + Math.max(0, m.end - m.start), 0);
  // A mark is a new cue (or the same cue re-entering after a gap): a segment boundary inside one cue is not a change.
  const changes = music.filter((m, i) => i === 0 || m.cue !== music[i - 1].cue || m.start - music[i - 1].end > 0.5).map((m) => m.start);
  // A riser ends on its moment, so its start is its landing time minus its own length.
  const landings = (t.sfx ?? []).filter((s) => s.token === "AUTO-RISER").map((s) => s.end);
  const turns = (t.video ?? []).filter((v) => v.chapterTitle).map((v) => v.start).map((at) => ({
    at,
    marked: changes.some((c) => Math.abs(c - at) < 1.5) || landings.some((l) => Math.abs(l - at) < 1.5),
  }));
  return {
    cues: music.length,
    coveredShare: total ? Math.round((covered / total) * 100) / 100 : 0,
    turns,
    unmarked: turns.filter((x) => !x.marked).map((x) => x.at),
  };
}

/** How fast the room empties into a breath and comes back out of it. */
export const SILENCE = Object.freeze({ ramp: 0.15 });

/**
 * A steady level with holes in it, as an ffmpeg expression for
 * `volume=...:eval=frame`: the ambience of a scene, emptied for the breath
 * before a reveal. Windows are film seconds; `offset` is where the piece
 * itself starts, so the expression counts from the piece's own first sample.
 * @param {Window[]} windows @param {number} [level] @param {{ offset?: number, ramp?: number }} [o]
 * @returns {string}
 */
export function quietExpression(windows, level = 1, o = {}) {
  const offset = o.offset ?? 0;
  const ramp = o.ramp ?? SILENCE.ramp;
  const r = (/** @type {number} */ n) => String(Math.round(n * 10000) / 10000);
  let expr = String(level);
  for (const w of windows) {
    const a = Math.max(0, w.start - offset);
    const b = Math.max(0, w.end - offset);
    if (b - a <= 0) continue;
    // Down into the hole on the way in, back out of it after the hit.
    expr += `*(1-clip((t-${r(a)})/${r(ramp)},0,1)*clip((${r(b + ramp)}-t)/${r(ramp)},0,1))`;
  }
  return expr;
}

/** The quietest point of the plan, in dB below the music's own level; 0 when nothing ducks. */
export function deepestDuckDb(plan, o = {}) {
  const music = o.music ?? MIX.music;
  const lowest = plan.reduce((g, w) => Math.min(g, Math.max(0, Math.min(music, w.gain))), music);
  if (lowest >= music) return 0;
  // A curtain is not "very quiet", it is gone: report it as full silence, not as -Infinity.
  return lowest <= 0 ? -60 : Math.round(20 * Math.log10(lowest / music) * 10) / 10;
}
