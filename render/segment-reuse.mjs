/**
 * The auto-fix round draws whole parts again. The parts' own drawn shots travel to the join machine, so only the
 * shots the round changed are drawn: a segment is named by its place and a hash of what draws it, and the shots
 * listed here are dropped as well (a re-picked shot is always drawn afresh).
 *
 *   node render/segment-reuse.mjs --before plan.json --after plan.round.json --fix out/autofix.json --round 1 --dir .render/segments
 */
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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

/** What belongs to a shot's place in the film, not to its picture. A repair keeps these as the judged film had them. */
export const PLACE = ["id", "scene", "shot", "start", "end", "frames", "transition", "fadeIn", "fadeOut", "punchIns", "shakes", "moment", "chapterTitle", "dateStamp"];

/**
 * The judged plan with only the re-picked shots' new pictures. Planning the whole film again moved almost every shot
 * (run 51247132161: 4 re-picks, 381 shots drawn again, 37 minutes of parts), so a repair rewrote what nobody had faulted.
 * A shot cut into pieces ("SC0055-1.2") follows its own piece in the new plan, else the shot it was cut from.
 */
export function pinPlan(before, after, ids = []) {
  const base = (/** @type {any} */ id) => String(id).replace(/\..*$/, "");
  const picked = new Set(ids.map(base));
  const made = after.video ?? [];
  const video = (before.video ?? []).map((v) => {
    if (!picked.has(base(v.id))) return v;
    const now = made.find((x) => String(x.id) === String(v.id)) ?? made.find((x) => base(x.id) === base(v.id));
    if (!now) return v;
    const shot = { ...now };
    for (const k of PLACE) { if (k in v) shot[k] = v[k]; else delete shot[k]; }
    return shot;
  });
  return { ...before, video };
}

/** Remove the segments of these shots. @returns {number} files removed */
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
  const before = read(arg("before"));
  const pinned = pinPlan(before, read(arg("after")), ids);
  writeFileSync(arg("after"), JSON.stringify(pinned));
  const shots = changedShots(before, pinned, ids);
  console.log(`Round ${arg("round")}: ${shots.size} shot(s) drawn again; ${dropSegments(arg("dir"), shots)} old segment file(s) dropped.`);
}
