import { inDigits } from "../../engine/src/spoken-digits.mjs";
import { machineEvents, processEvents } from "./machines.mjs";
// Match complete spoken sentences across caption boundaries, then bind the
// action to its own word. No match on a title, a topic keyword or a question.
import { layerEvents,layers } from "./layers.mjs";
import { COLD_OPEN, MOMENT_OPEN } from "../../engine/src/cold-open.mjs";
// The film opens on pictures: inside the cold open's window no drawing stands, chosen by rule or planned by hand (visual-plan.mjs).
// A film long enough to have a cold open (as cold-open.mjs has it); a clip of a few seconds has no opening to protect.
export const inOpening = (v, video) => Number(video.at(-1)?.end) > COLD_OPEN.minClimaxAt && Number(v.start) < MOMENT_OPEN.untilSeconds;
export const stage = 5;
function deckMotion(ending){
  // Keep the verb last in the match for the word clock. The rest of the
  // sentence must describe the motion, including cycles if we repeat it.
  const subject="^(?:the |a )?(?:bridge )?deck (?:began to |started to )?(twist|twists|twisted)";
  const edges=",? (?:with )?one (?:side|edge) (?:rising|rose) (?:while|as|and) the other (?:fell|falling|dropped)";
  return new RegExp(subject+"(?="+edges+(ending?",?"+ending:"")+"[.!]?$)");
}
const events = [
  ...layerEvents,
  ...machineEvents,
  ["dam", /\b(?:dam|embankment|crest of the dam)\b.{0,35}?\b(gave way|breached|broke apart|sagged|collapsed|failed)\b/, "Dam breach", "Breach opens"],
  ["surge", /\b(flow) through the breach\b/, "Breach outflow", "Water surges"],
  ["surge", /\b(?:flood|wave|surge|torrent|wall of water)\b.{0,24}?\b(struck|swept|carried off|hit|rushed|surged|slammed)\b/, "Flood front", "Water surges"],
  // Opposing edges are evidence of twist, not by themselves of flutter or failure.
  ["deck-oscillation", deckMotion(" and the twisting grew larger with every cycle"), "Deck twist", "Growing oscillation"],
  ["deck-twist", deckMotion(""), "Deck twist", "Opposite edges move"],
  ["bridge", /\b(?:bridge|viaduct|bridge deck|bridge span)\b.{0,24}?\b(collapsed|fell|gave way|broke apart)\b/, "Span collapse", "Deck falls"],
  ["building", /\b(?:tower|building|floors|apartment block|parking garage)\b.{0,24}?\b(collapsed|fell|pancaked|gave way)\b/, "Structural collapse", "Floors fall"],
];
export const hasSimulation=kind=>events.some(e=>e[0]===kind && e[4]!==2);
function sentences(captions) {
  const all=[], words=[];
  const flush=()=>{if(words.length)all.push(words.splice(0));};
  for(const c of captions) {
    const tokens=String(c.text??"").trim().split(/\s+/);
    const list=c.words?.length?c.words:tokens.map((text,i)=>({text,start:c.start+(c.end-c.start)*i/tokens.length,estimated:true}));
    // ASR tokens may carry leading spaces or a whole phrase. Match on
    // normalized tokens but retain each supplied timestamp.
    for(const item of list) for(const token of String(item?.text??"").trim().split(/\s+/)){
      if(!token)continue;
      const w={...item,text:token};
      if(words.length && w.start-words.at(-1).start>2) flush();
      words.push(w);
      if(/[.!?]["’”]?$/.test(w.text)) flush();
    }
  }
  flush();
  return all;
}
export function voiceScenes(captions,level=stage) {
  const out=[];
  for(const words of sentences(captions)){
    const text=words.map(w=>w.text.toLowerCase()).join(" ");
    if(/\b(no|never|not|without|might|could|may|would|if|whether|rumou?r\w*|alleg\w*|reportedly|planned|prevent\w*|simulation|risk of|ruled out|believed|almost)\b|n['’]t\b|\?/.test(text))continue;
    const matches=events.filter(e=>(e[4]??1)<=level).map(e=>[e,e[1].exec(text)]).filter(x=>x[1]);
    if(!matches.length)continue;
    const [[kind,,title,outcome,phase=1],m]=matches[0];
    const index=text.slice(0,m.index+m[0].lastIndexOf(m.slice(1).find(Boolean))).split(" ").length-1;
    const w=words[index];
    if(!Number.isFinite(w?.start))continue;
    out.push({kind,title,outcome,phase,at:w.start,estimated:!!w.estimated,evidence:m[0]});
  }
  return out;
}

// Preserve original assets, cue IDs, durations, real video, quotes and
// authored graphics. Only the display layer of an eligible slot changes.
export function directScenes(t,level=stage){
  const cuts=[],last=new Map(),video=t.video??[];
  // The breach drawing is two banks of fill washing away: true for an earth dam only, and there is no concrete view.
  const built=t.structure??t.visualPlan?.structure;
  for(const e of voiceScenes(t.captions??[],level)){
    if((e.kind==="dam" && built && built!=="earth-dam") || t.visualPlan?.never?.includes(e.kind)) continue;
    const i=video.findIndex(v=>v.start<=e.at && v.end>e.at);
    const v=video[i];
    if(!v || inOpening(v,video) || v.animationPlanned || v.graphic || v.chapterTitle || v.title || v.chip || v.highlight || v.split?.length ||
       v.map || v.moment || v.chart || v.counter || v.locked || v.owner || v.illustration || v.kit || v.style==="paper" || v.frame==="print" ||
       (v.type!=="clip" && v.type!=="card") || (v.type==="clip"&&!v.still) ||
       /^(title|quote|map|diagram|document|timeline|stat|photo-designed)$/.test(v.shotType)) continue;
    if(v.end-v.start<2.3 || v.end-e.at<.45 || e.at-(last.get(e.kind)??-Infinity)<40 ||
       [video[i-1],video[i+1]].some(b=>b?.graphic?.template==="mechanism"))continue;
    if(processEvents.some(([kind])=>kind===e.kind)){
      // Avoid a static card waiting for a late cue, keep protected images
      // and leave room to read the change after the spoken verb.
      if(v.coldOpen || /owner/i.test(String(v.licence??"")) || v.end-e.at<2 || e.at-v.start>3)continue;
      const limit=t.visualPlan?.most?.[e.kind];
      if(Number.isFinite(limit) && video.filter(s=>s.graphic?.signature===e.kind).length>=limit)continue;
    }
    if(e.kind==="deck-twist" || e.kind==="deck-oscillation"){
      const minimum=e.kind==="deck-oscillation"?3:1.6;
      if(v.end-e.at<minimum || v.coldOpen || /owner/i.test(String(v.licence??"")))continue;
    }
    const data=e.phase===2 ? {...layers(e),actionAt:e.at-v.start} : {title:e.title,steps:["Reconstruction",e.outcome],simulation:e.kind,
      eventAt:e.at-v.start};
    const graphic={template:"mechanism",data,evidence:e.evidence,signature:e.kind};
    const next={...v,graphic,animationPlanned:true,animationPhase:e.phase,type:"card",shotType:"diagram",text:e.title,
      still:false,motion:"none",kinetic:false,held:false,url:null,sourcePageUrl:null,licence:null};
    for(const key of ["move","frame","focus","backdrop","speed","spares","sourceTitle","fileHash","relevance"])delete next[key];
    video[i]=next;
    cuts.push({...e,id:v.id,start:v.start,end:v.end,reason:"added",actionAt:data.eventAt??data.actionAt,signature:e.kind});
    last.set(e.kind,e.at);
  }
  return cuts;
}

// Bind each section to a complete, affirmative clause. Two negative clauses
// describe actual failures. Match them literally, including the negation.
const operationRules = [
  ["stackLift", /^(?:when )?the blowout preventer was (raised|lifted) from the sea ?floor(?: and examined, the answer was inside)?[.!]?$/],
  ["pipeBuckling", /^(?:the |a )?drill pipe (?:had |has )?(buckled) and (?:moved|shifted) off[ -]cent(?:er|re)[.!]?$/],
  ["blockedRam", /^the (?:blind )?shear ram could not fully (close) on (?:the )?(?:drill )?pipe in that position(?:,? and so it could not seal)?[.!]?$/],
  ["slurryReturn", /^(?:the )?cement (?:is|was) (pumped) down to seal the bottom and the gap around the casing[.!]?$/],
  ["fluidContrast", /^(?:then )?the heavy (?:drilling )?mud (?:is|was) (replaced) (?:with|by) lighter sea ?water[.!]?$/],
  ["lineReading", /^(?:this time,? )?the kill line read (zero|0)[.!]?$/],
  ["expandingGas", /^(?:when the crew finally realized what was happening, )?the gas was (?:already )?(rising)(?: fast)?[.!]?$/],
  ["podDischarge", /^(?:in one, )?the miswiring had (drained) (?:a|the) battery(?:, so that pod could not work)?[.!]?$/],
  ["valveWiring", /^(?:in the other, )?a critical valve was (?:also )?(miswired)[.!]?$/],
  ["waterColumn", /^(?:it was drilling a well called [a-z0-9-]+, )?in (about|approximately|roughly) ([a-z0-9, -]+) feet of water(?:, (?:about |approximately )?[a-z0-9 -]+ miles off the coast of [a-z -]+)?[.!]?$/]
];

export function operationCues(captions) {
  const cues=[], history=[];
  const lines=sentences(captions);
  for(const [index,words] of lines.entries()){
    const phrase=words.map(w=>w.text.toLowerCase()).join(" ");
    const context=history.slice(-3);
    history.push(words.some(w=>w.estimated) ? "" : phrase);
    if(words.some(w=>w.estimated || !Number.isFinite(w.start))) continue;
    for(const [template,re] of operationRules){
      const m=new RegExp(re.source,"d").exec(phrase);
      if(!m)continue;
      // Use the side view when the next sentence discusses bending.
      // Otherwise the existing top view is the more direct explanation.
      if(template==="pipeBuckling" && !/\b(?:pressure|pressures)\b.*\b(?:bent|bending)\b/i.test(
          (lines[index+1]??[]).map(w=>w.text).join(" ")))continue;
      if(template==="blockedRam" && !context.some(line=>/^(?:the |a )?drill pipe (?:had |has )?buckled and (?:moved|shifted) off[ -]cent(?:er|re)[.!]$/.test(line)))continue;
      if(["podDischarge","valveWiring"].includes(template) && !context.some(line=>/^(?:its |the )?two control pods had both been wired wrongly[.!]$/.test(line)))continue;
      if(template==="expandingGas" && !/\b(?:well|drill pipe|kill line|drilling mud)\b/.test(context.join(" ")))continue;
      const at=words[phrase.slice(0,m.indices[1][0]).trim().split(/\s+/).filter(Boolean).length]?.start;
      if(!Number.isFinite(at))continue;
      const cue={template,at,evidence:phrase};
      if(template==="waterColumn"){
        const value=inDigits(m[2]);
        if(!/^(?:[1-9]\d{0,4}|[1-9]\d?,\d{3})$/.test(value))continue;
        cue.label="≈"+Number(value.replace(",","")).toLocaleString("en-US")+" ft";
      }
      cues.push(cue);
    }
  }
  return cues;
}
