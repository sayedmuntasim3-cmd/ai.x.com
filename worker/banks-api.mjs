/**
 * The topic picture banks in R2, read by the film path and written by scripts/build-bank.mjs.
 *
 *   GET  /api/banks/index.json                  every bank and its size (public, 5-minute cache)
 *   GET  /api/banks/:topic/manifest.json        one bank's assets, rights included (public)
 *   GET  /api/banks/:topic/files/:name          one picture or clip (public, immutable)
 *   HEAD the same three paths                   existence only, for a film's quick check
 *   PUT  the same three paths                   the builder's upload (Bearer STUDIO_TOKEN, or the
 *                                              bank-build.yml job's own GitHub identity token)
 *
 * The runner holds no studio key (owner's house rule): `bank-build.yml` signs in with GitHub's OIDC
 * token (`permissions: id-token: write`) and the Worker checks it against the repository, the workflow
 * name and the audience, exactly as `health-api.mjs` and `youtube-watch-api.mjs` already do.
 * A stored STUDIO_TOKEN still writes, so a manual build from a laptop keeps working.
 *
 * The bank is a build product: a film never writes to it, and a missing bank is a 404 the ladder
 * simply steps past. Public reads are safe because every asset was harvested from a public-domain,
 * CC0 or CC BY source and its credit line travels in the manifest.
 *
 * R2 layout: banks/index.json, banks/<topic>/manifest.json, banks/<topic>/files/<file>.
 */
import { checkGithubOidc } from "./github-oidc.mjs";

/** The audience `bank-build.yml` asks GitHub for (it must match the workflow's own request). */
export const BANK_AUDIENCE = "zupona-bank";

/** A topic id: the bank's folder name. */
const TOPIC = /^[a-z0-9][a-z0-9-]{1,63}$/;
/** A bank file name: no paths, no dots leading, no surprises. */
const FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
/** The largest single upload the builder may send (a 4K still or a short clip). */
export const MAX_BANK_FILE_BYTES = 12 * 1024 * 1024;

/** @type {Record<string, string>} */
const TYPES = {
  json: "application/json; charset=utf-8",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  tif: "image/tiff",
  tiff: "image/tiff",
  webm: "video/webm",
  mp4: "video/mp4",
  ogv: "video/ogg",
  pdf: "application/pdf",
  svg: "image/svg+xml",
};

