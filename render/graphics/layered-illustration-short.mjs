/** Source-reviewed 2.5D illustration renderer using only existing local
 * foreground/background layers. Native independent motion and surface
 * displacement; not live footage, human articulation or fluid simulation.
 * No generated audio, remote calls or model dependencies. */
import {createHash} from "node:crypto";
import {createReadStream,lstatSync,statSync,mkdirSync} from "node:fs";
import {resolve,basename,join} from "node:path";
import {run} from "../render-film.mjs";
const W=1080,H=1920;
const valid=(s,n)=>typeof s==="string"&&s.trim().length>0&&s.length<=n&&!/[\u0000-\u001f]/.test(s);
const sha=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
async function hashFile(p){const h=createHash("sha256");for await(const v of createReadStream(p))h.update(v);return h.digest("hex");}
export function validateLayeredIllustration(spec){
 if(!spec||spec.version!==1||spec.reviewed!==true||!["floating-roof","flood-escape"].includes(spec.motionProfile)||!valid(spec.illustrationBasis,240)||!valid(spec.sourcePage,260)||!valid(spec.sourceCredit,45)||!valid(spec.layerReview,200)||!spec.approximate)throw Error("reviewed approximate layered illustration required");
 const u=new URL(spec.sourcePage);if(u.protocol!=="https:"||u.username||u.password)throw Error("layer source URL invalid");
 for(const a of [spec.background,spec.foreground]){
  if(!a||!valid(a.asset,85)||basename(a.asset)!==a.asset||!/[.](png|jpg|jpeg|webp)$/i.test(a.asset)||!sha(a.sha256)||!["generated-illustration","original-illustration"].includes(a.assetOrigin))throw Error("layer requires reviewed original illustration asset and digest");
 }
 if(spec.background.sha256===spec.foreground.sha256||!spec.foreground.asset.toLowerCase().endsWith(".png"))throw Error("layer foreground must be a distinct transparent PNG");
 const c=spec.crop;
 if(!c||![c.x,c.y,c.w,c.h].every(Number.isInteger)||c.x<0||c.y<0||c.w<2||c.h<2||Math.abs(c.w/c.h-9/16)>.001)throw Error("layered illustration crop must preserve portrait geometry");
 return spec;
}
export async function assertLayeredIllustrationSources(spec,{assetRoot,ffprobe="ffprobe",ffmpeg="ffmpeg"}={}){
 validateLayeredIllustration(spec);if(!assetRoot||lstatSync(assetRoot).isSymbolicLink())throw Error("layer root invalid");
 const paths=[];const sizes=[];
 for(const a of [spec.background,spec.foreground]){
  const file=resolve(assetRoot,a.asset);
  if(lstatSync(file).isSymbolicLink()||!statSync(file).isFile()||await hashFile(file)!==a.sha256)throw Error("layer image digest mismatch");
  const info=JSON.parse(await run(ffprobe,["-v","error","-select_streams","v:0","-show_entries","stream=width,height,pix_fmt","-of","json",file])).streams?.[0];
  const c=spec.crop;if(!info||c.x+c.w>info.width||c.y+c.h>info.height)throw Error("layer crop outside source geometry");
  paths.push(file);sizes.push(info);
 }
 if(sizes[0].width!==sizes[1].width||sizes[0].height!==sizes[1].height||!/(?:rgba|bgra|argb|abgr|yuva|gbrap)/i.test(sizes[1].pix_fmt??""))throw Error("layer foreground must align with background and contain alpha");
 const alpha=await run(ffmpeg,["-v","error","-i",paths[1],"-vf","alphaextract,signalstats,metadata=print:file=-","-frames:v","1","-f","null","-"]);
 const ymin=Number(/lavfi\.signalstats\.YMIN=([0-9.]+)/.exec(alpha)?.[1]),ymax=Number(/lavfi\.signalstats\.YMAX=([0-9.]+)/.exec(alpha)?.[1]);
 if(!Number.isFinite(ymin)||!Number.isFinite(ymax)||ymin>10||ymax<245)throw Error("layer foreground does not contain actual transparent and opaque pixels");
 return {background:paths[0],foreground:paths[1],alpha:{min:ymin,max:ymax}};
}
function field(axis,profile){
 const mask="clip((Y/H-0.30)/0.23,0,1)*min(1,min(X/W,(W-X)/W)*12)*min(1,(H-Y)/H*14)"+(profile==="flood-escape"?"*clip((min(0.90,max(0.20,1.20-1.05*Y/H))-X/W)/0.15,0,1)":"");
 const v=axis==="x"?"16*("+mask+")*(0.7*sin(18*Y/H+T*5)+0.3*sin(30*X/W+T*3))":"14*("+mask+")*(0.65*sin(29*Y/H+T*6+9*X/W)+0.35*sin(16*X/W-T*4))";
 const e="128+"+v;
 return "format=gbrp,geq="+["r","g","b"].map(c=>c+"='"+e+"'").join(":")+",scale=1080:1920:flags=bilinear,format=gbrp";
}
export async function renderReviewedLayeredIllustration(spec,{assetRoot,workDir,seconds=5,ffmpeg="ffmpeg",ffprobe="ffprobe"}={}){
 if(!Number.isFinite(seconds)||seconds<3||seconds>8||!workDir)throw Error("layer duration must be 3–8 seconds");
 const {background,foreground,alpha}=await assertLayeredIllustrationSources(spec,{assetRoot,ffmpeg,ffprobe});
 const dir=resolve(workDir);mkdirSync(dir,{recursive:true});const frames=Math.round(seconds*30),crop=[spec.crop.w,spec.crop.h,spec.crop.x,spec.crop.y].join(":");
 const out=join(dir,"layered-illustration-review.mp4"),escape=spec.motionProfile==="flood-escape",parts=[
  "[0:v]crop="+crop+",scale=1080:1920:flags=lanczos,format=gbrp[b]",
  "[2:v]"+field("x",spec.motionProfile)+"[xm]","[3:v]"+field("y",spec.motionProfile)+"[ym]",
  "[b][xm][ym]displace=edge=mirror,format=rgba"+(escape?"[base]":",split[base][wet]"),
  "[1:v]crop="+crop+(escape?",scale=1080:1920:flags=lanczos,format=rgba,rotate=angle='0.004*sin(t*2.4)':ow=iw:oh=ih:c=none[fg]":",scale=1152:2048:flags=lanczos,format=rgba,rotate=angle='0.019*sin(t*2.6)+0.007*sin(t*5)':ow=iw:oh=ih:c=none[fg]"),
  escape?"[base][fg]overlay=x='(W-w)/2+5*sin(t*2.1)+1.5*t':y='(H-h)/2+5*sin(t*2.4)-2*t':eval=frame:format=auto[m]":"[base][fg]overlay=x='(W-w)/2+18*sin(t*1.9)':y='(H-h)/2+17*sin(t*2.6)':eval=frame:format=auto[m]"
 ];
 if(!escape)parts.push("[4:v]geq=lum='255*clip((Y/H-0.70+0.008*sin(11*X/W+T*4))/0.04,0,1)':cb=128:cr=128,scale=1080:1920:flags=bilinear,format=gray[mask]","[wet][mask]alphamerge[water]","[m][water]overlay=0:0:format=auto[composed]");
 parts.push((escape?"[m]":"[composed]")+"format=yuv420p,drawtext=text='ILLUSTRATION':fontsize=30:fontcolor=white:x=70:y=90:borderw=3:bordercolor=black[v]");
 const maps=["-f","lavfi","-i","nullsrc=size=90x160:rate=30"];
 await run(ffmpeg,["-v","error","-y","-loop","1","-framerate","30","-i",background,"-loop","1","-framerate","30","-i",foreground,...maps,...maps,...(escape?[]:maps),"-filter_complex_threads","2","-filter_complex",parts.join(";"),"-map","[v]","-frames:v",String(frames),"-an","-c:v","libx264","-preset","veryfast","-crf","20","-threads","2","-movflags","+faststart",out]);
 const info=JSON.parse(await run(ffprobe,["-v","error","-show_entries","stream=codec_type,width,height,nb_frames,avg_frame_rate","-of","json",out])),v=info.streams?.[0];
 if(info.streams?.length!==1||v?.codec_type!=="video"||v.width!==W||v.height!==H||Number(v.nb_frames)!==frames||v.avg_frame_rate!=="30/1")throw Error("layered illustration render frame check failed");
 return {file:out,width:W,height:H,frames,seconds:frames/30,ready:false,kind:"native-layered-illustration",alpha,source:spec,basis:"independent illustrative foreground motion and reviewed water-region displacement; not historical footage, articulated walking or a physical simulation"};
}
