/**
 * Learning from the channel's own audience: a published film's retention
 * curve (YouTube Analytics, audienceWatchRatio by elapsedVideoTimeRatio) is
 * laid over its scenes, so each drop is tied to what was said and shown at
 * that moment. The lessons of the last films go to the writers and the Edit
 * Director of the next ones. Pure: the Worker fetches, this module reads.
 */
import { parseSceneLines } from "./scene-lines.mjs";

/**
 * @typedef {{ ratio: number, watch: number }} CurvePoint  ratio: 0..1 of the video; watch: segment watch ratio per view; replays may exceed 1
 * @typedef {{ scene: string, start: number, end: number, lossPct: number, perMinute: number, said: string, seen: string, trans: string, fx: string }} SceneMoment
 * @typedef {{ filmId: string, title: string, videoId: string, at: string, durationSeconds: number, at30: number | null, at60: number | null, half: number | null, end: number | null, drops: SceneMoment[], holds: SceneMoment[], samplePoints?: number, sampleCoverage?: number, sampleResolutionSeconds?: number, observedWindows?: { start:number,end:number,deltaPct:number }[], sceneClock?: string, sampleViews?: number | null, learningEligible?: boolean }} RetentionReport
 */

/**
 * The curve from a YouTube Analytics report (rows of [ratio, watch, ...]).
 * @param {{ rows?: unknown[][] }} report
 * @returns {CurvePoint[]}
 */
export function curveFromReport(report) {
  return normalizeCurve((Array.isArray(report?.rows) ? report.rows : []).map(r=>({ratio:r?.[0],watch:r?.[1]})));
}

/** Reject blanks, negatives and contradictory duplicate buckets. Do not clamp
 * replays to 100%: YouTube's audienceWatchRatio is not unique survival.
 * @param {any[]} input @returns {CurvePoint[]} */
function normalizeCurve(input) {
  const number=(/** @type {any} */ v)=>typeof v==="number" || typeof v==="string"&&v.trim()!=="" ? Number(v) : NaN;
  /** @type {Map<number,number>} */ const by=new Map();
  const bad=new Set();
  for(const p of input??[]){
    const ratio=number(p?.ratio),watch=number(p?.watch);
    if(!Number.isFinite(ratio)||!Number.isFinite(watch)||ratio<0||ratio>1||watch<0)continue;
    if(by.has(ratio)&&by.get(ratio)!==watch)bad.add(ratio);
    by.set(ratio,watch);
  }
  return [...by].filter(([r])=>!bad.has(r)).map(([ratio,watch])=>({ratio,watch})).sort((a,b)=>a.ratio-b.ratio);
}

/** YouTube returns 100 one-percent buckets. Do not invent values beyond
 * measured endpoints or interpolate across missing buckets. @param {CurvePoint[]} curve @param {number} t @param {number} duration */
export function watchingAt(curve, t, duration) {
  if (!curve.length || !(duration > 0) || !Number.isFinite(t) || t<0 || t>duration) return null;
  const x=t/duration;
  const epsilon=1e-8;
  let i=curve.findIndex(p=>p.ratio>=x-epsilon);
  if(i<0)return null;
  const b=curve[i];
  if(Math.abs(b.ratio-x)<=epsilon)return b.watch;
  if(i===0)return null;
  const a=curve[i-1];
  if(b.ratio-a.ratio>0.0100001)return null;
  return a.watch+((b.watch-a.watch)*(x-a.ratio))/(b.ratio-a.ratio);
}

/**
 * Where viewers left, scene by scene: the scenes that lost viewers fastest
 * (over twice the film's usual rate, after the first 30 s) and the scenes
 * that held them best (or brought them back).
 * @param {{ filmId: string, title?: string, videoId: string, curve: CurvePoint[], durationSeconds: number, chapters: { markdown: string }[], at?: string, sampleViews?: number | null, sceneClock?: string, learningEligible?: boolean }} o
 * @returns {RetentionReport}
 */
