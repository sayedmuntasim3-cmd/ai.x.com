export const QWEN_JISAN_ID = "zupona-qwen-jisan";

/** Pure data (no imports) so the landing page bundle can read it. The voices themselves are in narrator.mjs NARRATORS. */
/**
 * The Voice page's library, cut and re-ranked on 24 Dec 2026 (docs/voices/bench-2026-12-23/VOICE-RANKING.md).
 * score = UTMOSv2 naturalness (machine only, 1-5), the mean of two passages; noise is about 0.1-0.2, so close scores are a tie.
 * measured = the same two passages (wer: the first one; the second holds dates the recogniser writes in digits).
 * Order: best score first after the owner's own picks (signature Jisan and Maya). Scores remain measurements, not owner rankings.
 * Previews are public/voices/<id>.mp3. All-rounders preview conversation style.
 * @typedef {{ id: string, name: string, gender: "female" | "male", rank: number, score: number | null, character: { en: string, bn: string }, measured: { wer: number, pitchMovement: number, medianHz: number, wpm: number } | null, niche?: { en: string, bn: string }, tone?: { en: string, bn: string } }} LibraryVoice
 * tone: one word for how it sounds, beside the rank.
 * niche: the kind of film a voice suits, shown small under its name on the Voice page (the owner's order, 31 Dec 2026). New Documentary's is
 * measured (the niche bake-off); the others follow the way the voice reads, "All categories" for the all-rounders.
 * @type {Readonly<Record<"female" | "male", readonly LibraryVoice[]>>}
 */
export const VOICE_LIBRARY = Object.freeze({
  female: Object.freeze([
    { id: "zupona-narrator-f2", name: "Maya", gender: /** @type {const} */ ("female"), rank: 1, score: 3.67, character: { en: "Dramatic · rich and low", bn: "নাটকীয় · গভীর ও সমৃদ্ধ" }, measured: { wer: 0.041, pitchMovement: 8.6, medianHz: 171, wpm: 148 } },
    { id: "zupona-narrator-rim", name: "Rim", gender: /** @type {const} */ ("female"), rank: 2, score: 3.71, character: { en: "All-rounder · warm and expressive", bn: "সব ধরনের লেখা · উষ্ণ ও প্রাণবন্ত" }, measured: { wer: 0.041, pitchMovement: 8.8, medianHz: 172, wpm: 165 } },
    { id: "zupona-narrator-f3", name: "Wren", gender: /** @type {const} */ ("female"), rank: 3, score: 3.66, character: { en: "Storyteller · young", bn: "গল্পকার · তরুণ" }, measured: { wer: 0.053, pitchMovement: 7.8, medianHz: 177, wpm: 146 } },
  ]),
  male: Object.freeze([
    { id: QWEN_JISAN_ID, name: "Jisan", gender: /** @type {const} */ ("male"), rank: 1, score: 3.67, character: { en: "All-rounder · signature voice", bn: "সব ধরনের লেখা · নিজস্ব কণ্ঠ" }, measured: { wer: 0.041, pitchMovement: 9.0, medianHz: 106, wpm: 173 } },
    { id: "zupona-narrator-jisan", name: "Jisan (original)", gender: /** @type {const} */ ("male"), rank: 2, score: 3.91, character: { en: "All-rounder · clear and expressive", bn: "সব ধরনের লেখা · স্পষ্ট ও প্রাণবন্ত" }, measured: { wer: 0.041, pitchMovement: 9.6, medianHz: 118, wpm: 163 } },
    { id: "zupona-narrator-1", name: "Cedar", gender: /** @type {const} */ ("male"), rank: 3, score: 3.81, character: { en: "Documentary · steady", bn: "ডকুমেন্টারি · স্থির" }, measured: { wer: 0.041, pitchMovement: 9.2, medianHz: 124, wpm: 152 } },
    { id: "zupona-narrator-2", name: "Finn", gender: /** @type {const} */ ("male"), rank: 4, score: 3.76, character: { en: "Storyteller · young", bn: "গল্পকার · তরুণ" }, measured: { wer: 0.041, pitchMovement: 9.4, medianHz: 116, wpm: 145 } },
  ]),
});

