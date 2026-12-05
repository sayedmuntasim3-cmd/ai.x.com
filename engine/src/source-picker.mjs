/**
 * The picker: ranks candidates for a shot (BIG-16 Part 4).
 * Score = BIG-13 match score + names-event + kind fit + sharpness + source trust.
 * Pure function; no network.
 */

/** @param {any} candidate @param {any} shot */
export function namesEvent(candidate, shot) {
  const c = String(candidate?.event ?? candidate?.title ?? "").toLowerCase();
  const s = shot ?? {};
  const targets = [s.event, s.place, s.date, ...(s.names ?? [])].filter(Boolean).map((x) => String(x).toLowerCase());
  if (!targets.length) return 0;
  let hits = 0;
  for (const t of targets) if (c.includes(t)) hits++;
  return hits / targets.length;
}

/** @param {any} candidate @param {any} shot */
export function kindFit(candidate, shot) {
  const want = (shot?.wantedKind ?? "").toLowerCase();
  if (!want) return 0.5;
  return String(candidate?.kind ?? candidate?.mediaType ?? "").toLowerCase() === want ? 1 : 0.2;
}

/** @param {any} candidate @param {any} shot @param {any} ctx */
export function scoreCandidate(candidate, shot, ctx = {}) {
  const matchScore = ctx.matchScore ?? 0;
  const sharpness = ctx.sharpness ?? 0.5;
  const sourceTrust = ctx.sourceTrust ?? 0.5;
  const ne = namesEvent(candidate, shot);
  const kf = kindFit(candidate, shot);
  // weights: match 0.4, names-event 0.3, kind 0.1, sharpness 0.1, trust 0.1
  return 0.4 * matchScore + 0.3 * ne + 0.1 * kf + 0.1 * sharpness + 0.1 * sourceTrust;
}

/** @param {any[]} candidates @param {any} shot @param {any} ctx */
export function rankCandidates(candidates, shot, ctx = {}) {
  const trust = ctx.sourceTrust ?? {};
  const sharp = ctx.sharpness ?? {};
  const match = ctx.matchScores ?? {};
  const scored = (candidates ?? []).map((c) => {
    const ms = match[c.id] ?? (typeof c.matchScore === "number" ? c.matchScore : 0);
    const sh = sharp[c.id] ?? (typeof c.sharpness === "number" ? c.sharpness : 0.5);
    const tr = trust[c.source] ?? 0.5;
    return { candidate: c, score: scoreCandidate(c, shot, { matchScore: ms, sharpness: sh, sourceTrust: tr }) };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored;
}

/** @param {any[]} candidates @param {any} shot @param {any} ctx @param {number} bar */
export function pickBest(candidates, shot, ctx = {}, bar = 0.5) {
  const ranked = rankCandidates(candidates, shot, ctx);
  if (!ranked.length) return { picked: null, reason: "no-candidates", ranked };
  if (ranked[0].score < bar) return { picked: null, reason: "below-bar", ranked };
  return { picked: ranked[0].candidate, reason: "ok", ranked };
}