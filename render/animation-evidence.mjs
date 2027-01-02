// Receipts prove the renderer's choice. Pixels measure activity in that
// interval, never the identity of the subject or the truth of a reconstruction.
import {geometryReviewer,continuityIssues,freezeAttribution} from "./graphics/visual-verification.mjs";
import {spawn} from "node:child_process";
import {reviewVoice} from "./graphics/voice-router.mjs";
const rate=8,width=64,height=36,size=width*height;
export function animationLedger(t,stats={}){
  const byId=new Map((stats.drawingReceipts??[]).map(r=>[r.id,r]));
  const voice=reviewVoice(t);
  const fates=(stats.drawingFates??[]).map(({id,template,fate,why,actual})=>({id,template,fate,why,actual}));
  const rows=[];
  for(const v of t.video??[]){
    const r=byId.get(v.id),g=v.moment??v.graphic;
    if(!g?.template&&!r?.template)continue;
    const start=v.moment?.at??v.start;
    const end=Math.min(v.end,start+(r?.seconds??g?.seconds??(v.end-start)));
    const same=r?.template===g?.template&&JSON.stringify(r?.data)===JSON.stringify(g?.data);
    const status=g?.failed?"failed":!r?"unverified":!r.template?"missing":!same?"changed":
      !(end>start)?"invalid":end+.001<Math.min(v.end,start+(g.seconds??v.end-v.start))?"trimmed":"matched";
    const row={id:v.id,template:r?.template??g?.template,start,end,status};
    if(r?.data?.kind)row.kind=r.data.kind;
    rows.push(row);
  }
  const issues=continuityIssues(t,stats);
  const lookup=new Map(rows.map(r=>[r.id,r]));
  for(const c of voice.cues){
    const receipt=byId.get(c.id),row=lookup.get(c.id);
    const d=receipt?.data;
    if(c.status!=="planned"||row?.status!=="matched"){
      issues.push({id:c.id,at:c.at,reason:c.status==="planned"?row?.status??"missing":c.status});
      continue;
    }
    const start=row.start-(d?.offset??0);
    const beats=c.beats??[{at:c.at}];
    for(const [i,b] of beats.entries()){
      const actual=start+(d?.beatTimes?.[i]??(i===0?d?.actionAt:NaN));
      const covered=rows.some(r=>r.status==="matched"&&r.start<=b.at&&b.at<r.end&&
        r.kind===c.kind&&Math.abs(r.start-(byId.get(r.id)?.data?.offset??0)-start)<.002);
      if(!covered||!Number.isFinite(actual)||Math.abs(actual-b.at)>.075)
        issues.push({id:c.id,at:b.at,reason:covered?"cue drift":"cut short"});
    }
  }
  // No free text from captions or file paths in the correction queue.
  return {rows,fates,issues,review:[...issues,...voice.review],cues:voice.cues.length};
}

export function frameSurvey(rows,observe){
  const windows=rows.filter(r=>Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.end>r.start)
    .map(({id,start,end})=>({id,start,end,samples:0,changes:0,dark:0,longestHold:0,flags:[]}))
    .sort((a,b)=>a.start-b.start);
  let previous,held=0,index=0,active=[],next=0;
  function ingest(frame){
    if(frame.length!==size)throw Error("Incomplete frame");
    const t=index++/rate;
    while(next<windows.length&&windows[next].start<=t)active.push(windows[next++]);
    active=active.filter(w=>w.end>t);
    if(!active.length){previous=undefined;held=0;return;}
    let bright=0,delta=0,changed=0;
    for(let k=0;k<size;k++){
      if(frame[k]>22)bright++;
      const d=previous?Math.abs(previous[k]-frame[k]):0;
      delta+=d;if(d>12)changed++;
    }
    const moved=changed>=5||delta/size>.7;
    held=moved?0:held+1;
    for(const w of active){
      if(observe)observe(w.id,t,frame);
      if(w.samples&&moved)w.changes++;
      if(bright<size*.01)w.dark++;
      w.samples++;
      w.longestHold=Math.max(w.longestHold,Math.min(w.samples,held)/rate);
    }
    previous=Buffer.from(frame);
  }
  function finish(){
    for(const w of windows){
      if(w.samples<Math.max(1,Math.floor((w.end-w.start)*rate)-1))w.flags.push("missing samples");
      if(w.dark>=2)w.flags.push("dark frames");
      if(w.samples>=12&&w.changes===0)w.flags.push("static window");
      else if(w.longestHold>=2)w.flags.push("long hold");
    }
    return {rate,frames:index,windows};
  }
  return {ingest,finish};
}

export async function inspectAnimationMaster(file,t,stats,ffmpeg="ffmpeg",freezes=[]){
  const ledger=animationLedger(t,stats);
  const out={...ledger,confirmedHolds:freezeAttribution(t.video??[],freezes),measurement:"no windows",pixels:null};
  if(!ledger.rows.length)return out;
  const end=Math.max(...ledger.rows.map(r=>r.end).filter(Number.isFinite));
  if(!(end>0))return {...out,measurement:"invalid intervals"};
  // A retry starts with empty windows and geometry. Never join samples from
  // two decodes or allow a partial stream to count as a finished measurement.
  const failures=[];
  for(const threads of [2,1]){
    const reviewer=geometryReviewer(t,stats,width,height);
    const survey=frameSurvey(ledger.rows,reviewer.observe);
    let reason="decoder error";
    try{
      await new Promise((resolve,reject)=>{
        const child=spawn(ffmpeg,["-v","error","-nostdin","-xerror","-threads",String(threads),"-filter_threads","1","-i",file,"-map","0:v:0","-t",String(end),
          "-an","-sn","-dn","-threads","1","-vf","fps="+rate+",scale="+width+":"+height+":flags=area,format=gray","-f","rawvideo","pipe:1"],
          {stdio:["ignore","pipe","ignore"],timeout:Math.min(900000,60000+end*1500)});
        let rest=Buffer.alloc(0);
        child.stdout.on("data",chunk=>{
          const data=rest.length?Buffer.concat([rest,chunk]):chunk;
          let i=0;
          try {
            for(;i+size<=data.length;i+=size)survey.ingest(data.subarray(i,i+size));
          } catch {
            reason="frame analysis failed";
            child.stdout.pause();
            child.kill();
            return;
          }
          rest=data.subarray(i);
        });
        child.on("error",error=>{reason=error.code==="ENOENT"?"decoder unavailable":"decoder start failed";reject(error);});
        child.on("close",(code,signal)=>{
          if(reason==="frame analysis failed")return reject(Error(reason));
          if(code===0&&!rest.length)return resolve();
          reason=signal?"decoder interrupted":rest.length?"partial frame":"decoder exit "+code;
          reject(Error(reason));
        });
      });
      const pixels=survey.finish();
      if(pixels.frames+1<Math.floor(end*rate)){
        reason="truncated video";
        throw Error(reason);
      }
      const geometry=reviewer.result();
      for(const g of geometry)if(g.verdict!=="consistent silhouette"){
        const w=pixels.windows.find(v=>v.id===g.id);
        if(w){w.flags.push(g.verdict);out.review.push({id:g.id,at:w.start,reason:g.verdict});}
      }
      return {...out,geometry,...(failures.length?{decodeRetries:failures}:{}),measurement:pixels.frames?"sampled":"no frames",pixels};
    }catch{
      failures.push(reason);
      if(reason==="frame analysis failed")return {...out,measurement:"analysis failed",decodeFailures:failures};
      if(reason==="decoder unavailable")break;
    }
  }
  return {...out,measurement:"decode failed",decodeFailures:failures};
}
