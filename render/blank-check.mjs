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

/** Decode once, including cached segments. A graphics shot needs a time
 * series because a single visible frame can hide an otherwise empty shot.
 * @param {{ file:string,seconds:number,ffmpeg?:string,animation?:boolean }} o
 * @returns {Promise<{best:number,blank:boolean,frozen:boolean,truncated:boolean}>}
 */
function measure(o) {
  const seconds = Math.max(0.001, o.seconds);
  const samples = o.animation ? Math.min(120, Math.max(3, Math.ceil(6 * seconds))) : 3;
  const fps = samples / (o.animation ? seconds : Math.max(.5, seconds));
  return new Promise((ok, fail) => {
    execFile(o.ffmpeg ?? "ffmpeg", ["-v","error","-threads","2","-i",o.file,"-an","-filter_threads","1",
      "-vf",`fps=${fps.toFixed(6)},scale=${W}:${H}:flags=area,format=gray16le`,
      "-frames:v",String(samples),"-threads","1","-f","rawvideo","-"],
    {encoding:"buffer",maxBuffer:1<<20,timeout:60000},(err,out)=>{
      if(err) return fail(err);
      const n=W*H, frames=Math.floor(out.length/(2*n));
      const px=new Uint16Array(n);
      let best=0, run=0, longest=0, repeated=0, still=0;
      for(let i=0;i<frames;i++){
        let difference=0;
        for(let j=0;j<n;j++){
          const next=out.readUInt16LE((i*n+j)*2);
          difference+=Math.abs(next-px[j]);
          px[j]=next;
        }
        const d=detail(px);
        best=Math.max(best,d);
        // Ignore brief fades and the thin early strokes of a drawing.
        run=d<.12 ? run+1 : 0;
        longest=Math.max(longest,run);
        repeated=i>0 && difference/(n*256)<.015 ? repeated+1 : 0;
        still=Math.max(still,repeated);
      }
      const gap=Boolean(o.animation && longest>=3 && longest/fps>=.6);
      ok({best,blank:best<BLANK_BELOW || gap,
        frozen:Boolean(o.animation && still>=3 && still/fps>=3),
        truncated:Boolean(o.animation && frames+1<samples)});
    });
  });
}

/** @param {{file:string,seconds:number,ffmpeg?:string}} o */
export async function segmentDetail(o) {
  return (await measure(o)).best;
}

/** @param {{ file:string,seconds:number,ffmpeg?:string,animation?:boolean }} o */
export async function isBlankSegment(o) {
  const {best,blank,frozen,truncated}=await measure(o);
  return {blank,detail:Math.round(best*1000)/1000,...(o.animation ? {frozen,truncated} : {})};
}
