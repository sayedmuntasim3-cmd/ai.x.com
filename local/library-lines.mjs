/**
 * The owner's library for the lines no archive could show. Before 23 Dec 2026 such a shot became a word card, and the photo-poor step
 * then put the least used bank photo on it without reading the line (143 shots of Old River run 51360071052); the owner's 12,369
 * pictures were never reached. Here each empty shot's line searches the whole index (engine/src/owner-index.mjs), our own eyes check
 * the best few against the line, and what they accept goes to topic-bank-ai.json with the time it belongs to. photo-poor.mjs keeps its
 * own rules on top: at most 30 % of the film, the chip "Illustration", and never on a line that claims a person or a loss.
 */
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { searchIndex, thumbUrl, videoUrl } from "../engine/src/owner-index.mjs";
import { SEEN_QUESTION, THING_PROMPTS, filmThings, aboutTheReal, filmNames, isLossLine, modernInOldFilm, seenFits, settingQuestions, settingYear, ERA_MODERN, thingFits, thingOf } from "../engine/src/owner-choice.mjs";
import { OWNER_LICENCE } from "../engine/src/owner-library.mjs";
import { catalogById, rankScore, withCatalog } from "../engine/src/owner-catalog.mjs";
import { categoryBonus, categoryFits, lineCategory } from "../engine/src/owner-category.mjs";
import { STRATEGY_RULE, claimsFact } from "../engine/src/photo-poor.mjs";
import { matchQuestion } from "../render/asset-rank/own-eyes.mjs";
import { eyesPool } from "../render/eyes-pool.mjs";
import { loadOwnerIndex, refreshedRows } from "../scripts/owner-library-index.mjs";
import { smallPicture, yesShare } from "../render/asset-rank/own-eyes.mjs";

/**
 * How like its sentence a picture must be, once its subject is the line's subject (engine/src/owner-choice.mjs). Under it, on the
 * replay of Old River and Deepwater, pictures were of the right thing but said little about the line.
 */
export const LINE_FLOOR = 0.26;
/** A moving picture is what the films lack most: a clip goes before a still that is only this much nearer to the line. */
export const CLIP_BONUS = 0.02;
/** The share of the library, nearest to the film as a whole, that is searched. */
export const WORLD_SHARE = 0.4;
const LOOKS_A_LINE = 5;
/** A shot's record is one sentence: a long description (the bigger eyes write several) would share a word with any line. @param {string} [caption] */
export const shortTitle = (caption) => (String(caption ?? "").replace(/^The main structure is (?=\w)/, "").match(/^.*?[.!?](?=\s|$)/)?.[0] ?? String(caption ?? "")).slice(0, 200).trim().replace(/^[a-z]/, (c) => c.toUpperCase());

/** Bits that differ between two picture hashes (hex); near-identical takes of one prompt are one picture. @param {string} a @param {string} b */
function apart(a, b) {
  if (!a || a.length !== b.length) return 64;
  let n = 0;
  for (let i = 0; i < a.length; i += 1) for (let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); x; x &= x - 1) n += 1;
  return n;
}

/**
 * An AI-made newspaper, document or plaque is a false record, whatever its label: the replay put a made-up front page about the St. Francis
 * dam under a line on the 1927 flood. One nearer to these than to a plain scene is never offered.
 */
export const RECORD_LOOKS = ["an old newspaper front page with a headline", "a printed document or report page with text", "a memorial plaque with engraved words", "a photograph with a text caption printed on it"];
export const SCENE_LOOK = "a photograph of a place or of people at work";

const dot = (/** @type {ArrayLike<number>} */ a, /** @type {ArrayLike<number>} */ b) => { let n = 0; for (let k = 0; k < a.length; k += 1) n += a[k] * b[k]; return n; };

/** @param {any[]} rows @param {ArrayLike<number>[]} records @param {ArrayLike<number>} scene */
export const withoutRecords = (rows, records, scene) => rows.filter((r) => { const s = dot(r.vector, scene); return records.every((v) => dot(r.vector, v) < s); });

/** The files nearest to all of the film's lines together: a rocket or a filling station is no picture for a river film. @param {any[]} rows @param {ArrayLike<number>[]} vectors @param {number} [share] */
export function libraryNearFilm(rows, vectors, share = WORLD_SHARE) {
  if (!vectors.length) return rows;
  const mean = Array.from({ length: vectors[0].length }, (_, k) => vectors.reduce((n, v) => n + v[k], 0));
  return rows.map((row) => ({ row, near: dot(row.vector, mean) })).sort((a, b) => b.near - a.near).slice(0, Math.ceil(rows.length * share)).map((x) => x.row);
}

/**
 * A description that names a real place of another story (1 Jan 2027: the Golden Gate Bridge stood under "How does a bridge like this
 * stay up? It is a cantilever" in a Sunshine Skyway film, and again in a film of another bridge). 224 of the 17,866 descriptions name
 * one (Golden Gate, Tacoma Narrows, Lions Gate, Hoover Dam, Panama Canal...). Such a file goes only into a film whose words name it too.
 */
