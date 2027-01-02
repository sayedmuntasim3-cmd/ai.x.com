// Replay of "a picture that shows its line in the place of one that only shows the story" on a saved film's timeline, old code against new,
// with the same two judges (their answers are shared). node docs/missions/pictures10/tools/line-replay.mjs <timeline.json> <bank manifest.json> <topic> "<about>" <old last-look.mjs> <out dir>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { smallPicture } from "../../../../render/asset-rank/own-eyes.mjs";
import { judgeUrls, twoJudges, belongs, showsLine } from "../../../../render/frame-judge-two.mjs";
import * as neu from "../../../../render/last-look.mjs";
import { bankFillList } from "../../../../engine/src/topic-banks.mjs";

const [timelineFile, manifestFile, topic, about, oldFile, out] = process.argv.slice(2);
const old = await import(pathToFileURL(resolve(oldFile)).href);
const urls = twoJudges(judgeUrls());
if (!urls) throw new Error("the two judges are not set");
// showsLine and belongs answer null on any fault: these two say what it was.
let faults = 0;
const told = async (what, f) => { try { return await f(); } catch (e) { if (faults++ < 6) console.log(`${what}: ${e.message}`); throw e; } };
const two = { ...urls,
  picture: (image) => told(`picture ${String(image).slice(0, 90)}`, () => smallPicture(image)),
  fetch: (u, o) => told("judge", async () => { const r = await fetch(u, o); if (!r.ok && faults++ < 6) console.log(`judge ${r.status}: ${(await r.clone().text()).slice(0, 200)}`); return r; }) };
const timeline = JSON.parse(readFileSync(timelineFile, "utf8"));
const said = (v) => (timeline.captions ?? []).filter((c) => Number(c.start) < Number(v.end) && Number(c.end) > Number(v.start)).map((c) => c.text).join(" ");
const sentences = new Map(timeline.video.map((v) => [String(v.id), said(v)]).filter((x) => x[1]));
const bank = bankFillList(JSON.parse(readFileSync(manifestFile, "utf8")).assets, topic, [...sentences.values()].join(" "));
let errors = 0;
const cache = new Map();
const once = (key, f) => cache.get(key) ?? cache.set(key, f()).get(key);
const ask = async (kind, fn, line, c) => once(`${kind}|${line}|${c.url}`, async () => fn({ line, title: String(c.sourceTitle ?? c.title ?? ""), about }, await neu.frameOf({ ...c, sourceIn: c.sourceIn ?? 0, start: c.start ?? 0, end: c.end ?? 3 }), two).catch((e) => { if (errors++ < 5) console.log(`judge call failed (${kind}, ${String(c.url).slice(0, 80)}): ${e.message}`); return null; }));
const results = {};
for (const [name, mod] of [["old", old], ["new", neu]]) {
  const t = structuredClone(timeline);
  const until = Date.now() + 32 * 60_000;
  const options = (v, used) => [...(v.spares ?? []).map((s) => ({ ...s, sourceTitle: s.sourceTitle ?? s.title })), ...mod.fromBank(bank, sentences.get(String(v.id)) ?? "", used)]
    .filter((c, i, all) => c.url && !c.ai && !used.has(c.url) && all.findIndex((x) => x.url === c.url) === i);
  const r = await mod.lineFirst(t, { sentences, looks: [], options, over: () => Date.now() > until, shows: (l, c) => ask("shows", showsLine, l, c), judge: (l, c) => ask("belongs", belongs, l, c) });
  results[name] = { stats: r.stats, video: t.video };
  console.log(name, JSON.stringify(r.stats), `${[...cache.values()].length} answers asked, ${errors} failed, ${t.video.filter((v) => v.url && v.eyes?.fits).length} passed pictures`);
}
mkdirSync(out, { recursive: true });
const changed = results.old.video.map((v, i) => ({ id: v.id, line: sentences.get(String(v.id)), old: v, neu: results.new.video[i] })).filter((x) => x.old.url !== x.neu.url);
console.log(`shots that differ: ${changed.length} of ${timeline.video.length}`);
const pairs = [];
for (const x of changed.slice(0, 20)) {
  const row = { id: x.id, line: x.line, before: x.old.sourceTitle, after: x.neu.sourceTitle };
  for (const [k, v] of [["before", x.old], ["after", x.neu]]) {
    const image = await neu.frameOf(v).catch(() => null);
    if (image?.startsWith?.("data:")) writeFileSync(`${out}/${x.id}-${k}.jpg`, Buffer.from(image.split(",")[1], "base64"));
    else if (image && !/^https?:/.test(image)) writeFileSync(`${out}/${x.id}-${k}.jpg`, readFileSync(image));
    else if (image) writeFileSync(`${out}/${x.id}-${k}.jpg`, Buffer.from(await (await fetch(image)).arrayBuffer()));
  }
  pairs.push(row);
}
writeFileSync(`${out}/replay.json`, JSON.stringify({ old: results.old.stats, new: results.new.stats, differ: changed.length, pairs }, null, 1));
