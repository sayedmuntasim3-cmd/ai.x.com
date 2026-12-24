// Compose motion-kit geometry from a spoken relation. No project names or
// dimensions. Labels are captured component names, never executable markup.
const uncertain = /\b(?:no|not|never|neither|false|mistakenly|disputed|reports of|without|cannot|could|might|may|would|should|if|whether|possibly|allegedly|unlikely|prevent\w*|avoid\w*|ruled out|risk of|designed to|supposed to|failed to|unable to)\b|n['’]t\b|\?/i;
const label = (text,x,y) => ({text,x,y,anchor:"middle"});
const rect = (x,y,width,height,extra={}) => ({kind:"rect",x,y,width,height,...extra});
const line = (d,extra={}) => ({kind:"path",d,...extra});
const arrow = (x1,y1,x2,y2,step=1) => ({kind:"arrow",x1,y1,x2,y2,step,tone:"orange",w:.9});
const circle = (cx,cy,r,extra={}) => ({kind:"circle",cx,cy,r,...extra});
const morph = (d,end,extra={}) => line(d,{to:{d:end,step:1},fill:.35,...extra});
const cam = {push:.032};
const members = "beam|girder|span|deck|slab|rail|rod|cable|bar|pipe|shaft|column|plate|joint|truss|wall|panel|segment|caisson|pile|tower|pier|foundation|platform|section|block|walkway|chain|link|eyebar|flange|brace|fastener|bolt|hanger|strut|strand|lining|riser|anchorage|gasket|seal|shell";
const nodes = members+"|tank|reservoir|valve|pump|turbine|chamber|channel|tunnel|penstock|conduit|drain|canal|river|basin|outlet|intake|spillway|reactor|boiler|compressor|cylinder|bearing|support|footing|ground|soil|abutment|floor|arch|pylon|condenser|generator|grid|transformer|station|motor|battery";
const article = "(?:(?:the|a|an|its|each|one) )?";
const route = new RegExp("\\b(water|steam|gas|oil|air|coolant|concrete|slurry|electricity|power|current|loads?|weight|force|stress|pressure) (?:was |is |were |are )?(flow(?:s|ed)?|move[sd]?|travels?|travelled|traveled|passed|passes|pumped|sent|transferred|shifted|carried|routed|fed|ran|runs) from "+article+"("+nodes+")s?(?: (?:through|via) "+article+"("+nodes+")s?)? (?:to|into|onto) "+article+"("+nodes+")s?\\b");
const action = new RegExp("\\b("+members+")s? (?:inside it |itself |then )?(?:had |has |have |was |were |is |are |began to |started to )?(?:been )?(sag(?:s|ged)?|bent downward|deflected downward|buckled|buckles|snapped|ruptured|broke apart|dropped|fell|stretch(?:ed|es)?|elongated|expanded|contracted|shortened|crack(?:ed|s)?|fractured|split apart|lifted|raised|hoisted|lowered|sank|settled|slid sideways|shifted sideways)\\b");
const crane = new RegExp("\\b(?:crane|crew|workers|engineers|jacks) (lifted|raised|hoisted|lowered) "+article+"("+members+")s?\\b");
const growth = new RegExp("\\bcracks? (?:grew|spread|propagated|extended|formed) (?:across|through|along|in) "+article+"(concrete|steel|rock|"+members+")s?\\b");

// A routing diagram uses distinct component symbols. Its links express order,
// not site elevations or a particular installation's physical arrangement.
function symbol(name,x,step) {
  const tag = {step,label:label(name,x,65)};
  if (/^(pump|compressor|turbine|generator|motor)$/.test(name)) return [
    circle(x,43,11,tag),circle(x,43,2,{step,tone:"cyan"}),
    ...[0,1,2,3].map(i=>{
      const a=i*Math.PI/2, c=Math.cos(a),s=Math.sin(a);
      return line("M"+x+" 43l"+(9*c)+" "+(9*s)+"l"+(-3*c-4*s)+" "+(-3*s+4*c)+"Z",{step,tone:"cyan",fill:.6});
    })
  ];
  if (name==="valve") return [line("M"+(x-11)+" 36l22 14v-14l-22 14Z",{...tag,fill:.4}),line("M"+x+" 43v-13m-5 0h10",{step})];
  if (/^(tank|reservoir|basin|boiler|reactor|chamber|cylinder)$/.test(name))
    return [rect(x-11,30,22,26,tag),rect(x-10,43,20,12,{step,tone:"cyan",fill:.45})];
  if (/^(column|pier|pylon|pile|support|tower|hanger)$/.test(name))
    return [rect(x-4,31,8,24,tag),rect(x-11,28,22,3,{step}),rect(x-11,55,22,3,{step})];
  return [rect(x-11,37,22,12,tag),line("M"+(x-9)+" 40h18m-18 6h18",{step})];
}

function transfer(what, names) {
  const parts=[], flows=[];
  const force=/^(loads?|weight|stress|pressure|force)$/.test(what);
  const gap=92/(names.length-1);
  names.forEach((name,i)=>{
    const x=34+i*gap;
    parts.push(...symbol(name,x,i));
    if (!i) return;
    const from=x-gap+13, to=x-13;
    parts.push(line("M"+from+" 43H"+to,{step:i,w:.35}),
      arrow(to-4,43,to,43,i));
    flows.push({d:"M"+from+" 43H"+(to-2),step:i,tone:force?"orange":"cyan",speed:.28,w:1.8});
  });
  return {title:what+" path",cam,steps:names.map((n,i)=>(i===0?"From ":i===names.length-1?"To ":"Through ")+n),parts,flows};
}

function change(member,verb) {
  const tag=label(member,80,23);
  const parts=[line("M78 26H82",{tone:"steel",w:.24,label:tag})];
  let title, outcome;
  if (/^(sag|bent|deflect)/.test(verb)) {
    title="Deflection"; outcome="Bends downward";
    parts.push(morph("M28 39Q80 39 132 39V47Q80 47 28 47Z","M28 39Q80 69 132 39V47Q80 77 28 47Z"),
      arrow(80,30,80,51),line("M28 43H132",{step:1,w:.3,label:label("Original level",46,36)}));
  } else if (/^buckl/.test(verb)) {
    title="Buckling"; outcome="Bows sideways";
    parts.length=0;
    parts.push(line("M80 21V66",{w:.25,label:label(member,48,41)}),
      morph("M77 22Q77 44 77 66H83Q83 44 83 22Z","M77 27Q110 46 77 66H83Q116 46 83 27Z"),
      arrow(80,15,80,26),arrow(80,71,80,66));
  } else if (/^(snapp|ruptur|broke)/.test(verb)) {
    title="Separation"; outcome="Break opens";
    parts.push(morph("M30 39H80L78 43L80 47H30Z","M30 39H72L70 43L72 47H30Z"),
      morph("M80 39H130V47H80L78 43Z","M88 39H130V47H88L86 43Z"),
      line("M80 35V51",{step:1,tone:"red",w:.8}));
  } else if (/^(stretch|elongat|expand|contract|shorten)/.test(verb)) {
    const shorter=/^(contract|shorten)/.test(verb), a=shorter?26:41,b=67-a;
    title="Length change";outcome=shorter?"Shortens":"Lengthens";
    const profile=x=>"M"+x+" 37H"+(160-x)+"V49H"+x+"Z";
    parts.push(morph(profile(a),profile(b)),arrow(a,56,b,56),arrow(160-a,56,160-b,56));
    for(const x of [a,160-a]) parts.push(line("M"+x+" 32V53",{w:.35}));
  } else if (/^(crack|fractur|split)/.test(verb)) {
    title="Fracture"; outcome="Crack advances";
    parts.push(rect(29,30,102,29),line("M77 30L80 36L76 40L84 45L80 50L83 54",{step:1,tone:"red",w:1.4}),
      line("M84 45L92 43L97 47",{step:1,tone:"red",w:.65}));
  } else {
    const up=/^(lift|rais|hoist)/.test(verb), lateral=/sideways/.test(verb);
    title=lateral?"Lateral movement":"Vertical movement";
    outcome=lateral?"Shifts sideways":up?"Moves up":"Moves down";
    const x=lateral?39:54, y=lateral?37:up?52:31, dx=lateral?30:0,dy=lateral?0:up?-21:21;
    const profile=(a,b)=>"M"+a+" "+b+"h52v12h-52Z";
    parts.push(rect(x,y,52,12,{fill:.04,w:.35}),morph(profile(x,y),profile(x+dx,y+dy),{tone:"cyan",fill:.52}),
      lateral?arrow(65,57,95,57):arrow(116,y+6,116,y+dy+6));
  }
  return {title,cam,steps:["Initial position",outcome],parts};
}

// A clearance is a relative distance. Keep the left face as a reference
// and translate the other face without stretching either member. Do not
// infer contact from "narrowed", or a previously sealed joint from "opened".
function clearance(s) {
  const match=/^(?:(?:the|a|an) )?(expansion joint|(?:gap|clearance) (?:at (?:the |an )?expansion joint|between (?:the )?(?:two )?(?:girders|beams|rails|segments|slabs|plates|deck sections|bridge spans|panels|flanges|blocks))) (?:had |has )?(widened|narrowed|opened|closed|increased|decreased)[.!]?$/.exec(s);
  if (!match) return null;
  const [,subject,verb]=match;
  const wider=/^(widened|opened|increased)$/.test(verb);
  const closed=verb==="closed";
  const start=wider?77:99, end=wider?99:closed?64:77;
  const face=x=>"M"+x+" 32h38v19h-38Z";
  const marker=x=>"M"+x+" 28V55";
  const parts=[
    rect(26,32,38,19,{fill:.4}),
    morph(face(start),face(end),{tone:"cyan",fill:.42}),
    line(marker(64),{tone:"orange",w:.7}),
    morph(marker(start),marker(end),{tone:"orange",w:.7,fill:0}),
    arrow(start,60,end,60)
  ];
  const outcome=closed?"Gap closes":wider?"Gap widens":"Gap narrows";
  const title=subject.includes("expansion joint")?"Expansion joint":subject.split(" between ")[1].replace(/^(?:the )?(?:two )?/,"");
  return {verb,evidence:match[0],data:{title,cam,steps:["Relative gap",outcome],parts}};
}

// Section views are qualitative. Keep the spoken direction without adding
// downstream failure, a weak foundation or a specific material.
function pressure(s) {
  const up=/\b(?:water|pressure|seepage)\b.{0,27}\b(?:beneath|under|underneath)\b.{0,20}\b(?:dam|base|slab|floor|foundation)\b.{0,25}\b(?:push\w*|lift\w*|upward\w*)\b/.exec(s);
  const out=/\b(?:walls?|tank|shell|pipe)\b.{0,65}\b(?:push\w*|press\w*) outward\b/.exec(s);
  if (!up && !out) return null;
  const parts=up?[rect(26,30,108,12,{fill:.45,label:label("Base",80,24)}),
    rect(26,43,108,20,{tone:"cyan",fill:.2}),
    ...[38,59,80,101,122].map(x=>arrow(x,60,x,44))]
    :[circle(80,44,22,{fill:.12,tone:"cyan"}),circle(80,44,24,{fill:.08}),
      ...[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]]
        .map(([x,y])=>arrow(80+x*7,44+y*7,80+x*21,44+y*21))];
  return {data:{title:"Pressure direction",steps:up?["Under the base","Upward force"]:["Cross section","Outward force"],parts,cam},evidence:(up||out)[0]};
}

