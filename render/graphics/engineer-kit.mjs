// @ts-check
// Five drawings an engineering film explains with, each its own picture and none a card of words:
//   gauges    one to three dials whose needles swing to what the instruments said
//   trace     a line drawn against time (a pressure, a level), with its moment marked
//   barriers  the list of what was meant to hold, each one ticked or struck out as it is named
//   depth     a painted section down through sea and rock, with the hole going down through it
//   links     who or what leads to what: one box to the next, or one box to several
// Nothing here is measured unless the plan gives the number: a dial or a trace without figures says "Illustration".
// Only motion-kit.mjs imports this file (it registers the templates); import them from there.
import { ONPICTURE } from "./on-picture.mjs";
import { esc } from "./templates.mjs";
import { isReading, isQualitativeComparison } from "./gauge-reading.mjs";
import { CHROME_CSS, TONE, cap4, chrome, kitPage } from "./motion-kit.mjs";

/** @typedef {import("./motion-kit.mjs").Frame} Frame */
/** @typedef {keyof typeof TONE} Tone */

const INK = "#EEF0EA";
const tone = (/** @type {unknown} */ t, /** @type {string} */ other) => /** @type {Record<string, string>} */ (TONE)[String(t)] ?? other;
const list = (/** @type {unknown} */ v, /** @type {number} */ least, /** @type {number} */ most, /** @type {string} */ what) => {
  if (!Array.isArray(v) || v.length < least || v.length > most) throw new Error(`${what}: ${least} to ${most} items`);
  return v;
};
const f2 = (/** @type {number} */ n) => n.toFixed(2);

// Drawing and words stay between y 14 and y 76 of 90: a film with cinema bars covers the rest.
const css = () => `${CHROME_CSS}.dg{position:absolute;inset:0;width:100%;height:100%}.dg text{font:700 4.8px var(--text);fill:${INK}}.dg text.t{font:800 5.6px var(--display)}.dg text.v{font:800 6.4px var(--display)}.dg text.n{font:600 4.2px var(--text);opacity:.75}`;
/** @param {Frame} f @param {boolean} alpha @param {any} data @param {string} svg @param {string} seek */
const draw = (f, alpha, data, svg, seek) => kitPage({ frame: f, alpha, data, ground: "night", css: css(), seek,
  body: chrome({}, `<svg class="dg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid meet">${svg}</svg>`) });
const title = (/** @type {unknown} */ s) => s ? `<text class="t" x="80" y="19" text-anchor="middle">${esc(cap4(s))}</text>` : "";