const PLACE_NOUN = "(?:Bridge|Dam|Towers?|Building|Hotel|Canal|Tunnel|Station|Plant|Reactor|Rig|Platform|Stadium|Cathedral|Palace|Harbou?r|Port|Skyway|Center|Centre|Mall|Arena|Plaza|Airport|Lighthouse|Spillway|Reservoir|Lake|River|Bay|City|Island|Canyon)";
const PLACE_RUN = new RegExp(`\\b((?:[A-Z][a-z]+|[A-Z]{2,})(?:[\\s-]+(?:of\\s+|the\\s+)?(?:[A-Z][a-z]+|[A-Z]{2,}))*\\s+${PLACE_NOUN})\\b`, "g");
const PLACE_PLAIN = new Set(["The", "A", "An", "Mega", "Giant", "Huge", "Central", "New", "Old", "Main", "Great", "Big", "Biggest", "Little", "Grand", "Upper", "Lower", "North", "South", "East", "West", "City", "Space", "Nuclear", "Power", "Generating", "Manufacturing", "Distribution", "Training", "Safety", "Rescue", "Memorial", "Rebuilt", "Resilient", "Modern", "Concrete", "Steel", "Suspension", "Bridge", "Dam", "River", "Station", "Center", "Centre", "Plant", "Tower", "Towers", "Building", "Harbor", "Harbour", "Canal", "Lake", "Bay", "Airport", "Stadium", "Hotel", "Canyon", "Island", "Reactor", "Major", "Railway", "Highway", "Mine", "Team", "Entering", "Tunnel", "Maritime", "Rocket", "World", "Trade"]);
const ALSO_NAMED = /\b(Eiffel|Statue of Liberty|Burj|Colosseum|Big Ben|Taj Mahal|Sydney Opera|Empire State|Titanic|Golden Gate)\b/g;
/** The real places a description names that the film's own words never name. @param {string} text @param {string} topic @param {string[]} [sentences] @returns {string[]} */
export function otherPlaces(text, topic, sentences = []) {
  const said = ` ${topic} ${sentences.join(" ")} `.toLowerCase();
  const runs = [...String(text ?? "").matchAll(PLACE_RUN)].map((m) => m[1]).concat([...String(text ?? "").matchAll(ALSO_NAMED)].map((m) => m[1]));
  return [...new Set(runs)].filter((r) => {
    const own = r.split(/[\s-]+/).filter((w) => /^[A-Z]/.test(w) && !PLACE_PLAIN.has(w));
    return own.length > 0 && !own.some((w) => said.includes(w.toLowerCase()));
  });
}

/**
 * A description whose subject is one part of a structure (a spillway, a weir, a gate) answers a line about that part only. Under
 * "a gravity dam works the same way" and "Push on it from the side ... tip it over" the library put "The concrete spillway ..." and
 * "The concrete stepped weir ...", and the picture judge passed both as "a dam" (blind judge, 1 Jan: both wrong).
 * @param {string} caption @param {string} line
 */
export function partNotSaid(caption, line) {
  const part = String(caption ?? "").match(/^(?:The main structure is\s+)?(?:an?|the)\s+(?:[\w-]+\s+){0,3}?(spillway|weir|chute|channel|sluice|floodgate|gate|outlet|intake|penstock|culvert|pipe|rebar|pillar|pier|cable|girder|beam|column)s?\s+(?:is|are|was|were|has|have|stands?|flows?|runs?|carr(?:y|ies)|releas\w*|spill\w*)\b/i);
  if (!part) return false;
  const l = String(line ?? "");
  // A line about letting water out speaks of the parts that do it, whatever it calls them.
  if (/^(spillway|weir|chute|channel|sluice|floodgate|gate|outlet)$/i.test(part[1]) && /\b(spill\w*|overflow\w*|let\s+(?:the\s+)?water\s+out|releas\w*\s+(?:the\s+)?water|water\s+out|outlets?|gates?|sluices?|chutes?|weirs?|spillways?)\b/i.test(l)) return false;
  return !new RegExp(`\\b${part[1]}`, "i").test(l);
}

/**
 * The strong look (1 Jan 2027). The 2B eyes' yes let a wrong picture through too often: 3 worse and 3 both bad of 17 held-out pairs
 * (31 Dec), 8 worse of 15 after the bigger eyes re-described the files films pick (#845). So a file the 2B eyes accept is shown to the
 * picture judge (Gemma 4 E4B, the last look's, scripts/own-models.sh "see") with two questions: does it show what the narrator says,
 * and does anything in it contradict the words. It goes on screen only when the judge is sure of the first and sure of no to the second.
 * Without the judge no library picture is offered: an illustration that may be wrong is worse than the word card it replaces.
 */
export const SHOWS_SURE = 0.8;
export const WRONG_UNDER = 0.2;
/** The kind of structure needs a surer yes: the judge calls almost any dam "a gravity dam" (a dam spilling water, 0.83, blind judge: wrong). */
export const KIND_SURE = 0.9;
const ONE_WORD = "\nAnswer with one word, Yes or No.";
/**
 * The kind of structure the words name ("a gravity dam", "a cantilever bridge"): the blind judge's two remaining wrong picks of 1 Jan
 * were a spillway channel and an earth bank under lines about a concrete gravity dam, which the judge had passed as "a dam".
 * @param {string} text
 */
