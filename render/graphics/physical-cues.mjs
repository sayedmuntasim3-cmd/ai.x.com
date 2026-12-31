// Supervised slot grammar. Each group supplies interchangeable subjects,
// approved predicates and one action word per predicate. Store no user audio.
export const physicalFamilies=[
  ["deckTwist","deck|bridge deck|bridge span|main span","[twists]|[twisted]|began to [twist]|keeps [twisting]|[twisted] about its axis|[twisted] from side to side","Edges move oppositely"],
  ["crest","dam crest|crest of the dam|top of the dam|embankment crest","[settled] lower in the middle than at the ends|[sagged] in the middle|began to [sag]|[sank] at the center|[sank] at the centre","Center settles"],
  ["seep","water|reservoir water","[seeped] through the face of the dam|[seeped] through the dam face|was [seeping] through the face of the dam|[trickled] through the dam face|[seeped] through the embankment","Seepage appears"],
  ["channel","erosion|flowing water|moving water","[cuts] a channel|[cut] a channel|[carved] a channel|[deepened] the channel|[cut] into the riverbed","Channel deepens"],
  ["uplift","water seeping under a dam|water beneath the dam|water under the dam|water beneath a dam","[pushes] upward|[pushed] upward|[exerts] upward pressure|[exerted] upward pressure|[pushes] upward and makes the dam effectively lighter","Upward pressure"],
  ["pendulum","crane load|suspended load|suspended cargo|hanging load","[swung] back and forth|began to [swing]|[swung] from side to side|started [swinging]|[swayed]","Load swings"],
  ["cantilever","cantilever|cantilever beam|cantilevered beam|cantilevered deck","[bent] downward|[sagged]|[deflected] downward|[bent] down|began to [sag]","Free end bends"],
  ["deflection","simply supported beam|bridge span|central span|beam","[sagged] in the middle|[deflected] at midspan|[bent] at midspan|[sagged] at midspan|[bowed] down in the middle","Midspan deflects"],
  ["twist","drive shaft|driveshaft|steel shaft|propeller shaft|torsion bar","[twisted]|began to [twist]|[twisted] under torque|[twisted] under load","Shaft twists"],
  ["suspension","suspension cable|main cable|bridge cable|overhead cable","[sagged] lower|began to [sag]|[drooped] between the supports|[sagged] between the towers","Sag increases"],
  ["spring","coil spring|compression spring|suspension spring","was [compressed]|[compressed]|[shortened] under load|began to [compress]","Spring compresses"],
  ["sway","building|tower|high rise|steel frame|office tower","[swayed] from side to side|began to [sway]|[rocked] back and forth|[swayed] sideways|started [swaying]","Frame sways"],
  ["settlement","one footing|one pier|one support|one foundation","[settled] more than the other|[sank] below the other|[dropped] relative to the other|[sank] more than the other","Uneven settlement"],
  ["jet","water|coolant","[sprayed] from the pipe|[shot] out of the pipe|[gushed] from the open pipe|[sprayed] out of the pipe|[jetted] out of the pipe","Jet falls under gravity"],
  ["drain","tank|storage tank|water tank|reservoir tank","[drained] under gravity|[emptied] by gravity|began to [drain] under gravity|[drained] through the outlet","Level falls"],
  ["inundation","tunnel|service tunnel|rail tunnel|subway tunnel|underground passage","[filled] with water|[filled] with seawater|began to [fill] with water|[filled] with floodwater|was [flooded] with water","Water rises"],
  ["scour","river|current|floodwater|water","[scoured] the riverbed around the pier|[washed] away the soil around the pier|[eroded] the riverbed around the pier|[washed] sediment away from the bridge pier","Riverbed erodes"],
  ["plume","smoke|steam","[rose] from the stack|[billowed] from the vent|[rose] from the vent|[poured] from the stack","Plume rises"]
];

