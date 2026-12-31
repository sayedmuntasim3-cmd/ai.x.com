/**
 * Narration-only portrait layout planner. The input is final-film coordinates,
 * not raw stock footage coordinates. A planned match is not pixel verification.
 * Unknown/ambiguous evidence preserves the whole frame and stays unverified.
 */
const SAFE_PAD = 0.035; // Fraction of crop width on each side, in source coordinates.
const INFORMATIVE = /^(?:card|chart|map|title|text|graphic|diagram|kinetic-type|stat|quote|document)$/i;
const INFO_SUBJECT = /\b(?:chart|map|diagram|title card|graphic|document)\b/i;
/** @param {unknown} n */
const num = n => typeof n === "number" && Number.isFinite(n);
/** @param {number} v @param {number} a @param {number} b */
const clamp = (v,a,b) => Math.min(b,Math.max(a,v));
/** @param {number} n */
const rounded = n => Math.round(n*1e6)/1e6;

/**
 * For each continuous interval: crop only a uniquely covered, matched footage
 * shot with a valid fitted source ROI. Explicit full-frame request always wins.
 * @param {{span:{start:number,end:number},shots:any[],matchRows:any[],
 * source?:{width:number,height:number,sar?:string,rotation?:number},width?:number,height?:number,
 * forceFull?:boolean}} input
 */
export function planNarrationFraming({span,shots=[],matchRows=[],source,width=1080,height=1920,forceFull=false}) {
  if (!num(span?.start)||!num(span?.end)||span.end<=span.start) throw new Error("invalid Short span");
  if (!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width%2||height%2) throw new Error("invalid portrait dimensions");
  const sourceValid=Number.isInteger(source?.width)&&source.width>=2&&source.width%2===0&&Number.isInteger(source?.height)&&source.height>=2&&source.height%2===0&&source.sar==="1:1"&&(source.rotation===undefined||source.rotation===0);
  const cropPx=sourceValid?Math.floor(Math.min(source.width,source.height*width/height)/2)*2:0;
  const ratio=sourceValid?cropPx/source.width:0;
  const cropPossible=sourceValid&&cropPx>=2&&source.width/source.height>=width/height;
  const cover=(Array.isArray(shots)?shots:[]).filter(s=>num(s?.start)&&num(s?.end)&&s.end>s.start&&s.end>span.start&&s.start<span.end);
  const shotIds=new Map();
  for(const s of cover) if(typeof s.id==="string"&&s.id) shotIds.set(s.id,(shotIds.get(s.id)??0)+1);
  const rows=new Map();
  for (const r of Array.isArray(matchRows)?matchRows:[]) {
    if (typeof r?.id==="string"&&r.id) rows.set(r.id,rows.has(r.id)?null:r);
  }
  const points=[...new Set([span.start,span.end,...cover.flatMap(s=>[clamp(s.start,span.start,span.end),clamp(s.end,span.start,span.end)])])].sort((a,b)=>a-b);
  const windows=[];
  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1],covered=cover.filter(s=>s.start<b&&s.end>a);
    const s=covered.length===1?covered[0]:null;
    let mode="full",reason="unverified shot coverage",cx=null,xPx=null;
    if(forceFull) reason="explicit full-frame request";
    else if(!cropPossible) reason="source geometry unavailable or incompatible";
    else if(covered.length>1) reason="overlapping shot plan";
    else if(!s) reason="shot plan gap";
    else if(typeof s.id!=="string"||!s.id||shotIds.get(s.id)!==1) reason="missing or duplicate shot identity";
    else if(INFORMATIVE.test(String(s.type??""))||INFO_SUBJECT.test(String(s.subject??""))) reason="information distributed across frame";
    else {
      const row=rows.get(s.id);
      if(!(row?.shows===true&&row.kindFit===true&&row.held===false&&row.kindMatch==="footage")) reason="unverified footage match";
      else {
        // A stock asset box or Edit Director "focus" is not a final-film ROI.
        // Only accept the horizontal union measured/reviewed for the complete shot in final-film normalized space.
        const box=s.finalFrameBox;
        if(!num(box?.x)||!num(box?.w)||box.x<0||box.w<=0||box.x+box.w>1) reason="missing or invalid source ROI";
        else if(box.basis!=="final-film-shot-span"||!num(box.from)||!num(box.to)||box.from>s.start+1e-6||box.to<s.end-1e-6) reason="ROI coverage of complete shot unverified";
        else if(box.w>ratio*(1-2*SAFE_PAD)) reason="subject too wide for safe portrait crop";
        else {
          // Actual crop origin rounded to the chroma grid; check subject fit after rounding.
          const origin=Math.floor(clamp((box.x+box.w/2)*source.width-cropPx/2,0,source.width-cropPx)/2)*2;
          const x0=box.x*source.width,x1=(box.x+box.w)*source.width;
          if(x0<origin||x1>origin+cropPx) reason="ROI outside rounded crop";
          else { mode="crop"; xPx=origin; cx=rounded((origin+cropPx/2)/source.width); reason="matched footage with fitting planned source ROI; actual pixels unverified"; }
        }
      }
    }
    const w={start:rounded(a-span.start),end:rounded(b-span.start),mode,cx,xPx,shot:s?.id??null,reason};
    if(w.end>w.start) windows.push(w);
  }
  // The graph may be called for all-full or all-crop as well as a mixed cut.
  const crop=windows.some(w=>w.mode==="crop"),full=windows.some(w=>w.mode==="full");
  return {windows,layout:crop?(full?"mixed":"crop"):"full",width,height,seconds:rounded(span.end-span.start),cropWidth:cropPossible?cropPx:null,source:sourceValid?{width:source.width,height:source.height,sar:source.sar}:null,ready:false,basis:"planned geometry only; full-frame fallback preserves content, not a quality certificate"};
}

