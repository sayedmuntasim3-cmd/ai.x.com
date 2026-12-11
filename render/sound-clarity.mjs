/**
 * Voice clarity and music presence, MEASURED on the mixed soundtrack (W12).
 *
 * The old sound score judged the duck from the plan (a number the mix was told to apply). This measures
 * what the listener hears: the soundtrack minus the narration is everything that is not the voice
 * (music + effects, "the bed"); its loudness inside the speech windows against the voice's own loudness
 * is the clarity margin, and its loudness inside the pauses against its loudness under speech is how far
 * the music swells when the narrator breathes. Loudness is EBU R128 (engine/src/loudness.mjs), not RMS.
 *
 * Pure parts (windows, card, gate rule) are tested; `measureClarity` is the thin ffmpeg + JS runner.
 */
import { spawn } from "node:child_process";
import { measureLoudness } from "../engine/src/loudness.mjs";

/** The rules, one place. Margin: the bed is at least this many LU under the voice while it speaks. */
export const CLARITY = Object.freeze({ minMarginLu: 12, maxMarginLu: 30, minPauseLiftLu: 3, rate: 24000, speechGap: 0.45, minWindow: 0.25 });

/**
 * Speech windows from word times: words closer than `gap` seconds are one window; pauses are the complement.
 * @param {{ start: number, end: number }[]} words @param {number} duration
 * @returns {{ speech: { start: number, end: number }[], pauses: { start: number, end: number }[] }}
 */
export function speechWindows(words, duration, gap = CLARITY.speechGap) {
  const w = words.filter((x) => Number.isFinite(x.start) && Number.isFinite(x.end) && x.end > x.start).map((x) => ({ start: Math.max(0, x.start), end: Math.min(duration, x.end) })).sort((a, b) => a.start - b.start);
  /** @type {{ start: number, end: number }[]} */
  const speech = [];
  for (const x of w) {
    const last = speech[speech.length - 1];
    if (last && x.start - last.end <= gap) last.end = Math.max(last.end, x.end); else speech.push({ ...x });
  }
  /** @type {{ start: number, end: number }[]} */
  const pauses = [];
  let at = 0;
  for (const s of speech) { if (s.start - at >= CLARITY.minWindow) pauses.push({ start: at, end: s.start }); at = s.end; }
  if (duration - at >= CLARITY.minWindow) pauses.push({ start: at, end: duration });
  return { speech, pauses };
}

const r1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;

/**
 * The card: pure arithmetic on the three loudness numbers.
 * @param {{ voiceLufs: number | null, bedSpeechLufs: number | null, bedPauseLufs: number | null, sfxCount?: number, musicPlayed?: boolean }} m
 */
export function clarityCard(m) {
  const { voiceLufs, bedSpeechLufs, bedPauseLufs } = m;
  if (voiceLufs === null || !Number.isFinite(voiceLufs)) return { measured: false, reason: "voice not measurable", problems: [] };
  // A bed that is silent under speech (nothing but voice) is perfectly clear: the margin is "unbounded", reported as null.
  const margin = bedSpeechLufs === null || !Number.isFinite(bedSpeechLufs) ? null : r1(voiceLufs - bedSpeechLufs);
  const lift = bedPauseLufs === null || bedSpeechLufs === null || !Number.isFinite(bedPauseLufs) || !Number.isFinite(bedSpeechLufs) ? null : r1(bedPauseLufs - bedSpeechLufs);
  /** @type {string[]} */
  const problems = [];
  if (margin !== null && margin < CLARITY.minMarginLu) problems.push(`voice clarity: the music and effects are only ${margin} LU under the voice while it speaks (need ${CLARITY.minMarginLu}+)`);
  const present = m.musicPlayed !== false && bedSpeechLufs !== null && margin !== null && margin <= CLARITY.maxMarginLu;
  return { measured: true, voiceLufs: r1(voiceLufs), bedSpeechLufs: bedSpeechLufs === null ? null : r1(bedSpeechLufs), bedPauseLufs: bedPauseLufs === null ? null : r1(bedPauseLufs), marginLu: margin, pauseLiftLu: lift, musicPresent: present, sfxCount: m.sfxCount ?? null, ok: problems.length === 0, problems };
}

/** @param {string} ffmpeg @param {string[]} args @returns {Promise<Float32Array>} */
function decode(ffmpeg, args) {
  return new Promise((ok, fail) => {
    const child = spawn(ffmpeg, ["-v", "error", ...args, "-f", "f32le", "-ac", "1", "-ar", String(CLARITY.rate), "-"], { stdio: ["ignore", "pipe", "pipe"] });
    /** @type {Buffer[]} */
    const chunks = [];
    let err = "";
    child.stdout.on("data", (d) => chunks.push(d));
    child.stderr.on("data", (d) => { err += String(d).slice(0, 2000); });
    child.on("error", fail);
    child.on("close", (code) => {
      if (code !== 0) return fail(new Error(err || `ffmpeg ${code}`));
      const b = Buffer.concat(chunks);
      ok(new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)).slice());
    });
  });
}

/** Cut the samples of `windows` out of `x` and join them. */
function gather(/** @type {Float32Array} */ x, /** @type {{ start: number, end: number }[]} */ windows) {
  const parts = windows.map((w) => x.subarray(Math.max(0, Math.round(w.start * CLARITY.rate)), Math.min(x.length, Math.round(w.end * CLARITY.rate))));
  const out = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const lufsOf = (/** @type {Float32Array} */ x) => (x.length >= CLARITY.rate * 0.5 ? measureLoudness([x], CLARITY.rate, { dualMono: false }).integrated : null);

/**
 * Measure the clarity of a mixed soundtrack. `voice` is the narration file exactly as it was mixed (same
 * channel up-mix as the mix's own `aformat=channel_layouts=stereo`), `soundtrack` the mix before mastering
 * (the mastering gain is one static number, so the margins are the same after it).
 * @param {{ voice: string, soundtrack: string, words: { start: number, end: number }[], duration: number, ffmpeg?: string, sfxCount?: number, musicPlayed?: boolean }} o
 */
export async function measureClarity(o) {
  const ffmpeg = o.ffmpeg ?? process.env.FFMPEG ?? "ffmpeg";
  const { speech, pauses } = speechWindows(o.words, o.duration);
  if (!speech.length) return clarityCard({ voiceLufs: null, bedSpeechLufs: null, bedPauseLufs: null });
  // The bed = soundtrack - voice, sample for sample (both are the same length and rate; the voice enters the mix at unity).
  const bed = await decode(ffmpeg, ["-i", o.soundtrack, "-i", o.voice, "-filter_complex", "[1:a]aformat=channel_layouts=stereo,aresample=48000,volume=-1[v];[0:a]aresample=48000[m];[m][v]amix=inputs=2:normalize=0:duration=first"]);
  const voice = await decode(ffmpeg, ["-i", o.voice, "-af", "aformat=channel_layouts=stereo,aresample=48000"]);
  return clarityCard({ voiceLufs: lufsOf(gather(voice, speech)), bedSpeechLufs: lufsOf(gather(bed, speech)), bedPauseLufs: lufsOf(gather(bed, pauses)), ...(o.sfxCount !== undefined ? { sfxCount: o.sfxCount } : {}), ...(o.musicPlayed !== undefined ? { musicPlayed: o.musicPlayed } : {}) });
}
