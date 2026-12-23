/**
 * The true pictures of a film's subject, for its thumbnails (DEPT THUMBNAIL & PACKAGING, 4 Dec 2026).
 *
 * A thumbnail is the one picture a viewer judges the film by, so it must show the subject itself: the Hyatt film
 * (477c6f27) put a European village drone shot under "600 PEOPLE" because its frames came only from the film's
 * shots. This asks the free archives directly for the topic (topic is data: the name, the place), keeps only
 * free-licence pictures whose own title, description or categories name the subject, and saves them for
 * render/thumb-compose.mjs. Never throws: an archive that is down or rate-limited gives no pictures, and the
 * caller falls back to the film's own frames.
 *
 *   node render/thumb-pictures.mjs --topic "Hyatt Regency walkway collapse, Kansas City, 1981" --out work
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { classifyLicense } from "../engine/src/documentary-media-fetch.mjs";
import { rankThumbPictures, topicKeys } from "../engine/src/thumb-variants.mjs";

/** Commons asks every client to say who it is (the same agent the picture pass uses). */
const UA = "ZuponaStudio/1.0 (documentary media search; https://github.com/sayedmuntasim3-cmd/ai.x.com)";

/** @param {unknown} html */
const plain = (html) => (typeof html === "string" ? html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim() : "");

/**
 * @typedef {{ id: string, source: string, title: string, description: string, tags: string[], url: string, page: string, width: number, height: number, license: string, date?: string, creator: string, file?: string }} ThumbPicture
 */

/**
 * The Commons asks for a topic: its name as words, and the Commons category of that name (events are filed by
 * category: "Hyatt Regency walkway collapse"), which finds pictures whose title does not say it. Pure.
 * @param {string} topic
 */
export function commonsAsks(topic) {
  const head = String(topic ?? "").split(",")[0].replace(/\b(19|20)\d\d\b/g, " ").replace(/\s+/g, " ").trim();
  const keys = topicKeys(topic);
  const asks = [`incategory:"${head}"`, head];
  // "Old River Control Structure 1973 flood" never found the structure's own photograph, which says nothing of a flood (23 Dec):
  // the thing is asked for by its bare name too. One word alone ("Johnstown") is a town, not the event.
  const bare = head.replace(/(?:\s+(?:flood|failure|collapse|explosion|blowout|sinking|disaster|fire|breach|crisis|spill|accident|implosion|crash|wreck|catastrophe))+$/i, "").trim();
  if (bare !== head && bare.includes(" ")) asks.push(`incategory:"${bare}"`, bare);
  // The name with the place ("Hyatt Kansas City collapse") finds files titled without the full name.
  if (keys.place.length && keys.name.length) asks.push(`${keys.name[0]} ${keys.place.join(" ")}`);
  return [...new Set(asks.filter(Boolean))];
}

/**
 * What the failure of such a thing is called in an archive: a plain search for "Deepwater Horizon" answers with thirty
 * pictures of the clean-up and none of the burning rig (23 Dec). Pure.
 * @param {string} topic @param {string} noun the thing that failed (engine/src/moments.mjs subjectNoun)
 */
export function failureAsks(topic, noun) {
  const name = topicKeys(topic).name.join(" ") || String(topic ?? "").split(",")[0].trim();
  const words = /rig|plant|refinery|tanker|airship|reactor|platform|shuttle|rocket|factory/.test(noun) ? ["fire", "explosion"] : /dam|levee|canal/.test(noun) ? ["breach", "failure"] : /ship|ferry|liner|submarine/.test(noun) ? ["sinking", "wreck"] : ["collapse", "wreckage"];
  return name ? words.map((w) => `${name} ${w}`) : [];
}

/**
 * Parse one Commons API answer into pictures, keeping only free-licence bitmaps. Pure.
 * @param {any} data
 * @returns {ThumbPicture[]}
 */
export function commonsPictures(data) {
  const pages = Array.isArray(data?.query?.pages) ? data.query.pages : Object.values(data?.query?.pages ?? {});
  /** @type {ThumbPicture[]} */
  const out = [];
  for (const p of pages) {
    const info = p?.imageinfo?.[0];
    if (!info || !/^image\/(jpeg|png|gif|webp|tiff)$/.test(info.mime ?? "")) continue;
    const meta = info.extmetadata ?? {};
    const license = plain(meta.LicenseShortName?.value) || plain(meta.License?.value);
    const decision = classifyLicense({ source: "wikimedia", license, licenseUrl: plain(meta.LicenseUrl?.value) || undefined });
    if (!decision.allowed) continue;
    if (plain(meta.Restrictions?.value)) continue;
    out.push({
      id: `wikimedia:${p.pageid}`,
      source: "wikimedia",
      title: String(p.title ?? "").replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, ""),
      description: plain(meta.ImageDescription?.value).slice(0, 400),
      tags: plain(meta.Categories?.value).split("|").map((c) => c.trim()).filter(Boolean),
      url: String(info.thumburl ?? info.url),
      page: String(info.descriptionurl ?? ""),
      width: Number(info.width) || 0,
      height: Number(info.height) || 0,
      license,
      date: plain(meta.DateTimeOriginal?.value).slice(0, 40),
      creator: plain(meta.Artist?.value) || plain(meta.Credit?.value),
    });
  }
  return out;
}

