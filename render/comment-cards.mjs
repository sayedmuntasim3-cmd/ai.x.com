/**
 * Viewers on screen: a real YouTube comment about the film's subject, shown as a comment card over the lines about how
 * people saw it (blame, memory, the families, "should have"). Documentary channels quote viewers this way; the owner asked
 * for it on 21 Dec ("screenshot the comment from that channel and run it here"). Rules kept here:
 *  - the commenter is a private person: their name and picture are never fetched or shown (two grey blocks stand in);
 *  - only the words, the like count, the age and the video's title are shown, and the card names where it was said;
 *  - no link, no @mention, no profanity, nothing under COMMENT.minLikes, at most COMMENT.max cards a film.
 * YouTube Data API v3 (YOUTUBE_API_KEY): one search and a few comment lists, inside the free daily quota. With no key, or
 * when YouTube answers with an error, the film keeps its pictures. The cards go to run/own/ through placement.json, like
 * every own picture (render/own-place.mjs). Run: node render/comment-cards.mjs --run run --pictures run/own [--topic T]
 * The step is off unless ZUPONA_VIEWER_COMMENTS=on (31 Dec 2026): a viewer's words carry no licence and read as a source.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { subjectOf } from "../engine/src/picture-ladder.mjs";
import { PLACEMENT_FILE, planShots } from "./own-place.mjs";

export const COMMENT = Object.freeze({ max: 2, minLikes: 25, minChars: 40, maxChars: 240, spacingSeconds: 120, fromShare: 0.35, videos: 6, perVideo: 60 });

/** How a comment card's licence starts: the mark that tells the later steps it is drawn, not a photograph. */
export const COMMENT_LICENCE = "Quoted for commentary:";
/** @param {any} v a shot of the plan or timeline */
export const isCommentCard = (v) => String(v?.licence ?? "").startsWith(COMMENT_LICENCE);

/** Lines about how people saw it: where a viewer's words belong. */
const REACTION = /\b(people|families|family|residents|survivors?|victims?|town|community|public|blam\w*|fault|remember\w*|never forg\w*|still|today|warn\w*|ignor\w*|should have|could have|lesson\w*|anger|grief|mourn\w*|why)\b/i;
const BAD = /\b(fuck\w*|shit\w*|bitch\w*|nigg\w*|fag\w*|retard\w*|cunt\w*|kill yourself|whore)\b/i;
const STOP = new Set("the a an and or but of to in on at for with from by as is are was were be been it its this that these those they them their there here what which who how all any some can could would should will just about into over than then when where while very more most also only even still were had has have not no so if out up down off our your you his her she him we i me my".split(" "));
/** @param {string} t */
const words = (t) => String(t ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w));

/**
 * The comments fit to quote: plain English words about the subject, liked enough, with no link, mention or abuse.
 * @param {{ text: string, likes: number, published?: string, video?: { id: string, title: string } }[]} list
 * @param {string} subject
 */
