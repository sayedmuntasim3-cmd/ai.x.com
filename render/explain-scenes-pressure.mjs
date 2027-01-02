import { rigScene } from "./explain-scenes-rig.mjs";
import { passages, sectionData } from "./explain-scenes-pressure-data.mjs";

/** @param {string} s */
const key = s => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** @type {Map<string, string[][]>} */
const script = new Map();
// Independent descriptions of the pressure balance, without case data.
/** @type {[RegExp,string,number][]} */
const balanceWords = [
  [/^oil and gas (?:push|flow|rush) up(?:ward)?[.!]?$/i, "push", 3],
  [/^heavy drilling mud (?:fills|holds down) the well[.!]?$/i, "weight", 2],
  [/^the (?:weight of the )?mud pushes back[.!]?$/i, "counter", -2],
];
/** @type {Record<string, any>} */
const actions = {};
for (const passage of passages) {
  for (const row of passage) {
    const cues = /** @type {string[][]} */ (row.slice(1));
    script.set(key(String(row[0])), cues);
    for (const [a,,say] of cues) actions[a] ??= { re: /(?!)/, say, focus: [800,450,1] };
  }
}

// Only reviewed, complete sentences can supply case-specific numbers or people.
// Never borrow a word time from an adjacent sentence.
/** @param {any} s */
export function pressureWords(s) {
  for (const [re,a,index] of balanceWords) {
    if (re.test(s.text) && s.words.at(index)) return [{a,at:s.words.at(index).start}];
  }
  return (script.get(key(s.text)) ?? []).flatMap(([a,word,say]) => {
    const w = s.words.find((/** @type {any} */ v) => key(v.text) === key(word));
    return w ? [{ a, at:w.start, say }] : [];
  });
}

