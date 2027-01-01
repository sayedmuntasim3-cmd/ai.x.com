// More cut-aways for render/explain-scenes.mjs, one per kind of failure: a soil dam, a bridge on chains, a hung walkway, a tank, a river
// under a foundation, the plates of a truss, a deck in the wind. Same contract as there: `actions`, `svg`, `draw`; a thing shows only when it is said.
// `film` asks the whole narration for this kind of structure, twice, so a concrete dam is never drawn as one of soil.

/** @param {{ W: number, H: number, C: any, label: (id: string, x: number, y: number, text: string, anchor?: string) => string }} kit */
export const moreScenes = ({ W, H, C, label }) => {
  const grain = (/** @type {string} */ id) => `<pattern id="${id}" width="90" height="70" patternUnits="userSpaceOnUse"><rect width="90" height="70" fill="#8a6a46"/>${Array.from({ length: 24 }, (_, i) => `<circle cx="${(i * 37.7) % 90}" cy="${(i * 23.9) % 70}" r="${1.4 + (i % 4)}" fill="${i % 2 ? "#a98657" : "#6d5034"}"/>`).join("")}</pattern>`;
  const sky = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  const hills = `<path d="M0 560L180 430 330 505 520 380 760 520 1010 400 1230 500 1420 410 1600 500V700H0Z" fill="#16384f" opacity=".7"/>`;
  const steel = (/** @type {string} */ d, w = 22, id = "", cls = "") => `<g${id ? ` id="${id}"` : ""}${cls ? ` class="${cls}"` : ""}><path d="${d}" stroke="#26343f" stroke-width="${w + 6}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#9fb1bd" stroke-width="${w}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#e8f0f4" stroke-width="${Math.max(2, w * .18)}" fill="none" stroke-linecap="round" opacity=".7"/></g>`;
  const person = (/** @type {number} */ x, /** @type {number} */ y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})" fill="#e9dcc0"><circle cy="-66" r="10"/><path d="M-11 -52h22l4 28h-7l-2 24h-12l-2 -24h-7z"/></g>`;
  /** @type {Record<string, any>} */
  return {
    // A dam of soil with a clay core: the water that finds a path, the tunnel it digs, or the crest it runs over.
    earthDam: {
      title: "Inside a soil dam", about: /\b(?:dams?|levees?|embankment)\b/i, film: /\b(?:earthen|earth[- ]?fill|embankment|levees?|piping|puddled|(?:an?|big|old) earth dam|hill of earth|dams? (?:made |built )?of (?:earth|soil|dirt))\b/i,
      actions: {
        core: { re: /\bcalled the core\b|\b(?:clay|silt) core\b|\bcore (?:is|was) made of\b|\b(?:waterproof|clay|puddled) core\b|\bcore in the middle\b|\bpuddled\b/i, say: "The core stops the water", focus: [800, 480, 1.25] },
        outlet: { re: /\b(?:iron|discharge|outlet|cast iron) pipes?\b[^.]{0,80}\b(?:lower|drain|empty|let)\b|\blet the operators lower the lake\b/i, say: "Pipes can lower the lake", focus: [800, 610, 1.3] },
        noOutlet: { re: /\b(?:pulled|took|tore|stripped) out the (?:\w+ ){0,3}pipes\b|\bpipes were (?:never replaced|removed|sold|gone)\b|\bremoved (?:the )?pipes\b|\bremoved the (?:\w+ ){0,3}pipes\b|\b(?:did not|never) replace(?:d)? the (?:\w+ )?pipes\b|\bwith no pipes\b/i, neg: true, say: "The pipes are taken out", focus: [800, 610, 1.35] },
        lowSpot: { re: /\bsag in the (?:cent(?:er|re)|middle)\b|\bsagging middle\b|\blowered the dam\b|\bdam was cut down\b|\bcrest was (?:lowered|cut down)\b|\blowered the (?:top|crest) of the dam\b|\bfoot taken off the crest\b|\bdam (?:itself )?began to sag\b/i, say: "The top is lower now", focus: [800, 340, 1.5] },
        wetFace: { re: /\bwet spot (?:appeared|formed|showed)\b/i, say: "A wet spot on the face", focus: [1120, 560, 1.6] },
        crackIn: { re: /\btiny crack\b|\bcracked and permeable\b|\b(?:highly|badly|heavily) (?:fissured|cracked|fractured)\b|\bfinds? (?:a|its|one) (?:way|path) through\b|\bleak (?:had |has )?(?:appeared|opened|started|began)\b|\b(?:new|second|first|small) leak\b|\bwater seeping through the (?:face|dam|body)\b/i, say: "Water finds a crack", focus: [640, 580, 1.6] },
        pipe: { re: /\bcarr(?:y|ies|ied|ying) (?:the )?(?:soil|earth|dirt)(?: grains?)? away\b|\bcalled piping\b|\berod(?:ed|es|ing) (?:it |the dam )?from the inside\b|\bthrough (?:and around )?the dam, and eroded\b|\b(?:carr(?:y|ies|ied)|wash(?:es|ed)|took|takes) (?:away )?(?:the )?(?:material|dam|embankment|soil|grains?)(?: away)?\b|\b(?:was|is|were) eroding\b|\binternal erosion\b|\btunnel (?:about |some )?\w+ feet\b/i, say: "It carries soil away", focus: [820, 590, 1.6] },
        grow: { re: /\b(?:tunnel|hole|pipe|leak) (?:grows|grew|widens|widened|gets? bigger|got bigger)\b|\berosion speeds up\b|\bhole (?:started |began |kept |was )?(?:growing|grew|grows)\b|\btrickle becomes\b/i, say: "The tunnel grows", focus: [860, 590, 1.5] },
        muddy: { re: /\bmuddy (?:leak|water|stream|spring)\b|\bsoil is leaving the dam\b/i, say: "Muddy water comes out", focus: [1200, 610, 1.6] },
        plug: { re: /\bpush(?:ed|ing)? rock into (?!the whirlpool)|\bbulldozers were sent\b/i, say: "Bulldozers push rock in", focus: [1200, 590, 1.5] },
        whirl: { re: /\bwhirlpool\b|\bdraining straight into the dam\b/i, say: "The lake drains into the hole", focus: [560, 420, 1.45] },
        rise: { re: /\b(?:lake|water|reservoir)(?: level)? (?:rises|rose|was rising|kept rising|climbed|climbs)\b|\b(?:lake|water|reservoir) (?:was |is |had |kept )?(?:still )?(?:rising|risen|filled faster)\b|\balmost at the top of the dam\b|\blake behind the dam was rising\b/i, say: "The water rises", focus: [600, 330, 1.3] },
        over: { re: /\b(?:flows?|flowed|ran|runs|pours?|poured|spill(?:s|ed)?|went) over (?:it|the (?:top|crest|dam))\b|(?<!would have been )\bovertopp(?:ed|ing)\b|\b(?:water|lake) (?:was |had been |is )?(?:going|running|flowing|pouring) over the (?:top|middle|breast|crest|dam|sagging middle|center)\b|\bgoes over the lowest point\b|\bpours over the lowest point\b/i, say: "Water runs over the top", focus: [900, 380, 1.35] },
        cut: { re: /\bcuts? (?:the |into the )?(?:soil|earth|face)(?: away)?\b|\b(?:washed|washes|wore|ate) away the (?:soil|earth|face|back)\b|\bcutting into the (?:cent(?:er|re)|middle|dam|crest)\b|\bstripping away the\b|\beach foot it cut\b/i, say: "It cuts the soil away", focus: [980, 440, 1.4] },
        sag: { re: /\bcrest (?:of the dam )?(?:sagged|sank|dropped|collapsed|slumped)\b/i, fail: true, say: "The crest sinks", focus: [800, 380, 1.35] },
        breach: { re: /\bthrough the (?:breach|gap|break)\b|\b(?:the|earth|whole) dam (?:gave way|failed|broke|burst|disintegrated|was gone)\b|\bdam wall disintegrated\b|\b(?:cent(?:er|re)|middle|rest) of the (?:\w+ ){0,3}dam gave way\b|\breservoir broke through\b|\bthrough the gap\b/i, fail: true, say: "The dam gives way", focus: [860, 480, 1.0] },
      },
      svg: () => `<defs>${grain("soil")}<linearGradient id="mud" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#a9784a"/><stop offset="1" stop-color="#5e3d22"/></linearGradient></defs>${sky}${hills}<path id="lake" fill="url(#water)"/><rect y="680" width="${W}" height="220" fill="url(#strata)"/><path d="M0 680H1600" stroke="#b0916f" stroke-width="5"/>
<path id="flood" fill="url(#mud)"/><path id="body" fill="url(#soil)"/><path id="bodyE" fill="none" stroke="#e7d3ae" stroke-width="5" stroke-linejoin="round"/><path id="core" fill="#4d3a2c" stroke="#d8bd92" stroke-width="3"/>
<g fill="none" stroke-linecap="round"><path id="crk" pathLength="1" d="M474 582C560 566 620 604 700 590" stroke="#8fe6ff" stroke-width="7"/><path id="pipeE" pathLength="1" d="M474 582C600 556 700 612 820 598S1060 640 1236 626" stroke="#2c1c10"/><path id="pipeW" pathLength="1" d="M474 582C600 556 700 612 820 598S1060 640 1236 626" stroke="#4cc3e6"/><path id="pipeF" d="M474 582C600 556 700 612 820 598S1060 640 1236 626" stroke="#e7c79a" stroke-width="6" stroke-dasharray="5 34"/></g>
<g id="outP"><path d="M560 652H1240" stroke="#1d2a33" stroke-width="30"/><path d="M560 652H1240" stroke="#8395a1" stroke-width="20"/></g><path id="outF" d="M540 652H1330" stroke="#8fe6ff" stroke-width="7" stroke-dasharray="26 20"/><path id="oldTop" d="M700 300H870" stroke="${C.amber}" stroke-width="6" stroke-dasharray="16 11"/><path id="whl" fill="none" stroke="#dff8ff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
<path id="wetF" d="M1085 500Q1130 492 1160 556T1236 640Q1180 664 1130 610T1085 500Z" fill="#2b4f5e" stroke="#8fe6ff" stroke-width="4"/><path id="mudO" d="M1222 612Q1300 628 1352 680H1600V712H1240Z" fill="url(#mud)"/><path id="sheet" fill="none" stroke="#5cc8e8" stroke-width="20" stroke-linejoin="round" stroke-linecap="round"/><g id="foam" stroke="#e6fbff" stroke-width="6" stroke-linecap="round"/><g id="plg"/>
${label("lW", 290, 480, "Reservoir")}${label("lK", 800, 740, "Core", "middle")}${label("lM", 1290, 585, "Muddy water")}${label("lT", 890, 300, "Old height")}`,
      draw: `
const br=P('breach',4),sg=Math.max(P('sag',2.2),br),ov=P('over',2),ct=Math.max(P('cut',5),ov*.18),ri=Math.max(P('rise',4),ov),gr=P('grow',5),pp=Math.max(P('pipe',4),gr,P('whirl',2));
const lo=P('lowSpot',2.5)*(1-br),cy=300+34*lo+70*sg*(1-br)+330*br,nx=mix(860,770,ct),my=mix(490,560,ct),mx=mix(1080,960,ct),ex=1300;
const body='M380 680L'+mix(730,560,br)+' '+cy+'L'+mix(nx,900,br)+' '+(cy+(ct*26)+20*br)+'L'+mix(mx,1090,br)+' '+mix(my,655,br)+'L'+ex+' 680Z';X('body',{d:body});X('bodyE',{d:body});
const lv0=mix(372,292,ri),lvl=mix(Math.max(lv0,cy+6-16*ov),600,br);X('lake',{d:surf(-20,mix(735,1000,br),lvl,684,t)});O('lW',1);
O('core',Math.max(P('core',1.2),.35)*(1-br));X('core',{d:'M'+mix(748,770,ct)+' '+(cy+14)+'H'+mix(846,790,ct)+'L896 680H700Z'});O('lK',P('core',1)*(1-br));
const ck=Math.max(P('crackIn',2.4),pp);X('crk',{'stroke-dasharray':ck+' 2'});O('crk',(1-pp)*(ck>0?1:0));
const pw=(12+16*pp+44*gr+5*Math.sin(t*2)*gr)*(1-br);for(const [id,w] of [['pipeE',pw+14],['pipeW',pw]]){X(id,{'stroke-width':Math.max(1,w),'stroke-dasharray':pp+' 2'});O(id,pp>0?1-br:0);}
X('pipeF',{'stroke-dashoffset':-t*120});O('pipeF',(pp>.95?1:0)*(1-br));
const ot=P('outlet',1.6),no=P('noOutlet',2);X('outP',{transform:'translate('+(no*420)+' 0)'});O('outP',Math.max(ot,no>0?1:0)*(1-no)*(1-br));O('outF',ot*(no>0?0:1)*(1-br));X('outF',{'stroke-dashoffset':-t*150});O('oldTop',lo*(1-ov)*(1-br));O('lT',lo*(1-ov)*(1-br));
const wh=P('whirl',2)*(1-br);O('whl',wh);let wd='';if(wh>0)for(let k=0;k<7;k++){const q=k/6,rx=86*Math.pow(1-q,1.6)+7,ry=rx*.2,x=560+6*Math.sin(t*2+k*.7),y=lvl+4+q*150;wd+='M'+(x-rx)+' '+y+'a'+rx+' '+ry+' 0 1 0 '+(2*rx)+' 0a'+rx+' '+ry+' 0 1 0 '+(-2*rx)+' 0';}X('whl',{'stroke-dasharray':'60 16','stroke-dashoffset':-t*170});X('whl',{d:wd||'M0 0'});
const md=Math.max(P('muddy',2),pp>.95?Math.min(1,P('pipe',7)):0)*(1-br);O('mudO',md);O('lM',P('muddy',1)*(1-br));
const sh=ov*(1-br);X('sheet',{d:'M690 '+(lvl+4)+'L'+nx+' '+(cy+ct*26-8)+'L'+mx+' '+(my-8)+'L'+ex+' 674H1620','stroke-width':14+8*Math.sin(t*5)*.3+10*ct});O('sheet',sh);O('wetF',P('wetFace',1.6)*(1-br)*(1-P('cut',1)));const pg=P('plug',1)*(1-br);let pk='';if(pg>0)for(let i=0;i<18;i++){const q=(t*.5+i*.618)%1,x=1130+q*150+(i%3)*12,y=mix(520,700,q*q)+(i%4)*5;pk+='<path d="M'+x+' '+y+'l14 -15 20 5 6 19 -17 12 -20 -5z" fill="'+(i%3?'#9aa6ab':'#6f7a80')+'" stroke="#26343f" stroke-width="3" opacity="'+(pg*Math.min(1,(1-q)*3)).toFixed(2)+'"/>';}document.getElementById('plg').innerHTML=pk;
X('flood',{d:'M'+mix(900,760,br)+' '+(cy-10)+'Q1100 '+mix(690,cy+10,br)+' 1300 '+mix(690,600,br)+'T1620 '+mix(690,610,br)+'V720H700Z'});O('flood',br);
let h='';if(sh>.1||br>.1)for(let i=0;i<22;i++){const q=(t*.55+i*.137)%1,x=mix(br>.1?760:nx,1560,q),y=br>.1?mix(cy,640,Math.min(1,q*1.6)):x<mx?mix(cy+ct*26,my,(x-nx)/(mx-nx)):Math.min(672,mix(my,672,(x-mx)/(ex-mx)));h+='<path d="M'+x+' '+(y-(i%3)*9)+'l24 9" opacity="'+(.8*Math.sin(q*3.14)).toFixed(2)+'"/>';}document.getElementById('foam').innerHTML=h;`,
    },
    // A suspension bridge that hangs from chains of steel bars: two bars a link, one pin, no spare.
    chainBridge: {
      title: "How the chain held", about: /\b(?:chains?|eyebars?|bridge)\b/i, film: /\beyebars?\b/i,
      actions: {
        chain: { re: /\bhung from chains\b|\bhangs? from (?:a |two )?chains?\b|\bchains? (?:hung|ran|run) (?:in|from|up)\b|\bbuild a chain\b/i, say: "The road hangs from chains", focus: [800, 430, 1.0] },
        eyebar: { re: /\bcalled an? eyebar\b|\blong steel bars?\b[^.]{0,40}\bhole\b|\ban eyebar is\b|\bmade of eyebars\b|\bsteel bar with a (?:round )?hole\b/i, say: "Each link is an eyebar", focus: [640, 380, 1.7] },
        pin: { re: /\bjoined (?:with|by) (?:big |large )?(?:steel )?pins?\b|\bheld (?:together )?by (?:a |one )?(?:steel )?pins?\b|\bpush(?:ed)? a (?:\w+ )?(?:steel )?pin through\b|\bpins? that joined\b|\bsat on its pin\b/i, say: "Pins join the bars", focus: [800, 392, 2.3] },
        two: { re: /\b(?:only )?two (?:eye)?bars\b|\bfewer bars\b|\btwo eyebars\b/i, say: "Only two bars a link", focus: [800, 392, 1.9] },
        crack: { re: /\b(?:small|tiny) crack\b|\bcrack\b[^.]{0,24}\b(?:formed|had formed|started|began)\b|\btiny (?:flaw|crack)s?\b|\bcrack smaller than\b/i, say: "A small crack starts", focus: [800, 400, 2.6] },
        growCrack: { re: /\b(?:grown|grew|growing)\b[^.]{0,20}\b(?:corrosion|crack)\b|\bstress corrosion\b|\bcrack (?:grew|grows)\b/i, say: "Corrosion makes it grow", focus: [800, 400, 2.6] },
        snap: { re: /\b(?:eyebar|link|bar)\b[^.]{0,20}\b(?:broke|snapped|failed|fractured)\b(?!,? all)|\bbar (?:broke|breaks|snaps)\b|\bcrack ran (?:through|across)\b/i, fail: true, say: "The bar snaps", focus: [800, 400, 2.3] },
        shift: { re: /\b(?:all )?(?:of )?the load (?:would )?shift(?:s|ed)?\b|\bload (?:moved|went) to the other\b|\bsuddenly carrying everything\b|\bother (?:bar )?could not carry the load\b|\bcarr(?:y|ied|ying) the (?:whole|full|entire) load\b/i, fail: true, say: "The other bar takes it all", focus: [820, 392, 1.9] },
        slip: { re: /\bslipped off (?:its|the) pin\b|\bslipped off the end of\b|\bslid off (?:its|the) pin\b/i, fail: true, say: "It slips off the pin", focus: [820, 400, 1.9] },
        severed: { re: /\bchain (?:was severed|broke|parted|was gone|came apart)\b|\bone of the chains broke\b|\bchain had broken\b|\bwhole chain would fail\b|\bchain failed\b/i, fail: true, say: "The chain is cut", focus: [800, 430, 1.15] },
        falls: { re: /\b(?:bridge|deck|road(?:way)?|span) (?:fell|collapsed|dropped|went down)\b|\bcollapse was inevitable\b|\bfolded into the river\b|\bpulled the (?:roadway|deck|road) down\b|\bbridge (?:would|will) fall\b/i, fail: true, say: "The bridge falls", focus: [800, 480, 1.0] },
      },
      svg: () => {
        const X = [180, 490, 800, 1110, 1420], Y = [170, 325, 392, 325, 170];
        const link = (/** @type {number} */ i) => { const back = i === 2 ? "bkB" : "", front = i === 2 ? "frB" : ""; const d = (/** @type {number} */ o) => `M${X[i]} ${Y[i] + o}L${X[i + 1]} ${Y[i + 1] + o}`; return `${steel(d(-13), 15, back)}${steel(d(13), 15, front)}`; };
        const half = (/** @type {number[]} */ links, /** @type {number[]} */ hang) => `${hang.map((x) => { const i = X.findIndex((a, k) => x >= a && x <= X[k + 1]), y = Y[i] + (Y[i + 1] - Y[i]) * (x - X[i]) / (X[i + 1] - X[i]); return `<path class="hg" d="M${x} ${y + 10}V640" stroke="#8ea2af" stroke-width="7"/>`; }).join("")}${links.map(link).join("")}`;
        const pin = (/** @type {number} */ i, id = "") => `<g${id ? ` id="${id}"` : ""}><circle cx="${X[i]}" cy="${Y[i]}" r="33" fill="#a9bac5" stroke="#26343f" stroke-width="5"/><circle cx="${X[i]}" cy="${Y[i]}" r="15" fill="#5b6b77" stroke="#1c2730" stroke-width="4"/></g>`;
        return `${sky}${hills}<rect y="800" width="${W}" height="100" fill="url(#water)"/><path d="M0 700H150V900H0ZM1600 700H1450V900H1600Z" fill="url(#strata)"/>
<g id="twL"><path d="M150 900V150H210V900Z" fill="url(#steel)" stroke="#26343f" stroke-width="4"/></g><g id="twR"><path d="M1390 900V150H1450V900Z" fill="url(#steel)" stroke="#26343f" stroke-width="4"/></g>${steel("M-20 420L180 170", 18)}${steel("M1620 420L1420 170", 18)}
<g id="dkL"><path d="M0 640H800V676H0Z" fill="url(#steel)" stroke="#26343f" stroke-width="4"/>${[330, 560].map((x) => `<g transform="translate(${x} 640)"><path d="M0 -8v-26l14 -18h38l16 18h12v26z" fill="#d9a441"/><circle cx="18" cy="-8" r="9" fill="#14202a"/><circle cx="62" cy="-8" r="9" fill="#14202a"/></g>`).join("")}</g><g id="dkR"><path d="M800 640H1600V676H800Z" fill="url(#steel)" stroke="#26343f" stroke-width="4"/>${[960, 1190].map((x) => `<g transform="translate(${x} 640)"><path d="M0 -8v-26l14 -18h38l16 18h12v26z" fill="#7fb7cf"/><circle cx="18" cy="-8" r="9" fill="#14202a"/><circle cx="62" cy="-8" r="9" fill="#14202a"/></g>`).join("")}</g>
<g id="chL">${half([0, 1], [335, 490, 645])}${pin(0)}${pin(1)}</g><g id="chR">${half([2, 3], [955, 1110, 1265])}${pin(4)}${pin(3)}</g><path id="hgM" d="M800 402V640" stroke="#8ea2af" stroke-width="7"/>${pin(2, "pinM")}
<g id="ck" fill="none" stroke="${C.red}" stroke-width="5" stroke-linejoin="round"><path id="ckA" pathLength="1" d="M806 408l6 7 -3 6 7 7"/></g><path id="gap" d="M806 398l14 10 -8 8 12 14" stroke="#0c1b28" stroke-width="13" fill="none"/>
<g id="ar" stroke="${C.amber}" stroke-width="13"><path d="M700 470H600" marker-end="url(#tipA)"/><path d="M900 470H1000" marker-end="url(#tipA)"/></g><g id="ring" fill="none" stroke="${C.amber}" stroke-width="6"><circle cx="800" cy="392" r="46"/></g>
${label("lE", 640, 300, "Eyebar", "middle")}${label("lP", 800, 318, "Pin", "middle")}`;
      },
      draw: `
const sv=Math.max(P('severed',2.6),P('falls',2)),fl=Math.max(P('falls',4),0),sn=cue('snap')?P('snap',.5):(cue('shift')&&!G('shift'))||(cue('slip')&&!G('slip'))?1:0,sh=P('shift',1.2),sl=Math.max(P('slip',1.6),sv);
O('lE',P('eyebar',1)*(1-P('pin',1)));O('lP',P('pin',1)*(1-P('crack',1)));O('ring',Math.max(P('pin',.8)*(1-P('two',.8)),0)*(.7+.3*Math.sin(t*4)));
const ck=Math.max(P('crack',2)*.5,P('growCrack',4),sn);X('ckA',{'stroke-dasharray':ck+' 2','stroke-width':4+3*ck});O('ck',(ck>0?1:0)*(1-sv));O('gap',sn*(1-sv));
X('frB',{transform:'translate('+(sn*13)+' '+(sn*7+sv*30)+') rotate('+(sn*2+sv*8)+' 1110 338)'});
X('bkB',{transform:'translate('+(sl*36+(sh>0&&!sl?1.6*Math.sin(t*26):0))+' '+(sl*10)+') rotate('+(sl*4)+' 1110 312)'});const bk=$('#bkB');if(bk)bk.style.filter=sh>0&&sv<.3?'sepia(1) saturate(6) hue-rotate(-28deg)':'';
O('ar',Math.max(P('two',1),sh)*(1-sv)*(.75+.25*Math.sin(t*4)));
const a=sv*sv;X('chL',{transform:'rotate('+(a*34)+' 180 170)'});X('chR',{transform:'rotate('+(-a*34)+' 1420 170)'});$$('.hg').forEach((e)=>{e.style.opacity=String(1-Math.min(1,a*1.8));});O('hgM',1-a);X('pinM',{transform:'translate(0 '+(a*330)+')'});
const f=Math.max(a*.45,fl);X('dkL',{transform:'translate('+(f*20)+' '+(f*f*110)+') rotate('+(f*11)+' 0 660)'});X('dkR',{transform:'translate('+(-f*20)+' '+(f*f*110)+') rotate('+(-f*11)+' 1600 660)'});
X('twL',{transform:'rotate('+(-fl*5)+' 180 900)'});X('twR',{transform:'rotate('+(fl*5)+' 1420 900)'});`,
    },
    // Two walkways on steel rods: one rod for both, or the lower one hung from the upper.
    hungWalkway: {
      title: "What held the walkways", about: /\b(?:walkways?|rods?)\b/i, film: /\bwalkways?\b/i,
      actions: {
        holds: { re: /\brod holds the load\b|\brods drop from the (?:roof|ceiling)\b|\brods held them up\b|\bhang(?:s|ing)? a load\b|\bwalkways? (?:hung|hanging) from\b(?! the (?:fourth|upper))/i, say: "Rods hold the walkways", focus: [800, 430, 1.0] },
        through: { re: /\brods? (?:pass|run|go)(?:es)? through\b[^.]{0,20}\b(?:beams?|crossbeams?|holes?)\b/i, say: "Rods pass through the beams", focus: [560, 390, 2.0] },
        nut: { re: /\bnut and (?:a )?washer (?:hold|held|holds)\b|\bnut (?:under|below|beneath)\b|\bwith its own nut\b/i, say: "A nut holds each one", focus: [540, 400, 2.0] },
        oneRod: { re: /\brods carried the\b[^.]{0,40}\bdirectly from the roof\b|\bone long rod\b|\bone continuous piece\b|\bone hanger rod at each\b|\brod began at the roof\b|\bsingle (?:continuous |long )?rod\b|\bsame rod\b/i, say: "One rod carries both", focus: [620, 430, 1.25] },
        twoRods: { re: /\bsix rods became twelve\b|\btwo (?:separate )?sets of rods\b|\bsecond set of rods\b|\btwo (?:shorter|separate) rods\b/i, say: "Now two rods, not one", focus: [600, 400, 1.7] },
        upSet: { re: /\b(?:one|first) set (?:would )?r[ua]ns? from the (?:roof|ceiling)\b/i, say: "One set holds the upper walkway", focus: [620, 300, 1.35] },
        lowSet: { re: /\bsecond set (?:would )?r[ua]ns? from\b/i, say: "The other starts at the upper beam", focus: [660, 500, 1.35] },
        hangsOn: { re: /\bwalkway hung from the (?:fourth|upper)\b/i, say: "The lower hangs on the upper", focus: [700, 470, 1.2] },
        doubled: { re: /\bload\b[^.]{0,30}\bdoubled\b|\bdoubled (?:the )?load\b|\b(?:hold|carry) both walkways\b|\bload on the\b[^.]{0,60}\bdoubled\b/i, say: "One beam carries both", focus: [600, 390, 1.8] },
        loads: { re: /\bas the load grew\b|\bloaded (?:them |it )?until\b/i, say: "The load grows", focus: [640, 440, 1.6] },
        bends: { re: /\bbeam (?:bent|bends|bowed)\b|\bnut and washer\b[^.]{0,20}\bpushed up under\b/i, say: "The nut pushes into the beam", focus: [560, 390, 2.4] },
        weld: { re: /\bchannels? welded\b|\bchannels\b[^.]{0,60}\bwelded\b|\bat the welded seam\b|\bcut through the weld\b|\bbox beams?\b[^.]{0,40}\bwelded\b|\bweakest spot in the beam\b/i, say: "The rod sits on a weld", focus: [560, 380, 2.4] },
        crowd: { re: /\bpeople (?:stood|were standing|gathered|crowded|danced) on\b|\bpeople (?:were )?(?:on|watching from) the (?:\w+ )?walkways?\b/i, say: "The crowd adds weight", focus: [800, 430, 1.05] },
        split: { re: /\bnut (?:pulling|pulled|slipped|tore) through\b|\brod pulled through\b|\bseam split open\b|\bbox beam split\b|\bsplit along the seam\b/i, fail: true, say: "The nut pulls through", focus: [560, 390, 2.4] },
        drops: { re: /\bwalkway (?:dropped|sank)\b/i, fail: true, say: "The upper walkway drops", focus: [800, 430, 1.1] },
        falls: { re: /\bfell onto the\b[^.]{0,24}\bwalkway\b|\bwalkways (?:fell|collapsed|crashed)\b|\bcrashed to the (?:lobby )?floor\b/i, fail: true, say: "Both walkways fall", focus: [800, 500, 1.0] },
      },
      svg: () => {
        const deck = (/** @type {string} */ id, /** @type {number} */ y) => `<g id="${id}"><path d="M430 ${y - 26}H1170V${y}H430Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/><g><path d="M470 ${y}H1130V${y + 50}H470Z" fill="url(#steel)" stroke="#1d2a34" stroke-width="4"/><path d="M470 ${y + 25}H1130" stroke="#1d2a34" stroke-width="3" stroke-dasharray="${id === "d4" ? "none" : "none"}"/></g><path d="M440 ${y - 26}V${y - 92}H1160V${y - 26}" fill="none" stroke="#7fa3b8" stroke-width="5" opacity=".7"/></g>`;
        const crowd = (/** @type {string} */ id, /** @type {number} */ y) => `<g id="${id}">${[650, 700, 745, 800, 850, 905, 955].map((x, i) => person(x, y - 26, .9 + (i % 3) * .08)).join("")}</g>`;
        const nut = (/** @type {string} */ id, /** @type {number} */ x, /** @type {number} */ y) => `<g id="${id}"><path d="M${x - 24} ${y}h48v9h-48zM${x - 16} ${y + 9}h32v18h-32z" fill="${C.amber}" stroke="#2b1f08" stroke-width="3"/></g>`;
        return `<rect width="${W}" height="${H}" fill="#0e2233"/><path d="M0 0H1600V80H0Z" fill="url(#conc)"/><path d="M0 80H1600" stroke="#eef3f1" stroke-width="4"/><g opacity=".22" stroke="#6fa0b8" stroke-width="3">${[200, 400, 1200, 1400].map((x) => `<path d="M${x} 80V860"/>`).join("")}</g><path d="M0 860H1600V900H0Z" fill="#3c4c58"/>
<g id="old">${steel("M540 80V690", 12)}${steel("M1060 80V690", 12)}</g><g id="newU">${steel("M540 80V424", 12)}${steel("M1060 80V424", 12)}</g><g id="newL">${steel("M620 340V690", 12)}${steel("M980 340V690", 12)}</g>
<g id="g2">${deck("d2", 610)}${crowd("c2", 610)}${nut("n2a", 540, 660)}${nut("n2b", 1060, 660)}${nut("n2c", 620, 660)}${nut("n2d", 980, 660)}</g><g id="g4">${deck("d4", 360)}${crowd("c4", 360)}</g><g id="nU">${nut("n4a", 540, 410)}${nut("n4b", 1060, 410)}</g><g id="nT">${nut("n4c", 620, 318)}${nut("n4d", 980, 318)}</g>
<g id="weld" fill="none" stroke="${C.red}" stroke-width="7"><path d="M480 385H610"/><circle cx="540" cy="385" r="40"/></g><path id="bend" d="M478 412Q540 366 602 412Z" fill="#0b1722" stroke="${C.red}" stroke-width="5"/><g id="setU" fill="none" stroke="${C.amber}" stroke-width="7"><path d="M518 86V420H562V86M1038 86V420H1082V86" stroke-dasharray="18 10"/></g><g id="setL" fill="none" stroke="${C.red}" stroke-width="7"><path d="M598 306V690H642V306ZM958 306V690H1002V306Z" stroke-dasharray="18 10"/></g><g id="thr" fill="none" stroke="${C.amber}" stroke-width="7"><ellipse cx="540" cy="385" rx="34" ry="42"/><ellipse cx="1060" cy="385" rx="34" ry="42"/></g><path id="tear" d="M512 412L522 384 508 366 540 356 570 368 558 386 568 412Z" fill="#0b1722" stroke="${C.red}" stroke-width="5"/>
<g id="a1" stroke="${C.amber}" stroke-width="18"><path d="M700 470V540" marker-end="url(#tipA)"/></g><g id="a2" stroke="${C.red}" stroke-width="18"><path d="M760 470V540" marker-end="url(#tipR)"/></g>
${label("l4", 1200, 370, "Upper walkway")}${label("l2", 1200, 620, "Lower walkway")}`;
      },
      draw: `
const nw=Math.max(P('twoRods',1.6),P('doubled',.6),P('split',.1),P('bends',.1),P('loads',.1),P('upSet',.6),P('lowSet',.6),P('hangsOn',.8)),fa=P('falls',1.7),dr=Math.max(P('drops',1),P('split',1.4)*.4)*(1-fa),q=fa*fa;
O('old',1-nw);O('newU',nw);O('newL',nw*(1-fa));for(const id of ['n2a','n2b'])O(id,1-nw);for(const id of ['n2c','n2d'])O(id,nw);O('nT',nw);
const y4=dr*46+q*232+8*P('crowd',2)*Math.sin(t*2)*.2,y2=dr*46+q*190;X('g4',{transform:'translate(0 '+y4+') rotate('+(fa*(1-fa)*7)+' 1060 360)'});X('g2',{transform:'translate(0 '+y2+') rotate('+(fa*(1-fa)*-5)+' 540 610)'});X('nT',{transform:'translate(0 '+y4+')'});X('newL',{transform:'translate(0 '+y4+')'});
O('nU',Math.max(P('nut',.6),nw,P('oneRod',.6),.6));
O('c4',P('crowd',1.6)*(1-fa));O('c2',P('crowd',1.6)*(1-fa));O('weld',P('weld',1)*(.65+.35*Math.sin(t*4))*(1-P('split',.6)));O('tear',P('split',.7)*(1-fa));O('bend',P('bends',1.6)*(1-P('split',.5))*(1-fa));O('setU',P('upSet',1)*(1-P('lowSet',.6)));O('setL',Math.max(P('lowSet',1),P('hangsOn',1))*(1-Math.max(P('doubled',.6),fa,dr)));O('thr',P('through',1)*(1-Math.max(P('nut',.6),nw,P('weld',.6)))*(.75+.25*Math.sin(t*4)));X('tear',{transform:'translate(0 '+y4+')'});
const p1=Math.max(P('holds',1),P('oneRod',1),P('doubled',.8),P('loads',1))*(1-dr)*(1-fa);O('a1',p1);O('a2',P('doubled',1.4)*(1-fa));const b='translate(0 '+(7*Math.sin(t*3.2))+')';X('a1',{transform:b});X('a2',{transform:b});
O('l4',1-Math.max(dr,fa));O('l2',1-Math.max(dr,fa));`,
    },
    // A tall steel tank cut open: the load on its wall, the crack near its foot, the wall that opens.
    tankWall: {
      title: "Inside the tank", about: /\btanks?\b/i, film: /\b(?:steel|storage|giant|molasses|oil|water|fuel|the) tank\b/i,
      facts: (/** @type {string} */ whole) => ({ fluid: /\bmolasses\b/i.test(whole) ? ["#8a4a1c", "#3b1a08", "Molasses"] : /\b(?:oil|gasoline|petroleum|fuel) tank\b/i.test(whole) ? ["#5a4a2c", "#1d170d", "Fuel"] : ["#4cc3e6", "#0d3f60", "Water"] }),
      actions: {
        fill: { re: /\btank (?:was|is|had been|being) (?:completely |nearly )?(?:full|filled)\b|\bfull tank\b|\beach time it filled\b|\bfresh load of\b|\btank full of\b|\btank filled\b|\bfill(?:ing)? (?:the|its|that) tanks?\b/i, say: "The tank fills", focus: [800, 480, 1.0] },
        press: { re: /\bpress(?:es|ed|ure)\b[^.]{0,24}\b(?:walls?|sides?|outward|bottom)\b|\b(?:denser|heavier) than water\b|\benormous amount of stored energy\b|\bpush(?:es|ed|ing)? (?:on|against|out on) (?:its|the) (?:walls?|sides?)\b|\bpushes outward\b|\bmuch heavier than water\b/i, say: "It pushes on the wall", focus: [700, 600, 1.3] },
        thin: { re: /\b(?:walls?|steel|plates?)\b[^.]{0,20}\b(?:too thin|thinner than)\b/i, say: "The wall is too thin", focus: [500, 600, 1.8] },
        leaks: { re: /\btank\b[^.]{0,50}\bleaked\b|\bit leaked\b|\bleaked (?:so )?badly\b|\bdripped out\b|\boozed (?:from|out|through)\b|\bfrom the seams\b|\bdripping (?:syrup|molasses|oil)\b/i, say: "It leaks at the seams", focus: [1040, 540, 1.5] },
        gas: { re: /\bcarbon dioxide\b|\bgas (?:built|collected|gathered)\b|\badded pressure\b|\bgiving off gas\b|\bferment(?:ed|ing|ation)?\b/i, say: "Gas adds pressure", focus: [800, 260, 1.4] },
        crack: { re: /\b(?:fatigue|tiny|small) cracks?\b|\bcrack may have grown\b|\bcrack (?:grew|started|began)\b/i, say: "A crack grows near the base", focus: [1080, 650, 2.0] },
        rivets: { re: /\brivets (?:shooting|shot|popped|popping|flew|burst)\b/i, fail: true, say: "The rivets shoot out", focus: [1080, 520, 1.5] },
        burst: { re: /\btank (?:burst|split open|ruptured|exploded|gave way|broke open|collapsed|failed)\b/i, fail: true, say: "The wall opens", focus: [960, 520, 1.1] },
        wave: { re: /\bwave (?:of|was)\b|\brushed into the streets?\b|\bflooded the street/i, fail: true, say: "It rushes out as a wave", focus: [1050, 580, 1.1] },
      },
      svg: (/** @type {any} */ d) => { const [a, b, name] = d.fluid ?? ["#4cc3e6", "#0d3f60", "Water"]; const seams = [250, 340, 430, 520, 610, 700]; return `<defs><linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>${sky}<path d="M0 520h90v-70h120v40h90v-90h80v370H0ZM1230 770V470h110v-60h90v90h170v270Z" fill="#143248"/><rect y="770" width="${W}" height="130" fill="#26333d"/><path d="M0 770H1600" stroke="#8397a5" stroke-width="5"/>
<path d="M480 180H1120V770H480Z" fill="#0a1a27"/><path id="liq" fill="url(#fl)"/><g id="bub" fill="#f5e6c8" opacity=".5"/><path id="wav" fill="url(#fl)"/>
<path d="M455 180Q800 90 1145 180" fill="none" stroke="#9fb1bd" stroke-width="16"/><path id="wl" d="M470 180V770" stroke="#9fb1bd" stroke-width="24"/><g id="wr"><path d="M1130 180V770" stroke="#9fb1bd" stroke-width="24"/><path d="M1130 180V770" stroke="#e8f0f4" stroke-width="4"/>${seams.map((y) => `<path d="M1112 ${y}h36" stroke="#26343f" stroke-width="5"/><circle cx="1130" cy="${y - 14}" r="6" fill="#33424d"/><circle cx="1130" cy="${y + 14}" r="6" fill="#33424d"/>`).join("")}</g>${seams.map((y) => `<path d="M452 ${y}h36" stroke="#26343f" stroke-width="5"/><circle cx="470" cy="${y - 14}" r="6" fill="#33424d"/><circle cx="470" cy="${y + 14}" r="6" fill="#33424d"/>`).join("")}<path d="M440 776H1160" stroke="#6c7f8c" stroke-width="16"/>
<g id="prs" stroke="${C.amber}" stroke-width="15">${[300, 400, 500, 600, 700].map((y, i) => `<path class="pr" data-y="${y}" data-l="${50 + i * 34}" marker-end="url(#tipA)"/><path class="pl" data-y="${y}" data-l="${50 + i * 34}" marker-end="url(#tipA)"/>`).join("")}</g>
<g id="lk" stroke="${a}" stroke-width="9" stroke-linecap="round" fill="none"/><path id="ckT" pathLength="1" d="M1118 700l22 -18 -20 -22 24 -26 -22 -24 18 -30" stroke="${C.red}" stroke-width="8" fill="none"/><path id="tn" d="M440 600h-60M500 600h60" stroke="${C.red}" stroke-width="9" marker-start="none"/><g id="rv" fill="#e8f0f4" stroke="#26343f" stroke-width="2"/>
${label("lF", 800, 640, name, "middle")}`; },
      draw: `
const bu=Math.max(P('burst',1.6),P('wave',.8)),wa=Math.max(P('wave',4),P('burst',5)*.7),lv=mix(mix(cue('fill')?560:250,215,cue('fill')?P('fill',5):1),640,wa);
X('liq',{d:surf(482,1118,lv,768,t)});
const pr=P('press',1.4)*(1-bu);$$('.pr').forEach((e,i)=>{const y=+e.dataset.y,L=+e.dataset.l*pr*(.93+.07*Math.sin(t*3+i));e.setAttribute('d','M'+(1096-L)+' '+y+'H1096');e.style.opacity=String(y>lv+10?pr:0);});$$('.pl').forEach((e,i)=>{const y=+e.dataset.y,L=+e.dataset.l*pr*(.93+.07*Math.sin(t*3+i));e.setAttribute('d','M'+(504+L)+' '+y+'H504');e.style.opacity=String(y>lv+10?pr:0);});
const g=P('gas',2.5);let h='';if(g>0)for(let i=0;i<20;i++){const q=(t*(.22+.02*(i%5))+i*.618)%1;h+='<circle cx="'+(520+(i*.7549%1)*560)+'" cy="'+mix(740,lv,q)+'" r="'+(5+i%4*2)+'" opacity="'+(g*Math.sin(q*3.1)).toFixed(2)+'"/>';}document.getElementById('bub').innerHTML=h;
const lk=P('leaks',2)*(1-bu);h='';if(lk>0)for(const [i,y] of [340,430,520,610].entries()){const L=lk*(120+30*i);h+='<path d="M1146 '+y+'q9 '+(L*.4)+' 4 '+L+'" stroke-dasharray="26 9" stroke-dashoffset="'+(-t*60-i*9)+'"/>';}document.getElementById('lk').innerHTML=h;
const ck=P('crack',3.5);X('ckT',{'stroke-dasharray':ck+' 2'});O('ckT',(ck>0?1:0)*(1-bu));O('tn',P('thin',1)*(1-P('leaks',1))*(1-P('crack',1))*(1-bu));
X('wr',{transform:'translate('+(bu*190)+' '+(bu*bu*60)+') rotate('+(bu*38)+' 1130 770)'});
const rv=Math.max(P('rivets',2.4),P('burst',2.4));h='';if(rv>0&&rv<1)for(let i=0;i<14;i++)h+='<circle cx="'+(1140+rv*(140+i*31))+'" cy="'+(250+(i*37)%470-rv*60+rv*rv*160)+'" r="7"/>';document.getElementById('rv').innerHTML=h;
const f=1120+wa*620;X('wav',{d:'M1110 768V'+mix(lv,640,.5)+'Q'+mix(1130,1300,wa)+' '+mix(lv,520,wa)+' '+mix(1130,f-120,wa)+' '+mix(700,560+14*Math.sin(t*3),wa)+'Q'+f+' 600 '+f+' 768Z'});O('wav',bu);O('lF',1-bu);`,
    },
    // A river at work under a foundation: the hole it digs, the piles left standing in water, the fall.
    riverScour: {
      title: "Under the riverbed", about: /\b(?:river|bridge|dam|piers?|foundation)\b/i, film: /\b(?:scour(?:ed|ing)?|riverbed|piles|undermined|(?:hole|digging|dug) (?:under|beneath|below))\b/i,
      actions: {
        piles: { re: /\bpiles (?:deep )?into the (?:mud|sand|riverbed|ground)\b|\bhundreds of thin legs\b|\bstands? on (?:steel |wooden |timber )?piles\b/i, say: "It stands on piles", focus: [800, 620, 1.3] },
        fast: { re: /\b(?:river|current|water) (?:was |is )?(?:runs?|ran|running|moved?|moving|rush(?:es|ed|ing)?) (?:fast(?:er)?|hard|past)\b|\btwisting and digging\b|\bfull force of the river\b/i, say: "The river runs hard", focus: [600, 480, 1.2] },
        dig: { re: /\bscour(?:ed|ing|s)?\b|\b(?:river|water) had eaten\b|\bwater was already digging\b|\b(?:river|water|it) (?:was |is |had )?(?:digging|dug|digs|ate|eating)\b/i, say: "It digs a hole", focus: [560, 660, 1.45] },
        grow: { re: /\bhole (?:grew|grows|got (?:bigger|deeper)|was growing)\b/i, say: "The hole grows", focus: [640, 680, 1.35] },
        under: { re: /\breached under\b|\bundermin(?:ed|es|ing)\b|\bhollow under\b|\bbare steel legs\b|\bstanding in open water\b|\bbare(?:d)? (?:piles|foundation)\b/i, say: "Nothing is left under it", focus: [780, 660, 1.45] },
        second: { re: /\blarger one on the far side\b|\b(?:digging|dug) a second hole\b|\bsecond hole\b|\bon the (?:other|far) side\b[^.]{0,40}\bhole\b/i, say: "A second hole behind it", focus: [1080, 660, 1.35] },
        shakes: { re: /\bstructure (?:quivered|shook|trembled|vibrated)\b|\b(?:dam|bridge|pier) (?:shook|trembled|vibrated)\b/i, say: "The structure shakes", focus: [800, 470, 1.15] },
        fillIn: { re: /\b(?:dropped|dumped|poured|pumped)\b[^.]{0,50}\b(?:rock|stone|riprap|cement|grout|boulders)\b|\bpumped in a thick mixture\b/i, say: "Crews fill the hole", focus: [640, 660, 1.3] },
        falls: { re: /\b(?:pier|bridge|dam|structure) (?:could |would |can )?(?:fall|fell|tipped|collapsed|dropped into)\b/i, fail: true, say: "The structure falls", focus: [820, 500, 1.05] },
      },
      svg: () => `<defs>${grain("bedP")}</defs>${sky}${hills}<path id="riv" fill="url(#water)"/><path id="bed" fill="url(#bedP)"/><path id="bedE" fill="none" stroke="#dcc08f" stroke-width="5"/><g id="fillS" fill="#9aa5a9" stroke="#59666c" stroke-width="3">${Array.from({ length: 26 }, (_, i) => `<path class="rk" data-i="${i}" d="M0 0l14 -20 24 -6 20 14 -4 22 -30 8z"/>`).join("")}</g>
<g id="str"><g id="legs">${[640, 700, 760, 840, 900, 960].map((x) => steel(`M${x} 600V840`, 12)).join("")}</g><path d="M600 540H1000V606H600Z" fill="url(#conc)" stroke="#eef3f1" stroke-width="4"/><path d="M690 230H910V540H690Z" fill="url(#conc)"/><path d="M690 230H910V540H690Z" fill="url(#aggr)"/><path d="M690 230H910V540H690Z" fill="none" stroke="#eef3f1" stroke-width="4"/><path d="M560 196H1040V234H560Z" fill="url(#steel)" stroke="#26343f" stroke-width="4"/></g>
<g id="flow" stroke="#d6f6ff" stroke-width="6" stroke-linecap="round" fill="none"/><path id="gh" d="M690 230H910V540H1000V606H600V540H690Z" fill="none" stroke="${C.red}" stroke-width="7" stroke-dasharray="20 14"/>
${label("lP", 1010, 780, "Piles")}${label("lB", 40, 690, "Riverbed")}`,
      draw: `
const fi=P('fillIn',6),dg=Math.max(P('dig',4)*.6,P('grow',5)),un=P('under',4),s2=P('second',4),fa=G('falls')?0:P('falls',3),d1=(40+150*dg+30*un)*Math.max(dg,un),d2=170*s2,rx=mix(620,820,un);
let b='M0 900V612';for(let x=0;x<=1600;x+=20){const a=Math.exp(-Math.pow((x-mix(480,600,un))/(150+90*un),2))*d1,c=Math.exp(-Math.pow((x-1200)/150,2))*d2;b+='L'+x+' '+(612+a+c+3*Math.sin(x*.05)).toFixed(1);}X('bed',{d:b+'V900Z'});X('bedE',{d:b.replace('M0 900V612','M0 612')});
const f=P('fast',2);X('riv',{d:surf(-20,1620,350-20*f,880,t)});
let h='';for(let i=0;i<26;i++){const q=(t*(.12+.2*f)+i*.0817)%1,y=390+(i*53)%200,x=q*1700-60,dip=Math.exp(-Math.pow((x-540)/170,2))*d1*(y>500?.75:.1);if(x>585&&x<1005&&y>220&&y<612&&!(un>.6&&y+dip>620))continue;h+='<path d="M'+x+' '+(y+dip)+'q22 '+(4*Math.sin(i))+' '+(34+40*f)+' 0" opacity="'+(.18+.42*f).toFixed(2)+'"/>';}
if(dg>0&&fi<.5)for(let i=0;i<8;i++){const a=t*4+i*.79,r=16+i*7;h+='<path d="M'+(520+60*un+r*Math.cos(a))+' '+(600+d1*.62+r*.5*Math.sin(a))+'l9 5" stroke="#e7c79a" opacity=".8"/>';}document.getElementById('flow').innerHTML=h;
const sk=P('shakes',.6)*(1-P('shakes',6))*5;X('str',{transform:'translate('+(sk*Math.sin(t*31))+' '+(fa*fa*90)+') rotate('+(-fa*17)+' 640 700)'});O('gh',G('falls')?P('falls',1.4):0);X('gh',{transform:'rotate('+(-12*(G('falls')?P('falls',2):0))+' 640 700)'});
O('lP',Math.max(P('piles',1),un)*(1-fa));O('lB',1);
$$('.rk').forEach((e)=>{const i=+e.dataset.i,q=Math.max(0,Math.min(1,fi*1.8-i*.03)),x=400+(i*61)%300,y=mix(330,600+d1*(.95-.09*(i%5))-(i>12?28:0),q*q);e.setAttribute('transform','translate('+x+' '+y+') rotate('+(i*47)+')');e.style.opacity=String(q>0?1:0);});`,
    },
    // A steel truss and the flat plates that tie its bars together at a joint.
    trussJoint: {
      title: "How the truss holds", about: /\b(?:truss|bridge|gusset|plates?)\b/i, film: /\b(?:gusset|truss)\b/i,
      actions: {
        truss: { re: /\bframework of triangles\b|\bsteel truss,|\bhow a truss works\b|\btriangles? holds?\b|\bjoined into a triangle\b|\bsecret of a truss\b|\bmade of triangles\b/i, say: "Triangles carry the road", focus: [800, 460, 1.0] },
        pull: { re: /\bpulls? or pushes\b|\beither pulls\b|\bin tension\b[^.]{0,40}\bcompression\b|\bbeing (?:squeezed|pulled|stretched)\b|\bforces in (?:every|each) (?:beam|member|bar)\b|\bsome (?:are )?(?:pulled|squeezed)\b/i, say: "Each bar pulls or pushes", focus: [800, 520, 1.35] },
        gusset: { re: /\bcalled gusset plates?\b|\bheld (?:together )?by (?:gusset )?plates\b|\bgusset plate as\b|\b(?:bolted|riveted) to (?:large |big |flat )?(?:steel )?plates\b|\bgusset plates? (?:at|on) (?:that|the|this|either)\b|\bgusset plate is the\b/i, say: "Plates tie the bars", focus: [800, 620, 2.0] },
        thin: { re: /\bplates?\b[^.]{0,40}\b(?:only half an inch|too thin|undersized|half as thick)\b|\bundersized (?:gusset )?plates?\b|\b(?:little|least|no) margin\b/i, say: "The plates are too thin", focus: [800, 620, 2.2] },
        load: { re: /\bincreased the (?:permanent |dead )?load\b|\binches of concrete had been added\b|\b(?:sand|gravel|trucks|construction materials?)\b[^.]{0,60}\b(?:on the (?:bridge|deck)|tons)\b|\b(?:added|extra|new) (?:concrete|weight|layers?)\b[^.]{0,30}\b(?:increased|raised|loads?)\b|\bas the load grows\b/i, say: "More weight on the deck", focus: [800, 330, 1.25] },
        bow: { re: /\bplates?\b[^.]{0,20}\b(?:were|was|had) (?:bowed|bent|buckled|warped)\b|\b(?:starts?|started|began|begins) to (?:bend|bow|buckle)\b|\b(?:it|plates?) buckle[sd]?\b|\bbow in the (?:plates?|photographs?)\b|\bthe bend grows\b/i, say: "The plates bend", focus: [800, 620, 2.2] },
        tear: { re: /\bplates?\b[^.]{0,60}\b(?:had fractured|fractured|tore|torn|gave way|failed)\b|\blost its support\b|\bgave out\b/i, fail: true, say: "The plate tears", focus: [800, 620, 2.0] },
        falls: { re: /\b(?:bridge|structure|span|deck) (?:fell|collapsed|dropped)\b|\b(?:span|bridge|deck|structure) (?:came|went) down\b/i, fail: true, say: "The span falls", focus: [800, 500, 1.0] },
      },
      svg: () => { const top = [300, 500, 700, 900, 1100, 1300], bot = [200, 400, 600, 800, 1000, 1200, 1400];
        const bars = (/** @type {number[]} */ t, /** @type {number[]} */ b) => `${t.length > 1 ? steel(`M${t[0]} 350H${t.at(-1)}`, 22) : ""}${steel(`M${b[0]} 620H${b.at(-1)}`, 22)}${t.map((x) => `${steel(`M${x} 350L${x - 100} 620`, 17, "", x > 700 ? "dgR" : "dgL")}${steel(`M${x} 350L${x + 100} 620`, 17)}`).join("")}`;
        const car = (/** @type {number} */ x, /** @type {string} */ c) => `<g transform="translate(${x} 288)"><path d="M0 -8v-22l14 -16h34l14 16h12v22z" fill="${c}"/><circle cx="17" cy="-7" r="8" fill="#14202a"/><circle cx="58" cy="-7" r="8" fill="#14202a"/></g>`;
        return `${sky}${hills}<rect y="790" width="${W}" height="110" fill="url(#water)"/><path d="M130 650H270V900H130ZM1330 650H1470V900H1330Z" fill="url(#conc)" stroke="#eef3f1" stroke-width="4"/>
<g id="hL">${bars(top.slice(0, 3), bot.slice(0, 4))}<path d="M60 288H800V326H60Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/>${car(300, "#d9a441")}${car(560, "#7fb7cf")}</g><g id="hR">${bars(top.slice(3), bot.slice(3))}<path d="M800 288H1540V326H800Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/>${car(960, "#c9d4da")}${car(1220, "#d9a441")}</g>
<g id="add"><path d="M560 262H1040V288H560Z" fill="#c9b28a" stroke="#6b5636" stroke-width="3"/><g stroke="${C.amber}" stroke-width="18"><path d="M700 160V236" marker-end="url(#tipA)"/><path d="M800 160V236" marker-end="url(#tipA)"/><path d="M900 160V236" marker-end="url(#tipA)"/></g></g>
<g id="gp"><path id="gpP" fill="url(#steel)" stroke="#1d2a34" stroke-width="5"/>${[[748, 592], [776, 566], [824, 566], [852, 592], [748, 640], [784, 640], [816, 640], [852, 640]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#33424d" stroke="#e8f0f4" stroke-width="2"/>`).join("")}</g><path id="tr" pathLength="1" d="M724 604l26 -10 20 12 26 -14 24 12 26 -12 30 12" fill="none" stroke="${C.red}" stroke-width="9"/><path id="out" fill="none" stroke="${C.red}" stroke-width="7" stroke-dasharray="14 9" d="M722 540H878V664H722Z"/>
<g id="ps" stroke-width="13"><path d="M690 500L728 392" stroke="${C.amber}" marker-end="url(#tipA)"/><path d="M880 410L842 510" stroke="${C.red}" marker-end="url(#tipR)"/></g>
${label("lG", 905, 700, "Gusset plate")}`; },
      draw: `
const te=P('tear',1.2),fa=P('falls',2.8),q=fa*fa,bo=P('bow',2),ad=P('load',1.6),s=ad*5+te*16*(1-fa);
X('hL',{transform:'translate(0 '+(s*.4+q*60)+') rotate('+(q*13+s*.05)+' 200 640)'});X('hR',{transform:'translate(0 '+(s*.4+q*60)+') rotate('+(-q*13-s*.05)+' 1400 640)'});
const w=bo*16+te*10+(bo>0?1.5*Math.sin(t*5):0);X('gpP',{d:'M722 540Q'+(722-w)+' 602 722 664Q800 '+(664+w)+' 878 664Q'+(878+w)+' 602 878 540Q800 '+(540-w*.6)+' 722 540Z'});X('gp',{transform:'translate(0 '+(s+q*170)+')'});O('gp',Math.max(.75,P('gusset',1))*(1-fa));
X('tr',{'stroke-dasharray':te+' 2',transform:'translate(0 '+s+')'});O('tr',(te>0?1:0)*(1-fa));O('out',Math.max(P('gusset',.8)*(1-P('gusset',5)),P('thin',.8)*(.6+.4*Math.sin(t*4)))*(1-te));
O('add',ad*(1-fa));O('ps',P('pull',1)*(1-P('gusset',1)));O('lG',Math.max(P('gusset',1),P('thin',1))*(1-te));`,
    },
    // A bridge deck cut across, in the wind: it lifts, it twists, each twist feeds the next.
    windDeck: {
      title: "What the wind did", about: /\b(?:wind|deck|bridge)\b/i, film: /\b(?:flutter|(?:deck|bridge|span) (?:began to |started to )?twist(?:s|ed|ing)?|aeroelastic)\b/i,
      actions: {
        shallow: { re: /\bso (?:light|narrow|shallow)\b|\bgirders only\b|\bonly (?:eight|8) feet deep\b|\btoo (?:light|flexible|narrow)\b|\bsolid (?:steel )?plate girders\b|\bribbon of (?:road|steel)\b|\blighter and (?:thinner|more slender)\b|\b(?:narrow|long), shallow\b/i, say: "A light, shallow deck", focus: [800, 470, 1.35] },
        wind: { re: /\bwinds? (?:of|flow(?:s|ing|ed)|blow(?:s|ing)|push(?:es|ed|ing)|hit|struck)\b|\bwind (?:hits|catches|reaches|wind speed)\b|\bin the wind\b/i, say: "Wind hits its side", focus: [620, 470, 1.25] },
        eddy: { re: /\b(?:swirling )?edd(?:y|ies)\b|\bvort(?:ex|ices)\b|\bwhirls? of air\b/i, say: "The air breaks into whirls", focus: [980, 470, 1.35] },
        bounce: { re: /\bmoved up and down\b|\bup-and-down\b|\brose and fell\b|\bbounc(?:ed|ing)\b|\bin long, slow waves\b|\brolled in\b/i, say: "It moves up and down", focus: [800, 470, 1.15] },
        twist: { re: /\bdeck (?:twists|twisted|began to twist|started to twist)\b|\bone side ris(?:ing|es)\b|\b(?:was|is|began|started) twisting\b|\btwists (?:slightly|a little)\b/i, say: "The deck twists", focus: [800, 470, 1.3] },
        feeds: { re: /\btwist(?:s)? (?:the deck even more|changes how the wind)\b|\beach twist added energy\b|\btwisting grew\b|\btwists it (?:a little )?more\b|\bthe more it twists\b|\bfeedback loop\b|\bwind added energy\b|\bmotion grew\b|\bfeeds into the (?:motion|twist)\b/i, say: "Each twist feeds the next", focus: [800, 470, 1.15] },
        snap: { re: /\b(?:suspender cables?|hangers?|suspenders?|(?:vertical|support|main) cables?)\b[^.]{0,30}\b(?:snapped|broke|parted|tore)\b/i, fail: true, say: "The hangers break", focus: [1010, 330, 1.35] },
        falls: { re: /\b(?:deck|span|bridge|roadway|section)\b[^.]{0,40}\b(?:fell|collapsed|tore apart|broke apart|dropped)\b|\btwisted itself apart\b|\bsteel gave way\b/i, fail: true, say: "The deck falls", focus: [800, 520, 1.0] },
      },
      svg: () => `${sky}${hills}<rect y="780" width="${W}" height="120" fill="url(#water)"/><g id="air" stroke="#d6f6ff" stroke-width="6" stroke-linecap="round" fill="none"/>
<path id="hgL" stroke="#b9c9d3" stroke-width="9"/><path id="hgR" stroke="#b9c9d3" stroke-width="9"/><circle cx="560" cy="60" r="22" fill="url(#steel)" stroke="#26343f" stroke-width="4"/><circle cx="1040" cy="60" r="22" fill="url(#steel)" stroke="#26343f" stroke-width="4"/>
<g id="dk"><path d="M-250 -14H250V14H-250Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/><path d="M-262 -44H-240V74H-262ZM240 -44H262V74H240Z" fill="url(#steel)" stroke="#26343f" stroke-width="4"/><path d="M-240 40H240" stroke="#8fa3b1" stroke-width="9"/><path d="M-240 14L-120 40 0 14 120 40 240 14" stroke="#8fa3b1" stroke-width="6" fill="none"/><g transform="translate(-120 -14)"><path d="M-34 0v-26l10 -24h48l10 24v26z" fill="#d9a441"/><path d="M-20 -28h40l-6 -16h-28z" fill="#173a50"/></g></g>
<g id="dp" stroke="${C.amber}" stroke-width="8"><path d="M1110 430V548" marker-start="url(#tipA)" marker-end="url(#tipA)"/></g><g id="fd" stroke="${C.red}" stroke-width="16"><path id="fdA" marker-end="url(#tipR)"/><path id="fdB" marker-end="url(#tipR)"/></g>${label("lD", 1140, 500, "Shallow girder")}`,
      draw: `
const wi=Math.max(P('wind',2),P('twist',1)*.8),tw=P('twist',4),fe=P('feeds',5),bo=P('bounce',2)*(1-tw),sn=P('snap',.8),fa=P('falls',2.6);
const an=Math.sin(t*2.6)*(tw*13+fe*15)*(1-fa)+sn*13*(1-fa)+fa*64,dy=Math.sin(t*2.9)*34*bo+sn*30+fa*fa*520,dx=fa*60;
X('dk',{transform:'translate('+(800+dx)+' '+(470+dy)+') rotate('+an+')'});const r=an*Math.PI/180,L=[800+dx-250*Math.cos(r),470+dy-250*Math.sin(r)],R=[800+dx+250*Math.cos(r),470+dy+250*Math.sin(r)];
X('hgL',{d:'M560 70L'+(fa>.05?'548 '+(300-fa*30):L[0]+' '+L[1])});X('hgR',{d:'M1040 70L'+(sn>.02||fa>.05?(1050+18*Math.sin(t*5))+' 280':R[0]+' '+R[1])});
let h='';if(wi>0)for(let i=0;i<20;i++){const q=(t*.42+i*.618)%1,y=250+(i*.7549%1)*440,x=q*1750-90,up=Math.exp(-Math.pow((x-760)/280,2))*(y<470?-70:70)*Math.exp(-Math.pow((y-470)/170,2));h+='<path d="M'+x+' '+(y+up)+'q40 '+(6*Math.sin(t*3+i))+' 84 0" opacity="'+(wi*.62).toFixed(2)+'"/>';}
const ed=Math.max(P('eddy',2),wi>.5&&!cue('eddy')?1:0);if(ed>0)for(let i=0;i<4;i++){const q=(t*.5+i*.25)%1,x=1080+q*420,y=470+(i%2?52:-52),c=22+q*20;h+='<path d="M'+(x+c)+' '+y+'a'+c+' '+c+' 0 1 '+(i%2)+' -'+c+' -'+c+'" opacity="'+(.7*ed*(1-q)).toFixed(2)+'"/>';}document.getElementById('air').innerHTML=h;
O('dp',P('shallow',1)*(1-tw));O('lD',P('shallow',1)*(1-tw));const k=an>0?1:-1;X('fdA',{d:'M'+(L[0]-6)+' '+(L[1]+k*110)+'V'+(L[1]+k*34)});X('fdB',{d:'M'+(R[0]+6)+' '+(R[1]-k*110)+'V'+(R[1]-k*34)});O('fd',Math.max(fe,tw*.6)*Math.min(1,Math.abs(an)/9)*(1-Math.max(sn,fa)));`,
    },
  };
};
