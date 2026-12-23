/**
 * Cold open on the disaster itself (winning edge 5, /mnt research WINNING-EDGES.md: "the 5 best hooks all open on the
 * climax"; only 31% of the niche's winners do). The first picture shot of the film shows the film's own REAL footage of the
 * failure (the collapse, the breach, the flood), taken from the later shot that tells that moment, a few seconds before the
 * window that shot plays, so the moment is teased, not repeated. Only real archive footage (an archive host, a moving clip)
 * may open the film this way; with none, nothing changes. Pure (browser + Node).
 */
import { wearRecord } from "./credit-chips.mjs";
import { ARCHIVE_HOSTS } from "./frame-judge.mjs";
import { MOMENT } from "./moments.mjs";

export const COLD_OPEN = Object.freeze({ withinSeconds: 8, minClimaxAt: 60, leadSeconds: 3, minLeadIn: 20 });

/** Words that say the disaster happens now (not its causes or the inquiry). */
export const CLIMAX = /\b(collaps\w*|burst\w*|breach\w*|broke|gave way|failed|failure|explo\w*|crash\w*|flood\w*|wall of water|torrent\w*|swept|sank|sinking|engulf\w*|destroy\w*|tore|fell|crumbl\w*|wash\w* away)\b/gi;

/** A moving shot of real archive footage. @param {any} v */
export function realFootage(v) {
  return Boolean(v && v.type === "clip" && v.url && !v.still && !v.ai && !v.illustration && (ARCHIVE_HOSTS.test(String(v.sourcePageUrl ?? "")) || ARCHIVE_HOSTS.test(String(v.url))));
}

/** A record that names the failure but shows something else about it. */
const NOT_THE_EVENT = /\b(memorial|museum|monument|marker|plaque|map|portrait|anniversary|diagram|model)\b/i;

/**
 * A real archive photograph whose OWN record names the failure ("Breach of Teton Dam"). The line under it is not proof:
 * a portrait can stand under "the dam collapsed". @param {any} v
 */
export function failurePhoto(v) {
  const record = String(v?.sourceTitle ?? "");
  return Boolean(v && v.type === "clip" && v.url && v.still && !v.ai && !v.illustration && (ARCHIVE_HOSTS.test(String(v.sourcePageUrl ?? "")) || ARCHIVE_HOSTS.test(String(v.url))) && record.match(CLIMAX) && !NOT_THE_EVENT.test(record));
}

/**
 * @param {any[]} video the timeline's shots
 * With the event's own moments (run/moments.json, 22 Dec 2026) the film opens on them: the surest moving one in the very
 * first second, even over a card (the captions keep its words), and the next ones over the weak pictures of the
 * first 12 s. Without them the older rule below runs.
 * @param {{ moments?: any, narrationAt?: (a: number, b: number) => string, withinSeconds?: number, minClimaxAt?: number }} [o]
 * @returns {{ video: any[], change: { id: string, from: string | null, climax: string, at: number, sourceIn: number, moments?: any[] } | null, why: string }}
 */
