// General cut-aways for any story (render/explain-general.mjs chooses them from the meaning of a sentence). Same contract as
// render/explain-scenes.mjs: `actions`, `svg`, `draw`; a thing shows only from the second the voice says it. Every word on the screen is a
// word of that sentence (`d.g`), or a plain name of what is drawn. Nothing here belongs to one story.

/** @param {{ W: number, H: number, C: any }} kit */
export const generalScenes = ({ W, H, C }) => {
  const e = (/** @type {any} */ v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  /** A name on the drawing, on its own dark plate: 46 px of 900 (5 %). */
  const tag = (/** @type {string} */ id, /** @type {number} */ x, /** @type {number} */ y, /** @type {any} */ text, anchor = "start", color = C.ink) => {
    if (!text) return "";
    y = Math.max(230, Math.min(690, y));
    const t = String(text), w = t.length * 25 + 40;
    x = anchor === "end" ? Math.max(210 + w, Math.min(1390, x)) : anchor === "middle" ? Math.max(210 + w / 2, Math.min(1390 - w / 2, x)) : Math.max(230, Math.min(1390 - w, x));
    const left = anchor === "end" ? x - w + 20 : anchor === "middle" ? x - w / 2 : x - 20;
    return `<g id="${id}"><g class="tg"><rect x="${left}" y="${y - 46}" width="${w}" height="64" rx="8" fill="#06131f" opacity=".82"/><text x="${x}" y="${y}" text-anchor="${anchor}" style="font:700 46px var(--text);fill:${color}">${e(t)}</text></g></g>`;
  };
  /** A solid seen a little from above and from the right: front, top, side. */
  const box = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {string} */ fill, d = 46, extra = "") =>
    `<g ${extra}><path d="M${x} ${y}L${x + d} ${y - d * .6}H${x + w + d}L${x + w} ${y}Z" fill="${fill}"/><path d="M${x} ${y}L${x + d} ${y - d * .6}H${x + w + d}L${x + w} ${y}Z" fill="#fff" opacity=".28"/><path d="M${x + w} ${y}L${x + w + d} ${y - d * .6}V${y + h - d * .6}L${x + w} ${y + h}Z" fill="${fill}"/><path d="M${x + w} ${y}L${x + w + d} ${y - d * .6}V${y + h - d * .6}L${x + w} ${y + h}Z" fill="#000" opacity=".42"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/><path d="M${x} ${y}H${x + w}" stroke="#fff" stroke-width="3" opacity=".5"/></g>`;
  const sky = `<rect width="${W}" height="${H}" fill="url(#sky)"/><ellipse cx="1180" cy="170" rx="520" ry="260" fill="#8fd0e6" opacity=".13"/><path d="M0 610L220 440 420 540 640 400 900 560 1150 430 1380 530 1600 420V700H0Z" fill="#11304a" opacity=".7"/>`;
  const dark = `<rect width="${W}" height="${H}" fill="#0b1b2a"/><ellipse cx="800" cy="360" rx="900" ry="520" fill="#2c5874" opacity=".42"/><g stroke="#7fb4cf" stroke-width="1.5" opacity=".13">${Array.from({ length: 15 }, (_, i) => `<path d="M${800 + (i - 7) * 40} 640L${800 + (i - 7) * 220} 900"/>`).join("")}<path d="M0 700H1600M0 780H1600"/></g>`;
  const ground = (/** @type {number} */ y) => `<rect x="0" y="${y}" width="${W}" height="${H - y}" fill="url(#strata)"/><rect x="0" y="${y}" width="${W}" height="${H - y}" fill="url(#shade)"/><path d="M0 ${y}H${W}" stroke="#c9a67f" stroke-width="5"/>`;
  const flow = (/** @type {string} */ cls, /** @type {string} */ d, width = 9, color = "#9fe9ff") => `<path class="${cls}" d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-dasharray="26 22"/>`;
  /** Every element of a class streams along its own line. */
  const STREAM = `const S=(c,p,v=90)=>$$('.'+c).forEach((n)=>{n.style.opacity=String(p);n.style.strokeDashoffset=String(-t*v);});`;
  const crackPath = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ len) => `M${x} ${y}l14 ${len * .16} -18 ${len * .17} 22 ${len * .18} -12 ${len * .17} 16 ${len * .16} -8 ${len * .16}`;
  const act = (/** @type {string} */ say, /** @type {[number,number,number]} */ focus = [800, 450, 1], fail = false) => ({ re: /(?!)/, say, focus: /** @type {[number,number,number]} */ ([800, 450, Math.min(1.03, focus[2])]), ...(fail ? { fail } : {}) });

  /** @type {Record<string, any>} */
  return {
    // Water finds a way in under something, presses up, lifts it.
    gUnder: {
      title: "Water gets underneath", about: /(?!)/,
      actions: { in: act("Water finds a way in", [760, 520, 1.12]), press: act("It pushes up from below", [860, 540, 1.18]), lift: act("It lifts", [880, 470, 1.08], true), drain: act("Drains let it out", [900, 620, 1.15]) },
      svg: (d) => `${sky}<path d="M-20 300Q260 318 470 452L470 640H-20Z" fill="url(#water)"/>${ground(636)}<path id="film" d="M462 636H1250V668H462Z" fill="url(#water)"/><g id="slab">${box(474, 552, 760, 84, "url(#conc)", 60)}<rect x="474" y="552" width="760" height="84" fill="url(#aggr)"/></g><path id="joint" d="M728 552l-14 30 18 22 -12 32" fill="none" stroke="#08121b" stroke-width="11"/>
${flow("w1", "M300 470C470 520 600 500 718 546S724 640 760 652H1200")}${flow("w2", "M60 520Q360 500 700 530", 7)}<g id="up">${[840, 930, 1020, 1110].map((x) => `<path class="ua" data-x="${x}" stroke="#8fe6ff" stroke-width="17" marker-end="url(#tipW)"/>`).join("")}</g>
<g id="dr">${[640, 900, 1160].map((x) => `<rect x="${x}" y="668" width="26" height="150" rx="9" fill="#0b1b26" stroke="#cfe8f2" stroke-width="4"/>${flow("dw", `M${x + 13} 672V830`, 8)}`).join("")}</g>
${tag("lO", 880, 470, d.g?.thing, "middle")}${tag("lW", 130, 380, d.g?.water)}${tag("lP", 1300, 760, "Pressure", "end", "#9fe9ff")}`,
      draw: `${STREAM}const a=P('in',1.6),p=P('press',1.8),l=P('lift',1.6),dr=P('drain',1.5);S('w1',Math.max(a,p*.9,l),150);S('w2',1,60);S('dw',dr,120);O('dr',dr);O('film',Math.max(a,p,l));
$$('.ua').forEach((n,i)=>{const L=(70+14*Math.sin(t*4+i))*p*(1-.65*dr)+l*30;n.setAttribute('d','M'+n.dataset.x+' '+(742)+'V'+(742-L));n.style.opacity=String(p);});O('lP',p*(1-dr));
X('slab',{transform:'translate('+(l*26)+' '+(-l*82-l*4*Math.sin(t*7))+') rotate('+(-7*l)+' 1234 636)'});O('joint',1-l);`,
    },
    // Water goes over the top of a wall or a bank, and eats the far face.
    gOver: {
      title: "Over the top", about: /(?!)/,
      actions: { rise: act("The water rises", [640, 420, 1.06]), over: act("It goes over the top", [900, 400, 1.15]), wear: act("It eats the far side", [1020, 520, 1.2], true) },
      svg: (d) => `${sky}<path id="lake" fill="url(#water)"/>${ground(700)}<path d="M640 700L820 330H930L1180 700Z" fill="url(#scree)"/><path d="M930 330L980 300 1230 672 1180 700Z" fill="#3c2a1c"/><path d="M820 330L870 300H980L930 330Z" fill="#a98a66"/><path d="M640 700L820 330H930L1180 700" fill="none" stroke="#e1c9a4" stroke-width="5"/>
<path id="bite" fill="#0d3f60" stroke="#8fe6ff" stroke-width="4"/><path id="sheet" fill="none" stroke="url(#water)" stroke-width="30" stroke-linecap="round"/>${flow("ov", "M640 322Q900 306 932 332L1184 700Q1260 730 1600 736", 10)}
${tag("lW", 150, 620, d.g?.water)}${tag("lT", 875, 250, d.g?.thing, "middle")}`,
      draw: `${STREAM}const r=P('rise',2.6),o=P('over',1.6),w=P('wear',3);const y=mix(560,cue('over')?306:360,Math.max(r,o));const edge=640+(700-Math.max(y,330))*.486;
X('lake',{d:surf(-20,Math.min(edge,830),y,702,t)});S('ov',Math.max(o,w),190);X('sheet',{d:'M'+edge+' '+Math.min(y,322)+'Q900 308 932 334L'+(932+252*o)+' '+(334+366*o)});O('sheet',Math.max(o,w)*.8);
X('bite',{d:'M'+(1180)+' 700L'+(1180-120*w)+' '+(700-178*w)+'Q'+(1090-150*w)+' '+(700-40*w)+' '+(1180-190*w)+' 700Z'});O('bite',w);`,
    },
    // Fast water cuts into the ground, and the step walks back towards what stands above it.
    gCut: {
      title: "Water cuts the ground", about: /(?!)/,
      actions: { run: act("Water runs over the ground", [800, 520, 1.05]), cut: act("It cuts in", [1040, 600, 1.18], true), back: act("The cut works its way back", [820, 560, 1.12], true) },
      svg: (d) => `${sky}<path id="land" fill="url(#strata)" stroke="#c9a67f" stroke-width="6" stroke-linejoin="round"/><path id="pool" fill="url(#water)"/>${d.g?.wall ? box(170, 300, 130, 150, "url(#conc)", 50) : ""}
<path id="stream" fill="none" stroke="url(#water)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/><path id="spark" class="rn" fill="none" stroke="#e4fbff" stroke-width="6" stroke-dasharray="18 40"/><g id="bits">${Array.from({ length: 14 }, () => `<circle class="bt" r="9" fill="#a47b55"/>`).join("")}</g>
${tag("lG", 300, 770, d.g?.thing)}${tag("lW", 760, 300, d.g?.water)}${tag("lS", 235, 225, d.g?.wall, "middle")}`,
      draw: `${STREAM}const r=P('run',1.4),c=P('cut',3),b=P('back',3.4),on=Math.max(r,c,b);const x0=mix(1060,470,b),dep=150*c+60*b,top=(x)=>430+(x-200)*.17;
const y0=top(x0),x1=1180;const gpath='L'+x0+' '+y0+'Q'+(x0+20)+' '+(y0+dep)+' '+(x0+150)+' '+(top(x0+150)+dep)+'Q'+mix(x0+200,1060,.5)+' '+(top(1100)+dep+40)+' '+x1+' '+top(x1);
X('land',{d:'M-20 430L200 430'+(dep>4?gpath:'')+'L1620 '+top(1620)+'V920H-20Z'});const line='M'+(d0())+' '+(420)+'L'+x0+' '+(y0-12)+(dep>4?'Q'+(x0+30)+' '+(y0+dep)+' '+(x0+150)+' '+(top(x0+150)+dep-18)+'Q'+(x0+300)+' '+(top(1100)+dep+20)+' '+x1+' '+(top(x1)-14):'')+'L1620 '+(top(1620)-14);
function d0(){return D.g&&D.g.wall?300:120;}X('stream',{d:line});O('stream',on);X('spark',{d:line});S('rn',on,260);X('pool',{d:surf(1180,1620,top(1180)+150*c,top(1180)+150*c+1,t)});
$$('.bt').forEach((n,i)=>{const q=(t*.5+i/14)%1;n.setAttribute('cx',x0+40+q*(700)+12*Math.sin(i*9));n.setAttribute('cy',top(x0+40+q*700)+dep*(1-q)-20-40*Math.sin(q*3.14));n.style.opacity=String(c*(1-q*.6));});O('lS',1);`,
    },
    // A level that rises or falls against a wall, with the voice's own number.
    gLevel: {
      title: "The water level", about: /(?!)/,
      actions: { up: act("The water rises", [760, 430, 1.08]), down: act("The water falls", [760, 500, 1.08]), at: act("This high", [800, 400, 1.12]) },
      svg: (d) => `${sky}<path id="lake" fill="url(#water)"/>${ground(730)}${box(1050, 210, 170, 520, "url(#conc)", 70)}<rect x="1050" y="210" width="170" height="520" fill="url(#aggr)"/><g stroke="#f1eadb" stroke-width="5">${Array.from({ length: 13 }, (_, i) => `<path d="M1000 ${240 + i * 38}h${i % 3 ? 26 : 50}"/>`).join("")}<path d="M1050 220V730"/></g>
<path id="mark" d="M300 0H1040" stroke="${C.amber}" stroke-width="6" stroke-dasharray="20 14"/>${tag("lN", 320, 0, d.g?.value, "start", C.amber)}${tag("lW", 300, 300, d.g?.water)}`,
      draw: `const u=P('up',3.4),dn=P('down',3.4),a=P('at',2.6);const y=cue('down')?mix(330,560,dn):cue('up')?mix(580,320,u):mix(520,330,a);X('lake',{d:surf(-20,1052,y,732,t)});
const show=Math.max(cue('down')?dn:cue('up')?u:a);X('mark',{transform:'translate(0 '+y+')'});O('mark',show);const n=document.getElementById('lN');if(n){n.setAttribute('transform','translate(0 '+(y-28)+')');n.style.opacity=String(ease('out',seg(show,.5,1)));}`,
    },
    // Rust on a bar inside concrete: it swells, the concrete cracks, water gets further in.
    gRust: {
      title: "Rust inside", about: /(?!)/,
      actions: { wet: act("Water and salt get in", [800, 380, 1.08]), rust: act("The steel rusts", [800, 520, 1.3]), swell: act("Rust takes up more room", [800, 500, 1.35]), crack: act("The concrete cracks", [800, 420, 1.18], true) },
      svg: (d) => `${dark}${box(260, 280, 1000, 400, "url(#conc)", 90)}<rect x="260" y="280" width="1000" height="400" fill="url(#aggr)"/>${[470, 760, 1050].map((x) => `<g><circle class="halo" cx="${x}" cy="520" r="52" fill="#b4531f"/><circle cx="${x}" cy="520" r="52" fill="url(#steel)"/><circle class="rs" cx="${x}" cy="520" r="52" fill="#a8481c"/><path d="M${x - 32} 490q30 -24 60 2" stroke="#fff" stroke-width="7" fill="none" opacity=".5"/></g>`).join("")}
${[470, 760, 1050].map((x, i) => `<path class="ck" pathLength="1" d="M${x} 466l-14 -46 20 -40 -16 -48 12 -54M${x + 46} 496l56 -22 38 -46" fill="none" stroke="#1a1210" stroke-width="${9 - i}" stroke-linecap="round"/>`).join("")}${flow("dp", "M470 140V470", 10)}${flow("dp", "M760 110V470", 10)}${flow("dp", "M1050 150V470", 10)}
${tag("lB", 760, 760, d.g?.thing || "Steel bar", "middle")}${tag("lC", 330, 350, d.g?.host || "Concrete")}${tag("lR", 1210, 760, "Rust", "end", "#ff9c63")}`,
      draw: `${STREAM}const w=P('wet',1.8),r=P('rust',3),s=P('swell',2.6),k=P('crack',2.6);const grow=Math.max(s,k*.6);S('dp',Math.max(w,k),120);
$$('.rs').forEach((n)=>{n.style.opacity=String(.85*Math.max(r,s,k*.7));});$$('.halo').forEach((n)=>{n.setAttribute('r',52+26*grow);n.style.opacity=String(.9*Math.max(r,s,k*.5));});O('lR',Math.max(r,s));
$$('.ck').forEach((n)=>{n.style.strokeDasharray='1';n.style.strokeDashoffset=String(1-k);n.style.opacity=String(k>0?1:0);});`,
    },
    // A crack in a part under pull or load: it starts small, grows, and the part parts.
    gCrack: {
      title: "The crack", about: /(?!)/,
      actions: { crack: act("A crack forms", [800, 450, 1.25]), grow: act("It grows", [800, 460, 1.4]), snap: act("It breaks", [800, 450, 1.05], true) },
      svg: (d) => {
        const fill = d.g?.material === "concrete" ? "url(#conc)" : "url(#steel)", tex = d.g?.material === "concrete" ? "url(#aggr)" : "none";
        return `${dark}<g id="L">${box(130, 360, 672, 200, fill, 60)}<rect x="130" y="360" width="672" height="200" fill="${tex}"/></g><g id="R">${box(800, 360, 670, 200, fill, 60)}<rect x="800" y="360" width="670" height="200" fill="${tex}"/></g>
<path id="ck" pathLength="1" d="${crackPath(800, 560, -200)}" fill="none" stroke="#120b08" stroke-width="12" stroke-linejoin="round"/><circle id="glow" cx="800" cy="520" r="60" fill="none" stroke="${C.red}" stroke-width="7"/>
<g stroke="${C.amber}" stroke-width="20" fill="none"><path class="pl" d="M250 462H110" marker-end="url(#tipA)"/><path class="pl" d="M1360 462H1500" marker-end="url(#tipA)"/></g>
${tag("lT", 800, 690, d.g?.thing, "middle")}${tag("lK", 800, 270, d.g?.flaw, "middle", "#ff8a72")}`;
      },
      draw: `const c=P('crack',1.6),gr=P('grow',3.4),sn=P('snap',1.1);const k=Math.max(.24*c,.24*Math.min(1,gr*3)+.62*gr,sn);X('ck',{'stroke-dasharray':'1','stroke-dashoffset':1-k});O('ck',k>0?1-sn:0);
O('glow',Math.max(c,gr)*(1-sn)*(.6+.4*Math.sin(t*5)));X('glow',{cy:560-k*90});X('L',{transform:'translate('+(-70*sn)+' '+(60*sn*sn)+') rotate('+(-6*sn)+' 130 460)'});X('R',{transform:'translate('+(70*sn)+' '+(110*sn*sn)+') rotate('+(9*sn)+' 1470 460)'});
$$('.pl').forEach((n)=>{n.style.opacity=String(.55+.45*Math.sin(t*3));});O('lK',Math.max(c,gr));`,
    },
    // A floor on columns: what it carries, what is added, where it punches through, what follows.
    gColumns: {
      title: "What the columns carry", about: /(?!)/,
      actions: { hold: act("The columns hold it up", [800, 500, 1.05]), load: act("Weight bears down", [800, 380, 1.08]), add: act("More weight is added", [800, 360, 1.12]), punch: act("A column punches through", [800, 420, 1.3], true), fail: act("It gives way", [800, 520, 1.05], true), spread: act("The next one takes more", [900, 520, 1.1]) },
      svg: (d) => `${dark}${ground(760)}${[330, 760, 1190].map((x, i) => `<g id="c${i}">${box(x, 420, 84, 340, "url(#conc)", 38)}</g>`).join("")}
<g id="s0">${box(240, 380, 545, 52, "url(#conc)", 60)}</g><g id="s1">${box(785, 380, 545, 52, "url(#conc)", 60)}</g><g id="wt">${[300, 480, 660, 870, 1050].map((x) => box(x, 292, 110, 72, "url(#scree)", 34)).join("")}</g><g id="more">${[390, 570, 960].map((x) => box(x, 212, 110, 70, "url(#scree)", 34)).join("")}</g>
<path id="cone" d="M720 380L802 430 886 380" fill="none" stroke="${C.red}" stroke-width="11"/><g stroke="${C.amber}" stroke-width="18">${[372, 802, 1232].map((x) => `<path class="dn" d="M${x} 470V640" marker-end="url(#tipA)"/>`).join("")}</g>
${tag("lS", 1360, 300, d.g?.thing, "end")}${tag("lC", 1300, 700, d.g?.support || "Columns", "end")}${tag("lL", 240, 160, d.g?.load)}`,
      draw: `const h=P('hold',1.5),l=P('load',1.8),a=P('add',2),pu=P('punch',1.8),f=P('fail',1.8),sp=P('spread',2);O('wt',Math.max(l,a));X('wt',{transform:'translate(0 '+(-(1-l)*80*(a?0:1))+')'});O('more',a);X('more',{transform:'translate(0 '+(-(1-a)*140)+')'});O('lL',Math.max(l,a));
const drop=Math.max(pu*.45,f);O('cone',pu*(1-f));X('s0',{transform:'translate(0 '+(drop*190)+') rotate('+(drop*10)+' 372 420)'});X('s1',{transform:'translate(0 '+(drop*60+f*190)+') rotate('+(-drop*3-f*6)+' 1232 420)'});X('c1',{transform:'rotate('+(f*13)+' 802 760)'});
$$('.dn').forEach((n,i)=>{const q=Math.max(h,l*.6,i!==1?sp:0);n.style.opacity=String(q*(1-f*(i===1?1:0))*(.65+.35*Math.sin(t*4-i)));n.style.strokeWidth=String(16+(i!==1?sp*14:0));});`,
    },
    // A deck that hangs from rods, cables or chains: the load goes up; one part lets go; the others take it; the deck falls.
    gHang: {
      title: "How it hangs", about: /(?!)/,
      actions: { hang: act("The deck hangs from above", [800, 450, 1]), load: act("The load goes up through them", [800, 420, 1.12]), snap: act("One lets go", [690, 420, 1.35], true), share: act("The others take more", [900, 420, 1.15]), fall: act("The deck falls", [800, 520, 1], true) },
      svg: (d) => `${d.g?.roof ? `${dark}${ground(770)}${box(150, 190, 1260, 46, "url(#conc)", 50)}` : `${sky}<path d="M-20 770H1620V920H-20Z" fill="url(#water)" opacity="${d.g?.river ? 1 : 0}"/>${d.g?.river ? "" : ground(770)}${[150, 1390].map((x) => box(x, 150, 60, 630, "url(#steel)", 30)).join("")}`}
<path opacity="${d.g?.roof ? 0 : 1}" d="M180 160Q800 520 1420 160" fill="none" stroke="url(#steel)" stroke-width="${d.g?.chain ? 30 : 18}" stroke-dasharray="${d.g?.chain ? "52 8" : "none"}" opacity=".96"/>
${[420, 565, 690, 800, 915, 1040, 1180].map((x) => { const u = (x - 180) / 1240, y = d.g?.roof ? 236 : 160 + 720 * u * (1 - u); return `<path class="hg${x === 690 ? " weak" : ""}" d="M${x} ${y}V600" data-y="${y}" stroke="#dfe8ee" stroke-width="10"/>`; }).join("")}
<g id="d0">${box(150, 600, 540, 44, "url(#steel)", 50)}</g><g id="d1">${box(690, 600, 720, 44, "url(#steel)", 50)}</g><g id="up" stroke="${C.amber}" stroke-width="14">${[420, 565, 800, 915, 1040, 1180].map((x) => `<path class="ua" d="M${x} 580V450" marker-end="url(#tipA)"/>`).join("")}</g>
<circle id="hit" cx="690" cy="430" r="44" fill="none" stroke="${C.red}" stroke-width="8"/>${tag("lD", 1380, 720, d.g?.thing, "end")}${tag("lH", 800, d.g?.roof ? 320 : 180, d.g?.support, "middle")}`,
      draw: `const h=P('hang',1.5),l=P('load',1.8),sn=P('snap',1),sh=P('share',1.8),f=P('fall',2.4);
$$('.weak').forEach((n)=>{n.setAttribute('d','M690 '+n.dataset.y+'V'+mix(600,Number(n.dataset.y)+60,sn));n.setAttribute('stroke',sn>0?'${C.red}':'#dfe8ee');});O('hit',sn*(1-f)*(.6+.4*Math.sin(t*6)));
$$('.ua').forEach((n,i)=>{n.style.opacity=String(Math.max(l,sh,h*.35)*(1-f)*(.6+.4*Math.sin(t*4-i*.7)));n.style.strokeWidth=String(13+((i===1||i===2)?sh*16:0));n.setAttribute('stroke',(i===1||i===2)&&sh>0?'${C.red}':'${C.amber}');});
const dip=sn*18;X('d0',{transform:'translate(0 '+(f*f*190)+') rotate('+(f*13+dip*.08)+' 150 620)'});X('d1',{transform:'translate(0 '+(f*f*170+dip*.6)+') rotate('+(-f*10)+' 1410 620)'});
$$('.hg').forEach((n,i)=>{if(!n.classList.contains('weak'))n.style.opacity=String(1-f*.75);});`,
    },
    // Added weight or a load that a part was, or was not, made for.
    gLoad: {
      title: "The load", about: /(?!)/,
      actions: { bear: act("Weight bears down", [800, 430, 1.08]), bend: act("It bends", [800, 520, 1.15]), break: act("It gives way", [800, 540, 1.05], true) },
      svg: (d) => `${dark}${ground(770)}${box(250, 590, 110, 180, "url(#conc)", 44)}${box(1220, 590, 110, 180, "url(#conc)", 44)}<path id="beam" fill="url(#steel)" stroke="#e9f1f6" stroke-width="4"/><path id="side" fill="#33424e"/>
<g id="w">${[430, 640, 850, 1060].map((x, i) => box(x, 450 - (i % 2) * 26, 130, 100 + (i % 2) * 26, "url(#scree)", 40)).join("")}</g><g stroke="${C.amber}" stroke-width="20">${[495, 705, 915, 1125].map((x) => `<path class="dn" d="M${x} 250V370" marker-end="url(#tipA)"/>`).join("")}</g>
${tag("lL", 800, 190, d.g?.load, "middle", C.amber)}${tag("lT", 800, 740, d.g?.thing, "middle")}`,
      draw: `const b=P('bear',1.6),be=P('bend',2.4),k=P('break',1.6);const sag=14*b+70*be+40*k,gap=70*k;
X('beam',{d:'M250 552Q520 '+(552+sag*1.4)+' '+(800-gap)+' '+(552+sag+k*90)+'L'+(800-gap)+' '+(602+sag+k*90)+'Q520 '+(602+sag*1.4)+' 250 602Z M1330 552Q1080 '+(552+sag*1.4)+' '+(800+gap)+' '+(552+sag+k*90)+'L'+(800+gap)+' '+(602+sag+k*90)+'Q1080 '+(602+sag*1.4)+' 1330 602Z'});
X('side',{d:'M1330 552L1374 526V576L1330 602Z'});X('w',{transform:'translate(0 '+((1-b)*-90+sag*.75+k*70)+')'});O('w',b);$$('.dn').forEach((n,i)=>{n.style.opacity=String(Math.max(b,be)*(1-k)*(.6+.4*Math.sin(t*4-i)));});O('lL',b);`,
    },
    // A slope or a pile that moves.
    gSlide: {
      title: "The ground moves", about: /(?!)/,
      actions: { soak: act("Water soaks in", [760, 520, 1.15]), crack: act("A crack opens", [640, 330, 1.25]), move: act("It slides", [900, 520, 1.05], true) },
      svg: (d) => `${sky}<path d="M-20 260L420 270Q720 500 1060 720L1620 740V920H-20Z" fill="url(#strata)" stroke="#c9a67f" stroke-width="5"/><path id="face" d="M420 270Q720 500 1060 720" stroke="#ffd9a8" stroke-width="5" fill="none" stroke-dasharray="16 12"/><g id="mass"><path d="M150 262L420 270Q720 500 1060 720L800 705Q420 640 150 262Z" fill="url(#scree)" stroke="#f0d3a8" stroke-width="6" stroke-linejoin="round"/></g>
<path id="slip" pathLength="1" d="M150 262Q420 640 800 705L1060 720" fill="none" stroke="${C.red}" stroke-width="9"/>${flow("sk", "M330 120V330", 9)}${flow("sk", "M520 130V430", 9)}${flow("sk", "M700 160V540", 9)}
${d.g?.below ? `${box(1240, 660, 120, 90, "url(#conc)", 34)}<path d="M1232 660L1300 606 1368 660Z" fill="#b5523a"/>` : ""}${tag("lT", 190, 760, d.g?.thing)}${tag("lB", 1300, 560, d.g?.below, "middle")}`,
      draw: `${STREAM}const s=P('soak',2.4),c=P('crack',1.6),m=P('move',3.4);S('sk',s*(1-m),110);X('slip',{'stroke-dasharray':'1','stroke-dashoffset':1-Math.max(c*.35,m)});O('slip',Math.max(c,m));
const e=m*m*(3-2*m);X('mass',{transform:'translate('+(e*230)+' '+(e*150)+') rotate('+(e*5)+' 700 560)'});O('face',m);`,
    },
    // Pressure inside a pipe, a well or a tank.
    gPressure: {
      title: "Pressure inside", about: /(?!)/,
      actions: { fill: act("It is held inside", [800, 450, 1]), push: act("The pressure builds", [800, 450, 1.12]), rise: act("It forces its way up", [800, 380, 1.1], true), burst: act("It bursts", [940, 450, 1.15], true), hold: act("A seal holds it back", [800, 250, 1.3]) },
      svg: (d) => `${dark}<rect x="618" y="150" width="364" height="570" rx="36" fill="url(#steel)"/><rect x="662" y="186" width="276" height="498" rx="16" fill="#081620"/><rect id="fluid" x="662" y="480" width="276" height="204" fill="${d.g?.gas ? "#c9a15a" : "url(#water)"}"/><rect x="630" y="160" width="22" height="550" fill="#fff" opacity=".35"/>
<g id="bub">${Array.from({ length: 22 }, () => `<circle class="bu" r="12" fill="#f3fbff" opacity=".8"/>`).join("")}</g><g stroke="${C.amber}" stroke-width="18">${[0, 1, 2, 3, 4, 5].map((i) => `<path class="pr" data-i="${i}" marker-end="url(#tipA)"/>`).join("")}</g>
<g id="plug">${box(662, 200, 276, 74, "url(#conc)", 0)}</g><g id="hole"><path d="M938 420l60 30 -34 22 40 34 -66 8Z" fill="#081620" stroke="${C.red}" stroke-width="7"/>${flow("jt", "M950 455C1120 430 1260 470 1420 560", 16)}${flow("jt", "M950 470C1080 500 1180 600 1270 740", 11)}</g>
${tag("lT", 1060, 240, d.g?.thing)}${tag("lF", 560, 640, d.g?.stuff, "end")}${tag("lP", 560, 420, "Pressure", "end", C.amber)}`,
      draw: `${STREAM}const f=P('fill',1.5),p=P('push',2.4),r=P('rise',3),b=P('burst',1.4),h=P('hold',1.4);const top=mix(480,230,r);X('fluid',{y:top,height:684-top});
$$('.bu').forEach((n,i)=>{const q=(t*(.1+.32*Math.max(p,r))+i*.137)%1;n.setAttribute('cx',680+((i*73)%240));n.setAttribute('cy',mix(670,top+14,q));n.setAttribute('r',5+14*q*Math.max(p,r));n.style.opacity=String(Math.max(p,r)*.85);});
$$('.pr').forEach((n,i)=>{const side=i%2?1:-1,y=380+Math.floor(i/2)*120,L=(40+60*p+8*Math.sin(t*5+i))*Math.max(p,f*.4);n.setAttribute('d','M'+(800+side*(138-L))+' '+y+'H'+(800+side*138));n.style.opacity=String(Math.max(p,f*.5));});
O('lP',p);O('plug',h);X('plug',{transform:'translate(0 '+((1-h)*-70)+')'});O('hole',b);S('jt',b,240);`,
    },
    // Wind on a deck: it pushes, lifts, twists.
    gWind: {
      title: "Wind on the deck", about: /(?!)/,
      actions: { blow: act("Wind blows across it", [800, 450, 1]), move: act("The deck moves", [800, 470, 1.1]), twist: act("It twists", [800, 470, 1.18], true), fall: act("It tears apart", [800, 520, 1.05], true) },
      svg: (d) => `${sky}<path d="M-20 760H1620V920H-20Z" fill="url(#water)"/><path d="M590 80V440M1010 80V440" stroke="#dfe8ee" stroke-width="11" id="cab"/><g id="deck">${box(540, 440, 520, 46, "url(#steel)", 56)}${box(540, 392, 30, 48, "url(#steel)", 40)}${box(1030, 392, 30, 48, "url(#steel)", 40)}</g>
${[250, 350, 450, 550, 650].map((y, i) => flow("wd", `M-20 ${y}C200 ${y - 20} 360 ${y + 24} ${470 - i % 2 * 60} ${y + (y < 450 ? -10 : 10)}`, 8, "#e8f6ff")).join("")}${[300, 600].map((y) => flow("wd", `M1100 ${y}q220 -40 520 ${y < 450 ? -10 : 40}`, 7, "#bfe4f5")).join("")}
${tag("lW", 120, 180, "Wind")}${tag("lD", 800, 720, d.g?.thing, "middle")}`,
      draw: `${STREAM}const b=P('blow',1.6),m=P('move',2),tw=P('twist',2),f=P('fall',2);S('wd',Math.max(b,m*.8,tw*.8),320);O('lW',Math.max(b,m,tw));
const a=(tw*22+m*4)*Math.sin(t*2.4),y=m*30*Math.sin(t*2.4+1)+f*f*300;X('deck',{transform:'translate(0 '+y+') rotate('+(a+f*34)+' 800 462)'});O('cab',1-f);`,
    },
    // A true-to-scale length beside a person, from the voice's own number.
    gSize: {
      title: "To scale", about: /(?!)/,
      actions: { show: act("Beside a person", [800, 450, 1]) },
      svg: (d) => {
        const g = d.g ?? {}, feet = Number(g.feet) || 1, person = 5.75, thing = String(g.thing ?? "");
        const ring = (/** @type {number} */ x, /** @type {number} */ base, /** @type {number} */ h) => `<ellipse class="who" cx="${x}" cy="${base - h / 2}" rx="${Math.max(30, h * .34)}" ry="${Math.max(38, h * .64)}" fill="none" stroke="${C.amber}" stroke-width="5" stroke-dasharray="12 10"/>`;
        const man = (/** @type {number} */ x, /** @type {number} */ base, /** @type {number} */ h) => `<ellipse cx="${x + h * .2}" cy="${base}" rx="${h * .3}" ry="${h * .05}" fill="#000" opacity=".4"/><g transform="translate(${x} ${base}) scale(${h / 180})" fill="#f1eadb"><circle cx="0" cy="-163" r="17"/><path d="M-24 -142H24L34 -78H22L17 -118 16 -2H3L0 -70 -3 -2H-16L-17 -118 -22 -78H-34Z"/></g>`;
        // a named drawing says "deep" or "high" (docs/missions/any-story/VISUALS-PROMPT.md), the planner "down" or "up"
        const dir = g.dir === "deep" ? "down" : g.dir === "high" ? "up" : g.dir;
        if (dir === "down") {
          const u = 420 / Math.max(feet, person), depth = feet * u, h = person * u;
          return `${sky}<rect x="0" y="300" width="${W}" height="600" fill="url(#strata)"/><rect x="0" y="300" width="${W}" height="600" fill="url(#shade)"/><g id="bar"><rect x="720" y="300" width="300" height="${depth}" fill="#05101a" stroke="#c9a67f" stroke-width="6"/><path d="M720 300h50v${depth}h-50z" fill="#3c2a1c"/></g><path d="M0 300H720M1020 300H1600" stroke="#e0c39a" stroke-width="7"/>${man(560, 300, h)}${ring(560, 300, h)}
<path id="dim" pathLength="1" d="M1060 300V${300 + depth}" stroke="${C.amber}" stroke-width="8" fill="none"/>${[0, .25, .5, .75, 1].map((q) => `<path class="tk" d="M1040 ${300 + depth * q}h40" stroke="${C.amber}" stroke-width="5"/>`).join("")}${tag("lV", 1110, 300 + depth / 2, g.value, "start", C.amber)}${tag("lT", 870, 250, thing, "middle")}${tag("lM", 520, 240, "Person", "end")}`;
        }
        const tall = dir === "up", k = tall ? 480 / Math.max(feet, person) : Math.min(1120 / feet, 300 / person), len = feet * k, ph = person * k, base = 680;
        let bar;
        if (tall) {
          const w = /dam|wall|weir|spillway/i.test(thing) ? Math.min(520, len * .8) : Math.max(110, Math.min(260, len * .3)), x = 900 - w / 2, y = base - len;
          if (/dam|wall|weir|spillway/i.test(thing)) bar = `<path d="M${x} ${base}L${x + w * .36} ${y}H${x + w * .62}L${x + w} ${base}Z" fill="url(#conc)"/><path d="M${x + w * .62} ${y}l46 -28 ${w * .38} ${len} -46 28Z" fill="#53626c"/><path d="M${x} ${base}L${x + w * .36} ${y}H${x + w * .62}L${x + w} ${base}Z" fill="url(#aggr)"/>${[1, 2, 3, 4, 5].map((i) => `<path d="M${x + w * .36 * (1 - i / 6)} ${y + len * i / 6}H${x + w * .62 + w * .38 * i / 6}" stroke="#5d6b74" stroke-width="3" opacity=".7"/>`).join("")}`;
          else bar = `${box(x, y, w, len, "url(#conc)", 60)}${/tower|building|block|hotel/i.test(thing) ? Array.from({ length: 8 }, (_, r) => [0, 1, 2].map((c) => `<rect x="${x + w * (.12 + .3 * c)}" y="${y + len * (.05 + .117 * r)}" width="${w * .16}" height="${len * .06}" fill="#16324a"/>`).join("")).join("") : Array.from({ length: 5 }, (_, i) => `<path d="M${x} ${y + len * (i + 1) / 6}h${w}" stroke="#5d6b74" stroke-width="4" opacity=".6"/>`).join("")}`;
        } else {
          const t = Math.max(70, Math.min(130, ph * .8)), x = 380, y = base - t;
          if (/bridge|span|deck|walkway|viaduct/i.test(thing)) bar = `${[x + 30, x + len / 2 - 30, x + len - 90].map((px) => box(px, base - 190, 60, 190, "url(#conc)", 30)).join("")}${box(x, base - 250, len, 60, "url(#steel)", 50)}<path d="M${x} ${base - 250}${Array.from({ length: 12 }, (_, i) => `L${x + len * (i + .5) / 12} ${base - 320} ${x + len * (i + 1) / 12} ${base - 250}`).join("")}M${x + len / 24} ${base - 320}H${x + len * 23 / 24}" stroke="url(#steel)" stroke-width="10" fill="none"/>`;
          else if (/dam|wall|weir|levee|spillway|channel|chute|tunnel/i.test(thing)) bar = `${box(x, y - 60, len, t + 60, "url(#conc)", 70)}<rect x="${x}" y="${y - 60}" width="${len}" height="${t + 60}" fill="url(#aggr)"/>${Array.from({ length: 9 }, (_, i) => `<path d="M${x + len * (i + 1) / 10} ${y - 60}v${t + 60}" stroke="#5d6b74" stroke-width="4"/>`).join("")}`;
          else bar = `${box(x, y, len, t, "url(#steel)", 60)}${Array.from({ length: Math.floor(len / 70) }, (_, i) => `<circle cx="${x + 45 + i * 70}" cy="${y + t / 2}" r="10" fill="#4b5a66" stroke="#dfe8ec" stroke-width="3"/>`).join("")}`;
        }
        const mx = tall ? 520 : 230, dim = tall ? `M640 ${base}V${base - len}` : `M380 ${base + 46}H${380 + len}`;
        const ticks = [0, .25, .5, .75, 1].map((q) => tall ? `<path class="tk" d="M620 ${base - len * q}h40" stroke="${C.amber}" stroke-width="5"/>` : `<path class="tk" d="M${380 + len * q} ${base + 28}v36" stroke="${C.amber}" stroke-width="5"/>`).join("");
        return `${sky}${ground(base)}<g id="bar">${bar}</g>${man(mx, base, ph)}${ring(mx, base, ph)}<path id="dim" pathLength="1" d="${dim}" stroke="${C.amber}" stroke-width="8" fill="none"/>${ticks}${tag("lV", tall ? 610 : 380 + len / 2, tall ? base - len / 2 : 250, g.value, tall ? "end" : "middle", C.amber)}${tag("lT", tall ? 900 : 380 + len / 2, tall ? 180 : 330, thing, "middle")}${tag("lM", mx, base - Math.max(ph, 30) - 46, "Person", "middle")}`;
      },
      draw: `const s=P('show',1.8);X('dim',{'stroke-dasharray':'1','stroke-dashoffset':1-s});O('lV',ease('out',seg(s,.5,1)));$$('.tk').forEach((n,i)=>{n.style.opacity=String(s>=i/4*.98?1:0);});$$('.who').forEach((n)=>{n.style.strokeDashoffset=String(-t*22);});const b=document.getElementById('bar');b.style.clipPath=D.g.dir==='down'?'inset(0 0 '+((1-s)*100)+'% 0)':D.g.dir==='up'?'inset('+((1-s)*100)+'% -30% -10% -30%)':'inset(-60% '+((1-s)*100)+'% -30% -5%)';`,
    },
    // Two or three amounts of one kind, as the voice gives them.
    gBars: {
      title: "The numbers", about: /(?!)/,
      actions: { a: act("", [800, 450, 1]), b: act("", [800, 430, 1.06]), c: act("", [800, 420, 1.08]) },
      svg: (d) => {
        const it = d.g?.items ?? [], max = Math.max(1e-9, ...it.map((/** @type {any} */ i) => i.n)), step = 1200 / Math.max(2, it.length);
        return `${dark}${[0, 1, 2, 3, 4].map((k) => `<path d="M140 ${620 - k * 100}H1460" stroke="#7fb4cf" stroke-width="2" opacity=".28"/>`).join("")}<path d="M140 620H1460" stroke="#f1eadb" stroke-width="5"/>${it.map((/** @type {any} */ i, /** @type {number} */ k) => { const h = Math.max(20, 400 * i.n / max), x = 200 + step * k + (step - 300) / 2; return `<g class="br" data-k="${k}">${box(x, 620 - h, 300, h, k === it.length - 1 ? "url(#scree)" : "url(#steel)", 50)}${tag("v" + k, x + 170, 620 - h - 72, i.value, "middle", C.amber)}</g>${tag("n" + k, x + 150, 692, i.name, "middle")}`; }).join("")}${tag("lT", 800, 110, d.g?.thing, "middle")}`;
      },
      draw: `$$('.br').forEach((n)=>{const k=Number(n.getAttribute('data-k')),q=P(['a','b','c'][k],1.4);n.style.opacity=String(q>0?1:0);n.setAttribute('transform','translate(0 620) scale(1 '+Math.max(.001,q)+') translate(0 -620)');O('n'+k,q);});`,
    },
    // How long: pages of a calendar turning, cells filling, an hourglass or a dial; the look changes each time one comes back.
    gTime: {
      title: "How long", about: /(?!)/,
      actions: { run: act("Time passes", [800, 450, 1]) },
      svg: (d) => {
        const g = d.g ?? {}, n = Number(g.n) || 1, cal = ["year", "month", "week", "day"].includes(g.unit);
        const kind = (Number(d.visit) || 0) % 2 ? "glass" : cal ? (n <= 14 || n > 60 ? "page" : "cells") : "dial";
        const head = tag("lT", 800, 100, g.thing, "middle"), value = (/** @type {number} */ x, /** @type {number} */ y) => tag("lV", x, y, g.value, "middle", C.amber);
        if (kind === "glass") return `${dark}<g transform="translate(560 430) scale(.86)"><path d="M-190 -250H190C190 -100 40 -40 24 0C40 40 190 100 190 250H-190C-190 100 -40 40 -24 0C-40 -40 -190 -100 -190 -250Z" fill="#8fd0e6" opacity=".16" stroke="#f1eadb" stroke-width="7"/>
<clipPath id="gt"><path d="M-178 -236H178C170 -110 40 -40 14 -4H-14C-40 -40 -170 -110 -178 -236Z"/></clipPath><clipPath id="gb"><path d="M-14 4H14C40 40 170 110 178 240H-178C-170 110 -40 40 -14 4Z"/></clipPath>
<g clip-path="url(#gt)"><rect id="top" x="-200" y="-200" width="400" height="200" fill="url(#scree)"/></g><g clip-path="url(#gb)"><path id="heap" fill="url(#scree)"/></g><path id="fall" d="M0 0V220" stroke="#d9b98c" stroke-width="7" stroke-dasharray="10 8" fill="none"/>
<rect x="-230" y="-286" width="460" height="36" rx="8" fill="url(#steel)"/><rect x="-230" y="250" width="460" height="36" rx="8" fill="url(#steel)"/></g>${value(1080, 420)}${head}`;
        if (kind === "page") return `${dark}<g id="cal">${box(560, 190, 480, 460, "#f1eadb", 40)}<rect x="560" y="190" width="480" height="96" fill="${C.red}"/><path d="M660 160v70M940 160v70" stroke="#f1eadb" stroke-width="20" stroke-linecap="round"/><text x="800" y="258" text-anchor="middle" style="font:800 54px var(--text);fill:#fff">${e(String(g.unit).toUpperCase())}</text>
<text id="num" x="800" y="540" text-anchor="middle" style="font:800 240px var(--display);fill:#0a1926">1</text><g id="flip"><rect x="560" y="286" width="480" height="364" fill="#dcd2bd" opacity=".6"/></g></g>${value(800, 706)}${head}`;
        if (kind === "cells") {
          const cols = n > 24 ? 10 : n > 14 ? 8 : Math.ceil(n / 2), rows = Math.ceil(n / cols), s = Math.min(1160 / cols, 450 / rows, 230);
          return `${dark}${Array.from({ length: n }, (_, i) => { const x = 800 - cols * s / 2 + (i % cols) * s, y = 390 - rows * s / 2 + Math.floor(i / cols) * s; return `<g class="cl" data-i="${i}">${box(x + 6, y + 10, s - 24, s - 30, "#f1eadb", 12)}<rect x="${x + 6}" y="${y + 10}" width="${s - 24}" height="${(s - 30) * .24}" fill="${C.red}"/><text x="${x + s / 2 - 6}" y="${y + 10 + (s - 30) * .74}" text-anchor="middle" style="font:800 ${Math.round(s * .36)}px var(--display);fill:#0a1926">${i + 1}</text></g>`; }).join("")}${value(800, 695)}${head}`;
        }
        return `${dark}<circle cx="800" cy="385" r="250" fill="url(#steel)"/><circle cx="800" cy="385" r="224" fill="#0a1926"/>${Array.from({ length: 60 }, (_, i) => `<path d="M800 ${i % 5 ? 182 : 174}V206" stroke="#f1eadb" stroke-width="${i % 5 ? 3 : 9}" transform="rotate(${i * 6} 800 385)"/>`).join("")}<path id="arc" fill="${C.amber}" opacity=".55"/><path id="hand" d="M800 385V196" stroke="${C.red}" stroke-width="14" stroke-linecap="round"/><circle cx="800" cy="385" r="20" fill="#f1eadb"/>${value(800, 706)}${head}`;
      },
      draw: `const r=P('run',Math.min(4.5,D.span*.75)),n=Number(D.g.n)||1,u=D.g.unit;$$('.cl').forEach((c,i)=>{c.style.opacity=String(i<Math.ceil(r*n)?1:.14);});
const num=document.getElementById('num');if(num){const v=Math.max(1,Math.round(r*n)),f=(r*Math.min(n,12))%1;num.textContent=v.toLocaleString('en-US');X('flip',{transform:'translate(0 286) scale(1 '+(r>0&&r<.99?1-f:0)+') translate(0 -286)'});}
const top=document.getElementById('top');if(top){const q=Math.min(1,r*.8+.2*t/Math.max(1,D.span));X('top',{y:-200+190*q,height:200-190*q});X('heap',{d:'M-200 250V'+(240-150*q)+'Q0 '+(210-230*q)+' 200 '+(240-150*q)+'V250Z'});O('fall',r>0?1:0);X('fall',{'stroke-dashoffset':-t*90});}
const a=r*6.283*(n<=1?1:u==='second'||u==='minute'?Math.min(1,n/60):u==='hour'?Math.min(1,n/12):1);const h=document.getElementById('hand');if(h){h.setAttribute('transform','rotate('+(a*57.2958+(r>=1?Math.floor(t*2):0))+' 800 385)');X('arc',{d:'M800 385V161A224 224 0 '+(a>3.1416?1:0)+' 1 '+(800+224*Math.sin(Math.min(a,6.28)))+' '+(385-224*Math.cos(Math.min(a,6.28)))+'Z'});}O('lV',ease('out',seg(r,.25,.8)));`,
    },
    // One step leads to the next: the voice's own words, as a chain.
    gChain: {
      title: "One thing leads to another", about: /(?!)/,
      actions: { a: act("", [800, 450, 1]), b: act("", [800, 450, 1]), c: act("", [800, 450, 1]), d: act("", [800, 450, 1]) },
      svg: (d) => {
        const it = (d.g?.steps ?? []).slice(0, 4), y0 = 430 - (it.length - 1) * 78;
        return `${dark}${it.map((/** @type {string} */ s, /** @type {number} */ k) => `<g class="st" data-k="${k}">${box(380 + k * 40, y0 + k * 156, 760, 104, "url(#steel)", 34)}<text x="${760 + k * 40}" y="${y0 + k * 156 + 68}" text-anchor="middle" style="font:800 46px var(--text);fill:#0a1926">${e(s)}</text></g>${k ? `<path class="ar" data-k="${k}" d="M${330 + k * 40} ${y0 + k * 156 - 70}q-60 60 20 118" fill="none" stroke="${C.amber}" stroke-width="14" marker-end="url(#tipA)"/>` : ""}`).join("")}`;
      },
      draw: `$$('.st').forEach((n)=>{const k=Number(n.getAttribute('data-k')),q=P(['a','b','c','d'][k],.8);n.style.opacity=String(q);n.setAttribute('transform','translate('+((1-q)*-90)+' 0)');});$$('.ar').forEach((n)=>{n.style.opacity=String(P(['a','b','c','d'][Number(n.getAttribute('data-k'))],.6));});`,
    },
    // The barrier gives way and the water goes through the gap.
    gBreach: {
      title: "It gives way", about: /(?!)/,
      actions: { hold: act("It holds the water back", [760, 450, 1.05]), break: act("It gives way", [860, 500, 1.15], true), rush: act("The water rushes out", [1050, 620, 1.08], true) },
      svg: (d) => {
        const earth = d.g?.kind === "earth", fill = earth ? "url(#scree)" : "url(#conc)";
        const shape = earth ? "M560 730L800 270H900L1140 730Z" : "M760 730V270H860L960 730Z";
        return `${sky}<path id="lake" fill="url(#water)"/>${ground(728)}<clipPath id="cl"><path d="${shape}"/></clipPath><g id="whole"><path d="${shape}" fill="${fill}" stroke="#f3ead8" stroke-width="5" stroke-linejoin="round"/></g>
<path id="gap" fill="url(#water)" clip-path="url(#cl)"/><g id="blocks">${[0, 1, 2, 3, 4, 5].map((i) => `<g class="bk">${box(820 + (i % 3) * 46, 330 + Math.floor(i / 3) * 90, 62, 66, fill, 22)}</g>`).join("")}</g><path id="jet" fill="url(#water)"/>${flow("rs", "M780 520C980 560 1040 690 1600 700", 12, "#eafcff")}${flow("rs", "M780 610C940 650 1060 720 1600 726", 9, "#eafcff")}
${tag("lT", 840, 190, d.g?.thing, "middle")}${tag("lW", 150, 660, d.g?.water)}`;
      },
      draw: `${STREAM}const b=P('break',1.6),r=P('rush',2.4),o=Math.max(b,r*.9);const y=mix(320,600,r);X('lake',{d:surf(-20,D.g&&D.g.kind==='earth'?mix(780,690,0):762,y,730,t)});
X('gap',{d:'M'+(700)+' '+mix(730,430,o)+'Q860 '+mix(730,390,o)+' 1160 '+mix(730,600,o)+'V732H560Z'});O('gap',o);$$('.bk').forEach((n,i)=>{n.style.opacity=String(b>0?1:0);n.setAttribute('transform','translate('+(b*b*(140+i*70))+' '+(b*b*(260-Math.floor(i/3)*70))+') rotate('+(b*(i*17-30))+' '+(850+(i%3)*46)+' '+(360+Math.floor(i/3)*90)+')');});
X('jet',{d:'M850 '+mix(730,470,o)+'C960 '+mix(730,500,o)+' 1000 690 '+(1000+620*Math.max(r,o*.6))+' 706V732H850Z'});O('jet',o*.92);S('rs',o,280);`,
    },
    // What stands in the way of the water or the flow.
    gFlood: {
      title: "Where it goes", about: /(?!)/,
      actions: { come: act("It comes down the valley", [640, 560, 1.05]), hit: act("It reaches the buildings", [1080, 600, 1.15], true) },
      svg: (d) => {
        const dark2 = d.g?.stuff === "Molasses" ? "#5b3415" : d.g?.stuff === "Mud" ? "#6b543c" : "url(#water)";
        return `${sky}<path d="M-20 320L420 520 900 640 1620 660V920H-20Z" fill="url(#strata)"/><path d="M-20 320L420 520 900 640 1620 660" stroke="#c9a67f" stroke-width="5" fill="none"/>
<g id="town">${[0, 1, 2, 3].map((i) => `<g class="hs" data-i="${i}">${box(960 + i * 150, 590 - (i % 2) * 14, 96, 72 + (i % 2) * 14, "url(#conc)", 26)}<path d="M${950 + i * 150} ${590 - (i % 2) * 14}L${1008 + i * 150} ${540 - (i % 2) * 14} ${1066 + i * 150} ${590 - (i % 2) * 14}Z" fill="#b5523a"/><rect x="${990 + i * 150}" y="625" width="26" height="36" fill="#0d2233"/></g>`).join("")}</g>
<path id="wave" fill="${dark2}" opacity=".94"/><path id="crest" fill="none" stroke="#e9fbff" stroke-width="9" stroke-linecap="round"/><g id="deb">${Array.from({ length: 12 }, () => `<rect class="db" width="34" height="13" fill="#8a6a45"/>`).join("")}</g>
${tag("lS", 160, 250, d.g?.stuff)}${tag("lP", 1180, 760, d.g?.place, "middle")}`;
      },
      draw: `const c=P('come',3.4),h=P('hit',2);const front=mix(60,1060,Math.max(c,h*.9))+h*520;const gy=(x)=>x<420?320+(x+20)*.455:x<900?520+(x-420)*.25:640+(x-900)*.028,ht=(x)=>(70+90*h*.6)*(1+.14*Math.sin(x*.03-t*7));
let top='',bot='';for(let x=-20;x<=front;x+=30){const k=Math.min(1,(front-x)/260),y=gy(x)-ht(x)*(1.5-.5*k);top+=(top?'L':'M')+x+' '+y.toFixed(0);bot='L'+x+' '+(gy(x)+6).toFixed(0)+bot;}
const nose='L'+(front+40)+' '+(gy(front)-50)+'L'+(front+14)+' '+(gy(front)+4);X('wave',{d:top+nose+bot+'Z'});X('crest',{d:top+nose});O('wave',Math.max(c,h));O('crest',Math.max(c,h)*.8);
$$('.hs').forEach((n,i)=>{const k=Math.max(0,Math.min(1,(front-(980+i*150))/200));n.setAttribute('transform','translate('+(k*70)+' '+(k*24)+') rotate('+(k*(18+i*7))+' '+(1008+i*150)+' 660)');});
$$('.db').forEach((n,i)=>{const x=front-40-((i*97+t*60)%420);n.setAttribute('x',x);n.setAttribute('y',gy(x)-20-((i*37)%90));n.setAttribute('transform','rotate('+(t*90+i*30)+' '+(x+17)+' '+(gy(x)-20)+')');n.style.opacity=String(Math.max(c,h)*(x>0?1:0));});`,
    },
    // A building, floor after floor.
    gFloors: {
      title: "Floor by floor", about: /(?!)/,
      actions: { stand: act("The floors stand on each other", [800, 450, 1]), fall: act("It comes down", [800, 520, 1.05], true) },
      svg: (d) => `${sky}${ground(780)}${Array.from({ length: 7 }, (_, i) => `<g class="fl" data-i="${i}">${box(520, 690 - i * 82, 520, 20, "url(#conc)", 56)}${[540, 700, 860, 1000].map((x) => box(x, 710 - i * 82, 24, 62, "url(#conc)", 14)).join("")}</g>`).join("")}<g id="dust">${Array.from({ length: 16 }, (_, i) => `<circle class="du" cx="${440 + (i * 47) % 700}" cy="770" r="10" fill="#d8cbb4"/>`).join("")}</g>
${tag("lT", 1180, 300, d.g?.thing)}`,
      draw: `const s=P('stand',1.4),f=P('fall',3.4);$$('.fl').forEach((n)=>{const i=Number(n.getAttribute('data-i'));n.style.opacity=String(Math.max(Math.min(1,s*8-i),f>0?1:0));const q=Math.max(0,Math.min(1,f*2.2-(6-i)*.08-.05*i)),drop=q*q*i*74;n.setAttribute('transform','translate('+(q*(i%2?14:-18))+' '+drop+') rotate('+(q*(i%2?5:-6))+' 780 '+(700-i*82)+')');});
$$('.du').forEach((n,i)=>{const q=Math.max(0,f-.3-i*.02);n.setAttribute('r',10+q*90);n.setAttribute('cy',770-q*(60+i*9));n.style.opacity=String(Math.min(.55,q*2)*(1-q*.4));});`,
    },
    // How far: two places and the distance the voice gives.
    // A route with the places the voice names, one after another. Not to scale: the order is the voice's.
    gStops: {
      title: "Along the way", about: /(?!)/,
      actions: { go: act("", [800, 450, 1]) },
      svg: (d) => {
        const L = (d.g?.stops ?? []).slice(0, 6), X = (/** @type {number} */ i) => 250 + i * (1100 / Math.max(1, L.length - 1)), Y = (/** @type {number} */ i) => 450 + (i % 2 ? 90 : -60);
        const path = L.map((/** @type {any} */ _, /** @type {number} */ i) => i ? `S${X(i) - 120} ${Y(i)} ${X(i)} ${Y(i)}` : `M${X(0)} ${Y(0)}`).join("");
        return `${dark}<path d="${path}" fill="none" stroke="#11486b" stroke-width="64" stroke-linecap="round"/><path d="${path}" fill="none" stroke="url(#water)" stroke-width="34" stroke-linecap="round"/><path class="rs" d="${path}" fill="none" stroke="#d6f6ff" stroke-width="7" stroke-dasharray="20 40"/>${L.map((/** @type {any} */ n, /** @type {number} */ i) => {
          const ty = Y(i) + (i % 2 ? 104 : -72);
          return `<g id="st${i}" opacity="0"><circle cx="${X(i)}" cy="${Y(i)}" r="30" fill="${C.amber}" stroke="#071522" stroke-width="8"/><text x="${Math.max(230, Math.min(1370, X(i)))}" y="${ty}" text-anchor="middle" style="font:800 ${n.name.length > 12 ? 40 : 50}px var(--text);fill:#f1eadb;paint-order:stroke;stroke:#071522;stroke-width:10px">${e(n.name)}</text></g>`;
        }).join("")}`;
      },
      draw: `(D.g.stops||[]).slice(0,6).forEach((n,i)=>O('st'+i,ease('out',seg(t,n.at,n.at+.7))));$$('.rs').forEach((q)=>{q.style.strokeDashoffset=String(-t*90);});`,
    },
    // Where a place is: its pin on a plain map, a river by it if the line has one, and what it is measured from.
    gPlace: {
      title: "Where it is", about: /(?!)/,
      actions: { show: act("", [800, 450, 1]) },
      svg: (d) => {
        const g = d.g ?? {}, V = /** @type {Record<string, number[]>} */ ({ north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0], northeast: [.8, -.6], northwest: [-.8, -.6], southeast: [.8, .6], southwest: [-.8, .6] });
        const v = V[g.dir] ?? [1, 0], two = Boolean(g.near), ax = two ? 800 - v[0] * 300 : 800, ay = two ? 470 - v[1] * 150 : 470, bx = two ? 800 + v[0] * 300 : 800, by = two ? 470 + v[1] * 150 : 470;
        const pin = (/** @type {string} */ id, /** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ fill) => `<g id="${id}"><ellipse cx="${x}" cy="${y + 4}" rx="26" ry="9" fill="#000" opacity=".4"/><path d="M${x} ${y}C${x - 14} ${y - 40} ${x - 40} ${y - 52} ${x - 40} ${y - 84}A40 40 0 1 1 ${x + 40} ${y - 84}C${x + 40} ${y - 52} ${x + 14} ${y - 40} ${x} ${y}Z" fill="${fill}" stroke="#071522" stroke-width="5"/><circle cx="${x}" cy="${y - 86}" r="14" fill="#071522"/></g>`;
        return `${dark}<g stroke="#5f93ad" stroke-width="2" opacity=".28" fill="none">${[0, 1, 2, 3, 4].map((i) => `<path d="M-20 ${150 + i * 150}C300 ${80 + i * 150} 620 ${260 + i * 140} 960 ${170 + i * 150}S1450 ${120 + i * 150} 1640 ${200 + i * 140}"/>`).join("")}</g>
${g.river ? `<path d="M-20 ${by + 120}C360 ${by + 190} 520 ${by + 10} 800 ${by + 60}S1300 ${by + 10} 1620 ${by + 90}" stroke="url(#water)" stroke-width="58" fill="none" stroke-linecap="round"/>${flow("rs", `M-20 ${by + 120}C360 ${by + 190} 520 ${by + 10} 800 ${by + 60}S1300 ${by + 10} 1620 ${by + 90}`, 7)}` : ""}
${two ? `<path id="way" pathLength="1" d="M${ax} ${ay}L${bx} ${by}" stroke="${C.amber}" stroke-width="10" fill="none" stroke-linecap="round"/>${pin("pn", ax, ay, "#f1eadb")}` : ""}${pin("pp", bx, by, C.red)}
${V[g.dir] ? `<g id="compass" transform="translate(1340 330)"><circle r="56" fill="#06131f" stroke="#cfe8f2" stroke-width="3"/><path d="M0 -44L12 0H-12Z" fill="${C.red}"/><path d="M0 44L12 0H-12Z" fill="#cfe8f2"/><text y="-66" text-anchor="middle" style="font:800 34px var(--display);fill:#fff">N</text></g>` : ""}
${tag("lN", ax, ay + 76, g.near, "middle")}${tag("lP", bx, by - 150, g.place, "middle")}${tag("lF", (ax + bx) / 2, (ay + by) / 2 - 24, g.far, "middle", C.amber)}`;
      },
      draw: `${STREAM}const a=P('show',2.6),two=Boolean(D.g.near);S('rs',ease('out',seg(a,0,.3)),70);if(two){O('pn',ease('out',seg(a,0,.25)));O('lN',ease('out',seg(a,.05,.3)));X('way',{'stroke-dasharray':'1','stroke-dashoffset':1-seg(a,.25,.75)});O('way',a>.25?1:0);O('lF',ease('out',seg(a,.5,.75)));}
const q=ease('out',seg(a,two?.65:.1,two?.95:.55));X('pp',{transform:'translate(0 '+(-(1-q)*140)+')'});O('pp',q);O('lP',q);`,
    },
    // Word goes from one to another: a warning, a report, a call. It arrives, or it stops on the way.
    gMessage: {
      title: "Word is sent", about: /(?!)/,
      actions: { send: act("It is sent", [800, 450, 1]), stop: act("It does not arrive", [800, 450, 1.08], true) },
      svg: (d) => {
        const g = d.g ?? {};
        const node = (/** @type {string} */ id, /** @type {number} */ x) => `<g id="${id}"><ellipse cx="${x}" cy="642" rx="150" ry="20" fill="#000" opacity=".4"/>${box(x - 110, 470, 200, 170, "url(#conc)", 44)}<path d="M${x - 124} 470L${x - 10} 380 ${x + 104} 470Z" fill="#9a4b37"/><rect x="${x - 38}" y="560" width="56" height="80" fill="#0b2233"/><rect x="${x - 90}" y="505" width="40" height="40" fill="#ffd27a"/><rect x="${x + 30}" y="505" width="40" height="40" fill="#ffd27a"/></g>`;
        return `${dark}${ground(640)}${node("na", 380)}${node("nb", 1220)}<path d="M400 360Q800 150 1200 360" stroke="#cfe8f2" stroke-width="5" stroke-dasharray="4 18" stroke-linecap="round" fill="none" opacity=".7"/>
<path id="way" pathLength="1" d="M400 360Q800 150 1200 360" stroke="${C.amber}" stroke-width="10" fill="none" stroke-linecap="round"/><g id="env"><rect x="-62" y="-42" width="124" height="84" rx="8" fill="#f1eadb" stroke="#071522" stroke-width="5"/><path d="M-62 -38L0 8 62 -38" stroke="#071522" stroke-width="5" fill="none"/></g>
<g id="no" transform="translate(800 255)"><path d="M-52 -52L52 52M52 -52L-52 52" stroke="${C.red}" stroke-width="22" stroke-linecap="round"/></g>
${tag("lA", 380, 730, g.from, "middle")}${tag("lB", 1220, 730, g.to, "middle")}${tag("lW", 800, 450, g.what, "middle", C.amber)}`;
      },
      draw: `const s=P('send',2.4),x=P('stop',1.2),lost=cue('stop'),go=ease('inOut',s),q=lost?Math.min(cue('send')?go:x,.5):go,u=1-q;const px=u*u*400+2*u*q*800+q*q*1200,py=u*u*360+2*u*q*150+q*q*360;
X('env',{transform:'translate('+px+' '+py+')'});O('env',Math.max(s,x)>0?1:0);X('way',{'stroke-dasharray':'1','stroke-dashoffset':1-q});O('way',q>0?1:0);O('no',lost?ease('out',seg(x,.35,1)):0);O('lW',ease('out',seg(Math.max(s,x),.2,.6)));`,
    },
    gRoute: {
      title: "How far", about: /(?!)/,
      actions: { go: act("The distance", [800, 450, 1]) },
      svg: (d) => `${dark}<g stroke="#5f93ad" stroke-width="2" opacity=".28" fill="none">${[0, 1, 2, 3, 4].map((i) => `<path d="M-20 ${150 + i * 150}C300 ${80 + i * 150} 620 ${260 + i * 140} 960 ${170 + i * 150}S1450 ${120 + i * 150} 1620 ${200 + i * 150}"/>`).join("")}</g>
<path d="M60 250C360 300 360 620 760 590S1180 300 1560 420" stroke="url(#water)" stroke-width="54" fill="none" stroke-linecap="round" opacity=".9"/><path id="way" pathLength="1" d="M270 318C420 420 520 600 760 590S1120 380 1320 392" stroke="${C.amber}" stroke-width="12" fill="none" stroke-linecap="round"/>
${[[270, 318], [1320, 392]].map(([x, y], i) => `<g id="p${i}"><circle cx="${x}" cy="${y}" r="26" fill="${i ? C.red : "#f1eadb"}"/><circle cx="${x}" cy="${y}" r="46" fill="none" stroke="${i ? C.red : "#f1eadb"}" stroke-width="5"/></g>`).join("")}${tag("lV", 800, 760, d.g?.value, "middle", C.amber)}${tag("lA", 270, 230, d.g?.from, "middle")}${tag("lB", 1320, 310, d.g?.to, "middle")}`,
      draw: `const g=P('go',3);X('way',{'stroke-dasharray':'1','stroke-dashoffset':1-g});O('way',g>0?1:0);O('p1',ease('out',seg(g,.85,1)));O('lB',ease('out',seg(g,.85,1)));O('lV',ease('out',seg(g,.4,.8)));`,
    },
    // A hill of earth and rock in layers, with its core: how such a dam is made.
    gLayers: {
      title: "What it is made of", about: /(?!)/,
      actions: { pile: act("Built up layer by layer", [800, 480, 1.05]), core: act("A core to hold the water", [800, 480, 1.25]) },
      svg: (d) => `${sky}<path d="M-20 360Q200 372 520 500L560 730H-20Z" fill="url(#water)"/>${ground(730)}${[0, 1, 2, 3, 4, 5].map((i) => { const y = 730 - i * 72, x0 = 330 + i * 70, x1 = 1330 - i * 70; return `<path class="ly" data-i="${i}" d="M${x0} ${y}L${x0 + 70} ${y - 70}H${x1 - 70}L${x1} ${y}Z" fill="url(#scree)" stroke="#e1c9a4" stroke-width="4"/>`; }).join("")}<path id="core" d="M720 730L790 298H870L940 730Z" fill="#7a4a34" stroke="${C.amber}" stroke-width="7"/>
${tag("lT", 1180, 300, d.g?.thing)}${tag("lC", 830, 240, d.g?.core ? "Core" : "", "middle", C.amber)}`,
      draw: `const p=P('pile',4),c=P('core',1.8);$$('.ly').forEach((n)=>{const i=Number(n.getAttribute('data-i')),q=Math.max(c>0&&!cue('pile')?1:0,Math.min(1,p*6-i));n.style.opacity=String(q);n.setAttribute('transform','translate(0 '+((1-q)*-60)+')');});O('core',c);O('lC',c);`,
    },
    // A well cut open: drilled down, lined, cemented.
    gWell: {
      title: "Down the well", about: /(?!)/,
      actions: { drill: act("Drilling down", [800, 520, 1.1]), cement: act("Cement goes down", [800, 640, 1.2]), mud: act("Heavy mud holds it down", [800, 480, 1.1]) },
      svg: (d) => `${sky}<path d="M-20 260H1620V400H-20Z" fill="url(#water)" opacity="${d.g?.sea ? 1 : 0}"/><rect x="0" y="${d.g?.sea ? 400 : 260}" width="1600" height="700" fill="url(#strata)"/><rect x="0" y="400" width="1600" height="500" fill="url(#shade)"/>
<path d="M650 260L700 150H900L950 260Z" fill="url(#steel)"/><rect id="hole" x="760" y="250" width="80" height="0" fill="#071420"/><rect id="mud" x="766" y="250" width="68" height="0" fill="#9b7442"/><g id="case"><path d="M756 250V790M844 250V790" stroke="url(#steel)" stroke-width="14"/></g><rect id="cem" x="766" y="790" width="68" height="0" fill="url(#conc)"/><rect id="bit" x="768" y="260" width="64" height="44" rx="10" fill="url(#steel)"/>
<g id="res" opacity=".9"><path d="M520 800Q800 760 1080 800L1080 880H520Z" fill="#2a1c12" stroke="${C.amber}" stroke-width="4"/></g>${tag("lT", 1120, 850, d.g?.stuff)}${tag("lC", 900, 690, d.g?.cement ? "Cement" : "")}${tag("lM", 700, 520, d.g?.mud ? "Mud" : "", "end")}`,
      draw: `const dr=P('drill',3.4),c=P('cement',3),m=P('mud',2.4);const depth=cue('drill')?dr:1;const h=540*depth;X('hole',{height:h});X('bit',{y:250+h-34,transform:''});O('bit',cue('drill')&&!c&&!m?1:0);O('case',Math.max(c,m,ease('out',seg(dr,.9,1))));
X('cem',{y:790-c*170,height:c*170});X('mud',{y:cue('cement')?250+(1-m)*370:790-m*540,height:cue('cement')?m*370:m*540});O('lC',c);O('lM',m);`,
    },
    // Gates across the water: lifted, closed, and what passes.
    gGates: {
      title: "The gates", about: /(?!)/,
      actions: { stand: act("Gates across the water", [800, 450, 1]), open: act("A gate goes up", [800, 470, 1.18]), close: act("The gates close", [800, 470, 1.15]) },
      svg: (d) => `${sky}<path d="M-20 420H1620V560H-20Z" fill="url(#water)"/>${ground(730)}<path d="M-20 560H1620V730H-20Z" fill="#0d3f60"/>${[0, 1, 2, 3, 4].map((i) => `<rect class="gt" data-i="${i}" x="${250 + i * 230}" y="390" width="160" height="340" fill="url(#steel)" stroke="#0b1b26" stroke-width="6"/>${flow("jt" + " j" + i, `M${330 + i * 230} 690C${340 + i * 230} 730 ${300 + i * 260} 780 ${270 + i * 290} 900`, 60, "#8fe6ff")}`).join("")}${[0, 1, 2, 3, 4, 5].map((i) => box(190 + i * 230, 300, 62, 430, "url(#conc)", 44)).join("")}${box(180, 250, 1250, 46, "url(#conc)", 52)}
${tag("lT", 800, 170, d.g?.thing, "middle")}${tag("lW", 90, 520, d.g?.water)}`,
      draw: `${STREAM}const o=P('open',2.4),c=P('close',2.4);const lift=cue('open')?o*(1-c):cue('close')?1-c:0;$$('.gt').forEach((n,i)=>{const k=(i===1||i===2||i===3)?lift:0;n.setAttribute('transform','translate(0 '+(-k*150)+')');});[0,1,2,3,4].forEach((i)=>{S('j'+i,(i===1||i===2||i===3)?Math.min(1,lift*1.5):0,260);});`,
    },
    // A structure that stands on piles driven into soft ground.
    gPiles: {
      title: "What it stands on", about: /(?!)/,
      actions: { drive: act("Piles go down", [800, 600, 1.1]), stand: act("It stands on them", [800, 520, 1.05]) },
      svg: (d) => `${sky}<path d="M-20 360H420V520H-20ZM1180 360H1620V520H1180Z" fill="url(#water)" opacity=".85"/><rect x="0" y="520" width="1600" height="380" fill="url(#strata)"/><rect x="0" y="520" width="1600" height="380" fill="url(#shade)"/>${Array.from({ length: 9 }, (_, i) => `<g class="pl" data-i="${i}">${box(450 + i * 84, 500, 30, 330, "url(#steel)", 14)}</g>`).join("")}<g id="top">${box(420, 260, 760, 240, "url(#conc)", 56)}<rect x="420" y="260" width="760" height="240" fill="url(#aggr)"/></g>
${tag("lT", 800, 190, d.g?.thing, "middle")}${tag("lG", 110, 760, d.g?.ground)}`,
      draw: `const dr=P('drive',3),st=P('stand',1.6);$$('.pl').forEach((n)=>{const i=Number(n.getAttribute('data-i')),q=cue('drive')?Math.max(0,Math.min(1,dr*2-i*.1)):1;n.setAttribute('transform','translate(0 '+((q-1)*150)+')');n.style.opacity=String(q>0?1:0);});const t2=cue('drive')?Math.max(st,ease('out',seg(dr,.7,1))):st;O('top',t2);X('top',{transform:'translate(0 '+((1-t2)*-110)+')'});`,
    },
    // Moving water carries mud and sand; where it slows they drop, and the ground grows.
    gSilt: {
      title: "What the water carries", about: /(?!)/,
      actions: { carry: act("The water carries it", [640, 520, 1.08]), drop: act("It drops where the water slows", [1060, 600, 1.15]) },
      svg: (d) => `${sky}<path d="M-20 380H1620V720H-20Z" fill="url(#water)"/><path d="M-20 720H760Q1000 716 1620 690V920H-20Z" fill="url(#strata)"/><path id="bar" fill="url(#scree)" stroke="#e1c9a4" stroke-width="5"/><g>${Array.from({ length: 60 }, () => `<circle class="sd" r="7" fill="#d9b482"/>`).join("")}</g>${[430, 520, 610].map((y) => flow("w1", `M-20 ${y}C300 ${y - 24} 520 ${y + 20} 900 ${y}`, 8)).join("")}
${tag("lW", 130, 310, d.g?.water)}${tag("lS", 1230, 800, d.g?.stuff, "middle")}`,
      draw: `${STREAM}const c=P('carry',1.8),dr=P('drop',3.6),on=Math.max(c,dr);S('w1',on,150);$$('.sd').forEach((n,i)=>{const q=(t*.17+i*.0167*7.3)%1,x=-20+q*1640,y0=440+((i*61)%230),fall=cue('drop')&&x>800?Math.pow((x-800)/640,2)*(730-y0):0;n.setAttribute('cx',x);n.setAttribute('cy',Math.min(712,y0+14*Math.sin(t*2+i)+fall));n.style.opacity=String(on*(fall>0&&y0+fall>712?0:.95));});
const h=(cue('drop')?dr:0)*170;X('bar',{d:'M860 720Q1100 '+(716-h*.6)+' 1320 '+(700-h)+'Q1480 '+(690-h*1.1)+' 1620 '+(692-h*.8)+'V724Z'});O('bar',dr>0?1:0);O('lS',on);`,
    },
    // The water's own road and a shorter one: it begins to take the new one.
    gChannel: {
      title: "Where the river wants to go", about: /(?!)/,
      actions: { flow: act("The river takes its road", [800, 450, 1]), short: act("There is a shorter way", [900, 450, 1.08]), take: act("More water takes it", [960, 500, 1.15], true) },
      svg: (d) => `<rect width="${W}" height="${H}" fill="#1d3a2a"/><rect width="${W}" height="${H}" fill="url(#aggr)" opacity=".5"/><path d="M1380 -20C1500 200 1340 420 1480 640S1500 860 1560 920H1620V-20Z" fill="url(#water)"/>
<path id="old" d="M100 -20C160 220 420 160 520 300S360 520 560 620 860 560 940 700 1160 860 1400 830" fill="none" stroke="url(#water)" stroke-width="66" stroke-linecap="round"/><path id="new" pathLength="1" d="M520 300C700 320 860 260 1000 300S1250 360 1420 350" fill="none" stroke="url(#water)" stroke-linecap="round"/>${flow("o1", "M100 -20C160 220 420 160 520 300S360 520 560 620 860 560 940 700 1160 860 1400 830", 12)}${flow("n1", "M100 -20C160 220 420 160 520 300C700 320 860 260 1000 300S1250 360 1420 350", 12, "#eafcff")}
<rect width="1600" height="160" fill="#06131f" opacity=".72"/>${tag("lW", 150, 250, d.g?.water)}${tag("lO", 420, 820, d.g?.old, "middle")}${tag("lN", 1000, 210, d.g?.new, "middle")}`,
      draw: `${STREAM}const f=P('flow',1.6),sh=P('short',2.4),tk=P('take',3.4);S('o1',Math.max(f,.6)*(1-tk*.7),120*(1-tk*.6));S('n1',tk,200);X('new',{'stroke-dasharray':'1','stroke-dashoffset':1-Math.max(sh,tk),'stroke-width':18+52*tk});O('new',Math.max(sh,tk)>0?1:0);X('old',{'stroke-width':66-tk*40});`,
    },
    // One flow split in two, in the voice's own shares.
    gSplit: {
      title: "How the water is shared", about: /(?!)/,
      actions: { split: act("The water is shared out", [800, 450, 1]) },
      svg: (d) => {
        const p = Math.max(5, Math.min(95, Number(d.g?.percent) || 50)), a = 300 * p / 100, b = 300 - a;
        return `${dark}<path d="M-20 300H560C860 300 900 ${330 - a / 2} 1620 ${330 - a / 2}V${330 + a / 2}C900 ${330 + a / 2} 860 ${300 + a} 560 ${300 + a}H-20Z" fill="url(#water)"/><path d="M-20 ${300 + a}H560C860 ${300 + a} 900 ${680 - b / 2} 1620 ${680 - b / 2}V${680 + b / 2}C900 ${680 + b / 2} 860 600 560 600H-20Z" fill="url(#water)" opacity=".78"/>${flow("f1", `M-20 ${300 + a / 2}H560C860 ${300 + a / 2} 900 330 1620 330`, 12, "#eafcff")}${flow("f2", `M-20 ${600 - b / 2}H560C860 ${600 - b / 2} 900 680 1620 680`, 12, "#eafcff")}${tag("lV", 1220, 355, d.g?.value, "middle", C.amber)}${tag("lR", 1220, 705, "The rest", "middle")}${tag("lT", 320, 230, d.g?.thing, "middle")}`;
      },
      draw: `${STREAM}const s=P('split',1.8);S('f1',s,190);S('f2',s,150);O('lV',ease('out',seg(s,.4,1)));O('lR',ease('out',seg(s,.4,1)));`,
    },
    // Steel parts joined by a plate and its bolts or rivets: pulled, overloaded, torn.
    gJoint: {
      title: "The joint", about: /(?!)/,
      actions: { join: act("A plate ties the parts together", [800, 450, 1.08]), load: act("The parts pull on it", [800, 450, 1.15]), fail: act("It tears", [800, 450, 1.25], true) },
      svg: (d) => {
        const rivets = (/** @type {number[][]} */ at) => at.map(([x, y]) => `<g class="rv"><circle cx="${x}" cy="${y}" r="17" fill="#3d4d59"/><circle cx="${x - 4}" cy="${y - 5}" r="9" fill="#dfe8ee"/></g>`).join("");
        return `${dark}<g id="a">${box(190, 420, 520, 74, "url(#steel)", 44)}</g><g id="b">${box(890, 420, 520, 74, "url(#steel)", 44)}</g><g id="c"><path d="M760 520L610 760H690L840 520Z" fill="url(#steel)" stroke="#0b1b26" stroke-width="4"/></g>
<g id="pl"><path d="M580 330H1020L1070 470 950 610H650L530 470Z" fill="url(#steel)" stroke="#f1eadb" stroke-width="5" stroke-linejoin="round" opacity=".93"/>${rivets([[620, 440], [680, 440], [740, 440], [620, 480], [680, 480], [740, 480], [860, 440], [920, 440], [980, 440], [860, 480], [920, 480], [980, 480], [760, 545], [725, 590]])}</g>
<path id="tear" pathLength="1" d="M800 330l-18 60 30 55 -26 62 20 103" fill="none" stroke="${C.red}" stroke-width="13" stroke-linejoin="round"/><g stroke="${C.amber}" stroke-width="20" fill="none"><path class="pl" d="M300 360H170" marker-end="url(#tipA)"/><path class="pl" d="M1300 360H1430" marker-end="url(#tipA)"/></g>
${tag("lT", 800, 250, d.g?.thing, "middle")}${tag("lS", 1200, 690, d.g?.flaw, "middle", "#ff8a72")}`;
      },
      draw: `const j=P('join',1.6),l=P('load',2),f=P('fail',1.5);$$('.rv').forEach((n,i)=>{const q=cue('join')?Math.max(0,Math.min(1,j*3-i*.14)):1;n.style.opacity=String(q);});
$$('.pl').forEach((n)=>{n.style.opacity=String(Math.max(l,f)*(1-f*.6)*(.6+.4*Math.sin(t*4)));});X('tear',{'stroke-dasharray':'1','stroke-dashoffset':1-f});O('tear',f>0?1:0);
const pull=l*7+f*70;X('a',{transform:'translate('+(-pull)+' '+(f*f*90)+') rotate('+(-f*7)+' 190 457)'});X('b',{transform:'translate('+pull+' '+(f*f*120)+') rotate('+(f*8)+' 1410 457)'});O('lS',Math.max(l,f));`,
    },
    // A tank and what it holds: the weight pushes out on the wall, hardest at the bottom; seams leak; it splits.
    gTank: {
      title: "Inside the tank", about: /(?!)/,
      actions: { fill: act("The tank is filled", [800, 450, 1]), push: act("It pushes out on the wall", [800, 520, 1.1]), leak: act("It leaks at the seams", [1000, 560, 1.22]), split: act("The wall splits", [980, 520, 1.08], true) },
      svg: (d) => {
        const stuff = /molasses/i.test(d.g?.stuff ?? "") ? "#5b3415" : /oil/i.test(d.g?.stuff ?? "") ? "#3a2c12" : "url(#water)";
        return `${sky}${ground(740)}<rect x="560" y="190" width="480" height="550" fill="#081620"/><rect id="fill" x="560" y="300" width="480" height="440" fill="${stuff}"/><ellipse cx="800" cy="190" rx="240" ry="34" fill="url(#steel)"/>
<path d="M560 190V740M1040 190V740" stroke="url(#conc)" stroke-width="22"/>${[300, 410, 520, 630].map((y) => `<path d="M560 ${y}H1040" stroke="#b9c8d3" stroke-width="5" opacity=".55"/>${Array.from({ length: 13 }, (_, i) => `<circle cx="${578 + i * 37}" cy="${y}" r="5" fill="#dfe8ee" opacity=".8"/>`).join("")}`).join("")}
<g stroke="${C.amber}" stroke-width="18">${[360, 470, 580, 690].map((y, i) => `<path class="pr" data-i="${i}" data-y="${y}" marker-end="url(#tipA)"/>`).join("")}</g>${[520, 630].map((y) => flow("lk", `M1045 ${y}q60 20 70 ${740 - y}`, 11, "#d8b98a")).join("")}
<path id="cut" d="M1040 420l-22 60 30 50 -34 70 26 60 -12 80" pathLength="1" fill="none" stroke="${C.red}" stroke-width="14"/><path id="out" fill="${stuff}"/>
${tag("lT", 360, 300, d.g?.thing, "middle")}${tag("lS", 360, 640, d.g?.stuff, "middle")}`;
      },
      draw: `${STREAM}const f=P('fill',3),p=P('push',1.6),l=P('leak',1.6),s=P('split',2.4);const top=(cue('fill')?mix(720,250,f):270)+s*360;X('fill',{y:top,height:740-top});
$$('.pr').forEach((n)=>{const i=Number(n.getAttribute('data-i')),y=Number(n.dataset.y),L=(34+i*40)*p*(1+.07*Math.sin(t*5+i));n.setAttribute('d','M1048 '+y+'H'+(1048+L));n.style.opacity=String(p*(1-s));});
S('lk',l*(1-s),130);X('cut',{'stroke-dasharray':'1','stroke-dashoffset':1-Math.min(1,s*2)});O('cut',s>0?1:0);const w=ease('out',seg(s,.2,1));X('out',{d:'M1030 '+(740-260*w)+'Q'+(1030+240*w)+' '+(740-200*w)+' '+(1040+560*w)+' 742H1030Z'});O('out',w>0?1:0);`,
    },
    // The year the voice names, on the story's own line of years: the years it has named before stay, dimmer.
    // A year: counted up to on a ruler that runs under a pin, dealt as a calendar card over a line, or measured from the year before it.
    gDate: {
      title: "When", about: /(?!)/,
      actions: { at: act("", [800, 450, 1]) },
      svg: (d) => {
        const y = Number(d.g?.year), seen = (d.g?.years ?? [y]).map(Number), before = [...seen].reverse().find((v) => v !== y);
        const v = (Number(d.visit) || 0) % 3, kind = v === 1 && before ? "gap" : v === 2 ? "card" : "road", big = (/** @type {number} */ x, /** @type {number} */ at, /** @type {any} */ t, id = "", size = 220, color = "#f1eadb") => `<text ${id ? `id="${id}"` : ""} x="${x}" y="${at}" text-anchor="middle" style="font:800 ${size}px var(--display);fill:${color}">${e(t)}</text>`;
        const line = (d.g?.events ?? []).slice(0, 4);
        if (line.length > 1) {
          const order = [...line].sort((a, b) => a.year - b.year), X = (/** @type {number} */ k) => line.length === 2 ? 470 + k * 660 : 300 + k * (1000 / (line.length - 1)), bars = line.filter((/** @type {any} */ n) => n.share).length > 1;
          const who = (/** @type {any} */ t, /** @type {number} */ x, /** @type {number} */ y) => t ? `<text x="${x}" y="${y}" text-anchor="middle" style="font:700 ${t.length > 16 ? 32 : 40}px var(--text);fill:#c5d3dc">${e(t)}</text>` : "";
          const icon = (/** @type {string} */ k, /** @type {number} */ x, /** @type {number} */ y) => {
            const P = (/** @type {string} */ d, /** @type {string} */ fill) => `<path d="${d}" fill="${fill}"/>`, L = (/** @type {string} */ d, /** @type {string} */ c, w = 14) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
            const art = k === "fire" ? P("M0 -120C70 -55 75 -10 55 25C40 55 -40 55 -55 25C-75 -12 -40 -45 -30 -75C-15 -50 -5 -50 0 -120Z", C.red) + P("M0 -45C35 -10 35 20 18 34C5 44 -18 42 -26 28C-34 8 -8 -8 0 -45Z", C.amber)
              : k === "cut" ? P("M-110 -30H-42L-22 45H-110Z", "#a98a66") + P("M42 -30H110V45H22Z", "#a98a66") + P("M-38 -12H38L22 45H-22Z", "url(#water)") + L("M-10 -110L30 -50", "#cfd6d6") + P("M18 -62L55 -45 40 -18 12 -40Z", "#cfd6d6")
              : k === "law" ? P("M-100 -50L0 -110 100 -50Z", "#f1eadb") + [-75, -25, 25, 75].map((c) => P(`M${c - 10} -40h20v70h-20Z`, "#cfd6d6")).join("") + P("M-110 30H110V48H-110Z", "#f1eadb")
              : k === "paper" ? P("M-65 -115H35L70 -80V45H-65Z", "#f1eadb") + [-75, -45, -15, 15].map((r) => L(`M-40 ${r}H45`, "#11304a", 9)).join("")
              : k === "fall" ? P("M-110 45V-35L-70 -55V45Z", "#a7b2b6") + P("M110 45V-35L70 -55V45Z", "#a7b2b6") + P("M-62 -40L0 -5 -14 16 -70 -18Z", "#cfd6d6") + P("M62 -30L8 22 26 40 74 -8Z", "#7c8a92")
              : k === "build" ? L("M-70 45V-110H80M-70 -75L-35 -110M50 -110V-65", C.amber, 12) + P("M28 -65H72V-30H28Z", "#cfd6d6") + P("M-20 45V5H60V45ZM90 45V15H120V45Z", "#a7b2b6")
              : "";
            return art ? `<g transform="translate(${x} ${y})">${art}</g>` : "";
          };
          return `${dark}<rect x="170" y="${bars ? 600 : 470}" width="1260" height="14" rx="7" fill="url(#steel)"/>${line.map((/** @type {any} */ n, /** @type {number} */ i) => {
            const k = order.indexOf(n), x = X(k), base = bars ? 600 : 470;
            return `<g id="ev${i}" opacity="0">${bars ? (n.share ? `<rect id="bar${i}" data-h="${Math.round(n.share * 340 / Math.max(...line.map((/** @type {any} */ m) => m.share)))}" x="${x - 62}" y="${base}" width="124" height="0" fill="url(#water)" stroke="#8fe6ff" stroke-width="4"/><text x="${x}" y="${base - 18 - Math.round(n.share * 340 / Math.max(...line.map((/** @type {any} */ m) => m.share)))}" text-anchor="middle" style="font:800 58px var(--display);fill:${C.amber}">${n.share}%</text>` : "") : icon(n.deed, x, base - 90)}<circle cx="${x}" cy="${base + 7}" r="26" fill="${C.amber}"/>${big(x, base + (bars ? 90 : 130), n.year, "", bars ? 66 : 100)}${who(n.who, x, base + (bars ? 142 : 188))}</g>`;
          }).join("")}`;
        }
        if (kind === "road") {
          const ticks = Array.from({ length: 61 }, (_, i) => y - 45 + i).map((w) => { const x = 800 + (w - y) * 70, ten = w % 10 === 0; return `<path d="M${x} 600v${ten ? 70 : 34}" stroke="#f1eadb" stroke-width="${ten ? 8 : 4}"/>${ten ? `<text x="${x}" y="720" text-anchor="middle" style="font:800 46px var(--text);fill:#9fb8c8">${w}</text>` : ""}`; }).join("");
          return `${dark}<rect x="0" y="584" width="${W}" height="18" fill="url(#steel)"/><g id="road">${ticks}</g><path d="M800 590V470" stroke="${C.amber}" stroke-width="12"/><path d="M772 560L800 598 828 560Z" fill="${C.amber}"/><circle cx="800" cy="470" r="20" fill="${C.amber}"/>${big(800, 420, y, "num")}${tag("lD", 800, 190, d.g?.day, "middle", C.amber)}`;
        }
        if (kind === "gap") {
          const a = Math.min(before, y), b = Math.max(before, y), x = (/** @type {number} */ w) => w === a ? 420 : 1180, apart = b - a;
          return `${dark}<rect x="200" y="560" width="1200" height="18" rx="9" fill="url(#steel)"/>${[a, b].map((w) => `<g id="${w === y ? "now" : "was"}"><circle cx="${x(w)}" cy="569" r="30" fill="${w === y ? C.amber : "#6f93a8"}"/>${big(x(w), 690, w, "", 110, w === y ? "#f1eadb" : "#9fb8c8")}</g>`).join("")}
<path id="arc" pathLength="1" d="M${x(before)} 530Q800 120 ${x(y)} 530" fill="none" stroke="${C.amber}" stroke-width="14"/>${tag("lV", 800, 290, `${apart} year${apart > 1 ? "s" : ""} ${y > before ? "later" : "earlier"}`, "middle", C.amber)}${tag("lD", 800, 140, d.g?.day, "middle")}`;
        }
        const X0 = (/** @type {number} */ w) => 260 + (w - (y - 40)) / 50 * 1080;
        return `${dark}<rect x="200" y="662" width="1200" height="14" rx="7" fill="url(#steel)"/><rect id="fill" x="200" y="662" width="0" height="14" rx="7" fill="${C.amber}"/><circle id="dot" cx="200" cy="669" r="22" fill="${C.amber}"/>
<g id="card">${box(480, 220, 640, 370, "#f1eadb", 50)}<rect x="480" y="220" width="640" height="92" fill="${C.red}"/><path d="M600 190v66M1000 190v66" stroke="#f1eadb" stroke-width="20" stroke-linecap="round"/>${big(800, 522, y, "num", 220, "#0a1926")}</g>${tag("lD", 800, 130, d.g?.day, "middle", C.amber)}`;
      },
      draw: `const y=Number(D.g.year),a=P('at',Math.min(3.2,D.span*.6)),num=document.getElementById('num');
if(document.getElementById('ev0')){(D.g.events||[]).slice(0,4).forEach((n,i)=>{const at=i?n.at:(cue('at')||{at:0}).at,k=ease('out',seg(t,at,at+.9));O('ev'+i,k);const b=document.getElementById('bar'+i);if(b){const h=+b.dataset.h*k;b.setAttribute('y',600-h);b.setAttribute('height',h);}});}else{
if(document.getElementById('road')){const now=y-40*(1-a);X('road',{transform:'translate('+((y-now)*70+(a>=1?Math.sin(t*.8)*6:0))+' 0)'});num.textContent=String(Math.round(now));O('num',a>0?1:0);}
else if(document.getElementById('arc')){O('was',a>0?1:0);X('arc',{'stroke-dasharray':'1','stroke-dashoffset':1-ease('out',seg(a,.2,.8))});O('now',ease('out',seg(a,.6,.9)));O('lV',ease('out',seg(a,.7,1)));}
else{const w=260+1080*.8*a+ (a>=1?Math.min(40,t*6):0);X('fill',{width:Math.max(0,w-200)});X('dot',{cx:w});X('card',{transform:'translate(800 405) scale('+(.7+.3*a+.012*t/Math.max(1,D.span)*4)+') translate(-800 -405)'});O('card',Math.min(1,a*3));num.textContent=String(Math.round(y-40*(1-a)));}
O('lD',ease('out',seg(a,.5,1)));}`,
    },
    // A report, a letter, a study: the paper slides onto a desk, a line of it is marked, and the papers named before lie behind it.
    gReport: {
      title: "On paper", about: /(?!)/,
      actions: { say: act("", [800, 450, 1]) },
      svg: (d) => {
        const g = d.g ?? {}, date = [g.day, g.year || ""].filter(Boolean).join(", ");
        const rows = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ n, /** @type {number} */ gap) => Array.from({ length: n }, (_, i) => `<rect x="${x}" y="${y + i * gap}" width="${w * [1, .93, .97, .62, 1, .9, .96, .5][i % 8]}" height="11" rx="5" fill="#8b8474" opacity=".55"/>`).join("");
        const sheet = (/** @type {number} */ w, /** @type {number} */ h) => `<rect x="${-w / 2 + 14}" y="${-h / 2 + 18}" width="${w}" height="${h}" fill="#000" opacity=".4"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="#f4efe2"/>`;
        const old = (g.before ?? []).map((/** @type {any} */ p, /** @type {number} */ i) => `<g transform="translate(${250 + i * 70} ${300 + i * 110}) rotate(${-9 + i * 5})">${sheet(300, 380)}<text y="-128" text-anchor="middle" style="font:800 40px var(--display);fill:#3c3428">${e(p.kind)}</text>${p.year ? `<text y="-76" text-anchor="middle" style="font:800 38px var(--text);fill:#b4432f">${e(p.year)}</text>` : ""}${rows(-120, -40, 240, 7, 30)}</g>`).join("");
        return `<rect width="${W}" height="${H}" fill="#241a12"/>${Array.from({ length: 9 }, (_, i) => `<rect x="0" y="${i * 104}" width="${W}" height="52" fill="#000" opacity=".14"/><path d="M0 ${i * 104 + 74}C500 ${i * 104 + 56} 1000 ${i * 104 + 98} 1600 ${i * 104 + 70}" stroke="#5a3f28" stroke-width="5" fill="none"/>`).join("")}<ellipse cx="900" cy="330" rx="700" ry="470" fill="#ffd9a0" opacity=".14"/>${old}
<g id="doc"><g transform="translate(910 430) rotate(-2.5) scale(.84)">${sheet(620, 600)}<g id="ink"><text y="-208" text-anchor="middle" style="font:800 92px var(--display);fill:#1d1810">${e(g.kind)}</text>${date ? `<text id="dt" y="-142" text-anchor="middle" style="font:800 52px var(--text);fill:#b4432f">${e(date)}</text>` : ""}${g.by ? `<text y="-88" text-anchor="middle" style="font:700 44px var(--text);fill:#3c3428">${e(g.by)}</text>` : ""}<path d="M-250 -62H250" stroke="#1d1810" stroke-width="4"/><rect id="mark" x="-256" y="34" width="512" height="38" fill="${C.amber}" opacity=".75"/>${rows(-250, -30, 500, 8, 38)}${g.warn ? `<g id="stamp"><g transform="translate(110 196) rotate(-13)"><rect x="-170" y="-58" width="340" height="104" rx="12" fill="#f4efe2" opacity=".86" stroke="#b4432f" stroke-width="10"/><text y="18" text-anchor="middle" style="font:900 62px var(--display);fill:#b4432f">Warning</text></g></g>` : ""}</g></g></g>`;
      },
      draw: `const a=P('say',1.1),b=P('say',2.6),q=ease('out',a);O('ink',q);X('doc',{transform:'translate('+((1-ease('out',seg(t,0,1)))*760)+' 0)'});X('mark',{width:512*ease('inOut',seg(b,.35,.9))});const c=seg(b,.75,1),st=document.getElementById('stamp');if(st){st.style.opacity=String(Math.min(1,c*3));st.setAttribute('transform','translate(0 '+((1-c)*-26)+')');}`,
    },
    // The time of day: a dial and, next time, a whole day as a band with the hour on it. Morning and night only when the voice says which.
    gClock: {
      title: "The time", about: /(?!)/,
      actions: { at: act("", [800, 450, 1]) },
      svg: (d) => {
        const g = d.g ?? {}, h = Number(g.h), m = Number(g.m), known = g.part === "am" || g.part === "pm", h24 = known ? h % 12 + (g.part === "pm" ? 12 : 0) : h % 12;
        const night = known && (h24 < 6 || h24 >= 19), day = known && !night;
        const air = known ? `<rect width="${W}" height="${H}" fill="${night ? "#050d1c" : "#3f7fa6"}"/>${night ? Array.from({ length: 70 }, (_, i) => `<circle class="star" cx="${(i * 379) % 1600}" cy="${(i * 173) % 520}" r="${1.5 + i % 3}" fill="#f1eadb"/>`).join("") : ""}<circle id="orb" cx="1290" cy="230" r="${night ? 62 : 90}" fill="${night ? "#e8eef2" : "#ffd873"}"/><path d="M0 700L260 600 520 660 800 580 1100 670 1380 590 1600 650V900H0Z" fill="${night ? "#0a1a2a" : "#1d4660"}"/>` : dark;
        const show = `${g.value}${known ? (g.part === "am" ? " a.m." : " p.m.") : ""}`;
        if ((Number(d.visit) || 0) % 2 && known) {
          const at = 200 + (h24 * 60 + m) / 1440 * 1200;
          return `${air}<text id="num" x="800" y="400" text-anchor="middle" style="font:800 210px var(--display);fill:#fff">${e(g.value)}</text>${tag("lV", 800, 500, g.part === "am" ? "a.m." : "p.m.", "middle", C.amber)}
${Array.from({ length: 24 }, (_, i) => `<rect x="${200 + i * 50}" y="590" width="48" height="58" fill="${i < 6 || i >= 19 ? "#13233f" : i < 8 || i >= 17 ? "#c9784a" : "#8fd0e6"}"/>`).join("")}<g id="mark"><path d="M${at} 570V668" stroke="${C.red}" stroke-width="14"/><circle cx="${at}" cy="560" r="22" fill="${C.red}"/></g><g style="font:700 40px var(--text);fill:#f1eadb" text-anchor="middle"><text x="200" y="710">midnight</text><text x="800" y="710">noon</text><text x="1400" y="710">midnight</text></g>`;
        }
        return `${air}<circle cx="800" cy="400" r="262" fill="url(#steel)"/><circle cx="800" cy="400" r="236" fill="#0a1926"/>${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<text x="${800 + 190 * Math.sin(a)}" y="${400 - 190 * Math.cos(a) + 17}" text-anchor="middle" style="font:800 48px var(--text);fill:#f1eadb">${i || 12}</text>`; }).join("")}<path id="hh" d="M800 400V278" stroke="#f1eadb" stroke-width="20" stroke-linecap="round"/><path id="mm" d="M800 400V212" stroke="${C.amber}" stroke-width="11" stroke-linecap="round"/><path id="ss" d="M800 440V200" stroke="${C.red}" stroke-width="5" stroke-linecap="round"/><circle cx="800" cy="400" r="19" fill="#f1eadb"/>${tag("lV", 800, 708, show, "middle", C.amber)}`;
      },
      draw: `const a=P('at',Math.min(3,D.span*.55)),h=Number(D.g.h)%12,m=Number(D.g.m),total=(h*60+m)-(1-a)*180;X('mm',{transform:'rotate('+(total*6)+' 800 400)'});X('hh',{transform:'rotate('+(total*.5)+' 800 400)'});X('ss',{transform:'rotate('+(Math.floor(t)*6)+' 800 400)'});
