/**
 * The three YouTube Shorts of a finished film: 30 to 55 s each, 1080×1920,
 * cut from the film's strongest moments and ready to upload.
 *
 *   node render/shorts.mjs --run <folder> --film out/film.mp4 [--kind narration|quran]
 *        [--count 3] [--out shorts] [--font <bold .ttf>]
 *
 * Which moments is decided in code (engine/src/shorts-pick.mjs) from the film's
 * own words: a sentence with a number, a name, a question or a surprise to open
 * on, a full stop to close on, no two Shorts over the same seconds, and three
 * different parts of the film. A recitation is cut from whole ayat only.
 *
 * The picture is turned upright: the full frame centred over a blurred fill
 * (a card's words are spread across the frame) or a centre crop (a filmed
 * subject is normally centred). The captions are burned in, 2 to 4 words at a
 * time, white and bold with a dark outline, the word being said lit up, in the
 * lower-middle safe area; for a recitation the Arabic ayah and its Pickthall
 * line take their place (the film's own recitation, no music). The opening two
 * seconds carry the hook line, the last two say "Full film on the channel".
 *
 * Sound is set to the platform's loudness (-14 LUFS, true peak at most -1 dB)
 * and measured, with the film renderer's own correction when one loudnorm pass
 * lands off target.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import {createHash,randomUUID} from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { toAss } from "./cuts.mjs";
import { measureShortEvidence, probeShort } from "./shorts-evidence.mjs";
import { shortStreamCoverage } from "../engine/src/shorts-score.mjs";
import { largePictureGraph, largePictureSpans, planNarrationFraming, narrationFramingGraph } from "./shorts-framing-plan.mjs";
import { inspectSourceOpening } from "./shorts-opening-audit.mjs";
import { auditReusableShortSources, validateShortsFirstNarration, validateShortsFirstVisualSpan, validateStandaloneVoiceReceipt, validateEditorialEntry, renderEditorialPicture, compileReviewedEditorial, compileStandaloneVisualCatalog, selectStandaloneVisualCandidates } from "./shorts-editorial.mjs";
import { standaloneDeliveryState, writeStandaloneDelivery } from "./shorts-standalone-delivery.mjs";
import { materializeNativeBeat } from "./shorts-native-graphics.mjs";
import { loudnessFix, measureMaster, mediaDuration, run } from "./render-film.mjs";
import { msg } from "../engine/src/messages.mjs";
import { ayahOffset, parseTanzilText } from "../engine/src/quran-meaning.mjs";
import { captionChunks, pickQuranShorts, pickVoiceShorts, shortlistVoiceOpenings, reframeMode, wordsOf, SHORT_LIMITS, VOICE_SHORT_LIMITS } from "../engine/src/shorts-pick.mjs";

/** The shape of a Short, and the two lines every one of them carries. */
export const SHORTS = Object.freeze({
  width: 1080,
  height: 1920,
  min: SHORT_LIMITS.min,
  max: SHORT_LIMITS.max,
  // BIG-11 Part 4: the hook line is on screen inside the first second (a Short is won or lost before 1 s),
  // and the closing line holds the last two.
  hookSeconds: 1,
  hookHoldSeconds: 2.4,
  outroSeconds: 2,
  outro: "Full film on the channel",
});

/** Bold faces to try, in order; the render machine installs fonts-dejavu-core. */
export const FONT_CANDIDATES = Object.freeze([
  new URL("./assets/fonts/Inter-Bold.ttf", import.meta.url).pathname,
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
  "/Library/Fonts/Arial Bold.ttf",
]);

/** @param {number} n */
const r3 = (n) => Math.round(n * 1000) / 1000;

/** The first bold font on this machine, or null. @param {string} [given] */
export function findFont(given) {
  if (given && existsSync(given)) return given;
  return FONT_CANDIDATES.find((f) => existsSync(f)) ?? null;
}

/** A path as ffmpeg's filter options want it (colons and quotes escaped). @param {string} p */
const esc = (p) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");

/**
 * Where the upright crop sits across the frame for each shot of a Short (BIG-11 Part 4: the crop follows the
 * subject, never a blind centre crop). `focus` is the Edit Director's own word for the picture; a subject box
 * (0-1, from the eyes) wins over it. Returns the crossover times (seconds into the Short) and the centre each
 * crop holds, clamped so the crop never leaves the frame.
 * @param {{ start: number, end: number, focus?: string, box?: { x: number, w: number } | null, subject?: string }[]} shots
 * @param {{ start: number, end: number }} span
 */
export function subjectTrack(shots, span) {
  /** @type {{ at: number, cx: number, why: string }[]} */
  const track = [];
  for (const s of shots ?? []) {
    if (!(s.end > span.start && s.start < span.end)) continue;
    const at = r3(Math.max(0, s.start - span.start));
    const box = s.box && Number.isFinite(s.box.x) && Number.isFinite(s.box.w) ? s.box : null;
    let cx = 0.5;
    let why = "centred: nothing in the shot says where the subject is";
    if (box) {
      cx = Math.min(0.75, Math.max(0.25, box.x + box.w / 2));
      why = `the subject box sits at ${Math.round(cx * 100)} % across the frame`;
    } else if (s.focus === "left" || s.focus === "right") {
      cx = s.focus === "left" ? 0.35 : 0.65;
      why = `the Edit Director framed the subject on the ${s.focus}`;
    }
    track.push({ at, cx: r3(cx), why });
  }
  return track.length ? track : [{ at: 0, cx: 0.5, why: "centred: the Short covers no planned shot" }];
}

/**
 * The crop's x as one ffmpeg expression over the Short's own clock: the centre holds until the next shot's own
 * start, then moves (a 0.6 s ease is left to the expression's step, which reads as a cut, exactly as the film's
 * own cut does).
 * @param {{ at: number, cx: number }[]} track @param {{ width?: number, height?: number }} [o]
 */
