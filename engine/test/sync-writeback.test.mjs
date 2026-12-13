import test from "node:test";
import assert from "node:assert/strict";
import { clock, writeShotTimes } from "../src/sync-writeback.mjs";

const md = [
  "**SC0001** | 0:00:00-0:00:06.070 | C1 | NARR: a | SHOTS: (1) 0:00:00.000-0:00:03.035 R1 card \"a\" (2) 0:00:03.035-0:00:06.070 R1 card \"b\" (3) R1 card \"c\" | SRC: x | TYPE: card",
  "**SC0002** | 0:00:06.070-0:00:17.190 | C1 | NARR: b | SHOTS: (1) 0:00:06.070-0:00:10.680 R1 stat card (2) 0:00:10.680-0:00:17.190 R3 x | SRC: y",
].join("\n");

test("clock formats h:mm:ss.mmm", () => {
  assert.equal(clock(10.68), "0:00:10.680");
  assert.equal(clock(3661.5), "1:01:01.500");
});

test("snapped starts are written into the SHOTS ranges, neighbours stay contiguous across scenes", () => {
  const shots = [
    { id: "SC0001-1", start: 0, end: 3.035 },
    { id: "SC0001-2", start: 3.035, end: 6.4 }, // the previous scene's last shot is extended
    { id: "SC0002-1", start: 6.4, end: 10.68 }, // the card on the next scene's first shot moved to its word
    { id: "SC0002-2", start: 10.68, end: 17.19 },
  ];
  const r = writeShotTimes(md, shots);
  assert.equal(r.rewritten, 2);
  assert.match(r.markdown, /\(2\) 0:00:03.035-0:00:06.400 R1 card "b"/);
  assert.match(r.markdown, /\(1\) 0:00:06.400-0:00:10.680 R1 stat card/);
  assert.match(r.markdown, /\(3\) R1 card "c"/); // a shot with no range is left alone
  assert.match(r.markdown, /\| SRC: x \| TYPE: card/); // nothing outside SHOTS changes
  assert.match(r.markdown, /^\*\*SC0001\*\* \| 0:00:00-0:00:06.070 \|/); // the voice's scene times never change
});

test("unchanged shots rewrite nothing", () => {
  const r = writeShotTimes(md, [{ id: "SC0001-1", start: 0, end: 3.035 }]);
  assert.equal(r.rewritten, 0);
  assert.equal(r.markdown, md);
});
