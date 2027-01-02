// Inside views of the rig with figures (2 Jan 2027). Out of the film by decision (they read as childish); kept, used by nothing.
// The night on an offshore rig as one schematic side view: the same picture comes back with something new each time (where the
// voice puts the people, the gas, the blast, the boats and the raft). No faces, no clock, no measure the reports do not give.
/** Where each action looks: [x, y, zoom] on the 1600x900 drawing. @type {Record<string, [number, number, number]>} */
export const rigFocus = {
  // the drill floor, inside
  rFloor: [800, 450, 1], rFloor2: [610, 520, 1.5], rFloor3: [860, 470, 1.25], rCall: [1130, 450, 1.35],
  // the living quarters: a cabin
  rCabin: [800, 450, 1], rCabin2: [640, 500, 1.3], rPhone: [1090, 470, 1.6],
  // the corridor after the blast
  rBlast: [800, 450, 1], rGas: [640, 470, 1.25], rHurt: [900, 600, 1.5], rHurt2: [880, 600, 1.9], rHurt3: [1120, 590, 1.4],
  // the bridge, inside
  rBridge: [800, 450, 1], rBridge2: [1150, 500, 1.4], rButton: [540, 560, 1.5], rYes: [800, 420, 1.2], rPush: [540, 590, 2], rLights: [560, 530, 1.4],
  // the lifeboat deck
  rBoats: [800, 450, 1], rBoats2: [560, 520, 1.5], rCarry: [960, 590, 1.4],
  // the whole rig from the side
  rShip: [1160, 500, 1.35], rShip2: [1260, 480, 1.7], rBlast2: [660, 320, 1.4], rDark: [600, 350, 1.5], rHeard: [760, 420, 1.05],
  rGone: [720, 500, 1.6], rRaft: [610, 540, 2], rKnife: [600, 590, 2.6], rFire: [700, 590, 1.4], rHeli: [420, 190, 2.4], rLeap: [520, 420, 1.2],
  rCut: [640, 580, 2.2], rOpen: [800, 640, 1.3], rAboard: [1230, 540, 1.6], rStuck: [800, 620, 1.25],
};

/** Which inside view an action shows; the others look at the whole rig. */
export const rigViews = { vFloor: "rFloor rFloor2 rFloor3 rCall", vCabin: "rCabin rCabin2 rPhone", vHall: "rBlast rGas rHurt rHurt2 rHurt3", vBridge: "rBridge rBridge2 rButton rYes rPush rLights", vDeck: "rBoats rBoats2 rCarry" };

/** @param {number} n @param {(i:number)=>string} fn */
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const steel = 'fill="#3f5a70" stroke="#a8c2d4" stroke-width="3"';
const person = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ c = "#ffd589") => `<g transform="translate(${x} ${y})"><circle cy="-20" r="6" fill="${c}"/><path d="M-7 0Q-7-13 0-13T7 0Z" fill="${c}"/></g>`;

