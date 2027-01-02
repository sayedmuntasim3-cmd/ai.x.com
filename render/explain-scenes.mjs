import { pressureScenes, isPressure } from "./explain-scenes-pressure.mjs";
import { FRAME_LABELS } from "./graphics/frame-labels.mjs";
// The drawn scenes of the 20-60 second explanations and failure replays (docs/ANIMATION-10-FINAL.md, stage 3; the planner is
// render/explain-sequences.mjs). One scene is one cut-away of a kind of structure. It holds named ACTIONS ("water seeps under", "the
// base lifts"); an action shows only from the second the voice says it, so a drawing can never run ahead of the story or show what was
// not said. An action the voice gives only as a possibility ("it can slide") is drawn as a dashed ghost, never as a thing that happened.
// The scene has one clock for the whole explanation: its shots are drawn by different machines and still join exactly.
import { page, esc } from "./graphics/templates.mjs";
import { moreScenes } from "./explain-scenes-more.mjs";
import { flowScenes } from "./explain-scenes-flow.mjs";
import { builtScenes } from "./explain-scenes-built.mjs";
import { groundScenes } from "./explain-scenes-ground.mjs";
import { generalScenes } from "./explain-scenes-general.mjs";

const W = 1600, H = 900;
const C = Object.freeze({ ink: "#F1EADB", water: "#3FB6DC", deep: "#14577C", red: "#F0563B", amber: "#F5B041", rock: "#6B5442", rock2: "#4A3A2F" });

const DEFS = `<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0c2237"/><stop offset=".62" stop-color="#25506b"/><stop offset="1" stop-color="#3a6a80"/></linearGradient>
<linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#4cc3e6"/><stop offset=".18" stop-color="#2a8fb8"/><stop offset="1" stop-color="#0d3f60"/></linearGradient>
<linearGradient id="conc" x1="0" y1="0" x2="1" y2=".25"><stop stop-color="#cfd6d6"/><stop offset=".55" stop-color="#a7b2b6"/><stop offset="1" stop-color="#7c8a92"/></linearGradient>
<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#dfe8ee"/><stop offset=".45" stop-color="#8fa3b1"/><stop offset="1" stop-color="#4c5f6e"/></linearGradient>
<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#04101b" stop-opacity="0"/><stop offset="1" stop-color="#04101b" stop-opacity=".62"/></linearGradient>
<pattern id="aggr" width="120" height="90" patternUnits="userSpaceOnUse">${Array.from({ length: 26 }, (_, i) => `<ellipse cx="${(i * 47.3) % 120}" cy="${(i * 31.7) % 90}" rx="${2 + (i * 7 % 5)}" ry="${1.6 + (i * 5 % 4)}" fill="${i % 3 ? "#5f6d74" : "#e6eceb"}" opacity="${i % 3 ? .34 : .3}"/>`).join("")}</pattern>
<pattern id="strata" width="260" height="120" patternUnits="userSpaceOnUse"><rect width="260" height="120" fill="${C.rock}"/>${[14, 40, 71, 98].map((y, i) => `<path d="M0 ${y}q65 ${i % 2 ? -13 : 12} 130 0t130 0" stroke="${i % 2 ? "#8b6e55" : C.rock2}" stroke-width="${i % 2 ? 4 : 6}" fill="none" opacity=".75"/>`).join("")}${Array.from({ length: 14 }, (_, i) => `<circle cx="${(i * 71) % 260}" cy="${(i * 43) % 120}" r="${1.5 + i % 3}" fill="#c3a27f" opacity=".45"/>`).join("")}</pattern>
<pattern id="scree" width="150" height="120" patternUnits="userSpaceOnUse"><rect width="150" height="120" fill="#7c5a3f"/>${Array.from({ length: 22 }, (_, i) => `<path d="M${(i * 53) % 150} ${(i * 37) % 120}l${9 + i % 8} -${5 + i % 6}l${7 + i % 5} ${8 + i % 7}l-${10 + i % 6} ${5 + i % 4}z" fill="${i % 2 ? "#9c7552" : "#5d4230"}"/>`).join("")}</pattern>
<marker id="tipW" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.1" markerHeight="3.1" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#8fe6ff"/></marker>
<marker id="tipA" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.1" markerHeight="3.1" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${C.amber}"/></marker>
<marker id="tipR" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.1" markerHeight="3.1" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${C.red}"/></marker>
</defs>`;
const label = (/** @type {string} */ id, /** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ text, anchor = "start") => `<text class="lb" id="${id}" x="${x}" y="${y}" text-anchor="${anchor}">${esc(text)}</text>`;

/**
 * The page's own helpers. `P(a, s)`: 0..1 over `s` seconds from the word that says action `a` (0 when it is never said);
 * `G(a)`: the voice gave `a` only as a possibility. @type {string}
 */
const HELP = `
const X=(id,o)=>{const e=document.getElementById(id);if(e)for(const k in o)e.setAttribute(k,o[k]);return e;};
const O=(id,v)=>{const e=document.getElementById(id);if(e)e.style.opacity=String(Math.max(0,Math.min(1,v)));};
const cue=(a)=>D.cues.find((c)=>c.a===a);
const mix=(a,b,p)=>a+(b-a)*p;
const surf=(x0,x1,y,floor,t)=>{let d='M'+x0+' '+floor+'L'+x0+' '+y;for(let x=x0;x<=x1;x+=20)d+='L'+Math.min(x,x1)+' '+(y+3.2*Math.sin(x*.021+t*1.9)+2*Math.sin(x*.047-t*2.6)).toFixed(1);return d+'L'+x1+' '+y+'L'+x1+' '+floor+'Z';};
`;

/** @typedef {{ re: RegExp, say: string, neg?: boolean, fail?: boolean, focus: [number, number, number] }} Action */
/** @typedef {{ title: string, about: RegExp, need?: RegExp, film?: RegExp, facts?: (whole: string) => any, replay?: boolean, actions: Record<string, Action>, svg: (d: any) => string, draw: string }} Scene */

const flows = flowScenes({ W, H, C, label });
/** @type {Record<string, Scene>} */
export const SCENES = {
  // A concrete dam cut from side to side: what pushes it, what holds it, what gets under it.
  gravityDam: {
    title: "How the dam holds",
    about: /\bdams?\b/i,
    actions: {
      fill: { re: /\b(?:reservoir|dam|lake)\b[^.]{0,30}\b(?:is|was|being|began to|begins to) (?:completely )?(?:full(?! of (?!water))|fill(?:ed|s)?)\b|\bfull reservoir\b/i, say: "Reservoir full", focus: [470, 430, 1.12] },
      push: { re: /\bwater\b[^.]{0,30}\bpush(?:es|ed|ing)?\b[^.]{0,22}\b(?:on one side|sideways|against|harder|on (?:the|a) (?:dam|wall))\b|\bwater presses (?:on|against)\b/i, say: "Water pushes sideways", focus: [560, 470, 1.35] },
      weight: { re: /\b(?:weight of the (?:concrete|dam)|by being heavy|because of its weight|depends? (?:entirely |mostly )?on its (?:own )?weight|its own weight)\b/i, say: "Weight holds it", focus: [810, 450, 1.35] },
      taller: { re: /\b(?:its height was raised|height of the dam (?:was|is) raised|dam (?:was |is )?(?:made|built|raised) (?:taller|higher)|a taller dam)\b/i, say: "The dam grows taller", focus: [790, 300, 1.3] },
      sameBase: { re: /\bbase (?:was|is|were) (?:not|never) (?:widened|made wider|made any wider|enlarged)\b|\bwithout (?:a wider|widening (?:the|its)) base\b|\bwithout making its base (?:any )?wider\b/i, neg: true, say: "The base stays the same", focus: [830, 610, 1.45] },
      deeper: { re: /\b(?:holds? |holding )?deeper water\b|\bmore water behind (?:it|the dam)\b/i, say: "Deeper water, harder push", focus: [540, 420, 1.2] },
      seep: { re: /\b(?:water|it)\b[^.]{0,30}\b(?:seeps?|seeped|seeping|gets?|got|works? its way|forced its way)\b[^.]{0,30}\b(?:cracks?|rock|under|below|beneath|joints?|foundation)\b|\bwater under the dam\b/i, say: "Water seeps under", focus: [720, 700, 1.5] },
      uplift: { re: /\b(?:press(?:es|ed|ing)?|push(?:es|ed|ing)?|lift(?:s|ed|ing)?)\b[^.]{0,14}\bup(?:ward|wards)?\b|\bcalled uplift\b|\blift(?:ed|ing) (?:it )?off the\b[^.]{0,16}\b(?:floor|foundation|rock)\b/i, say: "Pressure lifts the base", focus: [820, 640, 1.5] },
      lighter: { re: /\bdam (?:is|was|becomes?|became|gets?|feels?) (?:effectively )?lighter\b|\bcarrying part of (?:its|the dam's) weight\b/i, say: "The dam gets lighter", focus: [830, 480, 1.3] },
      slide: { re: /\bslid(?:e|es|ing)?\b(?! (?:down|gate))/i, fail: true, say: "It can slide", focus: [860, 520, 1.12] },
      tip: { re: /\btip(?:s|ped|ping)?\b(?! off)|\boverturn(?:s|ed|ing)?\b/i, fail: true, say: "It can tip", focus: [860, 500, 1.12] },
      drains: { re: /\bdrains?\b[^.]{0,40}\b(?:into the foundation|water escape|under the dam|let)\b|\bdrill(?:ed|s)? drains\b/i, say: "Drains let water escape", focus: [800, 690, 1.45] },
    },
    svg: () => `<rect width="${W}" height="${H}" fill="url(#sky)"/>
