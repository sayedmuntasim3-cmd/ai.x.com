#!/usr/bin/env node
/**
 * Thumbnails for every voiceover film.
 *
 * A voiceover film has no S7 publishing pack, so render-film.mjs never drew its thumbnails: the owner's
 * films (4 Dec 2026) had none. This pass draws the 3 A/B thumbnails (1280x720) from the film's own strongest
 * frames, with 2-4 big words, through render/thumbnails.mjs renderThumbnails, so the channel's style gate
 * (engine/data/thumbnail-style.json) still decides every one of them.
 *
 *   node render/voice-thumbnails.mjs --film out/film.mp4 --timeline out/film.timeline.json --run run --out out
 *
 * First choice (4 Dec 2026): the TRUE pictures of the subject (render/thumb-pictures.mjs: Commons by the topic's
 * name and category, free licences only, the picture's own words must name the subject), drawn as three
 * different concepts (engine/src/thumb-variants.mjs `thumbConcepts`: the stake with a ring, the failed part at the
 * seam, before | after) by render/thumb-compose.mjs, every one measured for contrast and phone size. Only when
 * no true picture is found does it fall back to the film's own frames, below.
 *
 * The frames come out of the rendered film at the middle of the shots that are most on-topic (the picture
 * pass's own relevance), sharp, not dark, not a text card, not a graphic, never two from the same scene.
 * The words come from the upload kit's titles (run/upload-kit.json), or from the film's topic when there is
 * no kit. Writes out/thumbnails.json (what was made, and why any was not), out/film.TH-A.jpg ... TH-C.jpg
 * and out/thumb-A.jpg ... thumb-C.jpg (the names the studio serves).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { filmThumbWords, thumbnailStyleCheck } from "../engine/src/packaging.mjs";
import { alsoNames, eventYear, rankThumbPictures, seamReadout, thumbConcepts } from "../engine/src/thumb-variants.mjs";
import { run } from "./render-film.mjs";
import { findFont } from "./shorts.mjs";
import { checkThumbnailSet } from "../engine/src/thumbnail-style.mjs";
import { cleanTopic } from "../engine/src/topic-name.mjs";
import { onRecord } from "../engine/src/moments.mjs";
import { heroesFor } from "../engine/src/thumb-hero.mjs";
import { subjectFromTranscript } from "../engine/src/picture-ladder.mjs";
import { assetOnTopic, BANK_TOPICS } from "../engine/src/topic-banks.mjs";
import { composeHero, composeThumbnail } from "./thumb-compose.mjs";
import { namesake, popThumbnails } from "./thumb-pop.mjs";
import { fetchHeroPictures, findThumbPictures } from "./thumb-pictures.mjs";
import { fitWords, renderThumbnails, THUMBNAIL_STYLE } from "./thumbnails.mjs";

/** The brief words every kit carried when it had none of its own (packaging.mjs `fallback`): never on a film they do not fit. */
/** The file a hero thumbnail of this id is drawn to. @param {string} out @param {string} id */
const file0 = (out, id) => join(out, `film.${id}.jpg`);
const GENERIC = new Set(["THE TEST LIED", "IT PASSED", "10 HOURS LATER"]);
const FILLER = /^(THE|A|AN|OF|IN|TO|FOR|AND|OR|BUT|AT|ON|WAS|WERE|IS|IT|THAT|THIS|HOW|WHY|WHAT|WHEN|WITH|FROM|BY|AS|HAS|HAD|NEVER|CAME|HOME)$/;
/** Honest two-word hooks: they claim nothing about the film beyond "this is the story of what happened". */
const HOOKS = Object.freeze(["WHAT HAPPENED", "THE CAUSE", "FINAL HOURS", "THE WARNING", "THE REAL STORY"]);
/** The last-resort words of a hero thumbnail: questions, the niche's own device ("WILL THE LINE FAIL?", "...IS THIS IT?"). */
const SHORT_HOOKS = Object.freeze((THUMBNAIL_STYLE.hero?.lastResortWords ?? ["WHY?", "HOW?", "THE CAUSE"]).map(String));
/** A frame is never a TV logo or a text card: the shot's own source line or chip names it. */
const LOGO_OR_CARD = /\b(logo|watermark|screenshot|news ?room|broadcast|tv ?news|chyron|banner|card)\b/i;

/** @param {string} s */
const words = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);

/**
 * The shots a thumbnail may be drawn from, strongest first. Pure.
 * @param {any[]} video the timeline's shots
 * @param {{ crewScenes?: Set<string>, total?: number }} [o]
 * @returns {{ shot: any, score: number }[]}
 */
export function rankShots(video, o = {}) {
  const total = o.total || Math.max(0, ...(video ?? []).map((v) => Number(v.end) || 0));
  /** @type {{ shot: any, score: number }[]} */
  const out = [];
  for (const v of video ?? []) {
    if (v.type !== "clip" || !v.url) continue;
    // Not a drawn graphic, a chart, a map, a kit card, a held frame, an AI illustration or a shot wearing a lower-third title.
    if (v.kit || v.graphic || v.chart || v.map || v.illustration || v.held || v.title || v.counter || v.split) continue;
    // Never an AI scene (photo-poor's `ai`/`aiGenerated`, applyAiScenes' "AI-generated" licence): a thumbnail shows the
    // real event (15 Dec 2026, thumbnail-style.json `ai-or-render-picture`).
    if (v.ai || v.aiGenerated || /\bAI[- ]generated\b/i.test(String(v.licence ?? v.license ?? ""))) continue;
    if (LOGO_OR_CARD.test(`${v.chip ?? ""} ${v.sourcePageUrl ?? ""} ${v.brief ?? ""}`)) continue;
    const seconds = Number(v.end) - Number(v.start);
    if (!(seconds >= 1.2)) continue;
    // The first and last 4 % of a film are titles and credits.
    if (total && (v.start < total * 0.04 || v.end > total * 0.97)) continue;
    const relevance = Number.isFinite(v.relevance) ? Number(v.relevance) : 0.3;
    const crew = o.crewScenes?.has(String(v.scene)) ? 0.15 : 0;
    out.push({ shot: v, score: relevance + crew + Math.min(seconds, 6) / 60 });
  }
  return out.sort((a, b) => b.score - a.score);
}

