// What makes a flat outline drawing read as a place (owner, 26 Dec 2026: the bare grey dam looked like a slide): ground
// and material textures, a moving water surface, running water lines, and the consequence shown moving to the last frame.
// Read from the drawing's own parts and words, for any subject; it adds no part, place or figure the plan did not give.
// The hand-painted sections (sections.mjs) have their own and are left alone.
// Only for dam and well drawings (the two asked for); every other drawing is as it was.

const GROUNDED = /\b(dam|rock|ground|soil|water|river|slide|foundation|wall|bank|road|sea|bed|levee|dike|slope|canyon|pier)\b/i;
/** A drawing of a dam or of a well, by its own title, steps and labels ("as well" is not a well). */
const DAM_OR_WELL = /\b(dams?|embankment|levee|dike|reservoir|spillway|borehole|wellbore|wellhead|casing|(the|a|oil|gas|relief) well)\b/i;
/** @param {{ parts: any[], steps: string[], title?: string }} m */
export const isDamOrWell = (m) => DAM_OR_WELL.test([m.title, ...m.steps, ...m.parts.map((p) => p.label?.text)].join(" "));
/** The words of a step in which something goes: the drawing must show it going. */
export const GOES = /\b(fails?|failure|gives? way|breaks?|broke|slides?|slid|collapses?|carried|washed|bursts?|falls?|apart|swept|topples?|moves|follows|ruptures?)\b/i;
// A fall in a *quantity* (reservoir level, pressure, flow, etc.) does not move a solid part. Nor does an
// unexplained "it falls" identify one. Infer a body movement only when the authored step names a solid
// subject and its physical action. An explicit part.to/failAt still has its own authored motion.
const SOLID_EVENT = /\b(?:dams?|walls?|embankments?|levees?|dikes?|spillways?|gates?|panels?|slabs?|blocks?|beams?|columns?|piers?|towers?|casing|pipes?|rock|soil|foundations?|debris|members?|supports?)\s+(?:(?:is|are|was|were|has|have|had|now|then|suddenly|finally)\s+){0,2}(?:fails?|failed|gives? way|gave way|breaks?|broke|slides?|slid|collapses?|collapsed|carried|washed|bursts?|falls?|fell|swept|topples?|toppled|moves?|moved|ruptures?|ruptured)\b/i;

const MATERIAL = /** @type {Record<string, string>} */ ({ orange: "rock", steel: "stone", paper: "fill" });
// Cyan is also the plan's accent for steel tools, gauges, dimensions, gas and cement. Colour alone
// is not evidence of water. A filled water body has a water-bearing label or its own step names water.
const WATER_BODY = /\b(water|reservoirs?|lakes?|rivers?|sea|ocean|flood|pools?|ponds?|channels?)\b/i;
const CEMENT_FILL = /\b(cement|grout|concrete)\b/i;
const FLOW_DIRECTION = /\b(?:leaks?|seep\w*|water\s+(?:escapes?|gets through|passes|runs?|flows?|soaks?|enters?|leaves?|pours?|drains?)|river\s+(?:water|pulled in))\b/i;