/**
 * @param {typeof fetch} get @param {string} url @param {number} [tries]
 * @returns {Promise<Response | null>}
 */
async function politeGet(get, url, tries = 4) {
  for (let k = 0; k < tries; k += 1) {
    const res = await get(url, { headers: { "user-agent": UA, "api-user-agent": UA } }).catch(() => null);
    if (res?.ok) return res;
    // Commons rate-limits shared runners: wait as long as it asks (capped), then ask once more.
    const wait = Math.min(30, Number(res?.headers?.get?.("retry-after")) || 5 * (k + 1));
    if (!res || res.status === 429 || res.status >= 500) await new Promise((r) => setTimeout(r, wait * 1000));
    else return null;
  }
  return null;
}

/**
 * The pictures whose own title carries the thing's whole name come first, in their old order. Thirty 1973 pictures of other
 * spillways, which name Old River only in their description, had pushed the structure's own photograph out (23 Dec). Pure.
 * @template {{ title?: string }} P
 * @param {P[]} list @param {string} topic
 * @returns {P[]}
 */
export function titledFirst(list, topic) {
  const name = topicKeys(topic).name;
  const titled = (/** @type {P} */ p) => { const t = new Set(String(p.title ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u)); return name.length > 0 && name.every((w) => t.has(w)); };
  return [...list.filter(titled), ...list.filter((p) => !titled(p))];
}

/**
 * Find and download the true pictures of a topic. Never throws.
 * @param {{ topic: string, out: string, fetch?: typeof fetch, limit?: number, log?: (l: string) => void, extra?: ThumbPicture[], year?: number | null, also?: string[], failed?: string, nameFirst?: boolean }} o failed: the noun of the thing that failed, when one did; nameFirst: download the pictures titled with the thing's own name first
 * @returns {Promise<{ pictures: ThumbPicture[], ranked: ReturnType<typeof rankThumbPictures>, asked: string[], note: string }>}
 */
export async function findThumbPictures(o) {
  const how = { year: o.year, also: o.also };
  const get = o.fetch ?? fetch;
  const log = o.log ?? (() => {});
  mkdirSync(o.out, { recursive: true });
  /** @type {Map<string, ThumbPicture>} */
  const found = new Map();
  for (const p of o.extra ?? []) found.set(p.id, p);
  const asked = [...commonsAsks(o.topic), ...(o.failed ? failureAsks(o.topic, o.failed) : []), ...(o.also ?? []).map((name) => (o.year ? `${name} ${o.year}` : name))];
  for (const ask of asked) {
    const params = new URLSearchParams({
      action: "query", format: "json", formatversion: "2", generator: "search", gsrnamespace: "6", gsrlimit: "30",
      gsrsearch: `${ask} filetype:bitmap`, prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "2560",
      iiextmetadatafilter: "LicenseShortName|License|LicenseUrl|Artist|Credit|Restrictions|ImageDescription|Categories|DateTimeOriginal",
    });
    const res = await politeGet(get, `https://commons.wikimedia.org/w/api.php?${params}`);
    if (!res) { log(`commons: no answer for ${ask}`); continue; }
    let data = await res.json().catch(() => ({}));
    // Commons answers 200 with "too busy" for a search it did not run: ask once more, a little later.
    for (let k = 1; k <= 3 && /too-busy/.test(String(data?.error?.code ?? "")); k += 1) {
      await new Promise((r) => setTimeout(r, 15000 * k));
      data = await (await politeGet(get, `https://commons.wikimedia.org/w/api.php?${params}`))?.json().catch(() => ({}));
    }
    const list = commonsPictures(data);
    for (const p of list) if (!found.has(p.id)) found.set(p.id, p);
  }
  const ranked = rankThumbPictures([...found.values()], o.topic, how);
  // Download the best few of each role only (the archive's bandwidth is a shared good).
  const limit = o.limit ?? 6;
  /** @type {ThumbPicture[]} */
  const pictures = [];
  for (const role of /** @type {const} */ (["event", "detail", "place"])) {
    for (const p of (o.nameFirst ? titledFirst(ranked[role], o.topic) : ranked[role]).slice(0, limit)) {
      if (p.file) { pictures.push(p); continue; }
      const res = await politeGet(get, p.url, 3);
      if (!res) continue;
      const ext = (/\.(jpe?g|png|gif|webp|tiff?)(?:$|\?)/i.exec(p.url)?.[1] ?? "jpg").toLowerCase();
      const file = join(o.out, `${p.id.replace(/[^a-z0-9]+/gi, "-")}.${ext}`);
      writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      p.file = file;
      pictures.push(p);
    }
  }
  const note = `${pictures.length} true picture(s) of the subject (${ranked.event.length} event, ${ranked.detail.length} detail, ${ranked.place.length} place found)`;
  log(note);
  return { pictures, ranked: rankThumbPictures(pictures, o.topic, how), asked, note };
}

