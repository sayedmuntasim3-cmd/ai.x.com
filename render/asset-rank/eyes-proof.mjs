/**
 * CI proof that the local eyes answer on real pictures: an oil rig fire is "yes" for "Deepwater Horizon burning",
 * a US flag and a sunset are "no". Prints every answer and the seconds taken. Exit 1 when one is wrong.
 *   node render/asset-rank/eyes-proof.mjs [--python python]
 */
import { fileURLToPath } from "node:url";
import { decide, runLocalEyes } from "./eyes.mjs";

const dir = fileURLToPath(new URL("./fixtures/eyes/", import.meta.url));
const subject = "Deepwater Horizon burning";
const cases = [
  { id: "oil-rig-fire", file: "oil-rig-fire.jpg", want: true },
  { id: "us-flag", file: "us-flag.jpg", want: false },
  { id: "sunset-sea", file: "sunset-sea.jpg", want: false },
];
const i = process.argv.indexOf("--python");
const python = i > 0 ? process.argv[i + 1] : "python3";
const t0 = Date.now();
const got = await runLocalEyes(cases.map((c) => ({ id: c.id, url: dir + c.file, subject })), { python, env: { HF_HOME: process.env.HF_HOME } });
let bad = 0;
for (const c of cases) {
  const look = got.get(c.id);
  const v = decide(look ?? { ok: false }, subject);
  const pass = v.ok === c.want;
  if (!pass) bad += 1;
  console.log(`${pass ? "OK  " : "FAIL"} ${c.id}: yn=${JSON.stringify(look?.yn)} kind=${JSON.stringify(look?.kind)} -> ${v.ok ? "accepted" : "rejected"} (${v.reason}); wanted ${c.want ? "accepted" : "rejected"}`);
}
console.log(`local eyes: ${cases.length} pictures, ${Math.round((Date.now() - t0) / 100) / 10} s in all (model load included)`);
process.exit(bad ? 1 : 0);