/** @param {number} n @param {(i:number)=>string} fn */
const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join("");
const metal = 'fill="url(#sleeve)" stroke="#101e29" stroke-width="4"';
const materials = `<defs>
<linearGradient id="sleeve"><stop stop-color="#273849"/><stop offset=".18" stop-color="#9aafbc"/><stop offset=".3" stop-color="#f2f7ed"/><stop offset=".64" stop-color="#607e91"/><stop offset="1" stop-color="#192430"/></linearGradient>
<linearGradient id="slurry"><stop stop-color="#592914"/><stop offset=".35" stop-color="#dc9958"/><stop offset="1" stop-color="#703815"/></linearGradient>
<radialGradient id="candle"><stop stop-color="#ffb95c" stop-opacity=".55"/><stop offset="1" stop-color="#ffb95c" stop-opacity="0"/></radialGradient>
<radialGradient id="light"><stop stop-color="#86dfff" stop-opacity=".34"/><stop offset="1" stop-color="#021527" stop-opacity=".8"/></radialGradient>
<radialGradient id="air" cx=".35" cy=".24"><stop stop-color="white"/><stop offset=".4" stop-color="#9fece8" stop-opacity=".4"/><stop offset="1" stop-color="#80e1ed" stop-opacity=".84"/></radialGradient>
</defs>`;
const backdrop = `<rect width="1600" height="900" fill="url(#sky)"/><rect width="1600" height="900" fill="url(#light)"/>`;
const people = `<path fill="#06121e" d="M-98 100Q-98 15 0 15T98 100Z"/><circle cy="-24" r="44" fill="#102535"/><path d="M-48-29Q-43-91 0-82T48-29Z M-56-29H56" stroke="#e6ac55" fill="#e6ac55" stroke-width="9"/>`;
const panel = `<g id="desk">${backdrop}
<rect x="200" y="207" width="1200" height="450" rx="38" fill="url(#steel)" stroke="#0b1926" stroke-width="14"/>
<rect x="224" y="230" width="1152" height="404" rx="18" fill="#142837"/>
${repeat(2,i=>`<g transform="translate(${i?1080:520} 423)">
<circle r="182" ${metal}/><circle r="161" fill="#081825"/>
${repeat(41,j=>`<path transform="rotate(${j*6-120})" d="M0-150v${j%5?10:23}" stroke="#96b2bf" stroke-width="4"/>`)}
<text y="-35" fill="#e8f0ee" font-size="45">${i?'Kill line':'Drill pipe'}</text>
<text class="reading" y="49" fill="${i?'#a3e5ef':'#ffad61'}" font-size="66">${sectionData.readings[i]}</text></g>`)}
<circle id="ring" cx="520" cy="423" r="194" pathLength="1" stroke-dasharray="1 1" fill="none" stroke="#ff7444" stroke-width="10"/>
<g id="decision"><path d="M740 404l45 48 81-102" stroke="#87dab3" stroke-width="17" fill="none"/><text x="800" y="515" font-size="48" fill="#87dab3">SAFE</text></g>
<g id="marker"><path d="M800 540V590" stroke="#d9e4eb" stroke-width="15"/><path d="M838 760L776 668Q766 598 794 590Q818 586 822 618L852 632Q876 626 884 650Q912 650 914 684L926 760Z" fill="#bd884e" stroke="#302920" stroke-width="5"/></g>
<g id="observers">${repeat(2,i=>`<g transform="translate(${i?1340:260} 576) scale(1.44)">${people}</g>`)}</g>
<path id="chair" d="M675 720V504Q675 465 713 465H887Q925 465 925 504V720M620 710V585H666M980 710V585H934" fill="#142633" stroke="#93acb5" stroke-width="13"/></g>`;
const surface = 330 - 360 * sectionData.water / sectionData.rock;
/** A fixed scatter, the same on every frame. @param {number} i @param {number} k */
const at = (i,k) => (i*k)%1;
const stars = repeat(60,i=>`<circle cx="${(at(i,.6180339)*1600).toFixed(0)}" cy="${(40+at(i,.4142135)*120).toFixed(0)}" r="${1+i%3*.6}" fill="#cfe4f5" opacity="${.25+i%5*.1}"/>`);
const strataLines = repeat(9,i=>{
  const y = 356+i*40, c = ["#5d4632","#4a3a2d","#6b5138","#3f342c","#57422f"][i%5];
  return `<path d="M-100 ${y}Q300 ${y-16+i%3*9} 700 ${y+6}T1700 ${y-4}V${y+46}H-100Z" fill="${c}"/>` +
    `<path d="M-100 ${y}Q300 ${y-16+i%3*9} 700 ${y+6}T1700 ${y-4}" fill="none" stroke="#c49a6c" stroke-opacity=".22" stroke-width="3"/>`;
});
const grit = repeat(260,i=>`<ellipse cx="${(at(i,.7548776)*1600).toFixed(0)}" cy="${(350+at(i,.5698403)*350).toFixed(0)}" rx="${2+i%6}" ry="${1+i%3}" fill="${i%3?'#1d140d':'#b08a62'}" opacity="${.35+i%4*.1}"/>`);
const reservoir = `<path d="M-100 712Q380 668 800 672T1700 718V960H-100Z" fill="#7a5a34"/>
${repeat(240,i=>`<circle cx="${(at(i,.6180339)*1600).toFixed(0)}" cy="${(692+at(i,.7548776)*150).toFixed(0)}" r="${4+i%7}" fill="${i%3?'#1b120a':i%2?'#d9963f':'#9fd8bd'}" opacity="${i%3?.8:.72}"/>`)}
<path d="M-100 712Q380 668 800 672T1700 718" fill="none" stroke="#e3b271" stroke-width="5" opacity=".7"/>`;
const surfaceRig = `<g fill="url(#steel)" stroke="#0d1b27" stroke-width="3">
<path d="M610 160H990L968 184H632Z"/><rect x="640" y="184" width="34" height="34"/><rect x="926" y="184" width="34" height="34"/>
<rect x="588" y="214" width="150" height="26" rx="13"/><rect x="862" y="214" width="150" height="26" rx="13"/>
<rect x="850" y="124" width="92" height="36" fill="#d5dee4"/></g>
<path d="M756 160L788 62H812L844 160M768 124H832M776 98H824M768 124L824 98M776 98L832 124" fill="none" stroke="#d3e0e8" stroke-width="7"/>
<g fill="#ffd589">${repeat(9,i=>`<circle cx="${640+i*40}" cy="172" r="5"/>`)}<circle cx="800" cy="60" r="7" fill="#ff7a55"/></g>`;
const well = `<g id="column">
<rect x="-100" y="-100" width="1800" height="300" fill="#071a2c"/>${stars}
<rect x="-100" y="192" width="1800" height="150" fill="url(#water)"/>
<g id="rays" fill="#bfefff" opacity=".09">${repeat(6,i=>`<path d="M${90+i*270} 192l70 0 ${-60+i*18} 138 -46 0Z"/>`)}</g>
<path id="swell" d="M-100 192Q0 184 100 192T300 192T500 192T700 192T900 192T1100 192T1300 192T1500 192T1700 192" fill="none" stroke="#a9e4f5" stroke-width="5" opacity=".8"/>
<g id="snow" fill="#d9f3ff">${repeat(45,i=>`<circle cx="${(at(i,.6180339)*1600).toFixed(0)}" cy="${(205+at(i,.4142135)*115).toFixed(0)}" r="${1.5+i%3}" opacity="${.2+i%4*.09}"/>`)}</g>
${surfaceRig}
<rect x="-100" y="330" width="1800" height="630" fill="#3a2c20"/>${strataLines}${grit}
<rect x="-100" y="330" width="1800" height="630" fill="url(#shade)" opacity=".28"/>
<path d="M-100 336Q200 318 520 332T800 326T1120 334T1700 322" fill="none" stroke="#d6b98c" stroke-width="9"/>
${reservoir}
<ellipse id="glow" cx="800" cy="742" rx="430" ry="70" fill="#ff8a3c" opacity=".16"/>
<rect x="660" y="330" width="280" height="366" fill="#120c07" opacity=".55"/>
<rect id="outerWall" x="684" y="192" width="232" height="502" ${metal}/><rect x="720" y="192" width="160" height="502" fill="#091b27"/>
<rect id="mud" x="720" width="160" fill="url(#slurry)"/><g id="grains" fill="#ffd9a6">${repeat(34,i=>`<ellipse cx="${728+i*53%144}" rx="${3+i%4}" ry="${2+i%3}"/>`)}</g>
${repeat(5,i=>`<rect x="678" y="${372+i*66}" width="44" height="13" rx="4" ${metal}/><rect x="878" y="${372+i*66}" width="44" height="13" rx="4" ${metal}/>`)}
<g id="scale" stroke="white" stroke-width="5"><path d="M520 ${surface}H560M540 ${surface}V690M520 330H560M520 690H560"/>
<g stroke="none" fill="white" font-size="49"><text x="346" y="282">${sectionData.water.toLocaleString('en-US')} ft</text><text x="346" y="510">${sectionData.rock.toLocaleString('en-US')} ft</text></g></g>
<g id="forces">${repeat(3,i=>`<path d="M${657+143*i} 742v-91m-29 30 29-30 29 30" stroke="#ff764a" stroke-width="14" fill="none"/>`)}</g>
<path id="down" d="M800 374V571m-45-45 45 45 45-45" stroke="#faebbc" stroke-width="21" fill="none"/>
</g>`;
const soda = `<g id="soda">${backdrop}
<path d="M732 225V315C732 368 632 355 632 450V645Q632 700 682 700H918Q968 700 968 645V450C968 355 868 368 868 315V225Z" fill="#79dcd5" fill-opacity=".19" stroke="#acf1ec" stroke-width="9"/>
<path d="M644 440Q720 430 800 440T956 440V641Q956 688 910 688H690Q644 688 644 641Z" fill="url(#slurry)"/>
<g id="foam">${repeat(42,i=>`<circle cx="${668+i*71%265}" r="${4+i%10}" fill="url(#air)"/>`)}</g>
<path d="M668 617V463Q668 410 730 387" stroke="white" opacity=".42" stroke-width="19" stroke-linecap="round" fill="none"/>
<rect id="lid" x="712" y="195" width="176" height="54" rx="9" ${metal}/>
<g id="spritz">${repeat(52,()=>'<circle r="8" fill="#ffbc64"/>')}</g></g>`;

