/**
 * Packaging studio (task B5): titles, description and thumbnail specs for a
 * finished film, decided in code from the film's own words and its S7 brain
 * output. Pure: no model call, no filesystem, browser and Node both.
 *
 * The brain writes title candidates and the thumbnail words; this module does
 * what a model cannot be trusted to do on its own: it counts characters, checks
 * a number is really in the film, refuses clickbait and truth claims on an
 * invented story, keeps the top three, and writes the description blocks
 * (hook, chapters, sources, credits, tags, pinned comment) a person can copy.
 */
import { NUMBER_WORDS } from "./shorts-pick.mjs";
import { checkThumbnailPlan } from "./thumbnail-style.mjs";
import { nothingFailed } from "./moments.mjs";
import { olderEventsLine } from "./fact-measures.mjs";

/** Clickbait phrases a documentary title must not contain. */
const BANNED_TITLE = /\b(shocking|you won'?t believe|insane|unbelievable|gone wrong|destroyed|exposed|secret they|100% true|must watch)\b/i;

/** YouTube cuts a title at ~70 characters on most screens; a safe title stays inside 60. */
export const TITLE_MAX = 60;

/** Words that make a title a promise: a number, a name, or a turn. */
export const STAKE_WORDS = Object.freeze([
  ...NUMBER_WORDS,
  "percent", "million", "billion", "trillion", "days", "hours", "minutes", "seconds", "feet", "metres", "meters",
]);

/** Question and turn words that open a curiosity gap. */
export const GAP_WORDS = Object.freeze(["how", "why", "what", "when", "who", "which", "before", "after", "last", "first", "still", "never", "only", "already", "misread", "passed", "failed", "lied", "wrong", "real", "true", "hours", "days"]);

/** Phrases that claim a story is true; never allowed on an invented story. */
export const TRUTH_CLAIM = /\b(true|real|actually happened|really happened|based on (a )?true|factual|authentic|the real story)\b/i;

/** A short line on the thumbnail: 2 to 4 words, never a repeat of the title. */
export const THUMB_WORDS = Object.freeze({ min: 2, max: 4, maxChars: 26 });

/** @param {number} n */ const r2 = (n) => Math.round(n * 100) / 100;

/** @param {string} text */
const words = (text) => String(text).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);

/**
 * The title candidates the S7 brain wrote, in order: numbered, bulleted or
 * bolded lines that look like titles. A line is dropped when it is a heading,
 * a note, too long, or a repeat.
 * @param {string} brainText
 * @param {number} [limit]
 * @returns {string[]}
 */
