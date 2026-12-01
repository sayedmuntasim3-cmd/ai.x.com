/**
 * The documentary voice master (task A4): a gentle fixed chain that makes the free narrator sound
 * like a broadcast read instead of a text-to-speech demo, and lands every take at -16 LUFS so a
 * film's scenes have one level before the film itself is mastered to -14 LUFS.
 *
 * Why a fixed chain: the narrator is generated, not recorded. There is no room, no mains hum and no
 * microphone in it, so nothing here repairs a recording (that lives in engine/src/voice-chain.mjs for
 * uploaded human voice). What a synthetic voice lacks is air and body, and its S sounds sit hard:
 *  - a low cut at 80 Hz (nothing of the voice is under it, rumble and thumps are);
 *  - a de-esser that only shaves the hardest S (i=0.35, max 0.5, never a lisp);
 *  - +1 dB at 220 Hz for body and +2 dB at 3.2 kHz for presence (the "documentary" edge);
 *  - one soft-knee compressor (2.5:1, 8 ms attack) so a shouted line and a whisper sit together;
 *  - a measured two-pass linear loudnorm to -16 LUFS, -1.5 dBTP: ONE static gain, so the read's own
 *    dynamics are kept (the lesson of render/mix.mjs: a dynamic master flattens a film).
 *
 * The film's final mix is unchanged: render/mix.mjs masters the whole soundtrack to -14 LUFS.
 * Pure filter text plus thin ffmpeg runners; no ffmpeg here means no master, never a silently
 * mangled file.
 */
import { spawn } from "node:child_process";
import { parseLoudnorm, linearLoudnorm } from "./mix.mjs";

/** The chain's numbers, in one place, so a test and the explanation cannot drift apart. */
export const VOICE_MASTER = Object.freeze({
  targetLufs: -16,
  ceilingDbtp: -1.5,
  highpassHz: 80,
  deesser: Object.freeze({ intensity: 0.35, max: 0.5, frequency: 0.5 }),
  eq: Object.freeze([Object.freeze({ hz: 220, q: 0.9, gainDb: 1 }), Object.freeze({ hz: 3200, q: 1.1, gainDb: 2 })]),
  compressor: Object.freeze({ thresholdDb: -20, ratio: 2.5, attackMs: 8, releaseMs: 180, kneeDb: 6 }),
  /** The master keeps the narrator's own sample rate and mono shape: 24 kHz, 16-bit, as the takes are. */
  rate: 24000,
});

/** @param {{ intensity: number, max: number, frequency: number }} d */
export const deesserFilter = (d) => `deesser=i=${d.intensity}:m=${d.max}:f=${d.frequency}`;

/**
 * The master's tone and dynamics, as one ffmpeg filter chain, without the loudness stage (which
 * needs a measurement of that file first).
 * @param {typeof VOICE_MASTER} [m]
 */
export function masterChain(m = VOICE_MASTER) {
  const c = m.compressor;
  const eq = m.eq.map((b) => `equalizer=f=${b.hz}:t=q:w=${b.q}:g=${b.gainDb}`).join(",");
  return [`highpass=f=${m.highpassHz}:poles=2`, deesserFilter(m.deesser), eq, `acompressor=threshold=${c.thresholdDb}dB:ratio=${c.ratio}:attack=${c.attackMs}:release=${c.releaseMs}:makeup=1:knee=${c.kneeDb}`].join(",");
}

/** Run ffmpeg and give back its stderr (loudnorm writes the measurement there). */
function run(ffmpeg, args) {
  return new Promise((ok, fail) => {
    const child = spawn(ffmpeg, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => { err += String(d).slice(0, 20000); });
    child.on("error", fail);
    child.on("close", (code) => ok({ code, stderr: err }));
  });
}

/**
 * The measured loudness of a file after the tone and dynamics chain, or null when it cannot be
 * measured (a missing or unreadable file, near-silence, no ffmpeg). Never a guess.
 * The chain is applied in this measurement too: a compressor changes the level, so a gain taken from
 * the raw take would land beside -16 LUFS (measured: 0.35 LU high on the first 60 s sample).
 * @param {string} file @param {{ ffmpeg?: string, target?: typeof VOICE_MASTER }} [o]
 */
export async function measureVoice(file, o = {}) {
  const m = o.target ?? VOICE_MASTER;
  const r = await run(o.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", `${masterChain(m)},loudnorm=I=${m.targetLufs}:TP=${m.ceilingDbtp}:LRA=11:print_format=json`, "-f", "null", "-"]).catch(() => null);
  return r ? parseLoudnorm(r.stderr) : null;
}

/**
 * Master one narration take in place: the chain, then the measured linear gain.
 *
 * The output is written to `outFile` and the caller decides whether it replaces the take. A take
 * that cannot be measured is left exactly as the voice worker wrote it and reported as unmastered —
 * a master that cannot see its own level must not be applied blind.
 * @param {{ inFile: string, outFile: string, ffmpeg?: string, target?: typeof VOICE_MASTER }} o
 * @returns {Promise<{ applied: boolean, lufs: number | null, truePeak: number | null, reason?: string }>}
 */
export async function masterVoice(o) {
  const m = o.target ?? VOICE_MASTER;
  const measured = await measureVoice(o.inFile, { ffmpeg: o.ffmpeg, target: m });
  if (!measured) return { applied: false, lufs: null, truePeak: null, reason: "unmeasurable" };
  const filter = `${masterChain(m)},${linearLoudnorm(measured, { I: m.targetLufs, TP: m.ceilingDbtp, LRA: 11 })}`;
  const r = await run(o.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", o.inFile, "-af", filter, "-ar", String(m.rate), "-ac", "1", "-c:a", "pcm_s16le", o.outFile]).catch((e) => ({ code: 1, stderr: String(e) }));
  if (r.code !== 0) return { applied: false, lufs: null, truePeak: null, reason: "ffmpeg" };
  // The written file is measured as written: the delivered file, not the plan. loudnorm's linear
  // mode sets the level but does not chase inter-sample peaks, so one more static trim lands the
  // ceiling too (measured: -1.33 dBTP before it, target -1.5).
  const written = await run(o.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg", ["-hide_banner", "-nostats", "-i", o.outFile, "-af", `loudnorm=I=${m.targetLufs}:TP=${m.ceilingDbtp}:LRA=11:print_format=json`, "-f", "null", "-"]).catch(() => null);
  const after = written ? parseLoudnorm(written.stderr) : null;
  if (after && after.input_tp > m.ceilingDbtp) {
    const trim = Math.round((after.input_tp - m.ceilingDbtp) * 100) / 100;
    const t = await run(o.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", o.outFile, "-af", `volume=-${trim}dB`, "-ar", String(m.rate), "-ac", "1", "-c:a", "pcm_s16le", `${o.outFile}.tp.wav`]).catch((e) => ({ code: 1, stderr: String(e) }));
    if (t.code === 0) {
      await run(o.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", `${o.outFile}.tp.wav`, "-ar", String(m.rate), "-ac", "1", "-c:a", "pcm_s16le", o.outFile]).catch(() => null);
      const again = await run(o.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg", ["-hide_banner", "-nostats", "-i", o.outFile, "-af", `loudnorm=I=${m.targetLufs}:TP=${m.ceilingDbtp}:LRA=11:print_format=json`, "-f", "null", "-"]).catch(() => null);
      const fixed = again ? parseLoudnorm(again.stderr) : null;
      if (fixed) return { applied: true, lufs: fixed.input_i, truePeak: fixed.input_tp };
    }
  }
  return { applied: true, lufs: after?.input_i ?? null, truePeak: after?.input_tp ?? null };
}
