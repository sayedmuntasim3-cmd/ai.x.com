/**
 * Moving footage for a topic nobody hand-picked a clip for (engine/src/topic-clips.mjs): the videos the bank's own finders
 * brought (scripts/build-bank.mjs) are cut at their scene changes, and our own eyes (OpenCLIP, render/asset-rank/rank.py)
 * keep only the shots that show the place or the event: no title card, talking head, office, cartoon or model. What it keeps
 * are rows like a hand clip's ({excerptAt, excerptSeconds}); fetchExcerpt cuts them. This step finds nothing itself.
 */
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { EVENT_CLIP_SECONDS, MIN_EVENT_VIDEO_HEIGHT, MOMENT_PREFIX } from "../engine/src/topic-banks.mjs";
import { detectSceneCuts } from "../render/clip-probe.mjs";
import { broadcasterMark, burnedText } from "../render/clip-logo.mjs";
import { readFile, writeFile } from "node:fs/promises";

const run = promisify(execFile);

export const MOMENT_LIMITS = Object.freeze({ videos: 8, perVideo: 6, perTopic: 16, looked: 40, span: 900, ms: 10 * 60_000 });

const WIDE = ["rescue workers at a disaster site", "ruins and wreckage after a disaster", "an aerial view of a river and a city", "a damaged street after a disaster"];
const KINDS = Object.freeze([
  [/bridge/i, ["a collapsed bridge", "a bridge over a river", "twisted bridge wreckage in the water"]],
  [/\bdam\b/i, ["a dam", "a broken dam", "water pouring through a dam"]],
  [/flood/i, ["a flooded town", "flood water and debris"]],
  [/fire|explosion|rig|blowout/i, ["a large fire with black smoke", "firefighters fighting a fire"]],
  [/tunnel|mine/i, ["a tunnel", "rescuers at a mine entrance"]],
  [/ship|ferry|tanker|sink/i, ["a ship at sea", "a sinking ship"]],
  [/building|tower|hotel|walkway|collapse/i, ["a collapsed building", "a large building"]],
]);
/** What a shot of an event film is when it is not the event. */
export const NOT_THE_EVENT = Object.freeze([
  "a title card with large text", "white text on a black background", "a black screen", "a page of text or a document", "a person talking to the camera in an interview",
  "a close-up of a face", "a news anchor in a television studio", "a speaker at a podium", "people sitting in a meeting room",
  "a cartoon or animation", "a computer generated diagram or map", "a scale model in a museum", "an office interior", "a logo on a plain background",
]);

/** The pictures this topic's footage should look like. @param {any} topic */
export function momentTexts(topic) {
  const about = [topic?.title, ...(topic?.things ?? [])].join(" ");
  const kinds = KINDS.filter(([re]) => re.test(about)).flatMap(([, texts]) => texts);
  return [...new Set([...kinds, ...(topic?.things ?? []).map((/** @type {string} */ t) => `a photo of ${t}`), ...WIDE])];
}

/** One frame shows the event when its best "is" text beats its best "is not". @param {number[]} sim @param {number} wanted how many of the leading texts are "is" */
export function frameShows(sim, wanted) {
  if (!sim?.length) return false;
  const is = Math.max(...sim.slice(0, wanted)), not = Math.max(...sim.slice(wanted));
  return is >= 0.2 && is > not + 0.01;
}

/** The shots between the scene cuts that a clip fits in, spread over the whole film. @param {number[]} cuts @param {number} duration */
export function shotsBetween(cuts, duration, max = MOMENT_LIMITS.looked) {
  const marks = [0, ...cuts.filter((t) => t > 0 && t < duration).sort((a, b) => a - b), duration];
  /** @type {{ at: number, seconds: number }[]} */
  const shots = [];
  for (let i = 0; i + 1 < marks.length; i += 1) {
    // A long take gives a moment every 20 s.
    for (let at = marks[i] + 0.3; at + 4 <= marks[i + 1] - 0.2; at += 20) shots.push({ at: Math.round(at * 10) / 10, seconds: Math.floor(Math.min(EVENT_CLIP_SECONDS, marks[i + 1] - 0.2 - at) * 10) / 10 });
  }
  if (shots.length <= max) return shots;
  return Array.from({ length: max }, (_, i) => shots[Math.floor((i * shots.length) / max)]);
}

/** The words on each frame, by render/read-text.py. @param {string[]} files @param {string} dir */
export async function readWords(files, dir) {
  const req = join(dir, "words.json"), ans = join(dir, "words.answer.json");
  await writeFile(req, JSON.stringify({ files }));
  await run(process.env.ZUPONA_PYTHON || "python3", [join("render", "read-text.py"), req, ans], { timeout: 600_000, maxBuffer: 16 * 1024 * 1024 });
  return JSON.parse(await readFile(ans, "utf8"));
}

/**
 * A bridge or dam rebuilt after the event must never pass for the one that fell: a film whose record names neither the failure
 * nor the event's year is labelled as a later view (the topic's `later` names it: "the 1950 bridge").
 * @param {any} topic @param {any} video
 */
export function laterView(topic, video) {
  if (!topic?.later) return null;
  const title = String(video?.title ?? ""), made = Number(video?.year) || 0;
  // A film made long after the event shows what stands there today, whatever its description retells.
  const today = made > Number(topic.later.year) + 5;
  if (new RegExp(`\\b(collaps\\w*|fail\\w*|disaster|fell|falls|destr\\w*|galloping|${topic.year})\\b`, "i").test(title)) return null;
  const name = today ? `the bridges there today (${made})` : topic.later.name;
  return { title: `${name}: ${title}`, caption: `${name}, not the ${topic.year} one.`, year: String(today ? made : topic.later.year), bankTrusted: false };
}

