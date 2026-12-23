// Draw only the process supported by the line. The illustration describes a
// possible path in a section, not a finding about which Teton initiation won.
export const layerEvents=[
  ["joint-flow",/\bwater (moves|flows|passes) through (?:cracked|fractured|jointed) rock\b/,"Fractured rock","Water through joints",2],
  ["seal",/\b(?:grout|cement mixture|cement).{0,32}\b(fill|seal|plug) (?:the )?(?:cracks|joints|fissures)\b/,"Grout curtain","Joints filled",2],
  ["arching",/\b(?:rock )?walls (held|carried|supported) (?:some|part) of the weight\b|\b(arching)\b/,"Load transfer","Wall friction",2],
  ["fracture",/\b(hydraulic fracturing)\b/,"Hydraulic fracture","Pressure opens crack",2],
  ["crack-flow",/\bcrack opened.{0,24}water (began to flow|flowed)\b/,"Open fracture","Water enters",2],
  ["filter",/\b(?:protected by |graded )?(layers of sand and gravel)\b|\b(filters) (?:trap|retain|catch) (?:soil|grains|particles)/,"Filter section","Particles retained",2],
  ["internal",/\b(internal erosion|piping)\b.{0,28}\b(?:soil|dam|core|embankment|tunnel)\b/,"Internal erosion","Soil migrates",2],
  ["tension",/\b(?:steel |suspension )?(?:cable|rod|brace|bar) (stretched|carried tension|was in tension)\b/,"Tension","Opposing forces",2],
];
const block=(x,y,width,height,tone,text,tx,ty,reveal="core")=>({kind:"rect",x,y,width,height,tone,reveal,fill:.46,
  ...(text?{label:{text,x:tx,y:ty,anchor:"middle"}}:{})});
const arrow=(x1,y1,x2,y2,tone="orange")=>({kind:"arrow",x1,y1,x2,y2,step:1,tone,w:1});
export function layers(e) {
  const parts=[], flows=[];
  let reveal="xray";
  if(e.kind==="filter"){
    reveal="exploded";
    parts.push(block(26,27,40,36,"orange","Soil",44,22,"shell"),block(67,27,20,36,"paper","Sand",77,22),
      block(88,27,34,36,"steel","Gravel",106,22));
    for(let i=0;i<24;i++)parts.push({kind:"circle",cx:89+i%6*5.8,cy:31+Math.floor(i/6)*9,r:2.15,tone:"paper",fill:.26,reveal:"core"});
    for(let i=0;i<3;i++){
      flows.push({d:"M28 "+(33+i*11)+"h111",step:1,tone:"cyan",speed:.24,w:.84});
      parts.push({kind:"path",d:"M39 "+(36+i*11)+"h.6",to:{d:"M63 "+(36+i*11)+"h.6",step:1},tone:"orange",w:2.4});
    }
  }else if(e.kind==="arching"){
    parts.push(block(24,23,37,42,"steel","Rock",40,19),block(99,23,37,42,"steel","Rock",118,19),
      block(61,23,38,42,"orange","Fill",80,19,"shell"));
    for(const x of [68,80,92])parts.push(arrow(x,27,x,41));
    parts.push(arrow(77,44,59,55),arrow(83,44,101,55),arrow(57,55,57,37,"cyan"),arrow(103,55,103,37,"cyan"));
  }else if(e.kind==="tension"){
    parts.push(block(39,41,82,8,"steel","Member",80,34),arrow(38,45,18,45),arrow(122,45,142,45));
  }else{
    const sealed=e.kind==="seal", rock=sealed||e.kind==="joint-flow";
    reveal=rock?"cutaway":"xray";
    parts.push(block(26,24,108,42,"steel",rock?"Rock":"Section",80,20),
      block(25,23,110,44,"paper","","","","shell"));
    const d="M27 37L49 42L63 38L81 51L97 45L116 54L133 53";
    parts.push({kind:"path",d,w:3.2,tone:"red",reveal:"core"});
    if(sealed) {
      parts.push({kind:"path",d:"M81 19V51",tone:"paper",w:2.4,step:1},
        {kind:"path",d:"M81 51L63 38L49 42L27 37M81 51L97 45L116 54L133 53",tone:"paper",w:2.8,step:1});
    }else{
      flows.push({d,step:1,tone:"cyan",speed:.24,w:2.2});
      if(e.kind==="fracture")parts.push(arrow(81,48,81,29),arrow(81,53,81,65));
      else parts.push(arrow(13,37,25,37,"cyan"),arrow(135,53,147,53,"cyan"));
      if(e.kind==="internal")flows.push({d:"M83 51L97 45L116 54L145 53",step:1,tone:"orange",speed:.17,w:1});
    }
  }
  return {title:e.title,steps:["Section view",e.outcome],parts,flows,reveal,cam:{push:.025}};
}
