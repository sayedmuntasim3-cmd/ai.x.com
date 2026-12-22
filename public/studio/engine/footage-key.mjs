/**
 * Which footage a shot shows, for counting uses: the file, and for a part of a long archive film (an in-point 20 s or more
 * in, engine/src/film-media.mjs filmParts) the stretch of it, so two minutes of one 1976 film are two pieces of footage.
 * A still, or a clip played from its start, is its file. Pure (browser + Node).
 */
export const PART_FROM = 20;
export const PART_SECONDS = 45;
/** @param {{ url?: string | null, sourceIn?: number, still?: boolean } | null | undefined} v */
export function footageKey(v) {
  const url = String(v?.url ?? "");
  const at = Number(v?.sourceIn);
  return url && !v?.still && Number.isFinite(at) && at >= PART_FROM ? `${url}#${Math.floor(at / PART_SECONDS)}` : url;
}