export function parseTitleCandidates(brainText, limit = 10) {
  /** @type {string[]} */
  const out = [];
  const seen = new Set();
  for (const raw of String(brainText ?? "").split(/\r?\n/)) {
    let line = raw.trim();
    // A numbered or bulleted list item, or a bold/heading line: keep its text only.
    line = line.replace(/^#{1,6}\s+/, "").replace(/^(?:\d{1,2}[.)]|[-*•])\s+/, "").replace(/\*\*|__/g, "").trim();
    line = line.replace(/^["“'‘]|["”'’]$/g, "").trim();
    if (!line || seen.has(line)) continue;
    // Section headings and notes are not titles.
    if (/^(titles?|notes?|thumbnail|description|chapters?|tags?|shorts?|pinned|upload|final title|why|source|credits?)\b/i.test(line) && line.length < 40) continue;
    if (/^(final title|title contract|template|pattern)\b/i.test(line)) {
      const after = line.replace(/^[^:]{1,20}:\s*/, "").trim();
      if (after && after !== line) line = after;
      else continue;
    }
    if (line.length < 8 || line.length > TITLE_MAX + 20) continue;
    if (line.split(/\s+/).length > 14) continue;
    seen.add(line);
    out.push(line);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * One title, scored against the film's facts.
 * A title is "ok" when it has no problem at all; the score only ranks.
 * @param {string} title
 * @param {{ invented?: boolean, existingTitles?: string[], narration?: string }} [ctx]
 * @returns {{ title: string, score: number, problems: string[], ok: boolean }}
 */
export function scoreTitle(title, ctx = {}) {
  const text = String(title ?? "").trim();
  /** @type {string[]} */
  const problems = [];
  const clean = text.replace(/\s+/g, " ");
  const length = [...clean].length;

  if (length < 8) problems.push(`too short (${length} characters, the floor is 8)`);
  if (length > TITLE_MAX) problems.push(`${length} characters, over the ${TITLE_MAX} limit`);

  const bait = clean.match(BANNED_TITLE);
  if (bait) problems.push(`clickbait phrase "${bait[0]}"`);

  if (ctx.invented && TRUTH_CLAIM.test(clean)) problems.push("claims an invented story is true");

  // A concrete stake: a numeral, a number word, a capitalised name that is not the first word.
  const tokens = clean.split(/\s+/);
  const hasNumeral = /\d/.test(clean);
  const hasNumberWord = words(clean).some((w) => STAKE_WORDS.includes(w));
  const hasName = tokens.slice(1).some((w) => /^[A-Z][a-z]/.test(w.replace(/[^\p{L}]/gu, "")));
  if (!hasNumeral && !hasNumberWord && !hasName) problems.push("no concrete stake (a number or a name)");

  // A curiosity gap: a question word, or a question mark.
  const hasGap = /[?]/.test(clean) || words(clean).some((w) => GAP_WORDS.includes(w));
  if (!hasGap) problems.push("no curiosity gap (how/why/what, or a question)");

  // A number in the title must be in the film, or the title promises something the film does not say.
  if (ctx.narration) {
    const said = new Set(words(digitYears(ctx.narration)));
    const claimed = [...new Set(words(clean).filter((w) => /\d/.test(w)))];
    const missing = claimed.filter((w) => !said.has(w));
    if (claimed.length && missing.length === claimed.length) problems.push(`the stake (${missing.join(", ")}) is not said in the film`);
  }

  // Too close to a video that already exists: half the words in common.
  for (const existing of ctx.existingTitles ?? []) {
    const a = new Set(words(clean).filter((w) => w.length > 2));
    const b = new Set(words(existing).filter((w) => w.length > 2));
    if (!a.size || !b.size) continue;
    const shared = [...a].filter((w) => b.has(w)).length;
    const jaccard = shared / new Set([...a, ...b]).size;
    if (jaccard > 0.5) {
      problems.push(`too close to an existing video, "${existing}"`);
      break;
    }
  }

  const score = Math.max(0, 100 - problems.length * 18);
  return { title: clean, score, problems, ok: problems.length === 0 };
}

/**
 * What titles that beat their own channel's usual views have in common: 2,570 films of 32 channels of the niche, each compared
 * with the 24 films its channel published around it (docs/research/THUMBNAIL-STYLE.md section 10; log2 of the measured ratio).
 * Only the traits whose 95 % range leaves out "no difference". Views, not clicks; a link, not a proof: so it only orders titles
 * that the house rules rate equal, and never excuses a broken rule.
 */
export const TITLE_MARKET = Object.freeze([
  { name: "a sentence (is, are, was, were)", ratio: 1.17, test: /\b(?:is|are|was|were|isn't)\b/i },
  { name: "a small or single thing", ratio: 1.2, test: /\b(?:small|one|single|tiny|simple|little)\b/i },
  { name: "says disaster", ratio: 1.19, test: /\bdisaster\b/i },
  // 25 Dec 2026, the same 2,570 films (docs/research/YOUTUBE-RULES.md): 95 % ranges 1.08-1.48, 1.01-1.20 and (disaster films) 0.57-0.96.
  { name: "a mistake, an error or a flaw", ratio: 1.24, test: /\b(?:mistake|error|flaw)\w*\b/i },
  { name: "the structure's own name", ratio: 1.1, test: /\b(?:[A-Z][\w.'-]+ )+(?:Dam|Bridge|Tower|Flood|Tunnel|Canal|Building|Center|Hotel|Horizon|River|Mine|Plant|Stadium|Station|Collapse|Explosion)\b/ },
  { name: "a death count", ratio: 0.82, test: /\b(?:\d[\d,]*|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:people |men |lives )?(?:dead|died|killed|deaths)\b|\bkill(?:ed|s)? (?:more than |over )?\d/i },
  { name: "cut in two by a colon, dash or bar", ratio: 0.87, test: /:\s|\s[-–—|]\s/ },
  { name: "a word in capitals", ratio: 0.82, test: /\b(?!NASA\b|NTSB\b|USSR\b)[A-Z]{4,}\b/ },
  { name: "over 60 characters", ratio: 0.89, test: /^.{61,}$/ },
]);

/** The sum for one title: above 0 is the winners' side, below 0 the losers'. Pure. @param {string} title */
export function titleMarket(title) {
  const t = String(title ?? "").trim();
  return Math.round(TITLE_MARKET.filter((m) => m.test.test(t)).reduce((n, m) => n + Math.log2(m.ratio), 0) * 100) / 100;
}

/**
 * Score and rank up to ten candidates; the top three are what the owner is shown.
 * @param {string[]} candidates
 * @param {{ invented?: boolean, existingTitles?: string[], narration?: string }} [ctx]
 */
export function rankTitles(candidates, ctx = {}) {
  const ranked = candidates.map((title) => scoreTitle(title, ctx)).sort((a, b) => b.score - a.score || titleMarket(b.title) - titleMarket(a.title) || a.title.localeCompare(b.title));
  return { ranked, top3: ranked.slice(0, 3), count: ranked.length };
}

/** A 2-line hook from the film's first sentences: the opening, then a stake. */
export function descriptionHook(/** @type {any[]} */ scenes) {
  const first = String(scenes?.[0]?.narration ?? "").replace(/\s+/g, " ").trim();
  const sentences = first.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const cut = (/** @type {string} */ s) => (s.length > 150 ? s.slice(0, 147).replace(/\s+\S*$/, "") + "…" : s);
  const line1 = cut(sentences[0] ?? first);
  const line2 = cut(sentences.find((s, i) => i > 0 && (/\d/.test(s) || /[A-Z][a-z]/.test(s))) ?? sentences[1] ?? "");
  return { line1, line2, hook: [line1, line2].filter(Boolean).join("\n") };
}

/** mm:ss, or h:mm:ss past an hour. @param {number} t */
export function stamp(t) {
  const s = Math.max(0, Math.round(t));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
}

/**
 * Chapters for the description: from the story map when it has them (first at
 * 0:00, never closer than 10 s), else from the scene boundaries every ~2.5 min.
 * @param {{ id: string, title?: string, start: number, end?: number }[]} [map]
 * @param {{ sc: string, start: number, end: number, narration: string }[]} [scenes]
 * @param {{ interval?: number, min?: number }} [o]
 * @returns {{ at: number, stamp: string, title: string }[]}
 */
export function chaptersFromStory(map, scenes, o = {}) {
  const min = o.min ?? 10;
  const interval = o.interval ?? 150;
  /** @type {{ at: number, stamp: string, title: string }[]} */
  const out = [];
  const label = (/** @type {string} */ s) => {
    const clean = String(s ?? "").replace(/\s+/g, " ").replace(/[.!?…]+$/, "").trim();
    return clean.length > 50 ? clean.slice(0, 47).replace(/\s+\S*$/, "") + "…" : clean;
  };
  const push = (/** @type {number} */ at, /** @type {string} */ title) => {
    const fixed = out.length === 0 ? 0 : at;
    if (out.length && fixed - out[out.length - 1].at < min) return;
    const name = label(title) || `Part ${out.length + 1}`;
    out.push({ at: fixed, stamp: stamp(fixed), title: name.charAt(0).toUpperCase() + name.slice(1) });
  };
  const usable = (map ?? []).filter((c) => c && Number.isFinite(c.start) && c.start >= 0);
  if (usable.length >= 3) {
    usable.forEach((c, i) => push(c.start, c.title ?? (i === 0 ? "Cold open" : `Chapter ${i + 1}`)));
  } else {
    const list = scenes ?? [];
    if (!list.length) return out;
    push(0, list[0].narration);
    let last = 0;
    for (const s of list) {
      if (s.start - last < interval) continue;
      push(s.start, s.narration);
      last = s.start;
    }
  }
  // A chapter on the film's very last seconds is not a chapter.
  const total = scenes?.length ? scenes[scenes.length - 1].end : usable.at(-1)?.end ?? 0;
  if (out.length > 1 && total - out[out.length - 1].at < min) out.pop();
  return out;
}

/** Tags: the topic and the names the film says, never loose filler words. */
export function tagsFor(/** @type {string} */ topic, /** @type {any[]} */ entities, /** @type {number} */ max = 12) {
  const raw = [topic, ...(entities ?? [])].map((t) => String(t ?? "").toLowerCase().replace(/\s+/g, " ").trim());
  return [...new Set(raw)].filter((t) => t.length >= 3 && t.length <= 40 && !/^(the|and|with|from|that|this)$/.test(t)).slice(0, max);
}

/**
 * The whole description block a person pastes into YouTube.
 * @param {{
 *   title: string, scenes: { sc: string, start: number, end: number, narration: string }[],
 *   chapters?: { at: number, stamp: string, title: string }[],
 *   sources?: { label: string, url: string }[], credits?: { label: string }[],
 *   tags?: string[], storyNote?: string, question?: string,
 * }} o
 */
export function buildDescription(o) {
  const { line1, line2 } = descriptionHook(o.scenes);
  const chapters = o.chapters ?? chaptersFromStory(undefined, o.scenes);
  const chapterBlock = chapters.length >= 3 ? ["Chapters", ...chapters.map((c) => `${c.stamp} ${c.title}`)] : [];
  const sourceBlock = (o.sources ?? []).length
    ? ["Sources", ...(o.sources ?? []).map((s) => `- ${s.label}${s.url ? ` ${s.url}` : ""}`)]
    : [];
  const creditBlock = (o.credits ?? []).length ? ["Credits", ...(o.credits ?? []).map((c) => `- ${c.label}`)] : [];
  const tagLine = (o.tags ?? []).length ? [`Tags: ${(o.tags ?? []).join(", ")}`] : [];
  const pinned = o.question
    ? `Which decision mattered most: ${o.question.replace(/[?]+$/, "")}? Tell me below.`
    : `What would you have done differently in "${o.title}"? Tell me below.`;
  const parts = [line1, line2, "", ...chapterBlock.filter(Boolean).map((l, i) => (i === 0 ? l : l)), ""];
  if (chapterBlock.length) parts.push("");
  parts.push(...sourceBlock);
  if (sourceBlock.length) parts.push("");
  parts.push(...creditBlock);
  if (creditBlock.length) parts.push("");
  parts.push(...tagLine);
  if (o.storyNote) parts.push("", o.storyNote);
  return {
    hook: [line1, line2].filter(Boolean).join("\n"),
    chapters,
    // YouTube only shows a chapter list that can actually be read as chapters; the release kit refuses one
    // that cannot. Folded from the unmerged yt-description module (its 1.5-3 min rhythm), checked here.
    chapterProblems: chapterRhythm(chapters).problems,
    description: parts.join("\n").replace(/\n{3,}/g, "\n\n").trim(),
    pinnedComment: pinned,
  };
}

/**
 * The 2 to 4 words on a thumbnail. The brain proposes; this checks they are
 * short, few and not a copy of the title.
 * @param {string} text @param {string} [title]
 */
export function thumbnailWords(text, title = "") {
  const clean = String(text ?? "").toUpperCase().replace(/["“”]/g, "").replace(/\s+/g, " ").trim();
  const list = clean.split(" ").filter(Boolean);
  /** @type {string[]} */
  const problems = [];
  if (list.length < THUMB_WORDS.min || list.length > THUMB_WORDS.max) problems.push(`${list.length} words, the range is ${THUMB_WORDS.min} to ${THUMB_WORDS.max}`);
  if (clean.length > THUMB_WORDS.maxChars) problems.push(`${clean.length} characters, over ${THUMB_WORDS.maxChars}`);
  if (title && words(clean).every((w) => words(title).includes(w)) && list.length > 1) problems.push("repeats the title");
  return { text: clean, words: list.length, chars: clean.length, problems, ok: problems.length === 0 };
}

/** The spoken numbers a narration reads aloud for a year: "nineteen seventy-six", "two thousand ten". */
const ONES = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SPOKEN_YEAR = new RegExp(`\\b(?:(eighteen|nineteen|twenty)[\\s-]+(?:(${TEENS.join("|")})|(${TENS.join("|")})(?:[\\s-]+(${ONES.join("|")}))?|oh[\\s-]+(${ONES.join("|")}))|two thousand(?:\\s+and)?(?:[\\s-]+(?:(${TEENS.join("|")})|(${TENS.join("|")})(?:[\\s-]+(${ONES.join("|")}))?|(${ONES.join("|")})))?)\\b`, "gi");

/**
 * A voice film's script is written to be read aloud, so its years are words ("nineteen seventy-six"):
 * the same text with each spoken year as digits, so a title can carry the year the film says. Pure.
 * @param {string} text
 */
export function digitYears(text) {
  const n = (/** @type {string[]} */ list, /** @type {string | undefined} */ w) => (w ? list.indexOf(w.toLowerCase()) : -1);
  return String(text ?? "").replace(SPOKEN_YEAR, (m, cent, teen, tens, one, oh, kTeen, kTens, kOne, kSolo) => {
    if (cent) {
      const c = { eighteen: 18, nineteen: 19, twenty: 20 }[/** @type {"eighteen"} */ (cent.toLowerCase())];
      const y = teen ? 10 + n(TEENS, teen) : tens ? 20 + 10 * n(TENS, tens) + (one ? 1 + n(ONES, one) : 0) : 1 + n(ONES, oh);
      return String(c * 100 + y);
    }
    const y = kTeen ? 10 + n(TEENS, kTeen) : kTens ? 20 + 10 * n(TENS, kTens) + (kOne ? 1 + n(ONES, kOne) : 0) : kSolo ? 1 + n(ONES, kSolo) : 0;
    return String(2000 + y);
  });
}

/**
 * Join what a transcriber split out of one word, in plain text: "1 ,600" -> "1,600", "60 %" -> "60%",
 * "40 -story" -> "40-story". Old runs' narration still carries the split (the words are joined at the source
 * now, engine/src/transcript.mjs `joinWordTails`), so every reader of narration numbers goes through this.
 * @param {string} text
 */
export function joinSplitNumbers(text) {
  return String(text ?? "")
    .replace(/(\d) ([,.]\d)/g, "$1$2")
    .replace(/(\d) (%|°[CF]?)(?=\W|$)/g, "$1$2")
    .replace(/([\p{L}\p{N}]) (-[\p{L}\p{N}])/gu, "$1$2");
}

/** Words of a death toll: "114 people died", "114 people were dead", "killed 114", "114 lives". */
const TOLL_AFTER = /^(?:\w+\s+){0,3}?(?:died|dead|killed|perished|lost their lives|lives were lost|were killed|fatalities)\b/i;
const TOLL_BEFORE = /\b(?:killed|killing|claimed|took)\s+(?:about\s+|nearly\s+|more than\s+|at least\s+)?$/i;
/** Quantities a thumbnail may carry, by unit (the first group is people). */
const UNIT = /^(people|men|women|workers|miners|passengers|lives|feet|ft|meters|metres|tons|tonnes|pounds|days|hours|minutes|seconds|barrels|gallons|miles|floors|stories|storeys|million|billion)\b/i;

/**
 * The film's key numbers, strongest first, spelled as the narration says them (joined, never cut: "1,600",
 * never "600"). A death toll outranks everything ("114 DEAD"); then a share of what was needed ("ONLY 30%");
 * then counted people; then any other quantity. Pure.
 * @param {string} narration
 * @returns {{ kind: "toll" | "share" | "people" | "quantity", value: string, words: string, at: number }[]}
 */
export function keyNumbers(narration) {
  const text = joinSplitNumbers(narration);
  /** @type {{ kind: "toll" | "share" | "people" | "quantity", value: string, words: string, at: number }[]} */
  const out = [];
  const re = /\b(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(%?)/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const value = m[1];
    const n = Number(value.replace(/,/g, ""));
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 60).replace(/^\s+/, "");
    // A year, a date or a clock time is not a quantity.
    if (!m[2] && /^(1[5-9]\d\d|20\d\d)$/.test(value)) continue;
    if (/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+$/i.test(before)) continue;
    // "only about 60 percent of the capacity" is a share too, written out (Hyatt v5 script).
    if (m[2] === "%" || /^percent\b/i.test(after)) {
      if (/\bonly\s+(?:about\s+|around\s+|roughly\s+)?$/i.test(before)) out.push({ kind: "share", value: `${value}%`, words: `ONLY ${value}%`, at: m.index });
      continue;
    }
    const unit = UNIT.exec(after)?.[1];
    const toll = n > 0 && ((unit && /^(people|men|women|workers|miners|passengers|lives)$/i.test(unit) && TOLL_AFTER.test(after.slice(unit.length).trim())) || TOLL_AFTER.test(after)
      // "The repairs took more than 2 million work hours" is no death toll: "took" needs its people or lives.
      || (TOLL_BEFORE.test(before) && (!/\btook\b[^.]*$/i.test(before) || /^(?:\w+ )?(?:people|men|women|children|workers|miners|passengers|lives)\b/i.test(after))));
    // Another, earlier event's dead ("In 1927 ... About 500 people died" in a film about 1973) are not this film's toll.
    if (toll && olderEventsLine(text, m.index)) continue;
    if (toll) out.push({ kind: "toll", value, words: `${value} DEAD`, at: m.index });
    else if (unit && /^(people|men|women|workers|miners|passengers|lives)$/i.test(unit)) out.push({ kind: "people", value, words: `${value} ${unit.toUpperCase()}`, at: m.index });
    else if (unit && n >= 10) out.push({ kind: "quantity", value, words: `${value} ${unit.toUpperCase()}`, at: m.index });
  }
  const rank = { toll: 0, share: 1, people: 2, quantity: 3 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || a.at - b.at);
}

/** Lines that only move the telling along ("Let's start with the building.", "Keep that in mind.") never go on a thumbnail. */
const SIGNPOST = /^(let'?s|so|now|here|there (is|was|were) (a|another)|what|why|how|it was not|it is not|it paused|first|next|finally|and|keep|remember|think|look|imagine|consider|notice|picture|this is|that is|that's|these are|those are)\b/i;
/** A small cause with a big effect: the niche's strongest thumbnail idea, said in the film's own words. */
const SMALL_CAUSE = /\b(a|one|single)\s+((?:small|tiny|single|simple|minor|last-minute)\s+)?(change|tweak|mistake|error|bolt|rod|weld|crack|decision|shortcut|gap|leak|valve|spark|o-ring|seal|nut|pin|switch|calculation|phone call)\b/gi;
/** What a small cause did, said in its own sentence. */
const CAUSED = /\b(?:caus\w*|led to|lead to|leads to|triggered|set off|started|brought (?:\w+ )?down|to blame|blamed|behind (?:it|the|all)|responsible|because|was enough|enough to|doubled|fail\w*|broke|cracked|gave way|snapped|leaked|jammed|stuck|doomed|destroyed|killed|sank|exploded|collapsed|ignit\w*|turned|changed everything|cost)\b/i;
/** Words of failure and loss: a short line that has them is the story's turn ("IT DID NOT CLOSE"). */
const TURN = /\b(not|never|nobody|no one|failed|fell|broke|collapsed|exploded|burst|sank|died|dead|gave way|came down|too late)\b/i;

/**
 * The small cause the film itself names, never one it denies ("That is not a single mistake." is no cause). Pure.
 * @param {string} text
 */
export function smallCause(text) {
  for (const m of String(text ?? "").matchAll(SMALL_CAUSE)) {
    const before = text.slice(Math.max(0, (m.index ?? 0) - 24), m.index);
    if (/\b(not|never|no|isn't|wasn't|nor)\s+(\w+\s+)?$/i.test(before)) continue;
    // A part named while the film explains how the thing works is no cause: "The second way out is a small valve called the
    // river outlet" put "A SMALL VALVE" on the Oroville film's thumbnails (run 52414750963, 29 Dec). The sentence must say it did harm.
    const at = m.index ?? 0;
    const start = Math.max(text.lastIndexOf(".", at), text.lastIndexOf("!", at), text.lastIndexOf("?", at)) + 1;
    const ends = [".", "!", "?"].map((c) => text.indexOf(c, at + m[0].length)).filter((i) => i >= 0);
    const sentence = text.slice(start, ends.length ? Math.min(...ends) + 1 : text.length);
    if (/^\s*,?\s*(?:called|known as|named|that (?:lets|handles|carries|controls|holds|lets)|which (?:lets|handles|carries|controls|holds))\b/i.test(text.slice(at + m[0].length))) continue;
    // "It was a small change in how a few rods were arranged." names the cause as a verdict; the harm may come in the next sentence.
    const verdict = /\b(?:it|this|that|the (?:cause|culprit|reason|problem|trigger))\s+(?:was|is|came down to)\s+$|\ball it took was\s+$/i.test(text.slice(start, at));
    if (!verdict && !CAUSED.test(sentence)) continue;
    return `${m[1]} ${m[2] ?? ""}${m[3]}`.replace(/\s+/g, " ").toUpperCase();
  }
  return "";
}

/**
 * Three thumbnail lines (2–4 words each) drawn from the film's own words, one per concept:
 *   [0] the stake: the starkest key number ("114 DEAD", never a cut "600 PEOPLE");
 *   [1] the mechanism: a small cause the film names ("A SMALL CHANGE"), else a share ("ONLY 60%"), else the
 *       short line where it failed ("IT DID NOT CLOSE");
 *   [2] the story: the strongest short sentence left ("THEY CAME TO DANCE"), else the place and year.
 * Nothing is invented: every line is the narration's own words or its own number. Pure.
 * @param {string} narration @param {string} topic @returns {string[]}
 */
export function filmThumbWords(narration, topic) {
  const text = joinSplitNumbers(narration);
  const numbers = keyNumbers(text);
  const sentences = text.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
  const name = String(topic ?? "").split(/[,:(]/)[0].replace(/^the\s+/i, "").split(/\s+/).slice(0, 3).join(" ");
  const year = /\b(1[89]\d\d|20\d\d)\b/.exec(String(topic ?? ""))?.[1] ?? /\b(1[89]\d\d|20\d\d)\b/.exec(text)?.[1];
  const place = String(topic ?? "").split(",").slice(1).map((x) => x.trim()).find((x) => x && !/^\d+$/.test(x));
  const fits = (/** @type {string} */ x) => { const n = x.split(/\s+/).filter(Boolean).length; return n >= 2 && n <= 4 && x.length <= 26; };
  /** @type {string[]} */
  const out = [];
  // Two lines that say one thing ("NO PEOPLE DIED", "NO PERSON DIED") are one line: a viewer is offered three different ones.
  const gist = (/** @type {string} */ x) => x.toLowerCase().replace(/\b(?:persons?|humans?)\b/g, "people").replace(/\b(?:nobody|no one|no-one)\b/g, "no people").replace(/\b(?:killed|dead)\b/g, "died").split(/\s+/).sort().join(" ");
  const add = (/** @type {string | undefined} */ x) => { const t = String(x ?? "").replace(/[.!?"“”]/g, "").replace(/\s+/g, " ").trim().toUpperCase(); if (t && fits(t) && !out.some((o) => gist(o) === gist(t))) { out.push(t); return true; } return false; };
  // The short lines, strongest first: a turn (failure, loss, "not") outranks a mood line; an elliptical "were not." is weak.
  const lines = sentences
    .map((x, i) => ({ x: x.replace(/[.!?"“”]/g, "").trim(), i }))
    .filter(({ x }) => !(/\b(?:died|dead|killed|drowned|lives)\b/i.test(x) && olderEventsLine(text, text.indexOf(x))))
    .filter(({ x }) => /^[A-Z]/.test(x) && !SIGNPOST.test(x) && fits(x) && !/^(it|this|that)\s+(is|was)\b/i.test(x))
    .map((l) => ({ ...l, score: (TURN.test(l.x) ? 2 : 0) + (/\b(did|was|were|had|\w+ed)\b/i.test(l.x) ? 1 : 0) - (/\b(not|never)$/i.test(l.x) ? 3 : 0) }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  // "Not bounce." alone is half a sentence.
  lines.splice(0, lines.length, ...lines.filter((l) => !/^not \S+$/i.test(l.x)));
  // [0] the stake.
  if (!numbers.some((n) => add(n.words))) add(year && name ? `${name.split(" ")[0]} ${year}` : name);
  // [1] the mechanism.
  const turn = lines.find((l) => TURN.test(l.x) && l.score > 0);
  if (!add(smallCause(text)) && !numbers.filter((n) => n.kind === "share").some((n) => add(n.words)) && !(turn && add(turn.x))) {
    // No cause and no share in the words: another number, then the place and the year (never a made-up claim).
    if (!numbers.slice(1).some((n) => add(n.words)) && !(place && year && add(`${place} ${year}`))) add(year ? `${name.split(" ")[0]} ${year}` : name);
  }
  // [2] the story.
  if (!lines.some((l) => add(l.x)) && !(place && year && add(`${place} ${year}`))) add(name);
  while (out.length < 3) if (!add(out.length === 0 ? name : year ? `${name.split(" ")[0]} ${year}`.trim() : nothingFailed(topic, narration) ? `${name.split(" ")[0]} STORY` : `${name.split(" ")[0]} DISASTER`)) out.push(`${name.split(" ")[0] || "THE"} STORY`.toUpperCase());
  return out.slice(0, 3);
}

/**
 * The three thumbnail briefs of a film (TH-A, TH-B, TH-C) for YouTube's
 * Test & Compare, each with its own promise and the same legibility rules:
 * 1280×720, 2–4 words, text large enough to read at 168×94.
 * @param {{ words?: string[], strongest?: string, title?: string, narration?: string, topic?: string }} [o]
 */
export function thumbnailBriefs(o = {}) {
  const given = (o.words ?? []).filter(Boolean);
  // Missing words come from the film itself, never fixed placeholder text (every voice film's kit used to carry
  // "THE TEST LIED / IT PASSED / 10 HOURS LATER" whatever its subject).
  const fallback = filmThumbWords(o.narration ?? "", o.topic ?? o.title ?? "");
  const briefs = [0, 1, 2].map((k) => {
    const text = given[k] ?? fallback[k];
    const checked = thumbnailWords(text, o.title ?? "");
    return {
      id: `TH-${String.fromCharCode(65 + k)}`,
      words: checked.text,
      promise: ["the stake, with the strongest frame", "the turn, as a graphic", "before and after, with an arrow"][k],
      graphic: ["red circle", "none", "white arrow across the split"][k],
      strongest: o.strongest ?? null,
      width: 1280,
      height: 720,
      mobile: { width: 168, height: 94 },
      problems: checked.problems,
    };
  });
  return briefs;
}

/**
 * Whether a thumbnail brief is ready to render: its words pass, and its
 * smallest text is at least 110 px at 1280 wide (≈14 px at 168 wide).
 * @param {{ words: string, fontSize?: number, title?: string }} brief
 */
export function briefReady(brief) {
  const checked = thumbnailWords(brief.words, brief.title ?? "");
  const fontSize = brief.fontSize ?? 110;
  return { ok: checked.ok && fontSize >= 110, problems: [...checked.problems, ...(fontSize < 110 ? [`text ${fontSize} px is under 110 px at 1280 wide`] : [])] };
}

/**
 * Contrast ratio between two #rrggbb colours, WCAG formula. Used by the
 * thumbnail test: white words on the dark plate must reach 4.5:1.
 * @param {string} a @param {string} b
 */
export function contrastRatio(a, b) {
  const lum = (/** @type {string} */ hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) throw new Error(`not a colour: ${hex}`);
    const n = parseInt(m[1], 16);
    const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const l1 = lum(a);
  const l2 = lum(b);
  return r2((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
}

/**
 * YouTube's own chapter rules, plus the rhythm the measured winners keep (folded from the unmerged
 * yt-description module): the first chapter at 0:00, at least three chapters, no two closer than 90 s and
 * none further apart than 180 s, at most 15, and every label short enough to read in the player.
 */
export const CHAPTER = Object.freeze({ minCount: 3, maxCount: 15, minGap: 10, idealMin: 90, idealMax: 180, maxLabel: 60 });

/**
 * Check a chapter list before it is pasted into a description: YouTube's own structural rules are
 * problems (a list that breaks them does not show as chapters), the measured winners' rhythm is a warning.
 * @param {{ at: number, stamp?: string, title: string }[]} chapters
 * @returns {{ ok: boolean, count: number, problems: string[], warnings: string[] }}
 */
export function chapterRhythm(chapters) {
  const list = Array.isArray(chapters) ? chapters.filter((c) => c && Number.isFinite(Number(c.at))) : [];
  /** @type {string[]} */
  const problems = [];
  /** @type {string[]} */
  const warnings = [];
  if (list.length < CHAPTER.minCount) problems.push(`${list.length} chapters; YouTube needs at least ${CHAPTER.minCount}`);
  if (list.length > CHAPTER.maxCount) problems.push(`${list.length} chapters; at most ${CHAPTER.maxCount} keep the list short`);
  if (list.length && Number(list[0].at) !== 0) problems.push(`the first chapter starts at ${stamp(Number(list[0].at))}, it must be 0:00`);
  for (let i = 1; i < list.length; i += 1) {
    const gap = Number(list[i].at) - Number(list[i - 1].at);
    const short = `"${String(list[i].title).slice(0, 30)}"`;
    if (gap < CHAPTER.minGap) problems.push(`${short} is ${Math.round(gap)} s after the one before it; YouTube needs ${CHAPTER.minGap} s`);
    else if (gap < CHAPTER.idealMin) warnings.push(`${short} is ${Math.round(gap)} s after the one before it; the winners turn every ${CHAPTER.idealMin}-${CHAPTER.idealMax} s`);
    if (gap > CHAPTER.idealMax) warnings.push(`${Math.round(gap)} s pass between "${String(list[i - 1].title).slice(0, 30)}" and ${short}; the winners turn every ${CHAPTER.idealMin}-${CHAPTER.idealMax} s`);
  }
  for (const c of list) if (String(c.title ?? "").length > CHAPTER.maxLabel) problems.push(`"${String(c.title).slice(0, 30)}…" is ${String(c.title).length} characters; the label limit is ${CHAPTER.maxLabel}`);
  return { ok: problems.length === 0, count: list.length, problems, warnings };
}

/**
 * The plan `checkThumbnailPlan` reads, built from a film's thumbnail brief (the style object is passed in,
 * so this stays pure). A measure the caller did not supply (the subject's share of the frame comes from the
 * picture's own measurement, not from the brief) is reported as unmeasured instead of guessed.
 * @param {{ words: string, id?: string, datum?: { text: string, source?: string } }} brief
 * @param {{ style: any, title?: string, topic?: string, wordHeightPct?: number, subjectPct?: number, textPairs?: { fg: string, bg: string }[] }} o
 * @returns {{ plan: any, unmeasured: string[], wordCount: number }}
 */
export function thumbnailPlan(brief, o) {
  const style = o.style ?? {};
  const palette = style.palette ?? {};
  const words = String(brief?.words ?? "").toUpperCase().trim();
  const wordCount = words.split(/\s+/).filter(Boolean).length;
  const heightPx = Number(style.canvas?.height ?? 720);
  // The renderer's own word size floor: the style's `words-large` rule (15 % of the frame's height).
  const floorPct = (style.rules ?? []).find((/** @type {any} */ r) => r.id === "words-large")?.limitPctOfHeight ?? 15;
  /** @type {string[]} */
  const unmeasured = [];
  if (!Number.isFinite(o.subjectPct)) unmeasured.push("subject-min");
  // The hero rules (BIG-7 PART 2) need the drawn frame's boxes: a brief has none, so they are unmeasured here and
  // render/thumb-compose.mjs `composeHero` measures them on the real thumbnail (checkThumbnailPlan, strict).
  unmeasured.push("subject-box", "words-off-subject", "cap-height", "ring-on-failure", "source-sharp", "edge-drawing");
  const plan = {
    words,
    wordHeightPct: Number.isFinite(o.wordHeightPct) ? Number(o.wordHeightPct) : floorPct,
    // An unmeasured subject is left at the rule's own floor so the style never fails on a number nobody took.
    subjectPct: Number.isFinite(o.subjectPct) ? Number(o.subjectPct) : 100,
    focalPoints: 1,
    ringCount: Number(style.device?.ringCount ?? 1),
    textPairs: o.textPairs ?? [{ fg: String(palette.paper ?? "#F7F3EA"), bg: String(palette.navy ?? "#0B1220") }],
    title: String(o.title ?? ""),
    // The film's subject: words that only repeat its name, place or year break `curiosity-gap` (15 Dec 2026).
    ...(o.topic ? { topic: String(o.topic) } : {}),
    ...(brief?.datum ? { datum: brief.datum } : {}),
    redYellowText: false,
    curvedArrow: false,
    face: false,
    cornerLogo: false,
    addedFx: false,
    fakeCounter: false,
    phone: { words: true, seam: true, ring: true },
  };
  return { plan, unmeasured, wordCount };
}

/**
 * Score a brief against the channel's signature style. A brief that breaks a rule is not shipped: the
 * caller redraws it (fewer words, larger words) and checks again.
 * @param {{ words: string, datum?: { text: string, source?: string } }} brief
 * @param {{ style: any, title?: string, topic?: string, wordHeightPct?: number, subjectPct?: number }} o
 * @returns {{ ok: boolean, broken: { id: string, why: string, reason: string }[], unmeasured: string[], score: number }}
 */
export function thumbnailStyleCheck(brief, o) {
  const { plan, unmeasured } = thumbnailPlan(brief, o);
  const result = checkThumbnailPlan(plan, o.style ?? { rules: [], banned: [] });
  // A rule whose measurement the caller did not supply is unmeasured, never broken and never a pass.
  const broken = result.broken.filter((b) => !unmeasured.includes(b.id));
  return { ok: broken.length === 0, broken, unmeasured, score: result.score };
}