<path d="M0 560L180 430 330 505 520 380 760 520 1010 400 1230 500 1420 410 1600 500V660H0Z" fill="#16384f" opacity=".75"/>
<path id="lake" fill="url(#water)"/><g id="glint" stroke="#d6f6ff" stroke-width="3" opacity=".35"/>
<rect x="0" y="640" width="${W}" height="260" fill="url(#strata)"/><path d="M0 640H1600" stroke="#b0916f" stroke-width="5"/>
<g id="wet"><path d="M0 643H1010Q900 770 640 800 300 820 0 790Z" fill="${C.deep}" opacity=".5"/></g>
<g id="paths" fill="none" stroke="#8fe6ff" stroke-width="7" stroke-linecap="round"><path class="sp" pathLength="1" d="M470 645C500 700 560 690 610 730S740 690 800 712 930 690 985 648"/><path class="sp" pathLength="1" d="M330 645C380 760 520 740 600 790S820 760 900 740 1010 720 1050 648"/><path class="sp" pathLength="1" d="M620 645C640 672 700 664 760 672S880 668 935 650"/></g>
<g id="dr" stroke="#dff7ff" stroke-width="9" stroke-linecap="round"><path d="M770 640V790M850 640V790"/><path class="esc" d="M770 780V600M850 780V610" stroke="#59d1f2" stroke-width="5" stroke-dasharray="14 18"/></g>
<path id="was" fill="none" stroke="${C.ink}" stroke-width="4" stroke-dasharray="14 11"/>
<g id="body"><path id="dam" fill="url(#conc)"/><path id="damT" fill="url(#aggr)"/><path id="damE" fill="none" stroke="#f3f6f4" stroke-width="5" stroke-linejoin="round"/>
 <g id="wt"><path id="wtA" stroke="${C.amber}" stroke-width="26" marker-end="url(#tipA)"/></g></g>
<path id="ghost" fill="none" stroke="${C.red}" stroke-width="7" stroke-dasharray="20 14"/>
<path id="slip" d="M700 641H975" stroke="${C.red}" stroke-width="10" stroke-linecap="round" stroke-dasharray="1" pathLength="1"/>
<g id="push" stroke="#8fe6ff" stroke-width="15">${[0, 1, 2, 3].map((i) => `<path class="pu" marker-end="url(#tipW)"/>`).join("")}</g>
<g id="up" stroke="#8fe6ff" stroke-width="16">${[735, 800, 865, 930].map((x) => `<path class="ua" data-x="${x}" marker-end="url(#tipW)"/>`).join("")}</g>
<g id="base" stroke="${C.red}" stroke-width="8" fill="none"><path d="M700 668V690H962V668"/></g>
${label("lW", 250, 610, "Reservoir")}${label("lP", 470, 380, "Water pressure", "end")}${label("lG", 1010, 440, "Weight")}${label("lB", 990, 706, "Same base")}${label("lU", 1010, 780, "Uplift")}${label("lD", 1010, 850, "Drains")}`,
    draw: `
