import {solidPage} from "./solid-motion.mjs";
// Explanatory sections only. No field dimensions, measurements, maps or
// unreported fracture locations. All poses are functions of the word clock.
import {page} from "./templates.mjs";

const cyan="#55dace", amber="#ffc16a", pale="#d7e6ed", red="#ff8366";
const path=(d,c=pale,w=5,attrs="")=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${attrs}/>`;
const trace=(d,c=cyan,w=7)=>path(d,c,w,'class="trace" pathLength="1" stroke-dasharray="1"');
const rect=(x,y,w,h,fill="url(#metal)",attrs="")=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${attrs}/>`;
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const group=(s,attrs)=>`<g ${attrs}>${s}</g>`;
const later=s=>group(s,'class="later"');
const move=(s,x,y)=>group(s,`class="travel" data-x="${x}" data-y="${y}"`);
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join("");
const cross=(x,y)=>trace(`M${x-32} ${y-32}l64 64m0 -64l-64 64`,red,13);
const flow=(d)=>path(d,"#3288a7",28)+path(d,"#90f3ee",5,'class="flow" stroke-dasharray="23 29"');
const arrow=(x,y,c=amber)=>path(`M${x} ${y}v76m-17 -18l17 18 17 -18`,c,9);
const concrete=(x,y,w,h)=>rect(x,y,w,h,"url(#stone)")+rect(x,y,w,5,pale);
const slab=()=>repeat(3,i=>concrete(275+292*i,305,66,182))+concrete(185,244,830,71);
const frame=(x,colour)=>path(`M${x} 455V248h300v207m-300 -69h300m-300 -69h300m-150 -69v207m-183 0h366`,colour,8);
const paper=(x)=>rect(x,211,237,271,"#194562",'stroke="#85b5cb" stroke-width="3"')+
  path(`M${x+26} 249h111m-111 23h168m-168 23h139m-139 131h155m-155 20h126`,"#9abaca",6)+
  path(`M${x+32} 396v-68h170v68zm85 -68v68m-85 -34h170`,pale,3);
const search=(x,y)=>path(`M${x+42} ${y+42}l55 55`,amber,17)+`<circle cx="${x}" cy="${y}" r="65" stroke="${amber}" stroke-width="9" fill="#276587" fill-opacity=".32"/>`;
const wire=(x)=>repeat(7,k=>path(`M${x+9*k} ${452-10*k}v-170h250v170Z`,k===0?cyan:"#658994",3));
const steel=(x,y,w)=>rect(x,y,w,31,"url(#metal)")+repeat(Math.floor(w/24),i=>path(`M${x+11+i*24} ${y+1}l-7 29`,"#3f5869",4));
const specimen=(x)=>concrete(x,288,130,130)+rect(x-24,419,178,16)+rect(x-24,263,178,21)+rect(x+37,208,56,55);
const tank=()=>path("M296 210V479H904V210",pale,22);
const level=(x,y,w,h,down=false)=>`<svg x="${x}" y="${y}" width="${w}" height="${h}" overflow="hidden">${move(rect(0,down?0:h*.78,w,h,"url(#water)")+rect(0,down?0:h*.78,w,6,cyan),0,h*(down?.76:-.58))}</svg>`;
const steam=()=>repeat(10,i=>move(dot(564+Math.sin(i*5)*31,454-i*9,6+i*.65,cyan),0,-154-i*4));
const shaft=()=>rect(378,209,444,275,"url(#stone)")+rect(516,201,168,293,"#0d2131")+path("M513 200v292m174 -292v292",pale,11);
const truss=()=>path("M160 437L380 236L600 437L820 236L1040 437H160M380 236H820", "#8aa2b0",24);
function subject(d,x,c){
  if(d.structure==="bridge") return path(`M${x} 392l75 -110 75 110 75 -110 75 110h-300m75 -110h150m-194 110v55m238 -55v55`,c,9);
  if(d.structure==="dam") return path(`M${x} 448h300l-170 -196h-94l-36 196z`,c,9);
  if(d.structure==="tunnel") return path(`M${x} 448v-55a150 148 0 0 1 300 0v55z`,c,9);
  return frame(x,c);
}
const fileViews = {
  reviewModel:()=>paper(245)+later(wire(685))+trace("M526 338H650m-20 -17l20 17 -20 17",cyan,7),
  sample:(d)=>repeat(3,i=>move(concrete(184+122*i,293+i*13,83,93),70,-36))+(d.detail?later(specimen(800))+trace("M603 343H733m-22 -19l22 19 -22 19"):move(search(505,259),90,82)),
  materials:()=>specimen(317)+later(steel(653,335,324))+trace("M655 302v-32m0 16h320m0 -16v32",amber,6),
  model:()=>wire(431)+move(path("M405 278H720V468H405Z",cyan,4),54,-60),
  survey:d=>paper(237)+later(subject(d,678,pale))+trace("M515 339h117m-59 -18v36",cyan,6),
  compare:d=>subject(d,207,"#7599b3")+later(subject(d,696,pale))+move(search(295,304),490,58),
  inquiry:()=>paper(263)+later(move(search(633,303),231,82))+trace("M523 346H867",cyan,6),
  report:()=>repeat(3,i=>group(paper(470),`transform="translate(${i*9-18} ${i*9-18})"`))+move(search(463,273),178,103),
  code:d=>paper(238)+subject(d,711,pale)+cross(590,350),
  plans:()=>paper(400)+later(wire(574))+cross(424,405),
  excluded:()=>repeat(3,i=>path(`M300 344H472L720 ${237+i*105}H842`,"#6999ad",5)+dot(842,237+i*105,19,amber))+
    move(search(700,260),145,140),
  exclude:()=>dot(251,349,34,cyan)+dot(953,349,34,amber)+
    group(search(316,349),'id="inspection"')+
    trace("M300 349H496M697 349H899",pale,6)+cross(598,349),
  salt:()=>concrete(230,340,740,128)+steel(264,394,670)+repeat(14,i=>move(dot(310+i*43,240+i%4*15,7,cyan),0,68+i%4*8)),
};
// Rods always terminate in a ceiling bearing and a seated washer/nut.
// One joint in section, never a guessed number of suspended walkways.
const suspension=()=>concrete(341,194,518,54)+rect(585,247,30,226)+
  rect(363,368,474,26)+rect(363,304,474,26)+rect(401,330,25,38)+rect(774,330,25,38)+
  rect(547,394,106,13,amber)+rect(560,407,80,40,"url(#metal)")+
  repeat(4,i=>path(`M585 ${451+i*6}l30 -4`,"#324957",3));
