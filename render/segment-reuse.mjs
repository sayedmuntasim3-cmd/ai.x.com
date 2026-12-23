/**
 * The auto-fix round draws whole parts again. The parts' own drawn shots travel to the join machine, so only the
 * shots the round changed are drawn: a segment is named by its place and a hash of what draws it, and the shots
 * listed here are dropped as well (a re-picked shot is always drawn afresh).
 *
 *   node render/segment-reuse.mjs --before plan.json --after plan.round.json --fix out/autofix.json --round 1 --dir .render/segments
 */
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

/** The shots that must be drawn again: changed in the plan, or re-picked, and the shot after each (a move opens from it). */
export function changedShots(before, after, ids = []) {
  const a = before.video ?? [], b = after.video ?? [];
  const picked = new Set(ids.map(String));
  const out = new Set();
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a.length !== b.length || picked.has(String(b[i]?.id)) || JSON.stringify(a[i]) !== JSON.stringify(b[i])) { out.add(i); out.add(i + 1); }
  }
  return out;
}

/** Remove the segments (and their notes) of these shots. @returns {number} files removed */
export function dropSegments(dir, shots) {
  if (!existsSync(dir)) return 0;
  let n = 0;
  for (const name of readdirSync(dir)) {
    if (!shots.has(Number(name.slice(0, 5)))) continue;
    rmSync(join(dir, name), { force: true });
    n += 1;
  }
  return n;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (name) => process.argv[process.argv.indexOf(`--${name}`) + 1];
  const read = (file) => JSON.parse(readFileSync(file, "utf8"));
  const rounds = read(arg("fix")).rounds ?? [];
  const ids = (rounds.find((r) => r.round === Number(arg("round")))?.changed ?? []).map((c) => c.id);
  const shots = changedShots(read(arg("before")), read(arg("after")), ids);
  console.log(`Round ${arg("round")}: ${shots.size} shot(s) drawn again; ${dropSegments(arg("dir"), shots)} old segment file(s) dropped.`);
}
