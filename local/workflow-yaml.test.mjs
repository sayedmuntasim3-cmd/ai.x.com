// Two branches that add the same key merge in git without a conflict, and GitHub then refuses the whole workflow
// (#592 and #593 both added max_parallel and a concurrency block). No YAML library here, so only the block mappings
// the workflows use are read: a key twice at one level of one mapping.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

/** @returns {string[]} "line N: key" for every key set twice in one mapping */
export function duplicateKeys(text) {
  const found = [];
  /** @type {{ indent: number, keys: Set<string> }[]} */
  const open = [];
  let block = -1; // the indent of the key whose | or > text is being skipped
  text.split("\n").forEach((line, n) => {
    if (!line.trim()) return;
    let indent = line.length - line.trimStart().length;
    if (block >= 0 && indent > block) return;
    block = -1;
    let rest = line.slice(indent);
    if (rest.startsWith("#")) return;
    const dash = /^(-\s+)+/.exec(rest)?.[0] ?? "";
    // A new list item starts new mappings at and under its own column.
    if (dash) while (open.length && open.at(-1).indent > indent) open.pop();
    indent += dash.length;
    rest = rest.slice(dash.length);
    const m = /^("[^"]*"|'[^']*'|[^\s:'"{}[\]][^:]*?):(?:\s+(.*))?$/.exec(rest);
    if (!m) return;
    while (open.length && open.at(-1).indent > indent) open.pop();
    if (open.at(-1)?.indent !== indent) open.push({ indent, keys: new Set() });
    const key = m[1].replace(/^["']|["']$/g, "");
    if (open.at(-1).keys.has(key)) found.push(`line ${n + 1}: ${key}`);
    open.at(-1).keys.add(key);
    if (/^[|>][+-]?\d*\s*(#.*)?$/.test(m[2] ?? "")) block = indent;
  });
  return found;
}

test("the duplicate-key reader sees a key set twice, and not list items, nested maps or block text", () => {
  assert.deepEqual(duplicateKeys("a:\n  b: 1\n  c:\n    b: 2\n  b: 3\n"), ["line 5: b"]);
  assert.deepEqual(duplicateKeys("s:\n  - name: x\n    run: |\n      k: 1\n      k: 2\n  - name: y\n    with:\n      k: 1\n# k:\nk: 1\n"), []);
  assert.deepEqual(duplicateKeys("s:\n  - name: x\n    name: y\n"), ["line 3: name"]);
});

test("no workflow sets a key twice", () => {
  const dir = new URL("../.github/workflows/", import.meta.url);
  for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)))
    assert.deepEqual(duplicateKeys(readFileSync(new URL(file, dir), "utf8")), [], file);
});
