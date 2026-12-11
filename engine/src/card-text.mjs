// A text card shows a whole phrase, never a cut fragment ("rods were arranged. Let's start with The"). A shot is a few seconds long, so
// its own words usually begin or end in the middle of a sentence; the card instead shows the sentence (or, for a long one, the clause)
// that holds those words, in the words' own casing. A key number ("114 people") is kept as it is. Pure: words in, text out.

const END = /[.!?]["”')\]]*$/;
const CLAUSE_END = /[,;:—–]$|[.!?]["”')\]]*$/;
export const MAX_CARD_WORDS = 22;

/** @param {any[]} captions @returns {{ text: string, start: number, end: number }[]} every spoken word with its time */
export function wordsOf(captions) {
  /** @type {{ text: string, start: number, end: number }[]} */
  const out = [];
  for (const c of captions ?? []) {
    if (Array.isArray(c?.words) && c.words.length) for (const w of c.words) out.push({ text: String(w.text), start: Number(w.start), end: Number(w.end) });
    else for (const t of String(c?.text ?? "").split(/\s+/).filter(Boolean)) out.push({ text: t, start: Number(c.start), end: Number(c.end) });
  }
  return out.filter((w) => w.text && Number.isFinite(w.start) && Number.isFinite(w.end));
}

/** Words a card may not end on: each needs the word after it (agent exam, Hyatt: "...through the fourth", "...strong enough for about"). */
export const DANGLING = /\b(the|a|an|of|to|and|or|but|with|in|on|at|for|from|by|that|which|as|than|into|onto|about|around|between|is|was|were|are|its|their|not|first|second|third|fourth|fifth|enough|only)$/i;

/** Whether a card's text is a cut piece of a sentence. @param {string} text */
export function isFragment(text) {
  const t = String(text ?? "").trim();
  if (!t) return false;
  if (/\d/.test(t) && t.split(/\s+/).length <= 4) return false;
  return /^[a-z]/.test(t) || !END.test(t) || DANGLING.test(t.replace(/[.!?,;:]+$/, ""));
}

/**
 * The whole phrase around the words spoken in [start, end].
 * @param {{ text: string, start: number, end: number }[]} words @param {number} start @param {number} end
 * @returns {string | null} null when no better phrase is found
 */
export function wholePhrase(words, start, end) {
  const mid = words.map((w, i) => ({ w, i })).filter(({ w }) => w.end > start + 0.05 && w.start < end - 0.05).map(({ i }) => i);
  if (!mid.length) return null;
  let a = mid[0], b = mid[mid.length - 1];
  while (a > 0 && !END.test(words[a - 1].text)) a -= 1;
  while (b < words.length - 1 && !END.test(words[b].text)) b += 1;
  let from = a, to = b;
  if (to - from + 1 > MAX_CARD_WORDS) {
    // A long sentence: the clauses that hold the shot's own words.
    let ca = mid[0], cb = mid[mid.length - 1];
    while (ca > from && !CLAUSE_END.test(words[ca - 1].text)) ca -= 1;
    while (cb < to && !CLAUSE_END.test(words[cb].text)) cb += 1;
    from = ca; to = cb;
    if (to - from + 1 > MAX_CARD_WORDS) return null;
  }
  const text = words.slice(from, to + 1).map((w) => w.text).join(" ").replace(/[,;:—–]+$/, "").trim();
  return text.split(/\s+/).length >= 2 ? text : null;
}

/**
 * Give every text card a whole phrase, in place.
 * @param {any[]} video @param {any[]} captions
 * @returns {{ fixed: { id: string, from: string, to: string }[], merged: { id: string, into: string }[] }}
 */
export function wholeCardText(video, captions) {
  const words = wordsOf(captions);
  /** @type {{ id: string, from: string, to: string }[]} */
  const fixed = [];
  for (const v of video ?? []) {
    if (!v || v.type !== "card" || v.graphic || v.counter || v.map || v.chart || v.chapterTitle || v.split?.length) continue;
    const text = String(v.text ?? "").trim();
    if (!text || !isFragment(text)) continue;
    // Only a card that is made of the shot's own spoken words is widened: a title or a label that merely sits on the shot is left alone.
    const spoken = new Set(words.filter((w) => w.end > Number(v.start) && w.start < Number(v.end)).map((w) => w.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")));
    const mine = text.toLowerCase().split(/\s+/).map((x) => x.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
    if (!mine.length || mine.filter((x) => spoken.has(x)).length / mine.length < 0.6) continue;
    const whole = wholePhrase(words, Number(v.start), Number(v.end));
    if (!whole || whole === text) continue;
    fixed.push({ id: String(v.id), from: text, to: whole });
    v.text = whole;
  }
  // Two cards in a row that now say the same sentence (the parts of one split shot widened to the same whole phrase): one card, held for both
  // times, never the same text twice (Hyatt run 48729529211: SC0003-1/2, SC0004-1/2 ... "114 people died" twice).
  /** @type {{ id: string, into: string }[]} */
  const merged = [];
  for (let i = (video?.length ?? 0) - 1; i > 0; i -= 1) {
    const a = video[i - 1], b = video[i];
    if (a && b && a.type === "card" && b.type === "card" && !a.graphic && !b.graphic && String(a.text ?? "").trim() && String(a.text).trim() === String(b.text ?? "").trim()) {
      a.end = b.end; a.frames = (Number(a.frames) || 0) + (Number(b.frames) || 0);
      merged.push({ id: String(b.id), into: String(a.id) });
      video.splice(i, 1);
    }
  }
  return { fixed, merged };
}