export function namedKind(text) {
  const t = String(text ?? "");
  const dam = t.match(/\b(gravity|arch|earth(?:en)?|embankment|rock-?fill|buttress)\s+dams?\b/i), bridge = t.match(/\b(suspension|cable-?stayed|cantilever|truss|arch|draw|swing|lift)\s*bridges?\b/i);
  const k = dam ? `${dam[1].toLowerCase()} dam` : bridge ? `${bridge[1].toLowerCase()} bridge` : "";
  return k ? `${/^[aeiou]/.test(k) ? "an" : "a"} ${k}` : "";
}
/** @param {string} line @param {string} [about] @param {string} [before] the sentence just before, which often holds what "it" is */
export function verifyQuestions(line, about, before = "") {
  const q = (/** @type {string} */ t) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, 300).replace(/"/g, "'");
  const said = q(line), film = String(about ?? "").trim() || "an engineering disaster", prev = q(before);
  // The sentence before only tells the kind of structure meant ("a gravity dam ... Push on it from the side"): put inside the
  // questions themselves it made the judge say yes more easily, and the blind judge's wrong picks among those kept rose from 2 to 3.
  const lead = `The narrator of a documentary about ${film} says: "${said}"`;
  const kind = namedKind(`${line} ${prev}`);
  return {
    shows: `${lead}\nDoes this picture show the thing, place or action said?${ONE_WORD}`,
    wrong: `${lead}\nWould this picture mislead a viewer about these words: a different kind of structure or machine, a different time in history, calm where the words tell of damage or damage where they tell of calm, or a place that does not fit?${ONE_WORD}`,
    ...(kind ? { kind: `Does this picture clearly show ${kind}?${ONE_WORD}` } : {}),
  };
}
/**
 * @param {string} base the picture judge's address @param {string} line @param {string} url @param {string} [about]
 * @returns {Promise<{ ok: boolean, shows: number | null, wrong: number | null }>}
 */
