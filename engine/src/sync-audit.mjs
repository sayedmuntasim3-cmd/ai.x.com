/**
 * The sync auditor (round 3, BIG-5 part 3): does every picture, card, graphic and sound land on the word it
 * belongs to?
 *
 * The owner's recording is the clock (`run/words.json`: the words with their own start and end). A cut that
 * falls in the middle of a word, a number card that appears before the number is said, a mechanism whose
 * failure moment is not on "snapped", an SFX that fires away from its event — each of those is what makes a
 * film feel machine-made. This module measures them in code, per shot, against the words.
 *
 * Pure: takes the shot plan, the words and the sound cues; returns the numbers. The pass mark is the task's own
 * (95 % of items within 0.3 s); nothing here is loosened by a caller.
 */

/** The house rule (BIG-5 part 3): an item this far from its word is late or early; more than 5 % of them fails. */
export const SYNC = Object.freeze({
  withinSeconds: 0.3,
  failShare: 0.05,
  /** A cut may sit this far inside a word's own span and still be on it (a word is not a point). */
  wordSpanSlack: 0.02,
});

/** The plan's designed types that can carry a number (engine/src/shot-plan.mjs DESIGNED_TYPES). */
export const NUMBER_CARD_TYPES = new Set(["card", "stat", "kinetic-type", "quote", "document", "timeline", "diagram", "counter", "number"]);

/**
 * W10h: a number card IS the number ("114", "60%", a counter, a stat). A phrase card that merely contains a number
 * ("Created after a building collapse in 1974") starts with its phrase, so it is synced to its first word like any
 * other cut, not dragged to the number in the middle of its own sentence (which would show "...collapse in" late).
 * @param {any} s
 */
export function isNumberCard(s) {
  if (s?.counter) return true;
  const type = String(s?.type);
  if (!NUMBER_CARD_TYPES.has(type)) return false;
  if (type === "stat" || type === "counter" || type === "number") return true;
  const words = String(s?.text ?? s?.subject ?? "").trim().split(/\s+/).filter(Boolean);
  return words.length <= 4;
}

/** Numbers written as words, so a card that says "1,600" matches the narration saying "sixteen hundred". */
const NUMBER_WORDS = Object.freeze({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000 });

/** @param {string} word */
const normWord = (word) => String(word ?? "").toLowerCase().replace(/[^\p{L}\p{N}.]/gu, "");

/**
 * The words of a recording, in order, as { text, start, end }. Accepts the shape run/words.json writes
 * (`{ words: [...] }` or the array itself) and a word without an end gets its neighbour's start.
 * @param {any} words
 * @returns {{ text: string, start: number, end: number }[]}
 */
export function auditWords(words) {
  const list = Array.isArray(words) ? words : Array.isArray(words?.words) ? words.words : [];
  return list
    .map((/** @type {any} */ w, /** @type {number} */ i, /** @type {any[]} */ all) => {
      const start = Number(w?.start ?? w?.startSeconds ?? w?.t);
      const end = Number(w?.end ?? w?.endSeconds ?? all[i + 1]?.start ?? start);
      return { text: normWord(w?.word ?? w?.text ?? ""), start: Number.isFinite(start) ? start : null, end: Number.isFinite(end) ? end : null };
    })
    .filter((/** @type {any} */ w) => w.text && w.start !== null)
    .sort((/** @type {any} */ a, /** @type {any} */ b) => /** @type {number} */ (a.start) - /** @type {number} */ (b.start));
}

/**
 * How far a moment is from the word it belongs to: 0 when it is inside a word's own span, else the distance to
 * the nearest word start. The clock is the recording, so "late" means late against the voice.
 * @param {number} at seconds in the film
 * @param {{ start: number, end: number, text: string }[]} words
 */
export function distanceToWord(at, words) {
  const t = Number(at);
  if (!Number.isFinite(t) || !words.length) return null;
  let best = Infinity;
  for (const w of words) {
    const start = /** @type {number} */ (w.start), end = /** @type {number} */ (w.end);
    if (t >= start - SYNC.wordSpanSlack && t <= end + SYNC.wordSpanSlack) return 0;
    best = Math.min(best, Math.abs(t - start), Math.abs(t - end));
  }
  return Math.round(best * 1000) / 1000;
}