const nums = (/** @type {unknown} */ s) => (String(s ?? "").match(/-?\d*\.?\d+/g) ?? []).map(Number);
/** The points a part runs through (a curve's handles count: they are inside the drawing too). @param {any} p @returns {[number, number][]} */
function points(p) {
  if (p.kind === "rect") return [[p.x, p.y], [p.x + p.width, p.y + p.height]];
  if (p.kind === "circle") return [[p.cx - p.r, p.cy - p.r], [p.cx + p.r, p.cy + p.r]];
  if (p.kind === "line" || p.kind === "arrow") return [[p.x1 ?? 0, p.y1 ?? 0], [p.x2 ?? 0, p.y2 ?? 0]];
  const n = nums(p.kind === "poly" ? p.points : p.d);
  return Array.from({ length: Math.floor(n.length / 2) }, (_, i) => /** @type {[number, number]} */ ([n[i * 2], n[i * 2 + 1]]));
}
/** The points an unfilled stroke runs through, in order; none for a shape with a body. @param {any} p @returns {[number, number][]} */
export const linePoints = (p) => (p.kind === "line" || p.kind === "arrow" || p.kind === "path" || p.kind === "poly" ? points(p) : []);
/** @param {any} p */
export function boxOf(p) {
  const q = points(p), xs = q.map((a) => a[0]), ys = q.map((a) => a[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
const closed = (/** @type {any} */ p) => p.kind === "rect" || p.kind === "circle" || p.kind === "poly" || (p.kind === "path" && /z\s*$/i.test(String(p.d)));
const filled = (/** @type {any} */ p) => closed(p) && (p.fill ?? (p.kind === "path" ? 0 : 0.22)) > 0;

/**
 * @param {{ parts: any[], flows?: any[], steps: string[], title?: string }} m a normalised mechanism spec
 * @returns {{ tex: (string | null)[], ground: number | null, waves: { x0: number, x1: number, y: number, step: number }[], streams: number[],
 *   moves: ({ dx: number, dy: number, turn: number } | null)[], from: number }}
 */
export function groundLook(m) {
  if (!isDamOrWell(m)) return { tex: m.parts.map(() => null), ground: null, waves: [], streams: [], moves: m.parts.map(() => null), from: -1 };
  const words = [m.title, ...m.steps, ...m.parts.map((p) => p.label?.text)].join(" ");
  const tex = m.parts.map((p) => {
    if (!filled(p)) return null;
    if (p.tone !== "cyan") return MATERIAL[p.tone] ?? null;
    const label = String(p.label?.text ?? ""), step = m.steps[p.step] ?? "";
    if (WATER_BODY.test(label)) return "water";
    if (CEMENT_FILL.test(step) && !/\b(?:no|not|without)\b/i.test(step)) return "fill";
    return WATER_BODY.test(step) ? "water" : null;
  });
  // The ground: a wide floor line low in the frame, or wide shapes standing on one level.
  const floors = m.parts.filter((p) => (p.kind === "line" || p.kind === "path") && !closed(p) && (p.tone === "orange" || GROUNDED.test(words))).map(boxOf).filter((b) => b.y1 - b.y0 < 1 && b.x1 - b.x0 >= 100 && b.y0 >= 55);
  const shapes = m.parts.filter(filled).map(boxOf);
  const low = shapes.length ? Math.max(...shapes.map((b) => b.y1)) : 0;
  const stand = shapes.filter((b) => low - b.y1 < 1.5);
  const span = stand.length ? Math.max(...stand.map((b) => b.x1)) - Math.min(...stand.map((b) => b.x0)) : 0;
  const ground = floors.length ? floors[0].y0 : GROUNDED.test(words) && low >= 55 && span >= 100 ? low : null;
  const waves = m.parts.flatMap((p, i) => (tex[i] === "water" && p.kind !== "circle" && !p.to ? [{ ...boxOf(p), step: p.step }] : [])).filter((b) => b.x1 - b.x0 >= 12 && b.y1 - b.y0 > 1).map((b) => ({ x0: b.x0, x1: b.x1, y: b.y0, step: b.step }));
  // A changing level is already animated by its authored morph, and a cyan unclosed stroke can
  // be a measurement, a physical centralizer, or a static pipe. Keep extra running water only on
  // an explicit authored flow path or an actual water/leak arrow, never on the other accents.
  const streams = m.parts.flatMap((p, i) => {
    if (p.tone !== "cyan" || closed(p) || p.to) return [];
    const ownFlow = p.kind === "path" && (m.flows ?? []).some((f) => f.d === p.d && f.step === p.step && f.tone === "cyan");
    const waterArrow = p.kind === "arrow" && (WATER_BODY.test(String(p.label?.text ?? "")) || FLOW_DIRECTION.test(String(p.label?.text ?? "")) || FLOW_DIRECTION.test(m.steps[p.step] ?? ""));
    return ownFlow || waterArrow ? [i] : [];
  });
  // The consequence: in the last step that says something goes, what that step points at (or brought in) moves until the end.
  const from = m.steps.reduce((k, text, i) => (SOLID_EVENT.test(text) ? i : k), -1);
  const moves = m.parts.map(() => /** @type {{ dx: number, dy: number, turn: number } | null} */ (null));
  // A drawing that already reshapes or breaks a part by hand (to, failAt) shows its own consequence.
  if (from >= 0 && !m.parts.some((p) => p.to || p.failAt !== undefined)) {
    const arrow = m.parts.find((p) => p.kind === "arrow" && p.step === from);
    const way = arrow ? [arrow.x2 - arrow.x1, arrow.y2 - arrow.y1] : [0, 1];
    const len = Math.hypot(way[0], way[1]) || 1;
    const area = (/** @type {any} */ p) => { const b = boxOf(p); return (b.x1 - b.x0) * (b.y1 - b.y0); };
    // What the step itself brought in; when it only draws an arrow or a crack, the biggest body standing on the lowest one.
    let going = m.parts.map((p, i) => [p, i]).filter(([p]) => p.step === from && filled(p) && p.tone !== "cyan");
    if (!going.length) {
      const bodies = m.parts.map((p, i) => [p, i]).filter(([p]) => filled(p) && p.tone !== "cyan").sort((a, b) => area(b[0]) - area(a[0]));
      const raised = bodies.filter(([p]) => boxOf(p).y1 < low - 1.5);
      going = (raised.length ? raised : bodies.filter(([p]) => p.tone === "paper")).slice(0, 1);
    }
    going.forEach(([p, i], k) => { moves[/** @type {number} */ (i)] = { dx: Number(((way[0] / len) * 7).toFixed(2)), dy: Number(((way[1] / len) * 7).toFixed(2)), turn: (k % 2 ? -1 : 1) * (area(p) < 200 ? 16 : 5) }; });
  }
  return { tex, ground, waves, streams, moves, from };
}

const dots = (/** @type {number} */ n, /** @type {string} */ fill, /** @type {number} */ size) => Array.from({ length: n }, (_, i) => `<circle cx="${((i * 3.71) % 8).toFixed(2)}" cy="${((i * i * 0.77) % 6).toFixed(2)}" r="${(size + (i % 3) * 0.08).toFixed(2)}" fill="${fill}"/>`).join("");
const pattern = (/** @type {string} */ id, /** @type {string} */ base, /** @type {string} */ inside) => `<pattern id="gl-${id}" width="8" height="6" patternUnits="userSpaceOnUse"><rect width="8" height="6" fill="${base}"/>${inside}</pattern>`;
export const GROUND_DEFS = `<defs>${pattern("rock", "#8a5f3c", `<path d="M0 4.6L8 2.4M0 1.4L8 0" stroke="#4a3128" stroke-width=".35"/>${dots(9, "#c99a6a", 0.14)}`)}${pattern("stone", "#4f6374", `<path d="M0 6L5 0M4 6L8 1.2" stroke="#2b3b4a" stroke-width=".45"/>${dots(7, "#8ea3b3", 0.14)}`)}${pattern("fill", "#a3a096", `${dots(14, "#6f6b62", 0.16)}<path d="M0 3.2h8" stroke="#86827a" stroke-width=".2"/>`)}<linearGradient id="gl-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2aa9c6"/><stop offset="1" stop-color="#0b3c5a"/></linearGradient><linearGradient id="gl-soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4c36"/><stop offset=".55" stop-color="#3d2e2a" stop-opacity=".85"/><stop offset="1" stop-color="#241c20" stop-opacity="0"/></linearGradient></defs>`;

/** The ground under everything, a band that stops above the frame's foot line. @param {number} y @param {number} foot */
export const groundSvg = (/** @type {number} */ y, /** @type {number} */ foot) => `<rect x="-20" y="${y}" width="200" height="${Math.max(0, foot - y)}" fill="url(#gl-soil)"/>${[4, 9.5, 16].filter((d) => y + d + 2 < foot).map((d, i) => `<path d="M-20 ${y + d}${Array.from({ length: 11 }, (_, k) => `q10 ${(k + i) % 2 ? 1.6 : -1.2} 20 0`).join("")}" fill="none" stroke="#a07550" stroke-width=".45" opacity=".55"/>`).join("")}<path d="M-20 ${y}H180" stroke="#c99a6a" stroke-width=".7"/>`;

/** The page code that keeps water running and moves what gives way; `S`, `w`, `N` are the drawing's step clock. */
export const GROUND_JS = `
$$('.gl-wave').forEach((e)=>{const a=intro+(+e.dataset.step)*w,x0=+e.dataset.x0,x1=+e.dataset.x1,y=+e.dataset.y;let d='M'+x0+' '+y;for(let x=x0;x<x1;x+=2){const q=Math.min(x1,x+2);d+='L'+q+' '+(y+.7*Math.sin(q*.55-t*4)).toFixed(2);}e.setAttribute('d',d);e.style.opacity=String(seg(t,a+w*.4,a+w*.8));});
$$('.gl-run').forEach((e)=>{const a=intro+(+e.dataset.step)*w;e.style.opacity=String(seg(t,a+w*.4,a+w*.8));e.style.strokeDashoffset=String(-t*9);});
$$('.gl-go').forEach((g)=>{const a=intro+(+g.dataset.step)*w+w*.5,k=seg(t,a,T),p=k*k*.45+k*.55,b=g.getBBox();g.setAttribute('transform','translate('+(+g.dataset.dx*p)+' '+(+g.dataset.dy*p)+') rotate('+(+g.dataset.turn*p)+' '+(b.x+b.width/2)+' '+(b.y+b.height)+')');});
$$('.gl-push').forEach((g)=>{const a=intro+(+g.dataset.step)*w+w*.6,k=seg(t,a,a+.3),u=Math.sin((t-a)*5)*1.1*k;g.setAttribute('transform','translate('+(+g.dataset.ux*u)+' '+(+g.dataset.uy*u)+')');});
`;
