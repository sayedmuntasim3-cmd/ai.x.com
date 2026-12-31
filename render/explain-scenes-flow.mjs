// Cut-aways for render/explain-scenes.mjs where moving water, oil or gas does the damage: the concrete chute of a spillway, a weir with a
// bare hillside below it, a deep oil well. Same contract as there: `actions`, `svg`, `draw`; a thing shows only when it is said.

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
        cement: { re: /\bcement (?:is|was) pumped\b|\bcement at the bottom\b|\bcement and (?:mechanical )?seals\b/i, say: "Cement seals the bottom", focus: [800, 700, 1.8] },
        bop: { re: /\bblowout preventer\b/i, say: "The last valve, on the sea floor", focus: [800, 370, 1.8] },
        sea: { re: /\b(?:lighter )?seawater\b|\bheavy mud is gone\b/i, say: "Light seawater replaces the mud", focus: [800, 450, 1.25] },
        leak: { re: /\boil and gas (?:start(?:ed)? to slip|leak(?:ed)?|were flowing|came|slip) (?:in|into)\b|\bflowing into the well\b|\bcoming into the well\b|\bgas had pushed into\b/i, say: "Oil and gas leak in", focus: [800, 700, 1.7] },
        rises: { re: /\bgas (?:was |is )?(?:already )?(?:rising|expands|expanded|rises)\b|\bfill a huge volume\b/i, say: "The gas swells as it rises", focus: [800, 480, 1.3] },
        shutFail: { re: /\bfailed to (?:shut|seal|close)\b|\b(?:never|did not|didn't) (?:seal|shut|close) the well\b/i, neg: true, fail: true, say: "The valve does not shut", focus: [800, 370, 1.8] },
        blow: { re: /\bis a blowout\b|\bmud began shooting\b|\bgas found a spark\b|\brig (?:in the \w+ of \w+ )?exploded\b/i, fail: true, say: "It bursts out on the rig", focus: [800, 200, 1.4] },
      },
      svg: () => `<rect width="${W}" height="210" fill="url(#sky)"/><rect y="210" width="${W}" height="190" fill="url(#water)"/><rect y="400" width="${W}" height="500" fill="url(#strata)"/><path d="M0 400H1600" stroke="#b0916f" stroke-width="6"/><path d="M0 768Q400 726 800 742T1600 758V900H0Z" fill="#33251b"/><g id="oilD"/>
<g id="rig"><path d="M640 196h320v30h-320z" fill="url(#steel)" stroke="#26343f" stroke-width="4"/><path d="M660 226h56v40h-56zM884 226h56v40h-56z" fill="#d9a441" stroke="#26343f" stroke-width="4"/><path d="M640 150h320v18h-320z" fill="#c8d3da" stroke="#26343f" stroke-width="3"/><path d="M664 168v28M936 168v28M730 168v28M870 168v28" stroke="#8fa3b1" stroke-width="9"/><path d="M760 150L792 30H808L840 150M770 112H830M780 74H820" stroke="#d8e2e8" stroke-width="7" fill="none"/><path d="M880 150v-34h60v34z" fill="#e8eeec" stroke="#26343f" stroke-width="3"/></g>
<path d="M740 400H860V790H740Z" fill="#1a120c"/><path d="M764 200H836V790H764Z" fill="#0d1a24"/><path id="mudC" fill="#8a5a2f"/><path id="seaC" fill="#3a9fc6"/><g id="gas"/><g id="cas"><path d="M764 400V790M836 400V790" stroke="#26343f" stroke-width="19"/><path d="M764 400V790M836 400V790" stroke="#b9c7d0" stroke-width="12"/></g><path d="M764 200V400M836 200V400" stroke="#b9c7d0" stroke-width="10"/>
<g id="cem"><path d="M740 640H757V790H740ZM843 640H860V790H843ZM770 742H830V790H770Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="2"/></g><g id="bop"><path d="M716 330h48v72h-48zM836 330h48v72h-48z" fill="#d9a441" stroke="#26343f" stroke-width="5"/><path d="M700 346h16v40h-16zM884 346h16v40h-16z" fill="url(#steel)" stroke="#26343f" stroke-width="3"/></g><g id="ram"><path id="ramL" fill="#eef4f7" stroke="#26343f" stroke-width="3"/><path id="ramR" fill="#eef4f7" stroke="#26343f" stroke-width="3"/></g>
<g id="upA" stroke="${C.red}" stroke-width="13"><path d="M690 850V796" marker-end="url(#tipR)"/><path d="M800 880V808" marker-end="url(#tipR)"/><path d="M910 850V796" marker-end="url(#tipR)"/></g><g id="dnA" stroke="${C.amber}" stroke-width="13"><path d="M800 480V590" marker-end="url(#tipA)"/></g><g id="fire"/>
${label("lO", 930, 830, "Oil and gas")}${label("lM", 890, 540, "Heavy mud")}${label("lC", 890, 700, "Cement")}${label("lV", 920, 380, "Blowout preventer")}${label("lF", 60, 380, "Sea floor")}`,
      draw: `
const oi=P('oil',1.5),mu=P('mud',2.4),se=P('sea',4),ce=P('cement',2),le=P('leak',2),rs=P('rises',5),bl=P('blow',2),sf=P('shutFail',1.6),bo=Math.max(P('bop',1),sf);
const top=206,bot=ce>0||cue('cement')?744:790;X('mudC',{d:'M769 '+mix(bot,top,Math.max(mu,se>0?1:0))+'H831V'+bot+'H769Z'});X('seaC',{d:'M769 '+top+'H831V'+mix(top,640,se)+'H769Z'});O('seaC',se>0?1:0);
O('cas',Math.max(P('casing',1.2),.4));O('cem',ce);O('bop',Math.max(.45,bo));O('lV',P('bop',1)*(1-bl));const rm=sf*(11+2.5*Math.sin(t*14)*(1-Math.max(0,sf-.98)*50));
X('ramL',{d:'M752 356H'+(766+rm)+'V378H752Z'});X('ramR',{d:'M848 356H'+(834-rm)+'V378H848Z'});O('ram',bo);
O('upA',Math.max(oi,le));X('upA',{transform:'translate(0 '+(7*Math.sin(t*4))+')'});O('dnA',mu*(1-Math.max(se,le,bl)));X('dnA',{transform:'translate(0 '+(6*Math.sin(t*4))+')'});
O('lO',Math.max(P('oil',1),le));O('lM',P('mud',1)*(1-Math.max(se,P('bop',1))));O('lC',P('cement',1)*(1-bl));O('lF',.8);
let d='';for(let i=0;i<34;i++){const x=(i*173.3)%1600,y=790+(i*47.7)%100;d+='<circle cx="'+(x+4*Math.sin(t*1.3+i))+'" cy="'+(y+3*Math.sin(t*1.7+i*2))+'" r="'+(5+i%5)+'" fill="'+(i%3?'#d9a441':'#8fe6a8')+'" opacity=".75"/>';}document.getElementById('oilD').innerHTML=d;O('oilD',Math.max(.35,oi,le));
const g0=Math.max(le,rs,bl),reach=mix(mix(700,440,le),top,Math.max(rs,bl));let g='';if(g0>0)for(let i=0;i<38;i++){const q=(t*(.22+.34*Math.max(rs,bl))+i*.618)%1,y=mix(790,reach,q),r=3+q*(6+17*Math.max(rs,bl));g+='<circle cx="'+(800+(23-Math.min(20,r*.6))*(((i*.7549)%1)*2-1+.25*Math.sin(t*3+i)))+'" cy="'+y+'" r="'+Math.min(24,r)+'" fill="#c9f7d6" stroke="#4f9f6c" stroke-width="2" opacity="'+(g0*.86*Math.min(1,q*6)).toFixed(2)+'"/>';}document.getElementById('gas').innerHTML=g;
let f='';if(bl>0)for(let i=0;i<34;i++){const q=(t*.8+i*.618)%1,a=((i*.7549)%1-.5)*1.5,k=150+190*bl,x=800+Math.sin(a)*q*k*1.3,y=196-q*k*Math.cos(a);f+='<circle cx="'+x+'" cy="'+y+'" r="'+(10+34*q)+'" fill="'+(q<.35?'#ffe9a8':q<.65?'#f5a03a':'#d8482c')+'" opacity="'+(bl*.72*(1-q)).toFixed(2)+'"/>';}document.getElementById('fire').innerHTML=f;`,
    },
  };
};
