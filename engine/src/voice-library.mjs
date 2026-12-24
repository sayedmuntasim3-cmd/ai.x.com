export const QWEN_JISAN_ID = "zupona-qwen-jisan";

/** Pure data (no imports) so the landing page bundle can read it. The voices themselves are in narrator.mjs NARRATORS. */
/**
 * The Voice page's library: five original voices per gender plus the new Jisan signature. Rank 1 is the recommended all-rounder and is
 * pre-selected for new users; legacy voices keep their measured relative ranking (18 Dec 2026).
 * The new voices were tested on different passages; their historical score and measured fields remain null.
 * Previews are public/voices/<id>.mp3. New all-rounders preview conversation style.
 * @typedef {{ id: string, name: string, gender: "female" | "male", rank: number, score: number | null, character: { en: string, bn: string }, measured: { wer: number, pitchMovement: number, medianHz: number, wpm: number } | null }} LibraryVoice
 * @type {Readonly<Record<"female" | "male", readonly LibraryVoice[]>>}
 */
export const VOICE_LIBRARY = Object.freeze({
  female: Object.freeze([
    { id: "zupona-narrator-rim", name: "Rim", gender: /** @type {const} */ ("female"), rank: 1, score: null, character: { en: "All-rounder · warm and expressive", bn: "সব ধরনের লেখা · উষ্ণ ও প্রাণবন্ত" }, measured: null },
    { id: "zupona-narrator-f2", name: "Ember", gender: /** @type {const} */ ("female"), rank: 2, score: 84.8, character: { en: "Dramatic · rich and low", bn: "নাটকীয় · গভীর ও সমৃদ্ধ" }, measured: { wer: 0.041, pitchMovement: 8.8, medianHz: 170, wpm: 149.7 } },
    { id: "zupona-narrator-f4", name: "Sage", gender: /** @type {const} */ ("female"), rank: 3, score: 73.4, character: { en: "Explainer · calm", bn: "ব্যাখ্যাকার · শান্ত" }, measured: { wer: 0.041, pitchMovement: 7.73, medianHz: 185, wpm: 152.3 } },
    { id: "zupona-narrator-f3", name: "Wren", gender: /** @type {const} */ ("female"), rank: 4, score: 72.2, character: { en: "Storyteller · young", bn: "গল্পকার · তরুণ" }, measured: { wer: 0.053, pitchMovement: 7.73, medianHz: 177, wpm: 149.2 } },
    { id: "zupona-narrator-f1", name: "Ivy", gender: /** @type {const} */ ("female"), rank: 5, score: 58.1, character: { en: "Documentary · warm", bn: "ডকুমেন্টারি · উষ্ণ" }, measured: { wer: 0.041, pitchMovement: 7.56, medianHz: 186, wpm: 158 } },
  ]),
  male: Object.freeze([
    { id: QWEN_JISAN_ID, name: "Jisan", gender: /** @type {const} */ ("male"), rank: 1, score: null, character: { en: "All-rounder · signature voice", bn: "সব ধরনের লেখা · নিজস্ব কণ্ঠ" }, measured: null },
    { id: "zupona-narrator-2", name: "Finn", gender: /** @type {const} */ ("male"), rank: 2, score: 85, character: { en: "Storyteller · young", bn: "গল্পকার · তরুণ" }, measured: { wer: 0.041, pitchMovement: 9.5, medianHz: 117, wpm: 148.1 } },
    { id: "zupona-narrator-1", name: "Cedar", gender: /** @type {const} */ ("male"), rank: 3, score: 80.2, character: { en: "Documentary · steady", bn: "ডকুমেন্টারি · স্থির" }, measured: { wer: 0.041, pitchMovement: 9.4, medianHz: 123, wpm: 153.6 } },
    { id: "zupona-narrator-3", name: "Atlas", gender: /** @type {const} */ ("male"), rank: 4, score: 74.1, character: { en: "Cinematic · deep and rich", bn: "সিনেমাটিক · গভীর ও সমৃদ্ধ" }, measured: { wer: 0.041, pitchMovement: 9.77, medianHz: 118, wpm: 156.9 } },
    { id: "zupona-narrator-4", name: "Jasper", gender: /** @type {const} */ ("male"), rank: 5, score: 73.3, character: { en: "Explainer · bright", bn: "ব্যাখ্যাকার · উজ্জ্বল" }, measured: { wer: 0.053, pitchMovement: 10.46, medianHz: 137, wpm: 156.9 } },
    { id: "zupona-narrator-jisan", name: "Jisan (original)", gender: /** @type {const} */ ("male"), rank: 6, score: null, character: { en: "All-rounder · clear and expressive", bn: "সব ধরনের লেখা · স্পষ্ট ও প্রাণবন্ত" }, measured: null },
  ]),
});

/** Emon is the original Phonon Easton voice; an independent Text → Voice-only ID. */
export const EMON_VOICE_ID = "zupona-phonon-easton";
/** @type {LibraryVoice} */
const emon = Object.freeze({
  id: EMON_VOICE_ID, name: "Emon", gender: "male", rank: 2, score: null,
  character: { en: "Storyteller · natural American English", bn: "গল্পকার · স্বাভাবিক আমেরিকান ইংরেজি" }, measured: null,
});
/** Only the visible Text → Voice selection changes. Finn's original ID remains valid for old jobs and film paths. */
export const TEXT_VOICE_LIBRARY = Object.freeze({
  female: VOICE_LIBRARY.female,
  male: Object.freeze(VOICE_LIBRARY.male.map(v => v.id === "zupona-narrator-2" ? emon : v)),
});
