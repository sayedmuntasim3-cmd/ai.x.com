/**
 * The catalog of the owner's Drive library (Meta AI pictures and reels): every file listed once, by folder and serial number, with
 * what it really shows in plain words (the local eyes looked at it: render/asset-rank/library-look.py), its length and motion if it
 * is a clip, a quality grade, duplicates, and the topics it fits. The films read it (engine/src/owner-catalog.mjs) so a line gets the
 * file that truly shows what it says, and only when it is better than the outside picture.
 *
 *   node scripts/library-catalog.mjs fetch --shard 3 --of 24 --work w     frames of that shard's files + w/req.json for library-look.py
 *   node scripts/library-catalog.mjs recaption --ids ids.json --model m --shard 0 --of 12 --work w     better words for the files films pick
 *   node scripts/library-catalog.mjs merge-recaption --looks dir --out engine/data/owner-library-catalog.json
 *   node scripts/library-catalog.mjs merge --looks dir --topics t.json --out engine/data/owner-library-catalog.json
 *
 * Read only: Drive is only read through its public thumbnail and download addresses, never changed. No key, no cost.
 */
import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { thumbUrl, videoUrl } from "../engine/src/owner-index.mjs";
import { loadOwnerIndex } from "./owner-library-index.mjs";
import { smallPicture } from "../render/asset-rank/own-eyes.mjs";
import { SEEN_QUESTION } from "../engine/src/owner-choice.mjs";

const run = promisify(execFile);

/** Folder names as the owner named them on Drive (handoff DRIVE-MEDIA, 24 Dec). Public repo: names only, no account details. */
export const FOLDER_NAMES = {
  "1QyqWAWABNgkocxK4oPDHSKcQB3dS6fRi": "Engineering Disasters —", "1a8cG-ZjBVRo67AO_hmMogqtbC0Zy-_aQ": "Engineering Disasters —2",
  "1xx0TgDgOIR9Z8LxAAV5GVB41_0RgcX8E": "Engineering Disasters —3 mega project 3", "1nPGsY92uEIV_GmYE4Q6YtSeKIecoQSJ6": " Engineering",
  "1rdvTzgJUXQTJWa-0FA1wtGGW6ypou118": "Engineering clip", "1XUiYoeXVOuygSwVQpdE4yj0jO2FqS2As": "Engineering clip 2", "1JFM8o9OgBm2axSIq78Tw1dGwVRekKHL7": "Engineering clip 3",
  "1GIWNMN7oQrdpcMZFJS6t1L9R_nbwew6X": "Engineering", "110f1aEsHAnlPeteIMQKAmp2sgCuwC19_": "Engineering 2", "1HBmgtYROmvQMFj3QHakYtDxvffgPsuQ5": "Engineering 3",
  "1OJlWzZY7LGAJ9ikzlMb3qrxuvE321Izi": "Engineering 4", "1E7rhS50uHBb6xVIU8hJg91LcOhvuARju": "Engineering fight",
  "1BUd1cEkTiJZqjQr4C_YY-I8HcemsPNZb": "Engineering 5", "1XszNQBDNHDaHesjCEusMAD4w16GAvm9H": "Engineering 6", "1dfBReWLJT5ugPX2wdSRHuHnO8tRgssD9": "Engineering 7",
  // Added by the owner 28-31 Dec 2026 (both accounts), and the older "Success story" folder (another niche).
  "1FZMqvT3ugjYwsxVASRXn-fvts2eq7t_a": "Clips 6", "1l33N6Alc1pIvBBZauBxXrhDvYUJYJIQj": "Ein.... photo", "1RLl6HsFIpcJaf3qh1S8Beai-KgohHP7x": "Clips",
  "1YgAIL4G_5X6NBMvQZemCSwLnqhGjHgEO": "E....8", "16DHDXoWWt-1S64LLnBxpZ9xu0kb6WPi2": "E ...9", "1jZllYM88IvkNYwwUmADMJeH3LbryG9sK": "Success story",
};