/**
 * Edge density and brightness of one frame (0-255 scale): the free sharpness measure. Text cards and logos
 * read very high, blur and black very low.
 * @param {string} file @param {string} [ffmpeg]
 * @returns {Promise<{ edges: number, luma: number }>}
 */
export async function frameStats(file, ffmpeg = "ffmpeg") {
  const read = async (/** @type {string} */ vf) => {
    const out = await run(ffmpeg, ["-v", "error", "-i", file, "-vf", `${vf},signalstats,metadata=print:file=-`, "-f", "null", "-"]);
    return Number(/lavfi\.signalstats\.YAVG=([\d.]+)/.exec(out)?.[1] ?? NaN);
  };
  const edges = await read("scale=640:360,format=gray,edgedetect=low=0.08:high=0.2");
  const luma = await read("scale=320:180,format=gray");
  return { edges, luma };
}

/** Frames this dull, this dark or this busy are never a thumbnail. */
export const FRAME_LIMITS = Object.freeze({ edgesMin: 1.5, edgesMax: 25, lumaMin: 28, lumaMax: 225 });

/** @param {{ edges: number, luma: number }} s */
export const frameUsable = (s) => Number.isFinite(s.edges) && Number.isFinite(s.luma) && s.edges >= FRAME_LIMITS.edgesMin && s.edges <= FRAME_LIMITS.edgesMax && s.luma >= FRAME_LIMITS.lumaMin && s.luma <= FRAME_LIMITS.lumaMax;

/**
 * The words for the three thumbnails. The kit's own words are used when they are real (not the generic
 * placeholders); otherwise they come from the ranked titles and the topic, each one checked against the
 * channel style (at most 4 words, the title never repeated whole). Pure.
 * @param {{ titles?: string[], title?: string, topic?: string, thumbnails?: { words?: string }[] }} o
 * @returns {{ id: string, words: string }[]}
 */
export function thumbnailWordsFor(o) {
  const titles = (o.titles?.length ? o.titles : [o.title ?? o.topic ?? ""]).filter(Boolean);
  const title = String(titles[0] ?? o.topic ?? "");
  const style = THUMBNAIL_STYLE;
  const ok = (/** @type {string} */ w) => {
    const list = words(w);
    if (list.length < 2 || list.length > 4) return false;
    return thumbnailStyleCheck({ words: list.join(" ") }, { style, title, wordHeightPct: 15.5 }).ok;
  };
  const subject = (/** @type {string} */ t, /** @type {number} */ n) => words(String(t).split(/[:|—–-]/)[0]).filter((w) => !FILLER.test(w)).slice(0, n);
  /** @type {string[][]} */
  const pool = [[], [], []];
  const given = (o.thumbnails ?? []).map((t) => String(t.words ?? "").toUpperCase().trim());
  for (let k = 0; k < 3; k += 1) {
    if (given[k] && !GENERIC.has(given[k])) pool[k].push(given[k]);
  }
  // A: the subject and the question; B: the subject and the cause; C: the second ranked title's tail, then the final hours.
  const s2 = subject(title, 2).join(" ");
  const s1 = subject(title, 1).join(" ");
  pool[0].push(`${s2} ${HOOKS[0]}`, `${s1} ${HOOKS[0]}`);
  pool[1].push(`${s1} ${HOOKS[1]}`, `${s2} ${HOOKS[1]}`);
  for (const t of titles.slice(1, 4)) pool[2].push(fitWords(String(t).split(/[:|—–]/).pop() ?? ""));
  pool[2].push(`${s1} ${HOOKS[2]}`, `${s2} ${HOOKS[2]}`, `${s1} ${HOOKS[4]}`);
  const taken = new Set();
  return pool.map((candidates, k) => {
    const pick = candidates.map((c) => words(c).slice(0, 4).join(" ")).find((c) => c && !taken.has(c) && ok(c));
    const chosen = pick ?? words(`${s1 || "THIS"} ${HOOKS[k + 3] ?? HOOKS[4]}`).slice(0, 4).join(" ");
    taken.add(chosen);
    return { id: `TH-${String.fromCharCode(65 + k)}`, words: chosen };
  });
}

/** @param {string} file */
const readJson = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };

/**
 * A film with no topic typed (the studio's usual case since #469): the subject the planner found in the words
 * (run/subject.json, local/voice-film.mjs), else the names the words say most (no model). Without it the hero search had
 * nothing to look for: the owner's films of 18 Dec got "hero pool: 0 archive" and plain frames. @param {string | undefined} run
 * @returns {string[]}
 */