// The old planner calls comparisons "gauges". The renderer must never turn
// qualitative adjectives into an instrument reading merely because an archive
// picture was unavailable. These are equal-area comparisons, never a scale.
// The two physical modes are source-authored, fixed illustrative geometry, not
// a second mechanism engine nor a relabelled arbitrary mechanism specification.
/** @param {any} d @param {Frame} f @param {boolean} alpha */
function qualitativeGauge(d, f, alpha) {
  const items = list(d.items, 1, 3, "qualitative comparison");
  const physical = isQualitativeComparison(d);
  if (d.comparison && !physical) throw new Error("gauges: malformed qualitative comparison");
  const cyan = TONE.cyan, soil = TONE.orange, pale = TONE.paper, edge = TONE.steel;
  const footer = '<text class="n" x="80" y="81" text-anchor="middle">Illustrative comparison, not measured</text>';
  if (!physical) {
    // Equal sized rows are intentionally NOT bars. No arbitrary numeric value
    // can affect their size, motion or placement.
    const rows = items.map((it,i) => {
      const y = 30 + i*16;
      return `<g class="qual-row" data-i="${i}" opacity="0"><rect x="14" y="${y-7}" width="132" height="12" rx="2" fill="#142940" stroke="${edge}" stroke-width=".4"/><rect x="14" y="${y-7}" width="1.6" height="12" fill="${tone(it.tone,TONE.orange)}"/><text x="19" y="${y+1}">${esc(cap4(it.label))}</text><text class="v" x="141" y="${y+1}" text-anchor="end" style="fill:${tone(it.tone,TONE.orange)}">${esc(cap4(it.text))}</text></g>`;
    }).join("");
    return draw(f,alpha,{},`${title(d.title)}${rows}${footer}`,`$$('.qual-row').forEach(e=>{const i=+e.dataset.i,a=.35+i*.85;e.style.opacity=String(seg(t,a,a+.5));});`);
  }
  const labels = items.map((it,i) => {
    const x = i ? 120 : 40;
    return `<text x="${x}" y="29" text-anchor="middle">${esc(cap4(it.label))}</text><text class="v" data-i="${i}" x="${x}" y="72" text-anchor="middle" style="fill:${tone(it.tone,TONE.orange)}">${esc(cap4(it.text))}</text>`;
  }).join("");
  const frame = `<rect x="8" y="34" width="64" height="30" rx="1.4" fill="#16293c" stroke="${edge}" stroke-width=".75"/><rect x="88" y="34" width="64" height="30" rx="1.4" fill="#16293c" stroke="${edge}" stroke-width=".75"/><path d="M80 34V64" stroke="${edge}" stroke-width=".35" opacity=".55"/>`;
  /** @param {string} path @param {number} width @param {number} step */
  const water = (path,width,step) => `<path class="qual-water" data-step="${step}" d="${path}" fill="none" stroke="${cyan}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2.2 1.8" opacity="0"/>`;
  /** @param {string} path @param {number} width */
  const rock = (path,width) => `<path d="${path}" fill="none" stroke="${pale}" stroke-width="${width}" stroke-linejoin="round" opacity=".7"/>`;
  let scene;
  if (d.comparison === "rock-flow") {
    const tight="M8 48L20 45 33 50 45 46 58 51 72 48", upper="M88 43L101 45 112 39 124 46 139 41 152 44", lower="M88 56L102 51 113 59 126 53 138 58 152 52";
    scene=`${rock(tight,.45)}${rock(upper,1.1)}${rock(lower,1.1)}${rock("M112 39L116 48 113 59 121 64",.8)}${water(tight,.6,0)}${water(upper,1.6,1)}${water(lower,1.6,1)}`;
  } else {
    const waterBlock=(/** @type {number} */ x)=>`<rect x="${x}" y="49" width="21" height="15" fill="${cyan}" fill-opacity=".25" stroke="${cyan}" stroke-width=".55"/>`;
    const grains=[0,1,2].map(i=>`<circle class="qual-grain" data-i="${i}" cx="139" cy="${48+i}" r="${.60+i*.08}" fill="${soil}" opacity="0"/>`).join("");
    scene=`${waterBlock(10)}<path d="M31 36H65V64H31Z" fill="${soil}" fill-opacity=".65" stroke="${soil}" stroke-width=".65"/>${waterBlock(90)}<path id="qual-top" d="M111 36H145V48H111Z" fill="${soil}" fill-opacity=".65" stroke="${soil}" stroke-width=".65"/><path id="qual-bottom" d="M111 48H145V64H111Z" fill="${soil}" fill-opacity=".65" stroke="${soil}" stroke-width=".65"/>${water("M90 49H111C123 49 136 52 152 52",1.4,1)}${grains}`;
  }
  const cue = Number.isFinite(d.actionAt) ? d.actionAt : Math.max(.8, f.seconds*.52);
  return draw(f,alpha,{cue,mode:d.comparison},`${title(d.title)}${frame}${scene}${labels}${footer}`,`
const a=Math.max(.65,Math.min(T-.85,D.cue)), p=ease('inOut',seg(t,a,a+Math.min(1.1,T-a-.12)));
$$('.qual-water').forEach(e=>{const s=+e.dataset.step,start=s?a:.5;e.style.opacity=String(seg(t,start,start+.2));e.style.strokeDashoffset=String(-Math.max(0,t-start)*(s?12:6));});
$$('.v').forEach(e=>{const s=+e.dataset.i,start=s?a:.65;e.style.opacity=String(seg(t,start,start+.35));});
if(D.mode==='soil-erosion'){
 $('#qual-top').setAttribute('d','M111 36H145V'+(48-7*p)+'L111 48Z');
 $('#qual-bottom').setAttribute('d','M111 '+(48+5*p)+'L145 '+(48+10*p)+'V64H111Z');
 $$('.qual-grain').forEach(e=>{const i=+e.dataset.i,u=((Math.max(0,t-a)*.8+i*.27)%1);e.setAttribute('cx',String(138+13*u));e.setAttribute('cy',String(50+5*u+i*.35));e.style.opacity=String(p*(1-u));});
}`);
}

