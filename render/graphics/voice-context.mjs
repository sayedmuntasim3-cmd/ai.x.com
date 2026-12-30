// Resolve only one explicit subject in the immediately preceding sentence.
// A clause with other possible speakers, equipment or reported beliefs does
// not license a guess. Input tokens and word times always remain untouched.
const modifier="(?:(?:steel|concrete|reinforced concrete|drill|bridge|suspension|supporting|roof|load bearing|main|precast|box|central|lower|upper) )?";

const pronoun=/^(?:(?:then|later|finally|suddenly|eventually),? )?(it|they) (.+)$/;

export function subjectResolver(structure,fluid){
  const head=new RegExp("^(?:the |a |an |one |two |three |both |these |those )?"+modifier+"("+structure+"|"+fluid+")(s?) (.+)$");
  const state=/^(?:(?:was|were|had been|remained) (?:still )?(?:intact|stable|under tension|under compression|under load|under pressure|under stress|in place|overloaded|damaged|visible|hot|cold|stationary|upright|in position|at rest)|(?:began to |started to )?(?:vibrate|shake|sway|bend|move|leak|flow|bend under load)|(?:shook|vibrated|swayed|began moving|showed signs of fatigue|started leaking|began leaking|began flowing|began to deform|started to deform|started to sag))$/;
  return (s,previous)=>{
    const ref=pronoun.exec(s);
    if(!ref)return;
    const m=head.exec(previous.toLowerCase().replace(/[.!]$/,"").trim());
    if(!m||!state.test(m[3])||Boolean(m[2])!==(ref[1]==="they"))return;
    return {text:m[1]+" "+ref[2],referent:m[1]};
  };
}

// Build an inflection index from the reviewed actions, not from topic names.
// Keep every direction and complement. "leaking from" must not inherit
// "leaking into". Reject collisions rather than using insertion order.
const forms=[
  "enter enters entered entering","flow flows flowed flowing","leak leaks leaked leaking",
  "pour pours poured pouring","rush rushes rushed rushing","seep seeps seeped seeping",
  "stream streams streamed streaming","escape escapes escaped escaping","drain drains drained draining",
  "pass passes passed passing","spill spills spilled spilling","move moves moved moving",
  "spread spreads spreading","flood floods flooded flooding","travel travels travelled traveling travelling traveled",
  "sag sags sagged sagging","buckle buckles buckled buckling","stretch stretches stretched stretching",
  "elongate elongates elongated elongating","contract contracts contracted contracting",
  "shorten shortens shortened shortening","lengthen lengthens lengthened lengthening",
  "settle settles settled settling","subside subsides subsided subsiding",
  "slide slides slid sliding","shift shifts shifted shifting","sink sinks sank sinking",
  "crack cracks cracked cracking","fracture fractures fractured fracturing",
  "snap snaps snapped snapping","rupture ruptures ruptured rupturing",
  "bend bends bent bending","deflect deflects deflected deflecting",
  "collapse collapses collapsed collapsing","fall falls fell falling","drop drops dropped dropping",
  "lift lifts lifted lifting","raise raises raised raising","lower lowers lowered lowering","hoist hoists hoisted hoisting",
  "filter filters filtered filtering","drip drips dripped dripping","slip slips slipped slipping",
  "trickle trickles trickled trickling","gush gushes gushed gushing","surge surges surged surging"
].map(x=>x.split(" "));
export function learnInflections(table){
  const expansions=new Map();
  for(const [phrase,{kind,trigger}] of table){
    if(!trigger)continue;
    const row=forms.find(x=>x.includes(trigger));
    if(!row)continue;
    const remainder=phrase.slice(trigger.length);
    if(!phrase.startsWith(trigger)||!/^($| (?:from|out of|into|through|across|downward|downwards|laterally|sideways|lengthwise))$/.test(remainder))continue;
    for(const word of row){
      const keys=word.endsWith("ing")?["was "+word,"is "+word,"are "+word,"began "+word,"started "+word]:
        word===row[0]?["started to "+word,"began to "+word]:[word];
      for(const root of keys){
        const key=root+remainder;
        if(table.has(key))continue;
        if(expansions.has(key)&&expansions.get(key)?.kind!==kind)expansions.set(key,null);
        else expansions.set(key,{kind,trigger:word});
      }
    }
  }
  return expansions;
}

