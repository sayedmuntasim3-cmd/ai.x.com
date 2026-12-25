/**
 * The ordered pictures a film may use (engine/src/ordered-pictures.mjs): the scene list and the files the index step accepted
 * (engine/data/commissioned-files.json, written by local/commissioned-index.mjs). No file, or ZUPONA_ORDERED_PICTURES=off: nothing changes.
 * ZUPONA_ORDERED_FILES=<path> reads another list (a replay with stand-in files).
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { orderedUrl, setOf } from "../engine/src/ordered-pictures.mjs";

const data = (/** @type {string} */ name) => fileURLToPath(new URL(`../engine/data/${name}`, import.meta.url));

/** `first`: the best file of each scene, the ones worth opening before the film is planned.
 * @param {Record<string, string | undefined>} [env] @returns {{ scenes: any, sets: any, records: { url: string, ai: true }[], first: string[] } | null} */
export function loadOrdered(env = process.env) {
  if (String(env.ZUPONA_ORDERED_PICTURES ?? "").toLowerCase() === "off") return null;
  const file = env.ZUPONA_ORDERED_FILES || data("commissioned-files.json");
  if (!existsSync(file)) return null;
  const sets = JSON.parse(readFileSync(file, "utf8")).sets ?? {};
  const records = Object.entries(sets).flatMap(([set, byScene]) => Object.values(byScene ?? {}).flat().map((/** @type {any} */ f) => ({ url: orderedUrl(f, Boolean(setOf(set)?.clip)), ai: /** @type {const} */ (true) })));
  const first = Object.entries(sets).flatMap(([set, byScene]) => Object.values(byScene ?? {}).filter((/** @type {any} */ f) => f.length).map((/** @type {any} */ f) => orderedUrl(f[0], Boolean(setOf(set)?.clip))));
  return records.length ? { scenes: JSON.parse(readFileSync(data("commissioned-scenes.json"), "utf8")), sets, records, first } : null;
}
