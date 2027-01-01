// Cut-aways for render/explain-scenes.mjs where the ground or the water's own road decides: a bank of waste on soft sludge, a dam that lost
// its pipes, height and spillway one by one, a trench of fine soil in cracked rock, a river that finds a shorter way to the sea.
// Same contract as there: `actions`, `svg`, `draw`; a thing shows only when it is said.

/** @param {{ W: number, H: number, C: any, label: (id: string, x: number, y: number, text: string, anchor?: string) => string }} kit */
export const groundScenes = ({ W, H, C, label }) => {
  const sky = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  const speck = (/** @type {string} */ id, /** @type {string} */ bg, /** @type {string} */ a, /** @type {string} */ b) => `<pattern id="${id}" width="96" height="74" patternUnits="userSpaceOnUse"><rect width="96" height="74" fill="${bg}"/>${Array.from({ length: 26 }, (_, i) => `<path d="M${(i * 37.7) % 96} ${(i * 23.9) % 74}l${3 + i % 5} -${2 + i % 4} ${3 + i % 4} ${3 + i % 3} -${4 + i % 4} ${3 + i % 3}z" fill="${i % 2 ? a : b}"/>`).join("")}</pattern>`;
  const WET = "(?:lake|water|reservoir|pool)";
  /** @type {Record<string, any>} */
  return {
    // A bank of mine waste that became a dam nobody designed: soft sludge below it, no way out for the water, a front that slumps.
    wasteDam: {
      title: "Inside the waste dam", about: /\b(?:dams?|banks?|waste|sludge|tailings|pile|spillway)\b/i, film: /\b(?:sludge|tailings|slurry|(?:coal|mine|mining) waste)\b/i,
      actions: {
        dump: { re: /\b(?:dumped|piled|tipped)\b[^.]{0,50}\b(?:waste|rock|tailings|spoil)\b|\bat first it was only a pile\b/i, say: "Waste is dumped in the valley", focus: [1260, 560, 1.35] },
        settle: { re: /\b(?:sludge|slurry|tailings|fine particles|solids) (?:settled|sank|settle) (?:in|to|at) (?:the |a )?(?:pool|pond|bottom|reservoir)\b/i, say: "Solids settle out", focus: [840, 654, 1.45] },
        pool: { re: /\bwater collected behind\b|\bpond(?:ed)? behind\b/i, say: "Water collects behind it", focus: [900, 520, 1.25] },
        bigger: { re: /\bbuilt a second (?:bank|dam)\b|\bthen a third\b/i, say: "New banks go up the valley", focus: [980, 500, 1.1] },
        sludge: { re: /\b(?:stood|stands|sat|built|rested) on (?:old |soft |wet )?(?:sludge|tailings|slurry|mud)\b|\bdid not stand on rock\b|\bsludge beneath it\b/i, neg: true, say: "It stands on soft sludge", focus: [800, 660, 1.5] },
        noSpill: { re: /\b(?:had|with) no (?:real |proper )?spillway\b/i, neg: true, say: "It has no spillway", focus: [820, 380, 1.5] },
        onePipe: { re: /\bhad one (?:small )?pipe\b|\b(?:one|single|only) pipe\b[^.]{0,40}\b(?:wide|high|drain)\b/i, say: "One pipe, set high", focus: [860, 420, 1.7] },
        rain: { re: /\bthen it rained\b|\brain fell\b|\binches (?:of rain )?fell\b|\bdays of rain\b/i, say: "Rain falls on the valley", focus: [600, 380, 1.15] },
        rise: { re: new RegExp(`\\b${WET}(?: level)? (?:rose|rises|was rising|kept rising|climbed)\\b|\\bwithin one foot of the top\\b`, "i"), say: "The water rises to the top", focus: [620, 400, 1.3] },
        soak: { re: /\bsoak(?:ing|ed|s) into\b[^.]{0,24}\b(?:waste|dam|bank|tailings|embankment)\b|\bwet waste\b/i, say: "Water soaks into the waste", focus: [780, 480, 1.45] },
        weak: { re: /\b(?:became|grew|becomes|gets|got) (?:heavier and weaker|weaker|heavier|soft)\b/i, say: "It gets heavier and weaker", focus: [820, 500, 1.3] },
        seep: { re: /\bwater\b[^.]{0,24}\bmoving (?:through|under)\b|\bthrough the (?:sludge|tailings)\b|\bcarrying material away\b/i, say: "Water moves through the sludge", focus: [860, 660, 1.45] },
        slump: { re: /\b(?:front|face|slope|bank) (?:of the (?:dam|bank) )?(?:began to |started to )?slump(?:s|ed)?\b/i, fail: true, say: "The front slumps", focus: [980, 520, 1.3] },
        sink: { re: /\btop (?:sank|dropped|settled)\b|\bcrest (?:sank|dropped)\b/i, fail: true, say: "The top sinks", focus: [840, 400, 1.45] },
        over: { re: /\bwater found the low (?:place|point|spot)\b|\bwater (?:ran|went|poured|flowed|spilled) over\b|\bovertopped\b/i, fail: true, say: "Water finds the low place", focus: [860, 420, 1.35] },
        breach: { re: /\bdam (?:opened|gave way|broke|burst|failed|collapsed)\b|\bwhole lake (?:left|emptied|went)\b/i, fail: true, say: "The dam opens", focus: [960, 590, 1.2] },
      },
      svg: () => `<defs>${speck("coal", "#3b3a3d", "#67666b", "#232226")}${speck("slu", "#1f1a1c", "#3a3134", "#141012")}</defs>${sky}<path d="M0 380L180 190 380 300 600 150 900 300 1200 200 1600 380V760H0Z" fill="#16384f" opacity=".75"/><path id="lake" fill="url(#water)"/>
<path id="sl3" d="M-20 590H900L960 742H-20Z" fill="url(#slu)"/><path id="sl2" d="M900 640H1180L1230 752H860Z" fill="url(#slu)"/><path d="M-20 720Q700 742 1100 752T1620 792V920H-20Z" fill="url(#strata)"/><path d="M-20 720Q700 742 1100 752T1620 792" stroke="#b0916f" stroke-width="5" fill="none"/><path id="slE" d="M-20 592H640M1000 742H-20" stroke="${C.red}" stroke-width="6" stroke-dasharray="18 12" fill="none"/>
<g id="b1"><path d="M1160 757L1330 560H1420L1590 790Z" fill="url(#coal)" stroke="#a9a7ad" stroke-width="4" stroke-linejoin="round"/></g><g id="b2"><path d="M960 748L1110 540H1180L1330 764Z" fill="url(#coal)" stroke="#a9a7ad" stroke-width="4" stroke-linejoin="round"/></g>
<path id="flood" fill="#5b5049" stroke="#d9cfc4" stroke-width="6"/><path id="crestDepth" fill="url(#coal)" stroke="#a9a7ad" stroke-width="3"/><path id="faceDepth" fill="#24262a" stroke="#65696d" stroke-width="3"/><path id="d3" fill="url(#coal)" stroke="#c6c3c9" stroke-width="5" stroke-linejoin="round"/><clipPath id="dcl"><path id="d3c"/></clipPath><g clip-path="url(#dcl)"><path id="d3w" fill="#2f86ab"/></g><g id="pp"><path d="M640 384H990" stroke="#1d2a33" stroke-width="24"/><path d="M640 384H990" stroke="#a9bac5" stroke-width="15"/></g>
<path id="mass" fill="url(#coal)" stroke="${C.red}" stroke-width="5" stroke-linejoin="round"/><g id="sp" fill="none" stroke="#8fe6ff" stroke-width="7" stroke-linecap="round"><path d="M500 604C640 660 760 628 880 672S1040 700 1120 736"/><path d="M360 604C520 700 700 680 820 706S960 720 1040 745"/></g><path id="sheet" fill="none" stroke="#5cc8e8" stroke-width="18" stroke-linejoin="round" stroke-linecap="round"/><g id="foam" stroke="#e6fbff" stroke-width="6" stroke-linecap="round"/><g id="truck"><path d="M0 0V-46L-28 -74H-112L-98 0Z" fill="#d9a441" stroke="#26343f" stroke-width="4"/><path d="M6 0V-52H40L52 -26V0Z" fill="#e8eeec" stroke="#26343f" stroke-width="4"/><circle cx="-74" r="15" fill="#10202c" stroke="#8fa3b1" stroke-width="5"/><circle cx="30" r="15" fill="#10202c" stroke="#8fa3b1" stroke-width="5"/></g><g id="spill" fill="#67666b"/><g id="rain" stroke="#bfe8f7" stroke-width="4"/><path id="noS" d="M780 262a52 30 0 1 0 104 0a52 30 0 1 0 -104 0M792 282L872 242" fill="none" stroke="${C.red}" stroke-width="9"/>
<g id="sediment" fill="#43372e" stroke="#ac9376" stroke-width="1.5"/>${label("lS", 330, 690, "Soft sludge")}${label("lN", 920, 282, "No spillway")}${label("lP", 1010, 398, "One pipe")}`,
      draw: `
const at=(a)=>cue(a)?cue(a).at:1e9,early=t<Math.min(at('bigger'),at('sludge'),at('rise'),at('soak'),at('breach'))&&(cue('dump')||cue('pool'))&&cue('bigger'),g=cue('bigger')&&(cue('dump')||cue('pool'))?P('bigger',5):1,g2=Math.min(1,g*2),g3=Math.max(0,g*2-1);
const br=G('breach')?0:P('breach',3.6),sk=G('sink')?0:P('sink',2.2),sm=G('slump')?0:P('slump',3),ov=G('over')?0:P('over',1.6),ri=Math.max(P('rise',4),ov),so=Math.max(P('soak',5),sm*.8),po=cue('pool')?P('pool',3):1;
const cy=mix(312+sk*66,600,br),s1=Math.max(sm,br);
const A=440,B=mix(740,700,br),Cx=mix(880,820,br),pts='M'+A+' 594L'+B+' '+cy+'L'+(Cx-60*s1)+' '+(cy+4)+'Q'+mix(Cx+78,Cx-10,s1)+' '+mix(446,mix(500,640,br),s1)+' '+mix(1040,1090,s1)+' '+mix(566,mix(690,716,br),s1)+'L1160 752L900 742L870 594Z';X('d3c',{d:pts});
const dx=62*(1-br),dy=-32*(1-br),lip=Cx-60*s1;
X('crestDepth',{d:'M'+B+' '+cy+'l'+dx+' '+dy+'L'+(lip+dx)+' '+(cy+4+dy)+'L'+lip+' '+(cy+4)+'Z'});
X('faceDepth',{d:'M'+lip+' '+(cy+4)+'l'+dx+' '+dy+'L'+(1160+dx)+' '+(752+dy)+'L1160 752Z'});
O('crestDepth',g3*(1-br));O('faceDepth',g3*(1-br));
X('d3',{d:pts,transform:'translate(0 '+((1-g3)*40)+')'});O('d3',g3);
const lv0=mix(mix(590,452,po),326,ri),lvl=mix(sk>0?Math.max(lv0,mix(lv0,cy+5-14*ov,sk)):lv0,572,br);const edge=(y)=>A+(B-A)*Math.max(0,Math.min(1,(594-y)/(594-cy)));
X('lake',{d:surf(-20,g3>.5?edge(lvl)+14+br*330:mix(1230,1040,g2),g3>.5?lvl:mix(752,mix(640,610,g2),po),g3>.5?600:754,t)});
const fall=P('settle',4);let grains='';
if(fall>0 && g2<1)for(let i=0;i<50;i++){
 const q=Math.min(1,fall*(1.1+(i%7)/9)),x=535+(i*47)%540;
 grains+='<circle cx="'+x+'" cy="'+mix(655+i%30,743-(i%9),q)+'" r="'+(3+i%4)+'"/>';
}
X('sediment',{opacity:Math.min(1,fall*5)*(1-g2)}).innerHTML=grains;
O('sl3',g3);O('sl2',g2);O('slE',P('sludge',1)*(1-br));O('b2',g2);O('b1',1);
X('d3w',{d:'M'+edge(lvl)+' '+lvl+'Q'+mix(560,860,so)+' '+mix(480,430,so)+' '+mix(620,1040,so)+' '+mix(600,690,so)+'L900 742L870 594L440 594Z'});O('d3w',so*.55*(1-br)*g3);
const sl=sm*(1-br);X('mass',{d:'M'+(Cx-60)+' '+(cy+8)+'Q'+(Cx-10)+' 480 1090 690L1150 748L1012 500L'+Cx+' '+(cy+2)+'Z',transform:'translate('+(sm*40)+' '+(sm*58)+') rotate('+(sm*3)+' 1100 700)'});O('mass',Math.min(1,sm*6)*(1-br));
const se=P('seep',2.6);O('sp',se*(1-br));document.querySelectorAll('#sp path').forEach((e)=>{e.style.strokeDasharray='26 20';e.style.strokeDashoffset=String(-t*60);});
const pi=P('onePipe',1.2);O('pp',pi*(1-Math.max(br,sk)));O('lP',pi*(1-Math.max(br,P('rise',1),P('soak',1),P('slump',1))));const ns=P('noSpill',1)*(1-P('onePipe',.8))*(1-P('rain',.5));O('noS',ns);O('lN',ns);
O('sheet',ov*(1-br));X('sheet',{d:'M'+(B-20)+' '+(lvl+4)+'L'+(Cx-60)+' '+(cy-5)+(sm>.1?'L'+(Cx-10)+' '+(cy+80)+'L1060 560':'L1010 492')+'L1190 748L1330 756'});
X('flood',{d:'M470 '+(lvl+3)+'Q860 '+(lvl-6)+' 1050 '+mix(720,610,br)+'T1620 '+mix(790,600,br)+'V800L1160 764L900 668L700 606Z'});O('flood',br);if(br>0){X('b2',{transform:'translate('+(br*br*130)+' '+(br*br*60)+')'});O('b2',1-br*.9);X('b1',{transform:'translate('+(br*br*90)+' '+(br*br*90)+')'});O('b1',1-br*.8);}
const du=P('dump',1)*(1-P('bigger',1))*(1-P('pool',1)*.0);O('truck',du);const tq=(t*.16)%1;X('truck',{transform:'translate('+(1395+8*Math.sin(t*9)*.15)+' 545)'});let s='';if(du>0)for(let i=0;i<26;i++){const q=(t*.6+i*.618)%1;s+='<path d="M'+(1268-q*88+((i*.7549)%1)*18)+' '+(530+q*q*200)+'l9 -8 10 7 -7 10z" opacity="'+(du*(1-q*.5)).toFixed(2)+'"/>';}document.getElementById('spill').innerHTML=s;
const ra=P('rain',1.4)*(1-Math.max(P('soak',2),br));let r='';if(ra>0)for(let i=0;i<60;i++){const q=(t*1.3+i*.618)%1,x=(i*97.3)%1660;r+='<path d="M'+(x-q*60)+' '+(q*640-30)+'l-5 40" opacity="'+(ra*.6).toFixed(2)+'"/>';}document.getElementById('rain').innerHTML=r;
let h='';if(ov>.1||br>.1)for(let i=0;i<30;i++){const q=(t*.6+i*.618)%1,x=mix(860,1580,q),y=br>.1?mix(lvl+10,620,Math.min(1,q*1.5))+((i*.7549)%1)*70:x<1060?mix(cy,604,(x-860)/200):Math.min(752,604+(x-1060)*1.1);h+='<path d="M'+x+' '+(y-8)+'l26 9" opacity="'+(Math.max(br,ov)*.8*Math.sin(q*3.14)).toFixed(2)+'"/>';}document.getElementById('foam').innerHTML=h;
O('lS',P('sludge',1)*(1-Math.max(br,P('noSpill',.6),P('onePipe',.6),P('rain',.6),P('rise',.6),P('soak',.6))));`,
    },
    // A soil dam seen from downstream: pipes, height, spillway and a level top, taken away one at a time, and where the water then goes.
    damCrest: {
      title: "What the dam lost", about: /\b(?:dams?|spillway|lake|crest)\b/i, film: /\b(?:fish screens?|screens (?:and|were|in|stood)|sag in the|sagging middle|earth dam|earth embankment|pipes were never replaced)\b/i,
      actions: {
        spillway: { re: /\bspillway (?:at|on|around) (?:one|the|its) (?:\w+ )?(?:end|side)\b|\bspillway\b[^.]{0,20}\bcarried\b[^.]{0,20}\bwater around\b|\btwo spillways\b/i, say: "A spillway carries floods around", focus: [1290, 400, 1.5] },
        pipes: { re: /\b(?:iron|outlet|discharge) pipes?\b[^.]{0,60}\b(?:lower|drain|empty|let)\b|\blet the operators lower the lake\b/i, say: "Pipes can lower the lake", focus: [800, 640, 1.5] },
        gone: { re: /\b(?:pulled|took|tore|stripped) out (?:the|its) (?:\w+ ){0,3}pipes\b|\bpipes were (?:never replaced|removed|sold|gone)\b|\b(?:had )?removed (?:the )?(?:\w+ ){0,2}pipes\b|\b(?:never|not) replaced? the pipes\b|\bno way to lower the lake\b/i, neg: true, say: "The pipes are gone", focus: [800, 640, 1.5] },
        cutDown: { re: /\b(?:top|crest) (?:of the dam )?was (?:cut down|lowered|shaved)\b|\blower(?:ed|ing) the (?:dam|crest|top of the dam)\b|\bdam was cut down\b/i, say: "The top is cut down", focus: [800, 330, 1.35] },
        screens: { re: /\bscreens? (?:were|was) (?:strung|put|placed|hung|installed)\b|\bscreens\b[^.]{0,30}\b(?:in|across) the spillway\b|\bblock(?:ed|ing) (?:part of )?the spillway\b/i, say: "Screens narrow the spillway", focus: [1290, 400, 1.7] },
        sag: { re: /\bsag in the (?:cent(?:er|re)|middle)\b|\bsagging middle\b|\bmiddle of the dam settled\b|\bdam (?:itself )?(?:began to )?sag(?:ged)?\b/i, say: "The middle sags", focus: [800, 340, 1.6] },
        lowest: { re: /\bover the lowest point\b|\blowest point was the middle\b|\bfinds the lowest point\b/i, say: "Water takes the lowest point", focus: [800, 380, 1.5] },
        rise: { re: new RegExp(`\\b${WET}(?: level)? (?:was |had |kept |is )?(?:still )?(?:rising|risen|rose|climbed|filled faster)\\b|\\balmost at the top of the dam\\b`, "i"), say: "The lake rises", focus: [800, 380, 1.15] },
        ridge: { re: /\bplow along the top\b|\bthrow up a (?:low )?ridge\b|\braise the (?:sagging )?(?:middle|crest)\b/i, say: "Men try to raise the top", focus: [800, 330, 1.5] },
        over: { re: new RegExp(`\\b${WET} (?:was |had been |is )?(?:going|running|flowing|pouring|ran|went|poured) over the (?:top|middle|breast|crest|dam|sagging middle|cent(?:er|re))\\b`, "i"), say: "Water runs over the middle", focus: [800, 420, 1.3] },
        cut: { re: /\bcutting into the (?:cent(?:er|re)|middle|dam|crest)\b|\bstripping away the\b|\beach foot it cut\b/i, say: "It cuts a notch", focus: [800, 440, 1.4] },
        breach: { re: /\b(?:cent(?:er|re)|middle) of the (?:\w+ ){0,3}dam gave way\b|\bfail from the middle\b|\bthe dam (?:gave way|broke|failed)\b/i, fail: true, say: "The middle gives way", focus: [800, 480, 1.0] },
      },
      svg: () => `<defs>${speck("earthF", "#7f6a4c", "#a18a66", "#5f4d35")}</defs>${sky}<path d="M0 300L220 150 430 240 640 130 900 230 1150 120 1390 220 1600 130V620H0Z" fill="#173a50" opacity=".8"/><path id="lake" fill="url(#water)"/>
<path id="face" fill="url(#earthF)" stroke="#e7d3ae" stroke-width="5" stroke-linejoin="round"/><g stroke="#4c3d2a" stroke-width="4" opacity=".45" fill="none">${[440, 530, 620].map((y) => `<path d="M${330 + (y - 340) * .55} ${y}H${1270 - (y - 340) * .55}"/>`).join("")}</g>
<path id="nt" fill="#16384f" stroke="#4c3321" stroke-width="7"/><path d="M0 250L240 262 330 330 560 730V900H0Z" fill="url(#strata)"/><path d="M1600 300L1400 300 1400 442 1216 442 1040 730V900H1600Z" fill="url(#strata)"/><path id="lowR" d="M1270 330L1216 442" stroke="#b0916f" stroke-width="5"/>
<path id="spW" fill="#4cc3e6"/><path id="spF" d="M1310 440Q1330 560 1230 650T1060 745" fill="none" stroke="#5cc8e8" stroke-width="20" stroke-linecap="round"/><path d="M1216 330H1270V442H1216Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/><g id="scr"><path d="M1268 322H1404V342H1268Z" fill="#8a5a33" stroke="#21150c" stroke-width="3"/>${Array.from({ length: 12 }, (_, i) => `<path d="M${1276 + i * 11} 342V440" stroke="#dfe8ee" stroke-width="4"/>`).join("")}<path d="M1270 374H1402M1270 408H1402" stroke="#dfe8ee" stroke-width="4"/></g><g id="lvF" fill="#6f8f4a">${Array.from({ length: 12 }, (_, i) => `<path d="M${1274 + (i * 47) % 116} ${356 + (i * 31) % 76}l14 -9 11 10 -13 9z"/>`).join("")}</g>
<path d="M520 730H1080L1200 900H400Z" fill="#54483c"/><path id="river" d="M640 730H960L1060 900H540Z" fill="url(#water)"/><g id="pp">${[710, 755, 800, 845, 890].map((x) => `<circle cx="${x}" cy="680" r="17" fill="#10202c" stroke="#b9c7d0" stroke-width="7"/><path class="jet" d="M${x} 690Q${x + 3} 730 ${x + (x - 800) * .5} 790" stroke="#8fe6ff" stroke-width="13" fill="none" stroke-linecap="round"/>`).join("")}</g><g id="ppX" stroke="${C.red}" stroke-width="7" fill="none">${[710, 755, 800, 845, 890].map((x) => `<path d="M${x - 14} 666l28 28M${x + 14} 666l-28 28"/>`).join("")}</g>
<path id="old" d="M318 290H1270" stroke="${C.amber}" stroke-width="6" stroke-dasharray="18 12"/><path id="lvl" stroke="#8fe6ff" stroke-width="5" stroke-dasharray="10 9"/><path id="ar" d="M800 232V300" stroke="${C.amber}" stroke-width="16" marker-end="url(#tipA)"/><path id="rdg" fill="#b08b5a" stroke="#e7d3ae" stroke-width="3"/>
<path id="jet" fill="url(#water)"/><g id="foam" stroke="#e6fbff" stroke-width="7" stroke-linecap="round" fill="none"/>
${label("lS", 1420, 268, "Spillway", "middle")}${label("lP", 940, 695, "Pipes")}${label("lO", 360, 268, "Old height")}${label("lL", 800, 212, "Lowest point", "middle")}${label("lK", 470, 360, "Lake level", "middle")}`,
      draw: `
const cd=P('cutDown',2.4),br=P('breach',3.4),ct=Math.max(P('cut',5),br),sg=Math.max(P('sag',2.6),P('lowest',.6),P('ridge',.1),P('over',.3),ct>0?1:0),ov=P('over',2),ri=Math.max(P('rise',4),P('lowest',3)*.8,ov),top0=cue('cutDown')?mix(290,322,cd):(sg>0||P('gone',1)>0?322:mix(290,322,0)),dip=34*sg;
let f='M330 '+top0;const c=(x)=>top0+dip*Math.exp(-Math.pow((x-800)/170,2));for(let x=330;x<=1270;x+=20)f+='L'+x+' '+c(x).toFixed(1);X('face',{d:f+'L1216 442L1040 745H560L330 330Z'});
const lvl=mix(top0+58,c(800)-5,ri)+br*170;X('lake',{d:surf(0,1600,lvl,620,t)});O('lake',1);
O('lvl',Math.max(P('rise',1),P('lowest',1))*(1-Math.max(ov,br)));X('lvl',{d:'M330 '+lvl+'H1268'});O('lK',Math.max(P('rise',1),P('lowest',1))*(1-Math.max(ov,br,P('ridge',1))));X('lK',{y:lvl+46});
O('old',Math.max(cd,0)*(1-Math.max(ov,br)));O('lO',cd*(1-Math.max(ov,br,ri)));
const sc=P('screens',1.4),sp=P('spillway',1.4);O('scr',sc);O('lvF',sc*P('screens',4));const wl=mix(408,368,Math.max(ri,sp*.6))+br*60;X('spW',{d:'M1270 '+wl+'H1400V442H1270Z'});O('spF',Math.max(sp,ri,.35)*(1-.5*sc)*(1-br));X('spF',{'stroke-width':Math.max(4,(22+4*Math.sin(t*5))*(1-.5*sc))});O('lS',Math.max(sp,sc)*(1-br));
const pi=P('pipes',1.2),go=P('gone',1.2);O('pp',Math.max(pi,go>0?1:0)*(1-br));document.querySelectorAll('.jet').forEach((e)=>{e.style.opacity=String(pi*(1-go));});O('ppX',go*(1-br));O('lP',Math.max(pi,go)*(1-Math.max(br,ct,cd,sc,sg,ri)));
O('ar',Math.max(P('lowest',1),P('sag',1)*(1-P('lowest',1)))*(1-Math.max(ov,ct)));X('ar',{transform:'translate(0 '+(c(800)-318+7*Math.sin(t*3.4))+')'});O('lL',P('lowest',1)*(1-Math.max(ov,ct)));
const rg=P('ridge',4);let r='M600 '+c(600);for(let x=600;x<=600+400*rg;x+=20)r+='L'+x+' '+(c(x)-20-4*Math.sin(x)).toFixed(1);for(let x=600+Math.floor(20*rg)*20;x>=600;x-=20)r+='L'+x+' '+c(x).toFixed(1);X('rdg',{d:r+'Z'});O('rdg',rg>0?1-Math.max(ov,ct):0);
const nw=mix(mix(70,105,ct),330,br),nd=mix(mix(0,190,P('cut',5)),400,br),ny=c(800);X('nt',{d:'M'+(800-nw)+' '+(ny-6)+'L'+(800-nw*.42)+' '+(ny+nd)+'H'+(800+nw*.42)+'L'+(800+nw)+' '+(ny-6)+'Z'});O('nt',ct>0?1:0);
const jt=br>0?Math.max(ny+2,lvl):ny+2,w=Math.max(ov,ct),tw=mix(mix(60,120,ov),nw*.9,ct),bw=mix(150,290,Math.max(ct*.5,br));X('jet',{d:'M'+(800-tw)+' '+jt+'Q'+(800-tw*.7)+' '+mix(560,620,ct)+' '+(800-bw)+' 760L'+(800-bw-60*br)+' 900H'+(800+bw+60*br)+'L'+(800+bw)+' 760Q'+(800+tw*.7)+' '+mix(560,620,ct)+' '+(800+tw)+' '+jt+'Z'});O('jet',w*.92);
let h='';if(w>.05)for(let i=0;i<40;i++){const q=(t*.6+i*.618)%1,u=((i*.7549)%1)*2-1,x=800+u*mix(tw,bw,q)*.9,y=mix(jt,880,q);h+='<path d="M'+x+' '+y+'q'+(u*7)+' 18 '+(u*11)+' 40" opacity="'+(w*.8*Math.sin(q*3.14)).toFixed(2)+'"/>';}document.getElementById('foam').innerHTML=h;O('river',Math.max(.5,w));`,
    },
    // Cracked rock under a soil dam: the grout that should seal it, the narrow trench of fine soil, the water that gets to it.
    crackedRock: {
      title: "The ground under the dam", about: /\b(?:dam|rock|trench(?:es)?|grout|curtain|core|soil)\b/i, film: /\b(?:grout(?:ed|ing)?|key trench(?:es)?|cut-?off trench)\b/i,
      actions: {
        cracks: { re: /\bfull of cracks\b|\bcracks and joints\b|\bmaze of cracks\b|\brock there was so cracked\b|\bopen joints in the rock\b/i, say: "The rock is full of cracks", focus: [460, 510, 1.3] },
        drill: { re: /\bdrill(?:ed|ing|s)? (?:deep )?holes\b|\brows of holes\b/i, say: "Deep holes are drilled", focus: [800, 600, 1.35] },
        grout: { re: /\bpump(?:ed|ing|s)? (?:in )?(?:grout|cement)\b|\bfill the cracks\b|\bgrout\b[^.]{0,20}\b(?:fills|filled|sealed)\b/i, say: "Cement is pumped in", focus: [800, 600, 1.45] },
        curtain: { re: /\bcalled a grout curtain\b|\bunderground wall\b/i, say: "It should form a wall", focus: [800, 560, 1.25] },
        trench: { re: /\bdug (?:deep )?(?:slots|trenches)\b|\bcalled key trenches\b|\bdug a (?:deep )?(?:key |cut-?off )?trench\b/i, say: "A trench is cut in the rock", focus: [800, 480, 1.4] },
        fill: { re: /\bfilled (?:them|it) with (?:the )?(?:same )?(?:fine |packed )?(?:soil|clay|silt)\b|\bsoil (?:for|in) the\b[^.]{0,20}\btrench(?:es)?\b/i, say: "It is filled with fine soil", focus: [800, 480, 1.45] },
        narrow: { re: /\bnarrow trench(?:es)?\b|\bsteep (?:sides|walls)\b/i, say: "Narrow, with steep walls", focus: [800, 490, 1.5] },
        caves: { re: /\bcaves?\b(?! of)[^.]{0,40}\b(?:rock|grout(?:ed)?|in it|feet|cracks?)\b|\bcracked rock with caves\b/i, neg: true, say: "There are caves in the rock", focus: [440, 540, 1.45] },
        windows: { re: /\bcurtain had (?:windows|holes|gaps)\b|\bhad not been (?:properly )?sealed\b|\bnever grouted\b/i, neg: true, say: "The wall has gaps", focus: [800, 620, 1.45] },
        arching: { re: /\brock holds up part of the weight\b|\bsqueezed less tightly\b|\bleaning on the sides\b|\bsoil arch(?:es|ing)\b/i, say: "The walls carry the soil", focus: [800, 470, 1.5] },
        joints: { re: /\bthrough (?:the )?open joints\b|\bwater\b[^.]{0,30}\bthrough the (?:cracked )?rock\b|\bforce open a crack\b/i, say: "Water finds the joints", focus: [620, 540, 1.3] },
        carry: { re: /\bcarry it away grain by grain\b|\bstart to flow through it\b|\bgrains? (?:of soil )?(?:are|is|were) carried\b/i, say: "It takes the soil, grain by grain", focus: [860, 570, 1.5] },
        tunnel: { re: /\bcarved (?:it )?into a tunnel\b|\bcarved a tunnel\b|\bpath through the soil\b/i, say: "It carves a tunnel", focus: [860, 550, 1.3] },
        filters: { re: /\blayers? of sand and gravel\b|\bcalled filters\b/i, say: "A filter of sand and gravel", focus: [960, 460, 1.3] },
        caught: { re: /\bfilters? (?:catch(?:es)?|stops?|traps?|holds?)\b/i, say: "It stops the soil from leaving", focus: [940, 540, 1.45] },
      },
      svg: () => {
        const J = ["M-20 470L120 500 250 470 400 520 560 500 690 540", "M-20 590L140 560 300 620 470 590 600 650 735 640", "M-20 700L180 720 340 690 520 745 700 720 800 745 930 712", "M180 420L210 560 170 700 220 910", "M420 420L380 560 440 700 400 910", "M600 420L640 560 600 720 650 910", "M910 540L1040 500 1200 540 1380 500 1620 540", "M865 640L1010 620 1160 670 1350 630 1620 680", "M930 712L1100 760 1300 730 1620 790", "M1050 420L1010 560 1070 720 1030 910", "M1290 420L1330 580 1280 740 1330 910", "M1490 420L1450 600 1500 760 1470 910"];
        return `<defs>${speck("loess", "#b08b5a", "#cfae7d", "#8f6e43")}${speck("sand", "#d8c48f", "#f0e2b8", "#a8925c")}</defs>${sky}<g transform="translate(0 -80)"><path id="lake" fill="url(#water)"/><path d="M330 420L600 120H1010L1560 420Z" fill="#8a6a46" stroke="#e7d3ae" stroke-width="5"/><path d="M640 120H960L1000 420H600Z" fill="url(#loess)"/>
<path d="M-20 420H1620V1000H-20Z" fill="#5c5148"/><path d="M-20 420H1620V1000H-20Z" fill="url(#aggr)" opacity=".5"/><path d="M-20 420H1620" stroke="#c3a27f" stroke-width="5"/><g id="jt" fill="none" stroke="#1d1612" stroke-width="9" stroke-linejoin="round">${J.map((d) => `<path d="${d}"/>`).join("")}</g><g id="jw" fill="none" stroke="#4cc3e6" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">${[0, 1, 2, 3, 4, 5].map((i) => `<path d="${J[i]}"/>`).join("")}</g>
<g id="cav" fill="#15100d" stroke="#1d1612" stroke-width="5"><path d="M250 640q40 -52 110 -36t96 52q-8 52 -90 54t-116 -70z"/><path d="M1230 690q50 -44 104 -22t54 56q-40 40 -98 26t-60 -60z"/></g>
<g id="cur">${[735, 768, 801, 834, 867].map((x) => `<path class="dh" data-x="${x}"/>`).join("")}<path id="cw" d="M716 690H884V990H716Z" fill="#cfd6d6" opacity=".8"/></g><g id="win" fill="#15100d" stroke="${C.red}" stroke-width="6"><path d="M716 716h168v34h-168z"/><path d="M752 812h60v40h-60z"/></g>
<path id="trO" d="M640 418L735 690H865L960 418Z" fill="#15202a" stroke="#e7d3ae" stroke-width="5"/><path id="trF" fill="url(#loess)" stroke="#e7d3ae" stroke-width="5"/><g id="lam" fill="none" stroke="#fff1cf" stroke-width="7">${[500, 560, 620].map((y, i) => `<path d="M${690 + i * 20} ${y + 24}Q800 ${y - 44} ${910 - i * 20} ${y + 24}"/>`).join("")}</g><g id="ws" stroke="${C.amber}" stroke-width="15"><path d="M744 500L664 530" marker-end="url(#tipA)"/><path d="M856 500L936 530" marker-end="url(#tipA)"/></g>
<path id="fil" d="M960 418L865 690H912L1010 418V120H962Z" fill="url(#sand)" stroke="#fff6da" stroke-width="5"/>
<path id="tunE" d="M600 650L735 640C780 650 800 668 865 640L1010 620" fill="none" stroke="#2c1c10" stroke-linecap="round"/><path id="tunW" pathLength="1" d="M600 650L735 640C780 650 800 668 865 640L1010 620 1160 670 1350 630 1620 680" fill="none" stroke="#4cc3e6" stroke-linecap="round" stroke-linejoin="round"/><g id="gr" fill="#f0d6a4" stroke="#5a3a17" stroke-width="2"/>
<g id="nr" stroke="${C.amber}" stroke-width="9"><path d="M745 668H855" marker-start="url(#tipA)" marker-end="url(#tipA)"/></g>
${label("lR", 250, 480, "Cracked rock")}${label("lT", 800, 480, "Fine soil", "middle")}${label("lG", 915, 800, "Grout curtain")}${label("lF", 1030, 300, "Filter")}</g>`; },
      draw: `
const dr=P('drill',3),gr=Math.max(P('grout',3),0),cu=P('curtain',1.8),tr=P('trench',2.6),fi=P('fill',3),tu=P('tunnel',3.4),ca=Math.max(P('carry',3),tu),jo=Math.max(P('joints',3.4),ca),wi=P('windows',1.2),ftr=P('filters',1.8),ct=P('caught',1.2);
X('lake',{d:surf(-20,520,250,422,t)});
const build=Boolean(cue('trench')&&(cue('trench').at>0));const open=build?tr:1,full=build?(cue('fill')?fi:tr>.95?Math.min(1,P('trench',6)):0):1;O('trO',open>0?1:0);X('trO',{d:'M'+mix(800,640,open)+' 418L'+mix(800,735,open)+' '+mix(430,690,open)+'H'+mix(800,865,open)+'L'+mix(800,960,open)+' 418Z'});
const fy=mix(690,418,full),e=(690-fy)/272*95;X('trF',{d:'M735 690H865L'+(865+e)+' '+fy+'H'+(735-e)+'Z'});O('trF',full>0?1:0);
O('cav',P('caves',1.4));O('jt',.55+.45*P('cracks',1));
const js=Math.max(P('cracks',2)*.0,jo);document.querySelectorAll('#jw path').forEach((p)=>{p.style.strokeDasharray='40 16';p.style.strokeDashoffset=String(-t*46);});O('jw',js*(.85));
const isG=dr>0||gr>0||cu>0||wi>0||Boolean(build&&!cue('grout'));document.querySelectorAll('.dh').forEach((p,i)=>{const q=cue('drill')?Math.max(0,Math.min(1,dr*1.6-i*.15)):isG?1:0;p.setAttribute('d','M'+p.dataset.x+' 690V'+(690+296*q));p.setAttribute('stroke',gr>.1||cu>0||!cue('drill')?'#dfe6e6':'#15100d');p.setAttribute('stroke-width','13');p.style.opacity=String(q>0?1:0);});
const cwv=Math.max(gr*.55,cu*.85,cue('grout')||cue('curtain')||cue('drill')?0:.6);O('cw',cwv);O('win',wi);O('lG',Math.max(Math.max(cu,gr)*(1-Math.max(P('trench',.6),P('fill',.6),P('narrow',.6),P('caves',.6),P('arching',.6))),wi*(1-P('arching',.6)))*(1-Math.max(ca,ftr)));
O('lam',P('arching',1.6));O('ws',P('arching',1.2)*(1-ca));O('nr',P('narrow',1)*(1-ca));O('lT',Math.max(P('fill',1),P('narrow',1))*(1-Math.max(P('arching',1),ca,ftr,wi)));O('lR',P('cracks',1)*(1-Math.max(ca,P('caves',.6),dr,gr,cu,P('trench',.6),P('fill',.6),P('narrow',.6),jo)));
const w=ca*16+tu*44;X('tunE',{'stroke-width':w+12});O('tunE',ca>0?1:0);X('tunW',{'stroke-width':Math.max(1,w),'stroke-dasharray':ca+' 2'});O('tunW',ca>0?1:0);
O('fil',ftr);O('lF',Math.max(ftr,ct));
let h='';const src=Math.max(ca,ct);if(src>0)for(let i=0;i<40;i++){const q=(t*.26+i*.618)%1,lim=ct>0?.235:1,u=Math.min(q,lim),x=740+u*680,y=(x<865?655:x<1010?mix(640,620,(x-865)/145):x<1160?mix(620,670,(x-1010)/150):mix(670,635,Math.min(1,(x-1160)/190)))+(((i*.7549)%1)-.5)*(10+w*.7);h+='<circle cx="'+x.toFixed(1)+'" cy="'+(y+(q>lim?(i%7-3)*7:0)).toFixed(1)+'" r="'+(4+i%4*1.6)+'" opacity="'+(src*(q>lim?.95:Math.min(1,(1-q)*3))).toFixed(2)+'"/>';}document.getElementById('gr').innerHTML=h;`,
    },
    // A river on a map: the long old road to the sea, the short steep one, and the gates that share the water between them.
    riverRoads: {
      title: "Why the river moves", about: /\b(?:river|channel|slope|banks?|mississippi|water)\b/i, film: /\b(?:shorter|steeper)\b[^.]{0,24}\b(?:way|road|path|route|slope|one)\b|\bslope more than twice as steep\b/i,
      actions: {
        carries: { re: /\b(?:picks up|carries|carrying) (?:the )?(?:soil|mud|sand|silt)\b|\briver that carries mud\b/i, say: "The river carries mud", focus: [760, 320, 1.35] },
        drops: { re: /\b(?:soil|mud|sand|silt) (?:drops|settles|sinks|falls)\b/i, say: "Slow water drops it", focus: [1140, 560, 1.4] },
        banks: { re: /\bbanks (?:rise|rose|build up)\b|\bbed of the river\b[^.]{0,30}\b(?:rising|rises)\b/i, say: "The bed and banks rise", focus: [980, 470, 1.35] },
        longer: { re: /\btravel farther\b|\bnew land pushes out\b|\briver gets longer\b/i, say: "Its road to the sea gets longer", focus: [1260, 620, 1.3] },
        flat: { re: /\bslope (?:gets|got|becomes|became) (?:flatter|less steep)\b|\bwater gets slower\b/i, say: "The slope gets flatter", focus: [1180, 360, 1.15] },
        breaks: { re: /\bbr(?:eaks|oke) through its own bank\b|\bleft its old (?:channel|bed)\b|\brivers? (?:jumps?|jumped)\b/i, say: "One flood breaks the bank", focus: [620, 360, 1.5] },
        shorter: { re: /\b(?:steeper|shorter)\b[^.]{0,20}\b(?:road|way|path|route) to the (?:ocean|sea|gulf)\b|\bslope more than twice as steep\b/i, say: "A shorter, steeper road", focus: [800, 450, 1.0] },
        old: { re: /\bold channel (?:goes|went|would|fills|filled)\b|\bleft behind by a river\b|\bsea comes (?:in behind|up)\b/i, say: "The old road goes slack", focus: [900, 480, 1.05] },
        closed: { re: /\b(?:would be |was )closed with a great bank\b|\bclosed with (?:a )?(?:great )?bank of earth\b/i, say: "The opening is closed with earth", focus: [600, 330, 1.7] },
        newCut: { re: /\bcut a new channel\b|\bdug a new channel\b/i, say: "A new channel is cut", focus: [600, 330, 1.7] },
        gates: { re: /\bput the gates\b|\bwall of concrete and steel\b[^.]{0,40}\bgates\b|\bacross the door\b/i, say: "Gates stand across it", focus: [600, 340, 1.9] },
        share: { re: /\bpercent of the water (?:would go )?down the\b|\bother (?:\w+ )?percent\b|\btake \w+ percent of the water\b/i, say: "The gates share the water", focus: [760, 460, 1.05] },
      },
      svg: () => `<rect width="${W}" height="${H}" fill="#3f5a3a"/><g opacity=".5">${Array.from({ length: 46 }, (_, i) => `<path d="M${(i * 211.3) % 1600} ${(i * 127.7) % 760}q34 -22 74 -4t70 20q-36 26 -80 14t-64 -30z" fill="${i % 2 ? "#4c6b45" : "#345031"}"/>`).join("")}</g>
<path id="sea" d="M-20 770Q180 730 330 756T620 772 900 752 1180 768 1420 742 1620 760V920H-20Z" fill="#1d6b8f"/><path d="M-20 770Q180 730 330 756T620 772 900 752 1180 768 1420 742 1620 760" fill="none" stroke="#d8c48f" stroke-width="9"/><g id="wv" stroke="#8fd6ec" stroke-width="5" stroke-linecap="round" opacity=".5"/>
<path id="delta" fill="#6b7a45" stroke="#d8c48f" stroke-width="6"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path id="bank" d="M600 -40C620 90 540 160 600 262S800 290 860 380 760 520 900 560 1080 430 1180 520 1120 690 1250 700 1330 690 1370 750" stroke="#b39a63"/><path id="sB" pathLength="1" d="M590 255C520 330 500 420 470 520S440 680 420 775" stroke="#b39a63"/><path id="sR" pathLength="1" d="M590 255C520 330 500 420 470 520S440 680 420 775" stroke="#3fb6dc"/><path id="main" d="M600 -40C620 90 540 160 600 262" stroke="#3fb6dc" stroke-width="74"/><path id="main2" d="M600 262C660 300 800 290 860 380S760 520 900 560 1080 430 1180 520 1120 690 1250 700 1330 690 1370 750" stroke="#3fb6dc"/><path id="ext" pathLength="1" d="M1370 750Q1400 800 1470 830" stroke="#3fb6dc" stroke-width="46"/>
<path id="fl1" d="M600 -40C620 90 540 160 600 262" stroke="#dff8ff" stroke-width="5" stroke-dasharray="34 60"/><path id="fl2" d="M600 262C660 300 800 290 860 380S760 520 900 560 1080 430 1180 520 1120 690 1250 700 1330 690 1370 750" stroke="#dff8ff" stroke-width="5" stroke-dasharray="34 60"/><path id="fl3" d="M590 255C520 330 500 420 470 520S440 680 420 775" stroke="#dff8ff" stroke-width="5" stroke-dasharray="34 60"/></g><g id="mud" fill="#c99a5a" stroke="#4d3115" stroke-width="2"/>
<path id="dike" d="M520 268Q560 306 604 322" stroke="#b08b5a" stroke-width="44" stroke-linecap="round" fill="none"/><path id="cutN" pathLength="1" d="M556 176C490 220 470 300 486 420" fill="none" stroke="#3fb6dc" stroke-width="34" stroke-linecap="round"/><g id="gt"><path d="M468 224L560 268" stroke="#26343f" stroke-width="40"/><path d="M468 224L560 268" stroke="#dfe6e6" stroke-width="30"/><path d="M468 224L560 268" stroke="#26343f" stroke-width="30" stroke-dasharray="5 15"/></g><g id="bst" fill="none" stroke="${C.red}" stroke-width="10"><circle cx="576" cy="268" r="52"/></g>
<g id="ins"><path d="M1010 110H1560V400H1010Z" fill="#0b2233" stroke="#e8eeec" stroke-width="4" opacity=".94"/><path id="pL" d="M1040 190L1530 340" stroke="#8fe6ff" stroke-width="10"/><path id="pS" d="M1040 190L1235 340" stroke="${C.amber}" stroke-width="10"/><path d="M1030 352H1540" stroke="#3fb6dc" stroke-width="8"/></g>
${label("lS", 1040, 838, "Sea")}${label("lO", 1060, 410, "Old road", "middle")}${label("lN", 390, 560, "New road", "end")}${label("lF", 1355, 250, "Long, flat", "start")}${label("lT", 1030, 320, "Steep", "start")}${label("lG", 440, 210, "Gates", "end")}`,
      draw: `
const lo=P('longer',4),fl=P('flat',2),bk=P('breaks',1.6),sh=P('shorter',4),cl=P('closed',2.4),nc=P('newCut',3),gt=P('gates',1.6),sr=P('share',3),ba=P('banks',2.4),ctl=Math.max(cl,nc,gt,sr),old=P('old',4)*(1-ctl);
const sw=mix(mix(mix(0,18,bk),44,sh),70,old)*(ctl>0?0:1)+(ctl>0?mix(30,34,sr):0),mw=mix(mix(64,40,sh),16,old);
X('bank',{'stroke-width':mix(86,112,ba)});X('main2',{'stroke-width':mw,stroke:old>.5?'#5b8f92':'#3fb6dc'});O('sB',sh>0||old>0||ctl>0||bk>0?1:0);X('sB',{'stroke-width':sw+20,'stroke-dasharray':Math.max(bk*.16,sh,old,ctl>0?1:0)+' 2'});X('sR',{'stroke-width':Math.max(1,sw),'stroke-dasharray':Math.max(bk*.16,sh,old,ctl>0?1:0)+' 2'});O('sR',sw>0?1:0);
X('fl1',{'stroke-dashoffset':-t*120});X('fl2',{'stroke-dashoffset':-t*mix(mix(100,46,fl),16,old)});O('fl2',1-.6*old);X('fl3',{'stroke-dashoffset':-t*170});O('fl3',Math.max(sh,old,ctl>0?.8:0));
X('delta',{d:'M1290 752Q'+mix(1330,1310,lo)+' '+mix(786,838,lo)+' '+mix(1380,1440,lo)+' '+mix(792,874,lo)+'T'+mix(1440,1560,lo)+' 752Z'});X('ext',{'stroke-dasharray':lo+' 2'});O('ext',lo>0?1:0);
let w='';for(let i=0;i<18;i++)w+='<path d="M'+(((i*173+t*14)%1680)-40)+' '+(800+(i*37)%86)+'q14 -9 28 0t28 0"/>';document.getElementById('wv').innerHTML=w;
const ca=Math.max(P('carries',1.4),P('drops',.6)),dp=P('drops',5);let m='';if(ca>0){const L=$('#main2'),n=L.getTotalLength(),L1=$('#main'),n1=L1.getTotalLength();for(let i=0;i<46;i++){const q=(t*.05+i*.618)%1,set=i%2&&dp>0,f=q*(n+n1),u=set?n1+n*(.5+.5*((i*.7549)%1)):f,pt=u<n1?L1.getPointAtLength(u):L.getPointAtLength(u-n1),o=(((i*.3819)%1)-.5)*(set?78:48);m+='<circle cx="'+(pt.x+o*.6).toFixed(1)+'" cy="'+(pt.y+o*.8).toFixed(1)+'" r="'+(5+i%4*2)+'" opacity="'+(set?dp:ca*.9).toFixed(2)+'"/>';}}document.getElementById('mud').innerHTML=m;
O('bst',bk*(1-Math.max(sh,old,ctl))*(.6+.4*Math.sin(t*5)));O('dike',Math.max(cl,nc>0||gt>0||sr>0?1:0));X('cutN',{'stroke-dasharray':Math.max(nc,gt>0||sr>0?1:0)+' 2'});O('cutN',Math.max(nc,gt,sr)>0?1:0);O('gt',Math.max(gt,sr>0?1:0));O('lG',Math.max(gt,sr));
const ins=Math.max(fl*(1-P('breaks',.5)),sh)*(1-ctl);O('ins',ins);X('pL',{d:'M1040 190L'+mix(1410,1530,Math.max(lo,fl,sh))+' 340'});O('pS',sh);O('lF',ins*1);O('lT',sh*(1-ctl));O('lS',1);O('lO',Math.max(sh,old)*(1-ctl)*(ins>.5?0:1));O('lN',Math.max(sh,old)*(1-ctl));`,
    },
    // The mouth of a river gate from above: two guide walls, a whirl behind one of them, the sand gone from under it, the wall that goes.
    guideWall: {
      title: "The wall at the entrance", about: /\b(?:walls?|dam|river|gates?|water)\b/i, film: /\b(?:wing|guide|training) walls?\b/i,
      actions: {
        arms: { re: /\b(?:concrete )?walls that reached out\b|\bcalled (?:wing|guide) walls\b/i, say: "Two walls reach into the river", focus: [800, 450, 1.0] },
        guide: { re: /\bguide the (?:water|river|flow) in\b/i, say: "They guide the water in", focus: [780, 450, 1.05] },
        turn: { re: /\bwater began to (?:turn|spin|swirl|circle)\b/i, say: "Behind one, the water spins", focus: [900, 510, 1.35] },
        under: { re: /\b(?:lifting|taking|washing|pulling) the (?:sand|soil|ground) (?:out |away )?from under\b/i, say: "Sand goes from under the wall", focus: [840, 530, 1.4] },
        goes: { re: /\bthe wall (?:went|fell|was gone|had fallen|collapsed|gave way|tipped)\b|\bbroken away and gone\b/i, fail: true, say: "The wall goes", focus: [820, 510, 1.3] },
        gap: { re: /\bin through the gap\b|\bstraight at the (?:corner|dam|gates)\b/i, fail: true, say: "The river hits the dam's corner", focus: [760, 480, 1.15] },
        shakes: { re: /\bdam was shaking\b|\bdam (?:shook|trembled|vibrated)\b/i, fail: true, say: "The dam shakes", focus: [600, 450, 1.25] },
      },
      svg: () => `<rect width="${W}" height="${H}" fill="#3f5a3a"/><g opacity=".5">${Array.from({ length: 34 }, (_, i) => `<path d="M${(i * 211.3) % 1000} ${i % 2 ? (i * 37) % 150 : 740 + (i * 37) % 150}q34 -22 74 -4t70 20q-36 26 -80 14t-64 -30z" fill="#4c6b45"/>`).join("")}</g><g transform="translate(0 -60)">
<path d="M1030 -20H1620V990H1030L1010 760 540 660 480 660 0 690V210L480 240 540 240 1010 130Z" fill="#2d94bd" stroke="#b39a63" stroke-width="22" stroke-linejoin="round"/><g id="fl" stroke="#d6f6ff" stroke-width="6" stroke-linecap="round" fill="none"/>
<path id="hole" d="M640 640Q760 560 930 620T990 730Q820 740 640 690Z" fill="#0c3a55"/><path id="whl" fill="none" stroke="#e6fbff" stroke-width="8" stroke-linecap="round"/><g id="sand" fill="#d9b878" stroke="#4d3115" stroke-width="2"/>
<path d="M540 240L1000 128" stroke="#26343f" stroke-width="40" stroke-linecap="round"/><path d="M540 240L1000 128" stroke="#dfe6e6" stroke-width="28" stroke-linecap="round"/><g id="wall"><path d="M540 660L1000 768" stroke="#26343f" stroke-width="40" stroke-linecap="round"/><path d="M540 660L1000 768" stroke="#dfe6e6" stroke-width="28" stroke-linecap="round"/></g><path id="was" d="M540 660L1000 768" stroke="${C.red}" stroke-width="7" stroke-dasharray="18 14"/>
<g id="dam"><path d="M455 205H545V695H455Z" fill="url(#conc)" stroke="#26343f" stroke-width="6"/>${[250, 320, 390, 460, 530, 600].map((y) => `<path d="M448 ${y}H552V${y + 40}H448Z" fill="#26343f"/><path d="M490 ${y}H510V${y + 40}H490Z" fill="#9fb1bd"/>`).join("")}</g><g id="ar" stroke="#8fe6ff" stroke-width="18" fill="none"><path d="M1180 330L640 370" marker-end="url(#tipW)"/><path d="M1180 560L640 500" marker-end="url(#tipW)"/></g><path id="blow" d="M1160 830L640 668" stroke="${C.red}" stroke-width="22" marker-end="url(#tipR)"/>
${label("lR", 1260, 260, "River")}${label("lW", 820, 262, "Guide wall")}</g>`,
      draw: `
const go=P('goes',3),gp=P('gap',2.4),g=Math.max(go,gp>0?1:0),tu=P('turn',2),un=Math.max(P('under',4),g),sh=P('shakes',1);
let h='';for(let i=0;i<44;i++){const river=i%3===0,q=(t*.11+i*.618)%1,u=(i*.7549)%1;if(river){h+='<path d="M'+(1080+u*480)+' '+(q*980-40)+'v44"/>';}else{const x=1320-q*1330,s=x>1000?1:x>540?mix(.66,1,(x-540)/460):.64,y=445+(u-.5)*560*s;h+='<path d="M'+x+' '+y.toFixed(1)+'h-46" opacity="'+(.85*Math.sin(q*3.14)).toFixed(2)+'"/>';}}document.getElementById('fl').innerHTML=h;
O('hole',un);O('whl',tu*(1-.5*g));let w='';for(let k=0;k<4;k++){const r=24+k*26,a=t*2.4+k*.7;w+='M'+(900+Math.cos(a)*r)+' '+(630+Math.sin(a)*r*.72)+'A'+r+' '+(r*.72)+' 0 1 1 '+(900+Math.cos(a-1.3)*r)+' '+(630+Math.sin(a-1.3)*r*.72);}X('whl',{d:w});
let s='';if(un>0)for(let i=0;i<34;i++){const q=(t*.3+i*.618)%1,a=q*7+i,r=20+q*170;s+='<circle cx="'+(830+(i*61)%130-60+Math.cos(a)*r*.6)+'" cy="'+(680-q*90+Math.sin(a)*r*.3)+'" r="'+(4+i%4*2)+'" opacity="'+(P('under',1)*(1-q)*(1-g*.8)).toFixed(2)+'"/>';}document.getElementById('sand').innerHTML=s;
X('wall',{transform:'translate('+(-g*90)+' '+(-g*70)+') rotate('+(-g*24)+' 620 680)'});O('wall',1-Math.max(0,g-.35)*1.6);O('was',g);O('ar',P('guide',1)*(1-Math.max(tu,g)));X('ar',{transform:'translate('+(-9*Math.sin(t*3.2))+' 0)'});O('blow',gp);X('blow',{transform:'translate('+(-9*Math.sin(t*5))+' '+(-3*Math.sin(t*5))+')'});
X('dam',{transform:'translate('+(3.5*Math.sin(t*27)*Math.max(sh,gp*.5))+' '+(2*Math.sin(t*33)*Math.max(sh,gp*.5))+')'});O('lR',P('arms',1)*(1-tu));O('lW',Math.max(P('arms',1),P('guide',1))*(1-Math.max(tu,g)));`,
    },
    // A river near the sea cut along its length: a strong river keeps the salt water out, a weak one lets it slide in underneath.
    saltWedge: {
      title: "When the river is too weak", about: /\b(?:river|salt ?water|salt|sea|channel|mississippi)\b/i, film: /\bsalt ?water\b/i,
      actions: {
        weaker: { re: /\b(?:river|mississippi) would (?:drop|fall|shrink)\b|\bwithout a strong river\b/i, say: "The river gets weaker", focus: [620, 430, 1.15] },
        mud: { re: /\bmud\b[^.]{0,24}\bsettles?\b/i, say: "Its mud settles in the channel", focus: [780, 530, 1.15] },
        heavy: { re: /\bsalt ?water is (?:heavier|denser)\b/i, say: "Salt water is heavier", focus: [1240, 560, 1.3] },
        wedge: { re: /\b(?:slides?|creeps?|moves?|push(?:es)?) up the (?:bottom|bed|channel|river)\b|\blike a wedge\b/i, say: "It slides in along the bottom", focus: [900, 540, 1.15] },
        intake: { re: /\bpast the intakes\b|\b(?:lose|lost) (?:their|its) (?:main )?(?:source of )?drinking water\b/i, say: "It reaches the drinking water", focus: [640, 480, 1.1] },
      },
      svg: () => `${sky}<g id="city" fill="#dfe6e6" stroke="#26343f" stroke-width="4"><path d="M-20 380H430Q520 400 560 690H-20Z" fill="#54683f"/>${[[60, 120], [140, 190], [226, 140], [306, 90]].map(([x, h]) => `<path d="M${x} ${380 - h}h62v${h}h-62z"/>${Array.from({ length: Math.floor(h / 34) }, (_, k) => `<path d="M${x + 12} ${392 - h + k * 32}h14v14h-14zM${x + 36} ${392 - h + k * 32}h14v14h-14z" fill="#ffd98a" stroke="none"/>`).join("")}`).join("")}</g><path id="fresh" fill="#35a5cd"/><path id="salt" fill="#2b6f5d" stroke="#a9f0cf" stroke-width="6"/><path id="mudB" fill="#7a5c38" stroke="#c9a36a" stroke-width="5"/><path d="M-20 690Q500 700 900 730T1620 820V920H-20Z" fill="url(#strata)"/><path d="M-20 690Q500 700 900 730T1620 820" stroke="#b0916f" stroke-width="5" fill="none"/><g id="fl" stroke="#dff8ff" stroke-width="6" stroke-linecap="round"/><g id="ss" fill="#c9ffe6"/>
<g id="pipe"><path d="M400 400H470V640" fill="none" stroke="#26343f" stroke-width="34"/><path d="M400 400H470V640" fill="none" stroke="#c6d2d9" stroke-width="22"/><path d="M446 640H494V668H446Z" fill="#d9a441" stroke="#26343f" stroke-width="4"/></g><g id="ar" stroke="#a9f0cf" stroke-width="18"><path d="M1180 690H1040" marker-end="url(#tipW)"/></g>
${label("lF", 820, 540, "Fresh river water", "middle")}${label("lS", 1350, 640, "Salt water", "middle")}${label("lI", 510, 470, "Water intake")}`,
      draw: `
const we=P('weaker',3),mu=P('mud',4),wd=P('wedge',7),it=P('intake',3),dn=Math.max(we,wd>0?1:0),lv=mix(440,486,dn),tip=mix(mix(1180,1060,dn),mix(560,380,it),Math.max(wd,it)),bed=(x)=>x<900?mix(690,730,(x+20)/920):mix(730,820,(x-900)/720);
X('fresh',{d:surf(-20,1620,lv,830,t)});let b='M'+tip+' '+bed(tip);for(let x=tip;x<=1620;x+=20)b+='L'+x+' '+(bed(x)-(bed(x)-lv-14)*Math.min(1,Math.pow((x-tip)/mix(430,1000,Math.max(wd,it)),.62))+3*Math.sin(x*.02-t*2)).toFixed(1);X('salt',{d:b+'L1620 830L'+tip+' '+(bed(tip)+4)+'Z'});
let m='M560 '+bed(560);for(let x=560;x<=1060;x+=20)m+='L'+x+' '+(bed(x)-62*mu*Math.sin((x-560)/500*3.14)).toFixed(1);X('mudB',{d:m+'L1060 760L560 715Z'});O('mudB',mu>0?1:0);
let h='';for(let i=0;i<26;i++){const q=(t*mix(.14,.05,dn)+i*.618)%1,x=-40+q*1500,y=lv+28+((i*.7549)%1)*(bed(x)-lv-70)*(x>tip?.3:1);h+='<path d="M'+x+' '+y.toFixed(1)+'h'+mix(74,34,dn)+'" opacity="'+(.8*Math.sin(q*3.14)).toFixed(2)+'"/>';}document.getElementById('fl').innerHTML=h;
let s='';for(let i=0;i<30;i++){const x=tip+150+((i*.618)%1)*(1600-tip-150);s+='<circle cx="'+x+'" cy="'+(bed(x)-14-((i*.7549)%1)*70+4*Math.sin(t*2+i))+'" r="'+(3+i%3*2)+'" opacity=".6"/>';}document.getElementById('ss').innerHTML=s;
O('pipe',Math.max(it,.0));O('lI',it);O('lF',1-Math.max(mu,wd,it));O('lS',Math.max(P('heavy',1),P('wedge',1))*(1-it));O('ar',Math.max(P('wedge',1),P('heavy',1)*.0)*(1-it));X('ar',{transform:'translate('+(tip-980+8*Math.sin(t*3.4))+' '+(bed(Math.min(1500,tip+130))-742)+')'});`,
    },
  };
};