const tall=P('taller',2.6),full=P('fill',4),deep=P('deeper',3),sl=G('slide')?0:P('slide',3.2),tp=G('tip')?0:P('tip',3.2),lt=Math.max(P('lighter',1.8),.45*P('uplift',2)),dr=P('drains',2.4);
const crest=mix(300,190,tall),lvl=mix(mix(520,345,Math.max(full,cue('fill')?0:.86)),crest+28,Math.max(deep,tall*.0));
const poly=(c)=>'M700 640V'+c+'H768L'+mix(768,790,.4)+' '+(c+70)+'L962 640Z';
for(const id of ['dam','damT','damE'])X(id,{d:poly(crest)});X('was',{d:poly(300)});O('was',tall*.75);
X('lake',{d:surf(-20,702+sl*70,lvl,645,t)});
const g=document.getElementById('glint');g.innerHTML=[0,1,2,3,4].map((i)=>{const x=((i*171+t*26)%720)-30;return '<path d="M'+x+' '+(lvl+26+i*21)+'h'+(46+i*9)+'"/>';}).join('');g.style.clipPath='none';
X('body',{transform:'translate('+(sl*78)+' 0) rotate('+(tp*13)+' 962 640)'});
const pp=P('push',1.3),ph=1+.34*Math.max(deep,tall*.35);
$$('.pu').forEach((e,i)=>{const y=lvl+48+i*(600-lvl-48)/3.2,L=(46+i*46)*ph*(.94+.06*Math.sin(t*3+i));e.setAttribute('d','M'+(676-L*pp)+' '+y+'H'+676);e.style.opacity=String(pp);});
O('lP',pp);X('lP',{y:lvl-22,x:660});O('lW',1);
const w=P('weight',1.4),len=mix(210,95,lt);X('wtA',{d:'M812 '+(600-len)+'V596'});O('wt',w);O('lG',w);
const sp=P('seep',3.4);$$('.sp').forEach((e,i)=>{const k=Math.max(0,Math.min(1,sp*1.35-i*.17));e.style.strokeDasharray=k<1?k+' 2':'.05 .03';e.style.strokeDashoffset=k<1?0:String(-t*.09);e.style.opacity=String(k>0?.95-.35*dr:0);});O('wet',sp*.85);
const u=P('uplift',1.6);$$('.ua').forEach((e,i)=>{const L=(64+10*Math.sin(t*3.2+i*1.1))*u*(1-.6*dr);e.setAttribute('d','M'+e.dataset.x+' 742V'+(742-L));e.style.opacity=String(u);});O('lU',u);
O('base',P('sameBase',.8)*(.72+.28*Math.sin(t*4)));O('lB',P('sameBase',.8));
O('dr',dr);O('lD',dr);const es=$('.esc');if(es)es.style.strokeDashoffset=String(-t*44);
const gh=Math.max(G('slide')?P('slide',1.6):0,G('tip')?P('tip',1.6):0),gt=G('tip')&&cue('tip')&&P('tip',.01)>0;
X('ghost',{d:poly(crest),transform:gt?'rotate('+(11*P('tip',2))+' 962 640) translate('+(G('slide')?46*P('slide',2):0)+' 0)':'translate('+(74*P('slide',2))+' 0)'});O('ghost',gh);
const br=Math.max(P('slide',1.2),P('tip',1.2));X('slip',{'stroke-dashoffset':1-br});O('slip',br);`,
  },
  // The same dam seen across its valley, from downstream: which end went first, and what the water did then.
  damAcrossValley: {
    title: "How it broke",
    about: /\bdams?\b/i,
    need: /\b(?:end|side|abutment|bank)\b/i,
    replay: true,
    actions: {
      soak: { re: /\bwater (?:pressed|pushed|seeped|soaked|seeping|soaking)\b[^.]{0,16}\b(?:into|in to|to)\b[^.]{0,22}\b(?:canyon|valley|walls?|banks?|abutments?|hillsides?|rock|it)\b/i, say: "Water soaks the banks", focus: [800, 430, 1.05] },
      soakUp: { re: /\b(?:rock|hill|bank|conglomerates?|sandstone|shale|clay|soil|earth|ground)\b[^.]{0,20}\b(?:soaked|drank|took) (?:(?:up|in) (?:the )?water|it (?:up|in))\b/i, say: "The rock drinks it in", focus: [1230, 470, 1.25] },
      slideThere: { re: /\b(?:against|on|beside) (?:that|the|an) (?:old|ancient|huge)(?: \w+)? landslide\b/i, say: "It leans on an old landslide", focus: [1180, 420, 1.2] },
      pressure: { re: /\badd(?:ed|ing) pressure\b|\bpressure (?:built|rose|grew|increased) (?:up |in(?:side)? )/i, say: "Pressure builds inside it", focus: [1240, 480, 1.55] },
      weak: { re: /\b(?:lost much of its strength|taking away strength|lowered the strength|fell apart)\b/i, say: "The wet rock weakens", focus: [1230, 440, 1.4] },
      slideMoves: { re: /\b(?:landslide|hillside|slope|bank)\b[^.]{0,24}\b(?:began to move|started to move|moved|gave way|slid|let go|broke loose)\b/i, say: "The old slide moves", focus: [1230, 420, 1.4] },
      pushEnd: { re: /\bpushed (?:on|against) the\b[^.]{0,18}\b(?:end|side) of the dam\b/i, say: "It pushes the dam", focus: [1090, 430, 1.5] },
      endGoes: { re: /\b(?:that|the|one|\w+) (?:end|side)\b[^.]{0,20}\b(?:gave way|broke away|broke|failed|went first)\b|\bblock broke (?:from|off) the \w+ (?:end|side)\b/i, fail: true, say: "That end gives way", focus: [1080, 450, 1.4] },
      rush: { re: /\bwater (?:rushed|poured|burst|tore|broke|blasted) through\b/i, fail: true, say: "Water rushes through", focus: [1060, 520, 1.25] },
      bothEnds: { re: /\b(?:both|two) (?:ends|sides) (?:broke|gave|failed|were carried)\b/i, fail: true, say: "Both ends break away", focus: [800, 480, 1.05] },
      otherEnd: { re: /\bthe \w+ side went too\b|\battacked the\b[^.]{0,20}\b(?:end|side)\b/i, fail: true, say: "The other side follows", focus: [560, 480, 1.3] },
      apart: { re: /\b(?:whole|entire) dam (?:came apart|broke apart|collapsed|was gone)\b|\bcame apart in\b/i, fail: true, say: "The dam comes apart", focus: [800, 480, 1.0] },
      stands: { re: /\b(?:only )?the (?:middle|cent(?:er|re))(?: section)? (?:stood|was left|remained)\b/i, fail: true, say: "Only the middle stands", focus: [800, 430, 1.35] },
    },
    svg: (d) => `<rect width="${W}" height="${H}" fill="url(#sky)"/><path d="M0 300L240 210 420 270 640 190 900 262 1150 180 1380 250 1600 190V600H0Z" fill="#173a50" opacity=".8"/>
