// Colour a real film's plan, the way the canon job does, and say what changed (bench only; changes no film).
// Usage: node render/colorize/plan-check.mjs TIMELINE.json OUT_DIR
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
import { createHash } from "node:crypto";
import { colourisePlan } from "./colourise.mjs";

const [file, out] = process.argv.slice(2);
const t = JSON.parse(readFileSync(file, "utf8"));
mkdirSync(join(out, "src"), { recursive: true });
const secs = (v) => (Number(v.frames) || 0) / (Number(t.fps) || 30);
const pics = t.video.filter((v) => v.type === "clip" && v.url);
const stills = pics.filter((v) => v.still);
const fetchPic = async (url) => {
  const f = join(out, "src", createHash("sha1").update(url).digest("hex").slice(0, 16) + (extname(new URL(url).pathname) || ".jpg"));
  const r = await fetch(url, { headers: { "User-Agent": "zupona-colour-check" }, signal: AbortSignal.timeout(40000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  return f;
};
process.env.ZUPONA_COLOURISE = "on";
const rep = await colourisePlan(t, { dir: join(out, "colour"), work: out, fetch: fetchPic, log: console.log });
const picTime = pics.reduce((n, v) => n + secs(v), 0);
const colTime = t.video.filter((v) => v.colourised).reduce((n, v) => n + secs(v), 0);
const stillTime = stills.reduce((n, v) => n + secs(v), 0);
console.log(JSON.stringify({ shots: t.video.length, pictureShots: pics.length, stillShots: stills.length, pictureSeconds: Math.round(picTime), stillSeconds: Math.round(stillTime), colourisedShots: t.video.filter((v) => v.colourised).length, colourisedSeconds: Math.round(colTime), colourisedShareOfPictureTime: +(colTime / Math.max(1, picTime)).toFixed(3), labelled: t.video.filter((v) => String(v.chip ?? "").includes("COLOURISED")).length, report: rep }));
writeFileSync(join(out, "pairs.json"), JSON.stringify(t.video.filter((v) => v.colourised).map((v) => ({ id: v.id, colour: v.colour, url: v.url }))));
