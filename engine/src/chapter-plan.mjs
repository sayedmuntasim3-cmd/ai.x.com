/**
 * Which parts of a LONG film become its YouTube chapters (20-40 minutes: 6-10 chapters, none under 60 s, spread over the whole film).
 *
 * The voice structure cuts a section at every pause of 1.2 s or after 90 s, so a 30-minute film has 20-plus sections. Taking
 * the first fifteen of them (the old rule) puts every chapter in the first half of the film. This module picks the
 * turning points instead: about one chapter every 3.5 minutes, each at a section start, near an even spacing and at a real
 * pause when one is close, never closer than 60 s to its neighbours or to the end. Pure (browser + Node).
 */

export const PLAN = Object.freeze({ longSeconds: 900, minSeconds: 60, minChapters: 6, maxChapters: 10, minutesPerChapter: 3.5 });

/** How many chapters a film of this length gets (a long film only; shorter films keep the cadence rule in upload-kit). @param {number} totalSeconds */
export function chapterCount(totalSeconds) {
  return Math.max(PLAN.minChapters, Math.min(PLAN.maxChapters, Math.round(totalSeconds / 60 / PLAN.minutesPerChapter)));
}

/**
 * @param {{ start: number, end?: number, keywords?: string[], opening?: string }[]} sections the voice structure's sections
 * @param {number} totalSeconds
 * @returns {{ start: number, end: number, keywords: string[], opening: string }[]} the chosen sections, the first at 0, with the keywords of everything up to the next chapter
 */
export function planChapterSections(sections, totalSeconds) {
  const all = (sections ?? []).filter((s) => Number.isFinite(s?.start)).map((s) => ({ ...s, start: Number(s.start) })).sort((a, b) => a.start - b.start);
  if (!all.length || !(totalSeconds > 0)) return [];
  const n = chapterCount(totalSeconds);
  const slot = totalSeconds / n;
  /** @param {number} i the pause before section i, in seconds */
  const pauseBefore = (i) => (i > 0 ? Math.max(0, all[i].start - Number(all[i - 1].end ?? all[i].start)) : 0);
  /** @type {number[]} */
  const picked = [0];
  for (let k = 1; k < n; k++) {
    const ideal = (k * totalSeconds) / n;
    const last = all[picked[picked.length - 1]].start;
    const room = (/** @type {number} */ i) => all[i].start - last >= PLAN.minSeconds && totalSeconds - all[i].start >= PLAN.minSeconds;
    const near = all.map((_, i) => i).filter((i) => !picked.includes(i) && room(i));
    if (!near.length) break;
    // closest to the even spacing, a real pause close by wins a near tie
    const score = (/** @type {number} */ i) => Math.abs(all[i].start - ideal) / slot - Math.min(pauseBefore(i), 3) * 0.08;
    const best = near.reduce((a, b) => (score(b) < score(a) ? b : a));
    if (Math.abs(all[best].start - ideal) > slot * 0.8) continue;
    picked.push(best);
  }
  picked.sort((a, b) => a - b);
  return picked.map((idx, p) => {
    const from = all[idx].start;
    const until = p + 1 < picked.length ? all[picked[p + 1]].start : Infinity;
    /** @type {Map<string, number>} */
    const count = new Map();
    for (const s of all) if (s.start >= from && s.start < until) for (const w of s.keywords ?? []) count.set(w, (count.get(w) ?? 0) + 1);
    const keywords = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4).map(([w]) => w);
    return { ...all[idx], start: idx === 0 ? 0 : all[idx].start, end: Number.isFinite(until) ? until : totalSeconds, keywords: keywords.length ? keywords : (all[idx].keywords ?? []), opening: String(all[idx].opening ?? "") };
  });
}