export async function verifyPick(base, line, url, about, fetcher = fetch, before = "") {
  const picture = await smallPicture(url, { size: 512 });
  const ask = async (/** @type {string} */ q) => {
    const res = await fetcher(`${base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(180_000),
      body: JSON.stringify({ messages: [{ role: "user", content: [{ type: "image_url", image_url: { url: picture } }, { type: "text", text: q }] }], temperature: 0, cache_prompt: true, max_tokens: 1, logprobs: true, top_logprobs: 20, chat_template_kwargs: { enable_thinking: false } }) });
    return res.ok ? yesShare(await res.json()) : null;
  };
  const q = verifyQuestions(line, about, before), f = verifyFloor(), measure = f.shows === 0;
  const shows = await ask(q.shows).catch(() => null);
  // The later questions only matter for a picture the first one keeps; a calibration run (no floor) asks them all.
  const wrong = shows !== null && (shows >= f.shows || measure) ? await ask(q.wrong).catch(() => null) : null;
  const kind = q.kind && shows !== null && wrong !== null && ((shows >= f.shows && wrong <= f.wrong) || measure) ? await ask(q.kind).catch(() => null) : null;
  const ok = shows !== null && wrong !== null && shows >= f.shows && wrong <= f.wrong && (!q.kind || (kind !== null && kind >= f.kind));
  return { ok, shows, wrong, ...(q.kind ? { kind } : {}) };
}
/** The floors; ZUPONA_LIBRARY_VERIFY=measure keeps every pick and only records the shares (the proof's calibration). */
export const verifyFloor = () => (process.env.ZUPONA_LIBRARY_VERIFY === "measure" ? { shows: 0, wrong: 1, kind: 0 } : { shows: SHOWS_SURE, wrong: WRONG_UNDER, kind: KIND_SURE });

/**
 * One checked picture or clip for each line, no file twice. A file is offered only when the thing it shows is named by the line
 * (`thing`, from owner-choice.mjs), then the nearest to the sentence come before our eyes.
 * @param {{ id: string, start: number, end: number, line: string, vector: ArrayLike<number> | null }[]} lines @param {any[]} rows each with `thing`
 * @param {{ look: (question: string, url: string) => Promise<string>, verify?: (line: string, url: string, before?: string) => Promise<{ ok: boolean, shows: number | null, wrong: number | null, kind?: number | null }>, max: number, topic?: string, sentences?: string[], over?: () => boolean, people?: string[] }} o
 */
export async function pickForLines(lines, rows, o) {
  /** @type {any[]} */
  const out = [], used = [];
  /** @type {Set<string>} */
  const done = new Set();
  const sentences = o.sentences ?? lines.map((l) => l.line);
  const film = filmThings(String(o.topic ?? ""), sentences), names = filmNames(sentences), oldFilm = settingYear(String(o.topic ?? ""), sentences) < ERA_MODERN;
  const pool = process.env.ZUPONA_LIBRARY_POOL === "all";
  const stats = { lines: lines.length, looked: 0, refused: 0, none: 0, notReached: 0, clips: 0, loss: 0, noSubject: 0, judged: 0, judgeRefused: 0 };
  for (const l of lines) {
    // One picture a sentence: the second and third best of the replay were mostly wrong.
    if (!l.vector || done.has(l.line)) { stats.none += 1; continue; }
    if (isLossLine(l.line) || claimsFact(l.line, o.people ?? []) || aboutTheReal(l.line, names)) { stats.loss += 1; continue; }
    if (out.length >= o.max || o.over?.()) { stats.notReached += 1; continue; }
    // The line's category (engine/src/owner-category.mjs): a file that shows harm never goes under a calm line, a file of another
    // structure never under a line about this one; same thing and same happening go first.
    const want = lineCategory(l.line, o.topic);
    const fits = rows.filter((r) => film.has(r.thing) && thingFits(r.thing, l.line, o.topic) && (!r.domain || categoryFits(r, want, { oldFilm }))
      && !(r.caption && modernInOldFilm(r.caption, String(o.topic ?? ""), sentences)) && !(r.caption && otherPlaces(r.caption, String(o.topic ?? ""), sentences).length)
      && !(r.caption && partNotSaid(r.caption, l.line)));
    if (!fits.length) { stats.noSubject += 1; continue; }
    const score = (/** @type {any} */ h) => rankScore(h, CLIP_BONUS) + (h.row.domain ? categoryBonus(h.row, want) : 0);
    const hits = searchIndex(fits, l.vector, { floor: LINE_FLOOR, top: 60 })
      .filter((h) => !used.some((u) => u.id === h.id || apart(u.phash, h.row.phash) <= 6))
      .sort((a, b) => score(b) - score(a)).slice(0, LOOKS_A_LINE);
    /** @type {any} */
    let got = null;
    /** @type {any[]} */ const pooled = [];
    for (const h of hits) {
      stats.looked += 1;
      const said = await o.look(matchQuestion(l.line), thumbUrl(h.id)).catch(() => "");
      // A yes is not enough: what else is in the picture must belong under the line too.
      // The catalog's description was written by the same eyes to the same question, once for every file (scripts/library-catalog.mjs).
      const seen = /^\W*yes\b/i.test(said) ? (h.row.caption || await o.look(SEEN_QUESTION, thumbUrl(h.id)).catch(() => "")) : "";
      let ok = Boolean(seen) && seenFits(`${said} ${seen}`.replace(/^\W*yes\b/i, ""), l.line, o.topic) && !otherPlaces(said, String(o.topic ?? ""), sentences).length;
      for (const q of ok ? settingQuestions(String(o.topic ?? ""), sentences, h.row.thing, l.line) : []) {
        const a = await o.look(q.ask, thumbUrl(h.id)).catch(() => "");
        ok = q.pass === "yes" ? /^\W*yes\b/i.test(a) : /^\W*no\b/i.test(a);
        if (!ok) break;
      }
      /** @type {{ shows: number | null, wrong: number | null, kind?: number | null } | null} */
      let judged = null;
      if (ok && o.verify) {
        stats.judged += 1;
        const at = sentences.indexOf(l.line), before = at > 0 ? sentences[at - 1] : "";
        const v = await o.verify(l.line, thumbUrl(h.id), before).catch(() => ({ ok: false, shows: null, wrong: null }));
        judged = { shows: v.shows, wrong: v.wrong, ...("kind" in v ? { kind: v.kind } : {}) };
        if (!v.ok) { stats.judgeRefused += 1; ok = false; }
      }
      if (ok) { got = { h, sees: said.replace(/^\W*yes\W*/i, "").trim(), judged }; if (!pool) break; pooled.push(got); continue; }
      stats.refused += 1;
    }
    // The proof's pool (ZUPONA_LIBRARY_POOL=all): every file the eyes accept for the line is kept, so the judge can be measured on more.
    if (pool && pooled.length) {
      for (const g of pooled) out.push(libraryEntry(g, l));
      used.push(...pooled.map((g) => g.h.row));
      done.add(l.line);
      continue;
    }
    if (!got) { stats.none += 1; continue; }
    used.push(got.h.row);
    done.add(l.line);
    const clip = got.h.video;
    if (clip) stats.clips += 1;
    out.push(libraryEntry(got, l));
  }
  return { list: out, stats };
}

/** @param {any} got @param {{ id: string, start: number, end: number }} l */
function libraryEntry(got, l) {
  const clip = got.h.video;
  return { url: clip ? videoUrl(got.h.id) : thumbUrl(got.h.id, 1920), still: !clip, title: got.sees || shortTitle(got.h.row.caption) || "Illustration", source: "topic-bank", origin: "owner-library", sourcePageUrl: `https://drive.google.com/file/d/${got.h.id}/view`,
    licence: OWNER_LICENCE, kind: got.h.kind, aiGenerated: true, sim: Math.round(got.h.sim * 1000) / 1000, ...(got.judged ? { judged: got.judged } : {}), for: { id: l.id, start: l.start, end: l.end } };
}

/**
 * The owner's wish (25 Dec 2026): where the library shows the line's subject better than the outside picture the film chose (a dull
 * Wikimedia still of a launch, when ours is a sharp, vivid launch), ours goes on screen, labelled "Illustration". Only a still from
 * outside can be replaced (real moving footage is kept), never on a line about deaths, the injured or a named person, and only when our
 * eyes, shown both pictures side by side twice with the sides swapped, pick ours both times. Our candidate must show the line's own
 * subject (owner-choice thingFits), its catalog description must fit the line (seenFits), and its grade must be high.
 */
export const UPGRADE_GRADE = 7;
const NAMED_OFFICIAL = /\b(?:[Pp]resident|[Gg]overnor|[Ss]enator|[Ee]ngineer|[Ii]nspector|[Cc]aptain|[Mm]ayor|[Dd]irector|[Mm]anager|[Cc]ommissioner|[Ss]ecretary|[Cc]hief)\s+[A-Z][a-z]/;
const GENERIC_NAME = new Set(["The", "Dam", "Bridge", "Failure", "Collapse", "Disaster", "River", "Structure", "Control", "Flood", "Explosion", "Oil", "Rig", "And", "Of", "On", "In"]);
/** The proper names of the film's topic, as runs of capitalised words ("Teton Dam failure in Idaho" -> "Teton Dam", "Idaho"). @param {string} [topic] */
export const subjectNames = (topic) => [...new Set((String(topic ?? "").match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*/g) ?? [])
  .map((run) => run.split(/\s+/)).map((w) => (w.length >= 2 ? w.slice(0, 2).join("\\s+") : GENERIC_NAME.has(w[0]) || w[0].length < 3 ? "" : w[0])).filter(Boolean))];