export function wordsSubject(run) {
  if (!run) return [];
  const found = readJson(join(run, "subject.json"));
  const w = readJson(join(run, "words.json"));
  const list = Array.isArray(w) ? w : Array.isArray(w?.words) ? w.words : [];
  const said = subjectFromTranscript(list.map((/** @type {any} */ x) => x?.text ?? x?.word ?? "").join(" "));
  return [String(found?.subject ?? ""), said].filter(Boolean);
}

/**
 * Draw the film's three thumbnails. Never throws for a missing kit or a frame that cannot be read: what could
 * not be made is said in the result.
 * @param {{ film: string, timeline: string | any, run?: string, out: string, ffmpeg?: string, font?: string, log?: (l: string) => void, stats?: typeof frameStats }} o
 * @returns {Promise<{ thumbnails: { id: string, file: string, words: string, frameFrom: string, bytes: number }[], refused: any[], note: string }>}
 */
export async function voiceThumbnails(o) {
  // Since 5 Dec 2026 (BIG-7 PART 2) every voice film's thumbnails are hero thumbnails, measured against every rule;
  // the Seam (trueThumbnails) and the old frame cards (frameThumbnails) are kept, not called.
  return heroThumbnails(o);
}

/**
 * A topic given as a bank slug or a file name ("07-champlain-towers-surfside", "zupona-f1-st-francis-dam-1928-full (2)") is searched and
 * worded as plain words, by the one shared helper (engine/src/topic-name.mjs). @param {string} x
 */
export const plainTopic = (x) => cleanTopic(x);
/** The bank topic a name belongs to (its must-say list says what is on topic), or undefined. @param {string} topic */
export const topicSeed = (topic) => BANK_TOPICS.find((t) => [t.id.replace(/-/g, " "), t.title, ...(t.aliases ?? [])].some((a) => String(topic).toLowerCase().includes(String(a).toLowerCase())));
/** Is this shot of the topic's own world (its source page or chip names it)? Without a bank topic every shot passes. @param {any} seed */
export const shotOnTopic = (seed, topic = "") => (/** @type {any} */ shot) => {
  // Another place with the same words is never this event (a Wyoming bridge stood for the Buffalo Creek flood, 1 Jan 2027).
  if (notNamesake(shot, seed?.title ?? topic) === false) return false;
  // A topic nobody banked is held to the same rule by its own name: unchecked, any picture passed (a rocket on a dam film).
  if (!seed && !topic) return true;
  // 22 Dec 2026: `brief` is OUR words (the narration, the search text). While it counted, a Hoover Dam photograph passed as
  // the Teton Dam (its brief said Teton) and became the film's chosen thumbnail. Only the picture's own record counts.
  return onRecord({ title: shot.chip ?? shot.title, sourceTitle: shot.sourceTitle, description: shot.description, sourcePageUrl: shot.sourcePageUrl, tags: shot.tags }, seed?.title ?? topic, seed);
};

/** False where a shot's own record is a namesake of the event, not the event. @param {any} shot @param {string} topic */
export function notNamesake(shot, topic) {
  return !topic || ![shot.chip ?? shot.title, shot.sourceTitle].some((title) => title && namesake({ title, description: shot.description }, topic));
}

/** The hero pictures of every bank topic, marked by a person (engine/data/thumb-heroes.json). */
export const THUMB_HEROES = JSON.parse(readFileSync(new URL("../engine/data/thumb-heroes.json", import.meta.url), "utf8"));

/**
 * A tiny grey signature of a picture (8x8 means): two files of one photograph (Commons keeps copies under several
 * names) are one picture, never two variants. @param {string} file @param {string} ffmpeg
 */
async function signature(file, ffmpeg) {
  const out = await new Promise((res) => {
    import("node:child_process").then(({ execFile }) => execFile(ffmpeg, ["-v", "error", "-i", file, "-vf", "scale=8:8:flags=area,format=gray", "-frames:v", "1", "-f", "rawvideo", "-"], { encoding: "buffer" }, (err, stdout) => res(err ? null : stdout)));
  });
  return /** @type {Buffer | null} */ (out);
}
/** @param {Buffer | null} a @param {Buffer | null} b */
const samePicture = (a, b) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i += 1) d += Math.abs(a[i] - b[i]); return d / a.length < 9; };

/**
 * The film's own strongest frames as pictures (full size), for when the topic has too few true pictures.
 * @param {{ film: string, timeline: string | any, out: string, ffmpeg?: string, stats?: typeof frameStats, onTopic?: (shot: any) => boolean }} o
 */
async function filmFramePictures(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const timeline = typeof o.timeline === "string" ? readJson(o.timeline) : o.timeline;
  if (!timeline?.video?.length || !o.film) return [];
  const stats = o.stats ?? ((/** @type {string} */ f) => frameStats(f, ffmpeg));
  const work = join(o.out, ".thumbs");
  mkdirSync(work, { recursive: true });
  /** @type {any[]} */
  const frames = [];
  const seen = new Set();
  for (const [i, { shot }] of rankShots(timeline.video, { total: Number(timeline.durationSeconds) || undefined }).slice(0, 24).entries()) {
    if (frames.length >= 6) break;
    if (seen.has(shot.scene)) continue;
    if (o.onTopic && !o.onTopic(shot)) continue; // 13 Dec: a Helsinki skyscraper frame was a Surfside thumbnail
    const at = (Number(shot.start) + Number(shot.end)) / 2;
    const file = join(work, `hero-frame${i}.jpg`);
    try {
      await run(ffmpeg, ["-v", "error", "-y", "-ss", at.toFixed(2), "-i", o.film, "-frames:v", "1", "-q:v", "2", file]);
      if (!frameUsable(await stats(file))) continue;
    } catch { continue; }
    seen.add(shot.scene);
    frames.push({ id: `frame:${shot.scene}`, source: "film", title: `the film's own frame, scene ${shot.scene} (${shot.chip ?? shot.sourcePageUrl ?? "film"})`, file, page: shot.sourcePageUrl ?? "", license: shot.license ?? "", creator: "", hero: null, role: "event", scene: String(shot.scene) });
  }
  return frames;
}

