/**
 * A card that gives its beat to the picture beside it "holds" that picture. When the picture is a film clip, the holding passes
 * (card-laws, picture-taste) marked it `still` with `sourceIn: 0`, and the renderer drew the FIRST frame of the file: the
 * Teton film 51131939625 opened on, and twice came back to, "This film is dedicated to the 400 employees ...", and two held
 * clips were refused as text slates and became cards (14 shots in all). Here held footage simply plays on: from where the
 * shot before it stopped, or leading into the shot after it. Pure on everything but the shots it repairs.
 */
const FOOTAGE = /\.(mp4|webm|ogv|mov|m4v|mkv|avi)(?:$|[?#])/i;

/** A film clip that is marked as a still photograph. @param {any} v */
export const frozenFootage = (v) => Boolean(v && v.type === "clip" && v.still === true && FOOTAGE.test(String(v.url ?? "")));

/** @param {any} v how far into its file a shot has come at its end */
const outOf = (v) => (Number(v.sourceIn) || 0) + (Number(v.end) - Number(v.start)) * (Number(v.speed) > 0 && Number(v.speed) < 1 ? Number(v.speed) : 1);
const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;

/**
 * @param {any[]} video the timeline's shots, changed in place
 * @returns {{ id: string, sourceIn: number, from: string | null }[]} the shots that play on now
 */
export function playHeldFootage(video) {
  const list = video ?? [];
  /** @type {{ id: string, sourceIn: number, from: string | null }[]} */
  const done = [];
  list.forEach((v, i) => {
    if (!frozenFootage(v)) return;
    const same = (/** @type {any} */ d) => d && d.url === v.url && !frozenFootage(d);
    const before = [list[i - 1], list[i - 2]].find(same), after = [list[i + 1], list[i + 2]].find(same);
    const sourceIn = before ? r2(outOf(before)) : after ? r2(Math.max(0, (Number(after.sourceIn) || 0) - (Number(v.end) - Number(v.start)))) : Number(v.sourceIn) || 0;
    for (const k of ["still", "move", "frame", "focus", "framing", "crop", "detail"]) delete v[k];
    // `playsOn`: the renderer keeps this in-point and does not look for a better window.
    Object.assign(v, { sourceIn, motion: "none", ...(before || after ? { playsOn: true } : {}) });
    done.push({ id: String(v.id), sourceIn, from: before ? String(before.id) : after ? String(after.id) : null });
  });
  return done;
}
