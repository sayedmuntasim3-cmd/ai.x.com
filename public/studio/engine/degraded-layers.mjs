/**
 * Degraded layers (W11, 11 Dec 2026): a film must never read "done" when a layer of it failed quietly.
 *
 * Before: sound effects, music, the sound check and picture clips ended in `|| echo "::warning::"` or a warning
 * line; the film was delivered as "Film ready" with nothing said to the creator.
 * After: the delivered film's own report is read and every layer that did not work is named, so the studio says
 * "Film ready, but NOT complete: the music did not work". No gate is lowered or changed; the film is still delivered.
 *
 * Pure: reads the render report (render/render-film.mjs `clarity`, `stats`).
 */
import { msg } from "./messages.mjs";

/**
 * @param {any} report the film's report (out/film.report.json)
 * @returns {{ code: string, params: Record<string, number> }[]}
 */
export function degradedLayers(report) {
  if (!report || typeof report !== "object") return [];
  /** @type {{ code: string, params: Record<string, number> }[]} */
  const out = [];
  const c = report.clarity;
  if (!c) out.push({ code: "soundCheck", params: {} });
  else {
    if (c.musicPlayed === false) out.push({ code: "music", params: {} });
    if (c.sfxCount === 0) out.push({ code: "sounds", params: {} });
  }
  const failed = Number(report.stats?.clipsFailed);
  if (Number.isFinite(failed) && failed > 0) out.push({ code: "clips", params: { count: failed } });
  const dropped = Number(report.stats?.assetsDropped);
  if (Number.isFinite(dropped) && dropped > 0) out.push({ code: "assets", params: { count: dropped } });
  return out;
}

/**
 * The words for the studio, in both languages. Empty strings when nothing degraded.
 * @param {any} report @returns {{ en: string, bn: string, codes: string[] }}
 */
export function degradedWords(report) {
  const list = degradedLayers(report);
  const names = list.map((l) => msg(`voice.layer.${l.code}`, l.params));
  return { en: names.map((n) => n.en).join(", "), bn: names.map((n) => n.bn).join(", "), codes: list.map((l) => l.code) };
}
