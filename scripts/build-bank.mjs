#!/usr/bin/env node
/**
 * B1 part 2 — build a topic picture bank, BEFORE any film runs.
 *
 *   node scripts/build-bank.mjs --topic deepwater-horizon [--limit 400] [--no-download] [--no-upload]
 *   node scripts/build-bank.mjs --topic all
 *   node scripts/build-bank.mjs --topic challenger --report https://www.ntsb.gov/.../report.pdf
 *
 * Sources, all free and all with their rights recorded per asset:
 *   - Wikimedia Commons: by category and by search; PD, CC0 and CC BY only (share-alike is refused
 *     because the film pipeline refuses -SA for the whole film); exact credit line from the file page.
 *   - NASA Image and Video Library (public domain, no key).
 *   - Library of Congress (only items its own record says are public domain or unrestricted).
 *   - Pexels and Pixabay footage when PEXELS_API_KEY / PIXABAY_API_KEY are set (their own licences).
 *   - Investigation reports (--report): the photos and figures out of the PDF with pdfimages, kept as
 *     public-domain US-government report figures with their page number.
 *
 * The bank is written to banks/<topic>/ (manifest.json + files/) and, unless --no-upload, sent to the
 * studio's R2 through the Worker's bank routes with STUDIO_TOKEN, index last so a reader never sees a
 * half bank. Nothing here touches a film: this is a build step.
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { BANK_TOPICS, DEFAULT_BANK_BASE_URL, bankIndexEntry, bankManifestUrl, bankFileUrl, bankIndexUrl, topicForQuery, MIN_PHOTO_WIDTH, MIN_VIDEO_HEIGHT } from "../engine/src/topic-banks.mjs";
import { logoSource } from "../render/picture-taste.mjs";

const run = promisify(execFile);
const UA = "ZuponaBankBuilder/1.0 (documentary topic banks; contact: studio)";
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // the Worker's bank file limit

/** @param {string[]} argv */
function args(argv) {
  /** @type {Record<string, any>} */
  const o = { topic: "", match: "", limit: 400, download: true, upload: true, out: "banks", base: process.env.BANK_BASE_URL || DEFAULT_BANK_BASE_URL, report: [], perSource: 120, delayMs: 250, source: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--topic") o.topic = argv[++i] ?? "";
    else if (a === "--match") o.match = argv[++i] ?? "";
    else if (a === "--limit") o.limit = Number(argv[++i]);
    else if (a === "--out") o.out = argv[++i] ?? "banks";
    else if (a === "--base") o.base = argv[++i] ?? o.base;
    else if (a === "--report") o.report.push(argv[++i]);
    else if (a === "--per-source") o.perSource = Number(argv[++i]);
    else if (a === "--source") o.source = argv[++i] ?? "";
    else if (a === "--no-download") o.download = false;
    else if (a === "--no-upload") o.upload = false;
    else if (a === "--help" || a === "-h") o.help = true;
  }
  return o;
}

const HELP = `build-bank: harvest a topic's picture bank.

  --topic <id|all>     ${BANK_TOPICS.map((t) => t.id).join(", ")}
  --match "<text>"     the bank for a film's topic, by the event it names (a film calls it this way)
  --limit <n>          most assets kept per topic (default 400)
  --out <dir>          where the bank is written (default banks/)
  --base <url>         the studio origin for uploads and file URLs
  --report <pdf url>   extract report figures too (needs pdfimages)
  --per-source <n>     most results asked of each source per query (default 120)
  --source <id>        keep one source only (commons, nasa, loc, stock, report)
  --no-download        manifest only, no files
  --no-upload          local only
`;

/** @param {number} ms */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * One polite HTTP call with a browser-ish User-Agent, a timeout and two retries on 429/5xx.
 * A source that is slow or blocked (some archives refuse a data-centre address) must fail quickly:
 * the bank is built from several sources and one of them being away never stops the rest.
 * @param {string} url @param {RequestInit} [init] @param {{ timeoutMs?: number, attempts?: number }} [o]
 */
async function http(url, init = {}, o = {}) {
  let last = null;
  const attempts = o.attempts ?? 3;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt) await sleep(1200 * attempt);
    try {
      const res = await fetch(url, { ...init, headers: { "user-agent": UA, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(o.timeoutMs ?? 45_000) });
      if (res.status === 429 || res.status >= 500) { last = res; continue; }
      return res;
    } catch (error) {
      last = error;
    }
  }
  if (last instanceof Error) throw last;
  return last;
}

const stripTags = (s) => String(s ?? "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/**
 * The licence a Commons file's own metadata states, in the bank's vocabulary, or null when a film may not use it.
 * @param {any} meta extmetadata
 */
function commonsLicence(meta) {
  const short = stripTags(meta?.LicenseShortName?.value);
  const code = stripTags(meta?.License?.value).toLowerCase();
  const text = `${short} ${code}`;
  if (/cc[ -]?by[ -]?(sa|nc|nd)|share[ -]?alike|noncommercial|no[ -]?deriv/i.test(text)) return null;
  if (/^cc0|cc[ -]?zero/i.test(text)) return { licence: "CC0-1.0" };
  if (/public domain|^pd\b|no known restrictions|\bpd-|pd-[a-z]/i.test(text)) return { licence: "PUBLIC-DOMAIN" };
  const by = /^cc[ -]?by[ -]?(\d(?:\.\d)?)?/i.exec(short) ?? /\bcc-by-(\d(?:\.\d)?)/i.exec(code);
  if (by) return { licence: "CC-BY", licenceVersion: by[1] ?? "4.0" };
  return null;
}

/** Image width and height out of the file's own header (JPEG, PNG, WebP, GIF). @param {Buffer} buf */
function probeImage(buf) {
  try {
    if (buf.length > 24 && buf.toString("ascii", 1, 4) === "PNG") return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), ext: "png" };
    if (buf.toString("ascii", 0, 3) === "GIF") return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8), ext: "gif" };
    if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
      const kind = buf.toString("ascii", 12, 16);
      if (kind === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3), ext: "webp" };
      if (kind === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff, ext: "webp" };
      if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1, ext: "webp" }; }
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2;
      while (i < buf.length - 9) {
        if (buf[i] !== 0xff) { i += 1; continue; }
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), ext: "jpg" };
        }
        i += 2 + len;
      }
    }
  } catch {
    // A truncated or odd header is not an image we can size.
  }
  return null;
}

