/**
 * The owner's own picture library (Google Drive), read without any key or OAuth secret.
 * One folder per niche category, shared as "Anyone with the link: Viewer". Category -> folder ids is data
 * (engine/data/owner-library.json), so a new niche is a new block there, not new code.
 *
 *   listing:  https://drive.google.com/embeddedfolderview?id=<id>   (file ids and names; subfolders are followed)
 *   download: https://drive.google.com/uc?export=download&id=<id>   (the "can't scan for viruses" confirm page is followed)
 *
 * Honesty rule: a file named Meta_AI_* (or one the owner lists as AI) is kind "ai-illustration". It is never shown
 * as real archive, never used for Quran, and the upload kit adds YouTube's altered/synthetic disclosure.
 * Pure parsing here (no file reads, so the studio copy runs in a browser too); the network is injected (`fetch`), so tests run offline.
 */
/** Built-in defaults; the real config is engine/data/owner-library.json, read by the caller (scripts/build-bank.mjs) and passed in as `lib`. */
export const OWNER_LIBRARY = Object.freeze({ defaultCategories: /** @type {string[]} */ ([]), aiNamePattern: "^Meta[_ -]?AI[_ -]", maxPerFolder: 400, maxFileBytes: 15_000_000, categories: /** @type {Record<string, { folders?: string[] }>} */ ({}), vocabulary: /** @type {string[]} */ ([]) });
export const OWNER_LICENCE = "OWNER-LIBRARY";
export const AI_KIND = "ai-illustration";
/** A clip the owner made with an AI video tool (Meta_AI_*.mp4): moving, never shown as real archive, always disclosed. */
export const AI_CLIP_KIND = "ai-clip";
export const SHARE_LINE = "owner library: the Drive folder is not public yet. Share the Drive folder by link (Anyone with the link: Viewer); the film continues without it.";

const UA = "ZuponaStudio/1.0 (owner picture library; https://github.com/sayedmuntasim3-cmd/ai.x.com)";
const PICTURE = /\.(jpe?g|png|webp|gif|bmp)$/i;
/** Clips (Dec 17): the owner makes 10-second clips with Meta AI and drops them in the same folders. */
export const VIDEO = /\.(mp4|mov|webm|m4v)$/i;

/** The folder ids for a topic's categories. @param {any} topic a seed (may name `libraryCategories`) @param {any} [lib] */
export function foldersForTopic(topic, lib = OWNER_LIBRARY) {
  const names = Array.isArray(topic?.libraryCategories) && topic.libraryCategories.length ? topic.libraryCategories : lib.defaultCategories ?? [];
  const out = [];
  for (const name of names) {
    for (const id of lib.categories?.[name]?.folders ?? []) out.push({ category: String(name), folderId: String(id) });
  }
  return out;
}

const decodeHtml = (/** @type {string} */ s) => s.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/**
 * Parse an embeddedfolderview page: entries are anchors to /file/d/<id>/ or /drive/folders/<id> with a title div.
 * @param {string} html @returns {{ id: string, name: string, folder: boolean }[]}
 */
