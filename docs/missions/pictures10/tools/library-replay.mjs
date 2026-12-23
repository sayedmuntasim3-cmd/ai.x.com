// node library-replay.mjs <dir with media-C1.json and topic-bank-ai.json> [minutes], from the repository root; own eyes on port 8091 (scripts/own-models.sh start eyes); ZUPONA_PYTHON has OpenCLIP
import { libraryForLines } from "../../../../local/library-lines.mjs";
import { eyesPool } from "../../../../render/eyes-pool.mjs";
const eyes=eyesPool({ZUPONA_OUTSIDE:"off",ZUPONA_OWN_VISION_URL:"http://127.0.0.1:8091/v1"});const t=Date.now();
await libraryForLines({run:process.argv[2],look:eyes.look,minutes:Number(process.argv[3]??8),log:s=>console.log(s),world:{country:"United States",demonym:"American"}});console.log(((Date.now()-t)/1000).toFixed(0)+"s");
