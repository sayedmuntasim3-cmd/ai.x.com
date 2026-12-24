// Long-form hydraulic explainers. Only interpret complete, aligned sentences.
// Each match selects physical geometry, never a project, year or shot ID.
// The geometry is an EARTH dam's (a sloped bank with a core), so the structure type is data the script brings
// (<script>.visuals.json "structure"): anything else, or nothing said, gets no dam section, only the drawings
// that show a line's own numbers. Planned drawings come first, and the film's limits (film-laws.mjs) hold.
import {filmRecipe} from "../../engine/src/film-recipe.mjs";
import {LAW} from "../film-laws.mjs";
import {spokenAt} from "../visual-plan.mjs";
import {inOpening} from "./voice-scenes.mjs";
/** Three circles and a bare year explain no mechanism: never drawn. */
const WEAK=new Set(["plan","risk","monitor","alert","delivery","barrier","calendar"]);
/** Drawn from the line's own numbers, with no structure in the picture: true for any subject. */
const ANY=new Set(["ratio","speed"]);
const rules=[
 ["ratio","Damage estimate",/\b(\w+) out of (\w+) (?:buildings|houses|homes)\b/i],
 ["speed","Filling rate",/\bfrom (\w+) (?:foot|feet) (?:a|per) day to (\w+)\b/i],
 ["route","Flood progression",/\b(?:flood went on to|flood swept through|the water finally reached|flood reached|flood wave reached)\b/i],
 ["sediment","Suspended sediment",/\b(?:soil is moving|carrying soil|muddy water means|sediment load)\b/i],
 ["foundations","Foundation movement",/\b(?:houses were lifted|off their foundations|moved off its foundation)\b/i],
 ["rescue","Rope recovery",/\b(?:pulled out on ropes|hauled up by rope|rope rescue)\b/i],
 ["time","Warning window",/\b(?:had about an hour|time to evacuate|time to prepare|evacuation window)\b/i],
 ["calendar","Project chronology",/\b(?:18|19|20)\d\d\b/],
 ["loss","Flood exposure",/\b(?:homes and farms|buildings .{0,40}damaged|damage .{0,50}estimated|lost homes|displaced families)\b/i],
 ["slide","Slope instability",/\b(?:slide into the opening|sliding down|slope failure|slope stability)\b/i],
 ["compact","Soil compaction",/\b(?:packed tight|carefully packed|compaction|compacted)\b/i],
 ["seal","Foundation seal",/\b(?:seal it|seal the (?:rock|joints)|set hard like mortar|under the dam|under the trench)\b/i],
 ["fill","Embankment layers",/\b(?:soil and rock|fine soil|fine material|wind.?blown silt|granular fill)\b/i],
 ["monitor","Inspection cycle",/\b(?:safety program|dam safety|review and repair|independent review|independent panel|design review|inspect(?:ors|ion)?)\b/i],
 ["delivery","Emergency relief",/\b(?:pay claims|claims (?:program|to)|trailers were brought|assistance act|disaster relief)\b/i],
 ["capacity","Inflow balance",/\b(?:let out only|water out|water finally reached|water demand|inflow)\b/i],
 ["quakes","Seismic loading",/\b(?:seismically active|earthquake|ground shaking)\b/i],
 ["tilt","Wall inclination",/\b(?:leaned back|wall angle|slope ratio)\b/i],
 ["joint","Connected fractures",/\b(?:open joints|cracks were larger|more connected|water moves through rock|fractured rock)\b/i],
 ["plan","Construction sequence",/\b(?:construction contract|construction began|work began|construction phase|during construction|dam builders|dam was finished)\b/i],
 ["risk","Design review",/\b(?:design (?:decisions|ideas)|built to its specifications|flaw was in the design|review group|geologists|concerns about the site)\b/i],
 ["grain","Particle migration",/\b(?:few grains|soil particles|soil itself|grain size)\b/i],
 ["bore","Test bore",/\b(?:drilled|drilling|test.borings|boreholes|rows of holes)\b/i],
 ["filtering","Drainage path",/\b(?:filters catch|filter lets water|blocks? the soil)\b/i],
 ["profile","Trench profile",/\b(?:steep|leaned back|feet deep|narrow.key)\b/i],
 ["slope","Material loss",/\b(?:hole kept growing|hole got bigger|stripped of soil|houses were lifted|lifted off their foundations)\b/i],
 ["wet","Surface seepage",/\b(?:wet spot|near the base of the dam|from the rock|seeping out)\b/i],
 ["rock","Rock fabric",/\b(?:hot ash|volcanic rock|lava)\b/i],
 ["vortex","Reservoir vortex",/\bwhirlpool\b/i],
 ["alert","Warning network",/\b(?:evacuat\w*|send warnings|warnings spread|officially warned|warnings that went out|warning system)\b/i],
 ["ice","Seasonal runoff",/\b(?:heavy snow|snowmelt|began to melt)\b/i],
 ["instrument","Pore pressure",/\b(?:monitoring wells|instruments inside|every reading|measure the water pressure|piezometers?)\b/i],
 ["screen","Particle retention",/\b(?:filters?|sieve)\b/i],
 ["arch","Load transfer",/\b(?:arching|less tightly squeezed|sand near the wall|press down|leans on the glass)\b/i],
 ["stress","Hydraulic pressure",/\b(?:hydraulic fracturing|full pressure|pressure could open|water pressure)\b/i],
 ["void","Rock cavity",/\b(?:caves?|cavit(?:y|ies)|open fissures)\b/i],
 ["curtain","Grout curtain",/\b(?:cement|grout(?:ing)?|(?:grout|drought) curtain|drilling|drilled|boreholes?|rows of holes)\b/i],
 ["key","Cutoff trench",/\b(?:trenches|trench|trench walls|steep rock walls|narrow.key|wider trench)\b/i],
 ["mud","Sediment transport",/\b(?:muddy|sediment|soil is moving|carrying soil|soil once it began|carrying it away|grains of sand)\b/i],
 ["spring","Seepage inspection",/\b(?:clear water|water was clear|springs?|seep(?:ing|age)|leaks?|trickle|checked until dark)\b/i],
 ["rock","Rock joints",/\b(?:rhyolite|fissures?|joints?|fractured|cracks?|cracked|geology|volcanic rock|flaw in the rock|ground beneath)\b/i],
 ["erosion","Internal erosion",/\b(?:piping|erosion|erodes?|eroding|washes? away|gap is a little wider|through the soil|stop the water)\b/i],
 ["rise","Water level",/\b(?:it rose|water stood|stood about|rise in level|water level)\b/i],
 ["spill","Spillway section",/\bspillways?\b/i],
 ["outlet","Outlet capacity",/\b(?:outlets?|let out|discharge)\b/i],
 ["stage","Filling sequence",/\b(?:first time it (?:holds?|held)|being filled|new dam is filled|filling rate|raised in careful steps|raise the reservoir|reservoir (?:rose|level|was nearly)|feet a day|foot a day|doubling the filling|groundwater|first filling)\b/i],
 ["core","Compacted fill",/\b(?:earth[- ]fill(?:ed)?|earth dam|soil and rock|packed (?:tight|pile)|fine (?:soil|material)|silt|core|inside the dam|material that stops)\b/i],
 ["edge","Abutment",/\b(?:canyon wall|right abutment|ends of the dam|floor of the canyon|side of the canyon|deep canyon|toe of the dam)\b/i],
 ["notch","Breach section",/\b(?:breach|hole had opened|crest fell|huge gap|of the dam was still standing|river still runs|growing opening)\b/i],
 ["rate","Flow rate",/\b(?:cubic feet|gallons|cubic meters|cubic metres|cubic yards)\b/i],
 ["impact","Floodplain",/\b(?:flood (?:swept|carried|went|reached)|lifted off their foundations|houses were|floodwaters?|downstream|flood damage|buried the power plant)\b/i],
 ["storage","Reservoir storage",/\b(?:reservoir|irrigation water|flood control)\b/i],
 ["barrier","Defence layers",/\b(?:lines? of defen[cs]e|first defen[cs]e|survive it anyway|filter protection)\b/i],
];
export const sectionKinds=new Set(rules.map(row=>row[0]).filter(k=>!WEAK.has(k)));
function sentences(captions){
  const groups=[];let words=[];
  const flush=()=>{if(words.length)groups.push(words);words=[]};
  for(const c of captions){
    if(!c.words?.length){flush();continue}
    for(const w of c.words){
      if(!Number.isFinite(w.start)||!w.text)continue;
      if(words.length&&(w.start-words.at(-1).start>2||words.length>=60))flush();
      words.push(w);
      if(/[.!?]["’”]?$/.test(w.text))flush();
    }
  }
  flush();
  return groups.map(words=>({words,text:words.map(w=>w.text).join(" ")}));
}
const hasGraphic=v=>v.graphic||v.map||v.counter||v.chart||["diagram","map","timeline"].includes(v.shotType);
function eligible(v){
  return v.type==="clip" && v.still && v.end-v.start>=2.45 && !hasGraphic(v) && !v.coldOpen && !/owner/i.test(String(v.licence??"")) &&
    (!v.title||v.timed&&v.brief)&&!v.moment&&!v.kit&&!v.locked&&!v.owner&&!v.chapterTitle&&!v.highlight&&!v.split?.length&&
    !v.illustration&&!v.chip&&v.style!=="paper"&&v.frame!=="print"&&
    !/^(title|quote|document|stat|datestamp|photo-designed|mechanism)$/.test(v.shotType);
}
function count(word){
  if(/^[1-9]$/.test(word))return Number(word);
  return "zero one two three four five six seven eight nine".split(" ").indexOf(word.toLowerCase());
}
function optionsFor(v,groups,allowed){
  const candidates=[];
  for(const group of groups){
    const {text,words}=group;
    if(/\b(?:killed|died|deaths?|lost their lives|heart attacks?|casualties)\b/i.test(text))continue;
    if(words[0].start>=v.end||words.at(-1).start<v.start)continue;
    const here=words.filter(w=>w.start>=v.start&&w.start<v.end);
    if(here.length<2||/\b(?:fictional|allegedly|rumou?red|denied|mistaken|not a dam|never happened)\b/i.test(text))continue;
    const local=here.map(w=>w.text).join(" ");
    for(const [kind,title,re] of rules){
      const match=re.exec(text);
      if(!allowed(kind)||!match)continue;
      if(kind==="rock" && /not cracks|steel|gusset|girder|beam|truss/i.test(text))continue;
      if(kind==="rise"&&/above (?:the )?(?:valley|ground|canyon floor)|structure|tower/i.test(text))continue;
      if(kind==="quakes"&&/not an? earthquake|no earthquake|in case of|city would|protection against/i.test(text))continue;
      if(kind==="erosion"&&/spillway|hillside|weathered rock/i.test(text))continue;
      if(kind==="impact"&&/warnings?|pass floodwater/i.test(text))continue;
      if(kind==="stress"&&/underneath|uplift/i.test(text))continue;
      if(kind==="plan" && /grout|cement|erosion|wash away/i.test(text))continue;
      // "the following spring" is a season, not water coming out of the ground.
      if(kind==="spring" && (/snow|melt|season/i.test(text)||/^spring$/i.test(match[0])&&/\b(?:following|next|that|last|this|each|every|early|late|in|by|until|during|of)\s+(?:the\s+)?spring\b|\bspring\s+(?:of|floods?|thaw|rains?|water\s+high)\b/i.test(text)))continue;
      if(kind==="speed" && /\b(?:not|never)\b/i.test(text))continue;
      if(kind==="impact" && /face of|abutment/i.test(text))continue;
      if(kind==="seal" && /under the trench/i.test(text))continue;
      if(kind==="storage" && /whirlpool|out raining/i.test(text))continue;
      if(kind==="stage"&& /never filled|not filled|not rise/i.test(text))continue;
      if(/\b(?:never|did not|ruled out|false|didn.t|no evidence)\b/i.test(text)&&["slide","impact","wet","loss","notch","mud","quakes","vortex","ratio","foundations","sediment","rescue"].includes(kind))continue;
      const values=kind==="ratio"||kind==="speed"?match.slice(1,3).map(count):undefined;
      if(values&&values.some(n=>n<1))continue;
      if(kind==="ratio"&&(!/damaged/i.test(text)||values[0]>values[1]))continue;
      if(kind==="calendar"&&(!re.test(local)||!local.includes(match[0])))continue;
      const trigger=words[text.slice(0,match.index).trim().split(" ").filter(Boolean).length];
      const direct=re.test(local);
      if(!direct&&(here.length<5||trigger.start<v.start-3||trigger.start>v.end+.6))continue;
      // These are conceptual models, not claims that a specific event happened.
      const conditional=/\b(?:if|could|may|might|would|supposed|possible|probably|probable|assume)\b|\?/i.test(text);
      const negative=/\b(?:no|never|without|not|cannot|lack\w*)\b|n['’]t\b/i.test(text);
      const mode=negative?"Reference model":conditional?"Possible mechanism":"Schematic";
      candidates.push({kind,title,values,year:kind==="calendar"?match[0]:undefined,mode,evidence:text,at:trigger.start,weight:(direct?20:0)+here.length+(kind==="calendar"?2:0)});
    }
  }
  return candidates;
}
export function planExplanations(t){
  const video=t.video??[],groups=sentences(t.captions??[]);
  if(!groups.length || video.length<12 || video.some(v=>v.animationPhase===6))return [];
  // A dam mentioned as a landmark in a bridge story is not a domain cue.
  const anchors=groups.filter(g=>/\b(?:dams?|embankments?|levees?|spillways?)\b/i.test(g.text));
  if(anchors.length<2 || anchors.length<groups.length*.02)return [];
  const source=groups.map(g=>g.text).join(" ");
  if(!/\b(?:dams?|embankments?|levees?|spillways?)\b/i.test(source)||!/\b(?:water|river|reservoir|flood)\b/i.test(source))return [];
  const length=v=>Math.max(0,v.end-v.start);
  const earth=(t.structure??t.visualPlan?.structure)==="earth-dam";
  // Views this film's facts say are untrue for its structure (<script>.visuals.json "never").
  const never=new Set(t.visualPlan?.never??[]);
  const allowed=kind=>!never.has(kind)&&!WEAK.has(kind)&&(earth||ANY.has(kind));
  // Planned drawings come first: their seconds are kept free (with the shot on each side, so no card sits next to
  // theirs), their lines are not explained again, and they count in the same three-of-a-kind window.
  const words=(t.captions??[]).flatMap(c=>c.words??[]);
  // Once they are on the timeline they are cards like any other: counted below, never beside a new one.
  const planned=(video.some(v=>v.visualPlan)?[]:t.visualPlan?.moments??[]).map(m=>({at:spokenAt(words,m.quote),template:m.graphic?.template})).filter(m=>m.at!==null);
  const reserved=(v,i)=>planned.some(m=>[video[i-1],v,video[i+1]].some(n=>n&&n.start<m.at+7&&n.end>m.at-.001));
  const told=groups.filter(g=>planned.some(m=>g.words[0].start<=m.at+.5&&g.words.at(-1).start>=m.at-.001)
    ||video.some(v=>v.graphic&&g.words[0].start<v.end&&g.words.at(-1).start>=v.start));
  const free=groups.filter(g=>!told.includes(g));
  const times=[...planned.filter(m=>m.template==="mechanism").map(m=>m.at),...video.filter(v=>v.graphic?.template==="mechanism").map(v=>v.start)];
  const often=at=>{const all=[...times,at].sort((a,b)=>a-b);return all.some(from=>from<=at&&at<from+LAW.templateWindow&&all.filter(x=>x>=from&&x<from+LAW.templateWindow).length>LAW.templateCount)};
  // Reserve the rest of the edit for real photography and other departments.
  const total=video.reduce((s,v)=>s+length(v),0);
  let available=total*filmRecipe().graphics.median-video.filter(hasGraphic).reduce((s,v)=>s+length(v),0);
  const picks=[];
  for(const [i,v] of video.entries()){
    if(inOpening(v,video)||!eligible(v)||reserved(v,i)){continue}
    for(const cue of optionsFor(v,free,allowed))picks.push({v,cue,i});
  }
  const cuts=[];
  for(const {v,cue,i} of picks.sort((a,b)=>b.cue.weight-a.cue.weight)){
    // Only a drawing that survives scheduling can reserve a line or a view.
    // Priority order is not chronological, so check both directions.
    const signature="section/"+cue.kind;
    if(video[i]!==v || cuts.some(c=>c.evidence===cue.evidence||(c.signature===signature&&Math.abs(c.start-v.start)<14)))continue;
    if(length(v)>available||often(v.start))continue;
    // Never beside another card: the drawing is one card between two pictures.
    if([video[i-1],video[i+1]].some(n=>n?.type==="card"))continue;
    const actionAt=Math.max(0,Math.min(length(v)-.7,cue.at-v.start));
    const detail=["edge","loss","impact","capacity","calendar","tilt","speed","route","time"].includes(cue.kind)?undefined:cue.evidence.match(/\b(?:about |more than |nearly |around )?(?:\d+(?:,\d{3})*|one|two|three|four|five|half a|a hundred and fifty)(?: to \d+| billion| million)? (?:cubic yards|cubic feet|feet|foot|miles|gallons|years)(?: a day| every second)?\b/i)?.[0];
    const data={title:cue.title,values:cue.values,detail,missing:cue.kind==="screen"&&/\b(?:no proper|no adequate|without|not have)\b/i.test(cue.evidence),year:cue.year,sectionView:cue.kind,mode:cue.mode,actionAt,steps:["Section",cue.title]};
    const graphic={template:"mechanism",data,signature,evidence:cue.evidence};
    const next={...v,title:"",graphic,animationPlanned:true,animationPhase:6,type:"card",shotType:"diagram",
      text:cue.title,motion:"none",kinetic:false,held:false,still:false,url:null,sourcePageUrl:null,licence:null};
    for(const key of ["move","focus","frame","sourceTitle","fileHash","sourceIn","speed","contiguous","spares","relevance","backdrop"])delete next[key];
    video[i]=next;
    times.push(v.start);
    available-=length(v);
    cuts.push({id:v.id,start:v.start,end:v.end,reason:"added",signature,evidence:cue.evidence,actionAt});
  }
  return cuts.sort((a,b)=>a.start-b.start);
}