/** The catalog as it stands, by file id (empty when there is none yet). */
async function previousCatalog(file = join("engine", "data", "owner-library-catalog.json")) {
  const c = await readFile(file, "utf8").then(JSON.parse, () => null);
  return new Map((c?.items ?? []).map((/** @type {any} */ f) => [f.id, f]));
}

/** What an earlier run saw of a file, in the shape a shard writes, so a run that looks only at new files keeps the rest. @param {any} f */
export function earlierLook(f) {
  if (!f?.caption) return null;
  return { caption: f.caption, ...(f.captionBy ? { captionBy: f.captionBy, captionOld: f.captionOld ?? null } : {}), ...(f.odd ? { odd: f.odd } : {}), ...(f.seenState ? { seenState: f.seenState } : {}), text: f.text ?? null, sharp: f.sharp ?? null, bright: f.bright ?? null, contrast: f.contrast ?? null, colour: f.colour ?? null,
    ...(f.type === "clip" ? { seconds: f.seconds ?? null, fps: f.fps ?? null, motion: f.motion ?? null, width: f.clipWidth ?? null, height: f.clipHeight ?? null, bytes: f.bytes ?? null } : {}) };
}

/** @param {string} url @param {string} file @param {number} max */
async function download(url, file, max) {
  for (let tries = 0; tries < 3; tries += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90_000), redirect: "follow" });
      if (res.ok && res.body) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 0 && buf.length <= max && !/^text\/html/.test(res.headers.get("content-type") ?? "")) { await writeFile(file, buf); return buf.length; }
        if (buf.length > max) return -1;
      }
      if (res.status === 404) return 0;
    } catch { /* tried again */ }
    await new Promise((r) => setTimeout(r, 2000 * 2 ** tries));
  }
  return 0;
}

/** @param {string} file */
async function probeClip(file) {
  try {
    const { stdout } = await run("ffprobe", ["-v", "error", "-user_agent", "Mozilla/5.0", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate:format=duration", "-of", "json", file], { timeout: 90_000 });
    const j = JSON.parse(stdout), s = j.streams?.[0] ?? {}, [n, d] = String(s.r_frame_rate ?? "0/1").split("/").map(Number);
    return { seconds: Math.round(Number(j.format?.duration ?? 0) * 10) / 10, width: s.width ?? 0, height: s.height ?? 0, fps: d ? Math.round((n / d) * 10) / 10 : 0 };
  } catch { return null; }
}

/** @param {{ shard: number, of: number, work: string, limit?: number, onlyNew?: boolean }} o */
export async function fetchShard(o) {
  // onlyNew: files the catalog already describes are not looked at again (the owner adds folders; a full run takes hours).
  const prev = o.onlyNew ? await previousCatalog() : new Map();
  const { rows } = await loadOwnerIndex(), all = rows.filter((r) => !earlierLook(prev.get(r.id))).filter((_, i) => i % o.of === o.shard);
  // A trial takes a few stills and a few clips.
  const mine = o.limit ? [...all.filter((r) => !r.video).slice(0, o.limit), ...all.filter((r) => r.video).slice(0, Math.ceil(o.limit / 4))] : all;
  const dir = join(o.work, "frames");
  await mkdir(dir, { recursive: true });
  /** @type {any[]} */ const items = [];
  /** @type {Record<string, any>} */ const meta = {};
  let n = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (n < mine.length) {
      const r = mine[n++], m = (meta[r.id] = { id: r.id });
      /** @type {string[]} */ const frames = [];
      if (r.video) {
        // ffmpeg reads the clip at its address and seeks with ranges: no full download, so a large clip costs no more than a small one.
        let src = videoUrl(r.id), p = await probeClip(src), local = "";
        if (!p || !(p.seconds > 0)) {
          local = join(dir, `${r.id}.mp4`);
          const bytes = await download(videoUrl(r.id), local, 200e6);
          m.bytes = bytes;
          p = bytes > 0 ? await probeClip(local) : null;
          src = local;
          if (!p || !(p.seconds > 0)) m.clipError = bytes < 0 ? "over 200 MB" : bytes === 0 ? "download failed" : "not a playable video";
        }
        if (p && p.seconds > 0) {
          Object.assign(m, p);
          for (const [k, at] of [0.15, 0.5, 0.85].entries()) {
            const out = join(dir, `${r.id}-${k}.jpg`);
            try { await run("ffmpeg", ["-v", "error", "-y", "-ss", String(p.seconds * at), "-i", src, "-frames:v", "1", "-vf", "scale=768:-2", out], { timeout: 120_000 }); frames.push(out); } catch { /* a frame less */ }
          }
        }
        if (local) await run("rm", ["-f", local]);
      }
      if (!frames.length) {
        const out = join(dir, `${r.id}.jpg`);
        if ((await download(thumbUrl(r.id, 768), out, 8e6)) > 0) frames.push(out); else m.thumbError = "thumbnail failed";
      }
      items.push({ id: r.id, frames });
    }
  }));
  await writeFile(join(o.work, "req.json"), JSON.stringify({ model: "none", batch: 4, size: 384, deadline: Date.now() / 1000 + 5.0 * 3600, items }));
  await writeFile(join(o.work, "meta.json"), JSON.stringify(meta));
  console.log(`library-catalog: shard ${o.shard}/${o.of}: ${mine.length} files, ${items.filter((i) => i.frames.length).length} with frames, ${mine.filter((r) => r.video).length} clips.`);
}

