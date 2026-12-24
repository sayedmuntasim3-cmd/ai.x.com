import { PARTS, presetSpec } from "./motion-kit.mjs";
import { layers } from "./layers.mjs";

// Generic cross sections, never indexed by project. Keep quoted explanations
// distinct from observed processes and measurements in the source wording.
const path=(d,tone="steel",step=0)=>({kind:"path",d,tone,w:1.2,step});
const section={kind:"rect",x:32,y:27,width:96,height:36,tone:"steel",fill:.36,reveal:"shell"};
export function relation(text){
  const s=text.toLowerCase().replace(/\s+/g," ");
  const wrap=(signature,verb,data)=>({signature,verb,data,template:"mechanism",evidence:text.slice(0,160)});
  const draw=(title,verb,start,end,parts)=>wrap(title,verb,{title,steps:[start,end],parts,reveal:"xray"});
  if(/\b(investigators|engineers) believe\b.*\bnut pulling through (?:a |the )?weld\b/.test(s))
    return wrap("nut-hypothesis","pulling",{...presetSpec("rod-nut-pull"),title:"Investigators’ hypothesis"});
  if(/\b(believe|possibly|should|apparently|almost|unlikely|reportedly|supposed|proposed|until|cannot|whether|avoid\w*|hypothetical|disputed)\b/.test(s))return;
  if(/\bbefore\b/.test(s) && !/soil particles and stop erosion before it can grow/.test(s))return;
  if(/\b(as it cools,? it cracks|rock (?:was |is )?(?:badly )?fractured|cracks were larger)\b/.test(s)){
    const cooling=s.includes("cools");
    return draw(cooling?"Cooling fractures":"Rock discontinuities",cooling?"cracks":s.includes("larger")?"larger":"fractured",
      "Rock section",cooling?"Contraction cracks":s.includes("larger")?"Wider joints":"Fractured rock",
      [section,...[45,72,100].flatMap(x=>PARTS.crack({x,y:27,len:32,angle:72,step:1,jag:6,amp:2}))]);
  }
  // A level change says nothing about the inlet, gate operation or actual depth.
  // Accept a complete, unquantified statement only. The reference stays fixed.
  const level=/^(?:the )?(?:water (?:level )?in (?:the |a )?(lock chamber|tank)|(lock chamber|tank)['’]s water level) (?:(?:has|had) (risen|fallen|dropped)|(rose|rises|fell|falls|dropped|drops))[.!]?$/.exec(s.trim());
  if(level){
    const chamber=(level[1]||level[2])==="lock chamber", verb=level[3]||level[4];
    const up=verb.startsWith("r"), start=up?51:34, end=up?34:51;
    const water=y=>"M36 "+y+"H124V62H36Z";
    return draw(chamber?"Lock chamber":"Water tank",verb,"Initial level",up?"Level rises":"Level falls",[
      {...path(water(start),"cyan"),fill:.58,to:{d:water(end),step:1}},
      {...path("M32 24V66H128V24H124V62H36V24Z"),fill:.6},
      {...path("M36 "+start+"H124","paper",1),w:.55},
      {kind:"arrow",x1:80,y1:start,x2:80,y2:end,step:1,tone:"orange",w:1.2}]);
  }
  if(/\bhydraulic fracturing\b/.test(s))
    return wrap("fracture","fracturing",layers({kind:"fracture",title:"Hydraulic fracture",outcome:"Pressure opens crack"}));
  if(/\bthrough (?:the )?cracked (?:rhyolite|rock|granite|basalt)\b/.test(s) && /\bwater\b/.test(s))
    return wrap("joint-flow","through",layers({kind:"joint-flow",title:"Rock joints",outcome:"Possible flow path"}));
  if(/\bsoil particles and stop erosion\b/.test(s))
    return wrap("filter","stop",layers({kind:"filter",title:"Soil filter",outcome:"Particles retained"}));
  if(/\bseepage is normal in an earth dam\b/.test(s)){
    const g=draw("Earth dam seepage","seepage","Earth fill","Slow seepage",[
      {...path("M26 63L67 24H89L134 63Z","orange"),fill:.46},
      {...path("M15 37H53L26 63H15Z","cyan"),fill:.44}]);
    g.data.flows=[{d:"M43 49Q72 47 115 62",speed:.105,tone:"cyan",step:1,w:1.4}];
    return g;
  }
  if(/\bface of (?:the |a )?(?:dam|embankment) began to slump\b/.test(s))
    return draw("Slope movement","slump","Embankment face","Face slumps",[
      {...path("M25 65L61 24H85L133 65Z","orange"),fill:.45,to:{step:1,d:"M25 65L61 24H85L107 65Z"}},
      {...path("M85 24L133 65H107Z","paper"),fill:.52,to:{step:1,d:"M110 47L144 65H107Z"}},
      {kind:"arrow",x1:104,y1:27,x2:131,y2:49,step:1,tone:"red",w:1.1}]);
  if(/\berosion at the (base|foot) of (the |a )?weir\b/.test(s))
    return draw("Weir erosion","erosion","Weir section","Material lost",[
      {kind:"rect",x:58,y:27,width:18,height:25,fill:.6},
      {...path("M24 52L76 52L87 52L98 52L134 52L134 66L24 66Z","orange"),fill:.46,to:{d:"M24 52L72 52L87 62L98 56L134 52L134 66L24 66Z",step:1}},
      path("M24 24H64Q82 24 84 48L108 48","cyan",1)]);
  if(/\bsteel[- ]reinforced (structural )?concrete\b/.test(s))
    return draw("Reinforced concrete","concrete","Concrete section","Steel reinforcement",[section,
      ...Array.from({length:8},(_,i)=>path("M"+(39+i*11)+" 31v28","orange",1)),
      ...[34,45,56].map(y=>path("M36 "+y+"h88","orange",1))]);
  if(/\btunnel (grows|widens)\b.*\berosion (speeds up|accelerates)/.test(s))
    return wrap("piping-tunnel","grows",presetSpec("piping-tunnel"));
  if(/\bcracked and permeable\b/.test(s))
    return wrap("permeability","permeable",layers({kind:"crack-flow",title:"Permeability",outcome:"Possible flow path"}));
  const size=/\b(?:a|one) tenth of an inch\b/.exec(s);
  const geology=/\b(layered and cracked|open fissures in (the )?(rock|excavation))\b/.test(s);
  if(geology || /\bstress corrosion cracking\b|\bcrack (had )?formed\b/.test(s) || (size && /\bcrack\b/.test(s)))
    return draw(geology?"Open fissures":s.includes("corrosion")?"Corrosion and cracking":"Crack detail",
      geology?(s.includes("fissures")?"fissures":"cracked"):size?"tenth":s.includes("formed")?"formed":"cracking",
      "Section view",size?size[0]:geology?"Fracture path":"Crack growth",[section,
        ...(s.includes("layered")?[37,45,53].map(y=>path("M33 "+y+"l94 -6")):[]),
        ...PARTS.crack({x:70,y:27,len:31,angle:66,step:1,jag:9,amp:2})]);
  if(/\b(textbooks|reports) (said|called|suggested).*resonance\b/.test(s))
    return draw("Historical explanation","resonance","Reported theory","Resonance hypothesis",[
      path("M28 46H132"),path("M28 46q6 -7 12 0t12 0q6 -12 12 0t12 0q6 -20 12 0t12 0q6 -30 12 0t12 0","cyan",1)]);
  if(/\b(rockslide|landslide|rock slide) (entered|plunged into|slid into) (a |the )?reservoir\b/.test(s))
    return draw("Displacement",s.includes("entered")?"entered":s.includes("plunged")?"plunged":"slid","Slope section","Slide enters water",[
      path("M18 22L76 66H142","paper"),
      {...path("M32 25L54 32L54 46Z","orange"),fill:.8,to:{d:"M64 48L86 55L86 62Z",step:1}},
      {...path("M47 44Q90 44 108 44T142 44V66H76Z","cyan"),fill:.46,to:{d:"M47 44Q90 47 108 35T142 44V66H76Z",step:1}}]);
  if(/\b(launcher|rocket|vehicle) veered off (its |the )?(course|path|trajectory)\b/.test(s))
    return draw("Trajectory","veered","Initial ascent","Course deviation",[
      path("M48 66Q60 45 74 40","paper"),path("M74 40Q95 34 122 45","orange",1)]);
}
