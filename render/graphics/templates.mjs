// Zupona motion-graphics templates: each is one HTML page whose look is the house brand (brand/brand.mjs)
// and whose every frame is a pure function of time. The page exposes window.__seek(t); the renderer
// (render-graphic.mjs) calls it for each frame and photographs the page, so timing is frame-exact and
// two renders of the same data are identical. No CSS animations or transitions are used for that reason.
import { readFileSync } from "node:fs";
import { brandCss, EASE } from "./brand/brand.mjs";

/** @typedef {{ width: number, height: number, fps: number, seconds: number, clockOffset?: number, bar?: number }} Frame */

export const esc = (/** @type {unknown} */ s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

// Shared in-page helpers: the same bezier as brand.mjs, a 0..1 progress between two times, film grain.
export const RUNTIME = `
const B={out:${JSON.stringify(EASE.out)},inOut:${JSON.stringify(EASE.inOut)}};
function ease(k,p){const[x1,y1,x2,y2]=B[k];const t0=Math.min(1,Math.max(0,p));const z=(a,b,t)=>3*a*(1-t)**2*t+3*b*(1-t)*t*t+t**3;let t=t0;for(let i=0;i<8;i++){const x=z(x1,x2,t)-t0;const d=3*x1*(1-t)**2+6*(x2-x1)*(1-t)*t+3*(1-x2)*t*t;if(Math.abs(x)<1e-6||!d)break;t=Math.min(1,Math.max(0,t-x/d));}return z(y1,y2,t);}
const seg=(t,a,b)=>Math.min(1,Math.max(0,(t-a)/Math.max(1e-6,b-a)));
const $=(s)=>document.querySelector(s);const $$=(s)=>[...document.querySelectorAll(s)];
function grain(t){const g=document.getElementById('grain-seed');if(g)g.setAttribute('seed',String(Math.floor(t*24)%97));}
`;

export const GRAIN = `<svg class="grain" width="100%" height="100%"><filter id="gr"><feTurbulence id="grain-seed" type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="1"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .55 0"/></filter><rect width="100%" height="100%" filter="url(#gr)"/></svg>`;

/**
 * One page: brand CSS, the template's CSS and markup, and its seek function.
 * @param {{ css: string, body: string, seek: string, data: unknown, frame: Frame, alpha?: boolean, ground?: "night" | "paper", accent?: string }} p
 */
export function page(p) {
  const bg = p.alpha ? "transparent" : p.ground === "paper" ? "var(--paper)" : "var(--night)";
  // A card may take the thumbnail style's accent instead of the house saffron (BIG-11 Part 3: one design with the
  // thumbnail). The accent is a hex from engine/data/thumbnail-style.json, never a free colour.
  const accent = /^#[0-9a-f]{6}$/i.test(String(p.accent ?? "")) ? `\n:root{--accent:${p.accent};}` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><style>${brandCss()}${accent}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${p.frame.width}px;height:${p.frame.height}px;overflow:hidden;background:${bg};}
body{font-family:var(--text);color:var(--ink);font-size:${p.frame.height / 100}px;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
.stage{position:absolute;inset:0;overflow:hidden}
.grain{position:absolute;inset:0;mix-blend-mode:overlay;opacity:.16;pointer-events:none}
.vignette{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,transparent 45%,rgba(0,0,0,.55) 100%)}
.glow{position:absolute;width:90em;height:90em;border-radius:50%;background:radial-gradient(circle,rgba(242,169,59,.16),transparent 62%)}
${p.css}</style></head><body><div class="stage">${p.body}</div>
<script>${RUNTIME}const D=${JSON.stringify(p.data).replace(/</g, "\\u003c")};const T=${p.frame.seconds};
window.__seek=function(t){${Number.isFinite(p.frame.clockOffset)?"t+="+Number(p.frame.clockOffset)+";":""}grain(t);${p.seek}};window.__seek(0);</script></body></html>`;
}

/** Split words into spans (data-i in order); words in `accent` get the accent class. */
function words(/** @type {string} */ text, /** @type {string} */ accent = "") {
  const hot = new Set(accent.toLowerCase().split(/\s+/).filter(Boolean));
  return text.split(/\s+/).filter(Boolean).map((w, i) => `<span class="w${hot.has(w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "")) ? " hot" : ""}" data-i="${i}"><span>${esc(w)}</span></span>`).join(" ");
}

/** The word to set in the accent colour when none is given: the longest, which is usually the noun. */
export function accentWord(/** @type {string} */ text) {
  return text.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}']/gu, "")).filter((w) => w.length > 3).sort((a, b) => b.length - a.length)[0] ?? "";
}

// NBS BSS 143. Side elevation of the two stacked spans only. The third was offset.
// Positions illustrate the final stack, not measured fall times or a failure simulation.
function walkwayFall(/** @type {Frame} */ f) {
  const hangers = [460, 873, 1286];
  const span = (/** @type {string} */ color, /** @type {string} */ label) => `
    <path d="M316 -43H1410V0H316Z" fill="#99cde3" fill-opacity=".1" stroke="${color}" stroke-width="3"/>
    ${Array.from({ length: 24 }, (_, i) => `<path d="M${316 + i * 47.56} -43v43" stroke="${color}" stroke-width="3"/>`).join("")}
    <path d="M301 0h1124v30H301Z" fill="url(#steel)" stroke="${color}" stroke-width="3"/>
    <path d="M301 4h1124" stroke="${color}" stroke-width="7"/>
    ${hangers.map(x => `<rect x="${x-24}" width="74" height="34" rx="2" fill="#263c50" stroke="${color}" stroke-width="3"/>
      <circle cx="${x+13}" cy="17" r="6" fill="${color}"/>`).join("")}
    <text x="262" y="21" text-anchor="end" font-size="42" font-weight="700" fill="${color}">${label}</text>`;
  const rods = (/** @type {number} */ dx, /** @type {number} */ length) => hangers.map(x =>
    `<path d="M${x+dx} 0v${length}" stroke="#b8c9d7" stroke-width="6"/>
     <path d="M${x+dx-11} ${length}h22" stroke="#e3eaf1" stroke-width="9"/>`).join("");
  return page({ frame: f, data: {}, css: ".stage svg{width:100%;height:100%;font-family:var(--text)}",
    body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
    <defs>
      <linearGradient id="steel" x2="0" y2="1"><stop stop-color="#8298ab"/><stop offset=".8" stop-color="#253b50"/><stop offset="1" stop-color="#8ba5b7"/></linearGradient>
      <radialGradient id="atrium"><stop stop-color="#203950"/><stop offset="1" stop-color="#091420"/></radialGradient>
      <pattern id="grid" width="54" height="54" patternUnits="userSpaceOnUse"><path d="M0 54V0H54" fill="none" stroke="#96bfd2" opacity=".15"/></pattern>
    </defs>
    <rect width="1600" height="900" fill="url(#atrium)"/>
    <rect x="290" y="178" width="1150" height="578" fill="url(#grid)"/>
    <text x="115" y="126" font-size="55" font-weight="700" fill="#f7f6ee">Walkway collapse</text>
    <text x="1465" y="120" text-anchor="end" font-size="26" letter-spacing="3" fill="#a2bbcf">SCHEMATIC · NOT TO SCALE</text>
    <path d="M290 175H1440M110 760H1490" stroke="#93b3c6" stroke-width="5"/>
    <path d="M290 320H1440M290 538H1440" stroke="#90a8bb" stroke-dasharray="10 10" stroke-width="3" opacity=".6"/>
    <g transform="translate(0 178)">${rods(0,178)}</g>
    <g id="focus" fill="none" stroke="#ffbc52" stroke-width="4">
      ${hangers.map(x => `<circle cx="${x}" cy="346" r="44"/>`).join("")}
    </g>
    <g id="links">${rods(26,254)}</g>
    <g id="upper">${span("#ffbc52", "4TH")}</g>
    <g id="lower">${span("#7ce1e6", "2ND")}</g>
    <path id="contact" d="M300 758H1426" stroke="#7ce1e6" stroke-width="7"/>
    </svg>`,
    seek: `const p=seg(t,.15*T,.82*T)**2;
      $('#focus').setAttribute('opacity',String(.18+.82*seg(t,0,.14*T)-seg(t,.15*T,.30*T)));
      $('#contact').setAttribute('opacity',String(seg(t,.64*T,.66*T)*(1-seg(t,.66*T,T))));
      const upper=320+324*p, lower=Math.min(718,538+324*p);
      $('#upper').setAttribute('transform','translate(0 '+upper+')');
      $('#lower').setAttribute('transform','translate(0 '+lower+')');
      $('#links').setAttribute('transform','translate(0 '+upper+') scale(1 '+((lower-upper+36)/254)+')');`,
  });
}

