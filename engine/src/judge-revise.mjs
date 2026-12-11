/**
 * W14: the frame judge's fix orders, executed. A picture order (a wrong picture, a generic one where real archive
 * exists, a repeated one) becomes a swap from the shot's own six free candidates in the film's edit pack; the Worker
 * hands the swaps to the existing re-make path (only the parts holding those shots are rendered again). Orders that
 * are not a picture swap (motion, graphics, sound, title, thumbnail) stay listed for the owner and the Boss: nothing
 * here pretends to run them. At most 2 rounds, inside a time budget, and a round that did not lift the score stops
 * the loop. Pure: the judge and the re-make are injected.
 */
import { usableCandidate } from "./edit-pack.mjs";
import { JUDGE_READY } from "./frame-judge.mjs";

export const MAX_REVISION_ROUNDS = 2;
/** The whole revision has this long from the film's first request (the film machines are free but not endless). */
export const REVISION_BUDGET_MS = 4 * 3600 * 1000;
const ARCHIVE_HOST = /(commons\.wikimedia|wikimedia\.org|loc\.gov|archives\.gov|nara\.gov|dvidshub|nasa\.gov|europeana|archive\.org|usgs\.gov|nypl\.org|si\.edu|fema\.gov|noaa\.gov)/i;

/**
 * @param {{ dimension: string, action: string, shots: string[], auto: boolean }[]} orders the judge's fix orders
 * @param {any} pack the film's edit pack (engine/src/edit-pack.mjs)
 * @returns {{ swaps: { shotId: string, candidateId: string }[], skipped: { shotId: string, why: string }[] }}
 */
export function swapsFromOrders(orders, pack) {
  const shots = new Map((pack?.shots ?? []).map((/** @type {any} */ s) => [s.id, s]));
  const used = new Set((pack?.shots ?? []).map((/** @type {any} */ s) => s.pick?.id).filter(Boolean));
  /** @type {{ shotId: string, candidateId: string }[]} */
  const swaps = [];
  /** @type {{ shotId: string, why: string }[]} */
  const skipped = [];
  const done = new Set();
  for (const o of orders) {
    if (!o.auto) continue;
    const wantArchive = o.action === "repick-archive";
    for (const id of o.shots) {
      if (done.has(id)) continue;
      const shot = /** @type {any} */ (shots.get(id));
      if (!shot) { skipped.push({ shotId: id, why: "not in the edit pack" }); continue; }
      const pool = (shot.candidates ?? []).filter((/** @type {any} */ c) => usableCandidate(c) && c.mediaUrl && c.id !== shot.pick?.id && !used.has(c.id));
      const arch = pool.find((/** @type {any} */ c) => ARCHIVE_HOST.test(String(c.sourcePageUrl ?? "")));
      const best = wantArchive ? arch : (arch ?? pool[0]);
      if (!best) { skipped.push({ shotId: id, why: wantArchive ? "no archive candidate among its alternatives" : "no unused free alternative" }); continue; }
      used.add(best.id);
      done.add(id);
      swaps.push({ shotId: id, candidateId: best.id });
    }
  }
  return { swaps, skipped };
}

/**
 * @typedef {{ score: number | null, ready: boolean, fixOrders: any[] }} Judged
 * @param {{
 *   judge: () => Promise<Judged>,
 *   pack: () => Promise<any>,
 *   remake: (swaps: { shotId: string, candidateId: string }[]) => Promise<void>,
 *   undo?: (swaps: { shotId: string, candidateId: string }[]) => Promise<void>,
 *   maxRounds?: number, budgetMs?: number, startedAt?: number, now?: () => number,
 * }} o
 * @returns {Promise<{ first: Judged, last: Judged, rounds: { round: number, before: number | null, after: number | null, swaps: number, skipped: number, stoppedBecause?: string }[], ready: boolean }>}
 */
export async function reviseLoop(o) {
  const max = o.maxRounds ?? MAX_REVISION_ROUNDS;
  const now = o.now ?? Date.now;
  const started = o.startedAt ?? now();
  const budget = o.budgetMs ?? REVISION_BUDGET_MS;
  const first = await o.judge();
  let last = first;
  /** @type {{ round: number, before: number | null, after: number | null, swaps: number, skipped: number, stoppedBecause?: string }[]} */
  const rounds = [];
  for (let round = 1; round <= max && !(last.ready || (last.score !== null && last.score >= JUDGE_READY && last.ready)); round += 1) {
    if (now() - started > budget) { rounds.push({ round, before: last.score, after: last.score, swaps: 0, skipped: 0, stoppedBecause: "time budget used" }); break; }
    const { swaps, skipped } = swapsFromOrders(last.fixOrders, await o.pack());
    if (!swaps.length) { rounds.push({ round, before: last.score, after: last.score, swaps: 0, skipped: skipped.length, stoppedBecause: "no picture order can be run (the rest are listed for a person)" }); break; }
    await o.remake(swaps);
    const next = await o.judge();
    const lifted = next.score !== null && (last.score === null || next.score > last.score);
    rounds.push({ round, before: last.score, after: next.score, swaps: swaps.length, skipped: skipped.length, ...(lifted ? {} : { stoppedBecause: "the score did not rise" }) });
    if (!lifted) { if (o.undo) await o.undo(swaps); break; }
    last = next;
  }
  return { first, last, rounds, ready: last.ready };
}