/** A spoken number, as a number: "1,600" → 1600, "sixteen hundred" is not folded (it is two words). @param {string} text */
export function numberOf(text) {
  const m = /(\d[\d,.]*)/.exec(String(text ?? ""));
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * Where a number is said: the first word that is that number (digits), or the word just before "hundred" /
 * "thousand" when the value is a word count. Null when the film never says it.
 * W10: with `near` (the card's own time) the mention closest to the card wins, not the film's first one: a film that says
 * "114" six times has six cards, and each belongs to its own mention (Hyatt: a card at 262 s was measured against 17 s).
 * @param {number} value @param {{ text: string, start: number }[]} words @param {number} [near]
 */
export function numberSpokenAt(value, words, near) {
  const asDigits = new Set([String(value), String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",")]);
  if (Number.isFinite(near)) {
    /** @type {number[]} */
    const hits = [];
    for (const w of words) if (asDigits.has(String(w.text).replace(/[.,;:!?%]+$/, "")) || asDigits.has(/^\d[\d,]*/.exec(String(w.text))?.[0] ?? "")) hits.push(w.start); // "40-story" (auditWords keeps it as "40story") says 40
    for (let i = 0; i < words.length; i += 1) {
      const n = NUMBER_WORDS[/** @type {keyof typeof NUMBER_WORDS} */ (words[i].text.toLowerCase().replace(/[^a-z-]/g, "").split("-")[0])]; // "forty-story" says forty
      if (!n) continue;
      const next = NUMBER_WORDS[/** @type {keyof typeof NUMBER_WORDS} */ (words[i + 1]?.text ?? "")];
      if ((next && next >= 100 ? n * next : n) === value) hits.push(words[i].start);
    }
    if (hits.length) return hits.reduce((b, v) => (Math.abs(v - /** @type {number} */ (near)) < Math.abs(b - /** @type {number} */ (near)) ? v : b), hits[0]);
  }
  for (const w of words) if (asDigits.has(w.text)) return w.start;
  // "sixteen hundred" for 1600 and "two thousand" for 2000: the leading number word, scaled by the next one.
  for (let i = 0; i < words.length; i += 1) {
    const n = NUMBER_WORDS[/** @type {keyof typeof NUMBER_WORDS} */ (words[i].text)];
    if (!n) continue;
    const next = NUMBER_WORDS[/** @type {keyof typeof NUMBER_WORDS} */ (words[i + 1]?.text ?? "")];
    const scaled = next && next >= 100 ? n * next : n;
    if (scaled === value) return words[i].start;
  }
  return null;
}

/** The moment each SFX should fire: the picture change it belongs to (a cut, a card, a flash). A cue that names
 * its own start is measured against that, so an edit that moved the cue is what the audit finds. */

/**
 * The sync audit of a whole film.
 * @param {{ words: any, shots?: any[], sfx?: any[], cards?: any[] }} o
 *   shots: the timeline's picture shots ({ start, end, type, subject, chart, counter, text, kinetic, map … })
 *   sfx: the sound cues ({ start, kind, at? })
 */
export function syncAudit(o) {
  const words = auditWords(o.words);
  /** @type {{ id: string, kind: string, at: number, wordAt: number | null, off: number | null }[]} */
  const items = [];
  if (!words.length) return { checked: 0, within: 0, share: null, items, numbers: [], worst: [], pass: null, withinSeconds: SYNC.withinSeconds, failShare: SYNC.failShare, note: "no word timings on this run" };
  const shots = Array.isArray(o.shots) ? o.shots : [];
  for (const s of shots) {
    const at = Number(s?.start);
    if (!Number.isFinite(at) || String(s?.type) === "black") continue;
    // A designed moment is measured against the word it draws; a picture shot against the word its cut lands on.
    const off = distanceToWord(at + (String(s?.type) === "card" ? 0.001 : 0), words);
    items.push({ id: String(s?.id ?? `${s?.scene ?? ""}-${s?.shot ?? ""}`), kind: String(s?.type ?? "clip"), at, wordAt: at - (off ?? 0), off });
  }
  // A number card: the number it shows must be said at the moment the card lands.
  /** @type {{ id: string, value: number, cardAt: number, saidAt: number | null, off: number | null }[]} */
  const numbers = [];
  for (const s of shots) {
    // A number card is any designed moment that shows a figure: the plan's own types, or a counter.
    if (!isNumberCard(s)) continue;
    const text = String(s?.text ?? s?.counter?.text ?? s?.subject ?? "");
    const value = numberOf(text);
    if (value === null) continue;
    const cardAt = Number(s?.start);
    const saidAt = numberSpokenAt(value, words, cardAt);
    numbers.push({ id: String(s?.id ?? ""), value, cardAt, saidAt, off: saidAt === null || !Number.isFinite(cardAt) ? null : Math.round(Math.abs(cardAt - saidAt) * 1000) / 1000 });
  }
  for (const n of numbers) if (n.off !== null) items.push({ id: `${n.id} (number ${n.value})`, kind: "number", at: n.cardAt, wordAt: n.saidAt, off: n.off });
  // A sound cue fires on a picture change: the nearest cut, card or the cue's own event.
  const events = shots.map((s) => Number(s?.start)).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  for (const cue of Array.isArray(o.sfx) ? o.sfx : []) {
    const at = Number(cue?.start);
    if (!Number.isFinite(at)) continue;
    const target = Number.isFinite(Number(cue?.at)) ? Number(cue.at) : events.reduce((best, v) => (Math.abs(v - at) < Math.abs(best - at) ? v : best), events[0] ?? at);
    items.push({ id: String(cue?.id ?? cue?.kind ?? "sfx"), kind: "sfx", at, wordAt: target, off: Math.round(Math.abs(at - target) * 1000) / 1000 });
  }
  const measured = items.filter((i) => i.off !== null);
  const within = measured.filter((i) => /** @type {number} */ (i.off) <= SYNC.withinSeconds).length;
  const share = measured.length ? Math.round((within / measured.length) * 1000) / 1000 : null;
  const worst = measured.slice().sort((a, b) => /** @type {number} */ (b.off) - /** @type {number} */ (a.off)).slice(0, 8);
  return {
    checked: measured.length,
    within,
    share,
    items,
    numbers,
    worst,
    pass: share === null ? null : 1 - share <= SYNC.failShare,
    withinSeconds: SYNC.withinSeconds,
    failShare: SYNC.failShare,
  };
}

/**
 * The audit as an agent report (the role `quality-timeline-qc`), so the critic blocks and an auto-fix retimes.
 * @param {ReturnType<typeof syncAudit>} audit
 */
export function syncFindings(audit) {
  /** @type {{ shot: string, code: string, severity: "block" | "warn", reason: string }[]} */
  const findings = audit.pass === false
    ? [{ shot: "film", code: "critic.sync", severity: /** @type {const} */ ("block"), reason: `${Math.round((1 - (audit.share ?? 1)) * 1000) / 10} % of ${audit.checked} pictures, cards and cues land more than ${audit.withinSeconds ?? SYNC.withinSeconds} s from their word (limit ${(audit.failShare ?? SYNC.failShare) * 100} %)` }]
    : [];
  for (const w of audit.worst) {
    if (/** @type {number} */ (w.off) <= (audit.withinSeconds ?? SYNC.withinSeconds)) continue;
    findings.push({ shot: w.id, code: "critic.sync", severity: /** @type {const} */ ("warn"), reason: `${w.kind} at ${w.at.toFixed(2)} s is ${/** @type {number} */ (w.off).toFixed(2)} s from its word` });
  }
  return { role: "quality-timeline-qc", file: "engine/src/sync-audit.mjs", pass: audit.pass !== false, checked: audit.checked, findings };
}
