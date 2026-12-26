/**
 * Sound design made from nothing: the whooshes, impacts, booms, risers,
 * clicks and glitches that YouTube documentaries put under their edits,
 * synthesised by ffmpeg from noise and tones. Free, unlimited, nobody's
 * copyright, so they can sit under every transition and reveal.
 *
 * The timeline asks for them with AUTO-* tokens (engine/src/timeline.mjs);
 * the renderer makes each kind once and caches it.
 */
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "./render-film.mjs";

/** Each kind: length in seconds, an aevalsrc expression and a finishing chain. */
export const SYNTH = Object.freeze({
  // Air rushing past: band-limited noise that swells and falls.
  "AUTO-WHOOSH": { seconds: 0.55, expr: "(random(0)*2-1)*pow(sin(PI*t/0.55),2)", chain: "highpass=f=350,lowpass=f=4200,volume=0.9" },
  // A hit: a falling low tone with a short crack of noise.
  "AUTO-IMPACT": { seconds: 1.1, expr: "0.95*sin(2*PI*(46+70*exp(-t*18))*t)*exp(-t*5.5)+0.35*(random(0)*2-1)*exp(-t*38)", chain: "lowpass=f=5000" },
  // A bigger hit for reveals, with a tail.
  "AUTO-BOOM": { seconds: 2.4, expr: "0.95*sin(2*PI*(38+55*exp(-t*12))*t)*exp(-t*2.4)+0.25*(random(0)*2-1)*exp(-t*20)", chain: "lowpass=f=3200,aecho=0.8:0.6:120:0.3" },
  // Tension rising into a turn: a climbing tone under swelling noise.
  "AUTO-RISER": { seconds: 1.6, expr: "0.45*sin(2*PI*(180+420*t*t)*t)*pow(t/1.6,2)+0.28*(random(0)*2-1)*pow(t/1.6,3)", chain: "highpass=f=120,lowpass=f=6000" },
  // A camera-like click for a photograph.
  "AUTO-CLICK": { seconds: 0.18, expr: "(random(0)*2-1)*exp(-t*90)+0.4*sin(2*PI*2400*t)*exp(-t*160)", chain: "highpass=f=900" },
  // Room tone: the quiet air of a room, for an ambience the script asks for (SND-AMB-*) when no
  // recording of it exists, so a "music out" moment is a held breath, not dead digital silence.
  "AUTO-ROOM": { seconds: 20, src: "anoisesrc=c=brown:a=0.5:s=48000", chain: "highpass=f=45,lowpass=f=700,volume=0.35" },
  // Ambience by the place a shot shows (engine/src/timeline.mjs AMBIENCE), for a scene the script left
  // without a bed: each is shaped noise that loops without a seam, so a scene has the air of its location.
  "AUTO-AMB-ROOM": { seconds: 20, src: "anoisesrc=c=brown:a=0.5:s=48000", chain: "highpass=f=45,lowpass=f=650,volume='0.34*(0.9+0.1*sin(2*PI*0.03*t))':eval=frame" },
  "AUTO-AMB-STREET": { seconds: 24, src: "anoisesrc=c=pink:a=0.45:s=48000", chain: "highpass=f=70,lowpass=f=1500,volume='0.4*(0.72+0.28*sin(2*PI*0.07*t))':eval=frame" },
  "AUTO-AMB-WIND": { seconds: 24, src: "anoisesrc=c=brown:a=0.55:s=48000", chain: "highpass=f=160,lowpass=f=1900,volume='0.42*(0.6+0.4*sin(2*PI*0.045*t))':eval=frame" },
  "AUTO-AMB-CROWD": { seconds: 24, src: "anoisesrc=c=pink:a=0.5:s=48000", chain: "highpass=f=220,lowpass=f=2600,volume='0.34*(0.65+0.35*sin(2*PI*0.11*t))':eval=frame" },
  "AUTO-AMB-HALL": { seconds: 24, src: "anoisesrc=c=brown:a=0.45:s=48000", chain: "highpass=f=55,lowpass=f=900,aecho=0.8:0.5:170:0.35,volume=0.3" },
  // Engineering-niche beds (procedural, loop without a seam): open sea, an offshore rig's machinery hum, a plant floor.
  "AUTO-AMB-OCEAN": { seconds: 24, src: "anoisesrc=c=brown:a=0.6:s=48000", chain: "highpass=f=40,lowpass=f=1100,volume='0.5*(0.55+0.45*sin(2*PI*0.083*t))':eval=frame" },
  "AUTO-AMB-RIG": { seconds: 24, src: "anoisesrc=c=brown:a=0.5:s=48000", chain: "highpass=f=35,lowpass=f=420,aecho=0.7:0.5:60:0.35,volume='0.42*(0.85+0.15*sin(2*PI*0.5*t))':eval=frame" },
  "AUTO-AMB-INDUSTRIAL": { seconds: 24, src: "anoisesrc=c=pink:a=0.4:s=48000", chain: "highpass=f=60,lowpass=f=1300,tremolo=f=6:d=0.25,volume='0.3*(0.8+0.2*sin(2*PI*0.06*t))':eval=frame" },
  // Flood water close by: a heavy low body, the hiss of broken water over it, never quite still.
  "AUTO-AMB-FLOOD": { seconds: 24, src: "anoisesrc=c=brown:a=0.9:s=48000", chain: "highpass=f=28,lowpass=f=2600,equalizer=f=70:t=q:w=0.8:g=5,equalizer=f=900:t=q:w=0.9:g=7,volume='0.7*(0.8+0.12*sin(2*PI*0.25*t)+0.08*sin(2*PI*0.7083333*t))':eval=frame" },
  // A low rumble for a chapter turn or a reveal: a sub tone that wells up and decays slowly.
  "AUTO-RUMBLE": { seconds: 3.2, expr: "0.8*sin(2*PI*34*t)*pow(sin(PI*min(t/3.2,1)),1.5)+0.3*(random(0)*2-1)*pow(sin(PI*min(t/3.2,1)),2)", chain: "lowpass=f=140" },
  // Steel under strain: a falling, wobbling tone over a band of noise, for a structure about to fail.
  "AUTO-CREAK": { seconds: 1.8, expr: "0.5*sin(2*PI*(310-90*t)*t+4*sin(2*PI*11*t))*pow(sin(PI*t/1.8),1.2)+0.2*(random(0)*2-1)*pow(sin(PI*t/1.8),2)", chain: "highpass=f=180,lowpass=f=2600,aecho=0.7:0.4:45:0.3" },
  // A digital stutter.
  "AUTO-GLITCH": { seconds: 0.4, expr: "(random(0)*2-1)*gt(sin(2*PI*28*t),0.2)*exp(-t*5)", chain: "acrusher=bits=6:mode=lin:samples=6,highpass=f=500" },
});

