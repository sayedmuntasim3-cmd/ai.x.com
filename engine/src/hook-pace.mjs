/**
 * The pace of the opening: the winners cut 4-8 times in the first 30 seconds, 6 in the middle one (film-recipe.mjs hook.cutsFirst30, 53
 * first minutes). Until 31 Dec 2026 the house asked for 8 at least (proof-numbers.mjs firstThirtyCuts) and this pass stopped at 8, so
 * every film sat at the winners' upper edge and none could reach their middle; both now follow the measured numbers. Every pass before the last one may add a beat there, and four real 23-minute films
 * (20-21 Dec 2026) opened with 9 to 11, the cut coming before the eye has read the picture. Here the surplus goes: a plain shot is
 * given to the picture before it, which holds on; when that would hold too long (two beats of 3.1 s), its seconds are shared by the
 * pictures on both sides, with the cut on the start of a word. Nothing with a number, a graphic of its own, a title or a designed moment is
 * taken, the first shot is never touched, and no picture is held past `maxHold`. Pure on its input list's shots except the ones it lengthens.
 */
export const HOOK_PACE = Object.freeze({ seconds: 30, cuts: 6, maxHold: 6 });

/** A shot the opening can lose without losing something the viewer is told. @param {any} v */
const spare = (v) => v && v.type !== "black" && v.shotType !== "title" && !v.counter && !v.graphic && !v.map && !v.chart && !v.split?.length && !v.highlight && !v.chapterTitle && !v.moment && !v.title && !v.dateStamp && !/\d/.test(String(v.text ?? ""));

/** A plain picture whose seconds may grow. @param {any} v */
const holds = (v) => v?.type === "clip" && Boolean(v.url) && !v.graphic && !v.chapterTitle && v.shotType !== "title" && !v.moment && !v.kinetic && !v.split?.length;

/**
 * One surplus shot given to both its neighbours. The shot after it starts early on its own first frame, so it must be a plain picture too.
 * The gentlest one goes: the shortest, and the change that leaves the shorter longest hold. Changes `out` in place.
 * @param {any[]} out @param {{ fps: number, seconds: number, maxHold: number, words: { start: number }[] }} o
 */
function shareOne(out, o) {
  /** @type {{ i: number, cut: number, hold: number } | null} */
  let best = null;
  for (let i = 1; i + 1 < out.length && Number(out[i + 1].start) < o.seconds; i += 1) {
    const [a, v, b] = [out[i - 1], out[i], out[i + 1]];
    if (!spare(v) || !holds(a) || !holds(v) || !holds(b) || a.url === b.url || Math.abs(Number(a.end) - Number(v.start)) > 0.05 || Math.abs(Number(v.end) - Number(b.start)) > 0.05) continue;
    for (const w of o.words) {
      const at = Math.round(Number(w?.start) * o.fps) / o.fps;
      if (!(at > Number(v.start) + 0.2 && at < Number(v.end) - 0.2)) continue;
      const hold = Math.max(at - Number(a.start), Number(b.end) - at);
      if (hold <= o.maxHold - 0.2 && (!best || hold < best.hold)) best = { i, cut: at, hold };
    }
  }
  if (!best) return null;
  const { i, cut } = best;
  const v = out[i], a = { ...out[i - 1] }, b = { ...out[i + 1] };
  const first = Math.round((cut - Number(v.start)) * o.fps), rest = Number(v.frames) - first;
  a.frames = Number(a.frames) + first; a.end = cut;
  b.frames = Number(b.frames) + rest; b.start = cut;
  for (const x of [a, b]) if (Number.isFinite(Number(x.seconds))) x.seconds = Math.round((x.frames / o.fps) * 1000) / 1000;
  out.splice(i - 1, 3, a, b);
  return { id: String(v.id ?? i), to: `${a.id ?? i - 1} and ${b.id ?? i + 1}`, at: Number(v.start) };
}

/**
 * @param {any[]} video the renderer's shots @param {{ fps?: number, seconds?: number, cuts?: number, maxHold?: number, words?: { start: number }[] }} [o] words: the voice's timed words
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
    if (best < 0) {
      const shared = shareOne(out, { fps, seconds, maxHold, words: o.words ?? [] });
      if (!shared) break;
      given.push(shared);
      continue;
    }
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
