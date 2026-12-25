import assert from "node:assert/strict";
import { existsSync, mkdtempSync, statSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { streamToFile } from "./render-film.mjs";

const dir = mkdtempSync(join(tmpdir(), "stream-"));
const answer = () => new Response(new ReadableStream({ start(c) { for (let i = 0; i < 40; i += 1) c.enqueue(new Uint8Array(100_000)); c.close(); } }));

test("a download is written whole", async () => {
  const file = join(dir, "ok.part");
  assert.equal(await streamToFile(answer(), file, 1e9), 4_000_000);
  assert.equal(statSync(file).size, 4_000_000);
});

// /dev/full answers every write with "no space left", as a full disk does. Only the link to it is ever removed.
test("a full disk fails the download instead of leaving it waiting for ever", { skip: !existsSync("/dev/full"), timeout: 20_000 }, async () => {
  const file = join(dir, "full.part");
  symlinkSync("/dev/full", file);
  await assert.rejects(streamToFile(answer(), file, 1e9), { code: "ENOSPC" });
});

test("a file that cannot be opened fails too", { timeout: 20_000 }, async () => {
  await assert.rejects(streamToFile(answer(), join(dir, "no-such-folder", "x.part"), 1e9), { code: "ENOENT" });
});