/**
 * Render the chosen layout before captions/hook. Only trusted numeric plan
 * values are interpolated. Graph produces [framed], with source timestamps
 * retained for downstream overlays. No audio filters or new sound.
 */
/** @param {ReturnType<typeof planNarrationFraming>} plan */
export function narrationFramingGraph(plan) {
  const {width:W,height:H,windows,layout}=plan;
  const full=(/** @type {string} */ input)=>`[${input}]split[fbg0][ffg0];[fbg0]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=28,eq=brightness=-0.2:saturation=0.85[fbg];[ffg0]scale=w='if(gte(dar,${W}/${H}),${W},max(2,trunc(${H}*dar/2)*2))':h='if(gte(dar,${W}/${H}),max(2,trunc(${W}/dar/2)*2),${H})':flags=lanczos,setsar=1[ffg];[fbg][ffg]overlay=(W-w)/2:(H-h)/2:shortest=1,setsar=1[full]`;
  if(layout==="full") return full("0:v")+";[full]null[framed]";
  const point=(/** @type {typeof windows[number]} */ w)=>w.mode==="crop"?String(w.xPx):"trunc((iw-ow)/4)*2";
  let x=point(windows.at(-1));
  for(let i=windows.length-2;i>=0;i--)x=`if(lt(t,${windows[i].end.toFixed(6)}),${point(windows[i])},${x})`;
  const crop=(/** @type {string} */ input)=>`[${input}]crop='${plan.cropWidth}:ih:${x}:0',scale=${W}:${H}:flags=lanczos,setsar=1[cropped]`;
  if(layout==="crop")return crop("0:v")+";[cropped]null[framed]";
  const when=windows.filter(w=>w.mode==="full").map(w=>`gte(t,${w.start.toFixed(6)})*lt(t,${w.end.toFixed(6)})`).join("+");
  return `[0:v]split[cropinput][fullinput];${crop("cropinput")};${full("fullinput")};[cropped][full]overlay=0:0:shortest=1:enable='${when}',setsar=1[framed]`;
}

/** What a plain picture must not carry to be shown large: words or drawings that reach across the frame. */
const ACROSS=["kinetic","counter","text","moment","highlight","docMoment","smallDocument","graphic","map","kit","figure","cinema"];
/**
 * The spans of a Short that may show the middle square of the film's picture (1080 px high) instead of the small whole frame
 * (607 px): plain footage and photographs by the FINISHED film's own plan (out/film.timeline.json, not shots.json: the final cut
 * has other shots). A card, a drawing, a document or words on the picture keep the whole frame. Neighbours join. Pure.
 * @param {any[]} video the film's final shots @param {{start:number,end:number}} span @returns {[number,number][]}
 */
export function largePictureSpans(video,span){
  /** @type {[number,number][]} */ const out=[];
  for(const s of Array.isArray(video)?video:[]){
    if(!num(s?.start)||!num(s?.end)||s.end<=span.start||s.start>=span.end)continue;
    if(s.type!=="clip"||ACROSS.some(k=>Boolean(s[k])))continue;
    const a=rounded(clamp(s.start,span.start,span.end)-span.start),b=rounded(clamp(s.end,span.start,span.end)-span.start);
    const last=out.at(-1);
    if(last&&a-last[1]<0.02)last[1]=b;else if(b>a)out.push([a,b]);
  }
  return out;
}

/**
 * The full frame over its blurred fill, with the middle square laid over it during `spans`. Graph produces [framed].
 * @param {[number,number][]} spans @param {{width?:number,height?:number}} [o]
 */
export function largePictureGraph(spans,o={}){
  const W=o.width??1080,H=o.height??1920;
  const when=spans.map(([a,b])=>`gte(t,${a.toFixed(6)})*lt(t,${b.toFixed(6)})`).join("+");
  return `[0:v]split=3[lbg0][lfg0][lsq0];[lbg0]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=28,eq=brightness=-0.2:saturation=0.85[lbg];`
    +`[lfg0]scale=${W}:-2:flags=lanczos,setsar=1[lfg];[lsq0]crop='trunc(min(iw,ih)/2)*2:trunc(min(iw,ih)/2)*2',scale=${W}:${W}:flags=lanczos,setsar=1[lsq];`
    +`[lbg][lfg]overlay=(W-w)/2:(H-h)/2:shortest=1[lfull];[lfull][lsq]overlay=0:(H-h)/2:shortest=1:enable='${when}',setsar=1[framed]`;
}
