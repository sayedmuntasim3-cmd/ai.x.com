/**
 * What do viewers of the big narrated documentary channels say about the VOICE? Reads public comments that mention the
 * voice or the narration (YouTube Data API v3, 1 unit a request, about 130 units a run) and counts the words used.
 * Prints counts and short quotes only: no names, no ids of commenters, nothing is stored.
 * Run: YOUTUBE_API_KEY=... node local/research/voice-comments.mjs
 */
import { readFileSync } from "node:fs";

const KEY = process.env.YOUTUBE_API_KEY;
if (!KEY) { console.error("No YOUTUBE_API_KEY."); process.exit(1); }
const CHANNELS = ["Fascinating Horror", "Plainly Difficult", "Practical Engineering", "Disaster Breakdown", "Real Engineering", "The B1M", "Mustard", "LEMMiNO", "ColdFusion", "Mark Felton Productions", "New Mind", "toldinstone", "Wendover Productions", "The Infographics Show", "Economics Explained", "RealLifeLore"];
const PER_CHANNEL = 4;
const TERMS = ["voice", "narrator"];
const PRAISE = { calm: /\b(calm|calming|soothing|relax\w*|gentle|soft)\b/i, deep: /\b(deep|low|baritone|bass)\b/i, warm: /\b(warm|friendly|comforting|kind)\b/i, clear: /\b(clear|clearly|articulate|enunciat\w*|diction|crisp)\b/i, respectful: /\b(respect\w*|dignif\w*|sensitiv\w*|sombre|somber|serious)\b/i, storyteller: /\b(story\s?tell\w*|engaging|captivat\w*|gripping)\b/i, accent: /\b(accent|british|irish|australian|american)\b/i, sleep: /\b(sleep|asleep|bed)\b/i, human: /\b(real (person|human|voice)|human (voice|narrat\w*)|not (an? )?ai|no ai|actual (person|human))\b/i };
const COMPLAINT = { ai: /\b(ai|a\.i\.|robot\w*|text.to.speech|tts|synthetic)\b/i, monotone: /\b(monoton\w*|flat|boring|bland)\b/i, fast: /\b(too fast|slow down|rush\w*)\b/i, slow: /\b(too slow|1\.25x?|1\.5x?|speed (it )?up)\b/i, annoying: /\b(annoying|irritating|grating|can'?t stand|unbearable|hate)\b/i, music: /\b(music (is )?too loud|music.{0,20}(loud|drown))/i };

const videos = JSON.parse(readFileSync("docs/research/data/engineering-reference-videos.json", "utf8"));
/** @param {string} id @param {string} term */
async function comments(id, term) {
  const u = `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&textFormat=plainText&maxResults=100&videoId=${id}&searchTerms=${encodeURIComponent(term)}&key=${KEY}`;
  const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) return { error: `${r.status} ${(await r.json().catch(() => null))?.error?.errors?.[0]?.reason ?? ""} ${id}`, items: [] };
  const j = await r.json();
  return { items: (j.items ?? []).map((/** @type {any} */ i) => ({ id: i.id, text: i.snippet.topLevelComment.snippet.textDisplay.replace(/\s+/g, " "), likes: i.snippet.topLevelComment.snippet.likeCount })) };
}
const rows = await Promise.all(CHANNELS.map(async (ch) => {
  const pick = videos.filter((/** @type {any} */ v) => v.channel === ch).sort((/** @type {any} */ a, /** @type {any} */ b) => b.views - a.views).slice(0, PER_CHANNEL);
  const got = await Promise.all(pick.flatMap((/** @type {any} */ v) => TERMS.map((t) => comments(v.id, t))));
  const seen = new Map();
  for (const g of got) for (const c of g.items) seen.set(c.id, c);
  // Only comments about the narrator's voice, not "the voice of the pilot".
  const about = [...seen.values()].filter((c) => c.text.length < 600 && /\b(your|his|her|the|this|narrat\w*)\b.{0,25}\b(voice|narrat\w*|voice.?over)\b/i.test(c.text));
  const count = (/** @type {Record<string, RegExp>} */ set) => Object.fromEntries(Object.entries(set).map(([k, re]) => [k, about.filter((c) => re.test(c.text)).length]));
  return { ch, errors: got.filter((g) => g.error).map((g) => g.error), videos: pick.length, views: pick.reduce((/** @type {number} */ s, /** @type {any} */ v) => s + v.views, 0), about, praise: count(PRAISE), complaint: count(COMPLAINT) };
}));
const total = (/** @type {"praise"|"complaint"} */ k) => rows.reduce((/** @type {Record<string, number>} */ s, r) => { for (const [w, n] of Object.entries(r[k])) s[w] = (s[w] ?? 0) + n; return s; }, {});
for (const r of rows) {
  console.log(`\n## ${r.ch} | ${r.videos} videos, ${r.views} views, ${r.about.length} voice comments ${r.errors.length ? "errors " + r.errors : ""}`);
  console.log("praise", JSON.stringify(r.praise), "complaint", JSON.stringify(r.complaint));
  for (const c of r.about.sort((a, b) => b.likes - a.likes).slice(0, 7)) console.log(`  [${c.likes}] ${c.text.slice(0, 230)}`);
}
console.log(`\nTOTAL ${rows.reduce((s, r) => s + r.about.length, 0)} comments\npraise ${JSON.stringify(total("praise"))}\ncomplaint ${JSON.stringify(total("complaint"))}`);
