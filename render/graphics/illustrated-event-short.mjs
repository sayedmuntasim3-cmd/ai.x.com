/** Reviewed portrait illustration with independently animated symbolic
 * event overlay. Not a surveyed utility grid, actual location or footage.
 * Existing local image only; no sound or network service. */
import {createHash} from "node:crypto";
import {createReadStream,lstatSync,statSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve,basename,join} from "node:path";
import {run} from "../render-film.mjs";
const W=1080,H=1920;
const valid=(s,n)=>typeof s==="string"&&s.trim().length>0&&s.length<=n&&!/[\u0000-\u001f]/.test(s);
const sha=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
async function hash(p){const h=createHash("sha256");for await(const v of createReadStream(p))h.update(v);return h.digest("hex");}
export function validateIllustratedEvent(spec){
 if(!spec||spec.version!==1||spec.reviewed!==true||!["power-outage","warning-call"].includes(spec.sceneKind)||!valid(spec.sourcePage,260)||!valid(spec.sourceCredit,45)||!valid(spec.illustrationBasis,200)||!valid(spec.asset,85)||basename(spec.asset)!==spec.asset||!/[.](png|jpg|jpeg|webp)$/i.test(spec.asset)||!sha(spec.sha256)||!["generated-illustration","original-illustration"].includes(spec.assetOrigin)||!valid(spec.visualReview,200))throw Error("reviewed original event illustration required");
 const u=new URL(spec.sourcePage);if(u.protocol!=="https:"||u.username||u.password)throw Error("event source URL invalid");
 const c=spec.crop;if(!c||![c.x,c.y,c.w,c.h].every(Number.isInteger)||c.x<0||c.y<0||c.w<2||c.h<2||Math.abs(c.w/c.h-9/16)>.001)throw Error("event illustration crop must preserve portrait geometry");
 return spec;
}
export async function assertIllustratedEventSource(spec,{assetRoot,ffprobe="ffprobe"}={}){
 validateIllustratedEvent(spec);if(!assetRoot||lstatSync(assetRoot).isSymbolicLink())throw Error("event source root invalid");
 const file=resolve(assetRoot,spec.asset);
 if(lstatSync(file).isSymbolicLink()||!statSync(file).isFile()||await hash(file)!==spec.sha256)throw Error("event illustration asset digest mismatch");
 const v=JSON.parse(await run(ffprobe,["-v","error","-select_streams","v:0","-show_entries","stream=width,height","-of","json",file])).streams?.[0],c=spec.crop;
 if(!v||c.x+c.w>v.width||c.y+c.h>v.height)throw Error("event illustration crop outside source geometry");
 return file;
}
const clamp=x=>Math.max(0,Math.min(1,x));
const e=s=>String(s).replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[x]));
export function illustratedEventFrame(spec,at,seconds){
 validateIllustratedEvent(spec);const t=clamp(at/seconds),power=spec.sceneKind==="power-outage";
 const title=power?"POWER LOST":"FIRST ALARM",left=power?"SUBSTATION":"PATROLMAN",right=power?"VALLEY":"SHERIFF",sub=power?"Conceptual power interruption":"Conceptual warning call";
 const split=clamp((t-.18)/.28),outage=power?clamp((t-.42)/.12):0,arrive=power?0:clamp((t-.43)/.20),x=245+590*split;
 const lit=power?(1-outage):(0.25+.75*arrive);
 const line=power&&outage>.01?'<path d="M245 390H492 M588 390H835" fill="none" stroke="#f5ca8a" stroke-width="8" opacity=".8"/>':`<path d="M245 390H835" fill="none" stroke="#597785" stroke-width="8"/><path d="M245 390H${x.toFixed(2)}" fill="none" stroke="#ffe093" stroke-width="12" stroke-linecap="round"/>`;
 const breakMark=power?`<g opacity="${outage.toFixed(2)}"><circle cx="540" cy="390" r="34" fill="#1d2631" stroke="#ff9f79" stroke-width="4"/><path d="M526 376L554 404 M554 376L526 404" stroke="#ff9f79" stroke-width="9" stroke-linecap="round"/></g>`:`<circle cx="${x.toFixed(2)}" cy="390" r="13" fill="#fff3ae" opacity="${(1-arrive*.62).toFixed(2)}"/>`;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#08111a" stop-opacity=".9"/><stop offset="1" stop-color="#08111a" stop-opacity="0"/></linearGradient></defs><rect width="1080" height="575" fill="url(#fade)"/><g font-family="DejaVu Sans"><text x="65" y="96" font-size="27" font-weight="bold" fill="#f4e6cd">ILLUSTRATION</text><text x="64" y="202" font-size="75" font-weight="bold" fill="#fff1c7">${title}</text><text x="70" y="261" font-size="30" fill="#dfebed">${sub}</text>${line}${breakMark}<circle cx="245" cy="390" r="29" fill="#ffe093" stroke="#334d58" stroke-width="5"/><circle cx="835" cy="390" r="29" fill="#ffe093" opacity="${lit.toFixed(2)}" stroke="#597785" stroke-width="5"/><text x="245" y="474" text-anchor="middle" font-size="33" font-weight="bold" fill="#fff4da">${left}</text><text x="835" y="474" text-anchor="middle" font-size="33" font-weight="bold" fill="#fff4da">${right}</text><text x="68" y="1630" font-size="25" fill="#fff4da" stroke="#101820" stroke-width=".7">${e(spec.sourceCredit)}</text></g></svg>`;
}
export async function renderReviewedIllustratedEvent(spec,{assetRoot,workDir,seconds=4,ffmpeg="ffmpeg",ffprobe="ffprobe"}={}){
 if(!workDir||!Number.isFinite(seconds)||seconds<2||seconds>8)throw Error("illustrated event duration must be 2–8 seconds");
 const file=await assertIllustratedEventSource(spec,{assetRoot,ffprobe}),dir=resolve(workDir),frames=Math.round(seconds*30);mkdirSync(dir,{recursive:true});
 for(let i=0;i<frames;i++)writeFileSync(join(dir,String(i).padStart(4,"0")+".svg"),illustratedEventFrame(spec,i/30,seconds));
 const c=spec.crop,out=join(dir,"illustrated-event-review.mp4");
 const filter=`[0:v]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=2160:3840:flags=lanczos,zoompan=z='1+0.07*on/${frames-1}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps=30,setsar=1[b];[1:v]format=rgba[o];[b][o]overlay=shortest=1:format=auto,format=yuv420p[v]`;
 await run(ffmpeg,["-v","error","-y","-loop","1","-framerate","30","-i",file,"-framerate","30","-start_number","0","-i",join(dir,"%04d.svg"),"-filter_complex_threads","1","-filter_complex",filter,"-map","[v]","-frames:v",String(frames),"-an","-c:v","libx264","-preset","veryfast","-crf","20","-threads","2","-movflags","+faststart",out]);
 const r=JSON.parse(await run(ffprobe,["-v","error","-show_entries","stream=codec_type,width,height,nb_frames,avg_frame_rate","-of","json",out])),v=r.streams?.[0];
 if(r.streams?.length!==1||v?.codec_type!=="video"||v.width!==W||v.height!==H||Number(v.nb_frames)!==frames||v.avg_frame_rate!=="30/1")throw Error("illustrated event frame check failed");
 return {file:out,width:W,height:H,frames,seconds:frames/30,ready:false,kind:"illustrated-event-annotation",source:spec,basis:"original illustration and independently animated conceptual event relation, not footage or actual grid/telephone topology"};
}