/**
 * The three hero thumbnails (BIG-7 PART 2): the topic's marked hero pictures first, then the true pictures the
 * archives give (measured), then the film's own frames (measured). Each concept takes the first picture that
 * passes EVERY rule (subject box >= 40 %, words off the subject, cap height >= 15 %, ring on the visible failure,
 * >= 1280 source px, contrast, phone size); the set needs 3 different pictures. What could not be made is said,
 * never shipped weak.
 * @param {{ film: string, timeline: string | any, run?: string, out: string, ffmpeg?: string, font?: string, log?: (l: string) => void, fetch?: typeof fetch, pictures?: any[], heroPictures?: any[], topic?: string, stats?: typeof frameStats, pop?: boolean, python?: string }} o
 */
export async function heroThumbnails(o) {
  const log = o.log ?? (() => {});
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const kit = o.run ? readJson(join(o.run, "upload-kit.json")) : null;
  const understanding = o.run ? readJson(join(o.run, "understanding.json")) : null;
  // The film's topic can be named by the creator ("Hyatt Regency walkway collapse"), by the bank D1 refreshed for it, or only by the
  // kit's headline ("How A Small Change Killed 114 People", run 47777311874: no hero matched, 0 of 3 thumbnails). The first
  // name that matches a marked hero topic wins; otherwise the first name there is.
  const gate = o.run ? readJson(join(o.run, "bank-gate.json")) : null;
  const names = [plainTopic(o.topic ?? ""), understanding?.topic, gate?.id ? String(gate.id).replace(/^\d+-/, "").replace(/-/g, " ") : "", gate?.id ? String(gate.id).replace(/-/g, " ") : "", kit?.title, understanding?.title, ...wordsSubject(o.run)].map((x) => String(x ?? "").trim()).filter(Boolean);
  const topic = names.find((n) => heroesFor(THUMB_HEROES, n)) ?? names[0] ?? "";
  const timeline = typeof o.timeline === "string" ? readJson(o.timeline) : o.timeline;
  if (!topic && !timeline?.video?.length) return { thumbnails: [], refused: [], note: "the film's timeline could not be read and it names no topic, so no picture could be chosen" };
  const work = join(o.out, ".thumbs");
  mkdirSync(work, { recursive: true });
  const narration = (understanding?.scenes ?? []).map((/** @type {any} */ s) => s.narration ?? "").join(" ");
  const title = String(kit?.title ?? topic);
  // 22 Dec 2026: the event's own moments first (render/thumb-pop.mjs); the older hero path fills only what they cannot.
  const pop = o.pop === false || !o.run ? [] : await popThumbnails({ run: o.run, out: o.out, topic, aliases: ((s) => (s ? [s.title, ...(s.aliases ?? [])].map(String) : []))(topicSeed(topic)), narration, title, python: o.python, log }).catch((/** @type {any} */ e) => { log(`pop thumbnails skipped: ${String(e?.message ?? e).split("\n")[0]}`); return []; });
  if (pop.length === 3) return finishHero({ out: o.out, topic, thumbnails: pop, refused: [], pictures: pop.map((t) => ({ file: t.path, title: t.credit.title, page: t.credit.page, license: t.credit.license, creator: t.credit.creator })) });
  const marked = heroesFor(THUMB_HEROES, topic);
  const heroPics = o.heroPictures ?? (marked ? await fetchHeroPictures({ heroes: marked.heroes.map((h) => ({ ...h })), out: join(work, "heroes"), fetch: o.fetch, log }).catch(() => []) : []);
  const about = { year: eventYear(topic, narration), also: alsoNames(topic, narration) };
  const found = o.pictures ? { pictures: o.pictures } : topic ? await findThumbPictures({ topic, out: join(work, "pictures"), fetch: o.fetch, log, ...about }).catch(() => ({ pictures: [] })) : { pictures: [] };
  const ranked = rankThumbPictures(found.pictures.filter((/** @type {any} */ p) => p.file), topic, about);
  // A bank topic with a must-say list ("Hyatt Regency" names 200 hotels) keeps only archive pictures whose own record
  // names the event: the 5 Dec run nearly drew a Chicago Hyatt.
  const seed = topicSeed(topic);
  const another = (/** @type {any} */ p) => about.also.some((name) => `${p.title} ${p.description}`.toLowerCase().includes(name.toLowerCase()));
  const named = [...ranked.event, ...ranked.detail, ...ranked.place]
    .sort((a, b) => Number(b.fit.worth) - Number(a.fit.worth))
    .filter((p) => !seed || another(p) || assetOnTopic({ title: p.title, caption: p.description, sourceUrl: p.page, categories: p.tags }, seed))
    // No person marked heroes for this topic (Champlain, 13 Dec): the archive's top pictures stand in, but only those whose OWN record
    // names the event; a Helsinki skyscraper is never a Surfside hero.
    .map((p) => ({ ...p, hero: null }));
  // Pictures whose own record names the event shut out the rest (a rocket on a dam film). A topic nobody banked whose
  // name no record carries (a headline for a topic) keeps what it found, or it would ship no thumbnail at all.
  const onName = (/** @type {any} */ p) => another(p) || shotOnTopic(seed, topic)({ chip: p.title, description: p.description, sourcePageUrl: p.page, tags: p.tags });
  const strictArchive = named.filter(onName);
  const archive = strictArchive.length || seed ? strictArchive : named;
  let frames = await filmFramePictures({ ...o, timeline, onTopic: shotOnTopic(seed, topic) });
  if (!frames.length && !seed && !strictArchive.length && !pop.length) frames = await filmFramePictures({ ...o, timeline, onTopic: (/** @type {any} */ shot) => notNamesake(shot, topic) });
  const pool = [...heroPics, ...archive, ...frames];
  log(`hero pool: ${heroPics.length} marked hero picture(s), ${archive.length} archive, ${frames.length} film frame(s)`);
  const chosenWords = conceptWords({ narration, topic, kitWords: (kit?.thumbnails ?? []).map((/** @type {any} */ t) => t.words), title });
  const own = narration ? filmThumbWords(narration, topic) : [];
  const concepts = ["stake", "mechanism", "story"];
  const aliases = seed ? [seed.title, ...(seed.aliases ?? [])].map(String) : [];
  /** @type {any[]} */
  const thumbnails = [...pop];
  // The true archive pictures of the topic go through the same pop layout before the ring layout is tried: on a picture
  // nobody marked, the ring rule refused nearly every true photograph (0 to 2 of 3 on four of the first five films).
  const fillPop = async () => {
    if (thumbnails.length >= 3 || o.pop === false) return;
    const sigs = await Promise.all(thumbnails.map((t) => signature(t.path ?? t.file, ffmpeg)));
    /** @type {any[]} */
    const fresh = [];
    // A person's marked pictures are true photographs too, and often the best there are.
    for (const p of [...heroPics, ...archive]) {
      if (thumbnails.some((t) => t.credit?.page && t.credit.page === p.page)) continue;
      const sig = await signature(p.file, ffmpeg);
      if (sigs.some((u) => samePicture(u, sig))) continue;
      sigs.push(sig);
      fresh.push({ id: `archive:${fresh.length}`, path: p.file, kind: "image", title: String(p.title ?? ""), page: String(p.page ?? ""), license: String(p.license ?? ""), creator: String(p.creator ?? ""), width: Number(p.width) || 0, description: String(p.description ?? ""), tags: p.tags ?? [], score: 1 - fresh.length / 100, match: 0.28 });
    }
    if (!fresh.length) return;
    const more = await popThumbnails({ out: o.out, topic, narration, title, python: o.python, log, pictures: fresh, aliases, start: thumbnails.length, count: 3 - thumbnails.length, taken: thumbnails.map((t) => String(t.words)) }).catch((/** @type {any} */ e) => { log(`pop thumbnails skipped: ${String(e?.message ?? e).split("\n")[0]}`); return []; });
    thumbnails.push(...more);
  };
  await fillPop();
  /** @type {any[]} */
  const refused = [];
  /** @type {Set<string>} */
  const used = new Set(thumbnails.map((t) => String(t.credit.page || t.path)));
  /** @type {(Buffer | null)[]} */
  const usedSigs = await Promise.all(thumbnails.map((t) => signature(t.path, ffmpeg)));
  /** @type {Set<string>} */
  const takenWords = new Set(thumbnails.map((t) => String(t.words)));
  // Cards that say something beat a third that does not: once a claim is drawn, the ring layout (which also wears bare
  // labels) adds nothing.
  const claimed = thumbnails.some((t) => t.layout === "pop");
  for (let k = thumbnails.length; !claimed && k < 3; k += 1) {
    const id = `TH-${String.fromCharCode(65 + k)}`;
    // Short neutral hooks last (a question claims nothing): long words cannot stand beside a subject at 15 % caps.
    const all = [...new Set([chosenWords[k], ...own, ...chosenWords, `${words1(topic)} ${HOOKS[k]}`, ...SHORT_HOOKS].filter((w) => w && w !== "BUT WHY?"))];
    // Words another variant already wears go last: three variants, three different ideas.
    const words = [...all.filter((w) => !takenWords.has(w)), ...all.filter((w) => takenWords.has(w))];
    /** @type {string[]} */
    const tried = [];
    let made = null;
    /** @type {any} */
    let dup = null;
    for (const pic of pool) {
      const key = String(pic.page || pic.file);
      if (used.has(key) || tried.length >= 10) continue;
      const sig = await signature(pic.file, ffmpeg);
      if (usedSigs.some((u) => samePicture(u, sig))) { used.add(key); continue; }
      const file = join(o.out, `film.${id}.jpg`);
      const r = await composeHero({ id, picture: pic, hero: pic.hero, words: [words[0], ...words.slice(1)], title, topic, file, work, ffmpeg, font: findFont(o.font) ?? undefined }).catch((/** @type {any} */ e) => ({ problems: [String(e?.message ?? e).split("\n")[0]], file: "" }));
      // W5: three variants, three ideas. Words another variant wears are kept only as a last resort (the 11 Dec Hyatt film
      // shipped "114 DEAD" twice): try the next picture first.
      if (!r.problems.length && takenWords.has(String(r.chosen ?? "")) && !dup) { copyFileSync(file, `${file}.dup.jpg`); dup = { r, key, sig }; continue; }
      if (!r.problems.length) { made = r; used.add(key); usedSigs.push(sig); takenWords.add(String(r.chosen ?? "")); break; }
      tried.push(`${String(pic.title ?? pic.file).slice(0, 60)}: ${r.problems[0]}`);
    }
    if (!made && dup) { copyFileSync(`${file0(o.out, id)}.dup.jpg`, file0(o.out, id)); made = dup.r; used.add(dup.key); usedSigs.push(dup.sig); takenWords.add(String(dup.r.chosen ?? "")); }
    if (!made) { refused.push({ id, refused: tried.map((why) => ({ id: "measured", why })) }); log(`${id}: no picture passed every rule (${tried.length} tried)${tried.length ? `; first: ${tried.slice(0, 3).join(" | ")}` : ""}`); continue; }
    const pic = pool.find((p) => String(p.title ?? p.file) === made.picture || p.file === made.picture) ?? {};
    thumbnails.push({ ...made, concept: concepts[k], frameFrom: pic.page || pic.title || "", credit: { title: pic.title ?? "", page: pic.page ?? "", license: pic.license ?? "", creator: pic.creator ?? "" } });
    log(`thumbnail ${id}: "${made.words}" on ${made.picture} (${made.heroFrom}), subject ${made.subjectPct}% of the frame, cap ${made.capHeightPct}%, ${made.sourcePx} source px, words ${made.side}, ring on ${made.failure || "the failure"}`);
  }
  if (!marked && archive.length) writeFileSync(join(o.out, "thumb-heroes-auto.json"), JSON.stringify({ topic, note: "no marked heroes: these archive pictures name the event in their own record", pictures: archive.slice(0, 8).map((p) => ({ title: p.title, page: p.page, license: p.license, creator: p.creator })), used: thumbnails.map((t) => t.picture) }, null, 1));
  // The true pictures the hero rules measured (not the film's frames): when no hero passes, the fallback draws its words
  // on these instead of on a frame of a text card (16 Dec self-test: 4 archive pictures found, 3 plain frames shipped).
  const pictures = [...heroPics, ...archive].filter((p) => p.file && existsSync(p.file)).slice(0, 8).map((p) => ({ file: p.file, title: String(p.title ?? ""), page: String(p.page ?? ""), license: String(p.license ?? ""), creator: String(p.creator ?? "") }));
  return finishHero({ out: o.out, topic, thumbnails, refused, pictures });
}

