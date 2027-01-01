import { timedStudies } from "../../local/draw-rules.mjs";

// A synonym cannot undo a topic exclusion from an earlier planning pass.
const related = {
  washer:["bearingSeat","washerReaction"], hanger:["hanger-rod-single"], crossbeam:["throughBeam"],
  deckTwist:["torsional-flutter"], bow:["gusset-plate"], plate:["gusset-plate"], truss:["truss-load-path"],
  core:["earth-dam-core"], corrosion:["rebar-corrosion"], expansion:["rebar-corrosion"],
  spill:["spillway"], blockage:["spillway-clog"], ingress:["inundation"], pump:["drain"],
  replacement:["drilling mud"], balance:["drilling mud"], mud:["drilling mud"]
};

// Lower priority than authored, cinematic and spoken mechanism decisions.
// A word cannot move to find a picture. Intersect the statement with the
// available run around the reveal, rather than insisting on sentence cuts.
export function fitStudies(video,words,plan,room,eligible) {
  const parts=[],taken=new Set(),seen=new Map();
  for (const row of timedStudies(words)) {
    const {kind,family,structure,label,detail,cue,reveal,text}=row;
    const template=family+"Study";
    const names=[kind,template,family,"studies","mechanism",...(related[kind]??[])];
    if (names.some(k=>plan?.never?.includes(k))) continue;
    const middle=video.findIndex(v=>v.start<=reveal && reveal<v.end);
    const free=v=>v && eligible(v) && !taken.has(v.id) && !v.sequence && !(v.kinetic && v.text) &&
      !v.animationPlanned && !v.evidence && !v.manual && !v.said;
    if (middle<0 || !free(video[middle])) continue;
    let i=middle,j=middle;
    const connected=k=>!video[k].transition && Math.abs(video[k-1].end-video[k].start)<.002;
    while (i && video[i].start-row.at>=.65 && free(video[i-1]) && connected(i)) i--;
    while (j+1<video.length && row.end-video[j].end>=.65 && free(video[j+1]) && connected(j+1)) j++;
    const at=Math.max(row.at,video[i].start),end=Math.min(row.end,video[j].end),span=end-at;
    if (!(span>=2.35 && span<=8 && span<=room && end-reveal>=.6 && at<=Math.min(reveal+.12,cue+1.5)) ||
        j-i>3 || at-(seen.get(kind)??-Infinity)<90 || at-(parts.at(-1)?.end??-Infinity)<.25) continue;
    const cuts=video.slice(i,j+1);
    if (cuts.some(v=>Math.min(end,v.end)-Math.max(at,v.start)<.5)) continue;
    if (video.some(v=>v.moment?.data?.study && v.moment.data.kind===kind && Math.abs(v.moment.at-at)<90)) continue;
    const prior=video.filter(v=>v.graphic?.template===template || v.moment?.template===template);
    const repeats=parts.filter(p=>p.template===template && !p.data.offset);
    if (prior.some(v=>Math.abs(v.start-at)<10) || repeats.some(v=>at-v.at<10) ||
        [...prior,...repeats].filter(v=>Math.abs((v.start??v.at)-at)<300).length>=3 ||
        names.some(k=>(plan?.most?.[k]??Infinity)<=
          video.filter(v=>[v.graphic?.template,v.graphic?.data?.kind].includes(k)).length+
          parts.filter(p=>!p.data.offset && [p.template,p.data.kind,p.data.family,"studies"].includes(k)).length)) continue;
    seen.set(kind,at);
    room-=span;
    for (const [n,v] of cuts.entries()) {
      taken.add(v.id);
      const start=Math.max(at,v.start);
      const data={study:true,kind,family,structure,label,detail,offset:start-at,span,
        cue:Math.max(0,cue-at),reveal:Math.max(0,reveal-at)};
      parts.push({id:v.id,index:i+n,template,data,at:start,end,
        seconds:Math.min(v.end,end)-start,evidence:text,source:"study"});
    }
  }
  return parts;
}