export function coldOpen(video, o = {}) {
  const within = o.withinSeconds ?? COLD_OPEN.withinSeconds, after = o.minClimaxAt ?? COLD_OPEN.minClimaxAt;
  const out = (video ?? []).map((v) => ({ ...v }));
  const opened = openOnMoments(out, o.moments);
  if (opened.length) return { video: out, change: { id: opened[0].id, from: opened[0].from, climax: opened[0].moment, at: opened[0].at ?? 0, sourceIn: opened[0].sourceIn, moments: opened }, why: "" };
  const said = (/** @type {any} */ v) => (o.narrationAt ? o.narrationAt(Number(v.start), Number(v.end)) : "") || String(v.brief ?? "");
  const climaxes = out.filter((v) => realFootage(v) && Number(v.start) >= after)
    .map((v) => ({ v, hits: (said(v).match(CLIMAX) ?? []).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || (Number(b.v.relevance) || 0) - (Number(a.v.relevance) || 0));
  // No moving footage: a real photograph of the failure still shows it in the first seconds, on any topic.
  if (!climaxes.length) return openOnPhoto(out, within, said);
  const opener = out.find((v) => Number(v.start) < within && v.type === "clip" && v.url && !v.coldOpen);
  if (!opener) return { video: out, change: null, why: `no picture shot in the first ${within} s` };
  if (realFootage(opener) && CLIMAX.test(said(opener))) { CLIMAX.lastIndex = 0; return { video: out, change: null, why: "the film already opens on real footage of the moment" }; }
  CLIMAX.lastIndex = 0;
  const c = climaxes[0].v;
  const need = Number(opener.end) - Number(opener.start);
  // Just before the climax shot's own window; when that would fall into the clip's opening (an archive film's title cards, run
  // 50656075581: "from 0 s into the clip"), the climax window itself: the same footage, ten minutes apart, as a flash-forward.
  const before = Math.round((Number(c.sourceIn ?? 0) - need - COLD_OPEN.leadSeconds) * 100) / 100;
  const sourceIn = before >= COLD_OPEN.minLeadIn ? before : Math.max(0, Number(c.sourceIn ?? 0));
  const from = opener.url ?? null;
  for (const k of ["still", "move", "focus", "frame", "highlight", "shotType", "relevance", "held"]) delete opener[k];
  Object.assign(opener, { url: c.url, sourcePageUrl: c.sourcePageUrl, licence: c.licence, sourceTitle: c.sourceTitle ?? "", sourceIn, motion: "none", coldOpen: true });
  return { video: out, change: { id: String(opener.id), from, climax: String(c.id), at: Number(c.start), sourceIn }, why: "" };
}

/**
 * @param {any[]} out @param {number} within @param {(v: any) => string} said
 * @returns {ReturnType<typeof coldOpen>}
 */
function openOnPhoto(out, within, said) {
  const none = { video: out, change: null, why: "no real footage or photograph of the disaster moment in the film" };
  // "Breach of the dam" before "the flood": the failure itself before what it left behind.
  const itself = (/** @type {any} */ v) => Number(/breach|collaps|burst|gave way|fail|explo|crash|sink|sank/i.test(String(v.sourceTitle)));
  const photo = out.filter(failurePhoto)
    .sort((a, b) => itself(b) - itself(a) || (said(b).match(CLIMAX) ?? []).length - (said(a).match(CLIMAX) ?? []).length || (Number(b.relevance) || 0) - (Number(a.relevance) || 0))[0];
  const opener = out.find((v) => Number(v.start) < within && v.type === "clip" && v.url && !v.coldOpen);
  if (!photo || !opener || failurePhoto(opener)) return opener && failurePhoto(opener) ? { video: out, change: null, why: "the film already opens on a photograph of the moment" } : none;
  const from = opener.url ?? null;
  for (const k of ["move", "focus", "frame", "highlight", "shotType", "relevance", "held"]) delete opener[k];
  Object.assign(opener, { url: photo.url, sourcePageUrl: photo.sourcePageUrl, licence: photo.licence, sourceTitle: photo.sourceTitle, sourceIn: 0, still: true, motion: "push", coldOpen: true });
  return { video: out, change: { id: String(opener.id), from, climax: String(photo.id), at: Number(photo.start), sourceIn: 0 }, why: "" };
}

/** How the film opens on its moments: how far in they may stand, how many, and how far apart two shots of one film are. */
export const MOMENT_OPEN = Object.freeze({ firstBy: 3.5, untilSeconds: 12, max: 4, apartSeconds: 6, minWidth: 600 });

/** What a card or a still leaves on a shot that becomes a clip. */
const CARD_KEYS = ["still", "move", "focus", "frame", "highlight", "shotType", "relevance", "held", "kinetic", "counter", "graphic", "map", "chart", "split", "style", "punchIns", "crop", "docMoment", "framing", "detail", "spares", "illustration", "ai", "backdrop", "speed"];

/**
 * Put the moments into the opening shots, in place. @param {any[]} video @param {any} moments run/moments.json
 * @returns {{ id: string, start: number, from: string | null, moment: string, at?: number, sourceIn: number }[]}
 */
function openOnMoments(video, moments) {
  const all = (moments?.moments ?? []).filter((/** @type {any} */ m) => Number(m.score) >= MOMENT.sure && m.url && Number(m.width) >= MOMENT_OPEN.minWidth);
  const byScore = (/** @type {any} */ a, /** @type {any} */ b) => Number(b.rank ?? b.score) - Number(a.rank ?? a.score);
  /** @type {any[]} */
  const films = [];
  for (const m of all.filter((/** @type {any} */ x) => x.kind === "video" && Number.isFinite(Number(x.at))).sort(byScore)) if (!films.some((f) => f.url === m.url && Math.abs(f.at - m.at) < MOMENT_OPEN.apartSeconds)) films.push(m);
  // Moving footage first, in the order it happened after the surest one; then the photographs, colour before black and white.
  const queue = [...films.slice(0, 1), ...films.slice(1, MOMENT_OPEN.max), ...all.filter((/** @type {any} */ x) => x.kind !== "video").sort((/** @type {any} */ a, /** @type {any} */ b) => Number(Number(b.colour) >= 9) - Number(Number(a.colour) >= 9) || byScore(a, b))];
  if (!queue.length) return [];
  /** @type {any[]} */
  const done = [];
  const first = video.find((v) => Number(v.start) < MOMENT_OPEN.firstBy && ["clip", "card"].includes(v.type) && !v.chapterTitle && v.shotType !== "title");
  const others = video.filter((v) => v !== first && v.type === "clip" && Number(v.start) > Number(first?.start ?? 0) && Number(v.start) < MOMENT_OPEN.untilSeconds);
  for (const v of [first, ...others]) {
    if (!v || !queue.length || done.length >= MOMENT_OPEN.max) continue;
    const m = /** @type {any} */ (queue.shift());
    const need = Number(v.end) - Number(v.start), moving = m.kind === "video";
    const end = Number(m.seconds) || Infinity;
    const sourceIn = moving ? Math.max(0, Math.min(end - need - 0.5, Math.round((Number(m.at) - Math.min(1, need / 3)) * 100) / 100)) : 0;
    const from = v.url ?? null;
    for (const k of CARD_KEYS) delete v[k];
    Object.assign(v, { type: "clip", url: m.url, text: "", title: "", sourceIn, motion: moving ? "none" : "push", coldOpen: true, ...(moving ? {} : { still: true }) });
    wearRecord(v, { url: m.url, sourcePageUrl: m.page, licence: m.license, title: m.title, creator: m.creator });
    done.push({ id: String(v.id), start: Number(v.start), from, moment: String(m.id), ...(moving ? { at: Number(m.at) } : {}), sourceIn });
  }
  // A number card in the opening keeps its number, over the event itself: black behind it is the moment a viewer leaves.
  const behind = films[0];
  if (behind) for (const v of video) if (v.type === "card" && Number(v.start) < MOMENT_OPEN.untilSeconds && !v.graphic && !v.map && !v.chart) Object.assign(v, { backdrop: behind.url, backdropIn: Math.max(0, Number(behind.at) - 1), coldOpen: true });
  return done;
}