<path id="lake" fill="url(#water)"/>
${[["L", 420, 625], ["R", 1180, 975]].map(([k, a, b]) => `<g id="sec${k}"><path d="M${a} 300H${b}V712H${k === "L" ? 590 : 1010}Z" fill="url(#conc)"/><path d="M${a} 300H${b}V712H${k === "L" ? 590 : 1010}Z" fill="url(#aggr)"/><path d="M${a} 300H${b}V712H${k === "L" ? 590 : 1010}Z" fill="none" stroke="#eef3f1" stroke-width="4"/></g>`).join("")}
<g id="secM"><path d="M625 300H975V712H625Z" fill="url(#conc)"/><path d="M625 300H975V712H625Z" fill="url(#aggr)"/><path d="M625 300H975V712H625Z" fill="none" stroke="#eef3f1" stroke-width="4"/>${[380, 460, 540, 620].map((y) => `<path d="M625 ${y}H975" stroke="#74838b" stroke-width="3" opacity=".6"/>`).join("")}</g>
<path d="M0 230L330 262 430 300 600 712V900H0Z" fill="url(#strata)"/><path id="right" d="M1600 210L1290 250 1172 300 1000 712V900H1600Z" fill="url(#strata)"/>
<g id="mass"><path d="M1600 232L1330 262 1180 306 1100 500 1230 640 1600 700Z" fill="url(#scree)"/><path d="M1180 306L1100 500 1230 640 1600 700" fill="none" stroke="${C.red}" stroke-width="7" stroke-dasharray="18 13" id="plane"/></g>
<path id="wetL" d="M0 330L300 330 455 370 590 690 420 800 0 800Z" fill="${C.deep}" opacity=".6"/><path id="wetR" d="M1600 330L1300 330 1148 370 1012 690 1180 800 1600 800Z" fill="${C.deep}" opacity=".6"/>
<path d="M560 712H1040L1180 900H420Z" fill="#54483c"/><path id="floor" d="M560 712H1040L1180 900H420Z" fill="url(#water)"/>
<g id="jetR"><path d="M1165 330Q1130 520 1030 712L1180 900H700L960 712 985 330Z" fill="url(#water)" opacity=".95"/><g id="fR" stroke="#e6fbff" stroke-width="7" stroke-linecap="round" fill="none"/></g>
<g id="jetL"><path d="M435 330Q470 520 570 712L420 900H900L640 712 615 330Z" fill="url(#water)" opacity=".95"/><g id="fL" stroke="#e6fbff" stroke-width="7" stroke-linecap="round" fill="none"/></g>
<g id="arr" stroke="${C.red}" stroke-width="22"><path d="M1330 420H1205" marker-end="url(#tipR)"/><path d="M1300 520H1170" marker-end="url(#tipR)"/></g><g id="ins" stroke="#9fe3f7" stroke-width="8" stroke-linecap="round" fill="none"/>
${label("lL", 60, 292, d.sides?.[0] ?? "", "start")}${label("lR", 1540, 292, d.sides?.[1] ?? "", "end")}${label("lM", 1545, 560, d.slide ? "Old landslide" : "", "end")}`,
    draw: `
