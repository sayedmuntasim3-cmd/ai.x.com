import test from "node:test";
import assert from "node:assert/strict";
import { pageContent } from "./render-film.mjs";

const grey = (n, fn) => Uint8Array.from({ length: n }, (_, i) => fn(i));
test("a near-empty paper page is not a picture; a photograph and a figure with ink are", () => {
  assert.equal(pageContent(grey(4096, (i) => (i % 97 === 0 ? 230 : 240))).ok, false, "grey paper with a faint line");
  assert.equal(pageContent(grey(4096, (i) => ((i * 37) % 255))).ok, true, "a busy photograph");
  assert.equal(pageContent(grey(4096, (i) => (i < 300 ? 20 : 235))).ok, true, "a figure with dark ink");
  assert.equal(pageContent(new Uint8Array(3)).ok, true, "too small to judge: not refused");
});
