import { FRAME_LABELS } from "./frame-labels.mjs";
import { SUPPORT_PATH } from "./support-path.mjs";
import { EXPLAIN_SCENE } from "../explain-scenes.mjs";
import {solidPage} from "./solid-motion.mjs";
import {hydraulicView} from "./hydraulic-view.mjs";
import { light } from "./direction.mjs";
// Zupona motion kit: the animated graphics the engineering-disaster films were missing, in the SAME renderer
// as every other graphic (templates.mjs page(), render-graphic.mjs, from-shot.mjs). Four templates, each a
// pure function of time (window.__seek), each labelled and honest (a schematic says "not to scale"; a chart
// shows its source; a map credits Natural Earth):
//   mechanism  a line drawing that builds step by step (draw-on strokes, a flow front, a part that fails),
//              from a small JSON spec the brain or the plan can fill, or from a preset (well, cement, buckling);
//              built from PARTS (beams, columns, rods, plates, bolts and nuts, welds, cables, decks, towers,
//              dam bodies, spillway chutes, cracks, pressure and load arrows), in a fake isometric camera
//              (isoProject / isoSlab, a slow orbit or push), with a cutaway, x-ray or exploded reveal and a
//              freeze-label-resume beat (beatTime), and a before/after split of two drawings (split)
//   geomap     a vector map that zooms from the region to the site, a pulsing marker and a label
//   datachart  bars that grow with counting numbers, or a line that draws left to right with its points
//   callout    one key number counting up with its words rising in, never more than 4 words a line
// Palette: navy ground, paper ink, cyan (fluid, data), orange (the one accent), red (failure only).
import { machine, machineKinds } from "./machines.mjs";
import { reconstruction, breach } from "./reconstruction.mjs";
import { sectionFrame } from "./sections.mjs";
import { GROUND_DEFS, GROUND_JS, groundLook, groundSvg, isDamOrWell, linePoints } from "./ground-look.mjs";
import { deflateSync } from "node:zlib";
import { page, esc } from "./templates.mjs";
import { coastReach, countryNear, mapSvg, projectPoint } from "../maps.mjs";
import { ENGINEER_TEMPLATES } from "./engineer-kit.mjs";

/** @typedef {{ width: number, height: number, fps: number, seconds: number, bar?: number }} Frame */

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

export const CHROME_CSS = `
.gr{position:absolute;inset:0;background:url(${GRAIN_TILE});background-size:${64}px;mix-blend-mode:overlay;opacity:.16;pointer-events:none}
.bgn{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,#12283f 0%,${NAVY} 55%,#07121f 100%)}
.bpg{position:absolute;inset:0;background-image:linear-gradient(rgba(79,209,232,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(79,209,232,.055) 1px,transparent 1px);background-size:6em 6em}
.kick{position:absolute;left:6.65%;top:7.4%;font:800 2.5em var(--text);letter-spacing:.16em;text-transform:uppercase;color:${TONE.cyan}}
.kick i{display:block;height:.22em;width:0;background:${TONE.orange};margin-top:.55em}
.foot{position:absolute;right:6.6%;bottom:6.6%;font:500 2em var(--text);color:rgba(238,240,234,.66);text-align:right;line-height:1.3}
.vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 46%,transparent 52%,rgba(2,8,16,.62) 100%);pointer-events:none}
`;

/**
 * The film's own black bars cover this share of the height at the top and at the foot: drawing and words stand between them. The small
 * title at the top stays out (it lay under the bar before; between the bars it would lie on the drawing's labels). @param {number} bar
 */
const inBars = (bar) => { const at = (/** @type {number} */ n) => `${(bar * 100 + n).toFixed(1)}%`; return `.dA{position:absolute;left:0;right:0;top:${at(1)};bottom:${at(10.5)}}.kick{display:none}.fz{top:${at(1.5)}!important}.cap{bottom:${at(4.2)}!important}.phase{bottom:${at(3)}!important}.pips{bottom:${at(1.8)}!important}.foot{bottom:${at(1.8)}}`; };

/** Background, kicker, footer, grade. @param {{ kicker?: string, foot?: string[] }} c @param {string} inner */
export function chrome(c, inner) {
  const foot = (c.foot ?? []).filter(Boolean).map((l) => `<div>${esc(l)}</div>`).join("");
  return `<div class="bgn"></div><div class="bpg"></div>${inner}${c.kicker ? `<div class="kick">${esc(cap4(c.kicker))}<i></i></div>` : ""}${foot ? `<div class="foot">${foot}</div>` : ""}<div class="vig"></div>${GRAIN}`;
}
/**
 * Every kit graphic drifts: the whole frame pushes in by KIT_PUSH over its length, so no stretch of a held
 * graphic (a callout resting on its number) is a frozen picture. Backgrounds scale with it; text stays inside
 * the 6 % safe margins, so the push never crops a line.
 * @param {Parameters<typeof page>[0]} p
 */
export function kitPage(p) {
  // Only the numeric overlays opt in. chrome() otherwise paints an opaque
  // navy ground even in an alpha movie, hiding the footage below it.
  const veil = p.alpha && /** @type {any} */ (p.data)?.overFootage
    ? ".stage .bgn,.stage .bpg,.stage .gr,.stage .vig{display:none}.stage{background:radial-gradient(ellipse at center,rgba(4,14,27,.84),rgba(4,14,27,.48))}.stage .dg,.stage .cn,.stage .sn{filter:drop-shadow(0 .2em .4em #031020)}"
    : "";
  // Only fragmented sections use the whole explanation for the camera and grain.
  const shared = /** @type {any} */ (p.data)?.sectionClock;
  return page({ ...p, css: (p.css ?? "") + veil, seek: `${p.seek};{${shared?"t+=D.offset;grain(t);":""}const st=$('.stage');if(st){st.style.transformOrigin='50% 50%';st.style.transform='scale('+(1+${KIT_PUSH}*t/${shared?"D.span":"T"})+') translate('+(-0.35*Math.sin(t*.4))+'%,'+(0.25*Math.cos(t*.33))+'%)';}}` });
}
/** The slow push every kit graphic carries over its whole length (2.4 %). */
export const KIT_PUSH = 0.024;
const KICK_JS = `${GRAIN_JS}const kk=$('.kick i');if(kk)kk.style.width=(9*ease('out',seg(t,.15,.9)))+'em';`;

// ---------------------------------------------------------------------------------------------- mechanism

/**
 * @typedef {{ id?: string, kind: "path" | "rect" | "line" | "circle" | "poly" | "arrow", step?: number, tone?: keyof typeof TONE, w?: number,
 *   fill?: number, d?: string, x?: number, y?: number, width?: number, height?: number, x1?: number, y1?: number, x2?: number, y2?: number,
 *   cx?: number, cy?: number, r?: number, points?: string, label?: { text: string, x: number, y: number, anchor?: "start" | "middle" | "end" },
 *   to?: { d: string, step: number }, failAt?: number, reveal?: "shell" | "core" }} MechPart
 * @typedef {{ actionAt?: number, beatTimes?: number[], section?: string, title?: string, source?: string, dy?: number, steps: (string | { note: string })[], parts: MechPart[],
 *   flows?: { d: string, step?: number, tone?: keyof typeof TONE, speed?: number, w?: number, failAt?: number }[],
 *   cam?: { orbit?: number, push?: number }, reveal?: "cutaway" | "xray" | "exploded",
 *   beat?: { at?: number, hold?: number, label?: string }, split?: { before: MechSpec, after: MechSpec } }} MechSpec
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
    if (p.reveal !== undefined) {
      if (!["shell", "core"].includes(String(p.reveal))) throw new Error(`mechanism: part ${i} reveal must be "shell" or "core"`);
      q.reveal = /** @type {"shell" | "core"} */ (String(p.reveal));
    }
    return /** @type {MechPart & { step: number, tone: keyof typeof TONE }} */ (q);
  });
  const flows = (d.flows ?? []).slice(0, 12).map((f) => ({ tone: /** @type {keyof typeof TONE} */ ("cyan"), speed: 0.4, w: 0.7, ...f, step: at(f.step) }));
  // The camera, the reveal and the freeze beat are optional; an unknown value is refused here, so a
  // preset can never quietly lose the move it asked for.
  const ne = (/** @type {unknown} */ v) => Number(v) || 0;
  const lim = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.min(hi, Math.max(lo, v));
  const cam = { orbit: lim(ne(d.cam?.orbit), -4, 4), push: lim(ne(d.cam?.push), 0, 0.06) };
  const reveal = d.reveal === undefined || d.reveal === null ? null : String(d.reveal);
  if (reveal !== null && !MECH_REVEALS.includes(reveal)) throw new Error(`mechanism: reveal must be one of ${MECH_REVEALS.join(", ")}`);
  const failStep = parts.find((p) => p.failAt !== undefined)?.failAt;
  const beat = d.beat ? { at: at(d.beat.at ?? failStep ?? n - 1), hold: lim(ne(d.beat.hold), 0, 4), label: cap4(d.beat.label ?? "") } : null;
  return { look:d.look, beatTimes:d.beatTimes, actionAt: d.actionAt, section: d.section, dy: ne(d.dy), title: cap4(d.title ?? ""), source: String(d.source ?? "").slice(0, 90), steps, n, parts, flows, cam, reveal, beat };
}