/**
 * Our own eyes (Qwen3-VL-2B on this runner, scripts/own-models.sh) describe each file in one sentence: the very question a film's
 * second look asks (owner-choice.mjs SEEN_QUESTION), so the catalog's words can stand in for it. Written into out.json as it goes.
 * @param {{ work: string, base: string, hours?: number }} o
 */
export async function lookShard(o) {
  const req = JSON.parse(await readFile(join(o.work, "req.json"), "utf8")), file = join(o.work, "out.json");
  const out = JSON.parse(await readFile(file, "utf8").catch(() => "{\"items\":[]}"));
  const byId = new Map(out.items.map((/** @type {any} */ r) => [r.id, r]));
  const ends = Date.now() + (o.hours ?? 5) * 3600_000, t0 = Date.now();
  let done = 0, failed = 0;
  for (const it of req.items) {
    if (Date.now() > ends) { console.log(`library-catalog: time is up after ${done}; the rest stay undescribed.`); break; }
    const row = byId.get(it.id) ?? { id: it.id };
    byId.set(it.id, row);
    if (row.caption || !it.frames.length) continue;
    try {
      const image = await smallPicture(it.frames[Math.floor(it.frames.length / 2)], { size: 448 });
      const res = await fetch(`${o.base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(180_000),
        body: JSON.stringify({ messages: [{ role: "user", content: [{ type: "image_url", image_url: { url: image } }, { type: "text", text: SEEN_QUESTION }] }], temperature: 0, max_tokens: 48 }) });
      if (!res.ok) throw new Error(`own eyes ${res.status}`);
      row.caption = String((await res.json())?.choices?.[0]?.message?.content ?? "").replace(/\s+/g, " ").trim() || null;
      done += 1;
    } catch (e) { failed += 1; row.error = String(/** @type {any} */ (e)?.message ?? e).slice(0, 120); }
    if ((done + failed) % 20 === 0) {
      await writeFile(file, JSON.stringify({ ...out, items: [...byId.values()] }));
      console.log(`library-catalog: ${done} described, ${failed} failed (${Math.round((Date.now() - t0) / 1000)}s)`);
    }
  }
  await writeFile(file, JSON.stringify({ ...out, items: [...byId.values()] }));
  console.log(`library-catalog: ${done} described, ${failed} failed in ${Math.round((Date.now() - t0) / 1000)}s.`);
}

/** Bits that differ between two 16-hex-digit picture hashes. @param {string} a @param {string} b */
export function hamming(a, b) {
  if (!a || !b || a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i += 4) { let x = parseInt(a.slice(i, i + 4), 16) ^ parseInt(b.slice(i, i + 4), 16); while (x) { d += x & 1; x >>= 1; } }
  return d;
}

/** Five bands of a 64-bit hash: two hashes within 4 bits share at least one band whole (pigeonhole), so only those are compared. */
const bands = (/** @type {string} */ h) => [0, 13, 26, 39, 52].map((at, i) => `${i}:${(BigInt("0x" + h) >> BigInt(at)) & ((1n << 13n) - 1n)}`);
/** @param {Map<string, any[]>} m @param {string} h */
function findNear(m, h) {
  if (!/^[0-9a-f]{16}$/.test(h ?? "")) return null;
  for (const b of bands(h)) for (const f of m.get(b) ?? []) if (hamming(f.phash, h) <= 4) return f;
  return null;
}
/** @param {Map<string, any[]>} m @param {string} h @param {any} f */
function addNear(m, h, f) { if (!/^[0-9a-f]{16}$/.test(h)) return; for (const b of bands(h)) { const l = m.get(b) ?? []; l.push(f); m.set(b, l); } }

/**
 * A grade from 1 to 10 and whether a film may use the file. Measured numbers only; the caption says what it shows.
 * @param {any} f a merged catalog row @returns {{ grade: number, usable: boolean, why: string[] }}
 */
export function gradeFile(f) {
  /** @type {string[]} */ const why = [];
  if (!f.caption) return { grade: 0, usable: false, why: [f.error || f.clipError || f.thumbError || "the eyes could not see it"] };
  let g = 6;
  if (f.aesthetic != null) g += Math.max(-2, Math.min(2, (f.aesthetic - 5) * 1.5));
  if (f.sharp != null) { if (f.sharp < 150) { g -= 2; why.push("blurry"); } else if (f.sharp > 400) g += 0.5; }
  if (f.contrast != null && f.contrast < 25) { g -= 1; why.push("flat, low contrast"); }
  if (f.bright != null && (f.bright < 35 || f.bright > 225)) { g -= 1; why.push(f.bright < 35 ? "very dark" : "washed out"); }
  if (f.text?.mark) { g -= 2; why.push(`a credit, logo or watermark ("${f.text.words}")`); }
  else if (f.text?.area > 0.04) { g -= 2; why.push(`written text over the picture ("${f.text.words}")`); }
  else if (f.text?.boxes) { g -= 0.3; why.push("signs or labels inside the scene"); }
  if (f.video) { if (f.seconds && f.seconds < 2) { g -= 1; why.push("clip under 2 s"); } if (f.motion != null && f.motion < 1) why.push("clip barely moves"); }
  if (f.duplicateOf) why.push(`same picture as #${f.duplicateOf}`);
  const grade = Math.round(Math.max(1, Math.min(10, g)) * 10) / 10;
  const usable = grade >= 4.5 && !f.duplicateOf && !why.includes("blurry") && !f.text?.mark && !(f.text?.area > 0.04);
  return { grade, usable, why, ...(f.text?.mark ? { mark: true } : {}) };
}

/** @param {{ looks: string, topics: string, out: string, md?: string }} o */
export async function mergeCatalog(o) {
  const { rows } = await loadOwnerIndex();
  /** @type {Record<string, any>} */ const seen = {};
  for (const d of await readdir(o.looks)) {
    const base = join(o.looks, d);
    if (!(await stat(base)).isDirectory()) continue;
    const meta = JSON.parse(await readFile(join(base, "meta.json"), "utf8").catch(() => "{}"));
    const look = JSON.parse(await readFile(join(base, "out.json"), "utf8").catch(() => "{\"items\":[]}"));
    for (const id of Object.keys(meta)) seen[id] = { ...meta[id] };
    for (const l of look.items) seen[l.id] = { ...(seen[l.id] ?? {}), ...l };
  }
  // A file no shard of this run looked at keeps what an earlier run saw.
  const prev = await previousCatalog(o.out);
  // A file the bigger eyes described (recaption below) keeps their words, whatever the small eyes say on a new full run.
  for (const [id, f] of prev) if (!seen[id]?.caption || f.captionBy) { const e = earlierLook(f); if (e) seen[id] = { ...e, ...(seen[id] ?? {}), caption: e.caption, ...(f.captionBy ? { captionBy: f.captionBy, captionOld: f.captionOld ?? null, odd: f.odd, seenState: f.seenState } : {}) }; }
  const topics = JSON.parse(await readFile(o.topics, "utf8").catch(() => "{}"));
  /** @type {Record<string, number>} */ const serialIn = {};
  /** @type {any[]} */ const files = [];
  /** @type {Map<string, any[]>} */ const byHash = new Map();
  for (const r of rows) {
    const folder = FOLDER_NAMES[r.folder] ?? r.folder, s = (serialIn[r.folder] = (serialIn[r.folder] ?? 0) + 1), t = topics.items?.[r.id] ?? {}, l = seen[r.id] ?? {};
    const f = {
      n: files.length + 1, folder, serial: s, id: r.id, type: r.video ? "clip" : "picture", ai: r.ai,
      ...(r.video ? { seconds: l.seconds ?? null, fps: l.fps ?? null, motion: l.motion ?? null, clipWidth: l.width ?? null, clipHeight: l.height ?? null, bytes: l.bytes ?? null } : {}),
      caption: l.caption ?? null, text: l.text ?? null, sharp: l.sharp ?? null, bright: l.bright ?? null, contrast: l.contrast ?? null, colour: l.colour ?? null,
      aesthetic: t.aesthetic ?? null, subject: t.subject ?? null, films: t.films ?? [], phash: r.phash,
      ...(l.captionBy ? { captionBy: l.captionBy, captionOld: l.captionOld ?? null } : {}), ...(l.odd ? { odd: l.odd } : {}), ...(l.seenState ? { seenState: l.seenState } : {}),
      ...(l.error ? { error: l.error } : {}), ...(l.clipError ? { clipError: l.clipError } : {}), ...(l.thumbError ? { thumbError: l.thumbError } : {}),
    };
    // A near-same picture (hash within 4 bits) found earlier: this one is the duplicate.
    const dup = findNear(byHash, r.phash);
    if (dup) /** @type {any} */ (f).duplicateOf = dup.n; else if (r.phash) addNear(byHash, r.phash, f);
    Object.assign(f, gradeFile(f));
    files.push(f);
  }
  const looked = files.filter((f) => f.caption).length;
  await writeFile(o.out, JSON.stringify({ made: new Date().toISOString(), model: "Qwen3-VL-2B (own eyes) + RapidOCR + OpenCLIP ViT-B-32", files: files.length, looked, folders: Object.values(FOLDER_NAMES), items: files }).replace(/\},\{/g, "},\n{"));
  console.log(`library-catalog: ${files.length} files, ${looked} looked at, ${files.filter((f) => f.usable).length} usable, ${files.filter((f) => f.duplicateOf).length} duplicates.`);
}

/**
 * The question for the bigger eyes (31 Dec 2026). The 2B eyes' one short sentence left out what a picture is of, and films picked wrong
 * files by it. Absent things are not to be named: categories and picture rules read the words ("no fire" would read as fire).
 */
export const DETAIL_QUESTION = "Describe this picture for a documentary film editor. "
  + "Begin your answer with STATE: followed by exactly one of these words: standing, building, collapsed, fire, flood, rescue, inspection. It says what is happening to the main thing (standing when it is whole and calm). Then a full stop. "
  + "Then two or three short sentences. First name the main structure or thing exactly. Do not guess what it is part of: call a building site a building site unless a dam or bridge is plainly seen. "
  + "Only if the picture is a textbook-style cut-away, the earth sliced like a diagram to show what is under it, begin with the words A cross-section; a photograph of an open pit is not one. "
  + "Then what else matters: people and what they are doing, vehicles or ships, water, fire, smoke or debris, and any writing you can read. Say old photograph only if it looks like one. "
  + "Mention only what you can see and never say what is not there. Last, only for a clear fault (extra limbs, melted objects, garbled lettering), a line starting with Odd:";

/** The model's state words as the category tree's states (engine/src/owner-category.mjs STATES, plus "standing"). */
const SEEN_STATE = Object.freeze({ standing: "standing", building: "construction", collapsed: "collapse", fire: "fire", flood: "flood", rescue: "rescue", inspection: "investigation" });
/** A sentence or tail that names what is not there ("No dams or levees are visible"): category and picture rules read words, so it must go. */
const ABSENT = /(^|(?<=[.!?]\s))(no|neither|there (is|are) no)\b[^.!?]*[.!?]|(,?\s*\b(and|with)|,)\s+no\s+[^.!?;]*(?=[.!?;])/gi;

/** The answer as caption, state and, apart, what looks wrong (never matched against a line). A cut-off last sentence is dropped. @param {string} text */
export function detailAnswer(text) {
  const [body, ...rest] = String(text ?? "").replace(/\*\*/g, "").split(/\bOdd:/);
  // "STATE: collapsed." The model has also written "STATE: and collapsed," and "STATE: building site"; a copied list names no state.
  const said = /\bSTATE:\s*(?:(?:and|one)\s+)?((?:(?:standing|building(?: site)?|collapsed|fire|flood|rescue|inspection)\b[\s,]*)+)[.;:—-]?/i.exec(body);
  const named = (said?.[1] ?? "").toLowerCase().match(/standing|building|collapsed|fire|flood|rescue|inspection/g) ?? [];
  const state = named.length === 1 ? SEEN_STATE[/** @type {keyof typeof SEEN_STATE} */ (named[0])] : null;
  const flat = (said ? body.replace(said[0], " ") : body).replace(/\s+/g, " ").trim().replace(ABSENT, "").replace(/\s+/g, " ").trim();
  const caption = /[.!?"”]$/.test(flat) ? flat : flat.slice(0, Math.max(flat.lastIndexOf("."), flat.lastIndexOf("!"), flat.lastIndexOf("?")) + 1) || flat;
  const odd = rest.join(" ").replace(/\s+/g, " ").trim();
  return { caption: caption || null, state, odd: /^(none|no\b|nothing|n\/a)/i.test(odd) || !odd ? null : odd };
}

/**
 * The bigger eyes on the files films pick or nearly pick (engine/data/library-recaption-ids.json, scripts/library-recaption-list.mjs).
 * Resumable: a file this model already described (in the catalog, or in this shard's out.json) is not looked at again.
 * @param {{ work: string, base: string, ids: string, model: string, shard: number, of: number, hours?: number, limit?: number }} o
 */
export async function recaptionShard(o) {
  const list = JSON.parse(await readFile(o.ids, "utf8")).ids, prev = await previousCatalog();
  const mine = list.filter((/** @type {string} */ id) => prev.has(id) && prev.get(id).captionBy !== o.model).filter((/** @type {string} */ _, /** @type {number} */ i) => i % o.of === o.shard);
  const file = join(o.work, "out.json"), dir = join(o.work, "frames");
  await mkdir(dir, { recursive: true });
  const out = JSON.parse(await readFile(file, "utf8").catch(() => "{\"items\":[]}"));
  const done = new Set(out.items.filter((/** @type {any} */ r) => r.caption).map((/** @type {any} */ r) => r.id));
  const ends = Date.now() + (o.hours ?? 5) * 3600_000, t0 = Date.now();
  let n = 0, failed = 0;
  for (const id of o.limit ? mine.slice(0, o.limit) : mine) {
    if (Date.now() > ends) { console.log(`library-catalog: time is up after ${n}; the rest keep their old words.`); break; }
    if (done.has(id)) continue;
    const frame = join(dir, `${id}.jpg`);
    try {
      let got = false;
      if (prev.get(id).type === "clip") {
        const seconds = Number(prev.get(id).seconds) || 2;
        got = await run("ffmpeg", ["-v", "error", "-y", "-ss", String(seconds / 2), "-i", videoUrl(id), "-frames:v", "1", "-vf", "scale=768:-2", frame], { timeout: 120_000 }).then(() => true, () => false);
      }
      if (!got && !((await download(thumbUrl(id, 768), frame, 8e6)) > 0)) throw new Error("no picture");
      const image = await smallPicture(frame, { size: 768 });
      const res = await fetch(`${o.base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(600_000),
        body: JSON.stringify({ messages: [{ role: "user", content: [{ type: "image_url", image_url: { url: image } }, { type: "text", text: DETAIL_QUESTION }] }], temperature: 0, max_tokens: 160, chat_template_kwargs: { enable_thinking: false } }) });
      if (!res.ok) throw new Error(`own eyes ${res.status}`);
      const a = detailAnswer((await res.json())?.choices?.[0]?.message?.content);
      if (!a.caption) throw new Error("empty answer");
      out.items.push({ id, ...a, by: o.model });
      n += 1;
    } catch (e) { failed += 1; console.log(`library-catalog: ${id}: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}`); }
    await run("rm", ["-f", frame]);
    if ((n + failed) % 5 === 0) {
      await writeFile(file, JSON.stringify(out));
      console.log(`library-catalog: ${n} of ${mine.length} described again, ${failed} failed (${Math.round((Date.now() - t0) / 1000)}s)`);
    }
  }
  await writeFile(file, JSON.stringify(out));
  console.log(`library-catalog: ${n} described again, ${failed} failed in ${Math.round((Date.now() - t0) / 1000)}s.`);
}

/** The new words into the catalog. The old caption stays in captionOld; captionBy names the model. @param {any} catalog @param {{ id: string, caption: string, state?: string | null, odd?: string | null, by: string }[]} items @returns {number} */
export function applyRecaption(catalog, items) {
  const by = new Map(items.filter((r) => r.caption).map((r) => [r.id, r]));
  let n = 0;
  for (const f of catalog.items) {
    const r = by.get(f.id);
    if (!r || !f.caption) continue;
    f.captionOld ??= f.caption;
    f.caption = r.caption;
    f.captionBy = r.by;
    if (r.odd) f.odd = r.odd; else delete f.odd;
    if (r.state) f.seenState = r.state; else delete f.seenState;
    n += 1;
  }
  return n;
}

/** @param {{ looks: string, out: string }} o */
export async function mergeRecaption(o) {
  const catalog = JSON.parse(await readFile(o.out, "utf8"));
  /** @type {any[]} */ const items = [];
  for (const d of await readdir(o.looks)) items.push(...JSON.parse(await readFile(join(o.looks, d, "out.json"), "utf8").catch(() => "{\"items\":[]}")).items);
  const n = applyRecaption(catalog, items);
  await writeFile(o.out, JSON.stringify(catalog).replace(/\},\{/g, "},\n{"));
  console.log(`library-catalog: ${n} files have new words (${catalog.items.filter((/** @type {any} */ f) => f.captionBy).length} in all).`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { values: a } = parseArgs({ args: rest, options: { "only-new": { type: "boolean" }, limit: { type: "string" }, shard: { type: "string" }, of: { type: "string" }, work: { type: "string" }, looks: { type: "string" }, ids: { type: "string" }, model: { type: "string" }, topics: { type: "string" }, out: { type: "string" } } });
  if (cmd === "fetch") await fetchShard({ shard: Number(a.shard), of: Number(a.of), work: String(a.work), limit: Number(a.limit ?? 0), onlyNew: Boolean(a["only-new"]) });
  else if (cmd === "look") await lookShard({ work: String(a.work), base: String(process.env.ZUPONA_OWN_VISION_URL ?? "http://127.0.0.1:8091/v1") });
  else if (cmd === "merge") await mergeCatalog({ looks: String(a.looks), topics: String(a.topics), out: String(a.out) });
  else if (cmd === "recaption") await recaptionShard({ work: String(a.work), base: String(process.env.ZUPONA_RECAPTION_URL ?? "http://127.0.0.1:8097/v1"), ids: String(a.ids), model: String(a.model), shard: Number(a.shard), of: Number(a.of), limit: Number(a.limit ?? 0) });
  else if (cmd === "merge-recaption") await mergeRecaption({ looks: String(a.looks), out: String(a.out) });
  else throw new Error("library-catalog: fetch | look | merge | recaption | merge-recaption");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
