/**
 * Eyes that never run out: a small open vision-language model (SmolVLM, render/asset-rank/local-eyes.py) runs on the
 * runner's own CPU and checks the top candidates of every shot. No key, no daily quota.
 *
 * Per picture it gives two tiny answers: yn ("Yes."/"No.": does it show the subject?) and kind (what the main thing
 * is, in a few words). This module turns them into a verdict in code:
 *   rejected when yn is No, or when kind is a flag, a sunset/sky/sea filler, a present-day politician or crowd of
 *   strangers, a text/book/slide page or a logo (unless the subject itself is about that: a film on a newspaper
 *   headline may show a newspaper).
 * A picture the model could not read is "unknown": never rejected on a guess, never counted as verified.
 *
 * Remote eyes (worker/vision-pool.mjs) are only the SECOND opinion: the hook (first 60 s) and disagreements.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { goodBonus, isKnownGood, remember } from "../picture-memory.mjs";
import { namesLine } from "../../engine/src/picture-engine.mjs";
import { ownVisionUrl, runOwnEyes } from "./own-eyes.mjs";

const run = promisify(execFile);

// Dec 17 eyes bench (50 labelled pairs, CPU): SmolVLM-500M 66% right, says yes to 36% of right pictures (run 50137004746);
// SmolVLM-Instruct (2.2B) 78% right, yes to 60%, the same 4% false yes (run 50137008775), at about 7x the time.
// The 500M answered "Building." to every Fresnel picture, so the larger one looks; ZUPONA_LOCAL_EYES_MODEL can choose.
export const LOCAL_MODEL = "HuggingFaceTB/SmolVLM-Instruct";
/** Candidates checked a shot, in rank order, before the shot gives up on real pictures. */
export const LOCAL_POOL = 3;
/** The hook: shots starting before this second get the remote second opinion. */
export const HOOK_SECONDS = 60;
/** How far the small model's "No" lowers a picture: under any unchecked candidate of a near score, never out of the shot. */
export const MISMATCH_COST = 1.5;

const OBJECTS = "rig|platform|ship|vessel|boat|fire|flame|oil|spill|bridge|dam|building|tower|plant|refinery|crane|helicopter|aircraft|plane|rocket|train|rescue|smoke|wreck|debris|ruins|tunnel|pipeline|reactor|engine|machine|worker";
const REJECT = /** @type {{ category: "flag" | "filler" | "people" | "text" | "logo", test: RegExp, unless: RegExp }[]} */ ([
  { category: "flag", test: /\b(flags?|banner|stars and stripes|patriotic)\b/i, unless: /\b(flags?|banner|embassy|anthem|nation)\b/i },
  { category: "filler", test: /\b(sunsets?|sunrises?|dusk|dawn|sky|clouds?|cloudy|horizon|sunbeams?|sunlight|silhouette)\b/i, unless: /\b(sunsets?|sunrises?|sky|clouds?|weather|storm|dawn)\b/i },
  { category: "people", test: /\b(politicians?|president|senator|congress(man|woman)?|candidate|podium|campaign|businessman|businesswoman|portrait of (a |an )?(man|woman|person|girl|boy)|smiling (man|woman|people)|selfie|crowd of (people|tourists))\b/i, unless: /\b(president|senator|congress|politicians?|hearing|testif|inquiry|commission|investigat|interview|portrait|victims?|survivors?|family|crowd|protest|funeral|memorial)\b/i },
  { category: "text", test: /\b(book pages?|pages? of a book|text slide|title card|screenshot|document|newspaper|paper|letter|presentation|slide|certificate|poster|pdf|handwriting|text)\b/i, unless: /\b(document|report|newspaper|headline|letter|memo|poster|blueprint|diagram|chart|map|page|text|book|record|log)\b/i },
  { category: "logo", test: /\b(logos?|brand|emblem|icon|trademark|watermark)\b/i, unless: /\b(logos?|brand|company|corporate|emblem)\b/i },
]);

