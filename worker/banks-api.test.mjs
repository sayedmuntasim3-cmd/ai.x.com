import test from "node:test";
import assert from "node:assert/strict";
import { handleBanks, MAX_BANK_FILE_BYTES } from "./banks-api.mjs";
import { BANK_TOPICS } from "../engine/src/topic-banks.mjs";

/** A fake R2 bucket: enough of get/put/list for the bank routes. */
function bucket() {
  /** @type {Map<string, { body: Uint8Array, size: number }>} */
  const store = new Map();
  return {
    store,
    async get(/** @type {string} */ key) {
      const obj = store.get(key);
      if (!obj) return null;
      return { size: obj.size, body: obj.body, text: async () => new TextDecoder().decode(obj.body) };
    },
    async put(/** @type {string} */ key, /** @type {any} */ body) {
      const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body instanceof ArrayBuffer ? new Uint8Array(body) : new Uint8Array(body);
      store.set(key, { body: bytes, size: bytes.length });
    },
    async list(/** @type {{ prefix?: string }} */ o = {}) {
      return { objects: [...store.keys()].filter((k) => k.startsWith(o.prefix ?? "")).map((k) => ({ key: k })) };
    },
  };
}

const call = async (/** @type {string} */ path, /** @type {any} */ env, /** @type {RequestInit} */ init = {}) => {
  const req = new Request(`https://x.test${path}`, init);
  return handleBanks(req, env, new URL(req.url), { findTopics: () => BANK_TOPICS });
};

test("the bank's routes leave every other path alone", async () => {
  const env = { FILMS: bucket(), STUDIO_TOKEN: "T" };
  assert.equal(await call("/api/films", env), null);
  assert.equal(await call("/api/banks", env), null);
  const bad = await call("/api/banks/NOT_A_TOPIC/manifest.json", env);
  assert.equal(bad?.status, 404);
});

test("a published bank is read with a cache header, and a missing one is a plain 404", async () => {
  const env = { FILMS: bucket(), STUDIO_TOKEN: "T" };
  const manifest = { version: 1, topic: "deepwater-horizon", assets: [{ id: "a", width: 1920, height: 1080, licence: "PUBLIC-DOMAIN" }] };
  await env.FILMS.put("banks/deepwater-horizon/manifest.json", JSON.stringify(manifest));
  const ok = await call("/api/banks/deepwater-horizon/manifest.json", env);
  assert.equal(ok?.status, 200);
  assert.match(ok?.headers.get("cache-control") ?? "", /max-age=300/);
  assert.equal((await ok?.json())?.assets?.[0]?.id, "a");

  const missing = await call("/api/banks/challenger/manifest.json", env);
  assert.equal(missing?.status, 404);

  const img = await call("/api/banks/deepwater-horizon/files/aaaaaaaaaaaaaaaa.jpg", env);
  assert.equal(img?.status, 404, "a file that was never uploaded is not invented");
  await env.FILMS.put("banks/deepwater-horizon/files/aaaaaaaaaaaaaaaa.jpg", new Uint8Array([0xff, 0xd8, 0xff]));
  const pic = await call("/api/banks/deepwater-horizon/files/aaaaaaaaaaaaaaaa.jpg", env);
  assert.equal(pic?.status, 200);
  assert.equal(pic?.headers.get("content-type"), "image/jpeg");
  assert.match(pic?.headers.get("cache-control") ?? "", /immutable/);
});

test("the index is rebuilt from the manifests that are there, so a stopped upload still reaches a film", async () => {
  const env = { FILMS: bucket(), STUDIO_TOKEN: "T" };
  await env.FILMS.put("banks/deepwater-horizon/manifest.json", JSON.stringify({ topic: "deepwater-horizon", title: "Deepwater Horizon", aliases: ["macondo"], assets: [
    { id: "a", kind: "photo", licence: "PUBLIC-DOMAIN" },
    { id: "b", kind: "footage", licence: "CC-BY" },
  ] }));
  const res = await call("/api/banks/index.json", env);
  const index = await res?.json();
  assert.equal(index.topics.length, 1);
  assert.equal(index.topics[0].assets, 2);
  assert.equal(index.topics[0].photos, 1);
  assert.equal(index.topics[0].footage, 1);
  assert.equal(index.topics[0].title, "Deepwater Horizon", "the topic's own seed names it, not its folder");
});

test("only the studio key writes, and a huge file is refused before it is stored", async () => {
  const env = { FILMS: bucket(), STUDIO_TOKEN: "secret" };
  const body = JSON.stringify({ topic: "challenger", assets: [] });
  const noKey = await call("/api/banks/challenger/manifest.json", env, { method: "PUT", body });
  assert.equal(noKey?.status, 401);
  assert.equal(env.FILMS.store.size, 0, "nothing is stored without the key");

  const wrong = await call("/api/banks/challenger/manifest.json", env, { method: "PUT", body, headers: { authorization: "Bearer nope" } });
  assert.equal(wrong?.status, 401);

  const good = await call("/api/banks/challenger/manifest.json", env, { method: "PUT", body, headers: { authorization: "Bearer secret" } });
  assert.equal(good?.status, 200);
  assert.ok(env.FILMS.store.has("banks/challenger/manifest.json"));
  assert.equal((await call("/api/banks/challenger/manifest.json", env))?.status, 200);

  const tooBig = await call("/api/banks/challenger/files/x.jpg", env, { method: "PUT", body: new Uint8Array(MAX_BANK_FILE_BYTES + 1), headers: { authorization: "Bearer secret" } });
  assert.equal(tooBig?.status, 413);
});

test("a path that escapes the bank folder is refused", async () => {
  const env = { FILMS: bucket(), STUDIO_TOKEN: "T" };
  assert.equal((await call("/api/banks/deepwater-horizon/files/..%2F..%2Fsecret.jpg", env))?.status, 404);
});

test("the bank workflow's own identity token may write, but never on trust", async () => {
  const body = JSON.stringify({ version: 1, topic: "challenger", assets: [] });
  const jwt = "eyJhbGciOiJSUzI1NiIsImtpZCI6ImsxIn0.eyJpc3MiOiJodHRwczovL3Rva2VuLmFjdGlvbnMuZ2l0aHVidXNlcmNvbnRlbnQuY29tIn0.c2ln";
  const env = { FILMS: bucket(), STUDIO_TOKEN: "T" };
  const unknownRepo = await call("/api/banks/challenger/manifest.json", env, { method: "PUT", body, headers: { authorization: `Bearer ${jwt}` } });
  assert.equal(unknownRepo?.status, 401, "with no GITHUB_REPO configured an OIDC-shaped token proves nothing");
  const withRepo = { ...env, GITHUB_REPO: "o/r" };
  const badClaims = await call("/api/banks/challenger/manifest.json", withRepo, { method: "PUT", body, headers: { authorization: `Bearer ${jwt}` } });
  assert.equal(badClaims?.status, 401, "claims that do not match this repository, workflow and audience are refused");
  assert.equal(withRepo.FILMS.store.size, 0, "nothing was stored");
});