/** Constant-time comparison of the studio token. @param {string | undefined} a @param {string | undefined} b */
function sameToken(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Whether the request may write the bank: the studio key, or GitHub Actions' own identity token of
 * `bank-build.yml` in this repository. A runner therefore needs no stored secret at all.
 * @param {Request} request @param {any} env @param {{ fetch?: typeof fetch, now?: () => number }} deps
 */
async function mayWrite(request, env, deps) {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return false;
  if (sameToken(token, env.STUDIO_TOKEN)) return true;
  if (env.GITHUB_REPO && token.split(".").length === 3) {
    // bank-build.yml, and (D1) the voiceover film, which refreshes its own topic's bank before choosing pictures.
    // cinema-3d.yml puts a place's filmed reconstructions beside them (banks/cinema-<place>/), failure-3d.yml the stored failure shots.
    for (const workflow of ["bank-build.yml", "voice-film.yml", "cinema-3d.yml", "failure-3d.yml"]) {
      const claims = await checkGithubOidc(token, { repo: String(env.GITHUB_REPO), workflow, audience: BANK_AUDIENCE, now: deps.now?.() ?? Date.now(), fetch: deps.fetch });
      if (claims) return true;
    }
  }
  return false;
}

/** @param {string} name */
function typeOf(name) {
  const ext = String(name).split(".").pop()?.toLowerCase() ?? "";
  return TYPES[ext] ?? "application/octet-stream";
}

/**
 * The index when its file is missing (an upload that stopped before its last step): built from the
 * manifests that are there, so a partially written bank still reaches a film.
 * @param {any} bucket @param {any} topicEntries
 */
async function rebuildIndex(bucket, topicEntries) {
  /** @type {any[]} */
  const topics = [];
  const listed = await bucket.list({ prefix: "banks/", cursor: undefined });
  for (const obj of listed?.objects ?? []) {
    const key = String(obj.key ?? "");
    const m = /^banks\/([a-z0-9-]+)\/manifest\.json$/.exec(key);
    if (!m) continue;
    const found = topicEntries?.find?.((t) => t.id === m[1]);
    try {
      const text = await (await bucket.get(key))?.text?.();
      if (!text) continue;
      const manifest = JSON.parse(text);
      const assets = Array.isArray(manifest?.assets) ? manifest.assets : [];
      // The seed carries the topic's names (and has no counts), the manifest carries the assets.
      topics.push({
        id: m[1],
        title: found?.title ?? manifest?.title ?? m[1],
        aliases: found?.aliases ?? manifest?.aliases ?? [],
        year: found?.year ?? manifest?.year ?? "",
        place: found?.place ?? manifest?.place ?? "",
        assets: assets.length,
        photos: assets.filter((/** @type {any} */ a) => a.kind !== "footage" && a.kind !== "video").length,
        footage: assets.filter((/** @type {any} */ a) => a.kind === "footage" || a.kind === "video").length,
        manifest: key,
        updatedAt: manifest?.builtAt ?? new Date().toISOString(),
      });
    } catch {
      // A manifest that cannot be read is a bank still being written: leave it out of the index.
    }
  }
  return { version: 1, generatedAt: new Date().toISOString(), topics };
}

/**
 * Answer a bank request, or null when the path is not the bank's.
 * @param {Request} request @param {any} env @param {URL} url
 * @param {{ findTopics?: () => any[], fetch?: typeof fetch, now?: () => number }} [deps]
 * @returns {Promise<Response | null>}
 */
export async function handleBanks(request, env, url, deps = {}) {
  if (!url.pathname.startsWith("/api/banks/")) return null;
  const method = request.method.toUpperCase();
  const read = method === "GET" || method === "HEAD";
  if (!read && method !== "PUT") return null;

  const indexPath = "/api/banks/index.json";
  const indexReq = url.pathname === indexPath;
  const one = /^\/api\/banks\/([a-z0-9-]+)\/(manifest\.json|files\/[A-Za-z0-9][A-Za-z0-9._-]{0,119})$/.exec(url.pathname);
  if (!indexReq && !one) return new Response(JSON.stringify({ error: "Not found." }), { status: 404, headers: { "content-type": "application/json" } });
  if (one && !TOPIC.test(one[1])) return new Response(JSON.stringify({ error: "Bad topic." }), { status: 400, headers: { "content-type": "application/json" } });
  if (one && one[2].startsWith("files/") && !FILE.test(one[2].slice(6))) return new Response(JSON.stringify({ error: "Bad file name." }), { status: 400, headers: { "content-type": "application/json" } });

  if (!env.FILMS) return new Response(JSON.stringify({ error: "Storage is not connected yet." }), { status: 503, headers: { "content-type": "application/json" } });

  const key = indexReq ? "banks/index.json" : `banks/${one[1]}/${one[2]}`;

  if (read) {
    if (indexReq) {
      const obj = await env.FILMS.get(key);
      if (obj) {
        return new Response(method === "HEAD" ? null : await obj.text(), {
          headers: { "content-type": TYPES.json, "cache-control": "public, max-age=300", "x-content-type-options": "nosniff" },
        });
      }
      const topics = typeof deps.findTopics === "function" ? deps.findTopics() : [];
      const rebuilt = await rebuildIndex(env.FILMS, topics);
      return new Response(method === "HEAD" ? null : JSON.stringify(rebuilt), {
        headers: { "content-type": TYPES.json, "cache-control": "public, max-age=60", "x-content-type-options": "nosniff" },
      });
    }
    const obj = await env.FILMS.get(key);
    if (!obj) return new Response(JSON.stringify({ error: "Not found." }), { status: 404, headers: { "content-type": "application/json" } });
    const name = one[2].startsWith("files/") ? one[2] : "manifest.json";
    if (method === "HEAD") {
      return new Response(null, {
        headers: { "content-type": typeOf(name), "cache-control": "public, max-age=300", "x-content-type-options": "nosniff", "content-length": String(obj.size ?? "") },
      });
    }
    const headers = {
      "content-type": typeOf(name),
      // A file is content-addressed by its harvest: it never changes under the same name.
      "cache-control": name === "manifest.json" ? "public, max-age=300" : "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "access-control-allow-origin": "*",
    };
    if (Number.isFinite(obj.size)) headers["content-length"] = String(obj.size);
    return new Response(obj.body, { headers });
  }

  // PUT: the builder's upload. The studio key, or the bank workflow's own GitHub identity token.
  if (!(await mayWrite(request, env, deps))) return new Response(JSON.stringify({ error: "The bank needs the studio key, or the bank workflow's own GitHub identity." }), { status: 401, headers: { "content-type": "application/json" } });
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BANK_FILE_BYTES) return new Response(JSON.stringify({ error: "That file is too large for a bank." }), { status: 413, headers: { "content-type": "application/json" } });
  const body = await request.arrayBuffer();
  if (body.byteLength === 0) return new Response(JSON.stringify({ error: "Empty body." }), { status: 400, headers: { "content-type": "application/json" } });
  if (body.byteLength > MAX_BANK_FILE_BYTES) return new Response(JSON.stringify({ error: "That file is too large for a bank." }), { status: 413, headers: { "content-type": "application/json" } });
  await env.FILMS.put(key, body, {
    httpMetadata: { contentType: typeOf(one ? one[2] : "index.json") },
    // The bank's own manifest carries the harvest date; no need for R2 custom metadata.
  });
  return new Response(JSON.stringify({ ok: true, key, bytes: body.byteLength }), { headers: { "content-type": TYPES.json, "cache-control": "no-store" } });
}
