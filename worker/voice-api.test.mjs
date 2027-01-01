import { DAILY_TOPICS } from "./daily-film.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { byteRange, checkTicket, checkVoiceRequest, handleVoice, makeTicket, PART_SIZE, partsFor } from "./voice-api.mjs";

/** An R2 bucket with get/put/list and multipart uploads, enough for the voice routes. */
function fakeBucket() {
  /** @type {Map<string, Uint8Array>} */
  const files = new Map();
  /** @type {Map<string, { key: string, parts: Map<number, Uint8Array> }>} */
  const uploads = new Map();
  const obj = (/** @type {Uint8Array} */ b) => ({ size: b.byteLength, body: new Blob([b]).stream(), text: async () => new TextDecoder().decode(b) });
  return {
    files,
    async get(/** @type {string} */ k, /** @type {any} */ o) { const b = files.get(k); if (!b) return null; const r = o?.range; return obj(r ? b.slice(r.offset, r.offset + r.length) : b); },
    async put(/** @type {string} */ k, /** @type {any} */ v) { files.set(k, typeof v === "string" ? new TextEncoder().encode(v) : v && typeof v.getReader === "function" ? new Uint8Array(await new Response(v).arrayBuffer()) : v); },
    async delete(/** @type {string[]} */ keys) { for (const k of [keys].flat()) files.delete(k); },
    async list(/** @type {any} */ o) {
      const set = new Set();
      for (const k of files.keys()) if (k.startsWith(o.prefix)) { const rest = k.slice(o.prefix.length); const i = rest.indexOf("/"); if (i >= 0) set.add(o.prefix + rest.slice(0, i + 1)); }
      // As in R2, objects carry their upload time (here: always newer than any kept copy).
      const objects = o.delimiter ? [] : [...files.keys()].filter((k) => k.startsWith(o.prefix)).map((key) => ({ key, uploaded: new Date(8.64e15) }));
      return { objects, delimitedPrefixes: o.delimiter ? [...set] : [] };
    },
    async createMultipartUpload(/** @type {string} */ key) { const uploadId = `u${uploads.size + 1}`; uploads.set(uploadId, { key, parts: new Map() }); return { key, uploadId }; },
    resumeMultipartUpload(/** @type {string} */ key, /** @type {string} */ uploadId) {
      const u = uploads.get(uploadId);
      if (!u || u.key !== key) throw new Error("no such upload");
      return {
        async uploadPart(/** @type {number} */ n, /** @type {Uint8Array} */ body) { u.parts.set(n, body); return { partNumber: n, etag: `e${n}` }; },
        async complete(/** @type {any[]} */ list) {
          const chunks = list.map((p) => { const b = u.parts.get(p.partNumber); if (!b || p.etag !== `e${p.partNumber}`) throw new Error("bad part"); return b; });
          const all = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
          let at = 0;
          for (const c of chunks) { all.set(c, at); at += c.byteLength; }
          files.set(key, all);
          uploads.delete(uploadId);
          return { size: all.byteLength };
        },
        async abort() { uploads.delete(uploadId); },
      };
    },
  };
}

const ID = "11111111-2222-3333-4444-555555555555";
const OWNER = { authorization: "Bearer owner-token" };

/** @param {any} env @param {string} method @param {string} path @param {{ headers?: Record<string, string>, body?: any, fetch?: any, now?: () => number }} [o] */
async function call(env, method, path, o = {}) {
  const url = new URL(`https://ai.example.com${path}`);
  const body = o.body === undefined ? undefined : o.body instanceof Uint8Array ? o.body : JSON.stringify(o.body);
  const res = await handleVoice(new Request(url, { method, headers: o.headers, body }), env, url, { uuid: () => ID, fetch: o.fetch, now: o.now });
  assert.ok(res, `no response for ${method} ${path}`);
  const type = res.headers.get("content-type") ?? "";
  return { status: res.status, headers: res.headers, data: type.startsWith("application/json") ? await res.json() : new Uint8Array(await res.arrayBuffer()) };
}

test("requests are checked: audio only, an optional surah for Quran, sizes", () => {
  assert.equal(checkVoiceRequest({ fileName: "story.mp3", bytes: 5e6 }).ok, true);
  assert.match(/** @type {any} */ (checkVoiceRequest({ fileName: "story.exe", bytes: 5e6 })).error, /audio file/);
  assert.match(/** @type {any} */ (checkVoiceRequest({ fileName: "a.wav", bytes: 3e9 })).error, /2 GB/);
  // No surah typed: the recording is read and its surahs and ayat are found (never guessed).
  const auto = /** @type {any} */ (checkVoiceRequest({ fileName: "taraweeh.mp3", bytes: 5e6, kind: "quran" }));
  assert.equal(auto.ok, true);
  assert.equal(auto.value.surah, null);
  assert.equal(/** @type {any} */ (checkVoiceRequest({ fileName: "taraweeh.mp3", bytes: 5e6, kind: "quran", surah: "" })).value.surah, null);
  assert.match(/** @type {any} */ (checkVoiceRequest({ fileName: "a.wav", bytes: 5e6, kind: "quran", surah: 200 })).error, /1 to 114/);
  const q = /** @type {any} */ (checkVoiceRequest({ fileName: "duha.m4a", bytes: 5e6, kind: "quran", surah: 93, ayat: "1-11", reciter: "Qari <b>X</b>" }));
  assert.equal(q.ok, true);
  assert.equal(q.value.reciter, "Qari bXb");
  assert.equal(partsFor(PART_SIZE), 1);
  assert.equal(partsFor(PART_SIZE + 1), 2);
});

test("tickets are bound to one recording, one purpose, and expire", async () => {
  const T0 = Date.UTC(2026, 10, 20);
  const t = await makeTicket("secret", ID, "runner", 60, T0);
  assert.equal(await checkTicket("secret", ID, t, ["runner"], T0 + 1000), true);
  assert.equal(await checkTicket("secret", ID, t, ["download"], T0 + 1000), false);
  assert.equal(await checkTicket("secret", "99999999-2222-3333-4444-555555555555", t, ["runner"], T0 + 1000), false);
  assert.equal(await checkTicket("other", ID, t, ["runner"], T0 + 1000), false);
  assert.equal(await checkTicket("secret", ID, t, ["runner"], T0 + 61_000), false);
  assert.equal(await checkTicket("secret", ID, "runner.1.abc", ["runner"], 0), false);
});