/** A person in an inside view: a shape, never a face. */
const big = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ c = "#ffd589", /** @type {string} */ id = "") => `<g${id ? ` id="${id}"` : ""} transform="translate(${x} ${y}) scale(4.5)"><circle cy="-34" r="8" fill="${c}"/><path d="M-11 0V-10Q-11-25 0-25T11-10V0Z" fill="${c}"/></g>`;
const down = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ id) => `<g id="${id}"><g transform="translate(${x} ${y})"><circle cx="-70" r="30" fill="#ff9a76"/><rect x="-34" y="-28" width="150" height="56" rx="24" fill="#ff9a76"/></g></g>`;
const word = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ text) => `<text class="lb" x="${x}" y="${y}" text-anchor="middle" style="font-size:38px">${text}</text>`;
const room = (/** @type {string} */ id, /** @type {string} */ name, /** @type {string} */ inside) => `<g id="${id}"><rect x="-200" y="-200" width="2000" height="1300" fill="#0d1d30"/><rect x="-200" y="730" width="2000" height="370" fill="#2a3f54"/><path d="M-200 730H1800" stroke="#a8c2d4" stroke-width="5"/>${inside}${word(800, 90, name)}</g>`;
const rooms = () => room("vFloor", "Drill floor (schematic)", `<path d="M660 730L760 120H840L940 730" fill="none" stroke="#6f8ba0" stroke-width="10"/><rect x="778" y="120" width="44" height="640" fill="#9db4c6"/><rect x="730" y="690" width="140" height="44" ${steel}/><rect x="340" y="560" width="260" height="170" ${steel}/>${repeat(3, (i) => `<circle cx="${390 + i * 80}" cy="610" r="30" fill="#06101f" stroke="#ffd589" stroke-width="5"/><path class="needle" d="M${390 + i * 80} 610v-24" stroke="#ff9a76" stroke-width="5"/>`)}${big(610, 730, "#ffd589")}${big(1010, 730, "#bfe6ff", "fTwo")}${big(1190, 730, "#bfe6ff", "fThree")}<g id="fTap"><path d="M960 620L660 590" stroke="#bfe6ff" stroke-width="16" stroke-linecap="round"/></g><g id="fPhone"><rect x="1270" y="430" width="90" height="150" rx="18" ${steel}/>${repeat(3, (i) => `<circle class="rg" cx="1315" cy="505" r="${80 + i * 40}" fill="none" stroke="#bfe6ff" stroke-width="5"/>`)}</g><g id="fMud" fill="#6b5a45">${repeat(30, (i) => `<ellipse class="md" cx="800" cy="200" rx="${10 + (i % 4) * 5}" ry="${16 + (i % 3) * 6}"/>`)}</g>`)
  + room("vCabin", "Living quarters: a cabin (schematic)", `<rect x="240" y="150" width="1120" height="580" fill="none" stroke="#a8c2d4" stroke-width="6"/><rect x="290" y="600" width="520" height="90" rx="20" ${steel}/><rect x="290" y="560" width="130" height="50" rx="18" fill="#dfe9f1"/><rect id="cTv" x="1000" y="240" width="250" height="150" rx="12" fill="#bfe6ff" stroke="#a8c2d4" stroke-width="8"/><rect x="990" y="560" width="220" height="170" ${steel}/><rect id="cPhone" x="1060" y="520" width="80" height="40" rx="12" fill="#ffd589"/>${repeat(3, (i) => `<circle class="rg" cx="1100" cy="520" r="${50 + i * 36}" fill="none" stroke="#ffca67" stroke-width="5"/>`)}${big(620, 600, "#fff")}<rect id="cDark" x="240" y="150" width="1120" height="580" fill="#02060c" opacity="0"/>`)
  + room("vHall", "Corridor in the quarters (schematic)", `<path d="M200 190L520 300H1080L1400 190M520 300V640H1080V300M200 730L520 640M1400 730L1080 640" fill="none" stroke="#6f8ba0" stroke-width="7"/><g id="hDebris" fill="#56707f" stroke="#a8c2d4" stroke-width="3">${repeat(14, (i) => `<path d="M${260 + i * 82} ${700 - (i % 3) * 26}l${60 - (i % 4) * 12} -${30 + (i % 5) * 9}l30 ${40 + (i % 3) * 12}z"/>`)}</g>${big(420, 730, "#fff", "hOne")}<g id="hGas" fill="#a9e6c8">${repeat(44, (i) => `<circle r="${18 + (i % 5) * 9}" cx="${300 + ((i * 0.618) % 1) * 1000}" cy="${300 + ((i * 0.755) % 1) * 380}" opacity=".16"/>`)}</g><path id="hBeam" d="M460 590L1180 520V760Z" fill="#fff3c4" opacity=".25"/>${down(930, 680, "hHurt")}${down(1220, 640, "hHurt2")}<g id="hBlast">${repeat(18, (i) => `<path class="fl3" d="M800 420L${800 + Math.round(Math.cos(i * 0.35) * (260 + (i % 3) * 90))} ${420 + Math.round(Math.sin(i * 0.35) * (200 + (i % 4) * 50))}" stroke="${i % 2 ? "#ff8a32" : "#ffd25a"}" stroke-width="26" stroke-linecap="round"/>`)}</g>`)
  + room("vBridge", "The bridge (schematic)", `<rect x="220" y="150" width="1160" height="240" fill="#1b3350" stroke="#a8c2d4" stroke-width="7"/><path d="M510 150V390M800 150V390M1090 150V390" stroke="#a8c2d4" stroke-width="7"/><g id="bFire">${repeat(12, (i) => `<path class="fl4" d="M0 0q-30-60 0-120q10 36 28 52q24 38-28 68Z" fill="${i % 3 ? "#ff8a32" : "#ffd25a"}"/>`)}</g><path d="M300 730L360 560H780L820 730M980 730L1000 600H1300L1320 730" fill="#3f5a70" stroke="#a8c2d4" stroke-width="4"/>${repeat(8, (i) => `<circle class="lamp" cx="${420 + i * 46}" cy="640" r="16" fill="#233"/>`)}<circle id="bButton" cx="540" cy="580" r="34" fill="#e2503c" stroke="#fff" stroke-width="6"/><circle id="bAlarm" cx="800" cy="450" r="40" fill="#e2503c"/><rect x="1080" y="530" width="140" height="70" rx="12" fill="#0d1d30" stroke="#ffd589" stroke-width="5"/>${repeat(3, (i) => `<circle class="rg" cx="1150" cy="520" r="${60 + i * 44}" fill="none" stroke="#bfe6ff" stroke-width="5"/>`)}${big(700, 730, "#fff")}${big(900, 730, "#bfe6ff", "bTwo")}`)
  + room("vDeck", "The lifeboat deck (schematic)", `<rect x="-200" y="-200" width="2000" height="1100" fill="#06101f"/><path d="M-200 740H1180" stroke="#a8c2d4" stroke-width="10"/><rect x="-200" y="745" width="2000" height="400" fill="#0b2a45"/>${repeat(2, (i) => `<g id="lb${i}" transform="translate(${430 + i * 520} 520)"><path d="M-190 0Q-170-80 0-80T190 0Q140 70 0 70T-190 0Z" fill="#e8782e" stroke="#fff3c4" stroke-width="4"/><path d="M-120-80V-300H-40M120-80V-300H40" stroke="#a8c2d4" stroke-width="9" fill="none"/></g>`)}${big(200, 740, "#ffd589", "d1")}${big(300, 740, "#ffd589", "d2")}${big(700, 740, "#ffd589", "d3")}${big(1100, 740, "#ffd589", "d4")}<g id="dHurt">${down(560, 500, "dHurtA")}</g><g id="dCarry">${big(780, 730, "#ffd589")}${big(1120, 730, "#ffd589")}<path d="M790 655H1110" stroke="#dfe9f1" stroke-width="14"/>${down(960, 625, "dHurtB")}</g>`);

const svg = () => `<rect x="-200" y="-200" width="2000" height="1300" fill="#06101f"/>
<rect x="-200" y="600" width="2000" height="500" fill="#0b2a45"/>
<g id="well"><path d="M800 470V960" stroke="#7d96a8" stroke-width="14"/></g>
<rect x="450" y="640" width="700" height="48" rx="24" ${steel}/>
${repeat(4, (i) => `<rect x="${490 + i * 200}" y="440" width="34" height="205" ${steel}/>`)}
<rect x="400" y="412" width="800" height="36" ${steel}/>
<g id="derrick" fill="none" stroke="#a8c2d4" stroke-width="5"><path d="M720 412L784 90H816L880 412M735 340L857 270M865 340L743 270M752 245L836 185M848 245L764 185"/></g>
<rect x="735" y="356" width="130" height="56" ${steel}/>
<rect x="420" y="268" width="210" height="144" ${steel}/>
<g id="windows">${repeat(12, (i) => `<rect x="${436 + (i % 4) * 48}" y="${286 + Math.floor(i / 4) * 40}" width="30" height="22" fill="#ffd589"/>`)}</g>
<rect x="460" y="228" width="130" height="40" ${steel}/><path d="M470 248h110" stroke="#bfe6ff" stroke-width="12"/>
<path d="M300 196H455M330 196L430 268M440 196V268" stroke="#a8c2d4" stroke-width="7" fill="none"/>
<g id="boats">${repeat(2, (i) => `<g transform="translate(${650 + i * 70} 470)"><rect x="-30" y="-14" width="60" height="28" rx="14" fill="#e8782e"/><path d="M-18-14V-40M18-14V-40" stroke="#a8c2d4" stroke-width="3"/></g>`)}</g>
<g id="ship" transform="translate(1290 590)"><path d="M-120 0H130L100 40H-100Z" fill="#b5553a"/><rect x="40" y="-52" width="60" height="52" ${steel}/><text class="lb" x="0" y="82" text-anchor="middle" style="font-size:34px">Damon Bankston</text></g>
<g id="crew">${person(770, 412)}${person(800, 412)}${person(830, 412)}</g>
<g id="one">${person(540, 380, "#fff")}</g>
<g id="found">${person(590, 408, "#ff9a76")}<g id="found2">${person(620, 408, "#ff9a76")}</g></g>
<g id="call" fill="none" stroke="#bfe6ff" stroke-width="5">${repeat(3, (i) => `<circle class="wv" cx="800" cy="360" r="${30 + i * 34}"/>`)}</g>
<g id="gas" fill="#a9e6c8">${repeat(70, (i) => `<circle r="${9 + (i % 5) * 4}" opacity=".22"/>`)}</g>
<g id="flame">${repeat(26, (i) => `<path class="fl" d="M0 0q-18-34 0-70q6 22 16 30q14 22-16 40Z" fill="${i % 3 ? "#ff8a32" : "#ffd25a"}"/>`)}</g>
<g id="raft" transform="translate(600 610)"><ellipse rx="54" ry="16" fill="#e8782e"/>${person(-22, -4)}${person(0, -4)}${person(22, -4)}</g>
<path id="rope" d="M600 600L545 448" stroke="#f3e2b3" stroke-width="4" fill="none"/>
<g id="sea">${repeat(30, (i) => `<path class="fl2" d="M0 0q-14-22 0-44q5 14 12 20q10 16-12 24Z" fill="${i % 3 ? "#ff8a32" : "#ffd25a"}"/>`)}</g>
<g id="jump"><circle r="11" fill="#fff"/></g>
<g id="rain" fill="#8a7452">${repeat(40, (i) => `<ellipse class="rn" rx="${3 + (i % 3) * 2}" ry="${8 + (i % 4) * 2}"/>`)}</g>
<g id="birds" fill="none" stroke="#e8eef3" stroke-width="7" stroke-linecap="round">${repeat(2, () => `<path class="bd" d="M-24-8Q-12-20 0 0Q12-20 24-8"/>`)}</g>
<g id="button" transform="translate(525 246)"><circle r="12" fill="#e2503c" stroke="#fff" stroke-width="3"/></g>
<path id="line" d="M525 260C560 420 720 440 800 470V900" fill="none" stroke="#ffca67" stroke-width="6" stroke-dasharray="16 12"/>
<ellipse id="mark" rx="70" ry="46" fill="none" stroke="#ffca67" stroke-width="5"/>
<text class="lb" x="800" y="64" text-anchor="middle" style="font-size:34px">Derrick</text>
<text class="lb" id="tCabin" x="415" y="352" text-anchor="end" style="font-size:32px">Living quarters</text>
<text class="lb" id="tFloor" x="885" y="392" style="font-size:32px">Drill floor</text>
<text class="lb" id="tBridge" x="605" y="252" style="font-size:32px">Bridge</text>${rooms()}`;

const draw = `
const at=(a)=>Boolean(cue(a)&&t>=cue(a).at);
const any=(s)=>s.split(' ').some(at);
const now=D.cues.filter(c=>c.at<=t).at(-1)?.a||D.cues[0].a;
const focus=(${JSON.stringify(rigFocus)});
const f=focus[now]||[800,360,1];
$('#mark').setAttribute('cx',f[0]);$('#mark').setAttribute('cy',Math.min(640,f[1]));
O('mark',/^r(Blast|Dark|Fire|Heard|Ship|Cut)/.test(now)?0:.55+.35*Math.sin(t*4));
const blast=any('rBlast rBlast2 rDark rBridge rBridge2 rHeard rBoats rBoats2 rGas rHurt rHurt2 rHurt3 rCarry rGone rRaft rKnife rFire rHeli rLeap rCut rOpen rAboard rButton rYes rPush rLights rStuck');
const dark=any('rDark rGas rHurt rHurt2 rHurt3 rCarry rGone rRaft rKnife rFire rHeli rLeap rCut rOpen');
const late=any('rBoats rGone rRaft rKnife rFire rHeli rLeap rCut rAboard');
O('windows',dark?.1:1);
O('ship',any('rShip rShip2 rLeap rCut rAboard')?1:.35);
O('crew',blast?0:1);
O('one',any('rCabin rCabin2 rPhone rCall')&&!blast?1:0);
O('found',any('rHurt rHurt2 rHurt3 rCarry')&&!late?1:0);O('found2',any('rHurt3 rCarry')?1:0);
if(at('rCarry'))X('found',{transform:'translate('+(80*P('rCarry',2))+' 0)'});
O('call',/^r(Phone|Call|Bridge2|Heard)$/.test(now)?1:0);
{const c=now==='rPhone'?[540,330]:now==='rCall'?[800,370]:[525,240];
$$('.wv').forEach((e,i)=>{const q=(t*.6+i/3)%1;e.setAttribute('cx',c[0]);e.setAttribute('cy',c[1]);e.setAttribute('r',16+q*(now==='rHeard'?520:130));e.style.opacity=String(1-q);});}
const gas=blast?1:P('rCall',3);
O('gas',at('rRaft')||at('rGone')?.35:gas);
$$('#gas circle').forEach((e,i)=>{const q=(t*.07+i*.618)%1,s=((i*.7549)%1-.5);e.setAttribute('cx',(now==='rGas'||now.startsWith('rHurt')?540:800)+s*(120+430*q));e.setAttribute('cy',400-170*((i*.5698)%1)*(.35+q));});
O('flame',blast?1:0);
$$('#flame .fl').forEach((e,i)=>{const wide=at('rBlast2'),x=(wide&&i%3===0?430:730)+((i*.618)%1)*(wide&&i%3===0?180:150),k=.3+((i*.7549)%1)*.55+.12*Math.sin(t*9+i);e.setAttribute('transform','translate('+x+' '+(414-((i*.5698)%1)*40)+') scale('+k*(at('rOpen')&&x>720?1.7:1)+')');});
O('boats',at('rGone')?1-P('rGone',1.5):1);
X('boats',{transform:'translate('+(at('rGone')?260*P('rGone',2):0)+' '+(at('rGone')?90*P('rGone',2):0)+')'});
O('raft',any('rRaft rKnife rFire rCut rAboard rLeap rHeli')?1:0);
O('rope',any('rRaft rKnife rFire rHeli rLeap')&&!at('rCut')?1:0);
const away=at('rAboard')?P('rAboard',3):at('rCut')?.25*P('rCut',3):0;
X('raft',{transform:'translate('+(600+560*away)+' '+(610+4*Math.sin(t*2))+')'});
O('sea',at('rFire')?P('rFire',1.5):0);
$$('#sea .fl2').forEach((e,i)=>{const x=430+((i*.618)%1)*760,k=.6+((i*.7549)%1)*.8+.2*Math.sin(t*8+i);e.setAttribute('transform','translate('+x+' '+(612+((i*.5698)%1)*60)+') scale('+k+')');});
{const run=at('rHeli'),leap=P('rLeap',1.6),swim=P('rCut',2);
O('jump',run?1:0);
const x=310+110*ease('inOut',seg(t,run?cue('rHeli').at:0,(run?cue('rHeli').at:0)+1.5))-100*leap+(1100-330)*(at('rCut')?0:P('rLeap',5)*leap)+320*swim;
const y=at('rLeap')?180+430*leap*leap:180;
$('#jump').setAttribute('transform','translate('+(at('rCut')?1100-520*swim:x)+' '+(at('rCut')?615:y)+')');}
O('button',any('rButton rYes rPush rLights rStuck')?1:0);
O('line',at('rPush')?1:0);X('line',{'stroke-dashoffset':-t*50,stroke:at('rStuck')?'#e2503c':'#ffca67'});
const views=(${JSON.stringify(rigViews)});
for(const [id,list] of Object.entries(views))O(id,list.split(' ').includes(now)?1:0);
const since=cue(now)?t-cue(now).at:0;
$$('.rg').forEach((e,i)=>{const q=(t*.7+i/3)%1;e.style.opacity=String(/^r(Call|Phone|Bridge2)$/.test(now)?1-q:0);});
O('fTwo',now==='rFloor'?seg(since,0,1.5):1);O('fThree',now==='rFloor'?seg(since,.6,2):1);O('fTap',now==='rFloor2'?seg(since,.3,1):0);
O('fPhone',now==='rCall'?1:0);O('fMud',now==='rFloor3'?1:0);
$$('.needle').forEach((e,i)=>e.setAttribute('transform','rotate('+(Math.sin(t*(1.3+i*.4))*40+(now==='rCall'?60:0))+' '+(390+i*80)+' 610)'));
$$('.md').forEach((e,i)=>{const q=(t*.5+i*.618)%1;e.setAttribute('cx',800+(((i*.755)%1)-.5)*(80+460*q));e.setAttribute('cy',720-560*Math.sin(Math.PI*q));});
O('cTv',now==='rCabin2'?seg(since,.8,1):1);O('cPhone',1);O('cDark',now==='rCabin2'||now==='rPhone'?.55*seg(since,.6,1.6):0);
O('hBlast',now==='rBlast'?Math.max(.15,1-since*.25):0);O('hDebris',seg(since,0,.6)+(now==='rBlast'?0:1));
O('hGas',now==='rGas'||now.startsWith('rHurt')?1:0);O('hBeam',now.startsWith('rHurt')?.3:0);
O('hHurt',now.startsWith('rHurt')?1:0);O('hHurt2',now==='rHurt3'?seg(since,0,1):0);
X('hOne',{transform:'translate('+(now==='rBlast'?420+420*ease('out',seg(since,0,1.2)):now==='rGas'?420+150*seg(since,0,3):700)+' '+730+') scale(4.5)'+(now==='rBlast'?' rotate('+(70*seg(since,0,1))+')':'')});
{const alarm=now==='rBridge'||now==='rBridge2';O('bAlarm',alarm?.4+.6*Math.abs(Math.sin(t*5)):0);
$$('.lamp').forEach((e,i)=>e.setAttribute('fill',now==='rLights'&&since>i*.18?'#8cf0a0':alarm&&(i+Math.floor(t*4))%2?'#ff5a46':'#233'));
$$('.fl4').forEach((e,i)=>{const k=.6+((i*.755)%1)*.8+.2*Math.sin(t*8+i);e.setAttribute('transform','translate('+(250+i*96)+' 388) scale('+k*.8+')');});
O('bButton',1);if(now==='rPush')$('#bButton').setAttribute('r',34-8*seg(since,.4,.8));else $('#bButton').setAttribute('r',34);
O('bTwo',/^r(Yes|Push|Lights|Button)$/.test(now)?1:.25);}
O('rain',now==='rShip'?1:0);O('birds',now==='rShip2'?1:0);
$$('.rn').forEach((e,i)=>{const q=(t*.6+i*.618)%1;e.setAttribute('cx',1160+((i*.755)%1)*260);e.setAttribute('cy',280+320*q);});
$$('.bd').forEach((e,i)=>{const q=seg(since,i*.5,i*.5+2);e.setAttribute('transform','translate('+(1190+i*150+50*q)+' '+(320+i*30+250*q*q)+') rotate('+(160*q)+')');});
O('d3',now==='rBoats2'?1:.9);O('dHurt',now==='rBoats2'?1:0);O('dCarry',now==='rCarry'?1:0);
if(now==='rCarry')X('dCarry',{transform:'translate('+(-380*ease('inOut',seg(since,0,4)))+' 0)'});
['d1','d2','d4'].forEach((id,i)=>{const dx=Math.sin(t*(2+i)+i)*22;$('#'+id).setAttribute('transform','translate('+([200,300,1100][i]+dx)+' 740) scale(4.5)');});
`;

/** @param {Record<string, any>} actions the merged screen texts of the reviewed lines */
export function rigInsideScene(actions) {
  /** @type {Record<string, any>} */
  const own = {};
  for (const [a, focus] of Object.entries(rigFocus)) if (actions[a]) own[a] = { ...actions[a], focus };
  return { title: "That night on the rig", about: /\b(?:well|rig|mud|cement|gas)\b/i, film: /\b(?:drill pipe|blowout preventer|drilling mud)\b/i, actions: own, svg, draw };
}
