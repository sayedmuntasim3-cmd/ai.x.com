import { test } from "node:test";
import assert from "node:assert/strict";
import { siteLock, LOCK_COOKIE } from "./site-lock.mjs";

const env = { STUDIO_TOKEN: "secret-key" };
const get = (path, cookie = "") => new Request(`https://x.dev${path}`, { headers: cookie ? { cookie } : {} });

test("site lock: a page without the cookie gets the lock page; /api is never locked", async () => {
  const r = await siteLock(get("/"), new URL("https://x.dev/"), env);
  assert.ok(r);
  assert.match(await r.text(), /Enter the studio key/);
  assert.equal(await siteLock(get("/api/health"), new URL("https://x.dev/api/health"), env), null);
});

test("site lock: the right key sets the cookie, the wrong key is refused, and the cookie opens every page", async () => {
  const post = (key) => new Request("https://x.dev/__unlock", { method: "POST", body: new URLSearchParams({ key, next: "/studio/" }) });
  const bad = await siteLock(post("nope"), new URL("https://x.dev/__unlock"), env);
  assert.equal(bad?.status, 401);
  const ok = await siteLock(post("secret-key"), new URL("https://x.dev/__unlock"), env);
  assert.equal(ok?.status, 303);
  assert.equal(ok?.headers.get("location"), "/studio/");
  const cookie = String(ok?.headers.get("set-cookie")).split(";")[0];
  assert.ok(cookie.startsWith(`${LOCK_COOKIE}=`));
  assert.doesNotMatch(cookie, /secret-key/, "the cookie never holds the key");
  const again = await siteLock(get("/studio/", cookie), new URL("https://x.dev/studio/"), env);
  assert.ok(again && !(again instanceof Response) && /Max-Age=34560000/.test(again.renew), "a page visit renews the cookie for 400 days");
  assert.equal(await siteLock(get("/app.js", cookie), new URL("https://x.dev/app.js"), env), null);
  // A changed key locks the old cookie out.
  assert.ok(await siteLock(get("/", cookie), new URL("https://x.dev/"), { STUDIO_TOKEN: "new-key" }));
});

test("site lock: SITE_LOCK=off opens the site; a redirect never leaves the site", async () => {
  assert.equal(await siteLock(get("/"), new URL("https://x.dev/"), { ...env, SITE_LOCK: "off" }), null);
  const post = new Request("https://x.dev/__unlock", { method: "POST", body: new URLSearchParams({ key: "secret-key", next: "//evil.example" }) });
  const r = await siteLock(post, new URL("https://x.dev/__unlock"), env);
  assert.equal(r?.headers.get("location"), "/");
});

test("site lock: a preview has no key, stays closed, and opens with the key the live site accepts", async () => {
  const preview = { PREVIEW: "on" };
  /** The live site, as the preview sees it. */
  const live = async (_u, init) => (await siteLock(new Request("https://live.dev/", { headers: init.headers }), new URL("https://live.dev/"), env)) instanceof Response
    ? new Response('<form action="/__unlock">', { status: 200 }) : new Response("<html>the site</html>", { status: 200 });
  const post = (key) => new Request("https://p.dev/__unlock", { method: "POST", body: new URLSearchParams({ key, next: "/" }) });
  const unlock = new URL("https://p.dev/__unlock");
  const closed = await siteLock(get("/studio/"), new URL("https://p.dev/studio/"), preview, live);
  assert.match(await closed.text(), /Enter the studio key/);
  assert.equal((await siteLock(post("nope"), unlock, preview, live)).status, 401);
  assert.equal((await siteLock(post("secret-key"), unlock, preview, async () => new Response("error code: 1042", { status: 404 }))).status, 503, "no answer from the live site keeps it closed");
  const ok = await siteLock(post("secret-key"), unlock, preview, live);
  assert.equal(ok.status, 303);
  const cookie = String(ok.headers.get("set-cookie")).split(";")[0];
  assert.equal(await siteLock(get("/app.js", cookie), new URL("https://p.dev/app.js"), preview, live), null);
});
