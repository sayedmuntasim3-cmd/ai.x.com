/**
 * W10h: the snapped cut times reach the film. snapShots / retimeToWords change `plan.shots`, but the renderer reads the
 * scene lines of `plan.markdown` (s5-C1.md); nothing wrote the new starts back, so every retime was dead for the render
 * (found on the Champlain run 49092343416: replaying the snap brought 4 of 5 late cards to 0, the film still had them late).
 *
 * `writeShotTimes(markdown, shots)` rewrites the time range of each numbered shot "(2) 0:00:10.680-0:00:13.935 ..." in a
 * scene line's SHOTS field to the shot's current start and end (a shot id is "SC0002-2"). Because a cut moves the previous
 * shot's end with it (and across scenes: the last shot of the scene before), the neighbours stay contiguous. A shot with no
 * range in the markdown, or no matching shot, is left alone. Pure; the voice's own times (the scene header) never change.
 */

/** @param {number} sec */
export function clock(sec) {
  const ms = Math.max(0, Math.round(Number(sec) * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(r).padStart(3, "0")}`;
}

/**
 * @param {string} markdown @param {{ id?: string, start?: number, end?: number }[]} shots
 * @returns {{ markdown: string, rewritten: number }}
 */
export function writeShotTimes(markdown, shots) {
  const by = new Map(shots.filter((s) => s?.id && Number.isFinite(Number(s.start)) && Number.isFinite(Number(s.end))).map((s) => [String(s.id), s]));
  let rewritten = 0;
  const lines = String(markdown).split("\n").map((line) => {
    const sc = /^\*\*(SC\d+)\*\*/.exec(line)?.[1];
    if (!sc) return line;
    const at = line.indexOf("| SHOTS:");
    if (at < 0) return line;
    const end = line.indexOf(" | ", at + 8);
    const head = line.slice(0, at), segment = line.slice(at, end < 0 ? line.length : end), tail = end < 0 ? "" : line.slice(end);
    const next = segment.replace(/\((\d+)\)\s+(\d+:\d\d:\d\d(?:\.\d+)?)-(\d+:\d\d:\d\d(?:\.\d+)?)/g, (whole, n, a, b) => {
      const s = by.get(`${sc}-${n}`);
      if (!s) return whole;
      const out = `(${n}) ${clock(Number(s.start))}-${clock(Number(s.end))}`;
      if (out !== whole) rewritten += 1;
      return out;
    });
    return head + next + tail;
  });
  return { markdown: lines.join("\n"), rewritten };
}