/**
 * The curated hero pictures of a topic (engine/data/thumb-heroes.json), fetched LARGE from Commons: the original
 * when it is at most 4000 px wide (a 3019 px NARA scan, not the bank's 1920 copy), else a 3200 px rendering (TIFF
 * scans come back as JPEG). Each keeps its marked boxes. Free licences only, as for every Commons picture. Never throws.
 * @param {{ heroes: any[], out: string, fetch?: typeof fetch, log?: (l: string) => void }} o
 * @returns {Promise<(ThumbPicture & { hero: any })[]>}
 */
export async function fetchHeroPictures(o) {
  const get = o.fetch ?? fetch;
  const log = o.log ?? (() => {});
  mkdirSync(o.out, { recursive: true });
  const base = { action: "query", format: "json", formatversion: "2", prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "3200", iiextmetadatafilter: "LicenseShortName|License|LicenseUrl|Artist|Credit|Restrictions|ImageDescription|Categories" };
  /** @type {Map<string, any>} title -> page */
  const pages = new Map();
  const titled = o.heroes.filter((h) => h.title);
  if (titled.length) {
    const res = await politeGet(get, `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ ...base, titles: titled.map((h) => `File:${h.title}`).join("|") })}`);
    const data = res ? await res.json().catch(() => ({})) : {};
    for (const p of data?.query?.pages ?? []) pages.set(String(p.title ?? "").replace(/^File:/, ""), p);
  }
  for (const h of o.heroes.filter((x) => x.prefix && x.search)) {
    const res = await politeGet(get, `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ ...base, generator: "search", gsrnamespace: "6", gsrlimit: "10", gsrsearch: h.search })}`);
    const data = res ? await res.json().catch(() => ({})) : {};
    const hit = (data?.query?.pages ?? []).find((/** @type {any} */ p) => String(p.title ?? "").replace(/^File:/, "").startsWith(h.prefix));
    if (hit) { h.title = String(hit.title).replace(/^File:/, ""); pages.set(h.title, hit); } else log(`hero: nothing on Commons starts with "${h.prefix}"`);
  }
  /** @type {(ThumbPicture & { hero: any })[]} */
  const out = [];
  for (const h of o.heroes) {
    const page = pages.get(String(h.title ?? ""));
    const pic = page ? commonsPictures({ query: { pages: [page] } })[0] : null;
    if (!pic) { if (h.title) log(`hero: "${h.title}" is not on Commons with a free licence`); continue; }
    const info = page.imageinfo?.[0] ?? {};
    const original = Number(info.width) <= 4000 && /^image\/(jpeg|png)$/.test(String(info.mime ?? ""));
    const url = original ? String(info.url) : String(info.thumburl ?? info.url);
    const res = await politeGet(get, url, 3);
    if (!res) { log(`hero: "${h.title}" could not be downloaded`); continue; }
    const ext = (/\.(jpe?g|png)(?:$|\?)/i.exec(url)?.[1] ?? "jpg").toLowerCase();
    const file = join(o.out, `hero-${pic.id.replace(/[^a-z0-9]+/gi, "-")}.${ext}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    out.push({ ...pic, file, hero: h.subject && h.failure ? { subject: h.subject, use: h.use, failure: h.failure } : null, role: h.role ?? "event" });
  }
  log(`hero pictures: ${out.length} of ${o.heroes.length} fetched`);
  return out;
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { topic: { type: "string" }, out: { type: "string" } } });
  if (!values.topic || !values.out) { console.error("Usage: node render/thumb-pictures.mjs --topic <topic> --out <dir>"); process.exit(2); }
  const r = await findThumbPictures({ topic: values.topic, out: values.out, log: (l) => console.log(l) });
  for (const p of r.pictures) console.log(`${p.fit?.role ?? ""} ${p.title} ${p.width}x${p.height} ${p.license}`);
}
