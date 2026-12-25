// How much the picture moves, shot by shot, in two renders of the same part (before, after). Read only.
// node tools/motion-energy.mjs before.mp4 after.mp4 timeline.json PART PARTS
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { depthShots } from "../engine/src/motion.mjs";

const [beforeFile, afterFile, tlFile, partArg = "1", partsArg = "1"] = process.argv.slice(2);
const t = JSON.parse(readFileSync(tlFile, "utf8"));
const video = t.video;
const fps = t.fps ?? 30;
const index = Number(partArg) - 1, count = Number(partsArg);
const total = video.reduce((n, v) => n + v.frames, 0);
const startOf = (k) => { if (k === 0) return 0; if (k >= count) return video.length; let f = 0; for (let i = 0; i < video.length; i += 1) { if (f >= (total * k) / count) return i; f += video[i].frames; } return video.length; };
const shots = video.slice(startOf(index), Math.max(startOf(index), startOf(index + 1)));
const depth = depthShots(video);
const W = 160, H = 90, RATE = 6;
/** Mean absolute difference between neighbouring frames, per sampled frame. @param {string} file */
function energy(file) {
  if (!existsSync(file)) return null;
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `fps=${RATE},scale=${W}:${H},format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 30 });
  const buf = r.stdout; const n = Math.floor(buf.length / (W * H)); const out = [0];
  for (let k = 1; k < n; k += 1) { let s = 0; const a = (k - 1) * W * H, b = k * W * H; for (let p = 0; p < W * H; p += 1) s += Math.abs(buf[b + p] - buf[a + p]); out.push(s / (W * H)); }
  return out;
}
const eb = energy(beforeFile), ea = energy(afterFile);
let at = 0;
const rows = [];
for (const v of shots) {
  const d = v.frames / fps; const from = Math.ceil(at * RATE) + 1, to = Math.floor((at + d) * RATE) - 1; at += d;
  const mean = (e) => { if (!e) return null; const s = e.slice(from, Math.max(from, to)); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : null; };
  rows.push({ start: at - d,  id: v.id, kind: v.still ? (depth.has(String(v.id)) ? "still+depth" : "still") : v.type === "card" ? "card" : "footage", seconds: Math.round(d * 100) / 100, before: mean(eb), after: mean(ea) });
}
const f2 = (n) => (n === null ? "-" : n.toFixed(2));
console.log(`part ${partArg}/${partsArg}: ${shots.length} shots, ${shots.filter((v) => depth.has(String(v.id))).length} chosen for depth; frames before ${eb?.length ?? 0}, after ${ea?.length ?? 0}`);
console.log("| shot | kind | s | moves before | moves after |\n|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.id} | ${r.kind} | ${r.seconds} | ${f2(r.before)} | ${f2(r.after)} |`);
for (const k of ["still+depth", "still", "card", "footage"]) {
  const g = rows.filter((r) => r.kind === k && r.before !== null && r.after !== null); if (!g.length) continue;
  const avg = (key) => g.reduce((s, r) => s + r[key], 0) / g.length;
  console.log(`${k}: ${g.length} shots, mean frame change ${avg("before").toFixed(2)} -> ${avg("after").toFixed(2)} (0-255 grey levels per pixel, 6 frames a second)`);
}

// Contact sheets of the shots that changed: before row over after row, three moments each (sheets/<id>.jpg).
if (process.env.SHEETS) {
  const { mkdirSync } = await import("node:fs");
  mkdirSync("sheets", { recursive: true });
  for (const r of rows.filter((r) => r.before !== null && r.after !== null && Math.abs(r.before - r.after) > 0.05)) {
    const times = [0.15, 0.5, 0.85].map((q) => (r.start + r.seconds * q).toFixed(2));
    const grab = (file, tag) => times.map((tt, k) => { const out = `sheets/${r.id}-${tag}-${k}.jpg`; spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", tt, "-i", file, "-frames:v", "1", "-vf", "scale=480:-2", out]); return out; });
    const files = [...grab(beforeFile, "b"), ...grab(afterFile, "a")];
    spawnSync("ffmpeg", ["-v", "error", "-y", ...files.flatMap((f) => ["-i", f]), "-filter_complex", "[0][1][2]hstack=3[t];[3][4][5]hstack=3[b];[t][b]vstack", "-q:v", "4", `sheets/${r.id}.jpg`]);
    console.log(`sheet sheets/${r.id}.jpg (${r.kind}, top before, bottom after, at ${times.join(", ")} s of the part)`);
  }
}
