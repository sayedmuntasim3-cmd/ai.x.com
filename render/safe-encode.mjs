/**
 * One shot never stops a film (23 Dec 2026). Runs 51221128867 and 51227907365 both died in part 1: a corner crop came before an
 * archive film's own crop, ffmpeg refused the box (exit 234), and 12 machines' work was lost for one shot. The order is fixed in
 * render-film.mjs; this is the net under it: a shot whose filters are refused is drawn again plain (its own picture, framed),
 * and if even that cannot be read, as the film's dark ground. Never silent: `onPlain` counts it as a failed shot, so the
 * release gate sees it.
 * @param {(vf: string, input?: string[]) => Promise<any>} encode
 * @param {{ vf: string, frame: string, ground: string[], onPlain: (how: "plain" | "ground", error: unknown) => void }} o
 */
export async function encodeShot(encode, o) {
  try { return await encode(o.vf); } catch (first) {
    // Centred lines (text_align) need ffmpeg 6.1+; older builds centre the block instead.
    if (o.vf.includes("text_align")) { try { return await encode(o.vf.replaceAll(":text_align=C", "")); } catch { /* the plain shot is next */ } }
    // A full disk or a missing ffmpeg is the machine's fault, not the shot's: that must still stop.
    if (/No space left|ENOENT|ENOSPC|ENOMEM|Cannot allocate/i.test(String(first))) throw first;
    try { const r = await encode(o.frame); o.onPlain("plain", first); return r; } catch { /* its picture cannot be read either */ }
    const r = await encode("null", o.ground);
    o.onPlain("ground", first);
    return r;
  }
}