const F=D.flip?-1:1;const map=$('#scene');map.setAttribute('transform',D.flip?'translate(1600 0) scale(-1 1)':'');$$('#scene .lb').forEach((e)=>{if(D.flip&&!e.dataset.f){e.dataset.f=1;const x=+e.getAttribute('x');e.setAttribute('transform','translate('+(2*x)+' 0) scale(-1 1)');e.setAttribute('text-anchor',e.getAttribute('text-anchor')==='end'?'start':'end');}});
const be=P('bothEnds',2.8),ap=Math.max(P('apart',3),be),go=Math.max(be,P('endGoes',2.2),P('rush',1.4)*.8),ot=Math.max(P('otherEnd',2.2),ap),r=Math.max(P('rush',1.8),go>.6?(go-.6)*1.2:0,ap),drop=Math.max(r*.35,ot*.8);
X('lake',{d:surf(330,1270,mix(322,560,drop),760,t)});
const s=P('soak',4);O('wetL',s*.55);O('wetR',s*.3+.34*P('soakUp',4)+.16*P('weak',2));
const mv=P('slideMoves',3),pe=P('pushEnd',2),k=mv*26+pe*30;X('mass',{transform:'translate('+(-k)+' '+(k*.42)+')'});const th=Math.max(P('slideThere',2),mv);O('mass',D.slide?th:0);O('plane',mv);O('lM',D.slide?th:0);const pr=P('pressure',1.5)*(1-go);O('ins',pr);if(pr>0){let h='';for(let i=0;i<14;i++){const q=(t*.35+i*.173)%1,x=1560-q*300-(i%3)*22,y=420+(i%5)*52+q*24;h+='<path d="M'+x+' '+y+'l-26 5" opacity="'+Math.sin(q*3.14).toFixed(2)+'"/>';}document.getElementById('ins').innerHTML=h;}
O('arr',Math.max(mv*.7,pe)*(1-.8*go));X('arr',{transform:'translate('+(-14*Math.sin(t*3.4))+' 0)'});
X('secR',{transform:'translate('+(-28*pe*(1-go)-170*go)+' '+(290*go*go)+') rotate('+(-34*go)+' 1090 700)'});O('secR',1-Math.max(0,go-.72)*3.4);
X('secL',{transform:'translate('+(150*ot)+' '+(300*ot*ot)+') rotate('+(32*ot)+' 510 700)'});O('secL',1-Math.max(0,ot-.72)*3.4);
O('jetR',r);O('jetL',Math.max(0,ot*1.3-.3));O('floor',Math.max(r*.9,ot));
const foam=(id,x0,x1,dir)=>{const e=document.getElementById(id);let h='';for(let i=0;i<16;i++){const q=((t*.62+i*.137)%1),x=mix(x0,x1,((i*.381)%1)),y=340+q*q*540;h+='<path d="M'+(x+dir*q*q*120)+' '+y+'q'+(dir*9)+' 22 '+(dir*17)+' 46" opacity="'+(.75*(1-q*.6)).toFixed(2)+'"/>';}e.innerHTML=h;};if(r>0)foam('fR',1000,1150,-1);if(ot>.2)foam('fL',450,600,1);
X('secM',{transform:'translate(0 '+(1.6*Math.sin(t*21)*Math.max(go*(1-go)*4,ot*(1-ot)*4))+')'});
O('lL',1);O('lR',1);`,
  },
  // A reinforced concrete slab on its column: water, rust, cracks, and the column punching through.
  concreteSlab: {
    title: "Inside the slab",
    about: /\b(?:concrete|slab|deck|rebar|reinforc\w+)\b/i,
    actions: {
      weaken: { re: /\bweaken(?:s|ed) (?:both )?(?:the )?concrete and (?:the )?(?:steel|reinforcement|rebar)\b/i, say: "Concrete and steel weaken", focus: [640, 410, 1.8] },
      hidden: { re: /\b(?:damage|deterioration) (?:was |is |lay )?(?:hidden |concealed )?(?:under|beneath|below) the surface of the (?:deck|slab|concrete)\b/i, say: "Damage below the surface", focus: [600, 415, 1.45] },
      underside: { re: /\b(?:on|along) the ceiling of (?:the |a )?(?:parking )?garage\b/i, say: "The garage ceiling", focus: [720, 570, 1.25] },
      visibleCrack: { re: /\b(?:a )?crack in (?:a|the) wall is (?:easy to see|visible)\b/i, say: "A visible wall crack", focus: [780, 410, 1.15] },
      embedded: { re: /\b(?:rust|corrosion) (?:hidden )?inside (?:a |the )?(?:concrete slab|reinforced concrete|concrete deck)\b/i, say: "Corrosion inside the slab", focus: [585, 406, 2] },
      bond: { re: /\b(?:steel|rebar|reinforcement)(?: inside)? (?:is |was )?(?:losing its grip|lost its grip|losing (?:its )?bond|lost (?:its )?bond)\b/i, say: "The steel loses its grip", focus: [640, 410, 2.2] },
      flat: { re: /\b(?:waterproofing|membrane|deck surface) (?:had not been|was not|was never) sloped\b/i, neg: true, say: "No slope for drainage", focus: [840, 320, 1.3] },
      deterioration: { re: /\b(?:standing water|ponding|rainwater) (?:had |has )?(?:badly |severely )?damaged (?:the )?concrete (?:slab|deck)\b/i, say: "Water damages the concrete", focus: [640, 360, 1.6] },
      spent: { re: /\b(?:waterproofing|membrane|coating) (?:was|is|had gone) (?:well )?(?:beyond|past) its (?:useful|service) life\b/i, say: "Waterproofing at end of life", focus: [720, 315, 1.7] },
      wet: { re: /\b(?:soaked by rain|splashed by|water (?:sat|stood|pooled|collected|ponded) on|standing water|rainwater sat)\b/i, say: "Water on the surface", focus: [800, 250, 1.3] },
      layer: { re: /\bwaterproof(?:ing|ed)?\b[^.]{0,24}\blayer\b|\bwaterproof (?:membrane|coating)\b/i, say: "A waterproof layer", focus: [700, 290, 1.5] },
      layerFails: { re: /\b(?:that|the) (?:waterproofing|layer|membrane|coating)\b[^.]{0,24}\b(?:failed|wore out|broke down|cracked|was gone)\b/i, say: "The layer fails", focus: [640, 300, 1.6] },
      waterIn: { re: /\bwater\b[^.]{0,20}\b(?:reach(?:es|ed)?|gets?|got|seep(?:s|ed)|soak(?:s|ed)|works? its way|let in)\b[^.]{0,24}\b(?:steel|rebar|inside|slab|concrete)\b|\blet in more water\b/i, say: "Water reaches the steel", focus: [640, 390, 1.6] },
      rust: { re: /\b(?:steel|rebar|bars?|reinforcement) (?:rusts|rusted|begins to rust|began to rust|corrodes|corroded)\b|\brusting (?:rebar|steel|bars?)\b|\bmeans more rust\b/i, say: "The steel rusts", focus: [640, 420, 1.8] },
      expand: { re: /\brust (?:takes up|needs) more (?:room|space)\b|\bit expands\b|\brust expands\b/i, say: "Rust takes more room", focus: [640, 420, 2.0] },
      outward: { re: /\bpush(?:es|ed) outward (?:on|against) (?:the )?(?:surrounding )?concrete\b/i, say: "Pressure spreads outward", focus: [575, 402, 2.1] },
      crack: { re: /\bconcrete (?:cracks|cracked|splits|split|begins to crack|began to crack)\b/i, say: "The concrete cracks", focus: [640, 400, 1.6] },
      spall: { re: /\bspalling\b|\bconcrete (?:flakes|flaked|breaks? off|fell away|falls away)\b|\bflaking and breaking of the concrete\b/i, say: "Pieces break off", focus: [600, 520, 1.5] },
      load: { re: /\b(?:weight|load) (?:on|of) (?:the|a) (?:slab|deck|floor)\b|\b(?:planters?|pavers?|people|cars) (?:added|adds|put) (?:more )?(?:weight|load)\b/i, say: "Weight on the slab", focus: [800, 250, 1.15] },
      punch: { re: /\bpunch(?:es|ed|ing)?(?: shear| through)\b|\bpushed down around the column\b|\bcone of concrete breaks\b/i, fail: true, say: "The column punches through", focus: [980, 420, 1.4] },
      drop: { re: /\bslab (?:drops|dropped|falls|fell|came down|gives way|gave way)\b/i, fail: true, say: "The slab drops", focus: [920, 460, 1.0] },
      thick: { re: /\bslabs? thick enough\b|\bthicker slab\b/i, say: "Thickness at the column", focus: [980, 400, 1.5] },
      steelThere: { re: /\benough steel\b|\bmore steel (?:there|around the columns?|over the columns?)\b/i, say: "Steel at the column", focus: [980, 390, 1.6] },
    },
    svg: () => { const slab = "M-60 320H1660V500H-60Z", bars = [120, 250, 380, 510, 640, 770, 900, 1060, 1190, 1320, 1450, 1580]; return `<rect width="${W}" height="${H}" fill="#0f2536"/><rect width="${W}" height="330" fill="url(#sky)"/><rect y="500" width="${W}" height="400" fill="#101c27"/>