test("upload in pieces, the film starts on GitHub, the runner reports and sends the film back", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  // Nobody without the studio key.
  assert.equal((await call(env, "POST", "/api/voice", { body: { fileName: "a.mp3", bytes: 2000 } })).status, 401);

  const audio = new Uint8Array(PART_SIZE + 1234).map((_, i) => i % 251);
  const created = await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "From $40 to a Lamborghini.mp3", bytes: audio.byteLength, topic: "From $40 to a Lamborghini" } });
  assert.equal(created.status, 201);
  assert.deepEqual(created.data, { id: ID, partSize: PART_SIZE, parts: 2 });

  // A wrong-sized piece is refused.
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio.slice(0, 10) })).status, 400);
  const p1 = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio.slice(0, PART_SIZE) });
  const p2 = await call(env, "PUT", `/api/voice/${ID}/parts/2`, { headers: OWNER, body: audio.slice(PART_SIZE) });
  assert.equal(p2.data.etag, "e2");

  /** @type {any[]} */
  const dispatched = [];
  const gh = async (/** @type {string} */ u, /** @type {any} */ init) => { dispatched.push({ u, body: JSON.parse(init.body) }); return new Response(null, { status: 204 }); };
  const done = await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p1.data, p2.data] }, fetch: gh });
  assert.equal(done.status, 202);
  assert.equal(done.data.status, "queued");
  assert.equal(dispatched.length, 1);
  assert.match(dispatched[0].u, /actions\/workflows\/voice-film\.yml\/dispatches$/);
  const inputs = dispatched[0].body.inputs;
  assert.equal(inputs.voice_id, ID);
  assert.equal(inputs.kind, "narration");
  assert.equal(inputs.ext, "mp3");
  assert.equal(inputs.site, "https://ai.example.com");
  assert.equal(Object.keys(inputs).length <= 10, true, "GitHub allows at most 10 inputs");
  assert.equal(String(done.data.progress[0].message.bn).length > 0, true);

  // The upload is closed: no more pieces.
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio.slice(0, PART_SIZE) })).status, 409);

  // The runner reads the recording with its ticket, byte for byte.
  const ticket = inputs.ticket;
  assert.equal((await call(env, "GET", `/api/voice/${ID}/audio`)).status, 401);
  const got = await call(env, "GET", `/api/voice/${ID}/audio?ticket=${ticket}`);
  assert.equal(got.status, 200);
  assert.deepEqual(got.data, audio);

  // Progress, then the film comes back in pieces.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/progress`, { body: { stage: "words", params: { count: 6127 } } })).status, 401);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { body: { stage: "nope" } })).status, 400);
  const w = await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { body: { stage: "words", params: { count: 6127 }, runUrl: "https://github.com/o/r/actions/runs/42" } });
  assert.equal(w.data.status, "running");
  const film = new Uint8Array(4096).fill(7);
  const open = await call(env, "POST", `/api/voice/${ID}/film?ticket=${ticket}`, { body: { bytes: film.byteLength } });
  assert.equal(open.data.parts, 1);
  const fp = await call(env, "PUT", `/api/voice/${ID}/film/parts/1?ticket=${ticket}`, { body: film });
  assert.equal((await call(env, "POST", `/api/voice/${ID}/film/complete?ticket=${ticket}`, { body: { parts: [fp.data], seconds: 2400 } })).status, 200);
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { body: { stage: "done", params: { minutes: 40 } } });

  // The creator sees it done, with a download link that works without the key and only for this film.
  const view = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.equal(view.data.status, "done");
  assert.equal(view.data.run.runUrl, "https://github.com/o/r/actions/runs/42");
  assert.equal(view.data.film.seconds, 2400);
  assert.equal(view.data.progress.at(-1).message.en, "Film ready: 40 min. Download it below.");
  assert.equal("uploadId" in view.data || "audioKey" in view.data, false);
  const dl = await call(env, "GET", view.data.download);
  assert.equal(dl.status, 200);
  assert.deepEqual(dl.data, film);
  assert.match(String(dl.headers.get("content-disposition")), /From 40 to a Lamborghini\.mp4/);
  // The player streams and seeks: a byte range comes back as 206 with only those bytes.
  assert.equal(dl.headers.get("accept-ranges"), "bytes");
  const part = await call(env, "GET", view.data.download, { headers: { range: "bytes=100-199" } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 100-199/4096");
  assert.equal(part.headers.get("content-length"), "100");
  assert.equal(part.data.byteLength, 100);
  assert.equal((await call(env, "GET", view.data.download, { headers: { range: "bytes=5000-" } })).status, 416);
  // A download ticket cannot read the recording or report progress.
  const dlTicket = new URL(view.data.download, "https://x").searchParams.get("ticket");
  assert.equal((await call(env, "GET", `/api/voice/${ID}/audio?ticket=${dlTicket}`)).status, 401);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/progress?ticket=${dlTicket}`, { body: { stage: "done" } })).status, 401);

  const list = await call(env, "GET", "/api/voice", { headers: OWNER });
  assert.equal(list.data.films.length, 1);
  assert.equal(list.data.films[0].id, ID);
});

test("without GitHub the recording is kept and the reason is said; Quran waits for a scholar", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token" };
  const audio = new Uint8Array(5000).fill(1);
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "duha.mp3", bytes: audio.byteLength, kind: "quran", surah: 93 } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  const done = await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] } });
  assert.equal(done.data.status, "failed");
  assert.match(done.data.progress.at(-1).message.en, /GitHub is not connected/);
  assert.match(done.data.progress.at(-1).message.bn, /থেমে গেছে/);
  // A Quran film that finished is "awaiting review", never plain "done".
  const t = await makeTicket("owner-token", ID, "runner", 60);
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${t}`, { body: { stage: "done", params: { minutes: 3, review: 1 } } });
  const view = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.equal(view.data.status, "awaiting-review");
  assert.match(view.data.progress.at(-1).message.en, /scholar/);
});

test("a film that still fails is stored, served and shown as a marked draft with its reasons", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const audio = new Uint8Array(5000).fill(9);
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "draft.mp3", bytes: audio.byteLength } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  const gh = async () => new Response(null, { status: 204 });
  const started = await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] }, fetch: gh });
  const ticket = started.data.progress && (await makeTicket("owner-token", ID, "runner", 3600));
  const blocks = [
    { code: "critic.relevance", en: "42% of the shots are relevant to the words; 80% is the floor.", bn: "শটের ৪২% কথার সঙ্গে প্রাসঙ্গিক; ন্যূনতম ৮০% দরকার।" },
    { code: "critic.designed", en: "The film has 0.4 designed moments a minute; 1.2 is the floor.", bn: "প্রতি মিনিটে ডিজাইন করা মুহূর্ত ০.৪টি; ন্যূনতম ১.২ দরকার।" },
  ];
  const film = new Uint8Array(4096).fill(5);
  const opened = await call(env, "POST", `/api/voice/${ID}/film?ticket=${ticket}`, { body: { bytes: film.byteLength, draft: true, blocks } });
  assert.equal(opened.status, 201);
  const fp = await call(env, "PUT", `/api/voice/${ID}/film/parts/1?ticket=${ticket}`, { body: film });
  assert.equal((await call(env, "POST", `/api/voice/${ID}/film/complete?ticket=${ticket}`, { body: { parts: [fp.data], seconds: 2400 } })).status, 200);
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { body: { stage: "done", params: { minutes: 40, draft: 1 } } });

  // The creator sees a draft, never a released film, with the reasons in both languages.
  const view = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.equal(view.data.status, "draft");
  assert.equal(view.data.draft, true);
  assert.deepEqual(view.data.blocks, blocks);
  assert.equal(view.data.film.seconds, 2400);
  assert.match(view.data.progress.at(-1).message.en, /Draft ready/);
  assert.match(view.data.progress.at(-1).message.bn, /খসড়া তৈরি/);
  // The draft download works like a film's download.
  const dl = await call(env, "GET", view.data.download);
  assert.equal(dl.status, 200);
  assert.deepEqual(dl.data, film);
  // The list says the same thing.
  const list = await call(env, "GET", "/api/voice", { headers: OWNER });
  assert.equal(list.data.films[0].status, "draft");
  assert.equal(list.data.films[0].blocks.length, 2);

  // A draft can be started again: the draft marker and its reasons go with it.
  const again = await call(env, "POST", `/api/voice/${ID}/retry`, { headers: OWNER, fetch: gh });
  assert.equal(again.status, 202);
  assert.equal(again.data.draft, false);
  assert.deepEqual(again.data.blocks, []);
  assert.equal(again.data.status, "queued");
});

test("a released film is not a draft, and a draft's reasons are cleaned", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const audio = new Uint8Array(5000).fill(2);
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "ok.mp3", bytes: audio.byteLength } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  const started = await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] }, fetch: async () => new Response(null, { status: 204 }) });
  assert.ok(started.status === 202);
  const ticket = await makeTicket("owner-token", ID, "runner", 3600);
  const film = new Uint8Array(2048).fill(3);
  await call(env, "POST", `/api/voice/${ID}/film?ticket=${ticket}`, { body: { bytes: film.byteLength } });
  const fp = await call(env, "PUT", `/api/voice/${ID}/film/parts/1?ticket=${ticket}`, { body: film });
  await call(env, "POST", `/api/voice/${ID}/film/complete?ticket=${ticket}`, { body: { parts: [fp.data], seconds: 600 } });
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { body: { stage: "done", params: { minutes: 10 } } });
  const view = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.equal(view.data.status, "done");
  assert.equal(view.data.draft, false);
  assert.deepEqual(view.data.blocks, []);
  assert.equal(view.data.progress.at(-1).message.en, "Film ready: 10 min. Download it below.");

  // Blocks are kept short: a code, one line per language, at most three.
  const second = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  await call(second, "POST", "/api/voice", { headers: OWNER, body: { fileName: "d.mp3", bytes: 5000 } });
  await call(second, "POST", `/api/voice/${ID}/film?ticket=${await makeTicket("owner-token", ID, "runner", 600)}`, { body: { bytes: 2048, draft: true, blocks: [{ code: "critic.dark", en: "x".repeat(900), bn: "y" }, { code: "", en: "no code", bn: "" }, { code: "b", en: "three", bn: "তিন" }] } });
  const rec = JSON.parse(new TextDecoder().decode(second.FILMS.files.get(`voice/${ID}/voice.json`)));
  assert.equal(rec.filmUpload.blocks.length, 2, "a block with no code is dropped");
  assert.equal(rec.filmUpload.blocks[0].en.length, 300);
});

test("other paths are not handled here", async () => {
  const url = new URL("https://x/api/films");
  assert.equal(await handleVoice(new Request(url), { FILMS: fakeBucket(), STUDIO_TOKEN: "t" }, url), null);
});

test("a slug or file-name topic becomes the event's name (the Champlain film headlined \"07\")", () => {
  assert.equal(/** @type {any} */ (checkVoiceRequest({ fileName: "07-champlain-towers-surfside.mp3", bytes: 5e6 })).value.topic, "Champlain Towers Surfside");
  assert.equal(/** @type {any} */ (checkVoiceRequest({ fileName: "a.mp3", bytes: 5e6, topic: "07-champlain-towers-surfside" })).value.topic, "Champlain Towers Surfside");
  assert.equal(/** @type {any} */ (checkVoiceRequest({ fileName: "a.mp3", bytes: 5e6, topic: "Hyatt Regency walkway collapse, Kansas City, 1981" })).value.topic, "Hyatt Regency walkway collapse, Kansas City, 1981");

  // The St. Francis film (31 Dec 2026): a copy of a voice file, with the studio's own tags in its name.
  assert.equal(/** @type {any} */ (checkVoiceRequest({ fileName: "zupona-f1-st-francis-dam-1928-full (2).mp3", bytes: 5e6 })).value.topic, "St. Francis Dam, 1928");
  assert.equal(/** @type {any} */ (checkVoiceRequest({ fileName: "zupona_f1_st_francis_dam_1928_full (2).mp3", bytes: 5e6 })).value.topic, "St. Francis Dam, 1928");
});