/** Single words of the topic's names that are not generic ("Johnstown Flood South Fork Dam" -> Johnstown, South, Fork). @param {string} [topic] */
export const topicWords = (topic) => [...new Set((String(topic ?? "").match(/\b[A-Z][a-z]{3,}\b/g) ?? []).filter((w) => !GENERIC_NAME.has(w)))];
/** A real photo that dates itself or names the topic's place or people is the record: no illustration replaces it. @param {string} title @param {string} [topic] */
export const datedRecord = (title, topic) => /\b(1[7-9]\d\d|20[0-2]\d)s?\b/.test(title) || topicWords(topic).some((w) => new RegExp(`\\b${w}\\b`).test(title));
/**
 * Does a real picture's title name the film's own structure? Besides the topic's words: the last two words of its first name ("Francis
 * Scott Key Bridge" -> "Key Bridge") and the initials of the name's own words ("FSK"): Key Bridge held-out pairs, 31 Dec, where
 * "FSK-Collapse-102" and "Precision Cutting at the Key Bridge" were replaced by an illustration under lines about the bridge itself.
 * @param {string} title @param {string} [topic]
 */
export function titleNamesTopic(title, topic) {
  const run = (String(topic ?? "").match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+/) ?? [""])[0].split(/\s+/).filter(Boolean);
  const words = topicWords(topic).some((w) => new RegExp(`\\b${w}\\b`, "i").test(title));
  if (run.length < 2) return words;
  const tail = run.slice(-2).join("[\\s_-]+"), own = run.filter((w) => !GENERIC_NAME.has(w)), initials = own.length >= 2 ? own.map((w) => w[0]).join("") : "";
  return new RegExp(`\\b${tail}\\b`, "i").test(title) || (initials.length >= 2 && new RegExp(`\\b${initials}\\b`).test(title)) || words;
}
const STOCK_PICK = /pixabay|pexels/i;
const REAL_FIGURE = /\b(diagram|schematic|figure|fig\.|map|chart|report|drawing|cross[- ]section|timeline)\b/i;
export const UPGRADE_FLOOR = LINE_FLOOR + 0.02;
/** At most this share of the film's shots changes from an outside picture to ours. */
export const UPGRADE_SHARE = 0.2;
export const COMPARE_QUESTION = (/** @type {string} */ line) => `Two pictures for this line of a documentary film: "${String(line).slice(0, 220)}". Which picture shows what the line says more clearly and looks better on a big screen? Answer with one word: First or Second.`;

/**
 * Ask our own eyes which of two pictures is better for a line. @param {string} base the eyes' address @param {string} line @param {string} a @param {string} b
 * @returns {Promise<"first" | "second" | "">}
 */
