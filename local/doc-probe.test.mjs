import test from "node:test";
import assert from "node:assert/strict";
import { linesFromTsv } from "./doc-probe.mjs";
test("tesseract tsv becomes lines with fractional boxes", () => {
  const head = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext";
  const tsv = [head, "5\t1\t1\t1\t1\t1\t100\t200\t100\t20\t90\tsteel", "5\t1\t1\t1\t1\t2\t210\t200\t100\t20\t95\trods", "5\t1\t1\t1\t2\t1\t0\t0\t10\t10\t10\tjunk"].join("\n");
  const l = linesFromTsv(tsv, 1000, 1000);
  assert.equal(l.length, 1);
  assert.equal(l[0].text, "steel rods");
  assert.equal(l[0].box.y, 0.2);
});