/** Write the set down: the files the studio serves and out/thumbnails.json. @param {{ out: string, topic: string, thumbnails: any[], refused: any[], pictures: any[] }} o */
function finishHero(o) {
  const { thumbnails, refused, pictures, topic } = o;
  const set = checkThumbnailSet(thumbnails.map((t) => t.plan), THUMBNAIL_STYLE);
  for (const t of thumbnails) copyFileSync(t.file, join(o.out, `thumb-${t.id.replace("TH-", "")}.jpg`));
  const note = `${thumbnails.length} of 3 hero thumbnails passed every rule${set.ok ? "" : ` (${set.broken.map((b) => b.why).join("; ")})`}`;
  writeFileSync(join(o.out, "thumbnails.json"), JSON.stringify({ at: new Date().toISOString(), note, source: "hero", topic, set, thumbnails: thumbnails.map(({ path: _path, ...t }) => ({ ...t, file: basename(t.file) })), refused, pictures }, null, 1));
  return { thumbnails, refused, note, set };
}

/** The topic's name for a film (same order as heroThumbnails). @param {{ topic?: string, run?: string }} o */
export function filmTopic(o) {
  const kit = o.run ? readJson(join(o.run, "upload-kit.json")) : null;
  const u = o.run ? readJson(join(o.run, "understanding.json")) : null;
  const gate = o.run ? readJson(join(o.run, "bank-gate.json")) : null;
  const names = [plainTopic(o.topic ?? ""), u?.topic, gate?.id ? String(gate.id).replace(/^\d+-/, "").replace(/-/g, " ") : "", kit?.title, u?.title, ...wordsSubject(o.run)].map((x) => String(x ?? "").trim()).filter(Boolean);
  return names.find((n) => topicSeed(n)) ?? names[0] ?? "";
}