/** How sure the judge must be of one side (its first word's probability between "First" and "Second"). */
export const COMPARE_SURE = 0.7;
/** The judge's first raw answers, for the log. */
export const lastAnswers = /** @type {string[]} */ ([]);
export async function compareTwo(base, line, a, b, fetcher = fetch) {
  const [ia, ib] = await Promise.all([smallPicture(a, { size: 448 }), smallPicture(b, { size: 448 })]);
  const res = await fetcher(`${base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(180_000),
    body: JSON.stringify({ messages: [{ role: "user", content: [{ type: "text", text: "First picture:" }, { type: "image_url", image_url: { url: ia } }, { type: "text", text: "Second picture:" }, { type: "image_url", image_url: { url: ib } }, { type: "text", text: COMPARE_QUESTION(line) }] }], temperature: 0, max_tokens: 1, logprobs: true, top_logprobs: 20, chat_template_kwargs: { enable_thinking: false } }) });
  if (!res.ok) { lastAnswers.push(`http ${res.status}`); return ""; }
  // The judge's first word, weighed: a side wins only with at least COMPARE_SURE of the two answers' probability.
  const j = await res.json(), top = j?.choices?.[0]?.logprobs?.content?.[0]?.top_logprobs ?? [];
  let pf = 0, ps = 0;
  for (const c of top) { const w = String(c.token ?? "").trim().toLowerCase(); if (/^first/.test(w)) pf += Math.exp(c.logprob); else if (/^second/.test(w)) ps += Math.exp(c.logprob); }
  if (!top.length) { const t = String(j?.choices?.[0]?.message?.content ?? "").trim().toLowerCase(); pf = /^first/.test(t) ? 1 : 0; ps = /^second/.test(t) ? 1 : 0; }
  const share = pf + ps ? pf / (pf + ps) : 0.5;
  if (lastAnswers.length < 6) lastAnswers.push(`${String(j?.choices?.[0]?.message?.content ?? "").trim().slice(0, 12)} ${share.toFixed(2)}`);
  return share >= COMPARE_SURE ? "first" : share <= 1 - COMPARE_SURE ? "second" : "";
}

/**
 * @param {{ id: string, start: number, end: number, line: string, vector: ArrayLike<number> | null, pick: any }[]} lines lines whose shot has an outside picture
 * @param {any[]} rows library rows with `thing`, `caption`, `grade` @param {{ compare: (line: string, ours: string, theirs: string) => Promise<"first" | "second" | "">, look?: (question: string, url: string) => Promise<string>, onWin?: (won: any[]) => Promise<void>, max: number, topic?: string, sentences?: string[], people?: string[], used?: Set<string>, over?: () => boolean }} o
 */
export async function upgradeLines(lines, rows, o) {
  /** @type {any[]} */ const out = [];
  const film = filmThings(String(o.topic ?? ""), o.sentences ?? lines.map((l) => l.line)), used = o.used ?? new Set();
  const oldFilm = settingYear(String(o.topic ?? ""), o.sentences ?? []) < ERA_MODERN;
  /** @type {Record<string, number>} */ const stats = { asked: 0, footage: 0, loss: 0, noMatch: 0, lost: 0, won: 0, unsure: 0 };
  for (const l of lines) {
    if (out.length >= o.max || o.over?.()) break;
    const theirs = String(l.pick?.mediaUrl ?? l.pick?.previewUrl ?? "");
    if (!l.vector || !theirs) continue;
    // Generic stock is no record of anything (1 Jan 2027: 40 of Surfside's 48 outside picks were Pixabay clips, a salt lake among
    // them, and "real footage is kept" kept them all). A stock clip gives way to a library clip; archive footage stays.
    const stock = STOCK_PICK.test(`${l.pick?.source ?? ""} ${theirs} ${l.pick?.sourcePageUrl ?? ""}`);
    const moving = /video|clip|footage/i.test(String(l.pick?.kind ?? "")) || Number(l.pick?.durationSeconds) > 0;
    // A clip is judged by its poster picture: the eyes read stills.
    const theirPicture = moving ? String(l.pick?.previewUrl ?? "") : theirs;
    if (moving && !(stock && /\.(jpe?g|png|webp)(\?|$)/i.test(theirPicture))) { stats.footage += 1; continue; }
    if (isLossLine(l.line) || claimsFact(l.line, o.people ?? [])) { stats.loss += 1; continue; }
    // A line that opens on "It" points at the film's main subject, and a line about a named official is about a real person: a real
    // picture serves both better (Old River and Teton blind pairs, 26 Dec).
    if (/^\W*(it|its|it's)\b/i.test(l.line) || NAMED_OFFICIAL.test(l.line)) { stats.subjectLine = (stats.subjectLine ?? 0) + 1; continue; }
    const want = lineCategory(l.line, o.topic);
    // A real photo whose title names the film's own subject, the topic's first name ("Teton Dam Embankment Leak"), is the record itself: it stays.
    if (!stock && subjectNames(o.topic).slice(0, 1).some((n) => new RegExp(`\\b${n}\\b`, "i").test(String(l.pick?.title ?? "")))) { stats.namedRecord = (stats.namedRecord ?? 0) + 1; continue; }
    // So is a dated photo, or one whose title names any place or name of the topic: both Johnstown pairs (27 Dec) took an AI train
    // over "The broken South Fork Dam ..., 1889" and "Bedford Street after the flood, Johnstown".
    if (!stock && datedRecord(String(l.pick?.title ?? ""), o.topic)) { stats.namedRecord = (stats.namedRecord ?? 0) + 1; continue; }
    // A line about the film's own structure ("the bridge's structural design ...") keeps a real picture titled with that structure.
    if (!stock && want.named && want.domain === lineCategory("", o.topic).domain && titleNamesTopic(String(l.pick?.title ?? ""), o.topic)) { stats.ownStructure = (stats.ownStructure ?? 0) + 1; continue; }
    // A real drawing, map or report figure of the event explains what no illustration can: it stays.
    if (!stock && REAL_FIGURE.test(`${l.pick?.title ?? ""} ${l.pick?.kind ?? ""}`)) { stats.figure = (stats.figure ?? 0) + 1; continue; }
    const fits = rows.filter((r) => !used.has(r.id) && (!moving || r.video) && (r.grade ?? 0) >= UPGRADE_GRADE && r.caption && film.has(r.thing) && thingFits(r.thing, l.line, o.topic) && seenFits(r.caption, l.line, o.topic)
      && (!r.domain || categoryFits(r, want, { oldFilm }))
      && !modernInOldFilm(r.caption, String(o.topic ?? ""), o.sentences ?? []) && !otherPlaces(r.caption, String(o.topic ?? ""), o.sentences ?? []).length);
    const h = searchIndex(fits, l.vector, { floor: UPGRADE_FLOOR, top: 1 })[0];
    if (!h) { stats.noMatch += 1; continue; }
    stats.asked += 1;
    const ours = thumbUrl(h.id, 1280);
    // The same checks a library picture passes on an empty line (pickForLines): our eyes say yes to the line, and the film's own
    // setting holds (no land site under a rig at sea, no destruction under a calm line).
    if (o.look) {
      let ok = /^\W*yes\b/i.test(await o.look(matchQuestion(l.line), thumbUrl(h.id)).catch(() => ""));
      for (const q of ok ? settingQuestions(String(o.topic ?? ""), o.sentences ?? [], h.row.thing, l.line) : []) {
        const a = await o.look(q.ask, thumbUrl(h.id)).catch(() => "");
        ok = q.pass === "yes" ? /^\W*yes\b/i.test(a) : /^\W*no\b/i.test(a);
        if (!ok) break;
      }
      if (!ok) { stats.refused = (stats.refused ?? 0) + 1; continue; }
    }
    const one = await o.compare(l.line, ours, theirPicture).catch(() => ""), two = one === "first" ? await o.compare(l.line, theirPicture, ours).catch(() => "") : "";
    if (one !== "first" || two !== "second") { if (one === "second") stats.lost += 1; else stats.unsure += 1; continue; }
    stats.won += 1;
    used.add(h.id);
    out.push({ url: h.video ? videoUrl(h.id) : thumbUrl(h.id, 1920), still: !h.video, title: shortTitle(h.row.caption) || "Illustration", source: "topic-bank", origin: "owner-library", sourcePageUrl: `https://drive.google.com/file/d/${h.id}/view`,
      licence: OWNER_LICENCE, kind: h.kind, aiGenerated: true, sim: Math.round(h.sim * 1000) / 1000, grade: h.row.grade, replaces: theirs, replacesPage: l.pick?.sourcePageUrl ?? null, replacesTitle: l.pick?.title ?? "", for: { id: l.id, start: l.start, end: l.end } });
    await o.onWin?.(out);
  }
  return { list: out, stats };
}

