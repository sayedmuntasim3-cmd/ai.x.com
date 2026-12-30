// Qualitative sections only. Each pair shares its coordinate system and
// endpoints. Reverse motion requires its own spoken verb.
const outline=(d,tone="steel",fill=.12,w=.65)=>({kind:"path",d,tone,fill,w});
const block=(x,y,w,h)=>"M"+x+" "+y+"h"+w+"v"+h+"h-"+w+"Z";
const disc=(cx,cy,r)=>({kind:"circle",cx,cy,r,fill:.18});
const slide=(a,b,tone="orange",fill=.56)=>({...outline(a,tone,fill),to:{d:b,step:1}});
const water=d=>outline(d,"cyan",.38);
const pipe=()=>outline("M21 35H71M89 35H139M21 51H71M89 51H139","steel",0,1.6);
const post=x=>outline(block(x,28,5,34));
const bed=()=>outline("M18 62H142M28 62l-4 4M48 62l-4 4M68 62l-4 4M88 62l-4 4M108 62l-4 4M128 62l-4 4");
const fluidLevel=(x,y,w,base)=>block(x,y,w,base-y);
const lift=(x,y,w,h,dy)=>slide(block(x,y,w,h),block(x,y+dy,w,h));
const core=()=>Array.from({length:6},(_,i)=>outline(block(55+i*9,41,5,17),"steel",.4));
// Select exact subjects before predicates. The subject is the scope of
// the drawing, not a guess at the location of an accident.
const mechanisms=[
  ["sluice","sluice gate|spillway gate|floodgate|sluice gates|spillway gates|floodgates","opened|rose|was raised|were raised|went up","closed|descended|was lowered|were lowered|went down","Gate opens","Gate closes",()=>[
    bed(),water("M19 34H76V61H19Z"),water("M84 52H141V61H84Z"),
    outline("M70 62V20H90V62M65 20H95"),lift(77,34,6,28,-13),
    slide("M77 61H83V61H77Z","M77 49H83V61H77Z","cyan",.5)]],
  // An unspecified gate going up is not proof of water flowing.
  ["liftGate","gates|lift gates|vertical lift gates","went up|were raised","went down|were lowered","Gates rise","Gates descend",()=>[
    bed(),outline("M30 62V18H130V62M80 18V62","steel",0,1.6),
    ...[32,82].flatMap(x=>[lift(x,37,46,24,-16),slide("M"+(x+23)+" 19v18","M"+(x+23)+" 19v2","steel",0)])]],
  ["bascule","drawbridge|bascule bridge","opened|rose","closed|lowered","Span lifts","Span lowers",()=>[
    water("M20 57H140V64H20Z"),outline(block(38,44,5,20)),outline(block(117,44,5,20)),outline("M16 44H40M120 44H144","steel",0,2),
    slide("M40 42L80 42L80 46L40 46Z","M39 43L69 17L72 20L41 46Z"),
    slide("M80 42L120 42L120 46L80 46Z","M91 17L121 43L119 46L88 20Z"),disc(40,44,2),disc(120,44,2)]],
  ["bore","tunnel boring machine|tunnel borer","advanced|moved forward","reversed|backed up","Cutter advances","Machine reverses",()=>[
    outline("M19 27H141V60H19ZM32 27V60M45 27V60M58 27V60M71 27V60"),
    slide(block(42,33,47,21),block(62,33,47,21),"steel"),
    slide("M89 29L97 33L94 39L99 45L95 50L97 54L89 58Z","M109 29L117 33L114 39L119 45L115 50L117 54L109 58Z"),
    slide("M19 43H42","M19 43H62","cyan",0)]],
  ["reactorRod","control rods|reactor control rods","were inserted|descended|moved down","were withdrawn|rose|moved up","Rods enter core","Rods withdraw",()=>[
    outline("M44 24V54Q44 64 57 64H103Q116 64 116 54V24"),...core(),
    ...[61,79,97].map(x=>lift(x,16,3,22,17))]],
  ["flap","wing flaps|aircraft flaps|trailing edge flaps","deployed|extended|were lowered","retracted|were raised","Flaps extend","Flaps retract",()=>[
    outline("M92 43Q37 24 21 40Q14 50 92 49Z","steel",.38),
    slide("M92 43L136 48L92 49Z","M94 44L130 66L91 49Z"),disc(93,47,1.6)]],
  ["gearLeg","landing gear|nose gear","extended|deployed|was lowered","retracted|was raised","Gear extends","Gear retracts",()=>[
    outline("M21 22H138L123 35H102V26H54V35H26Z"),
    slide("M60 28L94 28L94 32L60 32Z","M62 30L62 58L58 58L58 30Z"),
    slide("M88 30a6 6 0 1 0 12 0a6 6 0 1 0 -12 0","M54 58a6 6 0 1 0 12 0a6 6 0 1 0 -12 0","steel"),disc(60,30,2)]],
  ["ram","blowout preventer rams|blind rams|preventer rams","closed|moved inward","opened|retracted","Rams close","Rams retract",()=>[
    outline("M67 18V33H19V53H67V66M93 18V33H141V53H93V66"),
    slide(block(32,35,32,16),block(48,35,32,16)),slide(block(96,35,32,16),block(80,35,32,16)),
    ...[0,1].map(i=>slide(block(i?128:19,41,13,4),block(i?112:19,41,29,4),"steel"))]],
  ["gateValve","gate valve|isolation gate valve","opened|was opened","closed|was closed","Gate lifts","Gate seats",()=>[
    pipe(),outline("M71 51V24H89V51ZM64 23H96M80 23V15M69 15H91"),slide("M80 23V35","M80 23V23","steel",0),lift(74,35,12,16,-12)]],
  ["breaker","circuit breaker|grid breaker","opened|tripped","closed|reclosed","Contacts separate","Contacts meet",()=>[
    outline("M18 50H57M103 50H142","steel",0,1.5),disc(57,50,3),disc(103,50,3),
    slide("M57 49L103 49L103 51L57 51Z","M56 49L94 23L96 25L58 51Z")]],
  ["piston","hydraulic piston|hydraulic ram","extended|moved outward","retracted|moved inward","Rod extends","Rod retracts",()=>[
    outline("M96 39V28H26V58H96V47M26 43H17"),slide(block(27,29,17,28),block(27,29,52,28),"cyan"),
    slide(block(44,29,6,28),block(79,29,6,28)),slide(block(50,40,55,6),block(85,40,55,6),"steel")]],
  ["hookLift","crane hook|hoist hook","rose|was raised|moved up","descended|was lowered|moved down","Hook rises","Hook descends",()=>[
    outline("M22 18H138L126 26H34ZM34 26L47 18L60 26L73 18L86 26L99 18L112 26L125 18"),
    slide("M76 26V49H84V26","M76 26V32H84V26","steel",0),
    lift(74,49,12,5,-17),slide("M80 54V57C68 67 90 69 87 58","M80 37V40C68 50 90 52 87 41","orange",0)]],
  ["lockLevel","lock chamber|canal lock","filled|filled with water","drained|emptied","Level rises","Level falls",()=>[
    bed(),post(42),post(113),water("M16 31H42V61H16Z"),water("M118 52H144V61H118Z"),
    slide(fluidLevel(47,52,66,61),fluidLevel(47,31,66,61),"cyan")]],
  ["ballast","ballast tank|ballast tanks","filled|flooded|filled with seawater","drained|emptied","Ballast rises","Ballast falls",()=>[
    outline("M17 25H143L123 61H37ZM41 31H119V56H41Z"),...Array.from({length:3},(_,i)=>{
      const x=42+i*26;return slide(fluidLevel(x,50,24,55),fluidLevel(x,33,24,55),"cyan");
    })]],
  ["railPoints","railway points|switch rails|track points","shifted left|moved left","shifted right|moved right","Points move left","Points move right",()=>[
    ...[23,31,39,47,55,63].map(y=>outline(block(34,y,92,2),"steel",.25)),
    outline("M70 66V51L41 18M90 66V51L119 18M61 18L80 39L99 18","steel",0,1.2),
    ...[70,90].map(x=>slide("M"+x+" 51L"+(x+29)+" 18","M"+x+" 51L"+(x-29)+" 18","orange",0))]]
];