export function quotable(list, subject) {
  const want = new Set(words(subject));
  const seen = new Set();
  return list.filter((c) => {
    const t = String(c.text ?? "").replace(/\s+/g, " ").trim();
    const key = t.toLowerCase().slice(0, 60);
    if (seen.has(key)) return false;
    seen.add(key);
    if (t.length < COMMENT.minChars || t.length > COMMENT.maxChars) return false;
    if (/https?:|www\.|@\w|#\w|\d{1,2}:\d{2}/.test(t) || BAD.test(t)) return false; // a link, a mention, a hashtag, a timestamp
    if (/[^\x20-\x7E\u2018\u2019\u201C\u201D\u2014\u2013\u2026]/.test(t)) return false; // emoji and other scripts do not draw
    if (Number(c.likes) < COMMENT.minLikes) return false;
    return words(t).some((w) => want.has(w)) || /\b(dam|bridge|disaster|collapse|engineer\w*|flood\w*|failure|warn\w*)\b/i.test(t);
  }).map((c) => ({ ...c, text: String(c.text).replace(/\s+/g, " ").trim() })).sort((a, b) => b.likes - a.likes);
}

/**
 * Which shots get a comment: reaction lines from the last part of the film, far apart, each with the comment that shares
 * the most words with it (the most liked on a tie).
 * @param {{ id: string, text: string, start: number, end: number }[]} shots
 * @param {ReturnType<typeof quotable>} comments
 * @param {{ taken?: Set<string>, duration?: number }} [o]
 */
export function chooseComments(shots, comments, o = {}) {
  const end = o.duration ?? Math.max(0, ...shots.map((s) => s.end));
  const from = end * COMMENT.fromShare;
  const out = [];
  const used = new Set();
  const lines = shots.filter((s) => s.start >= from && !o.taken?.has(s.id) && REACTION.test(s.text) && s.end - s.start >= 3);
  for (const s of lines) {
    if (out.length >= COMMENT.max) break;
    if (out.some((x) => Math.abs(x.shot.start - s.start) < COMMENT.spacingSeconds)) continue;
    const said = new Set(words(s.text));
    const best = comments.filter((c) => !used.has(c.text)).map((c) => ({ c, shared: words(c.text).filter((w) => said.has(w)).length })).sort((a, b) => b.shared - a.shared || b.c.likes - a.c.likes)[0];
    if (!best) break;
    used.add(best.c.text);
    out.push({ shot: s, comment: best.c, shared: best.shared });
  }
  return out;
}

/** "12K", "1.4M", "312". @param {number} n */
export function likesLabel(n) {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace(/\.0$/, "")}K`;
  return String(v);
}

/** "3 years ago", "5 months ago". @param {string | undefined} iso @param {Date} [now] */
export function ago(iso, now = new Date()) {
  const t = Date.parse(String(iso ?? ""));
  if (!Number.isFinite(t)) return "";
  const days = Math.max(0, (now.getTime() - t) / 86_400_000);
  if (days >= 365) { const y = Math.floor(days / 365); return `${y} year${y > 1 ? "s" : ""} ago`; }
  if (days >= 30) { const m = Math.floor(days / 30); return `${m} month${m > 1 ? "s" : ""} ago`; }
  const d = Math.max(1, Math.floor(days));
  return `${d} day${d > 1 ? "s" : ""} ago`;
}

/** Lines of at most `width` characters, at most `max` lines (the last one ends in "..." when cut). @param {string} t @param {number} width @param {number} max */
export function commentLines(t, width = 46, max = 5) {
  const out = [];
  let line = "";
  for (const w of String(t).split(/\s+/).filter(Boolean)) {
    if ((line ? `${line} ${w}` : w).length > width && line) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  if (out.length > max) { out.length = max; out[max - 1] = `${out[max - 1].replace(/\s+\S*$/, "")}...`; }
  return out;
}

/** @param {string} bin @param {string[]} args */
function run(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok(undefined) : fail(new Error(err.slice(-300)))));
  });
}

const FONT = ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/TTF/DejaVuSans.ttf"].find((f) => existsSync(f)) ?? "";
const BOLD = ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf"].find((f) => existsSync(f)) ?? FONT;

/**
 * The card, 1920x1080: YouTube's dark page, two grey blocks where the commenter's picture and name would be,
 * the comment's own words, its age and likes, and under it the video it was left on.
 * @param {{ out: string, comment: { text: string, likes: number, published?: string, video?: { title: string } }, dir: string, id: string }} o
 */
export async function drawCard(o) {
  const W = 1920, H = 1080, x0 = 330, y0 = 300;
  const lines = commentLines(o.comment.text);
  const txt = (/** @type {string} */ name, /** @type {string} */ body) => { const f = join(o.dir, `${o.id}.${name}.txt`); writeFileSync(f, body); return f.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'"); };
  const font = (/** @type {string} */ f) => (f ? `:fontfile='${f}'` : "");
  const meta = `${ago(o.comment.published)}`;
  const filters = [
    `drawbox=x=${x0 - 50}:y=${y0 - 60}:w=${W - 2 * x0 + 100}:h=${130 + lines.length * 62 + 150}:color=0x212121@1:t=fill`,
    // the commenter's picture: a plain grey block, never their face
    `drawbox=x=${x0}:y=${y0}:w=88:h=88:color=0x5f6368@1:t=fill`,
    // the commenter's name: a grey bar, never the name
    `drawbox=x=${x0 + 120}:y=${y0 + 8}:w=230:h=30:color=0x5f6368@1:t=fill`,
    `drawtext=textfile='${txt("meta", meta)}':x=${x0 + 370}:y=${y0 + 10}:fontsize=30:fontcolor=0xaaaaaa${font(FONT)}`,
    ...lines.map((l, i) => `drawtext=textfile='${txt(`l${i}`, l)}':x=${x0 + 120}:y=${y0 + 70 + i * 62}:fontsize=44:fontcolor=0xf1f1f1${font(FONT)}`),
    `drawtext=textfile='${txt("likes", `\u25B2 ${likesLabel(o.comment.likes)}`)}':x=${x0 + 120}:y=${y0 + 100 + lines.length * 62}:fontsize=34:fontcolor=0xaaaaaa${font(BOLD)}`,
    `drawtext=textfile='${txt("src", `A viewer's comment on YouTube${o.comment.video?.title ? `, under "${o.comment.video.title.slice(0, 60)}"` : ""}`)}':x=${x0}:y=${H - 140}:fontsize=28:fontcolor=0x8a8a8a${font(FONT)}`,
  ];
  const chain = `color=c=0x0f0f0f:s=${W}x${H}:d=1,format=rgb24,${filters.join(",")}`;
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", chain, "-frames:v", "1", o.out]);
}