X('mark',{transform:'translate('+(-(1-a)*300)+' 0)'});O('num',Math.min(1,a*2));X('orb',{cy:230+(1-a)*180-t*3});$$('.star').forEach((n,i)=>{n.style.opacity=String(.45+.45*Math.sin(t*2+i));});O('lV',ease('out',seg(a,.4,1)));`,
    },
    // How many people: they walk in as a crowd on the ground, near ones large; next time, a block of figures counting up.
    gPeople: {
      title: "How many", about: /(?!)/,
      actions: { count: act("", [800, 450, 1]) },
      svg: (d) => {
        const n = Number(d.g?.n) || 1, each = n <= 80 ? 1 : n <= 800 ? 10 : n <= 8000 ? 100 : n <= 80000 ? 1000 : 10000, k = Math.ceil(n / each);
        const man = (/** @type {string} */ fill) => `<ellipse cx="0" cy="4" rx="46" ry="10" fill="#000" opacity=".35"/><circle cx="0" cy="-165" r="21" fill="${fill}"/><path d="M-27 -140Q0 -150 27 -140L40 -74 26 -71 19 -112 18 0H3L0 -66 -3 0H-18L-19 -112 -26 -71 -40 -74Z" fill="${fill}"/>`;
        const note = each > 1 ? tag("lE", 800, 120, "1 figure = " + each.toLocaleString("en-US") + " people", "middle") : "";
        const value = `${tag("lV", 800, 708, d.g?.value, "middle", C.amber)}${note}`;
        if ((Number(d.visit) || 0) % 2) {
          const cols = k <= 5 ? k : Math.ceil(Math.sqrt(k * 2.6)), rows = Math.ceil(k / cols), s = Math.min(1200 / cols, 440 / rows, 420);
          return `${dark}${Array.from({ length: k }, (_, i) => `<g class="fg" data-i="${i}" transform="translate(${800 - cols * s / 2 + (i % cols + .5) * s} ${410 - rows * s / 2 + (Math.floor(i / cols) + 1) * s - s * .04}) scale(${s * .88 / 190})">${man(i % 7 === 3 ? C.amber : "#f1eadb")}</g>`).join("")}${value}`;
        }
        const rows = k <= 6 ? 1 : k <= 16 ? 2 : k <= 45 ? 3 : 4, per = Math.ceil(k / rows);
        const crowd = Array.from({ length: k }, (_, i) => { const row = Math.floor(i / per), near = rows === 1 ? 1 : row / (rows - 1), size = rows === 1 ? 2.2 : .85 + near * .95, here = Math.min(per, k - row * per), gap = Math.min(1240 / here, 130 * size), x = 800 + (i % per - (here - 1) / 2) * gap + (row % 2 ? 18 : -18) + ((i * 37) % 23 - 11), y = rows === 1 ? 640 : 420 + near * 245; return { i, x, y, size }; });
        return `${sky}<rect x="0" y="380" width="${W}" height="520" fill="#1b3448"/><path d="M0 380H1600" stroke="#c9d9e2" stroke-width="3" opacity=".5"/><g id="crowd">${crowd.map((p) => `<g class="fg" data-i="${p.i}" data-x="${p.x}" data-y="${p.y}" data-s="${p.size}" transform="translate(${p.x} ${p.y}) scale(${p.size})">${man(["#f1eadb", "#cfd8dd", "#e4c9a4", "#a9c3d2"][(p.i * 7) % 4])}</g>`).join("")}</g>${value}`;
      },
      draw: `const a=P('count',Math.min(3.6,D.span*.65)),all=$$('.fg');all.forEach((f,i)=>{const q=Math.max(0,Math.min(1,a*(all.length+2)-i)/1),x=Number(f.getAttribute('data-x'));f.style.opacity=String(a>0?q:0);if(x){const y=Number(f.getAttribute('data-y')),s=Number(f.getAttribute('data-s')),from=i%2?-140:140;f.setAttribute('transform','translate('+(x+(1-q)*from+Math.sin(t*1.3+i)*3)+' '+(y-Math.abs(Math.sin(t*9+i))*6*(1-q)-Math.abs(Math.sin(t*1.6+i*2))*2)+') scale('+s+')');}});O('lV',ease('out',seg(a,.4,1)));O('lE',ease('out',seg(a,.2,.6)));`,
    },
  };
};
