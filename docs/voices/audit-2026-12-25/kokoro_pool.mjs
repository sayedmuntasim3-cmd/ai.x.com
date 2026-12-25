// Renders every Kokoro voice that is not a NARRATORS entry on the bench passage, through the same narrate() path as
// render/voice-library-bench.mjs: the 22 candidates of engine/src/voice-candidates.mjs and the five stock Kokoro voices
// tested on 18 Dec (docs/missions/proof/narrator). node kokoro_pool.mjs <outdir> <python> <kokoro dir>
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { CANDIDATE_VOICES } from "../../../engine/src/voice-candidates.mjs";
import { kokoroPool, modelFiles, narrate } from "../../../render/narrate.mjs";
import { passage } from "../../../render/voice-library-bench.mjs";
const [outArg, python, models] = process.argv.slice(2);
const out = resolve(outArg); mkdirSync(out, { recursive: true });
const base = CANDIDATE_VOICES[0];
const stock = [["am_michael", "male"], ["am_fenrir", "male"], ["am_onyx", "male"], ["bm_george", "male"], ["bm_fable", "male"]]
  .map(([v, g]) => { const { prosody, ...rest } = base; return Object.freeze({ ...rest, id: `stock-${v}`, name: v, gender: g, voice: Object.freeze([[v, 1]]) }); });
const pool = [...CANDIDATE_VOICES, ...stock];
const lines = passage().map((text, i) => ({ scene: `SC${String(i + 1).padStart(4, "0")}`, text }));
const files = await modelFiles(models);
if (!files.ok) { console.error(files.error?.en); process.exit(2); }
for (const voice of pool) {
  const dir = join(out, voice.id);
  const worker = kokoroPool({ python, model: files.model, voice: undefined, voices: files.voices, workers: 2 });
  const r = await narrate({ lines, outDir: dir, narrator: voice, worker, log: () => {} });
  if (r.blocked || r.failed.length) { console.error(`${voice.id}: failed`, r.blocked?.en ?? r.failed); continue; }
  spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "0.4", "-c:a", "pcm_s16le", join(dir, "gap.wav")]);
  writeFileSync(join(dir, "concat.txt"), lines.flatMap((l, i) => [...(i ? [`file '${join(dir, "gap.wav")}'`] : []), `file '${join(dir, `${l.scene}.wav`)}'`]).join("\n") + "\n");
  spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", join(dir, "concat.txt"), "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k", join(out, `${voice.id}.mp3`)]);
  console.log(`${voice.id}: made`);
}
process.exit(0);
