// Zupona motion kit: the animated graphics the engineering-disaster films were missing, in the SAME renderer
// as every other graphic (templates.mjs page(), render-graphic.mjs, from-shot.mjs). Four templates, each a
// pure function of time (window.__seek), each labelled and honest (a schematic says "not to scale"; a chart
// shows its source; a map credits Natural Earth):
//   mechanism  a line drawing that builds step by step (draw-on strokes, a flow front, a part that fails),
//              from a small JSON spec the brain or the plan can fill, or from a preset (well, cement, buckling)
//   geomap     a vector map that zooms from the region to the site, a pulsing marker and a label
//   datachart  bars that grow with counting numbers, or a line that draws left to right with its points
//   callout    one key number counting up with its words rising in, never more than 4 words a line
// Palette: navy ground, paper ink, cyan (fluid, data), orange (the one accent), red (failure only).
import { deflateSync } from "node:zlib";
import { page, esc } from "./templates.mjs";
import { mapSvg } from "../maps.mjs";

/** @typedef {{ width: number, height: number, fps: number, seconds: number }} Frame */

export const TONE = Object.freeze({ steel: "#8FA6B8", cyan: "#4FD1E8", orange: "#F2A93B", red: "#E5533D", paper: "#F1EADB" });
const NAVY = "#0B1B2E";

/** At most 4 words on one on-screen line. @param {unknown} s */
export const cap4 = (s) => String(s ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 4).join(" ");
/** Split a phrase into on-screen lines of at most 4 words. @param {unknown} s */
export const lines4 = (s) => { const w = String(s ?? "").trim().split(/\s+/).filter(Boolean); const out = []; for (let i = 0; i < w.length; i += 4) out.push(w.slice(i, i + 4).join(" ")); return out; };