/** @param {string} url @param {number} [ms] */
async function getJson(url, ms = 30_000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * Comments under the subject's most relevant videos.
 * @param {string} subject @param {string} key @param {(u: string) => Promise<any>} [get]
 */
export async function findComments(subject, key, get = (u) => getJson(u)) {
  const api = "https://www.googleapis.com/youtube/v3";
  const search = await get(`${api}/search?part=snippet&type=video&order=relevance&maxResults=${COMMENT.videos}&q=${encodeURIComponent(subject)}&key=${encodeURIComponent(key)}`);
  const videos = (search?.items ?? []).map((/** @type {any} */ i) => ({ id: String(i?.id?.videoId ?? ""), title: String(i?.snippet?.title ?? "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&") })).filter((v) => v.id);
  const out = [];
  for (const v of videos) {
    try {
      const page = await get(`${api}/commentThreads?part=snippet&order=relevance&textFormat=plainText&maxResults=${COMMENT.perVideo}&videoId=${encodeURIComponent(v.id)}&key=${encodeURIComponent(key)}`);
      for (const t of page?.items ?? []) {
        const s = t?.snippet?.topLevelComment?.snippet ?? {};
        out.push({ text: String(s.textDisplay ?? s.textOriginal ?? ""), likes: Number(s.likeCount) || 0, published: String(s.publishedAt ?? ""), video: v });
      }
    } catch { /* comments off on this video: the next one */ }
  }
  return out;
}

/** The whole step. @param {{ dir: string, plan: any, words: any[], topic?: string, key?: string, log?: (s: string) => void }} o */
export async function commentCards(o) {
  const log = o.log ?? (() => {});
  if (!o.key) { log("comment cards: no YOUTUBE_API_KEY, none made"); return { placed: [] }; }
  const shots = planShots(o.plan, o.words);
  const subject = subjectOf(String(o.topic ?? ""), (o.words ?? []).map((w) => w.text).join(" "));
  if (!shots.length || !subject) { log(`comment cards: nothing to quote (shots ${shots.length}, subject "${subject}")`); return { placed: [] }; }
  const all = await findComments(subject, o.key).catch((e) => { log(`comment cards: YouTube refused (${String(e?.message ?? e).slice(0, 100)})`); return []; });
  const good = quotable(all, subject);
  mkdirSync(o.dir, { recursive: true });
  const placementFile = join(o.dir, PLACEMENT_FILE);
  const placement = existsSync(placementFile) ? JSON.parse(readFileSync(placementFile, "utf8")) : { placed: [] };
  const taken = new Set((placement.placed ?? []).map((/** @type {any} */ p) => p.shotId));
  const chosen = chooseComments(shots, good, { taken });
  const placed = [];
  for (const c of chosen) {
    const file = `comment-${c.shot.id}.png`;
    try { await drawCard({ out: join(o.dir, file), comment: c.comment, dir: o.dir, id: `comment-${c.shot.id}` }); } catch (e) { log(`comment cards: ${c.shot.id} not drawn (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)})`); continue; }
    placed.push({ shotId: c.shot.id, file, kind: "image", score: c.shared, sourcePageUrl: `https://www.youtube.com/watch?v=${c.comment.video?.id ?? ""}`, licence: `${COMMENT_LICENCE} a viewer's YouTube comment (name and picture hidden) under "${c.comment.video?.title ?? ""}", https://www.youtube.com/watch?v=${c.comment.video?.id ?? ""}` });
    log(`comment cards: ${c.shot.id} quotes a comment (${likesLabel(c.comment.likes)} likes) over "${c.shot.text.slice(0, 70)}"`);
  }
  if (placed.length) writeFileSync(placementFile, JSON.stringify({ ...placement, placed: [...(placement.placed ?? []), ...placed] }, null, 1));
  log(`comment cards: ${placed.length} on screen from ${good.length} quotable of ${all.length} comment(s) for "${subject}"`);
  return { placed };
}

async function main() {
  /** @type {Record<string, any>} */
  const a = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) if (argv[i].startsWith("--")) a[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
  if (typeof a.run !== "string" || typeof a.pictures !== "string") { console.error("Usage: node render/comment-cards.mjs --run run --pictures run/own [--topic T]"); process.exit(2); }
  // Off since 31 Dec 2026: a viewer's words are theirs, with no licence, and on screen they read as a source. ZUPONA_VIEWER_COMMENTS=on brings the card back.
  if (process.env.ZUPONA_VIEWER_COMMENTS !== "on") { console.log("comment cards: off (a viewer's comment carries no licence); the film keeps its pictures."); return; }
  const readJson = (/** @type {string} */ f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
  await commentCards({ dir: a.pictures, plan: readJson(join(a.run, "shots.json")), words: readJson(join(a.run, "words.json"))?.words ?? [], topic: typeof a.topic === "string" ? a.topic : "", key: process.env.YOUTUBE_API_KEY ?? "", log: (s) => console.log(s) });
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`comment cards: stopped (${e instanceof Error ? e.message : String(e)}); the film keeps its pictures.`); });