export function cropExpression(track, o = {}) {
  const W = o.width ?? SHORTS.width;
  const H = o.height ?? SHORTS.height;
  const left = `(iw-ow)`;
  const at = (/** @type {number} */ cx) => `(${left}*${cx.toFixed(3)})`;
  if (!track?.length) return at(0.5);
  let expr = at(track[track.length - 1].cx);
  for (let i = track.length - 2; i >= 0; i -= 1) expr = `if(lt(t,${r3(track[i + 1].at).toFixed(3)}),${at(track[i].cx)},${expr})`;
  void W; void H;
  return expr.replace(/^if\(lt\(t,0\.000\),/, "if(lt(t,0),");
}

/**
 * How much of a Short's spoken time sits under a caption (BIG-11 Part 4: coverage, measured, not assumed).
 * @param {{ start: number, end: number }[]} chunks cue times relative to the Short
 * @param {number} seconds the Short's length
 */
export function captionCoverage(chunks, seconds) {
  const total = Math.max(0.001, Number(seconds) || 0);
  const spans = (chunks ?? []).filter((c) => c.end > c.start).map((c) => [Math.max(0, c.start), Math.min(total, c.end)]).sort((a, b) => a[0] - b[0]);
  let covered = 0;
  let end = -1;
  for (const [a, b] of spans) {
    const from = Math.max(a, end);
    if (b > from) { covered += b - from; end = b; }
  }
  return { seconds: r3(covered), share: Math.round((covered / total) * 1000) / 1000, ok: covered / total >= 0.9 };
}

/**
 * Whether a Short loops: it ends on a sentence's end and on the same kind of picture it opened with, so a replay
 * does not jar (BIG-11 Part 4).
 * @param {{ start: number, end: number, opensWith?: string, closesWith?: string }} pick
 * @param {{ start: number, end: number, type?: string, subject?: string }[]} shots
 */
export function loopReport(pick, shots) {
  const cover = (shots ?? []).filter((s) => s.end > pick.start && s.start < pick.end);
  const first = cover[0];
  const last = cover[cover.length - 1];
  const closes = /[.!?…]["'”’)\]]*$/.test(String(pick.closesWith ?? "").trim());
  const sameKind = Boolean(first && last && String(first.type ?? "clip") === String(last.type ?? "clip"));
  return { ok: closes && sameKind, closes, sameKind, first: String(first?.subject ?? ""), last: String(last?.subject ?? "") };
}

/**
 * The filter for one Short: the stretch of the film (already trimmed by -ss/-t),
 * turned upright, its captions burned in, the hook on for the first second and
 * the closing line on for the last two.
 * @param {{ mode: "blurred" | "crop" | "subject", hook?: string, hookFile?: string, hookAss?: string | null, fontFile?: string | null, ass?: string | null, fontDir?: string, seconds: number, width?: number, height?: number, track?: { at: number, cx: number }[] | null, framePlan?: ReturnType<typeof planNarrationFraming> | null }} o
 */
export function shortFilter(o) {
  const W = o.width ?? SHORTS.width;
  const H = o.height ?? SHORTS.height;
  // The crop follows the subject when a track exists (BIG-11 Part 4); the centre is the fallback.
  const x = o.track?.length ? cropExpression(o.track, o) : "(iw-ow)/2";
  const large = o.framePlan?.layout === "full" ? /** @type {any} */ (o.framePlan).large : null;
  const bg = large?.length ? largePictureGraph(large, { width: W, height: H }) : o.framePlan ? narrationFramingGraph(o.framePlan) : o.mode === "crop" || o.mode === "subject"
    ? `[0:v]crop='trunc(min(ih*9/16,iw)/2)*2:ih:${x}:0',scale=${W}:${H}:flags=lanczos[fg]`
    : `[0:v]split[a][b];[a]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=28,eq=brightness=-0.2:saturation=0.85[bg];[b]scale=${W}:-2:flags=lanczos[fg]`;
  const joinUp = o.framePlan ? "[framed]setsar=1" : o.mode === "crop" || o.mode === "subject"
    ? "[fg]setsar=1"
    : "[bg][fg]overlay=(W-w)/2:(H-h)/2:shortest=1,setsar=1";
  /** @type {string[]} */
  const drawn = [];
  if (o.fontFile) {
    const font = `fontfile='${esc(o.fontFile)}'`;
    const stroke = Math.max(3, Math.round(W * 0.006));
    if (o.hookFile && !o.hookAss) {
      // The hook holds a little past its first second (the line is read, not flashed), then leaves the frame.
      drawn.push(`drawtext=${font}:textfile='${esc(o.hookFile)}':expansion=none:text_align=C:fontcolor=white:fontsize=${Math.round(W * 0.088)}:line_spacing=${Math.round(W * 0.022)}:borderw=${stroke}:bordercolor=black:box=1:boxcolor=black@0.35:boxborderw=${Math.round(W * 0.025)}:x=(w-text_w)/2:y=h*0.1:alpha='min(1,t/0.25)*min(1,max(0,(${SHORTS.hookHoldSeconds}-t)/0.35))':enable='lt(t,${SHORTS.hookHoldSeconds})'`);
    }
    // The closing line sits in the middle of the frame, clear of the caption band and of the platform's own buttons.
    drawn.push(`drawtext=${font}:text='${SHORTS.outro.replace(/'/g, "\\'")}':expansion=none:fontcolor=white:fontsize=${Math.round(W * 0.058)}:borderw=${Math.max(2, stroke - 1)}:bordercolor=black:box=1:boxcolor=black@0.55:boxborderw=${Math.round(W * 0.02)}:x=(w-text_w)/2:y=h*0.42:enable='gte(t,${r3(Math.max(0, o.seconds - SHORTS.outroSeconds))})'`);
  }
  // Narration hooks use the same libass text rasterizer as captions. Passing
  // a physical newline through drawtext showed NO GLYPH markers on real cuts.
  const openingSub = o.hookAss ? `,subtitles='${esc(o.hookAss)}'${o.fontDir ? `:fontsdir='${esc(o.fontDir)}'` : ""}` : "";
  const subs = o.ass ? `,subtitles='${esc(o.ass)}'${o.fontDir ? `:fontsdir='${esc(o.fontDir)}'` : ""}` : "";
  const tail = `${drawn.length ? "," + drawn.join(",") : ""}${openingSub}${subs},format=yuv420p[v]`;
  return `${bg};${joinUp}${tail}`;
}

/**
 * ffmpeg arguments for one Short. The picture comes from the film itself, so no
 * frame is invented; the sound keeps the film's own mix, set to platform level.
 * @param {{ film: string, start: number, end: number, out: string, filter: string, ffmpeg?: string }} o
 */
export function shortArgs(o) {
  const seconds = r3(o.end - o.start);
  return [
    "-v", "error", "-y",
    "-ss", o.start.toFixed(3), "-t", seconds.toFixed(3), "-i", o.film,
    "-filter_complex", o.filter,
    "-map", "[v]", "-map", "0:a?",
    "-af", "loudnorm=I=-14:TP=-1:LRA=15",
    "-t", seconds.toFixed(3),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-maxrate", "9000k", "-bufsize", "18000k",
    "-pix_fmt", "yuv420p", "-r", "30",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
    "-movflags", "+faststart", o.out,
  ];
}

/** @typedef {{ start: number, end: number, text: string, words: { text: string, start: number, end: number }[] }} Caption */

/**
 * The caption file of a spoken Short: the chunks of 2 to 4 words in the film's
 * own words, moved to start at zero, the word being said highlighted.
 * @param {{ text: string, start: number, end: number }[]} words words of the film inside the Short
 * @param {{ start: number, width?: number, height?: number, font?: string }} o
 */
export function captionsAss(words, o) {
  const W = o.width ?? SHORTS.width;
  const H = o.height ?? SHORTS.height;
  const shifted = words.map((w) => ({ text: w.text, start: r3(Math.max(0, w.start - o.start)), end: r3(Math.max(0, w.end - o.start)) }));
  const chunks = captionChunks(shifted);
  const ass = toAss(chunks, { width: W, height: H, font: o.font ?? "Inter", size: Math.round(W * 0.072), marginV: Math.round(H * 0.26) });
  // Only narration Short Cap style: leave room for the app's right rail and outline.
  return ass.replace(/^Style: Cap,.*$/m, (line) => {
    const fields = line.split(",");
    fields[19] = String(Math.round(W * .08));
    fields[20] = String(Math.ceil(W * .12) + Math.max(2, Math.round(W * .072 / 14)) + 4);
    return fields.join(",");
  });
}

/** @param {number} n */
const arabicNumber = (n) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

/** @param {number} t */
const assTime = (t) => {
  const cs = Math.max(0, Math.round(t * 100));
  return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, "0")}:${String(Math.floor(cs / 100) % 60).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
};

/** @param {string} s */
const assText = (s) => String(s).replace(/[{}]/g, "").replace(/\r?\n/g, "\\N");

/**
 * Narration hook as one ASS event. Let libass wrap text to the safe margins;
 * never put a literal line break into drawtext. This is separate from Cap
 * word events so caption audit remains unchanged.
 * @param {string} hook
 * @param {{width?:number,height?:number,font?:string,seconds?:number,topic?:string}} [o]
 */
export function narrationHookAss(hook,o={}) {
  const W=o.width??SHORTS.width,H=o.height??SHORTS.height;
  const size=Math.round(W*.078),outline=Math.max(2,Math.round(W*.006));
  const margin=Math.ceil(W*.12)+outline+4;
  const text=String(hook).replace(/[{}]/g,"").replace(/\\/g,"/").replace(/[\r\n\t]+/g," ").trim();
  const duration=Math.min(SHORTS.hookHoldSeconds,o.seconds??SHORTS.hookHoldSeconds);
  const topic=typeof o.topic==="string"&&o.topic.trim().length<=40?o.topic.replace(/[{}]/g,"").replace(/\\/g,"/").replace(/[\r\n\t]+/g," ").trim():"";
  return [
    "[Script Info]","ScriptType: v4.00+",`PlayResX: ${W}`,`PlayResY: ${H}`,"WrapStyle: 0","ScaledBorderAndShadow: yes","",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Hook,${o.font??"Inter"},${size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,${outline},2,8,${margin},${margin},${Math.round(H*.1)},1`,
    ...(topic?[`Style: Topic,${o.font??"Inter"},${Math.round(W*.035)},&H00E0D3A1,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,${Math.max(2,Math.round(outline*.6))},1,8,${margin},${margin},${Math.round(H*.048)},1`]:[]),
    "","[Events]","Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...(text&&duration>0?[`Dialogue: 0,0:00:00.00,${assTime(duration)},Hook,,0,0,0,,{\\fad(0,250)}${text}`]:[]),
    ...(topic&&duration>0?[`Dialogue: 0,0:00:00.00,${assTime(duration)},Topic,,0,0,0,,{\\fad(0,250)}${topic}`]:[]),""
  ].join("\n");
}

/**
 * The text of a recitation Short: the Arabic ayah (Tanzil Uthmani, verbatim,
 * never retyped) while it is recited, and Pickthall's English line under it —
 * never word captions, because the words of the Quran are not chopped up.
 * @param {{ surah: number, ayah: number, start: number, end: number, arabic: string, english: string }[]} scenes times relative to the Short
 * @param {{ width?: number, height?: number }} [o]
 */
export function quranAss(scenes, o = {}) {
  const W = o.width ?? SHORTS.width;
  const H = o.height ?? SHORTS.height;
  const arabicSize = Math.round(W * 0.078);
  const englishSize = Math.round(W * 0.04);
  const lines = [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${W}`, `PlayResY: ${H}`, "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Ayah,Amiri Quran,${arabicSize},&H00F0ECE4,&H00F0ECE4,&H30000000,&H60000000,0,0,0,0,100,100,0,0,1,${(arabicSize / 30).toFixed(1)},${(arabicSize / 24).toFixed(1)},2,${Math.round(W * 0.07)},${Math.round(W * 0.07)},${Math.round(H * 0.34)},-1`,
    `Style: Meaning,Inter,${englishSize},&H00EDE7DB,&H00EDE7DB,&H40000000,&H50000000,-1,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(englishSize / 14))},1,2,${Math.round(W * 0.08)},${Math.round(W * 0.08)},${Math.round(H * 0.23)},1`,
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  for (const s of scenes) {
    if (!(s.end > s.start)) continue;
    // The Arabic is the Tanzil text as shipped, with the ayah's own number in ornate brackets.
    lines.push(`Dialogue: 0,${assTime(s.start)},${assTime(s.end)},Ayah,,0,0,0,,{\\fad(260,260)}${assText(`${s.arabic} \uFD3F${arabicNumber(s.ayah)}\uFD3E`)}`);
    if (s.english) lines.push(`Dialogue: 0,${assTime(s.start + 0.12)},${assTime(Math.max(s.start + 0.4, s.end - 0.05))},Meaning,,0,0,0,,{\\fad(260,260)}${assText(s.english)}`);
  }
  return lines.join("\n") + "\n";
}

/**
 * A successful FFmpeg invocation is not proof the video spans the requested
 * cut (an actual replay produced 92 picture frames with 57s of audio).
 * @param {string} file
 * @param {number} seconds
 * @param {boolean} [requireAudio]
 */
export async function assertNarrationShortStreams(file,seconds,requireAudio=false) {
  const coverage=shortStreamCoverage(await probeShort(file),seconds);
  if(coverage.containerOk!==true||coverage.videoOk!==true||(requireAudio||coverage.hasAudio===true)&&coverage.audioOk!==true) {
    throw new Error(`Short stream coverage incomplete: requested ${seconds}s, video ${coverage.videoSeconds??"unknown"}s / frame-derived ${coverage.videoFrameSeconds??"unknown"}s, audio ${coverage.audioSeconds??"unknown"}s`);
  }
  return coverage;
}

/** Extract one exact decoded portrait frame. A zero-frame ffmpeg success
 * cannot accidentally certify a previous run's cover. Replace only after
 * the new JPEG is measured and hashed.
 * @param {{video:string,coverFile:string,frame:number,ffmpeg?:string}} o
 */
export async function extractShortCover(o){
  if(!Number.isInteger(o.frame)||o.frame<0||o.frame>=30)throw Error("reviewed cover frame outside first second");
  const temp=join(dirname(o.coverFile),`.short-cover-${randomUUID()}.jpg`);
  await run(o.ffmpeg??"ffmpeg",["-v","error","-n","-i",o.video,"-an","-vf",`select=eq(n\\,${o.frame})`,"-frames:v","1","-q:v","3",temp]);
  const v=JSON.parse(await run("ffprobe",["-v","error","-select_streams","v:0","-show_entries","stream=width,height","-of","json",temp])).streams?.[0];
  if(v?.width!==SHORTS.width||v?.height!==SHORTS.height)throw Error("cover geometry mismatch");
  const sha256=createHash("sha256").update(readFileSync(temp)).digest("hex");
  renameSync(temp,o.coverFile);
  return {frame:o.frame,seconds:o.frame/30,width:v.width,height:v.height,sha256,basis:"exact rendered Short frame; audience and UI review still required"};
}

/**
 * Render one Short from an explicit stretch of the film (the picker hands the
 * times in; a test can hand any stretch, so a 10 s one is renderable).
 * @param {{
 *   film: string, start: number, end: number, out: string, id?: string,
 *   hook?: string, mode?: "blurred" | "crop" | "subject", ass?: string | null, workDir?: string,
 *   fontFile?: string | null, fontDir?: string, ffmpeg?: string, log?: (l: string) => void,
 *   track?: { at: number, cx: number }[] | null, shots?: any[], includeMasterEvidence?: boolean, requireAudio?:boolean, framePlan?: ReturnType<typeof planNarrationFraming> | null, editorialPlan?:any
 * }} o
 */
export async function renderShort(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const id = o.id ?? "short-1";
  const seconds = r3(o.end - o.start);
  const workDir = o.workDir ?? dirname(o.out);
  mkdirSync(workDir, { recursive: true });
  mkdirSync(dirname(o.out), { recursive: true });
  const hookFile = join(workDir, `${id}.hook.txt`);
  if (o.hook && (o.fontFile || o.framePlan)) writeFileSync(hookFile, wrap(o.hook, 18).join("\n"));
  const reviewedPackaging=o.editorialPlan?.packaging?.status==="source-bound-review"?o.editorialPlan.packaging:null;
  const hookAss = o.hook && (!o.editorialPlan?.embeddedHook||reviewedPackaging) && (o.framePlan || o.editorialPlan) ? join(workDir, `${id}.hook.ass`) : null;
  if (hookAss) writeFileSync(hookAss, narrationHookAss(reviewedPackaging?reviewedPackaging.phrase:o.editorialPlan?.embeddedHook?"":o.hook??"", { font: o.fontFile && /Inter/i.test(o.fontFile) ? "Inter" : "DejaVu Sans", seconds,topic:reviewedPackaging?.topic }));
  // The upright crop follows the subject of each shot inside the Short (BIG-11 Part 4).
  const track = o.framePlan ? null : o.track ?? (o.shots?.length ? subjectTrack(o.shots, { start: o.start, end: o.end }) : null);
  const filter = shortFilter({
    mode: o.mode ?? "crop",
    hook: o.hook,
    hookFile: o.hook && o.fontFile ? hookFile : undefined, hookAss,
    fontFile: o.fontFile ?? null,
    ass: o.ass ?? null,
    fontDir: o.fontDir,
    seconds,
    track, framePlan: o.framePlan,
  });
  /** @type {string[]} */
  const warnings = [];
  if(o.editorialPlan){
    // The clean portrait montage is already framed. Take ONLY the existing
    // source film's audio at the exact same span; never play candidate clips' audio.
    const picture=await renderEditorialPicture(o.editorialPlan,{workDir:join(workDir,id+"-editorial"),fontFile:o.fontFile,ffmpeg});
    const subs=(hookAss? ",subtitles='"+esc(hookAss)+"'":"")+(o.ass? ",subtitles='"+esc(o.ass)+"'":"");
    await run(ffmpeg,["-v","error","-y","-i",picture,"-ss",o.start.toFixed(3),"-i",o.film,
      "-map","0:v:0","-map",o.requireAudio?"1:a:0":"1:a?","-t",seconds.toFixed(3),"-vf","setsar=1"+subs+",format=yuv420p",
      "-c:v","libx264","-preset","veryfast","-crf","20","-r","30","-c:a","aac","-b:a","192k","-movflags","+faststart",o.out+".part.mp4"]);
  } else try {
    await run(ffmpeg, shortArgs({ film: o.film, start: o.start, end: o.end, out: o.out + ".part.mp4", filter, ffmpeg }));
  } catch (error) {
    // An ffmpeg built without libfreetype cannot draw text: the Short still goes out with its burned-in captions and
    // says so, rather than being lost. (A build without libass loses the captions too, and the Short is reported failed.)
    if (!/drawtext/i.test(String(error))) throw error;
    warnings.push(hookAss ? "this ffmpeg cannot draw text: closing line is missing; the ASS hook remains" : "this ffmpeg cannot draw text: the hook line and the closing line are missing");
    o.log?.(msg("shorts.noFont").en);
    const plain = shortFilter({ mode: o.mode ?? "crop", ass: o.ass ?? null, fontDir: o.fontDir, seconds, track, framePlan: o.framePlan, hookAss });
    await run(ffmpeg, shortArgs({ film: o.film, start: o.start, end: o.end, out: o.out + ".part.mp4", filter: plain, ffmpeg }));
  }
  if(o.framePlan||o.editorialPlan) await assertNarrationShortStreams(o.out + ".part.mp4",seconds,o.requireAudio);
  renameSync(o.out + ".part.mp4", o.out);
  // Measured, not assumed: one loudnorm pass can land off target, so the same exact gain step the film renderer
  // uses is applied (picture copied), and the Short is measured again.
  /** @type {Awaited<ReturnType<typeof measureMaster>> | null} */
  let master = null;
  let meterFailed = false;
  try {
    master = await measureMaster(o.out, ffmpeg);
    for (let pass = 1; pass <= 3; pass += 1) {
      const fix = loudnessFix(master);
      if (!fix) break;
      await run(ffmpeg, ["-v", "error", "-y", "-i", o.out, "-map", "0", "-c:v", "copy", "-af", fix.af, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", o.out + ".gain.mp4"]);
      renameSync(o.out + ".gain.mp4", o.out);
      master = await measureMaster(o.out, ffmpeg);
      o.log?.(`${id}: loudness pass ${pass} moved ${fix.gain > 0 ? "+" : ""}${fix.gain} dB to ${master.integratedLufs} LUFS (target -14)`);
    }
  } catch (error) {
    meterFailed = true;
    o.log?.(msg("shorts.unmeasured", { id, why: error instanceof Error ? error.message.split("\n")[0] : String(error) }).en);
  }
  if(o.framePlan||o.editorialPlan) await assertNarrationShortStreams(o.out,seconds,o.requireAudio);
  const measured = r3(await mediaDuration(o.out).catch(() => seconds));
  let coverProof=null;
  if(reviewedPackaging){
    try{
      coverProof=await extractShortCover({video:o.out,coverFile:join(workDir,`${id}.cover.jpg`),frame:reviewedPackaging.coverFrame,ffmpeg});
    }catch{warnings.push("Reviewed cover extraction unavailable");}
  }
  return {
    id,
    file: o.out,
    start: r3(o.start),
    end: r3(o.end),
    seconds: measured,
    width: SHORTS.width,
    height: SHORTS.height,
    lufs: master?.integratedLufs ?? null,
    peak: master?.truePeakDbtp ?? null,
    hook: o.hook ?? "",
    mode: o.editorialPlan?"editorial-reviewed":o.mode ?? "crop",
    ...(track ? { track } : {}),
    ...(o.editorialPlan ? { editorial:{basis:o.editorialPlan.basis,topic:o.editorialPlan.topic,packaging:o.editorialPlan.packaging??null,rights:o.editorialPlan.rights??null,coverProof,presentation:o.editorialPlan.presentation,sourceMotionShare:o.editorialPlan.sourceMotionShare,embeddedHook:o.editorialPlan.embeddedHook,ready:false,beats:o.editorialPlan.beats.map(({file,...b})=>b)} } : o.framePlan ? { framingPlan: o.framePlan } : {}),
    warnings,
    ...(o.includeMasterEvidence ? { masterEvidence: meterFailed ? null : master } : {}),
  };
}

/** @param {string} text @param {number} n */
function wrap(text, n) {
  /** @type {string[]} */
  const lines = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + " " + w).length > n) { lines.push(line); line = w; } else line = line ? line + " " + w : w;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/** @param {string} film */
export async function probeNarrationSource(film) {
  try {
    const info = JSON.parse(await run("ffprobe", ["-v","error","-show_entries","stream=codec_type,width,height,sample_aspect_ratio,duration,nb_frames,avg_frame_rate:stream_side_data=rotation:stream_tags=rotate","-of","json",film]));
    const v = info.streams?.find((/** @type {any} */ x)=>x.codec_type==="video");
    const a = info.streams?.find((/** @type {any} */ x)=>x.codec_type==="audio");
    if (!v) return undefined;
    const rotation = Number(v.side_data_list?.find((/** @type {any} */ x) => x.rotation !== undefined)?.rotation ?? v.tags?.rotate ?? 0);
    const videoSeconds=Number(v.duration);
    return {width: v.width, height: v.height, sar: v.sample_aspect_ratio, rotation, hasAudio:Boolean(a), videoSeconds:Number.isFinite(videoSeconds)&&videoSeconds>0?videoSeconds:undefined};
  } catch { return undefined; }
}

/** @param {string} file */
async function readJson(file) {
  try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; }
}

/**
 * The whole pass over one run folder: pick the Shorts, render each, write
 * shorts.json. A Short that fails is reported and skipped; the film is never
 * touched, and the other Shorts still render.
 * @param {{ run: string, film: string, out?: string, kind?: "narration" | "quran", count?: number, font?: string,
 *          ffmpeg?: string, log?: (l: string) => void, shorts?: { start: number, end: number, id: string, hook?: string, mode?: "blurred" | "crop" | "subject" }[] }} o
 */
export async function shortsFromRun(o) {
  const runDir=resolve(o.run),outDir=resolve(o.out??"shorts");
  const understanding=await readJson(join(runDir,"understanding.json"));
  const kind=o.kind??(understanding?.quranPlan?"quran":"narration");
  const standaloneIntent=kind==="narration"&&(existsSync(join(runDir,"shorts-first-brief.json"))||existsSync(join(runDir,"shorts-first-visual-catalog.json"))||existsSync(join(runDir,"shorts-first-visual-candidates.json")));
  if(!standaloneIntent)return renderShortsFromRun(o);
  standaloneDeliveryState(outDir,"rendering");
  try{
    const report=await renderShortsFromRun(o);
    await writeStandaloneDelivery(outDir,report,await readJson(join(runDir,"words.json")));
    return report;
  }catch(error){
    standaloneDeliveryState(outDir,"render-failed");throw error;
  }
}

/** @param {Parameters<typeof shortsFromRun>[0]} o */
async function renderShortsFromRun(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const log = o.log ?? (() => {});
  const runDir = resolve(o.run);
  const film = resolve(o.film);
  const outDir = resolve(o.out ?? "shorts");
  const fontFile = findFont(o.font);
  if (!fontFile) log(msg("shorts.noFont").en);
  const fontDir = fontFile ? dirname(fontFile) : undefined;
  const fontName = fontFile && /Inter/i.test(fontFile) ? "Inter" : "DejaVu Sans";
  const understanding = await readJson(join(runDir, "understanding.json"));
  const kind = o.kind ?? (understanding?.quranPlan ? "quran" : "narration");
  const containerDuration = r3(await mediaDuration(film).catch(() => 0));
  const shots = (await readJson(join(runDir, "shots.json")))?.shots ?? [];
  const matchRows = kind === "narration" ? (await readJson(join(runDir, "match-score.json")))?.rows ?? [] : [];
  const mediaEvidence = kind === "narration" ? (await readJson(join(runDir, "media-evidence.json")))?.shots ?? [] : [];
  // The finished film's own shots, beside the film: which seconds are a plain picture and may be shown large.
  const finalShots = kind === "narration" ? (await readJson(film.replace(/\.mp4$/i, "") + ".timeline.json"))?.video ?? [] : [];
  // Inspect this actual final video, never use dimensions of the uncut asset.
  const source = kind === "narration" ? await probeNarrationSource(film) : undefined;
  let total = kind === "narration" && source?.videoSeconds ? r3(Math.min(containerDuration || source.videoSeconds,source.videoSeconds)) : containerDuration;
  if(kind==="narration"&&source?.videoSeconds&&containerDuration-source.videoSeconds>.15) log(`source picture ends at ${source.videoSeconds.toFixed(3)}s, container ${containerDuration.toFixed(3)}s; selection capped to existing picture`);

  /** @type {{ id: string, start: number, end: number, hook?: string, surah?: number, fromAyah?: number, toAyah?: number }[]} */
  let picks = [];
  /** @type {any[]} */
  let quranScenes = [];
  /** @type {any[]} */
  let filmWords = [];
  const rawWords = kind === "narration" ? await readJson(join(runDir, "words.json")) : null;
  if (kind === "narration") filmWords = wordsOf(rawWords ?? []);
  const editorialFile=join(runDir,"shorts-editorial.json");
  const reviewedTimelineFile=join(runDir,"shorts-reviewed-visuals.json");
  const explicitEditorial=kind==="narration"&&existsSync(editorialFile);
  const hasReviewedTimeline=kind==="narration"&&existsSync(reviewedTimelineFile);
  const catalogFile=join(runDir,"shorts-first-visual-catalog.json");
  const candidateFile=join(runDir,"shorts-first-visual-candidates.json");
  const hasCandidateCatalog=kind==="narration"&&existsSync(candidateFile);
  const hasStandaloneCatalog=kind==="narration"&&(existsSync(catalogFile)||hasCandidateCatalog);
  const standaloneFile=join(runDir,"shorts-first-brief.json");
  const standalone=kind==="narration"&&existsSync(standaloneFile);
  let standaloneProof=null,compiledStandaloneCatalog=null;
  if(standalone){
    try{
      standaloneProof=validateShortsFirstNarration(await readJson(standaloneFile),rawWords);
      if(!hasReviewedTimeline&&!explicitEditorial&&!hasStandaloneCatalog)throw Error("standalone Shorts-first requires exact reviewed portrait visual coverage");
      if(hasStandaloneCatalog&&(hasReviewedTimeline||explicitEditorial||hasCandidateCatalog&&existsSync(catalogFile)))throw Error("standalone visual catalog conflicts with another visual manifest");
      const voice=await validateStandaloneVoiceReceipt(await readJson(join(runDir,"shorts-first-voice-receipt.json")),{audioFile:film,wordsFile:join(runDir,"words.json")});
      if(voice.audioSeconds<standaloneProof.end-.04)throw Error("standalone existing voice ends before the measured narration");
      standaloneProof={...standaloneProof,voice};total=voice.audioSeconds;
      if(hasCandidateCatalog){
        const choices=await selectStandaloneVisualCandidates(await readJson(candidateFile),standaloneProof,rawWords,{assetRoot:join(runDir,"shorts-assets")});
        compiledStandaloneCatalog=compileStandaloneVisualCatalog(choices.catalog,standaloneProof,rawWords);
        mkdirSync(outDir,{recursive:true});
        writeFileSync(join(outDir,"shorts-candidate-selection.json"),JSON.stringify({selection:choices.selection,basis:choices.basis,ready:false},null,2));
      }else if(hasStandaloneCatalog)compiledStandaloneCatalog=compileStandaloneVisualCatalog(await readJson(catalogFile),standaloneProof,rawWords);
    }catch(error){
      mkdirSync(outDir,{recursive:true});const r={film,kind,count:0,shorts:[],ready:false,standalone:true,reason:error instanceof Error?error.message:"standalone narration review needed"};writeFileSync(join(outDir,"shorts.json"),JSON.stringify(r,null,2));return r;
    }
  }
  if(hasStandaloneCatalog&&!standalone){mkdirSync(outDir,{recursive:true});const report={film,kind,count:0,shorts:[],ready:false,reason:"standalone visual catalog requires a measured standalone brief"};writeFileSync(join(outDir,"shorts.json"),JSON.stringify(report,null,2));return report;}
  const editorialManifest=compiledStandaloneCatalog??(explicitEditorial?await readJson(editorialFile):hasReviewedTimeline?compileReviewedEditorial(await readJson(reviewedTimelineFile),rawWords,{count:o.count,duration:total||Infinity}):undefined);
  const hasEditorial=editorialManifest!==undefined;
  if(hasReviewedTimeline&&!explicitEditorial&&editorialManifest?.entries?.length===0){
    mkdirSync(outDir,{recursive:true});const report={film,kind,count:0,shorts:[],out:outDir,reason:"No complete premium candidate in reviewed full-screen source timeline"};
    writeFileSync(join(outDir,"shorts.json"),JSON.stringify(report,null,1));return report;
  }
  if(hasEditorial){
    if(!editorialManifest||editorialManifest.version!==1||!Array.isArray(editorialManifest.entries)||editorialManifest.entries.length<1||editorialManifest.entries.length>3)throw Error("invalid reviewed Shorts editorial manifest");
    const entries=editorialManifest.entries;
    if(entries.some(p=>!p||!/^short-[123]$/.test(p.id)||!Number.isFinite(p.start)||!Number.isFinite(p.end)||p.start<0||p.end<=p.start||!Array.isArray(p.beats)))throw Error("invalid reviewed Shorts editorial entry");
    if(new Set(entries.map(p=>p.id)).size!==entries.length||entries.some((p,i)=>entries.slice(0,i).some(q=>p.start<q.end&&q.start<p.end)))throw Error("reviewed Shorts editorial spans overlap or repeat");
    if(standaloneProof)validateShortsFirstVisualSpan(standaloneProof,entries);
    picks=entries.map(p=>({id:p.id,start:p.start,end:p.end,hook:p.hook,editorial:p}));
  } else if (o.shorts?.length) picks = o.shorts.map((s) => ({ ...s }));
  else if (kind === "quran") {
    const scenes = (understanding?.quranPlan?.scenes ?? []).filter((/** @type {any} */ s) => s.kind === "ayah");
    const location = {
      ayat: scenes.map((/** @type {any} */ s) => ({
        surah: Number(s.surah), ayah: Number(s.ayah),
        start: Number(s.spokenStart ?? s.start), end: Number(s.spokenEnd ?? s.end),
        sure: s.endSure !== false,
      })).filter((/** @type {any} */ a) => Number.isFinite(a.start) && Number.isFinite(a.end) && a.end > a.start),
    };
    picks = pickQuranShorts(location, total || (location.ayat.at(-1)?.end ?? 0), { count: o.count });
    quranScenes = scenes;
  } else {
    const opts={count:o.count,duration:total,shots,matchRows};
    const shortlist=shortlistVoiceOpenings(filmWords,opts);
    const finalTimeline=await readJson(film.replace(/\.mp4$/i,".timeline.json")) ?? await readJson(join(runDir,"final-timeline.json"));
    const openingChecks=shortlist.map(c=>inspectSourceOpening({film,start:c.start,ffmpeg,timeline:finalTimeline}));
    mkdirSync(outDir,{recursive:true});
    writeFileSync(join(outDir,"opening-audit.json"),JSON.stringify({basis:"actual first-second source motion, joined timeline and OCR-density proxies, not semantic proof",timelineAvailable:Boolean(finalTimeline?.video?.length),checks:openingChecks},null,2));
    log(`source opening shortlist: ${openingChecks.filter(c=>c.status==="candidate").length} candidates, ${openingChecks.filter(c=>c.status==="reject").length} rejected, ${openingChecks.filter(c=>c.status==="unknown").length} unknown`);
    picks = pickVoiceShorts(filmWords,{...opts,openingChecks});
  }
  if (!picks.length) {
    log(msg("shorts.none", kind === "quran" ? { min: SHORTS.min, max: SHORTS.max } : { min: VOICE_SHORT_LIMITS.min, max: VOICE_SHORT_LIMITS.max }).en);
    if(kind==="narration"){
      const report={film,kind,at:new Date().toISOString(),width:SHORTS.width,height:SHORTS.height,limits:{min:VOICE_SHORT_LIMITS.min,max:VOICE_SHORT_LIMITS.max},count:0,shorts:[],out:outDir};
      mkdirSync(outDir,{recursive:true});writeFileSync(join(outDir,"shorts.json"),JSON.stringify(report,null,1));
      return report;
    }
    return { film, kind, shorts: [], out: outDir };
  }
  log(msg("shorts.picked", { count: picks.length, list: picks.map((p) => `${p.id} ${p.start.toFixed(1)}–${p.end.toFixed(1)} s`).join(", ") }).en);
  if(kind==="narration"){
    mkdirSync(outDir,{recursive:true});
    try {writeFileSync(join(outDir,"source-reuse-audit.json"),JSON.stringify({ready:false,shorts:picks.map(p=>({id:p.id,...auditReusableShortSources({start:p.start,end:p.end,shots,matchRows,mediaEvidence})}))},null,2));}
    catch{log("source reuse audit unavailable; no release proof");}
  }

  // The Quran's own text, verbatim, straight from the shipped files.
  /** @type {string[] | null} */ let arabic = null;
  /** @type {string[] | null} */ let english = null;
  if (kind === "quran") {
    const data = new URL("../engine/data/quran/", import.meta.url);
    arabic = parseTanzilText(readFileSync(new URL("tanzil-quran-uthmani-1.1.txt", data), "utf8")).ayat;
    /** @type {{ ayat: string[] }} */
    const pickthall = JSON.parse(readFileSync(new URL("pickthall-1930.json", data), "utf8"));
    english = pickthall.ayat;
  }

  /** @type {any[]} */
  const made = [];
  for (const p of picks) {
    const id = p.id;
    const start = r3(p.start);
    const end = r3(p.end);
    const seconds = r3(end - start);
    if (kind === "narration" && (!Number.isFinite(start) || !Number.isFinite(end) || seconds <= 0)) {
      made.push({id, start, end, seconds, failed: "invalid Short span"});
      continue;
    }
    if(kind==="narration" && !standalone && source?.videoSeconds && end>source.videoSeconds+.15) {
      made.push({id,start,end,seconds,failed:"requested span extends beyond source video"});
      continue;
    }
    const covered = shots.filter((/** @type {any} */ s) => s.end > start && s.start < end);
    // A filmed subject: the upright crop follows it (BIG-11 Part 4), never a blind centre crop. A card (words, a
    // map) still keeps its whole frame over the blurred fill, because its information is spread across the frame.
    const framePlan = kind === "narration" && !p.editorial ? planNarrationFraming({
      span: { start, end }, shots: covered, matchRows, source, forceFull: p.mode === "blurred",
    }) : null;
    if (framePlan?.layout === "full" && framePlan.source && p.mode !== "blurred") Object.assign(framePlan, { large: largePictureSpans(finalShots, { start, end }) });
    const asked = p.mode ?? reframeMode(covered);
    const follows = asked === "crop" && covered.some((/** @type {any} */ s) => s.focus || s.box);
    const mode = framePlan ? (framePlan.layout === "full" ? "blurred" : "subject") : asked === "crop" && follows ? "subject" : asked;
    const track = !framePlan && mode === "subject" ? subjectTrack(covered, { start, end }) : null;
    const hook = p.hook ?? "";
    /** @type {ReturnType<typeof captionCoverage> | null} */
    let captions = null;
    try {
      let ass = null;
      if (kind === "quran") {
        const inside = quranScenes
          .map((/** @type {any} */ s) => ({
            surah: Number(s.surah), ayah: Number(s.ayah),
            start: Math.max(0, Number(s.spokenStart ?? s.start) - start),
            end: Math.min(seconds, Number(s.spokenEnd ?? s.end) - start),
          }))
          .filter((/** @type {any} */ s) => s.end > s.start)
          .map((/** @type {any} */ s) => {
            // Read from the shipped text by surah and ayah: the sacred words are never retyped.
            const k = ayahOffset(s.surah, s.ayah);
            return { ...s, arabic: k >= 0 ? String(arabic?.[k] ?? "") : "", english: k >= 0 ? String(english?.[k] ?? "") : "" };
          })
          .filter((/** @type {any} */ s) => s.arabic);
        ass = join(outDir, `${id}.ass`);
        mkdirSync(outDir, { recursive: true });
        writeFileSync(ass, quranAss(inside, { width: SHORTS.width, height: SHORTS.height }));
      } else {
        ass = join(outDir, `${id}.ass`);
        mkdirSync(outDir, { recursive: true });
        const inside = filmWords.filter((w) => w.end > start && w.start < end);
        writeFileSync(ass, captionsAss(inside, { start, width: SHORTS.width, height: SHORTS.height, font: fontName }));
        // Measured, not assumed: how much of the Short's own seconds sit under a burned-in caption.
        const shifted = inside.map((w) => ({ ...w, start: r3(Math.max(0, w.start - start)), end: r3(Math.max(0, w.end - start)) }));
        captions = captionCoverage(captionChunks(shifted), seconds);
      }
      let editorialPlan=null;
      if(p.editorial){
        if(rawWords?.estimated!==false)throw Error("measured source words required for editorial montage");
        const assetRoot=join(runDir,"shorts-assets");
        const beats=[];
        for(const [index,b] of p.editorial.beats.entries()){
          const spokenText=filmWords.filter(w=>w.start>=start+b.start-.06&&w.start<start+b.end+.06).map(w=>w.text).join(" ");
          beats.push(await materializeNativeBeat(b,{spokenText,assetRoot,workDir:join(outDir,id+"-native"),ffmpeg,id,index}));
        }
        editorialPlan=await validateEditorialEntry({...p.editorial,beats},{words:rawWords,assetRoot,ffmpeg});
      }
      const { masterEvidence, ...r } = await renderShort({
        film, start, end, out: join(outDir, `${id}.mp4`), id, hook, mode, ass,
        workDir: outDir, fontFile, fontDir, ffmpeg, log, track, shots, framePlan, editorialPlan, requireAudio:standalone||source?.hasAudio===true, includeMasterEvidence: kind === "narration",
      });
      const loop = loopReport(p, shots);
      // Evidence must never turn an otherwise delivered Short (or film) into a failure.
      const quality = kind === "narration" ? await Promise.resolve().then(() => measureShortEvidence({
        file: r.file, span: { start, end }, rawWords, ass: ass ? readFileSync(ass, "utf8") : null,
        hook, reframe: editorialPlan?"editorial-reviewed":mode, editorial:editorialPlan?{presentation:editorialPlan.presentation,sourceMotionShare:editorialPlan.sourceMotionShare,rights:editorialPlan.rights}:null, audience:p.editorial?.audience??null,standalone:standaloneProof,loopProxy: loop.ok, master: masterEvidence ?? null, ffmpeg,
      })).catch(() => ({ score: null, ready: false, basis: "evidence unavailable" })) : null;
      made.push({
        ...r,
        hook,
        reframe: editorialPlan?"editorial-reviewed":mode,
        ...(p.openingPixels ? {openingPixels:p.openingPixels}:{}),
        ...(captions ? { captions } : {}),
        loop,
        ...(quality ? { quality } : {}),
        ...(kind==="narration"?{audience:p.editorial?.audience??{status:"unreviewed",ready:false,reason:"No independent general-audience review"}}:{}),
        ...(kind === "quran" ? { surah: p.surah, fromAyah: p.fromAyah, toAyah: p.toAyah } : {}),
      });
      if (quality) log(`${id}: measured evidence only; score unavailable until calibration; not ready.`);
      log(msg("shorts.rendered", { id, seconds: r.seconds, width: r.width, height: r.height, lufs: r.lufs ?? "?", peak: r.peak ?? "?" }).en);
      if (r.lufs !== null && Math.abs(r.lufs + 14) > 1) log(`${id}: ${r.lufs} LUFS, the target is -14 LUFS within 1 LU.`);
      if (r.peak !== null && r.peak > -1) log(`${id}: true peak ${r.peak} dBTP, the limit is -1 dBTP.`);
    } catch (error) {
      const why = error instanceof Error ? error.message.split("\n")[0] : String(error);
      log(msg("shorts.failed", { id, why }).en);
      made.push({ id, start, end, seconds, failed: why });
    }
  }
  const report = {
    film,
    kind,
    at: new Date().toISOString(),
    width: SHORTS.width,
    height: SHORTS.height,
    limits: kind === "narration" ? { min: VOICE_SHORT_LIMITS.min, max: VOICE_SHORT_LIMITS.max } : { min: SHORTS.min, max: SHORTS.max },
    count: made.filter((s) => !s.failed).length,
    ...(standaloneProof?{standalone:{ready:false,hookEnd:standaloneProof.hookEnd,measuredWords:standaloneProof.measuredWords,voice:standaloneProof.voice,basis:standaloneProof.basis}}:{}),
    shorts: made,
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "shorts.json"), JSON.stringify(report, null, 1));
  return report;
}

/** @param {string[]} argv */
function parseArgs(argv) {
  /** @type {Record<string, string | boolean>} */
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) { out[key] = next; i += 1; } else out[key] = true;
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (typeof args.run !== "string" || typeof args.film !== "string") {
    console.error("Usage: node render/shorts.mjs --run <folder> --film <film.mp4> [--kind narration|quran] [--count 3] [--out shorts] [--font <bold .ttf>]");
    process.exit(2);
  }
  const kind = args.kind === "quran" || args.kind === "narration" ? args.kind : undefined;
  const r = await shortsFromRun({
    run: resolve(args.run), film: resolve(args.film),
    out: typeof args.out === "string" ? resolve(args.out) : undefined,
    kind,
    count: Number.isInteger(Number(args.count)) && Number(args.count) > 0 ? Number(args.count) : undefined,
    font: typeof args.font === "string" ? args.font : undefined,
    log: (l) => console.error("  " + l),
  });
  console.log("SHORTS " + JSON.stringify({ count: r.count, shorts: r.shorts.map((/** @type {any} */ s) => ({ id: s.id, seconds: s.seconds, lufs: s.lufs, peak: s.peak, failed: s.failed })) }));
  // Nothing to cut is not a failure of the film: the caller decides what to do with an empty set.
  if (r.shorts.some((/** @type {any} */ s) => s.failed) && r.count === 0) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
