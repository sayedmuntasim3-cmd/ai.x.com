// Information set on the picture itself, in place of a slide (owner, 26 Dec 2026: the dials, box-and-arrow and step
// cards looked like office slides). A see-through layer laid over a real photograph or clip by the designed-moment path
// (render-film.mjs): the picture is dimmed under the words and keeps its own slow move; short labels arrive one by one.
// A thin pointer line is drawn only for an item that says where its part is (`at`, shares of the frame); an item without a
// place is a plain label, so nothing ever points at a part the picture may not show.
import { page, esc } from "./templates.mjs";

/** @typedef {{ text: string, state?: "ok" | "bad" | "", at?: [number, number], when?: number }} Item */
const RED = "#E5533D", CYAN = "#4FD1E8", ORANGE = "#F2A93B";
const short = (/** @type {unknown} */ s, /** @type {number} */ n = 5) => String(s ?? "").trim().split(/\s+/).filter(Boolean).slice(0, n).join(" ");

export const ONPICTURE = {
  seconds: 5,
  /**
   * `items`: labels in the lower left. `number` with `note`: one large figure there instead.
   * @param {{ title?: string, items?: Item[], joined?: boolean, number?: string, note?: string }} d @param {{ width: number, height: number, fps: number, seconds: number, bar?: number }} f
   */
  html(d, f, alpha = true) {
    const items = (d.items ?? []).slice(0, 6), bar = Math.max(0, Number(f.bar) || 0) * 100;
    if (!items.length && !d.number) throw new Error("onPicture: nothing to say");
    // Six rows stand between the film bars at this size; fewer rows are set larger, for a phone.
    const size = items.length > 4 ? 5.2 : 6, foot = bar + 7;
    const rows = items.map((it, i) => {
      const c = it.state === "bad" ? RED : it.state === "ok" ? CYAN : ORANGE;
      const mark = it.state === "bad" ? "M4 4L16 16M16 4L4 16" : it.state === "ok" ? "M3 11L8 16L17 5" : "M10 3V17";
      return `<div class="row" data-i="${i}"><svg viewBox="0 0 20 20"><path d="${mark}" fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round"/></svg><span>${esc(short(it.text))}</span></div>`;
    }).join(d.joined ? `<div class="join"></div>` : "");
    const pointers = items.map((it, i) => Array.isArray(it.at) ? `<g class="pt" data-i="${i}"><path pathLength="1" stroke-dasharray="1" fill="none" stroke="#fff" stroke-width="2"/><circle cx="${it.at[0] * f.width}" cy="${it.at[1] * f.height}" r="${f.height * 0.008}" fill="none" stroke="#fff" stroke-width="3"/></g>` : "").join("");
    const body = d.number
      ? `<div class="box"><div class="num" data-i="0">${esc(d.number)}</div>${d.note ? `<div class="note row" data-i="1">${esc(short(d.note, 6))}</div>` : ""}</div>`
      : `<div class="box">${d.title ? `<div class="kick">${esc(short(d.title, 4))}</div>` : ""}${rows}</div>`;
    return page({ frame: f, alpha, data: { at: items.map((i) => i.at ?? null), when: items.map((i) => i.when ?? null) },
      body: `<div class="dim"></div><svg class="pts" viewBox="0 0 ${f.width} ${f.height}">${pointers}</svg>${body}`,
      css: `.dim{position:absolute;inset:0;background:radial-gradient(ellipse 72% 52% at 0% 100%,rgba(3,9,16,.78) 0%,rgba(3,9,16,.5) 48%,rgba(3,9,16,0) 100%)}
.pts{position:absolute;inset:0;width:100%;height:100%}
.box{position:absolute;left:6%;bottom:${foot}%;max-width:70%;display:flex;flex-direction:column;align-items:flex-start;text-shadow:0 .08em .5em rgba(0,0,0,.9)}
.kick{font:800 4.6em var(--text);letter-spacing:.12em;text-transform:uppercase;color:var(--accent);margin-bottom:.45em}
.row{display:flex;align-items:center;gap:.45em;font:800 ${size}em/1.3 var(--display);color:var(--ink);white-space:nowrap}
.row svg{width:.8em;height:.8em;flex:none;filter:drop-shadow(0 0 .2em rgba(0,0,0,.8))}
.join{width:.18em;height:1.2em;margin-left:${(size * 0.4 - 0.09).toFixed(2)}em;background:rgba(238,240,234,.55)}
.num{font:800 17em/1 var(--display);color:var(--ink);white-space:nowrap}
.note.row{margin-top:.2em;font-size:7em;color:var(--accent)}`,
      // A shot of a second or two shows its words at once and keeps them to its last frame.
      seek: `const n=$$('.row,.num').length,q=Math.min(1,T/3.5),step=Math.min(.8,Math.max(.08,(T*.6-.75*q)/Math.max(1,n))),out=T<2.5?1:1-ease('inOut',seg(t,T-.3,T));
$('.dim').style.opacity=String(seg(t,0,.35*q)*out);const k=$('.kick');if(k){k.style.opacity=String(seg(t,.1*q,.5*q)*out);}
$$('.row,.num').forEach((e)=>{const i=+e.dataset.i,a=D.when[i]===null||D.when[i]===undefined?.25*q+i*step:Math.min(D.when[i],Math.max(0,T-1)),p=ease('out',seg(t,a,a+.5*q));e.style.opacity=String(p*out);e.style.transform='translateX('+(-1.6*(1-p))+'em)';});
$$('.join').forEach((e,j)=>{const p=seg(t,.25*q+(j+.6)*step,.25*q+(j+1)*step);e.style.opacity=String(p*out);e.style.transform='scaleY('+p+')';e.style.transformOrigin='top';});
$$('.pt').forEach((g)=>{const i=+g.dataset.i,p=ease('out',seg(t,.5+i*step,1.2+i*step)),r=$$('.row')[i].getBoundingClientRect(),to=D.at[i];const path=g.firstChild;path.setAttribute('d','M'+(r.right+14)+' '+(r.top+r.height/2)+'L'+(to[0]*innerWidth)+' '+(to[1]*innerHeight));path.setAttribute('stroke-dashoffset',String(1-p));g.style.opacity=String(seg(t,.5+i*step,.6+i*step)*out);});`,
    });
  },
};