/**
 * Taken out of the picker on 24 Dec 2026 (weakest scores of their gender). Recipes, previews and ids still work, so an old
 * page or a scheduled film does not break, and a voice can come back by moving its row up.
 * @type {Readonly<Record<"female" | "male", readonly LibraryVoice[]>>}
 */
export const RETIRED_VOICES = Object.freeze({
  female: Object.freeze([
    { id: "zupona-narrator-f4", name: "Sage", gender: /** @type {const} */ ("female"), rank: 4, score: 3.59, character: { en: "Explainer · calm", bn: "ব্যাখ্যাকার · শান্ত" }, measured: { wer: 0.041, pitchMovement: 7.7, medianHz: 185, wpm: 148 } },
    { id: "zupona-narrator-f1", name: "Ivy", gender: /** @type {const} */ ("female"), rank: 5, score: 3.49, character: { en: "Documentary · warm", bn: "ডকুমেন্টারি · উষ্ণ" }, measured: { wer: 0.041, pitchMovement: 7.1, medianHz: 188, wpm: 154 } },
  ]),
  male: Object.freeze([
    { id: "zupona-narrator-4", name: "Jasper", gender: /** @type {const} */ ("male"), rank: 5, score: 3.58, character: { en: "Explainer · bright", bn: "ব্যাখ্যাকার · উজ্জ্বল" }, measured: { wer: 0.053, pitchMovement: 10.8, medianHz: 138, wpm: 151 } },
    { id: "zupona-narrator-3", name: "Atlas", gender: /** @type {const} */ ("male"), rank: 6, score: 3.57, character: { en: "Cinematic · deep and rich", bn: "সিনেমাটিক · গভীর ও সমৃদ্ধ" }, measured: { wer: 0.041, pitchMovement: 9.6, medianHz: 118, wpm: 152 } },
  ]),
});

/** The small line of a voice that reads any kind of film. */
const ALL_CATEGORIES = Object.freeze({ en: "All categories", bn: "সব ক্যাটাগরি" });
/** Emon is the original Phonon Easton voice; an independent Text → Voice-only ID. */
export const EMON_VOICE_ID = "zupona-phonon-easton";
/** @type {LibraryVoice} */
export const EMON_VOICE = Object.freeze({
  id: EMON_VOICE_ID, name: "Emon", gender: "male", rank: 4, score: null, tone: { en: "Natural", bn: "স্বাভাবিক" }, niche: ALL_CATEGORIES,
  character: { en: "All-rounder · natural American English", bn: "সব ধরনের লেখা · স্বাভাবিক আমেরিকান ইংরেজি" }, measured: null,
});
/** Zoey is the licensed Phonon Zoey voice (Apache-2.0, pinned like Emon): the owner chose her by ear on 27 Dec 2026. Text → Voice only. */
export const ZOEY_VOICE_ID = "zupona-phonon-zoey";
/** @type {LibraryVoice} */
export const ZOEY_VOICE = Object.freeze({
  id: ZOEY_VOICE_ID, name: "Zoey", gender: "female", rank: 2, score: null, tone: { en: "Natural", bn: "স্বাভাবিক" }, niche: ALL_CATEGORIES,
  character: { en: "All-rounder · natural American English", bn: "সব ধরনের লেখা · স্বাভাবিক আমেরিকান ইংরেজি" }, measured: null,
});
/** Voices read by render/phonon-text.py (licensed Phonon voices): Text → Voice only. @type {readonly string[]} */
export const PHONON_VOICE_IDS = Object.freeze([EMON_VOICE_ID, ZOEY_VOICE_ID]);
/** Victor (called New Documentary until the owner named him on 31 Dec 2026; the id is unchanged): designed from a text description, no real person (docs/voices/documentary-2026-12-24). Text → Voice only. */
export const DOCUMENTARY_VOICE_ID = "zupona-documentary";
/** @type {LibraryVoice} */
const documentary = Object.freeze({
  id: DOCUMENTARY_VOICE_ID, name: "Victor", gender: "male", rank: 1, score: 4.01,
  character: { en: "Documentary · calm and deep", bn: "ডকুমেন্টারি · শান্ত ও গভীর" }, measured: { wer: 0, pitchMovement: 10.5, medianHz: 88, wpm: 156 },
  // 28 Dec 2026 niche bake-off (local/research/voice-niche on branch claude/voice-niche-bakeoff): every male voice read one passage at the
  // measured niche pace (top channels 167-181 words a minute, pauses included). New Documentary read 180 natively and scored highest
  // (UTMOSv2 4.00, aesthetics 6.68/8.19); next were Jisan (original) story 3.89 and Jisan 3.84. No female voice won clearly, so none is marked.
  niche: { en: "Engineering Disaster", bn: "ইঞ্জিনিয়ারিং ডিজাস্টার" }, tone: { en: "Deep", bn: "গভীর" },
});
/**
 * The studio's storytellers, chosen 25 Dec 2026 from the designed voices by how near their readings are to human narrators in melody,
 * phrase change and pauses (docs/missions/voice-hero/STATE.md): measured, not a listener's score. No real person.
 * @type {LibraryVoice}
 */