const GAUGES = {
  seconds: 6,
  /** `value` is where the needle stands, 0 to 1 of the dial. @param {{ title?: string, items: { label: string, value?: number, text: string, tone?: Tone }[], comparison?: string, actionAt?: number }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const items = list(d.items, 1, 3, "gauges");
    if (d.comparison || !items.some(isReading)) return qualitativeGauge(d,f,alpha);
    const n = items.length, r = 15.5, cy = 41;
    const arc = (/** @type {number} */ cx, /** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ q) => { const p = (/** @type {number} */ g) => `${f2(cx + Math.sin(g) * q)} ${f2(cy - Math.cos(g) * q)}`; return `M${p(a)}A${q} ${q} 0 ${b - a > Math.PI ? 1 : 0} 1 ${p(b)}`; };
    const A = -2.2, B = 2.2;
    const dials = items.map((/** @type {any} */ it, /** @type {number} */ i) => {
      const cx = 80 + (i - (n - 1) / 2) * (n === 3 ? 46 : 62), v = Number(it.value);
      if (!(v >= 0 && v <= 1)) throw new Error("gauges: value is a share of the dial, 0 to 1");
      const ticks = Array.from({ length: 21 }, (_, k) => { const g = A + ((B - A) * k) / 20, big = k % 5 === 0, q = r - (big ? 4.6 : 2.8); return `<line x1="${f2(cx + Math.sin(g) * (r - 1))}" y1="${f2(cy - Math.cos(g) * (r - 1))}" x2="${f2(cx + Math.sin(g) * q)}" y2="${f2(cy - Math.cos(g) * q)}" stroke="${INK}" stroke-width="${big ? 0.8 : 0.35}" opacity="${big ? 0.95 : 0.55}"/>`; }).join("");
      return `<circle cx="${cx}" cy="${cy}" r="${r + 2.4}" fill="#0a1626" stroke="${TONE.steel}" stroke-width="1.5"/><path d="${arc(cx, A, B, r)}" fill="none" stroke="rgba(238,240,234,.3)" stroke-width=".8"/><path d="${arc(cx, 1.1, B, r)}" fill="none" stroke="${TONE.red}" stroke-width="1.5"/>${ticks}
<g class="nd" data-v="${v}" data-cx="${cx}"><path d="M${cx - 0.9} ${cy + 3.5}L${cx} ${cy - r + 3.4}L${cx + 0.9} ${cy + 3.5}Z" fill="${tone(it.tone, TONE.orange)}"/></g><circle cx="${cx}" cy="${cy}" r="1.9" fill="${INK}"/>
<text class="v" data-i="${i}" x="${cx}" y="${cy + r + 9}" text-anchor="middle" style="fill:${tone(it.tone, TONE.orange)}">${esc(cap4(it.text))}</text><text x="${cx}" y="73.5" text-anchor="middle">${esc(cap4(it.label))}</text>`;
    }).join("");
    return draw(f, alpha, { n, A, B, cy }, `${title(d.title)}${dials}`,
      `$$('.nd').forEach((g,i)=>{const a=.35+i*Math.min(.9,T*.16),p=ease('out',seg(t,a,a+1.5)),v=+g.dataset.v;const w=v*p+(p>=1?.008*Math.sin(t*7+i*2):.03*Math.sin(p*9)*(1-p));g.setAttribute('transform','rotate('+((D.A+(D.B-D.A)*Math.max(0,w))*180/Math.PI)+' '+g.dataset.cx+' '+D.cy+')');});
$$('.v').forEach((e)=>{const a=.9+e.dataset.i*Math.min(.9,T*.16);e.style.opacity=String(seg(t,a,a+.4));});`);
  },
};

