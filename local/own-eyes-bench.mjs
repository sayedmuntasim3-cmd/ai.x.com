#!/usr/bin/env node
/**
 * How right and how fast are our own eyes (render/asset-rank/own-eyes.mjs) on this machine, on 50 labelled pairs?
 *   ZUPONA_OWN_VISION_URL=http://127.0.0.1:8091/v1 node local/own-eyes-bench.mjs [--out run/own-eyes-bench.json] [--gate-only]
 * "gate" is the candidate check (yes/no by probability). The other rows ask the real questions of the stages that read a
 * sentence instead (render/critic.mjs, render/shot-check.mjs), with the pair's phrase as the narrator's line, through the
 * same pool the film uses: they show whether our own model may answer for those stages too.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { score } from "./eyes-bench.mjs";
import { ownLook, runOwnEyes, smallPicture, OWN_EYES } from "../render/asset-rank/own-eyes.mjs";
import { judgePicture } from "../render/critic.mjs";
import { buildQuestion, parseVerdict } from "../render/shot-check.mjs";
import { eyesPool } from "../render/eyes-pool.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const pairs = JSON.parse(await readFile(arg("--pairs", "docs/research/data/eyes-pairs.json"), "utf8"));
/** @type {Map<string, Promise<string>>} */
const small = new Map();
const picture = (/** @type {string} */ u) => { let p = small.get(u); if (!p) { p = smallPicture(u); small.set(u, p); } return p; };
await Promise.all(pairs.map((/** @type {any} */ p) => picture(p.imageUrl).catch(() => null)));
/** @type {Record<string, any>} */
const result = { model: OWN_EYES };
const line = (/** @type {string} */ name, /** @type {(boolean | null)[]} */ said, /** @type {number} */ ms) => {
  const s = score(pairs, said);
  result[name] = { ...s, secondsALook: Math.round(ms / pairs.length / 10) / 100, said };
  console.log(`own eyes, ${name}: ${s.accuracyPct}% right, true yes ${s.trueYesPct}%, false yes ${s.falseYesPct}%, unread ${s.unread}, ${result[name].secondsALook} s a look`);
};
let t = Date.now();
const got = await runOwnEyes(pairs.map((/** @type {any} */ p, /** @type {number} */ i) => ({ id: `p${i}`, url: p.imageUrl, subject: p.kindPhrase })), { picture, cache: "" });
line("gate", pairs.map((/** @type {any} */ _p, /** @type {number} */ i) => { const r = got.get(`p${i}`); return r?.ok ? /** @type {number} */ (r.p) >= 0.3 : null; }), Date.now() - t);
result.probabilities = pairs.map((/** @type {any} */ _p, /** @type {number} */ i) => got.get(`p${i}`)?.p ?? null);
result.kinds = pairs.map((/** @type {any} */ _p, /** @type {number} */ i) => got.get(`p${i}`)?.kind ?? null);
const pool = eyesPool(process.env, { order: ["own"], ownLook: (q, u) => ownLook(q, u, { picture: async (x) => x }) });
if (!process.argv.includes("--gate-only")) {
t = Date.now();
/** @type {(boolean | null)[]} */ const critic = [];
for (const p of pairs) critic.push((await judgePicture(pool.look, { sentence: p.kindPhrase, imageUrl: await picture(p.imageUrl), world: { demonym: "American" } })).fits);
line("critic", critic, Date.now() - t);
t = Date.now();
/** @type {(boolean | null)[]} */ const check = [];
for (const p of pairs) { const v = parseVerdict(await pool.look(buildQuestion(p.kindPhrase, ""), await picture(p.imageUrl)).catch(() => "")); check.push(v ? v.fits !== "no" : null); }
line("shot check", check, Date.now() - t);
}
const out = arg("--out", "run/own-eyes-bench.json");
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(result, null, 1));