<g opacity=".55">${[130, 480, 1330].map((x) => `<path d="M${x} 822q14 -44 60 -46h86q44 2 66 44l34 8v34h-262v-32z" fill="#23384a"/><circle cx="${x + 56}" cy="862" r="21" fill="#0a141d"/><circle cx="${x + 196}" cy="862" r="21" fill="#0a141d"/>`).join("")}</g><rect y="872" width="${W}" height="28" fill="#2b3a46"/>
<path id="fallcone" d="M905 320L1055 320 1110 500H850Z" fill="url(#conc)"/>
<g id="deck"><path d="${slab}" fill="url(#conc)" id="slabA"/><path d="${slab}" fill="url(#aggr)"/>
<path id="damp" d="M330 322C380 520 430 470 520 480S760 520 800 440 900 380 960 322Z" fill="#1d5a78" opacity=".5"/>
<path d="M-60 455H1660" stroke="#6b7d88" stroke-width="13"/><path d="M-60 365H1660" stroke="#6b7d88" stroke-width="13"/>
${bars.map((x, i) => `<g class="bar" data-i="${i}" transform="translate(${x} 408)"><circle class="halo" r="24" fill="#b4531d"/><circle r="20" fill="url(#steel)" stroke="#33424d" stroke-width="3"/><circle class="ru" r="20" fill="#8c3d14"/><path class="ru" d="M-12 -9l9 5M3 -13l8 9M-8 9l12 -4" stroke="#e08a43" stroke-width="4"/></g>`).join("")}
<g id="radial" stroke="${C.amber}" stroke-width="4" fill="none">${[510,640].flatMap(x=>[0,90,180,270].map(a=>`<path transform="translate(${x} 410) rotate(${a})" d="M40 0H64" marker-end="url(#tipA)"/>`)).join("")}</g>
<g id="inspection" fill="none" stroke="${C.amber}" stroke-width="7" stroke-linecap="round">
<path id="below" d="M415 350H785V472H415Z" pathLength="1"/>
<path id="ceiling" d="M120 501H880" pathLength="1"/>
<path id="level" d="M345 311H1240" pathLength="1"/>
<circle id="bond" cx="640" cy="410" r="36" pathLength="1"/>
</g><g id="pool"><path id="poolS" fill="url(#water)"/></g>
<path id="mem" d="M-60 315H1660" stroke="#20262b" stroke-width="13"/><path id="memX" d="M438 315H466M606 315H640M797 315H830" stroke="#0f2536" stroke-width="15"/><path id="memB" d="M440 315l20 -9 14 13 18 -12 15 11M610 315l17 -10 13 12 21 -12 16 11M800 315l17 -9 15 12 20 -13" stroke="${C.red}" stroke-width="9" fill="none"/>
<g id="cr" fill="none" stroke="#24120d" stroke-width="9" stroke-linejoin="round">${["M640 385l-16 -24 18 -18 -10 -23", "M510 385l12 -28 -15 -15 9 -22", "M640 432l-22 22 14 20 -18 26", "M510 432l26 20 -12 24 20 24", "M664 408l32 10 22 -14 30 8 22 -4", "M486 408l-30 8 -22 -12 -32 10"].map((d) => `<path class="ck" pathLength="1" d="${d}"/>`).join("")}</g>
<path id="hole" d="M452 502L486 452 560 440 640 448 700 502Z" fill="#101c27"/>
<g id="punch" stroke="${C.red}" stroke-width="11" fill="none" stroke-linejoin="round"><path class="pk" pathLength="1" d="M906 498l-14 -40 -22 -34 -12 -52 -26 -52"/><path class="pk" pathLength="1" d="M1054 498l16 -42 20 -30 14 -54 24 -52"/></g>
</g>
<g id="chunks" fill="#a7b2b6" stroke="#56646c" stroke-width="4"><path class="ch" d="M470 500l24 -44 58 -10 22 54z"/><path class="ch" d="M580 500l8 -48 56 -2 44 50z"/><path class="ch" d="M540 500l14 -26 34 4 10 22z"/></g>
<rect id="col" x="906" y="500" width="148" height="400" fill="url(#conc)"/><rect x="906" y="500" width="148" height="400" fill="url(#aggr)"/><path d="M906 500V900M1054 500V900" stroke="#eef3f1" stroke-width="4"/>
<g id="wallStudy"><rect x="460" y="180" width="610" height="435" fill="url(#conc)" stroke="#eef3f1" stroke-width="6"/><rect x="460" y="180" width="610" height="435" fill="url(#aggr)"/><path d="M750 180l30 60 -50 60 75 120 -20 48 45 82 -28 65" stroke="#1b2932" stroke-width="12" fill="none"/></g>
<g id="drops" fill="#8fe6ff"/>
<g id="ld" stroke="${C.amber}" stroke-width="20">${[640, 800, 1160, 1320].map((x) => `<path d="M${x} 150V262" marker-end="url(#tipA)"/>`).join("")}</g>
<g id="th" stroke="${C.amber}" stroke-width="8"><path d="M880 330V490" marker-start="url(#tipA)" marker-end="url(#tipA)"/></g><g id="st" stroke="${C.amber}" stroke-width="11" fill="none"><path d="M820 356H1140M860 356V470M940 356V470M1020 356V470M1100 356V470"/></g>
${label("lS", 1530, 562, "Concrete slab", "end")}${label("lC", 1090, 660, "Column")}${label("lR", 360, 560, "Steel rebar")}`; },
    draw: `