test("no topic typed: the file name is the topic, unless it is a generic name", () => {
  assert.equal(/** @type {any} */ (checkVoiceRequest({ fileName: "Ramesh Babu - From Barber to Rolls-Royce.mp3", bytes: 5e6 })).value.topic, "Ramesh Babu - From Barber to Rolls-Royce");
  assert.equal(/** @type {any} */ (checkVoiceRequest({ fileName: "My narration.webm", bytes: 5e6 })).value.topic, "");
  assert.equal(/** @type {any} */ (checkVoiceRequest({ fileName: "20261120_0012.m4a", bytes: 5e6 })).value.topic, "");
  assert.equal(/** @type {any} */ (checkVoiceRequest({ fileName: "a.mp3", bytes: 5e6, topic: "Gold rush" })).value.topic, "Gold rush");
});

test("the creator's own photos and clips: only pictures and clips, in pieces, listable, and removed with the film", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const audio = new Uint8Array(5000).fill(3);
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "story.mp3", bytes: audio.byteLength } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  /** @type {any[]} */
  const sent = [];
  const gh = async (/** @type {string} */ _u, /** @type {any} */ init) => { sent.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); };
  await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] }, fetch: gh });
  const ticket = sent[0].inputs.ticket;

  const post = (/** @type {any} */ body, /** @type {any} */ headers = OWNER) => call(env, "POST", `/api/voice/${ID}/own`, { headers, body });
  // Only a studio key or this film's ticket may add a file.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/own`, { body: { fileName: "a.jpg", bytes: 100 } })).status, 401);
  // Only the types a picture can be made from; no empty or oversized file.
  assert.match(String((await post({ fileName: "notes.txt", bytes: 100 })).data.error), /photo or clip: jpg, jpeg, png, webp, mp4, mov/);
  assert.match(String((await post({ fileName: "a.jpg", bytes: 0 })).data.error), /empty/);
  assert.match(String((await post({ fileName: "a.jpg", bytes: 300 * 1024 * 1024 })).data.error), /200 MB/);
  assert.match(String((await post({ fileName: "a.jpg", bytes: 2.5 })).data.error), /empty/);

  // A photo into two pieces; a piece of the wrong size is refused; the key names the file safely.
  const photo = new Uint8Array(PART_SIZE + 10).map((_, i) => (i * 7) % 251);
  const opened = await post({ fileName: "My Street.JPG", bytes: photo.byteLength });
  assert.equal(opened.status, 201);
  assert.equal(opened.data.parts, 2);
  assert.equal(opened.data.key, `voice/${ID}/own/1-My-Street.jpg`);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/own/parts/1`, { headers: OWNER, body: photo.slice(0, 5) })).status, 400);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/own/parts/3`, { headers: OWNER, body: photo })).status, 400);
  const o1 = await call(env, "PUT", `/api/voice/${ID}/own/parts/1`, { headers: OWNER, body: photo.slice(0, PART_SIZE) });
  // The upload is not closed until every piece is named.
  assert.match(String((await call(env, "POST", `/api/voice/${ID}/own/complete`, { headers: OWNER, body: { parts: [o1.data] } })).data.error), /all 2 pieces/);
  const o2 = await call(env, "PUT", `/api/voice/${ID}/own/parts/2`, { headers: OWNER, body: photo.slice(PART_SIZE) });
  assert.deepEqual((await call(env, "POST", `/api/voice/${ID}/own/complete`, { headers: OWNER, body: { parts: [o1.data, o2.data] } })).data, { ok: true, files: 1 });
  // A finished upload cannot be added to again.
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/own/parts/1`, { headers: OWNER, body: photo.slice(0, PART_SIZE) })).status, 409);

  // A clip goes up in one piece and is the film's second file.
  const clip = new Uint8Array(4096).fill(4);
  const cOpen = await post({ fileName: "harbour.mp4", bytes: clip.byteLength });
  assert.equal(cOpen.data.parts, 1);
  const c1 = await call(env, "PUT", `/api/voice/${ID}/own/parts/1`, { headers: OWNER, body: clip });
  assert.deepEqual((await call(env, "POST", `/api/voice/${ID}/own/complete`, { headers: OWNER, body: { parts: [c1.data] } })).data, { ok: true, files: 2 });

  // The film machine lists them and fetches each one with its ticket; nobody else does.
  assert.equal((await call(env, "GET", `/api/voice/${ID}/own`)).status, 401);
  assert.equal((await call(env, "GET", `/api/voice/${ID}/own/1`)).status, 401);
  const listed = await call(env, "GET", `/api/voice/${ID}/own?ticket=${ticket}`);
  assert.deepEqual(listed.data.files.map((/** @type {any} */ f) => [f.index, f.fileName, f.ext, f.bytes]), [[1, "My Street.JPG", "jpg", photo.byteLength], [2, "harbour.mp4", "mp4", 4096]]);
  assert.equal(listed.data.bytes, photo.byteLength + 4096);
  const gotPhoto = await call(env, "GET", `/api/voice/${ID}/own/1?ticket=${ticket}`);
  assert.equal(gotPhoto.status, 200);
  assert.deepEqual(gotPhoto.data, photo);
  assert.equal(gotPhoto.headers.get("content-type"), "image/jpeg");
  assert.match(String(gotPhoto.headers.get("content-disposition")), /My-Street\.JPG/);
  assert.deepEqual((await call(env, "GET", `/api/voice/${ID}/own/2`, { headers: OWNER })).data, clip);
  assert.equal((await call(env, "GET", `/api/voice/${ID}/own/3?ticket=${ticket}`)).status, 404);
  // The creator sees the files too (never the upload's internals).
  const view = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.deepEqual(view.data.ownFiles.map((/** @type {any} */ f) => f.fileName), ["My Street.JPG", "harbour.mp4"]);

  // Deleting the film removes the creator's files from the bucket as well.
  assert.equal((await call(env, "DELETE", `/api/voice/${ID}`, { headers: OWNER })).status, 200);
  assert.deepEqual([...env.FILMS.files.keys()].filter((k) => k.includes("/own/")), []);
});

test("a stopped film starts again from the saved recording; a film can be deleted", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const audio = new Uint8Array(5000).fill(3);
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "story.mp3", bytes: audio.byteLength } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  /** @type {any[]} */
  const sent = [];
  const gh = async (/** @type {string} */ _u, /** @type {any} */ init) => { sent.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); };
  await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] }, fetch: gh });
  // Running: no retry.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/retry`, { headers: OWNER, fetch: gh })).status, 409);
  const t = sent[0].inputs.ticket;
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${t}`, { body: { stage: "check", error: "200 pictures could not be downloaded" } });
  assert.equal((await call(env, "POST", `/api/voice/${ID}/retry`, { fetch: gh })).status, 401);
  // A film with stored swaps (a re-make) starts again as a whole film: the old film it would join onto is gone.
  const key = `voice/${ID}/voice.json`;
  const stored = JSON.parse(new TextDecoder().decode(env.FILMS.files.get(key)));
  env.FILMS.files.set(key, new TextEncoder().encode(JSON.stringify({ ...stored, swaps: [{ shotId: "s1", candidateId: "c1" }] })));
  const again = await call(env, "POST", `/api/voice/${ID}/retry`, { headers: OWNER, fetch: gh });
  assert.equal(again.status, 202);
  assert.equal(again.data.status, "queued");
  assert.equal(sent.length, 2, "dispatched again with a fresh ticket");
  assert.equal(sent[1].inputs.swaps, "", "a retry is a whole film, not a re-make of a film that is gone");
  // Delete removes the recording and the record.
  assert.equal((await call(env, "DELETE", `/api/voice/${ID}`)).status, 401);
  assert.equal((await call(env, "DELETE", `/api/voice/${ID}`, { headers: OWNER })).status, 200);
  assert.deepEqual([...env.FILMS.files.keys()], [`voice-index/changed/${ID}`], "nothing of the film is left, only the mark that its record changed");
  assert.equal((await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER })).status, 404);
});

test("a film whose runner died (no failure sent) can be started again once GitHub says its run ended", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "story.mp3", bytes: 5000 } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: new Uint8Array(5000) });
  let state = "in_progress";
  /** @type {string[]} */
  const asked = [];
  const gh = async (/** @type {string} */ u, /** @type {any} */ init) => {
    asked.push(u);
    if (u.endsWith("/actions/runs/77")) return new Response(JSON.stringify({ status: state }), { headers: { "content-type": "application/json" } });
    return new Response(null, { status: 204 });
  };
  await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] }, fetch: gh });
  const t = await makeTicket("owner-token", ID, "runner", 60);
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${t}`, { body: { stage: "pictures", params: { assets: 3 }, runUrl: "https://github.com/o/r/actions/runs/77" } });
  assert.equal((await call(env, "POST", `/api/voice/${ID}/retry`, { headers: OWNER, fetch: gh })).status, 409, "still running on GitHub: no retry");
  assert.ok(asked.some((u) => u === "https://api.github.com/repos/o/r/actions/runs/77"));
  state = "completed";
  const again = await call(env, "POST", `/api/voice/${ID}/retry`, { headers: OWNER, fetch: gh });
  assert.equal(again.status, 202);
  const rec = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.ok(rec.data.progress.some((/** @type {any} */ e) => !e.ok && /runner was shut down/.test(e.message.en)), "the stop is written down");
});

