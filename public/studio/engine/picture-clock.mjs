/**
 * The film's clock: every shot has at least a few frames, and the joined picture is as long as its sound.
 *
 * Measured on run 51360071052 (Old River, 23 Dec 2026): a planned drawing ended 7 ms before its scene did, so the shot
 * after it was 0 frames long. Its file held no picture, and joining it with `concat -c copy` gave every later shot of
 * that part the same time: from 0:40 to the end the picture ran 97 to 100 seconds ahead of the voice, and every reading
 * of "the picture under this line" read another line's picture.
 */

/** Fewer frames than this is a flicker, not a shot (0.2 s at 30 fps). */
export const LEAST_FRAMES = 6;

/** A joined picture may differ from its plan by this much, no more (seconds). */
export const CLOCK_SLACK = 0.25;

/**
 * A shot of fewer than `LEAST_FRAMES` frames gives its time to the shot before it (the first shot: to the one after).
 * No other time moves, and the film keeps its number of frames.
 * @param {any[]} video the picture list (not changed) @param {{ least?: number }} [o]
 * @returns {{ video: any[], given: { id: string, to: string, frames: number }[] }}
 */
export function dropSlivers(video, o = {}) {
  const least = o.least ?? LEAST_FRAMES;
  /** @type {any[]} */
  const out = [];
  /** @type {{ id: string, to: string, frames: number }[]} */
  const given = [];
  /** @type {any} */
  let waiting = null;
  for (const shot of video ?? []) {
    let v = shot;
    if (waiting) {
      // The film opens on a sliver: the shot after it starts earlier.
      given.push({ id: String(waiting.id), to: String(v.id), frames: Number(waiting.frames) || 0 });
      v = { ...v, start: waiting.start, frames: Number(v.frames) + (Number(waiting.frames) || 0) };
      waiting = null;
    }
    if (Number(v.frames) >= least || !Number.isFinite(Number(v.frames))) { out.push(v); continue; }
    const p = out[out.length - 1];
    if (!p) { waiting = v; continue; }
    given.push({ id: String(v.id), to: String(p.id), frames: Number(v.frames) || 0 });
    out[out.length - 1] = { ...p, end: v.end, frames: Number(p.frames) + (Number(v.frames) || 0), ...(v.fadeOut ? { fadeOut: v.fadeOut } : {}) };
  }
  if (waiting) out.push(waiting); // a film of one sliver stays as it is
  return { video: out, given };
}

/**
 * Whether a joined picture keeps the plan's time. A picture that runs early or late puts every later shot under another line.
 * @param {number} seconds the joined picture's length @param {number} frames the frames planned for it @param {number} fps
 * @returns {{ ok: boolean, off: number, why: string }} `off` in seconds (negative = the picture is short)
 */
export function clockCheck(seconds, frames, fps) {
  const want = frames / fps;
  const off = Math.round((Number(seconds) - want) * 1000) / 1000;
  const ok = Number.isFinite(off) && Math.abs(off) <= CLOCK_SLACK;
  return { ok, off, why: ok ? "" : `the joined picture is ${Number(seconds).toFixed(2)} s, its plan is ${want.toFixed(2)} s: the pictures would run ${off < 0 ? "ahead of" : "behind"} the voice` };
}