/** The first word of the topic's name (a hook's subject). @param {string} topic */
const words1 = (topic) => {
  const w = words(String(topic).split(",")[0]).filter((x) => !FILLER.test(x) && !/^\d+$/.test(x) && x !== "FILM");
  // "St. Francis Dam" must not become the thumbnail "ST THE CAUSE" (23 Dec, a real render).
  return ["ST", "MT", "FORT", "NEW", "OLD", "SAN"].includes(w[0]) && w[1] ? `${w[0]} ${w[1]}` : w[0] ?? "THE";
};

/**
 * The words for the three concepts: the film's own (narration first, so an old kit's cut number never returns),
 * each checked against the channel style and the title. Pure.
 * @param {{ narration?: string, topic: string, kitWords?: string[], title?: string }} o
 */
export function conceptWords(o) {
  const own = o.narration ? filmThumbWords(o.narration, o.topic) : [];
  const kit = (o.kitWords ?? []).map((w) => String(w ?? "").toUpperCase().trim()).filter((w) => w && !GENERIC.has(w));
  const title = String(o.title ?? o.topic);
  /** @type {string[]} */
  const out = [];
  for (let k = 0; k < 3; k += 1) {
    const pick = [own[k], kit[k], ...own, ...kit].find((w) => w && !out.includes(w) && words(w).length >= 1 && words(w).length <= 4 && thumbnailStyleCheck({ words: w }, { style: THUMBNAIL_STYLE, title, topic: o.topic, wordHeightPct: 20 }).ok);
    out.push(pick ?? `${words(o.topic)[0] ?? "THE"} ${HOOKS[k]}`);
  }
  return out;
}

