import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pollPause, sheetOnlyJudge, uploadFilm } from "./film-judge.mjs";

/** A Gemini Files API that starts the upload, then answers PROCESSING `processing` times before ACTIVE (or forever). */
function gemini(processing, { fail = false } = {}) {
  let asked = 0;
  const f = async (/** @type {string} */ url, /** @type {any} */ init = {}) => {
    if (url.includes("/upload/v1beta/files")) return new Response("{}", { status: 200, headers: { "x-goog-upload-url": "https://up.example/u" } });
    if (url === "https://up.example/u") return new Response(JSON.stringify({ file: { name: "files/abc", uri: "https://g/files/abc" } }), { status: 200 });
    if (!init.method || init.method === "GET") {
      asked += 1;
      const state = fail ? "FAILED" : asked > processing ? "ACTIVE" : "PROCESSING";
      return new Response(JSON.stringify({ state, uri: "https://g/files/abc", mimeType: "video/mp4" }), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };
  return { f, asked: () => asked };
}

test("the wait for Gemini to read the film grows with each question and is capped", () => {
  assert.equal(pollPause(0), 2000);
  assert.ok(pollPause(3) > pollPause(1));
  assert.equal(pollPause(20), 20000);
});

test("a long film still PROCESSING after the old two minutes is waited for, then judged", async () => {
  const dir = mkdtempSync(join(tmpdir(), "judge-"));
  try {
    const film = join(dir, "film.mp4");
    writeFileSync(film, "x");
    // 30 PROCESSING answers: with the old fixed 60 x 2 s the wait was 2 minutes and this film was skipped.
    const g = gemini(30);
    let slept = 0;
    const got = await uploadFilm({ apiKey: "k", file: film, fetch: /** @type {any} */ (g.f), sleep: async (ms) => { slept += ms; } });
    assert.equal(got.uri, "https://g/files/abc");
    assert.ok(slept > 120_000, `waited ${slept} ms of pretend time, more than the old two minutes`);
    assert.equal(g.asked(), 31);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a film that never leaves PROCESSING gives up after the wait, saying how long", async () => {
  const dir = mkdtempSync(join(tmpdir(), "judge-"));
  try {
    const film = join(dir, "film.mp4");
    writeFileSync(film, "x");
    await assert.rejects(uploadFilm({ apiKey: "k", file: film, fetch: /** @type {any} */ (gemini(1e9).f), sleep: async () => {}, waitMs: 60_000 }), /still PROCESSING after 1 minutes/);
    await assert.rejects(uploadFilm({ apiKey: "k", file: film, fetch: /** @type {any} */ (gemini(0, { fail: true }).f), sleep: async () => {} }), /state FAILED/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("when the full judge cannot run, the contact sheet is read by the free vision path instead", async () => {
  const dir = mkdtempSync(join(tmpdir(), "judge-"));
  try {
    const sheet = join(dir, "sheet.jpg");
    writeFileSync(sheet, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    /** @type {any} */
    let seen = null;
    const ok = async (/** @type {string} */ url, /** @type {any} */ init) => { seen = { url, body: JSON.parse(init.body) }; return new Response(JSON.stringify({ text: "Pictures match the story; two tiles repeat.", model: "llama-vision" }), { status: 200 }); };
    const got = await sheetOnlyJudge({ sheet, site: "https://s.example", id: "i", ticket: "t k", fetch: /** @type {any} */ (ok) });
    assert.equal(got?.text, "Pictures match the story; two tiles repeat.");
    assert.equal(got?.model, "llama-vision");
    assert.match(seen.url, /^https:\/\/s\.example\/api\/voice\/i\/vision\?ticket=t%20k$/);
    assert.match(seen.body.image, /^data:image\/jpeg;base64,/);
    assert.match(seen.body.question, /contact sheet/);
    // The vision relay refusing (its daily allowance) is a null, never a throw: the checklist names the reason.
    assert.equal(await sheetOnlyJudge({ sheet, site: "https://s.example", id: "i", ticket: "t", fetch: /** @type {any} */ (async () => new Response("{}", { status: 429 })) }), null);
    assert.equal(await sheetOnlyJudge({ sheet, site: "https://s.example", id: "i", ticket: "t", fetch: /** @type {any} */ (async () => { throw new Error("offline"); }) }), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
