/**
 * The Zupona narrator: the studio's own free voice for American English documentaries.
 *
 * Engine: Kokoro-82M v1.0 (Apache-2.0 weights, runs on a CPU, no account, no per-character fee),
 * through kokoro-onnx (MIT). The narrator is one fixed blend of three of its stock voice styles,
 * so it sounds like no single stock voice and imitates no real person or company voice.
 * Measured on 19 Nov 2026 (docs/VOICE_SYSTEM.md, "Free narrator"): every word of a 76-word
 * documentary passage heard back by Whisper small.en; 0.3 s of CPU per second of speech.
 *
 * What it never does: speak Arabic, speak Quran text (recitation is always a human recording),
 * or stand in for the owner's own voice. Those lines are refused, with the reason, before any
 * sound is made. Pure module: no I/O; render/narrate.mjs runs it.
 */
import { msg } from "./messages.mjs";

/**
 * @typedef {"cinematic" | "historical" | "science" | "nature" | "investigative" | "islamic-calm"} PresetId
 * @typedef {{ id: PresetId, name: string, speed: number, sentencePause: number, questionPause: number, endPause: number, use: string }} DeliveryPreset
 * @typedef {{ term: string, say: string }} LexiconEntry
 * @typedef {{ text: string, said: string, speed: number, emphasis: boolean, pauseAfter: number }} NarrationClause
 * @typedef {{ text: string, said: string, pauseAfter: number, clauses: NarrationClause[] }} NarrationSentence
 * @typedef {{ scene: string, text: string, sentences: NarrationSentence[] }} NarrationJob
 * @typedef {{ characters: string[], character_start_times_seconds: number[], character_end_times_seconds: number[] }} Alignment
 */

export const ZUPONA_NARRATOR = Object.freeze({
  id: "zupona-narrator-1",
  name: "Zupona Narrator",
  engine: "Kokoro-82M v1.0 via kokoro-onnx 0.6",
  license: "Apache-2.0 (model and voice styles); kokoro-onnx MIT",
  versions: Object.freeze(["en-US"]),
  phonemes: "en-us",
  /** Weighted blend of Kokoro voice styles: a warm low American voice carrying most of the identity. */
  voice: Object.freeze([["am_michael", 0.6], ["am_fenrir", 0.25], ["bm_george", 0.15]]),
  /** The files narrate.mjs checks before use (release model-files-v1.0 of kokoro-onnx). */
  files: Object.freeze({
    model: { name: "kokoro-v1.0.onnx", sha256: "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5" },
    voices: { name: "voices-v1.0.bin", sha256: "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d" },
  }),
});

/**
 * The tension read shared by the cinematic narrators (18 Dec 2026, owner: "introduce subtle mystery and
 * suspense when the story becomes intense ... meaningful pauses ... without overacting"). A sentence that
 * turns the story (a failure, a warning, a death, a "but", "nobody", "never") is read a little slower and is
 * followed by a slightly longer silence, so the next line lands as a reveal. Small numbers on purpose.
 */
const TENSION = Object.freeze({
  tenseWords: /\b(but|yet|until|suddenly|nobody|no one|never|nothing|collapsed?|failed|failure|fail|crack(?:ed|s)?|warning|warned|disaster|catastroph\w*|dead|died|killed|gone|too late|mystery|secret|truth|silence)\b/i,
  tenseSpeed: 0.97,
  tensePause: 0.12,
});

/**
 * The studio's own female narrator (owner, 15 Dec 2026: "the platform's own voice, built by us").
 * Not a stock voice and not an imitation of any real person or company voice: a designed point in
 * Kokoro's licensed style space. A Kokoro style is 256 numbers; the first 128 drive the decoder
 * (timbre: the colour of the voice), the last 128 drive the prosody predictor (rhythm, pitch movement,
 * length of sounds). The two halves are blended separately, so the voice can carry one blend's colour
 * and another's calm, measured documentary rhythm. render/kokoro_tts.py joins the halves.
 * Same engine, files and licence as ZUPONA_NARRATOR: no new system, no new dependency.
 */