/**
 * @param {any} topic @param {any[]} videos footage candidates, best first @param {string} dir
 * @param {{ source: (url: string) => Promise<string>, size: (file: string) => Promise<{ height: number | null, duration: number }>,
 *   sims: (items: { id: string, file: string }[], texts: string[]) => Promise<Record<string, number[]>>,
 *   cuts?: (file: string, span: number) => Promise<number[]>, frame?: (file: string, at: number, out: string, width?: number) => Promise<void>,
 *   read?: (files: string[], dir: string) => Promise<Record<string, any[]>>,
 *   limits?: Partial<typeof MOMENT_LIMITS>, log?: (s: string) => void, until?: number }} o
 * @returns {Promise<any[]>} one row per moment kept
 */
export async function momentsFromVideos(topic, videos, dir, o) {
  const limits = { ...MOMENT_LIMITS, ...o.limits };
  const until = Math.min(o.until ?? Infinity, Date.now() + limits.ms);
  const log = o.log ?? console.log;
  const cuts = o.cuts ?? ((file, span) => detectSceneCuts({ file, span, exec: (bin, args) => run(bin, args, { timeout: 240_000, maxBuffer: 16 * 1024 * 1024 }) }));
  const frame = o.frame ?? (async (file, at, out, width = 336) => { await run(process.env.FFMPEG_PATH || "ffmpeg", ["-v", "error", "-y", "-ss", String(at), "-i", file, "-frames:v", "1", "-vf", `scale=${width}:-2`, out], { timeout: 60_000 }); });
  const read = o.read ?? readWords;
  const is = momentTexts(topic);
  /** @type {any[]} */
  const kept = [];
  let opened = 0;
  for (const [v, video] of videos.entries()) {
    if (opened >= limits.videos || kept.length >= limits.perTopic || Date.now() > until) break;
    let file = "", url = "";
    for (const candidate of [video.fileUrl, ...(video.fileCandidates ?? [])].filter(Boolean).slice(0, 2)) {
      try { file = await o.source(String(candidate)); url = String(candidate); break; } catch (error) { log(`    moments: ${video.id}: ${error instanceof Error ? error.message : error}`); }
    }
    if (!file) continue;
    opened += 1;
    const size = await o.size(file).catch(() => null);
    if (!size?.height || size.height < MIN_EVENT_VIDEO_HEIGHT) { log(`    moments: ${video.id}: ${size?.height ?? "no"} lines, under ${MIN_EVENT_VIDEO_HEIGHT}`); continue; }
    const span = Math.min(limits.span, size.duration);
    const shots = shotsBetween(await cuts(file, span), span, limits.looked);
    /** @type {{ id: string, file: string }[]} */
    const items = [];
    for (const [s, shot] of shots.entries()) {
      for (const [j, at] of [shot.at, shot.at + shot.seconds / 2, shot.at + shot.seconds - 0.1].entries()) {
        const out = join(dir, `frame-${v}-${s}-${j}.jpg`);
        try { await frame(file, at, out); items.push({ id: `${s}-${j}`, file: out }); } catch { /* a frame that cannot be read refuses its shot */ }
      }
    }
    if (!items.length) continue;
    const sim = await o.sims(items, [...is, ...NOT_THE_EVENT]);
    let good = shots.map((shot, s) => ({ shot, score: [0, 1, 2].every((j) => frameShows(sim[`${s}-${j}`], is.length)) })).filter((x) => x.score).map((x) => x.shot);
    log(`    moments: ${video.id}: ${good.length} of ${shots.length} shots show it`);
    const room = Math.min(limits.perVideo, limits.perTopic - kept.length);
    const spread = (/** @type {typeof good} */ list, /** @type {number} */ n) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]));
    // Reading is slow (about a second a frame), so only as many shots as could be kept, and a few spares, are read.
    good = spread(good, room + 4);
    // No station name, TV logo or news banner in the picture (the owner's rule: no logo in a film).
    if (good.length) {
      try {
        const files = [];
        for (const [g, shot] of good.entries()) {
          for (let j = 0; j < 4; j += 1) {
            const out = join(dir, `words-${v}-${g}-${j}.jpg`);
            await frame(file, shot.at + 0.1 + (j * (shot.seconds - 0.2)) / 3, out, 960);
            files.push(out);
          }
        }
        const words = await read(files, dir);
        const marked = good.map((_, g) => burnedText(files.slice(g * 4, g * 4 + 4).map((f) => words[f] ?? [])));
        const names = [...new Set(marked.filter(Boolean))];
        if (names.length) log(`    moments: ${video.id}: ${marked.filter(Boolean).length} shots refused for words in the picture (${names.slice(0, 4).join(", ")})`);
        // A television film goes out whole: the faint "Breaking News" on the I-35W dust shot was read by nothing.
        good = names.some(broadcasterMark) ? [] : good.filter((_, g) => !marked[g]);
      } catch (error) {
        // Unread is not clean: only a public body's or public-domain film goes in without the reader.
        log(`    moments: ${video.id}: the words could not be read (${error instanceof Error ? error.message.slice(0, 120) : error})`);
        if (video.licence === "QUOTED") good = [];
      }
    }
    good = spread(good, room);
    for (const shot of good) {
      const n = kept.length + 1;
      kept.push({ ...video, id: `${MOMENT_PREFIX}${video.id}-${Math.round(shot.at)}`, title: `${video.title} (${n})`, kind: "footage", fileUrl: url, fileCandidates: [], excerptAt: shot.at, excerptSeconds: shot.seconds, sourceUrl: `${video.sourceUrl}#t=${shot.at}`, bankTrusted: true, needsEyes: undefined, ...laterView(topic, video) });
    }
  }
  return kept;
}
