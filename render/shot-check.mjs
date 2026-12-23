#!/usr/bin/env node
// D6: after the render, every picture shot is looked at again against the words said over it (free vision pool:
// Groq first, worker/vision-pool.mjs; never a paid API). A shot whose frame does not show what its words describe is
// reported with the frame's own description, so the picture step can re-pick it. Never stops a film.
//   node render/shot-check.mjs --film out/film.mp4 --timeline out/film.timeline.json --out out [--max 60] [--topic "..."]
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { spokenOver } from "../engine/src/blank-shots.mjs";
import { eyesPool } from "./eyes-pool.mjs";

const run = promisify(execFile);

/** @param {string} said @param {string} topic */
export function buildQuestion(said, topic) {
  return `A documentary${topic ? ` about "${topic}"` : ""} shows this picture while the narrator says: "${said}". `
    + `Does the picture plausibly show what those words describe, or a relevant documentary visual for the subject? `
    + `Reply with JSON only: {"fits":"yes"|"partly"|"no","saw":"what the picture shows, at most 10 words"}`;
}

/** @param {string} text @returns {{ fits: "yes" | "partly" | "no", saw: string } | null} */
export function parseVerdict(text) {
  const m = /\{[\s\S]*?\}/.exec(String(text ?? ""));
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const fits = String(j.fits ?? "").toLowerCase();
    if (!["yes", "partly", "no"].includes(fits)) return null;
    return { fits: /** @type {any} */ (fits), saw: String(j.saw ?? "").slice(0, 120) };
  } catch { return null; }
}

/**
 * The shots most at risk of showing the wrong picture, in the order they are checked: the opening 60 s (the hook)
 * first, then shots with no relevance score at all (no eyes verdict), then the lowest relevance. Kept in film order.
 * @param {any[]} shots @param {number} max
 */
export function atRiskShots(shots, max) {
  const risk = (/** @type {any} */ v) => (Number(v.start) < 60 ? -2 : Number.isFinite(Number(v.relevance)) && v.relevance !== null && v.relevance !== undefined ? Number(v.relevance) : -1);
  const ranked = shots.map((v, i) => ({ v, i, r: risk(v) })).sort((a, b) => a.r - b.r || a.i - b.i).slice(0, max);
  return ranked.sort((a, b) => a.i - b.i).map((x) => x.v);
}

/**
 * @param {{ timeline: any, topic?: string, max?: number, budgetMs?: number, now?: () => number, frame: (at: number) => Promise<string | null>, look: (question: string, dataUrl: string) => Promise<string>, log?: (l: string) => void }} o
 */
export async function checkShots(o) {
  const log = o.log ?? (() => {});
  const shots = (o.timeline?.video ?? []).filter((/** @type {any} */ v) => v.type === "clip" && v.url && !v.graphic);
  const chosen = atRiskShots(shots, o.max ?? 60);
  /** @type {any[]} */
  const failing = [];
  const tally = { yes: 0, partly: 0, no: 0, unread: 0 };
  // W20: a self-check that never fails the film must not cost the film 25 minutes: past its time budget the rest stays unread.
  const clock = o.now ?? Date.now, began = clock(), budget = o.budgetMs ?? 10 * 60_000;
  for (const v of chosen) {
    if (clock() - began > budget) { log(`shot-check: time budget of ${Math.round(budget / 60_000)} min used; the remaining shots stay unread`); break; }
    const said = spokenOver(o.timeline.captions ?? [], Number(v.start), Number(v.end)) || String(v.text ?? "");
    if (said.split(/\s+/).filter(Boolean).length < 3) continue;
    const frame = await o.frame((Number(v.start) + Number(v.end)) / 2).catch(() => null);
    if (!frame) { tally.unread += 1; continue; }
    const reply = await o.look(buildQuestion(said, o.topic ?? ""), frame).catch((/** @type {any} */ e) => { log(`shot-check: ${v.id} not read: ${String(e?.message ?? e).slice(0, 100)}`); return ""; });
    const verdict = parseVerdict(reply);
    if (!verdict) { tally.unread += 1; continue; }
    tally[verdict.fits] += 1;
    if (verdict.fits === "no") failing.push({ id: String(v.id), url: String(v.url), said: said.slice(0, 160), saw: verdict.saw, action: "re-pick" });
  }
  return { checked: tally.yes + tally.partly + tally.no, ...tally, failing };
}

async function main() {
  const a = process.argv.slice(2), get = (/** @type {string} */ k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : ""; };
  const film = get("--film"), tl = get("--timeline"), out = get("--out") || "out";
  if (!film || !tl || !existsSync(film) || !existsSync(tl)) { console.log("shot-check: needs --film and --timeline; skipped"); return; }
  mkdirSync(out, { recursive: true });
  const timeline = JSON.parse(readFileSync(tl, "utf8"));
  const pool = eyesPool(process.env, { log: (l) => console.log("- " + l) });
  const frame = async (/** @type {number} */ at) => {
    const f = join(out, ".shot-check.jpg");
    await run("ffmpeg", ["-v", "error", "-y", "-ss", at.toFixed(2), "-i", film, "-frames:v", "1", "-vf", "scale=448:-1", "-q:v", "4", f]);
    return `data:image/jpeg;base64,${readFileSync(f).toString("base64")}`;
  };
  // Groq's own vision model first (qwen/qwen3.8-27b reads pictures but the pool's name filter does not know it, so the pool
  // found "no model left" on the 10 Dec run); the free pool answers when Groq cannot.
  const groq = async (/** @type {string} */ q, /** @type {string} */ img) => {
    // The free tier allows about 7,000 input tokens a minute: wait out a 429 for as long as Groq says, a few times.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY || "dummy"}` }, body: JSON.stringify({ model: "qwen/qwen3.8-27b", max_tokens: 200, messages: [{ role: "user", content: [{ type: "text", text: q }, { type: "image_url", image_url: { url: img } }] }] }), signal: AbortSignal.timeout(60_000) });
      if (res.status === 429) {
        const said = /try again in ([\d.]+)s/i.exec(await res.text().catch(() => ""));
        await new Promise((r) => setTimeout(r, Math.min(30, Number(said?.[1] ?? 6)) * 1000 + 500));
        continue;
      }
      if (!res.ok) throw new Error(`groq ${res.status}`);
      return String((await res.json())?.choices?.[0]?.message?.content ?? "");
    }
    throw new Error("groq rate limit");
  };
  const look = async (/** @type {string} */ q, /** @type {string} */ img) => {
    // Our own eyes, when this job has them, are the pool's first: no shot waits for, or loses, a free day.
    if (process.env.ZUPONA_OWN_VISION_URL) return pool.look(q, img);
    try { return await groq(q, img); } catch { const x = await pool.look(q, img); return typeof x === "string" ? x : String(x?.text ?? x?.answer ?? JSON.stringify(x)); }
  };
  const r = await checkShots({ timeline, topic: get("--topic"), max: Number(get("--max")) || 60, frame, look, log: (l) => console.log(l) });
  writeFileSync(join(out, "shot-check.json"), JSON.stringify({ at: new Date().toISOString(), ...r }, null, 1));
  console.log(`shot-check: ${r.checked} read, ${r.yes} fit, ${r.partly} partly, ${r.no} do not fit, ${r.unread} unread`);
  for (const f of r.failing.slice(0, 12)) console.log(`  ${f.id}: "${f.said.slice(0, 60)}" shows "${f.saw}"`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => console.log("shot-check: skipped: " + (e?.message ?? e)));
