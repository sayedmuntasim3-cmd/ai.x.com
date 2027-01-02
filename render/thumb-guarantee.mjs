#!/usr/bin/env node
/**
 * W5 THUMBNAIL DELIVERY: a voiceover film ALWAYS ends with 3 real 1280x720 thumbnails, exactly one marked as the
 * chosen best (with a reason), saved in out/ (the film artifact), in the upload kit and in out/thumbnails.json.
 *
 * Order: the hero thumbnails (render/voice-thumbnails.mjs, every style rule measured) first; any of TH-A/B/C that
 * could not be made is filled from the film's own best frames (frameThumbnails); if even that fails, a plain
 * frame cut to 1280x720 (never zero). Nothing is deleted or lowered: the hero path is unchanged.
 *
 *   node render/thumb-guarantee.mjs --film out/film.mp4 --timeline out/film.timeline.json --run run --out out [--topic T]
 */
import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { jpegSize } from "./asset-rank/size-probe.mjs";
import { measureThumb } from "../tools/research/thumb-drift.mjs";
import { scoreThumbnail } from "../engine/src/thumb-score.mjs";
import { THUMB_REFERENCES } from "./thumb-pop.mjs";
import { proofSheet } from "./thumb-proof-sheet.mjs";
import { THUMBNAIL_STYLE } from "./thumbnails.mjs";
import { filmTopic, frameThumbnails, notNamesake, rankShots, shotOnTopic, topicSeed, voiceThumbnails } from "./voice-thumbnails.mjs";

const exec = promisify(execFile);
export { jpegSize };
const IDS = ["A", "B", "C"];
const W = 1280;
const H = 720;

/** @param {string} p */
const readJson = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };

/** Is this file a real 1280x720 JPEG? @param {string} file */
export function isThumbFile(file) {
  try { const s = jpegSize(readFileSync(file)); return Boolean(s && s.width === W && s.height === H); } catch { return false; }
}

/**
 * Which thumbnail is the best, and why. Hero thumbnails (a real subject picture, measured) beat film frames; then
 * the larger subject, the bigger letters and the sharper source. Pure.
 * @param {{ id: string, source: string, subjectPct?: number, capHeightPct?: number, sourcePx?: number, words?: string }[]} list
 * @returns {{ id: string, reason: string } | null}
 */
export function chooseBest(list) {
  if (!list.length) return null;
  // A concrete stake ("114 DEAD") beats a bare question ("WHY?"): the 11 Dec Hyatt film chose "WHY?" for its big letters.
  // The last-resort words since 15 Dec (thumbnail-style.json hero.lastResortWords) count as bare questions too.
  const stake = (/** @type {any} */ t) => (/\d/.test(String(t.words ?? "")) ? 40 : 0) - (/^(WHY|HOW)\?$|^THE CAUSE$|^BUT WHY\?$|^WHAT FAILED\?$|^WHY IT FAILED\?$/i.test(String(t.words ?? "").trim()) ? 60 : 0);
  // A true archive picture of the subject counts like a film frame (it was 0: a frame of a text card beat a real photo);
  // the measured subject box (thumb-drift measureThumb) stands in where the hero step measured none.
  // 22 Dec: a thumbnail drawn from the event's own moment (render/thumb-pop.mjs) carries how good its picture and claim are;
  // it beats a hero whose picture nobody looked at, and the better picture and claim win, not the bigger letters.
  // A1 (31 Dec 2026): the saliency subject box (salientPct, measured like the niche's top thumbnails) decides, not the
  // drawer's panel share (subjectPct).
  const score = (/** @type {any} */ t) => (t.layout === "pop" ? 1000 + 25 * (Number(t.quality) || 0) + 4 * (Number(t.salientPct) || Number(t.measured?.subjectPct) || 0) : 0) + (t.source === "hero" ? 1000 : t.source === "film-frame" || t.source === "archive-picture" ? 100 : 0) + (Number(t.salientPct) || Number(t.measured?.subjectPct) || Number(t.subjectPct) || 0) + Math.min(Number(t.capHeightPct) || 0, 18) + stake(t) + Math.min(Number(t.sourcePx) || 0, 2560) / 100;
  // Lane T (31 Dec 2026): where every thumbnail has its ten points (engine/src/thumb-score.mjs), they decide. The saliency box above ran the wrong
  // way on the niche's own films: hits 40 % of the frame, weak films 56 %; within a channel the hit had the larger box in 43 % of pairs.
  if (list.length > 1 && list.every((t) => Number.isFinite(/** @type {any} */ (t).score10))) {
    const s10 = (/** @type {any} */ t) => 10 * t.score10 + (t.event ? 10 : 0) + (t.causePhoto ? 14 : 0) + (t.look === "photo" ? 6 : 0) + (t.layout === "pop" ? 4 + 2 * (Number(t.quality) || 0) : 0) + (t.source === "hero" ? 6 : 0);
    const top = [...list].sort((a, b) => s10(b) - s10(a) || a.id.localeCompare(b.id))[0];
    const t = /** @type {any} */ (top);
    return { id: t.id, reason: `${t.id} chosen: ${t.score10}/10 against the niche's hits, ${t.layout === "pop" ? `the event itself (${t.heroFrom})` : t.source}${t.capHeightPct ? `, letters ${t.capHeightPct}% tall` : ""}, words "${t.words}"; ${list.length} compared` };
  }
  const best = [...list].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))[0];
  const bits = [best.source === "hero" ? "a real picture of the subject" : best.source === "film-frame" ? "the film's own strongest frame" : best.source === "archive-picture" ? "words on an archive picture" : "a plain film frame"];
  if (best.salientPct) bits.push(`salient subject ${best.salientPct}% of the frame`);
  else if (best.subjectPct) bits.push(`subject ${best.subjectPct}% of the frame`);
  if (best.capHeightPct) bits.push(`letters ${best.capHeightPct}% tall`);
  if (best.layout === "pop") bits[0] = `the event itself (${best.heroFrom})`;
  if (best.words) bits.push(`words "${best.words}"`);
  return { id: best.id, reason: `${best.id} chosen: ${bits.join(", ")}; ${list.length} compared` };
}