test("the runner searches Pixabay through the Worker; the key stays on the Worker", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", PIXABAY_API_KEY: "pk-secret" };
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "story.mp3", bytes: 5000 } });
  /** @type {string[]} */
  const asked = [];
  const pixabay = async (/** @type {string} */ u) => { asked.push(u); return new Response(JSON.stringify({ hits: [{ id: 1, tags: "barber, salon" }] }), { headers: { "content-type": "application/json" } }); };
  const t = await makeTicket("owner-token", ID, "runner", 60);
  assert.equal((await call(env, "GET", `/api/voice/${ID}/stock?q=barber`, { fetch: pixabay })).status, 401);
  const r = await call(env, "GET", `/api/voice/${ID}/stock?ticket=${t}&kind=video&q=barber%20shop&per_page=20&safesearch=true&evil=1`, { fetch: pixabay });
  assert.equal(r.status, 200);
  assert.equal(r.data.hits[0].tags, "barber, salon");
  const up = new URL(asked[0]);
  assert.equal(up.origin + up.pathname, "https://pixabay.com/api/videos/");
  assert.equal(up.searchParams.get("key"), "pk-secret");
  assert.equal(up.searchParams.get("q"), "barber shop");
  assert.equal(up.searchParams.get("evil"), null, "only Pixabay's own options pass");
  assert.ok(!JSON.stringify(r.data).includes("pk-secret"));
  // The owner (studio key) may search too; a download ticket may not.
  assert.equal((await call(env, "GET", `/api/voice/${ID}/stock?kind=image&q=barber`, { headers: OWNER, fetch: pixabay })).status, 200);
  const dl = await makeTicket("owner-token", ID, "download", 60);
  assert.equal((await call(env, "GET", `/api/voice/${ID}/stock?ticket=${dl}&q=barber`, { fetch: pixabay })).status, 401);
});

test("Quran: the reviewer listens, taps each ayah end, and the film is made again with those times", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const audio = new Uint8Array(5000).fill(2);
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "duha.mp3", bytes: audio.byteLength, kind: "quran", surah: 93 } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  /** @type {any[]} */
  const sent = [];
  const gh = async (/** @type {string} */ _u, /** @type {any} */ init) => { sent.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); };
  await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] }, fetch: gh });
  const t = sent[0].inputs.ticket;
  // Not ready yet: no marks.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/marks`, { headers: OWNER, body: { start: 1, ends: [2], by: "A" }, fetch: gh })).status, 409);
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${t}`, { body: { stage: "done", params: { minutes: 3, review: 1 }, report: { ayat: [{ ref: "93:1" }, { ref: "93:2" }, { ref: "93:3" }] } } });
  const view = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.match(view.data.listen, /\/audio\?ticket=listen\./);
  const heard = await call(env, "GET", view.data.listen);
  assert.deepEqual(heard.data, audio, "the reviewer's player gets the uploaded recitation");
  assert.equal((await call(env, "POST", `/api/voice/${ID}/marks`, { headers: OWNER, body: { start: 1, ends: [4, 8], by: "Hafiz A" }, fetch: gh })).status, 400, "3 ayat need 3 ends");
  const ok = await call(env, "POST", `/api/voice/${ID}/marks`, { headers: OWNER, body: { start: 1, ends: [4, 8, 12.5], by: "Hafiz A" }, fetch: gh });
  assert.equal(ok.status, 202);
  assert.equal(ok.data.status, "queued");
  assert.match(ok.data.progress.at(-2).message.bn, /রিভিউয়ার/);
  const quran = JSON.parse(sent.at(-1).inputs.quran);
  assert.deepEqual(quran.marks, { start: 1, ends: [4, 8, 12.5], by: "Hafiz A" });
});

test("the Craft Ledger: the runner reads it and records the film; the audience hook adds retention", async () => {
  const { LEDGER_KEY, ledgerAudience } = await import("./voice-api.mjs");
  const bucket = fakeBucket();
  const env = { FILMS: bucket, STUDIO_TOKEN: "owner-token" };
  await bucket.put(`voice/${ID}/voice.json`, JSON.stringify({ id: ID, kind: "narration", ext: "mp3", progress: [] }));
  const ticket = await makeTicket("owner-token", ID, "runner", 3600, Date.now());
  assert.equal((await call(env, "GET", `/api/voice/${ID}/ledger`)).status, 401);
  const empty = await call(env, "GET", `/api/voice/${ID}/ledger?ticket=${ticket}`);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.data.films, []);
  const report = { critic: { verdict: "pass", measures: { seconds: 180, movingShare: 0.7, designedPerMinute: 2, avgShot: 4, narrationCoverage: 1, cutsIn30: 8, longestShot: 7, cueCoverage: 0.9, subtitles: { maxGap: 2 } } } };
  const put = await call(env, "POST", `/api/voice/${ID}/ledger?ticket=${ticket}`, { body: { report, genre: "biography" } });
  assert.equal(put.status, 200);
  assert.equal(put.data.films, 1);
  assert.equal(put.data.note.code, "craft.added");
  // The second film reads the first's record.
  const read = await call(env, "GET", `/api/voice/${ID}/ledger`, { headers: OWNER });
  assert.equal(read.data.films.length, 1);
  assert.equal(read.data.films[0].filmId, ID);
  assert.equal(read.data.films[0].genre, "biography");
  assert.equal(read.data.films[0].measures.subtitleGap, 2);
  // A report without measures teaches nothing and says so.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/ledger?ticket=${ticket}`, { body: { report: {} } })).status, 400);
  // The audience hook: a retention report for a film in the ledger lands on its record; an unknown film is a note.
  const curve = Array.from({ length: 100 }, (_, i) => ({ at: i / 100, watching: 0.9 - i * 0.006 }));
  const note = await ledgerAudience(bucket, ID, { filmId: ID, videoId: "abc", at30: 70, half: 50, end: 35, curve, drops: [], holds: [] }, "2026-11-26T00:00:00Z");
  assert.equal(note?.code, "craft.audience");
  const after = JSON.parse(new TextDecoder().decode(bucket.files.get(LEDGER_KEY)));
  assert.equal(after.films[0].audience.at30, 70);
  const unknown = await ledgerAudience(bucket, "99999999-2222-3333-4444-555555555555", { at30: 70, end: 35, curve }, "2026-11-26T00:00:00Z");
  assert.equal(unknown?.code, "craft.noFilm");
});

test("the daily schedule continues past the original fifteen and warns before exhaustion", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const now = () => Date.parse("2026-12-28T10:23:00Z");
  /** @type {string[]} */
  const dispatched = [];
  const net = async (/** @type {string} */ u, /** @type {any} */ init) => {
    if (u.includes("daily-film.yml/dispatches")) dispatched.push(JSON.parse(init.body).inputs.topic_id);
    return new Response(null, { status: 204 });
  };
  let i = 0;
  async function seed(/** @type {string} */ topicId, uploaded = true) {
    const id = String(++i).padStart(36, "0");
    await env.FILMS.put(`voice/${id}/voice.json`, JSON.stringify({ id, daily: { topicId }, uploaded, createdAt: "2026-11-01T00:00:00Z" }));
  }
  const start = () => call(env, "POST", "/api/voice/daily", { headers: OWNER, fetch: net, now });
  for (const topic of DAILY_TOPICS.slice(0, 15)) await seed(topic.id);
  await seed("teton-dam");
  await seed("deepwater-horizon");
  await seed("oroville-dam", false);
  const first = await start();
  assert.equal(first.status, 202);
  assert.equal(first.data.topic, "oroville-dam");
  assert.equal(first.data.remainingAfterThisFilm, DAILY_TOPICS.length - 16);
  assert.equal((await start()).status, 409);
  // Simulate later days by replacing today's pending record with an older upload.
  await env.FILMS.delete([`voice/${ID}/voice.json`]);
  for (const topic of DAILY_TOPICS.slice(15, -1)) await seed(topic.id);
  const last = await start();
  assert.equal(last.status, 202);
  assert.equal(last.data.remainingAfterThisFilm, 0);
  assert.match(last.data.warning, /add more topics/i);
  await env.FILMS.delete([`voice/${ID}/voice.json`]);
  await seed(last.data.topic);
  const empty = await start();
  assert.equal(empty.status, 502);
  assert.match(empty.data.error, /add more topics/i);
  assert.deepEqual(dispatched, ["oroville-dam", DAILY_TOPICS.at(-1)?.id]);
});

