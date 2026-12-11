/**
 * J1 gate: a rendered shot with nothing on it (a plain vignette, a flat colour) is found by measuring it.
 * Three frames of the segment are shrunk to 64x36 grey; the mean absolute SECOND difference along both axes is
 * ~0 for a smooth gradient (a vignette) or a flat colour, and clearly above it for words, a diagram or a picture.
 * Fixed grain averages away in the shrink. Cheap: one ffmpeg call per segment.
 */
import { execFile } from "node:child_process";

export const W = 64;
export const H = 36;
/** Below this the frame is blank. A text card measures > 0.6, a picture > 2, a vignette ~0.05. */
export const BLANK_BELOW = 0.4;

/** @param {Uint16Array | number[]} px grey W*H, 16-bit @returns {number} detail in 8-bit grey levels */
export function detail(px, w = W, h = H) {
  let sum = 0; let n = 0;
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
    const c = px[y * w + x];
    sum += Math.abs(px[y * w + x - 1] - 2 * c + px[y * w + x + 1]) + Math.abs(px[(y - 1) * w + x] - 2 * c + px[(y + 1) * w + x]);
    n += 2;
  }
  return n ? sum / n / 256 : 0;
}

/**
 * The most detail found in any of the segment's frames (0..1 of its length).
 * @param {{ file: string, seconds: number, ffmpeg?: string }} o
 * @returns {Promise<number>}
 */
export function segmentDetail(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const fps = 3 / Math.max(0.5, o.seconds);
  return new Promise((ok, fail) => {
    execFile(ffmpeg, ["-v", "error", "-i", o.file, "-vf", `fps=${fps.toFixed(4)},scale=${W}:${H}:flags=area,format=gray16le`, "-frames:v", "3", "-f", "rawvideo", "-"], { encoding: "buffer", maxBuffer: 1 << 20 }, (err, out) => {
      if (err) return fail(err);
      const frames = Math.floor(out.length / (W * H * 2));
      if (!frames) return ok(0);
      let best = 0;
      const px = new Uint16Array(frames * W * H);
      for (let i = 0; i < px.length; i += 1) px[i] = out.readUInt16LE(i * 2);
      for (let i = 0; i < frames; i += 1) best = Math.max(best, detail(px.subarray(i * W * H, (i + 1) * W * H)));
      ok(best);
    });
  });
}

/** @param {{ file: string, seconds: number, ffmpeg?: string }} o @returns {Promise<{ blank: boolean, detail: number }>} */
export async function isBlankSegment(o) {
  const d = await segmentDetail(o);
  return { blank: d < BLANK_BELOW, detail: Math.round(d * 1000) / 1000 };
}
