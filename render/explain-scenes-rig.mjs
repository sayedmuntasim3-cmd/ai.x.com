// The night on an offshore rig as one schematic side view: the same picture comes back with something new each time (where the
// voice puts the people, the gas, the blast, the boats and the raft). No faces, no clock, no measure the reports do not give.
/** Where each action looks: [x, y, zoom] on the 1600x900 drawing. @type {Record<string, [number, number, number]>} */
export const rigFocus = {
  rFloor: [800, 370, 2], rFloor2: [800, 380, 2.4], rFloor3: [800, 370, 1.9], rCabin: [540, 350, 2], rCabin2: [520, 330, 2.5], rPhone: [540, 340, 2.2],
  rCall: [690, 360, 1.5], rShip: [1160, 500, 1.35], rShip2: [1260, 480, 1.7], rBlast: [740, 320, 1.4], rBlast2: [660, 320, 1.4], rDark: [600, 350, 1.5],
  rBridge: [510, 250, 2.3], rBridge2: [510, 250, 2.6], rHeard: [760, 420, 1.05], rBoats: [700, 470, 2], rBoats2: [690, 460, 2.4], rGas: [540, 350, 2.1],
  rHurt: [580, 370, 2.4], rHurt2: [580, 370, 2.7], rHurt3: [570, 360, 2.2], rCarry: [640, 400, 1.8], rGone: [720, 500, 1.6], rRaft: [610, 540, 2],
  rKnife: [600, 590, 2.6], rFire: [700, 590, 1.4], rHeli: [420, 190, 2.4], rLeap: [520, 420, 1.2], rCut: [640, 580, 2.2], rOpen: [800, 640, 1.3],
  rAboard: [1230, 540, 1.6], rButton: [510, 250, 2.5], rYes: [510, 250, 2.7], rPush: [510, 250, 2.9], rLights: [510, 250, 2.6], rStuck: [800, 620, 1.25],
};

/** @param {number} n @param {(i:number)=>string} fn */
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const steel = 'fill="#3f5a70" stroke="#a8c2d4" stroke-width="3"';
const person = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ c = "#ffd589") => `<g transform="translate(${x} ${y})"><circle cy="-20" r="6" fill="${c}"/><path d="M-7 0Q-7-13 0-13T7 0Z" fill="${c}"/></g>`;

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
<g id="button" transform="translate(525 246)"><circle r="12" fill="#e2503c" stroke="#fff" stroke-width="3"/></g>
<path id="line" d="M525 260C560 420 720 440 800 470V900" fill="none" stroke="#ffca67" stroke-width="6" stroke-dasharray="16 12"/>
<ellipse id="mark" rx="70" ry="46" fill="none" stroke="#ffca67" stroke-width="5"/>
<text class="lb" x="800" y="64" text-anchor="middle" style="font-size:34px">Derrick</text>
<text class="lb" id="tCabin" x="415" y="352" text-anchor="end" style="font-size:32px">Living quarters</text>
<text class="lb" id="tFloor" x="885" y="392" style="font-size:32px">Drill floor</text>
<text class="lb" id="tBridge" x="605" y="252" style="font-size:32px">Bridge</text>`;

const draw = `
const at=(a)=>Boolean(cue(a)&&t>=cue(a).at);
const any=(s)=>s.split(' ').some(at);
const now=D.cues.filter(c=>c.at<=t).at(-1)?.a||D.cues[0].a;
const focus=(${JSON.stringify(rigFocus)});
const f=focus[now]||[800,360,1];
$('#mark').setAttribute('cx',f[0]);$('#mark').setAttribute('cy',Math.min(640,f[1]));
O('mark',/^r(Blast|Dark|Fire|Heard)/.test(now)?0:.55+.35*Math.sin(t*4));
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
`;

/** @param {Record<string, any>} actions the merged screen texts of the reviewed lines */
export function rigScene(actions) {
  /** @type {Record<string, any>} */
  const own = {};
  for (const [a, focus] of Object.entries(rigFocus)) if (actions[a]) own[a] = { ...actions[a], focus };
  return { title: "That night on the rig", about: /\b(?:well|rig|mud|cement|gas)\b/i, film: /\b(?:drill pipe|blowout preventer|drilling mud)\b/i, actions: own, svg, draw };
}
