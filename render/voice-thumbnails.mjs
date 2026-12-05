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
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { filmThumbWords, thumbnailStyleCheck } from "../engine/src/packaging.mjs";
import { rankThumbPictures, seamReadout, thumbConcepts } from "../engine/src/thumb-variants.mjs";
import { run } from "./render-film.mjs";
import { findFont } from "./shorts.mjs";
import { composeThumbnail } from "./thumb-compose.mjs";
import { findThumbPictures } from "./thumb-pictures.mjs";
import { fitWords, renderThumbnails, THUMBNAIL_STYLE } from "./thumbnails.mjs";

/** The brief words every kit carried when it had none of its own (packaging.mjs `fallback`): never on a film they do not fit. */
const GENERIC = new Set(["THE TEST LIED", "IT PASSED", "10 HOURS LATER"]);
const FILLER = /^(THE|A|AN|OF|IN|TO|FOR|AND|OR|BUT|AT|ON|WAS|WERE|IS|IT|THAT|THIS|HOW|WHY|WHAT|WHEN|WITH|FROM|BY|AS|HAS|HAD|NEVER|CAME|HOME)$/;
/** Honest two-word hooks: they claim nothing about the film beyond "this is the story of what happened". */
const HOOKS = Object.freeze(["WHAT HAPPENED", "THE CAUSE", "FINAL HOURS", "THE WARNING", "THE REAL STORY"]);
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
 * Draw the film's three thumbnails. Never throws for a missing kit or a frame that cannot be read: what could
 * not be made is said in the result.
 * @param {{ film: string, timeline: string | any, run?: string, out: string, ffmpeg?: string, font?: string, log?: (l: string) => void, stats?: typeof frameStats }} o
 * @returns {Promise<{ thumbnails: { id: string, file: string, words: string, frameFrom: string, bytes: number }[], refused: any[], note: string }>}
 */
export async function voiceThumbnails(o) {
  const truth = await trueThumbnails(o).catch((/** @type {any} */ e) => { (o.log ?? (() => {}))(`true-picture thumbnails failed: ${String(e?.message ?? e).split("\n")[0]}`); return null; });
  if (truth && truth.thumbnails.length === 3) return truth;
  return frameThumbnails(o);
}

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
    const pick = [own[k], kit[k], ...own, ...kit].find((w) => w && !out.includes(w) && words(w).length >= 1 && words(w).length <= 4 && thumbnailStyleCheck({ words: w }, { style: THUMBNAIL_STYLE, title, wordHeightPct: 20 }).ok);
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
 * @param {{ film: string, timeline: string | any, run?: string, out: string, ffmpeg?: string, font?: string, log?: (l: string) => void, stats?: typeof frameStats }} o
 */
export async function frameThumbnails(o) {
  const log = o.log ?? (() => {});
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const timeline = typeof o.timeline === "string" ? readJson(o.timeline) : o.timeline;
  if (!timeline?.video?.length) return { thumbnails: [], refused: [], note: "the film's timeline could not be read, so no frame could be chosen" };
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
  const ranked = rankShots(timeline.video, { crewScenes, total: Number(timeline.durationSeconds) || undefined });
  /** @type {{ file: string, scene: string, at: number, score: number }[]} */
  const chosen = [];
  const seenScenes = new Set();
  for (const [i, { shot, score }] of ranked.slice(0, 24).entries()) {
    if (chosen.length >= 3) break;
    if (seenScenes.has(shot.scene)) continue;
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
  if (chosen.length === 0) return { thumbnails: [], refused: [], note: "no shot of this film was sharp, on-topic and free of text, so no thumbnail could be drawn" };
  // Fewer good frames than briefs: a frame is reused with its own words rather than shipping a weak one.
  const briefs = thumbnailWordsFor({ titles: kit?.titles, title: kit?.title, topic, thumbnails: kit?.thumbnails }).map((b, k) => ({ id: b.id, words: b.words, image: "", scenes: [`pick${k % chosen.length}`] }));
  const synth = { ...timeline, video: chosen.map((c, k) => ({ type: "clip", url: c.file, scene: `pick${k}`, start: 0, end: 1, still: true })) };
  const outBase = join(o.out, "film");
  const made = await renderThumbnails({ briefs, timeline: synth, fetchClip: async (u) => u, outBase, workDir: work, font, title: topic, ffmpeg });
  const thumbnails = made.filter((t) => t.file).map((t) => ({ id: t.id, file: t.file, words: briefs.find((b) => b.id === t.id)?.words ?? "", frameFrom: chosen[Number(/pick(\d+)/.exec(t.frameFrom)?.[1] ?? 0)]?.scene ?? t.frameFrom, bytes: t.bytes }));
  for (const t of thumbnails) log(`thumbnail ${t.id}: "${t.words}" from scene ${t.frameFrom}`);
  const refused = made.filter((t) => t.refused).map((t) => ({ id: t.id, refused: t.refused }));
  // The names the studio serves: out/thumb-A.jpg ..., beside out/film.TH-A.jpg.
  for (const t of thumbnails) copyFileSync(t.file, join(o.out, `thumb-${t.id.replace("TH-", "")}.jpg`));
  const note = thumbnails.length === 3 ? "3 thumbnails drawn" : `${thumbnails.length} of 3 thumbnails drawn`;
  writeFileSync(join(o.out, "thumbnails.json"), JSON.stringify({ at: new Date().toISOString(), note, thumbnails: thumbnails.map((t) => ({ ...t, file: basename(t.file) })), refused }, null, 1));
  return { thumbnails, refused, note };
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { film: { type: "string" }, timeline: { type: "string" }, run: { type: "string" }, out: { type: "string" }, font: { type: "string" } } });
  if (!values.film || !values.timeline || !values.out) { console.error("Usage: node render/voice-thumbnails.mjs --film out/film.mp4 --timeline out/film.timeline.json [--run run] --out out"); process.exit(2); }
  mkdirSync(values.out, { recursive: true });
  const r = await voiceThumbnails({ film: values.film, timeline: values.timeline, run: values.run, out: values.out, font: values.font, log: (l) => console.log(l) });
  console.log(r.note);
  if (!r.thumbnails.length) console.log(`::warning::No thumbnail was drawn: ${r.note}`);
}