test("the daily film: one a day, the next unused topic, the brain and the voice through the runner's ticket", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r", GROQ_API_KEY: "groq", GEMINI_API_KEY: "gem", GEMINI_POOL: "off" };
  /** @type {any[]} */
  const calls = [];
  const net = async (/** @type {string} */ u, /** @type {any} */ init) => {
    calls.push({ u, body: init?.body ? JSON.parse(init.body) : null });
    if (u.includes("api.github.com")) return new Response(null, { status: 204 });
    if (u.includes("api.groq.com")) return new Response(JSON.stringify({ choices: [{ message: { content: "Part one words." }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 3 } }), { status: 200 });
    return new Response("{}", { status: 500 });
  };
  assert.equal((await call(env, "POST", "/api/voice/daily", {})).status, 401);
  const t0 = Date.parse("2026-11-26T10:23:00Z");
  const started = await call(env, "POST", "/api/voice/daily", { headers: OWNER, fetch: net, now: () => t0 });
  assert.equal(started.status, 202);
  assert.equal(started.data.topic, "tacoma-narrows-1940");
  const gh = calls.find((c) => c.u.includes("daily-film.yml/dispatches"));
  assert.equal(gh.body.inputs.topic_id, "tacoma-narrows-1940");
  assert.equal(gh.body.inputs.voice_id, ID);
  const ticket = gh.body.inputs.ticket;
  // One a day: a second start the same day is refused.
  assert.equal((await call(env, "POST", "/api/voice/daily", { headers: OWNER, fetch: net, now: () => t0 + 3600_000 })).status, 409);

  // The brain: only with this film's ticket; Groq answers first.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/brain`, { body: { prompt: "x" } })).status, 401);
  const brain = await call(env, "POST", `/api/voice/${ID}/brain?ticket=${ticket}`, { body: { system: "s", prompt: "Write part one.", maxTokens: 900 }, fetch: net, now: () => t0 });
  assert.equal(brain.status, 200);
  assert.equal(brain.data.text, "Part one words.");
  assert.equal(brain.data.model, "openai/gpt-oss-120b");

  // The voice goes up in pieces with the ticket; complete starts the voiceover film.
  const audio = new Uint8Array(4096).map((_, i) => i % 7);
  const opened = await call(env, "POST", `/api/voice/${ID}/voice?ticket=${ticket}`, { body: { bytes: audio.byteLength }, now: () => t0 });
  assert.deepEqual(opened.data, { partSize: PART_SIZE, parts: 1 });
  const p1 = await call(env, "PUT", `/api/voice/${ID}/parts/1?ticket=${ticket}`, { body: audio, now: () => t0 });
  const done = await call(env, "POST", `/api/voice/${ID}/complete?ticket=${ticket}`, { body: { parts: [p1.data] }, fetch: net, now: () => t0 });
  assert.equal(done.status, 202);
  const vf = calls.filter((c) => c.u.includes("voice-film.yml/dispatches")).at(-1);
  assert.equal(vf.body.inputs.ext, "mp3");
  assert.match(vf.body.inputs.topic, /Tacoma Narrows/);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/voice?ticket=${ticket}`, { body: { bytes: 4096 }, now: () => t0 })).status, 409);

  // The next day: the next topic (Tacoma has its voice, never repeated).
  const next = await call(env, "POST", "/api/voice/daily", { headers: OWNER, fetch: net, now: () => t0 + 24 * 3600_000 });
  assert.equal(next.data.topic, "st-francis-dam");
});

test("an uploaded voice's runner may ask the free brain (text only, never Claude), but never send a voice", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GROQ_API_KEY: "groq", GEMINI_API_KEY: "gem", GEMINI_POOL: "off", BRAIN: "claude", ANTHROPIC_API_KEY: "paid" };
  const created = await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "a.mp3", bytes: 2000 } });
  const ticket = await makeTicket("owner-token", created.data.id, "runner", 3600);
  /** @type {any[]} */
  const sent = [];
  const net = async (/** @type {string} */ u, /** @type {any} */ init) => { sent.push({ u, body: JSON.parse(init.body) }); return new Response(JSON.stringify({ choices: [{ message: { content: "beats" }, finish_reason: "stop" }] }), { status: 200 }); };
  const r = await call(env, "POST", `/api/voice/${ID}/brain?ticket=${ticket}`, { body: { req: { stage: "voice-director", system: [{ text: "sys" }, { text: "x", image: "data" }], messages: [{ role: "user", content: [{ text: "plan" }] }], maxTokens: 900 } }, fetch: net });
  assert.equal(r.status, 200);
  assert.equal(r.data.text, "beats");
  assert.ok(sent.every((x) => x.u.includes("api.groq.com")), "never the paid brain");
  assert.equal(JSON.stringify(sent[0].body).includes("data"), false, "no pictures sent");
  assert.equal((await call(env, "POST", `/api/voice/${ID}/brain`, { body: { prompt: "x" } })).status, 401);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/voice?ticket=${ticket}`, { body: { bytes: 2000 } })).status, 401);
});

test("the runner's brain is the free pool: a prompt too big for Groq is sent back to be split (413) with only Groq on; with Groq and Gemini on, a busy Groq falls to Gemini", async () => {
  // (a) Only Groq on: a prompt too big for Groq is refused at once (413), and the pool has no other
  //     provider to repair to, so nothing is sent anywhere.
  {
    const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GROQ_API_KEY: "groq", GEMINI_POOL: "off" };
    const created = await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "a.mp3", bytes: 2000 } });
    const ticket = await makeTicket("owner-token", created.data.id, "runner", 3600);
    /** @type {string[]} */
    const sent = [];
    const busy = async (/** @type {string} */ u) => { sent.push(u); return new Response("Rate limit reached: tokens per minute", { status: 429 }); };
    const big = await call(env, "POST", `/api/voice/${ID}/brain?ticket=${ticket}`, { body: { req: { stage: "V4", system: [{ text: "sys" }], messages: [{ role: "user", content: [{ text: "x".repeat(40000) }] }], maxTokens: 900 } }, fetch: busy });
    assert.equal(big.status, 413);
    assert.equal(big.data.tooLarge, true);
    assert.ok(big.data.tokens > big.data.limit);
    assert.equal(sent.length, 0, "Groq refuses a too-large prompt before sending anything; with no other provider the pool sends nothing");
  }
  // (b) Groq + Gemini on: a busy Groq (429) makes the pool fall to Gemini, so Gemini is called ("never
  //     Gemini" is no longer true — the pool now fails over inside one route call).
  {
    const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GROQ_API_KEY: "groq", GEMINI_API_KEY: "gem", GEMINI_POOL: "off" };
    const created = await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "a.mp3", bytes: 2000 } });
    const ticket = await makeTicket("owner-token", created.data.id, "runner", 3600);
    /** @type {string[]} */
    const sent = [];
    const busy = async (/** @type {string} */ u) => { sent.push(u); return new Response("Rate limit reached: tokens per minute", { status: 429 }); };
    const r = await call(env, "POST", `/api/voice/${ID}/brain?ticket=${ticket}`, { body: { req: { stage: "V4", system: [{ text: "sys" }], messages: [{ role: "user", content: [{ text: "plan" }] }], maxTokens: 900 } }, fetch: busy });
    assert.equal(r.status, 429);
    assert.match(r.data.error, /busy/);
    // Groq was tried (api.groq.com) and, on 429, the pool fell to Gemini (generativelanguage.googleapis.com).
    assert.ok(sent.some((u) => u.includes("api.groq.com")), "Groq was tried");
    assert.ok(sent.some((u) => u.includes("generativelanguage.googleapis.com")), "Gemini was tried after Groq's 429 (the pool fails over inside one route call)");
  }
});

test("the caption track rides beside the film, for the owner only", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const audio = new Uint8Array(4096).fill(3);
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "a.mp3", bytes: audio.byteLength, topic: "The Tacoma Narrows Bridge" } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  const gh = async () => new Response(null, { status: 204 });
  await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] }, fetch: gh });
  // The runner's ticket comes from the dispatch the Worker sent; here it is made the same way.
  const rt = await makeTicket("owner-token", ID, "runner", 3600, Date.now());
  const film = new Uint8Array(4096).fill(9);
  const open = await call(env, "POST", `/api/voice/${ID}/film?ticket=${rt}`, { body: { bytes: film.byteLength } });
  const fp = await call(env, "PUT", `/api/voice/${ID}/film/parts/1?ticket=${rt}`, { body: film });
  await call(env, "POST", `/api/voice/${ID}/film/complete?ticket=${rt}`, { body: { parts: [fp.data], seconds: 60 } });
  void open;

  // Only the runner may write the caption files.
  const srt = "1\n00:00:00,000 --> 00:00:01,000\nthe deck fell\n";
  const raw = new TextEncoder().encode(srt);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/captions/srt`, { body: raw })).status, 401);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/captions/srt?ticket=${rt}`, { body: raw })).status, 200);
  // Only the two caption formats are accepted.
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/captions/txt?ticket=${rt}`, { body: "x" })).status, 404);

  // The owner's view offers the file it has, and not one it does not.
  const view = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.equal(typeof view.data.captions.srt, "string");
  assert.equal("vtt" in view.data.captions, false);

  // The same download ticket serves the caption file, as SubRip with the film's name.
  const got = await call(env, "GET", view.data.captions.srt);
  assert.equal(got.status, 200);
  assert.equal(new TextDecoder().decode(got.data), srt);
  assert.match(String(got.headers.get("content-type")), /application\/x-subrip/);
  assert.match(String(got.headers.get("content-disposition")), /The Tacoma Narrows Bridge\.srt/);
  // Without a ticket, and for a file the film does not have, nothing is served.
  assert.equal((await call(env, "GET", `/api/voice/${ID}/captions/srt`)).status, 401);
  assert.equal((await call(env, "GET", `/api/voice/${ID}/captions/vtt?ticket=${new URL(view.data.captions.srt, "https://x").searchParams.get("ticket")}`)).status, 404);
});

test("Q4: a recitation whose passage was not found surely waits for the surah, then continues from the same recording", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const audio = new Uint8Array(5000).fill(4);
  const created = await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "taraweeh.mp3", bytes: audio.byteLength, kind: "quran" } });
  assert.equal(created.data.id, ID);
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  /** @type {any[]} */
  const sent = [];
  const gh = async (/** @type {string} */ _u, /** @type {any} */ init) => { sent.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); };
  await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] }, fetch: gh });
  // No surah typed: the workflow is told to find the passage (never a surah it was not given).
  assert.equal(JSON.parse(sent[0].inputs.quran).surah, null);
  const ticket = sent[0].inputs.ticket;
  // The locator was not sure enough: it stops, and the studio asks instead of rendering a guess.
  await call(env, "POST", `/api/voice/${ID}/progress?ticket=${ticket}`, { body: { stage: "need-surah" } });
  const waiting = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.equal(waiting.data.status, "needs-surah");
  assert.match(waiting.data.progress.at(-1).message.en, /Please choose the surah/);
  assert.equal(waiting.data.film, null, "nothing is rendered from an unsure location");
  // Only the owner, only a real surah, and only while waiting.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/surah`, { body: { surah: 93 } })).status, 401);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/surah`, { headers: OWNER, body: { surah: 0 } })).status, 400);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/surah`, { headers: OWNER, body: { surah: "x" } })).status, 400);
  const picked = await call(env, "POST", `/api/voice/${ID}/surah`, { headers: OWNER, body: { surah: 93, ayat: "1-11" }, fetch: gh });
  assert.equal(picked.status, 202);
  assert.equal(picked.data.status, "queued");
  const quran = JSON.parse(sent.at(-1).inputs.quran);
  assert.equal(quran.surah, 93);
  assert.equal(quran.ayat, "1-11");
  // Once it is under way the ask is closed.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/surah`, { headers: OWNER, body: { surah: 94 } })).status, 409);
});