const TRACE = {
  seconds: 6,
  /**
   * `points` run from 0,0 (bottom left) to 1,1. `marks` name a moment on the line. No scale is printed: the shape is what was said.
   * @param {{ title?: string, points: [number, number][], from: string, to: string, up?: string, marks?: { x: number, text: string }[], tone?: Tone }} d @param {Frame} f
   */
  html(d, f, alpha = false) {
    const pts = list(d.points, 2, 40, "trace").map((/** @type {any} */ p) => [22 + 116 * Number(p[0]), 65 - 36 * Number(p[1])]);
    if (pts.some((p, i) => !Number.isFinite(p[0] + p[1]) || (i > 0 && p[0] <= pts[i - 1][0]))) throw new Error("trace: points go left to right");
    const at = (/** @type {number} */ x) => { const i = Math.max(1, pts.findIndex((p) => p[0] >= x)); const [a, b] = [pts[i - 1], pts[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
    const marks = (d.marks ?? []).slice(0, 2).map((m) => { const x = 22 + 116 * Number(m.x), y = at(x), climbs = at(Math.min(138, x + 6)) < y - 0.5 && at(Math.max(22, x - 6)) > y, end = x > 95 || (climbs && x > 60) ? "end" : x < 50 ? "start" : "middle"; return `<g class="mk" data-x="${f2(m.x)}"><path d="M${f2(x)} 65V${f2(y)}" stroke="${INK}" stroke-width=".5" stroke-dasharray="1.4 1.2"/><circle cx="${f2(x)}" cy="${f2(y)}" r="1.9" fill="${TONE.red}"/><text x="${f2(end === "end" ? x - 3.5 : end === "start" ? x + 1 : x)}" y="${f2(Math.max(27, y - 4.5))}" text-anchor="${end}">${esc(cap4(m.text))}</text></g>`; }).join("");
    const grid = Array.from({ length: 4 }, (_, i) => `<path d="M22 ${29 + i * 9}H138" stroke="${INK}" stroke-width=".25" opacity=".22"/>`).join("");
    const line = `M${pts.map((p) => `${f2(p[0])} ${f2(p[1])}`).join("L")}`, c = tone(d.tone, TONE.orange);
    return draw(f, alpha, {}, `<defs><clipPath id="wipe"><rect id="wr" x="20" y="10" width="0" height="70"/></clipPath></defs>${title(d.title)}${grid}<path d="M22 26V65H140" fill="none" stroke="${INK}" stroke-width=".9"/>
<g clip-path="url(#wipe)"><path d="${line}L${f2(pts[pts.length - 1][0])} 65L${f2(pts[0][0])} 65Z" fill="${c}" opacity=".16"/><path id="ln" d="${line}" fill="none" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"/></g><circle id="tip" r="1.7" fill="${INK}"/>${marks}
<text x="22" y="73" >${esc(cap4(d.from))}</text><text x="138" y="73" text-anchor="end">${esc(cap4(d.to))}</text>`,
      `const p=ease('inOut',seg(t,.2,Math.max(1.6,T*.62)));const ln=$('#ln'),x0=22,x=x0+116*p;$('#wr').setAttribute('width',String(2+116*p));
let a=0,b=ln.getTotalLength();for(let i=0;i<18;i++){const m=(a+b)/2;if(ln.getPointAtLength(m).x<x)a=m;else b=m;}const q=ln.getPointAtLength(a);$('#tip').setAttribute('cx',q.x);$('#tip').setAttribute('cy',q.y);$('#tip').setAttribute('r',String(1.7+.35*Math.sin(t*6)));
$$('.mk').forEach((g)=>{const m=+g.dataset.x;g.style.opacity=String(seg(p,m-.01,m+.06));});`);
  },
};

const BARRIERS = {
  seconds: 6,
  /** `held`: true ticks it, false strikes it out, absent only names it. @param {{ title?: string, items: { label: string, held?: boolean }[] }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const items = list(d.items, 2, 6, "barriers"), n = items.length, w = 136 / n, x0 = 12;
    // Slabs standing in a row; a thing that must be stopped comes from the left and gets as far as the last slab that failed.
    const stop = items.findIndex((/** @type {any} */ i) => i.held !== false), reach = stop < 0 ? n : stop;
    const slabs = items.map((/** @type {any} */ it, /** @type {number} */ i) => {
      const x = x0 + w * (i + 0.5), c = it.held === false ? TONE.red : it.held === true ? TONE.cyan : TONE.steel;
      const words = String(it.label ?? "").split(/\s+/).slice(0, 3), low = i % 2 === 1;
      const label = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")] : [words[0]];
      const y = low ? 68.4 : 26 - (label.length - 1) * 6;
      return `<g class="sl" data-i="${i}" data-held="${it.held === false ? 0 : 1}"><g class="a"><path d="M${f2(x - 3)} 36L${f2(x + 1)} 33H${f2(x + 5)}V45.5L${f2(x + 3)} 45.5L${f2(x + 0.5)} 47L${f2(x - 3)} 45.5Z" fill="${c}"/><path d="M${f2(x + 1)} 36L${f2(x + 5)} 33V45.5H${f2(x + 1)}Z" fill="#000" opacity=".28"/></g><g class="b"><path d="M${f2(x - 3)} 45.5L${f2(x + 0.5)} 47L${f2(x + 5)} 45.5V61H${f2(x - 3)}Z" fill="${c}"/><path d="M${f2(x + 1)} 46.8L${f2(x + 5)} 45.5V61H${f2(x + 1)}Z" fill="#000" opacity=".28"/></g></g>${label.map((l, k) => `<text class="nm" data-i="${i}" x="${f2(x + 1)}" y="${f2(y + k * 6)}" text-anchor="middle">${esc(l)}</text>`).join("")}`;
    }).join("");
    return draw(f, alpha, { n, w, x0, reach }, `<path d="M8 61.6H152" stroke="${TONE.steel}" stroke-width=".7"/>${slabs}<path id="fl" fill="none" stroke="${TONE.red}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="4 2.4"/><path id="hd" d="M0 -3.4L6 0L0 3.4Z" fill="${TONE.red}"/>`,
      `const step=(i)=>.25+i*Math.min(.32,T*.05);$$('.sl').forEach((g)=>{const i=+g.dataset.i,a=ease('out',seg(t,step(i),step(i)+.45));g.style.opacity=String(a);g.setAttribute('transform','translate(0 '+(4*(1-a))+')');});
$$('.nm').forEach((e)=>{const i=+e.dataset.i;e.style.opacity=String(seg(t,step(i)+.1,step(i)+.45));});
const go=step(D.n)+.2,end=Math.max(go+1.2,T-.9),p=seg(t,go,end),last=D.reach>=D.n?152:D.x0+D.w*(D.reach+.5)-10,x=4+(last-4)*p;
$('#fl').setAttribute('d','M4 46H'+Math.max(4.1,x));$('#fl').setAttribute('stroke-dashoffset',String(-t*9));$('#hd').setAttribute('transform','translate('+x+' 46)');const on=seg(t,go-.1,go+.1);$('#fl').style.opacity=$('#hd').style.opacity=String(on);
$$('.sl').forEach((g)=>{const i=+g.dataset.i,cx=D.x0+D.w*(i+.5),k=g.dataset.held==='0'?ease('out',seg(x,cx-5,cx+5)):0;g.querySelector('.a').setAttribute('transform','translate('+(2.4*k)+' '+(-1*k)+') rotate('+(8*k)+' '+cx+' 45)');g.querySelector('.b').setAttribute('transform','translate('+(1.6*k)+' '+(1.6*k)+') rotate('+(-5*k)+' '+cx+' 61)');});`);
  },
};

