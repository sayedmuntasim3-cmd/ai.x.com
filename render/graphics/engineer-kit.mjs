// @ts-check
// Five drawings an engineering film explains with, each its own picture and none a card of words:
//   gauges    one to three dials whose needles swing to what the instruments said
//   trace     a line drawn against time (a pressure, a level), with its moment marked
//   barriers  the list of what was meant to hold, each one ticked or struck out as it is named
//   depth     a painted section down through sea and rock, with the hole going down through it
//   links     who or what leads to what: one box to the next, or one box to several
// Nothing here is measured unless the plan gives the number: a dial or a trace without figures says "Illustration".
// Only motion-kit.mjs imports this file (it registers the templates); import them from there.
import {STUDY_VIEWS} from "./study-view.mjs";
import { ONPICTURE } from "./on-picture.mjs";
import { esc } from "./templates.mjs";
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
const draw = (f, alpha, data, svg, seek) => kitPage({ frame: f, alpha, data, ground: "night", css: css() + (Number.isFinite(data.actionAt) ? ".stage{transform:none!important}" : ""), seek,
  body: chrome({}, `<svg class="dg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid meet">${svg}</svg>`) });
const title = (/** @type {unknown} */ s) => s ? `<text class="t" x="80" y="19" text-anchor="middle">${esc(cap4(s))}</text>` : "";

