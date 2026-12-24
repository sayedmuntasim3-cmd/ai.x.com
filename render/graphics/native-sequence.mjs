/** Shared, silent native SVG animation encoder. The scene models are separate
 * from presentation: future landscape and current portrait adapters can use
 * the same deterministic renderer without paying for an outside video model.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import {join,resolve} from "node:path";
import {run} from "../render-film.mjs";
export async function renderNativeSvgSequence({seconds,frameAt,out,workDir,ffmpeg="ffmpeg",fps=30}){
 if(!Number.isFinite(seconds)||seconds<1||seconds>8||fps!==30||typeof frameAt!=="function")throw Error("native graphic duration 1–8s at 30fps required");
 const dir=resolve(workDir);mkdirSync(dir,{recursive:true});const frames=Math.round(seconds*fps);
 for(let i=0;i<frames;i++)writeFileSync(join(dir,String(i).padStart(4,"0")+".svg"),frameAt(i/fps,seconds));
 await run(ffmpeg,["-v","error","-y","-framerate",String(fps),"-start_number","0","-i",join(dir,"%04d.svg"),"-frames:v",String(frames),"-an","-vf","setsar=1","-c:v","libx264","-preset","fast","-crf","19","-pix_fmt","yuv420p","-movflags","+faststart",out]);
 return {out,frames};
}
