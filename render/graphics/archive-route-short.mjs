/** Documentary route illustration over a reviewed archival map.
 * A manually reviewed approximate trace, not a recreated flood boundary,
 * speed model, or time-accurate animation. Uses only the local source map. */
import {createHash} from "node:crypto";
import {createReadStream,mkdirSync,writeFileSync,lstatSync,statSync} from "node:fs";
import {join,resolve,basename} from "node:path";
import {run} from "../render-film.mjs";

const W=1080,H=1920;
const esc=s=>String(s).replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[x]));
const str=(s,n)=>typeof s==="string"&&s.trim().length>0&&s.length<=n&&!/[\u0000-\u001f]/.test(s);
const sha=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=W&&p[1]>=0&&p[1]<=H;
async function fileHash(p){const h=createHash("sha256");for await(const data of createReadStream(p))h.update(data);return h.digest("hex");}
export function validateArchiveRoute(spec){
 if(!spec||spec.version!==1||spec.reviewed!==true||spec.approximate!==true||!str(spec.asset,80)||basename(spec.asset)!==spec.asset||!/[.](jpg|jpeg|png|webp)$/i.test(spec.asset)||!sha(spec.sha256)||!str(spec.sourceTitle,100)||!str(spec.sourcePage,260)||!/^https:\/\//.test(spec.sourcePage)||!str(spec.licence,60)||!str(spec.sourceCredit,50)||!str(spec.routeReview,240)||!str(spec.distanceLabel,20)||!str(spec.heading,35)||!str(spec.insetLabel,35))throw Error("reviewed archival route source, licence and approximate trace required");
 const u=new URL(spec.sourcePage);if(u.protocol!=="https:"||u.username||u.password)throw Error("archive route source URL invalid");
 if(!["left","up","right","down"].includes(spec.north))throw Error("archive route north orientation required");
 const c=spec.crop;
 if(!c||![c.x,c.y,c.w,c.h].every(Number.isInteger)||c.x<0||c.y<0||c.w<2||c.h<2||Math.abs(c.w/c.h-9/16)>.001)throw Error("archive route crop must preserve 9:16 geometry");
 if(!Array.isArray(spec.points)||spec.points.length<3||spec.points.length>100||!spec.points.every(point))throw Error("archive route points outside frame");
 if(!Array.isArray(spec.labels)||spec.labels.length<2||spec.labels.length>5||spec.labels.some(l=>!str(l.text,30)||!point(l.pin)||!point(l.label)||l.label[0]>W-240))throw Error("archive route labels invalid");
 if(Math.hypot(spec.points[0][0]-spec.labels[0].pin[0],spec.points[0][1]-spec.labels[0].pin[1])>12||Math.hypot(spec.points.at(-1)[0]-spec.labels.at(-1).pin[0],spec.points.at(-1)[1]-spec.labels.at(-1).pin[1])>12)throw Error("origin/destination labels must match trace endpoints");
 return spec;
}
function partialRoute(points,t){
 let lengths=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
 let distance=lengths.reduce((a,b)=>a+b,0)*t;const out=[points[0]];
 for(let i=0;i<lengths.length;i++){
  if(distance>=lengths[i]){out.push(points[i+1]);distance-=lengths[i];continue;}
  const a=points[i],b=points[i+1],f=lengths[i]?distance/lengths[i]:0;out.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]);break;
 }
 return out.map(p=>p.map(x=>x.toFixed(1)).join(",")).join(" ");
}
/** Only the vector overlay; source map beneath it is never reimagined. */
export function archiveRouteFrame(spec,at,seconds){
 validateArchiveRoute(spec);
 const t=Math.min(1,Math.max(0,(at-.10)/(seconds-.65))),path=partialRoute(spec.points,t),end=path.split(" ").at(-1).split(",");
 const z=(1.22-.22*Math.min(1,Math.max(0,at/(seconds-1/30)))).toFixed(5);
 const north={left:"←",up:"↑",right:"→",down:"↓"}[spec.north];
 const labels=spec.labels.map((l,i)=>{
  const reveal=i===0?0:i===spec.labels.length-1?.93:.44;
  const alpha=Math.max(0,Math.min(1,(t-reveal)*15));
  if(alpha<=0&&i>0)return "";
  const size=32,width=Math.max(164,Math.min(420,l.text.length*19+32));
  return `<g opacity="${i===0?1:alpha.toFixed(2)}"><path d="M${l.pin.join(" ")}L${l.label[0]+8} ${l.label[1]+22}" stroke="#152a37" stroke-width="4" fill="none"/><circle cx="${l.pin[0]}" cy="${l.pin[1]}" r="12" fill="#f0c05a" stroke="#152a37" stroke-width="4"/><rect x="${l.label[0]}" y="${l.label[1]}" width="${width}" height="58" rx="5" fill="#f7ead1" stroke="#152a37" stroke-width="3"/><text x="${l.label[0]+14}" y="${l.label[1]+38}" font-size="${size}" font-weight="bold" fill="#152a37">${esc(l.text)}</text></g>`;
 }).join("");
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><defs><linearGradient id="paper" x2="0" y2="1"><stop stop-color="#f7ead1" stop-opacity=".98"/><stop offset="1" stop-color="#f7ead1" stop-opacity=".7"/></linearGradient></defs><g font-family="DejaVu Sans"><rect width="1080" height="1920" fill="#f1e1ba" opacity=".10"/><rect x="45" y="75" width="990" height="294" rx="8" fill="url(#paper)"/><text x="80" y="130" font-size="30" font-weight="bold" fill="#173746">${esc(spec.heading)}</text><text x="77" y="257" font-size="96" font-weight="bold" fill="#11344a">${esc(spec.distanceLabel)}</text><text x="82" y="309" font-size="35" fill="#173746">${esc(spec.insetLabel)}</text><text x="865" y="419" font-size="35" font-weight="bold" fill="#152a37">N ${north}</text><g transform="translate(220 600) scale(${z}) translate(-220 -600)"><polyline points="${path}" stroke="#f2be5c" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".96"/><polyline points="${path}" stroke="#166c89" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="${end[0]}" cy="${end[1]}" r="15" fill="#fff2b2" stroke="#166c89" stroke-width="6"/>${labels}</g><rect x="45" y="1650" width="990" height="110" rx="6" fill="#f7ead1" opacity=".96"/><text x="70" y="1692" font-size="29" font-weight="bold" fill="#152a37">Approximate route · not flood extent</text><text x="70" y="1733" font-size="25" fill="#152a37">${esc(spec.sourceCredit)}</text></g></svg>`;
}
export async function assertArchiveRouteSource(spec,{assetRoot,ffprobe="ffprobe"}={}){
 validateArchiveRoute(spec);if(!assetRoot||lstatSync(assetRoot).isSymbolicLink())throw Error("archive route source root invalid");
 const file=resolve(assetRoot,spec.asset);
 if(lstatSync(file).isSymbolicLink()||!statSync(file).isFile()||await fileHash(file)!==spec.sha256)throw Error("archive route asset digest mismatch");
 const probe=JSON.parse(await run(ffprobe,["-v","error","-select_streams","v:0","-show_entries","stream=width,height","-of","json",file])).streams?.[0];
 const c=spec.crop;if(!probe||c.x+c.w>probe.width||c.y+c.h>probe.height)throw Error("archive route crop outside source image");
 return file;
}
export async function renderReviewedArchiveRoute(spec,{assetRoot,workDir,seconds=6,ffmpeg="ffmpeg",ffprobe="ffprobe"}={}){
 validateArchiveRoute(spec);
 if(!Number.isFinite(seconds)||seconds<3||seconds>8||!assetRoot||!workDir)throw Error("archive route duration and local source required");
 const file=await assertArchiveRouteSource(spec,{assetRoot,ffprobe}),c=spec.crop;
 const dir=resolve(workDir);mkdirSync(dir,{recursive:true});const frames=Math.round(seconds*30);
 for(let i=0;i<frames;i++)writeFileSync(join(dir,String(i).padStart(4,"0")+".svg"),archiveRouteFrame(spec,i/30,seconds));
 const out=join(dir,"archive-route-review.mp4"),filter=`[0:v]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=2160:3840:flags=lanczos,zoompan=z='1.22-0.22*on/${frames-1}':x='iw*220/1080*(1-1/zoom)':y='ih*600/1920*(1-1/zoom)':d=1:s=1080x1920:fps=30,setsar=1[b];[1:v]format=rgba[o];[b][o]overlay=shortest=1:format=auto,format=yuv420p[v]`;
 await run(ffmpeg,["-v","error","-y","-loop","1","-framerate","30","-i",file,"-framerate","30","-start_number","0","-i",join(dir,"%04d.svg"),"-filter_complex_threads","1","-filter_complex",filter,"-map","[v]","-frames:v",String(frames),"-an","-c:v","libx264","-preset","veryfast","-crf","19","-threads","2","-movflags","+faststart",out]);
 const result=JSON.parse(await run(ffprobe,["-v","error","-show_entries","stream=codec_type,width,height,nb_frames,avg_frame_rate","-of","json",out]));
 const v=result.streams?.[0];if(result.streams?.length!==1||v?.codec_type!=="video"||v.width!==W||v.height!==H||Number(v.nb_frames)!==frames||v.avg_frame_rate!=="30/1")throw Error("archive route render frame check failed");
 return {file:out,width:W,height:H,frames,seconds:frames/30,ready:false,kind:"archival-map-annotation",source:{...spec},basis:"reviewed historical map, approximate path annotation, no simulation or sound"};
}