/** The film's real length (a re-make or a short join can be shorter than its timeline). @param {string} film */
async function filmSeconds(film, ffprobe = "ffprobe") {
  try { const { stdout } = await exec(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", film]); const s = Number(String(stdout).trim()); return Number.isFinite(s) && s > 0 ? s : null; } catch { return null; }
}

/** @param {string} film @param {number} at @param {string} file */
async function plainFrame(film, at, file, ffmpeg = "ffmpeg") {
  await exec(ffmpeg, ["-v", "error", "-y", "-ss", at.toFixed(2), "-i", film, "-frames:v", "1", "-vf", `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},format=yuvj420p`, "-q:v", "2", file]);
}

/** The ten points for a thumbnail that another step drew (a film frame, the older look). Never throws. @param {any[]} list @param {string} out @param {(l: string) => void} log */
async function readRest(list, out, log) {
  const rest = list.filter((t) => !Number.isFinite(t.score10));
  if (!rest.length) return;
  try {
    const req = join(out, ".thumb-rest.json");
    writeFileSync(req, JSON.stringify({ files: rest.map((t) => ({ file: join(out, t.file), words: null })) }));
    const looks = JSON.parse(String((await exec("python3", [fileURLToPath(new URL("./thumb-measure.py", import.meta.url)), req], { timeout: 90e3 })).stdout).trim().split("\n").pop() ?? "[]");
    rmSync(req, { force: true });
    for (const [i, t] of rest.entries()) {
      const { file: _f, ...look } = looks[i] ?? {};
      if (look.error || !Number.isFinite(look.dead)) continue;
      const r = scoreThumbnail({ ...t, look: { ...look, wordsContrast: Number(t.contrast) || 5 }, pictureClear: 0.6 }, { range: THUMB_REFERENCES.range, others: list });
      Object.assign(t, { score10: r.score, scoreParts: r.parts, misses: r.misses });
    }
  } catch (e) { log(`thumbnails: the ten-point reading was skipped (${String(/** @type {any} */ (e)?.message ?? e).split("\n")[0].slice(0, 120)})`); }
}

/**
 * Make sure out/ holds thumb-A/B/C.jpg (1280x720), mark the best, write the record, and tell the upload kit.
 * @param {{ film: string, timeline: string | any, run?: string, out: string, ffmpeg?: string, font?: string, topic?: string, log?: (l: string) => void, heroMade?: boolean }} o
 */
export async function guaranteeThumbnails(o) {
  const log = o.log ?? (() => {});
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  mkdirSync(o.out, { recursive: true });
  const prior = readJson(join(o.out, "thumbnails.json")) ?? {};
  /** @type {Record<string, any>} */
  const byId = Object.fromEntries((prior.thumbnails ?? []).map((/** @type {any} */ t) => [String(t.id), t]));
  /** @type {any[]} */
  const kept = [];
  /** @type {string[]} */
  const missing = [];
  for (const k of IDS) {
    const id = `TH-${k}`;
    const file = join(o.out, `thumb-${k}.jpg`);
    if (existsSync(file) && isThumbFile(file)) kept.push({ ...(byId[id] ?? {}), id, file: basename(file), source: byId[id]?.source ?? (prior.source === "hero" ? "hero" : "film-frame") });
    else missing.push(k);
  }
  const fills = [];
  const seed = topicSeed(filmTopic({ topic: o.topic, run: o.run }));
  const topicName = filmTopic({ topic: o.topic, run: o.run });
  const ours = (/** @type {any} */ shot) => notNamesake(shot, seed?.title ?? topicName);
  const named = shotOnTopic(seed);
  const onTopic = (/** @type {any} */ shot) => ours(shot) && named(shot);
  if (missing.length) {
    log(`thumbnails: ${missing.length} of 3 missing (${missing.join(",")}); filling from the film's own frames`);
    const tmp = join(o.out, ".thumbs-fallback");
    mkdirSync(tmp, { recursive: true });
    // The hero step's true pictures of the subject come before a weak frame (a frame of a text card is no thumbnail).
    const pictures = Array.isArray(prior.pictures) ? prior.pictures : [];
    /** @type {any} */
    const r = await frameThumbnails({ film: o.film, timeline: o.timeline, run: o.run, out: tmp, font: o.font, ffmpeg, log, onTopic, pictures }).catch(() => ({ thumbnails: [] }));
    // No frame's own record names the event (the 13 Dec Champlain film): the film's own best-matched shots are the next evidence, flagged unchecked.
    let unchecked = false;
    if (!r.thumbnails.length && seed) {
      unchecked = true;
      Object.assign(r, await frameThumbnails({ film: o.film, timeline: o.timeline, run: o.run, out: tmp, font: o.font, ffmpeg, log, onTopic: ours, pictures }).catch(() => ({ thumbnails: [] })));
    }
    const usedFrames = new Set(kept.map((t) => String(t.frameFrom ?? "")).filter(Boolean));
    /** @type {{ k: string, t: any }[]} */
    const dupes = [];
    for (const k of [...missing]) {
      const t = r.thumbnails.find((/** @type {any} */ x) => x.id === `TH-${k}`);
      // One picture is never two variants: a frame another thumbnail already wears goes to the plain-frame pass below.
      if (t && usedFrames.has(String(t.frameFrom))) { if (!dupes.some((d) => d.k === k)) dupes.push({ k, t }); continue; }
      if (t) usedFrames.add(String(t.frameFrom));
      const from = join(tmp, `thumb-${k}.jpg`);
      if (t && existsSync(from) && isThumbFile(from)) { copyFileSync(from, join(o.out, `thumb-${k}.jpg`)); const pic = String(t.frameFrom ?? "").startsWith("picture:") ? pictures.find((/** @type {any} */ p) => String(t.frameFrom).slice(8) === String(p.title || basename(p.file)).slice(0, 80)) : null;
        fills.push({ id: `TH-${k}`, file: `thumb-${k}.jpg`, words: t.words, capHeightPct: t.capHeightPct, source: pic ? "archive-picture" : "film-frame", frameFrom: t.frameFrom, onTopicChecked: pic ? true : !unchecked, credit: pic ? { title: pic.title, page: pic.page, license: pic.license, creator: pic.creator } : undefined }); missing.splice(missing.indexOf(k), 1); }
    }
    // 18 Dec self-test: two good pictures for three variants, so the third went to a plain frame with NO words (cap 3).
    // The same picture with different words is still a real words test (frameThumbnails reuses a frame for exactly this);
    // it is used only when no other picture is left, and only when its words differ from every variant's.
    for (const { k, t } of dupes) {
      if (!missing.includes(k)) continue;
      const words = String(t.words ?? "").trim();
      if (!words || [...kept, ...fills].some((x) => String(x.words ?? "").trim().toUpperCase() === words.toUpperCase())) continue;
      const from = join(tmp, `thumb-${k}.jpg`);
      if (!existsSync(from) || !isThumbFile(from)) continue;
      copyFileSync(from, join(o.out, `thumb-${k}.jpg`));
      const pic = String(t.frameFrom ?? "").startsWith("picture:") ? pictures.find((/** @type {any} */ p) => String(t.frameFrom).slice(8) === String(p.title || basename(p.file)).slice(0, 80)) : null;
      fills.push({ id: `TH-${k}`, file: `thumb-${k}.jpg`, words, capHeightPct: t.capHeightPct, source: pic ? "archive-picture" : "film-frame", frameFrom: t.frameFrom, sameImageAs: [...kept, ...fills].find((x) => String(x.frameFrom) === String(t.frameFrom))?.id, onTopicChecked: pic ? true : !unchecked, credit: pic ? { title: pic.title, page: pic.page, license: pic.license, creator: pic.creator } : undefined });
      missing.splice(missing.indexOf(k), 1);
      log(`thumbnail TH-${k}: same picture as another variant, new words "${words}" (no other picture left)`);
    }
  }
  if (missing.length) {
    // Last resort: a plain frame (no words) so the owner is never left with zero.
    const timeline = typeof o.timeline === "string" ? readJson(o.timeline) : o.timeline;
    // ffmpeg asked for a frame past the film's end writes nothing and still exits 0 (the owner's 18 Dec re-make: a
    // 607 s timeline over a shorter file, 0 of 3 thumbnails): every time is kept inside the file as it really is.
    const real = await filmSeconds(o.film, ffmpeg.replace(/ffmpeg$/, "ffprobe"));
    const dur = Math.min(Number(timeline?.durationSeconds) || real || 60, real ?? Infinity);
    // The strongest on-topic shots first, one per scene; evenly spaced times only when the film has none.
    const spots = rankShots(timeline?.video ?? [], { total: dur }).filter(({ shot }) => onTopic(shot)).map(({ shot }) => (Number(shot.start) + Number(shot.end)) / 2).filter((t) => t < dur - 0.5);
    for (const k of [...missing]) {
      const file = join(o.out, `thumb-${k}.jpg`);
      const spot = spots.shift();
      const at = spot ?? dur * (0.25 + 0.25 * IDS.indexOf(k));
      try { await plainFrame(o.film, at, file, ffmpeg); } catch (e) { log(`plain frame at ${at.toFixed(0)} s failed: ${String(/** @type {any} */ (e)?.stderr ?? /** @type {any} */ (e)?.message ?? e).split("\n").slice(-2).join(" ").slice(0, 200)}`); continue; }
      // Never zero beats never wrong, but a frame whose record does not name the event is said to be unchecked.
      if (!existsSync(file)) log(`plain frame at ${at.toFixed(0)} s: ffmpeg wrote nothing (the film is ${dur.toFixed(0)} s)`);
      if (isThumbFile(file)) { fills.push({ id: `TH-${k}`, file: `thumb-${k}.jpg`, words: "", source: "plain-frame", frameFrom: `${at.toFixed(0)} s`, onTopicChecked: spot !== undefined || !seed }); missing.splice(missing.indexOf(k), 1); }
    }
  }
  const thumbnails = [...kept, ...fills].sort((a, b) => a.id.localeCompare(b.id)).map((t) => ({ id: t.id, file: t.file, words: t.words ?? "", source: t.source, onTopicChecked: t.onTopicChecked, subjectPct: t.subjectPct, capHeightPct: t.capHeightPct, sourcePx: t.sourcePx, frameFrom: t.frameFrom, credit: t.credit, ...(t.layout === "pop" ? { layout: "pop", quality: t.quality, device: t.device, wordsProof: t.wordsProof, heroFrom: t.heroFrom, momentScore: t.momentScore, contrast: t.contrast, upscaled: t.upscaled, view: t.view, callout: t.callout, drawnPart: t.drawnPart, category: t.category, score10: t.score10, scoreParts: t.scoreParts, misses: t.misses, colourised: t.colourised, marker: t.marker, event: t.event, causePhoto: t.causePhoto, look: t.look } : {}) }));
  // Measured the way the niche's top thumbnails were (tools/research/thumb-drift.mjs): the scorecard reads these.
  // A1 (31 Dec 2026): salientPct is the saliency subject box (measureThumb's subjectPct), next to the drawer's panel
  // subjectPct; film-score.mjs reads salientPct.
  for (const t of thumbnails) { const m = await measureThumb(join(o.out, t.file), ffmpeg).catch(() => null); if (m) { /** @type {any} */ (t).measured = m; /** @type {any} */ (t).salientPct = m.subjectPct; } }
  await readRest(thumbnails, o.out, log);
  const best = chooseBest(thumbnails);
  const marked = thumbnails.map((t) => ({ ...t, chosen: best?.id === t.id }));
  const note = `${marked.length} of 3 thumbnails delivered (1280x720)${fills.length ? `; ${fills.length} filled from the film's own frames` : ""}${best ? `; ${best.reason}` : ""}`;
  const record = { ...prior, at: new Date().toISOString(), note, thumbnails: marked, chosen: best, missing: missing.map((k) => `TH-${k}`), baseline: /** @type {any} */ (THUMBNAIL_STYLE).topBaseline ?? null };
  writeFileSync(join(o.out, "thumbnails.json"), JSON.stringify(record, null, 1));
  if (best) copyFileSync(join(o.out, `thumb-${best.id.slice(3)}.jpg`), join(o.out, "thumb-chosen.jpg"));
  for (const dir of [o.out, o.run].filter(Boolean)) annotateKit(/** @type {string} */ (dir), best, marked);
  log(note);
  // A4 (31 Dec 2026): one phone proof sheet per film, from our own three variants only (no other channel's thumbnail is stored).
  try {
    const sheet = await proofSheet({ ours: o.out, out: join(o.out, "proof-sheet.png"), ffmpeg });
    if (sheet.file) log(`thumbnail proof sheet: ${sheet.file} (1280x720, 320x180, 168x94; ${sheet.ours} variants)`);
  } catch (e) { log(`thumbnail proof sheet skipped: ${String(/** @type {any} */ (e)?.message ?? e).split("\n")[0]}`); }
  return record;
}

/** Say the chosen thumbnail in the upload kit (json + md), when the kit exists there. @param {string} dir @param {any} best @param {any[]} list */
export function annotateKit(dir, best, list) {
  if (!best) return;
  const json = join(dir, "upload-kit.json");
  const kit = readJson(json);
  // The kit's own thumbnail words were a brief; what was drawn is what the owner uploads, so the kit says that.
  const drawn = list.map((t) => ({ id: t.id, file: t.file, words: t.words, chosen: Boolean(t.chosen) }));
  if (kit) writeFileSync(json, JSON.stringify({ ...kit, thumbnailBriefs: kit.thumbnailBriefs ?? kit.thumbnails, thumbnails: Array.isArray(kit.thumbnails) ? kit.thumbnails.map((/** @type {any} */ b) => ({ ...b, words: list.find((t) => t.id === b.id)?.words || b.words })) : drawn, thumbnailFiles: list.map((t) => t.file), thumbnailChosen: best }, null, 2));
  const md = join(dir, "upload-kit.md");
  if (existsSync(md)) {
    const text = readFileSync(md, "utf8").replace(/\n## Thumbnails \(delivered\)[\s\S]*$/, "");
    writeFileSync(md, `${text.trimEnd()}\n\n## Thumbnails (delivered)\n${list.map((t) => `- ${t.file}${t.chosen ? "  <- CHOSEN" : ""}${t.words ? `: "${t.words}"` : ""}${t.category ? ` (${t.category})` : ""}${t.colourised ? "; the old photograph is colourised, say so in the description" : ""}`).join("\n")}\n\n${best.reason}\n`);
  }
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { film: { type: "string" }, timeline: { type: "string" }, run: { type: "string" }, out: { type: "string" }, font: { type: "string" }, topic: { type: "string" }, keep: { type: "boolean" } } });
  if (!values.out || !values.film || !values.timeline) { console.error("Usage: node render/thumb-guarantee.mjs --film out/film.mp4 --timeline out/film.timeline.json [--run run] --out out [--topic T]"); process.exit(2); }
  const log = (/** @type {string} */ l) => console.log(l);
  mkdirSync(values.out, { recursive: true });
  // --keep: the three already sent to the studio before the film are not drawn again.
  const have = values.keep && IDS.every((k) => { const f = join(/** @type {string} */ (values.out), `thumb-${k}.jpg`); return existsSync(f) && isThumbFile(f); });
  if (!have) try { await voiceThumbnails({ film: values.film, timeline: values.timeline, run: values.run, out: values.out, font: values.font, topic: values.topic, log }); } catch (e) { console.log(`::warning::hero thumbnails failed (${String(/** @type {any} */ (e)?.message ?? e).split("\n")[0]}); using film frames`); }
  const r = await guaranteeThumbnails({ film: values.film, timeline: values.timeline, run: values.run, out: values.out, font: values.font, topic: values.topic, log });
  if (r.thumbnails.length < 3) { console.log(`::error::only ${r.thumbnails.length} of 3 thumbnails exist`); process.exit(1); }
}
