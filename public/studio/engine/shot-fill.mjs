/**
 * A3 (7 Dec 2026): the editor's fill. A shot that found no picture of its own may take ANY on-topic picture the
 * whole film found, not only the ones its own searches returned: a text card is the last resort, never the first.
 *
 * Rules: unused pictures first; a used one only when it was not on screen within `windowSeconds` and is under the
 * film's `limit`; a picture that relates to THIS line (shared content words, or the film's own bank/record) beats one
 * that merely passed the topic gate; motion beats a still of the same standing. Pure: no network, no files.
 */
import { gateWords } from "./topic-gate.mjs";

/**
 * @param {{ sentence?: string, queries?: string[], start: number }} shot
 * @param {{ id: string, title?: string | null, caption?: string | null, mediaType?: string, kind?: string, trusted?: boolean, total?: number, phash?: string | null }[]} pool
 * A pool picture whose perceptual hash (`phash`, 16 hex digits) is within `sameBits` of a picture already on screen under
 * another id (`usedHashes`) is that picture: it counts as used at those times (selftest=teton run 50648837399: the same
 * photo under two ids was 0-3 bits apart, and the critic blocked 148 such pairs).
 * `usesOf`, when given, says when a pool picture was on screen under any id (engine/src/picture-identity.mjs record twins).
 * @param {{ usedAt: Map<string, number[]>, windowSeconds?: number, limit?: number, usedHashes?: { id: string, phash?: string | null, at: number }[], sameBits?: number, usesOf?: (c: any) => number[] }} o
 * @returns {{ id: string } | null}
 */
export function fillFromPool(shot, pool, o) {
  const windowSeconds = o.windowSeconds ?? 60, limit = o.limit ?? 3, sameBits = o.sameBits ?? 8;
  const want = new Set(gateWords([shot.sentence, ...(shot.queries ?? [])].join(" ")).map((w) => w.replace(/(ing|ed|es|s)$/, "")));
  let best = null, bestScore = -Infinity;
  for (const c of pool) {
    const twins = c.phash ? (o.usedHashes ?? []).filter((u) => u.id !== String(c.id) && u.phash && hammingHex(u.phash, String(c.phash)) <= sameBits).map((u) => u.at) : [];
    const at = [...(o.usesOf ? o.usesOf(c) : o.usedAt.get(String(c.id)) ?? []), ...twins];
    if (at.length >= limit || at.some((t) => Math.abs(t - shot.start) < windowSeconds)) continue;
    const own = gateWords(`${c.title ?? ""} ${c.caption ?? ""}`).map((w) => w.replace(/(ing|ed|es|s)$/, ""));
    const shared = own.filter((w) => want.has(w)).length;
    const score = (at.length ? -10 * at.length : 5) + Math.min(shared, 3) * 2 + (c.trusted ? 1.5 : 0) + ((c.mediaType ?? c.kind) === "video" ? 1 : 0) + (c.total ?? 0) / 100;
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best ? { id: String(best.id) } : null;
}

/** Hamming distance of two hex hashes of one length (bits that differ); unequal lengths are never the same picture. @param {string} a @param {string} b */
export function hammingHex(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let bits = 0;
  for (let i = 0; i < a.length; i += 1) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    if (Number.isNaN(x)) return Infinity;
    while (x) { bits += x & 1; x >>= 1; }
  }
  return bits;
}
