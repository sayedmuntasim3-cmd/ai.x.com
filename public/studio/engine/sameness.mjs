/**
 * Different every time (winning edge 2/4, research/WINNING-EDGES.md, 20 Dec 2026): YouTube does not pay for content that is
 * "repetitive or template-based ... with little variation between uploads" (clarified 16 Jul 2026). Our films are made by one
 * machine, so the risk is ours, not a human channel's. Each finished film leaves a small signature in the craft ledger, and
 * the next film is compared with the last ten: a film that shares 3 of the 5 marks with one of them is a template repeat.
 *
 *   opening  the looks of the first three picture shots ("moving · water > still · house > graphic · title")
 *   music    the first music track the film plays
 *   title    the title's formula (engine/src/reference-prior.mjs titleFormulas), not its words
 *   thumb    the first thumbnail's layout and concept
 *   look     the film's look and its grade, rounded (warm/cool, a cast)
 *
 * A mark nobody measured is null and never counts as a match. Pure (browser + Node).
 */
import { titleFormulas } from "./reference-prior.mjs";

export const SAMENESS = Object.freeze({ recent: 10, limit: 3, keys: Object.freeze(["opening", "music", "title", "thumb", "look"]) });

/** @param {unknown} s */
const clean = (s) => { const t = String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 120); return t || null; };

/**
 * A finished film's signature, from what the run already wrote.
 * @param {{ timeline?: any, report?: any, kit?: any }} o timeline (out/film.timeline.json), report (out/film.report.json), kit (run/upload-kit.json)
 * @returns {{ opening: string | null, music: string | null, title: string | null, thumb: string | null, look: string | null }}
 */
export function filmSignature(o) {
  const video = Array.isArray(o?.timeline?.video) ? o.timeline.video : [];
  const looks = video.filter((/** @type {any} */ v) => v && (v.type === "clip" || v.type === "card")).slice(0, 3).map((/** @type {any} */ v) => String(v.look ?? v.shotType ?? v.type).split(" · ")[0]);
  const music = (o?.timeline?.music ?? []).find((/** @type {any} */ m) => m && (m.track || m.id || m.file || m.url));
  const title = o?.kit?.titles?.[0]?.title ?? o?.kit?.titles?.[0] ?? o?.kit?.title ?? null;
  const thumb = o?.kit?.thumbnails?.[0] ?? null;
  const grade = o?.report?.grade ?? o?.report?.picture?.grade ?? null;
  const tone = grade && Number.isFinite(Number(grade.rg)) && Number.isFinite(Number(grade.bg)) ? `${Number(grade.rg) > 0.03 ? "warm" : Number(grade.rg) < -0.03 ? "cool" : "neutral"}/${Number(grade.bg) > 0.03 ? "blue" : Number(grade.bg) < -0.03 ? "yellow" : "even"}` : "";
  const lookName = String(o?.timeline?.look ?? "");
  return {
    opening: looks.length ? clean(looks.join(" > ")) : null,
    music: music ? clean(String(music.track ?? music.id ?? music.file ?? music.url).replace(/^.*\//, "").replace(/[?#].*$/, "")) : null,
    title: typeof title === "string" && title.trim() ? clean(titleFormulas(title).sort().join("+")) : null,
    thumb: thumb && (thumb.layout || thumb.concept) ? clean(`${thumb.layout ?? ""}/${thumb.concept ?? ""}`) : null,
    look: lookName || tone ? clean([lookName, tone].filter(Boolean).join(" ")) : null,
  };
}

/** A signature read back from the ledger (anything else is ignored). @param {any} s */
export function cleanSignature(s) {
  if (!s || typeof s !== "object") return null;
  /** @type {Record<string, string | null>} */
  const out = {};
  for (const k of SAMENESS.keys) out[k] = typeof s[k] === "string" ? clean(s[k]) : null;
  return SAMENESS.keys.some((k) => out[k]) ? /** @type {any} */ (out) : null;
}

/**
 * This film against the most recent films of the ledger: the closest one and the marks they share.
 * @param {Record<string, string | null>} sig @param {{ filmId?: string, at?: string, signature?: any }[]} films ledger films (any order)
 * @param {{ recent?: number, limit?: number }} [o]
 * @returns {{ repeat: boolean, closest: { filmId: string, shared: string[] } | null, compared: number, perKey: Record<string, number> }}
 */
export function samenessCheck(sig, films, o = {}) {
  const recent = o.recent ?? SAMENESS.recent, limit = o.limit ?? SAMENESS.limit;
  const list = [...(films ?? [])].filter((f) => cleanSignature(f?.signature)).sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? ""))).slice(0, recent);
  /** @type {Record<string, number>} */
  const perKey = Object.fromEntries(SAMENESS.keys.map((k) => [k, 0]));
  let closest = null;
  for (const f of list) {
    const other = /** @type {any} */ (cleanSignature(f.signature));
    const shared = SAMENESS.keys.filter((k) => sig?.[k] && other[k] && sig[k] === other[k]);
    for (const k of shared) perKey[k] += 1;
    if (!closest || shared.length > closest.shared.length) closest = { filmId: String(f.filmId ?? ""), shared };
  }
  return { repeat: Boolean(closest && closest.shared.length >= limit), closest, compared: list.length, perKey };
}
