/**
 * The pace of the opening: the winners cut 3-8 times in the first 30 seconds (film-recipe.mjs hook.cutsFirst30), and the house floor is 8
 * (proof-numbers.mjs firstThirtyCuts). Every pass before the last one may add a beat there, and four real 23-minute films
 * (20-21 Dec 2026) opened with 9 to 11, the cut coming before the eye has read the picture. Here the surplus goes: a plain shot is
 * given to the picture before it, which holds on. Nothing with a number, a graphic of its own, a title or a designed moment is
 * taken, the first shot is never touched, and no picture is held past `maxHold`. Pure on its input list's shots except the ones it lengthens.
 */
export const HOOK_PACE = Object.freeze({ seconds: 30, cuts: 8, maxHold: 6 });

/** A shot the opening can lose without losing something the viewer is told. @param {any} v */
const spare = (v) => v && v.type !== "black" && v.shotType !== "title" && !v.counter && !v.graphic && !v.map && !v.chart && !v.split?.length && !v.highlight && !v.chapterTitle && !v.moment && !v.title && !v.dateStamp && !/\d/.test(String(v.text ?? ""));

/**
 * @param {any[]} video the renderer's shots @param {{ fps?: number, seconds?: number, cuts?: number, maxHold?: number }} [o]
 * @returns {{ video: any[], before: number, after: number, given: { id: string, to: string, at: number }[] }}
 */
export function calmHook(video, o = {}) {
  const fps = o.fps ?? 30, seconds = o.seconds ?? HOOK_PACE.seconds, cuts = o.cuts ?? HOOK_PACE.cuts, maxHold = o.maxHold ?? HOOK_PACE.maxHold;
  const out = [...(video ?? [])];
  const opening = () => out.filter((v) => Number(v.start) < seconds).length;
  const before = opening();
  /** @type {{ id: string, to: string, at: number }[]} */
  const given = [];
  while (opening() > cuts) {
    let best = -1, bestHold = Infinity;
    for (let i = 1; i < out.length && Number(out[i].start) < seconds; i += 1) {
      const v = out[i], prev = out[i - 1];
      if (!spare(v) || prev.type !== "clip" || prev.chapterTitle || prev.shotType === "title" || prev.moment || Math.abs(Number(prev.end) - Number(v.start)) > 0.05) continue;
      const hold = (Number(prev.frames) + Number(v.frames)) / fps;
      if (hold <= maxHold + 1e-6 && hold < bestHold) { best = i; bestHold = hold; }
    }
    if (best < 0) break;
    const v = out[best], prev = { ...out[best - 1] };
    prev.frames = Number(prev.frames) + Number(v.frames);
    prev.end = v.end;
    if (Number.isFinite(Number(prev.seconds))) prev.seconds = Math.round((prev.frames / fps) * 1000) / 1000;
    if (v.fadeOut) prev.fadeOut = v.fadeOut;
    out.splice(best - 1, 2, prev);
    given.push({ id: String(v.id ?? best), to: String(prev.id ?? best - 1), at: Number(v.start) });
  }
  return { video: out, before, after: opening(), given };
}