const catalog=mechanisms.map(([kind,subjects,a,b,forward,reverse,build])=>({
  kind,subjects,build,labels:[forward,reverse],verbs:[a,b].map(v=>v.split("|")),
  match:new RegExp("^(?:the |a |an |both )?("+subjects+") (.+)$")
}));
export const machineExamples=catalog.flatMap(m=>m.verbs.map(v=>"The "+m.subjects.split("|")[0]+" "+v[0]+"."));
const normal=s=>s.replace(/^(?:then |later |finally |eventually )?/,"").replace(/^(?:had been|has been) /,"was ").replace(/^had /,"");
export function machineCue(s,line){
  for(const m of catalog){
    const hit=m.match.exec(s);
    if(!hit)continue;
    const [,object,phrase]=hit;
    const clauses=phrase.split(/ (?:and then|then|and) /).map(c=>c.startsWith("the "+object+" ")?c.slice(object.length+5):c);
    if(clauses.length>3)return;
    const indices=clauses.map(c=>m.verbs.findIndex(v=>v.includes(normal(c))));
    if(indices.some((i,k)=>i<0||indices[k-1]===i))return;
    let cursor=0;
    const beats=[];
    for(const c of clauses){
      const action=normal(c).replace(/^went /,"").replace(/^(?:was|were) /,"").split(" ")[0];
      const i=line.findIndex((w,j)=>j>cursor&&w.text.toLowerCase().replace(/[.!]$/,"")===action);
      if(i<0||!Number.isFinite(line[i].start)||line[i].start<=line[cursor].start)return;
      cursor=i;beats.push({at:line[i].start,action});
    }
    const parts=m.build();
    if(indices[0])for(const p of parts)if(p.to)[p.d,p.to.d]=[p.to.d,p.d];
    const drawing={title:object,steps:["Initial position",...indices.map(i=>m.labels[i])],parts};
    return {kind:m.kind,object,...beats[0],beats,drawing,basis:"equipment",model:"voice-actions-v1"};
  }
}