export const TEMPLATES = {
  /** FX-KINETIC: a line set word by word, each rising out of a mask; the key word in the accent. */
  kinetic: {
    seconds: 4,
    html(/** @type {{ text: string, accent?: string }} */ d, /** @type {Frame} */ f, alpha = false) {
      // Whole clauses (up to ~130 characters) must fit the frame, never run off it: the size steps down with the length.
      const n = d.text.length; const size = n > 125 ? 4.2 : n > 100 ? 4.9 : n > 70 ? 6.2 : n > 40 ? 7.6 : n > 20 ? 9.4 : 13;
      return page({ frame: f, alpha, data: d, body: `${alpha ? "" : '<div class="glow"></div><div class="vignette"></div>'}<div class="line">${words(d.text, d.accent ?? accentWord(d.text))}</div>${alpha ? "" : GRAIN}`,
        css: `.line{position:absolute;left:10%;right:10%;top:50%;transform:translateY(-50%);font-family:var(--display);font-weight:700;font-size:${size}em;line-height:1.08;letter-spacing:-.015em;text-align:center;${alpha ? "text-shadow:0 .08em .4em rgba(0,0,0,.55);" : ""}}
.w{display:inline-block;overflow:hidden;vertical-align:bottom;padding:0 .04em .08em}.w>span{display:inline-block}.hot>span{color:var(--accent);font-style:normal}
.glow{left:50%;top:50%;margin:-45em 0 0 -45em}${d.compact ? `.line{left:7%;right:auto;width:fit-content;max-width:90%;top:22%;font-size:${d.text.length > 40 ? 4.8 : 5.6}em;text-align:left;padding:.5em 2.4em .6em 1em;background:linear-gradient(90deg,rgba(12,17,19,.84),rgba(12,17,19,.7) 82%,rgba(12,17,19,0));border-left:.12em solid var(--accent)}` : ""}`,
        // A short card plays the same build faster and leaves later: "2 miles" on a 1 s card could be read for 0.4 s (Deepwater 51698831831).
        seek: `const k=Math.min(1,T/2.6);const n=$$('.w').length;const step=k*Math.min(.16,1.6/Math.max(1,n));$$('.w').forEach((w,i)=>{const p=ease('out',seg(t,.15*k+i*step,.85*k+i*step));const s=w.firstChild;s.style.transform='translateY('+(1-p)*110+'%)';s.style.opacity=String(Math.min(1,p*1.6));s.style.filter='blur('+(1-p)*6+'px)';});
const out=ease('inOut',seg(t,T-Math.min(.45,T*.12),T));$('.line').style.opacity=String(1-out);$('.line').style.transform='translateY(-50%) scale('+(1+.04*seg(t,0,T))+')';const g=$('.glow');if(g)g.style.transform='translate('+Math.sin(t*.5)*6+'em,'+Math.cos(t*.4)*4+'em)';`,
      });
    },
  },

  /** FX-COUNTER: a number that runs up with the house ease and settles; the words around it stay calm. */
  counter: {
    seconds: 4,
    html(/** @type {{ before?: string, value: number, after?: string, label?: string }} */ d, /** @type {Frame} */ f, alpha = false) {
      return page({ frame: f, alpha, data: d, body: `${alpha ? "" : '<div class="glow"></div><div class="vignette"></div>'}<div class="box"><div class="before">${esc(d.before ?? "")}</div><div class="num">0</div><div class="bar"></div><div class="after">${esc(d.after ?? "")}</div>${d.label ? `<div class="label">${esc(d.label)}</div>` : ""}</div>${alpha ? "" : GRAIN}`,
        css: `.box{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center}
.num{font-family:var(--display);font-weight:800;font-size:26em;line-height:.9;letter-spacing:-.03em;font-variant-numeric:tabular-nums lining-nums;color:var(--ink)}
.before,.after{font-family:var(--text);font-weight:700;font-size:4.2em;letter-spacing:.02em;color:var(--ink)}.before{margin-bottom:.6em;color:var(--muted)}
.bar{height:.7em;background:var(--accent);margin:2.6em auto 2.4em;width:0}.label{margin-top:2em;font-size:4.5em;letter-spacing:.32em;text-transform:uppercase;color:var(--muted)}
.glow{left:50%;top:50%;margin:-45em 0 0 -45em}${d.compact ? `.box{left:7%;right:auto;width:fit-content;top:24%;text-align:left;padding:1.6em 4em 1.8em 1.8em;background:linear-gradient(90deg,rgba(12,17,19,.84),rgba(12,17,19,.7) 82%,rgba(12,17,19,0));border-left:.5em solid var(--accent)}.num{font-size:13em;transform-origin:left center}.before,.after{font-size:3em}.before{margin-bottom:.35em}.after{margin-top:.3em}.bar,.label{display:none}` : ""}`,
        // A short shot plays the same build faster: the words after the number came in at 1.6 s and never showed on a 1.4 s card.
        seek: `const u=t/Math.min(1,T/3.4);const p=ease('out',seg(u,.25,2.6));const v=Math.round(D.value*p);$('.num').textContent=v.toLocaleString('en-US');$('.num').style.transform='scale('+(.94+.06*ease('out',seg(t,0,.6)))+')';$('.num').style.opacity=String(seg(u,0,.25));
$('.bar').style.width=(36*ease('out',seg(u,1.2,2.4)))+'em';const a=ease('out',seg(u,.05,.6));$('.before').style.opacity=String(a);$('.before').style.transform='translateY('+(1-a)*1.2+'em)';const b=ease('out',seg(u,1.6,2.3));$('.after').style.opacity=String(b);$('.after').style.transform='translateY('+(1-b)*-1+'em)';const l=$('.label');if(l)l.style.opacity=String(b*.9);
const out=ease('inOut',seg(t,T-Math.min(.4,T*.15),T));$('.box').style.opacity=String(1-out);`,
      });
    },
  },

  /** Lower third (over footage, rendered with alpha): an accent bar wipes, the name slides out of it. */
  lowerThird: {
    seconds: 5,
    // A named person keeps one look (render/templates.test): his own colour on the bar and name; the first time his role and where he is,
    // afterwards (`small`) only the short name.
    html(/** @type {{ name: string, role?: string, where?: string, colour?: string, small?: boolean }} */ d, /** @type {Frame} */ f, alpha = true) {
      const colour = /^#[0-9a-f]{6}$/i.test(String(d.colour ?? "")) ? d.colour : "";
      return page({ frame: f, alpha, data: d, body: `<div class="lt${d.small ? " small" : ""}"><div class="bar"></div><div class="txt"><div class="name">${esc(d.name)}</div>${d.role && !d.small ? `<div class="role">${esc(d.role)}</div>` : ""}${d.where && !d.small ? `<div class="where">${esc(d.where)}</div>` : ""}</div></div>`,
        css: `.lt{position:absolute;left:7%;bottom:${Number(d.lift ?? 12)}%;display:flex;align-items:stretch;gap:1.6em}
.bar{width:.55em;background:var(--accent);transform-origin:bottom}
.txt{overflow:hidden;padding:.6em 2.4em .8em 1.6em;background:linear-gradient(90deg,rgba(12,17,19,.82),rgba(12,17,19,.55) 75%,rgba(12,17,19,0))}
.name{font-family:var(--display);font-weight:700;font-size:5.4em;line-height:1.05;color:var(--ink);white-space:nowrap}
.role{font-family:var(--text);font-weight:700;font-size:4.5em;letter-spacing:.26em;text-transform:uppercase;color:var(--accent);margin-top:.55em;white-space:nowrap}
.where{font-family:var(--text);font-weight:700;font-size:4.5em;color:var(--ink);opacity:.82;margin-top:.45em;white-space:nowrap}
.small .name{font-size:4.5em}${colour ? `.bar{background:${colour}}.name,.role{color:${colour}}` : ""}`,
        seek: `const inn=ease('out',seg(t,0,.55));const out=ease('inOut',seg(t,T-.55,T));$('.bar').style.transform='scaleY('+inn*(1-out)+')';const s=ease('out',seg(t,.18,.9));const x=$('.txt');x.style.clipPath='inset(0 '+(100-100*s*(1-out))+'% 0 0)';$('.name').style.transform='translateX('+(1-s)*-3+'em)';const r=$('.role');if(r){const q=ease('out',seg(t,.45,1.1));r.style.opacity=String(q*(1-out));r.style.transform='translateX('+(1-q)*-2+'em)';}`,
      });
    },
  },

  /**
   * The place view: one picture of the place, always the same angle; the spot the story has moved to fades in and the view pushes slowly
   * towards it (owner, 2 Jan 2027). `view` is a file of render/assets/places; `spot` is its centre and size as shares of the picture.
   */
  placeview: {
    seconds: 5,
    html(/** @type {{ view: string, label: string, spot: { x: number, y: number, w: number, h: number } }} */ d, /** @type {Frame} */ f, alpha = false) {
      const view = String(d.view).replace(/[^a-z0-9-]/gi, "");
      const src = `data:image/jpeg;base64,${readFileSync(new URL(`../assets/places/${view}.jpg`, import.meta.url)).toString("base64")}`;
      const pc = (/** @type {number} */ n) => (Math.max(0, Math.min(1, Number(n) || 0)) * 100).toFixed(2);
      const { x, y, w, h } = d.spot;
      return page({ frame: f, alpha, data: d, body: `<div class="v"><img src="${src}"><div class="shade"></div><div class="spot"></div></div><div class="where">${esc(d.label)}</div><div class="recon">3D reconstruction</div>`,
        css: `.v{position:absolute;inset:0;transform-origin:${pc(x)}% ${pc(y)}%}.v img{width:100%;height:100%;object-fit:cover}
.shade{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse ${pc(w * 0.75)}% ${pc(h * 0.75)}% at ${pc(x)}% ${pc(y)}%,rgba(3,8,18,0) 60%,rgba(3,8,18,.62) 100%)}
.spot{position:absolute;opacity:0;left:${pc(x - w / 2)}%;top:${pc(y - h / 2)}%;width:${pc(w)}%;height:${pc(h)}%;border:.25em solid #ffc861;border-radius:.8em;box-shadow:0 0 2em rgba(255,200,97,.7)}
.where{position:absolute;left:7%;bottom:12%;border-left:.55em solid var(--accent);padding:.5em 1.6em;background:rgba(8,14,22,.78);font-family:var(--display);font-weight:700;font-size:5.4em;color:var(--ink)}
.recon{position:absolute;right:4%;top:${((Number(f.bar)||0)*100+4).toFixed(2)}%;font-family:var(--text);font-size:1.9em;text-transform:uppercase;color:rgba(255,255,255,.72);text-shadow:1px 1px 2px rgba(0,0,0,.6)}`,
        seek: `const p=ease('inOut',seg(t,.4,1.6));$('.shade').style.opacity=String(p);$('.spot').style.opacity=String(p);$('.v').style.transform='scale('+(1+.1*(t/T))+')';$('.where').style.opacity=String(ease('out',seg(t,.9,1.6)))`,
      });
    },
  },

  /** Quote card: a large accent quotation mark lands, the words come in line by line, the speaker after. */
  quote: {
    seconds: 6,
    html(/** @type {{ quote: string, by?: string, paper?: boolean }} */ d, /** @type {Frame} */ f, alpha = false) {
      // 4.6 em is the phone floor of the outside review (§3): no on-screen word under 4.5 % of the frame height.
      const size = d.quote.length > 160 ? 4.6 : d.quote.length > 90 ? 5 : 6.2;
      return page({ frame: f, alpha, ground: d.paper ? "paper" : "night", data: d, body: `${d.paper || alpha ? "" : '<div class="glow"></div><div class="vignette"></div>'}<div class="q"><div class="mark">“</div><blockquote>${words(d.quote)}</blockquote>${d.by ? `<div class="by"><span class="rule"></span>${esc(d.by)}</div>` : ""}</div>${alpha ? "" : GRAIN}`,
        css: `.q{position:absolute;left:14%;right:14%;top:50%;transform:translateY(-50%)}
.mark{font-family:var(--display);font-weight:800;font-size:30em;line-height:.6;height:.42em;color:var(--accent);transform-origin:left bottom}
blockquote{font-family:var(--display);font-weight:400;font-size:${size}em;line-height:1.28;color:${d.paper ? "var(--paper-ink)" : "var(--ink)"}}
.w{display:inline-block}.by{margin-top:1.6em;display:flex;align-items:center;flex-wrap:wrap;gap:.5em 1.2em;max-width:100%;font-family:var(--text);font-weight:700;font-size:4.5em;letter-spacing:.16em;text-transform:uppercase;color:${d.paper ? "var(--accent-deep)" : "var(--muted)"}}
.rule{display:inline-block;height:.14em;width:4em;background:var(--accent)}.glow{left:20%;top:30%;margin:-45em 0 0 -45em}${d.compact ? `.q{left:7%;right:auto;width:fit-content;max-width:60%;top:36%;padding:1.2em 3em 1.4em 1.6em;background:linear-gradient(90deg,rgba(12,17,19,.84),rgba(12,17,19,.7) 82%,rgba(12,17,19,0))}.mark{font-size:14em}blockquote{font-size:4.6em}.by{font-size:4.5em;margin-top:1em}` : ""}`,
        seek: `const m=ease('out',seg(t,0,.7));$('.mark').style.opacity=String(m);$('.mark').style.transform='scale('+(.6+.4*m)+') translateY('+(1-m)*.1+'em)';const ws=$$('.w');const span=Math.min(2.6,T-2.2);ws.forEach((w,i)=>{const p=ease('out',seg(t,.45+span*i/Math.max(1,ws.length),.45+span*i/Math.max(1,ws.length)+.5));w.style.opacity=String(p);w.style.transform='translateY('+(1-p)*.35+'em)';});
const b=$('.by');if(b){const p=ease('out',seg(t,.6+span,1.3+span));b.style.opacity=String(p);$('.rule').style.width=4*p+'em';}const out=ease('inOut',seg(t,T-.5,T));$('.q').style.opacity=String(1-out);$('.q').style.transform='translateY(-50%) scale('+(1+.03*seg(t,0,T))+')';`,
      });
    },
  },

  /**
   * Date stamp: the date arrives as a plate that slides out of a rule, holds, and leaves (BIG-11 Part 3). Used on a
   * time jump and on a document; the plate is the thumbnail style's navy, its rule the thumbnail orange, so a
   * chapter card, its date and the thumbnail of the same film are one design.
   */
  datestamp: {
    seconds: 3.5,
    html(/** @type {{ date: string, label?: string, accent?: string }} */ d, /** @type {Frame} */ f, alpha = false) {
      return page({ frame: f, alpha, accent: d.accent, data: d, body: `${alpha ? "" : '<div class="vignette"></div>'}<div class="stamp"><div class="rule"></div><div class="plate">${d.label ? `<div class="lab">${esc(d.label)}</div>` : ""}<div class="date">${esc(d.date)}</div></div></div>`,
        css: `.stamp{position:absolute;left:8%;bottom:16%;display:flex;align-items:stretch}
.rule{width:.42em;background:var(--accent);transform-origin:top}
.plate{padding:.5em 1.8em .7em 1.4em;background:${alpha ? "rgba(11,18,32,.82)" : "var(--night)"};border-left:.06em solid var(--accent)}
.lab{font-family:var(--text);font-weight:700;font-size:4.5em;letter-spacing:.3em;text-transform:uppercase;color:var(--accent);margin-bottom:.35em}
.date{font-family:var(--display);font-weight:800;font-size:8.4em;line-height:1;letter-spacing:-.01em;color:${alpha ? "var(--paper)" : "var(--ink)"};font-variant-numeric:tabular-nums lining-nums}`,
        seek: `const inn=ease('out',seg(t,.05,.5));const out=ease('inOut',seg(t,T-.4,T));$('.rule').style.transform='scaleY('+inn*(1-out)+')';const s=ease('out',seg(t,.1,.65));const p=$('.plate');p.style.clipPath='inset(0 '+(100-100*s)+'% 0 0)';p.style.transform='translateX('+(-1.4*(1-s))+'em)';p.style.opacity=String(1-out);const d=$('.date');d.style.transform='translateY('+((1-ease('out',seg(t,.25,.85)))*.18)+'em)';const l=$('.lab');if(l)l.style.opacity=String(ease('out',seg(t,.4,.95))*(1-out));`,
      });
    },
  },

  /** Chapter title: the signature card. Number in tracked caps, title revealed from behind a moving accent rule. */
  chapter: {
    seconds: 4.5,
    html(/** @type {{ title: string, number?: number | string, kicker?: string, accent?: string }} */ d, /** @type {Frame} */ f, alpha = false) {
      const kicker = d.kicker ?? (d.number != null ? `Chapter ${String(d.number).padStart(2, "0")}` : "");
      return page({ frame: f, alpha, accent: d.accent, data: d, body: `${alpha ? "" : '<div class="glow"></div><div class="vignette"></div>'}<div class="ch">${kicker ? `<div class="kick">${esc(kicker)}</div>` : ""}<div class="tw"><h1>${esc(d.title)}</h1></div><div class="rule"></div></div>${alpha ? "" : GRAIN}`,
        css: `.ch{position:absolute;left:9%;right:9%;top:50%;transform:translateY(-50%)}
.kick{font-family:var(--text);font-weight:700;font-size:4.5em;text-transform:uppercase;color:var(--accent);margin-bottom:1.6em}
.tw{overflow:hidden;padding-bottom:.12em}h1{font-family:var(--display);font-weight:800;font-size:${d.title.length > 28 ? 9 : 12.5}em;line-height:1;letter-spacing:-.02em;color:var(--ink)}
.rule{height:.5em;background:var(--accent);margin-top:2.4em;width:0}.glow{left:15%;top:50%;margin:-45em 0 0 -45em}${d.compact ? `.ch{left:7%;right:auto;width:fit-content;max-width:60%;top:42%;padding:1.4em 3.4em 1.6em 1.8em;background:linear-gradient(90deg,rgba(12,17,19,.84),rgba(12,17,19,.7) 82%,rgba(12,17,19,0))}h1{font-size:${d.title.length > 18 ? 6.4 : 8.6}em}.rule{max-width:12em;height:.3em;margin-top:1.4em}.kick{font-size:4.5em;margin-bottom:1em}` : ""}`,
        seek: `const k=$('.kick');if(k){const p=ease('out',seg(t,.1,1.2));k.style.opacity=String(p);k.style.letterSpacing=(.6-.24*p)+'em';}const p=ease('out',seg(t,.35,1.25));$('h1').style.transform='translateY('+(1-p)*105+'%)';$('.rule').style.width=(30*ease('out',seg(t,.7,1.7)))+'em';
const out=ease('inOut',seg(t,T-.5,T));$('.ch').style.opacity=String(1-out);$('.ch').style.transform='translateY(-50%) scale('+(1+.035*ease('inOut',seg(t,0,T)))+')';const g=$('.glow');if(g)g.style.transform='translateX('+t*3+'em)';`,
      });
    },
  },

  /** Timeline: a rule draws across, the years arrive in turn and the camera travels to the one this beat is about. */
  timeline: {
    seconds: 6,
    html(/** @type {{ items: { year: string | number, label: string }[], active?: number, title?: string }} */ d, /** @type {Frame} */ f, alpha = false) {
      const items = d.items.slice(0, 8);
      const few = items.length <= 3; // two or three points stand in the frame together, spread out; more are travelled along
      const gap = few ? 46 : 34; // em between nodes
      return page({ frame: f, alpha, data: { ...d, items, gap, few }, body: `${alpha ? "" : '<div class="vignette"></div>'}${d.title ? `<div class="title">${esc(d.title)}</div>` : ""}<div class="track"><div class="line"></div>${items.map((it, i) => `<div class="node" style="left:${i * gap}em"><div class="dot"></div><div class="year">${esc(it.year)}</div><div class="lab">${esc(it.label)}</div></div>`).join("")}</div>${alpha ? "" : GRAIN}`,
        css: `.title{position:absolute;left:8%;top:12%;font-family:var(--text);font-weight:700;font-size:4.5em;letter-spacing:.3em;text-transform:uppercase;color:var(--muted)}
.track{position:absolute;top:56%;left:50%}.line{position:absolute;left:-200em;top:0;height:.3em;background:var(--rule);width:0}
.node{position:absolute;top:0;width:0}.dot{position:absolute;left:-1.1em;top:-.95em;width:2.2em;height:2.2em;border-radius:50%;background:var(--night);border:.35em solid var(--muted)}
.year{position:absolute;font-family:var(--display);font-weight:800;text-align:center;font-size:7em;left:-2.14em;width:4.28em;bottom:.42em;color:var(--muted)}
.lab{position:absolute;left:-3.5em;width:7em;top:3.2em;text-align:center;font-size:4.5em;line-height:1.3;color:var(--muted)}
.node.on .dot{background:var(--accent);border-color:var(--accent)}.node.on .year{color:var(--ink)}.node.on .lab{color:var(--ink)}`,
        seek: `const n=D.items.length;const act=Math.min(n-1,Math.max(0,D.active??n-1));const draw=ease('inOut',seg(t,0,1.4));$('.line').style.width=(200+(n-1)*D.gap*draw+200*draw)+'em';
$$('.node').forEach((el,i)=>{const p=ease('out',seg(t,.3+i*.22,.9+i*.22));el.style.opacity=String(p);el.style.transform='translateY('+(1-p)*2+'em)';el.classList.toggle('on',i===act&&t>1.2+act*.22);});
const pan=ease('inOut',seg(t,.6,T-.6));const from=D.few?(n-1)*D.gap/2+3:0, to=D.few?(n-1)*D.gap/2:act*D.gap;const x=from+(to-from)*pan;const z=1+.12*ease('inOut',seg(t,2,T));$('.track').style.transform='scale('+z+') translateX('+(-x)+'em)';const out=ease('inOut',seg(t,T-.45,T));document.querySelector('.stage').style.opacity=String(1-out);`,
      });
    },
  },

  /** Document or newspaper reveal: a paper page under a raking light; the camera settles on the line that matters as a highlighter sweeps it. */
  document: {
    seconds: 6,
    html(/** @type {{ text: string, highlight?: string, headline?: string, masthead?: string, date?: string, kind?: "newspaper" | "document" }} */ d, /** @type {Frame} */ f) {
      const news = d.kind !== "document";
      const hl = d.highlight && d.text.includes(d.highlight) ? d.highlight : "";
      const [pre, post] = hl ? [d.text.slice(0, d.text.indexOf(hl)), d.text.slice(d.text.indexOf(hl) + hl.length)] : [d.text, ""];
      // Grey bars stand for the rest of the page: no invented words are ever printed.
      const filler = (/** @type {number} */ k, /** @type {number} */ n) => Array.from({ length: n }, (_, i) => `<i style="width:${70 + ((i * 37 + k * 13) % 30)}%"></i>`).join("");
      return page({ frame: f, ground: "night", data: d, body: `<div class="desk"></div><div class="sheet"><div class="paper">${news ? `${d.masthead ? `<div class="mast">${esc(d.masthead)}</div>` : ""}<div class="dateline">${esc(d.date ?? "")}</div>` : `<div class="docno">${esc(d.masthead ?? "")}</div>`}${d.headline ? `<h2>${esc(d.headline)}</h2>` : ""}<div class="cols"><div class="col">${filler(1, 9)}</div><div class="col main"><p>${esc(pre)}<mark>${esc(hl)}</mark>${esc(post)}</p></div><div class="col">${filler(2, 11)}</div></div></div><div class="light"></div></div>${GRAIN}<div class="vignette"></div>`,
        css: `.desk{position:absolute;inset:0;background:radial-gradient(ellipse at 40% 30%,#2a2420,#0e0c0b 70%)}
.sheet{position:absolute;left:50%;top:50%;width:150em;height:96em;margin:-48em 0 0 -75em;transform-origin:50% 50%;box-shadow:0 3em 8em rgba(0,0,0,.6)}
.paper{position:absolute;inset:0;padding:6em 8em;background:var(--paper);color:var(--paper-ink);background-image:radial-gradient(ellipse at 30% 20%,rgba(255,255,255,.35),transparent 60%),radial-gradient(ellipse at 80% 90%,rgba(120,90,50,.18),transparent 55%)}
.mast{font-family:var(--display);font-weight:800;font-size:9em;text-align:center;letter-spacing:-.01em;border-bottom:.06em solid var(--paper-ink);padding-bottom:.1em}
.dateline{font-size:4.5em;letter-spacing:.16em;text-transform:uppercase;text-align:center;padding:.4em 0;border-bottom:.15em double var(--paper-ink);margin-bottom:1.2em}
.docno{font-size:4.5em;letter-spacing:.16em;text-transform:uppercase;margin-bottom:1.6em;color:#6b5f50}
h2{font-family:var(--display);font-weight:700;font-size:7.2em;line-height:1.02;margin-bottom:.5em}
.cols{display:grid;grid-template-columns:1fr 1.6fr 1fr;gap:4em}.col i{display:block;height:1.2em;background:rgba(29,26,22,.16);margin:0 0 1.5em}
.main p{font-family:var(--display);font-size:4.4em;line-height:1.38}mark{color:inherit;background:linear-gradient(rgba(242,169,59,.78),rgba(242,169,59,.78)) no-repeat 0 85%/0% 72%;-webkit-box-decoration-break:clone;box-decoration-break:clone;padding:0 .08em}
.light{position:absolute;inset:0;background:linear-gradient(115deg,rgba(255,240,210,.0) 30%,rgba(255,240,210,.22) 50%,rgba(0,0,0,.18) 80%);mix-blend-mode:soft-light}`,
        seek: `const cam=ease('inOut',seg(t,0,T-.6));const mk=$('mark').getBoundingClientRect();const sh=$('.sheet');
if(!window.__target){sh.style.transform='none';const r=$('mark').getBoundingClientRect();const W=innerWidth,H=innerHeight;window.__target={x:W/2-(r.left+r.width/2),y:H/2-(r.top+r.height/2)};}
const g=window.__target;const z=.62+.9*cam;const rot=-4+4*cam;sh.style.transform='translate('+g.x*cam*z+'px,'+g.y*cam*z+'px) scale('+z+') rotate('+rot+'deg)';
const h=ease('out',seg(t,T*.55,T*.55+1));$('mark').style.backgroundSize=(100*h)+'% 72%';$('.light').style.transform='translateX('+(-10+20*cam)+'%)';const fin=seg(t,0,.4);document.querySelector('.stage').style.opacity=String(fin*(1-ease('inOut',seg(t,T-.4,T))));`,
      });
    },
  },

  /** Well + pipe with pressure flow (a gas kick): fluid rises up the annulus. */
  well: {
    seconds: 5,
    html(d, f) {
      return page({ frame: f, data: d, body: `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" style="position:absolute;inset:0;width:100%;height:100%"><rect x="44" y="8" width="12" height="84" fill="#1a2428" stroke="#f2a93b" stroke-width=".3"/><rect x="46" y="10" width="8" height="80" fill="#0e1416"/><g id="flow"></g><text x="50" y="6" text-anchor="middle" font-size="5" fill="#f2a93b">${esc(d.label ?? "well")}</text></svg><div class="cap">${esc(d.caption ?? "")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const g=$('g#flow'); if(!g.dataset.built){ g.dataset.built='1'; for(let i=0;i<12;i++){const c=document.createElementNS('http://www.w3.org/2000/svg','circle'); c.setAttribute('r','1.2'); c.setAttribute('fill','#f2a93b'); c.setAttribute('cx','50'); c.dataset.i=String(i); g.appendChild(c);} } $$('g#flow circle').forEach((c,i)=>{ const p=seg(t,0,T); const y=88 - (p*78 + i*6)%78; c.setAttribute('cy',String(y)); c.setAttribute('opacity',String(.4+.6*seg(t,.1+i*.05,T))); });`,
      });
    },
  },

  /** Blowout preventer closing: rams shear the pipe. */
  bop: {
    seconds: 4,
    html(d, f) {
      return page({ frame: f, data: d, body: `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><rect x="40" y="20" width="20" height="60" fill="#1a2428" stroke="#f2a93b" stroke-width=".4"/><rect id="ramL" x="10" y="46" width="30" height="8" fill="#c94a3a"/><rect id="ramR" x="60" y="46" width="30" height="8" fill="#c94a3a"/><line id="pipe" x1="50" y1="20" x2="50" y2="80" stroke="#9aa" stroke-width="2"/></svg><div class="cap">${esc(d.caption ?? "BOP")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const p=ease('inOut',seg(t,.2,T-.4)); $('#ramL').setAttribute('x',String(10+22*p)); $('#ramR').setAttribute('x',String(60-22*p)); const pipe=$('#pipe'); pipe.setAttribute('stroke', p>.85?'#c94a3a':'#9aa'); pipe.setAttribute('stroke-width', p>.85?'0':'2');`,
      });
    },
  },

  /** Cement barrier and its failure path. */
  cement: {
    seconds: 5,
    html(d, f) {
      return page({ frame: f, data: d, body: `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><rect x="42" y="10" width="16" height="80" fill="#2a2420" stroke="#f2a93b" stroke-width=".3"/><rect x="44" y="70" width="12" height="12" fill="#c94a3a" id="weak"/><path id="crack" d="M44,76 L50,72 L56,78" stroke="#f2a93b" stroke-width=".6" fill="none" opacity="0"/></svg><div class="cap">${esc(d.caption ?? "cement")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const p=seg(t,.3,T); $('#weak').setAttribute('opacity',String(.3+.7*p)); const c=$('#crack'); c.setAttribute('opacity',String(p)); c.setAttribute('stroke-dasharray','40'); c.setAttribute('stroke-dashoffset',String(40*(1-p)));`,
      });
    },
  },

  /** Bridge span with loads and failure point. */
  bridge: {
    seconds: 5,
    html(d, f) {
      return page({ frame: f, data: d, body: `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><path d="M5,60 Q50,20 95,60" stroke="#9aa" stroke-width="1.2" fill="none"/><circle cx="50" cy="20" r="2" fill="#c94a3a" id="fail"/><g id="loads"></g></svg><div class="cap">${esc(d.caption ?? "bridge")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const g=$('g#loads'); if(!g.dataset.built){g.dataset.built='1'; for(let i=0;i<6;i++){const l=document.createElementNS('http://www.w3.org/2000/svg','line'); l.setAttribute('x1',String(10+i*15)); l.setAttribute('y1','10'); l.setAttribute('x2',String(10+i*15)); l.setAttribute('y2','55'); l.setAttribute('stroke','#f2a93b'); l.setAttribute('stroke-width','.4'); l.setAttribute('opacity','0'); g.appendChild(l);}} $$('g#loads line').forEach((l,i)=>{const p=seg(t,.2+i*.1,T); l.setAttribute('opacity',String(p)); l.setAttribute('y2',String(55+6*p));}); const fail=$('#fail'); fail.setAttribute('r',String(2+4*seg(t,.6,T))); fail.setAttribute('opacity',String(.4+.6*seg(t,.6,T)));`,
      });
    },
  },

  /** Pier / ship collision with forces. */
  pier: {
    seconds: 5,
    html(d, f) {
      return page({ frame: f, data: d, body: `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><rect x="46" y="30" width="8" height="60" fill="#9aa"/><polygon id="ship" points="10,55 30,50 30,60" fill="#c94a3a"/><line id="force" x1="30" y1="55" x2="46" y2="55" stroke="#f2a93b" stroke-width="1" opacity="0"/></svg><div class="cap">${esc(d.caption ?? "collision")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const p=ease('inOut',seg(t,.2,.9)); const ship=$('#ship'); ship.setAttribute('transform',\`translate(\${30*p},0)\`); const force=$('#force'); force.setAttribute('opacity',String(seg(t,.5,T))); force.setAttribute('x2',String(46+10*seg(t,.5,T)));`,
      });
    },
  },

  /** Dam with water level and seepage. */
  dam: {
    seconds: 5,
    html(d, f) {
      return page({ frame: f, data: d, body: `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><rect x="0" y="30" width="40" height="60" fill="#2a4a6a" id="water"/><path d="M40,30 L60,30 L60,90 L40,90 Z" fill="#5a5a5a"/><g id="seep"></g></svg><div class="cap">${esc(d.caption ?? "dam")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const p=seg(t,.2,T); $('#water').setAttribute('y',String(30-10*p)); $('#water').setAttribute('height',String(60+10*p)); const g=$('g#seep'); if(!g.dataset.built){g.dataset.built='1'; for(let i=0;i<8;i++){const c=document.createElementNS('http://www.w3.org/2000/svg','circle'); c.setAttribute('r','.8'); c.setAttribute('fill','#c94a3a'); g.appendChild(c);} } $$('g#seep circle').forEach((c,i)=>{const pp=seg(t,.4+i*.05,T); c.setAttribute('cx',String(50+ (i%4)*3)); c.setAttribute('cy',String(60+ (pp*20+i*2)%20)); c.setAttribute('opacity',String(pp*.8));});`,
      });
    },
  },

  /** Progressive collapse of building floors/columns. */
  collapse: {
    seconds: 5,
    html(d, f) {
      if (d.walkwayPair === true) return walkwayFall(f);
      return page({ frame: f, data: d, body: `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><g id="floors"></g></svg><div class="cap">${esc(d.caption ?? "collapse")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const g=$('g#floors'); if(!g.dataset.built){g.dataset.built='1'; for(let i=0;i<6;i++){const r=document.createElementNS('http://www.w3.org/2000/svg','rect'); r.setAttribute('x','30'); r.setAttribute('y',String(10+i*12)); r.setAttribute('width','40'); r.setAttribute('height','10'); r.setAttribute('fill','#9aa'); r.setAttribute('stroke','#f2a93b'); r.setAttribute('stroke-width','.3'); r.dataset.i=String(i); g.appendChild(r);} } $$('g#floors rect').forEach((r,i)=>{ const fall=seg(t,.1+i*.1,T)**2; r.setAttribute('transform',\`translate(0,\${fall* (6-i)*8}) rotate(\${fall* (i%2?8:-8)} 50 \${10+i*12+5})\`); r.setAttribute('opacity',String(1-fall*.3)); });`,
      });
    },
  },

  /** Rocket stack with a joint/O-ring. */
  rocket: {
    seconds: 5,
    html(d, f) {
      return page({ frame: f, data: d, body: `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><rect x="44" y="10" width="12" height="80" fill="#9aa"/><rect x="44" y="48" width="12" height="3" fill="#c94a3a" id="joint"/><circle cx="50" cy="49.5" r="1.5" fill="#f2a93b" id="oring"/></svg><div class="cap">${esc(d.caption ?? "rocket")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const p=seg(t,.3,T); const j=$('#joint'); j.setAttribute('height',String(3+4*p)); j.setAttribute('fill', p>.6?'#c94a3a':'#c94a3a'); const o=$('#oring'); o.setAttribute('r',String(1.5-1.2*p)); o.setAttribute('opacity',String(1-p*.7));`,
      });
    },
  },

  /** Cross-section with crack growth. */
  crack: {
    seconds: 5,
    html(d, f) {
      return page({ frame: f, data: d, body: `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><rect x="20" y="20" width="60" height="60" fill="#2a2420" stroke="#f2a93b" stroke-width=".4"/><path id="crackpath" d="M50,20 L50,35 L45,45 L52,55 L48,65 L50,80" stroke="#c94a3a" stroke-width="1" fill="none" stroke-dasharray="120" stroke-dashoffset="120"/></svg><div class="cap">${esc(d.caption ?? "crack")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const p=ease('inOut',seg(t,.2,T-.3)); $('#crackpath').setAttribute('stroke-dashoffset',String(120*(1-p)));`,
      });
    },
  },

  /** Scale comparison against familiar things. */
  scale: {
    seconds: 5,
    html(d, f) {
      const items = (d.items ?? []).slice(0, 5);
      return page({ frame: f, data: { ...d, items }, body: `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><g id="bars"></g></svg><div class="cap">${esc(d.caption ?? "scale")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const g=$('g#bars'); if(!g.dataset.built){g.dataset.built='1'; const items=D.items; items.forEach((it,i)=>{ const r=document.createElementNS('http://www.w3.org/2000/svg','rect'); r.setAttribute('x',String(10+i*17)); r.setAttribute('y','80'); r.setAttribute('width','12'); r.setAttribute('height','0'); r.setAttribute('fill', i===0?'#f2a93b':'#9aa'); r.dataset.i=String(i); g.appendChild(r); const t=document.createElementNS('http://www.w3.org/2000/svg','text'); t.setAttribute('x',String(16+i*17)); t.setAttribute('y','92'); t.setAttribute('text-anchor','middle'); t.setAttribute('font-size','4.5'); t.setAttribute('fill','#9aa'); t.textContent=it.label; g.appendChild(t); }); } $$('g#bars rect').forEach((r,i)=>{ const v=(D.items[i]?.value ?? 0); const p=ease('out',seg(t,.2+i*.12,T)); r.setAttribute('height',String(-v*p*0.6)); r.setAttribute('y',String(80 - 0 + v*p*0.6*0)); r.setAttribute('y',String(80 - v*p*0.6)); });`,
      });
    },
  },

  /** Data chart: animated bar chart. */
  chart: {
    seconds: 5,
    html(d, f) {
      const items = (d.items ?? []).slice(0, 8);
      return page({ frame: f, data: { ...d, items }, body: `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><g id="bars"></g></svg><div class="cap">${esc(d.caption ?? "data")}</div><div class="src">${esc(d.source ?? "")}</div>`,
        css: `.cap{position:absolute;left:8%;bottom:12%;font-size:4.5em;color:var(--muted)}.src{position:absolute;right:8%;bottom:6%;font-size:4.5em;color:var(--muted)}`,
        seek: `const g=$('g#bars'); if(!g.dataset.built){g.dataset.built='1'; const items=D.items; const max=Math.max(...items.map(x=>x.value||0),1); items.forEach((it,i)=>{ const x=8+i*11; const r=document.createElementNS('http://www.w3.org/2000/svg','rect'); r.setAttribute('x',String(x)); r.setAttribute('y','80'); r.setAttribute('width','8'); r.setAttribute('height','0'); r.setAttribute('fill','#f2a93b'); r.dataset.i=String(i); g.appendChild(r); const t=document.createElementNS('http://www.w3.org/2000/svg','text'); t.setAttribute('x',String(x+4)); t.setAttribute('y','90'); t.setAttribute('text-anchor','middle'); t.setAttribute('font-size','4.5'); t.setAttribute('fill','#9aa'); t.textContent=String(it.label).slice(0,8); g.appendChild(t); }); } const max=Math.max(...D.items.map(x=>x.value||0),1); $$('g#bars rect').forEach((r,i)=>{ const v=(D.items[i]?.value||0); const h= (v/max)*60; const p=ease('out',seg(t,.2+i*.1,T)); r.setAttribute('height',String(h*p)); r.setAttribute('y',String(80-h*p)); });`,
      });
    },
  },
};