const FILLER_WORDS = /\b(?:sunsets?|sunrises?|dusk|dawn|sky|skies|clouds?|cloudy|horizon|sunbeams?|sunlight|sun|silhouettes?|blue|orange|golden|gold|pink|purple|red|white|grey|gray|dark|bright|beautiful|dramatic|colorful|colourful|view|scene|image|picture|photo|photograph|of|the|a|an|and|with|over|in|at|on|under|above|behind|against|through|light|rays?|glow|evening|morning|night|daytime|day|clear|partly)\b/gi;
/** Whether the model's description names something besides sky, sun and light ("River, trees, mountains, sky"). @param {string} kind */
export function fillerHasThing(kind) {
  return String(kind ?? "").replace(FILLER_WORDS, " ").split(/[^a-z]+/i).some((w) => w.length >= 3);
}

/**
 * Sea/ocean/water is filler only when nothing in the answer says what happens on it.
 * @param {string} kind
 */
function bareWater(kind) {
  return /\b(sea|ocean|waves?|beach|water|shore|coast)\b/i.test(kind) && !new RegExp(`\\b(${OBJECTS})\\b`, "i").test(kind);
}

/** "Yes." -> true, "No." -> false, anything else null. @param {string} text */
export function parseYesNo(text) {
  const t = String(text ?? "").trim().toLowerCase();
  if (/^yes\b/.test(t)) return true;
  if (/^no\b/.test(t)) return false;
  return null;
}

/**
 * The verdict on one picture from the model's two short answers.
 * T3: a model "No" never overrules the picture's own record. When the record (title, caption, date) names the subject, the picture
 * counts as a match (category "record"); the model may still refuse only a hard finding (flag, filler, people, text, logo).
 * @param {{ yn?: string, kind?: string, ok?: boolean }} look @param {string} subject what the film's line or topic is about
 * @param {{ title?: string | null, caption?: string | null, year?: string | number | null } | null} [record]
 * @returns {{ ok: boolean | null, category: string, reason: string, yes: boolean | null }}
 */
export function decide(look, subject, record = null) {
  if (!look || look.ok === false) return { ok: null, category: "unknown", reason: "the model could not read the picture", yes: null };
  const kind = String(look.kind ?? "").replace(/\s+/g, " ").trim();
  const yes = parseYesNo(look.yn ?? "");
  const about = String(subject ?? "");
  for (const r of REJECT) {
    // A landscape the model lists with its sky ("River, trees, mountains, sky.") is no filler: only a picture that is MOSTLY
    // sky, sun or clouds is. selftest=teton (19 Dec): 142 of 182 checked pictures were refused as filler, mostly river and
    // canyon views, and their shots fell back to repeated pictures.
    if (r.category === "filler" && fillerHasThing(kind)) continue;
    if (r.test.test(kind) && !r.unless.test(about)) return { ok: false, category: r.category, reason: `shows ${kind.toLowerCase()} (${r.category})`, yes: false };
  }
  if (bareWater(kind) && !/\b(sea|ocean|wave|beach|coast|water|shore|offshore|flood|tsunami)\b/i.test(about)) return { ok: false, category: "filler", reason: `shows ${kind.toLowerCase()} (filler)`, yes: false };
  if (yes === false && record && namesLine({ title: `${record.title ?? ""} ${record.caption ?? ""} ${record.year ?? ""}` }, about) === true) return { ok: true, category: "record", reason: "its own record names the subject; the model's No is a doubt", yes: true };
  if (yes === false) return { ok: false, category: "mismatch", reason: `does not show the subject; it shows ${kind.toLowerCase() || "something else"}`, yes: false };
  return { ok: true, category: yes === true ? "verified" : "unread", reason: yes === true ? `shows the subject (${kind.toLowerCase()})` : `no clear answer; shows ${kind.toLowerCase()}`, yes };
}