// A held-out negative may veto a proposal. Never resolve a collision by
// training order. Labels can only reuse a known scene and subject domain.
export function compilePhysics(corrections=[]){
  const table=new Map(),subjects=new Set();
  function add(kind,subject,marked,outcome){
    if(!/^(?:[a-z]+ )*\[[a-z]+\](?: [a-z]+)*$/.test(marked)||marked.length>88)throw Error("Invalid verb marker");
    const trigger=marked.match(/\[([a-z]+)\]/)[1];
    const predicate=marked.replace(/[\[\]]/g,"");
    if(/\b(?:not|never|almost|possibly|could|might|if|would|failed|avoided|planned|stopped|no|did|nearly|without)\b/.test(predicate))throw Error("Qualified correction");
    const key=subject+" "+predicate;
    if(table.has(key))throw Error("Ambiguous physical cue");
    subjects.add(subject);
    table.set(key,{kind,subject,trigger,outcome});
  }
  for(const [kind,nouns,phrases,label] of physicalFamilies)
    for(const noun of nouns.split("|"))for(const phrase of phrases.split("|"))add(kind,noun,phrase,label);
  for(const c of corrections){
    const group=physicalFamilies.find(g=>g[0]===c.kind);
    if(!group||typeof c.negative!=="string"||!group[1].split("|").includes(c.subject)||!c.negative||typeof c.positive!=="string")throw Error("Invalid domain");
    add(c.kind,c.subject,c.marked,group[3]);
    // Explicit examples from two different subjects may generalize to
    // other members of this domain. A single correction stays local.
  }
  for(const [kind,nouns,,outcome] of physicalFamilies){
    const votes=new Map();
    for(const c of corrections.filter(x=>x.kind===kind)){
      if(!votes.has(c.marked))votes.set(c.marked,new Set());
      votes.get(c.marked).add(c.subject);
    }
    for(const [predicate,seen] of votes)if(seen.size>=2)
      for(const subject of nouns.split("|"))if(!seen.has(subject))add(kind,subject,predicate,outcome);
  }
  function match(raw,line,previous=""){
    const article=s=>s.replace(/^(?:the|a|an) /,"");
    const simplified=raw
      .replace(/^(?:visitors|engineers|workers|witnesses|inspectors) (?:noticed|saw|observed) (water|reservoir water) seeping through (the face of the dam|the dam face)$/,"$1 was seeping through the face of the dam")
      .replace(/^(?:the )?(bridge deck|deck|bridge span) (began to twist|twisted), (?:with )?one side rising while the other fell$/,"$1 $2")
      .replace(/^(?:the )?(bridge deck|deck) is being twisted by the (?:very )?wind(?: it is twisting in)?$/,"$1 twisted")
      .replace(/^(?:for the next while|at first|later on|over the years), /,"")
      .replace(/^(?:seconds later|minutes later|a moment later|moments later), /,"")
      .replace(/^(?:footage showed that |video showed that |the recording showed that |witnesses saw that )/,"")
      .replace(/\b(?:slowly|gradually|rapidly|suddenly|steadily) /g,"");
    let key=article(simplified),inherited=false;
    if(key.startsWith("it ")){
      const prior=article(previous.toLowerCase()).match(/^([a-z ]+) (?:was stationary|was intact|was under load|was at rest|was under pressure|stood still)[.!]$/);
      if(!prior||!subjects.has(prior[1]))return;
      key=prior[1]+" "+key.slice(3);inherited=true;
    }
    const direct=table.get(key);
    const hit=direct??table.get(key.replace(/\b(?:began|started) to /,"began to ").replace(/\bhad /,""));
    if(!hit)return;
    const {kind,subject,trigger,outcome}=hit;
    const index=line.findIndex((w,i)=>i>0&&w.text.toLowerCase().replace(/[.!]$/,"")===trigger);
    if(index<0||!Number.isFinite(line[index].start)||line[index].start<=line[0].start)return;
    return {kind:"physical-"+kind,object:subject,at:line[index].start,action:trigger,
      basis:inherited?"previous subject":"physical relation",model:"voice-actions-v1",
      drawing:{solid:kind,title:subject,steps:["Initial state",outcome]}};
  }
  for(const c of corrections){
    const run=s=>match(s.toLowerCase().replace(/[.!]$/,""),s.split(" ").map((text,start)=>({text,start})));
    const target=run(c.positive);
    if(target?.kind!=="physical-"+c.kind||target.object!==c.subject||target.action!==c.marked.match(/\[([a-z]+)\]/)[1]||
       !c.positive.toLowerCase().endsWith(c.marked.replace(/[\[\]]/g,"")+".")||run(c.negative))throw Error("Contrast failed");
  }
  return match;
}

export const physicalCorrections=[
  {kind:"scour",subject:"water",marked:"[stripped] away the riverbed around the pier",positive:"Water stripped away the riverbed around the pier.",negative:"Water nearly stripped away the riverbed around the pier."},
  {kind:"sway",subject:"building",marked:"[swayed] back and forth",positive:"The building swayed back and forth.",negative:"The building did not sway back and forth."},
  {kind:"sway",subject:"tower",marked:"[swayed] back and forth",positive:"The tower swayed back and forth.",negative:"The tower was designed to sway."}
];
export const physicalCue=compilePhysics(physicalCorrections);