test("Q4: a typed surah is unchanged: the runner is told that surah and never asked for one", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const audio = new Uint8Array(5000).fill(5);
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "duha.mp3", bytes: audio.byteLength, kind: "quran", surah: 93 } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  /** @type {any[]} */
  const sent = [];
  const gh = async (/** @type {string} */ _u, /** @type {any} */ init) => { sent.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); };
  const done = await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] }, fetch: gh });
  assert.equal(done.status, 202);
  assert.equal(JSON.parse(sent[0].inputs.quran).surah, 93);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/surah`, { headers: OWNER, body: { surah: 94 }, fetch: gh })).status, 409, "a film that is already running is never re-asked");
});

test("the reference judge rides on the film: saved by the runner, shown to the owner, refused to anyone else", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token" };
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "story.mp3", bytes: 5e6, kind: "narration" } });
  const rt = await makeTicket("owner-token", ID, "runner", 3600);
  const watch = {
    lengthSeconds: 900, hookText: "On the night of April twentieth eleven men died on a rig in the Gulf of Mexico.",
    firstNumberAtSec: 4, firstStakeAtSec: 12, wordsPerMinute: 148, avgShotSeconds: 5.5,
    shares: { archive: 0.3, mapsDiagramsAnimation: 0.5, onScreenText: 0.1, talkingHeads: 0, stock: 0.1 },
    chapterTurnsSec: [0, 80, 240, 400, 560, 720], revealsSec: [290, 700], musicStyle: "low strings", ending: "It answers the question.",
  };
  const judge = {
    score: 71, at: new Date().toISOString(), model: "gemini-3.8-flash",
    checks: [{ id: "hook", max: 20, earned: 12 }],
    gaps: [{ id: "hook", stage: "shot plan", file: "local/voice-film.mjs", text: { en: "The hook is late.", bn: "হুক দেরিতে।" } }],
    watch,
  };
  // A judgment is data from a model: it is checked before it is stored.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/judge?ticket=${rt}`, { body: { ...judge, score: 140 } })).status, 400);
  // No ticket: refused.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/judge`, { body: judge })).status, 401);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/judge?ticket=${rt}`, { body: judge })).status, 201);

  // The film's page (owner view) carries the score and the gap in both languages.
  const view = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.equal(view.data.judge.score, 71);
  assert.equal(view.data.judge.gaps[0].text.en, "The hook is late.");
  assert.ok(view.data.judge.gaps[0].text.bn.length > 0);
  assert.equal(view.data.judge.image, null, "no picture until the runner sends one");

  // The side-by-side picture: JPEG only, runner only, then offered on the owner's link.
  const jpeg = new Uint8Array(2048).fill(7);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/judge/image?ticket=${rt}`, { headers: { "content-type": "text/plain" }, body: jpeg })).status, 415);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/judge/image?ticket=${rt}`, { headers: { "content-type": "image/jpeg" }, body: jpeg })).status, 201);
  const again = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.match(String(again.data.judge.image), /\/judge\/image\?ticket=/);
  const pic = await call(env, "GET", again.data.judge.image);
  assert.equal(pic.status, 200);
  assert.match(String(pic.headers.get("content-type")), /image\/jpeg/);

  // The whole judgment is served too, and the winning films are readable by the runner that needs them.
  const full = await call(env, "GET", `/api/voice/${ID}/judge?ticket=${rt}`);
  assert.equal(full.status, 200);
  assert.equal(full.data.gaps.length, 1);
  assert.equal((await call(env, "GET", `/api/voice/${ID}/judge`)).status, 401);
  const ref = await call(env, "GET", `/api/voice/${ID}/reference?ticket=${rt}`);
  assert.equal(ref.status, 200);
  assert.deepEqual(ref.data.records, []);
});

test("a byte range is read the way browsers send it", () => {
  assert.deepEqual(byteRange("bytes=0-", 1000), { start: 0, end: 999 });
  assert.deepEqual(byteRange("bytes=10-19", 1000), { start: 10, end: 19 });
  assert.deepEqual(byteRange("bytes=900-5000", 1000), { start: 900, end: 999 });
  assert.deepEqual(byteRange("bytes=-100", 1000), { start: 900, end: 999 });
  assert.equal(byteRange(null, 1000), null);
  assert.equal(byteRange("bytes=0-1,5-9", 1000), null);
  assert.equal(byteRange("bytes=1000-", 1000), "bad");
  assert.equal(byteRange("bytes=50-10", 1000), "bad");
});

