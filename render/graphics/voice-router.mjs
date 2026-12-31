import {physicalCue,compilePhysics,physicalCorrections} from "./physical-cues.mjs";
import {machineCue,supportState} from "./plant-motion.mjs";
import {subjectResolver,learnInflections,simplifyNarration,loadRelation,carriedLoad} from "./voice-context.mjs";
import {actions} from "./voice-actions.mjs";
import {composeMechanism} from "./compose-mechanism.mjs";

// Normalize subjects separately from predicates. The vocabulary exposed
// to the drawing kit consists entirely of reviewed component names.
const fluid="muddy water|flood water|oil and gas|drilling mud|water|seawater|floodwater|groundwater|rainwater|coolant|oil|steam|gas|air|fuel|mud|slurry";
const destination="breach|gap|opening|valley|field|rig|deck|floor|rock|tunnel|basement|building|garage|station|subway|shaft|room|hull|compartment|chamber|pipe|pipeline|tank|reactor|vessel|conduit|channel|canal|drain|valve|pump|riser|well|lobby|plant|reservoir|intake|outlet|duct|spillway|penstock|generator room|engine room|pump room|turbine hall|parking garage|power plant|reactor building|service tunnel|access tunnel|rail tunnel";
const structure="tank|beam|girder|span|deck|slab|rail|rod|cable|bar|pipe|shaft|column|plate|joint|truss|wall|panel|segment|caisson|pile|tower|pier|foundation|platform|block|walkway|chain|link|eyebar|flange|brace|fastener|bolt|hanger|strut|strand|lining|riser|anchorage|gasket|seal|shell";
const resolveSubject=subjectResolver(structure,fluid);
const article="(?:(?:the|a|an|its) )?";
const actor=new RegExp("^"+article+"(?:(?:steel|concrete|supporting|support|suspension|bridge|roof|deck|main|central|drill|load bearing|precast|tunnel|reinforced concrete) )?("+structure+")s? (.+)$");
const partial=/^(?:part|a section|a portion) of (?:the |a )?(pool deck|deck|slab|roof|ceiling|floor|walkway|platform) (.+?) (?:the |a )?(garage|basement|parking garage|room|hall|tunnel|station|lobby|chamber|river|canal)$/;
const path=new RegExp("^"+article+"("+fluid+") (.+?) "+article+"(?:narrow |broken |surrounding |damaged |main |lower |upper )?("+destination+")s?$");
const reverse=new RegExp("^"+article+"("+destination+")s? (?:(?:was|is|are) (flooded|inundated|filled) (?:by|with)|filled with) ("+fluid+")$");
const crew=new RegExp("^(?:the )?(?:crew|workers|engineers|crane|cranes|jacks) (lifted|raised|hoisted|lowered) "+article+"(?:steel |concrete |precast |bridge )?("+structure+")s?( into (?:place|position))?$");
const allowed={
  sag:"beam girder span deck slab truss walkway cable rail platform",
  buckle:"column brace strut pile rod shaft pipe wall rail shell plate girder beam panel",
  separate:"rod cable chain link eyebar hanger strand bolt pipe riser bar brace",
  fracture:structure.split("|").filter(s=>!["cable","chain","gasket"].includes(s)).join(" "),
  extend:"cable rod bar rail bolt strand hanger pipe girder beam",
  shorten:"cable rod bar rail bolt strand hanger pipe girder beam",
  hoist:"girder beam deck span slab rail truss panel segment caisson platform block walkway pipe",
  lower:"girder beam deck span slab rail truss panel segment caisson platform block walkway pipe",
  lateral:"beam girder span deck slab pier column foundation platform wall tower rail segment",
  descend:"walkway deck platform slab span beam girder",
  settle:"pier column foundation tower platform caisson pile",
};
const canonical={descend:"dropped",sag:"sagged",buckle:"buckled",separate:"snapped",fracture:"cracked",extend:"elongated",shorten:"shortened",hoist:"was hoisted",lower:"was lowered",lateral:"shifted sideways",settle:"settled"};
const safePath=new Set(["breach","gap","opening","valley","pipe","pipeline","conduit","riser","drain","shaft","tunnel","duct","channel","spillway","penstock","canal","valve","pump","intake","outlet","service tunnel","access tunnel","rail tunnel"]);
const inOut=new Set(["enter","leave","pass","across"]);
function partialDrawing(member,receiver){
  // No initiation point, dimension or collapse mechanism is known.
  return {title:"Partial collapse",steps:[member+" section","Into "+receiver],
    parts:[{kind:"path",d:"M25 31H58V37H25ZM102 31H135V37H102Z",fill:.4},
      {kind:"path",d:"M58 31H102V37H58Z",to:{step:1,d:"M58 48H102V54H58Z"},fill:.7,tone:"orange"},
      {kind:"path",d:"M55 62H105",w:.5,label:{text:receiver,x:80,y:68,anchor:"middle"}},
      {kind:"arrow",x1:51,y1:39,x2:51,y2:51,step:1,tone:"orange"}]};
}
const risk=/\b(?:no|not|never|probably|perhaps|apparently|supposedly|claimed|cannot|might|could|if|possibly|would|may|allegedly|reportedly|unsure|speculation|wondered|suspected|imagined|photograph|nearly|alleged|rumou?r|denied|unlikely|expected|feared|reported|claims?|disputed|simulated|theory|tests?|laboratory|training|drill scenario|hypothesis|false|believed|imagine|suppose|risk|warning|model|experiment|simulation|contrary|myth|hypothetical|plan|planned|prediction|incorrect|uncertain|doubt|question|unconfirmed)\b|n['’]t\b|\?/i;
const filler=/^(?:slowly|suddenly|gradually|rapidly|steadily|quickly|finally|then|eventually)$/;

// Learn a conservative phrase table. Unknown predicates never inherit
// their nearest opposite. Conflicting annotations are a build error.
export function trainActions(rows=actions,physical=physicalCue){
  const table=new Map();
  for(const [kind,phrases] of Object.entries(rows)){
    if(kind!=="reject"&&kind!=="partial"&&!inOut.has(kind)&&!Object.hasOwn(allowed,kind))throw Error("Unknown action "+kind);
    for(const phrase of phrases){
      const triggers=[...phrase.matchAll(/\[([a-z]+)\]/g)];
      if(triggers.length!==(kind==="reject"?0:1))throw Error("Check the action word in "+phrase);
      const key=phrase.replace(/[\[\]]/g,"");
      if(table.has(key))throw Error("Conflicting action: "+key);
      table.set(key,{kind,trigger:triggers[0]?.[1]});
    }
  }
  const learned=learnInflections(table);
  return (line,context="")=>{
    const text=line.map(w=>String(w.text).trim().toLowerCase()).join(" ");
    if(!text||text.length>240||!/[.!]$/.test(text))return;
    if(!risk.test(context)||carriedLoad(context)){
      const transfer=loadRelation(line,text,context);
      if(transfer)return transfer;
    }
    if(risk.test(text)||risk.test(context))return;
    // Strip time and quantity only from the subject side. Never convert
    // a place, year or measured quantity into an action or diagram scale.
    const location=/^(?:In|Near|At) [A-Z][a-z]+(?: [A-Z][a-z]+){0,2}, /.exec(line.map(w=>String(w.text).trim()).join(" "));
    const raw=text.slice(location?.[0].length??0,-1)
      .replace(/^(?:(?:in|by|during) (?:18|19|20)\d\d|then|later|finally|meanwhile|afterward|at first|over time|at (?:its|the) peak|from that moment|either way|in the (?:days|months|weeks) before the disaster),? /,"")
      .replace(/^(?:more than |about |over )?(?:(?:a|an|half|and|one|two|three|four|five|six|seven|eight|nine|ten|twenty|hundred|thousand|million|billion|[0-9]+) ){1,10}(?:tons|gallons|cubic feet|cubic meters) of /,"")
      .replace(/^(water|oil|gas) per second /,"$1 ")
      .replace(/ (?:all at once|every second|where people were trapped|in a [a-z]+ sheet)$/,"");
    const direct=simplifyNarration(raw,line.map(w=>w.text).join(" "));
    const model=direct&&physical(direct,line,context);
    if(model)return model;
    const ref=direct&&resolveSubject(direct,context);
    const clean=ref?.text??direct;
    if(!clean)return;
    const support=supportState(clean,line);
    if(support)return support;
    if(!/^[a-z ]+$/.test(clean))return;
    const machine=machineCue(clean,line);
    if(machine)return machine;
    let s=clean.split(" ").filter(w=>!filler.test(w)).join(" ").replace(/\b(?:had|has|have) been /,"was ").replace(/\b(?:had|has|have) /,"").replace(/\bwere /,"was ");
    // A fine surface crack does not establish a through-fracture.
    const hairline=/^(?:a |the )?hairline crack (opened|formed|appeared|developed) (?:along|in|on) (?:the |a )?(?:steel |concrete )?(beam|girder|column|wall|deck|slab|pier|shell|lining|plate|foundation)$/.exec(s);
    if(hairline){
      const [,action,object]=hairline;
      const at=line.find(w=>w.text.toLowerCase()===action)?.start;
      if(!(at>line[0].start&&Number.isFinite(at)))return;
      const drawing={title:"Hairline crack",steps:[object,"Crack appears"],parts:[
        {kind:"rect",x:26,y:28,width:108,height:32,fill:.22},
        {kind:"path",d:"M58 44L66 43L72 45L81 42L88 43L99 41",tone:"orange",step:1,w:.55}
      ]};
      return {kind:"fracture",basis:"hairline",action,object,at,drawing,model:"voice-actions-v1"};
    }
    const reversed=reverse.exec(s);
    if(reversed){
      if(!/^(water|seawater|groundwater|rainwater|floodwater|flood water|muddy water)$/.test(reversed[3])&&(reversed[2]??"filled")!=="filled")return;
      s=reversed[3]+" entered the "+reversed[1];
    }
    const over=/^(?:the )?water (flowed|flows|poured|spilled|rushed) over (?:the |a )?(spillway|chute)$/.exec(s);
    if(over){
      const at=line.find(w=>w.text.toLowerCase()===over[1])?.start;
      const view=composeMechanism("Water flowed over the "+over[2]+".");
      if(at>line[0].start&&view)return {kind:"overflow",action:over[1],at,object:over[2],drawing:view.data,model:"voice-actions-v1"};
      return;
    }
    const f=path.exec(s),a=actor.exec(s),c=crew.exec(s),part=partial.exec(s);
    if(!f&&!a&&!c&&!part)return;
    const object=part?.[1]??f?.[3]??c?.[2]??a[1];
    const predicate=part?part[2]:f?f[2]:c?"was "+c[1]+(c[3]??""):a[2];
    if(/^(?:cracks|fractures|drops|leaks|falls)$/.test(predicate)&&!table.has(predicate))return;
    const match=table.get(predicate)??learned.get(predicate);
    if(!match||match.kind==="reject")return;
    const kind=match.kind,trigger=reversed?(reversed[2]??"filled"):match.trigger;
    const basis=ref?"previous subject":reversed?"passive":!table.has(predicate)?"inflection":null;
    if(part){
      if(kind!=="partial")return;
    }else if(f){
      if(!inOut.has(kind)||kind==="pass"&&!safePath.has(object))return;
      if(kind==="across"&&!["field","rig","deck","floor","valley"].includes(object))return;
      if(!/^(?:floodwater|flood water|muddy water|seawater|groundwater|rainwater|water)$/.test(f[1]) && /^(?:flood|seep)/.test(match.trigger))return;
    }else if(!allowed[kind]?.split(" ").includes(object))return;
    const word=line.find(w=>String(w.text).trim().toLowerCase().replace(/[.!]$/,"")===trigger);
    if(!word||!Number.isFinite(word.start)||!(word.start>line[0].start))return;
    if(part)return {kind,object,receiver:part[3],at:word.start,action:trigger,model:"voice-actions-v1",drawing:partialDrawing(object,part[3])};
    const drawing=f?null:composeMechanism("The "+(object==="tank"?"shell":object)+" "+canonical[kind]+".");
    if(object==="tank"&&drawing)drawing.data.title="Tank shell fracture";
    if(!f&&!drawing)return;
    return {kind,object,action:trigger,at:word.start,model:"voice-actions-v1",...(basis?{basis}:{}),
      ...(f?{fluid:f[1]}:{drawing:drawing.data})};
  };
}
export const voiceAction=trainActions();

// Read the existing word clock. Never treat a mid-sentence pause or a
// dropped punctuation mark as the end of a conditional statement.
// Join a single unambiguous machine changing state over successive
// sentences. Keep the original words and their times for every beat.
export function* narratedActionClauses(words,classify=voiceAction){
  let pending;
  for(const row of actionSentences(words,classify)){
    if(pending){
      const e=pending.event,plural=/s$/.test(e.object)&&e.object!=="landing gear";
      const ref= /^(?:then |later )?(it|they) ([a-z ]+)[.!]$/.exec(row.text.toLowerCase());
      const gap=row.line[0].start-pending.line.at(-1).start;
      if(!row.event&&ref&&plural===(ref[1]==="they")&&gap>0&&gap<=2&&!risk.test(row.text)){
        const line=pending.line.concat(row.line);
        const phrase=pending.phrase+" then "+ref[2];
        const event=machineCue(phrase,line);
        if(event&&event.beats.length===e.beats.length+1){
          pending={...pending,line,text:pending.text+" "+row.text,phrase,event};
          continue;
        }
      }
      yield pending;
      pending=null;
    }
    if(row.event?.beats)pending={...row,phrase:row.event.object+" "+row.text.toLowerCase().split(row.event.object+" ").at(-1).slice(0,-1)};
    else yield row;
  }
  if(pending)yield pending;
}
function* actionSentences(words,classify){
  let line=[],previous="",priorEnd;
  for(const w of words){
    for(const token of String(w.text??"").trim().split(/\s+/)){
      if(!token)continue;
      line.push({text:token,start:w.start});
      if(!/[.!?]$/.test(token))continue;
      const text=line.map(x=>x.text).join(" ");
      if(line.length<=50 && line.every((x,i)=>Number.isFinite(x.start)&&(!i||x.start>=line[i-1].start&&x.start-line[i-1].start<=2)))
      {
        const recent=Number.isFinite(priorEnd)&&line[0].start>=priorEnd&&line[0].start-priorEnd<=2;
        const context=recent?previous:risk.test(previous)?"uncertain":"";
        const event=classify(line,context);
        if(event)yield {line,text,previous,event};
        else {
          yield {line,text,previous};
          if(!risk.test(previous+" "+text) && !/\b(?:before|until|rather|instead|almost|not|but|unless|without|though|whether|avoid|prevent|case|possible|scenario|supposed|designed)\b/i.test(text)){
            // Only an independently stated subject and predicate may stand
            // alone. Keep the original evidence and the exact word times.
            const split=line.findIndex((w,i)=>i>0 && /,$/.test(w.text) && /^and$/i.test(line[i+1]?.text));
            if(split>0){
              for(const clause of [line.slice(0,split+1),line.slice(split+2)]){
                if(!clause.length)continue;
                const clean=clause.map(w=>({...w,text:w.text.replace(/,$/,".")}));
                const found=classify(clean,"");
                if(found)yield {line:clean,text,previous,event:found};
              }
            }
          }
        }
      }
      priorEnd=line.every((w,i)=>Number.isFinite(w.start)&&(!i||w.start>=line[i-1].start&&w.start-line[i-1].start<=2))?line.at(-1).start:undefined;
      previous=text;line=[];
    }
  }
}

// Review is local to one timeline. Keep references to the existing captions,
// not another copy of the user's narration or a cross-film training cache.
const technical=/\b(?:water|steam|gas|oil|flow|load|pressure|column|deck|dam|slab|valve|engine|tunnel|concrete|crane|steel|pump|beam|cable|pipe|structure|spillway|foundation|turbine|rail|wall|bridge|tower|reservoir|shaft|hull|reactor|well|tank|generator|platform)s?\b/i;
const change=/\b(?:broke|buckled|carried|collapsed|snapped|leaked|flowed|poured|escaped|failed|opened|jammed|closed|fell|shifted|spread|eroded|seeped|dropped|fractured|sagged|pumped|drained|entered|flooded|rose|sank|surged|swelled|cracked|lifted|lowered|tilted|twisted|ruptured|slipped|slid|stopped|built|installed|pushed|rotated|expanded|compressed|rushed|struck|gave way)\b/i;
export function reviewVoice(t){
  const words=(t.captions??[]).flatMap(c=>c.words??[]),video=t.video??[];
  const cues=[],review=[];
  for(const {line,text,event,previous} of narratedActionClauses(words)){
    const at=event?.at??line[0].start;
    if(!event && (!technical.test(text)||!change.test(text)))continue;
    const shot=video.find(v=>v.start<=at&&at<v.end);
    if(!shot)continue;
    const m=shot.moment;
    const on=m&&!m.failed&&m.at<=at&&m.at+m.seconds>at;
    const graphic=on?m:!m?shot.graphic:null;
    if(event){
      const exact=graphic?.data?.drawing?.solid===event.drawing?.solid&&graphic?.data?.kind===event.kind&&graphic?.data?.object===event.object&&
        graphic?.data?.fluid===event.fluid&&graphic?.data?.receiver===event.receiver&&graphic?.data?.source===event.source&&(!event.beats||JSON.stringify(graphic?.data?.drawing?.steps)===JSON.stringify(event.drawing.steps));
      cues.push({id:shot.id,at,...(event.beats?{beats:event.beats}:{}),kind:event.kind,object:event.object,fluid:event.fluid,receiver:event.receiver,basis:event.basis,source:event.source,
        status:exact?"planned":graphic?"other graphic":"unplaced"});
    }else if(!graphic&&!review.some(r=>r.id===shot.id)){
      review.push({id:shot.id,at,reason:risk.test(previous+" "+text)?"qualified":"check narration"});
    }
  }
  return {model:"voice-actions-v1",timedWords:words.length,punctuated:words.some(w=>/[.!?]$/.test(String(w.text).trim())),cues,
    review:review.filter(r=>!cues.some(c=>c.id===r.id))};
}

// Before adding reviewed phrases, compare every change to the same voice.
// This is a dry run. A proposal cannot mutate the live vocabulary.
export function trialActions(words,extra){
  const proposed={...actions};
  const classifier=extra.physics?compilePhysics([...physicalCorrections,...extra.physics]):physicalCue;
  for(const [kind,rows] of Object.entries(extra)){
    if(kind==="physics")continue;
    if(!Object.hasOwn(actions,kind)||!Array.isArray(rows))throw Error("Invalid review label");
    proposed[kind]=[...actions[kind],...rows];
  }
  const snapshot=classify=>[...narratedActionClauses(words,classify)].filter(x=>x.event).map(({event:e})=>
    ({at:e.at,kind:e.kind,object:e.object,fluid:e.fluid,receiver:e.receiver,action:e.action}));
  const before=snapshot(voiceAction),after=snapshot(trainActions(proposed,classifier));
  const diff=(a,b)=>{const keys=new Set(b.map(r=>JSON.stringify(r)));return a.filter(r=>!keys.has(JSON.stringify(r)));};
  return {added:diff(after,before),lost:diff(before,after)};
}
