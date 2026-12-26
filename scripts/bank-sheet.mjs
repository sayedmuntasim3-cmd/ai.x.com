#!/usr/bin/env node
/** A random sample of a built bank as one contact sheet, so a person can look at what a build kept: node scripts/bank-sheet.mjs banks proof */
import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const [banks = "banks", out = "proof"] = process.argv.slice(2);
for (const topic of await readdir(banks).catch(() => [])) {
  const man = await readFile(join(banks, topic, "manifest.json"), "utf8").then(JSON.parse).catch(() => null);
  const photos = (man?.assets ?? []).filter((a) => a.kind !== "footage" && a.file && a.aiGenerated !== true);
  // The owner's AI illustrations only fill the places left over and never stand as archive: on the sheet they hid the real pictures.
  const drawn = (man?.assets ?? []).filter((a) => a.aiGenerated === true).length;
  if (!photos.length) continue;
  // Every asset has the same chance; the choice is spread by the hash that ids already are.
  const sample = photos.map((a) => ({ a, r: Math.random() })).sort((x, y) => x.r - y.r).slice(0, 48).map((x) => x.a);
  const work = join(out, "sheet", topic);
  await mkdir(work, { recursive: true });
  let n = 0;
  const lines = [];
  for (const a of sample) {
    const to = join(work, `${String(n).padStart(3, "0")}.jpg`);
    const ok = await run("ffmpeg", ["-v", "error", "-y", "-i", join(banks, topic, "files", a.file), "-frames:v", "1", "-vf", "scale=320:200:force_original_aspect_ratio=decrease,pad=320:200:(ow-iw)/2:(oh-ih)/2,format=yuvj420p", to]).then(() => true, () => false);
    if (!ok) continue;
    lines.push(`${n}. ${a.source} | ${a.title} | ${a.sourceUrl}`);
    n += 1;
  }
  if (!n) continue;
  await run("ffmpeg", ["-v", "error", "-y", "-start_number", "0", "-i", join(work, "%03d.jpg"), "-frames:v", "1", "-vf", `tile=6x${Math.ceil(n / 6)}`, "-q:v", "4", join(out, `${topic}-sheet.jpg`)]);
  await writeFile(join(out, `${topic}-sheet.txt`), lines.join("\n") + "\n");
  console.log(`sheet: ${topic}, ${n} of ${photos.length} real pictures (and ${drawn} AI illustrations, not shown)`);
}