export function retentionReport(o) {
  const d = o.durationSeconds;
  const curve=normalizeCurve(o.curve);
  const sampleResolutionSeconds=d>0?d/100:0;
  const sampleCoverage=curve.length?curve[curve.length-1].ratio-curve[0].ratio:0;
  // A measured curve's adjacent buckets are reliable windows, not evidence
  // that a particular 2s shot caused people to leave a 30-minute film.
  const observedWindows=curve.slice(1).flatMap((b,i)=>{
    const a=curve[i];
    if(b.ratio-a.ratio>0.0100001)return [];
    return [{start:Math.round(a.ratio*d*100)/100,end:Math.round(b.ratio*d*100)/100,deltaPct:Math.round((b.watch-a.watch)*1000)/10}];
  });
  const scenes = o.chapters.flatMap((c) => parseSceneLines(c.markdown)).filter((s) => s.end > s.start && s.start < d);
  const round = (/** @type {number | null} */ v) => (v === null ? null : Math.round(v * 1000) / 10);
  /** @type {SceneMoment[]} */
  const moments = scenes.flatMap((s) => {
    const end=Math.min(s.end,d);
    // Shorter than a bucket is unresolved; require at least two distinct
    // observed boundaries in a scene, not a fraction of one interpolated dip.
    if(end-s.start<sampleResolutionSeconds||curve.filter(p=>p.ratio*d>=s.start-1e-6&&p.ratio*d<=end+1e-6).length<2)return [];
    const inside=curve.filter(p=>p.ratio*d>=s.start-1e-6&&p.ratio*d<=end+1e-6);
    if(inside.some((p,i)=>i>0&&p.ratio-inside[i-1].ratio>0.0100001))return [];
    const a = watchingAt(curve, s.start, d);
    const b = watchingAt(curve, end, d);
    if(a===null||b===null)return [];
    const loss = a - b;
    return {
      scene: s.sc, start: s.start, end, lossPct: Math.round(loss * 1000) / 10, perMinute: Math.round((loss / (end - s.start)) * 60 * 1000) / 10,
      said: s.wordless ? "(wordless)" : s.narration.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").slice(0, 140),
      seen: (s.fields.SHOTS ?? "").replace(/\s+/g, " ").slice(0, 120), trans: (s.fields.TRANS ?? "").slice(0, 40), fx: (s.fields.FX ?? "").slice(0, 60),
    };
  });
  const body = moments.filter((m) => m.start >= 30);
  const rates = body.map((m) => m.perMinute).sort((a, b) => a - b);
  const median = rates.length ? rates[Math.floor(rates.length / 2)] : 0;
  const drops = body.filter((m) => m.lossPct >= 1 && m.perMinute > Math.max(0.5, median * 2)).sort((a, b) => b.perMinute - a.perMinute).slice(0, 6);
  const holds = body.filter((m) => m.perMinute <= Math.max(0, median * 0.25)).sort((a, b) => a.perMinute - b.perMinute).slice(0, 4);
  return {
    filmId: o.filmId, title: o.title ?? "", videoId: o.videoId, at: o.at ?? new Date().toISOString(), durationSeconds: d,
    at30: round(watchingAt(curve, 30, d)), at60: round(watchingAt(curve, 60, d)), half: round(watchingAt(curve, d / 2, d)), end: round(watchingAt(curve, d * 0.98, d)),
    drops, holds, samplePoints:curve.length,sampleCoverage,sampleResolutionSeconds,observedWindows,
    sceneClock:o.sceneClock??"script-plan",sampleViews:o.sampleViews??null,learningEligible:o.learningEligible??false,
  };
}

/**
 * The channel's lessons for the next film's writers and editor: the last
 * few films, newest first, with the moments viewers left and stayed.
 * @param {RetentionReport[]} reports
 * @param {number} [films]
 */
export function lessonsText(reports, films = 5) {
  const clock = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const list = [...reports].filter(r=>[r.at30,r.at60,r.half,r.end].some(v=>typeof v==="number"&&Number.isFinite(v))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, films);
  if (!list.length) return "";
  const lines = list.flatMap((r) => [
    `"${r.title || r.filmId}": ${r.at30 ?? "?"}% watch ratio at 0:30, ${r.at60 ?? "?"}% at 1:00, ${r.half ?? "?"}% at the middle, ${r.end ?? "?"}% at the end (replays may exceed 100%; scene matches are ${r.sceneClock??"unverified"}; associations, not causes).`,
    ...(r.learningEligible!==true?["  Sample/cut not verified for learning: do not change craft from these numbers."]:[]),
    ...(r.learningEligible===true?(r.observedWindows??[]).filter(w=>w.deltaPct<=-3).sort((a,b)=>a.deltaPct-b.deltaPct).slice(0,5).map(w=>`  OBSERVED WINDOW ${clock(w.start)}–${clock(w.end)}: ${w.deltaPct} percentage points (possible skip/drop, no exact shot cause).`):[]),
    ...(r.learningEligible===true?r.drops:[]).slice(0, 4).map((m) => `  DROP during ${clock(m.start)}–${clock(m.end??m.start)} (${m.perMinute}%/min): said "${m.said}"; seen ${m.seen || "?"}${m.trans ? `; ${m.trans}` : ""}`),
    ...(r.learningEligible===true?r.holds:[]).slice(0, 2).map((m) => `  HOLD during ${clock(m.start)}–${clock(m.end??m.start)}: said "${m.said}"; seen ${m.seen || "?"}`),
  ]);
  return lines.join("\n");
}

/**
 * A YouTube video id from an id or any YouTube link.
 * @param {unknown} input
 */
export function videoIdOf(input) {
  const s = String(input ?? "").trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/live\/|\/embed\/|studio\.youtube\.com\/video\/)([A-Za-z0-9_-]{11})/.exec(s);
  return m ? m[1] : null;
}
