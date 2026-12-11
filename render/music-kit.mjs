#!/usr/bin/env node
/**
 * Compose a film's score automatically with ElevenLabs Music (owner's
 * decision, 4 Nov 2026): one instrumental track per cue of the S4 music plan
 * (M01 ...), written from the cue's own brief (mood, instruments, tempo) and
 * as long as the cue's longest stretch in the film (the renderer loops it if
 * a stretch is longer than the 5-minute limit). Each prompt is recorded in
 * music-kit.json. Tracks that already exist are kept, so hand-picked library
 * tracks win and a stopped run resumes.
 *
 * BIG-10 Part 3: a real, licensed score before a generated one. Each cue is filled from, in order:
 *   1. the licensed library (`--library <file|url>`, MUSIC_LIBRARY): Free Music Archive (CC BY), Incompetech /
 *      Kevin MacLeod (CC BY), Musopen (public domain), Freesound CC0 stems, each with mood, tempo and key;
 *   2. Freesound's CC0 music, searched by the cue's mood with FREESOUND_API_KEY (the free key #218 already wired);
 *   3. ElevenLabs Music, when the owner has set the paid key.
 * Every track's licence and attribution are recorded in music-kit.json, and `musicAttribution` turns them into the
 * exact lines the upload kit's description carries. A track without a licence (and, for CC BY, an attribution) is
 * never used. The synth score (render/score-synth.mjs) stays the free fallback; no third music module exists.
 *
 *   ELEVENLABS_API_KEY=... node render/music-kit.mjs --run <folder> --out music/
 *   MUSIC_LIBRARY=music/library.json node render/music-kit.mjs --run <folder> --out music/
 *   ELEVENLABS_API_KEY=... node render/music-kit.mjs --api <site> --id <film id> --out music/
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildTimeline } from "../engine/src/timeline.mjs";
import { loadRunFiles, loadRunText } from "./render-film.mjs";

/** ElevenLabs Music accepts 10 s to 5 minutes per track. */
export const MUSIC_MIN_MS = 10_000;
export const MUSIC_MAX_MS = 300_000;

/** The six moods the film's music arc moves through (BIG-8), as the library's own tags name them. */
export const MUSIC_MOODS = Object.freeze(["tension", "dread", "grief", "wonder", "investigation", "aftermath"]);

/** The words in a cue's brief that name each mood: the S4 plan's own language, not a new vocabulary. */
const MOOD_WORDS = /** @type {Record<string, RegExp>} */ ({
  tension: /\b(tense|tension|pulse|ostinato|threat|chase|pursuit|build|riser|driving)\b/i,
  dread: /\b(dread|horror|dark|ominous|fear|doom|sinister|forebod)\b/i,
  grief: /\b(grief|loss|mourn|sad|sorrow|elegy|funeral|lament|tender)\b/i,
  wonder: /\b(wonder|hope|awe|open|warm|beauty|soar|majestic|light)\b/i,
  aftermath: /\b(aftermath|ruin|silence|empty|devastat|recover|echo|still|smoke)\b/i,
  investigation: /\b(investigat|curious|procedur|document|puzzle|myster|intrigue|clock|ledger)\b/i,
});

/**
 * The mood one cue's brief names (the first mood with the most of its words wins). A brief that names none is an
 * investigation cue, the niche's default: a calm, curious bed that never argues with the narration.
 * @param {string} brief
 * @returns {string} one of MUSIC_MOODS
 */
export function moodOf(brief) {
  const text = String(brief ?? "");
  let best = "investigation";
  let bestScore = 0;
  for (const mood of MUSIC_MOODS) {
    const hits = (text.match(new RegExp(MOOD_WORDS[mood].source, "gi")) ?? []).length;
    if (hits > bestScore) { best = mood; bestScore = hits; }
  }
  return best;
}

