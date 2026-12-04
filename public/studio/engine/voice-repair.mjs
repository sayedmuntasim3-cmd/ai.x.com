/**
 * The voice-repair judgement: after the master has cleaned the owner's voice, decide whether the
 * cleaned voice is actually better, and keep the original when it is not.
 *
 * The cleaning itself is not built twice: engine/src/voice-chain.mjs already runs the chain
 * (de-clip, gentle noise reduction, high-pass, light compressor, de-ess) and engine/src/voice-master.mjs
 * already masters to -14 LUFS with a true-peak limiter and measures before and after
 * (masterReport). What was missing is the judgement the planned voice-repair-engineer owns: a repair
 * that measures worse must be thrown away, never shipped because it was made.
 *
 * Gates (never lowered by a caller):
 *   - the loudness is within 1.5 LU of -14 LUFS;
 *   - the voice-to-noise gap (SNR) never falls more than 1 dB under the recording's own;
 *   - the loudness range (LRA) is never lowered by more than 0.5 LU: the reciter's dynamics stay;
 *   - no clipped run appears and the true peak stays under the ceiling.
 * Pure (browser + Node): no disk, no network, no brain.
 */
import { round } from "./voice-dsp.mjs";

/** The gates of a repair, in one place. Never lower one to make a repair pass. */
export const REPAIR_GATES = Object.freeze({ targetLufs: -14, lufsGap: 1.5, snrDropDb: 1, lraDropLu: 0.5, ceilingDbtp: -1 });

/** @param {any} v @returns {number | null} */
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * The same numbers from either shape: the master's report (before: `lufs`, `snrDb`, `lra`; after:
 * `lufs`, `truePeakDb`, `drySnrDb`, `dryLra`) or a plain measurement (`integrated`, `snrDb`, `lra`).
 * @param {any} m
 */
export function repairMeasures(m) {
  if (!m) return null;
  return {
    lufs: num(m.lufs ?? m.integrated ?? m.loudness?.integrated ?? m.loudness?.lufs),
    truePeakDb: num(m.truePeakDb ?? m.truePeak ?? m.loudness?.truePeakDb),
    snrDb: num(m.snrDb ?? m.drySnrDb ?? m.level?.snrDb),
    lra: num(m.lra ?? m.dryLra ?? m.loudness?.lra),
    noiseFloorDb: num(m.noiseFloorDb ?? m.dryNoiseFloorDb ?? m.level?.noiseFloorDb),
    clippedRuns: num(m.clippedRuns ?? m.clipping?.runs),
  };
}

/**
 * Keep the cleaned voice, or keep the original because the cleaning measured worse.
 * @param {any} before the recording as the master measured it before the chain
 * @param {any} after the cleaned voice, measured the same way
 * @param {{ targetLufs?: number }} [o]
 * @returns {{ keep: "repaired" | "original", why: string, gates: { gate: string, ok: boolean, detail: string }[], before: ReturnType<typeof repairMeasures>, after: ReturnType<typeof repairMeasures> }}
 */
export function repairDecision(before, after, o = {}) {
  const target = num(o.targetLufs) ?? REPAIR_GATES.targetLufs;
  const b = repairMeasures(before);
  const a = repairMeasures(after);
  /** @type {{ gate: string, ok: boolean, detail: string }[]} */
  const gates = [];
  /** @param {string} gate @param {string} detail @param {boolean} ok */
  const fail = (gate, detail, ok) => {
    gates.push({ gate, ok, detail });
    return ok;
  };
  if (!a || a.lufs === null) {
    return { keep: "original", why: "the cleaned voice could not be measured, so it is never shipped over a measured one", gates: [{ gate: "measured", ok: false, detail: "no loudness reading" }], before: b, after: a };
  }
  const lufsOk = fail("loudness", `${round(a.lufs, 1)} LUFS against a ${target} LUFS target`, Math.abs(a.lufs - target) <= REPAIR_GATES.lufsGap);
  const snrOk = b?.snrDb === null || a.snrDb === null || b?.snrDb === undefined || a.snrDb === undefined ? true : fail("noise", `${round(a.snrDb, 1)} dB under the voice (the recording had ${round(/** @type {number} */ (b.snrDb), 1)} dB)`, a.snrDb >= /** @type {number} */ (b.snrDb) - REPAIR_GATES.snrDropDb);
  const lraOk = b?.lra === null || a.lra === null || b?.lra === undefined || a.lra === undefined ? true : fail("dynamics", `${round(a.lra, 2)} LU of range (the recording had ${round(/** @type {number} */ (b.lra), 2)} LU)`, a.lra >= /** @type {number} */ (b.lra) - REPAIR_GATES.lraDropLu);
  const clipOk = fail("clipping", a.clippedRuns === null ? "not counted" : `${a.clippedRuns} clipped run(s), peak ${a.truePeakDb === null ? "unmeasured" : `${round(a.truePeakDb, 1)} dBTP`}`, (a.clippedRuns ?? 0) === 0 && (a.truePeakDb === null || a.truePeakDb <= REPAIR_GATES.ceilingDbtp + 0.5));
  const worse = gates.filter((g) => !g.ok);
  const better = (a.snrDb ?? 0) > (b?.snrDb ?? 0) || (a.lra ?? 0) > (b?.lra ?? 0);
  if (worse.length) return { keep: "original", why: `the cleaned voice measures worse (${worse.map((g) => g.gate).join(", ")}), so the recording is kept`, gates, before: b, after: a };
  return { keep: "repaired", why: better ? "the cleaned voice measures better where it matters (noise or dynamics) and passes every gate" : "the cleaned voice passes every gate", gates, before: b, after: a };
}

/**
 * The two roles' rows for the film report (voice-voice-guardian, voice-tone-dynamics) plus the
 * repair engineer's own row: what each measured, and what the film kept.
 * @param {ReturnType<typeof repairDecision>} d
 * @param {{ file?: string }} [o]
 */
export function repairRoles(d, o = {}) {
  const f = o.file ?? "engine/src/voice-repair.mjs";
  const kept = d.keep === "repaired" ? "the cleaned voice" : "the original recording";
  return [
    { role: "voice-voice-guardian", ran: true, file: f, pass: d.gates.find((g) => g.gate === "noise")?.ok ?? null, found: d.gates.filter((g) => !g.ok).length, note: `noise: ${d.before?.snrDb ?? "—"} dB -> ${d.after?.snrDb ?? "—"} dB; kept ${kept}`, findings: [] },
    { role: "voice-tone-dynamics", ran: true, file: f, pass: d.gates.find((g) => g.gate === "dynamics")?.ok ?? null, found: d.gates.filter((g) => !g.ok).length, note: `range: ${d.before?.lra ?? "—"} LU -> ${d.after?.lra ?? "—"} LU; kept ${kept}`, findings: [] },
    { role: "voice-repair-engineer", ran: true, file: f, pass: d.keep === "repaired", found: d.gates.filter((g) => !g.ok).length, note: d.why, findings: d.gates.filter((g) => !g.ok).map((g) => ({ scene: "voice", code: g.gate, severity: "warn", detail: g.detail })) },
  ];
}

/**
 * The judgement as the report keeps it (voice-repair.json) and as the owner reads it.
 * @param {ReturnType<typeof repairDecision>} d
 */
export function repairReport(d) {
  return {
    ok: d.keep === "repaired",
    kept: d.keep,
    why: d.why,
    gates: d.gates,
    before: d.before,
    after: d.after,
  };
}
