// Record each original row, even when the edit joins several shots into
// one. A receipt is separate from pixel verification. Do not infer delivery
// from the existence of a graphic in the pre-render plan.
export function captureShotPlan(video){
  return video.map((v,index)=>({index,id:v.id,start:v.start,end:v.end,type:v.type,url:v.url,template:(v.moment??v.graphic)?.template}));
}
export function shotFates(plan,video,stats,requests=[]){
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
    if(v.type==="card"&&!v.graphic&&!v.moment)return entry("text-only","card without a drawing");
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
  const drawings=(stats.drawingFates??[]).map(({index,id,template,fate,why,seconds,actual},i)=>({index,id,template,fate,why,seconds,actual,request:i}));
  for(let i=drawings.length;i<requests.length;i++){
    const {id,template}=requests[i];
    drawings.push({id,template,request:i,fate:"unverified",why:"no fate recorded"});
  }
  const counts=rows=>rows.reduce((a,x)=>{a[x.fate]=(a[x.fate]??0)+1;return a;},{});
  return {basis:"timeline and receipts",summary:{shots:counts(shots),drawings:counts(drawings),planned:requests.length,accounted:drawings.length},shots,drawings};
}