/** The licences a film's score may carry: public domain, CC0, and CC BY (which the description must credit). */
export const MUSIC_LICENCES = Object.freeze(["CC0-1.0", "PUBLIC-DOMAIN", "PDM-1.0", "CC-BY"]);

/**
 * @typedef {{ id: string, title: string, creator: string, licence: string, attribution: string, url?: string, file?: string,
 *   licenceUrl?: string, moods?: string[], bpm?: number | null, key?: string, source?: string, sourceUrl?: string }} LibraryTrack
 * @typedef {{ tracks: LibraryTrack[], refused: number }} MusicLibrary
 */

/**
 * Whether one library entry may be used: a licence a film can credit, and the attribution line a CC BY track needs.
 * Everything else is refused and counted, never played (fail closed, the archive rule).
 * @param {any} t
 */
export function libraryTrackOk(t) {
  if (!t || typeof t !== "object") return false;
  const licence = String(t.licence ?? "").toUpperCase();
  if (!MUSIC_LICENCES.includes(licence)) return false;
  if (!String(t.id ?? "").trim() || !String(t.title ?? "").trim()) return false;
  if (!String(t.url ?? t.file ?? "").trim()) return false;
  // CC BY is the only licence here that obliges a credit; a track without one is not usable as it stands.
  if (licence === "CC-BY" && !String(t.attribution ?? "").trim()) return false;
  return true;
}

/**
 * A music library file (`{tracks: [...]}` or a bare array): every usable track kept, every other entry counted.
 * The file is the R2 library the task describes, or a JSON the owner keeps beside the film.
 * @param {any} data
 * @returns {MusicLibrary}
 */
export function readMusicLibrary(data) {
  const list = Array.isArray(data) ? data : Array.isArray(data?.tracks) ? data.tracks : [];
  /** @type {LibraryTrack[]} */
  const tracks = [];
  let refused = 0;
  for (const t of list) {
    if (!libraryTrackOk(t)) { refused += 1; continue; }
    tracks.push({
      id: String(t.id), title: String(t.title), creator: String(t.creator ?? "unknown"), licence: String(t.licence).toUpperCase(),
      attribution: String(t.attribution ?? ""), url: t.url ? String(t.url) : undefined, file: t.file ? String(t.file) : undefined,
      licenceUrl: t.licenceUrl ? String(t.licenceUrl) : undefined, source: t.source ? String(t.source) : t.file ? "local" : "library",
      sourceUrl: t.sourceUrl ? String(t.sourceUrl) : undefined, key: t.key ? String(t.key) : undefined,
      bpm: Number.isFinite(Number(t.bpm)) ? Number(t.bpm) : null,
      moods: [].concat(t.moods ?? []).map((m) => String(m).toLowerCase()).filter((m) => MUSIC_MOODS.includes(m)),
    });
  }
  return { tracks, refused };
}

/**
 * The library track for one cue: the same mood first, then the tempo nearest the cue's own, never one already used.
 * @param {MusicCue} cue @param {LibraryTrack[]} tracks @param {Set<string>} used
 */
export function chooseLibraryTrack(cue, tracks, used = new Set()) {
  const mood = moodOf(cue.brief);
  const free = (tracks ?? []).filter((t) => !used.has(t.id));
  if (!free.length) return null;
  // A track tagged for another mood is not this cue's track: the cue then falls through to Freesound, the paid
  // service or the synth score rather than playing grief music over a chase.
  const matched = free.filter((t) => (t.moods ?? []).includes(mood));
  if (!matched.length) return null;
  const score = (/** @type {LibraryTrack} */ t) => (cue.bpm && t.bpm ? Math.max(0, 1 - Math.abs(t.bpm - cue.bpm) / 40) : 0);
  return [...matched].sort((a, b) => score(b) - score(a))[0];
}