/** @typedef {keyof typeof SYNTH} SynthToken */

/** Every sound here is generated from ffmpeg's own noise and tone sources: no recording, no third party. */
export const SOUND_LICENCE = Object.freeze({ licence: "CC0-1.0 (procedurally generated by this repository, no source recording)", author: "Zupona AI Studio", method: "ffmpeg lavfi aevalsrc / anoisesrc", attribution: false });

/** The licence record of every synthesised sound, one row per token (written next to the files). */
export function licenceRecord() {
  return Object.entries(SYNTH).map(([token, s]) => ({ token, seconds: s.seconds, ...SOUND_LICENCE }));
}

/**
 * Make (or reuse) every synthesised sound, as 48 kHz mono WAV files.
 * @param {string} dir @param {string} [ffmpeg]
 * @returns {Promise<Record<string, string>>} token -> file
 */
export async function synthSounds(dir, ffmpeg = "ffmpeg") {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "LICENCES.json"), JSON.stringify(licenceRecord(), null, 2) + "\n");
  /** @type {Record<string, string>} */
  const out = {};
  for (const [token, s] of Object.entries(SYNTH)) {
    const file = join(dir, `${token.toLowerCase()}-v1.wav`);
    if (!existsSync(file)) {
      await run(ffmpeg, ["-v", "error", "-y", "-f", "lavfi", "-i", "src" in s ? `${s.src}:d=${s.seconds}` : `aevalsrc='${s.expr}':s=48000:d=${s.seconds}`, "-af", "src" in s ? `${s.chain},afade=t=in:d=0.03,afade=t=out:st=${(s.seconds - 0.03).toFixed(3)}:d=0.03` : `${s.chain},afade=t=out:st=${(s.seconds * 0.8).toFixed(3)}:d=${(s.seconds * 0.2).toFixed(3)},alimiter=limit=0.9`, "-ac", "1", "-c:a", "pcm_s16le", file + ".part.wav"]);
      renameSync(file + ".part.wav", file);
    }
    out[token] = file;
  }
  return out;
}