/** @typedef {keyof typeof TEMPLATES} TemplateName */

/**
 * B3: the mechanism templates, in the order they win a sentence (a blowout preventer named in a
 * well's sentence is the preventer, not the well). Each test is the words the voice says.
 * @type {{ template: TemplateName, what: string, test: RegExp }[]}
 */
/** The domains a drawing belongs to. A sentence's loose word ("pressure", "barrier", "joint") draws one of these only inside its own domain. */
export const OIL_TOPIC = /\b(oil|offshore|drill\w*|rig|well|wellhead|riser|deepwater|macondo|blowout|petroleum|borehole|gulf of mexico)\b/i;
const MECHANISMS = [
  { template: "bop", what: "blowout preventer", domain: OIL_TOPIC, test: /\b(blowout preventer|bop|rams?|shear(?:ed)?|wellhead)\b/i },
  { template: "cement", what: "cement barrier", domain: OIL_TOPIC, test: /\b(cement|barrier)\b/i },
  { template: "pier", what: "pier impact", test: /\b(ship|vessel|barge|pier|collision|struck)\b/i },
  { template: "bridge", what: "bridge span", test: /\b(bridge|span|girder|truss|deck|load)\b/i },
  { template: "dam", what: "dam and water level", test: /\b(dam|spillway|seepage|reservoir)\b/i },
  { template: "collapse", what: "progressive collapse", test: /\b(collapse[ds]?|floors?|columns?|progressive)\b/i },
  { template: "rocket", what: "joint and O-ring", test: /\b(rocket|booster|o-?ring|joint|shuttle|stage)\b/i },
  { template: "crack", what: "cross-section and crack", test: /\b(crack|fracture|fatigue|weld|cross[- ]?section)\b/i },
  { template: "scale", what: "scale comparison", test: /\b(scale|compared|as big as|size of|times the size)\b/i },
  { template: "well", what: "well and pressure", domain: OIL_TOPIC, test: /\b(well|riser|drill ?pipe|gas kick|pressure|blowout)\b/i },
];

