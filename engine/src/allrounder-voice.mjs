/** Explicit, opt-in delivery variants; existing narrator IDs never receive these changes.
 * Matched five-context English lab samples (23 Dec 2026) measured word recognition and acoustic
 * limits, not human-listener preference or authenticity.
 */
export const ALLROUNDER_IDS = Object.freeze(["zupona-narrator-jisan", "zupona-narrator-rim"]);
export const ALLROUNDER_STYLES = Object.freeze(["conversation", "explain", "news", "story", "promotion"]);
export const DEFAULT_ALLROUNDER_STYLE = "conversation";
/** @param {unknown} id */
export const isAllrounder = (id) => ALLROUNDER_IDS.some((v) => v === id);
/** @param {unknown} style */
export const isAllrounderStyle = (style) => ALLROUNDER_STYLES.some((v) => v === style);
const JISAN = Object.freeze({
  conversation: { speed: 1.02, sentencePause: .27, questionPause: .35, endPause: .12 },
  explain: { speed: 1, sentencePause: .38, questionPause: .46, endPause: .12 },
  news: { speed: 1.02, sentencePause: .36, questionPause: .43, endPause: .12 },
  story: { speed: .96, sentencePause: .45, questionPause: .60, endPause: .15 },
  promotion: { speed: .99, sentencePause: .38, questionPause: .48, endPause: .15 },
});
const RIM = Object.freeze({
  conversation: { speed: 1, sentencePause: .32, questionPause: .42, endPause: .13 },
  explain: { speed: .83, sentencePause: .40, questionPause: .55, endPause: .13 },
  news: { speed: 1.01, sentencePause: .39, questionPause: .50, endPause: .13 },
  story: { speed: .97, sentencePause: .47, questionPause: .58, endPause: .15 },
  promotion: { speed: .88, sentencePause: .39, questionPause: .48, endPause: .13 },
});
const JISAN_LIFT = [["am_liam", .45], ["am_puck", .25], ["am_michael", .3]];
const RIM_LIFT = [["af_kore", .43], ["af_heart", .47], ["af_bella", .1]];
/** @param {number} n */
const rounded = (n) => Math.round(n * 1000) / 1000;
/** @param {string} text */
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
/** @param {string} id @param {string} style */
export function allrounderProfile(id, style) {
  if (!isAllrounder(id) || !isAllrounderStyle(style)) throw new Error("Invalid all-rounder voice/style");
  return (id === "zupona-narrator-jisan" ? JISAN : RIM)[/** @type {keyof typeof JISAN} */ (style)];
}
/** Rim uses the profile's own plan; Jisan retains the original plan's clause structure.
 * @param {string} id @param {string} style */
export function allrounderPlanPreset(id, style) {
  const p = allrounderProfile(id, style);
  return id === "zupona-narrator-rim" ? { id: style, name: style, use: "All-rounder English delivery", ...p } : null;
}
/** @param {import("./narrator.mjs").NarrationJob} job @param {string} id @param {string} style @param {{ scale: number }} voice */
export function allrounderSentences(job, id, style, voice) {
  const p = allrounderProfile(id, style);
  return job.sentences.map((s, i) => {
    const count = words(s.text);
    const question = /\?["”’)\]]*\s*$/.test(s.text);
    const turn = /[?!]["”’)\]]*\s*$/.test(s.text);
    const emphasized = s.clauses.some((c) => c.emphasis);
    if (id === "zupona-narrator-jisan") {
      const rate = voice.scale * p.speed * (count <= 6 ? .985 : count >= 22 ? 1.015 : 1) * (emphasized ? .98 : 1);
      // Measured educational retune: round original recipe, apply .855, round again.
      const speed = (/** @type {number} */ n) => style === "explain" ? rounded(rounded(n) * .855) : rounded(n);
      const pause = i === job.sentences.length - 1 ? p.endPause : question ? p.questionPause : p.sentencePause;
      const lift = style !== "news" && (turn || count <= 6);
      const clauses = count <= 35 && s.said.length <= 240
        ? [{ text: s.said, speed: speed(rate), pauseAfter: pause, ...(lift ? { prosody: JISAN_LIFT } : {}) }]
        : s.clauses.map((c, k) => ({ text: c.said, speed: speed(rate * (c.emphasis ? .98 : 1)), pauseAfter: k === s.clauses.length - 1 ? pause : Math.min(c.pauseAfter, .19), ...(lift ? { prosody: JISAN_LIFT } : {}) }));
      return { text: s.said, pauseAfter: pause, clauses };
    }
    // Rim's independently measured recipe keeps stronger punctuation breaks.
    const pieces = s.clauses.length < 2 || count > 25 || /[:;—–]/.test(s.text)
      ? s.clauses
      : [{ text: s.text, said: s.said, speed: p.speed * (emphasized && ["explain", "news"].includes(style) ? .99 : 1), emphasis: emphasized, pauseAfter: s.pauseAfter }];
    return { text: s.said, pauseAfter: s.pauseAfter, clauses: pieces.map((c, k) => ({
      text: c.said, speed: rounded(c.speed * voice.scale),
      ...(turn && k === pieces.length - 1 && style !== "news" ? { prosody: RIM_LIFT } : {}),
      pauseAfter: rounded(k < pieces.length - 1 ? Math.min(c.pauseAfter, .22) : c.pauseAfter),
    })) };
  });
}
