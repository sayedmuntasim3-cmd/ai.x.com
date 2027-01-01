// Cut-aways for render/explain-scenes.mjs where moving water, oil or gas does the damage: the concrete chute of a spillway, a weir with a
// bare hillside below it, a deep oil well, and two blows from outside it: a ship on a pier, hot gas on a rubber ring. Same contract as there: `actions`, `svg`, `draw`; a thing shows only when it is said.

/** @param {{ W: number, H: number, C: any, label: (id: string, x: number, y: number, text: string, anchor?: string) => string }} kit */
export const flowScenes = ({ W, H, C, label }) => {
  const sky = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  /** @type {Record<string, any>} */
  return {
    // A spillway chute cut along its slope: fast water, a joint, the pressure under a slab, the hole it leaves.
    spillChute: {
      title: "Under the spillway", about: /\b(?:spillway|chute|slabs?)\b/i, film: /\b(?:main |gated |concrete )spillway\b|\bspillway (?:chute|gates?)\b|\bchute\b/i,
      actions: {
        flow: { re: /\b(?:down|water in) the (?:\w+ ){0,2}(?:chute|spillway)\b|\bopened the (?:main )?(?:spillway )?gates\b/i, say: "Water races down the chute", focus: [800, 480, 1.0] },
        joint: { re: /\bfinds a crack\b|\bcracks? (?:and|or) (?:a )?joints?\b|\bcracks in the (?:main )?(?:spillway|chute|concrete)\b/i, say: "It finds a crack", focus: [745, 470, 2.0] },
        under: { re: /\bunder the (?:concrete )?slabs?\b(?!, in places)|\bwater underneath\b/i, say: "Water gets under the slab", focus: [745, 520, 1.9] },
        press: { re: /\bpressure (?:can |could |would )?(?:build|builds|built|rises|rose)\b|\bhigher than the weight of the slab\b/i, say: "Pressure builds below", focus: [810, 540, 1.8] },
        drains: { re: /\bdrains (?:under|below|beneath)\b[^.]{0,60}\b(?:relieve|not|pressure)\b|\bdrains that could not\b/i, neg: true, say: "The drains cannot relieve it", focus: [810, 580, 1.7] },
        lift: { re: /\blifts? the slab\b|\bslabs? (?:lifts|lifted|rose|rises)\b/i, say: "The slab lifts", focus: [800, 480, 1.7] },
        torn: { re: /\btears it away\b|\btorn through the slab\b|\bslabs? (?:was |were |is )?(?:torn|ripped|washed) (?:away|out|off)\b|\blining had broken\b|\bconcrete went\b/i, fail: true, say: "The water tears it away", focus: [860, 460, 1.35] },
        weak: { re: /\bweak, weathered rock\b|\bweathered (?:and weak|rock)\b|\bweak rock\b/i, say: "The rock below is weak", focus: [820, 620, 1.5] },
        crater: { re: /\bcarving a crater\b|\bdug (?:the|a) crater\b|\bcrater (?:grew|grows|got)\b|\bcrater into\b/i, fail: true, say: "It digs a crater", focus: [860, 560, 1.2] },
      },
      svg: () => `${sky}<g transform="translate(0 300) rotate(14)"><path d="M-300 46H2000V1300H-300Z" fill="url(#strata)"/><path id="weak" d="M560 46H1240Q1210 330 900 300T560 46Z" fill="url(#scree)"/>
<path id="hole" fill="#24160d" stroke="#c99a68" stroke-width="5"/><path id="gapW" fill="#3fb6dc"/>
${[-300, 0, 300, 940, 1240, 1540, 1840].map((x) => `<path d="M${x + 4} 0h${x === 300 ? 312 : 292}v46h-${x === 300 ? 312 : 292}z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/>`).join("")}
<g id="slab"><path d="M624 0H932V46H624Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/><path d="M640 13H918M640 33H918" stroke="#7c8a92" stroke-width="3" opacity=".6"/></g>
<path id="crk" d="M614 -2l8 14 -7 12 8 13 -5 12" stroke="${C.red}" stroke-width="7" fill="none"/><g id="dr" fill="none"><circle cx="690" cy="68" r="17" fill="#12202b" stroke="#c7d2d9" stroke-width="6"/><circle cx="866" cy="68" r="17" fill="#12202b" stroke="#c7d2d9" stroke-width="6"/><path d="M678 56l24 24M702 56l-24 24M854 56l24 24M878 56l-24 24" stroke="${C.red}" stroke-width="7"/></g>
<path id="wat" fill="url(#water)" opacity=".93"/><g id="str" stroke="#dff8ff" stroke-width="5" stroke-linecap="round"/><g id="up" stroke="${C.amber}" stroke-width="13">${[680, 780, 880].map((x) => `<path d="M${x} 150V72" marker-end="url(#tipA)"/>`).join("")}</g><g id="deb"/></g>
${label("lS", 600, 400, "Concrete slab")}${label("lR", 800, 700, "Weak rock")}${label("lG", 960, 640, "Crater")}`,
      draw: `
const fl=Math.max(P('flow',2),P('joint',.6),P('under',.6),P('torn',.6)),un=P('under',2.4),pr=P('press',2.2),li=P('lift',2.4),to=Math.max(P('torn',2.6),P('crater',1.2)),cr=Math.max(P('crater',6),to*.3);
const de=26+300*cr,sg=Math.max(un*(1-to),0);
X('hole',{d:'M'+(618-30*cr)+' 46C'+(610-50*cr)+' '+(46+de*.8)+' '+(690)+' '+(46+de)+' '+(800+30*cr)+' '+(46+de)+'S'+(960+70*cr)+' '+(46+de*.7)+' '+(938+20*cr)+' 46Z'});O('hole',to>.05?1:0);
X('gapW',{d:'M616 46H'+(616+318*un)+'V'+(46+16*un+12*pr)+'Q'+(616+160*un)+' '+(50+30*un+16*pr)+' 616 '+(56+8*un)+'Z'});O('gapW',sg);
X('slab',{transform:to>0?'translate('+(to*980)+' '+(-26-120*Math.sin(Math.min(1,to*1.2)*3.14)+to*30)+') rotate('+(9*li+to*210)+' 778 23)':'rotate('+(9*li+(li>0?.8*Math.sin(t*9):0))+' 932 46)'});O('slab',to>.96?0:1);
O('crk',P('joint',.8)*(1-to));O('dr',P('drains',1)*(1-to));O('weak',Math.max(P('weak',1.4),cr>.35?1:0));O('up',Math.max(pr,li*.8)*(1-to));document.getElementById('up').setAttribute('transform','translate(0 '+(7*Math.sin(t*4))+')');
const th=54*fl;let w='M-300 0L-300 '+(-th);for(let x=-300;x<=2000;x+=26){const dip=to>.2&&x>600&&x<1040?(40+de*.55*Math.sin((x-600)/440*3.14))*to:0,bmp=li*(1-to)*(x>600&&x<940?26:0);w+='L'+x+' '+(-th+5*Math.sin(x*.02-t*8)+3*Math.sin(x*.051-t*11)+dip-bmp).toFixed(1);}
X('wat',{d:w+(to>.2?'L2000 0H944Q900 '+(46+de*.8*to)+' 780 '+(46+de*.86*to)+'T618 0Z':'L2000 0Z')});O('wat',fl);
let h='';if(fl>.2)for(let i=0;i<26;i++){const q=(t*.9+i*.618)%1,x=-280+q*2200,y=-8-((i*.7549)%1)*(th-12)+(to>.2&&x>600&&x<1000?(40+de*.55*Math.sin((x-600)/440*3.14))*to:0);h+='<path d="M'+x+' '+y+'h'+(50+i%4*16)+'" opacity="'+(fl*.7*Math.sin(q*3.14)).toFixed(2)+'"/>';}document.getElementById('str').innerHTML=h;
let g='';if(to>.1)for(let i=0;i<15;i++){const q=(t*.42+i*.137)%1,x=820+q*1000,y=46+de*.6*(1-q)-60*Math.sin(q*3.14)-20;g+='<path d="M'+x+' '+y+'l'+(10+i%4*5)+' -'+(8+i%3*4)+' 12 11 -9 13z" fill="'+(i%3?'#8a6a46':'#b7c1c4')+'" opacity="'+(to*(1-q)).toFixed(2)+'"/>';}document.getElementById('deb').innerHTML=g;
O('lS',Math.max(P('joint',1),P('flow',1)*.9)*(1-Math.max(li,to,pr)));O('lR',P('weak',1)*(1-P('crater',1)));O('lG',P('crater',1));`,
    },
    // A weir with nothing but a hillside below it: the water that goes over, and the step it cuts back towards the wall.
    weirHeadcut: {
      title: "The hillside below", about: /\b(?:spillway|weir|hillside)\b/i, film: /\b(?:emergency|auxiliary) spillway\b|\bweir\b/i,
      actions: {
        weir: { re: /\bconcrete weir\b|\bweir (?:is|was) a\b/i, say: "A low concrete wall", focus: [520, 420, 1.6] },
        hill: { re: /\b(?:plain|bare|natural|unlined|unprotected) (?:hillside|slope|hill|ground|earth)\b/i, say: "Only bare hillside below", focus: [980, 560, 1.15] },
        rise: { re: /\blake (?:would |will )?(?:keep |kept )?(?:rising|rises|rose|reached)\b|\blake would reach\b/i, say: "The lake rises", focus: [360, 420, 1.35] },
        over: { re: /\b(?:water|lake) (?:simply )?(?:flowed|flows|flowing|spills|spilled|poured|went|going) over (?:the |its )?(?:top|emergency|weir|crest|bare)\b|\bflow over the (?:bare|emergency)\b/i, say: "Water goes over", focus: [620, 420, 1.35] },
        erode: { re: /\berosion at the (?:base|foot)\b|\bcut channels into\b|\bcutting (?:the hill|that|it) apart\b|\beroded hillside\b/i, say: "It cuts into the hill", focus: [1000, 580, 1.3] },
        headcut: { re: /\bheadcut\b|\bcutting back (?:uphill|toward|upstream)\b|\bmoves? backwards?, upstream\b/i, say: "The step moves uphill", focus: [860, 520, 1.4] },
        footing: { re: /\bundermin(?:e|ed|es|ing) (?:its|the) (?:footing|foundation|weir|base)\b|\breached the weir\b/i, fail: true, say: "It can reach the wall", focus: [620, 480, 1.6] },
        fails: { re: /\bweir (?:could |might |would )?(?:fail|failed|collapse|collapsed|fall|give way|gave way)\b/i, fail: true, say: "The wall can fail", focus: [560, 440, 1.3] },
        rocks: { re: /\bdropped\b[^.]{0,30}\b(?:sandbags|rocks?|boulders)\b/i, say: "Crews drop rock in the gap", focus: [860, 520, 1.3] },
      },
      svg: () => `${sky}<path d="M0 420L210 330 420 400 640 300 900 420 1180 340 1600 450V900H0Z" fill="#16384f" opacity=".6"/><path id="lake" fill="url(#water)"/><path id="hill" fill="url(#scree)"/><path id="deep" fill="url(#strata)"/><path id="edge" fill="none" stroke="#c99a68" stroke-width="6" stroke-linejoin="round"/>
<path id="wt" fill="none" stroke="#5cc8e8" stroke-linejoin="round" stroke-linecap="round"/><g id="foam" stroke="#e6fbff" stroke-width="6" stroke-linecap="round"/>
<path id="ghost" d="M470 520V372Q520 340 560 372L600 520Z" fill="none" stroke="${C.red}" stroke-width="7" stroke-dasharray="17 12"/><g id="wall"><path d="M470 520V372Q520 340 560 372L600 520Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="4"/></g><g id="ar" stroke="${C.red}" stroke-width="15"><path d="M1010 470H800" marker-end="url(#tipR)"/></g><g id="rk"/>
${label("lW", 520, 325, "Weir", "middle")}${label("lH", 1060, 720, "Hillside")}${label("lL", 90, 560, "Lake")}`,
      draw: `
const ov=P('over',2),ri=Math.max(P('rise',3.5),ov),er=P('erode',4.5),hc=P('headcut',6),fg=G('footing')?0:P('footing',4),fgG=G('footing')?P('footing',2):0,fa=G('fails')?0:P('fails',2.4),faG=G('fails')?P('fails',1.2):0,wt=Math.max(ov,er>0?1:0,hc>0?1:0);
const lvl=mix(440,352,ri)+fa*60;X('lake',{d:surf(-20,mix(520,560,fa),lvl,560,t)});O('lL',P('rise',1));
const hx=mix(mix(1060,780,hc),604,Math.max(fg,fa)),dp=Math.max(er*70,hc*130,fg*150),sl=(x)=>520+(x-600)*.3;
const top='M-20 520H600'+(dp>1?'L'+hx+' '+sl(hx)+'L'+(hx+14)+' '+(sl(hx)+dp)+'L'+(hx+230)+' '+(sl(hx+230)+dp*.72)+'L'+Math.min(1600,hx+480)+' '+(sl(Math.min(1600,hx+480))+dp*.2):'')+'L1620 826';
X('hill',{d:top+'V920H-20Z'});X('edge',{d:top});X('deep',{d:'M-20 700H600L1620 900V920H-20Z'});O('lH',P('hill',1));O('lW',P('weir',1)*(1-Math.max(fa,er,hc)));
const f=wt;X('wt',{d:'M440 '+(lvl+2)+'Q520 '+(lvl-10)+' 566 '+(372+fa*80)+'L606 512'+(dp>1?'L'+hx+' '+(sl(hx)-9)+'Q'+(hx+34)+' '+(sl(hx)+dp*.4)+' '+(hx+40)+' '+(sl(hx)+dp-8)+'L'+(hx+230)+' '+(sl(hx+230)+dp*.72-9):'')+'L1620 815','stroke-width':17+4*Math.sin(t*6)+fa*40});O('wt',f);
let h='';if(f>.1)for(let i=0;i<24;i++){const q=(t*.5+i*.618)%1,x=610+q*980,a=dp>1&&x>hx&&x<hx+480?dp*(1-(x-hx)/520):0;h+='<path d="M'+x+' '+(sl(x)+a-12-(i%3)*8)+'l26 8" opacity="'+(f*.85*Math.sin(q*3.14)).toFixed(2)+'"/>';}document.getElementById('foam').innerHTML=h;
X('wall',{transform:'translate('+(fa*90)+' '+(fa*50)+') rotate('+(fa*52)+' 600 520)'});X('ghost',{transform:'translate('+(40*faG)+' 10) rotate('+(26*faG)+' 600 520)'});O('ghost',faG);
X('ar',{transform:'translate('+(hx-780+8*Math.sin(t*4))+' '+(sl(hx)-sl(780)+46)+')'});O('ar',Math.max(hc*(1-fa),fgG));
const rk=P('rocks',5);let r='';if(rk>0)for(let i=0;i<30;i++){const q=Math.min(1,Math.max(0,rk*1.6-i*.02)),x=hx+30+(i*61)%250,y=mix(120,sl(x)+dp*.85-((i*37)%60),q);r+='<path d="M'+x+' '+y+'l15 -16 21 5 7 20 -18 13 -22 -5z" fill="'+(i%3?'#8d979c':'#6f7a80')+'" stroke="#26343f" stroke-width="2" opacity="'+(q>0?1:0)+'"/>';}document.getElementById('rk').innerHTML=r;`,
    },
    // A deep oil well cut open: what pushes up, what holds it down, what is taken away.
    deepWell: {
      title: "Inside the well", about: /\b(?:well|rig|mud|cement)\b/i, film: /\bblowout\b|\bdrilling mud\b|\bblowout preventer\b/i,
      actions: {
        oil: { re: /\boil and gas\b[^.]{0,30}\b(?:pressure|rush up|push)\b/i, say: "Oil and gas push up", focus: [800, 770, 1.6] },
        casing: { re: /\bcalled casing\b|\bcasing lines\b/i, say: "Steel pipe lines the hole", focus: [800, 560, 1.5] },
        mud: { re: /\bheavy (?:drilling )?mud (?:filling|is|was|fills|holds)\b|\bcolumn of mud\b|\bmud is heavy enough\b/i, say: "Heavy mud holds it down", focus: [800, 520, 1.25] },
        cement: { re: /\bcement (?:is|was) pumped\b|\bcement at the bottom\b|\bcement and (?:mechanical )?seals\b/i, say: "Cement at the bottom", focus: [800, 700, 1.8] },
        bop: { re: /\bblowout preventer\b/i, say: "Blowout preventer", focus: [800, 370, 1.8] },
        sea: { re: /\b(?:lighter )?seawater\b|\bheavy mud is gone\b/i, say: "Light seawater replaces the mud", focus: [800, 450, 1.25] },
        leak: { re: /\boil and gas (?:start(?:ed)? to slip|leak(?:ed)?|were flowing|came|slip) (?:in|into)\b|\bflowing into the well\b|\bcoming into the well\b|\bgas had pushed into\b/i, say: "Fluid enters the well", focus: [800, 700, 1.7] },
        lower: { re: /\b(?:reduce|lower|drop)s? the pressure inside\b|\bbled off the pressure\b/i, say: "Pressure inside is lowered", focus: [980, 450, 1.25] },
        steady: { re: /\bpressure stays steady\b|\bnothing comes in\b/i, say: "Pressure stays steady", focus: [980, 450, 1.35] },
        builds: { re: /\bpressure (?:builds?|built) (?:back )?up\b|\bpressure on the drill pipe slowly rose\b|\bshowed high pressure\b/i, say: "Pressure rises", focus: [980, 450, 1.35] },
        rises: { re: /\bgas (?:was |is )?(?:already )?(?:rising|expands|expanded|rises)\b|\bfill a huge volume\b/i, say: "Gas rises in the well", focus: [800, 480, 1.3] },
        shutFail: { re: /\bfailed to (?:shut|seal|close)\b|\b(?:never|did not|didn't) (?:seal|shut|close) the well\b/i, neg: true, fail: true, say: "The valve does not shut", focus: [800, 370, 1.8] },
        divert: { re: /\bmud was (?:routed|diverted|sent) to [^.]{0,50}\bmud gas separator\b/i, say: "Mud goes to the separator", focus: [900, 190, 1.65] },
        vent: { re: /\b(?:well (?:is|was) blown out|well blew out|is a blowout)\b/i, fail: true, say: "The well blows out", focus: [800, 190, 1.65] },
        jet: { re: /\b(?:mud began shooting|mud going to the crown)\b/i, fail: true, say: "Mud shoots up the rig", focus: [800, 190, 1.5] },
        overwhelmed: { re: /\bseparator was (?:quickly )?overwhelmed\b/i, fail: true, say: "The separator is overwhelmed", focus: [910, 190, 1.9] },
        spread: { re: /\bgas (?:spread|spilled) (?:across|over) the (?:rig|drill floor)\b/i, say: "Gas spreads across the rig", focus: [800, 170, 1.55] },
        blow: { re: /\bgas found a spark\b|\brig (?:in the \w+ of \w+ )?exploded\b/i, fail: true, say: "Ignition on the rig", focus: [800, 200, 1.4] },
      },
      svg: () => `<rect width="${W}" height="210" fill="url(#sky)"/><rect y="210" width="${W}" height="190" fill="url(#water)"/><rect y="400" width="${W}" height="500" fill="url(#strata)"/><path d="M0 400H1600" stroke="#b0916f" stroke-width="6"/><path d="M0 768Q400 726 800 742T1600 758V900H0Z" fill="#33251b"/><g id="oilD"/>
<defs><linearGradient id="tubing"><stop stop-color="#384859"/><stop offset=".27" stop-color="#f1f6fa"/><stop offset=".56" stop-color="#94a8b7"/><stop offset="1" stop-color="#394b58"/></linearGradient></defs>
<g id="rig"><path d="M640 196l34 -18h320l-34 18z" fill="url(#steel)"/><path d="M960 196l34 -18v30l-34 18z" fill="#425262"/><path d="M640 196h320v30h-320z" fill="url(#steel)" stroke="#26343f" stroke-width="4"/><path d="M660 226h56v40h-56zM884 226h56v40h-56z" fill="#d9a441" stroke="#26343f" stroke-width="4"/><path d="M640 150h320v18h-320z" fill="#c8d3da" stroke="#26343f" stroke-width="3"/><path d="M664 168v28M936 168v28M730 168v28M870 168v28" stroke="#8fa3b1" stroke-width="9"/><path d="M760 150L792 30H808L840 150M770 112H830M780 74H820" stroke="#d8e2e8" stroke-width="7" fill="none"/><path d="M880 150v-34h60v34z" fill="#e8eeec" stroke="#26343f" stroke-width="3"/></g>
<path d="M740 400H860V790H740Z" fill="#1a120c"/><path d="M764 200H836V790H764Z" fill="#0d1a24"/><path id="mudC" fill="#8a5a2f"/><path id="seaC" fill="#3a9fc6"/><g id="gas"/><path id="possibleInflow" d="M800 785V654" stroke="#c9f7d6" stroke-width="9" stroke-dasharray="15 14" fill="none"/><g id="cas"><path d="M753 400h19v390h-19zM827 400h19v390h-19z" fill="url(#tubing)"/><path d="M764 400V790M836 400V790" stroke="#26343f" stroke-width="19"/><path d="M764 400V790M836 400V790" stroke="#b9c7d0" stroke-width="12"/></g><path d="M764 200V400M836 200V400" stroke="#b9c7d0" stroke-width="10"/>
<g id="separator"><path id="route" d="M800 203V172H985" pathLength="1" stroke="#cd995e" stroke-width="9" fill="none"/>
<rect x="978" y="98" width="68" height="122" rx="20" fill="url(#tubing)" stroke="#162a36" stroke-width="4"/><ellipse cx="1012" cy="113" rx="31" ry="10" fill="url(#steel)"/>
<rect id="sepLevel" x="997" width="30" fill="#8a5a2f"/><rect x="997" y="128" width="30" height="74" fill="none" stroke="#233544" stroke-width="4"/></g>
<g id="ejected"/><g id="dispersing"/>
<g id="cem"><path d="M740 640H757V790H740ZM843 640H860V790H843ZM770 742H830V790H770Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="2"/></g><g id="bop"><path d="M716 330h48v72h-48zM836 330h48v72h-48z" fill="#d9a441" stroke="#26343f" stroke-width="5"/><path d="M700 346h16v40h-16zM884 346h16v40h-16z" fill="url(#steel)" stroke="#26343f" stroke-width="3"/></g><g id="ram"><path id="ramL" fill="#eef4f7" stroke="#26343f" stroke-width="3"/><path id="ramR" fill="#eef4f7" stroke="#26343f" stroke-width="3"/></g>
<g id="upA" stroke="${C.red}" stroke-width="13"><path d="M690 850V796" marker-end="url(#tipR)"/><path d="M800 880V808" marker-end="url(#tipR)"/><path d="M910 850V796" marker-end="url(#tipR)"/></g><g id="dnA" stroke="${C.amber}" stroke-width="13"><path d="M800 480V590" marker-end="url(#tipA)"/></g><g id="fire"/>
<g id="gau"><g transform="translate(70 100)"><circle cx="1180" cy="470" r="112" fill="#0d2233" stroke="#e8eeec" stroke-width="9"/><path d="M1101 549A112 112 0 1 1 1259 549" fill="none" stroke="#8fa3b1" stroke-width="16" stroke-dasharray="5 24"/><path id="arcR" d="M1224 405A79 79 0 0 1 1236 526" fill="none" stroke="${C.red}" stroke-width="15"/><path id="ndl" d="M1180 470V392" stroke="${C.amber}" stroke-width="11" stroke-linecap="round"/><circle cx="1180" cy="470" r="13" fill="#e8eeec"/><path d="M766 200Q960 200 1000 400" fill="none" stroke="#b9c7d0" stroke-width="7" stroke-dasharray="14 10"/></g></g>
${label("lO", 930, 830, "Oil and gas")}${label("lQ", 1385, 585, "Pressure")}${label("lM", 890, 540, "Heavy mud")}${label("lC", 890, 700, "Cement")}${label("lV", 920, 380, "Blowout preventer")}${label("lF", 60, 380, "Sea floor")}`,
      draw: `
const oi=cue('oil')?.conditional?0:P('oil',1.5),mu=P('mud',2.4),se=P('sea',4),ce=P('cement',2),le=cue('leak')?.conditional?0:P('leak',2),rs=P('rises',5),bl=G('blow')?0:P('blow',2),sf=G('shutFail')?0:P('shutFail',1.6),bo=Math.max(P('bop',1),sf);
const top=206,bot=ce>0||cue('cement')?744:790;X('mudC',{d:'M769 '+mix(bot,top,Math.max(mu,se>0?1:0))+'H831V'+bot+'H769Z'});X('seaC',{d:'M769 '+top+'H831V'+mix(top,640,se)+'H769Z'});O('seaC',se>0?1:0);
O('cas',Math.max(P('casing',1.2),.4));O('cem',ce);O('bop',Math.max(.45,bo));O('lV',P('bop',1)*(1-bl));const rm=sf*(11+2.5*Math.sin(t*14)*(1-Math.max(0,sf-.98)*50));
X('ramL',{d:'M752 356H'+(766+rm)+'V378H752Z'});X('ramR',{d:'M848 356H'+(834-rm)+'V378H848Z'});O('ram',bo);
O('upA',Math.max(oi,le));X('upA',{transform:'translate(0 '+(7*Math.sin(t*4))+')'});O('dnA',mu*(1-Math.max(se,le,bl)));X('dnA',{transform:'translate(0 '+(6*Math.sin(t*4))+')'});
const gL=P('lower',2),gB=cue('builds')?.conditional?0:P('builds',3),gv=Math.max(P('lower',1),P('steady',1),P('builds',1))*(1-Math.max(bl,P('rises',1)));O('gau',gv);O('lQ',gv);X('ndl',{transform:'rotate('+(mix(mix(20,-115,Math.max(gL,P('steady',.5))),92,gB)+(gB>.9?3*Math.sin(t*17):0))+' 1180 470)'});O('arcR',gB);
O('lO',oi);O('lM',P('mud',1)*(1-Math.max(se,P('bop',1))));O('lC',P('cement',1)*(1-bl));O('lF',.8);
let d='';for(let i=0;i<34;i++){const x=(i*173.3)%1600,y=790+(i*47.7)%100;d+='<circle cx="'+(x+4*Math.sin(t*1.3+i))+'" cy="'+(y+3*Math.sin(t*1.7+i*2))+'" r="'+(5+i%5)+'" fill="'+(i%3?'#d9a441':'#8fe6a8')+'" opacity=".75"/>';}document.getElementById('oilD').innerHTML=d;O('oilD',Math.max(.35,oi,le));
O('possibleInflow',cue('leak')?.conditional?P('leak',1):0);
X('possibleInflow',{'stroke-dashoffset':t*45});
const surge=G('vent')?0:P('vent',1.5),g0=Math.max(le,rs,bl,surge),reach=mix(mix(700,440,le),top,Math.max(rs,bl,surge));let g='';if(g0>0)for(let i=0;i<38;i++){const q=(t*(.22+.34*Math.max(rs,bl))+i*.618)%1,y=mix(790,reach,q),r=3+q*(6+17*Math.max(rs,bl));g+='<circle cx="'+(800+(23-Math.min(20,r*.6))*(((i*.7549)%1)*2-1+.25*Math.sin(t*3+i)))+'" cy="'+y+'" r="'+Math.min(24,r)+'" fill="#c9f7d6" stroke="#4f9f6c" stroke-width="2" opacity="'+(g0*.86*Math.min(1,q*6)).toFixed(2)+'"/>';}document.getElementById('gas').innerHTML=g;
const route=P('divert',2),over=G('overwhelmed')?0:P('overwhelmed',1.7),vent=G('jet')?0:P('jet',1.8),cloud=P('spread',3);
O('separator',Math.max(route,over));X('route',{'stroke-dasharray':'1 1','stroke-dashoffset':1-route});
X('sepLevel',{y:128,height:74,opacity:over});
let spray='',mist='';
if(vent>0)for(let i=0;i<48;i++){
 const q=(t*.77+i*.618)%1;
 spray+='<circle cx="'+(800+q*(i%13-6)*13)+'" cy="'+(190-155*vent*4*q*(1-q))+'" r="'+(3+i%5)+'" fill="#b78955" opacity="'+(vent*(1-q)*(1-cloud))+'"/>';
}
if(cloud>0)for(let i=0;i<28;i++){
 const q=(t*.25+i*.618)%1;
 mist+='<ellipse cx="'+(800+cloud*(i%2?1:-1)*q*245)+'" cy="'+(155-30*Math.sin(i+q*4))+'" rx="55" ry="34" fill="#c9f7d6" opacity="'+(.18*cloud*(1-q))+'"/>';
}
document.getElementById('ejected').innerHTML=spray;document.getElementById('dispersing').innerHTML=mist;
let f='';if(bl>0&&!G('blow'))for(let i=0;i<34;i++){const q=(t*.8+i*.618)%1,a=((i*.7549)%1-.5)*1.5,k=150+190*bl,x=800+Math.sin(a)*q*k*1.3,y=196-q*k*Math.cos(a);f+='<circle cx="'+x+'" cy="'+y+'" r="'+(10+34*q)+'" fill="'+(q<.35?'#ffe9a8':q<.65?'#f5a03a':'#d8482c')+'" opacity="'+(bl*.72*(1-q)).toFixed(2)+'"/>';}document.getElementById('fire').innerHTML=f;`,
    },
    // A ship with no power and a bridge pier with little round it: the run, the blow, the span that had only that pier.
    shipPier: {
      title: "Ship against pier", about: /\b(?:ship|vessel|freighter|tanker|bridge|piers?)\b/i, film: /\b(?:container |cargo )?(?:ship|vessel|freighter|barge|tanker)\b[^.]{0,60}\b(?:struck|hit|pier|bridge)\b/i,
      actions: {
        comes: { re: /\b(?:ship|vessel|freighter|barge|tanker) (?:was )?(?:left|leaving|heading|headed|moving|sailed|approached|approaching|came)\b|\bleft port\b/i, say: "The ship comes on", focus: [560, 520, 1.1] },
        dark: { re: /\b(?:lost|loses|losing) (?:all )?(?:electrical )?power\b|\bpower outages?\b|\bblackouts?\b|\blights went out\b/i, say: "It loses power", focus: [480, 500, 1.4] },
        drift: { re: /\b(?:drift(?:ed|ing|s)?|swung|turned|veered) (?:toward|towards|off|to the right|to the left|into)\b|\bcould not (?:steer|stop)\b|\bno (?:steering|rudder)\b/i, neg: true, say: "It drifts off course", focus: [640, 520, 1.2] },
        fender: { re: /\b(?:fenders?|dolphins?|protective (?:structure|islands?|barriers?))\b/i, say: "What could guard the pier", focus: [960, 620, 1.7] },
        hits: { re: /\b(?:struck|hit|rammed|slammed into) (?:a |the |one |its )?(?:\w+ ){0,3}(?:pier|bridge|column|support)\b/i, fail: true, say: "It strikes the pier", focus: [980, 520, 1.6] },
        pierFalls: { re: /\bpier (?:gave way|broke|collapsed|crumbled|was gone|failed|snapped)\b/i, fail: true, say: "The pier breaks", focus: [1000, 500, 1.35] },
        falls: { re: /\b(?:spans?|bridge|deck|roadway) (?:fell|collapsed|dropped|came down|went down)\b/i, fail: true, say: "The span falls", focus: [900, 460, 1.0] },
      },
      svg: () => `${sky}<path d="M0 560L200 500 420 540 700 490 1000 545 1300 495 1600 540V700H0Z" fill="#16384f" opacity=".7"/>
<g id="spL"><path d="M-20 250H1010" stroke="#26343f" stroke-width="28"/><path d="M-20 250H1010" stroke="#9fb1bd" stroke-width="20"/><path d="M-20 170L120 244 260 160 400 244 540 150 680 244 820 130 960 244 1010 120" stroke="#9fb1bd" stroke-width="11" fill="none"/><path d="M-20 168Q500 176 1010 118" stroke="#c7d3db" stroke-width="13" fill="none"/></g>
<g id="spR"><path d="M1010 250H1620" stroke="#26343f" stroke-width="28"/><path d="M1010 250H1620" stroke="#9fb1bd" stroke-width="20"/><path d="M1010 120L1080 244 1220 150 1360 244 1500 165 1620 244" stroke="#9fb1bd" stroke-width="11" fill="none"/><path d="M1010 118Q1300 172 1620 176" stroke="#c7d3db" stroke-width="13" fill="none"/></g>
<g id="pier"><path d="M968 262H1052V300H1034V640H986V300H968Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="4"/></g><path d="M936 640H1084V760H936Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="4"/><g id="fen" fill="none" stroke="${C.amber}" stroke-width="7" stroke-dasharray="17 11"><circle cx="850" cy="640" r="46"/><path d="M804 640V780M896 640V780"/></g>
<g id="ship"><path d="M-470 520H250L206 700H-420Z" fill="#7c2f2a" stroke="#1c2730" stroke-width="5"/><path d="M-470 520H250L238 568H-458Z" fill="#26343f"/>${Array.from({ length: 24 }, (_, i) => `<path d="M${-330 + (i % 8) * 64} ${516 - Math.floor(i / 8) * 40 - 38}h60v36h-60z" fill="${["#d9a441", "#7fb7cf", "#b95540", "#8fa3b1"][(i * 5 + Math.floor(i / 8)) % 4]}" stroke="#1c2730" stroke-width="3"/>`).join("")}<path d="M-450 520V330H-352V520Z" fill="#e8eeec" stroke="#1c2730" stroke-width="4"/><g id="lit" fill="#ffe08a">${[350, 390, 430, 470].map((y) => `<path d="M-438 ${y}h72v16h-72z"/>`).join("")}</g></g>
<path id="sea" fill="url(#water)" opacity=".94"/><g id="hit" stroke="#ffe9a8" stroke-width="11" stroke-linecap="round"/><g id="ar" stroke="${C.amber}" stroke-width="13"><path d="M0 0H100" marker-end="url(#tipA)"/></g>${label("lP", 1104, 480, "Pier")}${label("lF", 850, 560, "Guard", "middle")}`,
      draw: `
const hi=Math.max(P('hits',.9),P('falls',.7)),dk=P('dark',.25),fa=P('falls',3),pf=Math.max(P('pierFalls',2.4),fa),run=Math.min(1,.12+.028*t)*.55+.33*Math.max(P('comes',7),P('drift',7),P('dark',9)),sx=hi>0?mix(620,742,hi)+20*pf:mix(330,620,run),sy=10+3*Math.sin(t*1.3);
X('ship',{transform:'translate('+sx+' '+sy+') rotate('+(.5*Math.sin(t*.9))+')'});O('lit',dk>0?(1-dk)+(t-cue('dark').at<1.6&&Math.sin(t*31)>.5?.6:0):1);
X('sea',{d:surf(-20,1620,690,920,t)});X('ar',{transform:'translate('+(sx+262+8*Math.sin(t*4))+' 600)'});O('ar',Math.max(P('comes',1),P('drift',1))*(hi>0?0:1));
X('pier',{transform:'translate('+(pf*70)+' '+(pf*230)+') rotate('+(pf*38)+' 1010 640)'});O('lP',P('hits',1)*(1-pf));O('fen',P('fender',1)*(1-hi));O('lF',P('fender',1)*(1-hi));
X('spL',{transform:'translate(0 '+(fa*fa*90)+') rotate('+(fa*fa*25)+' -20 250)'});X('spR',{transform:'translate(0 '+(fa*fa*70)+') rotate('+(-fa*fa*34)+' 1620 250)'});
let h='';const hq=hi>0&&cue('hits')?Math.min(1,(t-cue('hits').at)/1.4):0;if(hq>0&&hq<1)for(let i=0;i<11;i++){const a=-2.6+i*.31,r=40+130*hq;h+='<path d="M'+(985+Math.cos(a)*r)+' '+(590+Math.sin(a)*r)+'l'+(Math.cos(a)*34)+' '+(Math.sin(a)*34)+'" opacity="'+(1-hq).toFixed(2)+'"/>';}document.getElementById('hit').innerHTML=h;`,
    },
    // The joint between two parts of a solid rocket: two rubber rings, the cold, the hot gas that finds the gap.
    ringJoint: {
      title: "Inside the joint", about: /\b(?:o[-‑ ]?rings?|joints?|booster)\b/i, film: /\bo[-‑ ]?rings?\b/i,
      actions: {
        joint: { re: /\b(?:booster|field) joints?\b|\bjoints? between\b|\bsegments\b[^.]{0,40}\bjoin(?:ed|t)\b/i, say: "Two parts meet in a joint", focus: [800, 450, 1.05] },
        rings: { re: /\b(?:rubber|two|each) o[-‑ ]?rings?\b|\bo[-‑ ]?rings? (?:in|seal|sat|were made)\b/i, say: "Rubber rings close the gap", focus: [760, 430, 1.9] },
        cold: { re: /\bseal in the cold\b|\b(?:record[-‑ ]low|freezing|cold) (?:temperatures?|night|morning|weather)\b|\bbelow freezing\b/i, say: "The cold night", focus: [800, 450, 1.3] },
        stiff: { re: /\bstiff(?:ened|er|ens)?\b|\blost (?:its|their) (?:spring|resilience)\b|\bhard(?:ened)? (?:as|rubber)\b/i, say: "Cold rubber turns stiff", focus: [760, 430, 2.0] },
        gap: { re: /\bjoint (?:rotated|opened|bent|flexed)\b|\bgap opened\b/i, say: "The joint opens a little", focus: [780, 430, 1.9] },
        erode: { re: /\bo[-‑ ]?ring erosion\b|\bburned past\b|\beroded (?:the )?o[-‑ ]?rings?\b|\bhot gas\b/i, say: "Hot gas burns the ring", focus: [700, 430, 1.9] },
        fails: { re: /\b(?:seal|o[-‑ ]?rings?|joint) (?:had )?(?:failed|leaked|gave way|burned through)\b/i, fail: true, say: "The seal fails", focus: [840, 430, 1.6] },
        flame: { re: /\b(?:flame|plume|jet of (?:fire|flame))\b/i, fail: true, say: "Flame comes out of the side", focus: [980, 430, 1.25] },
      },
      svg: () => `<rect width="${W}" height="${H}" fill="url(#sky)"/><rect id="hot" width="560" height="${H}" fill="#e0662a"/><g id="gasG"/><rect id="ice" x="1040" width="560" height="${H}" fill="#9fdcf5"/>
<path d="M560 0H620V900H560Z" fill="#2b2420" stroke="#8a6a46" stroke-width="4"/><path id="slot" d="M560 428H624V452H560Z" fill="#e0662a"/>
<g id="top"><path d="M620 -40H1040V500H900V330H760V424H620Z" fill="url(#steel)" stroke="#e8eeec" stroke-width="4"/></g><g id="bot"><path d="M620 940H1040V516H884V346H776V440H620Z" fill="url(#steel)" stroke="#e8eeec" stroke-width="4"/><path d="M750 352H782V384H750ZM750 402H782V434H750Z" fill="#10202c"/></g>
<path id="leak" pathLength="1" d="M590 440H768V338H892V508H1050" fill="none" stroke="#ffb14a" stroke-width="13" stroke-linejoin="round"/><g id="rg"><ellipse id="r1" cx="766" cy="368" rx="17" ry="17"/><ellipse id="r2" cx="766" cy="418" rx="17" ry="17"/></g><g id="fl"/><g id="snow" fill="#eaf8ff"/>
${label("lI", 280, 250, "Inside the rocket", "middle")}${label("lO", 1310, 250, "Outside", "middle")}${label("lR", 800, 300, "O-rings", "middle")}`,
      draw: `
const co=Math.max(P('cold',2),P('stiff',1)),st=P('stiff',2),ga=P('gap',2.4),er=P('erode',2.6),fa=P('fails',2.2),fm=P('flame',1.6),lk=Math.max(fa,fm);
X('top',{transform:'translate('+(ga*10)+' '+(-ga*4)+') rotate('+(ga*1.1)+' 830 -40)'});const bu=Math.max(P('erode',.8),lk);O('hot',.14+bu*(.4+.1*Math.sin(t*3)));O('gasG',bu);O('slot',.25+.75*bu);O('ice',co*.34);
const col=st>0?'rgb('+Math.round(mix(38,150,st))+','+Math.round(mix(38,186,st))+','+Math.round(mix(42,206,st))+')':'#26262a';for(const [id,k] of [['r1',Math.max(er*.5,lk)],['r2',Math.max(er,lk)]])X(id,{rx:17*(1-.55*k),ry:17*(1-.3*k),fill:k>.5?'#7a2c18':col,stroke:'#f1eadb','stroke-width':3});
O('rg',Math.max(.55,P('rings',1),P('joint',1)));O('lR',Math.max(P('rings',1),st)*(1-lk));const far=P('joint',1)*(1-Math.max(P('rings',.6),co,ga,er,lk));O('lI',far);O('lO',far);
const q=Math.max(er*.34,lk);X('leak',{'stroke-dasharray':q+' 2','stroke-width':11+4*Math.sin(t*17)+8*fm});O('leak',q>0?1:0);
let g='';for(let i=0;i<20;i++){const y=(i*47.7*3+t*210)%980-40,x=40+(i*173.3)%480;g+='<path d="M'+x+' '+y+'q9 24 0 52" stroke="#ffd28a" stroke-width="6" fill="none" opacity=".5"/>';}document.getElementById('gasG').innerHTML=g;
let f='';if(fm>0)for(let i=0;i<30;i++){const u=(t*1.5+i*.618)%1,x=1046+u*420*fm,y=508+((i*.7549)%1-.5)*190*u;f+='<circle cx="'+x+'" cy="'+y+'" r="'+(10+38*u)+'" fill="'+(u<.4?'#fff0b8':u<.7?'#f8a63c':'#dd4d2b')+'" opacity="'+(fm*.75*(1-u)).toFixed(2)+'"/>';}document.getElementById('fl').innerHTML=f;
let n='';if(co>0)for(let i=0;i<26;i++){n+='<circle cx="'+(1060+(i*97.3+14*Math.sin(t+i))%520)+'" cy="'+((i*61.7+t*36)%900)+'" r="'+(2+i%4)+'" opacity="'+(co*.8).toFixed(2)+'"/>';}document.getElementById('snow').innerHTML=n;`,
    },
  };
};
