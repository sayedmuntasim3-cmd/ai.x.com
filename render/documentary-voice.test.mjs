import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { documentaryTakes, takeCap, takeFault, unreadable } from "./documentary-voice.mjs";

test("documentary takes keep every word, stay short and pause longer between paragraphs", () => {
  const input = `The dam held. Then it did not.\n\n${Array(9).fill("One more sentence of exactly eight words here.").join(" ")}\n\n${Array(130).fill("word").join(" ")}, ${Array(20).fill("end").join(" ")}.`;
  const takes = documentaryTakes(input);
  assert.equal(takes.map((t) => t.text).join(" "), input.replace(/\s+/g, " "));
  assert.ok(takes.every((t) => t.text.split(" ").length <= 40));
  assert.deepEqual(takes.slice(0, 3).map((t) => t.gap), [0.7, 0.5, 0.7]);
  assert.deepEqual(documentaryTakes(" \n\n "), []);
});

test("a take of an impossible length is a fault whatever was heard; a normal one is judged by its words", () => {
  const text = Array(40).fill("word").join(" ");
  assert.equal(takeFault(text, 16, 0.02), 0.02);
  assert.equal(takeFault(text, 0, 0), 1, "ran into its cap");
  assert.equal(takeFault(text, 5, 0), 1, "words were skipped");
  assert.equal(takeFault("Barely.", 1.2, 0), 0);
  assert.equal(takeFault("Barely.", 12, 0), 1);
  assert.ok(takeCap(text) > 40 * 60 / 85, "the cap never cuts a slow but valid read");
});

test("one name the recogniser cannot spell does not stop a voice; two wrong words of three or an impossible length do", () => {
  assert.equal(unreadable("The Atchafalaya.", 1.4, { wer: 0.5, wrong: 1 }), false);
  assert.equal(unreadable("The Atchafalaya.", 1.4, { wer: 1, wrong: 2 }), true);
  assert.equal(unreadable("The Atchafalaya.", 12, { wer: 0, wrong: 0 }), true);
  assert.equal(unreadable("It dug under a dam in the wilderness that almost nobody knew.", 5, { wer: 0.18, wrong: 2 }), false, "above RETRY it was made again, but the words are there");
  assert.equal(unreadable("It dug under a dam in the wilderness that almost nobody knew.", 5, { wer: 0.5, wrong: 6 }), true);
});

test("a take that sounds the same but is spelled another way does not stop a voice (Assalamu alaikum, 31 Dec 2026); other words still do", () => {
  const py = fileURLToPath(new URL("./documentary-voice-hear.py", import.meta.url));
  const code = "import importlib.util,sys,json\ns=importlib.util.spec_from_file_location('h',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)\n" +
    "print(json.dumps([dict(wer=h.rate(a,b),wrong=h.wrong(a,b),close=h.close(a,b)) for a,b in json.loads(sys.argv[2])]))";
  const pairs = [["As-salamu alaykum.", "Assalamu alaikum"], ["Asalaamu Alaykum", "Assalamu alaikum"], ["Now the operators face the trap.", "Now the operators faced a trap."], ["Thank you for watching.", "Assalamu alaikum"], ["", "Assalamu alaikum"]];
  const r = spawnSync("python3", ["-c", code, py, JSON.stringify(pairs)], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).map((/** @type {any} */ h, /** @type {number} */ i) => unreadable(pairs[i][1], 2, h)), [false, false, false, true, true]);
});

test("the reference voice is in the repository", () => {
  assert.ok(existsSync(new URL("./voices/documentary-reference.flac", import.meta.url)));
});

test("the word check hears a dollar sum and its written words as the same reading (the I-35W long voice, 29 Dec 2026)", () => {
  const py = fileURLToPath(new URL("./documentary-voice-hear.py", import.meta.url));
  const code = "import importlib.util,sys,json\ns=importlib.util.spec_from_file_location('h',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)\n" +
    "print(json.dumps([h.wrong('It cost $234 million.','It cost two hundred and thirty-four million dollars.'), h.wrong('He sold bread.','He sold bread and water.')]))";
  const r = spawnSync("python3", ["-c", code, py], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), [0, 2]);
});