export const ZUPONA_NARRATOR_F1 = Object.freeze({
  id: "zupona-narrator-f1",
  name: "Zupona Narrator (female)",
  engine: ZUPONA_NARRATOR.engine,
  license: ZUPONA_NARRATOR.license,
  versions: ZUPONA_NARRATOR.versions,
  phonemes: ZUPONA_NARRATOR.phonemes,
  /**
   * Timbre blend (style dims 0-127): a warm, mature American female colour. 18 Dec 2026 (owner: mature,
   * elegant, warm, no excessive brightness): af_aoede replaced af_sarah; measured on the dam paragraph the
   * spectral centroid fell from 3432 to 3111 Hz (darker, warmer) at the same 186 Hz median pitch.
   */
  voice: Object.freeze([["af_heart", 0.45], ["af_aoede", 0.3], ["af_bella", 0.25]]),
  /** Prosody blend (style dims 128-255): the calmer, measured read of a documentary narrator. */
  prosody: Object.freeze([["af_heart", 0.6], ["bf_emma", 0.4]]),
  /** Kokoro's rate factor is multiplied by this. 18 Dec 2026, with the tension read on: 148.7 wpm on the dam paragraph, 154.9 on the Titanic bench (band 140-160). */
  speedScale: 0.95,
  /**
   * The expressive read (16 Dec 2026, after the owner's note "usable; for 9.5/10 it needs more
   * emotion, emphasis and natural rise and fall"). Kokoro has no emotion control, so contrast does it:
   * a livelier prosody blend on the lines that should lift, and the pace moving with the sentence.
   * Measured on the bench paragraph: the `lift` blend keeps the median pitch (192 Hz) and widens the
   * pitch movement from 7.0 to 8.0 semitones (10th to 90th percentile). See expressiveRead().
   */
  expression: Object.freeze({
    /** Prosody blend for a question, an exclamation, a figure or a name, and a short punch line. */
    lift: Object.freeze([["af_heart", 0.45], ["af_kore", 0.25], ["af_bella", 0.3]]),
    /** A sentence of at most `punchWords` words is a punch line: read slower, so it lands. */
    punchWords: 6,
    punchSpeed: 0.94,
    /** A sentence of at least `longWords` words moves a little faster, as a speaker does. */
    longWords: 22,
    longSpeed: 1.04,
    /** The first sentence of a scene with more than one sentence opens a touch slower. */
    openerSpeed: 0.97,
    ...TENSION,
  }),
  files: ZUPONA_NARRATOR.files,
});

/**
 * The studio's younger male narrator (18 Dec 2026, owner: the old male voice sounds too old and viewers
 * would leave; he must stay an adult male documentary voice, not boyish, not too deep). Built like the
 * female narrator: a split Kokoro style, not a stock voice and no copy of any real person or company voice.
 * Research traits (docs/VOICE_SYSTEM.md): median pitch mid-male not very deep, 140-155 wpm, warm and bright
 * rather than thick, clear, conversational storytelling movement. Timbre (dims 0-127) is a lighter, brighter
 * blend of younger stock male styles around am_michael; prosody (128-255) is livelier (am_liam, am_puck), so
 * the pitch moves more than the old narrator's.
 */
export const ZUPONA_NARRATOR_2 = Object.freeze({
  id: "zupona-narrator-2",
  name: "Zupona Narrator (male, young)",
  engine: ZUPONA_NARRATOR.engine,
  license: ZUPONA_NARRATOR.license,
  versions: ZUPONA_NARRATOR.versions,
  phonemes: ZUPONA_NARRATOR.phonemes,
  voice: Object.freeze([["am_michael", 0.4], ["am_echo", 0.25], ["am_puck", 0.2], ["am_liam", 0.15]]),
  prosody: Object.freeze([["am_liam", 0.4], ["am_puck", 0.2], ["am_michael", 0.4]]),
  /** Measured 18 Dec 2026: rate factor 0.85 (0.92 x 0.92) reads about 150 wpm with the documentary pauses. */
  speedScale: 0.92,
  files: ZUPONA_NARRATOR.files,
});

/**
 * The studio's cinematic male narrator (18 Dec 2026, owner: "a deep, rich, mature, naturally resonant male
 * voice ... calm, deep cinematic tone ... avoid artificial bass"). A split Kokoro style like the others, not a
 * stock voice and no copy of any real narrator. Timbre adds am_onyx for depth and am_fenrir for body around
 * am_michael; measured on the dam paragraph the spectral centroid is 2419 Hz (narrator-2: 2659, narrator-1:
 * 2578), so darker and fuller with no low-frequency boost; median pitch 121 Hz. Prosody keeps am_liam's
 * movement (8.4 semitones, 10th to 90th percentile), and the expressive and tension reads are on.
 */