test("the runner's ticket reads one picture through Workers AI; no ticket, no look; the film's looks are capped", async () => {
  const ai = { run: async () => ({ response: '{"score":8}' }) };
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", AI: ai };
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "a.mp3", bytes: 2000 } });
  const ticket = await makeTicket("owner-token", ID, "runner", 600);
  const image = `data:image/jpeg;base64,${btoa("jpegbytes")}`;
  assert.equal((await call(env, "POST", `/api/voice/${ID}/vision`, { body: { question: "q", image } })).status, 401);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/vision?ticket=${ticket}`, { body: { question: "q" } })).status, 400);
  const ok = await call(env, "POST", `/api/voice/${ID}/vision?ticket=${ticket}`, { body: { question: "q", image } });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.text, '{"score":8}');
  assert.equal(ok.data.used, 1);
  assert.equal((await call({ ...env, AI: undefined }, "POST", `/api/voice/${ID}/vision?ticket=${ticket}`, { body: { question: "q", image } })).status, 503);
  for (let i = ok.data.used; i < ok.data.cap; i++) await call(env, "POST", `/api/voice/${ID}/vision?ticket=${ticket}`, { body: { question: "q", image } });
  const over = await call(env, "POST", `/api/voice/${ID}/vision?ticket=${ticket}`, { body: { question: "q", image } });
  assert.equal(over.status, 429);
});

test("a film comes with its thumbnails, upload kit, Shorts and delivery checklist: runner writes by name, owner reads, others never", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const audio = new Uint8Array(4096).fill(3);
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "a.mp3", bytes: audio.byteLength, topic: "Deepwater Horizon" } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data] }, fetch: async () => new Response(null, { status: 204 }) });
  const rt = await makeTicket("owner-token", ID, "runner", 3600, Date.now());

  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  // Only the runner writes; only the named files are accepted; the size limits hold.
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/extra/thumb-A.jpg`, { body: jpg })).status, 401);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/extra/evil.sh?ticket=${rt}`, { body: jpg })).status, 400);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/extra/thumb-A.jpg?ticket=${rt}`, { body: new Uint8Array(0) })).status, 400);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/extra/thumb-A.jpg?ticket=${rt}`, { body: jpg })).status, 201);
  const kit = { title: "Deepwater Horizon: what happened", titles: ["Deepwater Horizon: what happened", "The 87 minutes"], description: "d", chapters: [{ stamp: "0:00", title: "Start" }], tags: ["a"], hashtags: ["#x"], pinnedComment: "q?", advice: ["be careful"] };
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/extra/upload-kit.json?ticket=${rt}`, { body: new TextEncoder().encode(JSON.stringify(kit)) })).status, 201);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/extra/short-1.mp4?ticket=${rt}`, { body: new Uint8Array(2048).fill(5) })).status, 201);
  const delivery = { at: "now", ok: false, missing: ["shorts"], line: "missing: the Shorts", lineBn: "বাদ পড়েছে: শর্টস", items: [{ code: "shorts", status: "missing", message: { en: "No Short was made.", bn: "কোনো শর্ট তৈরি হয়নি।" } }] };
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/extra/delivery.json?ticket=${rt}`, { body: new TextEncoder().encode(JSON.stringify(delivery)) })).status, 201);
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/extra/delivery.json?ticket=${rt}`, { body: new TextEncoder().encode("not json") })).status, 400);

  // The owner's view lists each file with a short-lived link and carries the checklist in both languages.
  const view = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.deepEqual(Object.keys(view.data.extras).sort(), ["delivery.json", "short-1.mp4", "thumb-A.jpg", "upload-kit.json"]);
  assert.equal(view.data.delivery.missing[0], "shorts");
  assert.equal(view.data.delivery.items[0].bn, "কোনো শর্ট তৈরি হয়নি।");
  // The same link serves the file as stored: a thumbnail shown inline, a Short as a download.
  const thumb = await call(env, "GET", view.data.extras["thumb-A.jpg"] + "&inline=1");
  assert.equal(thumb.status, 200);
  assert.equal(thumb.headers.get("content-type"), "image/jpeg");
  assert.match(String(thumb.headers.get("content-disposition")), /^inline/);
  assert.deepEqual([...thumb.data], [...jpg]);
  // The film wears it: on its page and in the list, by a link that opens and stays the same while a page keeps looking.
  const listed = async () => (await call(env, "GET", "/api/voice", { headers: OWNER })).data.films[0].cover;
  assert.equal(await listed(), view.data.cover);
  assert.equal((await call(env, "GET", view.data.cover)).headers.get("content-type"), "image/jpeg");
  assert.equal((await call(env, "PUT", `/api/voice/${ID}/extra/thumb-chosen.jpg?ticket=${rt}`, { body: jpg })).status, 201);
  assert.match(await listed(), /extra\/thumb-chosen\.jpg\?ticket=.+&inline=1$/);
  const kitGot = await call(env, "GET", view.data.extras["upload-kit.json"]);
  assert.equal(kitGot.data.titles[1], "The 87 minutes");
  const short = await call(env, "GET", view.data.extras["short-1.mp4"]);
  assert.match(String(short.headers.get("content-disposition")), /^attachment/);
  // No ticket, no file; a file the film does not have is a 404.
  assert.equal((await call(env, "GET", `/api/voice/${ID}/extra/thumb-A.jpg`)).status, 401);
  assert.equal((await call(env, "GET", view.data.extras["thumb-A.jpg"].replace("thumb-A", "thumb-B"))).status, 404);
  // Deleting the film takes its files with it.
  await call(env, "DELETE", `/api/voice/${ID}`, { headers: OWNER });
  assert.equal([...env.FILMS.files.keys()].filter((k) => k.includes("/extra/")).length, 0);
});

test("W14: the frame judge's score and top 3 weaknesses ride on the film; its picture swaps run as a re-make, twice at most", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "story.mp3", bytes: 5e6, kind: "narration" } });
  const rt = await makeTicket("owner-token", ID, "runner", 3600);
  const cand = (/** @type {string} */ id) => ({ id, source: "wikimedia", licence: "CC0-1.0", mediaUrl: `https://upload.example/${id}.jpg`, thumbnailUrl: `https://upload.example/${id}.jpg`, sourcePageUrl: `https://commons.wikimedia.org/wiki/File:${id}` });
  const pack = { version: 1, filmId: ID, shots: [{ id: "SC0001-1", scene: "SC0001", index: 1, start: 0, end: 3, words: "x", pick: cand("a"), candidates: [cand("a"), cand("b")] }], chapters: [], words: [] };
  await env.FILMS.put(`voice/${ID}/edit.json`, JSON.stringify(pack));
  /** @type {any[]} */
  const sent = [];
  const gh = async (/** @type {string} */ _u, /** @type {any} */ init) => { sent.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); };
  const weak = (/** @type {any} */ extra = {}) => ({
    score: 3.7, outOf: 10, ready: false, at: new Date().toISOString(), measured: 10, frames: 90,
    dimensions: [{ id: "hook", score: 3, measure: "4 cuts", target: "10 cuts" }],
    weaknesses: [{ dimension: "hook", score: 3, text: { en: "Hook: 3/10.", bn: "হুক: ৩/১০।" } }],
    swaps: [{ shotId: "SC0001-1", candidateId: "b" }], ...extra,
  });
  assert.equal((await call(env, "POST", `/api/voice/${ID}/frame-judge`, { body: weak() })).status, 401);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/frame-judge?ticket=${rt}`, { body: weak({ score: 11 }) })).status, 400);
  const first = await call(env, "POST", `/api/voice/${ID}/frame-judge?ticket=${rt}`, { body: weak(), fetch: gh });
  assert.equal(first.status, 201);
  assert.equal(first.data.revising, true);
  assert.equal(sent.length, 1, "the swap re-make was dispatched");
  const view = await call(env, "GET", `/api/voice/${ID}`, { headers: OWNER });
  assert.equal(view.data.frameJudge.score, 3.7);
  assert.equal(view.data.frameJudge.weaknesses[0].text.bn, "হুক: ৩/১০।");
  assert.equal((await call(env, "POST", `/api/voice/${ID}/frame-judge?ticket=${rt}`, { body: weak(), fetch: gh })).data.round, 2);
  const third = await call(env, "POST", `/api/voice/${ID}/frame-judge?ticket=${rt}`, { body: weak(), fetch: gh });
  assert.equal(third.data.revising, false, "a third round is never started");
  assert.equal(sent.length, 2);
  const ready = await call(env, "POST", `/api/voice/${ID}/frame-judge?ticket=${rt}`, { body: weak({ ready: true, score: 8.4 }), fetch: gh });
  assert.equal(ready.data.revising, false);
});

test("W14: judge orders with no picture swap still re-make the whole film, once per round, and the pack carries them", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "story.mp3", bytes: 5e6, kind: "narration" } });
  const rt = await makeTicket("owner-token", ID, "runner", 3600);
  const cand = (/** @type {string} */ id) => ({ id, source: "wikimedia", licence: "CC0-1.0", mediaUrl: `https://upload.example/${id}.jpg`, thumbnailUrl: `https://upload.example/${id}.jpg`, sourcePageUrl: `https://commons.wikimedia.org/wiki/File:${id}` });
  const shot = (/** @type {number} */ n) => ({ id: `SC000${n}-1`, scene: `SC000${n}`, index: 1, start: n * 3, end: n * 3 + 3, words: "x", pick: cand(`p${n}`), candidates: [cand(`p${n}`)] });
  const pack = { version: 1, filmId: ID, shots: [shot(0), shot(1)], parts: [{ index: 1, from: 0, to: 3 }, { index: 2, from: 3, to: 6 }], chapters: [], words: [] };
  await env.FILMS.put(`voice/${ID}/edit.json`, JSON.stringify(pack));
  /** @type {any[]} */
  const sent = [];
  const gh = async (/** @type {string} */ _u, /** @type {any} */ init) => { sent.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); };
  const rec = { score: 5, outOf: 10, ready: false, at: new Date().toISOString(), measured: 10, frames: 9, dimensions: [], weaknesses: [{ dimension: "hook", score: 3, text: { en: "Hook.", bn: "হুক।" } }], swaps: [], orders: [{ dimension: "hook", action: "split-hook", shots: ["SC0000-1"], from: 0, to: 3 }] };
  const r = await call(env, "POST", `/api/voice/${ID}/frame-judge?ticket=${rt}`, { body: rec, fetch: gh });
  assert.equal(r.data.revising, true);
  assert.equal(sent.length, 1);
  const stored = JSON.parse(await (await env.FILMS.get(`voice/${ID}/edit.json`)).text());
  assert.equal(stored.revision.orders[0].action, "split-hook");
  assert.equal(stored.revision.round, 1);
  const { changedParts } = await import("../engine/src/edit-pack.mjs");
  assert.deepEqual(changedParts(stored, [{ shotId: "SC0000-1" }]).changed, [1, 2], "every part is rendered again");
});

