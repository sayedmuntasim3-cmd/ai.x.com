import { graphicFor } from "./graphics/from-shot.mjs";
import { drawingInterval } from "../engine/src/film-recipe.mjs";
// Record each original row, even when the edit joins several shots into
// one. A receipt is separate from pixel verification. Do not infer delivery
// from the existence of a graphic in the pre-render plan.
export function captureShotPlan(video){
  return video.map((v,index)=>({index,id:v.id,start:v.start,end:v.end,type:v.type,url:v.url,template:renderedDesign(v)?.template}));
}
export function shotFates(plan,video,stats,requests=[],gaps=[]){
  const receipts=new Map((stats.drawingReceipts??[]).map(r=>[r.id,r]));
  const byId=new Map(video.map(v=>[v.id,v]));
  const shots=plan.map(p=>{
    const v=p.id==null?video[p.index]:byId.get(p.id);
    const entry=(fate,why,into)=>({id:p.id,index:p.index,start:p.start,end:p.end,fate,why,into});
    if(!v){
      const other=video.find(x=>x.start<=p.start+.001&&x.end>=p.end-.001&&x.end>x.start);
      return other?entry("merged","covered by another shot",other.id):entry("replaced","absent from final edit");
    }
    if(v.type==="black")return entry("black","black segment in final edit");
    if(v.type==="card"&&!drawingInterval(v))return entry("text-only","card without a drawing");
    if(v.type!==p.type||v.url!==p.url)return entry("replaced","different media or shot type");
    if(v.end-v.start<p.end-p.start-.001)return entry("trimmed","shorter in final edit");
    if(p.template){
      const receipt=receipts.get(p.id);
      if(!receipt)return entry("unverified","missing receipt");
      if(receipt.template!==p.template)return entry("replaced","different graphic");
      if(v.moment?.failed)return entry("replaced","overlay failed");
    }
    return entry("retained","final timeline");
  });
  const drawings=(stats.drawingFates??[]).map(({index,id,source,sc,template,fate,why,seconds,actual,into,at},i)=>
    ({index,id,source,sc,template,fate,why,seconds,actual,into,at,request:i}));
  for(let i=drawings.length;i<requests.length;i++){
    const {id,source,sc,template,seconds,at}=requests[i];
    drawings.push({id,source,sc,template,seconds,at,request:i,fate:"unverified",why:"no fate recorded"});
  }
  // This denominator is requested time. Two requests can compete for
  // one second on screen, so never report this as timeline coverage.
  const losses=new Map();
  let planned=0, delivered=0, untimed=0;
  const credited=new Map();
  for (const r of drawings) {
    if (!Number.isFinite(r.seconds) || r.seconds<=0) { untimed++; continue; }
    planned+=r.seconds;
    const actual=["drawn","trimmed"].includes(r.fate) && Number.isFinite(r.actual)
      ? Math.max(0,Math.min(r.actual,r.seconds)):0;
    const prior=credited.get(r.id)??0;
    const paid=Math.max(0,actual-prior);
    if (paid) credited.set(r.id,actual);
    delivered+=paid;
    const reason=actual>paid?"shared receipt":r.why??r.fate;
    if (paid<r.seconds) losses.set(reason,(losses.get(reason)??0)+r.seconds-paid);
  }
  const round=n=>Math.round(n*1000)/1000;
  const drawingSeconds={requested:round(planned),credited:round(delivered),untimed,
    topLosses:[...losses].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([reason,n])=>({reason,seconds:round(n)}))};
  const counts=rows=>rows.reduce((a,x)=>{a[x.fate]=(a[x.fate]??0)+1;return a;},{});
  const pictureGaps=gapFates(gaps,video,receipts);
  const gapSeconds={scenes:pictureGaps.length};
  for(const key of ["drawn","black","textOnly","unverified","other"])
    gapSeconds[key]=round(pictureGaps.reduce((sum,g)=>sum+g[key],0));
  return {basis:"timeline and receipts",pictureGaps,summary:{gapSeconds,drawingSeconds,shots:counts(shots),drawings:counts(drawings),planned:requests.length,accounted:drawings.length},shots,drawings};
}

// Capture both sides of repair. An entirely different template replacing
// a request is a new attempt, not delivery of the original drawing.
export function trackDrawings(video,requests,phase,counterParts=undefined){
  const known=new Map();
  for(const r of requests) {
    if(!known.has(r.id)) known.set(r.id,new Set());
    known.get(r.id).add(r.template);
  }
  for(const [index,v] of video.entries()){
    const g=renderedDesign(v,counterParts);
    if(!g?.template || !drawingInterval({...v,graphic:g}) || !drawingInterval(v) || v.id==null || known.get(v.id)?.has(g.template)) continue;
    const source=v.map?"map":g.data?.cinema?"cinema":v.counter?"number":v.chart?"chart":v.sequence||g.data?.sequence?"sequence":
      v.moment?"overlay":/^(span|people|share|clockface|toscale|gauges|cube)$/.test(g.template)?"number":phase;
    requests.push({source,index,id:v.id,template:g.template,data:structuredClone(g.data),
      at:g.at??v.start,seconds:Math.min(v.end-v.start,g.seconds??Infinity)});
  }
}

export function renderedDesign(v,counterParts=undefined){
  if(v.type==="card" && v.map) return {template:v.map.to?"route":"geomap",data:v.map};
  if(v.type==="card") return v.graphic ?? (v.chart || v.counter ? graphicFor(v,{counterParts}) : null);
  return v.type==="clip"&&!v.moment?.failed?v.moment:null;
}

export function drawingSummary(summary){
  const {requested,credited,topLosses}=summary.drawingSeconds;
  return "Drawing seconds planned "+requested+", drawn "+credited+", largest losses "+
    (topLosses.map(x=>x.reason+" "+x.seconds+"s").join(", ")||"none");
}

// Audit every picture-less scene, including scenes with no drawing request.
// Count an overlay only during its actual interval. A missing receipt cannot
// establish that either a drawing or a blank frame reached the master.
function gapFates(gaps,video,receipts){
  if(!Array.isArray(gaps) || !gaps.length) return [];
  const shots=[...video].sort((a,b)=>a.start-b.start);
  let i=0;
  return [...gaps].filter(g=>Number.isFinite(g?.start)&&Number.isFinite(g.end)&&g.end>g.start)
    .sort((a,b)=>a.start-b.start).map(({sc,start,end})=>{
      const row={sc,start,end,drawn:0,black:0,textOnly:0,unverified:0,other:0};
      while(i<shots.length && shots[i].end<=start) i++;
      let cursor=start;
      for(let j=i;j<shots.length && shots[j].start<end;j++){
        const v=shots[j],a=Math.max(cursor,v.start),b=Math.min(end,v.end);
        if(b<=a) continue;
        row.unverified+=a-cursor;
        cursor=b;
        const span=drawingInterval(v),r=receipts.get(v.id);
        if(v.type==="black") row.black+=b-a;
        else if(span){
          const drawn=Math.max(0,Math.min(b,span[1])-Math.max(a,span[0]));
          const verified=r?.template && (r.template===renderedDesign(v)?.template || v.counter && r.template==="counter") && Number.isFinite(r.seconds)
            ? Math.max(0,Math.min(b,span[1],span[0]+r.seconds)-Math.max(a,span[0])):0;
          row.drawn+=verified;
          row.unverified+=drawn-verified;
          row.other+=b-a-drawn;
        } else if(v.type==="card") row.textOnly+=b-a;
        else row.other+=b-a;
      }
      row.unverified+=end-cursor;
      return row;
    });
}