export const ZUPONA_NARRATOR_3 = Object.freeze({
  id: "zupona-narrator-3",
  name: "Zupona Narrator (male, cinematic)",
  engine: ZUPONA_NARRATOR.engine,
  license: ZUPONA_NARRATOR.license,
  versions: ZUPONA_NARRATOR.versions,
  phonemes: ZUPONA_NARRATOR.phonemes,
  voice: Object.freeze([["am_michael", 0.45], ["am_onyx", 0.3], ["am_fenrir", 0.25]]),
  prosody: Object.freeze([["am_michael", 0.5], ["am_liam", 0.3], ["bm_george", 0.2]]),
  /** Measured 18 Dec 2026 with the tension read: 144.8 wpm on the dam paragraph, 153.7 on the Titanic bench. */
  speedScale: 0.97,
  expression: Object.freeze({
    lift: Object.freeze([["am_michael", 0.4], ["am_liam", 0.35], ["am_puck", 0.25]]),
    punchWords: 6,
    punchSpeed: 0.94,
    longWords: 22,
    longSpeed: 1.04,
    openerSpeed: 0.97,
    ...TENSION,
  }),
  files: ZUPONA_NARRATOR.files,
});

/**
 * Where a narrator with an `expression` lifts and how its pace moves, sentence by sentence.
 * Returns, for every clause of the job, its speed factor and whether it takes the `lift` prosody.
 * A narrator without `expression` gets factor 1 and no lift everywhere (the read is unchanged).
 * A sentence that turns the story (TENSION) is read slower and leaves `pause` extra seconds after it.
 * @param {{ expression?: { punchWords: number, punchSpeed: number, longWords: number, longSpeed: number, openerSpeed: number, tenseWords?: RegExp, tenseSpeed?: number, tensePause?: number } }} narrator
 * @param {NarrationJob} job
 * @returns {{ factor: number, lift: boolean, pause: number }[][]}
 */
