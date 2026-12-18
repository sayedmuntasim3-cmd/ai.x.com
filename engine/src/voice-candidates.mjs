/**
 * The voice library's candidate pool (18 Dec 2026): every designed Kokoro split-style blend that was
 * measured for the Voice page (docs/VOICE_SYSTEM.md, "The voice library"). A candidate is a narrator-shaped
 * object (timbre `voice` = style dims 0-127, `prosody` = dims 128-255, `speedScale`), so render/narrate.mjs
 * can read with it exactly as with a NARRATORS entry. Nothing here is a stock voice and none imitates a real
 * person or company voice. The ones that passed and ranked are promoted into NARRATORS (narrator.mjs); the
 * rest stay here, documented, never deleted.
 *
 * The male A-L blends come from the male-voice worker's first round (docs/voices/samples/male-cand-*.mp3).
 */
import { ZUPONA_NARRATOR } from "./narrator.mjs";

/** @param {string} id @param {"female" | "male"} gender @param {readonly [string, number][]} voice @param {readonly [string, number][] | null} prosody @param {number} speedScale */
const c = (id, gender, voice, prosody, speedScale = 0.92) =>
  Object.freeze({ id, gender, name: id, engine: ZUPONA_NARRATOR.engine, license: ZUPONA_NARRATOR.license, versions: ZUPONA_NARRATOR.versions, phonemes: ZUPONA_NARRATOR.phonemes, voice: Object.freeze(voice), ...(prosody ? { prosody: Object.freeze(prosody) } : {}), speedScale, files: ZUPONA_NARRATOR.files });

export const CANDIDATE_VOICES = Object.freeze([
  // Male: the worker's round (A-K), the chosen L, and four designed for clearly different characters.
  c("male-A", "male", [["am_adam", 0.4], ["am_puck", 0.3], ["am_liam", 0.3]], [["am_michael", 0.6], ["am_lewis", 0.4]]),
  c("male-B", "male", [["am_liam", 0.4], ["am_echo", 0.3], ["am_adam", 0.3]], [["am_michael", 0.6], ["bm_george", 0.4]]),
  c("male-C", "male", [["am_eric", 0.4], ["am_liam", 0.3], ["am_michael", 0.3]], [["am_michael", 0.7], ["bm_lewis", 0.3]]),
  c("male-D", "male", [["am_puck", 0.35], ["am_adam", 0.35], ["am_michael", 0.3]], [["am_michael", 0.5], ["bm_lewis", 0.5]]),
  c("male-E", "male", [["am_liam", 0.5], ["am_michael", 0.5]], [["am_michael", 0.6], ["bm_george", 0.2], ["bm_lewis", 0.2]]),
  c("male-F", "male", [["am_liam", 0.5], ["am_echo", 0.3], ["am_michael", 0.2]], [["am_michael", 0.6], ["bm_george", 0.4]]),
  c("male-G", "male", [["am_puck", 0.4], ["am_liam", 0.3], ["am_michael", 0.3]], [["am_michael", 0.6], ["bm_lewis", 0.4]]),
  c("male-H", "male", [["am_echo", 0.4], ["am_liam", 0.4], ["am_adam", 0.2]], [["am_michael", 0.5], ["bm_george", 0.3], ["bm_lewis", 0.2]]),
  c("male-I", "male", [["am_michael", 0.5], ["am_fenrir", 0.2], ["am_puck", 0.3]], [["am_puck", 0.4], ["am_michael", 0.6]]),
  c("male-J", "male", [["am_echo", 0.3], ["am_michael", 0.4], ["am_liam", 0.3]], [["am_liam", 0.5], ["am_michael", 0.5]]),
  c("male-K", "male", [["am_michael", 0.4], ["am_eric", 0.3], ["am_puck", 0.3]], [["am_michael", 0.5], ["am_eric", 0.25], ["bm_lewis", 0.25]]),
  // male-D read too slowly at 0.92 (133 wpm); the same voice at 1.04 is on pace. Pace is a knob, not the voice.
  c("male-D2", "male", [["am_puck", 0.35], ["am_adam", 0.35], ["am_michael", 0.3]], [["am_michael", 0.5], ["bm_lewis", 0.5]], 1.04),
  c("male-M", "male", [["am_onyx", 0.4], ["am_adam", 0.3], ["am_michael", 0.3]], [["am_onyx", 0.4], ["am_michael", 0.6]]),
  c("male-N", "male", [["am_eric", 0.5], ["am_liam", 0.3], ["am_puck", 0.2]], [["am_eric", 0.5], ["am_liam", 0.5]]),
  c("male-P", "male", [["am_fenrir", 0.4], ["am_michael", 0.4], ["bm_george", 0.2]], [["bm_george", 0.5], ["am_michael", 0.5]]),
  // Female: the owner's liked narrator is zupona-narrator-f1; these are designed to differ from it and from each other.
  c("female-A", "female", [["af_sky", 0.4], ["af_nova", 0.3], ["af_heart", 0.3]], [["af_nova", 0.5], ["af_heart", 0.5]]),
  c("female-B", "female", [["af_alloy", 0.4], ["af_sarah", 0.3], ["af_jessica", 0.3]], [["af_sarah", 0.5], ["bf_emma", 0.5]]),
  c("female-C", "female", [["af_river", 0.3], ["af_kore", 0.4], ["af_aoede", 0.3]], [["af_kore", 0.5], ["af_heart", 0.5]]),
  c("female-D", "female", [["af_bella", 0.5], ["af_kore", 0.3], ["bf_isabella", 0.2]], [["bf_emma", 0.5], ["af_bella", 0.5]]),
  c("female-E", "female", [["af_nova", 0.4], ["af_sky", 0.3], ["af_jessica", 0.3]], [["af_jessica", 0.5], ["af_nova", 0.5]]),
  c("female-F", "female", [["af_nicole", 0.3], ["af_heart", 0.4], ["af_sarah", 0.3]], [["af_heart", 0.6], ["af_nicole", 0.4]]),
  c("female-G", "female", [["af_aoede", 0.4], ["af_heart", 0.4], ["af_river", 0.2]], [["af_aoede", 0.5], ["bf_emma", 0.5]]),
]);
