// Proof: a ~40 s timeline through the real paceVideo + renderFilm path.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { paceVideo } from "/home/user/ai.x.com/.claude/worktrees/agent-ac0366461f2ac93c2/engine/src/pacing.mjs";
import { renderFilm } from "/home/user/ai.x.com/.claude/worktrees/agent-ac0366461f2ac93c2/render/render-film.mjs";
import { presetSpec } from "/home/user/ai.x.com/.claude/worktrees/agent-ac0366461f2ac93c2/render/graphics/motion-kit.mjs";

const W = 1280, H = 720, FPS = 30;
const dir = process.argv[2];
mkdirSync(dir, { recursive: true });
const clip = `${dir}/footage.mp4`;
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=12", "-pix_fmt", "yuv420p", clip]);

let at = 0;
const seg = (id, seconds, o) => {
  const frames = Math.round(seconds * FPS);
  const v = { id, scene: "SC1", shot: 1, start: at, end: at + frames / FPS, frames, type: "card", url: null, sourcePageUrl: null, licence: null, motion: "none", text: "", title: "", chip: "", brief: "", ...o };
  at += frames / FPS;
  return v;
};
const video = [
  seg("F1", 6, { type: "clip", url: "https://v/1", sourceIn: 0, chapterTitle: "Chapter 1 · The Sealed Well", chip: "C01 · Investigation 2011", punchIns: [2.5] }),
  seg("M1", 8, { shotType: "diagram", graphic: { template: "mechanism", data: presetSpec("well", { source: "Deepwater Horizon investigation, 2011" }) }, chip: "C02 · Investigation 2011", punchIns: [2, 5], shakes: [4] }),
  seg("D1", 6, { chart: { title: "People on the rig", source: "US Coast Guard and BOEMRE joint investigation", bars: [{ label: "On board", value: 126, text: "126" }, { label: "Evacuated", value: 115, text: "115" }, { label: "Killed", value: 11, text: "11" }] }, chip: "C03 · USCG", punchIns: [1] }),
  seg("K1", 9, { graphic: { template: "callout", data: { value: 11, text: "workers never came home", sub: "20 April 2010, Gulf of Mexico" } }, chip: "C04 · USCG", punchIns: [3], shakes: [6] }),
  seg("CH", 3, { chapterTitle: "Chapter 2 · The Long Night", shotType: "title" }),
  seg("F2", 8, { type: "clip", url: "https://v/1", sourceIn: 0, chip: "C05 · archive", punchIns: [3] }),
];
const paced = paceVideo(video, { fps: FPS });
console.log("paced:", paced.video.map((v) => `${v.id}${v.kit ? "*" : ""}:${v.frames / FPS}`).join(" "), JSON.stringify(paced.report));
const total = paced.video.at(-1).end;
const timeline = { width: W, height: H, fps: FPS, durationSeconds: total, frames: Math.round(total * FPS), video: paced.video, narration: [], captions: [], music: [], sfx: [], look: "documentary", notes: [], stats: {} };
const report = await renderFilm({ timeline, workDir: `${dir}/work`, outFile: `${dir}/edit-in-film.mp4`, fetchClip: async () => clip, log: (l) => console.log(l) });
console.log(JSON.stringify(report).slice(0, 1500));