/**
 * The thumbnails from the subject's true pictures. Null when there are none (the caller uses the film's frames).
 * @param {{ film: string, timeline: string | any, run?: string, out: string, ffmpeg?: string, font?: string, log?: (l: string) => void, fetch?: typeof fetch, pictures?: any[] }} o
 */
export async function trueThumbnails(o) {
  const log = o.log ?? (() => {});
  const kit = o.run ? readJson(join(o.run, "upload-kit.json")) : null;
  const understanding = o.run ? readJson(join(o.run, "understanding.json")) : null;
  const topic = String(understanding?.topic ?? kit?.title ?? understanding?.title ?? "").trim();
  if (!topic) return null;
  const work = join(o.out, ".thumbs");
  mkdirSync(work, { recursive: true });
  const found = o.pictures ? { pictures: o.pictures, note: `${o.pictures.length} given` } : await findThumbPictures({ topic, out: join(work, "pictures"), fetch: o.fetch, log });
  const ranked = rankThumbPictures(found.pictures.filter((/** @type {any} */ p) => p.file), topic);
  if (!ranked.event.length && !ranked.detail.length && !ranked.place.length) { log(`no true picture of "${topic}" was found: ${found.note}`); return null; }
  const narration = (understanding?.scenes ?? []).map((/** @type {any} */ s) => s.narration ?? "").join(" ");
  const chosenWords = conceptWords({ narration, topic, kitWords: (kit?.thumbnails ?? []).map((/** @type {any} */ t) => t.words), title: kit?.title ?? topic });
  const concepts = thumbConcepts({ pictures: ranked, words: chosenWords });
  /** @type {any[]} */
  const thumbnails = [];
  /** @type {any[]} */
  const refused = [];
  for (const c of concepts) {
    if (!c.picture?.file) { refused.push({ id: c.id, refused: [{ id: "no-picture", why: "no true picture for this concept" }] }); continue; }
    const file = join(o.out, `film.${c.id}.jpg`);
    const datum = seamReadout({ narration, topic, words: c.words });
    const r = await composeThumbnail({ concept: c, file, work, font: findFont(o.font) ?? undefined, ffmpeg: o.ffmpeg, readout: datum?.text });
    // The channel's style decides (engine/src/thumbnail-style.mjs checkThumbnailPlan via thumbnailStyleCheck): the
    // words' measured size, their count, the title, the read-out's source. A broken rule is refused, never shipped.
    const gate = thumbnailStyleCheck({ words: r.words, ...(datum ? { datum } : {}) }, { style: THUMBNAIL_STYLE, title: kit?.title ?? topic, wordHeightPct: Math.round((r.size / 720) * 1000) / 10 });
    for (const b of gate.broken) r.problems.push(`style ${b.id}: ${b.why}`);
    if (r.problems.length) { refused.push({ id: c.id, refused: r.problems.map((why) => ({ id: "measured", why })) }); continue; }
    thumbnails.push({ ...r, style: { score: gate.score, unmeasured: gate.unmeasured }, datum, frameFrom: c.picture.page || c.picture.title, credit: { title: c.picture.title, page: c.picture.page ?? "", license: c.picture.license ?? "", creator: c.picture.creator ?? "" }, ...(c.before ? { before: { title: c.before.title, page: c.before.page ?? "", license: c.before.license ?? "" } } : {}) });
    log(`thumbnail ${c.id} (${c.concept}): "${r.words}" on ${c.picture.title}, contrast ${r.contrast}:1, ${r.phonePx} px on a phone`);
  }
  for (const t of thumbnails) copyFileSync(t.file, join(o.out, `thumb-${t.id.replace("TH-", "")}.jpg`));
  const note = `${thumbnails.length} of 3 thumbnails drawn from true pictures of the subject`;
  writeFileSync(join(o.out, "thumbnails.json"), JSON.stringify({ at: new Date().toISOString(), note, source: "true-pictures", topic, thumbnails: thumbnails.map((t) => ({ ...t, file: basename(t.file) })), refused }, null, 1));
  return { thumbnails, refused, note };
}

/**
 * The fallback: the film's own strongest frames (kept from the first voice thumbnails, 4 Dec 2026).
 * `pictures` (true pictures of the subject, measured by the hero rules) fill what the film's frames cannot.
 * @param {{ film: string, timeline: string | any, run?: string, out: string, ffmpeg?: string, font?: string, log?: (l: string) => void, stats?: typeof frameStats, onTopic?: (shot: any) => boolean, pictures?: { file: string, title?: string }[] }} o
 */