export function parseFolderListing(html) {
  const out = [];
  const seen = new Set();
  const re = /<a\b[^>]*?href="([^"]*?(?:\/file\/d\/|\/folders\/|[?&]id=)([A-Za-z0-9_-]{10,})[^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
  for (const m of String(html ?? "").matchAll(re)) {
    const id = m[2];
    if (seen.has(id)) continue;
    const title = /class="flip-entry-title"[^>]*>([\s\S]*?)<\/div>/.exec(m[3]);
    const name = decodeHtml((title ? title[1] : m[3]).replace(/<[^>]+>/g, "").trim());
    if (!name) continue;
    seen.add(id);
    out.push({ id, name, folder: /\/folders\//.test(m[1]) });
  }
  return out;
}

/** Is this listing the sign-in wall (a private folder)? @param {number} status @param {string} html */
export function isPrivateListing(status, html) {
  return status === 401 || status === 403 || status === 404 || /accounts\.google\.com\/(ServiceLogin|v3\/signin)|sign in to continue/i.test(String(html ?? "").slice(0, 6000));
}

/** Is this file one of the AI illustrations? @param {string} name @param {any} [lib] */
export function isAiName(name, lib = OWNER_LIBRARY) {
  try { return new RegExp(lib.aiNamePattern || "^Meta[_ -]?AI[_ -]", "i").test(String(name)); } catch { return /^Meta[_ -]?AI[_ -]/i.test(String(name)); }
}

/**
 * Walk a public folder and its subfolders. Returns the pictures found, and `private: true` when the folder is not shared.
 * @param {string} folderId
 * @param {{ fetch?: typeof fetch, depth?: number, max?: number, log?: (s: string) => void }} [o]
 * @returns {Promise<{ files: { id: string, name: string, path: string, video?: boolean }[], private: boolean, error?: string }>}
 */
export async function listFolder(folderId, o = {}) {
  const get = o.fetch ?? fetch;
  const max = o.max ?? OWNER_LIBRARY.maxPerFolder ?? 400;
  /** @type {{ id: string, name: string, path: string, video?: boolean }[]} */
  const files = [];
  const seen = new Set();
  let isPrivate = false;
  /** @param {string} id @param {string} path @param {number} depth */
  const walk = async (id, path, depth) => {
    if (seen.has(id) || files.length >= max) return;
    seen.add(id);
    let res;
    try { res = await get(`https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(id)}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) }); }
    catch (e) { o.log?.(`owner library: ${id}: ${/** @type {any} */ (e)?.message ?? e}`); return; }
    const html = await res.text();
    if (!res.ok || isPrivateListing(res.status, html)) { if (depth === 0) isPrivate = true; return; }
    for (const e of parseFolderListing(html)) {
      if (files.length >= max) break;
      if (e.folder) { if (depth < (o.depth ?? 3)) await walk(e.id, `${path}${e.name}/`, depth + 1); }
      else if (PICTURE.test(e.name)) files.push({ id: e.id, name: e.name, path });
      else if (VIDEO.test(e.name)) files.push({ id: e.id, name: e.name, path, video: true });
    }
  };
  await walk(folderId, "", 0);
  return { files, private: isPrivate && !files.length };
}

/**
 * Download one file by id, streamed with a size cap. Large files answer a confirm page first: its form is followed.
 * @param {string} id @param {{ fetch?: typeof fetch, maxBytes?: number }} [o] @returns {Promise<Uint8Array | null>}
 */
export async function downloadFile(id, o = {}) {
  const get = o.fetch ?? fetch;
  const cap = o.maxBytes ?? OWNER_LIBRARY.maxFileBytes ?? 15_000_000;
  let url = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
  for (let hop = 0; hop < 3; hop += 1) {
    const res = await get(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(90_000) });
    if (!res.ok) return null;
    const type = String(res.headers.get("content-type") ?? "");
    if (/text\/html/i.test(type)) {
      const html = await res.text();
      const form = /<form[^>]*id="download-form"[^>]*action="([^"]+)"[^>]*>([\s\S]*?)<\/form>/i.exec(html);
      if (!form) return null;
      const params = new URLSearchParams();
      for (const m of form[2].matchAll(/<input[^>]*name="([^"]+)"[^>]*value="([^"]*)"/gi)) params.set(m[1], decodeHtml(m[2]));
      url = `${decodeHtml(form[1])}${decodeHtml(form[1]).includes("?") ? "&" : "?"}${params}`;
      continue;
    }
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > cap) return null;
    /** @type {Uint8Array[]} */
    const chunks = [];
    let size = 0;
    if (res.body?.getReader) {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > cap) { await reader.cancel(); return null; }
        chunks.push(value);
      }
    } else {
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.length > cap) return null;
      size = buf.length;
      chunks.push(buf);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) { all.set(c, at); at += c.length; }
    return all;
  }
  return null;
}

/** Words of a file name ("Meta_AI_collapsed_walkway_3.png" -> "collapsed walkway"). @param {string} name */
export function libraryNameWords(name) {
  return String(name).replace(/\.[a-z0-9]+$/i, "").replace(/^Meta[_ -]?AI[_ -]?/i, "").replace(/[_\-.]+/g, " ").replace(/\b[0-9a-f]{6,}\b/gi, " ").replace(/\d+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * One bank asset (the manifest's shape) from a downloaded library file. `labels` are the local eyes' tags.
 * AI files become kind "ai-illustration" (no archive claim); real files stay "photo".
 * @param {{ id: string, name: string, path?: string, video?: boolean }} f @param {{ category: string, folderId: string }} where
 * @param {{ width?: number, height?: number, durationSeconds?: number | null }} probe @param {string[]} [labels]
 */
export function libraryAsset(f, where, probe, labels = []) {
  const ai = isAiName(f.name);
  const video = f.video === true || VIDEO.test(String(f.name));
  const words = libraryNameWords(f.name);
  const keywords = [...new Set([...labels, ...words.split(" ").filter((w) => w.length > 2)])];
  return {
    id: ai ? `owner-ai-${f.id}` : `owner-${f.id}`,
    source: "owner-library",
    library: "owner",
    libraryCategory: where.category,
    kind: video ? (ai ? AI_CLIP_KIND : "footage") : ai ? AI_KIND : "photo",
    aiGenerated: ai,
    ...(video ? { durationSeconds: probe?.durationSeconds ?? null } : {}),
    title: words || (ai ? (video ? "AI clip" : "AI illustration") : video ? "Library clip" : "Library picture"),
    caption: labels.length ? labels.join(", ") : words,
    keywords,
    licence: OWNER_LICENCE,
    credit: ai ? (video ? "AI-generated clip (owner's library)" : "AI-generated illustration (owner's library)") : "Owner's own library",
    sourceUrl: `https://drive.google.com/file/d/${f.id}/view`,
    width: probe?.width ?? null,
    height: probe?.height ?? null,
    archiveSmall: false,
  };
}

/** Does any picture of a list need YouTube's altered/synthetic disclosure? @param {any[]} pictures */
export function needsAiDisclosure(pictures) {
  return (pictures ?? []).some((p) => p && (p.aiGenerated === true || p.kind === AI_KIND || p.assetKind === AI_KIND || p.kind === AI_CLIP_KIND || p.assetKind === AI_CLIP_KIND));
}

/** How many shots of a plan show an AI illustration of the library (their ids carry "owner-ai-"). @param {any} shots */
export function aiPictureCount(shots) {
  let n = 0;
  for (const s of Array.isArray(shots) ? shots : []) { try { if (/owner-ai-/.test(JSON.stringify(s))) n += 1; } catch { /* a cyclic shot counts as none */ } }
  return n;
}

/** Words that ask for a reconstruction, a drawing, a diagram: the only shots an AI illustration may serve. @param {string} query */
export function wantsIllustration(query) {
  return /\b(reconstruct\w*|re-?creat\w*|illustrat\w*|depict\w*|diagram|animation|animated|simulat\w*|imagine\w*|artist\w*|schematic|cross-section|what (it )?(might|may) have|how it (happened|failed|collapsed))\b/i.test(String(query ?? ""));
}

/** One-line honest answer to Quran: AI pictures are never used for it. @param {string} text */
export function isQuranText(text) { return /\b(quran|qur'an|koran|surah|ayah|tilawat|recitation)\b/i.test(String(text ?? "")); }
