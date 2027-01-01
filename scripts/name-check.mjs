/**
 * A name used before it exists, or a name that exists nowhere, in the code that makes a film. Such a line throws only when a real film
 * reaches it, and the step it is in is often allowed to fail: on 1 Jan 2027 "Cannot access 'ownNames' before initialization" switched the
 * whole picture ranking off in five test films while 1,700 tests were green. TypeScript sees it in seconds; only these codes are read.
 *
 *   node scripts/name-check.mjs        part of `cd engine && npm run typecheck`
 */
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Used before its declaration (2448-2450, 2454), no such name (2304, 2552), a constant written again (2588). */
const CODES = /error TS(2448|2449|2450|2454|2304|2552|2588): /;
/** Node's own, which the check does not load types for. */
const KNOWN = /Cannot find name '(setImmediate|clearImmediate|Buffer|process|require|module|global|__dirname|__filename)'/;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = execFileSync("git", ["ls-files", "render/*.mjs", "local/*.mjs", "scripts/*.mjs", "worker/*.mjs", "engine/src/*.mjs"], { cwd: root, encoding: "utf8" }).split("\n").filter((f) => f && !/\.test\.mjs$/.test(f));
const out = spawnSync("npx", ["--yes", "-p", "typescript@5.9.3", "tsc", "--noEmit", "--allowJs", "--checkJs", "--skipLibCheck", "--target", "es2022", "--module", "nodenext", "--moduleResolution", "nodenext", ...files], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
if (out.error || out.status === null || !/error TS|^$/.test(out.stdout.trim())) { console.error(`name check did not run: ${out.error?.message ?? out.stderr}`); process.exit(1); }
const bad = out.stdout.split("\n").filter((l) => CODES.test(l) && !KNOWN.test(l));
for (const l of bad) console.error(l);
console.log(`Names checked in ${files.length} files: ${bad.length} fault(s).`);
process.exit(bad.length ? 1 : 0);