export async function frameThumbnails(o) {
  const log = o.log ?? (() => {});
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const timeline = typeof o.timeline === "string" ? readJson(o.timeline) : o.timeline;
  if (!timeline?.video?.length && !(o.pictures ?? []).length) return { thumbnails: [], refused: [], note: "the film's timeline could not be read, so no frame could be chosen" };
  const kit = o.run ? readJson(join(o.run, "upload-kit.json")) : null;
  const understanding = o.run ? readJson(join(o.run, "understanding.json")) : null;
  const topic = String(kit?.title ?? understanding?.topic ?? understanding?.title ?? basename(o.film).replace(/\.mp4$/i, ""));
  const crew = o.run ? readJson(join(o.run, "research-crew.json")) : null;
  const crewScenes = new Set(
    (crew?.seeables ?? crew?.scenes ?? []).filter((/** @type {any} */ s) => (s.seeables ?? []).length).map((/** @type {any} */ s) => String(s.sc ?? s.id ?? s.scene)),
  );
  const font = findFont(o.font);
  if (!font) return { thumbnails: [], refused: [], note: "no bold font on this machine, so the words cannot be drawn" };
  const work = join(o.out, ".thumbs");
  mkdirSync(work, { recursive: true });
  const stats = o.stats ?? ((/** @type {string} */ f) => frameStats(f, ffmpeg));

  // The strongest frames: the best-ranked shots, each frame measured, one per scene, spread over the film.
  const ranked = rankShots(timeline?.video ?? [], { crewScenes, total: Number(timeline?.durationSeconds) || undefined });
  /** @type {{ file: string, scene: string, at: number, score: number }[]} */
  const chosen = [];
  const seenScenes = new Set();
  for (const [i, { shot, score }] of ranked.slice(0, 24).entries()) {
    if (chosen.length >= 3) break;
    if (seenScenes.has(shot.scene)) continue;
    if (o.onTopic && !o.onTopic(shot)) continue;
    const at = (Number(shot.start) + Number(shot.end)) / 2;
    if (chosen.some((c) => Math.abs(c.at - at) < 20)) continue;
    const file = join(work, `frame${i}.jpg`);
    try {
      await run(ffmpeg, ["-v", "error", "-y", "-ss", at.toFixed(2), "-i", o.film, "-frames:v", "1", "-q:v", "2", file]);
      if (!frameUsable(await stats(file))) continue;
    } catch { continue; }
    seenScenes.add(shot.scene);
    chosen.push({ file, scene: String(shot.scene), at, score });
  }
  for (const [n, pic] of (o.pictures ?? []).entries()) {
    if (chosen.length >= 3) break;
    if (!pic?.file || !existsSync(pic.file)) continue;
    try { if (!frameUsable(await stats(pic.file))) continue; } catch { continue; }
    chosen.push({ file: pic.file, scene: `picture:${String(pic.title || basename(pic.file)).slice(0, 80)}`, at: -1000 * (n + 1), score: 0 });
  }
  if (chosen.length === 0) return { thumbnails: [], refused: [], note: "no shot of this film was sharp, on-topic and free of text, so no thumbnail could be drawn" };
  // Fewer good frames than briefs: a frame is reused with its own words rather than shipping a weak one.
  const briefs = thumbnailWordsFor({ titles: kit?.titles, title: kit?.title, topic, thumbnails: kit?.thumbnails }).map((b, k) => ({ id: b.id, words: b.words, image: "", scenes: [`pick${k % chosen.length}`] }));
  const synth = { ...(timeline ?? {}), video: chosen.map((c, k) => ({ type: "clip", url: c.file, scene: `pick${k}`, start: 0, end: 1, still: true })) };
  const outBase = join(o.out, "film");
  const made = await renderThumbnails({ briefs, timeline: synth, fetchClip: async (u) => u, outBase, workDir: work, font, title: topic, ffmpeg });
  const thumbnails = made.filter((t) => t.file).map((t) => ({ id: t.id, file: t.file, words: briefs.find((b) => b.id === t.id)?.words ?? "", capHeightPct: /** @type {any} */ (t).capHeightPct, frameFrom: chosen[Number(/pick(\d+)/.exec(t.frameFrom)?.[1] ?? 0)]?.scene ?? t.frameFrom, bytes: t.bytes }));
  for (const t of thumbnails) log(`thumbnail ${t.id}: "${t.words}" from scene ${t.frameFrom}`);
  const refused = made.filter((t) => t.refused).map((t) => ({ id: t.id, refused: t.refused }));
  // The names the studio serves: out/thumb-A.jpg ..., beside out/film.TH-A.jpg.
  for (const t of thumbnails) copyFileSync(t.file, join(o.out, `thumb-${t.id.replace("TH-", "")}.jpg`));
  const note = thumbnails.length === 3 ? "3 thumbnails drawn" : `${thumbnails.length} of 3 thumbnails drawn`;
  writeFileSync(join(o.out, "thumbnails.json"), JSON.stringify({ at: new Date().toISOString(), note, thumbnails: thumbnails.map((t) => ({ ...t, file: basename(t.file) })), refused }, null, 1));
  return { thumbnails, refused, note };
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { film: { type: "string" }, timeline: { type: "string" }, run: { type: "string" }, out: { type: "string" }, font: { type: "string" }, topic: { type: "string" } } });
  // --topic alone (no film yet, e.g. Tacoma on 5 Dec): the hero pictures and the archive only.
  if (!values.out || (!values.topic && (!values.film || !values.timeline))) { console.error("Usage: node render/voice-thumbnails.mjs --film out/film.mp4 --timeline out/film.timeline.json [--run run] --out out | --topic <topic> --out out"); process.exit(2); }
  mkdirSync(values.out, { recursive: true });
  const r = await voiceThumbnails({ film: values.film ?? "", timeline: values.timeline ?? { video: [] }, run: values.run, out: values.out, font: values.font, topic: values.topic, log: (l) => console.log(l) });
  console.log(r.note);
  if (!r.thumbnails.length) console.log(`::warning::No thumbnail was drawn: ${r.note}`);
}
