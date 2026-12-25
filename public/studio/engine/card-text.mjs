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
 * A title card that shows the very title its brief wrote ("title card \"Deepwater Horizon well\""): a name, not a piece of a sentence. Widening it
 * to the spoken sentence made it too long, a picture took its place, and the film had no title (Deepwater 51662354523, hook 6).
 * @param {any} v @param {number} [max] @returns {boolean}
 */
export function writtenTitle(v, max = 7) {
  if (v?.type !== "card" || v.shotType !== "title") return false;
  const told = /title card\s+["\u201c]([^"\u201d]+)["\u201d]/i.exec(String(v.brief ?? ""))?.[1]?.trim();
  return Boolean(told) && told === String(v.text ?? "").trim() && told.split(/\s+/).length <= max;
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
    if (!text || writtenTitle(v) || !isFragment(text)) continue;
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

// ---- Mid-tier niche bar: short cards on a picture, never long text on black ----

export const MAX_CARD_WORDS_SHORT = 7;
const LEAD = /^(and|but|so|then|also|well|now|because|which|that|while|when|although|though|however|yet|or)$/i;
const WEAK = /^(a|an|the|of|to|in|on|at|for|from|by|with|it|its|is|was|were|are|be|been|had|has|have|this|that|there|their|they|he|she|his|her|as|than|into|onto|about)$/i;

/**
 * The strongest run of at most `max` words of a card's sentence: it holds the numbers and names, starts and ends on a word that can
 * (not "and", not "of"), and keeps the words in the order spoken. Nothing is added or reworded.
 * @param {string} text @param {number} [max]
 * @returns {string}
 */
export function shortCardText(text, max = MAX_CARD_WORDS_SHORT) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  const ws = t.split(" ").filter(Boolean);
  if (ws.length <= max) return t;
  const clean = (/** @type {string} */ w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  const bare = (/** @type {string} */ w) => WEAK.test(clean(w)) || LEAD.test(clean(w));
  // Clauses: cut after a word that ends with , ; : — or a sentence end. A run is built from whole clauses; a clause longer than `max`
  // keeps its tail (the English clause carries its object at the end), trimmed forward to a word that can start a card.
  /** @type {{ from: number, to: number }[]} */ const clauses = [];
  let from = 0;
  ws.forEach((w, i) => { if (/[,;:—–]$|[.!?]["”')\]]*$/.test(w) || i === ws.length - 1) { clauses.push({ from, to: i }); from = i + 1; } });
  /** @type {{ from: number, to: number }[]} */ const cands = [];
  for (let a = 0; a < clauses.length; a += 1) {
    let from2 = clauses[a].from;
    for (let b = a; b < clauses.length; b += 1) {
      let to = clauses[b].to;
      if (to - from2 + 1 > max) {
        if (b === a) { from2 = to - max + 1; while (from2 < to - 1 && bare(ws[from2])) from2 += 1; if (to - from2 + 1 >= 3) cands.push({ from: from2, to }); }
        break;
      }
      cands.push({ from: from2, to });
    }
  }
  const score = (/** @type {{ from: number, to: number }} */ c) => {
    const run = ws.slice(c.from, c.to + 1);
    let sc = 0;
    run.forEach((w, k) => { const x = clean(w); if (/\d/.test(x)) sc += 4; else if (k > 0 && /^[A-Z]/.test(x)) sc += 3; else if (!bare(w)) sc += x.length >= 5 ? 1.5 : 1; });
    if (bare(run[0])) sc -= 4;
    if (bare(run[run.length - 1])) sc -= 5;
    if (/[.!?]["”')\]]*$/.test(run[run.length - 1])) sc += 3.5;
    if (run.length < 4) sc -= 3; // a card is a line, not a word or two
    return sc - c.from * 0.01;
  };
  const best = cands.sort((x, y) => score(y) - score(x))[0] ?? { from: ws.length - max, to: ws.length - 1 };
  let out = ws.slice(best.from, best.to + 1).join(" ").replace(/[,;:—–]+$/, "");
  out = out.charAt(0).toUpperCase() + out.slice(1);
  return out;
}

const JOINER = /^(and|but|so|then|also|well|now|because|which|that|while|when|although|though|however|yet|or|whether|either)$/i;

const OPENER = /^(a|an|the|this|that|these|those|it|its|they|their|he|she|his|her|we|there|no|nobody|every|all|and|but|so|then|or|whether|because|which|when|while|where|who|if|in|on|at|under|over|behind|below|above|after|before)$/i;

/**
 * A whole phrase of the sentence that fits a card: one clause, or clauses in a row, from a clause's start (a joining word left out) to a
 * clause's end. Never a cut inside a clause: "They did not know how deep the hole was" cut to seven words read "Not know how deep the hole
 * was", and "the thing that was protecting everybody else" read "Thing that was protecting everybody else." (Old River, run 51360071052).
 * @param {string} text @param {number} [max]
 * @returns {string} "" when the sentence has no such phrase
 */
export function cleanCardText(text, max = MAX_CARD_WORDS_SHORT) {
  const ws = String(text ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const bare = (/** @type {string} */ w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  if (ws.length === 1 && !/^[A-Z0-9]/.test(ws[0])) return "";
  if (ws.length <= max) return ws.join(" ");
  // A comma also sits inside a list or between two adjectives ("a deep, strong, freshwater river"), so after one a phrase starts only
  // on a word that can open a clause, and ends on one only where a joining word follows.
  const starts = ws.flatMap((w, i) => ((i === 0 && (/^[A-Z0-9]/.test(w) || OPENER.test(bare(w)) || JOINER.test(bare(w)))) || /[.!?;:—–]["”')\]]*$/.test(ws[i - 1]) || (/,$/.test(ws[i - 1]) && (/^[A-Z0-9]/.test(w) || OPENER.test(bare(w)))) ? [i] : []));
  // A text that stops without a mark was cut mid-sentence by the shot: its last words are no phrase end.
  const ends = (/** @type {number} */ i) => /[.!?;:—–]["”')\]]*$/.test(ws[i]) || (/,$/.test(ws[i]) && (i === ws.length - 1 || JOINER.test(bare(ws[i + 1])) || /^(on|in|at|with|without|from|for)$/i.test(bare(ws[i + 1]))));
  let best = "", top = 0;
  for (const start of starts) {
    let from = start;
    while (from < ws.length - 1 && JOINER.test(bare(ws[from]))) from += 1;
    for (let to = from + 2; to < ws.length && to - from < max; to += 1) {
      if (!ends(to)) continue;
      const out = ws.slice(from, to + 1).join(" ").replace(/[,;:—–]+$/, "");
      if (DANGLING.test(out.replace(/[.!?]+$/, ""))) continue;
      const score = (to - from + 1) + 4 * (out.match(/\d+/g)?.length ?? 0) + 2 * (out.slice(1).match(/\b[A-Z][a-z]+/g)?.length ?? 0) + (/[.!?]$/.test(out) ? 2 : 0);
      if (score > top) { top = score; best = out.charAt(0).toUpperCase() + out.slice(1); }
    }
  }
  return best;
}

/** A card that is only the narrator's words (the same test as isPlainTextCard in split-shots.mjs, without the quote exception). @param {any} v */
const wordsCard = (v) => Boolean(v && v.type === "card" && String(v.text ?? "").trim() && !v.graphic && !v.counter && !v.map && !v.chart && !v.split?.length && !v.highlight && !v.chapterTitle && v.style !== "paper" && !v.kit);

/**
 * Cards of at most `max` words: a longer card keeps its strongest run (the full sentence stays in `said`).
 * @param {any[]} video @param {number} [max]
 * @returns {{ shortened: { id: string, from: string, to: string }[] }}
 */
export function shortenCards(video, max = MAX_CARD_WORDS_SHORT) {
  /** @type {{ id: string, from: string, to: string }[]} */ const shortened = [];
  for (const v of video ?? []) {
    if (!wordsCard(v) || writtenTitle(v, max)) continue;
    const text = String(v.text).trim();
    const clean = cleanCardText(text, max);
    // No whole phrase fits: the card is marked, and unphrasedToPictures gives its moment to a picture (the captions carry the words).
    if (!clean) v.noPhrase = true;
    if (text.split(/\s+/).length <= max) continue;
    const to = clean || shortCardText(text, max);
    if (to && to !== text) { v.said = text; v.text = to; shortened.push({ id: String(v.id), from: text, to }); }
  }
  return { shortened };
}

/**
 * Cards whose drawing is only a few words on an empty ground: a card of words, a spoken number set as type ("12 miles"), and a
 * date stamp ("1973 · the rock showed its hand", run 51286365009, SC0051-1: five seconds of small words on black).
 * @param {any} v
 */
export const bareWordsCard = (v) => wordsCard(v) || (v?.counter === true && wordsCard({ ...v, counter: false }))
  || (v?.graphic?.template === "datestamp" && wordsCard({ ...v, graphic: null, counter: false, text: v.text || v.graphic.data?.date }));

/**
 * A card of words is never text on black: it sits on a blurred, darkened picture. The picture is the one on screen just before or just after
 * (continuity, and a real picture of the film); else the next unused one of `pool` (real bank photographs first). `v.backdrop` is its url.
 * @param {any[]} video @param {{ pool?: { url: string }[], window?: number }} [o]
 * @returns {{ backed: { id: string, url: string, from: "neighbour" | "pool" }[], bare: number, plain: number }}
 */
export function backdropCards(video, o = {}) {
  const list = video ?? [];
  /** @type {{ id: string, url: string, from: "neighbour" | "pool" }[]} */ const backed = [];
  const usedAt = new Map();
  const pic = (/** @type {any} */ v) => (v && v.type === "clip" && v.url ? String(v.url) : "");
  const window = o.window ?? 600;
  let plain = 0;
  list.forEach((v, i) => {
    if (!bareWordsCard(v) || (v.coldOpen && v.backdrop)) return; // the cold open already plays the event behind its words
    plain += 1;
    let url = pic(list[i - 1]) || pic(list[i + 1]);
    const near = pic(list[i - 1]) ? list[i - 1] : list[i + 1];
    let from = /** @type {"neighbour" | "pool"} */ ("neighbour");
    if (!url) {
      from = "pool";
      const c = (o.pool ?? []).find((p) => p?.url && !(usedAt.has(p.url) && Number(v.start) - usedAt.get(p.url) < window));
      url = c ? String(c.url) : "";
    }
    if (!url) return;
    v.backdrop = url;
    if (from === "neighbour" && Number(near?.sourceIn) > 0) v.backdropIn = Number(near.sourceIn);
    if (from === "pool") usedAt.set(url, Number(v.start));
    backed.push({ id: String(v.id), url, from });
  });
  return { backed, bare: plain - backed.length, plain };
}