const context = `<g id="context">${backdrop}
<g id="lights">${repeat(sectionData.lost,i=>`<g><circle cx="${200+i*120}" cy="450" r="92" fill="url(#candle)"/><circle cx="${200+i*120}" cy="450" r="34" fill="#ffd694" stroke="#fff0d0" stroke-width="5"/><path d="M${200+i*120} 486V590" stroke="#d9a96a" stroke-opacity=".35" stroke-width="6"/></g>`)}</g>
<g id="landing">
<rect width="1600" height="520" fill="#2b3f5a" opacity=".55"/><ellipse cx="260" cy="520" rx="520" ry="150" fill="#d98a4b" opacity=".28"/><rect y="520" width="1600" height="380" fill="url(#water)"/>
<path d="M150 604L196 250H232L278 604M166 480H262M180 365H248M166 480L248 365M180 365L262 480" stroke="#8ba3b4" stroke-width="9" fill="none" opacity=".75"/>
<path d="M80 604H1520V720H80Z" fill="url(#steel)"/>
<g transform="translate(500 445)" fill="url(#steel)" stroke="#172f40" stroke-width="9">
<path d="M-195 0Q-127-210 80-114L347-58L385-144H433L414-8L98-6Q10 94-181 46Z"/>
<path d="M-171-19Q-113-111-63-114V-21Z" fill="#1a445a"/>
<path d="M-42-119V-171M-373-171H280M-80 53V111M65 41V111M-182 92L-158 112H130" fill="none" stroke="#b8cad4" stroke-width="15"/></g>
<g id="safety"><rect x="983" y="221" width="442" height="170" rx="12" fill="#142e3a" stroke="#8ca8b4" stroke-width="6"/>
<text x="1204" y="320" fill="white" font-size="49">Safety record</text></g>
${repeat(2,i=>`<g transform="translate(${1090+i*220} 505)">${people}</g>`)}</g>
<g id="coast"><rect y="312" width="1600" height="588" fill="url(#water)"/>
<path d="M0 222L240 270L332 346Q680 352 835 524T1600 630V900H0Z" fill="url(#strata)"/>
<ellipse id="field" cx="497" cy="436" rx="163" ry="40" fill="#201c16"/>
<g id="deep"><ellipse cx="1240" cy="740" rx="200" ry="44" fill="#14100b" stroke="#e3a04e" stroke-width="6"/><path d="M1240 332V700" stroke="#dfe9ee" stroke-width="9" stroke-dasharray="22 10"/>
<path d="M1150 290H1330L1312 318H1168Z" fill="url(#steel)"/><path d="M1216 290L1234 200H1246L1264 290" stroke="#d3e0e8" stroke-width="7" fill="none"/></g>
<path id="out" d="M341 241H1280m-70-60 70 60-70 60" pathLength="1" stroke-dasharray="1 1" stroke-width="18" stroke="#fac168" fill="none"/></g>
<g id="manifest"><path d="M270 320L735 300L782 150H818L865 300L1330 320L1300 665H300Z" stroke="#aec5ce" stroke-width="8" fill="#102536"/>
<path d="M752 245H848M766 200H834M752 245L834 200M766 200L848 245" stroke="#aec5ce" stroke-width="5" fill="none"/>
<path d="M360 665V730M560 665V730M1040 665V730M1240 665V730" stroke="#7f98a8" stroke-width="34"/><rect x="290" y="722" width="340" height="44" rx="22" fill="url(#steel)"/><rect x="970" y="722" width="340" height="44" rx="22" fill="url(#steel)"/>
<g id="heads">${repeat(sectionData.aboard,i=>`<circle cx="${332+i%18*55}" cy="${363+Math.floor(i/18)*44}" r="15" fill="#f2c77c"/>`)}</g></g></g>`;
const contextMotion = `
const context=inSet('count visit record shore spent offshore aboard');
O('context',+context);if(context)O('column',0);
O('lights',+(current==='count'));O('manifest',+(current==='aboard'));
O('landing',+inSet('visit record'));O('safety',show('record'));
O('coast',+inSet('shore spent offshore'));
X('field',{fill:show('spent')?'#939796':'#201c16'});O('out',show('offshore'));O('deep',show('offshore',1.2));X('out',{'stroke-dashoffset':1-show('offshore',1.7)});
for(const [id,a,seconds] of [['lights>g','count',.92],['heads>circle','aboard',1.4]]){
 const dots=$$('#'+id);
 dots.forEach((e,i)=>e.style.opacity=String(cue(a)?seg(t-cue(a).at,seconds*i/dots.length,seconds*i/dots.length+.12):0));
}
`;
const barriers = `<g id="control">
<rect id="waterIn" x="720" y="200" width="160" fill="url(#water)"/>
<path id="liner" d="M705 330V680H718V330ZM882 330V680H895V330Z" fill="url(#steel)" stroke="#e1eff4" stroke-width="3"/>
<g id="plug"><rect x="718" y="630" width="164" height="63" fill="url(#conc)"/><rect x="718" y="630" width="164" height="63" fill="url(#aggr)"/></g>
<path id="grouted" d="M655 690V396M945 690V396" stroke="url(#conc)" stroke-width="53" pathLength="2" stroke-dasharray="1 1"/>
<g id="stackTop">${repeat(3,i=>`<rect x="642" y="${224+i*36}" width="74" height="32" rx="5" ${metal}/><rect x="884" y="${224+i*36}" width="74" height="32" rx="5" ${metal}/>`)}<path d="M716 226V330M884 226V330" stroke="#e8b04a" stroke-width="12"/></g>
<g id="gate" ${metal}><path id="leftBlock" d="M560 262H720V322H560Z"/><path id="rightBlock" d="M880 262H1040V322H880Z"/></g>
<g id="packer"><rect x="720" y="336" width="160" height="46" rx="8" ${metal}/><path d="M722 359H878" stroke="#e8b04a" stroke-width="9"/></g>
<circle id="slug" cx="800" cy="640" r="29" fill="url(#air)" stroke="#d3fbf8" stroke-width="4"/>
<g id="verify"><circle cx="800" cy="643" r="69" fill="#132938" stroke="#ffc165" stroke-width="5"/><text x="800" y="675" font-size="98" fill="white">?</text></g>
<g id="reader" transform="translate(1120 285)">${people}<rect x="-114" y="47" width="228" height="115" rx="15" ${metal}/><circle cy="104" r="43" fill="#0e2634"/><path d="M0 104L-21 87" stroke="white" stroke-width="6"/></g>
<rect id="highlight" x="640" width="320" height="94" rx="18" stroke="#ffca67" stroke-width="8" fill="none"/>
</g>`;
const controlMotion = `
const kick=inSet('loss entry kick early valves dense reverse miss expand fall small large');
const sealing=inSet('seal lining grout annulus replace risk only below hidden check');
const layers=inSet('layers between base mechanical heavy watch last');
const missed=inSet('miss expand fall small large');
const rise=show('miss',4),grow=show('expand',4);
const bubble=inSet('small large')?show('large',.85):.34*rise+.66*grow;
O('slug',kick?(missed?1:show('entry')*(1-show('reverse',2))):0);
X('slug',{cy:missed?650-390*bubble:690-185*show('entry',2)+180*show('reverse',2),r:missed?14+56*bubble:27});
const closing=kick&&!missed?show('valves',.7):0;
O('stackTop',layers?.35+.65*show('last'):1);O('gate',kick&&!missed?show('early'):0);O('packer',layers?show('mechanical'):sealing?Math.max(show('replace'),show('hidden')):0);
const shut=closing;
X('leftBlock',{transform:'translate('+80*shut+' 0)'});X('rightBlock',{transform:'translate('+(-80*shut)+' 0)'});
if(kick||layers||sealing){
 const depth=kick?(missed?490:490-120*show('loss')+120*show('dense',1.2)):layers?490*show('heavy'):490;
 X('mud',{y:690-depth,height:depth});
 O('forces',kick?1:show('below'));O('down',kick&&!missed?show('dense'):0);
}
O('waterIn',+sealing);X('waterIn',{height:430*Math.max(show('replace',2),show('hidden'))});
O('liner',layers?1:sealing?Math.max(show('lining'),show('hidden')):0);
const base=layers?show('base'):sealing?Math.max(show('grout'),show('hidden')):0;
O('plug',base);X('plug',{transform:'translate(0 '+65*(1-base)+')'});
O('grouted',base);X('grouted',{'stroke-dashoffset':1-Math.max(show('annulus',1.3),show('base'),show('hidden'))});
O('verify',+inSet('hidden check'));O('reader',+inSet('check watch last'));
O('outerWall',sealing?Math.max(show('lining'),show('hidden')):1);
const target={base:610,mechanical:336,heavy:438,last:228,only:610,check:610,risk:240,between:410}[current];
O('highlight',target ? .8+.2*Math.sin(t*4):0);X('highlight',{y:target||0});
O('equipment',+inSet('motors lamps'));O('lamplight',show('lamps'));
`;

