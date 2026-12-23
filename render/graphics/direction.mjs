// Choose once on the full timeline. Avoid repeating the previous camera
// or the last camera used for this mechanism, even across chapter breaks.
const looks=[
  {name:"approach",orbit:0,push:.036,angle:.47,arc:-.14,elevation:.35,warm:.02},
  {name:"survey",orbit:-.75,push:.012,angle:.32,arc:.17,elevation:.49,warm:-.035},
  {name:"track",orbit:.6,push:.022,angle:.64,arc:-.23,elevation:.31,warm:.055},
  {name:"hold",orbit:0,push:.005,angle:.43,arc:.04,elevation:.41,warm:0}
];
export function directCamera(video){
  let last=-1;
  const seen=new Map();
  for(const v of video){
    const g=v.graphic;
    if(!v.animationPlanned||!g?.data||g.preset||g.template!=="mechanism")continue;
    const key=g.signature||g.data.title;
    let i=0;
    for(const ch of [v.filmTopic,v.id,key].join("|"))i=(31*i+ch.charCodeAt(0))>>>0;
    i%=looks.length;
    while(i===last||i===seen.get(key))i=(i+1)%looks.length;
    last=i;seen.set(key,i);
    const look={...looks[i]};
    const scale=Math.min(1,(v.end-v.start)/5);
    for(const k of ["arc","push","orbit"])look[k]*=scale;
    g.data={...g.data,look,cam:{orbit:look.orbit,push:look.push}};
  }
}
// Serialized into the offline kit. Keep the light behind the drawing,
// independent of the title, captions, and the shot's semantic colour code.
export function light(element,look,t,T){
  if(!look)return;
  const s=.5-.5*Math.cos(Math.PI*t/T);
  const x=46+look.arc*60*(s-.5);
  const color=look.warm>0?"244,163,87":"64,175,218";
  element.style.background="radial-gradient(ellipse at "+x+"% 41%,rgba("+color+",.13),transparent 59%),radial-gradient(ellipse at center,transparent 52%,rgba(2,10,18,.48))";
  if(element.tagName==="CANVAS")element.style.transform="scale("+(1+s*look.push)+")";
}
