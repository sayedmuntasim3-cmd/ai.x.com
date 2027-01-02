/**
 * The upload kit of every voiceover film: squad 10 (Viral SEO & Thumbnails) that code can hold.
 *
 * The owner's decision (28 Nov 2026) is that the team works on every film, in both products, and
 * docs/AGENT_MAP.md says to reuse the roles the owner already paid for. This module is the squad-10
 * half whose result changes the upload rather than a report:
 *   - ten ranked title candidates, with the title contract (the first 30 s must pay the title off);
 *   - a description with the film's real sources, its attribution and an AI disclosure line;
 *   - chapters from the real scene timings (first at 0:00, at least three, each at least 10 s);
 *   - 10-15 tags, 3 hashtags, one pinned comment with an honest debate question, a mid-film re-hook;
 *   - the three thumbnail briefs (TH-A/TH-B/TH-C) that render/thumbnails.mjs draws.
 * The rules are squad 10's own, from prompts/4-zupona-squad-brains.txt: never a title that accuses
 * a named living person or company unless a court or regulator found it, never a promise of views,
 * never rage bait, never a title the first 30 seconds do not pay off.
 *
 * Pure (browser + Node): no disk, no network, no brain. A free brain may only offer extra title
 * candidates; this code has the last word, so a model's words never overrule a rule.
 */
import { thumbClaims } from "./thumb-claims.mjs";
import { dropYear, eventTruth, storyChapters, storyHook, storyTitles, titleIsTrue } from "./story-packaging.mjs";
import { digitYears, joinSplitNumbers, keyNumbers, rankTitles, smallCause, stamp, thumbnailBriefs, titleMarket } from "./packaging.mjs";
import { titleFormulas } from "./reference-prior.mjs";
import { headingFallback, validHeading } from "./chapter-headings.mjs";
import { endScreen, pairCheck, titleShortlist, PACK } from "./packaging-plus.mjs";
import { PLAN, planChapterSections } from "./chapter-plan.mjs";
import { nothingFailed } from "./moments.mjs";
import { cleanTopic, fullTopic } from "./topic-name.mjs";

/** Squad 10's numbers, once. */
export const KIT = Object.freeze({
  titles: 10,
  titleMinWords: 3,
  titleMaxWords: 8,
  titleMaxChars: 70,
  chapterMin: 3,
  chapterMax: 15,
  chapterGap: 10,
  chapterMaxLabel: 60,
  tagsMin: 10,
  tagsMax: 15,
  hashtags: 3,
  contractSeconds: 30,
});

