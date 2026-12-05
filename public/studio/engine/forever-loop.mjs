/**
 * Box 15 (FREEBUFF-ALL-WORK item 12): the forever loop, as pure decisions. One round = run the next voice of docs/voices,
 * read its proof numbers and score, fix the single biggest miss in the PLATFORM with a PR, log the round, repeat.
 * The loop stops only when 3 films in a row score 9/10 or more. This module decides; the film run itself needs the
 * studio key (the Worker's ticket path), so the Boss session drives it with `node local/forever-loop.mjs next`.
 */

export const STOP_STREAK = 3;
export const STOP_SCORE = 9;

/**
 * The voice after the last one logged (round robin over docs/voices).
 * @param {string[]} voices file names in docs/voices @param {{ voice: string }[]} rounds the logged rounds, oldest first
 */
export function nextVoice(voices, rounds) {
  const list = voices.filter((v) => /^\d\d-.*\.txt$/.test(v)).sort();
  if (!list.length) return null;
  const last = rounds.length ? rounds[rounds.length - 1].voice : null;
  const i = last ? list.indexOf(last) : -1;
  return list[(i + 1) % list.length];
}

/**
 * Stop only when the last 3 logged films all scored 9 or more; a round with no score (null) breaks the streak.
 * @param {{ score: number | null }[]} rounds
 */
export function loopStopped(rounds) {
  const last = rounds.slice(-STOP_STREAK);
  return last.length === STOP_STREAK && last.every((r) => typeof r.score === "number" && r.score >= STOP_SCORE);
}

/**
 * The single biggest miss to fix in the platform: the first miss of the proof numbers whose owner is a platform file
 * (every owner is), by the order the proof lists them, which is the order of the Boss's frame-by-frame review.
 * @param {{ misses: string[] }} proof
 */
export function biggestMiss(proof) {
  const m = proof?.misses?.[0] ?? null;
  if (!m) return null;
  const owner = /fix in ([\w./-]+)/.exec(m)?.[1] ?? null;
  return { miss: m, owner };
}

/**
 * One row for PROOF-LOG.md.
 * @param {{ round: number, voice: string, run: string | number | null, score: number | null, misses: number, fix: string | null, pr: string | number | null }} r
 */
export function roundRow(r) {
  return `| ${r.round} | ${r.voice} | ${r.run ?? "not run"} | ${r.score ?? "not measured"} | ${r.misses} | ${r.fix ?? "none"} | ${r.pr ?? "-"} |`;
}

/** Parse the rounds back out of PROOF-LOG.md's loop table. @param {string} md @returns {{ round: number, voice: string, score: number | null }[]} */
export function roundsFrom(md) {
  const out = [];
  let inLoop = false;
  for (const line of md.split("\n")) {
    if (/^## Forever loop/i.test(line)) inLoop = true;
    else if (/^## /.test(line)) inLoop = false;
    if (!inLoop) continue;
    const m = /^\|\s*(\d+)\s*\|\s*(\d\d-[^|\s]+\.txt)\s*\|[^|]*\|\s*([\d.]+|not measured)\s*\|/.exec(line);
    if (m) out.push({ round: Number(m[1]), voice: m[2], score: m[3] === "not measured" ? null : Number(m[3]) });
  }
  return out;
}