const GAUGES = {
  seconds: 6,
  /** `value` is where the needle stands, 0 to 1 of the dial. @param {{ title?: string, items: { label: string, value: number, text: string, tone?: Tone }[] }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const items = list(d.items, 1, 3, "gauges"), n = items.length, r = 15.5, cy = 41;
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



// Part identification, not an inference about how a particular accident
// happened. The reveal traces geometry. Only an explicit motion cue may
// select an operating view in machines.mjs.
const sectionInk = `<defs>
<linearGradient id="wall"><stop stop-color="#466380"/><stop offset=".32" stop-color="#ecf7fa"/><stop offset="1" stop-color="#6b879d"/></linearGradient>
<pattern id="cut" patternUnits="userSpaceOnUse" width="3" height="3"><path d="M0 3L3 0" stroke="#91b6d3" stroke-width=".45"/></pattern>
</defs>`;
const pipe = '<path fill="url(#wall)" d="M72 24h3v44h-3zM85 24h3v44h-3z"/>';
const vessel = '<path d="M56 32H104L99 38H61Z" fill="#7797aa"/><path d="M69 31V26H91V31M74 26L80 15L86 26M77 22H83" stroke="#d2e3ed" stroke-width="1" fill="none"/><path d="M38 35H122" stroke="#56dceb"/>';
const bubbles = Array.from({length:18},(_,i)=>'<circle cx="'+(66+(i%3)*13+(i%2)*3)+'" cy="'+(26+Math.floor(i/3)*7.4)+'" r="'+(1.45+i%3*.46)+'" stroke="#b4eeff" stroke-width=".6" fill="#164259"/>').join("");
/** @satisfies {Record<string,[string,string,string,string,number,number,number,number]>} */
const sectionViews = {
  centralizer: ["Casing","Centralizer",
    '<path d="M55 18V72M105 18V72" stroke="#7690a7" stroke-width="2"/>'+pipe+
    '<path d="M69 27H91V31H69ZM69 59H91V63H69Z" fill="#d89845"/><path d="M69 30Q44 45 69 60M91 30Q116 45 91 60" fill="none" stroke="#dea45c" stroke-width="2"/>',
    "M69 30Q44 45 69 60M91 30Q116 45 91 60",73,38,103,47],
  controlPods: ["Control pod","Control pod",
    '<path d="M48 61H112V65H48Z" fill="url(#wall)"/>'+[52,86].map(x=>
    '<g transform="translate('+x+' 0)"><rect y="30" width="22" height="30" rx="2" fill="#244967" stroke="#95d8e8"/><path d="M4 27H18V31H4ZM4 35H18V37H4ZM4 40H18V42H4Z" fill="url(#wall)"/><circle cx="11" cy="51" r="4" stroke="#9fb9d0" fill="#0a1c2d"/></g>').join(""),
    "M52 60V30H74V60ZM86 60V30H108V60Z",56,45,103,46],
  independentHangers: ["Hangers","Walkway",
    '<path fill="url(#wall)" d="M49 20H111V24H49Z"/><path stroke="#98dcea" stroke-width="1.3" d="M60 24V60M100 24V60"/>'+
    '<path fill="#367792" stroke="#b3eaf7" d="M51 54H109V59H51Z"/><path fill="#ffbc56" d="M58 59H62V61H58ZM98 59H102V61H98Z"/>'+
    '<text x="80" y="46" text-anchor="middle">Separate</text>',
    "M60 24V59M100 24V59M51 54H109V59H51Z",60,36,103,56],

  foamMix: ["Cement","Gas bubbles",'<rect x="58" y="20" width="44" height="49" rx="4" fill="#947451"/>'+bubbles,"M58 24V65Q58 69 62 69H98Q102 69 102 65V24Q102 20 98 20H62Q58 20 58 24",60,34,95,48],
  separator: ["Gas","Mud",'<rect x="59" y="20" width="42" height="49" rx="9" stroke="url(#wall)" stroke-width="2" fill="#17435b"/><path d="M60 45H100V60Q100 68 92 68H68Q60 68 60 60Z" fill="#956339"/><g fill="none" stroke="#92dff3" stroke-width=".8"><circle cx="70" cy="34" r="3"/><circle cx="87" cy="27" r="2"/><circle cx="82" cy="38" r="2.5"/></g>',"M60 45H100M67 34a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",70,34,94,54],
  propeller: ["Blades","Hub",'<circle cx="80" cy="45" r="25" stroke="#94b1ca" stroke-width="2" fill="#11374e"/>'+[0,120,240].map(a=>'<path transform="rotate('+a+' 80 45)" d="M78 43Q66 22 81 23Q92 26 83 43Z" fill="url(#wall)"/>').join("")+'<circle cx="80" cy="45" r="5" fill="#dfb875"/>',"M55 45a25 25 0 1 0 50 0a25 25 0 1 0 -50 0",78,31,83,46],
  battery: ["Terminals","Battery",'<rect x="55" y="31" width="50" height="30" rx="4" fill="#163a51" stroke="#84a6c0"/><path d="M61 31V26H70V31M90 31V26H99V31" fill="url(#wall)"/><path d="M62 41H70M66 37V45M90 41H98" stroke="#aee0ef" stroke-width="1.3"/>',"M61 31V26H70V31M90 31V26H99V31M55 46V61H105V46",66,28,103,54],
  generator: ["Rotor","Stator",'<circle cx="80" cy="45" r="25" fill="url(#wall)"/><circle cx="80" cy="45" r="19" fill="#102b41"/>'+Array.from({length:12},(_,i)=>'<rect transform="rotate('+(i*30)+' 80 45)" x="77" y="21" width="6" height="7" rx="1" fill="#c3814e"/>').join("")+'<circle cx="80" cy="45" r="14" fill="#326283"/><circle cx="80" cy="45" r="5" fill="url(#wall)"/>',"M66 45a14 14 0 1 0 28 0a14 14 0 1 0 -28 0",70,40,101,51],
  cylinder: ["Inside","Outside",'<circle cx="80" cy="45" r="19" fill="#184459" stroke="url(#wall)" stroke-width="5"/><g stroke="#5ad7df" stroke-width="1.3" fill="none">'+[0,90,180,270].map(a=>'<path transform="rotate('+a+' 80 45)" d="M80 40V31M77 34L80 31L83 34M80 16V21M77 18L80 21L83 18"/>').join("")+'</g>',"M61 45a19 19 0 1 0 38 0a19 19 0 1 0 -38 0",72,41,104,52],
  pumpHead: ["Impeller","Outlet",'<circle cx="79" cy="46" r="22" fill="#184865" stroke="url(#wall)" stroke-width="2"/><path d="M79 24H118V34H98" stroke="#a7d5ed" stroke-width="1.4" fill="#184865"/>'+[0,60,120,180,240,300].map(a=>'<path transform="rotate('+a+' 79 46)" d="M79 43Q76 32 88 31" fill="none" stroke="#89d6f6" stroke-width="2"/>').join("")+'<circle cx="79" cy="46" r="5" fill="url(#wall)"/>',"M57 46a22 22 0 0 1 22 -22H118",70,40,111,29],
  cableCore: ["Insulation","Conductor",'<circle cx="80" cy="45" r="23" fill="#547588"/><circle cx="80" cy="45" r="15" fill="#a05c36"/>'+[0,60,120,180,240,300].map(a=>'<circle transform="rotate('+a+' 80 45)" cx="80" cy="35" r="4.3" fill="#e1a665"/>').join("")+'<circle cx="80" cy="45" r="5" fill="#f5ba79"/>',"M65 45a15 15 0 1 0 30 0a15 15 0 1 0 -30 0",62,37,87,50],

  offshore: ["Floating rig","Seabed",vessel+'<path d="M35 37H125V66H35Z" fill="#239bc3" opacity=".16"/><path d="M35 66H125V74H35Z" fill="url(#cut)"/>',"M56 32H104L99 38H61ZM35 66H125",56,32,110,66],
  riser: ["Rig","Riser",vessel+pipe.replaceAll("24h3v44","38h3v30")+'<path d="M62 69H98" stroke="#a6bacd"/>',"M72 38V68M88 38V68",56,32,88,54],
  casing: ["Casing","Bore",'<circle cx="80" cy="45" r="27" fill="url(#cut)"/><circle cx="80" cy="45" r="22" fill="#13283d"/><circle cx="80" cy="45" r="16" fill="url(#wall)"/><circle cx="80" cy="45" r="13" fill="#11263b"/>',"M64 45a16 16 0 1 0 32 0a16 16 0 1 0 -32 0",67,37,86,51],
  annulus: ["Casing","Outer gap",'<path fill="url(#cut)" d="M48 22H60V69H48ZM100 22H112V69H100Z"/>'+pipe+'<path fill="#41bed8" opacity=".4" d="M60 22H72V69H60ZM88 22H100V69H88Z"/>',"M60 22H72V69H60ZM88 22H100V69H88Z",73,35,94,53],
  cementSheath: ["Casing","Cement",pipe+'<path fill="#947148" d="M59 24H72V68H59ZM88 24H101V68H88Z"/><path fill="url(#cut)" d="M59 24H72V68H59ZM88 24H101V68H88Z"/>',"M59 24H72V68H59ZM88 24H101V68H88Z",73,35,94,53],
  drillPipe: ["Pipe wall","Bore",pipe+'<ellipse cx="80" cy="24" rx="8" ry="3" fill="#a8c6d5"/><ellipse cx="80" cy="24" rx="5" ry="2" fill="#0c2032"/><path fill="#51d3e5" opacity=".25" d="M75 27H85V68H75Z"/>',"M75 28V68M85 28V68",73,36,80,50],
  shear: ["Blade","Drill pipe",'<circle cx="80" cy="45" r="24" fill="#17374e" stroke="#89a0b4"/><circle cx="80" cy="45" r="8" stroke="url(#wall)" stroke-width="3" fill="#122135"/><path fill="url(#wall)" d="M41 36H62L68 45L62 54H41ZM119 36H98L92 45L98 54H119Z"/>',"M62 36L68 45L62 54M98 36L92 45L98 54",53,39,85,51],
  seal: ["Seal","Pipe",'<circle cx="80" cy="45" r="24" fill="url(#wall)"/><circle cx="80" cy="45" r="21" fill="#174256"/><circle cx="80" cy="45" r="10" stroke="#b9d5df" stroke-width="3" fill="#122135"/>',"M59 45a21 21 0 1 0 42 0a21 21 0 1 0 -42 0",64,39,87,52],
  valve: ["Stem","Valve",'<path d="M44 42H116V56H44Z" fill="#16374b" stroke="#94adbf"/><path d="M80 21V44M66 21H94" stroke="#a8c6d5" stroke-width="3"/><path d="M67 40L93 58V40L67 58Z" fill="url(#wall)"/>',"M67 40L93 58V40L67 58Z",80,28,90,52],
  preventer: ["Valve stack","Bore",pipe+[28,42,56].map(y=>'<rect x="57" y="'+y+'" width="46" height="10" rx="2" fill="url(#wall)"/><rect x="75" y="'+y+'" width="10" height="10" fill="#12374d"/>').join(""),"M75 24V68M85 24V68",57,33,80,49],
  gear: ["Teeth","Bore",'<circle cx="80" cy="45" r="19" fill="url(#wall)"/>'+Array.from({length:16},(_,i)=>'<rect transform="rotate('+(i*22.5)+' 80 45)" x="77.5" y="22" width="5" height="6" fill="#a8c6d5"/>').join("")+'<circle cx="80" cy="45" r="8" fill="#18344b"/>',"M72 45a8 8 0 1 0 16 0a8 8 0 1 0 -16 0",59,36,85,49],
  beamSection: ["Flange","Web",'<path d="M57 21H103V27H83V63H103V69H57V63H77V27H57Z" fill="url(#wall)"/>',"M57 21H103V27H83V63H103V69H57V63H77V27H57Z",60,24,81,51]
};
/** @param {keyof typeof sectionViews} kind */
function anatomy(kind) {
  return {seconds:5,html(/** @type {{ cue?: number }} */ d, /** @type {Frame} */ f, alpha=false) {
    const [a,b,body,path,x,y,u,v]=sectionViews[kind];
    const labels = (/** @type {unknown} */ text, /** @type {number} */ at, /** @type {number} */ top) =>
      '<text x="'+at+'" y="'+top+'" text-anchor="middle">'+esc(String(text))+'</text>';
    return draw(f,alpha,{overFootage:alpha,cue:Math.max(0,Math.min(Number(d.cue)||0,f.seconds-1.4))},
      sectionInk+'<rect x="7" y="13" width="146" height="64" rx="4" fill="#071c30" opacity=".62"/><g id="section">'+body+
      '<path id="outline" d="'+path+'" fill="none" stroke="#ffbc56" stroke-width="1.25" pathLength="1" stroke-dasharray="1"/></g>'+
      '<g id="keys"><path id="leaders" pathLength="1" stroke-dasharray="1" d="M27 36L'+x+' '+y+'M133 56L'+u+' '+v+'" stroke="#b3eaf7" stroke-width=".55" fill="none"/>'+
      '<circle cx="'+x+'" cy="'+y+'" r="1" fill="#ffbc56"/><circle cx="'+u+'" cy="'+v+'" r="1" fill="#ffbc56"/>'+
      labels(a,26,31)+labels(b,133,kind==='offshore'?51:63)+'</g><text class="n" x="12" y="72">Schematic</text>',
      `const at=D.cue,p=ease('inOut',seg(t,at,at+(T-at)*.78));
      $('#outline').setAttribute('stroke-dashoffset',String(1-p));
      $('#section').style.opacity=String(.4+.6*seg(t,0,.45));
      $('#leaders').setAttribute('stroke-dashoffset',String(1-ease('out',seg(t,at,at+.55))));
      $('#keys').style.opacity=String(seg(t,at,at+.45));`);
  }};
}

// Two spoken landmarks on the same cut. The first highlights the member,
// the second traces the interface. A load arrow is not a displacement.
const steelBeam = '<path d="M49 34H111V51H49Z" fill="#183751" stroke="#acd1e4" stroke-width="1.3"/><path d="M49 34H111V37H49ZM49 48H111V51H49Z" fill="url(#wall)"/>';
const threaded = '<path d="M78 20H82V67H78Z" fill="url(#wall)"/>'+Array.from({length:9},(_,i)=>'<path d="M78 '+(51+i*1.8)+'l4 -1" stroke="#263d53" stroke-width=".6"/>').join("");
const seat = '<path d="M68 51H92V54H68Z" fill="#5cd3dd"/><path d="M72 54H88V61H72Z" fill="url(#wall)" stroke="#dbe9f0" stroke-width=".5"/>';
const stringers = [55,91].map(x=>'<path transform="translate('+x+' 0)" d="M0 36H14V39H9V51H14V54H0V51H5V39H0Z" fill="url(#wall)" stroke="#ace2ec" stroke-width=".4"/>').join("");
/** @satisfies {Record<string,[string,string,string,string,number,number,number,number]>} */
const supports = {
  stackedWalkways:["4th floor","2nd floor",
    '<path d="M49 26H111V33H49Z" fill="#28688b" stroke="#a4ebf0"/><path d="M49 56H111V63H49Z" fill="#285576" stroke="#a4ebf0"/><path d="M49 35V54M111 35V54" stroke="#8bacc0" stroke-dasharray="2 2" fill="none"/>',
    "M49 56H111V63H49Z",55,30,106,60],
  throughBeam:["Rod","Crossbeam",steelBeam+threaded,
    "M80 21V66",80,27,102,43],
  bearingSeat:["Beam","Washer",steelBeam+threaded+seat,
    "M68 51H92V54H68Z",56,42,90,52],
  deckStringers:["Deck","Stringers",stringers+'<path d="M45 26H115V36H45Z" fill="#919da7"/><path d="M45 26H115V36H45Z" fill="url(#cut)"/>',
    "M55 36H69M91 36H105",54,31,98,46],
  stringerSeat:["Stringers","Box beam",stringers+'<path d="M46 54H114V67H46Z" stroke="#9be4ef" stroke-width="1.4" fill="#193852"/>',
    "M55 54H69M91 54H105",62,44,108,61],
  washerReaction:["Nut + washer","Upward force",steelBeam+threaded+seat,
    "M70 68V54M67 58L70 54L73 58M90 68V54M87 58L90 54L93 58",76,56,90,57],
  connectionDemand:["Earlier load","About 2×",
    '<path d="M51 66V22M51 66H111" stroke="#91aabc" stroke-width=".5"/><path fill="#60cadd" d="M57 45H74V66H57Z"/>',
    "M86 66V24H103V66",65,49,99,41]
};

/** @param {keyof typeof supports} kind */
function supportView(kind) {
  return {seconds:5,html(/** @type {{cue?:number,detailAt?:number}} */ d, /** @type {Frame} */ f, alpha=false) {
    const [a,b,body,path,x,y,u,v]=supports[kind];
    const cue = Number(d.cue) || 0;
    const detail = d.detailAt ?? cue+(f.seconds-cue)*.45;
    const label = (/** @type {string} */ name, /** @type {number} */ left, /** @type {number} */ top, /** @type {number} */ px, /** @type {number} */ py, /** @type {string} */ color) =>
      '<text x="'+left+'" y="'+top+'" text-anchor="middle">'+esc(name)+'</text><path d="M'+left+' '+(top+4)+'H'+(left<80?43:117)+'L'+px+' '+py+'" fill="none" stroke="'+color+'" stroke-width=".48"/><circle cx="'+px+'" cy="'+py+'" r="1.2" fill="'+color+'"/>';
    const comparison = kind==="connectionDemand";
    return draw(f,alpha,{overFootage:alpha,cue,detail,comparison},
      sectionInk+'<g id="assembly"><rect x="7" y="13" width="146" height="64" rx="4" fill="#071c30" opacity=".92"/>'+
      '<path d="M45 18H115V72H45Z" stroke="#4d708d" stroke-width=".25" fill="#102a43"/>'+body+
      '<g id="member">'+label(a,26,29,x,y,"#a4ebf0")+'</g>'+
      '<g id="seat">'+(comparison ? '<rect id="demand" x="86" y="24" width="17" height="42" fill="#dc8a32"/>' : '')+
      '<path id="trace" d="'+path+'" fill="none" stroke="#ffbc56" stroke-width="1.3" stroke-linejoin="round" pathLength="1" stroke-dasharray="1"/>'+
      label(b,133,55,u,v,"#ffbc56")+'</g><text class="n" x="12" y="72">Schematic</text></g>',
      "const p=ease('out',seg(t,D.detail,D.detail+Math.min(.72,(T-D.detail)*.8)));"+
      "$('#assembly').style.opacity=String(seg(t,Math.max(0,D.cue-.18),D.cue+.18));"+
      "$('#member').style.opacity=String(seg(t,D.cue,D.cue+.28));"+
      "$('#seat').style.opacity=String(seg(t,D.detail,D.detail+.23));"+
      "if(D.comparison){$('#demand').setAttribute('height',String(42*p));$('#demand').setAttribute('y',String(66-42*p));}"+
      "$('#trace').setAttribute('stroke-dashoffset',String(1-p));");
  }};
}

export const SECTION_NAMES = [...Object.keys(sectionViews),...Object.keys(supports)];

// One qualitative change, anchored to a narrated action. The reference
// marker stays fixed. No fabricated scale, reading, cause or failure.
// Section views share the spoken clock even across independently encoded cuts.
const studyNames={cover:"Concrete slab",compression:"Compression",tension:"Tension",joint:"Slab and column",zone:"Shear perimeter",shear:"Punching shear",rust:"Steel corrosion",spall:"Spalling"};
const STUDY={
  seconds:5,
  html(/** @type {{kind:keyof typeof studyNames,times:number[],offset:number,span:number,cue:number}} */ d, /** @type {Frame} */ f, alpha=false){
    const k=d.kind;
    if(!Object.hasOwn(studyNames,k)||!(d.offset>=0&&d.offset<d.span&&d.span<=10&&d.cue>=0)||
       d.times.length!==(["rust","shear"].includes(k)?3:1)||
       d.times.some((v,i)=>!(v>=d.cue&&v<d.span)||i>0&&v<=d.times[i-1]))throw new Error("Invalid section timing");
    const defs=sectionInk+'<defs><pattern id="mix" width="9" height="7" patternUnits="userSpaceOnUse"><rect width="9" height="7" fill="#718ba0"/><path d="M1 2l2-1 1 2-2 1zM6 5l2-1v2z" fill="#46637b"/><path d="M5 1l2 1M1 6h2" stroke="#b5c4ca" stroke-width=".5"/></pattern></defs>';
    const top='<text class="t" x="14" y="23">'+studyNames[k]+'</text><text class="n" text-anchor="end" x="145" y="23">Schematic</text>';
    const arrow='<path d="M0 -1H16V-4L22 0L16 4V1H0Z" fill="#ffbe59"/>';
    const panel='<path fill="url(#mix)" stroke="#bdd5dc" stroke-width=".45" d="M43 36h74v22H43Z"/>';
    const bar='<path d="M41 47H119" stroke="#223644" stroke-width="5"/><path d="M41 47H119" stroke="#a7e9fc" stroke-width="3.4"/><path d="M42 47H119" stroke="#508ba4" stroke-width="3.4" stroke-dasharray="1 3"/>';
    const base='<path d="M73 42H87V71H73Z" fill="url(#mix)" stroke="#b9d4db" stroke-width=".45"/>';
    let art="",seek="";
    if(k==="cover"){
      art=panel+bar+'<path d="M61 47H99" stroke="#efa354" stroke-width="4.5" stroke-dasharray="2 .8"/>'+
        '<rect id="skin" x="40" y="34" width="80" height="26" fill="url(#mix)"/>'+
        '<g id="inside"><path d="M80 50V63" stroke="#efa354" stroke-width=".65"/><text x="80" y="69" text-anchor="middle">Rust</text></g>';
      seek="attr('skin','width',80-80*p);opacity('inside',p);";
    }else if(k==="tension"||k==="compression"){
      const tension=k==="tension";
      art=panel+(tension?bar:"")+'<g id="force">'+arrow+'</g><g id="other">'+arrow+'</g><text text-anchor="middle" x="80" y="69">'+(tension?"Steel reinforcement":"Concrete")+'</text>';
      seek="const x="+(tension?"40-6*p":"12+8*p")+";attr('force','transform','translate('+x+' 47) rotate("+(tension?180:0)+")');attr('other','transform','translate('+(160-x)+' 47) rotate("+(tension?0:180)+")');opacity('force',p);opacity('other',p);";
    }else if(k==="joint"||k==="shear"){
      art=base+'<path d="M60 32H100L87 43H73Z" fill="url(#mix)"/><g id="wings" fill="url(#mix)"><path d="M18 32H60L73 43H18ZM100 32H142V43H87Z"/><path d="M18 32H60M100 32H142" stroke="#dfecef" stroke-width=".6"/></g>';
      if(k==="joint"){
        art+='<g id="mark" fill="none" stroke="#ffbe59" stroke-width=".9"><ellipse cx="80" cy="43" rx="16" ry="7"/><path d="M96 43L110 56H131"/></g><text x="22" y="54">Slab</text><text x="101" y="64">Column</text><path d="M27 49V42M99 62H84" stroke="#c7ecf9" stroke-width=".6"/>';
        seek="opacity('mark',p);attr('mark','transform','translate(80 43) scale('+(1.3-.3*p)+') translate(-80 -43)');";
      }else{
        art+='<g id="force" fill="#ffbe59"><path d="M45 25h2v3h2l-3 3-3-3h2ZM116 25h2v3h2l-3 3-3-3h2Z"/></g><path id="fracture" d="M73 43L60 32M87 43L100 32" pathLength="1" stroke-dasharray="1" stroke="#ffae45" stroke-width="1.2" fill="none"/>';
        seek="const fall=15*r;opacity('force',p);attr('force','transform','translate(0 '+fall+')');attr('fracture','stroke-dashoffset',1-q);attr('wings','transform','translate(0 '+fall+')');";
      }
    }else if(k==="zone"){
      art='<path d="M25 31H135V67H25Z" fill="url(#mix)"/><rect x="72" y="41" width="16" height="16" fill="#173745" stroke="#bcf1ff"/><rect id="zone" x="65" y="35" width="30" height="28" rx="4" stroke="#ffb64c" stroke-width="1.5" stroke-dasharray="1" pathLength="1" fill="none"/><text x="30" y="51">Plan view</text>';
      seek="attr('zone','stroke-dashoffset',1-p);";
    }else if(k==="rust"){
      art=panel+bar+'<g id="water" stroke="#66edff" stroke-width="1.3" fill="none">'+[68,80,92].map(x=>'<path d="M'+x+' 28v8l-2 4 3 5" pathLength="1" stroke-dasharray="1"/>').join("")+'</g><path id="rust" d="M80 47H60M80 47H100" stroke="#b34215" stroke-width="4.3" pathLength="1" stroke-dasharray="1"/><text x="80" y="68" text-anchor="middle">Reinforcing steel</text>';
      seek="attr('water','stroke-dashoffset',1-.44*p-.56*q);attr('rust','stroke-dashoffset',1-r);";
    }else{
      art='<path d="M28 30H132V52H93L86 45L75 48L68 45L60 52H28Z" fill="url(#mix)"/><path id="flake" d="M60 52L68 45L75 48L86 45L93 52Z" fill="url(#mix)"/>';
      seek="attr('flake','transform','translate(0 '+(15*p*p)+') rotate('+(p*13)+' 76 49)');";
    }
    return draw(f,alpha,{...d,overFootage:alpha,sectionClock:true},defs+'<rect x="7" y="13" width="146" height="64" rx="3" fill="#071c30" opacity=".98"/>'+top+art,
      "const attr=(s,a,v)=>$('#'+s).setAttribute(a,String(v)),opacity=(s,v)=>attr(s,'opacity',v),u=t+D.offset;"+
      "const step=i=>i>=D.times.length?0:ease('inOut',seg(u,D.times[i],D.times[i]+Math.min(.78,((D.times[i+1]??D.span)-D.times[i])*.86)));const p=step(0),q=step(1),r=step(2);"+seek);
  }
};

const trendNames = {cost:"Costs",level:"Water level",pressure:"Pressure",load:"Load",heat:"Temperature",flow:"Flow rate"};
const TREND = {
  motionBounds:[16,94],
  seconds:5,
  html(/** @type {{kind:keyof typeof trendNames,direction:"up"|"down",offset?:number,span?:number,cue:number,actionAt:number}} */ d, /** @type {Frame} */ f, alpha=false){
    if (!Object.hasOwn(trendNames,d.kind) || !["up","down"].includes(d.direction) ||
        !Number.isFinite(d.actionAt) || !(d.cue>=0 && d.cue<d.actionAt && d.actionAt<(d.span??f.seconds))) throw new Error("Invalid change cue");
    const up=d.direction==="up";
    const tick=Array.from({length:13},(_,i)=>'<path transform="rotate('+(-120+20*i)+' 56 45)" d="M56 24v'+(i%3?2:4)+'" stroke="#b9e7fa" stroke-width=".7"/>').join("");
    const pictures={
      cost:'<path d="M24 26V64H92" fill="none" stroke="#b9e7fa" stroke-width=".7"/>'+
        '<path id="moving" d="'+(up?'M27 57L86 30':'M27 30L86 57')+'" pathLength="1" stroke-dasharray="1" stroke="#ffbc56" stroke-width="2"/>',
      pressure:'<circle cx="56" cy="45" r="24" fill="#0c1d2e" stroke="url(#wall)" stroke-width="2"/>'+tick+
        '<path id="moving" d="M55 46L56 26L57 46Z" fill="#ffbc56"/><circle cx="56" cy="45" r="2" fill="#e6f6ff"/>',
      level:'<path d="M19 37L34 64H78L93 37V69H19Z" fill="url(#cut)"/><clipPath id="pool"><path d="M16 32L34 64H78L96 32Z"/></clipPath>'+
        '<g clip-path="url(#pool)"><g id="moving"><rect x="16" y="48" width="80" height="40" fill="#1580a8"/><path d="M16 48H96" stroke="#7ff6ff" stroke-width="1.2"/></g></g>',
      heat:'<rect x="52" y="22" width="8" height="39" rx="4" fill="#092034" stroke="#99bdd0"/><circle cx="56" cy="61" r="7" fill="#ed9242"/>'+
        '<rect id="moving" x="54" y="44" width="4" height="17" fill="#ed9242"/>'+[27,33,39,45,51].map(y=>'<path d="M62 '+y+'h5" stroke="#bbdeed"/>').join(""),
      load:'<path fill="url(#wall)" d="M24 54H88V60H24Z"/><path fill="#89b0c9" d="M34 60l-6 7h12ZM78 60l-6 7h12Z"/>'+
        '<g id="moving" fill="#ffbc56">'+[36,56,76].map(x=>'<path transform="translate('+x+' 52)" d="M-1 -20H1V-5H4L0 0L-4 -5H-1Z"/>').join("")+'</g>',
      flow:'<path fill="url(#wall)" d="M22 32H90V37H22ZM22 55H90V60H22Z"/><path id="moving" d="M22 46H90" stroke="#7aedff" stroke-width="4" stroke-dasharray="7 4"/>'
    };
    return draw(f,alpha,{...d,up,overFootage:alpha,sectionClock:d.span!=null},
      sectionInk+'<g id="trend"><rect x="7" y="13" width="146" height="64" rx="4" fill="#071c30" opacity=".94"/>'+
      pictures[d.kind]+'<path d="M98 22V68" stroke="#547791" stroke-width=".32"/>'+
      '<text x="104" y="34">'+trendNames[d.kind]+'</text><text class="n" x="104" y="66">Schematic</text>'+
      '<g id="direction"><path d="'+(up?'M108 54V42M104 46L108 42L112 46':'M108 42V54M104 50L108 54L112 50')+'" fill="none" stroke="#ffbc56" stroke-width="1.3"/>'+
      '<text class="t" x="116" y="50">'+(up?"Rising":"Falling")+'</text></g></g>',
      "{const clock=t+(D.offset??0);const dt=Math.max(0,clock-D.actionAt),span=Math.min(1.8,((D.span??T)-D.actionAt)*.82),p=ease('inOut',seg(dt,0,span)),x=D.up?p:1-p;"+
      "$('#trend').style.opacity=String(seg(clock,D.cue,D.cue+.24));$('#direction').style.opacity=String(seg(dt,0,.28));"+
      "const item=$('#moving'), set=(a,b)=>item.setAttribute(a,String(b));"+
      "if(D.kind==='cost')set('stroke-dashoffset',1-p);"+
      "if(D.kind==='pressure')set('transform','rotate('+(-60+120*x)+' 56 45)');"+
      "if(D.kind==='level')set('transform','translate(0 '+(8-20*x)+')');"+
      "if(D.kind==='heat'){set('y',50-21*x);set('height',11+21*x);}"+
      "if(D.kind==='load')set('transform','translate(0 52) scale(1 '+(.58+.82*x)+') translate(0 -52)');"+
      "if(D.kind==='flow'){const a=Math.min(dt,span),area=a*a/(2*span)+Math.max(0,dt-span);set('stroke-dashoffset',-12*clock-26*(D.up?area:clock-area));}}");
  }
};

// A boundary, not a site reconstruction. Neither a breach nor a water
// level is asserted by an entry or exit statement.
const FLOW_PATH={
  seconds:4,
  html(/** @type {{kind:"enter"|"leave"|"pass"|"across",fluid:string,object:string,actionAt:number,offset:number,span:number}} */ d,/** @type {Frame} */ f,alpha=false){
    if(!["enter","leave","pass","across"].includes(d.kind)||![d.fluid,d.object].every(v=>/^[a-z ]{1,20}$/.test(v))||
        !(d.offset>=0&&d.offset<d.span&&d.span<=10&&d.actionAt>=0&&d.actionAt<d.span))throw Error("Invalid flow evidence");
    const across=d.kind==="across",pass=d.kind==="pass"||across,out=d.kind==="leave";
    const x=out?115:23,end=pass?137:out?23:115;
    const name=(/** @type {string} */ v)=>esc(v[0].toUpperCase()+v.slice(1));
    const boundary=across?'M30 58H130':pass?'M42 33H118M42 58H118':'M81 39V28H142V62H81V51';
    const title=across?"Across":pass?"Through":out?"Out of":"Into";
    const marks=Array.from({length:8},(_,i)=>'<circle id="drop'+i+'" cy="'+(42+(i*5%7))+'" r=".92" fill="#cef7fc"/>').join("");
    return draw(f,alpha,{...d,sectionClock:true,overFootage:alpha,x,end},sectionInk+
      '<rect x="7" y="13" width="146" height="64" rx="3" fill="#071c30" opacity=".98"/>'+
      '<text class="t" x="15" y="24">'+name(d.fluid)+'</text><text class="n" x="145" y="24" text-anchor="end">Schematic</text>'+
      '<path d="'+boundary+'" fill="none" stroke="url(#wall)" stroke-width="3"/>'+
      '<text x="'+(pass?80:111)+'" y="70" text-anchor="middle">'+name(d.object)+'</text>'+
      '<g id="current"><path id="stream" fill="none" stroke="#127593" stroke-width="8" stroke-linecap="round"/>'+marks+
      '<path id="tip" fill="#ffbe59" d="M0 0L-8 -6V6Z"/><text x="16" y="70">'+title+'</text></g>',
      "const dt=t+D.offset-D.actionAt,p=seg(dt,0,Math.min(1.3,(D.span-D.actionAt)*.78)),dx=D.end-D.x,tip=D.x+dx*p;"+
      "$('#current').style.opacity=String(seg(dt,0,.14));$('#stream').setAttribute('d','M'+D.x+' 45H'+tip);"+
      "$('#tip').setAttribute('transform','translate('+tip+' 45) scale('+Math.sign(dx)+' 1)');"+
      "for(let i=0;i<8;i++)$('#drop'+i).setAttribute('cx',D.x+dx*p*.9*((i/8+Math.max(0,dt)*.46)%1));");
  }
};

// Animated sections for operations with an explicit spoken action. The
// geometry is schematic. Nothing here extrapolates measured rates or forces.
const cross = '<path d="M80 17V73M53 45H107" stroke="#88a7c1" stroke-width=".55" stroke-dasharray="2 2"/>';
const housing = '<circle cx="80" cy="45" r="24" fill="#142e45" stroke="url(#wall)" stroke-width="3"/>'+cross;
const column = '<path fill="url(#wall)" d="M64 20H68V70H64ZM92 20H96V70H92Z"/>';
const liquid = '<linearGradient id="deep" x2="0" y2="1"><stop stop-color="#298eab"/><stop offset="1" stop-color="#0b253d"/></linearGradient>';
const flecks = Array.from({length:14},(_,i)=>'<circle class="gas" r="'+(1+i%4*.48)+'" stroke="#c0faff" stroke-width=".42" fill="#65e4ff" fill-opacity=".35"/>').join("");
const stack = '<g fill="url(#wall)">'+[0,1,2].map(i=>'<rect x="64" y="'+(40+i*7)+'" width="32" height="5.6" rx="1"/>').join("")+'<path fill="#19384b" d="M75 37H85V62H75Z"/></g>';
/** @satisfies {Record<string, [string,string,string,string]>} */
const operations = {
  waterColumn:["Surface","Seabed",
    '<defs>'+liquid+'</defs><path d="M51 24H109V65H51Z" fill="url(#deep)"/><path d="M51 24H109" stroke="#91f7ff"/><path d="M51 65H109V71H51Z" fill="url(#cut)"/><path d="M51 65H109" stroke="#bda480"/>'+
    '<path id="depthLine" d="M80 24V65" stroke="#ffca65" stroke-width="1.3" pathLength="1" stroke-dasharray="1"/><path id="mark" d="M77 23L80 26L83 23" fill="none" stroke="#ffca65"/><text id="depth" x="95" y="49" text-anchor="middle" style="font-size:4px"></text>',
    "$('#depthLine').setAttribute('stroke-dashoffset',String(1-p));move('#mark',0,39*p);$('#depth').textContent=D.label;$('#depth').style.opacity=String(seg(p,.48,.84));"],
  expandingGas:["Gas","Rising",
    '<path d="M68 20H92V70H68Z" fill="#15405a"/>'+column+'<clipPath id="boreClip"><rect x="68" y="20" width="24" height="50"/></clipPath><g clip-path="url(#boreClip)">'+flecks+'</g>',
    "$$('.gas').forEach((b,i)=>{const y=(i*17.37+u*(12+i%5))%56;b.setAttribute('cx',String(72+i*7%17+Math.sin(i+y*.15)));b.setAttribute('cy',String(73-y));});"],
  blockedRam:["Off center","Open gap",
    housing+'<path id="leftBlade" d="M38 36H56L61 45L56 54H38Z" fill="url(#wall)"/><path id="rightBlade" d="M122 36H104L99 45L104 54H122Z" fill="url(#wall)"/>'+
    '<circle cx="80" cy="35" r="10" fill="#0c2438" stroke="#ffbd55" stroke-width="2.6"/><path id="gap" d="M76 53V58M76 56H84M84 53V58" stroke="#ff8466" fill="none" stroke-width="1.1"/>',
    "move('#leftBlade',13.7*p,0);move('#rightBlade',-13.7*p,0);$('#gap').style.opacity=String(seg(p,.65,.94));"],
  pipeBuckling:["Centerline","Bent pipe",
    '<path d="M80 18V72" stroke="#82adcc" stroke-dasharray="2 2"/><path d="M53 20V70M107 20V70" stroke="#779bb9" stroke-width="2"/>'+
    '<path id="outer" stroke="#b4d3e6" stroke-width="11" fill="none"/><path id="inner" stroke="#173f56" stroke-width="6.8" fill="none"/><circle id="offset" cx="80" cy="45" r="1.6" fill="#ffd17a"/>',
    "const x=80+23*p;for(const id of ['#outer','#inner'])$(id).setAttribute('d','M80 20C'+x+' 32 '+x+' 58 80 70');move('#offset',17.25*p,0);"],
  podDischarge:["Battery","Charge lost",
    '<rect x="55" y="32" width="48" height="26" rx="3" stroke="url(#wall)" stroke-width="2" fill="#102a3b"/><path d="M104 39H108V51H104Z" fill="#b9d0de"/>'+
    '<rect id="charge" x="59" y="36" width="40" height="18" rx="1" fill="#59dfcc"/><path id="warning" d="M73 38L87 52M87 38L73 52" stroke="#ff8068" stroke-width="2"/>',
    "$('#charge').setAttribute('width',String(40*(1-p)));$('#warning').style.opacity=String(seg(p,.8,1));"],
  valveWiring:["Valve","Wiring fault",
    '<path d="M51 49H109V59H51Z" stroke="#98b8cf" fill="#204766"/><path d="M71 47L89 61V47L71 61Z" fill="url(#wall)"/><path d="M80 35V54" stroke="#cddde6" stroke-width="2"/>'+
    '<rect x="72" y="27" width="16" height="10" rx="2" fill="#6385a1"/><path id="wire" d="M106 21H94V32H88" fill="none" stroke="#ffca6b" stroke-width="1.3" pathLength="1" stroke-dasharray="1"/>'+
    '<path id="fault" d="M90 28L98 36M90 36L98 28" stroke="#ff7467" stroke-width="1.7"/>',
    "$('#wire').setAttribute('stroke-dashoffset',String(1-p));$('#fault').style.opacity=String(seg(p,.55,.86));"],
  stackLift:["Seabed","Lift",
    '<path d="M47 63H113V71H47Z" fill="url(#cut)"/><path d="M47 63H113" stroke="#b59c7c"/><g id="lift">'+stack+'</g><path id="rise" d="M104 58V37L101 40M104 37L107 40" stroke="#ffca6b" fill="none" stroke-width="1.3"/>',
    "move('#lift',0,-19*p);$('#rise').style.opacity=String(p);"],
  lineReading:["Kill line","Zero",
    '<circle cx="80" cy="45" r="23" fill="#0c2336" stroke="url(#wall)" stroke-width="2.2"/>'+
    Array.from({length:13},(_,i)=>'<path transform="rotate('+(i*20-120)+' 80 45)" d="M80 25V28" stroke="#94b8d3"/>').join("")+
    '<g id="reading"><path d="M80 45L65 53" stroke="#ffc65e" stroke-width="1.7"/><circle cx="80" cy="45" r="2" fill="#ffca6b"/><text x="80" y="61" text-anchor="middle" class="v">0</text></g>',
    "$('#reading').style.opacity=String(seg(p,0,.36));"],
  slurryReturn:["Casing","Cement",
    '<path d="M52 19V69H108V19" stroke="#a19683" fill="none" stroke-width="2"/>'+column.replaceAll('V70','V60')+
    '<path id="down" d="M80 21V64" stroke="#ffb250" stroke-width="10" pathLength="1" stroke-dasharray="1"/>'+
    '<g fill="none" stroke="#ffb250" stroke-width="8"><path class="return" d="M80 64H58V23" pathLength="1" stroke-dasharray="1"/><path class="return" d="M80 64H102V23" pathLength="1" stroke-dasharray="1"/></g>',
    "$('#down').setAttribute('stroke-dashoffset',String(1-seg(p,0,.42)));$$('.return').forEach(e=>e.setAttribute('stroke-dashoffset',String(1-seg(p,.42,1))));"],
  fluidContrast:["Heavy mud","Seawater",
    '<g stroke="#a8c9d8" stroke-width="1.2" fill="none"><path d="M52 21V66H72V21M88 21V66H108V21"/></g>'+
    '<path d="M53 30H71V65H53Z" fill="#b77740"/><rect id="water" x="89" y="30" width="18" height="35" fill="#31b8de"/><path id="swap" d="M75 45H85L82 42M85 45L82 48" stroke="#ffc266" stroke-width="1.2" fill="none"/>',
    "$('#water').style.opacity=String(p);$('#swap').style.opacity=String(seg(p,0,.35));"],
};
export const OPERATION_NAMES = Object.keys(operations);
/** @param {keyof typeof operations} kind */
function operatingView(kind) {
  return {seconds:5,motionBounds:[47,113],html(/** @type {{actionAt?:number,label?:string}} */ data,/** @type {Frame} */ f,alpha=false){
    const [a,b,body,seek]=operations[kind];
    return draw(f,alpha,{overFootage:alpha,actionAt:data.actionAt??1,label:data.label??""},
      sectionInk+'<rect x="7" y="13" width="146" height="64" rx="4" fill="#081c2e" opacity=".95"/>'+
      '<path d="M46 18V72M114 18V72" stroke="#84b1cc" opacity=".18" stroke-width=".35"/>'+body+
      '<text x="27" y="37" text-anchor="middle">'+esc(a)+'</text><text id="result" x="133" y="53" text-anchor="middle" fill="#ffbd62">'+esc(b)+'</text>'+
      '<text class="n" x="12" y="72">Schematic</text>',
      "const u=Math.max(0,t-D.actionAt),p=ease('inOut',seg(t,D.actionAt,D.actionAt+.85*(T-D.actionAt)));"+
      "const move=(s,x,y)=>$(s).setAttribute('transform','translate('+x+' '+y+')');"+
      "$('#result').style.opacity=String(seg(t,D.actionAt,D.actionAt+.3));"+seek);
  }};
}

export const ENGINEER_TEMPLATES = { ...Object.fromEntries(OPERATION_NAMES.map(k=>[k,operatingView(/** @type {keyof typeof operations} */ (k))])), ...STUDY_VIEWS, flowPath:FLOW_PATH, sectionStudy:STUDY, trend:TREND, gauges: GAUGES, trace: TRACE, barriers: BARRIERS, depth: DEPTH, links: LINKS, onPicture: ONPICTURE, ...Object.fromEntries(Object.keys(sectionViews).map(k => [k, anatomy(/** @type {keyof typeof sectionViews} */ (k))])), ...Object.fromEntries(Object.keys(supports).map(k=>[k,supportView(/** @type {keyof typeof supports} */ (k))])) };
