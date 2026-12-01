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
    const said = new Set(words(ctx.narration));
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
 * Score and rank up to ten candidates; the top three are what the owner is shown.
 * @param {string[]} candidates
 * @param {{ invented?: boolean, existingTitles?: string[], narration?: string }} [ctx]
 */
export function rankTitles(candidates, ctx = {}) {
  const ranked = candidates.map((title) => scoreTitle(title, ctx)).sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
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

/**
 * The three thumbnail briefs of a film (TH-A, TH-B, TH-C) for YouTube's
 * Test & Compare, each with its own promise and the same legibility rules:
 * 1280×720, 2–4 words, text large enough to read at 168×94.
 * @param {{ words?: string[], strongest?: string, title?: string }} [o]
 */
export function thumbnailBriefs(o = {}) {
  const given = (o.words ?? []).filter(Boolean);
  const fallback = ["THE TEST LIED", "IT PASSED", "10 HOURS LATER"];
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
 * Read a rendered thumbnail and report whether its text is legible at mobile
 * size (168×94): the white words on the dark plate must reach 3:1.
 * Uses sharp when it is available; returns a clear failure otherwise.
 * @param {string} imagePath
 * @returns {Promise<{ ok: boolean, problems: string[], contrastRatio: number | null }>}
 */
export async function thumbnailReadable(imagePath) {
  try {
    const sharp = (await import("sharp")).default;
    const { data, info } = await sharp(imagePath).raw().toBuffer({ resolveWithObject: true });
    const width = info.width ?? 1280;
    const height = info.height ?? 720;
    const lum = (/** @type {number} */ r, /** @type {number} */ g, /** @type {number} */ b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // Text band: middle-lower third, centre column.
    let textSum = 0, textCount = 0;
    for (let y = Math.round(height * 0.4); y < Math.round(height * 0.6); y += 4) {
      for (let x = Math.round(width * 0.3); x < Math.round(width * 0.7); x += 4) {
        const idx = (y * width + x) * (info.channels ?? 4);
        if (idx + 2 < data.length) { textSum += lum(data[idx], data[idx + 1], data[idx + 2]); textCount++; }
      }
    }
    // Background band: lower 20%.
    let bgSum = 0, bgCount = 0;
    for (let y = Math.round(height * 0.75); y < height; y += 4) {
      for (let x = Math.round(width * 0.1); x < Math.round(width * 0.9); x += 4) {
        const idx = (y * width + x) * (info.channels ?? 4);
        if (idx + 2 < data.length) { bgSum += lum(data[idx], data[idx + 1], data[idx + 2]); bgCount++; }
      }
    }
    const textLum = textCount ? textSum / textCount : 0.5;
    const bgLum = bgCount ? bgSum / bgCount : 0.5;
    const L1 = Math.max(textLum, bgLum);
    const L2 = Math.min(textLum, bgLum);
    const contrastRatio = (L1 + 0.05) / (L2 + 0.05);
    const problems = [];
    if (contrastRatio < 3.0) problems.push(`contrast ${contrastRatio.toFixed(2)} is below 3.0`);
    return { ok: problems.length === 0, problems, contrastRatio: Number(contrastRatio.toFixed(2)) };
  } catch (e) {
    return { ok: false, problems: [e instanceof Error ? e.message : "could not read thumbnail"], contrastRatio: null };
  }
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