const impoundment=()=>rect(180,276,400,184,"url(#water)")+
  '<path d="M580 209H657L943 460H580Z" fill="url(#stone)" stroke="#c9dbe7" stroke-width="5"/>'+
  path("M130 465H1030",pale,10);
const structuralViews = {
  hanger:()=>suspension()+trace("M600 247V389",cyan,9),
  washer:()=>suspension()+move(search(525,388),67,30),
  crossbeam:()=>suspension()+trace("M363 318H836M363 382H836",cyan),
  eyebar:()=>path("M313 346H887","#93abba",111)+
    [313,887].map(x=>dot(x,346,89,pale)+dot(x,346,43,"#112b3a")).join("")+
    later(move(search(312,346),575,0)),
  gravity:()=>impoundment()+later(move(arrow(670,301),0,45)),
  resistance:()=>impoundment()+trace("M291 381H562l-34 -21m34 21l-34 21",cyan,10)+trace("M799 381H597l34 -21m-34 21l34 21",amber,10),
  core:()=>rect(165,317,390,136,"url(#water)")+
    '<path d="M202 456L513 211H682L996 456Z" fill="url(#stone)" stroke="#a0afba" stroke-width="4"/>'+
    rect(549,213,100,243,amber)+trace("M223 382H539l-26 -18m26 18l-26 18",cyan,8),
  tank:()=>rect(413,213,374,252,"url(#water)")+
    path("M413 210V466H787V210",pale,15)+
    repeat(4,i=>trace(`M405 ${250+60*i}h-${45+33*i}l16 -12m-16 12l16 12M795 ${250+60*i}h${45+33*i}l-16 -12m16 12l-16 12`,amber,6)),
  silt:()=>rect(166,259,868,211,"url(#water)")+concrete(166,470,868,17)+
    repeat(20,i=>move(dot(220+i*28,301+(i%6)*19,7,amber),190,157-(i%6)*19)),

  margin:()=>reserve(),reserve:()=>reserve(),capacity:()=>reserve()+later(cross(947,350)),
  weight:()=>slab()+move(repeat(4,i=>arrow(298+i*194,167)),0,24),
  combined:()=>slab()+later(move(repeat(4,i=>arrow(298+i*194,167)),0,24)),
  progression:()=>repeat(3,i=>dot(261+339*i,350,68,"#385770")+path(`M${230+339*i} 319l62 62m0 -62l-62 62`,i===0?red:"#7290a1",10))+
    trace("M336 350H526m-21 -20l21 20 -21 20M674 350H864m-21 -20l21 20 -21 20",amber,9)+later(cross(600,350)+cross(939,350)),
  slab:()=>slab()+later(repeat(3,i=>trace(`M${308+i*292} 467V322`,cyan,9))),
  seal:()=>concrete(208,310,784,150)+steel(242,382,707)+rect(208,290,784,18,amber)+
    repeat(15,i=>move(dot(252+i*48,205+i%3*12,9,cyan),0,66-i%3*12)),
  expansion:()=>steel(267,259,659)+steel(267,408,659)+later(rect(267,389,659,17,"#bc613d")+rect(267,441,659,17,"#bc613d"))+
    trace("M978 389v69m-14 -69h28m-28 69h28",amber),
  corrosion:()=>concrete(178,245,844,202)+steel(215,333,764)+trace("M237 349H964","#be5e35",23),
  plate:()=>truss()+later(rect(520,369,160,100,"url(#metal)")+repeat(6,i=>dot(555+i%3*44,396+Math.floor(i/3)*43,9,"#213440")))+trace("M521 369h160v100H521Z"),
  bow:()=>path("M253 346h690","#79929b",3,'stroke-dasharray="12 9"')+rect(232,330,37,37)+rect(925,330,37,37)+
    '<path id="bend" fill="none" stroke="#ffc16a" stroke-width="21"/>',
  truss:()=>truss()+trace("M160 437L380 236L600 437L820 236L1040 437H160",cyan,8)
};
function reserve(){
  return rect(217,295,766,98,"#335669")+rect(217,295,666,98,"url(#metal)")+
    later(rect(883,295,100,98,amber))+trace("M883 270v-26h100v26",amber)+
    path("M217 408v35m766 -35v35M217 423H983","#7596a6",4);
}
const flowViews = {
  ponding:()=>concrete(201,367,798,86)+rect(201,354,798,13,amber)+level(247,273,706,81),
  spill:()=>path("M175 267H470L818 454H1020","#708394",48)+flow("M175 230H470L818 417H1020"),
  bypass:()=>rect(435,243,338,211,"url(#stone)")+flow("M157 369H296Q335 369 335 319V269Q335 190 431 190H790Q866 190 866 269V316Q866 369 952 369H1040"),
  screen:()=>screen()+later(repeat(5,i=>flow(`M660 ${249+46*i}H990`))),blockage:()=>screen()+later(repeat(18,i=>dot(552+Math.sin(i*15)*19,245+12*i,13,"#cc9859"))),
  rise:()=>tank()+level(309,208,581,261),
  ingress:()=>path("M295 477V348A305 145 0 0 1 905 348V477Z","#91a8b6",20)+
    level(306,344,588,122)+flow("M177 384H454"),
  pump:()=>tank()+level(309,208,581,261,true)+flow("M730 441V191H1030")+dot(730,299,36,amber),
  balance:()=>shaft()+rect(527,212,146,194,"#947050")+move(arrow(597,235),0,28)+
    later(move(path("M599 475V401m-17 18l17 -18 17 18",cyan,9),0,-26)),
  expansionGas:()=>shaft()+steam()+'<circle id="bubble" fill="#ffbd60"/>',
  replacement:()=>shaft()+rect(527,211,146,270,"#8e6844")+level(527,211,146,270),
  mud:()=>shaft()+rect(527,211,146,270,"#997452")+move(arrow(598,238),0,124)
};
function screen(){
  return path("M200 209H1000M200 481H1000","#7897ac",12)+
    repeat(5,i=>flow(`M210 ${249+46*i}H527`))+
    repeat(10,i=>path(`M565 ${219+i*26}h67`,pale,8))+path("M598 212V480",pale,6);
}
const views={...fileViews,...structuralViews,...flowViews};
const view={
  html(d,f){
    if((d.kind!=="deckTwist" && !Object.hasOwn(views,d.kind)) || !(d.offset>=0 && d.offset<d.span && d.span<=8 &&
       d.cue>=0 && d.reveal>=d.cue && d.reveal<d.span)) throw Error("Invalid engineering study");
    if(d.kind==="deckTwist")return solidPage({...d,actionAt:d.reveal,
      drawing:{solid:d.kind,title:d.label,steps:["",d.detail]}},f,false);
    const body=`<svg viewBox="0 0 1200 675" width="100%" height="100%">
    <defs>
      <radialGradient id="ink"><stop stop-color="#214358"/><stop offset="1" stop-color="#08141f"/></radialGradient>
      <linearGradient id="metal" x2=".18" y2="1"><stop stop-color="#e3edf1"/><stop offset=".49" stop-color="#94aaba"/><stop offset="1" stop-color="#657e94"/></linearGradient>
      <linearGradient id="water" x2="0" y2="1"><stop stop-color="#53c5ce"/><stop offset="1" stop-color="#12618c"/></linearGradient>
      <pattern id="stone" width="43" height="38" patternUnits="userSpaceOnUse"><rect width="43" height="38" fill="#50697b"/><path d="M2 8l9 2 -3 5zm23 14l9 -4 -2 11z" fill="#43586d"/><circle cx="8" cy="29" r="2" fill="#7995a8"/></pattern>
      <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" stroke="#8bacc4" stroke-opacity=".105" fill="none"/></pattern>
    </defs>
    ${rect(0,0,1200,675,"url(#ink)")}${rect(0,0,1200,675,"url(#grid)")}
    <g id="scene">${views[d.kind](d)}</g>
    <g font-family="Arial,sans-serif"><text x="81" y="86" font-size="21" letter-spacing="4" fill="#adbec8">SCHEMATIC  /  NOT TO SCALE</text>
    <text id="label" x="80" y="156" fill="#f2f7f9" font-size="46" font-weight="700"/>
    <text id="detail" x="1120" y="569" text-anchor="end" fill="#ffcc82" font-size="40" font-weight="700"/></g>
    ${rect(80,598,1040,3,"#354e5d")}${rect(80,598,1040,3,cyan,'id="progress"')}
    </svg>`;
    return page({body,data:d,frame:{...f,seconds:d.span,clockOffset:d.offset},css:"body{background:#08141f}",seek:`
      const progress=seg(t,0,T), p=ease('inOut',seg(t,D.reveal,Math.min(T-.09,D.reveal+1.55)));
      $('#scene').style.opacity=.78+.22*seg(t,0,.22);
      const write=(id,value,at)=>{
        const node=$(id);node.textContent=value ? value[0].toUpperCase()+value.slice(1) : '';
        node.style.opacity=value?seg(t,at,at+.13):0;
      };
      write('#label',D.label,D.kind==='exclude'?D.reveal:D.cue);write('#detail',D.detail,D.reveal);
      $('#progress').setAttribute('width',1040*progress);
      $('#scene').setAttribute('transform','translate(600 335) scale('+(1+.045*progress)+') translate(-600 -335)');
      $$('.trace').forEach(g=>{g.style.strokeDashoffset=1-p;g.style.opacity=Number(t>=D.reveal)});
      $$('.flow').forEach(g=>{g.style.strokeDashoffset=-t*70;g.style.opacity=seg(t,D.cue,D.cue+.25)});
      $$('.later').forEach(g=>g.style.opacity=seg(t,D.reveal,D.reveal+.26));
      $$('.travel').forEach(g=>g.setAttribute('transform','translate('+g.dataset.x*p+' '+g.dataset.y*p+')'));
      if($('#inspection')){
        const scan=seg(t,0,D.reveal);
        $('#inspection').setAttribute('transform','translate('+(515*scan)+' 0)');
        $('#inspection').style.opacity=1-seg(t,D.reveal,D.reveal+.16);
      }
      if($('#bend'))$('#bend').setAttribute('d','M251 347 Q600 '+(347+160*p)+' 944 347');
      if($('#bubble')){const b=$('#bubble');b.setAttribute('cx',631);b.setAttribute('cy',418-141*p);b.setAttribute('r',10+32*p)}
    `});
  }
};
export const STUDY_VIEWS=Object.fromEntries(["dam","suspension","evidence","comparison","record","resistance","load","materials","water","hydrology","bridge","pressure","well","tunnel","ruling","finding","laboratory","survey"].map(f=>[f+"Study",view]));