/**
 * Run the local model on a list of pictures. When this job serves our own eyes (own-eyes.mjs, scripts/own-models.sh) they
 * look: more often right than SmolVLM on the labelled pairs, and faster. Without them, or if they fail, SmolVLM looks in
 * one process (the model loads once). A model named by hand (`o.model`) is always the one that runs.
 * @param {{ id: string, url: string, subject: string }[]} items
 * @param {{ python?: string, model?: string, batch?: number, size?: number, env?: Record<string, string | undefined>, timeoutSeconds?: number, runner?: typeof run, own?: typeof runOwnEyes, stats?: any, log?: (line: string) => void }} [o]
 * @returns {Promise<Map<string, { yn: string, kind: string, ok: boolean }>>}
 */
export async function runLocalEyes(items, o = {}) {
  const out = new Map();
  if (!items.length) return out;
  if (!o.model && ownVisionUrl({ ...process.env, ...(o.env ?? {}) })) {
    const t = Date.now();
    try { return await (o.own ?? runOwnEyes)(items, { env: { ...process.env, ...(o.env ?? {}) }, timeoutSeconds: o.timeoutSeconds, stats: o.stats }); }
    catch (e) {
      o.log?.(`Our own eyes stopped (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 160)}); SmolVLM looks instead.`);
      if (o.timeoutSeconds) o = { ...o, timeoutSeconds: Math.max(60, o.timeoutSeconds - Math.round((Date.now() - t) / 1000)) };
    }
  }
  const dir = await mkdtemp(join(tmpdir(), "local-eyes-"));
  try {
    const seconds = o.timeoutSeconds ?? 1500;
    // The model stops itself 30 s before the kill and keeps what it saw; a kill still leaves the verdicts written so far.
    await writeFile(join(dir, "req.json"), JSON.stringify({ model: o.model ?? LOCAL_MODEL, batch: o.batch ?? 4, size: o.size ?? 384, deadline: Date.now() / 1000 + Math.max(30, seconds - 30), items }));
    const script = new URL("./local-eyes.py", import.meta.url).pathname;
    const python = o.python ?? o.env?.ZUPONA_RANK_PYTHON ?? "python3";
    /** @type {any} */
    let failed = null;
    try { await (o.runner ?? run)(python, [script, "--req", join(dir, "req.json"), "--out", join(dir, "out.json")], { maxBuffer: 1 << 26, timeout: seconds * 1000, env: { ...process.env, ...(o.env ?? {}) } }); }
    catch (e) { failed = e; }
    /** @type {any} */
    let ans = null;
    try { ans = JSON.parse(await readFile(join(dir, "out.json"), "utf8")); } catch { if (failed) throw failed; throw new Error("local eyes wrote no answer"); }
    for (const it of ans.items ?? []) out.set(String(it.id), { yn: String(it.yn ?? ""), kind: String(it.kind ?? ""), ok: it.ok === true });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  return out;
}

/** @typedef {{ s: any, ranked: { c: any, total: number }[], start?: number }} PlanShot */

/**
 * The gate: for every shot, look at the top candidates (the best first, `pool` at most) with the local eyes.
 * A rejected candidate leaves the shot's list; the verified one moves to the front. A shot where every checked
 * candidate was rejected keeps NO real picture (the caller's own no-pick path draws the beat's kit graphic or holds a
 * verified one); it is never given an unverified filler. A shot nobody could read keeps its list (never starved).
 *
 * Candidates are looked at in rounds (the best of each shot first), so a shot whose first picture passes costs one look.
 *
 * @param {PlanShot[]} plan
 * @param {{
 *   subjectOf: (s: any) => string,
 *   look: (items: { id: string, url: string, subject: string }[], seconds?: number) => Promise<Map<string, { yn: string, kind: string, ok: boolean }>>,
 *   budgetSeconds?: number, now?: () => number,
 *   memory?: any, topic?: string, pool?: number, trusted?: ((c: any) => boolean) | null,
 *   second?: ((question: string, url: string) => Promise<string>) | null, secondMax?: number,
 *   log?: (line: string) => void,
 * }} o
 */
export async function eyesGate(plan, o) {
  const pool = Math.max(1, o.pool ?? LOCAL_POOL);
  const log = o.log ?? (() => {});
  const stats = { checked: 0, rejected: 0, flags: 0, filler: 0, people: 0, text: 0, logo: 0, mismatch: 0, unread: 0, remote: 0, goodReused: 0, shotsEmptied: 0, trusted: 0 };
  /** @type {any[]} */
  const verdicts = [];
  const state = plan.map((p) => ({ p, verified: /** @type {any} */ (null), tried: 0, done: !p.ranked.length || !o.subjectOf(p.s), rejects: 0, unreads: 0 }));
  const memory = o.memory ?? null;

  // One budget for all rounds together: given per round, 3 rounds of 25 minutes can still outrun the 60-minute step.
  const now = o.now ?? Date.now;
  const ends = o.budgetSeconds ? now() + o.budgetSeconds * 1000 : Infinity;

  for (let round = 0; round < pool; round += 1) {
    const left = Math.floor((ends - now()) / 1000);
    if (left < 60) { log(`Local eyes stop after round ${round}: their time is used; the rest keep their ranked order.`); break; }
    /** @type {{ id: string, url: string, subject: string }[]} */
    const items = [];
    /** @type {Map<string, { st: any, x: any }>} */
    const owner = new Map();
    for (const st of state) {
      if (st.done || st.verified) continue;
      const x = st.p.ranked.find((/** @type {any} */ r) => !st.seen?.has(r.c.id));
      if (!x) { st.done = true; continue; }
      (st.seen ??= new Set()).add(x.c.id);
      const url = x.c.previewUrl ?? x.c.mediaUrl ?? "";
      const id = `${st.p.s.id}|${x.c.id}`;
      // The film's own bank picture, named as the event in its own record: verified by provenance, no look needed.
      if (o.trusted?.(x.c)) { st.verified = x; stats.trusted = (stats.trusted ?? 0) + 1; st.tried += 1; continue; }
      // Verified before, on this topic: no look needed.
      if (memory && isKnownGood(memory, url)) { st.verified = x; stats.goodReused += 1; st.tried += 1; continue; }
      items.push({ id, url, subject: o.subjectOf(st.p.s) });
      owner.set(id, { st, x });
    }
    if (!items.length) break;
    let got = new Map();
    try { got = await o.look(items, Number.isFinite(left) ? left : undefined); } catch (e) { log(`Local eyes stopped (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 200)}).`); break; }
    for (const [id, { st, x }] of owner) {
      const look = got.get(id);
      const subject = o.subjectOf(st.p.s);
      const v = decide(look ?? { ok: false }, subject, x.c);
      st.tried += 1;
      if (v.ok === null) { stats.unread += 1; st.unreads += 1; continue; }
      stats.checked += 1;
      const url = x.c.previewUrl ?? x.c.mediaUrl ?? "";
      verdicts.push({ shot: String(st.p.s.id), id: x.c.id, url, subject: subject.slice(0, 160), yn: look?.yn, kind: look?.kind, ok: v.ok, category: v.category, reason: v.reason });
      // A small local model cannot tell WHICH hotel or bridge a picture shows: its "does not show the subject" is a doubt,
      // not a fact, and written down it refused 449 pictures of the next Hyatt film before anyone looked (run 47484258816,
      // 0 of 104 shots got a picture). Only its yes and its hard findings (flag, filler, people, text, logo) are remembered.
      if (memory && v.category !== "mismatch" && v.category !== "record") remember(memory, { url, topic: o.topic, beat: String(st.p.s.sentence ?? ""), yes: v.ok, reason: v.reason });
      if (v.ok) { st.verified = x; continue; }
      // T4 (Dec 17): the small model's bare "does not show it" is a doubt (it answered "Photograph." or a copied word to
      // most pictures, and its No emptied 12 of 16 Fresnel shots). It lowers the picture under any unchecked one and
      // never empties a shot: OpenCLIP's on-topic ranking and the hard findings (flag, filler, people, text, logo) decide.
      if (v.category === "mismatch") { x.total -= MISMATCH_COST; x.doubted = true; stats.mismatch += 1; stats.doubted = (stats.doubted ?? 0) + 1; st.doubts = (st.doubts ?? 0) + 1; continue; }
      stats.rejected += 1;
      st.rejects += 1;
      if (v.category === "flag") stats.flags += 1; else if (v.category === "filler") stats.filler += 1; else if (v.category === "people") stats.people += 1; else if (v.category === "text") stats.text += 1; else if (v.category === "logo") stats.logo += 1; else stats.mismatch += 1;
      st.p.ranked = st.p.ranked.filter((/** @type {any} */ r) => r !== x);
    }
    log(`Local eyes round ${round + 1}: ${items.length} picture(s) looked at, ${stats.rejected} rejected so far.`);
  }

  // Second opinion from the remote eyes: the hook (first 60 s) and the shots the local eyes could not read.
  if (o.second) {
    let left = o.secondMax ?? 40;
    for (const st of state) {
      if (left <= 0) break;
      const x = st.verified;
      if (!x || !(Number(st.p.s.start ?? st.p.start ?? 1e9) < HOOK_SECONDS)) continue;
      const url = x.c.previewUrl ?? x.c.mediaUrl ?? "";
      let text = "";
      left -= 1;
      try { text = await o.second(`Does this picture show: ${o.subjectOf(st.p.s).slice(0, 200)}? It must not be a flag, a sunset, the sky, a present-day politician, a book page or a logo. Answer Yes or No, then a short reason.`, url); } catch { continue; }
      const yes = parseYesNo(text);
      if (yes === null) continue;
      stats.remote += 1;
      if (yes === false) {
        stats.rejected += 1; stats.mismatch += 1;
        verdicts.push({ shot: String(st.p.s.id), id: x.c.id, url, subject: o.subjectOf(st.p.s).slice(0, 160), ok: false, category: "remote-second-opinion", reason: `remote eyes: ${text.slice(0, 100)}` });
        if (memory) remember(memory, { url, topic: o.topic, beat: String(st.p.s.sentence ?? ""), yes: false, reason: `remote second opinion: ${text.slice(0, 100)}` });
        st.p.ranked = st.p.ranked.filter((/** @type {any} */ r) => r !== x);
        st.verified = null;
      }
    }
  }

  for (const st of state) {
    if (st.verified) {
      const x = st.verified;
      x.total += 1; // the verified picture sorts ahead of anything unchecked; no threshold is touched
      x.total += memory ? goodBonus(memory, x.c, String(st.p.s.sentence ?? "")) : 0;
      st.p.ranked.sort((/** @type {any} */ a, /** @type {any} */ b) => b.total - a.total);
      x.verified = true;
    } else if (st.rejects >= pool && !st.unreads) {
      // Every checked candidate was refused: no unverified filler takes the shot (the no-pick path draws the beat's kit graphic).
      st.p.ranked = [];
      stats.shotsEmptied += 1;
    }
  }
  return { stats, verdicts };
}

/** The one line a film logs and who-worked shows. @param {ReturnType<typeof newStats> | any} st @param {{ refused?: number, reused?: number }} [mem] */
export function eyesLine(st, mem = {}) {
  return `eyes: ${st.checked} checked locally, ${st.rejected} rejected (flags ${st.flags}, filler ${st.filler}, people ${st.people}, text ${st.text}${st.unread ? `, unread ${st.unread}` : ""})${st.doubted ? `, ${st.doubted} doubted by the small model and only lowered` : st.mismatch ? `, not the line ${st.mismatch}` : ""}, ${st.remote} remote second opinions; memory: ${mem.refused ?? 0} known-bad refused, ${(mem.reused ?? 0) + (st.goodReused ?? 0)} known-good reused${st.trusted ? `; ${st.trusted} bank picture(s) trusted by their own record` : ""}`;
}

/** @returns {{ checked: number, rejected: number, flags: number, filler: number, people: number, text: number, remote: number, goodReused: number }} */
export function newStats() { return { checked: 0, rejected: 0, flags: 0, filler: 0, people: 0, text: 0, remote: 0, goodReused: 0 }; }