/**
 * The diagram that explains a sentence, with the labels its card carries (the voice's own words).
 * Null when the sentence names no mechanism: the shot keeps whatever the renderer draws.
 * @param {string} text @param {{ source?: string, topic?: string }} [o]
 * @returns {{ template: TemplateName, data: { label: string, caption: string, source?: string, walkwayPair?: boolean } } | null}
 */
export function diagramFor(text, o = {}) {
  const said = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!said) return null;
  // With the film's topic known (o.topic is a string; "" means unknown), a drawing that belongs to one domain (an oil well) is drawn only
  // for a film of that domain: "builders were under pressure to finish quickly" is not a well (Hyatt run 48623848529, SC0007-2).
  const walkway = /\b(walkways?|skywalks?)\b/i.test(said) || /\bhyatt\b/i.test(o.topic ?? "");
  const denied = /\b(no|never|not|didn't|would|could|might|if)\b/i.test(said);
  if (walkway && !denied && /\b(?:walkways|skywalks) (?:both )?(?:fell|collapsed)\b/i.test(said)
      && (/\bhyatt\b/i.test(o.topic ?? "") || /\bsecond[ -]floor and fourth[ -]floor\b/i.test(said))) {
    return { template: "collapse", data: { label: "Walkway collapse", caption: said, walkwayPair: true } };
  }
  const hit = MECHANISMS.find((m) => m.test.test(said) && (m.template !== "collapse" || (!walkway && !denied && /\b(collaps(?:e[ds]?|ing)|fell|fall(?:s|ing)?)\b/i.test(said))) && (typeof o.topic !== "string" || !m.domain || m.domain.test(o.topic)));
  if (!hit) return null;
  // The label is the few words around the mechanism, so the card is labelled from the narration itself.
  const words = said.replace(/[.!?]+$/, "").split(" ");
  const at = words.findIndex((w) => hit.test.test(w));
  const from = Math.max(0, at - 2);
  const label = words.slice(from, Math.min(words.length, from + 7)).join(" ");
  return {
    template: hit.template,
    data: { label, caption: said.length > 90 ? `${said.slice(0, 87)}...` : said, ...(o.source ? { source: o.source } : {}) },
  };
}
