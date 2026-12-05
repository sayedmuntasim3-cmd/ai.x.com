/**
 * Site lock (owner's order, 5 Dec 2026): while the platform is private, every page asks for the studio key first.
 * The key is checked once; the browser then keeps a cookie that is an HMAC of the key (never the key itself), so a
 * changed STUDIO_TOKEN locks everyone out again. /api/* is not touched: it has its own key and tickets (the GitHub
 * runner and download links must keep working). To open the site, set the variable SITE_LOCK = off in Cloudflare
 * (Workers & Pages → ai-x-com → Settings → Variables and Secrets); wrangler keeps it (keep_vars).
 */

export const LOCK_COOKIE = "zupona_site";
/** 400 days, the longest a browser keeps a cookie; every visit renews it, so a device that opened once stays open. */
const KEEP_SECONDS = 400 * 24 * 3600;
const LOCK_PATH = "/__unlock";

/** @param {string} key */
async function lockMark(key) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("zupona-site-lock-v1")));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** @param {string} a @param {string} b */
function sameText(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i += 1) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** @param {Request} request @param {string} name */
function cookieOf(request, name) {
  const raw = request.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

/** @param {string} [error] @param {string} [next] */
export function lockPage(error = "", next = "/") {
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const esc = (/** @type {string} */ s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Zupona · Private beta</title>
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f7f4ee;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;color:#1d1a16}
@media (prefers-color-scheme:dark){body{background:#0c1113;color:#eef0ea}.card{background:#141b1e!important;border-color:#26302f!important}input{background:#0c1113!important;color:#eef0ea!important;border-color:#33403e!important}}
.card{width:min(380px,calc(100vw - 32px));background:#fff;border:1px solid #e4dfd6;border-radius:22px;padding:32px 28px;box-shadow:0 10px 40px rgba(0,0,0,.06)}
.logo{letter-spacing:.32em;font-weight:600;font-size:15px;margin-bottom:22px}h1{font:600 24px/1.25 Georgia,serif;margin:0 0 6px}p{margin:0 0 20px;color:#857f75;font-size:14px}
input{width:100%;box-sizing:border-box;padding:13px 14px;border-radius:12px;border:1px solid #e4dfd6;font-size:15px;margin-bottom:12px}
button{width:100%;padding:13px;border:0;border-radius:12px;color:#fff;font-weight:600;font-size:15px;background:linear-gradient(90deg,#3b5bff,#9b3bef 55%,#f0592a);cursor:pointer}.err{color:#d6452b;font-size:13px;margin:-4px 0 12px}</style></head>
<body><form class="card" method="post" action="${LOCK_PATH}"><div class="logo">ZUPONA</div><h1>Private beta</h1><p>Enter the studio key to continue.</p>
<input type="hidden" name="next" value="${esc(safeNext)}"><input type="password" name="key" placeholder="Studio key" autocomplete="current-password" autofocus required>
${error ? `<div class="err">${esc(error)}</div>` : ""}<button type="submit">Enter</button></form></body></html>`;
}

const html = (/** @type {string} */ body, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });

/**
 * Null when the request may go on; otherwise the response (the lock page, or the redirect after a right key).
 * @param {Request} request @param {URL} url @param {{ SITE_LOCK?: string, STUDIO_TOKEN?: string }} env
 * @returns {Promise<Response | { renew: string } | null>}  renew: the page goes on, with this Set-Cookie added
 */
export async function siteLock(request, url, env) {
  if (String(env.SITE_LOCK ?? "on").toLowerCase() === "off") return null;
  if (url.pathname.startsWith("/api/")) return null;
  const key = String(env.STUDIO_TOKEN ?? "");
  if (!key) return null; // no key set: nothing to lock with (the API stays closed on its own)
  const mark = await lockMark(key);
  if (url.pathname === LOCK_PATH && request.method === "POST") {
    const form = await request.formData().catch(() => null);
    const given = String(form?.get("key") ?? "");
    const next = String(form?.get("next") ?? "/");
    if (!sameText(given, key)) return html(lockPage("That key is not right.", next), 401);
    const to = next.startsWith("/") && !next.startsWith("//") ? next : "/";
    return new Response(null, { status: 303, headers: { location: to, "set-cookie": `${LOCK_COOKIE}=${mark}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${KEEP_SECONDS}`, "cache-control": "no-store" } });
  }
  if (sameText(cookieOf(request, LOCK_COOKIE), mark)) {
    // A page visit renews the cookie, so an opened device never has to type the key again (until the key changes).
    if (request.method === "GET" && (request.headers.get("sec-fetch-dest") === "document" || /\/$|\.html$/.test(url.pathname))) return { renew: `${LOCK_COOKIE}=${mark}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${KEEP_SECONDS}` };
    return null;
  }
  return html(lockPage("", url.pathname + url.search));
}