// Reuse the rig, valve stack, plume and drilling-fluid particles from deepWell.
/** @param {any} source */
function pressureScene(source) {
  return {
    title:"Well control", about:/\b(?:well|rig|mud|cement|gas)\b/i, film:/\b(?:drill pipe|blowout preventer|drilling mud)\b/i,
    actions,
    svg:(/** @type {any} */ d)=>materials+`<g id="platform">${source.svg(d)}
<g id="night"><rect x="-100" y="-100" width="1800" height="310" fill="#04101f" opacity=".3"/>${stars}
<path id="waves" d="M-100 232Q-50 224 0 232T100 232T200 232T300 232T400 232T500 232M1100 238T1200 238T1300 238T1400 238T1500 238T1600 238T1700 238M1000 246Q1050 238 1100 246T1200 246T1300 246T1400 246T1500 246" fill="none" stroke="#a9e4f5" stroke-width="4" opacity=".55"/>
<g fill="#ffd589">${repeat(8,i=>`<circle cx="${662+i*40}" cy="212" r="4"/><circle cx="${662+i*40}" cy="212" r="12" opacity=".2"/>`)}</g></g>
<path id="collar" d="M744 338H787M813 338H856" stroke="#15222d" stroke-width="17"/>
<path id="openPath" d="M800 459V242" stroke="#ffb55c" stroke-width="10" stroke-dasharray="20 14"/>
<g id="blast">${repeat(90,i=>`<circle r="${5+i%11}" fill="${i%4===0?'#d9f6e6':i%2?'#8a5c33':'#b98a55'}"/>`)}</g>
<ellipse id="floorMark" cx="800" cy="196" rx="150" ry="30" fill="none" stroke="#ffca67" stroke-width="6"/>
<g id="equipment"><rect x="660" y="111" width="79" height="39" rx="6" ${metal}/>
${repeat(5,i=>`<path d="M${673+i*12} 121v20" stroke="#1b3548" stroke-width="6"/>`)}
<g id="lamplight"><circle cx="910" cy="115" r="15" fill="#ffce67"/><path d="M910 115l-40-70h80Z" fill="#ffe793" opacity=".5"/></g></g></g>
<g text-anchor="middle" font-weight="700">${context}${well}${barriers}${soda}${panel}</g>`,
    draw: `{
      const night=D.cues.some(c=>c.a==='climb');
      const alias=night?{rises:'climb',divert:'routeMud',bop:'rubber',vent:'eruption',jet:'crown',shutFail:'attempt'}:{jet:'fountain',spread:D.cues.some(c=>c.a==='vapour')?'vapour':'mist',vent:'breakout',blow:'spark',shutFail:'gap',bop:'gap'};
      const cue=a=>D.cues.find(c=>c.a===(alias[a]||a));
      const P=(a,s)=>cue(a)?ease('out',seg(t,cue(a).at,cue(a).at+s)):0;
      ${source.draw}
    }
    const current=D.cues.filter(c=>c.at<=t).at(-1)?.a||D.cues[0].a;
    const inSet=list=>list.split(' ').includes(current);
    const desk=inSet('panel warning accepted question name');
    const replay=inSet('climb response routeMud unit rubber rams floor eruption crown uncertain attempt help');
    const deck=replay||inSet('fountain mist spark gap breakout vapour motors lamps');
    const stack=inSet('rubber rams uncertain attempt help gap');
    const wideRig=replay&&t<(cue('climb')?.at??0);
    if(replay){
      O('bop',1);O('ram',P('rams',.75));

      O('collar',P('rubber',.75));
      O('openPath',P('attempt',.9));
      X('openPath',{'stroke-dashoffset':-t*62});
      O('separator',P('unit',.6));O('route',P('routeMud',1));

    }else{O('collar',0);O('openPath',0);}
    O('lF',0);O('lV',0);
    if(!replay && inSet('fountain mist spark gap')){
      O('gas',P('mist',.55));
      O('bop',+stack);
    }
    const burst=D.cues.find(c=>c.a===(replay?'eruption':'breakout'))||D.cues.find(c=>c.a==='fountain');
    const force=burst&&burst.at<=t?ease('out',seg(t,burst.at,burst.at+1.2)):0;
    O('blast',+(force>0&&deck));
    if(force>0&&deck)$$('#blast circle').forEach((e,i)=>{
      const q=(t*.85+i*.6180339)%1,side=((i*.7548776)%1-.5),high=(150+120*((i*.5698403)%1))*force;
      e.setAttribute('cx',800+side*(22+250*q*q));e.setAttribute('cy',198-high*Math.sin(Math.PI*Math.min(1,q*.86)));e.style.opacity=String(force*(1-q*q*.8));
    });
    O('floorMark',current==='floor'?.5+.4*Math.sin(t*5):0);
    const bottle=inSet('bottle capOn turn fizz openCap spray');
    O('desk',+desk);O('platform',+deck);X('waves',{transform:'translate('+(22*Math.sin(t*1.1))+' 0)'});
    const dissolve=cue('bottle')&&current==='returnWell'?1-P('returnWell',1.25):0;
    O('soda',bottle?1:dissolve);O('column',+(!desk&&!deck&&!bottle));
    X('soda',{transform:'translate(800 450) scale('+(1+.42*dissolve*(1-dissolve))+') translate(-800 -450)'});
    const show=(a,s=.55)=>P(a,s);
    for(const e of $$('.reading'))e.style.opacity=String(show('warning'));
    O('ring',show('question'));X('ring',{'stroke-dashoffset':1-show('question',1)});
    O('marker',show('accepted')*(1-show('question')));
    X('marker',{transform:'translate(0 '+(60*(1-show('accepted')))+')'});
    O('decision',show('accepted')*(1-show('question')));
    O('observers',show('question')*(1-show('name')));O('chair',show('name'));
    X('chair',{transform:'translate(0 '+(140*(1-show('name')))+')'});
    const fill=Math.max(show('weight',1.5),show('lid',1));
    X('mud',{y:200,height:494*fill});O('scale',+inSet('section bed pool depth'));
    O('forces',Math.max(show('push'),show('pool'),show('returnWell'),show('counter'),show('hold')));
    if(inSet('counter hold'))X('mud',{y:200,height:494});
    X('forces',{transform:'translate(0 '+(-12*Math.sin(t*3))+')'});
    O('down',inSet('counter hold')?1:fill);X('down',{transform:'translate(0 '+(12*Math.sin(t*3))+')'});
    X('lid',{transform:'translate('+180*show('openCap')+' '+(-22*show('turn')-26*show('openCap'))+') rotate('+16*show('openCap')+' 800 220)'});
    O('foam',show('fizz'));$$('#foam circle').forEach((e,i)=>e.setAttribute('cy',665-212*((t*.47+i*.618)%1)));
    O('spritz',show('spray'));$$('#spritz circle').forEach((e,i)=>{
      const u=(t*1.35+i*.618)%1,side=((i*.7549)%1-.5);e.setAttribute('cx',800+side*(50+u*360));e.setAttribute('cy',232-(330+i%9*34)*u+430*u*u);e.setAttribute('r',6+i%5*2.4);e.style.opacity=String(1-u*.6);
    });
    ${controlMotion}
    if(!desk&&!deck&&!bottle){
      X('swell',{transform:'translate('+(40*Math.sin(t*.9))+' 0)'});
      $$('#snow circle').forEach((e,i)=>e.setAttribute('transform','translate('+((t*7+i*13)%46-23)+' '+(5*Math.sin(t+i))+')'));
      X('rays',{transform:'translate('+(26*Math.sin(t*.4))+' 0)'});O('glow',.14+.08*Math.sin(t*2.2));
      const top=+$('#mud').getAttribute('y'),tall=+$('#mud').getAttribute('height'),up=current==='reverse'||current==='dense'?-1:1;
      $$('#grains ellipse').forEach((e,i)=>{const q=((up*t*.09+i*.618)%1+1)%1;e.setAttribute('cy',top+8+q*Math.max(0,tall-16));e.style.opacity=tall>30?'.5':'0';});
    }
    ${contextMotion}
    O('control',+!(context||desk||deck||bottle));
    `
  };
}

// Separate related action vocabularies while sharing the same artwork and clock.
// A replay cannot inherit cues from the safety test or the bottle analogy.
/** @param {any} source */
export function pressureScenes(source) {
  const scene = pressureScene(source);
  /** @type {Record<string, typeof scene>} */
  const sections = {};
  for (const passage of passages) {
    const first = passage[0][1][0];
    if (/^r[A-Z]/.test(first)) { sections.pressureRig ??= rigScene(actions); continue; }
    const group = ["count","panel","fountain","visit"].includes(first) ? "pressureDeck"
      : first === "climb" ? "pressureNight"
      : first === "loss" ? "pressureKick"
      : ["seal","hidden"].includes(first) ? "pressureBarriers" : "pressureSection";
    const part = sections[group] ??= { ...scene, actions: {} };
    for (const row of passage) for (const [a] of row.slice(1)) part.actions[a] = actions[a];
  }
  return sections;
}

/** @param {string} name */
export const isPressure = name => /^pressure(?:Deck|Night|Kick|Barriers|Section|Rig)$/.test(name);
