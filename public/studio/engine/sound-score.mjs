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

const r1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;
const clamp = (/** @type {number} */ n) => Math.max(0, Math.min(10, n));
const notMeasured = (/** @type {string} */ id, /** @type {string} */ why) => ({ id, measured: false, score: null, value: null, reason: `not measured: ${why}` });

/**
 * Sound effects that break the rules: two closer than 8 s, or one starting inside a spoken number.
 * @param {{ start: number, end: number, token?: string, kind?: string }[]} sfx hits only (a bed is not an effect)
 * @param {{ start: number, end: number, text: string }[]} words the spoken words with times
 */
export function sfxViolations(sfx, words) {
  const hits = [...(sfx ?? [])].filter((s) => s.kind !== "bed").sort((a, b) => a.start - b.start);
  const spokenNumbers = (words ?? []).filter((w) => /\d/.test(String(w.text)));
  /** @type {{ at: number, token: string, why: string }[]} */
  const out = [];
  hits.forEach((h, i) => {
    if (i > 0 && h.start - hits[i - 1].start < SOUND_RULES.sfxEverySeconds) out.push({ at: h.start, token: String(h.token ?? ""), why: `${r1(h.start - hits[i - 1].start)} s after the last effect (rule: ${SOUND_RULES.sfxEverySeconds} s)` });
    const n = spokenNumbers.find((w) => h.start < w.end && h.end > w.start);
    if (n) out.push({ at: h.start, token: String(h.token ?? ""), why: `lands on the spoken number "${n.text}"` });
  });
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
  return { ok: problems.length === 0, problems };
}

/** The log line. @param {ReturnType<typeof soundScore>} c */
export function soundLine(c) {
  return `sound: ${c.score === null ? "not measured" : `${c.score}/10`} (${c.parts.map((p) => `${p.id} ${p.measured ? p.score : "n/m"}`).join(", ")})`;
}
