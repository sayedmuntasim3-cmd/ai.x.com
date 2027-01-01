// Cut-aways for render/explain-scenes.mjs of things people built that lost what held them: a cantilever bridge and its back pier, a wall
// still green under its own scaffold, a deck tied to a tower, a bridge arch plugged by wreckage, the blades of a blowout preventer.
// Same contract as there: `actions`, `svg`, `draw`; a thing shows only when it is said.

/** @param {{ W: number, H: number, C: any, label: (id: string, x: number, y: number, text: string, anchor?: string) => string }} kit */
export const builtScenes = ({ W, H, C, label }) => {
  const sky = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  const bar = (/** @type {string} */ d, w = 12) => `<path d="${d}" stroke="#26343f" stroke-width="${w + 6}" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" stroke="#a9bac5" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const person = (/** @type {number} */ x, /** @type {number} */ y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})" fill="#ffd27a"><circle cy="-66" r="10"/><path d="M-11 -52h22l4 28h-7l-2 24h-12l-2 -24h-7z"/></g>`;
  /** @type {Record<string, any>} */
  return {
    // A bridge that stands by balance: an arm over the water, a span behind it that a back pier holds down, and a ship where none should be.
    cantileverBridge: {
      title: "How the bridge stands", about: /\b(?:bridge|cantilever|piers?|spans?|arms?)\b/i, film: /\b(?:cantilever|anchor (?:spans?|piers?|arms?))\b/i,
      actions: {
        balance: { re: /\bcantilever\b[^.]{0,40}\bbalance\b|\b(?:works|stands|stays up) by balance\b|\bis a cantilever\b/i, say: "It stands by balance", focus: [800, 430, 1.0] },
        reach: { re: /\barms? (?:that )?(?:reach(?:es)?|stretch(?:es)?|hangs?) out\b|\barms? over the (?:water|channel|river)\b(?! will)/i, say: "One arm reaches over the water", focus: [960, 400, 1.35] },
        anchor: { re: /\banchor (?:span|arm|pier)s? (?:hold|keep)s?\b|\bholds? the (?:back|other) end down\b/i, say: "The back end is held down", focus: [1250, 430, 1.35] },
        without: { re: /\btake away the (?:support|pier|anchor)\b|\b(?:without|lose) (?:the|that) (?:anchor|back (?:pier|support))\b/i, neg: true, say: "Take that away and it tips", focus: [1080, 430, 1.1] },
        guarded: { re: /\bmain piers (?:had|have|were (?:protected|guarded) by)\b[^.]{0,20}\b(?:fenders?|barriers?|islands?|dolphins?)\b/i, say: "The main piers have guards", focus: [860, 480, 1.15] },
        bare: { re: /\banchor piers? had (?:none|no|nothing)\b|\bpiers? (?:without|with no) (?:any )?protection\b|\bunprotected (?:\w+ )?piers?\b/i, neg: true, say: "The back pier has none", focus: [1330, 540, 1.35] },
        thin: { re: /\bthinner than the main piers?\b/i, say: "And it is thinner", focus: [1250, 500, 1.2] },
        comes: { re: /\b(?:ship|vessel|freighter|tanker|barge)\b[^.]{0,40}\b(?:coming|heading|headed|moving|sailing) (?:into|up|toward|towards|through)\b/i, say: "A ship comes up the channel", focus: [800, 500, 1.15] },
        high: { re: /\bempty ship rides high\b|\b(?:ship|vessel) (?:was )?rid(?:es|ing) high\b|\bwind can push it\b/i, say: "Empty, it catches the wind", focus: [800, 480, 1.25] },
        storm: { re: /\bviolent storm\b|\brain was so heavy\b|\bsquall\b|\bcould not see the (?:front|bow)\b/i, neg: true, say: "The storm hides everything", focus: [840, 500, 1.1] },
        drift: { re: /\b(?:pushed|blew|carried|swept) the (?:ship|vessel|freighter|tanker|barge) (?:\w+ )?(?:out of|off|outside)\b|\b(?:ship|vessel) (?:left|was outside) the channel\b/i, say: "It is pushed off the channel", focus: [1080, 490, 1.12] },
        late: { re: /\b(?:engines?|ship)\b[^.]{0,20}\bfull reverse\b|\bordered the anchors? dropped\b|\bdoes not stop quickly\b/i, say: "It is too late to stop", focus: [1100, 500, 1.15] },
        brush: { re: /\b(?:brushed|grazed|scraped|sideswiped) (?:a|the|one) (?:\w+ )?pier\b/i, say: "It brushes a main pier", focus: [1150, 520, 1.3] },
        strike: { re: /\b(?:struck|hit|rammed) (?:the|an?|one) (?:anchor|back|side|unprotected|support) (?:pier|column)\b/i, fail: true, say: "It strikes the back pier", focus: [1390, 520, 1.4] },
        column: { re: /\b(?:column|anchor pier|pier) (?:broke|snapped|gave way|collapsed|crumbled)\b|\bwith the anchor pier gone\b/i, fail: true, say: "The pier breaks", focus: [1390, 500, 1.25] },
        lifts: { re: /\bbalance was (?:gone|lost)\b|\banchor span (?:lifted|rose|tore)\b/i, fail: true, say: "The balance is gone", focus: [1180, 400, 1.15] },
        falls: { re: /\b(?:long arm|arm|middle span|cent(?:er|re) span|main span|spans?) (?:then )?(?:fell|dropped|collapsed|came down|went down)\b/i, fail: true, say: "The spans fall in turn", focus: [1060, 470, 1.0] },
      },
      svg: () => {
        // One half of the bridge, drawn once: arm towards the middle, back span towards the shore, both on the main pier at x = 0.
        const top = (/** @type {number} */ x) => (x < 0 ? 330 - 150 * (1 + x / 170) : 330 - 150 * (1 - x / 350)) - (x === 0 ? 0 : 14);
        const web = (/** @type {number[]} */ xs) => { let d = `M${xs[0]} 330L${xs[0]} ${top(xs[0])}`; xs.slice(1).forEach((x, i) => { d += i % 2 ? `M${xs[i]} ${top(xs[i])}L${x} 330L${x} ${top(x)}` : `M${xs[i]} 330L${x} ${top(x)}L${x} 330`; }); return d; };
        const chord = (/** @type {number[]} */ xs) => `M${xs.map((x) => `${x} ${top(x)}`).join("L")}`;
        const A = [0, -57, -113, -170], B = [0, 70, 140, 210, 280, 350];
        const part = (/** @type {number[]} */ xs) => `<g transform="translate(22 -18)" opacity=".65">${bar(web(xs), 6)}${bar(chord(xs), 12)}</g>
<path d="M${xs[0]} 322l22 -18H${xs[xs.length-1]+22}l-22 18Z" fill="url(#steel)"/>
${xs.map(x=>`<path d="M${x} ${top(x)}l22 -18" stroke="#778e9d" stroke-width="6"/>`).join("")}
${bar(web(xs), 7)}${bar(chord(xs), 13)}<path d="M${xs[0]} 330H${xs[xs.length - 1]}" stroke="#26343f" stroke-width="30"/><path d="M${xs[0]} 330H${xs[xs.length - 1]}" stroke="#c3d0d8" stroke-width="20"/>`;
        const pier = (/** @type {number} */ x, /** @type {number} */ w, /** @type {string} */ id) => `<g id="${id}"><path d="M${x+w/2} 372l22 -18v318l-22 18Z" fill="#536a79"/><path d="M${x-w/2-12} 346l22 -18h${w+24}l-22 18Z" fill="url(#steel)"/><path d="M${x - w / 2 - 12} 346H${x + w / 2 + 12}V372H${x + w / 2}V690H${x - w / 2}V372H${x - w / 2 - 12}Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="4"/></g>`;
        const base = (/** @type {number} */ x, /** @type {number} */ w) => `<path d="M${x - w / 2} 690H${x + w / 2}V800H${x - w / 2}Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="4"/>`;
        return `${sky}<path d="M0 560L200 520 420 548 700 515 1000 552 1300 518 1600 545V640H0Z" fill="#16384f" opacity=".7"/><rect y="610" width="${W}" height="290" fill="url(#water)"/><g id="wv" stroke="#d6f6ff" stroke-width="4" opacity=".3"/>
<g id="ship"><path d="M-62 -214V-318H62V-214Z" fill="#eef2f0" stroke="#1c2730" stroke-width="4"/><path d="M-50 -300H50V-278H-50ZM-50 -262H50V-246H-50Z" fill="#2b4658"/><path d="M0 -318V-372M-26 -352H26" stroke="#e8eeec" stroke-width="7"/><path d="M-128 -206Q0 -262 128 -206Q118 -70 74 0H-74Q-118 -70 -128 -206Z" fill="#26343f" stroke="#0d1720" stroke-width="5"/><path d="M-101 -70H101Q92 -28 74 0H-74Q-92 -28 -101 -70Z" fill="#a33a30"/><path d="M0 -236V0" stroke="#5d7282" stroke-width="5"/><path d="M-66 -168l16 0 -8 26zM66 -168l-16 0 8 26z" fill="#93a5b1"/><path id="bowW" d="M-122 2Q0 34 122 2" stroke="#e6fbff" stroke-width="12" fill="none" stroke-linecap="round"/></g>
<path d="M-20 330H170M1430 330H1620" stroke="#26343f" stroke-width="30"/><path d="M-20 330H170M1430 330H1620" stroke="#c3d0d8" stroke-width="20"/>${pier(40, 26, "")}${pier(1560, 26, "")}
${base(170, 92)}${base(520, 170)}${base(1080, 170)}${base(1430, 92)}${pier(170, 40, "")}${pier(520, 92, "")}${pier(1080, 92, "")}${pier(1430, 40, "bp")}<path id="stub" d="M1410 690V632l13 -14 9 11 8 -17 10 12V690Z" fill="url(#conc)" stroke="${C.red}" stroke-width="5"/>
<g transform="translate(520 0) scale(-1 1)">${part(A)}${part(B)}</g><g id="sus"><path d="M690 330H910" stroke="#26343f" stroke-width="30"/><path d="M690 330H910" stroke="#c3d0d8" stroke-width="20"/>${bar("M690 316L745 282 800 316 855 282 910 316M745 282H855", 7)}</g>
<g id="arm"><g transform="translate(1080 0)">${part(A)}</g></g><g id="anc"><g transform="translate(1080 0)">${part(B)}</g></g>
<g id="hi" fill="none" stroke="${C.amber}" stroke-width="9" stroke-linejoin="round"><path d="M910 352H1430M1080 352L1046 410H1114Z"/></g><g id="gh" fill="none" stroke="${C.red}" stroke-width="8" stroke-dasharray="20 14"><path d="M910 330L1080 180 1430 330Z"/></g>
<g id="aR" stroke="${C.amber}" stroke-width="18"><path d="M925 372V470" marker-end="url(#tipA)"/></g><g id="aA" stroke="${C.amber}" stroke-width="18"><path d="M1380 372V470" marker-end="url(#tipA)"/></g>
<rect y="716" width="${W}" height="184" fill="url(#water)" opacity=".93"/><g id="gd" fill="none" stroke="${C.amber}" stroke-width="10">${[520, 1080].map((x) => `<path d="M${x - 118} 690V770M${x + 118} 690V770M${x - 130} 700H${x + 130}" /><path d="M${x - 130} 724H${x + 130}" stroke-dasharray="20 12"/>`).join("")}</g><path id="no" d="M1372 640a62 20 0 1 0 116 0a62 20 0 1 0 -116 0" fill="none" stroke="${C.red}" stroke-width="8" stroke-dasharray="17 12"/>
<g id="wd" stroke="#dff8ff" stroke-width="14">${[0, 46, 92].map((y) => `<path d="M0 ${y}H120" marker-end="url(#tipW)"/>`).join("")}</g><g id="chn" stroke="#f2fdff" stroke-width="9" stroke-linecap="round"/><g id="buoy">${[655, 945].map((x) => `<path d="M${x - 15} 738l7 -46h16l7 46z" fill="${C.red}" stroke="#fff" stroke-width="3"/>`).join("")}</g><g id="hit" stroke="#ffe9a8" stroke-width="11" stroke-linecap="round"/><g id="spl" fill="#dff8ff"/><rect id="dark" width="${W}" height="${H}" fill="#0a1a28"/><g id="rain" stroke="#bfe8f7" stroke-width="4"/>
${label("lC", 800, 560, "Shipping channel", "middle")}${label("lM", 1080, 520, "Main pier", "middle")}${label("lA", 1430, 520, "Back pier", "middle")}${label("lS", 1290, 205, "Anchor span")}`; },
      draw: `
const co=P('comes',5),dr=P('drift',5),br=P('brush',1.6),st=G('strike')?0:P('strike',1),hw0=P('high',1),la=P('late',2),sh0=Math.max(co,hw0,la,P('storm',2)*.8,dr,br,st),no=G('column')?0:P('column',1.6),li=G('lifts')?0:P('lifts',2.4),fa=G('falls')?0:P('falls',4),f2=fa*fa;
const near=Math.max(.52*co,.56*P('high',2),.84*la,.62*P('storm',4),.8*dr,.86*br,st),sx=mix(mix(mix(800,1120,Math.max(dr,la)),1215,br),1408,st),sc=mix(.34,1,near);
X('ship',{transform:'translate('+sx+' '+(mix(636,722,near)+3*Math.sin(t*1.4))+') scale('+sc+') rotate('+(1.2*Math.sin(t*.9)+5*dr*(1-st))+')'});O('ship',sh0>0?Math.min(1,sh0*5):0);
let w='';for(let i=0;i<26;i++){const q=(i*.618)%1,y=625+q*260;w+='<path d="M'+(((i*173+t*(12+30*q))%1700)-60)+' '+y+'h'+(30+70*q)+'"/>';}document.getElementById('wv').innerHTML=w;
O('wd',Math.max(hw0*(1-P('storm',.6)),dr*(1-Math.max(br,st,la))));X('wd',{transform:'translate('+(sx-190-130*sc+10*Math.sin(t*4))+' '+(mix(636,722,near)-210*sc)+')'});let cn='';if(la>0&&!(st>0))for(let i=0;i<18;i++){const q=(t*1.1+i*.618)%1,s=i%2?1:-1;cn+='<path d="M'+(sx+s*(50+q*130)*sc)+' '+(mix(636,722,near)+4-(i%4)*6)+'h'+(s*34)+'" opacity="'+(la*(1-q)).toFixed(2)+'"/>';}document.getElementById('chn').innerHTML=cn;
const up=-6.5*li;X('bp',{transform:'translate('+(no*64)+' '+(no*no*330)+') rotate('+(no*46)+' 1430 690)'});O('bp',1-Math.max(0,no-.8)*5);O('stub',no>.1?1:0);
const a1=Math.min(1,f2*1.5);X('anc',{transform:'translate(0 '+(a1*230)+') rotate('+(up*(1-a1)+31*a1)+' 1080 330)'});
const a2=Math.max(0,Math.min(1,f2*1.45-.2));X('arm',{transform:'translate(0 '+(a2*300)+') rotate('+(up*(1-a2)-50*a2)+' 1080 330)'});
const a3=Math.max(0,Math.min(1,f2*1.5-.4));X('sus',{transform:'translate(0 '+(a3*370)+') rotate('+(5*li*(1-a3)+24*a3)+' 690 330)'});
const ok=(1-Math.max(no,li,fa))*(1-Math.max(P('guarded',.6),P('bare',.6),P('thin',.6))),ba=P('balance',1.6);O('hi',Math.max(ba,P('reach',1)*.8,P('anchor',1)*.8)*ok*(1-sh0));const k=8*Math.sin(t*3.2);O('aR',Math.max(P('reach',1),P('without',.5))*ok*(1-sh0));X('aR',{transform:'translate(0 '+k+')'});O('aA',P('anchor',1)*(1-P('without',.6))*ok*(1-sh0));X('aA',{transform:'translate(0 '+k+')'});
const wo=P('without',2.2);O('gh',wo*ok*(1-sh0));X('gh',{transform:'rotate('+(-13*wo)+' 1080 330)'});
O('gd',P('guarded',1.2));O('no',P('bare',1)*(1-st)*(.7+.3*Math.sin(t*4)));
O('lC',Math.max(P('reach',1),co)*(1-Math.max(P('guarded',.6),P('bare',.6),Math.min(1,co*3),dr,st)));O('lM',Math.max(P('balance',1),P('guarded',1))*(1-Math.max(Math.min(1,sh0*4),no)));O('lA',Math.max(P('anchor',1),P('bare',1),P('thin',1),dr)*(1-Math.max(st,no)));O('lS',Math.max(P('anchor',1),0)*ok*(1-Math.min(1,sh0*4)));
const so=P('storm',1.5)*(1-.75*Math.max(P('brush',1),st));O('dark',so*.42);let r='';if(so>0)for(let i=0;i<70;i++){const q=(t*1.5+i*.618)%1,x=(i*97.3)%1750;r+='<path d="M'+(x-q*190)+' '+(q*960-40)+'l-15 54" opacity="'+(so*.65).toFixed(2)+'"/>';}document.getElementById('rain').innerHTML=r;
let h='';const hq=cue('strike')&&st>0?Math.min(1,(t-cue('strike').at)/1.3):0;if(hq>0&&hq<1)for(let i=0;i<12;i++){const a=i*.52,d=36+120*hq;h+='<path d="M'+(1428+Math.cos(a)*d)+' '+(580+Math.sin(a)*d)+'l'+(Math.cos(a)*32)+' '+(Math.sin(a)*32)+'" opacity="'+(1-hq).toFixed(2)+'"/>';}document.getElementById('hit').innerHTML=h;
let s='';if(a1>.55)for(let i=0;i<34;i++){const q=(t*.55+i*.618)%1,x=760+(i*173.3)%640,y=716-Math.sin(q*3.14)*(50+i%5*26);s+='<circle cx="'+x+'" cy="'+y+'" r="'+(4+i%4*3)+'" opacity="'+(.8*(1-q)*Math.min(1,(a1-.55)*3)).toFixed(2)+'"/>';}document.getElementById('spl').innerHTML=s;`,
    },
    // A concrete shell that climbs one ring a day and carries its own scaffold: strength has to come before the load.
    greenConcrete: {
      title: "The newest ring", about: /\b(?:concrete|ring|lift|scaffold|tower|wall|formwork|forms)\b/i, film: /\b(?:fresh|green|new|wet) concrete\b|\bnewest ring\b|\bconcrete\b[^.]{0,40}\b(?:one|a) day old\b|\bcooling tower\b/i,
      actions: {
        shell: { re: /\bthin concrete shell\b|\bshell curves\b/i, say: "A thin concrete shell", focus: [640, 450, 1.0] },
        rings: { re: /\bbuilt it in rings\b|\bin rings\b|\beach ring was\b|\bone ring a day\b|\bring by ring\b/i, say: "It goes up ring by ring", focus: [480, 500, 1.2] },
        hang: { re: /\bhung it on the (?:tower|wall)\b|\bhung (?:on|from) the (?:newest|top|last|fresh) (?:ring|lift|concrete)\b|\bscaffold was (?:bolted|attached|fixed) to\b|\bbolted it higher\b/i, say: "The scaffold hangs on the top ring", focus: [1180, 430, 1.35] },
        jack: { re: /\bjack(?:ed)? the (?:scaffold|forms|platform)\b|\bscaffold (?:was )?(?:jacked|raised|climbed)\b/i, say: "The scaffold is jacked up", focus: [1180, 400, 1.25] },
        pour: { re: /\bpoured the next (?:ring|lift|floor|section)\b|\b(?:first|next) bucket of concrete\b|\bbegan (?:to pour|pouring)\b/i, say: "Concrete goes up for the next ring", focus: [1180, 300, 1.4] },
        weight: { re: /\bcarried the men\b|\bcarr(?:y|ied|ies) the (?:men|workers), the (?:forms|steel)\b|\ball of that weight\b/i, say: "All this weight pulls on it", focus: [1180, 430, 1.25] },
        green: { re: /\b(?:is|was) not (?:yet )?strong(?: yet| enough)?\b|\bfresh concrete looks\b|\bhad not (?:yet )?(?:gained|reached) (?:its |enough |full )?strength\b|\bconcrete was still (?:green|weak|fresh)\b/i, neg: true, say: "It looks solid, but it is weak", focus: [1100, 400, 1.5] },
        cure: { re: /\b(?:cement|concrete) and water (?:have to|must|need to)?\s?react\b|\breaction takes time\b|\bconcrete (?:needs time|gains strength|hardens slowly)\b/i, say: "Strength needs time", focus: [900, 520, 1.45] },
        cool: { re: /\b(?:cool|cold) weather (?:it takes longer|slows)\b|\bcold slows\b|\bin (?:cool|cold) weather\b/i, say: "Cold slows it down", focus: [900, 520, 1.45] },
        measured: { re: /\bestimated the strength\b|\btested samples of (?:the same )?concrete\b|\bstrength of the (?:ring|wall|concrete)\b[^.]{0,40}\bpounds\b/i, say: "Its strength is measured", focus: [900, 520, 1.45] },
        equal: { re: /\bload was (?:equal to|greater than|more than)\b|\bload\b[^.]{0,30}\b(?:equal|exceeded|passed)\b[^.]{0,20}\bstrength\b|\bload came before the strength\b/i, say: "The load passes the strength", focus: [940, 520, 1.3] },
        cracks: { re: /\bloud crack\b|\bcable went slack\b|\bconcrete (?:began to crack|cracked)\b/i, fail: true, say: "The ring cracks", focus: [1180, 400, 1.6] },
        peels: { re: /\bring\b[^.]{0,24}\b(?:broke away|tore away|gave way|broke off)\b|\bframes? began to fall\b/i, fail: true, say: "It breaks away from the wall", focus: [1140, 430, 1.25] },
        runs: { re: /\bbreak ran around\b|\b(?:collapse|break|failure) (?:spread|ran) (?:around|in both)\b|\bin two directions at once\b/i, fail: true, say: "The break runs both ways", focus: [500, 480, 1.25] },
        falls: { re: /\bpeeled off\b|\bscaffold (?:went down|fell|collapsed|came down)\b/i, fail: true, say: "Ring and scaffold fall", focus: [800, 450, 1.0] },
      },
      svg: () => {
        const r = (/** @type {number} */ y) => 130 * Math.sqrt(1 + ((y - 300) / 230) ** 2), side = (/** @type {number} */ a, /** @type {number} */ b, s = 1) => Array.from({ length: 21 }, (_, i) => { const y = a + (b - a) * i / 20; return `${(380 + s * r(y)).toFixed(1)} ${y.toFixed(1)}`; });
        const shape = (/** @type {number} */ a, /** @type {number} */ b) => `M${side(a, b).join("L")}L${side(b, a, -1).join("L")}Z`;
        const seg = Array.from({ length: 12 }, (_, i) => { const y = 430, q = (i - 6) / 6, x0 = 380 + r(y) * Math.sin(q * Math.PI / 2), x1 = 380 + r(y) * Math.sin((q + 1 / 6) * Math.PI / 2); return `<g class="sg" data-i="${i}"><path d="M${x0.toFixed(1)} 430H${x1.toFixed(1)}V462H${x0.toFixed(1)}Z" fill="#7d8c93" stroke="#e8eeec" stroke-width="2"/><path d="M${x0.toFixed(1)} 418V490M${x0.toFixed(1)} 446H${x1.toFixed(1)}M${x0.toFixed(1)} 474H${x1.toFixed(1)}" stroke="#d9a441" stroke-width="5"/></g>`; }).join("");
        const plat = (/** @type {number} */ a, /** @type {number} */ b) => [330, 430, 530, 630].map((y) => `<path d="M${a} ${y}H${b}V${y + 13}H${a}Z" fill="#c98f3a" stroke="#2b1f08" stroke-width="3"/>`).join("") + `<path d="M${a + 6} 250V640M${b - 6} 250V640" stroke="#8fa3b1" stroke-width="8"/>`;
        return `${sky}<rect y="800" width="${W}" height="100" fill="url(#strata)"/><path d="M0 800H1600" stroke="#b0916f" stroke-width="5"/>
<path id="ghost" d="${shape(110, 800)}" fill="none" stroke="${C.ink}" stroke-width="4" stroke-dasharray="14 12" opacity=".5"/><path d="${shape(462, 800)}" fill="url(#conc)"/><path d="${shape(462, 800)}" fill="none" stroke="#e8eeec" stroke-width="4"/><g id="rl" stroke="#5f6d74" stroke-width="3">${Array.from({ length: 10 }, (_, i) => { const y = 494 + i * 32; return `<path d="M${380 - r(y)} ${y}H${380 + r(y)}"/>`; }).join("")}</g><g id="segs">${seg}</g>
<path id="zoom" d="M540 430L960 210M540 470L960 690" stroke="${C.amber}" stroke-width="3" stroke-dasharray="12 10" opacity=".55"/>
${[[522, "#aab5b9"], [614, "#a4b0b5"], [706, "#9eabb1"]].map(([y]) => `<path d="M1125 ${y}H1235V${Number(y) + 92}H1125Z" fill="url(#conc)" stroke="#eef3f1" stroke-width="4"/><path d="M1125 ${y}H1235V${Number(y) + 92}H1125Z" fill="url(#aggr)"/>`).join("")}<path d="M1125 430H1235V522H1125Z" fill="url(#conc)" stroke="#eef3f1" stroke-width="4"/>
<g id="next"><path d="M1125 244H1235V338H1125Z" fill="none" stroke="#d9a441" stroke-width="6"/><path id="wet" fill="#5d6a70"/></g><g id="rig"><g id="topR"><path d="M1125 338H1235V430H1125Z" fill="#76858c" stroke="#eef3f1" stroke-width="4"/><path d="M1125 338H1235V430H1125Z" fill="url(#aggr)"/><path id="glow" d="M1125 338H1235V430H1125Z" fill="${C.amber}"/></g>
<g id="scaf">${plat(970, 1106)}${plat(1254, 1390)}<path d="M1106 226V560M1254 226V560M1094 226H1266" stroke="#26343f" stroke-width="20" fill="none"/><path d="M1106 226V560M1254 226V560M1094 226H1266" stroke="#dbe5ea" stroke-width="12" fill="none"/><path d="M1096 384H1264" stroke="#26343f" stroke-width="18"/><path d="M1090 384H1270" stroke="${C.red}" stroke-width="9"/>${person(1030, 330)}${person(1320, 430)}${person(1040, 530)}${person(1325, 330)}</g>
<g id="ld" stroke="${C.amber}" stroke-width="17"><path d="M1000 655V735" marker-end="url(#tipA)"/><path d="M1360 655V735" marker-end="url(#tipA)"/></g></g>
<g id="bk" fill="none" stroke="${C.red}" stroke-width="9" stroke-linejoin="round"><path class="k" pathLength="1" d="M1235 424l-24 -12 -20 15 -24 -14 -18 13 -24 -10"/><path class="k" pathLength="1" d="M1180 384l-14 22 12 14 -10 12"/></g>
<g id="bkt"><path d="M1180 -60V92" stroke="#dbe5ea" stroke-width="6"/><path d="M1138 92H1222L1206 168H1154Z" fill="url(#steel)" stroke="#26343f" stroke-width="5"/></g>
<g id="bars"><path d="M712 360H782V730H712ZM850 360H920V730H850Z" fill="#0d2233" stroke="#8fa3b1" stroke-width="4"/><path id="bS"/><path id="bL" fill="${C.amber}"/><path id="mark" stroke="#fff" stroke-width="5" stroke-dasharray="12 8"/></g>
${label("lS", 747, 338, "Strength", "middle")}${label("lD", 885, 338, "Load", "middle")}${label("lN", 1405, 398, "Newest ring")}${label("lF", 570, 190, "Finished shape")}`; },
      draw: `
const ja=P('jack',4.5),pk=Math.max(P('peels',2.4),0),fa=P('falls',2.6),ru=P('runs',5.5),ck=Math.max(P('cracks',1.2),pk),dn=Math.max(pk*.35,fa);
const up=cue('jack')?92*(1-ja):0;X('scaf',{transform:'translate(0 '+up+')'});X('rig',{transform:'translate('+(-dn*dn*210-24*pk)+' '+(dn*dn*520+12*pk)+') rotate('+(-13*pk-44*dn*dn)+' 1125 430)'});O('rig',1-Math.max(0,fa-.85)*5);
O('ghost',Math.max(P('shell',1.5),P('rings',1))*.6);O('lF',P('shell',1)*(1-P('rings',1)));
const ri=cue('rings')?P('rings',5):1;[...document.querySelectorAll('#rl path')].forEach((e,i)=>{e.style.opacity=String(.45+.55*Math.max(0,1-Math.abs((1-((t*.35)%1))*10-i)/1.6)*(cue('rings')&&ri>0?1:0));});
const po=P('pour',3.5);O('next',Math.max(P('pour',.8),P('jack',3))*(1-pk)*(1-fa));X('wet',{d:'M1129 '+mix(336,262,po)+'H1231V336H1129Z'});O('wet',po>0?1:0);X('bkt',{transform:'translate('+(6*Math.sin(t*1.1))+' '+mix(-190,0,P('pour',1.4))+')'});O('bkt',P('pour',.4)*(1-ck));
const wg=Math.max(P('weight',1.2),P('hang',1)*.9,P('equal',1));O('ld',wg*(1-pk));X('ld',{transform:'translate(0 '+(7*Math.sin(t*3.2)+up)+')'});O('glow',Math.max(P('hang',1),P('green',1),P('weight',1))*(.3+.14*Math.sin(t*3.5))*(1-ck));
const show=Math.max(P('cure',1),P('cool',1),P('measured',1),P('equal',1))*(1-Math.max(ck,fa));O('bars',show);O('lS',show);O('lD',Math.max(P('equal',1),P('weight',1)*show)*(1-Math.max(ck,fa)));
const sv=.16+.34*P('cure',9)*(1-.35*P('cool',2)),s1=P('measured',1)>0||P('equal',1)>0?Math.min(sv,.34):sv,lv=Math.max(.24*P('weight',2)*show,.46*P('equal',2.6));X('bS',{d:'M716 '+(726-360*s1)+'H778V726H716Z',fill:P('cool',1)>.5?'#7fb7e6':lv>s1?'${C.red}':'#6fcf97'});X('bL',{d:'M854 '+(726-360*lv)+'H916V726H854Z'});X('mark',{d:'M700 '+(726-360*s1)+'H932'});O('mark',Math.max(P('measured',1),P('equal',1)));
O('lN',Math.max(P('hang',1),P('green',1),P('weight',1))*(1-Math.max(ck,fa,show)));
document.querySelectorAll('.k').forEach((e)=>{e.style.strokeDasharray='1';e.style.strokeDashoffset=String(1-ck);});O('bk',ck>0?1-Math.max(pk*.9,fa):0);
document.querySelectorAll('.sg').forEach((e)=>{const i=+e.dataset.i,d=Math.abs(i-5.5)/6,q=Math.max(0,Math.min(1,Math.max(ru,fa)*1.9-d*1.1)),y=q*q*300;e.setAttribute('transform','translate('+((5.5-i)*9*q)+' '+y+') rotate('+((i-5.5)*7*q)+' 380 446)');e.style.opacity=String(1-Math.max(0,q-.75)*3.4);});`,
    },
    // A flat deck on columns tied to a tower: when the deck goes, it does not go alone.
    deckTower: {
      title: "The deck and the tower", about: /\b(?:deck|tower|columns?|building|slab)\b/i, film: /\b(?:pool|plaza|parking) deck\b/i,
      actions: {
        slab: { re: /\bbig (?:flat )?concrete slab\b|\bflat concrete slab,? held up\b/i, say: "A flat slab", focus: [560, 480, 1.3] },
        garage: { re: /\bforest of columns\b|\bheld up by columns\b/i, say: "Columns in the garage hold it", focus: [560, 620, 1.35] },
        tied: { re: /\bdeck and the tower were (?:connected|tied|joined)\b|\bdeck was (?:still )?tied to the tower\b/i, say: "The deck is tied to the tower", focus: [960, 500, 1.6] },
        pool: { re: /\bpool, full of water\b|\bwater is heavy\b/i, say: "A pool full of water", focus: [420, 440, 1.5] },
        planters: { re: /\bplanters?\b[^.]{0,30}\bsoil\b|\bso is soil\b|\bsoil (?:and|for) (?:the )?(?:plants|trees|palms)\b/i, say: "Soil and trees", focus: [720, 440, 1.5] },
        more: { re: /\badd(?:ed|ing)? (?:to that load|weight)\b|\bdid add weight\b|\badditions to the (?:pool )?deck\b/i, say: "More weight over the years", focus: [640, 440, 1.25] },
        joints: { re: /\bconnections between (?:the )?columns\b[^.]{0,50}\bfailed\b|\b(?:two|some) connections\b[^.]{0,40}\bfailed\b/i, fail: true, say: "Two connections fail", focus: [520, 540, 1.6] },
        spread: { re: /\bcracks (?:grew|spread)\b|\bloads?\b[^.]{0,60}\b(?:did not disappear|moved to|shifted to|went to)\b/i, neg: true, say: "Their load moves to the next", focus: [620, 520, 1.3] },
        deckFalls: { re: /\bdeck (?:came down|fell|had fallen|collapsed|had collapsed|dropped)\b/i, fail: true, say: "The deck comes down", focus: [620, 560, 1.15] },
        pulls: { re: /\bfalling deck (?:pulls|pulled|did not fall alone)\b|\bdeck\b[^.]{0,30}\bpulled on\b/i, neg: true, fail: true, say: "It pulls on the tower", focus: [980, 540, 1.4] },
        core: { re: /\bcolumns in the (?:middle|cent(?:er|re)|core) of the (?:tower|building)\b|\bonce those columns went\b|\bcolumns near the edge of the (?:tower|building)\b/i, fail: true, say: "The tower's columns give way", focus: [1180, 620, 1.3] },
        falls: { re: /\b(?:tower|building) (?:came down|collapsed|fell)\b/i, fail: true, say: "The tower comes down", focus: [900, 450, 1.0] },
      },
      svg: () => {
        const cols = [140, 330, 520, 710];
        const floors = (/** @type {number[]} */ xs, /** @type {string} */ id) => `<g id="${id}">${Array.from({ length: 7 }, (_, i) => `<path d="M${xs[0]} ${118 + i * 62}H${xs[1]}V${130 + i * 62}H${xs[0]}Z" fill="#c9d2d5" stroke="#26343f" stroke-width="3"/>${[0, 1, 2].map((k) => { const x = xs[0] + 22 + k * ((xs[1] - xs[0] - 60) / 2.4), y = 136 + i * 62; return i < 6 ? `<path d="M${x} ${y}h34v32h-34z" fill="${(i * 3 + k) % 4 ? "#2c4b60" : "#ffd98a"}"/>` : ""; }).join("")}`).join("")}<path d="M${xs[0] + 8} 130V500M${xs[1] - 8} 130V500" stroke="#dfe6e6" stroke-width="13"/></g>`;
        return `${sky}<path d="M0 540H1600V900H0Z" fill="#101c27"/><path d="M-20 820H1620V900H-20Z" fill="url(#strata)"/><path d="M0 820H1600" stroke="#b0916f" stroke-width="5"/><g opacity=".5" fill="#2c4459">${[200, 400, 590].map((x) => `<path d="M${x} 806q9 -34 40 -35h48q28 2 42 34l20 6v16h-150z"/>`).join("")}</g>
${floors([1000, 1190], "t1")}${floors([1190, 1380], "t2")}${floors([1380, 1580], "t3")}<g id="c5"><path d="M992 518H1030V820H992Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/></g><g id="c6"><path d="M1174 518H1212V820H1174Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/></g><g id="c7"><path d="M1364 518H1402V820H1364Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/></g><path d="M1550 518H1588V820H1550Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/><path id="t0" d="M1000 500H1600V524H1000Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/>
${cols.map((x, i) => `<path id="k${i}" d="M${x - 19} 560H${x + 19}V820H${x - 19}Z" fill="url(#conc)" stroke="#e8eeec" stroke-width="3"/>`).join("")}
<g id="dkA"><path d="M40 524H520V560H40Z" fill="url(#conc)" stroke="#eef3f1" stroke-width="4"/><g id="pl"><path d="M180 452H470V524H180Z" fill="#dfe6e6" stroke="#26343f" stroke-width="3"/><path d="M194 462H456V514H194Z" fill="url(#water)"/></g></g><g id="dkB"><path d="M520 524H1000V560H520Z" fill="url(#conc)" stroke="#eef3f1" stroke-width="4"/><g id="pt">${[610, 790].map((x) => `<path d="M${x - 55} 484H${x + 55}L${x + 44} 524H${x - 44}Z" fill="#8a6a46" stroke="#e7d3ae" stroke-width="3"/><path d="M${x} 484V390M${x} 392q-44 -18 -62 14M${x} 392q44 -18 62 14M${x} 390q-20 -44 -50 -40M${x} 390q20 -44 50 -40" stroke="#5fae6b" stroke-width="10" fill="none" stroke-linecap="round"/>`).join("")}</g><path id="tie" d="M905 542H1016" stroke="${C.amber}" stroke-width="13" stroke-linecap="round"/></g>
<g id="ad" fill="#b9a07a" stroke="#26343f" stroke-width="3"><path d="M480 500H560V524H480ZM860 500H950V524H860Z"/></g><g id="ar" stroke="${C.amber}" stroke-width="16">${[330, 520, 710, 860].map((x) => `<path d="M${x} 370V432" marker-end="url(#tipA)"/>`).join("")}</g><g id="ba" fill="none" stroke="${C.red}" stroke-width="9">${[330, 520].map((x) => `<path d="M${x - 46} 566l22 -20 16 12 16 -18 18 16 20 -14"/><circle cx="${x}" cy="552" r="56"/>`).join("")}</g>
<g id="mv" stroke="${C.red}" stroke-width="14"><path d="M560 640H668" marker-end="url(#tipR)"/><path d="M290 640H182" marker-end="url(#tipR)"/></g><g id="pu" stroke="${C.red}" stroke-width="17"><path d="M985 590L880 670" marker-end="url(#tipR)"/></g><g id="du" fill="#b9c2c4"/>
${label("lD", 190, 436, "Pool deck")}${label("lT", 1290, 92, "Tower", "middle")}${label("lG", 620, 780, "Garage", "middle")}`; },
      draw: `
const df=P('deckFalls',2.4),pl=Math.max(P('pulls',2),0),co=Math.max(P('core',2),0),fa=P('falls',3.6),d=Math.max(df,pl>0?1:0,co>0?1:0,fa>0?1:0),jo=P('joints',1.2),sg=Math.max(jo*.06,P('spread',3)*.1);
const a=Math.max(sg,d*d);X('dkA',{transform:'translate(0 '+(a*190)+') rotate('+(a*9*(1-d)+7*d)+' 40 540)'});X('dkB',{transform:'translate(0 '+(d*d*190)+') rotate('+(-a*7)+' 1000 540)'});
for(let i=0;i<4;i++){const q=Math.max(0,d*1.1-(i%3)*.1);X('k'+i,{transform:i===0?'':'rotate('+(q*q*(i%2?24:-20))+' '+[140,330,520,710][i]+' 820)'});}
O('pl',Math.max(P('pool',1),.35)*(1-d*.6));O('pt',Math.max(P('planters',1),.35)*(1-d*.6));O('ad',P('more',1.4)*(1-d));O('ar',Math.max(P('more',1),P('pool',1)*.8,P('planters',1)*.8)*(1-Math.max(jo,d)));X('ar',{transform:'translate(0 '+(7*Math.sin(t*3.2))+')'});
O('tie',Math.max(P('tied',1),P('pulls',.6))*(.75+.25*Math.sin(t*4)));O('ba',jo*(1-d));O('mv',P('spread',1)*(1-d));O('pu',pl*(1-fa));X('pu',{transform:'translate('+(-7*Math.sin(t*4))+' '+(5*Math.sin(t*4))+')'});
const lean=pl*(1-fa)*1.2,c6=Math.max(co,fa);X('c5',{transform:'rotate('+(-16*c6)+' 1011 820)'});O('c5',1-c6*.5);X('c6',{transform:'translate(0 '+(60*c6)+') rotate('+(13*c6)+' 1193 820)'});O('c6',1-c6*.7);
const f=(k)=>Math.max(0,Math.min(1,fa*1.5-k*.28));const s1=co*.1+f(0)*f(0),s0=co*.05+f(.5)*f(.5),s2=f(1.6)*f(1.6);
X('t2',{transform:'translate(0 '+(s1*330)+') rotate('+(2*co-4*f(0))+' 1285 500)'});X('t1',{transform:'translate('+(-lean*6)+' '+(s0*330)+') rotate('+(-lean-5*f(.5))+' 1095 500)'});X('t3',{transform:'translate(0 '+(s2*330)+') rotate('+(-6*s2)+' 1480 500)'});X('c7',{transform:'rotate('+(18*s2)+' 1383 820)'});O('t0',1-f(0));
let u='';const dq=Math.max(d*(1-d)*4,fa>0?fa:0);if(dq>.05)for(let i=0;i<46;i++){const q=(t*.35+i*.618)%1,r=fa>0;u+='<circle cx="'+((r?920:180)+(i*97.3)%(r?660:700)+30*Math.sin(t+i))+'" cy="'+(815-q*(r?330:150))+'" r="'+(24+40*q)+'" opacity="'+(dq*.3*(1-q)).toFixed(2)+'"/>';}document.getElementById('du').innerHTML=u;
O('lD',1-d);O('lT',1-fa);O('lG',P('garage',1)*(1-d));`,
    },
    // A stone arch across a flooded valley: wreckage plugs the opening, the water piles up behind it, and then it all goes at once.
    pluggedArch: {
      title: "The wreckage at the bridge", about: /\b(?:arch(?:es)?|viaduct|bridge|culvert|wreckage|debris)\b/i, film: /\b(?:viaduct|stone bridge|stone arch|railroad arch)\b/i,
      actions: {
        arch: { re: /\b(?:stone|railroad|brick)(?: \w+)? arch\b|\bstone bridge\b/i, say: "A stone arch over the river", focus: [800, 450, 1.05] },
        jams: { re: /\b(?:wreckage|debris|logs|trees|timber)\b[^.]{0,20}\b(?:jammed|piled|lodged|packed|plugged|blocked)\b/i, say: "Wreckage jams under it", focus: [760, 540, 1.4] },
        holds: { re: /\bheld the (?:water|flood) back\b|\bbecame a (?:second |new )?dam\b|\bwater (?:backed|piled) up behind\b/i, say: "It holds the water back", focus: [560, 430, 1.25] },
        stands: { re: /^\s*it held\.|\b(?:bridge|arch|viaduct) (?:held|stood)\b/i, say: "The bridge holds", focus: [800, 420, 1.1] },
        fire: { re: /\b(?:pile|wreckage|debris|it) caught fire\b|\bburned for (?:\w+ )?days\b/i, say: "The pile catches fire", focus: [620, 440, 1.3] },
        breaks: { re: /\b(?:arch|viaduct|bridge) (?:collapsed|broke|gave way|burst|fell|went down)\b/i, fail: true, say: "The arch gives way", focus: [860, 480, 1.25] },
        burst: { re: /\bwater came on\b|\bwith new force\b|\breleased (?:the|a) (?:second )?(?:wave|flood)\b/i, fail: true, say: "The water comes on harder", focus: [1040, 540, 1.05] },
      },
      svg: () => `${sky}<path d="M0 500L190 330 420 440 640 300 900 420 1180 310 1600 450V720H0Z" fill="#16384f" opacity=".75"/><path id="lake" fill="url(#water)"/><path id="thru" fill="url(#water)"/><path d="M0 760H1600V900H0Z" fill="url(#strata)"/><path d="M0 760H1600" stroke="#b0916f" stroke-width="5"/>
<clipPath id="opn"><path clip-rule="evenodd" d="M0 0H1600V900H0ZM748 764V590Q748 412 860 412T972 590V764Z"/></clipPath><g id="bB" clip-path="url(#opn)">${(() => { let out = ""; for (let r = 0; r < 9; r += 1) for (let c = 0; c < 7; c += 1) { const x = 620 + c * 72 + (r % 2 ? -18 : 18), y = 252 + r * 57, cx = x + 35, cy = y + 28; if (Math.abs(cx - 860) < 74 && cy > 470) continue; out += `<path class="st" data-x="${cx}" data-y="${cy}" d="M${x} ${y}h70v55h-70z" fill="${["#9aa6ab", "#8a979d", "#a8b2b5"][(r * 5 + c * 3) % 3]}" stroke="#2b3a44" stroke-width="3"/>`; } return out; })()}<path id="vou" d="M748 760V590Q748 412 860 412T972 590V760" fill="none" stroke="#dfe6e6" stroke-width="20"/><path id="rail" d="M560 244H1160" stroke="#26343f" stroke-width="16"/></g><g id="deb"/><g id="fire"/><g id="push" stroke="#8fe6ff" stroke-width="16">${[420, 500, 580, 660].map((y, i) => `<path d="M${430 - i * 22} ${y}H540" marker-end="url(#tipW)"/>`).join("")}</g><g id="foam" stroke="#e6fbff" stroke-width="7" stroke-linecap="round"/>
${label("lW", 300, 690, "Flood")}${label("lA", 1110, 330, "Stone arch")}`,
      draw: `
const ja=P('jams',3.4),ho=Math.max(P('holds',4),P('fire',1)*.9),bk=P('breaks',2.4),bu=Math.max(P('burst',3),bk*.7),go=Math.max(bk,P('burst',.8)),k=bk*bk;
const lvl=mix(mix(640,560,ja),330,ho)+go*190;X('lake',{d:surf(-20,720+go*120,lvl,762,t)});
const dl=mix(mix(660,728,ja),742,ho)-go*250;X('thru',{d:'M700 762V'+(go>0?lvl:mix(650,735,Math.max(ja,ho)))+'Q900 '+(go>0?mix(700,lvl+40,go):dl)+' 1150 '+dl+(go>0?'Q1300 '+(dl-10)+' '+mix(1180,1660,go)+' '+mix(762,dl+60,go):'L1620 '+dl)+'V762Z'});
O('vou',1-k*4);if(go>0)document.getElementById('bB').removeAttribute('clip-path');else X('bB',{'clip-path':'url(#opn)'});document.querySelectorAll('.st').forEach((e,i)=>{const x=+e.dataset.x,y=+e.dataset.y,d=Math.max(0,1-Math.abs(x-860)/330),q=Math.min(1,k*(.6+d)),h=((i*.618)%1);e.setAttribute('transform','translate('+(q*(170+h*330))+' '+(q*q*(710-y)*.95)+') rotate('+(q*(h*260-90))+' '+x+' '+y+')');});X('rail',{transform:'translate('+(k*200)+' '+(k*330)+') rotate('+(k*17)+' 860 244)'});O('rail',1-k*.6);
let d='';const n=ja>0||ho>0?64:0;for(let i=0;i<n;i++){const u=(i*.618)%1,v=(i*.7549)%1,q=Math.max(0,Math.min(1,Math.max(ja,ho>0?1:0)*1.7-i*.011)),tx=600+390*v*(.3+.7*u),ty=mix(748,mix(545,400,ho),u),x=mix(-60-260*u,tx,q)+go*go*(520+u*420),y=mix(lvl-6,ty,q)+go*go*(u*-20)+3*Math.sin(t*1.7+i),a=(i*47)%180-90+go*160*u,c=['#8a5a33','#6d4527','#a9794a','#b9503c','#c7b48a'][i%5];d+='<path transform="translate('+x.toFixed(1)+' '+y.toFixed(1)+') rotate('+(q<1?a*.25:a*.5).toFixed(1)+')" d="'+(i%6===0?'M-34 22V-10L0 -36 34 -10V22Z':'M-62 -7H62V7H-62Z')+'" fill="'+c+'" stroke="#21150c" stroke-width="3"/>';}document.getElementById('deb').innerHTML=d;
O('push',P('holds',1.4)*(1-go));X('push',{transform:'translate('+(9*Math.sin(t*3.4))+' '+(0)+')'});O('lW',1-Math.max(ja,ho,go));O('lA',1-Math.max(ja,ho,go));
let f='';const fi=P('fire',2)*(1-go);if(fi>0)for(let i=0;i<40;i++){const q=(t*.8+i*.618)%1,x=590+(i*97.3)%230+14*Math.sin(t*3+i),y=450-q*210;f+='<circle cx="'+x+'" cy="'+y+'" r="'+(26*(1-q*.5))+'" fill="'+(q<.35?'#ffe9a8':q<.65?'#f5a03a':'#8f3a2a')+'" opacity="'+(fi*.7*(1-q)).toFixed(2)+'"/>';}document.getElementById('fire').innerHTML=f;
let h='';if(go>.15)for(let i=0;i<34;i++){const q=(t*.75+i*.618)%1,x=760+q*840*go,y=mix(lvl,dl+20,Math.min(1,q*2))+((i*.7549)%1)*60;h+='<path d="M'+x+' '+y+'l34 7" opacity="'+(go*.85*Math.sin(q*3.14)).toFixed(2)+'"/>';}document.getElementById('foam').innerHTML=h;`,
    },
    // The valve on the sea floor: two blades meant to cut the pipe and close the well, and a pipe that is not where it should be.
    shearRam: {
      title: "The last valve", about: /\b(?:preventer|rams?|blades?|pipe)\b/i, film: /\b(?:shear ram|blowout preventer)\b/i,
      actions: {
        stack: { re: /\bstack of valves\b|\bpreventer, a stack\b|\bsat the blowout preventer\b/i, say: "A stack of valves", focus: [800, 450, 1.0] },
        blades: { re: /\bpair of blades\b|\bblind shear rams? (?:was|is|were)\b|\btwo blades\b/i, say: "Two blades face the pipe", focus: [800, 450, 1.35] },
        meant: { re: /\b(?:meant|designed|built) to cut\b|\bcuts? through the (?:drill )?pipe\b/i, say: "Made to cut and seal", focus: [800, 450, 1.5] },
        backup: { re: /\bautomatic backup\b|\bclose the blades if\b|\bdead ?man\b/i, say: "A backup should close them", focus: [1120, 450, 1.35] },
        dead: { re: /\b(?:battery|batteries)\b[^.]{0,40}\b(?:dead|low|weak|drained|flat|miswired)\b|\bmiswired\b/i, say: "Its controls are faulty", focus: [1160, 400, 1.5] },
        bent: { re: /\bpipe had (?:buckled|bent)\b|\bbuckled and moved\b|\bhad bent it\b|\bbent, off-cent(?:er|re) pipe\b|\bpipe (?:buckled|bent|bowed)\b/i, fail: true, say: "The pipe bends off center", focus: [800, 450, 1.5] },
        stuck: { re: /\bcould not (?:fully )?(?:close|seal|cut)\b|\bdid not (?:fully )?close\b/i, neg: true, fail: true, say: "The blades cannot close", focus: [800, 450, 1.7] },
        flows: { re: /\boil began (?:gushing|flowing|pouring)\b|\bgushing from the (?:broken )?pipe\b|\bbegan pouring crude\b/i, fail: true, say: "Oil goes past them", focus: [800, 430, 1.1] },
      },
      svg: () => `<rect width="${W}" height="${H}" fill="url(#water)"/><rect width="${W}" height="${H}" fill="#06202f" opacity=".45"/><path d="M0 830Q400 805 800 825T1600 820V900H0Z" fill="url(#strata)"/>
<g id="stk"><path d="M610 -20H680V920H610ZM920 -20H990V920H920Z" fill="url(#steel)" stroke="#26343f" stroke-width="5"/>${[90, 690].map((y) => `<path d="M470 ${y}H610V${y + 110}H470ZM990 ${y}H1130V${y + 110}H990Z" fill="#d9a441" stroke="#26343f" stroke-width="5"/>`).join("")}</g><path d="M680 -20H920V920H680Z" fill="#0b1720"/>
<path d="M350 350H610V550H350ZM990 350H1250V550H990Z" fill="#d9a441" stroke="#26343f" stroke-width="6"/><path d="M370 372H610V528H370ZM990 372H1230V528H990Z" fill="#0e1c26"/><g id="oil"/>
<path id="pipeB" fill="none" stroke="#1b262e" stroke-width="82"/><path id="pipeA" fill="none" stroke="#c6d2d9" stroke-width="66"/><path id="pipeH" fill="none" stroke="#f4f8fa" stroke-width="8" opacity=".7"/><path id="cut" d="M730 450H870" stroke="#0b1720" stroke-width="16"/>
<g id="bl"><g id="bLf"><path d="M390 386H700L752 450 700 514H390Z" fill="#eef4f7" stroke="#26343f" stroke-width="6"/><path d="M700 386L752 450 700 514" fill="none" stroke="${C.amber}" stroke-width="9"/></g><g id="bRt"><path d="M1210 386H900L848 450 900 514H1210Z" fill="#dfe8ee" stroke="#26343f" stroke-width="6"/><path d="M900 386L848 450 900 514" fill="none" stroke="${C.amber}" stroke-width="9"/></g></g>
<g id="aB" stroke="${C.amber}" stroke-width="18"><path d="M420 300H590" marker-end="url(#tipA)"/><path d="M1180 300H1010" marker-end="url(#tipA)"/></g><g id="pod"><path d="M1270 372H1400V528H1270Z" fill="#37505f" stroke="#e8eeec" stroke-width="5"/><path d="M1250 450H1270" stroke="#e8eeec" stroke-width="12"/><circle id="lamp" cx="1335" cy="420" r="20"/><path d="M1295 470H1375M1295 496H1375" stroke="#c7d2d9" stroke-width="7"/></g><path id="dx" d="M1290 395l90 110M1380 395l-90 110" stroke="${C.red}" stroke-width="13"/><path id="gapM" d="M800 392V508" stroke="${C.red}" stroke-width="7" stroke-dasharray="13 9"/>
${label("lP", 800, 196, "Drill pipe", "middle")}${label("lB", 480, 600, "Blade", "middle")}${label("lC", 1335, 348, "Backup", "middle")}`,
      draw: `
const be=Math.max(P('bent',2),P('stuck',.4)*.95),st=P('stuck',2.2),me=P('meant',2.6)*(be>0?0:1),fl=P('flows',2),in1=Math.max(st*.52,me,P('flows',1)*.5*(be>0||st>0?1:0));
const xp=800+66*be,d='M800 -40C800 180 '+(xp+30*be)+' 300 '+xp+' 450S800 720 800 940';for(const id of ['pipeA','pipeB'])X(id,{d:d});X('pipeH',{d:d,transform:'translate(-16 0)'});O('cut',me>.72?1:0);
X('bLf',{transform:'translate('+(-64+(be>0||st>0?98*Math.max(st,P('flows',1)):112*in1))+' 0)'});X('bRt',{transform:'translate('+(64-in1*(be>0||st>0?40:112)+(st>0?1.6*Math.sin(t*23)*(1-Math.max(0,st-.9)*10):0))+' 0)'});O('bl',Math.max(.5,P('blades',1),P('meant',.6),st,be));
O('aB',Math.max(P('meant',1),st)*(1-fl));X('aB',{transform:'scale(1)'});O('pod',Math.max(P('backup',1),P('dead',1)));O('lC',Math.max(P('backup',1),P('dead',1)));X('lamp',{fill:P('dead',1)>.5?'${C.red}':'#6fcf97'});O('dx',P('dead',1)*.9);O('gapM',be*(1-fl)*(st>0?0:1));
let g='';const f0=Math.max(fl,st*.55);if(f0>0)for(let i=0;i<64;i++){const q=(t*(.3+.45*fl)+i*.618)%1,y=930-q*980,s=i%2?1:-1,x=800+s*(66+((i*.7549)%1)*46)+6*Math.sin(t*3+i);g+='<circle cx="'+x+'" cy="'+y+'" r="'+(8+i%5*3)+'" fill="'+(i%4?'#5a3a17':'#d9a441')+'" opacity="'+(f0*.9).toFixed(2)+'"/>';}document.getElementById('oil').innerHTML=g;
O('lP',(1-fl)*(1-Math.max(P('backup',.6),P('dead',.6))*(be>0?0:1)));O('lB',Math.max(P('blades',1),P('meant',1))*(1-Math.max(st,P('backup',.6),P('dead',.6),be)));`,
    },
  };
};
