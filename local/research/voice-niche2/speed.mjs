// node speed.mjs <narratorId> <style|-> <factor> <text> <outDir>
import { readFileSync } from "node:fs"; import { homedir } from "node:os"; import { join } from "node:path";
const R = new URL("../../../render/narrate.mjs", import.meta.url).href;
const { narrate, modelFiles, kokoroPool } = await import(R);
const { getNarrator } = await import(new URL("../../../engine/src/narrator.mjs", import.meta.url));
const [id, style, factor, file, out] = process.argv.slice(2);
const base = getNarrator(id); const who = { ...base, speedScale: Math.round((base.speedScale ?? 1) * Number(factor) * 1000) / 1000 };
const paras = readFileSync(file, "utf8").split(/\n\s*\n/).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
const lines = paras.map((text, i) => ({ scene: "P" + String(i + 1).padStart(3, "0"), text }));
const files = await modelFiles(join(homedir(), ".cache", "zupona", "kokoro"));
const pool = kokoroPool({ python: "python3", model: files.model, voices: files.voices, workers: 4 });
const r = await narrate({ lines, outDir: out, versionId: "en-US", contentType: "documentary", narrator: who, ...(style !== "-" ? { style } : {}), lexicon: [], chapterStarts: [], worker: pool, master: true, log: () => {} });
console.log(JSON.stringify({ id, speedScale: who.speedScale, recorded: r.recorded, failed: r.failed.length }));