/**
 * The credits of the score a run folder already holds: the licensed tracks from music-kit.json, or the synth score's
 * own line from score-kit.json. Empty when the film has no score yet, so the description never credits music it
 * did not play. Read from disk by the caller (this module is otherwise pure about the library).
 * @param {string} dir the run's music folder
 * @param {{ readFile?: (path: string) => string, exists?: (path: string) => boolean }} [o]
 * @returns {{ title: string, creator: string, licence: string, attribution: string }[]}
 */
export function musicCreditsFromRun(dir, o = {}) {
  const read = o.readFile ?? ((/** @type {string} */ p) => readFileSync(p, "utf8"));
  const there = o.exists ?? ((/** @type {string} */ p) => existsSync(p));
  const kit = join(dir, "music-kit.json");
  if (there(kit)) {
    try {
      const records = JSON.parse(read(kit));
      return (Array.isArray(records) ? records : []).filter((r) => r?.title).map((r) => ({
        title: String(r.title), creator: String(r.creator ?? ""), licence: String(r.licence ?? ""),
        attribution: String(r.attribution ?? `“${r.title}” by ${r.creator ?? "unknown"}, ${r.licence ?? "licensed for use"}`),
      }));
    } catch {
      return [];
    }
  }
  const score = join(dir, "score-kit.json");
  if (there(score)) {
    try {
      const r = JSON.parse(read(score));
      if (r?.licence) return [{ title: "Original score", creator: "Zupona AI Studio", licence: "original", attribution: String(r.licence) }];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * The attribution lines the upload kit's description carries, one per track actually used, deduplicated.
 * A public-domain or CC0 track still says where it came from: the film never plays music it cannot name.
 * @param {{ title?: string, creator?: string, licence?: string, licenceUrl?: string, attribution?: string, sourceUrl?: string }[]} records
 * @returns {string[]}
 */
export function musicAttribution(records) {
  /** @type {string[]} */
  const lines = [];
  const seen = new Set();
  for (const r of records ?? []) {
    if (!r?.title) continue;
    const where = r.sourceUrl ? ` (${r.sourceUrl})` : "";
    const line = String(r.attribution ?? "").trim() || `“${r.title}” by ${r.creator || "unknown"}, ${r.licence || "licensed for use"}${where}`;
    if (seen.has(line.toLowerCase())) continue;
    seen.add(line.toLowerCase());
    lines.push(line);
  }
  return lines;
}

/** @typedef {{ cue: string, brief: string, bpm: number | null }} MusicCue */
/** @typedef {{ cue: string, prompt: string, lengthMs: number, model: string, file: string, title?: string, creator?: string,
 *   licence?: string, licenceUrl?: string, attribution?: string, source?: string, sourceUrl?: string }} MusicRecord */

/**
 * The S4 music plan: rows "| M01 | C1 | 0:00:00–0:00:29 | Tense pulse, low strings; 120 | ... |".
 * The mood column is found by its header ("Mood ..."), else it is the fourth column.
 * @param {string} s4
 * @returns {MusicCue[]}
 */
export function musicPlan(s4) {
  const rows = s4.split("\n").filter((l) => /^\s*\|/.test(l)).map((l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()));
  const header = rows.find((r) => /^cue$/i.test(r[0] ?? "") && r.some((c) => /mood|brief|instrument/i.test(c)));
  const moodAt = header ? header.findIndex((c) => /mood|brief|instrument/i.test(c)) : 3;
  /** @type {Map<string, MusicCue>} */
  const cues = new Map();
  for (const r of rows) {
    if (!/^M\d{2,3}$/.test(r[0] ?? "") || cues.has(r[0])) continue;
    const mood = (r[moodAt] ?? "").replace(/\*\*/g, "").trim();
    const bpm = /(?:;|,)\s*(\d{2,3})\s*(?:bpm)?\s*$/i.exec(mood);
    cues.set(r[0], { cue: r[0], brief: bpm ? mood.slice(0, bpm.index).trim() : mood, bpm: bpm ? Number(bpm[1]) : null });
  }
  return [...cues.values()];
}

/**
 * The prompt for one cue: the brief as written, made safe to lie under a voice.
 * @param {MusicCue} c @param {string} [look]
 */
export function musicPrompt(c, look = "documentary") {
  return [
    `Instrumental film score cue for a ${look === "cinematic" ? "cinematic story" : look === "archive" ? "history documentary" : "documentary"}: ${c.brief}.`,
    c.bpm ? `${c.bpm} BPM.` : "",
    "No vocals, no lyrics, no spoken words. It sits under narration: no busy lead melody in the voice range, steady dynamics, no sudden loud hits except where the brief asks for them, and a clean, natural ending.",
  ].filter(Boolean).join(" ");
}

/**
 * Put one library track in the cue's place: a local file is copied, a URL is downloaded, atomically.
 * @param {LibraryTrack} track @param {string} cue @param {string} outDir @param {typeof fetch} get
 * @returns {Promise<{ file: string } | null>}
 */
async function placeLibraryTrack(track, cue, outDir, get) {
  const ext = (/\.(mp3|wav|m4a|ogg|flac)(?:$|\?)/i.exec(String(track.file ?? track.url ?? ""))?.[1] ?? "mp3").toLowerCase();
  const file = join(outDir, `${cue}.${ext}`);
  try {
    if (track.file && existsSync(track.file)) {
      writeFileSync(file + ".part", readFileSync(track.file));
    } else if (track.url) {
      // W12: a track fetched once is kept in MUSIC_CACHE_DIR (the workflow caches that folder), so a film never
      // waits on the network for a song it has used before; the cache is best effort, never a reason to fail.
      const cacheDir = process.env.MUSIC_CACHE_DIR;
      const cached = cacheDir ? join(cacheDir, `${track.id.replace(/[^\w.-]/g, "_")}.${ext}`) : null;
      if (cached && existsSync(cached)) writeFileSync(file + ".part", readFileSync(cached));
      else {
        const res = await get(track.url);
        if (!res.ok) return null;
        const bytes = Buffer.from(await res.arrayBuffer());
        writeFileSync(file + ".part", bytes);
        if (cached) { try { mkdirSync(cacheDir, { recursive: true }); writeFileSync(cached + ".part", bytes); renameSync(cached + ".part", cached); } catch { /* cache is optional */ } }
      }
    } else return null;
    renameSync(file + ".part", file);
    return { file: `${cue}.${ext}` };
  } catch {
    return null;
  }
}

/**
 * One cue's bed from Freesound, CC0 only (free, and the key #218 already wired): a real recording, searched by
 * the cue's own mood, with its licence and the credit Freesound asks for recorded beside it.
 * @param {MusicCue} cue @param {{ apiKey: string, outDir: string, get: typeof fetch, lengthMs: number, prompt: string }} o
 * @returns {Promise<MusicRecord | null>}
 */
async function composeFreesoundTrack(cue, o) {
  const mood = moodOf(cue.brief);
  const query = `${mood} music`;
  const url = `https://freesound.org/apiv2/search/text/?query=${encodeURIComponent(query)}&filter=${encodeURIComponent('license:"Creative Commons 0" duration:[20 TO 600]')}&fields=id,name,license,duration,previews,username,url&page_size=10&sort=score&token=${encodeURIComponent(o.apiKey)}`;
  try {
    const res = await o.get(url);
    if (!res.ok) return null;
    const data = await res.json();
    const hit = (data?.results ?? []).find((/** @type {any} */ r) => /creative commons 0|cc0/i.test(String(r?.license ?? "")) && r?.previews?.["preview-hq-mp3"]);
    if (!hit) return null;
    const audio = await o.get(String(hit.previews["preview-hq-mp3"]));
    if (!audio.ok) return null;
    const file = `${cue.cue}.mp3`;
    writeFileSync(join(o.outDir, file) + ".part", Buffer.from(await audio.arrayBuffer()));
    renameSync(join(o.outDir, file) + ".part", join(o.outDir, file));
    const sourceUrl = String(hit.url ?? `https://freesound.org/s/${hit.id}/`);
    return {
      cue: cue.cue, prompt: o.prompt, lengthMs: o.lengthMs, model: "freesound-cc0", file,
      title: String(hit.name ?? "").trim(), creator: String(hit.username ?? "freesound contributor"),
      licence: "CC0-1.0", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attribution: `“${String(hit.name ?? "Freesound track").trim()}” by ${hit.username ?? "a Freesound contributor"}, CC0 1.0 (${sourceUrl})`,
      source: "freesound", sourceUrl,
    };
  } catch {
    return null;
  }
}

/**
 * @param {{ cues: MusicCue[], lengths: Record<string, number>, apiKey?: string, outDir: string, look?: string, endpoint?: string, fetch?: typeof fetch, sleep?: (ms: number) => Promise<void>, log?: (line: string) => void,
 *   library?: LibraryTrack[] | any, freesoundKey?: string }} o
 *   lengths: seconds each cue must cover (its longest stretch in the film)
 *   library: the licensed music library, already read (`readMusicLibrary`) or its raw entries
 */
export async function composeMusicKit(o) {
  const get = o.fetch ?? fetch;
  const sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  mkdirSync(o.outDir, { recursive: true });
  const recordFile = join(o.outDir, "music-kit.json");
  /** @type {MusicRecord[]} */
  const records = existsSync(recordFile) ? JSON.parse(readFileSync(recordFile, "utf8")) : [];
  const result = { composed: 0, kept: 0, unused: /** @type {string[]} */ ([]), failed: /** @type {{ cue: string, error: string }[]} */ ([]), library: 0, freesound: 0 };
  // The licensed library, validated once: a track the film cannot credit is never played.
  const library = readMusicLibrary(o.library ?? []).tracks;
  const used = new Set(/** @type {string[]} */ (records.map((r) => r.title).filter(Boolean).map((t) => String(t))));
  for (const c of o.cues) {
    if (["mp3", "wav", "m4a", "ogg", "flac", "aac"].some((x) => existsSync(join(o.outDir, `${c.cue}.${x}`)))) { result.kept += 1; continue; }
    const seconds = o.lengths[c.cue];
    if (!seconds) { result.unused.push(c.cue); continue; }
    const lengthMs = Math.max(MUSIC_MIN_MS, Math.min(MUSIC_MAX_MS, Math.round(seconds * 1000)));
    const prompt = musicPrompt(c, o.look);
    // 1. The licensed library first (a real, emotional score, with its credit recorded).
    const track = library.length ? chooseLibraryTrack(c, library, used) : null;
    if (track) {
      const placed = await placeLibraryTrack(track, c.cue, o.outDir, get);
      if (placed) {
        used.add(track.id);
        records.push({
          cue: c.cue, prompt, lengthMs, model: "library", file: placed.file, title: track.title, creator: track.creator,
          licence: track.licence, licenceUrl: track.licenceUrl, attribution: track.attribution, source: track.source, sourceUrl: track.sourceUrl ?? track.url,
        });
        result.library += 1;
        o.log?.(`${c.cue}: “${track.title}” (${track.licence}) from the library`);
        continue;
      }
      result.failed.push({ cue: c.cue, error: `library track “${track.title}” could not be fetched` });
    }
    // 2. Freesound's CC0 music for this cue's mood (free, and its licence and credit are recorded).
    if (o.freesoundKey) {
      const got = await composeFreesoundTrack(c, { apiKey: o.freesoundKey, outDir: o.outDir, get, lengthMs, prompt });
      if (got) { records.push(got); result.freesound += 1; o.log?.(`${c.cue}: “${got.title}” (CC0) from Freesound`); continue; }
    }
    // 3. ElevenLabs Music, when the owner has set the paid key; without it the synth score stands in.
    if (!o.apiKey) { result.unused.push(c.cue); continue; }
    const body = JSON.stringify({ prompt, music_length_ms: lengthMs, model_id: "music_v1", force_instrumental: true });
    try {
      let res;
      for (let attempt = 0; ; attempt += 1) {
        res = await get(o.endpoint ?? "https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128", { method: "POST", headers: { "xi-api-key": o.apiKey, "content-type": "application/json" }, body });
        if (res.ok || !(res.status === 429 || res.status >= 500) || attempt >= 3) break;
        await sleep(3000 * 2 ** attempt);
      }
      if (!res.ok) throw new Error(`ElevenLabs Music ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const file = join(o.outDir, `${c.cue}.mp3`);
      writeFileSync(file + ".part", Buffer.from(await res.arrayBuffer()));
      renameSync(file + ".part", file);
      records.push({ cue: c.cue, prompt, lengthMs, model: "music_v1", file: `${c.cue}.mp3` });
      result.composed += 1;
      o.log?.(`${c.cue}: ${Math.round(lengthMs / 1000)} s composed`);
    } catch (error) {
      result.failed.push({ cue: c.cue, error: error instanceof Error ? error.message : String(error) });
    }
  }
  writeFileSync(recordFile, JSON.stringify(records, null, 1));
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = /** @type {Record<string, string>} */ ({});
  for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const libraryRef = args.library || process.env.MUSIC_LIBRARY || "";
  const freesoundKey = process.env.FREESOUND_API_KEY;
  if ((!apiKey && !libraryRef && !freesoundKey) || !args.out || !(args.run || (args.api && args.id))) {
    console.error("Usage: node render/music-kit.mjs (--run <folder> | --api <site> --id <film id>) --out music/ [--library <file|url>]\nA score comes from the licensed library (MUSIC_LIBRARY), Freesound's CC0 music (FREESOUND_API_KEY) or ElevenLabs Music (ELEVENLABS_API_KEY, paid).");
    process.exit(2);
  }
  /** The licensed library: a JSON file beside the film, or the R2 manifest's URL. */
  const library = libraryRef
    ? readMusicLibrary(/^https?:/i.test(libraryRef) ? await (await fetch(libraryRef)).json() : JSON.parse(readFileSync(libraryRef, "utf8")))
    : { tracks: [], refused: 0 };
  if (libraryRef) console.log(`music library: ${library.tracks.length} usable track(s)${library.refused ? `, ${library.refused} refused for their licence` : ""}`);
  const from = args.run ? { dir: args.run } : { api: args.api.replace(/\/$/, ""), id: args.id };
  const s4 = await loadRunText(from, "s4.md");
  if (!s4) { console.error("No s4.md in this run."); process.exit(1); }
  const { lookFor } = await import("../engine/src/formats.mjs");
  const film = JSON.parse((await loadRunText(from, "film.json")) ?? (await loadRunText(from, "run.json")) ?? "{}");
  const timeline = buildTimeline({ chapters: await loadRunFiles(from) });
  /** @type {Record<string, number>} */
  const lengths = {};
  for (const m of timeline.music) lengths[m.cue] = Math.max(lengths[m.cue] ?? 0, m.end - m.start);
  const r = await composeMusicKit({ cues: musicPlan(s4), lengths, apiKey, library: library.tracks, freesoundKey, outDir: args.out, look: lookFor(film.formatId ?? film.film?.formatId), log: (l) => console.log(l) });
  console.log(JSON.stringify(r, null, 1));
  // The description's credit lines, from the tracks that actually played.
  const credits = musicAttribution([...(r.library || r.freesound ? JSON.parse(readFileSync(join(args.out, "music-kit.json"), "utf8")) : [])]);
  if (credits.length) console.log(`\nMusic attribution (goes in the upload kit's description):\n${credits.map((c) => `- ${c}`).join("\n")}`);
  if (r.failed.length) process.exit(1);
}
