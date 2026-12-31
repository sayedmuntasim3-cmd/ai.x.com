import {modelSilhouette} from "./solid-motion.mjs";

// Compare the decoded master against the exact time-dependent section,
// with brightness and motion checks. Low-information comparisons abstain.
export function geometryReviewer(t,stats,width,height){
  const planned=new Map((t.video??[]).filter(v=>v.moment?.data?.drawing?.solid).map(v=>[v.id,v.moment]));
  const checks=new Map();
  for(const r of stats?.drawingReceipts??[]){
    const m=planned.get(r.id),d=m?.data;
    if(!m||m.failed||r.template!=="voiceMechanism")continue;
    const row={id:r.id,shape:d.drawing.solid,verdict:"insufficient",count:0,overlap:0};
    const origin=m.at-d.offset;
    if(d.span>0&&d.span<=10&&Number.isFinite(origin)&&d.actionAt>=0&&d.actionAt<d.span)
      checks.set(r.id,{row,d,origin});
  }
  function observe(id,time,frame){
    const c=checks.get(id);
    if(!c)return;
    const {row,d,origin}=c,clock=time-origin;
    if(clock<0||clock>=d.span)return;
    const mask=modelSilhouette(row.shape,clock,d.actionAt,d.span,width,height);
    // Compare the animated region with the same camera viewing the
    // undeformed model. This separates camera motion from object motion.
    const rest=clock>d.actionAt+.35?modelSilhouette(row.shape,clock,d.span,d.span,width,height):null;
    let seen=0,target=0,hit=0,residual=0,depth=0;
    for(let y=Math.floor(height*.22);y<height*.78;y++)for(let x=Math.ceil(width*.08);x<width*.92;x++){
      const i=y*width+x;
      const lit=frame[i]>79;
      if(rest&&Math.abs(mask[i]-rest[i])>24){
        const change=mask[i]-rest[i];
        c.energy=(c.energy??0)+change*change;
        c.signal=(c.signal??0)+change*(frame[i]-42-rest[i]);
      }
      if(lit)seen++;
      const expected=mask[i]>37;
      if(expected)target++;
      if(expected&&lit)hit++;
      if(expected||lit){
        residual+=Math.abs((frame[i]-42)-mask[i]);
        depth+=Math.max(mask[i],frame[i]-42);
      }
    }
    if(target<16)return;
    row.count++;row.overlap+=2*hit/(target+seen);
    row.lightError=(row.lightError??0)+residual/depth;
    if(!c.first)c.first={mask,frame:Buffer.from(frame)};
    if(clock>d.actionAt+.3){
      let energy=0,signal=0,power=0;
      for(let y=Math.ceil(height*.23);y<height*.77;y++)for(let x=6;x<width-6;x++){
        const i=y*width+x,a=mask[i]-c.first.mask[i],b=frame[i]-c.first.frame[i];
        if(Math.abs(a)>20){energy+=a*a;power+=b*b;signal+=a*b;}
      }
      if(energy>12000){
        row.motion=(row.motion??0)+signal/Math.sqrt(energy*Math.max(1,power));
        row.motionFrames=(row.motionFrames??0)+1;
      }
    }
  }
  function result(){
    return [...checks.values()].map(({row,energy,signal})=>{
      const overlap=row.count?+(row.overlap/row.count).toFixed(3):null;
      const lightError=row.count?+(row.lightError/row.count).toFixed(3):null;
      const motion=row.motionFrames>=3?+(row.motion/row.motionFrames).toFixed(3):null;
      const response=energy>16000?+(signal/energy).toFixed(3):null;
      return {...row,overlap,lightError,motion,response,verdict:row.count<4?"insufficient":overlap<.62||lightError>.32||(response!==null&&response<.4)||(motion!==null&&motion<.35)?"check geometry":"consistent silhouette"};
    });
  }
  return {observe,result};
}

// Detect discontinuities even when the cut itself contains no spoken verb.
export function continuityIssues(t,stats){
  const issues=[],receipts=new Map((stats.drawingReceipts??[]).map(r=>[r.id,r]));
  const groups=new Map();
  for(const v of t.video??[]){
    const m=v.moment,d=m?.data;
    if(!(d?.study && m.template===d.family+"Study" || ["voiceMechanism","flowPath","sectionStudy"].includes(m?.template))||!(d?.span>0)||!Number.isFinite(d.offset))continue;
    const origin=m.at-d.offset,key=JSON.stringify([m.template,d.kind,d.object,d.fluid,d.receiver,Math.round(origin*1000)]);
    if(!groups.has(key))groups.set(key,{origin,span:d.span,parts:[]});
    const r=receipts.get(v.id);
    if(!m.failed&&r?.template===m.template&&r.seconds>0&&r.data?.offset===d.offset&&r.data?.span===d.span&&r.data?.kind===d.kind)
      groups.get(key).parts.push({start:m.at,end:Math.min(v.end,m.at+r.seconds),id:v.id});
    else issues.push({id:v.id,at:m.at,reason:"missing continuation"});
  }
  const tolerance=1/(t.fps||24)+.002;
  for(const {origin,span,parts} of groups.values()){
    let cursor=origin;
    for(const part of parts.sort((a,b)=>a.start-b.start)){
      if(Math.abs(part.start-cursor)>tolerance)issues.push({id:part.id,at:cursor,reason:cursor<part.start?"gap across cuts":"overlap across cuts"});
      cursor=Math.max(cursor,part.end);
    }
    if(parts.length&&cursor<origin+span-tolerance)issues.push({id:parts.at(-1).id,at:cursor,reason:"animation ends early"});
  }
  return issues;
}

// Decoder-confirmed intervals are stronger evidence than a quiet thumbnail.
// Keep them distinct and report the shots touched by a hold across a cut.
export function freezeAttribution(video,freezes){
  return (freezes??[]).filter(f=>Number.isFinite(f.start)&&Number.isFinite(f.end)&&f.end>f.start)
    .map(f=>({start:f.start,end:f.end,shots:video.filter(v=>v.start<f.end&&v.end>f.start)
      .map(v=>({id:v.id,seconds:+(Math.min(v.end,f.end)-Math.max(v.start,f.start)).toFixed(3),
        overlay:Boolean(v.moment&&!v.moment.failed&&v.moment.at<f.end&&v.moment.at+v.moment.seconds>f.start)}))}));
}