export function expressiveRead(narrator, job) {
  const e = narrator.expression;
  return job.sentences.map((s, i) => {
    if (!e) return s.clauses.map(() => ({ factor: 1, lift: false, pause: 0 }));
    const words = wordCount(s.text.trim());
    const punch = words <= e.punchWords;
    const turn = /[?!]["”’)\]]*\s*$/.test(s.text);
    let factor = punch ? e.punchSpeed : words >= e.longWords ? e.longSpeed : 1;
    if (i === 0 && job.sentences.length > 1 && !punch) factor *= e.openerSpeed;
    const tense = !!e.tenseWords && e.tenseWords.test(s.text);
    if (tense) factor *= e.tenseSpeed ?? 1;
    const last = s.clauses.length - 1;
    return s.clauses.map((c, k) => ({ factor: Math.round(factor * 1000) / 1000, lift: punch || c.emphasis || (turn && k === last), pause: tense && k === last ? e.tensePause ?? 0 : 0 }));
  });
}

/**
 * The voice library's other five voices (18 Dec 2026, docs/VOICE_SYSTEM.md "The voice library"): designed split
 * Kokoro styles like f1 and narrator-2, each measured on the same 60 seconds (Whisper word error rate, pitch
 * movement, pace, peak, loudness) and chosen so the four voices of a gender differ clearly in character
 * (timbre distance between any two at least 3.0 where a near-copy measured 1.6). Not stock voices; no imitation of
 * any real person or company voice. The candidates that did not make it stay in voice-candidates.mjs.
 * @param {string} id @param {string} name @param {readonly (readonly [string, number])[]} voice @param {readonly (readonly [string, number])[]} prosody @param {number} speedScale
 */
const designed = (id, name, voice, prosody, speedScale = 0.92) =>
  Object.freeze({ id, name, engine: ZUPONA_NARRATOR.engine, license: ZUPONA_NARRATOR.license, versions: ZUPONA_NARRATOR.versions, phonemes: ZUPONA_NARRATOR.phonemes, voice: Object.freeze(voice), prosody: Object.freeze(prosody), speedScale, files: ZUPONA_NARRATOR.files });

/** Female, low and rich: the dramatic read (candidate female-C). */
export const ZUPONA_NARRATOR_F2 = designed("zupona-narrator-f2", "Zupona Narrator (female, dramatic)", [["af_river", 0.3], ["af_kore", 0.4], ["af_aoede", 0.3]], [["af_kore", 0.5], ["af_heart", 0.5]]);
/** Female, light and young: the storyteller (candidate female-A). */
export const ZUPONA_NARRATOR_F3 = designed("zupona-narrator-f3", "Zupona Narrator (female, storyteller)", [["af_sky", 0.4], ["af_nova", 0.3], ["af_heart", 0.3]], [["af_nova", 0.5], ["af_heart", 0.5]]);
/** Female, even and calm: the explainer (candidate female-B). */
export const ZUPONA_NARRATOR_F4 = designed("zupona-narrator-f4", "Zupona Narrator (female, explainer)", [["af_alloy", 0.4], ["af_sarah", 0.3], ["af_jessica", 0.3]], [["af_sarah", 0.5], ["bf_emma", 0.5]]);
/** Male, bright and friendly: the explainer (candidate male-N). */
export const ZUPONA_NARRATOR_4 = designed("zupona-narrator-4", "Zupona Narrator (male, explainer)", [["am_eric", 0.5], ["am_liam", 0.3], ["am_puck", 0.2]], [["am_eric", 0.5], ["am_liam", 0.5]]);

/** Separate variants: share the licensed timbre and base prosody; never mutate legacy narrators. */
export const ZUPONA_NARRATOR_JISAN = Object.freeze({ ...ZUPONA_NARRATOR_2, id: "zupona-narrator-jisan", name: "Jisan (all-rounder)" });
export const ZUPONA_NARRATOR_RIM = Object.freeze({ ...ZUPONA_NARRATOR_F2, id: "zupona-narrator-rim", name: "Rim (all-rounder)" });

/** Every narrator the studio can voice a film with; the default male is zupona-narrator-2 (zupona-narrator-1 stays available). */
export const NARRATORS = Object.freeze({
  [ZUPONA_NARRATOR.id]: ZUPONA_NARRATOR,
  [ZUPONA_NARRATOR_F1.id]: ZUPONA_NARRATOR_F1,
  [ZUPONA_NARRATOR_2.id]: ZUPONA_NARRATOR_2,
  [ZUPONA_NARRATOR_3.id]: ZUPONA_NARRATOR_3,
  [ZUPONA_NARRATOR_F2.id]: ZUPONA_NARRATOR_F2,
  [ZUPONA_NARRATOR_F3.id]: ZUPONA_NARRATOR_F3,
  [ZUPONA_NARRATOR_F4.id]: ZUPONA_NARRATOR_F4,
  [ZUPONA_NARRATOR_4.id]: ZUPONA_NARRATOR_4,
  [ZUPONA_NARRATOR_JISAN.id]: ZUPONA_NARRATOR_JISAN,
  [ZUPONA_NARRATOR_RIM.id]: ZUPONA_NARRATOR_RIM,
});

export { VOICE_LIBRARY } from "./voice-library.mjs";

/**
 * A narrator by id; no id is the default (ZUPONA_NARRATOR_2); an unknown id is null, never a guess.
 * @param {string | undefined | null} id
 */
export function getNarrator(id) {
  if (id === undefined || id === null || id === "") return ZUPONA_NARRATOR_2;
  return Object.hasOwn(NARRATORS, id) ? NARRATORS[/** @type {keyof typeof NARRATORS} */ (id)] : null;
}

/**
 * What the voice worker needs to make this narrator: timbre blend, optional prosody blend, rate.
 * @param {{ voice: readonly (readonly [string, number])[], prosody?: readonly (readonly [string, number])[], speedScale?: number }} narrator
 * @param {number} speed the preset's (or the clause's) rate
 */
export function voiceFor(narrator, speed) {
  const scale = narrator.speedScale ?? 1;
  return { voice: narrator.voice.map(([v, w]) => [v, w]), ...(narrator.prosody ? { prosody: narrator.prosody.map(([v, w]) => [v, w]) } : {}), speed: Math.round(speed * scale * 1000) / 1000, scale };
}

/**
 * Delivery presets: one narrator, controlled variations. Speed is Kokoro's rate factor; pauses
 * are seconds of silence after a sentence. Calibrated so "cinematic" lands inside the en-US
 * band of 140-160 spoken words a minute (engine/src/versions.mjs) with its pauses included.
 * @type {Readonly<Record<PresetId, DeliveryPreset>>}
 */
export const DELIVERY_PRESETS = Object.freeze({
  cinematic: { id: "cinematic", name: "Cinematic documentary", speed: 0.92, sentencePause: 0.5, questionPause: 0.75, endPause: 0.15, use: "default for documentaries and stories" },
  historical: { id: "historical", name: "Historical storytelling", speed: 0.93, sentencePause: 0.55, questionPause: 0.8, endPause: 0.15, use: "history, biography, archives" },
  science: { id: "science", name: "Science and education", speed: 1, sentencePause: 0.42, questionPause: 0.6, endPause: 0.12, use: "explainers, space, technology" },
  nature: { id: "nature", name: "Nature and wildlife", speed: 0.95, sentencePause: 0.7, questionPause: 0.85, endPause: 0.2, use: "nature, wildlife, landscapes" },
  investigative: { id: "investigative", name: "Investigative and mystery", speed: 0.96, sentencePause: 0.48, questionPause: 0.95, endPause: 0.15, use: "true crime, mysteries, unsolved questions" },
  "islamic-calm": { id: "islamic-calm", name: "Calm Islamic education (English)", speed: 0.96, sentencePause: 0.75, questionPause: 0.85, endPause: 0.2, use: "English Islamic history and education; never Quran recitation" },
});

/** @param {string | undefined | null} id */
export function getPreset(id) {
  return id && Object.hasOwn(DELIVERY_PRESETS, id) ? DELIVERY_PRESETS[/** @type {PresetId} */ (id)] : null;
}

/**
 * The preset a film gets when nobody chose one: Islamic education is calm, the rest cinematic.
 * @param {{ contentType?: string, preset?: string }} film
 */
export function presetFor(film) {
  return getPreset(film.preset) ?? (film.contentType === "islamic" ? DELIVERY_PRESETS["islamic-calm"] : DELIVERY_PRESETS.cinematic);
}

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const ABBREVIATION = /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|St|Mt|Ft|Jr|Sr|Prof|Gen|Col|Capt|Lt|Sgt|Rev|Gov|Sen|Rep|vs|etc|approx|No|Vol|ca|c|e\.g|i\.e|a\.m|p\.m|U\.S|U\.K|[A-Z])\.$/;

