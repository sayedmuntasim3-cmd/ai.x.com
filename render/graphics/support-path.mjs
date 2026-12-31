import { narratedActionClauses } from "./voice-router.mjs";
import { page, esc } from "./templates.mjs";

// Link two independently recognized events only when every intervening
// sentence keeps the same referent. A topic pack cannot supply either cue.
const bridge = /^(?:that was the first break|it was small,? and invisible from the outside|(?:over the next (?:two|three|four|few) (?:days|weeks|months),? )?(?:the )?cracks (?:grew|spread|widened))[.!]$/i;
const numbers = { a:1, one:1, two:2, three:3, four:4 };

export function supportPaths(video, words, plan, room, eligible) {
  if (!words.some(w=>/\b(?:joints?|connections?)\b/i.test(w.text))) return [];
  const rows = [...narratedActionClauses(words)];
  const result = [];
  for (const [i, row] of rows.entries()) {
    const a = row.event;
    if (a?.kind !== "jointFailure" || !/^(columns|piers)$/.test(a.source)) continue;
    const match = /\b(a|one|two|three|four) (connections?|joints?) between\b/i.exec(row.text);
    if (!match) continue;
    const count = numbers[match[1].toLowerCase()];
    let j = i + 1;
    while (j < i + 5 && bridge.test(rows[j]?.text ?? "")) j++;
    const head = rows[j], tail = rows[j+1], b = tail?.event;
    if (b?.kind !== "transfer" || b.basis !== "previous subject" || b.source !== a.object ||
        b.receiver !== a.object || !/\b(?:neighbou?ring|adjacent)\b/i.test(tail.text)) continue;
    const qty = /\b(one|two|three|four) (?:joints?|connections?)\b/i.exec(head.text);
    if (!qty || numbers[qty[1].toLowerCase()] !== count) continue;
    const chain = rows.slice(i,j+2), line = chain.flatMap(r=>r.line);
    if (line.some((w,k)=>k && (w.start<=line[k-1].start || w.start-line[k-1].start>2))) continue;
    const names = ["supportPath","mechanism","voiceMechanism",a.kind,b.kind,a.object,a.source,a.receiver,b.object];
    if (names.some(k=>plan?.never?.includes(k) || (plan?.most?.[k]??Infinity) <=
      video.filter(v=>v.graphic?.template===k || v.graphic?.data?.kind===k).length)) continue;
    const first = row.line.find((w,k)=>w.text.toLowerCase()===match[1].toLowerCase() &&
      row.line[k+1]?.text.toLowerCase()===a.object)?.start;
    const last = line.at(-1).start;
    const end = Math.min(last+1, words.find(w=>w.start>last)?.start ?? Infinity);
    const loads = head.line.find(w=>/^(?:loads?|weight)$/i.test(w.text))?.start;
    if (!(first<a.at && a.at<loads && loads<b.at && b.at+.9<end && end-first<=32)) continue;
    // Two windows may be separated by real evidence or another author's
    // moment. Never stretch the old view across it or restart its animation.
    const detail = chain.slice(1,-2).find(r=>/cracks/i.test(r.text));
    const period = /next (two|three|four) (days|weeks|months)/i.exec(detail?.text ?? "");
    const inset = period ? {
      value:numbers[period[1].toLowerCase()], unit:period[2].toLowerCase(),
      at:detail.line.find(w=>w.text.toLowerCase()===period[1].toLowerCase()).start-first,
      grow:detail.line.at(-1).start-first,
      verb:detail.line.at(-1).text.toLowerCase().replace(/[.!]$/,"")
    } : null;
    const parts = [];
    for (const [index,v] of video.entries()) {
      const at = Math.max(first,v.start), until = Math.min(end,v.end);
      if (until-at<.65 || until-at>8 || v.transition) continue;
      if (!eligible(v)) {
        const m=v.moment;
        if (!inset || !v.numberDrawing || !v.still || v.eyes?.fits!==false ||
            m?.template!=="onPicture" || m.kind!=="number" || m.failed ||
            String(m.data?.number)!==String(inset.value) || m.data?.note!==inset.unit ||
            !(Math.abs(m.at-at)<=.05 && Math.abs(m.seconds-(until-at))<=.05) ||
            first+inset.at<at || first+inset.at-at>.4 || until<first+inset.grow+.7 ||
            !eligible({...v,moment:null})) continue;
      }
      parts.push({index,id:v.id,at,seconds:until-at,template:"supportPath",
        evidence:chain.map(r=>r.text).join(" "),action:"transfer",
        data:{kind:"supportPath",inset,count,source:a.source,receiver:a.receiver,joint:a.object,load:b.object,
          offset:at-first,span:end-first,failed:a.at-first,loads:loads-first,shifted:b.at-first}});
    }
    const visible = parts.reduce((sum,p)=>sum+p.seconds,0);
    const runs = [];
    for (const p of parts) {
      const prev = runs.at(-1);
      if (prev && Math.abs(prev.end-p.at)<.002) prev.end = p.at+p.seconds;
      else runs.push({start:p.at,end:p.at+p.seconds});
    }
    if (visible>room || runs.length>3 || runs.some(r=>r.end-r.start<2) ||
        !runs.some(r=>r.start<=a.at-1 && r.end>=a.at+.65) ||
        !runs.some(r=>r.start<=b.at-.35 && r.end>=b.at+.9)) continue;
    result.push(...parts);
    break; // one paired explanation per film
  }
  return result;
}

