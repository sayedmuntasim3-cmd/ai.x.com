// ZUPONA_PYTHON=<python with OpenCLIP> node library-replay.mjs <dir with media-C1.json> "<topic>" [minutes], from the repository root;
// own eyes on port 8091 (scripts/own-models.sh start eyes). The picks go to <dir>/topic-bank-ai.json.
import { libraryForLines } from "../../../../local/library-lines.mjs";
import { eyesPool } from "../../../../render/eyes-pool.mjs";
process.env.ZUPONA_LIBRARY_PICTURES = "on"; // films keep it off; the replay measures it
process.env.ZUPONA_LIBRARY_UPGRADE ??= "on"; // the proof measures the side-by-side step, which films keep off
const eyes = eyesPool({ ZUPONA_OUTSIDE: "off", ZUPONA_OWN_VISION_URL: "http://127.0.0.1:8091/v1" }), t = Date.now();
await libraryForLines({ run: process.argv[2], topic: process.argv[3], look: eyes.look, minutes: Number(process.argv[4] ?? 8), totalMinutes: Number(process.argv[5] ?? 90), log: (s) => console.log(s) });
console.log(`${((Date.now() - t) / 1000).toFixed(0)}s`);
