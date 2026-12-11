#!/usr/bin/env node
/**
 * Role eval runner. Scores a brain role on its eval cases (engine/src/role-eval.mjs).
 *
 *   node tools/role-eval/run.mjs --role director --mode fixture              # CI: scores the stored golden answers, no network
 *   node tools/role-eval/run.mjs --role director --mode live --variant v1    # asks a free brain (Groq) and scores
 *
 * Live mode costs nothing (Groq free tier through the proxy/Worker key; the key is never printed). Answers are
 * cached by (role, variant, model, case) so a re-run of the same variant does not ask again.
 * Flags: --model <groq model>  --cases N  --cache <dir>  --json
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { directorCases, SCORERS } from "../../engine/src/role-eval.mjs";
import { DIRECTOR_SYSTEM, DIRECTOR_SYSTEM_V2, directorBrief, filmGenre, filmWorld } from "../../engine/src/shot-plan.mjs";
import { roleCraft } from "../../engine/src/role-craft.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const data = join(here, "../../engine/data/role-eval");
const arg = (/** @type {string} */ k, d = "") => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };

/** The prompt each role variant sends. v1 = what production sends today. */
export function systemFor(role, variant) {
  if (role === "director") {
    if (variant === "v1") return `${DIRECTOR_SYSTEM}\n\n${roleCraft("V3")}`;
    if (variant === "v2") return `${DIRECTOR_SYSTEM_V2}\n\n${roleCraft("V3")}`;
    throw new Error(`unknown variant ${role}:${variant}`);
  }
  throw new Error(`no live prompt for role ${role}`);
}

/** @param {any} c */
function userFor(c) {
  const scenes = c.scenes.map((s, i) => ({ ...s, id: i, from: 0, to: 0, words: [] }));
  const world = filmWorld({ scenes, topic: c.topic });
  return `${directorBrief(world, filmGenre(world, null, c.topic), c.topic)}\n\n${c.input}`;
}

/** One Groq call; retries on the minute limit. @returns {Promise<string>} */
async function groq(model, system, user, maxTokens) {
  for (let t = 0; t < 5; t++) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY || "proxy-injected"}` }, body: JSON.stringify({ model, temperature: 0.2, max_tokens: maxTokens, messages: [{ role: "system", content: system }, { role: "user", content: user }] }) });
    if (r.status === 429 || r.status === 503) { const wait = Number(r.headers.get("retry-after")) || 20; await new Promise((ok) => setTimeout(ok, Math.min(65, wait) * 1000)); continue; }
    if (!r.ok) throw new Error(`groq ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    return String(j.choices?.[0]?.message?.content ?? "");
  }
  throw new Error("groq: still limited after 5 tries");
}

export async function main() {
  const role = arg("role", "director"), mode = arg("mode", "fixture"), variant = arg("variant", "v1");
  const model = arg("model", "openai/gpt-oss-120b");
  const film = JSON.parse(readFileSync(join(data, "hyatt-scenes.json"), "utf8"));
  let cases = directorCases(film);
  const n = Number(arg("cases", "0")); if (n) cases = cases.slice(0, n);
  const golden = JSON.parse(readFileSync(join(data, `${role}-golden.json`), "utf8"));
  const score = SCORERS[role];
  const rows = [];
  const cache = arg("cache", join(process.env.TMPDIR || "/tmp", "role-eval-cache")); mkdirSync(cache, { recursive: true });
  for (const c of cases) {
    let answer, secs = 0;
    if (mode === "fixture") { answer = golden[c.id]; if (answer === undefined) continue; }
    else {
      const system = systemFor(role, variant), user = userFor(c);
      const key = join(cache, createHash("sha1").update([role, variant, model, system, user].join("\u0000")).digest("hex") + ".txt");
      if (existsSync(key)) answer = readFileSync(key, "utf8");
      else { const t0 = Date.now(); answer = await groq(model, system, user, Math.min(8000, 400 + c.scenes.length * 400)); secs = (Date.now() - t0) / 1000; writeFileSync(key, answer); }
    }
    const s = score(c, answer);
    rows.push({ id: c.id, score: s.score, parts: s.parts, secs });
  }
  const mean = rows.length ? Math.round((rows.reduce((a, r) => a + r.score, 0) / rows.length) * 10) / 10 : 0;
  if (process.argv.includes("--json")) console.log(JSON.stringify({ role, mode, variant, model, mean, rows }, null, 1));
  else { for (const r of rows) console.log(`${r.id}  ${String(r.score).padStart(3)}  ${Object.entries(r.parts).map(([k, p]) => `${k} ${p.got}/${p.max}`).join("  ")}${r.secs ? `  ${r.secs.toFixed(1)}s` : ""}`); console.log(`${role} ${variant} ${mode} ${mode === "live" ? model : ""} MEAN ${mean} over ${rows.length} cases`); }
  return { mean, rows };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