const DEPTH = {
  seconds: 7,
  /**
   * From the top of the frame down: open air, then each layer. `hole` is how far the hole goes (0 to 1 of the layers); `fluid` what is in it.
   * @param {{ layers: { kind: "water" | "rock" | "pay", text: string, part: number }[], hole?: number, drill?: boolean, fluid?: "mud" | "seawater" | "oil" | "", top?: "rig" | "none", note?: string }} d @param {Frame} f
   */
  html(d, f, alpha = false) {
    const layers = list(d.layers, 1, 4, "depth"), sum = layers.reduce((/** @type {number} */ s, /** @type {any} */ l) => s + Number(l.part), 0);
    if (!(sum > 0)) throw new Error("depth: each layer needs its part of the height");
    const top = 27, high = 63; let y = top;
    const wave = (/** @type {number} */ at, /** @type {number} */ k, /** @type {number} */ seed) => `M-6 ${f2(at)}${Array.from({ length: 22 }, (_, i) => `Q${i * 8 - 2} ${f2(at + k * Math.sin(i * 1.7 + seed))} ${i * 8 + 2} ${f2(at + k * 0.4 * Math.sin(i * 2.3 + seed))}`).join("")}V96H-6Z`;
    const FILL = { water: "url(#sea)", rock: "url(#rock)", pay: "url(#pay)" };
    const bands = layers.map((/** @type {any} */ l, /** @type {number} */ i) => {
      const h = (high * Number(l.part)) / sum, at = y; y += h;
      const strata = l.kind === "water" ? "" : Array.from({ length: Math.max(1, Math.floor(h / 6)) }, (_, k) => `<path d="${wave(at + (k + 1) * 6, 1.1, i * 3 + k)}" fill="#000" opacity=".12"/>`).join("");
      const grains = l.kind === "pay" ? Array.from({ length: 70 }, (_, k) => `<circle class="gr0" cx="${f2((k * 37.7) % 160)}" cy="${f2(at + 2.5 + ((k * 13.3) % Math.max(3, h - 2)))}" r="${f2(0.35 + (k % 4) * 0.18)}" fill="#140b05" opacity=".7"/>`).join("") : "";
      const mid = Math.min(74, at + Math.max(5.6, h / 2 + 1.6));
      return `<g><path d="${wave(at, l.kind === "water" ? 0.5 : 1.3, i)}" fill="${/** @type {Record<string, string>} */ (FILL)[l.kind] ?? FILL.rock}"/>${strata}${grains}</g><g class="lt" data-i="${i}" data-plate="1"><text x="98" y="${f2(mid)}" style="paint-order:stroke;stroke:#07121f;stroke-width:1.2px;stroke-linejoin:round">${esc(cap4(l.text))}</text></g>`;
    }).join("");
    const deep = top + high * Math.max(0, Math.min(1, Number(d.hole ?? 0)));
    const FLUID = { mud: "#8a5a2b", seawater: TONE.cyan, oil: "#1a0f08" }, fluid = /** @type {Record<string, string>} */ (FLUID)[String(d.fluid)] ?? "";
    const rig = d.top === "none" ? "" : `<g id="rig"><path d="M53 27.5H62L61 24H54ZM74 27.5H83L82 24H75Z" fill="#c9862f"/><path d="M55.5 24V20.5M58.8 24V20.5M77.2 24V20.5M80.5 24V20.5" stroke="${INK}" stroke-width=".9"/><path d="M50 20.5H86V18H50Z" fill="${INK}"/><path d="M52 18V15.6H60V18ZM77 18V14.8H84V18Z" fill="${TONE.steel}"/><path d="M64.5 18L67.2 4H68.8L71.5 18M65.4 13.5H70.6M66.2 9.5H69.8M65.4 13.5L69.8 9.5M70.6 13.5L66.2 9.5M64.6 17.6L70.6 13.5M71.4 17.6L65.4 13.5" fill="none" stroke="#c9862f" stroke-width=".7"/></g>`;
    const hole = deep > top ? `<path d="M65.6 20V${f2(deep)}M70.4 20V${f2(deep)}" stroke="${INK}" stroke-width=".7" class="bore"/>${fluid ? `<rect id="fd" x="66" y="20" width="4" height="${f2(deep - 20)}" fill="${fluid}" opacity=".85"/>` : ""}<path class="bore" d="M68 20V${f2(deep)}" stroke="${TONE.steel}" stroke-width="1.1"/><g id="bit"><path d="M65.4 -2.4H70.6L68 2.4Z" fill="${TONE.orange}"/></g>` : "";
    return draw(f, alpha, { deep, drill: d.drill !== false && deep > top, up: d.fluid === "oil" }, `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c1c30"/><stop offset="1" stop-color="#2b4c68"/></linearGradient><linearGradient id="sea" gradientUnits="userSpaceOnUse" x1="0" y1="27" x2="0" y2="80"><stop offset="0" stop-color="#1f7f9b"/><stop offset=".5" stop-color="#0d3f5c"/><stop offset="1" stop-color="#062033"/></linearGradient><linearGradient id="rock" gradientUnits="userSpaceOnUse" x1="0" y1="35" x2="0" y2="90"><stop offset="0" stop-color="#7b6a52"/><stop offset="1" stop-color="#3b2e24"/></linearGradient><linearGradient id="pay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a4a1f"/><stop offset="1" stop-color="#3a1c0c"/></linearGradient><clipPath id="bore"><rect id="bc" x="60" y="0" width="16" height="0"/></clipPath></defs><rect x="-10" y="-10" width="180" height="60" fill="url(#sky)"/>${bands}<g clip-path="url(#bore)">${hole}</g>${rig}<g id="drops"></g>`,
      `const p=D.drill?ease('inOut',seg(t,.3,Math.max(2,T*.6))):1,y=20+(D.deep-20)*p;$('#bc').setAttribute('height',String(Math.max(0,y+1)));const b=$('#bit');if(b){b.setAttribute('transform','translate(0 '+(y-1.4)+')');}
const r=$('#rig');if(r)r.setAttribute('transform','translate(0 '+(.35*Math.sin(t*1.3))+') rotate('+(.35*Math.sin(t*.9))+' 68 24)');
$$('.lt').forEach((e)=>{const i=+e.dataset.i;e.style.opacity=String(seg(t,.3+i*.45,.75+i*.45));});
if(D.up){let s='';for(let i=0;i<9;i++){const u=((t*.28+i/9)%1),yy=D.deep-(D.deep-20)*u;s+='<circle cx="'+(66.6+(i%3)*1.4)+'" cy="'+yy.toFixed(2)+'" r="'+(.5+1.1*u).toFixed(2)+'" fill="${TONE.orange}"/>';}$('#drops').innerHTML=s;}`);
  },
};