/** A 128 px film-grain tile (seeded, so every render is identical) as a data URI: cheap to paint, unlike a per-frame noise filter. */
const GRAIN_TILE = (() => {
  const n = 128, raw = Buffer.alloc((n + 1) * n);
  let x = 12345;
  for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; raw[r * (n + 1) + 1 + c] = 96 + (x >>> 24) % 64; }
  const crc = (/** @type {Buffer} */ b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (/** @type {string} */ t, /** @type {Buffer} */ d) => { const h = Buffer.alloc(8); h.writeUInt32BE(d.length, 0); h.write(t, 4); const body = Buffer.concat([h.subarray(4), d]); const e = Buffer.alloc(4); e.writeUInt32BE(crc(body), 0); return Buffer.concat([h.subarray(0, 4), body, e]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 0;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString("base64")}`;
})();
const GRAIN = `<div class="gr"></div>`;
const GRAIN_JS = `const bg=$('.bgn');if(bg)bg.style.background='radial-gradient(ellipse at '+(50+14*Math.sin(t*.45))+'% '+(40+8*Math.cos(t*.35))+'%,#17324e 0%,${NAVY} 55%,#07121f 100%)';const bp=$('.bpg');if(bp)bp.style.backgroundPosition=(t*1.4)+'em '+(t*.8)+'em';const gr=$('.gr');if(gr){const k=Math.floor(t*24);gr.style.backgroundPosition=((k*37)%128)+'px '+((k*91)%128)+'px';}`;

const CHROME_CSS = `
.gr{position:absolute;inset:0;background:url(${GRAIN_TILE});background-size:${64}px;mix-blend-mode:overlay;opacity:.16;pointer-events:none}
.bgn{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,#12283f 0%,${NAVY} 55%,#07121f 100%)}
.bpg{position:absolute;inset:0;background-image:linear-gradient(rgba(79,209,232,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(79,209,232,.055) 1px,transparent 1px);background-size:6em 6em}
.kick{position:absolute;left:6%;top:5.6%;font:800 2.5em var(--text);letter-spacing:.16em;text-transform:uppercase;color:${TONE.cyan}}
.kick i{display:block;height:.22em;width:0;background:${TONE.orange};margin-top:.55em}
.foot{position:absolute;right:6%;bottom:5.8%;font:500 2em var(--text);color:rgba(238,240,234,.66);text-align:right;line-height:1.3}
.vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 46%,transparent 52%,rgba(2,8,16,.62) 100%);pointer-events:none}
`;

/** Background, kicker, footer, grade. @param {{ kicker?: string, foot?: string[] }} c @param {string} inner */
function chrome(c, inner) {
  const foot = (c.foot ?? []).filter(Boolean).map((l) => `<div>${esc(l)}</div>`).join("");
  return `<div class="bgn"></div><div class="bpg"></div>${inner}${c.kicker ? `<div class="kick">${esc(cap4(c.kicker))}<i></i></div>` : ""}${foot ? `<div class="foot">${foot}</div>` : ""}<div class="vig"></div>${GRAIN}`;
}
/**
 * Every kit graphic drifts: the whole frame pushes in by KIT_PUSH over its length, so no stretch of a held
 * graphic (a callout resting on its number) is a frozen picture. Backgrounds scale with it; text stays inside
 * the 6 % safe margins, so the push never crops a line.
 * @param {Parameters<typeof page>[0]} p
 */
function kitPage(p) {
  return page({ ...p, seek: `${p.seek};{const st=$('.stage');if(st){st.style.transformOrigin='50% 50%';st.style.transform='scale('+(1+${KIT_PUSH}*t/T)+') translate('+(-0.35*Math.sin(t*.4))+'%,'+(0.25*Math.cos(t*.33))+'%)';}}` });
}
/** The slow push every kit graphic carries over its whole length (2.4 %). */
export const KIT_PUSH = 0.024;
const KICK_JS = `${GRAIN_JS}const kk=$('.kick i');if(kk)kk.style.width=(9*ease('out',seg(t,.15,.9)))+'em';`;

// ---------------------------------------------------------------------------------------------- mechanism

/**
 * @typedef {{ id?: string, kind: "path" | "rect" | "line" | "circle" | "poly" | "arrow", step?: number, tone?: keyof typeof TONE, w?: number,
 *   fill?: number, d?: string, x?: number, y?: number, width?: number, height?: number, x1?: number, y1?: number, x2?: number, y2?: number,
 *   cx?: number, cy?: number, r?: number, points?: string, label?: { text: string, x: number, y: number, anchor?: "start" | "middle" | "end" },
 *   to?: { d: string, step: number }, failAt?: number }} MechPart
 * @typedef {{ title?: string, source?: string, dy?: number, steps: (string | { note: string })[], parts: MechPart[],
 *   flows?: { d: string, step?: number, tone?: keyof typeof TONE, speed?: number, w?: number, failAt?: number }[] }} MechSpec
 */

/** Numbers in a path, to check that a morph has the same shape at both ends. @param {string} d */
const nums = (d) => (String(d).match(/-?\d*\.?\d+/g) ?? []).length;

/**
 * Check and complete a mechanism spec. Throws on a spec that cannot be drawn, so a test or the planner
 * hears about it; the film's render path catches and keeps its old card.
 * @param {MechSpec} d
 */
export function normMechanism(d) {
  if (!d || !Array.isArray(d.parts) || !d.parts.length) throw new Error("mechanism: parts[] is required");
  const steps = (Array.isArray(d.steps) && d.steps.length ? d.steps : [""]).slice(0, 6).map((s) => cap4(typeof s === "string" ? s : s?.note));
  const n = steps.length;
  const at = (/** @type {unknown} */ s) => Math.min(n - 1, Math.max(0, Math.round(Number(s) || 0)));
  const parts = d.parts.slice(0, 40).map((p, i) => {
    const q = { tone: "steel", ...p, step: at(p.step), ...(p.label ? { label: { anchor: "start", ...p.label, text: cap4(p.label.text) } } : {}) };
    if (p.to) {
      if (p.kind !== "path" || !p.d || nums(p.d) !== nums(p.to.d)) throw new Error(`mechanism: part ${i} morph needs two paths with the same number of coordinates`);
      q.to = { d: p.to.d, step: at(p.to.step) };
    }
    if (p.failAt !== undefined) q.failAt = at(p.failAt);
    return /** @type {MechPart & { step: number, tone: keyof typeof TONE }} */ (q);
  });
  const flows = (d.flows ?? []).slice(0, 12).map((f) => ({ tone: /** @type {keyof typeof TONE} */ ("cyan"), speed: 0.4, w: 0.7, ...f, step: at(f.step) }));
  return { dy: Number(d.dy) || 0, title: cap4(d.title ?? ""), source: String(d.source ?? "").slice(0, 90), steps, n, parts, flows };
}

/** @param {ReturnType<typeof normMechanism>["parts"][number]} p */
function partSvg(p) {
  const col = TONE[p.tone] ?? TONE.steel;
  const sw = p.w ?? (p.kind === "path" || p.kind === "line" || p.kind === "arrow" ? 0.7 : 0.5);
  const attrs = `class="p" pathLength="1" data-step="${p.step}" data-col="${col}" data-fill="${p.fill ?? (p.kind === "rect" || p.kind === "circle" || p.kind === "poly" ? 0.22 : 0)}"${p.failAt !== undefined ? ` data-fail="${p.failAt}"` : ""}${p.to ? ` data-d0="${esc(p.d)}" data-d1="${esc(p.to.d)}" data-mstep="${p.to.step}"` : ""} style="stroke:${col};fill:${col};fill-opacity:0;stroke-width:${sw};stroke-dasharray:1 1.02;stroke-dashoffset:1;stroke-linejoin:round;stroke-linecap:butt;vector-effect:none"`;
  let el = "";
  if (p.kind === "path") el = `<path ${attrs} d="${esc(p.d)}"/>`;
  else if (p.kind === "rect") el = `<rect ${attrs} x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}"/>`;
  else if (p.kind === "line") el = `<line ${attrs} x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}"/>`;
  else if (p.kind === "circle") el = `<circle ${attrs} cx="${p.cx}" cy="${p.cy}" r="${p.r}"/>`;
  else if (p.kind === "poly") el = `<polygon ${attrs} points="${esc(p.points)}"/>`;
  else if (p.kind === "arrow") {
    const [x1, y1, x2, y2] = [p.x1 ?? 0, p.y1 ?? 0, p.x2 ?? 0, p.y2 ?? 0];
    const a = Math.atan2(y2 - y1, x2 - x1), h = 2.4, s = (/** @type {number} */ k) => [x2 - h * Math.cos(a + k), y2 - h * Math.sin(a + k)].map((v) => v.toFixed(2)).join(",");
    el = `<line ${attrs.replace('data-fill="0"', 'data-fill="0"')} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><polygon class="head" data-step="${p.step}" points="${x2},${y2} ${s(0.45)} ${s(-0.45)}" style="fill:${col};opacity:0"/>`;
  }
  const lab = p.label ? `<text class="l" data-step="${p.step}" x="${p.label.x}" y="${p.label.y}" text-anchor="${p.label.anchor}">${esc(p.label.text)}</text>` : "";
  return el + lab;
}

export const MECHANISM = {
  seconds: 7,
  /** @param {MechSpec} d @param {Frame} f @param {boolean} [alpha] */
  html(d, f, alpha = false) {
    const m = normMechanism(d);
    const flows = m.flows.map((fl, i) => {
      const col = TONE[fl.tone] ?? TONE.cyan;
      return `<mask id="mk${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="90"><path class="mk" data-step="${fl.step}" pathLength="1" d="${esc(fl.d)}" style="stroke:#fff;stroke-width:${(fl.w ?? 0.7) * 3};fill:none;stroke-dasharray:1 1.02;stroke-dashoffset:1"/></mask>`
        + `<path class="fl" data-step="${fl.step}" data-speed="${fl.speed}" data-col="${col}"${fl.failAt !== undefined ? ` data-fail="${fl.failAt}"` : ""} pathLength="1" mask="url(#mk${i})" d="${esc(fl.d)}" style="stroke:${col};stroke-width:${fl.w ?? 0.7};fill:none;stroke-dasharray:.016 .026;stroke-linecap:round;opacity:0"/>`;
    }).join("");
    const caps = m.steps.map((s, i) => `<div class="cap" data-i="${i}">${esc(s)}</div>`).join("");
    const pips = m.steps.map((_, i) => `<b data-i="${i}"></b>`).join("");
    const body = chrome({ kicker: m.title, foot: [m.source ? `Source: ${m.source}` : "", "Schematic, not to scale"] },
      `<svg class="dg" viewBox="0 ${m.dy} 160 90" preserveAspectRatio="xMidYMid meet">${m.parts.map(partSvg).join("")}${flows}</svg>${caps}<div class="pips">${pips}</div>`);
    return kitPage({ frame: f, alpha, data: m, body, ground: "night",
      css: `${CHROME_CSS}
.dg{position:absolute;inset:0;width:100%;height:100%}
.dg text.l{font:800 3.1px var(--text);fill:${TONE.paper};paint-order:stroke;stroke:${NAVY};stroke-width:1.1px;stroke-linejoin:round;opacity:0}
.cap{position:absolute;left:6%;bottom:9.5%;font:800 5.4em var(--display);color:#EEF0EA;opacity:0;letter-spacing:-.01em;text-shadow:0 .08em .5em rgba(0,0,0,.6)}
.pips{position:absolute;left:6%;bottom:5.8%;display:flex;gap:.7em}.pips b{width:3.2em;height:.4em;background:rgba(238,240,234,.2);border-radius:.2em}`,
      seek: `${KICK_JS}
const N=D.n,intro=.5,tail=.8,w=(T-intro-tail)/N,S=(s)=>intro+s*w,RED='${TONE.red}';
const nr=/-?\\d*\\.?\\d+/g;const morph=(a,b,p)=>{let i=0;const nb=b.match(nr);return a.replace(nr,(m)=>String(Number(m)+(Number(nb[i++])-Number(m))*p));};
$$('.p').forEach((e)=>{const s=+e.dataset.step,a=S(s);const p=ease('out',seg(t,a,a+w*.55));e.style.strokeDashoffset=String(1-p);
 const f=+e.dataset.fill;if(f)e.style.fillOpacity=String(f*seg(t,a+w*.3,a+w*.7));
 if(e.dataset.d1){const ms=S(+e.dataset.mstep);e.setAttribute('d',morph(e.dataset.d0,e.dataset.d1,ease('inOut',seg(t,ms,ms+w*.8))));}
 if(e.dataset.fail!==undefined){const fs=S(+e.dataset.fail),k=seg(t,fs,fs+.3);const c=k>0?RED:e.dataset.col;e.style.stroke=c;e.style.fill=c;if(k>0){if(f)e.style.fillOpacity=String(Math.max(f,.38)*k);e.style.transform='translate('+(Math.sin(t*70)*.45*(1-seg(t,fs+.3,fs+1.3)))+'px,0)';}}});
$$('.head').forEach((e)=>{const a=S(+e.dataset.step);e.style.opacity=String(seg(t,a+w*.45,a+w*.6));});
$$('.l').forEach((e)=>{const a=S(+e.dataset.step);const p=ease('out',seg(t,a+w*.35,a+w*.65));e.style.opacity=String(p);e.setAttribute('transform','translate(0,'+(1.2*(1-p))+')');});
$$('.mk').forEach((e)=>{const a=S(+e.dataset.step);e.style.strokeDashoffset=String(1-ease('inOut',seg(t,a,a+w*.8)));});
$$('.fl').forEach((e)=>{const a=S(+e.dataset.step);e.style.opacity=String(seg(t,a,a+.2));e.style.strokeDashoffset=String(-(t*(+e.dataset.speed)));
 if(e.dataset.fail!==undefined){const fs=S(+e.dataset.fail);e.style.stroke=t>=fs?RED:e.dataset.col;}});
$$('.cap').forEach((e)=>{const i=+e.dataset.i,a=S(i)+.1;const inn=ease('out',seg(t,a,a+.45)),out=i<N-1?seg(t,S(i+1)-.1,S(i+1)+.1):0;e.style.opacity=String(inn*(1-out));e.style.transform='translateY('+(.5*(1-inn))+'em)';});
$$('.pips b').forEach((e)=>{const i=+e.dataset.i;e.style.background=t>=S(i)?'${TONE.orange}':'rgba(238,240,234,.2)';});
const fo=ease('inOut',seg(t,T-.35,T));$('.dg').style.opacity=String(1-fo*.0);`,
    });
  },
};

/** Ready-made specs for the mechanisms this niche explains again and again. All coordinates are in a 160 x 90 box. @type {Record<string, MechSpec>} */
export const MECH_PRESETS = {
  well: {
    title: "Well pressure",
    dy: 6,
    steps: ["Sealed well", "Cement holds back", "Pressure builds below", "Barrier fails"],
    parts: [
      { kind: "line", x1: 8, y1: 24, x2: 152, y2: 24, tone: "steel", step: 0, label: { text: "Seabed", x: 10, y: 21.5 } },
      { kind: "line", x1: 70, y1: 24, x2: 70, y2: 74, tone: "steel", step: 0, w: 0.9, label: { text: "Casing", x: 66, y: 56, anchor: "end" } },
      { kind: "line", x1: 90, y1: 24, x2: 90, y2: 74, tone: "steel", step: 0, w: 0.9 },
      { kind: "rect", x: 77, y: 14, width: 6, height: 60, tone: "cyan", step: 0, fill: 0.3, label: { text: "Drill pipe", x: 96, y: 46 } },
      { kind: "rect", x: 70, y: 60, width: 20, height: 12, tone: "orange", step: 1, fill: 0.4, failAt: 3, label: { text: "Cement barrier", x: 94, y: 67 } },
      { kind: "path", d: "M30,79 Q80,73 130,79 L130,81 L30,81 Z", tone: "cyan", step: 2, fill: 0.38, label: { text: "Gas reservoir", x: 34, y: 74.5 } },
      { kind: "arrow", x1: 73.5, y1: 75.5, x2: 73.5, y2: 66.5, tone: "cyan", step: 2, w: 0.8 },
      { kind: "arrow", x1: 86.5, y1: 75.5, x2: 86.5, y2: 66.5, tone: "cyan", step: 2, w: 0.8, label: { text: "Rising pressure", x: 96, y: 74.5 } },
    ],
    flows: [
      { d: "M73.5,68 L73.5,16", step: 3, tone: "orange", speed: 0.5, w: 0.8 },
      { d: "M86.5,68 L86.5,16", step: 3, tone: "orange", speed: 0.5, w: 0.8 },
    ],
  },
  cement: {
    title: "Cement barrier",
    steps: ["Casing in rock", "Cement seals the gap", "A channel opens", "Gas escapes"],
    parts: [
      { kind: "line", x1: 46, y1: 16, x2: 46, y2: 74, tone: "steel", step: 0, w: 0.9, label: { text: "Rock wall", x: 42, y: 46, anchor: "end" } },
      { kind: "line", x1: 114, y1: 16, x2: 114, y2: 74, tone: "steel", step: 0, w: 0.9 },
      { kind: "rect", x: 72, y: 16, width: 16, height: 58, tone: "steel", step: 0, fill: 0.2, label: { text: "Casing", x: 70, y: 28, anchor: "end" } },
      { kind: "rect", x: 46, y: 40, width: 26, height: 34, tone: "orange", step: 1, fill: 0.38, label: { text: "Cement", x: 118, y: 62 } },
      { kind: "rect", x: 88, y: 40, width: 26, height: 34, tone: "orange", step: 1, fill: 0.38 },
      { kind: "path", d: "M96,74 C92,66 100,58 94,50 C90,44 98,42 96,36", tone: "red", step: 2, w: 0.9, label: { text: "Gas channel", x: 118, y: 46 } },
    ],
    flows: [{ d: "M96,74 C92,66 100,58 94,50 C90,44 98,42 96,36 L96,18", step: 3, tone: "cyan", speed: 0.5, w: 0.9 }],
  },
  buckling: {
    title: "Column buckling",
    steps: ["Column carries load", "Load keeps rising", "Column buckles"],
    parts: [
      { kind: "rect", x: 60, y: 72, width: 40, height: 3, tone: "steel", step: 0, fill: 0.5, label: { text: "Foundation", x: 104, y: 75 } },
      { kind: "rect", x: 66, y: 18, width: 28, height: 3, tone: "steel", step: 0, fill: 0.5 },
      { kind: "path", d: "M80,72 C80,56 80,36 80,21", tone: "cyan", step: 0, w: 1.1, failAt: 2, to: { d: "M80,72 C80,56 97,38 80,21", step: 2 }, label: { text: "Steel column", x: 56, y: 48, anchor: "end" } },
      { kind: "arrow", x1: 70, y1: 6, x2: 70, y2: 16, tone: "orange", step: 1, w: 0.8 },
      { kind: "arrow", x1: 80, y1: 6, x2: 80, y2: 16, tone: "orange", step: 1, w: 0.8 },
      { kind: "arrow", x1: 90, y1: 6, x2: 90, y2: 16, tone: "orange", step: 1, w: 0.8, label: { text: "Compressive load", x: 98, y: 12 } },
    ],
    flows: [],
  },
};

/**
 * Which preset (if any) explains this sentence. The BOP keeps its own older drawing (templates.mjs), so
 * a preventer sentence returns null here.
 * @param {string} text @returns {keyof typeof MECH_PRESETS | null}
 */
export function mechanismPresetFor(text) {
  const t = String(text ?? "");
  if (/\b(blowout preventer|bop|rams?|shear(?:ed)?)\b/i.test(t)) return null;
  if (/\b(buckl\w*|columns?|compress\w*|struts?)\b/i.test(t)) return "buckling";
  if (/\b(cement|barrier|casing)\b/i.test(t)) return "cement";
  if (/\b(well|riser|drill ?pipe|gas kick|pressure|blowout)\b/i.test(t)) return "well";
  return null;
}

/** A preset as a spec for a graphic shot, with the sentence's own words as the caption trail. @param {keyof typeof MECH_PRESETS} name @param {{ source?: string }} [o] */
export function presetSpec(name, o = {}) {
  return { ...structuredClone(MECH_PRESETS[name]), ...(o.source ? { source: o.source } : {}) };
}

// ---------------------------------------------------------------------------------------------- geomap

export const GEOMAP = {
  seconds: 6,
  /** @param {{ lat: number, lon: number, label?: string, context?: string, source?: string }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const lat = Number(d.lat), lon = Number(d.lon);
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Error("geomap: lat and lon are required");
    const K = 4, FINAL_DEG = 13;
    // One vector map four times the frame, so the whole zoom is crisp; the page scales it down to the region and back up to the site.
    const svg = mapSvg({ lat, lon, width: f.width * K, height: f.height * K, spanDeg: FINAL_DEG * K })
      .replace(/<g transform="translate\([^"]*\)">[\s\S]*?<\/g>(?=<\/svg>)/, "")
      .replaceAll("#bef264", TONE.cyan).replace("#11252a", "#12283f").replace("#070f11", "#07121f").replace("#26402f", "#16394a").replace("#1a2a23", "#12283a").replace("#3b5a4a", "#3a6a86");
    const label = cap4(d.label ?? "");
    const ns = lat >= 0 ? "N" : "S", ew = lon >= 0 ? "E" : "W";
    const coord = `${Math.abs(lat).toFixed(2)}°${ns}  ${Math.abs(lon).toFixed(2)}°${ew}`;
    const body = chrome({ kicker: d.context ? cap4(d.context) : "Location", foot: [d.source ? `Source: ${d.source}` : "", "Map: Natural Earth (public domain)"] },
      `<div id="world" style="position:absolute;left:50%;top:50%;width:${f.width * K}px;height:${f.height * K}px;transform:translate(-50%,-50%) scale(${1 / K});transform-origin:50% 50%;will-change:transform">${svg}</div>`
      + `<div class="pin"><i class="r r0"></i><i class="r r1"></i><i class="r r2"></i><b></b></div>`
      + `<div class="tag"><div class="nm">${esc(label)}</div><div class="co">${esc(coord)}</div></div>`);
    return kitPage({ frame: f, alpha, data: { K }, body, ground: "night",
      css: `${CHROME_CSS}
.pin{position:absolute;left:50%;top:50%;width:0;height:0;opacity:0}.pin b{position:absolute;left:-1.1em;top:-1.1em;width:2.2em;height:2.2em;border-radius:50%;background:${TONE.orange};box-shadow:0 0 0 .35em rgba(11,27,46,.8),0 0 2.4em ${TONE.orange}}
.pin .r{position:absolute;left:-5em;top:-5em;width:10em;height:10em;border-radius:50%;border:.28em solid ${TONE.orange};opacity:0}
.tag{position:absolute;left:calc(50% + 4em);top:calc(50% - 8.4em);opacity:0}
.tag .nm{font:800 6.4em var(--display);color:#EEF0EA;text-shadow:0 .06em .4em rgba(0,0,0,.85);line-height:1}
.tag .co{margin-top:.5em;font:700 2.5em var(--text);letter-spacing:.14em;color:${TONE.cyan};text-shadow:0 .1em .4em rgba(0,0,0,.9)}`,
      seek: `${KICK_JS}
const z=ease('inOut',seg(t,.6,T-1.5));const s=(1/D.K)*Math.pow(D.K,z);$('#world').style.transform='translate(-50%,-50%) scale('+s+')';
const pa=seg(t,T-2.1,T-1.5);$('.pin').style.opacity=String(pa);$('.pin b').style.transform='scale('+(.4+.6*ease('out',pa))+')';
$$('.pin .r').forEach((e,i)=>{const k=((t-(T-1.6)+i*.55)/1.65);const ph=k-Math.floor(k);const on=t>T-1.6?1:0;e.style.opacity=String(on*(1-ph)*.85);e.style.transform='scale('+(.25+ph*1.1)+')';});
const tg=ease('out',seg(t,T-1.5,T-.9));$('.tag').style.opacity=String(tg);$('.tag').style.transform='translateY('+(1.4*(1-tg))+'em)';`,
    });
  },
};

// ---------------------------------------------------------------------------------------------- datachart

/** @param {{ label: string, value: number, text?: string }[]} items */
const isYears = (items) => items.length >= 3 && items.every((i) => /^(1[5-9]|20)\d\d$/.test(String(i.label).trim()));

export const DATACHART = {
  seconds: 6,
  /** @param {{ kind?: "bars" | "line", title?: string, unit?: string, source?: string, items: { label: string, value: number, text?: string }[] }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const items = (d.items ?? []).filter((i) => Number.isFinite(Number(i.value)) && Number(i.value) >= 0).slice(0, 7).map((i) => ({ label: String(i.label ?? "").slice(0, 18), value: Number(i.value), text: i.text ?? String(i.value) }));
    if (items.length < 2 || !items.some((i) => i.value > 0)) throw new Error("datachart: needs at least two numeric items");
    const kind = d.kind ?? (isYears(items) ? "line" : "bars");
    const max = Math.max(...items.map((i) => i.value));
    const foot = [d.source ? `Source: ${d.source}` : "", d.unit ? d.unit : ""];
    if (kind === "line") {
      const X0 = 18, X1 = 146, Y0 = 70, Y1 = 26; // plot box in a 160 x 90 view
      const pts = items.map((it, i) => [X0 + (X1 - X0) * (i / (items.length - 1)), Y0 - (Y0 - Y1) * (it.value / max)]);
      const path = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join("");
      const grid = [0, 0.5, 1].map((g) => `<line x1="${X0}" x2="${X1}" y1="${Y0 - (Y0 - Y1) * g}" y2="${Y0 - (Y0 - Y1) * g}" stroke="rgba(238,240,234,.14)" stroke-width=".25"/>`).join("");
      const dots = pts.map((p, i) => `<g class="pt" data-f="${(i / (items.length - 1)).toFixed(3)}"><circle cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="1.5" fill="${i === items.length - 1 ? TONE.orange : TONE.cyan}" stroke="${NAVY}" stroke-width=".5"/><text class="v" x="${p[0].toFixed(2)}" y="${(p[1] - 3.2).toFixed(2)}" text-anchor="middle">${esc(items[i].text)}</text><text class="x" x="${p[0].toFixed(2)}" y="${Y0 + 6.5}" text-anchor="middle">${esc(items[i].label)}</text></g>`).join("");
      const body = chrome({ kicker: cap4(d.title ?? "Data"), foot },
        `<svg class="dg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid meet">${grid}<path id="area" d="${path}L${X1},${Y0}L${X0},${Y0}Z" fill="${TONE.cyan}" fill-opacity="0"/><path id="ln" pathLength="1" d="${path}" fill="none" stroke="${TONE.cyan}" stroke-width="1" stroke-linejoin="round" stroke-linecap="round" style="stroke-dasharray:1 1.02;stroke-dashoffset:1"/>${dots}</svg>`);
      return kitPage({ frame: f, alpha, data: { kind }, body, ground: "night",
        css: `${CHROME_CSS}.dg{position:absolute;inset:0;width:100%;height:100%}.dg .v{font:800 3.6px var(--text);fill:${TONE.paper};paint-order:stroke;stroke:${NAVY};stroke-width:1px}.dg .x{font:600 2.8px var(--text);fill:rgba(238,240,234,.7)}.pt{opacity:0}`,
        seek: `${KICK_JS}
const p=ease('inOut',seg(t,.6,T-1.1));$('#ln').style.strokeDashoffset=String(1-p);$('#area').setAttribute('fill-opacity',String(.16*seg(t,T-1.4,T-.5)));
$$('.pt').forEach((g)=>{const k=ease('out',seg(t,.6+(T-1.7)*(+g.dataset.f)*0.92,.6+(T-1.7)*(+g.dataset.f)*0.92+.35));g.style.opacity=String(k);});`,
      });
    }
    const rows = items.map((it, i) => {
      const m = /^([^\d]*)([\d,]*\.?\d+)(.*)$/.exec(it.text.trim());
      const dec = m ? (m[2].split(".")[1] ?? "").length : 0;
      return `<div class="row" data-i="${i}" data-w="${(it.value / max).toFixed(4)}" data-n="${m ? Number(m[2].replace(/,/g, "")) : it.value}" data-pre="${esc(m?.[1] ?? "")}" data-suf="${esc(m?.[3] ?? "")}" data-dec="${dec}"><div class="lb">${esc(it.label)}</div><div class="tr"><div class="fl${it.value === max ? " top" : ""}"></div></div><div class="nv"></div></div>`;
    }).join("");
    const body = chrome({ kicker: cap4(d.title ?? "Data"), foot }, `<div class="rows" style="--n:${items.length}">${rows}</div>`);
    return kitPage({ frame: f, alpha, data: { kind, n: items.length }, body, ground: "night",
      css: `${CHROME_CSS}
.rows{position:absolute;left:6%;right:6%;top:19%;bottom:15%;display:flex;flex-direction:column;justify-content:space-around}
.row{display:flex;align-items:center;gap:2.2em;opacity:0}.lb{flex:0 0 17%;font:700 3.6em var(--text);color:#EEF0EA;text-align:right;white-space:nowrap}
.tr{flex:1;height:5.2em;background:rgba(238,240,234,.07);border-radius:.4em;overflow:hidden}.fl{height:100%;width:0;background:linear-gradient(90deg,#1b7f95,${TONE.cyan});border-radius:.4em}.fl.top{background:linear-gradient(90deg,#c9761a,${TONE.orange})}
.nv{flex:0 0 19%;font:800 5em var(--display);color:${TONE.orange};font-variant-numeric:tabular-nums}`,
      seek: `${KICK_JS}
const p=ease('out',seg(t,.5,2.4)),ro=seg(t,.4,.7);$$('.row').forEach((r)=>{r.style.opacity=String(ro);r.querySelector('.fl').style.width=(100*p*(+r.dataset.w))+'%';
 const v=(+r.dataset.n)*p,dec=+r.dataset.dec;r.querySelector('.nv').textContent=r.dataset.pre+v.toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec})+r.dataset.suf;});`,
    });
  },
};

// ---------------------------------------------------------------------------------------------- callout

export const CALLOUT = {
  seconds: 4,
  /** @param {{ value: number | string, prefix?: string, suffix?: string, text?: string, sub?: string }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const raw = String(d.value ?? "").replace(/,/g, "");
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error("callout: value must be a number");
    const dec = (raw.split(".")[1] ?? "").length;
    const ls = lines4(d.text ?? "").slice(0, 3);
    const body = chrome({ foot: [d.sub ?? ""] }, `<div class="cb"><div class="num"></div><div class="rule"></div>${ls.map((l, i) => `<div class="ln" data-i="${i}"><span>${esc(l)}</span></div>`).join("")}</div>`);
    return kitPage({ frame: f, alpha, data: { value, dec, pre: d.prefix ?? "", suf: d.suffix ?? "" }, body, ground: "night",
      css: `${CHROME_CSS}
.cb{position:absolute;left:8%;right:8%;top:50%;transform:translateY(-50%);text-align:center}
.num{font:800 22em var(--display);line-height:.95;color:${TONE.orange};letter-spacing:-.03em;font-variant-numeric:tabular-nums;text-shadow:0 0 .35em rgba(242,169,59,.28)}
.rule{height:.5em;width:0;margin:.9em auto 1em;background:${TONE.cyan}}
.ln{overflow:hidden;font:700 6.4em var(--display);color:#EEF0EA;line-height:1.15}.ln span{display:inline-block}`,
      seek: `const p=ease('out',seg(t,.3,1.7));const n=$('.num');n.textContent=D.pre+(D.value*p).toLocaleString('en-US',{minimumFractionDigits:D.dec,maximumFractionDigits:D.dec})+D.suf;
n.style.transform='scale('+(1.07-.07*ease('out',seg(t,.15,1.1))+.05*seg(t,1.1,T))+')';n.style.opacity=String(seg(t,.05,.3));
$('.rule').style.width=(26*ease('out',seg(t,.1,.5)))+'em';
$$('.ln').forEach((e)=>{const i=+e.dataset.i,a=.1+i*.1,k=ease('out',seg(t,a,a+.3));e.firstChild.style.transform='translateY('+(110*(1-k))+'%)';e.style.opacity=String(k>0?1:0);});
const out=ease('inOut',seg(t,T-.35,T));$('.cb').style.opacity=String(1-out);`,
    });
  },
};

/** The motion kit's templates, beside TEMPLATES (templates.mjs). */
export const MOTION_TEMPLATES = { mechanism: MECHANISM, geomap: GEOMAP, datachart: DATACHART, callout: CALLOUT };
/** @typedef {keyof typeof MOTION_TEMPLATES} MotionTemplateName */
