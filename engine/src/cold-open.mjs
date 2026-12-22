/**
 * Cold open on the disaster itself (winning edge 5, /mnt research WINNING-EDGES.md: "the 5 best hooks all open on the
 * climax"; only 31% of the niche's winners do). The first picture shot of the film shows the film's own REAL footage of the
 * failure (the collapse, the breach, the flood), taken from the later shot that tells that moment, a few seconds before the
 * window that shot plays, so the moment is teased, not repeated. Only real archive footage (an archive host, a moving clip)
 * may open the film this way; with none, nothing changes. Pure (browser + Node).
 */
import { ARCHIVE_HOSTS } from "./frame-judge.mjs";

export const COLD_OPEN = Object.freeze({ withinSeconds: 8, minClimaxAt: 60, leadSeconds: 3, minLeadIn: 20 });

/** Words that say the disaster happens now (not its causes or the inquiry). */
export const CLIMAX = /\b(collaps\w*|burst\w*|breach\w*|broke|gave way|failed|failure|explo\w*|crash\w*|flood\w*|wall of water|torrent\w*|swept|sank|sinking|engulf\w*|destroy\w*|tore|fell|crumbl\w*|wash\w* away)\b/gi;

/** A moving shot of real archive footage. @param {any} v */
export function realFootage(v) {
  return Boolean(v && v.type === "clip" && v.url && !v.still && !v.ai && !v.illustration && (ARCHIVE_HOSTS.test(String(v.sourcePageUrl ?? "")) || ARCHIVE_HOSTS.test(String(v.url))));
}

/**
 * @param {any[]} video the timeline's shots
 * @param {{ narrationAt?: (a: number, b: number) => string, withinSeconds?: number, minClimaxAt?: number }} [o]
 * @returns {{ video: any[], change: { id: string, from: string | null, climax: string, at: number, sourceIn: number } | null, why: string }}
 */
export function coldOpen(video, o = {}) {
  const within = o.withinSeconds ?? COLD_OPEN.withinSeconds, after = o.minClimaxAt ?? COLD_OPEN.minClimaxAt;
  const out = (video ?? []).map((v) => ({ ...v }));
  const said = (/** @type {any} */ v) => (o.narrationAt ? o.narrationAt(Number(v.start), Number(v.end)) : "") || String(v.brief ?? "");
  const climaxes = out.filter((v) => realFootage(v) && Number(v.start) >= after)
    .map((v) => ({ v, hits: (said(v).match(CLIMAX) ?? []).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || (Number(b.v.relevance) || 0) - (Number(a.v.relevance) || 0));
  if (!climaxes.length) return { video: out, change: null, why: "no real footage of the disaster moment in the film" };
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