const LINKS = {
  seconds: 6,
  /** One box to several, or with `row` one to the next. @param {{ title?: string, from: string, to: string[], row?: boolean, tone?: Tone, cut?: boolean }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const to = list(d.to, 1, d.row ? 3 : 4, "links").map(String), nodes = [String(d.from), ...to], c = tone(d.tone, TONE.orange);
    const box = (/** @type {string} */ text, /** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w) => {
      const words = text.split(/\s+/).slice(0, 5), half = text.length * 2.55 > w - 4 && words.length > 1 ? Math.ceil(words.length / 2) : words.length;
      const ls = [words.slice(0, half).join(" "), words.slice(half).join(" ")].filter(Boolean);
      // A long word pair in a narrow box is set smaller, never past the box's edge.
      const size = Math.min(4.8, (4.8 * (w - 3)) / (Math.max(...ls.map((l) => l.length)) * 2.75));
      return `<g class="bx" data-i="${i}" data-plate="1"><rect x="${f2(x - w / 2)}" y="${f2(y - 7.6)}" width="${f2(w)}" height="15.2" rx="1.6" fill="${i === 0 ? c : "#16314b"}" stroke="${i === 0 ? c : TONE.cyan}" stroke-width=".7"/>${ls.map((l, k) => `<text x="${f2(x)}" y="${f2(y + 1.7 + (k - (ls.length - 1) / 2) * 6)}" text-anchor="middle" style="${size < 4.8 ? `font-size:${f2(size)}px;` : ""}${i === 0 ? "fill:#0a1626" : ""}">${esc(l)}</text>`).join("")}</g>`;
    };
    /** @type {[number, number, number, number][]} */
    const lines = [];
    let boxes = "";
    if (d.row) {
      const w = nodes.length === 2 ? 50 : nodes.length === 3 ? 38 : 30, gap = (144 - w * nodes.length) / (nodes.length - 1);
      nodes.forEach((s, i) => { const x = 8 + w / 2 + i * (w + gap); boxes += box(s, i, x, 46, w); if (i) lines.push([x - w / 2 - gap + 1, 46, x - w / 2 - 1.6, 46]); });
    } else {
      const space = Math.min(19, 52 / to.length); boxes = box(nodes[0], 0, 36, 46, 48);
      to.forEach((s, i) => { const y = 46 + (i - (to.length - 1) / 2) * space; boxes += box(s, i + 1, 121, y, 54).replace('height="15.2"', `height="${f2(Math.min(15.2, space - 2.5))}"`).replace(/y="[\d.]+" width/, `y="${f2(y - Math.min(15.2, space - 2.5) / 2)}" width`); lines.push([61, 46, 92, y]); });
    }
    const arrows = lines.map(([a, b, x, y], i) => { const g = (Math.atan2(y - b, x - a) * 180) / Math.PI; return `<g class="ar" data-i="${i + 1}" data-p="${[a, b, x, y].map(f2).join(" ")}"><path d="M${f2(a)} ${f2(b)}L${f2(x)} ${f2(y)}" pathLength="1" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="1"/><path class="h" d="M-3 -2L1 0L-3 2Z" fill="${INK}" transform="translate(${f2(x)} ${f2(y)}) rotate(${f2(g)})"/><circle r="1.3" fill="${c}"/></g>`; }).join("");
    return draw(f, alpha, { row: Boolean(d.row), n: nodes.length }, `${title(d.title)}${arrows}${boxes}`,
      `const at=(i)=>.15+(D.row?i*Math.min(1.1,T*.17):(i?.7+(i-1)*Math.min(.7,T*.11):0));$$('.bx').forEach((g)=>{const i=+g.dataset.i,p=ease('out',seg(t,at(i),at(i)+.4));g.style.opacity=String(p);g.setAttribute('transform','translate('+(-3*(1-p))+' 0)');});
$$('.ar').forEach((g)=>{const i=+g.dataset.i,p=seg(t,at(i)-.4,at(i)+.15),q=g.dataset.p.split(' ').map(Number);g.firstChild.setAttribute('stroke-dashoffset',String(1-p));g.querySelector('.h').style.opacity=String(p>=1?1:0);const u=((t*.45+i*.21)%1),k=g.lastChild;k.setAttribute('cx',String(q[0]+(q[2]-q[0])*u));k.setAttribute('cy',String(q[1]+(q[3]-q[1])*u));k.style.opacity=String(p>=1?1:0);});`);
  },
};

export const ENGINEER_TEMPLATES = { gauges: GAUGES, trace: TRACE, barriers: BARRIERS, depth: DEPTH, links: LINKS, onPicture: ONPICTURE };