const wt=Math.max(P('wet',2.4),.75*P('waterIn',1)),dn=G('drop')?0:P('drop',1.5),pu=G('punch')?0:P('punch',1.6),fall=dn*dn*250;
X('poolS',{d:surf(250,1500,mix(318,cue('wet')?.standing?284:314,wt),322,t)});O('pool',wt);
O('memB',P('layerFails',1.2));O('memX',P('layerFails',1.2));O('pool',wt*(1-.62*(P('layer',1)*(1-P('waterIn',1.5)))));
const wi=P('waterIn',4);O('damp',wi*.62);const dp=$('#drops');let h='';if(wi>0)for(let i=0;i<14;i++){const q=(t*.42+i*.173)%1,x=430+((i*97)%430);h+='<ellipse cx="'+(x+6*Math.sin(q*9+i))+'" cy="'+(325+q*(wi*150)+fall)+'" rx="5" ry="9" opacity="'+(.9*(1-q*.7)).toFixed(2)+'"/>';}
if(cue('wet')?.rain&&P('wet',1)>0&&!wi)for(let i=0;i<22;i++){const q=(t*1.25+i*.137)%1,x=((i*173)%1500)+40;h+='<path d="M'+x+' '+(q*290)+'l-5 26" stroke="#9fdcf2" stroke-width="4" opacity=".6"/>';}dp.innerHTML=h;
O('wallStudy',P('visibleCrack',.5)*(1-P('embedded',.4)));
const survey=Math.max(P('weaken',2.4),P('hidden',1.6),P('deterioration',2.4));
for(const [id,v] of [['below',survey*(1-P('embedded',1))],['ceiling',P('underside',2)*(1-P('embedded',1))],['level',Math.max(P('flat',2)*(1-P('wet',1)),P('spent',2))],['bond',Math.max(P('bond',2),P('weaken',3)*(1-P('hidden',1)))]]){
 X(id,{'stroke-dasharray':'1 1','stroke-dashoffset':1-v});O(id,v);
}
O('mem',Math.max(.25,P('layer',1),P('flat',1),P('spent',1),P('layerFails',.1)));
const ru=Math.max(P('rust',3),P('embedded',2)),ex=P('expand',2.6),near=(i)=>i===3||i===4?1:i===2||i===5?.55:.12;
$$('.bar').forEach((e)=>{const n=near(+e.dataset.i),hl=e.querySelector('.halo');hl.setAttribute('r',20+ex*n*(21+2*Math.sin(t*2.4)));hl.style.opacity=String(Math.max(ru*.5,ex)*n);e.querySelectorAll('.ru').forEach((r)=>{r.style.opacity=String(ru*Math.min(1,n*1.1));});});
const outward=P('outward',2);O('radial',outward*(1-P('crack',.6)));
$$('#radial path').forEach(e=>e.setAttribute('d','M40 0H'+(42+22*outward)));
const ck=Math.max(P('crack',2.4),P('spall',.6));$$('.ck').forEach((e,i)=>{e.style.strokeDasharray='1';e.style.strokeDashoffset=String(1-Math.max(0,Math.min(1,ck*1.5-i*.1)));e.style.opacity=String(ck>0?1:0);});
const sp=P('spall',1);O('hole',sp);$$('.ch').forEach((e,i)=>{const q=Math.max(0,P('spall',1.7+i*.35)),y=q*q*390;e.setAttribute('transform','translate('+((i-1)*26*q)+' '+Math.min(372,y)+') rotate('+((i-1)*46*q)+' 560 480)');e.style.opacity=String(sp>0?1:0);});
O('ld',P('load',1)*(1-dn));X('ld',{transform:'translate(0 '+(9*Math.sin(t*3))+')'});
$$('.pk').forEach((e)=>{e.style.strokeDasharray='1';e.style.strokeDashoffset=String(1-Math.max(pu,P('punch',1.6)));e.style.opacity=String(P('punch',.3));});
X('deck',{transform:'translate(0 '+(fall+10*pu)+')'});O('fallcone',pu>0?1:0);
O('th',P('thick',1));O('st',P('steelThere',1.2));O('lS',1-dn);O('lC',Math.max(P('punch',1),P('thick',1),P('steelThere',1),P('load',1)));O('lR',Math.max(ru,wi)*(1-sp));`,
  },
  ...moreScenes({ W, H, C, label }),
  ...flows,
  ...pressureScenes(flows.deepWell),
  ...builtScenes({ W, H, C, label }),
  ...groundScenes({ W, H, C, label }),
  ...generalScenes({ W, H, C }),
};

/** Camera, captions and the frame round every scene. @type {{ seconds: number, html: (d: any, f: any) => string }} */
export const EXPLAIN_SCENE = {
  seconds: 30,
  html(d, f) {
    const scene = SCENES[d.scene];
    if (!scene || !Array.isArray(d.cues) || !d.cues.length || !Array.isArray(d.shots) || !(d.span > 0) || !(d.offset >= 0) || d.offset >= d.span ||
        d.cues.some((/** @type {any} */ c) => !scene.actions[c.a] || !(c.at >= 0) || c.at > d.span)) throw new Error("explain scene: not a valid sequence");
    const data = { ...d, cues: d.cues.map((/** @type {any} */ c) => ({ ...c, say: c.say ?? scene.actions[c.a].say })) };
    const top = Math.max(50, Math.round((f.bar ?? 0) * H));
    const rail = H - top - 112;
    return page({ frame: { ...f, seconds: d.span, clockOffset: d.offset }, data, ground: "night",
      css: `svg.ex{position:absolute;inset:0;width:100%;height:100%;display:block}.lb{font:700 43px var(--text);fill:${C.ink};paint-order:stroke;stroke:#071522;stroke-width:9px;stroke-linejoin:round;opacity:0}
.cap{font:800 60px var(--display);fill:#fff;paint-order:stroke;stroke:#071522;stroke-width:9px;stroke-linejoin:round}.kk{font:800 42px var(--text);letter-spacing:3px;fill:${C.amber};paint-order:stroke;stroke:#071522;stroke-width:8px}.nt{font:600 ${isPressure(d.scene)?44:41}px var(--text);fill:#c5d3dc}`,
      body: `<svg class="ex" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${DEFS}<g id="cam"><g id="scene">${scene.svg(d)}</g></g>
<rect y="600" width="${W}" height="300" fill="url(#shade)"/><text class="kk" x="88" y="${top + 53}">${esc(String(d.title ?? scene.title).toUpperCase())}</text>
<rect y="${rail}" width="1600" height="200" fill="#071522"/><path d="M88 ${rail}h1424" stroke="${C.amber}" stroke-width="3"/>
${(d.g?.notes ?? []).map((/** @type {any} */ n, /** @type {number} */ i) => { const w = String(n.text).length * 27 + 56; return `<g class="say" id="say${i}" opacity="0"><rect x="${1540 - w}" y="${top - 2}" width="${w}" height="78" rx="10" fill="#071522" stroke="${C.amber}" stroke-width="3"/><text x="${1540 - w / 2}" y="${top + 53}" text-anchor="middle" style="font:800 48px var(--text);fill:#fff">${esc(String(n.text))}</text></g>`; }).join("")}
<text class="cap" id="cap" x="88" y="${rail+73}"></text><text class="nt" x="1512" y="${rail+72}" text-anchor="end">Schematic</text></svg>`,
      seek: `${HELP}
const P=(a,s)=>{const c=cue(a);return c&&t>=c.at?ease('out',seg(t,c.at,c.at+s)):0;},G=(a)=>Boolean(cue(a)&&cue(a).ghost);
// A scene's own code returns only from itself: an early return once left the camera out and a finished drawing stood frozen.
${isPressure(d.scene)&&d.scene!=="pressureRig"?scene.draw:"(()=>{"+scene.draw+"})();"}
(D.g&&D.g.notes||[]).forEach((n,i,all)=>{const e=document.getElementById('say'+i),next=all[i+1];if(e)e.setAttribute('opacity',String(next&&t>=next.at?0:ease('out',seg(t,n.at,n.at+.6))));});
let sh=D.shots[0];for(const s of D.shots)if(t>=s.from-1e-6)sh=s;
const u=seg(t,sh.from,sh.to),z=sh.z*(1+.07*ease('inOut',u)),hw=${W / 2}/z,hh=${(rail-top)/2}/z,cx=Math.max(hw,Math.min(${W}-hw,sh.x+16*Math.sin(t*.5))),cy=Math.max(hh,Math.min(${H}-hh,sh.y+(D.scene==="deepWell" && sh.z===1 ? 100 : 0)));
$('#cam').setAttribute('transform','translate(${W / 2} ${(rail+top)/2}) scale('+z+') translate('+(-cx)+' '+(-cy)+')');
if(${isPressure(d.scene) && d.scene !== "pressureRig"}){
 $('.kk').textContent=context?(current==='count'?'IN MEMORY':current==='aboard'?'ON BOARD':inSet('visit record')?'THE VISIT':'OFFSHORE'):bottle?'PRESSURE':stack?'BLOWOUT PREVENTER':desk?'THE TEST':'WELL CONTROL';
 $('.nt').textContent=bottle?'Analogy':'Schematic';
 const view=(a)=>{
  if(['fountain','mist','spark','breakout','vapour','motors','lamps','floor','eruption','crown','routeMud','unit'].includes(a))return [800,a==='floor'?200:181,a==='floor'?2.35:a==='motors'||a==='lamps'?2.3:2.04];
  if(['gap','rubber','rams','uncertain','attempt'].includes(a))return [800,a==='rams'?340:366,a==='rams'?2.25:1.92];
  if(a==='help')return [800,300,1.18];
  if(a==='climb')return [800,340,1.24];if(a==='response')return [800,300,1.36];
  const column={section:[800,430,1],bed:[770,450,1.03],pool:[780,480,1.08],depth:[740,440,1.04],push:[800,590,1.42],weight:[800,420,1.12],counter:[800,560,1.36],
   returnWell:[800,560,1.3],lid:[800,340,1.18],hold:[800,450,1.04],loss:[800,380,1.18],entry:[800,600,1.55],kick:[800,600,1.72],early:[800,450,1.15],valves:[800,330,1.6],
   dense:[800,450,1.2],reverse:[800,600,1.45],miss:[800,520,1.35],expand:[800,380,1.4],fall:[800,300,1.5],small:[800,620,1.9],large:[800,300,1.6],
   seal:[800,440,1.05],lining:[800,520,1.3],grout:[800,640,1.9],annulus:[800,540,1.45],replace:[800,420,1.1],risk:[800,330,1.4],only:[800,480,1.2],below:[800,640,1.55],
   hidden:[800,630,1.75],check:[900,430,1.18],layers:[800,450,1],between:[800,430,1.18],base:[800,630,1.75],mechanical:[800,370,1.75],heavy:[800,480,1.25],watch:[960,370,1.45],last:[800,290,1.6]};
  return column[a]||[800,450,1];
 };
 let n=0;D.cues.forEach((c,i)=>{if(t>=c.at)n=i;});
 const here=D.cues[n],to=view(here.a),from=n?view(D.cues[n-1].a):[to[0],to[1],to[2]*.94];
 const k=ease('inOut',seg(t,n?here.at:0,(n?here.at:0)+1.3)),push=1+.012*Math.min(6,Math.max(0,t-(n?here.at:0)));
 const still=context||desk||bottle;
 const wide=wideRig?[800,269,1.22]:null;
 const x1=still?800:wide?wide[0]:from[0]+(to[0]-from[0])*k;
 const y1=still?450:wide?wide[1]:from[1]+(to[1]-from[1])*k;
 const z1=still?1+.012*(t-(n?here.at:0)>6?6:Math.max(0,t-(n?here.at:0))):(wide?wide[2]:from[2]+(to[2]-from[2])*k)*push;
 $('#cam').setAttribute('transform','translate(800 '+(${(rail+top)/2}+5*Math.sin(t*.4))+') scale('+z1+') translate('+(-x1)+' '+(-y1)+')');
}
 // The name plates of the general drawings stay whole on the screen: under the heading, above the caption, whatever the camera does.
const S1=innerWidth/${W};$$('.tg').forEach((n)=>{n.removeAttribute('transform');const r=n.getBoundingClientRect(),m=n.getScreenCTM();if(!r.width||!m)return;
 const dx=Math.max(0,40*S1-r.left)-Math.max(0,r.right-${W - 40}*S1),dy=Math.max(0,${top + 80}*S1-r.top)-Math.max(0,r.bottom-${rail - 12}*S1);
 if(dx||dy)n.setAttribute('transform','translate('+dx/m.a+' '+dy/m.a+')');});
 ${FRAME_LABELS}
fitLabels('.lb',${(top+90)/H},${(rail-20)/H});
let now=null;for(const c of D.cues)if(t>=c.at)now=c;const cap=$('#cap');cap.textContent=now?((now.conditional||now.ghost?'Possible: ':'')+now.say):'';cap.style.fontSize='60px';
if(now){
  const size=Math.max(42,Math.min(60,60*1150/Math.max(1,cap.getComputedTextLength())));
  cap.style.fontSize=size+'px';
  const q=ease('out',seg(t,now.at,now.at+.45));cap.style.opacity=String(q);cap.setAttribute('transform','translate(0 '+(8*(1-q))+')');}` });
  },
};
