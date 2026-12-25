/**
 * Every still moves: a last pass over the finished picture list. `paceVideo` (pacing.mjs) gives every still a camera
 * move, but stills made after it (a text card turned into a held picture, a split shot's tail, a hook or footage-variety
 * swap) arrive with no `move` record, and the finish report calls them frozen (Champlain film, run 49092343416:
 * SC0002-1 4.6 s and SC0047-2 2.9 s, a block). Here each still with no move gets the next one in the house cycle
 * (pacing.mjs nextStillMove: never the same kind and direction as the still before it).
 *
 * A move the script locked as a hold is kept (a written static is a choice). Pure: the input is not changed.
 */
import { nextStillMove } from "./pacing.mjs";

/**
 * @param {any[]} video @param {{ fps?: number }} [o]
 * @returns {{ video: any[], report: { stills: number, given: number, repeatsTurned: number } }}
 */
export function ensureStillMoves(video, o = {}) {
  const fps = o.fps ?? 30;
  let given = 0;
  let repeatsTurned = 0;
  let stills = 0;
  /** @type {{ kind: string, dir: number } | null} */
  let prev = null;
  const out = (video ?? []).map((v) => {
    if (!v.still || v.type === "black" || v.type === "card" && !v.url) return v;
    stills += 1;
    const seconds = Number(v.frames) / fps || Number(v.end) - Number(v.start);
    const held = v.move && v.move.kind === "hold" && v.move.locked === true;
    if (v.move && v.move.kind && v.move.kind !== "hold" && !(prev && prev.kind === v.move.kind && prev.dir === (v.move.dir ?? 1))) { prev = { kind: v.move.kind, dir: v.move.dir ?? 1 }; return v; }
    if (held) { prev = null; return v; }
    const move = nextStillMove(v.move, prev, seconds);
    prev = { kind: move.kind, dir: move.dir };
    if (v.move) repeatsTurned += 1; else given += 1;
    return { ...v, move, motion: v.motion === "none" ? "push" : v.motion };
  });
  return { video: out, report: { stills, given, repeatsTurned } };
}

/** The move of one still that took a shot's place while it was being drawn (a spare photograph for a refused clip: Deepwater SC0028-2 stood frozen).
 * @param {any} v @param {number} [fps] @returns {{ move: any, motion: string }} */
export function movedStill(v, fps = 30) {
  return { move: nextStillMove(v.move, null, Number(v.frames) / fps || Number(v.end) - Number(v.start)), motion: !v.motion || v.motion === "none" ? "push" : v.motion };
}