/** @param {string} file */
async function exists(file) {
  try { await stat(file); return true; } catch { return false; }
}

/** Merge two credit lines without repeating the same words. */
function creditOf(...parts) {
  const seen = new Set();
  const out = [];
  for (const p of parts) {
    const s = stripTags(p);
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out.join(" — ").slice(0, 300);
}

/**
 * Wikimedia Commons: category members and searches, photos and footage. Rights from the file page.
 * @param {any} topic @param {any} o @param {any} stats
 */
async function harvestCommons(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  const seenSha = new Set();
  const seenTitle = new Set();
  const strongNames = [topic.title, ...(topic.aliases ?? [])].map((n) => String(n).toLowerCase()).filter((n) => n.length >= 8);
  /**
   * @param {any} page
   * @param {boolean} [requireMatch] true for a category member: a Commons category tree also holds
   *   the albums of everyone connected to the event (a marine biologist's fish, a meeting expo), and
   *   only a member whose own record names the event is the event.
   */
  const take = (page, requireMatch = false) => {
    const info = page?.imageinfo?.[0];
    if (!info || !info.url) return;
    if (seenTitle.has(page.title)) return;
    const meta = info.extmetadata ?? {};
    const lic = commonsLicence(meta);
    if (!lic) { stats.refusedLicence += 1; return; }
    const mime = String(info.mime ?? "");
    const isVideo = mime.startsWith("video/");
    const isImage = mime.startsWith("image/") && !/svg|tiff?$/.test(mime);
    if (!isVideo && !isImage) { stats.refusedKind += 1; return; }
    const ownText = `${String(page.title ?? "")} ${stripTags(meta.ObjectName?.value)} ${stripTags(meta.ImageDescription?.value)} ${stripTags(meta.Categories?.value)}`.toLowerCase();
    if (requireMatch && !strongNames.some((n) => ownText.includes(n))) { stats.refusedUnrelated += 1; return; }
    const title = stripTags(meta.ObjectName?.value) || String(page.title ?? "").replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ");
    if (logoSource({ title, id: page.title, url: info.descriptionurl })) { stats.refusedLogo += 1; return; }
    // A screenshot of a viewer or a map application is not a picture of the event (2 of 60 in the
    // first Deepwater sheet were NOAA SOSx screenshots with a toolbar around the photo).
    if (/watermark|logo of|screenshot|screen capture|\bSOSx\b/i.test(`${title} ${stripTags(meta.ImageDescription?.value)} ${stripTags(meta.Categories?.value)}`)) { stats.refusedLogo += 1; return; }
    const sha = String(info.sha1 ?? "");
    if (sha && seenSha.has(sha)) { stats.refusedDuplicate += 1; return; }
    const width = Number(info.width) || 0;
    const height = Number(info.height) || 0;
    if (isVideo ? height < MIN_VIDEO_HEIGHT : width < MIN_PHOTO_WIDTH) { stats.refusedSmall += 1; return; }
    // The photo is taken at 1920 px wide (a 4K original is not needed for a 1080p film and costs
    // requests and disk); a smaller original stays its own size. The width kept is the width served.
    const served = isImage && width > 1920 && info.thumburl ? { url: String(info.thumburl).split("?")[0], width: 1920, height: Math.round((height * 1920) / width) } : { url: String(info.url), width, height };
    if (sha) seenSha.add(sha);
    seenTitle.add(page.title);
    const credit = creditOf(stripTags(meta.Artist?.value), stripTags(meta.Credit?.value), "Wikimedia Commons", lic.licence === "CC-BY" ? `CC BY ${lic.licenceVersion ?? "4.0"}` : "");
    const year = (/\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(stripTags(meta.DateTimeOriginal?.value)) ?? [])[1] ?? "";
    found.push({
      id: sha ? sha.slice(0, 16) : `commons-${found.length}`,
      topic: topic.id,
      kind: isVideo ? "footage" : "photo",
      title,
      caption: stripTags(meta.ImageDescription?.value).slice(0, 400),
      credit,
      creator: stripTags(meta.Artist?.value).slice(0, 160) || null,
      licence: lic.licence,
      licenceVersion: lic.licenceVersion,
      licenceUrl: lic.licence === "CC-BY" ? `https://creativecommons.org/licenses/by/${lic.licenceVersion ?? "4.0"}/` : "https://creativecommons.org/publicdomain/mark/1.0/",
      source: "wikimedia",
      sourceUrl: String(info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`),
      fileUrl: served.url,
      width: served.width,
      height: served.height,
      durationSeconds: isVideo ? Number(info.duration) || null : null,
      year: year || (/2010|2011/.test(title) ? topic.year : ""),
      place: /\bgulf|louisiana|alabama|mississippi|texas\b/i.test(title) ? topic.place : "",
      keywords: [...new Set([topic.title, ...(topic.aliases ?? []), ...(topic.things ?? []), ...title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3)].slice(0, 30))],
      names: (topic.aliases ?? []).filter((a) => title.toLowerCase().includes(a)),
      sha1: sha || null,
      archiveSmall: false,
      bytes: Number(info.size) || null,
    });
  };
  const PROPS = "prop=imageinfo&iiprop=url|size|mime|sha1|extmetadata&iiurlwidth=1920&iiextmetadatafilter=LicenseShortName|License|Artist|Credit|ImageDescription|ObjectName|DateTimeOriginal";
  const API = "https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2";
  /** Read every page of one generator query (the API stops at 500 results and hands back a continuation). @param {string} first @param {string} label */
  const pagesOf = async (first, label, requireMatch = false) => {
    let cont = "";
    for (let page = 0; page < 3; page += 1) {
      const url = `${first}${cont ? `&${cont}` : ""}`;
      try {
        const res = await http(url);
        if (!res.ok) { stats.errors.push(`${label}: ${res.status}`); return; }
        const data = await res.json();
        for (const p of data?.query?.pages ?? []) take(p, requireMatch);
        if (!data?.continue) return;
        cont = Object.entries(data.continue).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&");
      } catch (error) { stats.errors.push(`${label}: ${error.message}`); return; }
      await sleep(o.delayMs);
    }
  };
  // A category tree holds people connected to the event, and their own upload streams (a marine
  // biologist's Flickr fish, a meeting expo): those are not the event. A subcategory is crawled
  // only when its name shares a word with the topic itself.
  const topicWords = [...new Set([topic.title, ...(topic.aliases ?? []), ...(topic.things ?? []), topic.place ?? ""]
    .join(" ").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 4))];
  /** @param {string} title */
  const relatedCategory = (title) => {
    const t = String(title).toLowerCase();
    return topicWords.some((w) => t.includes(w));
  };
  /** One level of subcategories: a spill's category is mostly subcategories (satellite pictures, response, beaches). @param {string} cat */
  const subcatsOf = async (cat) => {
    try {
      const res = await http(`${API}&list=categorymembers&cmtitle=${encodeURIComponent(cat)}&cmtype=subcat&cmlimit=60`);
      if (!res.ok) return [];
      const data = await res.json();
      return (data?.query?.categorymembers ?? []).map((m) => String(m.title)).filter((t) => t.startsWith("Category:") && relatedCategory(t));
    } catch (error) { stats.errors.push(`commons subcategories ${cat}: ${error.message}`); return []; }
  };
  for (const cat of topic.commonsCategories ?? []) {
    await pagesOf(`${API}&generator=categorymembers&gcmtitle=${encodeURIComponent(cat)}&gcmtype=file&gcmlimit=500&${PROPS}`, `commons category ${cat}`, true);
    for (const sub of (await subcatsOf(cat)).slice(0, 8)) {
      await pagesOf(`${API}&generator=categorymembers&gcmtitle=${encodeURIComponent(sub)}&gcmtype=file&gcmlimit=500&${PROPS}`, `commons category ${sub}`, true);
    }
    await sleep(o.delayMs);
  }
  for (const q of topic.commonsQueries ?? []) {
    await pagesOf(`${API}&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrnamespace=6&gsrlimit=100&${PROPS}`, `commons search "${q}"`);
    await sleep(o.delayMs);
  }
  return found;
}

/**
 * Every file of one NASA item, its mp4s first in the order a film can use them: the original, then the
 * large (1080) cut, then the small one. NASA's asset host names them `~orig`, `~large`, `~small` and
 * `~preview`, and the bank's own file limit decides which of them is actually kept.
 * @param {string} nasaId
 * @returns {Promise<string[]>}
 */
async function nasaVideoFiles(nasaId) {
  const res = await http(`https://images-api.nasa.gov/asset/${encodeURIComponent(nasaId)}`);
  if (!res.ok) return [];
  const data = await res.json();
  const rank = (/** @type {string} */ url) => (/~orig\./.test(url) ? 0 : /~large\./.test(url) ? 1 : /~small\./.test(url) ? 2 : /~preview\.|~mobile\./.test(url) ? 3 : 4);
  return (data?.collection?.items ?? [])
    .map((/** @type {any} */ i) => String(i?.href ?? ""))
    .filter((url) => /\.(mp4|mov)$/i.test(url))
    .sort((a, b) => rank(a) - rank(b));
}

/**
 * NASA Image and Video Library: public domain, no key. The search API returns the collection page of
 * each result, whose first image link is the asset we download and size ourselves.
 *
 * ADD-ON §7 needs real motion from a US federal archive, and NASA's library is one: a satellite pass
 * over the Gulf slick is footage, not a still with a zoom. Videos are harvested beside the photographs,
 * under the same public-domain licence, so the film's picture ladder can take a clip instead of a photo.
 * @param {any} topic @param {any} o @param {any} stats
 */
async function harvestNasa(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  for (const q of topic.nasaQueries ?? []) {
    try {
      const res = await http(`https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=image&page_size=40`);
      if (!res.ok) { stats.errors.push(`nasa "${q}": ${res.status}`); continue; }
      const data = await res.json();
      for (const item of data?.collection?.items ?? []) {
        const d = item?.data?.[0];
        if (!d?.nasa_id) continue;
        const text = `${d.title ?? ""} ${d.description ?? ""}`;
        // NASA's own rule does not cover a third party's picture inside its library.
        if (/©|\(c\)|copyright|courtesy|getty|reuters|associated press|spacex|\besa\b|jaxa/i.test(text)) { stats.refusedLicence += 1; continue; }
        if (logoSource({ title: d.title, id: d.nasa_id, url: item.href })) { stats.refusedLogo += 1; continue; }
        const year = (/\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(String(d.date_created ?? "")) ?? [])[1] ?? "";
        found.push({
          id: String(d.nasa_id), topic: topic.id, kind: "photo",
          title: stripTags(d.title) || String(d.nasa_id),
          caption: stripTags(d.description).slice(0, 400),
          credit: creditOf("NASA", d.center ? `${d.center}` : "", "public domain"),
          creator: "NASA",
          licence: "US-GOV-PD",
          licenceUrl: "https://www.nasa.gov/nasa-brand-center/images-and-media/",
          source: "nasa",
          sourceUrl: `https://images.nasa.gov/details-${encodeURIComponent(d.nasa_id)}`,
          // The NASA asset host serves sized copies under a predictable name; ~large is 1920 px wide.
          fileUrl: `https://images-assets.nasa.gov/image/${encodeURIComponent(d.nasa_id)}/${encodeURIComponent(d.nasa_id)}~large.jpg`,
          width: null, height: null, durationSeconds: null,
          year, place: /\bgulf|mexico\b/i.test(text) ? topic.place : "",
          keywords: [...new Set([topic.title, ...(d.keywords ?? []), ...String(d.title ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3)])].slice(0, 30),
          names: (topic.aliases ?? []).filter((a) => text.toLowerCase().includes(a)),
          archiveSmall: false,
        });
      }
    } catch (error) { stats.errors.push(`nasa "${q}": ${error.message}`); }
    await sleep(o.delayMs);
    // Real motion from the same federal archive (§7): the library's video collection, not its stills.
    try {
      const res = await http(`https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=video&page_size=25`);
      if (!res.ok) { stats.errors.push(`nasa video "${q}": ${res.status}`); continue; }
      const data = await res.json();
      for (const item of data?.collection?.items ?? []) {
        const d = item?.data?.[0];
        if (!d?.nasa_id) continue;
        const text = `${d.title ?? ""} ${d.description ?? ""}`;
        // NASA's own rule does not cover a third party's film inside its library.
        if (/©|\(c\)|copyright|courtesy|getty|reuters|associated press|\besa\b|jaxa/i.test(text)) { stats.refusedLicence += 1; continue; }
        const files = await nasaVideoFiles(String(d.nasa_id)).catch(() => []);
        if (!files.length) { stats.errors.push(`nasa video ${d.nasa_id}: no mp4 file`); continue; }
        found.push({
          id: String(d.nasa_id), topic: topic.id, kind: "footage",
          title: stripTags(d.title) || String(d.nasa_id),
          caption: stripTags(d.description).slice(0, 400),
          credit: creditOf("NASA", d.center ? `${d.center}` : "", "public domain"),
          creator: "NASA",
          licence: "US-GOV-PD",
          licenceUrl: "https://www.nasa.gov/nasa-brand-center/images-and-media/",
          source: "nasa",
          sourceUrl: `https://images.nasa.gov/details-${encodeURIComponent(d.nasa_id)}`,
          fileUrl: files[0],
          fileCandidates: files.slice(1),
          // A federal clip is minutes long: the bank keeps a 8 s, 720p cut of it (fetchExcerpt).
          excerptSeconds: EXCERPT_SECONDS,
          excerptAt: 0,
          width: null, height: null, durationSeconds: null,
          year: (/\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(String(d.date_created ?? "")) ?? [])[1] ?? "",
          place: /\bgulf|mexico\b/i.test(text) ? topic.place : "",
          keywords: [...new Set([topic.title, ...(d.keywords ?? []), ...String(d.title ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3)])].slice(0, 30),
          names: (topic.aliases ?? []).filter((a) => text.toLowerCase().includes(a)),
          archiveSmall: false,
        });
      }
    } catch (error) { stats.errors.push(`nasa video "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/**
 * Library of Congress: only the items its own record calls public domain or unrestricted.
 * @param {any} topic @param {any} o @param {any} stats
 */
async function harvestLoc(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  for (const q of topic.locQueries ?? []) {
    try {
      const res = await http(`https://www.loc.gov/search/?q=${encodeURIComponent(q)}&fo=json&c=40&fa=online-format:image`, {}, { timeoutMs: 12_000, attempts: 1 });
      if (!res.ok) { stats.errors.push(`loc "${q}": ${res.status}`); continue; }
      const data = await res.json();
      for (const item of data?.results ?? []) {
        const rights = stripTags(Array.isArray(item.rights) ? item.rights.join(" ") : item.rights);
        if (!/public domain|no known restrictions|unrestricted/i.test(rights)) { stats.refusedLicence += 1; continue; }
        const url = Array.isArray(item.image_url) ? item.image_url[0] : item.image_url;
        if (!url) continue;
        const title = stripTags(Array.isArray(item.title) ? item.title[0] : item.title);
        if (logoSource({ title, id: item.id, url: item.id })) { stats.refusedLogo += 1; continue; }
        found.push({
          id: String(item.id ?? url).replace(/[^a-z0-9]/gi, "").slice(0, 20), topic: topic.id, kind: "photo",
          title: title || topic.title,
          caption: stripTags(Array.isArray(item.description) ? item.description[0] : item.description).slice(0, 400),
          credit: creditOf(item.contributor ? String(item.contributor) : "", "Library of Congress", rights),
          creator: item.contributor ? String(item.contributor) : null,
          licence: "PUBLIC-DOMAIN",
          licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
          source: "loc",
          sourceUrl: String(item.id ?? ""),
          fileUrl: String(url).replace(/^http:/, "https:"),
          width: null, height: null, durationSeconds: null,
          year: (/\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(String(item.date ?? "")) ?? [])[1] ?? "",
          place: stripTags(Array.isArray(item.location) ? item.location[0] : item.location).slice(0, 80),
          keywords: [...new Set([topic.title, ...(topic.things ?? []), ...title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3)])].slice(0, 30),
          names: (topic.aliases ?? []).filter((a) => title.toLowerCase().includes(a)),
          archiveSmall: false,
        });
      }
    } catch (error) { stats.errors.push(`loc "${q}": ${error.message}`); }
    await sleep(Math.max(o.delayMs, 800)); // the Library of Congress asks for slow clients
  }
  return found;
}

/**
 * Modern b-roll footage from the two stock libraries whose keys the owner already has.
 * @param {any} topic @param {any} o @param {any} stats
 */
async function harvestStock(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  const pexels = process.env.PEXELS_API_KEY;
  const pixabay = process.env.PIXABAY_API_KEY;
  for (const q of topic.footageQueries ?? []) {
    if (pexels) {
      try {
        const res = await http(`https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&per_page=20&orientation=landscape`, { headers: { authorization: pexels } });
        if (!res.ok) stats.errors.push(`pexels "${q}": ${res.status}`);
        else {
          const data = await res.json();
          for (const v of data?.videos ?? []) {
            const files = (v.video_files ?? []).filter((f) => Number(f.height) >= MIN_VIDEO_HEIGHT && Number(f.width) >= MIN_PHOTO_WIDTH).sort((a, b) => Number(a.height) - Number(b.height));
            const file = files[0] ?? (v.video_files ?? [])[0];
            if (!file?.link) continue;
            found.push({
              id: `pexels-${v.id}`, topic: topic.id, kind: "footage",
              title: stripTags(v.url ? String(v.url).split("/").filter(Boolean).pop()?.replace(/-/g, " ") : q),
              caption: q, credit: creditOf(v.user?.name ? `Pexels / ${v.user.name}` : "Pexels", "Pexels License"),
              creator: v.user?.name ?? null, licence: "PEXELS", licenceUrl: "https://www.pexels.com/license/",
              source: "pexels", sourceUrl: String(v.url ?? ""), fileUrl: String(file.link),
              width: Number(file.width) || null, height: Number(file.height) || null,
              durationSeconds: Number(v.duration) || null, year: topic.year, place: topic.place,
              keywords: [...q.toLowerCase().split(/\s+/), ...(topic.things ?? [])], names: [],
            });
          }
        }
      } catch (error) { stats.errors.push(`pexels "${q}": ${error.message}`); }
      await sleep(o.delayMs);
    }
    if (pixabay) {
      try {
        const res = await http(`https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabay)}&q=${encodeURIComponent(q)}&per_page=20&video_type=film`);
        if (!res.ok) stats.errors.push(`pixabay "${q}": ${res.status}`);
        else {
          const data = await res.json();
          for (const v of data?.hits ?? []) {
            const best = v.videos?.large ?? v.videos?.medium;
            if (!best?.url) continue;
            found.push({
              id: `pixabay-${v.id}`, topic: topic.id, kind: "footage", title: stripTags(v.tags) || q, caption: q,
              credit: creditOf(v.user ? `Pixabay / ${v.user}` : "Pixabay", "Pixabay Content License"),
              creator: v.user ?? null, licence: "PIXABAY", licenceUrl: "https://pixabay.com/service/license-summary/",
              source: "pixabay", sourceUrl: String(v.pageURL ?? ""), fileUrl: String(best.url),
              width: Number(best.width) || null, height: Number(best.height) || null,
              durationSeconds: Number(v.duration) || null, year: topic.year, place: topic.place,
              keywords: String(v.tags ?? "").toLowerCase().split(/,\s*/), names: [],
            });
          }
        }
      } catch (error) { stats.errors.push(`pixabay "${q}": ${error.message}`); }
      await sleep(o.delayMs);
    }
  }
  return found;
}

/**
 * Investigation-report figures: the photos out of the report PDF, public domain because a US
 * government investigation wrote it. `pdfimages` (poppler) does the extraction, and each figure keeps
 * its page number as its credit; a report without the tool is skipped and said so.
 * @param {any} topic @param {string} reportUrl @param {any} o @param {any} stats
 * @param {string} work
 */
async function harvestReport(topic, reportUrl, o, stats, work) {
  /** @type {any[]} */
  const found = [];
  try {
    await run("pdfimages", ["-v"]);
  } catch {
    stats.errors.push(`report ${reportUrl}: pdfimages (poppler-utils) is not installed`);
    return found;
  }
  try {
    const res = await http(reportUrl);
    if (!res.ok) { stats.errors.push(`report ${reportUrl}: ${res.status}`); return found; }
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > 80 * 1024 * 1024) { stats.errors.push(`report ${reportUrl}: too large`); return found; }
    const dir = join(work, "report");
    await mkdir(dir, { recursive: true });
    const pdf = join(dir, "report.pdf");
    await writeFile(pdf, bytes);
    // pdfimages -list is the only reliable page map for the files it extracts.
    const { stdout } = await run("pdfimages", ["-list", pdf]);
    /** @type {{ page: number, width: number, height: number }[]} */
    const figures = [];
    for (const line of String(stdout).trim().split("\n").slice(2)) {
      const cols = line.trim().split(/\s+/);
      const page = Number(cols[0]);
      const width = Number(cols[3]);
      const height = Number(cols[4]);
      if (!Number.isFinite(page) || !(width >= MIN_PHOTO_WIDTH && height >= 720)) continue;
      figures.push({ page, width, height });
    }
    if (!figures.length) { stats.errors.push(`report ${reportUrl}: no figure big enough`); return found; }
    await run("pdfimages", ["-j", pdf, join(dir, "fig")]);
    const files = (await readdir(dir)).filter((f) => /^fig-\d+\.(jpe?g|png)$/i.test(f)).slice(0, 80);
    for (const f of files) {
      const info = await stat(join(dir, f));
      if (info.size < 40_000) continue;
      const buf = await readFile(join(dir, f));
      const probe = probeImage(buf);
      if (!probe || probe.width < MIN_PHOTO_WIDTH) continue;
      const index = Number(f.replace(/^fig-/, "").replace(/\.[a-z]+$/i, "")) || 0;
      // The page map is in extraction order; keep the figure within it whatever pdfimages numbers from.
      const page = figures[Math.min(Math.max(index, 0), figures.length - 1)]?.page ?? 0;
      found.push({
        id: `report-${createHash("sha1").update(buf).digest("hex").slice(0, 16)}`, topic: topic.id, kind: "diagram",
        title: `${topic.title}: report figure, page ${page}`, caption: `${topic.title} investigation report, page ${page}`,
        credit: creditOf(`${topic.title} investigation report`, `page ${page}`, "US government work, public domain"),
        creator: null, licence: "US-GOV-PD", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
        source: "report", sourceUrl: reportUrl, fileUrl: null,
        buffer: buf, width: probe.width, height: probe.height, durationSeconds: null,
        year: topic.year, place: topic.place, keywords: [topic.title, ...(topic.things ?? []), "report", "figure"], names: [],
      });
    }
  } catch (error) {
    stats.errors.push(`report ${reportUrl}: ${error.message}`);
  }
  return found;
}

/** The house cut of an archive clip: long enough for two shots, small enough for the bank's file limit. */
export const EXCERPT_SECONDS = 8;
export const EXCERPT_MAX_BYTES = 10 * 1024 * 1024;

/** Whether this machine can cut and measure a clip (the CI runner has both; a bare VM may not). */
let ffmpegFound = /** @type {boolean | null} */ (null);
async function hasFfmpeg() {
  if (ffmpegFound === null) {
    try {
      await run(process.env.FFMPEG_PATH || "ffmpeg", ["-hide_banner", "-version"], { timeout: 20_000 });
      await run(process.env.FFPROBE_PATH || "ffprobe", ["-version"], { timeout: 20_000 });
      ffmpegFound = true;
    } catch { ffmpegFound = false; }
  }
  return ffmpegFound;
}

/** Width, height and running time of a downloaded clip's first video stream. @param {string} file */
async function clipSize(file) {
  const { stdout } = await run(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-show_entries", "format=duration", "-of", "json", file], { timeout: 60_000 });
  const data = JSON.parse(stdout);
  const stream = data?.streams?.[0] ?? {};
  return { width: Number(stream.width) || null, height: Number(stream.height) || null, duration: Number(data?.format?.duration) || 0 };
}

/** The cut of an archive clip a film can use: native 720p or better, never an upscale. */
const CLIP_RANK = (/** @type {string} */ url) => (/~medium\./.test(url) ? 0 : /~large\./.test(url) ? 1 : /~orig\./.test(url) ? 2 : /~small\./.test(url) ? 3 : /~mobile\./.test(url) ? 4 : 5);

/**
 * A federal archive's clip is minutes long and hundreds of megabytes; a film's shot is five seconds and
 * the bank's own file limit is 12 MB. So the bank stores a short cut of it (at least 720p, silent, under
 * 10 MB) taken from the archive's own file, with the archive's page and credit line kept beside it.
 * The smallest complete file that is already 720p is tried first; a 480p cut is upscaled by nobody.
 * @param {any} asset @param {string} dir @param {any} stats
 */
async function fetchExcerpt(asset, dir, stats) {
  const seconds = Math.min(20, Math.max(4, Number(asset.excerptSeconds ?? EXCERPT_SECONDS)));
  const askedAt = Number(asset.excerptAt ?? 0);
  const raw = join(dir, `${asset.id}-full.mp4`);
  const out = join(dir, `${asset.id}-cut.mp4`);
  const candidates = [asset.fileUrl, ...(asset.fileCandidates ?? [])].filter(Boolean).sort((a, b) => CLIP_RANK(String(a)) - CLIP_RANK(String(b)));
  for (const source of candidates) {
    try {
      const res = await http(String(source), {}, { timeoutMs: 180_000, attempts: 1 });
      if (!res.ok) { stats.errors.push(`clip ${source}: HTTP ${res.status}`); continue; }
      const length = Number(res.headers.get("content-length") ?? "0");
      if (length > 250 * 1024 * 1024) { stats.refusedSize += 1; continue; }
      await writeFile(raw, Buffer.from(await res.arrayBuffer()));
      const size = await clipSize(raw);
      if (!size.height || size.height < MIN_VIDEO_HEIGHT) { await rm(raw, { force: true }); stats.refusedSmall += 1; continue; }
      // An archive film opens on its agency's bumper (NASA Earth Science, a CSB title card): the cut starts
      // past it, in the footage itself, unless the caller asked for a time.
      const skip = size.duration > 60 ? Math.min(45, Math.round(size.duration * 0.2)) : 10;
      const at = Math.max(askedAt || skip, 0);
      await run(process.env.FFMPEG_PATH || "ffmpeg", [
        "-hide_banner", "-loglevel", "error", "-y", "-ss", String(at), "-i", raw, "-t", String(seconds),
        "-vf", "scale=-2:720", "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", "-an", "-movflags", "+faststart", out,
      ], { timeout: 240_000, maxBuffer: 8 * 1024 * 1024 });
      await rm(raw, { force: true });
      const buf = await readFile(out);
      await rm(out, { force: true });
      if (buf.length > EXCERPT_MAX_BYTES || buf.length > MAX_UPLOAD_BYTES) { stats.refusedSize += 1; continue; }
      const sha = createHash("sha1").update(buf).digest("hex");
      const name = `${sha.slice(0, 16)}.mp4`;
      await writeFile(join(dir, name), buf);
      return { ...asset, kind: "footage", file: name, width: size.width, height: size.height, durationSeconds: seconds, excerptAt: at, bytes: buf.length, sha1: sha, fileUrl: undefined, fileCandidates: undefined, excerptOf: String(source) };
    } catch (error) {
      await rm(raw, { force: true }).catch(() => {});
      await rm(out, { force: true }).catch(() => {});
      stats.errors.push(`excerpt ${source}: ${error instanceof Error ? error.message : error}`);
    }
  }
  return null;
}

/**
 * One asset downloaded, verified (it is an image or a clip, it is big enough) and named by its hash.
 * @param {any} asset @param {string} dir @param {any} o @param {any} stats
 */
async function fetchAsset(asset, dir, o, stats) {
  if (asset.buffer) {
    const buf = asset.buffer;
    const probe = probeImage(buf);
    const ext = probe?.ext ?? "jpg";
    const name = `${asset.id}.${ext}`;
    await writeFile(join(dir, name), buf);
    return { ...asset, file: name, width: probe?.width ?? asset.width, height: probe?.height ?? asset.height, bytes: buf.length, buffer: undefined };
  }
  if (!asset.fileUrl) return null;
  // Real motion from a federal archive (§7): kept as a short cut, not as a 65 MB download.
  if (asset.kind === "footage" && asset.excerptSeconds && (await hasFfmpeg())) {
    const excerpt = await fetchExcerpt(asset, dir, stats);
    if (excerpt) return excerpt;
  }
  for (const candidate of [asset.fileUrl, ...(asset.fileCandidates ?? []), ...(asset.source === "nasa" ? [asset.fileUrl.replace("~large.jpg", "~orig.jpg"), asset.fileUrl.replace("~large.jpg", "~medium.jpg")] : [])]) {
    try {
      const res = await http(candidate);
      if (!res.ok) continue;
      const length = Number(res.headers.get("content-length") ?? "0");
      // Too big for the bank's own file limit: try the next cut of the same item, not the next picture.
      if (length > MAX_UPLOAD_BYTES) { stats.refusedSize += 1; continue; }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_UPLOAD_BYTES) { stats.refusedSize += 1; return null; }
      const type = String(res.headers.get("content-type") ?? "");
      const isVideo = /^video\//.test(type) || /\.(mp4|webm|ogv|mov)(\?|$)/i.test(candidate);
      const probe = isVideo ? null : probeImage(buf);
      if (!probe && !isVideo) { stats.refusedNotPicture += 1; return null; }
      if (probe && probe.width < MIN_PHOTO_WIDTH && asset.archiveSmall !== true) { stats.refusedSmall += 1; return null; }
      const sha = createHash("sha1").update(buf).digest("hex");
      const ext = probe?.ext ?? (type.includes("webm") ? "webm" : type.includes("mp4") ? "mp4" : "bin");
      const name = `${sha.slice(0, 16)}.${ext}`;
      await writeFile(join(dir, name), buf);
      return {
        ...asset,
        file: name,
        width: probe?.width ?? asset.width ?? null,
        height: probe?.height ?? asset.height ?? null,
        bytes: buf.length,
        sha1: sha,
        fileUrl: undefined,
      };
    } catch (error) {
      stats.errors.push(`download ${candidate}: ${error.message}`);
    }
  }
  return null;
}

/** A fresh GitHub identity token, cached for one minute (the token the job fetched at its start expires mid-harvest). */
let identity = { token: "", at: 0 };
/** @param {string} fallback */
async function uploadToken(fallback) {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const bearer = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !bearer) return fallback;
  if (identity.token && Date.now() - identity.at < 60_000) return identity.token;
  try {
    const res = await fetch(`${url}&audience=${encodeURIComponent(process.env.BANK_AUDIENCE || "zupona-bank")}`, { headers: { authorization: `bearer ${bearer}` } });
    const value = res.ok ? String((await res.json())?.value ?? "") : "";
    if (value) identity = { token: value, at: Date.now() };
    return value || fallback;
  } catch {
    return fallback;
  }
}

/** @param {string} url @param {string} token @param {string} body */
async function putFile(url, token, body) {
  const res = await fetch(url, { method: "PUT", headers: { authorization: `Bearer ${await uploadToken(token)}`, "content-type": "application/octet-stream" }, body });
  if (!res.ok) throw new Error(`upload ${url}: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
}

/** @param {any} o @param {any} topic @param {number} indexNo */
async function buildOne(o, topic) {
  const stats = { refusedLicence: 0, refusedSmall: 0, refusedDuplicate: 0, refusedLogo: 0, refusedKind: 0, refusedSize: 0, refusedNotPicture: 0, refusedUnrelated: 0, errors: [] };
  const work = join(o.out, topic.id);
  const dir = join(work, "files");
  await mkdir(dir, { recursive: true });
  /** @type {any[]} */
  const harvested = [];
  /** @param {string} name @param {Promise<any[]>} p */
  const step = async (name, p) => {
    const list = await p;
    harvested.push(...list);
    console.log(`  ${name}: ${list.length} candidates (${harvested.length} so far)`);
  };
  await step("commons", harvestCommons(topic, o, stats));
  await step("nasa", harvestNasa(topic, o, stats));
  await step("loc", harvestLoc(topic, o, stats));
  await step("stock", harvestStock(topic, o, stats));
  for (const url of o.report) await step("report", harvestReport(topic, url, o, stats, work));

  // Exact duplicates (the same bytes under two names) and near-duplicates (the same file title).
  const byHash = new Map();
  const byTitle = new Set();
  /** @type {any[]} */
  const unique = [];
  for (const a of harvested) {
    if (!a) continue;
    const titleKey = String(a.title ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (a.sha1) {
      if (byHash.has(a.sha1)) { stats.refusedDuplicate += 1; continue; }
      byHash.set(a.sha1, a);
    }
    if (titleKey && byTitle.has(titleKey)) { stats.refusedDuplicate += 1; continue; }
    if (titleKey) byTitle.add(titleKey);
    if (o.source && a.source !== o.source) { stats.refusedKind += 1; continue; }
    unique.push(a);
  }

  // Every source gets its turn: Commons alone can answer the whole limit, and a bank of one
  // collection is not the event (NASA's satellite frames and the Library of Congress's prints
  // show what the spill looked like from above and what the coast looked like before it).
  /** @type {Map<string, any[]>} */
  const bySource = new Map();
  for (const a of unique) {
    const key = a.source ?? "other";
    if (!bySource.has(key)) bySource.set(key, []);
    bySource.get(key).push(a);
  }
  // Real motion is the rarest thing a bank holds and the first thing a film asks for (ADD-ON §7):
  // inside each source the clips come first, so a limit never quietly leaves a topic with no footage.
  for (const list of bySource.values()) list.sort((a, b) => (a.kind === "footage" ? 0 : 1) - (b.kind === "footage" ? 0 : 1));
  const ordered = [];
  for (let round = 0; ordered.length < unique.length; round += 1) {
    let added = 0;
    for (const list of bySource.values()) {
      if (list[round]) { ordered.push(list[round]); added += 1; }
    }
    if (!added) break;
  }

  /** @type {any[]} */
  const kept = [];
  for (const asset of ordered) {
    if (kept.length >= o.limit) break;
    const row = o.download ? await fetchAsset(asset, dir, o, stats) : asset;
    if (!row) continue;
    if (!o.download) { row.file = null; }
    kept.push({
      ...row,
      kind: row.kind === "footage" ? "footage" : row.kind,
      addedAt: new Date().toISOString(),
    });
  }

  const manifest = {
    version: 1,
    topic: topic.id,
    title: topic.title,
    aliases: topic.aliases ?? [],
    year: topic.year ?? "",
    place: topic.place ?? "",
    builtAt: new Date().toISOString(),
    sources: [...new Set(harvested.map((a) => a?.source).filter(Boolean))],
    counts: {
      assets: kept.length,
      photos: kept.filter((a) => a.kind !== "footage").length,
      footage: kept.filter((a) => a.kind === "footage").length,
      refused: { licence: stats.refusedLicence, small: stats.refusedSmall, duplicate: stats.refusedDuplicate, logo: stats.refusedLogo, kind: stats.refusedKind, size: stats.refusedSize, notPicture: stats.refusedNotPicture, unrelated: stats.refusedUnrelated },
    },
    errors: stats.errors.slice(0, 20),
    assets: kept,
  };
  await writeFile(join(work, "manifest.json"), JSON.stringify(manifest, null, 1));
  return { manifest, stats };
}

/** @param {any} o @param {any[]} built */
async function upload(o, built) {
  const token = process.env.STUDIO_TOKEN;
  if (!token) {
    console.log("No STUDIO_TOKEN: the bank is written locally only.", );
    return false;
  }
  for (const { manifest } of built) {
    const topic = manifest.topic;
    let files = 0;
    for (const asset of manifest.assets) {
      if (!asset.file) continue;
      const buf = await readFile(join(o.out, topic, "files", asset.file));
      await putFile(bankFileUrl(topic, asset.file, o.base), token, buf);
      files += 1;
    }
    await putFile(bankManifestUrl(topic, o.base), token, JSON.stringify(manifest));
    console.log(`  uploaded ${topic}: ${files} files + manifest`);
  }
  // The index last: a reader that asks while the upload runs sees the old, complete bank or none.
  const previous = await fetch(bankIndexUrl(o.base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  /** @type {Map<string, any>} */
  const topics = new Map((previous?.topics ?? []).map((t) => [t.id, t]));
  for (const { manifest } of built) {
    const seed = BANK_TOPICS.find((t) => t.id === manifest.topic) ?? { id: manifest.topic, title: manifest.title };
    topics.set(manifest.topic, bankIndexEntry(seed, manifest.assets, manifest.builtAt));
  }
  await putFile(bankIndexUrl(o.base), token, JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), topics: [...topics.values()] }));
  return true;
}

async function main() {
  const o = args(process.argv.slice(2));
  if (o.match && !o.topic) {
    const found = topicForQuery(BANK_TOPICS, o.match);
    if (!found) { console.log(`No bank for "${o.match}": the film uses the free sources as before.`); return; }
    o.topic = found.id;
  }
  if (o.help || !o.topic) {
    console.log(HELP);
    if (!o.topic) process.exitCode = 1;
    return;
  }
  const list = o.topic === "all" ? BANK_TOPICS : BANK_TOPICS.filter((t) => t.id === o.topic);
  if (!list.length) { console.error(`No topic "${o.topic}".\n${HELP}`); process.exitCode = 1; return; }
  await mkdir(o.out, { recursive: true });
  /** @type {any[]} */
  const built = [];
  for (const topic of list) {
    console.log(`\n${topic.title} (${topic.id})`);
    const { manifest, stats } = await buildOne(o, topic);
    built.push({ manifest });
    console.log(`  kept ${manifest.counts.assets} (${manifest.counts.photos} photos, ${manifest.counts.footage} footage) from ${manifest.sources.join(", ") || "no source answered"}`);
    console.log(`  refused: ${stats.refusedLicence} licence, ${stats.refusedSmall} small, ${stats.refusedDuplicate} duplicate, ${stats.refusedLogo} logo, ${stats.refusedSize} oversized, ${stats.refusedNotPicture} not a picture, ${stats.refusedUnrelated} unrelated`);
    for (const e of manifest.errors) console.log(`  ! ${e}`);
  }
  if (o.upload) await upload(o, built);
  console.log("\nTopic | assets | photos | footage | bytes");
  let total = 0;
  for (const { manifest } of built) {
    const bytes = manifest.assets.reduce((n, a) => n + (Number(a.bytes) || 0), 0);
    total += bytes;
    console.log(`${manifest.topic} | ${manifest.counts.assets} | ${manifest.counts.photos} | ${manifest.counts.footage} | ${(bytes / 1e6).toFixed(1)} MB`);
  }
  console.log(`all | ${built.reduce((n, b) => n + b.manifest.counts.assets, 0)} | | | ${(total / 1e6).toFixed(1)} MB`);
  if (!o.upload || !process.env.STUDIO_TOKEN) console.log(`\nRead them from ${o.out}/ (not in git).`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