const miles = Object.freeze({
  id: "zupona-miles", name: "Miles", gender: "male", rank: 2, score: 3.97, tone: { en: "Warm", bn: "উষ্ণ" }, niche: { en: "Megaprojects", bn: "মেগাপ্রজেক্ট" },
  character: { en: "Storyteller · warm and lively", bn: "গল্পকার · উষ্ণ ও প্রাণবন্ত" }, measured: { wer: 0, pitchMovement: 12, medianHz: 113, wpm: 156 },
});
/** @type {LibraryVoice} */
const clara = Object.freeze({
  id: "zupona-clara", name: "Clara", gender: "female", rank: 1, score: 3.56, tone: { en: "Soft", bn: "নরম" }, niche: { en: "True Stories", bn: "সত্যি ঘটনা" },
  character: { en: "Storyteller · light, soft and sweet", bn: "গল্পকার · হালকা, নরম ও মিষ্টি" }, measured: { wer: 0, pitchMovement: 10.2, medianHz: 220, wpm: 159 },
});
/** Voices read by render/documentary-voice.mjs from their reference recording (render/voices/<name>-reference.flac): Text → Voice only, slow. @type {readonly string[]} */
export const STUDIO_VOICE_IDS = Object.freeze([DOCUMENTARY_VOICE_ID, miles.id, clara.id]);
/** @param {readonly LibraryVoice[]} list @param {string} id */
const kept = (list, id) => /** @type {LibraryVoice} */ (list.find((v) => v.id === id));
/**
 * The Voice page's visible list (25 Dec 2026, the owner gave the choice away: what is world class goes on the page,
 * what is not comes off). Maya and Emon came off with the weakest marks. Every voice not here keeps its recipe, preview and id for old
 * jobs and films, but is not offered and not accepted for a new voice. Zoey was added on 27 Dec 2026, the owner's own pick by ear.
 * 31 Dec 2026, the owner: New Documentary stays the main voice; Rim comes off (not to his taste); a good voice that had come off by mistake
 * goes back. Emon is back ON TRIAL, last in the list: the owner had taken him off himself because he sounded robotic, and wants to hear him again.
 * Order (31 Dec 2026, local/research/voice-hero/round13-page.jsonl with rounds 5 and 8; naturalness, then enjoyment / production quality):
 * Miles 3.98, 6.59/8.24 and New Documentary 3.93, 6.63/8.26 (a tie; the owner's main voice stays first), Jisan 3.8, 6.5/8.2, Emon 3.5, 6.4/8.0;
 * Clara 3.70, 6.58/8.09 and Zoey 3.71, 6.45/7.93 (a tie in naturalness, Clara ahead in the other two). A machine's marks, not a listener's.
 */
export const TEXT_VOICE_LIBRARY = Object.freeze({
  female: Object.freeze([clara, ZOEY_VOICE]),
  male: Object.freeze([documentary, miles, Object.freeze({ ...kept(VOICE_LIBRARY.male, "zupona-narrator-jisan"), rank: 3, niche: ALL_CATEGORIES, tone: { en: "Clear", bn: "স্পষ্ট" } }), EMON_VOICE]),
});