function passage(s) {
  const m=/\b(water|oil|steam|gas|slurry|concrete|coolant|air|mud|fuel|molasses) (?:was |is )?(flowed|flows|passed|passes|ran|runs|moved|moves|pumped|sent) (through|down|up|over|into) (?:the |a |an )?(?:main |emergency |drill |supply |vertical |horizontal )?(pipe|channel|tunnel|spillway|riser|drain|penstock|shaft|conduit|pipeline|chute|duct|canal)\b/.exec(s);
  if(!m) return null;
  const [,fluid,verb,direction,name]=m;
  const slope=direction==="up"?-1:direction==="down"||direction==="over"?1:0;
  const open=/^(channel|spillway|chute|canal)$/.test(name);
  if(!open && direction==="over") return null;
  const rail=y=>"M22 "+(y-slope*12)+"L138 "+(y+slope*12);
  const parts=[line(rail(52),{w:2,label:label(name,80,62)})];
  if(!open) parts.push(line(rail(36),{w:2}));
  parts.push(line(rail(44),{w:12,tone:"cyan",step:1}),
    arrow(72,30-slope*.8,88,30+slope*.8));
  return {verb,evidence:m[0],data:{title:fluid+" flow",cam,steps:[name,"Flow "+direction+" "+name],
    parts,flows:[41,44,47].map((y,i)=>({d:rail(y),step:1,w:.48,speed:.28+i*.055,tone:"paper"}))}};
}