/**
 * Sentences of a narration line, keeping every character (whitespace stays on the left part),
 * so the pieces join back to the line exactly. "Dr. Lee", "U.S." and "J. R. R." do not split.
 * @param {string} text
 * @returns {string[]}
 */
export function splitSentences(text) {
  /** @type {string[]} */
  const out = [];
  let start = 0;
  for (const m of text.matchAll(/[.!?…]+["”’)\]]*(\s+)(?=["“‘(\[]?[\p{Lu}\p{N}])/gu)) {
    const end = (m.index ?? 0) + m[0].length - m[1].length;
    if (ABBREVIATION.test(text.slice(Math.max(start, end - 12), end))) continue;
    out.push(text.slice(start, end + m[1].length));
    start = end + m[1].length;
  }
  if (start < text.length) out.push(text.slice(start));
  return out.filter((s) => s.trim());
}

/**
 * The documentary read (task A4): how a narrator breathes inside a sentence, not only between
 * sentences. A comma is a short breath, a dash a little longer, a chapter turn the longest pause
 * in the read; a clause carrying a number or a name is read slower, so it lands. These are
 * numbers of the read itself; the delivery preset still owns the sentence pause and the speed.
 */
export const DOCUMENTARY_READ = Object.freeze({
  /** Seconds of silence where a comma divides a clause (a breath, not a stop). */
  commaPause: 0.24,
  /** A semicolon or a colon holds a beat longer than a comma. */
  strongPause: 0.3,
  /** A dash is the read's own dramatic beat. */
  dashPause: 0.32,
  /** The pause after the last sentence of a chapter (the longest in a film). */
  chapterPause: 1.2,
  /** Numbers and names are read at this share of the preset's speed. */
  emphasisSpeed: 0.94,
  /** A beat after an emphasised clause, so the number stands on its own. */
  emphasisPause: 0.08,
  /** A fragment shorter than this many words is never cut off as its own clause. */
  minClauseWords: 3,
});

const CLAUSE_BREAK = /([,;:—–])(\s+)|\s[-–—]\s+/g;
const EMPHASIS_WORD = /\b(million|billion|trillion|thousand|percent|hundred)\b/i;

/** @param {string} s */
const wordCount = (s) => s.split(/\s+/).filter(Boolean).length;

/**
 * What the clause's own punctuation asks for, in seconds of silence.
 * @param {string} clause
 */
export function clausePause(clause) {
  const tail = clause.trimEnd();
  if (/[—–]$/.test(tail) || /\s-$/.test(tail)) return DOCUMENTARY_READ.dashPause;
  if (/[;:]$/.test(tail)) return DOCUMENTARY_READ.strongPause;
  return DOCUMENTARY_READ.commaPause;
}

/**
 * Does this clause carry something a listener must catch: a figure, a price, a share, or a name?
 * A capital inside the clause (not its first word) is a name; a digit, or a word like "billion",
 * is a figure. Nothing is guessed beyond that.
 * @param {string} clause
 */
export function carriesEmphasis(clause) {
  const text = clause.trim();
  if (/\d/.test(text)) return true;
  if (/[$£€%]/.test(text)) return true;
  if (EMPHASIS_WORD.test(text)) return true;
  const words = text.split(/\s+/).slice(1);
  return words.some((w) => /^["'“‘(\[]?[A-Z]/.test(w) && !/^(I|I'm|I've|I'll)$/.test(w));
}

/**
 * The clauses of one sentence, every character kept (whitespace stays on the left part), so the
 * pieces join back to the sentence exactly. A decimal (3.5), a thousands comma (1,200) and a
 * clock time (7:14) are never cut, and a fragment under three words is not its own clause.
 * @param {string} text
 * @returns {string[]}
 */
export function splitClauses(text) {
  /** @type {string[]} */
  const out = [];
  let start = 0;
  for (const m of text.matchAll(CLAUSE_BREAK)) {
    const at = m.index ?? 0;
    const end = at + m[0].length;
    const between = text.slice(at - 1, at + 2);
    // A thousands comma (1,200) and a clock time (7:14) are parts of one figure, not a breath.
    if (/\d[,:]\d/.test(between)) continue;
    const left = text.slice(start, end);
    const right = text.slice(end);
    if (wordCount(left) < DOCUMENTARY_READ.minClauseWords || wordCount(right) === 0) continue;
    out.push(left);
    start = end;
  }
  if (start < text.length) out.push(text.slice(start));
  return out.filter((s) => s.trim());
}

/**
 * Hard names spelled the way the lexicon says them (S4's pronunciation lexicon).
 * @param {string} text @param {LexiconEntry[]} lexicon
 */
export function sayWithLexicon(text, lexicon) {
  if (!lexicon.length) return text;
  const sorted = [...lexicon].sort((a, b) => b.term.length - a.term.length);
  const esc = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${sorted.map((e) => esc(e.term)).join("|")})(?![\\p{L}\\p{N}])`, "gu");
  const say = new Map(sorted.map((e) => [e.term, e.say]));
  return text.replace(re, (m) => say.get(m) ?? m);
}

/**
 * What the narrator will say, scene by scene, or why it will not.
 *
 * Each sentence carries its clauses: the read pauses at every comma and reads a clause with a number
 * or a name slightly slower (DOCUMENTARY_READ), while the preset keeps the pause at a sentence end.
 * A scene listed in `chapterStarts` ends a chapter, so its last pause is the chapter turn (1.2 s).
 * @param {{ lines: { scene: string, text: string }[], versionId?: string, contentType?: string, preset?: DeliveryPreset, lexicon?: LexiconEntry[], chapterStarts?: string[] }} input
 * @returns {{ ok: boolean, blocked: ReturnType<typeof msg> | null, preset: DeliveryPreset, jobs: NarrationJob[], refused: { scene: string, reason: ReturnType<typeof msg> }[] }}
 */
export function planNarration({ lines, versionId = "en-US", contentType = "documentary", preset, lexicon = [], chapterStarts = [] }) {
  const p = preset ?? presetFor({ contentType });
  if (contentType === "quran_recitation") return { ok: false, blocked: msg("narrator.quran"), preset: p, jobs: [], refused: [] };
  if (!ZUPONA_NARRATOR.versions.includes(versionId)) return { ok: false, blocked: msg("narrator.language", { version: versionId }), preset: p, jobs: [], refused: [] };
  const turns = new Set(chapterStarts);
  /** @type {NarrationJob[]} */
  const jobs = [];
  /** @type {{ scene: string, reason: ReturnType<typeof msg> }[]} */
  const refused = [];
  for (const line of lines) {
    if (ARABIC.test(line.text)) { refused.push({ scene: line.scene, reason: msg("narrator.arabicLine") }); continue; }
    const parts = splitSentences(line.text);
    if (!parts.length) continue;
    jobs.push({
      scene: line.scene,
      text: line.text,
      sentences: parts.map((s, i) => {
        const end = i === parts.length - 1;
        const pause = end ? (turns.has(line.scene) ? DOCUMENTARY_READ.chapterPause : p.endPause) : /\?["”’)\]]*\s*$/.test(s) ? p.questionPause : p.sentencePause;
        const pieces = splitClauses(s.trim());
        const clauses = pieces.map((c, k) => {
          const emphasis = carriesEmphasis(c);
          const last = k === pieces.length - 1;
          const gap = last ? pause : clausePause(c) + (emphasis ? DOCUMENTARY_READ.emphasisPause : 0);
          return { text: c, said: sayWithLexicon(c.trim(), lexicon), speed: emphasis ? Math.round(p.speed * DOCUMENTARY_READ.emphasisSpeed * 1000) / 1000 : p.speed, emphasis, pauseAfter: Math.round(gap * 1000) / 1000 };
        });
        return { text: s, said: sayWithLexicon(s.trim(), lexicon), pauseAfter: pause, clauses };
      }),
    });
  }
  return { ok: true, blocked: null, preset: p, jobs, refused };
}

/**
 * Character timings for captions from the measured sentence times: exact at every sentence
 * edge, spread evenly over the letters inside a sentence. Joins back to the line as written.
 * @param {NarrationJob} job @param {{ start: number, end: number }[]} marks
 * @returns {Alignment | null}
 */
export function sentenceAlignment(job, marks) {
  if (marks.length !== job.sentences.length) return null;
  /** @type {Alignment} */
  const out = { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] };
  job.sentences.forEach((s, i) => {
    const chars = [...s.text];
    const { start, end } = marks[i];
    const next = marks[i + 1]?.start ?? end;
    const spoken = chars.length - (s.text.length - s.text.trimEnd().length);
    chars.forEach((c, k) => {
      const t0 = k < spoken ? start + ((end - start) * k) / spoken : end + ((next - end) * (k - spoken)) / Math.max(1, chars.length - spoken);
      const t1 = k < spoken ? start + ((end - start) * (k + 1)) / spoken : end + ((next - end) * (k + 1 - spoken)) / Math.max(1, chars.length - spoken);
      out.characters.push(c);
      out.character_start_times_seconds.push(Math.round(t0 * 1000) / 1000);
      out.character_end_times_seconds.push(Math.round(t1 * 1000) / 1000);
    });
  });
  return out;
}

/**
 * The narration's own checks: pace inside the version's band and no clipped peak.
 * @param {{ seconds: number, words: number, peak: number }[]} takes
 * @param {{ min: number, max: number }} band spoken words a minute (versions.mjs narrationWpm)
 */
export function narrationCheck(takes, band) {
  const seconds = takes.reduce((a, t) => a + t.seconds, 0);
  const words = takes.reduce((a, t) => a + t.words, 0);
  const wpm = seconds > 0 ? Math.round((words / seconds) * 600) / 10 : 0;
  const peak = takes.reduce((a, t) => Math.max(a, t.peak), 0);
  /** @type {ReturnType<typeof msg>[]} */
  const problems = [];
  if (seconds > 0 && (wpm < band.min || wpm > band.max)) problems.push(msg("narrator.pace", { wpm, min: band.min, max: band.max }));
  if (peak >= 0.999) problems.push(msg("narrator.clipped", { peak }));
  return { seconds: Math.round(seconds * 10) / 10, words, wpm, peak, ok: problems.length === 0, problems };
}
