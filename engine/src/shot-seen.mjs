/**
 * W10b: what the picture really SHOWS. The eyes (a free vision model, canSee) write one short caption per chosen
 * picture; visual-sync.mjs then matches the spoken word against caption + tags + brief, not the brief alone.
 *
 * Pure but for the `look` call it is handed: `look(question, imageUrl) -> text` is the same per-picture eyes
 * function the picture picker uses (worker/vision-pool.mjs `eyes.look`). Captions are cached per picture id (the
 * cache is a plain object the caller persists), so a picture used twice, or a re-run, is never described twice.
 * A model that cannot see (look == null) or a look that fails leaves the shot without `seen`: never a made-up caption.
 */
import { visualSync } from "./visual-sync.mjs";

export const SEEN_QUESTION = "Describe in at most 15 words what this picture shows: the people, objects, place, any visible text, and the era. Plain nouns, no opinions. Answer with the description only.";

/** @param {unknown} s */
export function cleanCaption(s) {
  const t = String(s ?? "").replace(/```[a-z]*|```/g, " ").replace(/^["'\s]+|["'\s]+$/g, "").replace(/\s+/g, " ").trim();
  if (!t || /^(i (can't|cannot|am unable)|sorry|unable)/i.test(t)) return "";
  return t.split(" ").slice(0, 30).join(" ");
}

/** The picture a media row chose. @param {any} row */
const pickOf = (row) => row?.pick ?? row?.chosen ?? null;
/** @param {any} p */
const urlOf = (p) => String(p?.previewUrl ?? p?.thumb ?? p?.thumbUrl ?? p?.url ?? "");
/** @param {any} p */
const idOf = (p) => String(p?.id ?? p?.url ?? "");

/**
 * Caption every chosen picture once.
 * @param {{ rows: any[], look: ((q: string, url: string) => Promise<string>) | null, cache?: Record<string, string>, pool?: number }} o
 * @returns {Promise<{ captioned: number, cached: number, failed: number, skipped: number }>}
 */
export async function captionPicks(o) {
  const cache = o.cache ?? {};
  const stats = { captioned: 0, cached: 0, failed: 0, skipped: 0 };
  /** @type {{ rows: any[], id: string, url: string }[]} */
  const todo = [];
  for (const row of o.rows) {
    const p = pickOf(row);
    if (!p || !urlOf(p)) { stats.skipped += 1; continue; }
    const id = idOf(p);
    if (cache[id]) { row.seen = cache[id]; stats.cached += 1; continue; }
    if (!o.look) { stats.skipped += 1; continue; }
    const same = todo.find((t) => t.id === id);
    if (same) same.rows.push(row); else todo.push({ rows: [row], id, url: urlOf(p) });
  }
  const pool = Math.max(1, o.pool ?? 3);
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const t = todo[next++];
      try {
        const c = cleanCaption(await /** @type {any} */ (o.look)(SEEN_QUESTION, t.url));
        if (!c) { stats.failed += 1; continue; }
        cache[t.id] = c; for (const r of t.rows) r.seen = c; stats.captioned += 1; stats.cached += t.rows.length - 1;
      } catch { stats.failed += 1; }
    }
  };
  await Promise.all(Array.from({ length: pool }, worker));
  return stats;
}

/**
 * Put the eyes' caption, the picture's own title and tags on the plan shots that carry that picture.
 * Rows are keyed `${scene}-${shot}`; a plan shot id is "SC0001-1".
 * @param {any[]} shots @param {any[]} rows @returns {number} shots stamped
 */
export function stampShots(shots, rows) {
  const by = new Map(rows.map((r) => [`${r.scene}-${r.shot ?? 1}`, r]));
  let n = 0;
  for (const s of shots) {
    const r = by.get(String(s.id));
    if (!r) continue;
    const p = pickOf(r);
    if (r.seen) s.seen = r.seen;
    if (p?.title && !s.sourceTitle) s.sourceTitle = String(p.title);
    const tags = Array.isArray(p?.tags) ? p.tags : typeof p?.tags === "string" ? p.tags.split(/[,;]/) : [];
    if (tags.length) s.tags = tags.map(String);
    if (r.seen || tags.length) n += 1;
  }
  return n;
}

/**
 * The whole step: caption the chosen pictures, stamp the shots, re-measure sync on seen + tags + brief.
 * @param {{ shots: any[], rows: any[], words: any, look: ((q: string, url: string) => Promise<string>) | null, cache?: Record<string, string>, lex?: any }} o
 */
export async function seenSync(o) {
  const stats = await captionPicks({ rows: o.rows, look: o.look, cache: o.cache });
  const stamped = stampShots(o.shots, o.rows);
  const sync = visualSync({ words: o.words, shots: o.shots, lex: o.lex });
  const withSeen = o.shots.filter((s) => s.seen).length;
  return { ...sync, basis: withSeen ? "seen+tags+brief" : "tags+brief", seenShots: withSeen, stamped, captions: stats };
}