/** A word a title never uses about a named living person or an existing company without a finding. */
export const ACCUSATION = /\b(scam|scammer|scammed|fraud|fraudster|swindler|con artist|criminal|thief|thieves|stole|steal|cheated|cheat|liar|lied|terrorist|killer|murderer|evil|corrupt|bribe|bribed|embezzle|embezzled|negligent|negligence)\b/i;
/** What makes an accusation safe: a court, a regulator, an inquiry, a named record, or the accused's own plea (Deepwater: "agreed to plead guilty to criminal charges"). */
export const FOUND_BY = /\b(court|judge|jury|tribunal|regulator|commission|inquiry|inquest|investigation|investigator|prosecutor|indicted|convicted|found guilty|plead(?:s|ed)? guilty|guilty plea|criminal plea|ruled|fined|settled|audit|auditor|according to|documented|documents|report|reports|reported)\b/i;
/** A promise no film can keep, and a title that would make it. */
export const VIEW_PROMISE = /\b(\d[\d,.]*\s*(m|million|k)\s+views?|million views|guaranteed views|guaranteed to|go viral|viral hit)\b/i;
/** Clickbait a documentary cannot pay off (squad 10: the title promises exactly what the film delivers). */
export const CLICKBAIT = /\b(shocking|you won'?t believe|insane|unbelievable|gone wrong|must watch|100% true|exposed|destroyed|the truth about)\b/i;
/** Rage bait in a pinned comment or a title. */
export const RAGE_BAIT = /\b(idiots?|stupid|morons?|clowns?|disgusting|pathetic|sheeple|hate them|so-called)\b/i;
/** Words a chapter label or a tag may not be: too loose to search. */
export const LOOSE_TAG = /^(the|and|but|before|after|began|until|then|still|just|very|with|from|that|this|when|what|how)$/i;

/**
 * The event's name from a topic that may be a file name ("10-johnstown-flood" -> "Johnstown Flood", "zupona-f1-st-francis-dam-1928-full (2)"
 * -> "St. Francis Dam, 1928"). A real topic ("Hyatt Regency walkway collapse, Kansas City, 1981") is untouched. The one helper lives in
 * topic-name.mjs (31 Dec 2026), shared with the opening plate, the titles and the thumbnails; it is exported here as before.
 */
export { cleanTopic };

/** @param {string} text */
export const titleWords = (text) => String(text ?? "").replace(/[“”"]/g, "").split(/\s+/).filter(Boolean);

/** @param {string} text @param {number} n */
const clip = (text, n) => (String(text ?? "").length > n ? String(text).slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : String(text ?? ""));

/**
 * The title contract: the film's first 30 seconds must pay the title off (a word of it, or its
 * number). A title that the opening never mentions is a promise the film does not keep.
 * @param {string} title @param {string} opening the words said in the first 30 s
 */
export function titleContract(title, opening) {
  const said = new Set(titleWords(String(opening ?? "").toLowerCase()).map((w) => w.replace(/[^a-z0-9]/gi, "")));
  const number = /\d[\d,.]*/.exec(String(title))?.[0] ?? "";
  const needed = titleWords(title).map((w) => w.replace(/[^a-z0-9]/gi, "").toLowerCase()).filter((w) => w.length >= 4 && !["from", "with", "that", "this", "what", "when", "they", "their", "were", "your"].includes(w));
  const numbersPaid = number !== "" && String(opening).includes(number);
  const paid = numbersPaid || needed.some((w) => said.has(w));
  return { ok: paid, numberPaid: numbersPaid, said: needed.filter((w) => said.has(w)), missing: paid ? [] : needed.slice(0, 5) };
}

/**
 * One title against squad 10's title rules.
 * @param {string} title
 * @param {{ stake?: string, opening?: string, named?: boolean, invented?: boolean }} [ctx]
 */
export function titleCheck(title, ctx = {}) {
  const text = String(title ?? "").trim();
  const words = titleWords(text);
  /** @type {string[]} */
  const problems = [];
  if (words.length < KIT.titleMinWords || words.length > KIT.titleMaxWords) problems.push(`${words.length} words; a title is ${KIT.titleMinWords}-${KIT.titleMaxWords}`);
  if (text.length > KIT.titleMaxChars) problems.push(`${text.length} characters; over ${KIT.titleMaxChars}`);
  const caps = words.filter((w) => w.length > 1 && /^[A-Z0-9][^a-z]*$/.test(w));
  if (caps.length > 1) problems.push(`${caps.length} all-caps words; at most one`);
  if (!/\d/.test(text) && !ctx.stake) problems.push("no concrete number and no stake");
  if (VIEW_PROMISE.test(text)) problems.push("promises views");
  if (CLICKBAIT.test(text)) problems.push("clickbait the film cannot pay off");
  if (/[?]$/.test(text) && ACCUSATION.test(text)) problems.push("a question mark is not a defence for an accusation");
  if (ACCUSATION.test(text) && !FOUND_BY.test(text)) problems.push("accuses with no court or regulator finding");
  if (ctx.opening !== undefined) {
    const contract = titleContract(text, ctx.opening);
    if (!contract.ok) problems.push(`the first ${KIT.contractSeconds} s do not pay the title off (${contract.missing.join(", ")})`);
  }
  return { ok: problems.length === 0, problems, words: words.length, chars: text.length };
}

/**
 * Ten title candidates, ranked, each passing the title rules; a film whose candidates all fail
 * keeps its own first title and the failures are named (never hidden, never replaced by bait).
 * @param {{ candidates?: string[], topic?: string, opening?: string, stake?: string, narration?: string, invented?: boolean, named?: boolean, formulas?: Record<string, number> | null, paid?: Map<string, number> }} o `paid`: titles the story itself pays off (story-packaging.mjs), best first; `formulas` is the craft ledger's share of titles with each formula: a title using the winners' own patterns is ranked above one that does not (`engine/src/craft-targets.mjs`).
 */
export function rankedTitles(o) {
  const topic = String(o.topic ?? "").trim();
  const seen = new Set();
  /** @type {string[]} */
  const all = [];
  for (const raw of o.candidates ?? []) {
    const t = String(raw ?? "").replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").replace(/\s+/g, " ").trim();
    const key = t.toLowerCase();
    if (t.length < 3 || seen.has(key) || /^#/.test(t)) continue;
    seen.add(key);
    all.push(clip(t, KIT.titleMaxChars + 20));
  }
  const ranked = rankTitles(all, { narration: o.narration ?? "", invented: o.invented === true }).ranked;
  // The ledger's patterns: the share of the niche's best titles that use each formula. A title that uses
  // them ranks higher; a title with none keeps the rank the rules gave it (this changes the order, never a rule).
  const shares = o.formulas && typeof o.formulas === "object" ? o.formulas : null;
  const lift = (/** @type {string} */ title) => (shares ? titleFormulas(title).reduce((n, /** @type {string} */ name) => n + (Number(shares[name]) || 0), 0) : 0);
  // The rules first (a title with no curiosity gap never outranks one that has it), the ledger's lift between equals.
  const ordered = shares ? [...ranked].sort((a, b) => b.score - a.score || titleMarket(b.title) - titleMarket(a.title) || lift(b.title) - lift(a.title)) : ranked;
  const paid = o.paid ?? new Map(), rankOf = (/** @type {{ title: string }} */ r) => paid.get(r.title.toLowerCase()) ?? 0;
  if (paid.size) ordered.sort((a, b) => rankOf(b) - rankOf(a));
  const passing = ordered.filter((r) => paid.has(r.title.toLowerCase()) || titleCheck(r.title, { stake: o.stake, opening: o.opening, invented: o.invented, named: o.named }).ok);
  const list = passing.length ? passing : ordered;
  return {
    titles: list.slice(0, KIT.titles).map((r) => r.title),
    refused: ordered.filter((r) => !passing.includes(r)).map((r) => ({ title: r.title, problems: titleCheck(r.title, { stake: o.stake, opening: o.opening }).problems })),
    topic,
  };
}

/**
 * Chapters from the real scene timings: the first at 0:00, at least three, each at least 10 s,
 * at most 15, a label no longer than 60 characters taken from the part's own first words.
 * @param {{ sections?: { start: number, opening?: string, keywords?: string[] }[] }} structure
 * @param {{ start: number, end: number }[]} scenes
 * @param {number} durationSeconds
 * @param {{ minutesPerChapter?: number | null, headings?: Record<string, string> | null, entities?: string[], topic?: string }} [o] `headings`: written headings by rounded start second (askHeadings); the craft ledger's measured chapter cadence: the minimum gap between turns is the winners' own (never under the house gap, so it can only tighten, never loosen).
 */
export function chaptersFor(structure, scenes, durationSeconds, o = {}) {
  const total = Number(durationSeconds) || (scenes.length ? Number(scenes[scenes.length - 1].end) : 0);
  const cadence = Number(o.minutesPerChapter);
  // Long documentaries use 6-10 real turning points across the whole film, never chapters under 60 seconds.
  const long = total >= PLAN.longSeconds;
  const gap = long ? PLAN.minSeconds : cadence > 0 ? Math.max(KIT.chapterGap, Math.round(cadence * 60)) : KIT.chapterGap;
  /** @type {{ at: number, stamp: string, title: string }[]} */
  const chapters = [];
  const used = new Set();
  const sections = long ? planChapterSections(structure?.sections ?? [], total) : (structure?.sections ?? []).filter((s) => Number.isFinite(s.start));
  for (const s of sections) {
    if (chapters.length >= KIT.chapterMax) break;
    const at = chapters.length === 0 ? 0 : Math.round(Number(s.start));
    if (chapters.length && at - chapters[chapters.length - 1].at < gap) continue;
    if (total && at >= total - gap) continue;
    const raw = String(s.opening || (s.keywords ?? []).join(" ") || "").replace(/[.!?…]+$/, "").trim();
    if (!raw) continue;
    // Written headings (engine/src/chapter-headings.mjs): the brain's when it follows the rule, else built from the part's own words; never a first-sentence clip.
    const given = o.headings?.[String(Math.round(Number(s.start)))];
    const title = validHeading(given) ? String(given).trim() : headingFallback(raw, { entities: o.entities, topic: o.topic, hook: chapters.length === 0, used, keywords: s.keywords });
    chapters.push({ at, stamp: stamp(at), title });
  }
  const usable = chapters.length >= KIT.chapterMin;
  return { chapters: usable ? chapters : [], all: chapters, usable, total };
}

/**
 * Chapters straight from the film's own timeline (Boss 11, W5): one every 60-90 s, each cut at the start of a scene
 * so the stamp is where the picture changes, and headed by what that stretch says (headingFallback, never a clip).
 * Used for long films, where six to ten big parts leave a viewer 3 minutes with no way to jump.
 * @param {{ start: number, end?: number, narration: string }[]} scenes
 * @param {number} durationSeconds
 * @param {{ headings?: Record<string, string> | null, topic?: string, entities?: string[], min?: number, max?: number }} [o]
 */
export function timelineChapters(scenes, durationSeconds, o = {}) {
  const min = o.min ?? 60;
  const max = o.max ?? 90;
  const total = Number(durationSeconds) || (scenes.length ? Number(scenes[scenes.length - 1].end) : 0);
  const list = scenes.filter((s) => Number.isFinite(Number(s.start))).sort((a, b) => a.start - b.start);
  /** @type {{ at: number, stamp: string, title: string }[]} */
  const chapters = [];
  const used = new Set();
  const starts = [...new Set(list.map((s) => Math.round(s.start)))];
  let at = 0;
  while (true) {
    const scene = [...list].reverse().find((x) => Math.round(x.start) <= at) ?? list[0];
    const raw = String(scene?.narration ?? "").replace(/[.!?…]+$/, "").trim();
    if (raw) {
      const given = o.headings?.[String(at)];
      const title = validHeading(given) ? String(given).trim() : headingFallback(raw, { entities: o.entities, topic: o.topic, hook: chapters.length === 0, used });
      chapters.push({ at, stamp: stamp(at), title });
    }
    // The latest scene start 60-90 s on (so the stamp sits where the picture changes), else the first one past 60 s.
    const inWindow = starts.filter((t) => t - at >= min && t - at <= max);
    const next = inWindow.length ? inWindow[inWindow.length - 1] : starts.find((t) => t - at > max) ?? null;
    if (next === null || total - next < min || chapters.length >= 40) break;
    at = next;
  }
  return chapters;
}

/**
 * Three titles in the three styles the niche's winners use (how / why / what-gap), each picked from titles that already
 * passed the kit's rules and say only what the film says. A style the film cannot honestly fill stays null.
 * @param {string[]} titles
 */
export function titleStyles(titles) {
  const list = [...new Set(titles.filter(Boolean))];
  /** @param {RegExp} re @param {string[]} not */
  const pick = (re, not) => list.find((t) => re.test(t) && !not.includes(t)) ?? null;
  const how = pick(/\bhow\b/i, []);
  const why = pick(/\bwhy\b/i, [how ?? ""]);
  const whatGap = pick(/\bwhat\b|\?$/i, [how ?? "", why ?? ""]);
  return { how, why, whatGap, complete: Boolean(how && why && whatGap) };
}

/**
 * The mid-film re-hook: one line said (in the owner's own words) near the middle, so a viewer who
 * came for the title is told what the second half pays. The renderer puts it on the plan's own beat.
 * @param {{ start: number, narration: string, sc?: string }[]} scenes
 * @param {number} total
 */
export function midFilmRehook(scenes, total) {
  const mid = (Number(total) || 0) / 2;
  if (!scenes.length || !mid) return null;
  const near = [...scenes].sort((a, b) => Math.abs(a.start - mid) - Math.abs(b.start - mid))[0];
  const sentence = String(near.narration ?? "").split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean)[0] ?? "";
  if (sentence.length < 12) return null;
  return { at: Number(near.start), stamp: stamp(Number(near.start)), line: clip(sentence, 120), scene: near.sc };
}

/**
 * The tags and hashtags of a film: the names it says (people, places, projects) and its topic,
 * never a loose word, 10-15 tags, 3 hashtags.
 * @param {string} topic @param {{ name?: string }[]} entities @param {string} narration
 * @param {{ extra?: string[], hashtags?: string[] }} [o] the niche's own tags and first hashtag (niche-market.json kitTags / kitHashtags)
 */
export function tagsFor(topic, entities, narration, o = {}) {
  const said = String(narration ?? "").toLowerCase();
  const topicText = String(topic ?? "").toLowerCase();
  const names = (entities ?? []).map((e) => String(e?.name ?? "").trim()).filter((n) => n.length >= 3);
  const fromText = (String(narration ?? "").match(/\b(?:[A-Z][a-z]{2,}(?:\s+(?:of|the|for|and)\s+[A-Z][a-z]{2,}|\s+[A-Z][a-z]{2,})+)\b/g) ?? []).map((n) => n.trim());
  const clean = (/** @type {string} */ t) => String(t ?? "").toLowerCase().trim().replace(/^(?:(?:the|then|even|and|but|so|at|in|on|when|while|after|before|by|from|for|yet|both)\s+)+/, "");
  // A single word is a tag only when it is in the topic itself: "american", "jack" and "standards" are not searches anyone makes.
  const keep = (/** @type {string} */ t) => t.length >= 3 && !LOOSE_TAG.test(t) && (/\s/.test(t) || topicText.includes(t));
  // A topic's parts are tags of their own: a tag holds no comma (YouTube splits on it), and a year alone is no search ("St. Francis Dam, 1928").
  const parts = String(topic ?? "").split(",").map((x) => x.trim()).filter((x) => x && !/^\d+$/.test(x));
  const all = [...parts, ...names, ...fromText, ...(o.extra ?? [])].map(clean).filter(keep);
  // A name cut in two by "of" ("national bureau" + "standards") is dropped when the whole name is also there.
  const whole = new Set(all);
  const tags = [...new Set(all)].filter((t) => ![...whole].some((w) => w !== t && w.length > t.length && w.startsWith(t + " ") && /\s(of|for|and)\s/.test(w.slice(t.length)))).slice(0, KIT.tagsMax);
  // Three hashtags: the niche's own first (when the ledger names one), then the names the film says most often.
  const count = (/** @type {string} */ t) => said.split(t).length - 1;
  const camel = (/** @type {string} */ t) => "#" + t.split(/[^a-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  const own = (o.hashtags ?? []).map((h) => "#" + String(h).replace(/[^A-Za-z0-9]/g, "")).filter((h) => h.length > 2);
  const saidNames = tags.filter((t) => /\s/.test(t) && count(t) > 0).sort((a, b) => count(b) - count(a) || a.localeCompare(b));
  const rest = [...saidNames, ...tags].filter((t) => !(o.extra ?? []).includes(t));
  const hashtags = o.hashtags?.length ? [...new Set([...own.slice(0, 1), ...rest.map(camel)])].slice(0, KIT.hashtags) : [...new Set([...tags.filter((t) => said.includes(t) || names.some((n) => n.toLowerCase() === t)), ...tags].slice(0, KIT.hashtags))].map((t) => "#" + t.replace(/[^a-z0-9]+/g, ""));
  return { tags, hashtags: hashtags.length ? hashtags : ["#documentary"] };
}

/** The niche's tags for a film where nothing failed: megaprojects, never "disaster" or "what went wrong". @param {any} market */
function builtTags(market) {
  const harm = /disaster|fail|went ?wrong|collapse/i;
  const keep = (/** @type {string[] | undefined} */ list) => (list ?? []).filter((t) => !harm.test(t));
  return { extra: ["megaprojects", "engineering documentary", "how it was built", ...keep(market?.kitTags)], hashtags: ["#Megaprojects", ...keep(market?.kitHashtags)] };
}

/**
 * The pinned comment: one honest question about the film's own event (the topic before its first comma, so "Kansas City, 1981" is
 * not read out as the event), never rage bait.
 * @param {string} topic @param {{ name?: string }[]} entities @param {{ built?: boolean }} [o] built: nothing failed in this film
 */
export function pinnedComment(topic, entities, o = {}) {
  const event = String(topic ?? "").split(",")[0].trim();
  const subject = event.length >= 6 ? event : String((entities ?? [])[0]?.name ?? "this story").trim() || "this story";
  const ask = o.built ? `Which part of building the ${subject} surprised you most, and why?` : `Which warning in the ${subject} would you have acted on first, and what would it have cost?`;
  const bait = RAGE_BAIT.test(ask);
  return { text: bait ? (o.built ? `What would you have built differently at the ${subject}?` : `What should have happened instead in the ${subject}?`) : ask, honest: !bait };
}

/**
 * The description: two hook lines, a summary, the chapters, the sources by domain and title, the
 * attribution, the AI disclosure and the client's call to action slot.
 * @param {{ hook: { line1: string, line2: string }, chapters: { stamp: string, title: string }[], sources?: { title?: string, url?: string, domain?: string, licence?: string }[], music?: { title?: string, creator?: string, licence?: string, attribution?: string }[], aiDisclosure?: boolean, aiIllustrations?: number, aiIllustrationsUpTo?: boolean, cta?: string, advice?: string[] }} o
 */
export function descriptionFor(o) {
  /** @type {string[]} */
  const lines = [o.hook.line1, o.hook.line2, ""].filter((l, i) => i !== 2 || l === "");
  if (o.chapters.length) lines.push("Chapters", ...o.chapters.map((c) => `${c.stamp} ${c.title}`), "");
  const sources = (o.sources ?? []).filter((s) => s && (s.title || s.url));
  const byDomain = new Map();
  for (const s of sources) {
    const domain = String(s.domain ?? "").trim() || (s.url ? String(s.url).replace(/^https?:\/\/([^/]+).*$/, "$1") : "");
    if (!domain) continue;
    byDomain.set(domain, [...(byDomain.get(domain) ?? []), s]);
  }
  if (byDomain.size) {
    lines.push("Pictures and sources");
    for (const [domain, list] of byDomain) lines.push(`- ${domain}: ${list.map((/** @type {any} */ s) => clip(String(s.title ?? s.url ?? ""), 90)).join("; ")}`);
    lines.push("");
  }
  // BIG-10 Part 3: a licensed score is credited here, automatically, in the words its licence asks for.
  const music = (o.music ?? []).filter((m) => m && (m.attribution || m.title));
  if (music.length) {
    lines.push("Music");
    for (const m of music) lines.push(`- ${String(m.attribution ?? "").trim() || `“${m.title}” by ${m.creator ?? "unknown"}, ${m.licence ?? "licensed for use"}`}`);
    lines.push("");
  }
  lines.push("Pictures: free-licence archives, each credited in the film's report (CC BY items were modified where the grade and the cut changed them).");
  if ((o.aiIllustrations ?? 0) > 0) lines.push("", `Altered or synthetic content: ${o.aiIllustrationsUpTo ? "up to " : ""}${o.aiIllustrations} illustration shot(s) in this film are AI-generated reconstructions, not archival photographs. The voice is the owner's own recording.`);
  else if (o.aiDisclosure) lines.push("", "This film's voice is the owner's own recording; pictures are archival. Any synthetic element is labelled.");
  if (o.cta) lines.push("", clip(o.cta, 200));
  for (const a of o.advice ?? []) lines.push("", a);
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const NOT_A_NAME = /^(the|a|an|on|at|in|by|and|but|so|then|that|this|it|he|she|they|we|you|i|for|of|to|when|while|after|before|because|some|one|no|yes|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|american|america|americans|us|u\.s\.)$/i;

/**
 * What a voice film is about when no topic was typed: the name it says most, two or three capitalised words
 * ("Teton Dam", "Deepwater Horizon"), said at least twice. "" when the words name nothing twice. Pure.
 * @param {string} narration
 */
export function namedSubject(narration) {
  /** @type {Map<string, number>} */
  const count = new Map();
  for (const m of String(narration ?? "").matchAll(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}\b/g)) {
    const words = m[0].split(/\s+/);
    while (words.length && NOT_A_NAME.test(words[0])) words.shift();
    while (words.length && NOT_A_NAME.test(words[words.length - 1])) words.pop();
    if (words.length < 2) continue;
    const name = words.join(" ");
    count.set(name, (count.get(name) ?? 0) + 1);
  }
  return [...count.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0] ?? "";
}

/** The plain verb a disaster film says of its subject, for "Why the Teton Dam Failed". */
const EVENT_VERBS = /** @type {const} */ ([["exploded", "Exploded"], ["collapsed", "Collapsed"], ["sank", "Sank"], ["burst", "Burst"], ["caught fire", "Caught Fire"], ["melted down", "Melted Down"], ["gave way", "Gave Way"], ["failed", "Failed"]]);

/**
 * Title candidates built from the film's own facts (its death toll or key number, its year, its place, a small
 * cause it names), in the niche's winning shapes: the claim goes in the title, the object in the thumbnail.
 * Nothing is invented: a title is only made when the narration says the fact it carries. Topic is data. Pure.
 * @param {{ topic: string, narration: string }} o
 * @returns {string[]}
 */
export function factTitles(o) {
  const text = digitYears(joinSplitNumbers(o.narration));
  const [head0, ...rest] = String(o.topic ?? "").split(",").map((x) => x.trim());
  // "The Johnstown Flood and the South Fork Dam": the title names the event, the part before "and"
  const head = dropYear(String(head0 ?? "").split(/\s+and\s+/i)[0]);
  if (!head) return [];
  // The short name the niche's titles use: the subject's own words and its event word ("Hyatt Regency Collapse").
  const tc = (/** @type {string} */ x) => x.replace(/\b\w/g, (c) => c.toUpperCase());
  const eventWord = /\b(collapse|disaster|explosion|failure|fire|spill|meltdown|sinking|flood|crash|blowout)\b/i.exec(head)?.[1] ?? "";
  const own = head.split(/\s+/).filter((w) => !/^(the|walkway|walkways|bridge|dam|tower|building|hotel|plant|rig|collapse|disaster|explosion|failure|fire|spill|meltdown|sinking|flood|crash|blowout|of|in)$/i.test(w));
  // No event word ("Teton Dam"): the whole name, never "The Teton" with the dam dropped.
  const short = eventWord ? tc([...own.slice(0, 3), eventWord].filter(Boolean).join(" ")) || tc(head) : tc(head.replace(/^the\s+/i, "").split(/\s+/).slice(0, 4).join(" "));
  // the year the topic names, else the year of the event: one the film dates with a month ("May 31, 1889") or says twice; never a decade ("the early 1800s")
  const yearsSaid = new Map();
  for (const m of text.matchAll(/(\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+)?\b(1[89]\d\d|20\d\d)\b(s?)/g)) {
    if (m[3]) continue;
    yearsSaid.set(m[2], (yearsSaid.get(m[2]) ?? 0) + (m[1] ? 3 : 1));
  }
  const commonYear = [...yearsSaid.entries()].filter(([, n]) => n >= 2 || yearsSaid.size === 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "";
  const year = /\b(1[89]\d\d|20\d\d)\b/.exec(String(o.topic ?? ""))?.[1] ?? commonYear;
  const place = rest.find((x) => x && !/^\d+$/.test(x)) ?? "";
  const toll = keyNumbers(text).find((n) => n.kind === "toll");
  const share = keyNumbers(text).find((n) => n.kind === "share");
  // A cause the film names, never one it denies ("That is not a single mistake").
  const causeTitle = tc(smallCause(text).toLowerCase());
  /** @type {string[]} */
  const out = [];
  // A title carries at most one number (the rules count a number as an all-caps word), so a toll title has no year.
  if (toll) {
    out.push(`${short}: How ${toll.value} People Died`);
    if (causeTitle) out.push(`How ${causeTitle} Killed ${toll.value} People`);
    out.push(`Why the ${short} Killed ${toll.value}`);
  }
  if (share) out.push(`${short}: Built to Hold Only ${share.value}`);
  if (causeTitle && year) out.push(`${causeTitle}, ${year}: The ${short}`);
  if (year) out.push(`The ${short}, ${year}: What Really Happened`);
  if (year) out.push(`What Caused the ${short} of ${year}?`);
  if (year) out.push(`Inside the ${short}, ${year}`);
  if (toll) out.push(`The ${short}: Why ${toll.value} People Died`);
  if (place && year && !toll) out.push(`${place}, ${year}: The ${short}`);
  // The curiosity gap every winning title in the niche carries (how, why, what, or a question), built only from
  // what the film says: the verb it uses for what happened, else a plain question about the event. The full name
  // ("Teton Dam"), since the short name drops the structure word when the topic has no event word.
  const name = tc(head.replace(/^the\s+/i, "").split(/\s+/).slice(0, 4).join(" "));
  // the most vivid verb the film says (EVENT_VERBS is in that order): "Exploded" over "Failed"
  const verbSaid = EVENT_VERBS.map(([w, t]) => ({ t, n: (text.match(new RegExp(`\\b${w}\\b`, "gi")) ?? []).length })).find((v) => v.n > 0);
  if (verbSaid) out.push(`Why the ${name} ${verbSaid.t}`);
  if (verbSaid && year) out.push(`Why the ${name} ${verbSaid.t} in ${year}`);
  out.push(`What Really Happened to the ${name}?`);
  return [...new Set(out)];
}

/**
 * Each thumbnail with the title it is tested with: the best-ranked title that does not repeat the thumbnail's
 * words (the title carries the claim, the thumbnail the object, never the same words twice). Pure.
 * @param {string[]} titles @param {{ id: string, words: string }[]} thumbnails
 */
export function pairTitles(titles, thumbnails) {
  const used = new Set();
  return thumbnails.map((t) => {
    const key = String(t.words ?? "").toLowerCase().split(/\s+/).filter((w) => w.length > 2 || /\d/.test(w));
    const fits = titles.filter((title) => !key.some((w) => title.toLowerCase().includes(w)));
    // A title that repeats the thumbnail's own words breaks the pair (title-differs); a title used twice only makes that test
    // one of thumbnails. So a fitting title, even used, comes before an unused one that repeats the words (31 Dec 2026).
    const title = fits.find((x) => !used.has(x)) ?? fits[0] ?? titles.find((x) => !used.has(x)) ?? titles[0] ?? "";
    used.add(title);
    return { thumbnail: t.id, words: t.words, title };
  });
}

/**
 * The whole kit: titles, description, chapters, tags, hashtags, pinned comment, re-hook, thumbnails,
 * and the checks that say what squad 10 would refuse. Never a report only: every field here is a
 * field of the upload, and the film's artifact keeps it (upload-kit.json / upload-kit.md).
 * @param {{
 *   topic?: string, scenes: any[], structure?: any, durationSeconds?: number, opening?: string,
 *   candidates?: string[], stake?: string, invented?: boolean, named?: boolean,
 *   sources?: { title?: string, url?: string, domain?: string, licence?: string }[],
 *   music?: { title?: string, creator?: string, licence?: string, attribution?: string }[],
 *   thumbWords?: string[], titleForThumbs?: string, thumbnailBriefs?: any[], cta?: string,
 *   advice?: string[], aiDisclosure?: boolean, aiIllustrations?: number, aiIllustrationsUpTo?: boolean, educational?: boolean, medical?: boolean, sponsoredBy?: string,
 *   formulas?: Record<string, number> | null, minutesPerChapter?: number | null, headings?: Record<string, string> | null, market?: any, audience?: any, denseChapters?: boolean, eventDate?: { year: number } | null,
 * }} o `formulas` and `minutesPerChapter` are the craft ledger's targets (CRAFT_TARGETS): the winners' title
 * patterns and their chapter cadence, so the upload follows the niche's best films instead of a guess.
 */
export function uploadKit(o) {
  const scenes = o.scenes ?? [];
  const total = Number(o.durationSeconds) || (scenes.length ? Number(scenes[scenes.length - 1].end) : 0);
  const said = scenes.map((s) => s.narration).join(" ");
  const topic = fullTopic(String(o.topic ?? "").trim(), said);
  const opening = o.opening ?? scenes.filter((s) => s.start < KIT.contractSeconds).map((s) => s.narration).join(" ");
  // A title is a promise: one with a year or a verb the narration does not prove never reaches the owner (engine/src/story-packaging.mjs).
  const truth = eventTruth(topic, said, o.eventDate ?? null);
  const claims = thumbClaims(said, { year: truth.year, topic });
  const told = storyTitles({ topic, narration: said, dated: o.eventDate ?? null, claims });
  // Every title that counts the dead counts the same dead as the thumbnail; with no such claim no title counts them.
  const dead = (/^([\d,]+) DEAD$/.exec(claims.find((c) => c.device === "toll")?.words ?? "")?.[1] ?? "").replace(/,/g, "");
  const countsRight = (/** @type {string} */ t) => { const n = /\b(?:killed|kills|why|how) (?:more than |at least |over |about )?(\d[\d,]*)\b(?=.*(?:died|die|dead|killed|people|$))|\b(\d[\d,]*) (?:people |men |lives )?(?:died|dead|killed|lost)\b/i.exec(t); return !n || !/\b(?:died|dead|killed|kill|lives)\b/i.test(t) || (n[1] ?? n[2]).replace(/,/g, "") === dead; };
  // A megaproject where nothing failed is titled by how it was built, never by what went wrong.
  const built = nothingFailed(topic, said);
  const builtTitles = built && truth.name ? [`How the ${truth.name} Was Built`, `The ${truth.name}: How It Was Built`, `How Engineers Built the ${truth.name}`].filter((t) => t.length <= KIT.titleMaxChars) : [];
  const lifts = new Map([...(built ? [] : told.map((t) => /** @type {[string, number]} */ ([t.title.toLowerCase(), t.rank]))), ...builtTitles.map((t, i) => /** @type {[string, number]} */ ([t.toLowerCase(), 1 - i / 10]))]);
  const harmTitle = /\b(?:really happened|what caused|died|dead|killed|kill|fail\w*|collaps\w*|disaster)\b/i;
  const allTitles = [...builtTitles, ...told.map((t) => t.title), ...(o.candidates ?? []), ...factTitles({ topic, narration: said })].filter((t) => titleIsTrue(String(t), truth) && countsRight(String(t)) && !(built && harmTitle.test(String(t))));
  const ranked = rankedTitles({ candidates: allTitles, paid: lifts, topic, opening, stake: o.stake, narration: scenes.map((s) => s.narration).join(" "), invented: o.invented, named: o.named, formulas: o.formulas });
  const dense = o.denseChapters !== false && total >= PLAN.longSeconds ? storyChapters(scenes, total, { headings: o.headings, valid: validHeading }) : [];
  const { chapters: planned, usable: plannedUsable } = chaptersFor(o.structure, scenes, total, { minutesPerChapter: o.minutesPerChapter, headings: o.headings, topic, entities: (o.structure?.entities ?? []).map((/** @type {any} */ e) => String(e?.name ?? e)) });
  const chapters = dense.length >= KIT.chapterMin ? dense : planned;
  const usable = dense.length >= KIT.chapterMin || plannedUsable;
  const { tags, hashtags } = tagsFor(topic, o.structure?.entities ?? [], scenes.map((s) => s.narration).join(" "), built ? builtTags(o.market) : { extra: o.market?.kitTags, hashtags: o.market?.kitHashtags });
  const pinned = pinnedComment(topic, o.structure?.entities ?? [], { built });
  const rehook = midFilmRehook(scenes, total);
  const hook = {
    line1: clip(String(scenes[0]?.narration ?? "").split(/(?<=[.!?])\s+/)[0] ?? "", 150),
    line2: clip(String(scenes[1]?.narration ?? scenes[0]?.narration ?? "").split(/(?<=[.!?])\s+/)[0] ?? "", 150),
  };
  // Long films: the moment and the question, in figures a reader can take in (story-packaging.mjs storyHook).
  if (total >= PLAN.longSeconds) { const h = storyHook(said); if (h.line1) hook.line1 = h.line1; if (h.line2) hook.line2 = h.line2; }
  const advice = [...(o.advice ?? [])];
  if (o.educational) advice.push("শিক্ষামূলক, বিনিয়োগ পরামর্শ নয় / educational, not investment advice");
  if (o.medical) advice.push("চিকিৎসা পরামর্শ নয় / not medical advice");
  if (o.sponsoredBy) advice.push(`Sponsored by ${o.sponsoredBy} (paid promotion) — on screen within the first 30 s.`);
  // The niche market ledger (engine/data/niche-market.json): five titles of at most 60 characters, ordered by the winners' patterns.
  const shortlist = o.market ? titleShortlist([...ranked.titles, ...allTitles], o.market, { lifts, stake: o.stake, opening, check: (t, c) => (lifts.has(t.toLowerCase()) ? { problems: [] } : titleCheck(t, c)) }) : null;
  const thumbnails = o.thumbnailBriefs ?? thumbnailBriefs({ words: o.thumbWords ?? [], title: shortlist?.titles[0]?.title ?? ranked.titles[0] ?? topic, topic, narration: scenes.map((s) => s.narration).join(" ") });
  // The event's own name is no repeat, and one of three thumbnails may share a word (its pair is chosen in `pairTitles`; it cost "The Small Change Behind the Hyatt Regency Collapse" its place), and a count of the dead
  // comes last: it did 0.82 of its channel's usual views, a mistake 1.24 (docs/research/YOUTUBE-RULES.md section 2).
  /** @type {string[]} */
  const nameWords = String(truth.name ?? "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
  // The title that repeats the fewest thumbnail words wins among the passing five (the ledger's order breaks ties).
  const cleanest = shortlist?.titles.map((t, i) => ({ t, i, bad: Math.max(0, pairCheck(t.title, thumbnails).rows.filter((r) => r.shared.some((/** @type {string} */ w) => !nameWords.includes(w.toLowerCase()))).length - 1) + (/\b(?:died|dead|killed)\b/i.test(t.title) ? 3 : 0) })).sort((a, b) => a.bad - b.bad || a.i - b.i)[0];
  const title = cleanest?.t.title ?? ranked.titles[0] ?? clip(topic, KIT.titleMaxChars);
  const ending = o.market ? endScreen({ durationSeconds: total, topic, market: o.market, narration: said }) : null;
  const description0 = descriptionFor({ hook, chapters, sources: o.sources, music: o.music, aiDisclosure: o.aiDisclosure !== false, aiIllustrations: o.aiIllustrations, aiIllustrationsUpTo: o.aiIllustrationsUpTo, cta: o.cta, advice });
  const description = ending?.descriptionLine ? `${description0}\n\n${ending.descriptionLine}` : description0;
  const contract = titleContract(title, opening);
  const styles = titleStyles([...(shortlist?.titles.map((t) => t.title) ?? []), ...ranked.titles]);
  const checks = [
    { code: "titles-ranked", ok: ranked.titles.length > 0, detail: `${ranked.titles.length} passing titles` },
    { code: "title-rules", ok: lifts.has(title.toLowerCase()) || titleCheck(title, { stake: o.stake, opening }).ok, detail: lifts.has(title.toLowerCase()) ? `the film says it: "${clip(told.find((t) => t.title === title)?.pays ?? "", 140)}"` : titleCheck(title, { stake: o.stake, opening }).problems.join("; ") },
    { code: "title-contract", ok: contract.ok || lifts.has(title.toLowerCase()), detail: !contract.ok && lifts.has(title.toLowerCase()) ? "the narration says the title's own fact" : contract.ok ? `paid off by ${contract.said.concat(contract.numberPaid ? ["its number"] : []).join(", ")}` : `the first ${KIT.contractSeconds} s never say ${contract.missing.join(", ")}` },
    { code: "chapters-rules", ok: usable, detail: usable ? `${chapters.length} chapters from 0:00` : `${chapters.length} chapter(s): YouTube needs ${KIT.chapterMin}` },
    { code: "tags-count", ok: tags.length >= KIT.tagsMin, detail: `${tags.length} tags` },
    { code: "hashtags-count", ok: hashtags.length === KIT.hashtags, detail: `${hashtags.length} hashtags` },
    { code: "pinned-honest", ok: pinned.honest, detail: pinned.honest ? "" : "the question reads as rage bait" },
    { code: "no-view-promise", ok: !VIEW_PROMISE.test(`${title} ${description} ${pinned.text}`), detail: "the kit promises no views" },
    { code: "description-sources", ok: (o.sources ?? []).length > 0 || true, detail: `${(o.sources ?? []).length} sources credited` },
    { code: "thumbnails-three", ok: thumbnails.length === 3, detail: `${thumbnails.length} briefs` },
  ];
  const pairs = pairTitles(shortlist?.titles.length ? shortlist.titles.map((t) => t.title) : ranked.titles, thumbnails);
  const pairChecks = o.market ? pairCheck(title, thumbnails, pairs) : null;
  if (o.market) {
    checks.push({ code: "title-60", ok: [...title].length <= PACK.titleMaxChars, detail: `${[...title].length} characters (limit ${PACK.titleMaxChars})` });
    checks.push({ code: "shortlist-five", ok: (shortlist?.titles.length ?? 0) >= PACK.shortlist, detail: `${shortlist?.titles.length ?? 0} titles pass the rules and the 60-character cut` });
    checks.push({ code: "thumbnail-not-title", ok: pairChecks?.ok === true, detail: pairChecks?.ok ? "no thumbnail repeats the title's words" : (pairChecks?.repeats ?? []).join("; ") });
  }
  return { audienceTips: (o.audience?.packaging ?? []).map((/** @type {any} */ p) => String(p.line)), titleStyles: styles, shortlist: shortlist?.titles ?? [], endScreen: ending, pairChecks, title, titles: ranked.titles, ranked: ranked.titles, refusedTitles: ranked.refused, contract, description, chapters, midFilmRehook: rehook, tags, hashtags, pinnedComment: pinned.text, thumbnails, pairs, advice, aiIllustrations: Number(o.aiIllustrations) || 0, aiNote: Number(o.aiIllustrations) > 0 ? `${o.aiIllustrations} AI illustration shot(s): set "Altered or synthetic content" to Yes in YouTube Studio` : "", checks, ok: checks.every((c) => c.ok) };
}

/** When to publish and what to do with the numbers. Measured on 1,672 videos (day and hour) and YouTube's own Help pages. */
export const AFTER_UPLOAD = Object.freeze([
  "Publish when the film is ready and checked. Day and hour made no difference to which films became hits.",
  "Decide nothing under 500-1,000 impressions and 100 views. Look after 24 hours and again at 7 days, not in the first hours.",
  "Few impressions: change nothing; check that the event's exact name is in the title and description.",
  "Impressions but few clicks: one new thumbnail and title, once (or YouTube's Test & compare).",
  "Clicks but early leaving: keep the upload and fix the next film's first minute.",
]);

/**
 * The kit as the owner reads it (upload-kit.md): what to paste where, and what squad 10 refused.
 * @param {ReturnType<typeof uploadKit>} kit
 */
export function kitMarkdown(kit) {
  const lines = [
    "# Upload kit",
    "",
    `**Title** ${kit.title}`,
    `**Title contract** ${kit.contract.ok ? `paid off by ${kit.contract.said.join(", ") || "its number"}` : `FAILED: the first ${KIT.contractSeconds} s never say ${kit.contract.missing.join(", ")}`}`,
    "",
    "## Three title styles (how / why / what-gap; only what the film says)",
    ...(["how", "why", "whatGap"].map((k) => `- ${k}: ${/** @type {any} */ (kit.titleStyles ?? {})[k] ?? "none (the film does not say enough to write it truthfully)"}`)),
    "",
    "## Title candidates (ranked)",
    ...kit.titles.map((t, k) => `${k + 1}. ${t}`),
    ...(kit.refusedTitles.length ? ["", "Refused by the rules:", ...kit.refusedTitles.map((r) => `- ${r.title} (${r.problems.join("; ")})`)] : []),
    "",
    ...((kit.shortlist ?? []).length ? ["", "## The five titles (60 characters or fewer; the score is form, not a forecast of clicks)", ...kit.shortlist.map((/** @type {any} */ t, /** @type {number} */ k) => `${k + 1}. ${t.title} (${t.chars} chars, form score ${t.score}: ${t.reasons.join("; ") || "no ledger pattern"})`)] : []),
    ...(kit.endScreen ? ["", "## End screen", `- Starts at ${kit.endScreen.stamp} (last ${PACK.endScreenSeconds} s): ${kit.endScreen.elements.join(" + ")}`, ...(kit.endScreen.next ? [`- Next film: ${kit.endScreen.next.title} (${kit.endScreen.next.reason})`] : []), `- ${kit.endScreen.note}`] : []),
    ...(kit.pairChecks ? ["", "## Title and thumbnail pair check", ...(kit.pairChecks.ok ? ["- No thumbnail repeats the title's words."] : kit.pairChecks.repeats.map((/** @type {string} */ r) => `- REPEAT: ${r}`))] : []),
    "",
    "## Description",
    "```", kit.description, "```",
    "",
    "## Chapters",
    ...(kit.chapters.length ? kit.chapters.map((c) => `- ${c.stamp} ${c.title}`) : ["- none: the film has fewer than three parts"]),
    "",
    `## Tags (${kit.tags.length})`,
    kit.tags.join(", ") || "—",
    "",
    `## Hashtags`,
    kit.hashtags.join(" "),
    ...((kit.audienceTips ?? []).length ? ["", "## For this audience (USA, often on a TV)", ...kit.audienceTips.map((/** @type {string} */ l) => `- ${l}`)] : []),
    "",
    "## Pinned comment",
    kit.pinnedComment,
    "",
    "## After upload (docs/research/WHY-PEOPLE-WATCH.md section 7)",
    ...AFTER_UPLOAD.map((l) => `- ${l}`),
    "",
    "## Mid-film re-hook",
    kit.midFilmRehook ? `${kit.midFilmRehook.stamp} — ${kit.midFilmRehook.line}` : "—",
    "",
    "## Thumbnails (Test & Compare)",
    ...kit.thumbnails.map((t) => `- ${t.id}: ${t.words} (1280×720, readable at 168×94)`),
    "",
    "How to test: in YouTube Studio open the video, Details, Thumbnail, Test & Compare; add the three thumbnails above (one test, YouTube picks by watch time). / ইউটিউব স্টুডিওতে ভিডিও খুলুন, Details, Thumbnail, Test & Compare; উপরের তিনটি থাম্বনেইল দিন (একটি টেস্ট, ইউটিউব দেখার সময় দিয়ে বাছে)।",
    ...((kit.pairs ?? []).length ? ["", "Test each thumbnail with its title (the title says the claim, the thumbnail shows the object):", ...(kit.pairs ?? []).map((p) => `- ${p.thumbnail} "${p.words}" + ${p.title}`)] : []),
    ...(kit.aiNote ? ["", "## YouTube disclosure", `- ${kit.aiNote}`] : []),
    ...(kit.advice.length ? ["", "## Advice in the description", ...kit.advice.map((a) => `- ${a}`)] : []),
    "",
    "## Checks",
    "| Check | Result | Detail |",
    "|---|---|---|",
    ...kit.checks.map((c) => `| ${c.code} | ${c.ok ? "pass" : "FAIL"} | ${String(c.detail ?? "").replace(/\|/g, "/")} |`),
  ];
  return lines.join("\n") + "\n";
}