test("one recording, one run: a delivered draft is not made again by itself; a released film still is", async () => {
  const rt = await makeTicket("owner-token", ID, "runner", 3600);
  const cand = (/** @type {string} */ id) => ({ id, source: "wikimedia", licence: "CC0-1.0", mediaUrl: `https://upload.example/${id}.jpg`, thumbnailUrl: `https://upload.example/${id}.jpg`, sourcePageUrl: `https://commons.wikimedia.org/wiki/File:${id}` });
  const pack = { version: 1, filmId: ID, shots: [{ id: "SC0000-1", scene: "SC0000", index: 1, start: 0, end: 3, words: "x", pick: cand("a"), candidates: [cand("a"), cand("b")] }], parts: [{ index: 1, from: 0, to: 3 }], chapters: [], words: [] };
  const judged = { score: 5, outOf: 10, ready: false, at: new Date().toISOString(), measured: 10, frames: 9, dimensions: [], weaknesses: [{ dimension: "hook", score: 3, text: { en: "Hook.", bn: "হুক।" } }], swaps: [{ shotId: "SC0000-1", candidateId: "b" }] };
  for (const [draft, extra, runs] of /** @type {const} */ ([[true, {}, 0], [false, {}, 2], [true, { AUTO_REMAKE_DRAFTS: "on" }, 2]])) {
    const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r", ...extra };
    await env.FILMS.put(`voice/${ID}/voice.json`, JSON.stringify({ id: ID, kind: "narration", ext: "mp3", uploaded: true, createdAt: new Date().toISOString(), film: { key: "k", bytes: 9, draft }, progress: [{ stage: "done", ok: true, at: new Date().toISOString(), message: { en: "", bn: "" } }] }));
    await env.FILMS.put(`voice/${ID}/edit.json`, JSON.stringify(pack));
    let sent = 0;
    const gh = async () => { sent += 1; return new Response(null, { status: 204 }); };
    await call(env, "POST", `/api/voice/${ID}/shot-check?ticket=${rt}`, { body: { failing: ["SC0000-1"], checked: 1 }, fetch: gh });
    await call(env, "POST", `/api/voice/${ID}/frame-judge?ticket=${rt}`, { body: judged, fetch: gh });
    assert.equal(sent, runs, `draft=${draft}`);
  }
});

test("a narrator's script goes with the recording: Text → Voice by its job id, the daily film with its voice; an upload has none", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token" };
  const tts = "99999999-2222-3333-4444-555555555555";
  await env.FILMS.put(`tts/${tts}/text.txt`, "The death toll was eleven.");
  const open = (extra) => call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "v.mp3", bytes: 5000, kind: "narration", ...extra } });
  await open({});
  assert.equal((await call(env, "GET", `/api/voice/${ID}/script`, { headers: OWNER })).status, 404);
  await open({ ttsId: "../../x" });
  assert.equal((await call(env, "GET", `/api/voice/${ID}/script`, { headers: OWNER })).status, 404);
  await open({ ttsId: tts });
  const got = await call(env, "GET", `/api/voice/${ID}/script`, { headers: OWNER });
  assert.equal(new TextDecoder().decode(got.data), "The death toll was eleven.");
  assert.equal((await call(env, "GET", `/api/voice/${ID}/script`, {})).status, 401);
});

test("a dead GitHub token: the start says it plainly, a retry drops nothing, and health's check reads it", async () => {
  const { githubTokenState, forgetTokenChecks } = await import("./github-token.mjs");
  const { planDoctor } = await import("./film-doctor.mjs");
  forgetTokenChecks();
  const bucket = fakeBucket();
  const env = { FILMS: bucket, STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "secret-gh", GITHUB_REPO: "o/r", SITE_URL: "https://ai.example.com" };
  let status = 401;
  let asked = 0;
  const gh = async () => { asked += 1; return new Response(status === 204 ? null : '{"message":"Bad credentials"}', { status }); };
  // health: the token is tried, the answer is cached, and the token is in none of it
  assert.equal(await githubTokenState(env, { fetch: gh }), "bad");
  assert.equal(await githubTokenState(env, { fetch: gh }), "bad");
  assert.equal(asked, 1);

  const made = await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "story.mp3", bytes: 5e6 } });
  await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: new Uint8Array(5e6) });
  const done = await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [{ partNumber: 1, etag: "e1" }] }, fetch: gh });
  assert.equal(made.status, 201);
  const last = /** @type {any} */ (done.data).progress.at(-1);
  assert.equal(last.cause, "github-token");
  assert.match(last.message.en, /recording is saved.*GITHUB_TOKEN/);
  assert.match(last.message.bn, /রেকর্ডিং নিরাপদে/);
  assert.doesNotMatch(JSON.stringify(done.data), /secret-gh|Bad credentials/);

  // the film doctor leaves it to the owner, also for a raw line written before 23 Dec
  const old = { id: "x", status: "failed", progress: [{ ok: false, stage: "queued", at: "2026-12-19T00:00:00Z", message: { en: 'Stopped at "queued": Film not started: the GitHub token is wrong or expired. {}' } }] };
  const plan = planDoctor([old, { .../** @type {any} */ (done.data), status: "failed" }], {}, Date.parse("2027-01-01"));
  assert.deepEqual(plan.retry, []);

  // still dead: a retry is refused and the record is untouched
  const before = bucket.files.get(`voice/${ID}/voice.json`);
  const refused = await call(env, "POST", `/api/voice/${ID}/retry`, { headers: OWNER, fetch: gh });
  assert.equal(refused.status, 502);
  assert.equal(bucket.files.get(`voice/${ID}/voice.json`), before);

  // the token works again: one tap starts it
  status = 204;
  const again = await call(env, "POST", `/api/voice/${ID}/retry`, { headers: OWNER, fetch: async (/** @type {any} */ u) => new Response(null, { status: String(u).endsWith("/dispatches") ? 204 : 200 }) });
  assert.equal(again.status, 202);
});

test("a self-test of voice-film.yml on main gets its own TEST record and a runner ticket; nobody else does", async () => {
  const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const pub = /** @type {any} */ (await crypto.subtle.exportKey("jwk", pair.publicKey));
  const jwks = async () => new Response(JSON.stringify({ keys: [{ ...pub, kid: "k1" }] }));
  const enc = (/** @type {any} */ o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Date.parse("2026-12-28T18:00:00Z");
  const t = Math.floor(now / 1000);
  const claims = { iss: "https://token.actions.githubusercontent.com", aud: "zupona-selftest", repository: "o/r", ref: "refs/heads/main", workflow_ref: "o/r/.github/workflows/voice-film.yml@refs/heads/main", exp: t + 300, nbf: t - 10 };
  const sign = async (/** @type {any} */ c) => {
    const head = `${enc({ alg: "RS256", kid: "k1" })}.${enc(c)}`;
    return `${head}.${Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(head))).toString("base64url")}`;
  };
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const o = (/** @type {string} */ token) => ({ headers: { authorization: `Bearer ${token}` }, body: { topic: "Teton Dam", runUrl: "https://github.com/o/r/actions/runs/52313561972" }, fetch: jwks, now: () => now });
  assert.equal((await call(env, "POST", "/api/voice/selftest", o(await sign({ ...claims, aud: "zupona-daily" })))).status, 401);
  assert.equal((await call(env, "POST", "/api/voice/selftest", o(await sign({ ...claims, workflow_ref: "o/r/.github/workflows/voice-film.yml@refs/heads/dev", ref: "refs/heads/dev" })))).status, 401);
  assert.equal((await call(env, "POST", "/api/voice/selftest", o("wrong"))).status, 401);
  const made = await call(env, "POST", "/api/voice/selftest", o(await sign(claims)));
  assert.equal(made.status, 201);
  assert.equal(made.data.id, ID);
  assert.equal(await checkTicket("owner-token", ID, made.data.ticket, ["runner"], now), true);
  const list = await call(env, "GET", "/api/voice", { headers: OWNER, now: () => now });
  const film = list.data.films.find((/** @type {any} */ f) => f.id === ID);
  assert.equal(film.selftest, true);
  assert.match(film.topic, /^TEST · Teton Dam/);
  assert.equal(film.status, "running");
  // No recording was uploaded: a retry is refused, so the film doctor's cron never loops on it.
  assert.equal((await call(env, "POST", `/api/voice/${ID}/retry`, { headers: OWNER, now: () => now })).status, 409);
});

test("Short delivery metadata validates stored files and never exposes raw paths or tickets", async()=>{
  const {cleanDelivery}=await import("./voice-api.mjs");
  const d=cleanDelivery({shortDetails:[{id:"short-2",state:"delivered",kit:{title:"/workspace/private",description:"?ticket=secret"}},{id:"short-1",state:"delivered"}]},{"short-2.mp4":100});
  assert.deepEqual(d.shortDetails.map(s=>s.state),["file-missing","delivered","not-made"]);
  assert.equal(d.shortDetails[1].quality.ready,false);
  assert.doesNotMatch(JSON.stringify(d.shortDetails),/workspace|ticket/);
});

test("a held film is saved, not started, and starts once when asked", async () => {
  const env = { FILMS: fakeBucket(), STUDIO_TOKEN: "owner-token", GITHUB_TOKEN: "gh", GITHUB_REPO: "o/r" };
  const audio = new Uint8Array(5000).fill(3);
  let starts = 0;
  const gh = async () => { starts += 1; return new Response(null, { status: 204 }); };
  await call(env, "POST", "/api/voice", { headers: OWNER, body: { fileName: "held.mp3", bytes: audio.byteLength } });
  const p = await call(env, "PUT", `/api/voice/${ID}/parts/1`, { headers: OWNER, body: audio });
  const held = await call(env, "POST", `/api/voice/${ID}/complete`, { headers: OWNER, body: { parts: [p.data], hold: true }, fetch: gh });
  assert.equal(held.data.status, "uploaded");
  assert.equal(starts, 0);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/start-held`, { fetch: gh })).status, 401);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/start-held`, { headers: OWNER, fetch: gh })).status, 202);
  assert.equal((await call(env, "POST", `/api/voice/${ID}/start-held`, { headers: OWNER, fetch: gh })).status, 409);
  assert.equal(starts, 1);
});
