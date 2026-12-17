#!/usr/bin/env node
/**
 * Box 2: how often are the local eyes (SmolVLM, render/asset-rank/eyes.mjs runLocalEyes) right on labelled pairs?
 *   node local/eyes-bench.mjs [--pairs docs/research/data/eyes-pairs.json] [--python python] [--out run/eyes-bench.json]
 * Each pair is a picture and a kind phrase; truth says whether the picture shows that kind. Prints accuracy, the
 * true-yes rate (right pictures the eyes accept) and the false-yes rate (wrong pairs the eyes accept too).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { decide, runLocalEyes } from "../render/asset-rank/eyes.mjs";

/** @param {{ truth: boolean }[]} pairs @param {(boolean | null)[]} said what the eyes said per pair: yes, no or unread */
export function score(pairs, said) {
  const t = pairs.map((p, i) => ({ truth: p.truth, said: said[i] }));
  const pos = t.filter((x) => x.truth), neg = t.filter((x) => !x.truth);
  const rate = (/** @type {any[]} */ a, /** @type {(x: any) => boolean} */ f) => (a.length ? Math.round((1000 * a.filter(f).length) / a.length) / 10 : 0);
  return {
    pairs: t.length, unread: t.filter((x) => x.said === null).length,
    accuracyPct: rate(t, (x) => x.said === x.truth),
    trueYesPct: rate(pos, (x) => x.said === true),
    falseYesPct: rate(neg, (x) => x.said === true),
  };
}

async function main() {
  const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const pairs = JSON.parse(await readFile(arg("--pairs", "docs/research/data/eyes-pairs.json"), "utf8"));
  const items = pairs.map((/** @type {any} */ p, /** @type {number} */ i) => ({ id: `p${i}`, url: p.imageUrl, subject: p.kindPhrase }));
  const t0 = Date.now();
  const got = await runLocalEyes(items, { python: arg("--python", "python3"), env: { HF_HOME: process.env.HF_HOME }, model: process.env.ZUPONA_LOCAL_EYES_MODEL || undefined });
  const rows = pairs.map((/** @type {any} */ p, /** @type {number} */ i) => {
    const look = got.get(`p${i}`);
    const v = decide(look ?? { ok: false }, p.kindPhrase);
    return { ...p, yn: look?.yn ?? null, kind: look?.kind ?? null, said: v.yes };
  });
  const s = score(pairs, rows.map((/** @type {any} */ r) => r.said));
  const result = { ...s, seconds: Math.round((Date.now() - t0) / 1000), rows };
  const out = arg("--out", "run/eyes-bench.json");
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(result, null, 1));
  for (const r of rows) console.log(`${r.truth === r.said ? "OK  " : "MISS"} truth=${r.truth} said=${r.said} yn=${JSON.stringify(r.yn)} kind=${JSON.stringify(r.kind)} | ${r.kindPhrase} | ${String(r.imageUrl).split("/").slice(-3).join("/")}`);
  console.log(`eyes bench: ${s.pairs} pairs, accuracy ${s.accuracyPct}%, true-yes ${s.trueYesPct}%, false-yes ${s.falseYesPct}%, unread ${s.unread}, ${result.seconds} s`);
}
if (import.meta.url === `file://${process.argv[1]}`) await main();