// Keep modifiers only if they cannot change the semantic role. Reject
// time/location claims that cannot be separated safely from the action.
const number="(?:[0-9]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|and)";
const time=new RegExp("^(?:(?:on|in|at|during|over|for|after|by) (?:(?:a|the|mild|early|late|cold|hot|january|february|march|april|may|june|july|august|september|october|november|december|morning|afternoon|evening|night|in|"+number+") ){0,10}(?:morning|afternoon|evening|night|construction|winter|spring|summer|autumn|january|february|march|april|may|june|july|august|september|october|november|december|"+number+"(?:-[a-z]+)?)|(?:"+number+" ){1,4}(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?) later), ");
const floors=/\b(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|[0-9]+(?:st|nd|rd|th))-floor /;
export function simplifyNarration(raw,original){
  if(/\b(?:allegedly|suspected|hypothetical|failure to|in case|unless|test|reports?|a claim|believes?|theories|proposal|planning|simulation|experiment|before|attempt|almost|predicted|disputed|prevent|rumour|likelihood|possibility|dream|training|fiction|story|scenario|exercise)\b/.test(raw))return;
  const s=raw.replace(time,"").replace(/^for the first time since (?:nineteen|twenty) [a-z-]+, /,"").replace(/^(these|those|both) /,"the ").replace(/^one of the /,"the ").replace(floors,"")
    .replace(/^(?:the )?(?:central |main )?span dropped first$/,"span dropped")
    .replace(/^(?:a |the )?(?:giant |large )?steel tank (?:on the waterfront |at the plant )?split open$/,"tank split open")
    .replace(/^water from (?:broken |ruptured )?(?:sprinkler |supply )?pipes flooded the (floor|basement|garage|station)(?:, which put .+ at risk of drowning)?$/,"water flooded the $1")
    .replace(/^(?:the )?(?:center|centre) of the bridge /,"the span ")
    .replace(/^(the |a )?box beam /,"the beam ")
    .replace(/^(the |a )?((?:steel |concrete )?(?:tank|column|pipe|beam|girder|deck|cable|rail)) (inside it|itself) /,"$2 ")
    .replace(/^(the |a )?(steel tank|tank|column|girder|beam|pipe|cable) in ([a-z]+) /,(a,b,c,d)=>
      original.includes(" in "+d[0].toUpperCase()+d.slice(1)+" ")?c+" ":a)
    .replace(/ (?:in a [a-z]+ sheet|in waves), over (?:land|ground|terrain) that had been dry .+$/,"")
    .replace(/^(the )?(pipe|drill pipe|column|girder|beam|cable) (?:had )?(buckled|snapped|fractured|sagged) as (?:the|a) .+$/,"$2 $3")
    .replace(/^(a |the )?(beam|girder) split along the (seam|weld)(?: where .+)?$/,"$2 split along the $3")
    .replace(/^(the )?walkway dropped (?:several|a few|[0-9]+) (?:inches|feet)(?: and stopped)?$/,"walkway dropped")
    .replace(/^((?:the )?(?:seawater|floodwater|water|steam|oil|gas|air|coolant)) (.+?) (?:the )?(?:main|emergency) spillway$/,"$1 $2 the spillway");
  return s;
}

// Load redistribution is a direction between components. A mention of a
// weak receiving part is not evidence that it broke. Keep that sentence
// available for review, but draw only the transfer.
const supports="connections?|joints?|girders?|columns?|beams?|supports?|hangers?|cables?|piers?|piles?|trusses|truss|foundations?|abutments?";
const loadHead=new RegExp("^(?:the )?(loads?|weight) that (?:the |those |these )?(?:two |three |four )?("+supports+") (?:had |once )?carried (?:did not disappear|remained|still had to go somewhere)[.!]$");
const loadPath=new RegExp("^(?:the )?(loads?|weight|it|they) (?:were |was |had |then |had been )?(shifted|transferred|redistributed|moved|passed|diverted) (?:from (?:the )?("+supports+") )?(?:on ?to|to) (?:the )?(?:neighbou?ring |other |remaining |adjacent )?("+supports+")$");
export function loadRelation(line,text,previous){
  const main=text.replace(/, which (?:were|was) not strong enough to (?:take|carry|support) (?:it|them)[.!]$/,".").replace(/[.!]$/,"");
  const m=loadPath.exec(main);
  if(!m)return;
  const [,what,action,from,receiver]=m;
  const prior=loadHead.exec(previous.toLowerCase());
  const pronoun=what==="it"||what==="they";
  if(pronoun&&(!prior||from||(what==="they")!==(prior[1]==="loads")))return;
  const subject=pronoun?prior[1]:what;
  const source=from??(pronoun?prior[2]:null);
  if(source===receiver&&!/\b(?:neighbou?ring|other|remaining|adjacent)\b/.test(main))return;
  if(!source&&!/\b(?:remaining|other)\b/.test(main))return;
  const at=line.find(w=>w.text.toLowerCase()===action)?.start;
  if(!Number.isFinite(at)||at<=line[0].start)return;
  const first=source===receiver?"Original":source??"Original";
  const second=source===receiver?(/neighbou?ring|adjacent/.test(main)?"Adjacent":"Other"):receiver;
  const shape=(x,label,step)=>({kind:"rect",x:x-14,y:35,width:28,height:15,step,fill:.3,label:{text:label,x,y:59,anchor:"middle"}});
  const drawing={title:source===receiver?receiver+" · load path":"Load path",
    steps:["Initial load","Load shifts"],parts:[shape(40,first,0),shape(120,second,0),
      {kind:"arrow",x1:56,y1:42,x2:103,y2:42,step:1,tone:"orange",w:1.1}],
    flows:[{d:"M57 42H98",step:1,tone:"orange",speed:.4,w:1.7}]};
  return {kind:"transfer",object:subject,source,receiver,action,at,model:"voice-actions-v1",basis:pronoun?"previous subject":"explicit transfer",drawing};
}
export const carriedLoad=text=>loadHead.test(text.toLowerCase());