// A failed support is not proof of a specific fracture, buckling direction
// or initiating cause. Mark the reported interface or member in place.
export function supportState(s,line){
  const joint=/^(?:the )?(one|two|three|four|a) (connections?|joints?) between (?:the )?(columns?|piers?|beams?|girders?)(?: in the (?:garage|basement|station))? and (?:the )?(pool deck|deck|slab|floor|span|platform) failed$/.exec(s);
  const member=/^(?:the )?(one|two|three|four|a) (?:supporting |central |main )?(columns?|piers?)(?: in the (?:middle|center|centre) of the (?:tower|bridge|building))?(?:, already damaged by their connection to the (?:pool deck|deck|slab|floor|span|platform),)? failed$/.exec(s);
  const match=joint??member;
  if(!match)return;
  const count={a:1,one:1,two:2,three:3,four:4}[match[1]];
  if((count>1)!==match[2].endsWith("s"))return;
  const at=line.at(-1).start;
  if(!Number.isFinite(at)||at<=line[0].start)return;
  const object=match[2],receiver=joint?.[4],source=joint?.[3];
  const parts=[];
  if(joint)parts.push({...outline(block(25,25,110,6)),label:{text:receiver,x:80,y:22,anchor:"middle"}});
  for(let i=0;i<count;i++){
    const x=80+(i-(count-1)/2)*Math.min(39,86/Math.max(1,count-1));
    if(joint&&/beam|girder/.test(source)){
      parts.push(outline(block(x-7,31,14,3)+block(x-1,34,2,14)+block(x-7,48,14,3)));
    }else parts.push(outline(block(x-5,31,10,28)));
    const y=joint?31:44;
    parts.push({...disc(x,y,8),step:1,tone:"red",w:1.2,fill:.16},
      {...outline("M"+(x-4)+" "+(y-4)+"l8 8m-8 0l8 -8","red",0,1.1),step:1});
  }
  const drawing={title:joint?"Connection status":"Support status",steps:[source??object,object+" failed"],parts};
  return {kind:joint?"jointFailure":"supportFailure",object,source,receiver,at,action:"failed",drawing,model:"voice-actions-v1",basis:"reported state"};
}