/** @param {ReturnType<typeof normMechanism>["parts"][number]} p */
function partSvg(p, tex = null) {
  const col = TONE[p.tone] ?? TONE.steel;
  const sw = p.w ?? (p.kind === "path" || p.kind === "line" || p.kind === "arrow" ? 0.7 : 0.5);
  const attrs = `class="p" pathLength="1" data-step="${p.step}" data-col="${col}" data-fill="${tex ? 0.94 : p.fill ?? (p.kind === "rect" || p.kind === "circle" || p.kind === "poly" ? 0.22 : 0)}"${p.failAt !== undefined ? ` data-fail="${p.failAt}"` : ""}${p.reveal ? ` data-rev="${p.reveal}"` : ""}${p.to ? ` data-d0="${esc(p.d)}" data-d1="${esc(p.to.d)}" data-mstep="${p.to.step}"` : ""} style="stroke:${col};fill:${tex ? `url(#gl-${tex})` : col};fill-opacity:0;stroke-width:${sw};stroke-dasharray:1 1.02;stroke-dashoffset:1;stroke-linejoin:round;stroke-linecap:butt;vector-effect:none"`;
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

// ---------------------------------------------------------------------------------------------- label geometry

/** The label type of a mechanism drawing (`.dg text.l`): 3.1 px in the 160 x 90 box, the floor; `fittedLabelSize` sets it larger where there is room, weight 800. */
export const MECH_LABEL_SIZE = 3.1;
/** The label's own stroke (`stroke-width:1.1px`, paint-order stroke): each side of a box grows by half of it. */
export const MECH_LABEL_STROKE = 1.1;

/** Advance width per character, in ems, for the kit's extra-bold sans (Inter). Approximate by design: the
 * model is there to catch a collision or a crop before a frame is rendered, not to replace the browser. */
const ADVANCE = Object.freeze({
  narrow: "ijltfrI.,:;'`!|()[]{}/\\",
  wide: "mwMW@%&",
  space: " ",
});
/** @param {string} c */
function advanceOf(c) {
  if (ADVANCE.space.includes(c)) return 0.28;
  if (ADVANCE.narrow.includes(c)) return 0.36;
  if (ADVANCE.wide.includes(c)) return 0.89;
  if (/[0-9]/.test(c)) return 0.63;
  if (/[A-Z]/.test(c)) return 0.71;
  if (/[a-z]/.test(c)) return 0.57;
  return 0.5;
}

/**
 * How wide a label is, in drawing units, at the label font (with its stroke).
 * @param {string} text @param {number} [size]
 */
export function labelWidth(text, size = MECH_LABEL_SIZE) {
  let em = 0;
  for (const c of String(text ?? "")) em += advanceOf(c);
  return em * size + MECH_LABEL_STROKE;
}

/**
 * The four edges of a label anchored at (x, y) in the drawing's own units: start, middle or end.
 * @param {{ text: string, x: number, y: number, anchor?: "start" | "middle" | "end" }} label
 */
export function labelBoxOf(label, size = MECH_LABEL_SIZE) {
  const pad = MECH_LABEL_STROKE / 2;
  const w = labelWidth(label.text, size);
  const left = label.anchor === "end" ? label.x - w : label.anchor === "middle" ? label.x - w / 2 : label.x;
  return { left: left - pad, top: label.y - 0.78 * size - pad, right: left + w + pad, bottom: label.y + 0.26 * size + pad };
}

/**
 * The worst-case place of a point in the frame: the kit's own slow push (`KIT_PUSH`) and drift, then the
 * mechanism camera at its fullest (a rotation of `orbit` degrees and a scale of `1 + push`) around the box's
 * centre. The drawing is measured where it is most likely to crop, never at its stillest frame.
 * @param {{ x: number, y: number }} p @param {{ orbit?: number, push?: number }} [cam]
 * @returns {{ x: number, y: number }}
 */
export function worstCasePoint(p, cam = {}) {
  const cx = MECH_BOX.width / 2, cy = MECH_BOX.height / 2;
  // CSS translate percentages on the stage are of the frame's own size: 0.35 % across, 0.25 % down.
  const dx = 0.0035 * MECH_BOX.width, dy = 0.0025 * MECH_BOX.height;
  const s = (1 + KIT_PUSH) * (1 + Math.max(0, Math.min(0.06, Number(cam.push) || 0)));
  const a = ((Math.max(-4, Math.min(4, Number(cam.orbit) || 0))) * Math.PI) / 180;
  const x0 = (Number(p.x) - cx) * s + dx, y0 = (Number(p.y) - cy) * s + dy;
  return { x: cx + x0 * Math.cos(a) - y0 * Math.sin(a), y: cy + x0 * Math.sin(a) + y0 * Math.cos(a) };
}

/**
 * Every label of a mechanism spec, in the frame's pixels, where it lands at its worst: the place a crop or a
 * collision would show. Pure, so a render-free test can gate the drawing.
 * @param {{ parts?: any[], cam?: { orbit?: number, push?: number } }} spec
 * @param {{ width?: number, height?: number }} [o]
 * @returns {{ text: string, step: number, box: { left: number, top: number, right: number, bottom: number } }[]}
 */
export function mechanismLabels(spec, o = {}) {
  const width = o.width ?? 1920, height = o.height ?? 1080;
  const kx = width / MECH_BOX.width, ky = height / MECH_BOX.height;
  /** @type {{ text: string, step: number, box: { left: number, top: number, right: number, bottom: number } }[]} */
  const out = [];
  for (const part of spec?.parts ?? []) {
    const label = part?.label;
    if (!label || !String(label.text ?? "").trim()) continue;
    const box = labelBoxOf(label);
    const corners = [{ x: box.left, y: box.top }, { x: box.right, y: box.top }, { x: box.left, y: box.bottom }, { x: box.right, y: box.bottom }].map((p) => worstCasePoint(p, spec?.cam));
    out.push({
      text: String(label.text),
      step: Number(part.step ?? 0),
      box: {
        left: Math.min(...corners.map((p) => p.x)) * kx,
        right: Math.max(...corners.map((p) => p.x)) * kx,
        top: Math.min(...corners.map((p) => p.y)) * ky,
        bottom: Math.max(...corners.map((p) => p.y)) * ky,
      },
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- mechanism primitives

/** The box every mechanism drawing lives in (the drawing's viewBox). */
export const MECH_BOX = Object.freeze({ width: 160, height: 90 });
/** How a mechanism may reveal its inside: the shell cut away, seen through (x-ray), or the parts coming apart. */
export const MECH_REVEALS = Object.freeze(["cutaway", "xray", "exploded"]);

const r2 = (/** @type {number} */ n) => Number(Number(n).toFixed(2));

/**
 * The fake isometric camera, as a pure function so a drawing is byte-identical every render: a point
 * (x, y) on the front face, `z` deep behind it (0 = at the front), projected into the 160 x 90 box.
 * `deg` is the angle the depth runs back at, `tilt` how far up that depth rises.
 * @param {number} x @param {number} y @param {number} [z] @param {{ deg?: number, tilt?: number }} [o]
 */
export function isoProject(x, y, z = 0, o = {}) {
  const deg = ((Number(o.deg ?? 30) % 360) * Math.PI) / 180, tilt = Number(o.tilt ?? 0.5);
  return { x: r2(Number(x) + Number(z) * Math.cos(deg)), y: r2(Number(y) - Number(z) * Math.sin(deg) * tilt) };
}

/** A polygon part from four projected corners. @param {{ x: number, y: number }[]} pts @param {MechPart} [o] */
const face = (pts, o = {}) => /** @type {MechPart} */ ({ kind: "poly", points: pts.map((p) => `${p.x},${p.y}`).join(" "), ...o });

/**
 * A slab in the isometric camera: the front face (x, y, w, h) plus the top and the side of a depth `d`
 * that runs back to the upper right. Three parts at one step, so the box draws as one piece.
 * @param {{ x: number, y: number, w: number, h: number, d?: number, tone?: keyof typeof TONE, step?: number, fill?: number, label?: any }} p
 * @returns {MechPart[]}
 */
export function isoSlab(p) {
  const { x, y, w, h, d = 6 } = p;
  const o = { tone: /** @type {keyof typeof TONE} */ (p.tone ?? "steel"), step: p.step ?? 0, fill: p.fill ?? 0.18 };
  const a = isoProject(x, y, d), b = isoProject(x + w, y, d), c = isoProject(x + w, y + h, d);
  const tl = { x: r2(x), y: r2(y) }, tr = { x: r2(x + w), y: r2(y) }, br = { x: r2(x + w), y: r2(y + h) };
  return [face([tl, tr, b, a], o), face([tr, b, c, br], o), { kind: "rect", x: tl.x, y: tl.y, width: r2(w), height: r2(h), ...o, fill: p.fill ?? 0.22, ...(p.label ? { label: p.label } : {}) }];
}

/**
 * The primitives every mechanism drawing is built from, in the 160 x 90 box. Each returns an array of
 * parts, so a preset (or the plan) spreads them: `parts: [...PARTS.column({ ... }), ...PARTS.loadArrow({ ... })]`.
 * Numbers outside the box are clamped by normMechanism, so a bad figure is a drawing in the wrong place,
 * never a broken render. Water and oil are flows, not parts: give the spec a `flows` entry.
 */
export const PARTS = Object.freeze({
  /** A beam: a straight member, flat or standing. */
  beam({ x, y, len, w = 3.2, vertical = false, tone = "steel", step = 0, fill = 0.22, label }) {
    return [{ kind: "rect", x: r2(x), y: r2(y), width: r2(vertical ? w : len), height: r2(vertical ? len : w), tone, step, fill, ...(label ? { label } : {}) }];
  },
  /** A column: a member that only carries load while it is straight; `lean` bends it when it fails. */
  column({ x, y, height, lean = 0, w = 1.1, tone = "steel", step = 0, failAt, label }) {
    const d = `M${r2(x)},${r2(y + height)} L${r2(x)},${r2(y)}`;
    /** @type {MechPart} */
    const part = { kind: "path", d, tone, step, w, ...(label ? { label } : {}) };
    if (lean) part.to = { d: `M${r2(x)},${r2(y + height)} L${r2(x + lean)},${r2(y)}`, step: Math.min(9, step + 1) };
    if (failAt !== undefined) part.failAt = failAt;
    return [part];
  },
  /** A rod or a tie: a thin straight line between two points. */
  rod({ x1, y1, x2, y2, w = 0.8, tone = "steel", step = 0, fill = 0, failAt, label }) {
    /** @type {MechPart} */
    const part = { kind: "line", x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), tone, step, w, fill };
    if (failAt !== undefined) part.failAt = failAt;
    if (label) part.label = label;
    return [part];
  },
  /** A plate: a flat steel or concrete panel. */
  plate({ x, y, width, height, tone = "steel", step = 0, fill = 0.2, label }) {
    return [{ kind: "rect", x: r2(x), y: r2(y), width: r2(width), height: r2(height), tone, step, fill, ...(label ? { label } : {}) }];
  },
  /** A bolt: the small round head the load passes through. */
  bolt({ cx, cy, r = 1.4, tone = "steel", step = 0, label }) {
    return [{ kind: "circle", cx: r2(cx), cy: r2(cy), r: r2(r), tone, step, fill: 0.55, ...(label ? { label } : {}) }];
  },
  /** A nut: the hexagon a bolt pulls through a plate (in the Hyatt Regency's box beam, a whole connection). */
  nut({ cx, cy, r = 2.1, tone = "orange", step = 0, label }) {
    const pts = Array.from({ length: 6 }, (_, i) => isoProject(cx + r * Math.cos((i * Math.PI) / 3), cy + r * Math.sin((i * Math.PI) / 3)));
    return [face(pts, { tone, step, fill: 0.5, ...(label ? { label } : {}) })];
  },
  /** A weld: the zigzag bead that joins two members. */
  weld({ x1, y1, x2, y2, amp = 0.5, steps = 8, tone = "orange", step = 0, label }) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    let d = `M${r2(x1)},${r2(y1)}`;
    for (let i = 1; i < steps; i += 1) {
      const u = i / steps, s = (i % 2 ? 1 : -1) * amp;
      d += ` L${r2(x1 + dx * u + nx * s)},${r2(y1 + dy * u + ny * s)}`;
    }
    return [{ kind: "path", d: `${d} L${r2(x2)},${r2(y2)}`, tone, step, w: 0.7, ...(label ? { label } : {}) }];
  },
  /** A cable: a tie that hangs a little, drawn on from one end (its anchors pay it out). */
  cable({ x1, y1, x2, y2, sag = 3, w = 0.7, tone = "steel", step = 0, label }) {
    const mx = r2((x1 + x2) / 2), my = r2((y1 + y2) / 2 + sag);
    return [{ kind: "path", d: `M${r2(x1)},${r2(y1)} Q${mx},${my} ${r2(x2)},${r2(y2)}`, tone, step, w, ...(label ? { label } : {}) }];
  },
  /** A deck: the flat slab a bridge, a rig or a floor is. */
  deck({ x, y, width, h = 2.6, tone = "steel", step = 0, label }) {
    return [{ kind: "rect", x: r2(x), y: r2(y), width: r2(width), height: r2(h), tone, step, fill: 0.3, ...(label ? { label } : {}) }];
  },
  /** A tower: a tapering mast with one cross member (a suspension bridge's, a transmission tower's). */
  tower({ x, y, width, height, waist = 0.55, tone = "steel", step = 0, label }) {
    const top = r2(y), bottom = r2(y + height), mid = r2(y + height * 0.42);
    return [
      { kind: "path", d: `M${r2(x)},${bottom} L${r2(x + width * (1 - waist) * 0.5)},${top} L${r2(x + width * (1 + waist) * 0.5)},${top} L${r2(x + width)},${bottom}`, tone, step, w: 0.9, ...(label ? { label } : {}) },
      { kind: "line", x1: r2(x + width * waist * 0.3), y1: mid, x2: r2(x + width * (1 - waist * 0.3)), y2: mid, tone, step, w: 0.7 },
    ];
  },
  /** A dam body: the trapezoid wall, wider at its base than at its crest. */
  damBody({ x, y, width, height, crest = 0.6, tone = "steel", step = 0, fill = 0.24, label }) {
    const inset = r2(width * (1 - crest) * 0.5);
    return [face([{ x: r2(x), y: r2(y + height) }, { x: r2(x + inset), y: r2(y) }, { x: r2(x + width - inset), y: r2(y) }, { x: r2(x + width), y: r2(y + height) }], { tone, step, fill, ...(label ? { label } : {}) })];
  },
  /** A spillway chute: the curved channel water leaves a reservoir by. */
  spillwayChute({ x, y, width, drop = 30, curve = 0.5, tone = "steel", step = 0, w = 1.1, label }) {
    const c = r2(curve * width);
    return [{ kind: "path", d: `M${r2(x)},${r2(y)} C${r2(x + c)},${r2(y + drop * 0.4)} ${r2(x + width - c)},${r2(y + drop * 0.7)} ${r2(x + width)},${r2(y + drop)}`, tone, step, w, ...(label ? { label } : {}) }];
  },
  /** A crack: a jagged path that draws itself on, so the growth is the animation (the kit's red is failure only). */
  crack({ x, y, len, angle = 72, jag = 6, amp = 1.1, step = 0, label }) {
    const a = (angle * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
    let d = `M${r2(x)},${r2(y)}`;
    for (let i = 1; i < jag; i += 1) {
      const u = i / jag, s = (i % 2 ? 1 : -1) * amp;
      d += ` L${r2(x + dx * len * u + nx * s)},${r2(y + dy * len * u + ny * s)}`;
    }
    return [{ kind: "path", d: `${d} L${r2(x + dx * len)},${r2(y + dy * len)}`, tone: "red", step, w: 0.8, ...(label ? { label } : {}) }];
  },
  /** A pressure arrow: the fluid pushing up or out (blue). */
  pressureArrow({ x1, y1, x2, y2, w = 0.8, tone = "cyan", step = 0, label }) {
    return [{ kind: "arrow", x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), w, tone, step, ...(label ? { label } : {}) }];
  },
  /** Load arrows: `n` short arrows falling on a member from above (the one accent colour, orange). */
  loadArrow({ x, y, size = 8, n = 3, spread = 9, tone = "orange", step = 0, label }) {
    return Array.from({ length: Math.max(1, Math.min(6, n)) }, (_, i) => {
      const cx = r2(x + (i - (n - 1) / 2) * spread);
      return /** @type {MechPart} */ ({ kind: "arrow", x1: cx, y1: r2(y), x2: cx, y2: r2(y + size), w: 0.8, tone, step, ...(i === n - 1 && label ? { label } : {}) });
    });
  },
  /** An isometric box, the same slab the camera projects. */
  isoBox(p) {
    return isoSlab(p);
  },
});

/** One mechanism drawing (its parts and its flows) as the SVG the renderer photographs. @param {ReturnType<typeof normMechanism>} m */
function mechSvg(m) {
  const flows = m.flows.map((fl, i) => {
    const col = TONE[fl.tone] ?? TONE.cyan;
    return `<mask id="mk${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="90"><path class="mk" data-step="${fl.step}" pathLength="1" d="${esc(fl.d)}" style="stroke:#fff;stroke-width:${(fl.w ?? 0.7) * 3};fill:none;stroke-dasharray:1 1.02;stroke-dashoffset:1"/></mask>`
      + `<path class="fl" data-step="${fl.step}" data-speed="${fl.speed}" data-col="${col}"${fl.failAt !== undefined ? ` data-fail="${fl.failAt}"` : ""} pathLength="1" mask="url(#mk${i})" d="${esc(fl.d)}" style="stroke:${col};stroke-width:${fl.w ?? 0.7};fill:none;stroke-dasharray:.016 .026;stroke-linecap:round;opacity:0"/>`;
  }).join("");
  return `<svg class="dg" style="--ls:${m.section || !isDamOrWell(m) ? MECH_LABEL_SIZE : fittedLabelSize(m)}px" viewBox="0 ${m.dy} 160 90" preserveAspectRatio="xMidYMid meet">${m.section ? `<g class="section"></g>${m.parts.map((p) => partSvg(p)).join("")}` : grounded(m)}${flows}</svg>`;
}

/**
 * The largest label type a drawing has room for (the phone floor is 4.5 % of the height): no two labels touching and none
 * toward the edges or under the drawing's title. A crowded drawing keeps the floor size.
 * @param {{ parts: any[] }} m
 */
export function fittedLabelSize(m) {
  const labels = m.parts.map((p) => p.label).filter((l) => l && String(l.text ?? "").trim());
  // A part that reshapes or shakes would carry its label into another: those keep the floor.
  if (m.parts.some((p) => p.to || p.failAt !== undefined)) return MECH_LABEL_SIZE;
  // Points along every drawn line: a larger label may not land where a line runs.
  const ink = m.parts.flatMap((p) => { const q = linePoints(p); return q.flatMap(([x, y], i) => (i ? Array.from({ length: 21 }, (_, k) => [q[i - 1][0] + ((x - q[i - 1][0]) * k) / 20, q[i - 1][1] + ((y - q[i - 1][1]) * k) / 20]) : [])); });
  return [4.4, 3.9, 3.5].find((size) => {
    const b = labels.map((l) => labelBoxOf(l, size));
    return !b.some((a) => ink.some(([x, y]) => x > a.left - 1 && x < a.right + 1 && y > a.top - 1 && y < a.bottom + 1)) && b.every((a, i) => a.left >= 8 && a.right <= 152 && a.top >= 10 && a.bottom <= 82 && b.every((c, j) => j <= i || a.right + 3 <= c.left || c.right + 3 <= a.left || a.bottom + 3 <= c.top || c.bottom + 3 <= a.top));
  }) ?? MECH_LABEL_SIZE;
}

/** The parts of a flat drawing on their ground, with their materials and what keeps moving (ground-look.mjs). @param {ReturnType<typeof normMechanism>} m */
function grounded(m) {
  const look = groundLook(m);
  const parts = m.parts.map((p, i) => {
    let svg = partSvg(p, look.tex[i]);
    const move = look.moves[i];
    if (move) svg = `<g class="gl-go" data-step="${look.from}" data-dx="${move.dx}" data-dy="${move.dy}" data-turn="${move.turn}">${svg}</g>`;
    // A force arrow keeps pushing once it is drawn, so no drawing ends as a still.
    if (p.kind === "arrow") { const x = (p.x2 ?? 0) - (p.x1 ?? 0), y = (p.y2 ?? 0) - (p.y1 ?? 0), n = Math.hypot(x, y) || 1; const cut = svg.indexOf('<text class="l"'), at = cut < 0 ? svg.length : cut; svg = `<g class="gl-push" data-step="${p.step}" data-ux="${r2(x / n)}" data-uy="${r2(y / n)}">${svg.slice(0, at)}</g>${svg.slice(at)}`; }
    return svg;
  }).join("");
  const waves = look.waves.map((v) => `<path class="gl-wave" data-step="${v.step}" data-x0="${v.x0}" data-x1="${v.x1}" data-y="${v.y}" d="" fill="none" stroke="#bff3ff" stroke-width=".8" style="opacity:0"/>`).join("");
  const runs = look.streams.map((i) => { const p = m.parts[i], d = p.kind === "path" ? p.d : p.kind === "line" || p.kind === "arrow" ? `M${p.x1} ${p.y1}L${p.x2} ${p.y2}` : ""; return d ? `<path class="gl-run" data-step="${p.step}" d="${esc(d)}" fill="none" stroke="#d9fbff" stroke-width=".55" stroke-linecap="round" style="stroke-dasharray:1.6 3.4;opacity:0"/>` : ""; }).join("");
  // No ground where a label would stand on its edge or its lines: the words keep a clean field.
  const foot = Math.min(m.dy + 82, (look.ground ?? 0) + 12), size = fittedLabelSize(m);
  const ground = look.ground !== null && m.parts.every((p) => !p.label || !String(p.label.text ?? "").trim() || labelBoxOf(p.label, size).bottom < look.ground - 1 || labelBoxOf(p.label, size).top > foot + 1) ? look.ground : null;
  return `${GROUND_DEFS}${ground === null ? "" : groundSvg(ground, foot)}${parts}${waves}${runs}`;
}

/** The page JS that draws one pane (a drawing's parts, flows, arrows, labels and captions) at time `t`. */
const DRAW_JS = `
const nr=/-?\\d*\\.?\\d+/g;const morph=(a,b,p)=>{let i=0;const nb=b.match(nr);return a.replace(nr,(m)=>String(Number(m)+(Number(nb[i++])-Number(m))*p));};
const drawPane=(sel,T,N,intro=.5,tail=.8)=>{const w=(T-intro-tail)/N,S=(s)=>intro+s*w,RED='${TONE.red}';
$$(sel+' .p').forEach((e)=>{const s=+e.dataset.step,a=S(s);const p=ease('out',seg(t,a,a+w*.55));e.style.strokeDashoffset=String(1-p);
 const f=+e.dataset.fill;if(f)e.style.fillOpacity=String(f*seg(t,a+w*.3,a+w*.7));
 if(e.dataset.d1){
   let mix=0;
   const last=Array.isArray(D.beatTimes)?N-1:+e.dataset.mstep;
   for(let j=+e.dataset.mstep;j<=last;j++){
     const ms=S(j),u=ease('inOut',seg(t,ms,ms+w*.8));
     mix+=j===+e.dataset.mstep||j%2===1?u:-u;
   }
   e.setAttribute('d',morph(e.dataset.d0,e.dataset.d1,mix));
 }
 if(e.dataset.fail!==undefined){const fs=S(+e.dataset.fail),k=seg(t,fs,fs+.3);const c=k>0?RED:e.dataset.col;e.style.stroke=c;e.style.fill=c;if(k>0){if(f)e.style.fillOpacity=String(Math.max(f,.38)*k);e.style.transform='translate('+(Math.sin(t*70)*.45*(1-seg(t,fs+.3,fs+1.3)))+'px,0)';}}});
$$(sel+' .head').forEach((e)=>{const a=S(+e.dataset.step);e.style.opacity=String(seg(t,a+w*.45,a+w*.6));});
$$(sel+' .l').forEach((e)=>{const a=S(+e.dataset.step);const p=ease('out',seg(t,a+w*.35,a+w*.65));e.style.opacity=String(p);e.setAttribute('transform','translate(0,'+(1.2*(1-p))+')');});
$$(sel+' .mk').forEach((e)=>{const a=S(+e.dataset.step);e.style.strokeDashoffset=String(1-ease('inOut',seg(t,a,a+w*.8)));});
$$(sel+' .fl').forEach((e)=>{const a=S(+e.dataset.step);e.style.opacity=String(seg(t,a,a+.2));e.style.strokeDashoffset=String(-(t*(+e.dataset.speed)));
 if(e.dataset.fail!==undefined){const fs=S(+e.dataset.fail);e.style.stroke=t>=fs?RED:e.dataset.col;}});
};`;
// The captions and the step pips sit outside the drawing's SVG, so the page (not the pane) moves them.

/**
 * A freeze beat (\"freeze, label, resume\"): the drawing holds on the failing frame for `hold` seconds, the
 * label sits on it, then the motion carries on. Pure, so it is tested without a browser: the time the
 * drawing is drawn at, and whether it is being held.
 * @param {number} t @param {number} at the second it holds at @param {number} [hold] seconds it holds for
 */
export function beatTime(t, at, hold = 1.2) {
  const a = Number(at), h = Number(hold);
  const time = Number(t);
  if (!Number.isFinite(time) || !Number.isFinite(a) || !(h > 0)) return { t: time, frozen: false };
  if (time < a) return { t: time, frozen: false };
  if (time < a + h) return { t: a, frozen: true };
  return { t: time - h, frozen: false };
}

/** The freeze beat before anything else, so every part of the drawing reads the held time. */
const FREEZE_JS = `let t0=t;const H=D.beat?Math.min(D.beat.hold,T*.2):0,A=D.beat?(.5+(Math.min(D.n-1,D.beat.at)+.5)*((T-1.3)/D.n)):-1;if(H>0){if(t>=A+H)t-=H;else if(t>=A)t=A;}`;

/**
 * The camera (a slow orbit or push over the whole drawing), the reveal (the shell cut away, seen through,
 * or the parts coming apart) and the freeze label. Runs after the pane is drawn, at the same `t`.
 */
const AFTER_JS = `const fz=$('.fz');if(fz)fz.style.opacity=String(D.beat&&D.beat.hold>0&&t0>=A&&t0<A+H?1:0);
$$('.dg').forEach((e)=>{e.style.transformOrigin='50% 50%';const C=D.cam;if(C&&(C.orbit||C.push))e.style.transform='rotate('+(C.orbit*t/T)+'deg) scale('+(1+C.push*Math.min(1,t/T))+')';});
const RV=D.reveal;if(RV){const rv=ease('inOut',seg(t,T*.2,T*.5)),bk=ease('inOut',seg(t,T*.74,T*.96));
$$('[data-rev]').forEach((e)=>{const sh=e.dataset.rev==='shell';
if(RV==='cutaway'){e.style.opacity=String(sh?1-rv:.35+.65*rv);}
else if(RV==='xray'){e.style.opacity=String(sh?1-.82*rv:1);}
else{ if(!e.dataset.ex){const b=e.getBBox();const cx=b.x+b.width/2-80,cy=b.y+b.height/2-45,ln=Math.hypot(cx,cy)||1;e.dataset.ex=String(cx/ln*5);e.dataset.ey=String(cy/ln*5);}
const k=(sh?1:-1)*rv*(1-bk);e.style.transform='translate('+(+e.dataset.ex*k)+'px,'+(+e.dataset.ey*k)+'px)';}});}`;

/**
 * A before/after split: two mechanism drawings in the same frame, the \"after\" one wiping in from the
 * left over the \"before\" one. The plan asks for it with `split: { before, after }` on a diagram card.
 * @param {{ split: { before: MechSpec, after: MechSpec }, title?: string, source?: string }} d
 * @param {Frame} f @param {boolean} [alpha]
 */
function splitHtml(d, f, alpha = false) {
  const L = normMechanism(d.split.before), R = normMechanism(d.split.after);
  const source = String(d.source ?? L.source ?? R.source ?? "").slice(0, 90);
  const body = chrome({ kicker: cap4(d.title ?? L.title ?? R.title), foot: [source ? `Source: ${source}` : "", "Schematic, not to scale"] },
    `<div class="pane pL">${mechSvg(L)}</div><div class="pane pR">${mechSvg(R)}</div><div class="bar"></div><div class="tab tL">Before</div><div class="tab tR">After</div>`);
  return kitPage({ frame: f, alpha, data: { NL: L.n, NR: R.n, left: L.section, right: R.section, cam: { orbit: 0, push: 0 }, reveal: null, beat: null }, body, ground: "night",
    css: `${CHROME_CSS}
.pane{position:absolute;inset:0}.pane .dg{position:absolute;inset:0;width:100%;height:100%}
.bar{position:absolute;top:0;bottom:0;left:100%;width:.55em;margin-left:-.27em;background:${TONE.cyan};box-shadow:0 0 2.2em rgba(79,209,232,.75)}
.tab{position:absolute;bottom:5.8%;font:800 2.6em var(--text);letter-spacing:.16em;text-transform:uppercase;color:${TONE.paper}}
.tL{left:6%}.tR{right:6%;color:${TONE.orange}}`,
    seek: `${KICK_JS}
${DRAW_JS}
${L.section || R.section ? `const paint=${sectionFrame.toString()};
if(D.left) $('.pL .section').innerHTML=paint(D.left,(t-.5)*D.NL/Math.max(.1,T-1.3),t);
if(D.right) $('.pR .section').innerHTML=paint(D.right,(t-.5)*D.NR/Math.max(.1,T-1.3),t);` : ""}
drawPane('.pL',T,D.NL);drawPane('.pR',T,D.NR);
const k=ease('inOut',seg(t,.5,T-1)),X=(1-k)*100,pl=$('.pL'),pr=$('.pR');
$('.bar').style.left=X+'%';pl.style.clipPath='inset(0 '+(100-X)+'% 0 0)';pr.style.clipPath='inset(0 0 0 '+X+'%)';
const tl=$('.tL'),tr=$('.tR');if(tl)tl.style.opacity=String(1-k);if(tr)tr.style.opacity=String(k);
${AFTER_JS}`,
  });
}

export const MECHANISM = {
  seconds: 7,
  /** @param {MechSpec} d @param {Frame} f @param {boolean} [alpha] */
  html(d, f, alpha = false) {
    if (d && d.split) return splitHtml(d, f, alpha);
    if (d.sectionView) {
      return page({frame:f,alpha,data:d,ground:"night",css:"",body:'<div id="section"></div>',
        seek:`$('#section').innerHTML=(${hydraulicView.toString()})(D,t,T,${f.width},${f.height},${JSON.stringify(TONE)});`});
    }
    if (d.simulation) {
      const body=chrome({kicker:d.title,foot:["Illustrative reconstruction","Not to scale"]},
        `<canvas width="${f.width}" height="${f.height}" style="position:absolute;width:100%;height:100%"></canvas>
        <div class="phase">${esc(cap4(d.steps[1]))}</div>`);
      return kitPage({frame:f,alpha,data:d,body,ground:"night",css:`${CHROME_CSS}${f.bar ? inBars(f.bar) : ""}
        .phase{position:absolute;bottom:8%;left:7%;font:800 3.5em var(--display);color:#f4ecdb;text-shadow:0 2px 6px #07121f}`,
        seek:`${KICK_JS}
          (${machineKinds.includes(d.simulation)?machine.toString():reconstruction.toString()})($('canvas'),D.simulation,t,T,D.eventAt,${breach.toString()},D.look);
          (${light.toString()})($('canvas'),D.look,t,T);
          $('.phase').style.opacity=String(seg(t,D.eventAt,D.eventAt+.16));`});
    }
    const m = normMechanism(d);
    const caps = m.steps.map((s, i) => `<div class="cap" data-i="${i}">${esc(s)}</div>`).join("");
    const pips = m.steps.map((_, i) => `<b data-i="${i}"></b>`).join("");
    const body = chrome({ kicker: m.title, foot: [m.source ? `Source: ${m.source}` : "", "Schematic, not to scale"] },
      `<div class="dA">${d.inset || f.bar ? mechSvg(m).replace(/viewBox="[^"]*"/, 'viewBox="0 8 160 74"') : mechSvg(m)}</div>${caps}<div class="pips">${pips}</div>${m.beat?.label ? `<div class="fz">${esc(m.beat.label)}</div>` : ""}`);
    return kitPage({ frame: f, alpha, data: m, body, ground: "night",
      css: `${CHROME_CSS}
${f.bar ? inBars(f.bar) : d.inset ? ".dA{position:absolute;left:0;right:0;top:15%;bottom:19%}" : ""}
.dg{position:absolute;inset:0;width:100%;height:100%}
${d.inset ? ".dA .dg{overflow:visible}" : ""}
.dg text.l{font:800 var(--ls,${MECH_LABEL_SIZE}px) var(--text);fill:${TONE.paper};paint-order:stroke;stroke:${NAVY};stroke-width:1.1px;stroke-linejoin:round;opacity:0}
.cap{position:absolute;left:6.65%;bottom:9.5%;font:800 5.4em var(--display);color:#EEF0EA;opacity:0;letter-spacing:-.01em;text-shadow:0 .08em .5em rgba(0,0,0,.6)}
.pips{position:absolute;left:6.65%;bottom:6.5%;display:flex;gap:.7em}.pips b{width:3.2em;height:.4em;background:rgba(238,240,234,.2);border-radius:.2em}
.fz{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;max-width:88%;top:12%;text-align:center;font:800 4.6em var(--display);letter-spacing:.02em;color:${TONE.red};text-shadow:0 .08em .6em rgba(0,0,0,.85);opacity:0}`,
      // Align the first change with the verb. Keep a readable lead and tail
      // even when speech begins or ends right on a cut. Only composed specs
      // carry actionAt. No timers: reverse seeks reproduce the same state.
      seek: `${KICK_JS}
(${light.toString()})($('.dg'),D.look,t,T);
if(Array.isArray(D.beatTimes)&&D.beatTimes.length===D.n-1){
 const anchors=[0,...D.beatTimes,T], w=(T-1.3)/D.n;
 const k=D.beatTimes.filter(a=>a<=t).length;
 const left=k ? .5+k*w:0,right=k===D.n-1?T:.5+(k+1)*w;
 t=left+(right-left)*seg(t,anchors[k],anchors[k+1]);
}else if(Number.isFinite(D.actionAt) && T>2){
 const cue=Math.max(${Number.isFinite(f.clockOffset) ? .4 : .65},Math.min(T-.85,D.actionAt)), step=.5+(T-1.3)/D.n;
 t=t<cue?t*step/cue:step+(t-cue)*(T-step)/(T-cue);
}
${FREEZE_JS}
${DRAW_JS}
const N=D.n,intro=D.section||${!!d.inset}?Math.min(.35,T*.06):.5,tail=D.section||${!!d.inset}?Math.min(.55,T*.09):.8,w=(T-intro-tail)/N;
${m.section ? `$('.section').innerHTML=(${sectionFrame.toString()})(D.section,(t-intro)/w,t);` : ""}
drawPane('.dA',T,N,intro,tail);
// Keep the full title/caption clearance on a tall drawing. Only a compact
// static envelope can move closer. Measure unanimated part geometry once.
if(${!!d.inset && !f.bar && !isDamOrWell(m) && !m.section && !m.cam.orbit && !m.cam.push && !m.parts.some(p=>p.to || p.failAt !== undefined) && !m.flows.length}){
 const svg=$('.dA .dg');
 if(!svg.dataset.fitted){
   const bounds=$$('.dA .p').map(el=>el.getBBox());
   if(bounds.length && bounds.every(b=>b.y>=8 && b.y+b.height<=76)){
     svg.setAttribute('viewBox','0 7 160 70');
   }
   svg.dataset.fitted='1';
 }
}
${GROUND_JS}
$$('.cap').forEach((e)=>{const i=+e.dataset.i,fade=Math.min(.1,w*.2),a=intro+i*w+fade;const inn=ease('out',seg(t,a,a+Math.min(.45,w*.5))),out=i<N-1?seg(t,intro+(i+1)*w-fade,intro+(i+1)*w+fade):0;e.style.opacity=String(inn*(1-out));e.style.transform='translateY('+(.5*(1-inn))+'em)';});
$$('.pips b').forEach((e)=>{const i=+e.dataset.i;e.style.background=t>=intro+i*w?'${TONE.orange}':'rgba(238,240,234,.2)';});
const fo=ease('inOut',seg(t,T-.35,T));$('.dg').style.opacity=String(1-fo*.0);
${AFTER_JS}
${FRAME_LABELS}
$('.stage').style.transform='none';
fitLabels('.dA text.l',${f.bar ? f.bar+.025 : .14},${f.bar ? .87-f.bar : .81});`,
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
      { kind: "line", x1: 8, y1: 24, x2: 152, y2: 24, tone: "steel", step: 0, label: { text: "Seabed", x: 16, y: 21.5 } },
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

  // ------------------------------------------------------------------------------------------ the eleven films
  // Each of the owner's eleven films explains its own mechanism. These drawings are the curated set for
  // them, built from PARTS so a drawing is one short, readable spec; the shot scripts name them by key.

  // NBS BSS 143: compare demand at the fourth-floor connection, not rod strength.
  "hanger-rod-single": {
    title: "Original design",
    steps: ["Continuous rod", "Two walkways", "Separate nuts", "One deck per nut"],
    parts: [
      ...PARTS.beam({ x: 24, y: 14, len: 112, w: 1.4 }),
      ...PARTS.rod({ x1: 80, y1: 14, x2: 80, y2: 66, w: 1 }),
      ...PARTS.deck({ x: 52, y: 32, width: 56, step: 1, label: { text: "4th floor", x: 111, y: 35 } }),
      ...PARTS.deck({ x: 52, y: 58, width: 56, step: 1, label: { text: "2nd floor", x: 111, y: 61 } }),
      ...PARTS.nut({ cx: 80, cy: 37, r: 2.6, step: 2 }),
      ...PARTS.nut({ cx: 80, cy: 63, r: 2.6, step: 2 }),
      ...PARTS.loadArrow({ x: 66, y: 22, n: 1, step: 3 }),
      ...PARTS.loadArrow({ x: 94, y: 48, n: 1, step: 3 }),
    ],
    flows: [],
  },
  "hanger-rod-double": {
    title: "As built",
    steps: ["Upper hanger", "Lower hanger", "Upper joint: ~2×", "Nut pulls through"],
    parts: [
      ...PARTS.beam({ x: 24, y: 14, len: 112, w: 1.4 }),
      ...PARTS.rod({ x1: 74, y1: 14, x2: 74, y2: 40, w: 1 }),
      ...PARTS.deck({ x: 52, y: 32, width: 56, label: { text: "4th floor", x: 111, y: 35 } }),
      // Highlight the failing beam seat above the nut. The hanger itself stays intact.
      ...PARTS.rod({ x1: 70, y1: 34.6, x2: 78, y2: 34.6, w: 1.4, step: 0, failAt: 3 }),
      ...PARTS.nut({ cx: 74, cy: 37, r: 2.6 }),
      ...PARTS.rod({ x1: 86, y1: 26, x2: 86, y2: 66, w: 1, step: 1 }),
      ...PARTS.nut({ cx: 86, cy: 29.7, r: 2.6, step: 1 }),
      ...PARTS.deck({ x: 52, y: 58, width: 56, step: 1, label: { text: "2nd floor", x: 111, y: 61 } }),
      ...PARTS.nut({ cx: 86, cy: 63, r: 2.6, step: 1 }),
      ...PARTS.loadArrow({ x: 62, y: 22, n: 1, step: 2 }),
      ...PARTS.loadArrow({ x: 98, y: 48, n: 1, step: 2 }),
      ...PARTS.loadArrow({ x: 86, y: 18, n: 1, step: 2 }),
    ],
    flows: [],
  },
  // Hyatt Regency: two channels welded into a box, and the weld seam that split.
  "box-beam-weld": {
    title: "The box beam",
    steps: ["Two steel channels", "Welded into a box", "Weld carries load", "Seam splits"],
    parts: [
      ...PARTS.plate({ x: 40, y: 22, width: 80, height: 12, label: { text: "Channel", x: 122, y: 30 } }),
      ...PARTS.plate({ x: 40, y: 50, width: 80, height: 12, step: 1 }),
      ...PARTS.weld({ x1: 42, y1: 43, x2: 118, y2: 43, amp: 1.2, steps: 14, step: 1, label: { text: "Weld seam", x: 122, y: 45 } }),
      ...PARTS.loadArrow({ x: 72, y: 6, n: 3, spread: 10, step: 2 }),
      ...PARTS.crack({ x: 50, y: 44, len: 65, angle: 0, jag: 9, amp: 0.9, step: 2, failAt: 3 }),
    ],
    flows: [],
  },
  // Hyatt Regency: the nut under the box beam, pulling through it.
  "rod-nut-pull": {
    title: "Nut through the beam",
    steps: ["Rod through beam", "Nut under washer", "Washer bends", "Nut pulls through"],
    parts: [
      ...PARTS.plate({ x: 38, y: 34, width: 84, height: 14, fill: 0.28, label: { text: "Box beam", x: 124, y: 42 } }),
      ...PARTS.rod({ x1: 80, y1: 6, x2: 80, y2: 72, w: 1, step: 0, failAt: 3 }),
      ...PARTS.bolt({ cx: 80, cy: 34, r: 2, step: 0 }),
      ...PARTS.plate({ x: 71, y: 45, width: 18, height: 3, step: 1, label: { text: "Washer", x: 92, y: 50 } }),
      ...PARTS.nut({ cx: 80, cy: 50, r: 3, step: 1, failAt: 3 }),
      ...PARTS.loadArrow({ x: 70, y: 12, n: 3, spread: 10, step: 2, label: { text: "Walkway load", x: 100, y: 16 } }),
      ...PARTS.crack({ x: 74, y: 44, len: 24, angle: 0, jag: 6, amp: 0.8, step: 2, failAt: 3 }),
    ],
    flows: [],
  },
  // Tacoma Narrows, 1940: the deck twisting, and the wind feeding the twist.
  "torsional-flutter": {
    title: "Torsional flutter",
    steps: ["Wind on the deck", "Deck twists", "Twist feeds wind", "Deck tears apart"],
    parts: [
      { kind: "path", d: "M24,38 L136,38 L136,44 L24,44 Z", tone: "cyan", step: 0, w: 0.9, fill: 0.3, failAt: 3, to: { d: "M24,32 L136,44 L136,50 L24,42 Z", step: 2 }, label: { text: "Bridge deck", x: 140, y: 40, anchor: "end" } },
      ...PARTS.beam({ x: 20, y: 18, len: 3, vertical: true }),
      ...PARTS.beam({ x: 137, y: 18, len: 3, vertical: true }),
      ...PARTS.pressureArrow({ x1: 8, y1: 30, x2: 26, y2: 32, step: 1, label: { text: "Wind", x: 20, y: 26 } }),
      ...PARTS.pressureArrow({ x1: 8, y1: 40, x2: 26, y2: 42, step: 1 }),
      ...PARTS.pressureArrow({ x1: 8, y1: 50, x2: 26, y2: 52, step: 1 }),
      ...PARTS.crack({ x: 60, y: 40, len: 40, angle: 12, jag: 8, amp: 1.2, step: 3, failAt: 3 }),
    ],
    flows: [],
  },
  // Tacoma Narrows: why the shallow solid girder twisted where a deep truss would not.
  "deck-stiffness": {
    title: "Stiffness against wind",
    steps: ["Shallow plate girder", "Almost no stiffness", "A deep truss resists", "Twist is stopped"],
    parts: [
      ...PARTS.plate({ x: 14, y: 28, width: 54, height: 4, step: 0, label: { text: "Plate girder", x: 16, y: 24 } }),
      ...PARTS.column({ x: 16, y: 32, height: 30, w: 0.9 }),
      ...PARTS.column({ x: 66, y: 32, height: 30, w: 0.9 }),
      ...PARTS.beam({ x: 92, y: 26, len: 54, step: 2 }),
      ...PARTS.beam({ x: 92, y: 50, len: 54, step: 2, label: { text: "Deep truss", x: 96, y: 56 } }),
      ...PARTS.rod({ x1: 92, y1: 26, x2: 110, y2: 50, step: 2 }),
      ...PARTS.rod({ x1: 110, y1: 26, x2: 128, y2: 50, step: 2 }),
      ...PARTS.rod({ x1: 128, y1: 26, x2: 146, y2: 50, step: 2 }),
      ...PARTS.pressureArrow({ x1: 80, y1: 36, x2: 90, y2: 38, step: 1, label: { text: "Wind", x: 78, y: 32 } }),
    ],
    flows: [],
  },
  // Silver Bridge, 1967: the eyebar, its pin, and the crack that ended the bridge.
  "eyebar-crack": {
    title: "Eyebar crack",
    steps: ["Eyebar in tension", "Pin through the eye", "Crack from hole", "Link snaps"],
    parts: [
      ...PARTS.plate({ x: 28, y: 34, width: 104, height: 18, step: 0, label: { text: "Eyebar 330", x: 60, y: 30 } }),
      ...PARTS.bolt({ cx: 40, cy: 43, r: 4, step: 0 }),
      ...PARTS.bolt({ cx: 120, cy: 43, r: 4, step: 0 }),
      ...PARTS.rod({ x1: 8, y1: 43, x2: 26, y2: 43, w: 1.2, step: 1, failAt: 3 }),
      ...PARTS.rod({ x1: 134, y1: 43, x2: 152, y2: 43, w: 1.2, step: 1, failAt: 3 }),
      ...PARTS.loadArrow({ x: 100, y: 12, n: 2, spread: 12, step: 1, label: { text: "Chain load", x: 106, y: 18 } }),
      ...PARTS.crack({ x: 46, y: 40, len: 26, angle: 8, jag: 7, amp: 1, step: 2, failAt: 2 }),
    ],
    flows: [],
  },
  // Silver Bridge: two links and the one pin that joins them.
  "eyebar-pin": {
    title: "Pin joint in a chain",
    steps: ["Two eyebars meet", "One pin joins them", "Load pulls the chain", "One link fails"],
    parts: [
      ...PARTS.plate({ x: 18, y: 36, width: 62, height: 14, step: 0 }),
      ...PARTS.plate({ x: 80, y: 36, width: 62, height: 14, step: 0, label: { text: "Eyebar chain", x: 84, y: 30 } }),
      ...PARTS.bolt({ cx: 80, cy: 43, r: 4, step: 1, failAt: 3, label: { text: "Pin", x: 88, y: 56 } }),
      ...PARTS.loadArrow({ x: 40, y: 14, n: 2, spread: 50, step: 1 }),
      ...PARTS.crack({ x: 60, y: 40, len: 30, angle: 4, jag: 7, amp: 0.9, step: 2, failAt: 2 }),
    ],
    flows: [],
  },
  // I-35W, Minneapolis, 2007: four members meeting on one half-inch gusset plate.
  "gusset-plate": {
    title: "Gusset plate joint",
    steps: ["Four members meet", "One gusset plate", "Half inch of steel", "Plate fractures"],
    parts: [
      ...PARTS.plate({ x: 62, y: 34, width: 36, height: 30, fill: 0.3, step: 1, label: { text: "Gusset plate", x: 100, y: 38 } }),
      ...PARTS.beam({ x: 16, y: 32, len: 48, w: 4, step: 0 }),
      ...PARTS.beam({ x: 96, y: 32, len: 48, w: 4, step: 0 }),
      ...PARTS.rod({ x1: 64, y1: 62, x2: 26, y2: 80, w: 2, step: 0 }),
      ...PARTS.rod({ x1: 96, y1: 62, x2: 134, y2: 80, w: 2, step: 0 }),
      ...PARTS.loadArrow({ x: 74, y: 10, n: 3, spread: 8, step: 2, label: { text: "Deck load", x: 102, y: 16 } }),
      ...PARTS.crack({ x: 66, y: 40, len: 26, angle: 60, jag: 6, amp: 1, step: 2, failAt: 2 }),
    ],
    flows: [],
  },
  // I-35W: how the truss was meant to spread deck load into its members.
  "truss-load-path": {
    title: "Truss load path",
    steps: ["Traffic on the deck", "Truss spreads load", "Members share it", "One member overloaded"],
    parts: [
      ...PARTS.deck({ x: 20, y: 18, width: 120, step: 0 }),
      ...PARTS.beam({ x: 34, y: 54, len: 92, step: 1 }),
      ...PARTS.rod({ x1: 34, y1: 54, x2: 56, y2: 22, w: 1.1, step: 1 }),
      ...PARTS.rod({ x1: 56, y1: 22, x2: 78, y2: 54, w: 1.1, step: 1 }),
      ...PARTS.rod({ x1: 78, y1: 54, x2: 100, y2: 22, w: 1.1, step: 1 }),
      ...PARTS.rod({ x1: 100, y1: 22, x2: 126, y2: 54, w: 1.1, step: 1, failAt: 3 }),
      ...PARTS.plate({ x: 24, y: 54, width: 112, height: 4, fill: 0.4, step: 1 }),
      ...PARTS.loadArrow({ x: 44, y: 8, n: 4, spread: 20, step: 2, label: { text: "Deck load", x: 100, y: 12 } }),
    ],
    flows: [],
  },
  // Deepwater Horizon, 2010: the stack of rams on the seabed and the pipe it could not cut.
  "bop-stack": {
    title: "Blowout preventer",
    steps: ["Stack on seabed", "Rams ready", "Pipe buckled", "Rams cannot cut"],
    parts: [
      { kind: "rect", x: 58, y: 26, width: 46, height: 52, tone: "steel", step: 0, fill: 0.18, label: { text: "BOP stack", x: 108, y: 40 } },
      { kind: "line", x1: 8, y1: 22, x2: 152, y2: 22, tone: "steel", step: 0, w: 0.9, label: { text: "Seabed", x: 16, y: 19 } },
      { kind: "rect", x: 76, y: 4, width: 10, height: 66, tone: "cyan", step: 0, fill: 0.28, label: { text: "Riser", x: 92, y: 12 } },
      { kind: "rect", x: 60, y: 38, width: 42, height: 6, tone: "orange", step: 1, fill: 0.4, label: { text: "Shear rams", x: 108, y: 52 } },
      { kind: "path", d: "M81,70 L81,54 L77,44 L85,36 L81,26", tone: "red", step: 2, w: 1, label: { text: "Buckled pipe", x: 24, y: 60 } },
      { kind: "rect", x: 58, y: 72, width: 12, height: 8, tone: "orange", step: 3, fill: 0.3, label: { text: "Dead battery", x: 24, y: 70 } },
    ],
    flows: [],
  },
  // Deepwater Horizon: the drilling window, mud weight against fracture and pore pressure.
  "drilling-window": {
    title: "Mud weight window",
    steps: ["Rock fracture", "Mud holds gas", "Window closes", "Barrier only"],
    parts: [
      { kind: "line", x1: 16, y1: 22, x2: 144, y2: 22, tone: "steel", step: 0, label: { text: "Fracture pressure", x: 18, y: 19 } },
      { kind: "line", x1: 16, y1: 66, x2: 144, y2: 66, tone: "steel", step: 0, label: { text: "Pore pressure", x: 18, y: 63 } },
      { kind: "rect", x: 62, y: 22, width: 34, height: 44, tone: "cyan", step: 1, fill: 0.22, label: { text: "Safe window", x: 100, y: 46 } },
      { kind: "arrow", x1: 78, y1: 78, x2: 78, y2: 60, tone: "orange", step: 2, w: 0.8 },
      { kind: "arrow", x1: 84, y1: 10, x2: 84, y2: 26, tone: "orange", step: 2, w: 0.8, label: { text: "Mud weight", x: 96, y: 12 } },
      { kind: "path", d: "M76,66 L80,44 L88,22", tone: "red", step: 3, w: 0.9, label: { text: "No margin", x: 112, y: 34 } },
    ],
    flows: [],
  },
  // Oroville, 2017: water cutting the spillway chute back toward its concrete lip.
  "spillway-headcut": {
    title: "Spillway head cut",
    steps: ["Water down chute", "Base erodes", "Crater cuts back", "Toward the lip"],
    parts: [
      ...PARTS.damBody({ x: 12, y: 16, width: 34, height: 58, crest: 0.5 }),
      ...PARTS.spillwayChute({ x: 46, y: 20, width: 62, drop: 48, curve: 0.35, step: 0, label: { text: "Spillway chute", x: 82, y: 16 } }),
      ...PARTS.crack({ x: 88, y: 64, len: 34, angle: 175, jag: 8, amp: 2.4, step: 2, failAt: 3, label: { text: "Head cut", x: 100, y: 56 } }),
      ...PARTS.loadArrow({ x: 48, y: 30, n: 2, spread: 8, step: 1 }),
    ],
    flows: [
      { d: "M50,22 C62,34 74,46 96,68", step: 1, tone: "cyan", speed: 0.6, w: 0.8 },
      { d: "M88,70 C82,62 84,56 86,50", step: 3, tone: "red", speed: 0.5, w: 0.7 },
    ],
  },
  // Johnstown, 1889: the spillway screen clogged and the water went over the crest.
  "spillway-clog": {
    title: "Clogged spillway",
    steps: ["Spillway carries flow", "Screen clogs", "No way out", "Water goes over"],
    parts: [
      ...PARTS.damBody({ x: 14, y: 18, width: 40, height: 56, crest: 0.6 }),
      ...PARTS.plate({ x: 54, y: 28, width: 56, height: 8, fill: 0.3, step: 0, label: { text: "Spillway", x: 112, y: 33 } }),
      ...PARTS.rod({ x1: 62, y1: 20, x2: 62, y2: 74, w: 0.6, step: 1 }),
      ...PARTS.rod({ x1: 70, y1: 20, x2: 70, y2: 74, w: 0.6, step: 1 }),
      ...PARTS.rod({ x1: 78, y1: 20, x2: 78, y2: 74, w: 0.6, step: 1 }),
      ...PARTS.plate({ x: 62, y: 40, width: 34, height: 10, tone: "orange", step: 2, fill: 0.45, label: { text: "Debris and screen", x: 98, y: 48 } }),
      ...PARTS.crack({ x: 30, y: 58, len: 22, angle: 95, jag: 6, amp: 1, step: 3, failAt: 3 }),
    ],
    flows: [{ d: "M22,20 C30,30 34,40 36,52", step: 3, tone: "cyan", speed: 0.6, w: 0.9 }],
  },
  // Champlain Towers South, 2021: the slab punching through at the pool deck column.
  "punching-shear": {
    title: "Punching shear",
    steps: ["Column meets slab", "Load on the slab", "Punching shear", "Slab drops"],
    parts: [
      ...PARTS.plate({ x: 16, y: 26, width: 128, height: 8, fill: 0.26, label: { text: "Pool deck slab", x: 100, y: 22 } }),
      ...PARTS.column({ x: 72, y: 34, height: 42, w: 3, step: 0, label: { text: "Column", x: 58, y: 58, anchor: "end" } }),
      ...PARTS.loadArrow({ x: 64, y: 8, n: 3, spread: 9, step: 1, label: { text: "Deck load", x: 96, y: 12 } }),
      ...PARTS.crack({ x: 66, y: 34, len: 16, angle: 200, jag: 5, amp: 0.8, step: 2, failAt: 2 }),
      ...PARTS.crack({ x: 94, y: 34, len: 16, angle: -20, jag: 5, amp: 0.8, step: 2, failAt: 2 }),
    ],
    flows: [],
  },
  // Champlain Towers South: water reaching rebar, rust expanding, concrete cracking.
  "rebar-corrosion": {
    title: "Rebar corrosion",
    steps: ["Rebar in concrete", "Water reaches steel", "Rust expands", "Concrete cracks"],
    parts: [
      ...PARTS.plate({ x: 20, y: 28, width: 120, height: 38, fill: 0.2, label: { text: "Concrete slab", x: 96, y: 24 } }),
      ...PARTS.rod({ x1: 26, y1: 42, x2: 134, y2: 42, w: 1.4, step: 0, label: { text: "Rebar", x: 26, y: 39 } }),
      ...PARTS.rod({ x1: 26, y1: 54, x2: 134, y2: 54, w: 1.4, step: 0 }),
      ...PARTS.pressureArrow({ x1: 46, y1: 10, x2: 52, y2: 38, step: 1, label: { text: "Water in", x: 58, y: 12 } }),
      ...PARTS.pressureArrow({ x1: 54, y1: 50, x2: 60, y2: 62, step: 2, label: { text: "Rust expands", x: 74, y: 66 } }),
      ...PARTS.crack({ x: 64, y: 30, len: 26, angle: 82, jag: 6, amp: 1, step: 3, failAt: 3 }),
    ],
    flows: [{ d: "M46,10 C48,22 50,30 52,38", step: 1, tone: "cyan", speed: 0.4, w: 0.7 }],
  },
  // Boston molasses, 1919: the manhole and the fatigue crack that ran from it.
  "tank-fatigue": {
    title: "Fatigue at the manhole",
    steps: ["Filled and emptied", "Wall flexes", "Crack at manhole", "Wall tears open"],
    parts: [
      ...PARTS.plate({ x: 40, y: 18, width: 16, height: 58, fill: 0.3, label: { text: "Tank wall", x: 36, y: 24, anchor: "end" } }),
      ...PARTS.bolt({ cx: 48, cy: 48, r: 5, tone: "orange", step: 1, label: { text: "Manhole", x: 60, y: 56 } }),
      ...PARTS.pressureArrow({ x1: 20, y1: 36, x2: 36, y2: 36, step: 2 }),
      ...PARTS.pressureArrow({ x1: 20, y1: 58, x2: 36, y2: 58, step: 2, label: { text: "Repeated cycles", x: 18, y: 66 } }),
      ...PARTS.crack({ x: 56, y: 46, len: 26, angle: 20, jag: 7, amp: 1, step: 2, failAt: 3 }),
    ],
    flows: [],
  },
  // Boston molasses: the wall bulging under the liquid's own weight.
  "hoop-stress": {
    title: "Tank wall bulges",
    steps: ["Molasses fills tank", "Pressure pushes out", "Wall bulges", "Seam gives way"],
    parts: [
      { kind: "path", d: "M48,18 C48,40 48,58 48,78", tone: "steel", step: 0, w: 1.4, failAt: 3, to: { d: "M48,18 C38,40 38,58 48,78", step: 2 }, label: { text: "Steel wall", x: 34, y: 24, anchor: "end" } },
      { kind: "path", d: "M112,18 C112,40 112,58 112,78", tone: "steel", step: 0, w: 1.4, failAt: 3, to: { d: "M112,18 C122,40 122,58 112,78", step: 2 } },
      { kind: "rect", x: 49, y: 30, width: 62, height: 44, tone: "cyan", step: 1, fill: 0.3, label: { text: "Molasses", x: 66, y: 54 } },
      ...PARTS.pressureArrow({ x1: 84, y1: 40, x2: 104, y2: 40, step: 2 }),
      ...PARTS.pressureArrow({ x1: 84, y1: 60, x2: 104, y2: 60, step: 2 }),
      ...PARTS.crack({ x: 48, y: 70, len: 18, angle: 100, jag: 5, amp: 0.8, step: 3, failAt: 3 }),
    ],
    flows: [],
  },
  // Teton, 1976: water finding a path through the dam's core and carrying the soil out.
  "piping-tunnel": {
    section: "pipe", cam: { push: .026 }, title: "Internal erosion",
    steps: ["Water against earth", "Seepage crosses the dam", "Soil washes out", "The channel widens"],
    parts: [
      { kind: "path", d: "M78 32V23H88", label: { text: "Core", x: 90, y: 24 } },
      { kind: "path", step: 2, tone: "orange", d: "M117 59L127 43H140", label: { text: "Soil loss", x: 127, y: 41 } },
    ],
  },
  "overtopping": {
    section: "crest", cam: { push: .026 }, title: "Over the crest",
    steps: ["Reservoir rises", "Water reaches crest", "Flow crosses crest", "Slope can erode"],
    parts: [
      { kind: "path", d: "M78 26V20H87", label: { text: "Crest", x: 89, y: 21 } },
      { kind: "path", step: 2, tone: "orange", d: "M106 49L119 37H145", label: { text: "Downstream", x: 119, y: 35 } },
    ],
  },
  "pier-scour": {
    section: "pier", cam: { push: .022 }, title: "Local pier scour",
    steps: ["Current meets pier", "Water curls downward", "Sediment moves away", "Scour hole deepens"],
    parts: [
      { kind: "path", d: "M76 27H65", label: { text: "Pier", x: 63, y: 28, anchor: "end" } },
      { kind: "path", step: 2, tone: "orange", d: "M93 54L105 49H131", label: { text: "Original bed", x: 105, y: 47 } },
    ],
  },
  "shield-tbm": {
    section: "shield", cam: { push: .018 }, title: "Shield tunnelling",
    steps: ["Cutterhead rotates", "Shield advances", "Spoil travels back", "Rings line the tunnel"],
    parts: [
      { kind: "path", d: "M119 18H120", label: { text: "Cutterhead", x: 121, y: 19 } },
      { kind: "path", step: 1, d: "M28 48V41H33", label: { text: "Conveyor", x: 35, y: 42 } },
      { kind: "path", step: 3, tone: "orange", d: "M57 29V20H49", label: { text: "Lining", x: 47, y: 21, anchor: "end" } },
    ],
  },
  // Earth dams on jointed rock (23 Dec): the lines a dam film spends its middle on, drawn as cutaways of one place.
  "earth-dam-core": {
    section: "zoned", cam: { push: .024 }, title: "Inside an earth dam",
    steps: ["Packed earth and rock", "A dense core", "The core stops water", "Only a trickle passes"],
    parts: [
      { kind: "path", d: "M98 33L112 20H120", label: { text: "Earth fill", x: 121, y: 21 } },
      { kind: "path", step: 1, tone: "orange", d: "M79 30V17H69", label: { text: "Core", x: 67, y: 18, anchor: "end" } },
    ],
  },
  "key-trench": {
    section: "trench", cam: { push: .024 }, title: "The key trench",
    steps: ["Rock under the dam", "A trench is cut", "Steep walls, less digging", "Packed with soil"],
    parts: [
      { kind: "path", d: "M24 40V24H30", label: { text: "Canyon rock", x: 31, y: 25 } },
      { kind: "path", step: 2, tone: "orange", d: "M112 38L124 24H128", label: { text: "Wider cut", x: 129, y: 25 } },
    ],
  },
  "grout-curtain": {
    section: "curtain", cam: { push: .024 }, title: "The grout curtain",
    steps: ["Cracked rock below", "Holes are drilled", "Grout fills the cracks", "The rock is sealed"],
    parts: [
      { kind: "path", d: "M136 58V44H134", label: { text: "Cracked rock", x: 133, y: 45, anchor: "end" } },
      { kind: "path", step: 2, tone: "orange", d: "M85 66L100 66H104", label: { text: "Grout", x: 105, y: 67 } },
    ],
  },
  "rock-bypass": {
    section: "bypass", cam: { push: .028 }, title: "Around the barrier",
    steps: ["Reservoir against rock", "Water enters the joints", "It passes the barrier", "It reaches the soil"],
    parts: [
      { kind: "path", step: 1, d: "M46 57V64H40", label: { text: "Open joints", x: 39, y: 66, anchor: "end" } },
      { kind: "path", step: 3, tone: "orange", d: "M84 58L112 36H122", label: { text: "Trench soil", x: 123, y: 37 } },
    ],
  },
  "soil-arching": {
    section: "arch", cam: { push: .024 }, title: "Soil that hangs",
    steps: ["A narrow soil trench", "Walls carry the weight", "Low soil stays loose", "Pressure opens a crack"],
    parts: [
      { kind: "path", d: "M28 34V16H34", label: { text: "Rock wall", x: 35, y: 17 } },
      { kind: "path", step: 2, tone: "orange", d: "M97 62L122 44H126", label: { text: "Loose zone", x: 127, y: 45 } },
    ],
  },
  "filter-zone": {
    section: "filter", cam: { push: .02 }, title: "How a filter works",
    steps: ["Three layers of soil", "Water carries grains", "Sand stops the grains", "Clear water drains"],
    parts: [
      { kind: "path", d: "M34 20V15H30", label: { text: "Core", x: 28, y: 16, anchor: "end" } },
      { kind: "path", tone: "orange", d: "M80 20V15H84", label: { text: "Filter", x: 85, y: 16 } },
      { kind: "path", d: "M124 20V15H128", label: { text: "Drain", x: 129, y: 16 } },
    ],
  },
  "reservoir-filling": {
    section: "filling", cam: { push: .024 }, title: "The first filling",
    steps: ["A new reservoir", "The water climbs", "The push grows", "Water enters the rock"],
    parts: [
      { kind: "path", d: "M105 24V17H112", label: { text: "New dam", x: 113, y: 18 } },
      { kind: "path", step: 3, tone: "orange", d: "M20 40V15H26", label: { text: "Canyon wall", x: 27, y: 16 } },
    ],
  },
  // St. Francis, 1928: water pressure under the dam lifting its base.
  "base-uplift": {
    section: "lift", cam: { push: .026 }, title: "Uplift under the dam",
    steps: ["Water against concrete", "Water gets under", "Pressure lifts the base", "The dam slides"],
    parts: [
      { kind: "path", d: "M71 21V16H78", label: { text: "Concrete dam", x: 79, y: 17 } },
      { kind: "path", step: 2, tone: "cyan", d: "M104 63H116", label: { text: "Uplift", x: 117, y: 64 } },
    ],
  },
  "uplift": {
    title: "Uplift under the dam",
    steps: ["Water seeps under", "Pressure lifts base", "Dam loses grip", "It gives way"],
    parts: [
      ...PARTS.damBody({ x: 40, y: 22, width: 56, height: 38, crest: 0.6, label: { text: "Concrete dam", x: 42, y: 18 } }),
      ...PARTS.plate({ x: 24, y: 62, width: 108, height: 8, fill: 0.32, step: 0, label: { text: "Foundation rock", x: 100, y: 74 } }),
      ...PARTS.pressureArrow({ x1: 56, y1: 80, x2: 56, y2: 64, step: 1 }),
      ...PARTS.pressureArrow({ x1: 68, y1: 80, x2: 68, y2: 62, step: 1, label: { text: "Water pressure", x: 84, y: 80 } }),
      ...PARTS.pressureArrow({ x1: 80, y1: 80, x2: 80, y2: 64, step: 1 }),
      ...PARTS.crack({ x: 44, y: 60, len: 30, angle: 2, jag: 7, amp: 0.9, step: 2, failAt: 3 }),
      ...PARTS.pressureArrow({ x1: 112, y1: 46, x2: 130, y2: 46, tone: "orange", step: 3, label: { text: "Slides out", x: 116, y: 42 } }),
    ],
    flows: [{ d: "M22,72 C34,70 46,68 58,66", step: 1, tone: "cyan", speed: 0.4, w: 0.7 }],
  },
  // St. Francis: the weak schist abutment and the slip plane under the dam's thrust.
  "abutment-slide": {
    title: "Weak abutment slides",
    steps: ["Dam pushes the rock", "Schist is weak", "Slip plane forms", "Abutment slides"],
    parts: [
      ...PARTS.damBody({ x: 56, y: 22, width: 44, height: 38, crest: 0.6, label: { text: "Dam thrust", x: 58, y: 18 } }),
      ...PARTS.plate({ x: 18, y: 60, width: 124, height: 14, fill: 0.26, step: 0, label: { text: "Schist abutment", x: 92, y: 70 } }),
      ...PARTS.pressureArrow({ x1: 104, y1: 40, x2: 126, y2: 40, tone: "orange", step: 1 }),
      ...PARTS.rod({ x1: 100, y1: 60, x2: 140, y2: 74, w: 1.4, tone: "red", step: 2, failAt: 3, label: { text: "Slip plane", x: 106, y: 56 } }),
      ...PARTS.crack({ x: 70, y: 64, len: 20, angle: 12, jag: 6, amp: 0.9, step: 3, failAt: 3 }),
    ],
    flows: [],
  },
  // Megaprojects (Dec 18): how a supertall tower is built and why it stands. Drawn only for a film about a tower or building
  // whose own line names the thing (rawMechanismPresetFor's megaOk); Jeddah Tower film 25646314: 166 of 187 shots had no drawing.
  "tower-wind-sway": {
    title: "Wind on a tower",
    steps: ["Tall tower stands", "Wind pushes sideways", "The top sways", "Shape breaks the vortices"],
    parts: [
      { kind: "line", x1: 62, y1: 72, x2: 142, y2: 72, tone: "steel", step: 0, label: { text: "Ground", x: 138, y: 69, anchor: "end" } },
      { kind: "path", d: "M74,72 L78,12 L82,12 L86,72 Z", tone: "cyan", step: 0, w: 0.9, fill: 0.3, to: { d: "M74,72 L84,12 L88,12 L86,72 Z", step: 2 }, label: { text: "Tower", x: 92, y: 58 } },
      ...PARTS.pressureArrow({ x1: 30, y1: 22, x2: 66, y2: 22, step: 1, label: { text: "Wind", x: 30, y: 18 } }),
      ...PARTS.pressureArrow({ x1: 30, y1: 34, x2: 66, y2: 34, step: 1 }),
      ...PARTS.pressureArrow({ x1: 30, y1: 46, x2: 66, y2: 46, step: 1 }),
      { kind: "path", d: "M96,28 C104,22 112,34 120,28 C126,24 132,32 138,28", tone: "orange", step: 3, w: 0.8, label: { text: "Vortices", x: 108, y: 42 } },
    ],
    flows: [{ d: "M96,28 C104,22 112,34 120,28 C126,24 132,32 138,28", step: 3, tone: "cyan", speed: 0.5, w: 0.7 }],
  },
  "pile-foundation": {
    title: "Piles under a tower",
    steps: ["Tower load", "Concrete raft spreads it", "Piles reach deep", "Ground carries the weight"],
    parts: [
      ...PARTS.plate({ x: 16, y: 36, width: 128, height: 16, fill: 0.16, step: 0, label: { text: "Soft ground", x: 20, y: 45 } }),
      ...PARTS.plate({ x: 16, y: 52, width: 128, height: 12, fill: 0.32, step: 0, label: { text: "Deep rock", x: 20, y: 60 } }),
      { kind: "rect", x: 66, y: 8, width: 28, height: 22, tone: "steel", step: 0, fill: 0.24, label: { text: "Tower", x: 98, y: 16 } },
      { kind: "rect", x: 50, y: 30, width: 60, height: 6, tone: "orange", step: 1, fill: 0.45, label: { text: "Concrete raft", x: 114, y: 34 } },
      { kind: "rect", x: 56, y: 36, width: 3, height: 24, tone: "cyan", step: 2, fill: 0.5 },
      { kind: "rect", x: 70, y: 36, width: 3, height: 24, tone: "cyan", step: 2, fill: 0.5 },
      { kind: "rect", x: 87, y: 36, width: 3, height: 24, tone: "cyan", step: 2, fill: 0.5 },
      { kind: "rect", x: 101, y: 36, width: 3, height: 24, tone: "cyan", step: 2, fill: 0.5, label: { text: "Piles", x: 108, y: 48 } },
      ...PARTS.pressureArrow({ x1: 80, y1: 1, x2: 80, y2: 7, tone: "orange", step: 0 }),
    ],
    flows: [
      { d: "M57.5,38 L57.5,60", step: 3, tone: "orange", speed: 0.4, w: 0.7 },
      { d: "M71.5,38 L71.5,60", step: 3, tone: "orange", speed: 0.4, w: 0.7 },
      { d: "M88.5,38 L88.5,60", step: 3, tone: "orange", speed: 0.4, w: 0.7 },
      { d: "M102.5,38 L102.5,60", step: 3, tone: "orange", speed: 0.4, w: 0.7 },
    ],
  },
  "concrete-pump": {
    title: "Pumping concrete up",
    steps: ["Pump at the ground", "A pipe climbs the tower", "Concrete pushed upward", "Poured at the top"],
    parts: [
      { kind: "line", x1: 62, y1: 72, x2: 146, y2: 72, tone: "steel", step: 0 },
      { kind: "path", d: "M70,72 L70,10 L92,10 L92,72 Z", tone: "steel", step: 0, w: 0.7, fill: 0.14, label: { text: "Tower", x: 66, y: 40, anchor: "end" } },
      { kind: "rect", x: 118, y: 62, width: 20, height: 10, tone: "orange", step: 0, fill: 0.45, label: { text: "Pump", x: 120, y: 58 } },
      { kind: "path", d: "M118,67 L86,67 L86,14", tone: "cyan", step: 1, w: 1.1, label: { text: "Pipe", x: 100, y: 63 } },
      { kind: "rect", x: 72, y: 10, width: 18, height: 4, tone: "orange", step: 3, fill: 0.5, label: { text: "Top floor", x: 96, y: 13 } },
    ],
    flows: [{ d: "M118,67 L86,67 L86,14", step: 2, tone: "orange", speed: 0.6, w: 1.1 }],
  },
  "climbing-formwork": {
    title: "Climbing formwork",
    steps: ["Concrete core rises", "Formwork grips the wall", "The form climbs a floor", "Next level poured"],
    parts: [
      { kind: "line", x1: 62, y1: 80, x2: 142, y2: 80, tone: "steel", step: 0 },
      { kind: "rect", x: 66, y: 40, width: 28, height: 40, tone: "steel", step: 0, fill: 0.26, label: { text: "Concrete core", x: 98, y: 66 } },
      { kind: "path", d: "M60,40 L100,40 L100,28 L60,28 Z", tone: "orange", step: 1, w: 0.9, fill: 0.3, to: { d: "M60,30 L100,30 L100,18 L60,18 Z", step: 2 }, label: { text: "Formwork", x: 104, y: 30 } },
      { kind: "rect", x: 66, y: 30, width: 28, height: 10, tone: "cyan", step: 3, fill: 0.4, label: { text: "New level", x: 56, y: 36, anchor: "end" } },
    ],
    flows: [{ d: "M58,44 L58,22", step: 2, tone: "cyan", speed: 0.5, w: 0.7 }],
  },
  "tapered-tower": {
    title: "Three legs, tapering up",
    steps: ["Three-legged plan", "Legs brace each other", "The tower tapers", "Wind loses its grip"],
    parts: [
      { kind: "line", x1: 40, y1: 46, x2: 40, y2: 24, tone: "cyan", step: 0, w: 1.4, label: { text: "Plan view", x: 22, y: 70 } },
      { kind: "line", x1: 40, y1: 46, x2: 21, y2: 57, tone: "cyan", step: 0, w: 1.4 },
      { kind: "line", x1: 40, y1: 46, x2: 59, y2: 57, tone: "cyan", step: 0, w: 1.4 },
      { kind: "circle", cx: 40, cy: 46, r: 3, tone: "orange", step: 1, fill: 0.5, label: { text: "Shared core", x: 46, y: 40 } },
      { kind: "path", d: "M92,80 L110,12 L114,12 L132,80 Z", tone: "steel", step: 2, w: 0.9, fill: 0.24, label: { text: "Elevation", x: 136, y: 68, anchor: "end" } },
      ...PARTS.pressureArrow({ x1: 70, y1: 30, x2: 96, y2: 30, step: 3, label: { text: "Wind", x: 74, y: 26 } }),
    ],
    flows: [{ d: "M98,34 C104,40 106,48 104,56", step: 3, tone: "cyan", speed: 0.5, w: 0.7 }],
  },
  "facade-panels": {
    title: "The outer skin",
    steps: ["The tower's frame", "Panels lifted up", "Fixed floor by floor", "The skin is sealed"],
    parts: [
      { kind: "rect", x: 60, y: 14, width: 40, height: 66, tone: "steel", step: 0, w: 0.7, fill: 0.1, label: { text: "Frame", x: 56, y: 70, anchor: "end" } },
      { kind: "line", x1: 120, y1: 4, x2: 120, y2: 34, tone: "steel", step: 1, w: 0.6, label: { text: "Hoist", x: 124, y: 12 } },
      { kind: "rect", x: 112, y: 34, width: 16, height: 10, tone: "cyan", step: 1, fill: 0.4, label: { text: "Panel", x: 124, y: 52 } },
      { kind: "rect", x: 62, y: 62, width: 17, height: 16, tone: "cyan", step: 2, fill: 0.4 },
      { kind: "rect", x: 81, y: 62, width: 17, height: 16, tone: "cyan", step: 2, fill: 0.4 },
      { kind: "rect", x: 62, y: 44, width: 17, height: 16, tone: "cyan", step: 2, fill: 0.4 },
      { kind: "rect", x: 81, y: 44, width: 17, height: 16, tone: "cyan", step: 3, fill: 0.4 },
      { kind: "rect", x: 62, y: 26, width: 17, height: 16, tone: "cyan", step: 3, fill: 0.4 },
      { kind: "rect", x: 81, y: 26, width: 17, height: 16, tone: "cyan", step: 3, fill: 0.4 },
    ],
    flows: [],
  },
  "elevator-zones": {
    title: "Elevators in zones",
    steps: ["Shafts in the core", "Express to sky lobby", "Change to local cars", "Every floor reached"],
    parts: [
      { kind: "path", d: "M60,80 L66,10 L94,10 L100,80 Z", tone: "steel", step: 0, w: 0.8, fill: 0.12, label: { text: "Tower", x: 60, y: 24, anchor: "end" } },
      { kind: "line", x1: 72, y1: 80, x2: 72, y2: 44, tone: "cyan", step: 0, w: 1.2, label: { text: "Local cars", x: 56, y: 60, anchor: "end" } },
      { kind: "line", x1: 88, y1: 80, x2: 88, y2: 44, tone: "orange", step: 1, w: 1.2, label: { text: "Express", x: 104, y: 66 } },
      { kind: "rect", x: 66, y: 42, width: 28, height: 3, tone: "orange", step: 1, fill: 0.5, label: { text: "Sky lobby", x: 104, y: 44 } },
      { kind: "line", x1: 80, y1: 42, x2: 80, y2: 12, tone: "cyan", step: 2, w: 1.2 },
    ],
    flows: [
      { d: "M88,80 L88,46", step: 1, tone: "orange", speed: 0.7, w: 0.9 },
      { d: "M80,42 L80,14", step: 3, tone: "cyan", speed: 0.5, w: 0.9 },
    ],
  },
};

// The reviewed shot beats outrank incidental words anywhere in a long script.
// For a script with several distinct details (Hyatt), retain the existing overview.
export function scriptPreset(shot) {
  const beats = shot?.beats ?? [];
  const named = new Set(beats.map(b => b.graphic?.preset).filter(id => Object.hasOwn(MECH_PRESETS, id)));
  if (named.size === 1) return [...named][0];
  return mechanismPresetFor(beats.map(b => [b.text, b.show].join(" ")).join(" "));
}

export function deniesMechanism(text) {
  return /\b(no|never|not|without|ruled out|didn't|wasn't|wasn’t|didn’t)\b/i.test(text);
}

/**
 * Which preset (if any) explains this sentence. The BOP keeps its own older drawing (templates.mjs), so
 * a preventer sentence returns null here.
 * @param {string} text @returns {keyof typeof MECH_PRESETS | null}
 */
export function mechanismPresetFor(text, o = {}) {
  const preset = rawMechanismPresetFor(text, o);
  // W9: a drawing belongs to its own subject. A condo collapse never gets the dam "uplift" drawing, a dam film never gets a
  // bridge drawing: with the film's topic known, a family's preset is drawn only when the topic names that family.
  if (preset && typeof o.topic === "string" && o.topic.trim()) {
    const family = PRESET_FAMILY[preset];
    if (family && !family.test(o.topic)) return null;
  }
  return preset;
}

/** The earth-dam cutaways: each is drawn only for a line that itself says that process. */
export const DAM_SECTIONS = Object.freeze(["earth-dam-core", "key-trench", "grout-curtain", "rock-bypass", "soil-arching", "filter-zone", "reservoir-filling", "base-uplift"]);
const DAM_TOPIC = /\b(dams?|reservoir|spillway|levee|dike|embankment)\b/i;

/**
 * Which earth-dam cutaway a line explains, or null. How a thing is built or meant to work may be said with "would" or "if"; a line that
 * says the thing was absent or failed gets none, because the drawing shows it working. "drought curtain" is how speech-to-text hears grout.
 * @param {string} text @param {{ topic?: string }} [o] @returns {any}
 */
export function damLine(text, o = {}) {
  const t = String(text ?? "");
  if (typeof o.topic === "string" && o.topic.trim() && !DAM_TOPIC.test(o.topic)) return null;
  if (typeof o.topic !== "string" && !DAM_TOPIC.test(t)) return null;
  const absent = /\b(no|not|never|without|lacked|missing|inadequate)\b|n['’]t\b/i.test(t);
  if (!absent && /\bfilters?\b/i.test(t) && /\b(sand|gravel|catch\w*|stops?|trap\w*|hold\w* back|sieve|particles)\b/i.test(t)) return "filter-zone";
  if (/\b(walls? (?:held|carried|supported|took)\b[^.]{0,20}\bweight|arching)\b/i.test(t)) return "soil-arching";
  if (/\bwater\b[^.]{0,60}\b(?:under|around|through)\b[^.]{0,40}\b(?:curtain|joints?|cracked \w+|ends|fissures?)\b/i.test(t) && !absent && !/\b(block|stop|prevent|keep|seal)\w*\b/i.test(t)) return "rock-bypass";
  if (!absent && /\b(?:grout|drought) curtain\b|\b(?:grout\w*|cement mixture)\b[^.]{0,50}\b(?:fill|seal|crack\w*|holes|pumped)\b|\bpumped in (?:grout|drought|cement)\b/i.test(t) && !/\b(length|cost|estimated|disappeared|doubt)\b/i.test(t)) return "grout-curtain";
  if (/\b(?:key|cut-?off) trench\b|\btrench(?:es)?\b[^.]{0,60}\b(?:block|walls?|steep|narrow|wider|dug|cut|rock)\b/i.test(t) && !/\b(reason|failure|blamed?)\b/i.test(t)) return "key-trench";
  if (!absent && /\b(?:core of (?:fine|clay|earth|dense)|(?:its|the|a) core, a|clay core|soil and rock with a core|earth ?fill dam|earth dam is)\b/i.test(t)) return "earth-dam-core";
  if (!absent && /\b(?:reservoir (?:rose|was rising|began to fill|climbed|filled)|raise the reservoir|fill(?:ing|ed) rate|(?:new |the )?(?:dam|reservoir) is (?:filled|raised) (?:slowly|in)|first filling)\b/i.test(t)) return "reservoir-filling";
  return null;
}

/** Presets that only make sense for one kind of subject, and the words in a topic that name that subject. */
const PRESET_FAMILY = /** @type {Record<string, RegExp>} */ ({
  "pier-scour": /\b(bridges?|viaduct|pier|crossing)\b/i,
  "shield-tbm": /\b(tunnels?|tunnell?ing|tbm|subway|metro|crossrail)\b/i,
  "piping-tunnel": /\b(dam|reservoir|spillway|levee|dike|embankment)\b/i,
  "overtopping": /\b(dam|reservoir|spillway|levee|dike|embankment)\b/i,
  "spillway-headcut": /\b(dam|reservoir|spillway|levee|dike|embankment)\b/i,
  "spillway-clog": /\b(dam|reservoir|spillway|levee|dike|embankment)\b/i,
  "uplift": /\b(dam|reservoir|spillway|levee|dike|embankment)\b/i,
  "base-uplift": DAM_TOPIC,
  "abutment-slide": /\b(dam|reservoir|spillway|levee|dike|embankment)\b/i,
  "tank-fatigue": /\b(tank|molasses|boiler|vessel|storage)\b/i,
  "hoop-stress": /\b(tank|molasses|boiler|vessel|storage|pressure)\b/i,
  "eyebar-crack": /\b(bridge|suspension|span|eyebar)\b/i,
  "eyebar-pin": /\b(bridge|suspension|span|eyebar)\b/i,
  "gusset-plate": /\b(bridge|truss|span|girder|i-35w)\b/i,
  "truss-load-path": /\b(bridge|truss|span|girder|i-35w)\b/i,
  "deck-stiffness": /\b(bridge|suspension|span|girder|tacoma)\b/i,
  "torsional-flutter": /\b(bridge|suspension|span|girder|tacoma)\b/i,
});

/** @param {string} text @param {{ topic?: string }} o @returns {keyof typeof MECH_PRESETS | null} */
function rawMechanismPresetFor(text, o = {}) {
  const t = String(text ?? "");
  // The oil-well drawings (cement, well, drilling window) belong to a film about a well. With the film's topic known (o.topic a string,
  // "" = unknown) they are never drawn for another subject.
  const oilOk = typeof o.topic !== "string" || /\b(oil|offshore|drill\w*|rig|well|wellhead|riser|deepwater|macondo|blowout|petroleum|borehole|gulf of mexico)\b/i.test(o.topic);
  if (/\b(blowout preventer|bop|rams?)\b/i.test(t) || /\bshear(?:ed)? the pipe\b/i.test(t)) return null;
  const denied = deniesMechanism(t);
  if (!denied && /\b(piers?|bridge)\b/i.test(t) && /\bscour(?:ed|ing)?\b/i.test(t)) return "pier-scour";
  if (!denied && /\b(tbm|tunnel[- ]boring machine|cutterhead)\b/i.test(t) && /\b(shield|conveyor|lining rings?|segmental lining)\b/i.test(t)) return "shield-tbm";
  // Megaprojects: a tower or building being built (not a collapse film; those keep their failure drawings). Only for a topic
  // that names one, never with the topic unknown, and only from the line's own words.
  const megaOk = typeof o.topic === "string" && /\b(tower|towers|skyscraper|supertall|megatall|high-rise|burj|tallest building)\b/i.test(o.topic) && !/\b(collapse\w*|disaster|failure|fire|fell)\b/i.test(o.topic);
  if (megaOk) {
    if (/\b(piles|each pile|pile cap|piling|raft foundation|concrete raft)\b/i.test(t)) return "pile-foundation";
    if (/\b(pump\w*)\b[^.]{0,60}\bconcrete\b|\bconcrete\b[^.]{0,60}\bpump\w*/i.test(t)) return "concrete-pump";
    if (/\b(climbing formwork|jump form\w*|self-climbing|formwork)\b/i.test(t)) return "climbing-formwork";
    if (/\b(facade|façade|curtain wall|cladding|outer skin|glass panels?)\b/i.test(t)) return "facade-panels";
    if (/\b(elevators?|sky lobby|sky lobbies)\b/i.test(t)) return "elevator-zones";
    if (/\b(tapers?|tapering|three[- ]legged|three wings|y[- ]shaped|three-petal\w*)\b/i.test(t)) return "tapered-tower";
    if (!deniesMechanism(t.replace(/\bwithout letting\b/gi, "")) && /\b(winds?|windy|windloads?|sway(?:s|ed|ing)?|vortex(?:es)?|vortices)\b/i.test(t)) return "tower-wind-sway";
  }
  const dam = damLine(t, o);
  if (dam) return dam;
  // The eleven films' own mechanisms, most specific first, so a sentence never falls into a general drawing.
  if (/\b(punch\w*|slab (?:drops|punches)|column meets a slab)\b/i.test(t)) return "punching-shear";
  if (/\b(rebar|corrosion|rust\w*)\b/i.test(t)) return "rebar-corrosion";
  if (/\b(fatigue|manhole)\b/i.test(t)) return "tank-fatigue";
  if (/\b(hoop|bulg\w*|tank wall)\b/i.test(t)) return "hoop-stress";
  if (/\b(eyebar|chain link)\b/i.test(t)) return /\bcrack/i.test(t) ? "eyebar-crack" : "eyebar-pin";
  if (/\b(gusset)\b/i.test(t)) return "gusset-plate";
  // This drawing ends with a torn deck. A narrative twist, vibration or a
  // twisting gate alone cannot justify showing a bridge failure.
  if (!denied && !/\b(might|could|may|would|prevent\w*|risk|possible|if)\b|n['’]t\b|\?/i.test(t)) {
    if (/\btorsional[- ]flutter\b/i.test(t)) return "torsional-flutter";
    const deckTwist = /\b(deck|span|bridge) (?:itself )?(?:began to |started to |was |is )?twist(?:ed|ing|s)?\b/i;
    if (t.split(/[.!?;]/).some(line => deckTwist.test(line) && /\bwinds?\b/i.test(line)
      && /\b(tore|tears?|torn|ripped|collapse[ds]?|failed|broke)\b/i.test(line))) return "torsional-flutter";
  }
  if (/\b(plate girder|stiff\w*|deep truss)\b/i.test(t)) return "deck-stiffness";
  if (/\b(truss|load path)\b/i.test(t)) return "truss-load-path";
  const walkwayTopic = /\b(hyatt|walkways?|skywalks?)\b/i.test(o.topic ?? "");
  // scriptPreset joins many beats. A denial in a different sentence cannot cancel a named rod change.
  if (walkwayTopic || !o.topic) {
    const affirmed = t.split(/[.!?;]/).filter(line => !deniesMechanism(line)).join(" ");
    if (/\b(two (?:hanger )?rod sets|two hanger rods|split (?:hanger )?rods?)\b/i.test(affirmed)
        || (walkwayTopic && /\btwo rods\b/i.test(affirmed))) return "hanger-rod-double";
    if (/\b(hangers?|rod from the ceiling|one long rod)\b/i.test(affirmed) || (walkwayTopic && /\bone rod\b/i.test(affirmed))) {
      return /\b(own rod|separate (?:hanger )?rods?|doubled)\b/i.test(affirmed) ? "hanger-rod-double" : "hanger-rod-single";
    }
  }
  if (/\b(nut|washer)\b/i.test(t)) return "rod-nut-pull";
  if (/\b(box beam|weld seam|two channels|welded)\b/i.test(t)) return "box-beam-weld";
  if (denied && /\b(internal erosion|overtopp?\w*|seep\w*|piping|scour\w*|cutterhead|tbm)\b/i.test(t)) return null;
  // This section ends with soil leaving a widening channel. A wet spot or a
  // path through a dam does not establish that, even when material is unknown.
  if (/\b(internal erosion|piping|seep\w*|clay core|core of the dam|finding a path|path through the (?:dam|core))\b/i.test(t)) {
    if (denied || /\b(cannot|could|might|may|would|if|prevent\w*|possible|potential|risk of|suspect\w*|ruled out|concrete|masonry|(?:steel|plastic|metal|copper|drainage|pvc) piping)\b|n['’]t\b|\?/i.test(t)) return null;
    if (/\binternal erosion\b|\bpiping (?:through|inside|within|in) (?:the |an? )?(?:dam|core|embankment|soil|fill)\b/i.test(t)) return "piping-tunnel";
    const loss = /\b(?:seepage|seeping water|water seeping(?: through (?:the )?(?:dam|core|soil|fill))?) (?:was |is |had )?(?:carr(?:ies|ied|ying)|wash(?:es|ed|ing)) (?:out |away )?(?:the )?(?:fine )?(?:soil|sand|silt|grains|particles)\b/i;
    return loss.test(t) ? "piping-tunnel" : null;
  }
  if (!denied && /\b(overtopp?(?:ed|ing|s)?|over the top|fish screen)\b/i.test(t)) return "overtopping";
  // These drawings end in structural failure. Require the structure and
  // its mechanism together, without borrowing an action from the next line.
  // "Beyond what they could carry" describes capacity, not uncertainty
  // about an observed failure. Keep the modal guard on the event itself.
  const capacity = /\bwhat (?:they|it|the (?:columns?|struts?)) could (?:take|carry|support|withstand|bear)\b/gi;
  const clauses = t.split(/[.!?;]/).filter(line => !deniesMechanism(line)
    && !/\b(prevent\w*|avoid\w*|risk of|might|could|may|possible|suspect\w*)\b|n['’]t\b/i.test(line.replace(capacity, "")));
  if (!t.includes("?") && clauses.some(line => /\bspillway\b/i.test(line)
    && /\b(head[- ]?cut\w*|erod\w*|erosion|crater\w*|cutting back)\b/i.test(line))) return "spillway-headcut";
  if (!t.includes("?") && clauses.some(line => /\buplift\b/i.test(line)
    || /\bpressure (?:built up |rose |increased )?(?:under|underneath|beneath) (?:the )?(?:dam|base|foundation)\b/i.test(line)
    || /\bwater\b[^,]{0,45}\b(?:under|beneath) (?:the )?dam\b[^,]{0,30}\b(?:push\w* up|lift\w*)\b/i.test(line))) return "uplift";
  if (/\b(abutment|schist|conglomerate|rock on either side)\b/i.test(t)) return "abutment-slide";
  if (oilOk && /\b(drilling window|mud weight|fracture pressure|pore pressure)\b/i.test(t)) return "drilling-window";
  // A pipe buckling in a well and a column of fluid are not a loaded strut.
  // A bent pipe also does not establish that the cement barrier gave way.
  if (/\b(?:drill )?pipe\b[^.!?;]{0,45}\bbuckl\w*\b|\bbuckl\w*\b[^.!?;]{0,30}\b(?:drill )?pipe\b/i.test(t)) return null;
  if (!t.includes("?") && clauses.some(line =>
    /\b(?:columns?|struts?) (?:had |has |have |began to |started to |was |were |is |are )?buckl(?:e[ds]?|ing)\b|\bbuckl(?:ed|ing) (?:columns?|struts?)\b|\bbuckling of (?:the )?(?:columns?|struts?)\b/i.test(line)
    && !/\bcolumns? of\b/i.test(line))) return "buckling";
  if (oilOk && /\b(cement|barrier|casing)\b/i.test(t)) return "cement";
  if (oilOk && /\b(well|riser|drill ?pipe|gas kick|pressure|blowout)\b/i.test(t)) return "well";
  return null;
}

/**
 * A preset as a spec for a graphic shot, with the sentence's own words as the caption trail. Every curated
 * drawing gets the kit's two moves unless it asks for its own (BIG-3 polish, 5 Dec): a slow camera orbit and
 * push (`.dg` turns a little and comes closer, so a drawing is never a flat still) and a freeze-label-resume
 * beat on the failing step (the drawing holds on the moment it gives way, the failing part is named, then the
 * motion carries on). A preset that names its own `cam`, `beat` or `reveal` keeps it exactly.
 * @param {keyof typeof MECH_PRESETS} name @param {{ source?: string }} [o] */
export function presetSpec(name, o = {}) {
  const spec = /** @type {any} */ (structuredClone(MECH_PRESETS[name]));
  if (!spec.cam) spec.cam = { orbit: 1.2, push: 0.012 };
  if (spec.beat === undefined) {
    const failing = (spec.parts ?? []).find((/** @type {any} */ p) => p.failAt !== undefined);
    if (failing) {
      const named = (spec.parts ?? []).find((/** @type {any} */ p) => p.failAt === failing.failAt && p.label?.text);
      spec.beat = { at: failing.failAt, hold: 0.7, label: named?.label?.text ?? "" };
    }
  }
  return { ...spec, ...(o.source ? { source: o.source } : {}) };
}

// ---------------------------------------------------------------------------------------------- geomap

/**
 * BIG-9 Part 3: the map fly-in's three stages, globe to country to site, and the one style every map in a
 * film uses (the same place always comes back in the same style, because the style is this constant and the
 * drawing is a pure function of `{lat, lon}`). Never a second map module: this is the kit's GEOMAP.
 */
export const MAP_STYLE = Object.freeze({
  spans: Object.freeze([300, 60, 13]),
  zoom: Object.freeze([[1, 2.6], [1.8, 1.15], [2.4, 1]]),
  /** The share of the clip each stage is on screen, and the crossfade between them. */
  windows: Object.freeze([[0, 0.46], [0.28, 0.74], [0.58, 1]]),
  /** A map with rivers, names or a route of its own lands on the site sooner: those have to be read. */
  readWindows: Object.freeze([[0, 0.24], [0.14, 0.4], [0.3, 1]]),
  fade: 0.1,
});

/** Runs in the page: each name takes the first free side of its dot (clear of the title, the credit, the place tag and the
 * names before it); a name with no room is left out, its dot stays. */
function layLabels(svg) {
  const taken = [...document.querySelectorAll(".kick,.foot,.tag .nm,.tag .co")].map((e) => e.getBoundingClientRect());
  const pin = { left: innerWidth / 2 - innerHeight * 0.05, right: innerWidth / 2 + innerHeight * 0.05, top: innerHeight * 0.45, bottom: innerHeight * 0.55 };
  taken.push(pin);
  const free = (r) => r.left > innerWidth * 0.03 && r.right < innerWidth * 0.97 && r.top > innerHeight * 0.03 && r.bottom < innerHeight * 0.97 && !taken.some((o) => r.left < o.right + 8 && o.left - 8 < r.right && r.top < o.bottom + 8 && o.top - 8 < r.bottom);
  for (const g of svg.querySelectorAll(".gl")) {
    const text = g.querySelector("text"), plate = g.querySelector("rect"), x = Number(g.dataset.x), y = Number(g.dataset.y);
    const size = Number(text.getAttribute("font-size")), gap = size * 0.55;
    const sides = [["start", gap, size * 0.35], ["end", -gap, size * 0.35], ["middle", 0, -size], ["middle", 0, size * 1.7], ["start", gap, -size], ["end", -gap, -size], ["start", gap, size * 1.7], ["end", -gap, size * 1.7], ["middle", 0, -size * 2.4], ["middle", 0, size * 3]];
    let placed = false;
    for (const [anchor, dx, dy] of sides) {
      text.setAttribute("text-anchor", anchor); text.setAttribute("x", String(x + dx)); text.setAttribute("y", String(y + dy));
      const b = text.getBBox();
      plate.setAttribute("x", String(b.x - 5)); plate.setAttribute("y", String(b.y)); plate.setAttribute("width", String(b.width + 10)); plate.setAttribute("height", String(b.height));
      const r = plate.getBoundingClientRect();
      if (free(r)) { taken.push(r); placed = true; break; }
    }
    if (!placed) g.style.display = "none";
  }
}

export const GEOMAP = {
  seconds: 6,
  /**
   * @param {{ lat: number, lon: number, label?: string, context?: string, source?: string,
   *   route?: { lat: number, lon: number }[], flow?: boolean, fly?: "globe" | "none",
   *   span?: number, rivers?: { lat: number, lon: number }[][], places?: { lat: number, lon: number, name: string, dot?: boolean }[] }} d @param {Frame} f
   */
  html(d, f, alpha = false) {
    const lat = Number(d.lat), lon = Number(d.lon);
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Error("geomap: lat and lon are required");
    // A map of a small region asks for a closer last stage (`span`, degrees across): a coast alone says nothing there.
    const K = 4, asked = Number(d.span) > 0 ? Number(d.span) : MAP_STYLE.spans[2];
    // A place out at sea: the last stage opens until the nearest coast stands in the frame, and that coast is lit like a country (Deepwater
    // 51662354523: "Gulf of Mexico" ended on empty dark water, "Deepwater Horizon" on a coast too dark to see).
    const sea = !countryNear(lon, lat), reach = sea ? coastReach(lon, lat, f.width / f.height) : null;
    const FINAL_DEG = reach === null ? asked : Math.max(asked, Math.min(MAP_STYLE.spans[1], (3 * reach * f.width) / (f.height * Math.cos((lat * Math.PI) / 180))));
    // One vector map four times the frame, so the whole zoom is crisp; the page scales it down to the region and back up to the site.
    const style = (/** @type {string} */ svg) => svg
      .replace(/<g transform="translate\([^"]*\)">[\s\S]*?<\/g>(?=<\/svg>)/, "")
      .replaceAll("#bef264", TONE.cyan).replace("#11252a", "#12283f").replace("#070f11", "#07121f").replace("#26402f", "#16394a").replace("#1a2a23", "#12283a").replace("#3b5a4a", "#3a6a86");
    // The fly-in: the globe, then the country, then the site, each layer drawn around the same place and
    // scaled into the next. `fly: "none"` keeps the older one-raster zoom for a shot that has no room for it.
    const stages = d.fly === "none" ? [FINAL_DEG] : [MAP_STYLE.spans[0], MAP_STYLE.spans[1], FINAL_DEG];
    const layers = stages.map((span, i) => `<div class="ly l${i}" data-i="${i}">${style(mapSvg({ lat, lon, width: f.width * K, height: f.height * K, spanDeg: span, lit: span < MAP_STYLE.spans[0] }))}</div>`).join("");
    // A route or a flow line (a flood path, a ship track): drawn on the site layer's own projection, so it
    // starts and ends exactly on the places it names.
    const route = Array.isArray(d.route) ? d.route.filter((p) => Number.isFinite(Number(p?.lat)) && Number.isFinite(Number(p?.lon))) : [];
    const layer = { lat, lon, width: f.width, height: f.height, spanDeg: FINAL_DEG };
    const pts = [{ lat, lon }, ...route].map((p) => projectPoint(layer, Number(p.lat), Number(p.lon)));
    const line = pts.length > 1
      ? `<svg class="rt" width="${f.width}" height="${f.height}" viewBox="0 0 ${f.width} ${f.height}"><path class="rtr" pathLength="1" d="${pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("")}" fill="none" stroke="${TONE.cyan}" stroke-width="${Math.max(3, f.height * 0.006)}" stroke-linecap="round" stroke-linejoin="round" style="stroke-dasharray:1 1.02;stroke-dashoffset:1"/></svg>`
      : "";
    // Rivers and town names to read the place against, on the same projection as the route; simplified, and the foot says so.
    const at = (/** @type {{ lat: number, lon: number }} */ q) => projectPoint(layer, Number(q.lat), Number(q.lon));
    const rivers = (d.rivers ?? []).map((r) => `<path d="${r.map((q, i) => { const p = at(q); return `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join("")}" fill="none" stroke="#5f9fc4" stroke-width="${Math.max(2, f.height * 0.005)}" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
    const towns = (d.places ?? []).map((q) => { const p = at(q), left = Number(q.lon) < lon, r = f.height * 0.007; return `${q.dot === false ? "" : `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(1)}" fill="#EEF0EA"/>`}<g class="gl" data-plate data-x="${p.x.toFixed(1)}" data-y="${p.y.toFixed(1)}"><rect rx="4" fill="#07121f" fill-opacity=".9"/><text x="${(p.x + (left ? -2 : 2) * r).toFixed(1)}" y="${(p.y + r).toFixed(1)}" text-anchor="${left ? "end" : "start"}" font-size="${(f.height * 0.032).toFixed(1)}" font-weight="700" fill="${q.dot === false ? "#8fc3e3" : "#EEF0EA"}" stroke="#07121f" stroke-width="${(f.height * 0.006).toFixed(1)}" paint-order="stroke">${esc(q.name)}</text></g>`; }).join("");
    // Rivers go under the route and their names over it, so no line runs across a name.
    const sheet = (/** @type {string} */ inner) => inner ? `<svg class="rt geo" style="opacity:0;font-family:var(--text)" width="${f.width}" height="${f.height}" viewBox="0 0 ${f.width} ${f.height}">${inner}</svg>` : "";
    const geo = sheet(rivers);
    const label = cap4(d.label ?? "");
    const ns = lat >= 0 ? "N" : "S", ew = lon >= 0 ? "E" : "W";
    const coord = `${Math.abs(lat).toFixed(2)}°${ns}  ${Math.abs(lon).toFixed(2)}°${ew}`;
    const plain = chrome({ kicker: d.context ? cap4(d.context) : "Location", foot: [d.source ? `Source: ${d.source}` : "", "Map: Natural Earth (public domain)", geo || towns ? "Rivers simplified" : ""] },
      layers + geo + line + sheet(towns)
      + `<div class="pin"><i class="r r0"></i><i class="r r1"></i><i class="r r2"></i><b></b></div>`
      + `<div class="tag" data-plate><div class="nm">${esc(label)}</div><div class="co">${esc(coord)}</div></div>`);
    const body = plain.replace('class="kick"', 'class="kick" data-plate').replace('class="foot"', 'class="foot" data-plate');
    // Rivers, names and a route are laid on the site at rest: the ground under them does not move.
    const zoom = d.fly === "none" ? [[1, 1]] : (geo || towns || line) ? [MAP_STYLE.zoom[0], MAP_STYLE.zoom[1], [1, 1]] : MAP_STYLE.zoom;
    const windows = d.fly === "none" ? [[0, 1]] : (geo || towns || line) ? MAP_STYLE.readWindows : MAP_STYLE.windows;
    return kitPage({ frame: f, alpha, data: { K, S: stages.length, Z: zoom, W: windows, fade: MAP_STYLE.fade, flow: Boolean(d.flow), route: pts.length > 1 }, body, ground: "night",
      css: `${CHROME_CSS}
.ly{position:absolute;left:50%;top:50%;width:${f.width * K}px;height:${f.height * K}px;transform:translate(-50%,-50%) scale(${1 / K});transform-origin:50% 50%;will-change:transform,opacity;opacity:0}
.ly svg{display:block;width:100%;height:100%}
.kick,.foot,.tag .nm,.tag .co{background:rgba(7,18,31,.9);border-radius:.3em;padding:.15em .4em;width:fit-content}.foot{width:auto}
.rt{position:absolute;left:0;top:0;pointer-events:none}
.pin{position:absolute;left:50%;top:50%;width:0;height:0;opacity:0}.pin b{position:absolute;left:-1.1em;top:-1.1em;width:2.2em;height:2.2em;border-radius:50%;background:${TONE.orange};box-shadow:0 0 0 .35em rgba(11,27,46,.8),0 0 2.4em ${TONE.orange}}
.pin .r{position:absolute;left:-5em;top:-5em;width:10em;height:10em;border-radius:50%;border:.28em solid ${TONE.orange};opacity:0}
.tag{position:absolute;left:calc(50% + 4em);top:calc(50% - 8.4em);opacity:0}
.tag .nm{font:800 6.4em var(--display);color:#EEF0EA;text-shadow:0 .06em .4em rgba(0,0,0,.85);line-height:1}
.tag .co{margin-top:.5em;font:700 2.5em var(--text);letter-spacing:.14em;color:${TONE.cyan};text-shadow:0 .1em .4em rgba(0,0,0,.9)}`,
      // The stages cross-fade while each one keeps zooming: globe -> country -> site, the pin and its place
      // name landing on the last one, and a route or flow line drawing in over the site.
      seek: `${KICK_JS}
// The windows are shares of the clip. Read as seconds, the whole flight took one second and a small-region map then stood
// empty until its rivers came (Johnstown film 724: four blank maps of 6 s).
const N=D.S,F=D.fade*T;
$$('.ly').forEach((e,i)=>{const w=D.W[i].map((x)=>x*T),z=D.Z[i];
  const inn=i===0?1:ease('out',seg(t,w[0],w[0]+F));
  const out=i<N-1?ease('inOut',seg(t,w[1]-F,w[1])):0;
  e.style.opacity=String(Math.max(0,inn*(1-out)));
  const p=ease('inOut',seg(t,w[0],w[1]));const s=(1/D.K)*(z[0]+(z[1]-z[0])*p);
  e.style.transform='translate(-50%,-50%) scale('+s+')';});
if(D.route){const rp=ease('inOut',seg(t,T-2.6,T-.8));const r=$('.rtr');if(r){r.style.strokeDashoffset=String(1-rp);if(D.flow&&t>T-.8)r.style.strokeDashoffset=String(-(t-T+.8)*.35);}}
const G=N>1?D.W[N-1][0]*T:0;
$$('.geo').forEach((g)=>{g.style.opacity=String(seg(t,G,G+F));if(g.querySelector('.gl')&&!g.dataset.laid){g.dataset.laid='1';(${layLabels.toString()})(g);}});
const P=Math.min(T-2.1,G+F),pa=seg(t,P,P+.6);$('.pin').style.opacity=String(pa);$('.pin b').style.transform='scale('+(.4+.6*ease('out',pa))+')';
$$('.pin .r').forEach((e,i)=>{const k=((t-(P+.5)+i*.55)/1.65);const ph=k-Math.floor(k);const on=t>P+.5?1:0;e.style.opacity=String(on*(1-ph)*.85);e.style.transform='scale('+(.25+ph*1.1)+')';});
const tg=ease('out',seg(t,P+.6,P+1.2));$('.tag').style.opacity=String(tg);$('.tag').style.transform='translateY('+(1.4*(1-tg))+'em)';`,
    });
  },
};

// ---------------------------------------------------------------------------------------------- datachart

/** A bar's name on up to two lines, never cut inside a word ("Original plan woul", Hyatt run 53094018907). */
const wholeWords = (/** @type {unknown} */ s, /** @type {number} */ n) => { const t = String(s ?? "").trim(); return t.length <= n ? t : t.slice(0, n + 1).replace(/\s+\S*$/, "").slice(0, n); };
/** @param {{ label: string, value: number, text?: string }[]} items */
const isYears = (items) => items.length >= 3 && items.every((i) => /^(1[5-9]|20)\d\d$/.test(String(i.label).trim()));

export const DATACHART = {
  seconds: 6,
  /** @param {{ kind?: "bars" | "line", title?: string, unit?: string, source?: string, items: { label: string, value: number, text?: string }[] }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const items = (d.items ?? []).filter((i) => Number.isFinite(Number(i.value)) && Number(i.value) >= 0).slice(0, 7).map((i) => ({ label: wholeWords(i.label, 36), value: Number(i.value), text: i.text ?? String(i.value) }));
    if (items.length < 2 || !items.some((i) => i.value > 0)) throw new Error("datachart: needs at least two numeric items");
    const kind = d.kind ?? (isYears(items) ? "line" : "bars");
    const max = Math.max(...items.map((i) => i.value));
    const foot = [d.source ? `Source: ${d.source}` : "", d.unit ? d.unit : ""];
    if (kind === "line") {
      const X0 = 18, X1 = 146, Y0 = 70, Y1 = 26; // plot box in a 160 x 90 view
      const pts = items.map((it, i) => [X0 + (X1 - X0) * (i / (items.length - 1)), Y0 - (Y0 - Y1) * (it.value / max)]);
      const path = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join("");
      const grid = [0, 0.5, 1].map((g) => `<line x1="${X0}" x2="${X1}" y1="${Y0 - (Y0 - Y1) * g}" y2="${Y0 - (Y0 - Y1) * g}" stroke="rgba(238,240,234,.14)" stroke-width=".25"/>`).join("");
      const dots = pts.map((p, i) => `<g class="pt" data-f="${(i / (items.length - 1)).toFixed(3)}"><circle cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="1.5" fill="${i === items.length - 1 ? TONE.orange : TONE.cyan}" stroke="${NAVY}" stroke-width=".5"/><text class="v" x="${(i ? p[0] : p[0] - 1.5).toFixed(2)}" y="${(p[1] - 3.2).toFixed(2)}" text-anchor="${i ? "middle" : "end"}">${esc(items[i].text)}</text><text class="x" x="${p[0].toFixed(2)}" y="${Y0 + 6.5}" text-anchor="middle">${esc(items[i].label)}</text></g>`).join("");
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
.rows{position:absolute;left:6.8%;right:6.8%;top:19%;bottom:15%;display:flex;flex-direction:column;justify-content:space-around}
.row{display:flex;align-items:center;gap:2.2em;opacity:0}.lb{flex:0 0 17%;font:700 3.6em var(--text);color:#EEF0EA;text-align:right;line-height:1.15;overflow-wrap:anywhere}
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
    return kitPage({ frame: f, alpha, data: { value, dec, year: d.year === true, pre: d.prefix ?? "", suf: d.suffix ?? "" }, body, ground: "night",
      css: `${CHROME_CSS}
.cb{position:absolute;left:9.5%;right:9.5%;top:50%;transform:translateY(-50%);text-align:center}
.num{font:800 22em var(--display);line-height:.95;color:${TONE.orange};letter-spacing:-.03em;font-variant-numeric:tabular-nums;text-shadow:0 0 .35em rgba(242,169,59,.28)}
.rule{height:.5em;width:0;margin:.9em auto 1em;background:${TONE.cyan}}
.ln{overflow:hidden;font:700 6.4em var(--display);color:#EEF0EA;line-height:1.15}.ln span{display:inline-block}`,
      seek: `const p=ease('out',seg(t,.3,1.7));const n=$('.num');n.textContent=D.pre+(D.value*p).toLocaleString('en-US',{minimumFractionDigits:D.dec,maximumFractionDigits:D.dec,useGrouping:!D.year})+D.suf;
n.style.transform='scale('+(1.07-.07*ease('out',seg(t,.15,1.1))+.05*seg(t,1.1,T))+')';n.style.opacity=String(seg(t,.05,.3));
$('.rule').style.width=(26*ease('out',seg(t,.1,.5)))+'em';
$$('.ln').forEach((e)=>{const i=+e.dataset.i,a=.1+i*.1,k=ease('out',seg(t,a,a+.3));e.firstChild.style.transform='translateY('+(110*(1-k))+'%)';e.style.opacity=String(k>0?1:0);});
const out=ease('inOut',seg(t,T-.35,T));$('.cb').style.opacity=String(1-out);`,
    });
  },
};

// ---------------------------------------------------------------------------------------------- counted drawings

/**
 * A number the voice says, drawn as what it counts: one figure for every person, one mark for every day or minute, a hundred squares for
 * a percentage. The viewer sees the size of it, and nothing is drawn that the number does not say.
 * @param {number} n @param {{ per?: number, cell: (i: number, x: number, y: number, s: number) => string, wide?: number }} o wide: how much wider than high one cell is
 */
function countGrid(n, o) {
  const W = 128, H = 34, wide = o.wide ?? 1;
  // The row length that gives the largest cell inside the box, in full tens for a long count (it can be checked by eye).
  let cols = o.per ?? 1, size = 0;
  if (!o.per) for (let c = 1; c <= n; c += 1) { if (n > 20 && c % 10) continue; const k = Math.min(W / (c * wide), H / Math.ceil(n / c), 26); if (k > size) { size = k; cols = c; } }
  size = Math.min(W / (cols * wide), H / Math.ceil(n / cols), 26);
  const rows = Math.ceil(n / cols), x0 = 80 - (cols * wide * size) / 2, y0 = 37 - (rows * size) / 2;
  return Array.from({ length: n }, (_, i) => `<g class="u" data-i="${i}">${o.cell(i, x0 + ((i % cols) + 0.5) * wide * size, y0 + (Math.floor(i / cols) + 0.5) * size, size)}</g>`).join("");
}

/** @param {any} d @param {Frame} f @param {boolean} alpha @param {string} units @param {number} lit how many units light up */
function countPage(d, f, alpha, units, lit) {
  const value = Number(d.value);
  const body = chrome({}, `<svg class="dg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid meet">${units}</svg><div class="cn"><b></b><span>${esc(cap4(d.text ?? ""))}</span></div>`);
  return kitPage({ frame: f, alpha, data: { overFootage: alpha, value, lit, approx: Boolean(d.approx), suf: d.suffix ?? "" }, body, ground: "night",
    css: `${CHROME_CSS}.dg{position:absolute;inset:0;width:100%;height:100%}.u{opacity:.2}
.cn{position:absolute;left:8%;right:8%;top:64%;text-align:center;white-space:nowrap;color:#EEF0EA;font:700 6.4em var(--display);line-height:1}
.cn b{font:800 14em var(--display);font-size:2.1em;color:${TONE.orange};margin-right:.22em;font-variant-numeric:tabular-nums}`,
    // All lit well before the shot ends, however short it is.
    seek: `const E=Math.min(2.2,T*.55),p=seg(t,.15,E);const us=$$('.u');us.forEach((g)=>{const i=+g.dataset.i;const on=i<D.lit?ease('out',seg(p*D.lit,i,i+1)):0;g.style.opacity=String(.2+.8*on);});
$('.cn b').textContent=(D.approx?'≈':'')+Math.round(D.value*p).toLocaleString('en-US')+D.suf;`,
  });
}

/** @param {any} d @param {number} max */
function wholeCount(d, max) {
  const n = Number(d.value);
  if (!Number.isInteger(n) || n < 2 || n > max) throw new Error(`a counted drawing needs a whole number from 2 to ${max}`);
  return n;
}

const PEOPLE = {
  seconds: 4,
  /** @param {{ value: number, text?: string }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const n = wholeCount(d, 200);
    const cell = (/** @type {number} */ _i, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ s) => `<circle cx="${x.toFixed(2)}" cy="${(y - s * 0.27).toFixed(2)}" r="${(s * 0.13).toFixed(2)}" fill="${TONE.orange}"/><path d="M${(x - s * 0.19).toFixed(2)},${(y + s * 0.42).toFixed(2)} v${(-s * 0.33).toFixed(2)} a${(s * 0.19).toFixed(2)},${(s * 0.19).toFixed(2)} 0 0 1 ${(s * 0.38).toFixed(2)},0 v${(s * 0.33).toFixed(2)} z" fill="${TONE.orange}"/>`;
    return countPage(d, f, alpha, countGrid(n, { wide: 0.56, cell }), n);
  },
};

const SPAN = {
  seconds: 4,
  /** One bar for every day, hour, minute, month or year. @param {{ value: number, text?: string }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const n = wholeCount(d, 120);
    const cell = (/** @type {number} */ _i, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ s) => `<rect x="${(x - s * 0.17).toFixed(2)}" y="${(y - s * 0.4).toFixed(2)}" width="${(s * 0.34).toFixed(2)}" height="${(s * 0.8).toFixed(2)}" rx="${(s * 0.06).toFixed(2)}" fill="${TONE.cyan}"/>`;
    return countPage(d, f, alpha, countGrid(n, { wide: 0.5, cell }), n);
  },
};

const SHARE = {
  seconds: 4,
  /** A hundred squares, the share of them lit. @param {{ value: number, text?: string }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const n = Math.round(Number(d.value));
    if (!(n >= 1 && n <= 100)) throw new Error("share: a percentage from 1 to 100");
    const cell = (/** @type {number} */ _i, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ s) => `<rect x="${(x - s * 0.4).toFixed(2)}" y="${(y - s * 0.4).toFixed(2)}" width="${(s * 0.8).toFixed(2)}" height="${(s * 0.8).toFixed(2)}" rx="${(s * 0.1).toFixed(2)}" fill="${TONE.orange}"/>`;
    return countPage({ ...d, suffix: "%" }, f, alpha, countGrid(100, { per: 20, cell }), n);
  },
};

// ---------------------------------------------------------------------------------------------- a time and a size, as said

/** The big number at the right of a drawing, its small line over it and its word under it. @param {string} over @param {string} under */
const sideNumber = (over, under) => `<div class="sn"><i>${esc(over)}</i><b></b><span>${esc(under)}</span></div>`;
const SIDE_CSS = `.dg{position:absolute;inset:0;width:100%;height:100%}.dg text{font:700 4.8px var(--text);fill:#EEF0EA}
.sn{position:absolute;left:57%;right:6%;top:50%;transform:translateY(-50%);color:#EEF0EA;white-space:nowrap;font:700 5.4em var(--display);line-height:1.1}
.sn i{display:block;font-style:normal;opacity:.8;min-height:1.1em}.sn b{display:block;font:800 1em var(--display);font-size:2.5em;line-height:1.02;color:${TONE.orange};font-variant-numeric:tabular-nums}.sn span{display:block}`;

const CLOCKFACE = {
  seconds: 5,
  /** A clock whose hands turn to the time the voice says. @param {{ hour: number, minute: number, about?: boolean, text?: string }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const h = Number(d.hour), m = Number(d.minute);
    if (!Number.isInteger(h) || h < 1 || h > 12 || !Number.isInteger(m) || m < 0 || m > 59) throw new Error("clockface: an hour from 1 to 12 and a minute from 0 to 59");
    const cx = 50, cy = 45, r = 28;
    const ticks = Array.from({ length: 60 }, (_, i) => { const a = (i * Math.PI) / 30, big = i % 5 === 0, k = r - (big ? 4.4 : 2.2); return `<line x1="${(cx + Math.sin(a) * (r - 1)).toFixed(2)}" y1="${(cy - Math.cos(a) * (r - 1)).toFixed(2)}" x2="${(cx + Math.sin(a) * k).toFixed(2)}" y2="${(cy - Math.cos(a) * k).toFixed(2)}" stroke="#EEF0EA" stroke-width="${big ? 0.9 : 0.35}" opacity="${big ? 0.95 : 0.5}"/>`; }).join("");
    const body = chrome({}, `<svg class="dg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid meet"><circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(238,240,234,.05)" stroke="#EEF0EA" stroke-width="1.2"/><path id="wd" fill="${TONE.cyan}" opacity=".26"/>${ticks}
<line id="hh" x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - r * 0.52}" stroke="#EEF0EA" stroke-width="2.1" stroke-linecap="round"/><line id="mh" x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - r * 0.8}" stroke="${TONE.orange}" stroke-width="1.4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="1.7" fill="${TONE.orange}"/></svg>${sideNumber(d.about ? "about" : "", d.text ?? "")}`);
    return kitPage({ frame: f, alpha, data: { overFootage: alpha, at: (h % 12) * 60 + m, cx, cy, r }, body, ground: "night", css: `${CHROME_CSS}${SIDE_CSS}`,
      // The hands come from forty minutes before; the wedge is the ground the minute hand covers.
      seek: `const p=ease('inOut',seg(t,.1,Math.min(1.7,T*.45)));const now=D.at-40*(1-p),a=now*6,b=(D.at-40)*6;
$('#mh').setAttribute('transform','rotate('+a+' '+D.cx+' '+D.cy+')');$('#hh').setAttribute('transform','rotate('+(now/2)+' '+D.cx+' '+D.cy+')');
const q=(g)=>(D.cx+Math.sin(g*Math.PI/180)*D.r*.8).toFixed(2)+' '+(D.cy-Math.cos(g*Math.PI/180)*D.r*.8).toFixed(2);
$('#wd').setAttribute('d',p>0?'M'+D.cx+' '+D.cy+'L'+q(b)+'A'+D.r*.8+' '+D.r*.8+' 0 '+(a-b>180?1:0)+' 1 '+q(a)+'Z':'');
const s=((Math.round(now)%720)+720)%720;$('.sn b').textContent=(Math.floor(s/60)||12)+':'+String(s%60).padStart(2,'0');$('.sn').style.opacity=String(seg(t,.05,.35));` });
  },
};

// Things whose size is known and does not change: name, height or length in feet, and its outline one unit high (or long), foot at 0,0.
const KNOWN = {
  person: { name: "A person, 6 ft", feet: 6, d: "M-.13 0V-.36H-.17V-.68A.1 .1 0 0 1 -.07 -.78H.07A.1 .1 0 0 1 .17 -.68V-.36H.13V0H.015V-.34H-.015V0ZM-.09 -.91A.09 .09 0 1 0 .09 -.91A.09 .09 0 1 0 -.09 -.91" },
  liberty: { name: "Statue of Liberty, 305 ft", feet: 305, d: "M-.17 0L-.15 -.12H-.11L-.09 -.49H.09L.11 -.12H.15L.17 0ZM-.065 -.49L-.05 -.72L-.075 -.8L-.1 -.955H-.115V-1H-.07V-.955L-.03 -.82H-.022A.03 .035 0 1 1 .022 -.82L.05 -.79L.065 -.49Z" },
  empire: { name: "Empire State Building, 1,250 ft", feet: 1250, d: "M-.17 0V-.09H-.13V-.25H-.1V-.72H-.075V-.82H-.05V-.86H-.025V-.95L0 -1L.025 -.95V-.86H.05V-.82H.075V-.72H.1V-.25H.13V-.09H.17V0Z" },
  bus: { name: "A city bus, 40 ft", feet: 40, d: "M0 -.05V-.24Q0 -.27 .03 -.27H.97Q1 -.27 1 -.24V-.05H.86A.05 .05 0 0 1 .76 -.05H.26A.05 .05 0 0 1 .16 -.05Z" },
  field: { name: "A football field, 360 ft", feet: 360, d: "M0 0V-.444H1V0ZM.083 -.02V-.424H.09V-.02ZM.91 -.02V-.424H.917V-.02ZM.497 -.02V-.424H.503V-.02Z" },
};

const TOSCALE = {
  seconds: 5,
  /**
   * A height, a depth or a length drawn to scale beside a thing whose size everyone knows.
   * @param {{ feet: number, way: "up" | "down" | "long", about?: string, text?: string }} d @param {Frame} f
   */
  html(d, f, alpha = false) {
    const n = Number(d.feet);
    if (!(n >= 12 && n <= 36000)) throw new Error("toscale: a size from 12 to 36,000 feet");
    const long = d.way === "long";
    const ref = long ? (n < 400 ? KNOWN.bus : KNOWN.field) : n < 100 ? KNOWN.person : n <= 900 ? KNOWN.liberty : KNOWN.empire;
    const max = Math.max(n, ref.feet), k = (long ? 70 : 54) / max, size = n * k, rs = ref.feet * k, base = 70;
    const water = /water/.test(String(d.text ?? "")) && d.way === "down";
    const thing = (/** @type {number} */ x, /** @type {number} */ y) => `<path class="ref" d="${ref.d}" fill="#EEF0EA" fill-rule="evenodd" transform="translate(${x} ${y}) scale(${rs.toFixed(3)})"/>`;
    const svg = long
      ? `<rect id="bar" x="12" y="33" width="${size.toFixed(2)}" height="7" fill="${TONE.orange}"/><path d="M12 30v13M${(12 + size).toFixed(2)} 30v13" stroke="#EEF0EA" stroke-width=".7"/>${thing(12, Math.max(56, 47 + rs * 0.444))}<text class="rl" x="12" y="${(Math.max(56, 47 + rs * 0.444) + 7).toFixed(1)}">${esc(ref.name)}</text>`
      : `<rect id="bar" x="52" y="${(base - size).toFixed(2)}" width="24" height="${size.toFixed(2)}" fill="${water ? TONE.cyan : TONE.orange}" opacity="${water ? 0.6 : 0.92}"/>${d.way === "down" ? `<path d="M12 ${(base - size).toFixed(2)}H80" stroke="${water ? TONE.cyan : "#EEF0EA"}" stroke-width=".8"/>` : ""}<path d="M12 ${base}H80" stroke="#EEF0EA" stroke-width=".8"/>${thing(32, base)}<text class="rl" x="12" y="78">${esc(ref.name)}</text>`;
    const body = chrome({}, `<svg class="dg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid meet">${svg}</svg>${sideNumber(d.about ?? "", d.text ?? "")}`);
    return kitPage({ frame: f, alpha, data: { overFootage: alpha, n, long, down: d.way === "down", size, base }, body, ground: "night", css: `${CHROME_CSS}${SIDE_CSS}`,
      seek: `const p=ease('inOut',seg(t,.35,Math.min(2.3,T*.5)));const b=$('#bar');
if(D.long)b.setAttribute('width',D.size*p);else{b.setAttribute('height',D.size*p);b.setAttribute('y',D.down?D.base-D.size:D.base-D.size*p);}
$$('.ref,.rl').forEach((e)=>{e.style.opacity=String(seg(t,.05,.4));});$('.sn').style.opacity=String(seg(t,.05,.35));
$('.sn b').textContent=Math.round(D.n*p).toLocaleString('en-US')+' ft';` });
  },
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const CALPAGE = {
  seconds: 5,
  /** A tear-off calendar whose pages go until the day the voice says. @param {{ month: number, day: number, year?: number }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const mo = Number(d.month), day = Number(d.day), year = Number(d.year) || 0;
    if (!Number.isInteger(mo) || mo < 1 || mo > 12 || !Number.isInteger(day) || day < 1 || day > new Date(Date.UTC(year || 2000, mo, 0)).getUTCDate()) throw new Error("calpage: a real month and day");
    // The four pages before the day; a day early in a month starts nearer, so no page of another month is shown.
    const from = Math.max(1, day - 4), days = Array.from({ length: day - from + 1 }, (_, i) => from + i);
    const pages = days.slice().reverse().map((n) => `<div class="pg" data-n="${n}"><b>${n}</b></div>`).join("");
    const body = chrome({}, `<div class="cal"><div class="hd">${MONTHS[mo - 1]}</div><div class="pp">${pages}</div>${year ? `<div class="yr">${year}</div>` : ""}</div>`);
    return kitPage({ frame: f, alpha, data: { overFootage: alpha, day, n: days.length }, body, ground: "night", css: `${CHROME_CSS}
.cal{position:absolute;left:50%;top:50%;width:58em;margin-left:-29em;height:54em;margin-top:-27em;color:${NAVY};font-size:1em}
.cal .hd{position:relative;z-index:9;background:${TONE.red};color:#fff;text-align:center;font:800 6.6em var(--display);height:1.8em;line-height:1.7em;border-radius:.18em .18em 0 0}
.cal .pp{position:absolute;left:0;right:0;top:11.8em;bottom:0;background:#D8D0BE;border-radius:0 0 1.2em 1.2em;overflow:hidden;z-index:0}
.cal .pg{position:absolute;inset:0;background:${TONE.paper};display:flex;align-items:center;justify-content:center;box-shadow:0 .5em 1.2em rgba(11,27,46,.35)}
.cal .pg b{font:800 27em var(--display);line-height:1;font-variant-numeric:lining-nums tabular-nums;margin-top:-.16em}
.cal .yr{position:absolute;left:0;right:0;bottom:.5em;text-align:center;font:700 5.6em var(--display);line-height:1;opacity:.75;z-index:9;font-variant-numeric:lining-nums}`,
      // Each page before the day lifts off in turn; the last one stays.
      seek: `$('.cal').style.opacity=String(seg(t,.05,.35));const go=D.n-1,span=Math.min(1.9,T*.45);
$$('.pg').forEach((e)=>{const i=Number(e.dataset.n)-(D.day-go),z=100-i;e.style.zIndex=String(z);if(i>=go){e.style.opacity='1';return;}
const p=ease('inOut',seg(t,.35+span*i/Math.max(1,go),.35+span*(i+1)/Math.max(1,go)));e.style.transform='translateY('+(-p*108)+'%)';});` });
  },
};

const DISTANCE = {
  seconds: 5,
  /** A distance in miles along one line, with what it takes a car to cover it. @param {{ miles: number, about?: string, text?: string }} d @param {Frame} f */
  html(d, f, alpha = false) {
    const n = Number(d.miles);
    if (!(n >= 2 && n <= 3000)) throw new Error("distance: from 2 to 3,000 miles");
    const each = n <= 40 ? 1 : n <= 400 ? 10 : 100, x0 = 14, x1 = 146, y = 44, w = x1 - x0;
    const ticks = Array.from({ length: Math.floor(n / each) + 1 }, (_, i) => { const x = x0 + (w * i * each) / n; return `<path class="tk" data-x="${x.toFixed(2)}" d="M${x.toFixed(2)} ${y - (i % 5 ? 2 : 3.4)}V${y + (i % 5 ? 2 : 3.4)}" stroke="#EEF0EA" stroke-width=".6"/>`; }).join("");
    const mins = Math.round(n), drive = mins < 60 ? `${mins} minutes` : `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} min` : ""}`;
    const pin = (/** @type {number} */ x) => `<path d="M0 0L-3 -6.4A3.9 3.9 0 1 1 3 -6.4Z" transform="translate(${x} ${y - 4.6})" fill="${TONE.orange}"/><circle cx="${x}" cy="${y - 13.4}" r="1.3" fill="${NAVY}"/>`;
    const body = chrome({}, `<svg class="dg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid meet"><path d="M${x0} ${y}H${x1}" stroke="#EEF0EA" stroke-width=".7" opacity=".35"/>${ticks}<path id="run" d="M${x0} ${y}H${x1}" stroke="${TONE.orange}" stroke-width="2" pathLength="1" stroke-dasharray="1" stroke-linecap="butt"/>${pin(x0)}<g id="end">${pin(x1)}</g></svg><div class="dn"><b></b> <span>${esc(d.text ?? "")}</span></div><div class="dv">A car at 60 mph: ${drive}</div>`);
    return kitPage({ frame: f, alpha, data: { n, x0, w, about: String(d.about ?? "") }, body, ground: "night", css: `${CHROME_CSS}${SIDE_CSS}
.dn,.dv{position:absolute;left:0;right:0;text-align:center;white-space:nowrap;color:#EEF0EA}.dn{top:55%}.dn b{font:800 11em var(--display);line-height:1;color:${TONE.orange};font-variant-numeric:lining-nums tabular-nums}.dn span{margin-left:.3em;font:700 6.4em var(--display)}

.dv{font:600 5em var(--text);top:76%;opacity:0}`,
      seek: `const p=ease('inOut',seg(t,.3,Math.min(2.4,T*.5)));$('#run').style.strokeDashoffset=String(1-p);
$$('.tk').forEach((e)=>{e.style.opacity=(Number(e.dataset.x)-D.x0)/D.w<=p+.0001?'.95':'.3';});$('#end').style.opacity=String(seg(p,.94,1));
$('.dn').style.opacity=String(seg(t,.05,.35));$('.dn b').textContent=(D.about?D.about+' ':'')+Math.round(D.n*p).toLocaleString('en-US')+' miles';$('.dv').style.opacity=String(.85*seg(t,Math.min(2.2,T*.5),Math.min(2.6,T*.6)));` });
  },
};

/** Cubic feet in one of each unit a voice uses. */
export const CUBIC_FEET = Object.freeze({ gallons: 231 / 1728, barrels: (42 * 231) / 1728, "acre-feet": 43560, "cubic feet": 1, "cubic yards": 27 });
const CUBE = {
  seconds: 5,
  /**
   * A volume nobody can picture (billions of gallons), poured into one cube beside a thing whose size everyone knows.
   * @param {{ value: number, unit: keyof typeof CUBIC_FEET, about?: string }} d @param {Frame} f
   */
  html(d, f, alpha = false) {
    const n = Number(d.value), side = Math.cbrt(n * (CUBIC_FEET[d.unit] ?? NaN));
    if (!(side >= 12 && side <= 12000)) throw new Error("cube: a volume whose cube is 12 to 12,000 feet high");
    const ref = side < 100 ? KNOWN.person : side <= 900 ? KNOWN.liberty : KNOWN.empire;
    const k = 50 / Math.max(side * 1.28, ref.feet), a = side * k, o = a * 0.28, rs = ref.feet * k, base = 70, x = 36;
    const tone = d.unit === "cubic yards" ? TONE.orange : d.unit === "barrels" ? TONE.steel : TONE.cyan;
    const F = (/** @type {number} */ v) => v.toFixed(2);
    const frame = `M${x} ${F(base - a)}H${F(x + a)}V${base}H${x}ZM${x} ${F(base - a)}L${F(x + o)} ${F(base - a - o)}H${F(x + a + o)}L${F(x + a)} ${F(base - a)}M${F(x + a + o)} ${F(base - a - o)}V${F(base - o)}L${F(x + a)} ${base}`;
    const body = chrome({}, `<svg class="dg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid meet"><path d="M13 ${base}H${F(Math.max(82, x + a + 3))}" stroke="#EEF0EA" stroke-width=".8"/><g id="fill"><path id="fr" fill="${tone}" opacity=".78"/><path id="sd" fill="${tone}" opacity=".5"/><path id="tp" fill="${tone}"/></g><path d="${frame}" fill="none" stroke="#EEF0EA" stroke-width=".7" stroke-linejoin="round"/>
<path class="ref" d="${ref.d}" fill="#EEF0EA" fill-rule="evenodd" transform="translate(23 ${base}) scale(${rs.toFixed(3)})"/><text class="rl" x="13" y="78">${esc(ref.name)}</text></svg>${sideNumber(d.about ?? "", `${d.unit}, in one cube`)}`);
    const [cut, word] = n >= 1e9 ? [1e9, " billion"] : n >= 1e6 ? [1e6, " million"] : [1, ""];
    return kitPage({ frame: f, alpha, data: { overFootage: alpha, v: n / cut, word, x, a, o, base }, body, ground: "night", css: `${CHROME_CSS}${SIDE_CSS}.sn{left:58%;right:7%}.sn{font-size:4.6em}.sn b{font-size:2.05em}`,
      seek: `const p=ease('inOut',seg(t,.35,Math.min(2.6,T*.55))),h=D.a*p,y=D.base-h,x=D.x,r=D.x+D.a,o=D.o,b=D.base;
$('#fr').setAttribute('d','M'+x+' '+y+'H'+r+'V'+b+'H'+x+'Z');$('#sd').setAttribute('d','M'+r+' '+y+'l'+o+' '+(-o)+'V'+(b-o)+'L'+r+' '+b+'Z');$('#tp').setAttribute('d',p>0?'M'+x+' '+y+'l'+o+' '+(-o)+'H'+(r+o)+'L'+r+' '+y+'Z':'');
$('.sn').style.opacity=String(seg(t,.05,.35));const dp=D.word?(String(D.v).split('.')[1]||'').length:0;$('.sn b').textContent=(D.v*p).toLocaleString('en-US',{minimumFractionDigits:Math.min(2,dp),maximumFractionDigits:Math.min(2,dp)})+D.word;` });
  },
};

/** The motion kit's templates, beside TEMPLATES (templates.mjs). */
const VOICE_MECHANISM={
  seconds:5,
  html(/** @type {{drawing:MechSpec,span:number,offset:number,actionAt:number,beatTimes?:number[]}} */ d,/** @type {Frame} */ f,alpha=false){
    if(!(d.offset>=0&&d.offset<d.span&&d.span<=10&&d.actionAt>=0&&d.actionAt<d.span))throw Error("Invalid voice clock");
    if(d.beatTimes && (!Array.isArray(d.beatTimes)||d.beatTimes.length!==d.drawing.steps.length-1||
      d.beatTimes[0]!==d.actionAt||d.beatTimes.some((v,i)=>!Number.isFinite(v)||v>=d.span||i>0&&v<=d.beatTimes[i-1])))
      throw Error("Invalid equipment beats");
    if(/** @type {any} */ (d.drawing).solid)return solidPage(d,f,alpha);
    return MECHANISM.html({...d.drawing,beatTimes:d.beatTimes,actionAt:d.actionAt},{...f,seconds:d.span,clockOffset:d.offset},alpha);
  }
};
export const MOTION_TEMPLATES = { explainScene: EXPLAIN_SCENE, supportPath:SUPPORT_PATH, voiceMechanism:VOICE_MECHANISM, mechanism: MECHANISM, geomap: GEOMAP, datachart: DATACHART, callout: CALLOUT, people: PEOPLE, span: SPAN, share: SHARE, clockface: CLOCKFACE, toscale: TOSCALE, calpage: CALPAGE, distance: DISTANCE, cube: CUBE, ...ENGINEER_TEMPLATES };
/** @typedef {keyof typeof MOTION_TEMPLATES} MotionTemplateName */
