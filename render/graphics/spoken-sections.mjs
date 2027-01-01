// Whole narrated relations. No topic, project, shot ID or supplied brief can
// substitute for a spoken action. A failure requires the full sequence.
import {narratedActionClauses} from "./voice-router.mjs";
import {learnedMotion} from "./motion-learning.mjs";
const rules=[
  ["zone",/^(?:in concrete, )?this (?:failure )?is called punching shear[.!]$/i,["punching"]],
  ["shear",/^(?:the |a )?slab (?:is |was )?(?:pushed|forced) down around (?:the |a )?column until (?:a |the )?cone of concrete breaks free,? and (?:the )?slab drops[.!]?$/i,["down","breaks","drops"]],
  ["joint",/^(?:(?:the )?(?:place|point) where )?(?:a |the )?slab (?:meets|rests on|sits on) (?:a |the )?column[.!]?$/i,["meets|rests|sits"]],
  ["compression",/^(?:the )?concrete (?:handles|resists|carries|takes) (?:the )?(?:squeezing forces|compression|compressive forces)[.!]?$/i,["squeezing|compression|compressive"]],
  ["tension",/^(?:steel bars|reinforcing bars|rebar|reinforcing steel)(?: (?:inside|in) (?:the )?concrete)?(?:, called rebar,)? (?:handles?|resists?|carr(?:y|ies)|takes?) (?:the )?(?:stretching forces|tension|tensile forces)[.!]?$/i,["stretching|tension|tensile"]],
  ["rust",/^when (?:water|moisture)(?: and salt)? (?:reach|reaches) (?:the )?(?:steel|rebar) (?:inside|in) (?:the )?concrete, (?:the )?(?:steel|rebar) (?:rusts|corrodes)[.!]?$/i,["water|moisture","reach|reaches","rusts|corrodes"]],
  ["spall",/^(?:(?:engineers|we) call (?:the )?(?:flaking and breaking|flaking|breaking away) of (?:the )?concrete spalling|(?:the )?concrete (?:spalled|flakes off|broke away))[.!]?$/i,["flaking|spalled|flakes|broke"]]
];
const clean=w=>String(w.text).toLowerCase().replace(/[.,!]$/,"");
const timing=(line,re)=>line.find(w=>new RegExp("^("+re+")$").test(clean(w)))?.start;
const incompatible=/\b(?:alleged|hypothetical|suppose|imagine|denied|false|disputed|myth|incorrect|untrue|unconfirmed|misleading|fictional|theory|rumou?r|simulation|might|could|would|if|never|not)\b|n['’]t\b/i;
export function* spokenStudies(words){
  for(const {line,text,previous,event} of narratedActionClauses(words)){
    if(line.length<=36 && (event?.kind==="transfer" || (!incompatible.test(previous) && !incompatible.test(text)))){
      const rule=rules.find(([,re])=>re.test(text));
      if(rule)yield {line,text,kind:rule[0],times:rule[2].map(re=>timing(line,re))};
      else if(event)yield {line,text,kind:event.kind,times:event.beats?.map(b=>b.at)??[event.at],event,previous};
      else {
        const change=learnedMotion(line);
        if(change)yield {line,text,kind:change.kind,times:[change.at],change};
      }
    }

  }
}
const banned={zone:"punching-shear","shear":"punching-shear",rust:"rebar-corrosion"};
// Fit one explanation across a run of replaceable cuts, or none at all.
// The renderer may send each cut to a different worker. Every fragment has
// its own absolute offset in the SAME drawing, including the camera clock.
export function spokenSections(video,words,plan,room,eligible){
  const result=[],used=new Set(),taken=new Set();
  for(const {line,text,kind,times,change,event,previous} of spokenStudies(words)){
    const template=event?(event.fluid?"flowPath":"voiceMechanism"):change?"trend":"sectionStudy";
    const names=[template,kind,banned[kind],event?.object,event?.source,event?.receiver,event?.fluid,event?.drawing?"mechanism":null].filter(Boolean);
    if(names.some(k=>plan?.never?.includes(k)))continue;
    const first=line[0].start,last=line.at(-1).start;
    const i=video.findIndex(v=>v.start<=first&&first<v.end);
    let j=video.findIndex(v=>v.start<=last&&last<v.end);
    // Finish an action during an immediately following silent hold. Do not
    // extend over another word or a new picture, even if the new cut is short.
    const tail=video[j+1],head=video[j];
    if(i>=0 && j>=i && tail?.held && tail.still && head.still && head.url===tail.url &&
       tail.end-last<=2.6 && (head.end-times.at(-1)<.6 || head.end-video[i].start<2.65) &&
       !words.some(w=>w.start>last && w.start<tail.end))j++;
    if(i<0||j<i||j-i>3||change&&i===j)continue;
    const start=Math.max(video[i].start,Math.min(first-.25,video[i].end-.8));
    // Do not carry a short voice event into unrelated narration.
    const next=event && words.find(w=>w.start>last && w.start<video[j].end);
    const end=next?next.start:video[j].end,span=end-start;
    if(event && (end-video[j].start<.6 || event.drawing && (event.at-start<.4-1e-8||end-event.at<.9)))continue;
    if(event?.beats && (end-times.at(-1)<.85||times.some((t,k)=>k&&t-times[k-1]<.65)))continue;
    if(span<2.4||span>10||span>room||first-start>1.3||end-last>2.6||end-times.at(-1)<.6||
       times.some((x,n)=>!Number.isFinite(x)||x<start||x>=end||n&&x<=times[n-1]))continue;
    const cuts=video.slice(i,j+1);
    if(cuts.some((v,n)=>!eligible(v)||taken.has(v.id)||v.end-v.start<.75||
       n&&(Math.abs(v.start-cuts[n-1].end)>.001||v.transition)))continue;
    if([video[i-1],video[j+1]].some(v=>v&&(v.moment||v.graphic||v.type==="card")))continue;
    const key=event?[kind,event.object,event.fluid].join("/"):change?template:kind;
    if(event && result.some(g=>g.event && start-g.end<12))continue;
    if(used.has(key)||video.some(v=>v.graphic?.data?.kind===kind||(banned[kind] && v.graphic?.preset===banned[kind] && Math.abs(v.start-start)<45)||
       change&&v.graphic?.template==="trend"&&Math.abs(v.start-start)<45))continue;
    if(names.some(k=>result.filter(r=>r.names.includes(k)).length+
      video.filter(v=>v.graphic?.template===k||v.graphic?.data?.kind===k||v.graphic?.preset===k).length>=(plan?.most?.[k]??Infinity)))continue;
    used.add(key);
    const group={names,parts:[],end,event};
    for(const [n,v] of cuts.entries()){
      taken.add(v.id);
      const at=Math.max(start,v.start);
      const data={kind,...(event?.beats?{beatTimes:times.map(t=>t-start)}:{}),offset:at-start,span,cue:(change?.start??first)-start,
        ...(event?{object:event.object,...(event.source?{source:event.source}:{}),...(event.receiver?{receiver:event.receiver}:{}),actionAt:event.at-start,...(event.fluid?{fluid:event.fluid}:{drawing:event.drawing})}:change?{direction:change.direction,actionAt:change.at-start}:{times:times.map(x=>x-start)})};
      group.parts.push({index:i+n,id:v.id,template,data,seconds:Math.min(v.end,end)-at,at,evidence:text,
        ...(event?{model:event.model,action:event.action,...(event.basis?{basis:event.basis}:{}),...(event.basis==="previous subject"?{context:previous}:{})}:change?{model:"motion-v1",score:change.score,action:change.action}:{})});
    }
    result.push(group);room-=span;
  }
  return result.flatMap(g=>g.parts);
}
