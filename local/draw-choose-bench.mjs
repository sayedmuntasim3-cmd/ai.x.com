// @ts-check
/**
 * Experiment: can our own free brain choose a drawing for the sentences the word rules leave without one? It picks one of the
 * general scenes or NONE; code then asks for the scene's own words in the sentence, and a second strict question must say YES.
 *   ZUPONA_OWN_BRAIN_URL=http://127.0.0.1:8093/v1 node local/draw-choose-bench.mjs [--minutes 30] [--out run/draw-choose.json]
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { planGeneral, STILL } from "../render/explain-general.mjs";
import { planSequences } from "../render/explain-sequences.mjs";
import { SCENES } from "../render/explain-scenes.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const base = String(process.env.ZUPONA_OWN_BRAIN_URL ?? "").replace(/\/+$/, "");
if (!base) { console.error("draw-choose-bench: ZUPONA_OWN_BRAIN_URL is not set"); process.exit(2); }

// The held-out stories: the word rules were never developed on them.
const HELD = ["v5/22-old-river-control-v5", "v5/23-teton-dam-v5", "v5/24-johnstown-flood-v5", "v6/16-i35w-bridge-v6", "v6/19-boston-molasses-flood-v6", "v3/33-buffalo-creek", "v3/34-sunshine-skyway"];
// Scenes that need no number from code: everything they show is the thing named.
const OFFER = Object.keys(STILL).filter((k) => SCENES[k] && !/^g(?:Route|Split|Report)$/.test(k));
const MENU = OFFER.flatMap((k) => Object.entries(SCENES[k].actions).map(([a, x]) => `${k}.${a} = ${/** @type {any} */ (x).say}`)).join("\n");
const PICK = `You choose a simple drawing for one line of a documentary. The drawings:\n${MENU}\nAnswer with one code like gOver.over only when the LINE itself says that this physically happens or is built that way. People, feelings, laws, money, questions, possibilities and general remarks get NONE. Most lines get NONE. Answer with the code or NONE only.`;
const CHECK = "You are a strict fact checker. Answer YES only if the LINE itself states what the DRAWING shows, as something that happened or is so, not as a question, a wish, a possibility or a figure of speech. Otherwise answer NO. One word.";

const ask = async (/** @type {string} */ system, /** @type {string} */ user, /** @type {number} */ max) => {
  const res = await fetch(`${base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(180_000),
    body: JSON.stringify({ messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: max, temperature: 0, cache_prompt: true }) });
  if (!res.ok) throw new Error(`brain ${res.status}`);
  return String((/** @type {any} */ (await res.json()))?.choices?.[0]?.message?.content ?? "").trim();
};

const stories = [];
for (const name of HELD) {
  let t = 0;
  const text = (await readFile(new URL(`../docs/voices/${name}.txt`, import.meta.url), "utf8")).replace(/^#.*$/gm, "").replace(/\[[^\]]*\]/g, "");
  const words = text.split(/\s+/).filter(Boolean).map((w) => { const start = t; t += 0.4; return { text: w, start, end: t }; });
  const own = planSequences(words, { topic: name }), drawn = [...own, ...planGeneral(words, { topic: name, taken: own })];
  const lines = [];
  for (let i = 0, from = 0; i < words.length; i += 1) {
    if (!/[.?!]["”']?$/.test(words[i].text) && i < words.length - 1) continue;
    const s = words.slice(from, i + 1), start = s[0].start, end = words[i].end;
    from = i + 1;
    if (!drawn.some((q) => start < q.end && q.start < end)) lines.push({ text: s.map((w) => w.text).join(" "), seconds: end - start });
  }
  stories.push({ name, duration: t, lines, picked: /** @type {any[]} */ ([]), done: 0 });
}

const began = Date.now(), limit = Number(arg("--minutes", "30")) * 60_000;
const count = { asked: 0, none: 0, noWord: 0, refused: 0, kept: 0 };
// One line of each story in turn, so that a stopped run still speaks for all of them.
for (let i = 0; Date.now() - began < limit && stories.some((s) => i < s.lines.length); i += 1) {
  for (const s of stories) {
    const line = s.lines[i];
    if (!line || Date.now() - began >= limit) continue;
    s.done += 1;
    if (line.text.split(" ").length < 5 || /\?["”']?$/.test(line.text)) continue;
    count.asked += 1;
    const code = /g[A-Z][a-z]+\.[a-z]+/.exec(await ask(PICK, `LINE: ${line.text}`, 8))?.[0] ?? "";
    const [scene, action] = code.split(".");
    const say = OFFER.includes(scene) ? /** @type {any} */ (SCENES[scene].actions)[action]?.say : "";
    if (!say) { count.none += 1; continue; }
    if (!STILL[scene].test(line.text)) { count.noWord += 1; continue; }
    if (!/^yes/i.test(await ask(CHECK, `LINE: ${line.text}\nDRAWING: ${say}`, 3))) { count.refused += 1; continue; }
    count.kept += 1;
    s.picked.push({ code, say, seconds: line.seconds, text: line.text });
    console.log(`KEPT ${s.name.split("/")[1].slice(0, 5)} ${code} | ${line.text.slice(0, 150)}`);
  }
}
const minutes = (Date.now() - began) / 60_000;
const gain = stories.map((s) => { const seen = s.lines.slice(0, s.done).reduce((n, l) => n + l.seconds, 0), all = s.lines.reduce((n, l) => n + l.seconds, 0), got = s.picked.reduce((n, p) => n + p.seconds, 0); return { name: s.name, lines: s.lines.length, done: s.done, gain: seen ? 100 * got * (all / seen) / s.duration : 0 }; });
for (const g of gain) console.log(`STORY ${g.name}: ${g.done} of ${g.lines} undrawn lines asked, share gain about ${g.gain.toFixed(1)} points`);
console.log(`TOTAL ${minutes.toFixed(1)} min: ${JSON.stringify(count)}`);
const out = arg("--out", "run/draw-choose.json");
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify({ minutes, count, gain, picked: stories.flatMap((s) => s.picked.map((p) => ({ story: s.name, ...p }))) }, null, 1));
