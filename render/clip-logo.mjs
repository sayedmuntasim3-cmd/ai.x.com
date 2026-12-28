/**
 * A burned-in corner logo in a clip, found before the clip is drawn (render-film.mjs, beside clipBars).
 *
 * The critic finds logos only in the finished master (picture-taste.mjs cornerLogo), when the film is already made:
 * the Teton self-test on main after batch 3 (run 51114870495) still blocked on 12 clips with a corner mark, most of them
 * stock clips the film pool took (Held-ladder b2) that no eye had looked at. This reads the same three moments of the
 * clip's own window with the same detector, so what the critic would call a logo is caught here: the shot gives way to
 * a spare, or, with none, the corner is cut away before the clip is framed.
 */
import { spawn } from "node:child_process";
import { cornerLogo } from "./picture-taste.mjs";

/** The share of each side kept when a corner is cut away (the critic's corner patch is 24 % of each side). */
export const LOGO_KEEP = 0.76;

/**
 * The crop that cuts a corner away, before the cover scale. Pure.
 * @param {string} corner top-left | top-right | bottom-left | bottom-right @returns {string} "" for an unknown corner
 */
export function cropAway(corner) {
  const k = LOGO_KEEP;
  const x = /right/.test(corner) ? "0" : `iw*${(1 - k).toFixed(2)}`;
  const y = /bottom/.test(corner) ? "0" : `ih*${(1 - k).toFixed(2)}`;
  return /^(top|bottom)-(left|right)$/.test(corner) ? `crop=iw*${k}:ih*${k}:${x}:${y}` : "";
}

/** The three moments of a window the critic looks at (first, middle, last frame inside 0.15 s of each end). Pure. */
export function lookTimes(at, need) {
  const a = Math.max(0, Number(at) || 0), n = Math.max(0.3, Number(need) || 0.3);
  const pad = Math.min(0.15, n / 4);
  return [a + pad, a + n / 2, a + n - pad];
}

/** @param {string} bin @param {string[]} args @returns {Promise<Buffer>} */
function bytes(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "ignore"] });
    /** @type {Buffer[]} */ const out = [];
    p.stdout.on("data", (d) => out.push(d));
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok(Buffer.concat(out)) : fail(new Error(`${bin} exited ${code}`))));
  });
}

/**
 * Whether the clip's window carries a corner logo the critic would call one.
 * @param {{ file: string, at: number, need: number, ffmpeg?: string, skip?: Set<string>, grab?: (t: number) => Promise<{ gray: Uint8Array, w: number, h: number }> }} o
 *   skip: the corners the film covers with its own text on this shot (ownOverlayCorners); grab: a frame reader (tests)
 * @returns {Promise<{ found: boolean, corner: string, share: number, motion: number }>}
 */
export async function clipLogo(o) {
  // The frame is cover-cropped to 16:9 as the film frames it: a 4:3 news clip read squeezed put its station mark where
  // the critic, reading the finished master, never looks, so 5 bottom-left marks passed the guard (Deepwater 794, 27 Dec).
  const w = 128, h = 72;
  const grab = o.grab ?? (async (/** @type {number} */ t) => {
    const buf = await bytes(o.ffmpeg ?? "ffmpeg", ["-v", "error", "-ss", t.toFixed(2), "-i", o.file, "-frames:v", "1", "-vf", `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=area,crop=${w}:${h},format=gray`, "-f", "rawvideo", "-"]);
    if (buf.length < w * h) throw new Error("no frame");
    return { gray: new Uint8Array(buf.buffer, buf.byteOffset, w * h), w, h };
  });
  const frames = await Promise.all(lookTimes(o.at, o.need).map((t) => grab(t)));
  return cornerLogo(frames, { skip: o.skip });
}

/**
 * A station's name, TV logo or news banner burned into a clip, from the words read off its frames (render/read-text.py).
 * cornerLogo above needs a mark that is bright and solid: on real footage it missed KSTP's see-through mark four times of
 * four and saw logos in bridge rails (I-35W and Tacoma bank moments, 24 Dec 2026), so a bank moment is refused by its words:
 * the same edge zone of the picture holding text in two frames or more. A mark with no letters is not caught. Pure.
 * @param {{ text: string, x: number, y: number, score: number }[][]} frames x, y: the text's middle, 0..1 of the frame
 * @returns {string} the words found, or ""
 */
export function burnedText(frames) {
  const atEdge = (/** @type {{ x: number, y: number }} */ t) => t.y > 0.68 || (t.y < 0.32 && (t.x < 0.35 || t.x > 0.65));
  const seen = frames.map((f) => (f ?? []).filter((t) => t.score >= 0.6 && String(t.text).replace(/[^a-z0-9]/gi, "").length >= 3 && atEdge(t)));
  for (const [i, words] of seen.entries()) {
    for (const w of words) {
      if (seen.some((other, j) => j !== i && other.some((o) => Math.abs(o.x - w.x) < 0.04 && Math.abs(o.y - w.y) < 0.04))) return w.text;
    }
  }
  return "";
}

/** Words of a broadcaster's own mark or banner: a film that carries one carries it elsewhere too, faint or not. Pure. */
export const broadcasterMark = (/** @type {string} */ words) => /news|breaking|\blive\b|channel|tv\b|^[KW][A-Z]{2,3}$/i.test(String(words).trim());