// A schematic elevation, not a reconstruction of the actual bay spacing.
// Only the spoken interfaces change state. Arrows denote redistributed
// demand, never displacement, a measured force or a second collapse.
export const SUPPORT_PATH = {
  html(d,f) {
    if (!Number.isInteger(d.count) || d.count<1 || d.count>4 ||
        !(0<d.failed && d.failed<d.loads && d.loads<d.shifted && d.shifted<d.span &&
          d.span<=32 && d.offset>=0 && d.offset<d.span)) throw Error("Invalid support sequence");
    const centres = Array.from({length:d.count},(_,i)=>800+(i-(d.count-1)/2)*220);
    const column = (x,focus) => `<g transform="translate(${x},0)">
      <path d="M-44 427H44V702H-44Z" fill="url(#concrete)"/>
      <path d="M44 427l30 -16v270l-30 21Z" fill="#405365"/>
      <path d="M-44 427h88v68l-88 -27Z" fill="#233949" opacity=".52"/>
      <path d="M-70 702H70v20H-70z" fill="#617685"/>
      <path d="M-44 697V429" stroke="#d8e1df" stroke-width="3"/>
      <g class="${focus?'original':'adjacent'}">
        <rect x="-56" y="411" width="112" height="23" rx="4" fill="currentColor"/>
        <circle r="68" cy="423" stroke="currentColor" stroke-width="4" fill="none"/>
        ${focus?'<path class="failure" d="M-19 404l38 38m0 -38l-38 38" stroke="#371915" stroke-width="10"/>':''}
      </g></g>`;
    const arrows = [-1,1].map(sign=>`<g transform="translate(800 0) scale(${sign} 1)">
      <path class="route" pathLength="1" d="M20 244 H470 Q530 244 530 304 V332" fill="none" stroke="#ffbf55" stroke-width="12" stroke-linecap="round" stroke-dasharray="1"/>
      <path class="tip" d="M509 316h42l-21 32z" fill="#ffbf55"/></g>`).join("");
    const body = `<svg viewBox="0 0 1600 900" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="back"><stop stop-color="#203f54"/><stop offset="1" stop-color="#09141f"/></radialGradient>
        <linearGradient id="concrete"><stop stop-color="#aabdc7"/><stop offset=".78" stop-color="#70899a"/><stop offset="1" stop-color="#556b80"/></linearGradient>
        <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" stroke="#bddfff" stroke-opacity=".055" fill="none"/></pattern>
      </defs>
      <rect width="1600" height="900" fill="url(#back)"/><rect width="1600" height="900" fill="url(#grid)"/>
      <g id="camera">
        <path d="M110 723H1490" stroke="#617685" stroke-width="3"/>
        <path d="M120 355l70 -37h1320l-70 37Z" fill="#becdd2"/>
        <rect x="120" y="355" width="1320" height="70" fill="url(#concrete)"/>
        <path d="M1440 355l70 -37v70l-70 37Z" fill="#405365"/>
        <path d="M120 355H1440" stroke="#e1eef0" stroke-width="4"/>
        ${[270,1330].map(x=>column(x,false)).join("")}
        ${centres.map(x=>column(x,true)).join("")}
        <g id="forces">${arrows}</g>
      </g>
      <g id="inset">
        <rect x="250" y="236" width="1100" height="440" rx="18" fill="#293f50" stroke="#7293a7" stroke-width="3"/>
        <path id="fracture" d="M270 419l122 22 106 -48 137 86 71 -19 75 63 128 -88 144 1 105 -71 170 59" stroke="#ffbc61" stroke-width="12" stroke-dasharray="1" pathLength="1" fill="none"/>
        <text x="800" y="617" text-anchor="middle" font-size="42" fill="#eef2ee" id="caption"/>
      </g>
      <text x="90" y="101" font-size="26" fill="#9ebaca" letter-spacing="4">SCHEMATIC  /  NOT TO SCALE</text>
      <text id="heading" x="88" y="174" fill="#f3f5ef" font-size="54" font-weight="700"></text>
      <text x="1510" y="100" text-anchor="end" fill="#c1d1dd" font-size="29">${esc(d.source.toUpperCase())}  /  ${esc(d.receiver.toUpperCase())}</text>
    </svg>`;
    return page({frame:{...f,seconds:d.span,clockOffset:d.offset},body,data:d,
      css:"svg{width:100%;height:100%;display:block}body{background:#09141f}",
      seek:`
        const change=ease('out',seg(t,D.failed,D.failed+.32));
        const travel=ease('inOut',seg(t,D.shifted,D.shifted+1.15));
        const push=ease('inOut',seg(t,0,D.failed+.7));
        const zoom=1+.105*push-.14*ease('inOut',seg(t,D.loads,D.shifted+1))+.025*seg(t,0,T);
        $('#camera').setAttribute('transform','translate(800 420) scale('+zoom+') translate(-800 -420)');
        $('#heading').textContent=t<D.loads ? D.count+' '+D.joint+(t>=D.failed?' failed':'') :
          D.load[0].toUpperCase()+D.load.slice(1)+(t>=D.shifted?' → adjacent '+D.joint:'');
        const inset=D.inset;
        const detail=inset && t>=inset.at && t<D.loads;
        $('#inset').style.opacity=detail?1:0;
        if(detail){
          $('#heading').textContent=inset.value+' '+inset.unit;
          $('#caption').textContent=t>=inset.grow?'Cracks '+inset.verb:'';
          $('#fracture').style.strokeDashoffset=.85*(1-ease('inOut',seg(t,inset.grow,Math.min(inset.grow+1.2,D.loads))));
        }
        $$('.original').forEach((g,i)=>{
          g.style.color=t>=D.failed?'#ff694b':'#54e3e1';
          g.style.opacity=.4+.6*seg(t,.12*i,.12*i+.5);
          g.querySelector('.failure').style.opacity=change;
          g.querySelector('circle').setAttribute('r',58+14*Math.sin(change*Math.PI));
        });
        $$('.adjacent').forEach(g=>{g.style.color='#ffbf55';g.style.opacity=travel});
        $$('.route').forEach(g=>g.style.strokeDashoffset=1-travel);
        $('#forces').style.opacity=seg(t,D.shifted,D.shifted+.15);
        $$('.tip').forEach(g=>g.style.opacity=seg(travel,.91,1));
      `});
  }
};