/**
 * The side-by-side judge. Our 2B eyes disagreed with a blind judge too often (26 Dec: 3 worse of 10), so the stronger picture judge the
 * last look uses (Gemma 4 E4B, scripts/own-models.sh "see", Apache-2.0, on this runner's CPU) is started for the comparison and stopped
 * after it, so later steps keep their memory. Without it the comparison is not made: no picture is replaced on the small eyes' word.
 * @param {(s: string) => void} log @returns {Promise<{ base: string, stop: () => Promise<void> } | null>}
 */
export async function startJudge(log) {
  if (process.env.ZUPONA_JUDGE_SEE_URL) return { base: process.env.ZUPONA_JUDGE_SEE_URL, stop: async () => {} };
  if (process.env.ZUPONA_LIBRARY_SEE === "off") return null;
  const env = { ...process.env, ZUPONA_OWN_SEE: "on" };
  delete env.GITHUB_ENV; // the judge is gone after this step; later steps must not be told it runs
  const t = Date.now();
  await promisify(execFile)("bash", [join("scripts", "own-models.sh"), "start", "see"], { env, timeout: 6 * 60_000, maxBuffer: 8e6 }).catch(() => null);
  const ok = await fetch("http://127.0.0.1:8095/health", { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
  if (!ok) { log("Owner library: the picture judge did not start, so no outside picture is replaced."); return null; }
  log(`Owner library: picture judge (Gemma 4 E4B) ready in ${Math.round((Date.now() - t) / 1000)} s.`);
  const pidFile = join(process.env.ZUPONA_OWN_MODELS ?? join(homedir(), ".cache", "zupona-own"), "see.pid");
  return { base: "http://127.0.0.1:8095/v1", stop: async () => { const pid = Number(await readFile(pidFile, "utf8").catch(() => "")); if (pid) try { process.kill(pid); } catch { /* gone */ } } };
}

/** The lines' vectors from the model the index was made with (rank.py). @param {string[]} texts @param {string} dir */
async function lineVectors(texts, dir) {
  await mkdir(dir, { recursive: true });
  const req = join(dir, "lines.json"), ans = join(dir, "lines.answer.json");
  await writeFile(req, JSON.stringify({ texts, images: [], cache: dir, vectors: true, budget_seconds: 240 }));
  await promisify(execFile)(process.env.ZUPONA_PYTHON ?? "python3", [join("render", "asset-rank", "rank.py"), "score", req, ans], { maxBuffer: 64e6, timeout: 400_000 });
  const a = JSON.parse(await readFile(ans, "utf8"));
  return { model: a.model, vectors: a.textVectors };
}

/** @param {{ run: string, look: ((question: string, url: string) => Promise<string>) | null, topic?: string, log?: (s: string) => void, minutes?: number, totalMinutes?: number, people?: string[], refresh?: boolean }} o */
export async function libraryForLines(o) {
  const log = o.log ?? (() => {}), started = Date.now();
  // Off until it wins its blind test on two topics (docs/missions/pictures10/d2.md): no pick, so neither film path shows one.
  if (process.env.ZUPONA_LIBRARY_PICTURES !== "on") { log("Owner library: switched off until it proves better than the film's own pictures (ZUPONA_LIBRARY_PICTURES=on turns it on)."); return null; }
  if (!o.look) { log("Owner library: no eyes in this job to check a picture against its line, so none is offered."); return null; }
  const media = JSON.parse(await readFile(join(o.run, "media-C1.json"), "utf8"));
  const shots = media.shots ?? [];
  // The empty shots' lines first; then every other line, for the third and later showings the plan will have (engine/src/owner-repeat.mjs).
  const asked = shots.filter((/** @type {any} */ s) => String(s.sentence || s.heard || "").trim()).sort((a, b) => Number(Boolean(a.pick)) - Number(Boolean(b.pick)))
    .map((/** @type {any} */ s) => ({ id: String(s.id), start: Number(s.start), end: Number(s.end), line: String(s.sentence || s.heard).trim() }));
  if (!asked.length) { log("Owner library: no line to ask."); return null; }
  const index = await loadOwnerIndex();
  // Reels and pictures the owner added since the index was built are embedded now, so a new topic needs nobody.
  const all = o.refresh === false ? index.rows : await refreshedRows(index, join(o.run, ".owner-index"), log).catch((e) => { log(`Owner library: new files could not be listed (${String(e?.message ?? e).slice(0, 120)}); the index as built is searched.`); return index.rows; });
  const whole = [...new Set(shots.map((/** @type {any} */ s) => String(s.sentence || s.heard || "").trim()).filter(Boolean))];
  const said = await lineVectors([...whole, ...THING_PROMPTS, ...RECORD_LOOKS, SCENE_LOOK], join(o.run, ".owner-index"));
  if (said.model !== index.model) throw new Error(`the index was made with ${index.model}, the lines with ${said.model}`);
  const extra = said.vectors.splice(whole.length), things = extra.slice(0, THING_PROMPTS.length);
  // The catalog drops blurry pictures, writing over a picture, copies and broken files, and gives each its description and grade.
  const catalog = await readFile(join("engine", "data", "owner-library-catalog.json"), "utf8").then(JSON.parse, () => null);
  const graded = catalog ? withCatalog(all, catalogById(catalog)) : { rows: all, refused: 0, known: 0 };
  if (catalog) log(`Owner library catalog: ${graded.known} of ${all.length} files described; ${graded.refused} refused (blurry, writing, copies, broken).`);
  const near = libraryNearFilm(graded.rows.filter((/** @type {any} */ r) => r.ai), said.vectors);
  const rows = withoutRecords(near, extra.slice(THING_PROMPTS.length, -1), extra[extra.length - 1]).map((/** @type {any} */ r) => ({ ...r, thing: thingOf(r.vector, things) }));
  const ends = Date.now() + (o.minutes ?? 8) * 60_000;
  // The film step has 15 minutes (voice-film.yml): the side-by-side looks end by 13.5 minutes after the start, so the picks are written.
  const until = started + (o.totalMinutes ?? 13.5) * 60_000;
  // The picture judge for every pick (verifyPick); without it no library picture is offered (ZUPONA_LIBRARY_VERIFY=off skips the judge).
  const strict = process.env.ZUPONA_LIBRARY_VERIFY !== "off";
  const seen = strict ? await startJudge(log) : null;
  if (strict && !seen) { log("Owner library: the picture judge could not start, so no library picture is offered (a wrong illustration is worse than a word card)."); return null; }
  const about = String(o.topic ?? "");
  const { list, stats } = /** @type {{ list: any[], stats: any }} */ (await pickForLines(asked.map((/** @type {any} */ l) => ({ ...l, vector: said.vectors[whole.indexOf(l.line)] ?? null })), rows,
    { look: o.look, ...(seen ? { verify: (/** @type {string} */ line, /** @type {string} */ url, /** @type {string} */ before) => verifyPick(seen.base, line, url, about, fetch, before) } : {}), topic: o.topic, sentences: whole, people: o.people, max: Math.floor(shots.length * STRATEGY_RULE.aiShareMax), over: () => Date.now() > ends }));
  const file = join(o.run, "topic-bank-ai.json");
  const old = await readFile(file, "utf8").then(JSON.parse, () => []);
  const save = async (/** @type {any[]} */ l) => writeFile(file, JSON.stringify([...l, ...old.filter((/** @type {any} */ e) => !e.for)], null, 1));
  // Written now, so a step stopped during the side-by-side looks below keeps the picks made so far.
  await save(list);
  // Lines that have an outside still: ours replaces it only where it wins side by side (upgradeLines). Needs our own eyes' address.
  let up = { list: /** @type {any[]} */ ([]), stats: /** @type {any} */ ({}) };
  // Off unless asked (1 Jan 2027): in the blind proof over six films ours lost to the film's own picture 8 to 2, 5 both bad; an invented
  // explosion stood where a true photograph of the event was. ZUPONA_LIBRARY_UPGRADE=on brings it back.
  const judge = process.env.ZUPONA_LIBRARY_UPGRADE === "on" && catalog ? (seen ?? await startJudge(log)) : null;
  if (judge) {
    const eyesBase = judge.base;
    const withPick = shots.filter((/** @type {any} */ s) => s.pick && String(s.sentence || s.heard || "").trim()).map((/** @type {any} */ s) => {
      const line = String(s.sentence || s.heard).trim();
      return { id: String(s.id), start: Number(s.start), end: Number(s.end), line, pick: s.pick, vector: said.vectors[whole.indexOf(line)] ?? null };
    }).filter((/** @type {any} */ l) => !list.some((x) => x.for.id === l.id));
    up = await upgradeLines(withPick, rows, { compare: (line, a, b) => compareTwo(eyesBase, line, a, b), look: o.look, topic: o.topic, sentences: whole, people: o.people,
      used: new Set(list.map((x) => String(x.sourcePageUrl).split("/d/")[1]?.split("/")[0] ?? "")), max: Math.max(0, Math.min(Math.floor(shots.length * UPGRADE_SHARE), Math.floor(shots.length * STRATEGY_RULE.aiShareMax) - list.length)),
      over: () => Date.now() > until, onWin: (/** @type {any[]} */ won) => save([...list, ...won]) });
    log(`Owner library, ours over a weaker outside still: ${up.list.length} won side by side twice (${JSON.stringify(up.stats)}); judge said ${JSON.stringify(lastAnswers)}.`);
  }
  await (judge ?? seen)?.stop();
  list.push(...up.list);
  await save(list);
  log(`Owner library: ${all.length} files searched for ${stats.lines} shot(s), the empty ones first; ${list.length} line(s) got one (${stats.clips} moving), ${stats.noSubject} name nothing the library shows, ${stats.loss} speak of the real event, its people or places, ${stats.none} none, ${stats.notReached} not reached (${stats.looked} looks, ${stats.refused} refused; the picture judge saw ${stats.judged}, refused ${stats.judgeRefused}).`);
  return { list, stats: { ...stats, upgrades: up.list.length, upgrade: up.stats } };
}

/** The GitHub films' pictures step runs rerank.mjs, not local/voice-film.mjs: it calls this after it. Never stops the film. */
async function main() {
  const { values: a } = parseArgs({ options: { run: { type: "string", default: "run" }, topic: { type: "string" }, minutes: { type: "string" } } });
  const eyes = eyesPool(process.env, { log: (/** @type {string} */ s) => console.log("- " + s) });
  await libraryForLines({ run: /** @type {string} */ (a.run), topic: a.topic, look: eyes.look, ...(a.minutes ? { minutes: Number(a.minutes) } : {}), log: (s) => console.log("- " + s) });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main().catch((e) => console.log(`! The owner's library could not be searched (${String(e?.message ?? e).slice(0, 200)}).`));