// Only affirmative, local subject/action pairs. A conflicting second explanation
// belongs on its own beat. No inferred cause, load magnitude, location or date.
export function composeMechanism(text) {
  const s=String(text??"").toLowerCase().replace(/\s+/g," ").trim();
  if (!s || uncertain.test(s)) return null;
  const r=route.exec(s), m=action.exec(s), c=crane.exec(s), g=growth.exec(s);
  const push=pressure(s), channel=passage(s);
  const fracture=/\b(cracked|cracks|fractured|fractures) (?:the |a )?(concrete|steel|rock|glass|masonry|timber)\b/.exec(s);
  const observed=/\b(?:cracks?|fractures?|fissures?) (?:were |was |had been )?(?:noticed|found|detected|observed) (?:in|on) (?:the |a )?(dam|beam|pier|wall|deck|tank|slab|column|tunnel)\b/.exec(s);
  if (push && channel) return null;
  const special=push||channel||clearance(s);
  if ([r,m,c,g,special,fracture,observed].filter(Boolean).length!==1) return null;
  if (m && action.test(s.slice(m.index+m[0].length))) return null;
  if (r && route.test(s.slice(r.index+r[0].length))) return null;
  const match=r||m||c||g;
  if (/\b(?:before|until|rather than|instead of|almost|nearly|apparently|alleged|rumou?r(?:s|ed)?|reportedly|suspected|believe|believed|hypothetical|planned|proposed)\b/.test(s)) return null;
  if (fracture || observed) {
    const member=fracture?.[2]||observed[1];
    const data=change(member,"cracked");
    if (observed) data.steps=["Section view","Fracture detected"];
    return {template:"mechanism",data,evidence:(fracture||observed)[0],verb:fracture?.[1],signature:"fracture/"+member};
  }
  if (special) return {template:"mechanism",...special,signature:special.data.steps.join("/")};
  let data;
  if (r) {
    const names=r.slice(3).filter(Boolean);
    if (new Set(names).size!==names.length) return null;
    data=transfer(r[1],names);
  } else {
    if (m && /^(lifted|raised|hoisted|lowered)$/.test(m[2]) && !/\b(was|were|is|are)\b/.test(m[0])) return null;
    if (m && /^cracks?$/.test(m[2])) return null; // "beam cracks" can be a noun phrase
    data=change(g?g[1]:c?c[2]:m[1],g?"cracked":c?c[1]:m[2]);
  }
  const verb = g?g[0].split(" ")[1]:c?c[1]:match[2].split(" ")[0];
  return {template:"mechanism", data, evidence:match[0], verb,
    signature:[data.title,...data.steps.slice(1),...data.parts.map(p=>p.label?.text).filter(Boolean)].join("/")};
}
