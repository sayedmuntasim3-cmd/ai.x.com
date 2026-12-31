/**
 * The one plan's downloads, handed to the parts and the join. The plan job downloads every picture; without this each
 * render machine downloaded them again from the archives (W1: a slow host cost three parts 37-49 minutes each).
 * A file is only a saved download: anything missing is downloaded as before.
 */
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** The most the plan hands on; past it the rest is downloaded by whoever needs it. */
export const PLAN_DOWNLOADS_MAX = 3e9;

/** @param {string} from @param {string} to */
function place(from, to) {
  try { linkSync(from, to); } catch { copyFileSync(from, to); }
}

/**
 * @param {any} timeline the plan as written
 * @param {string} cache the plan run's download cache
 * @param {string} out the folder that travels with the plan
 * @param {(url: string) => string} nameOf
 */
export function savePlanDownloads(timeline, cache, out, nameOf, cap = PLAN_DOWNLOADS_MAX) {
  const urls = (timeline.video ?? []).flatMap((/** @type {any} */ v) => [v.url, v.backdrop]).filter((/** @type {any} */ u) => typeof u === "string" && /^https?:\/\//i.test(u));
  const done = { files: 0, bytes: 0, left: 0 };
  mkdirSync(out, { recursive: true });
  for (const name of new Set(urls.map(nameOf))) {
    const from = join(cache, name);
    if (!existsSync(from)) continue;
    const size = statSync(from).size;
    if (done.bytes + size > cap) { done.left += 1; continue; }
    if (!existsSync(join(out, name))) place(from, join(out, name));
    // A clip of which only the first part was fetched (render-film.mjs partialClip) travels with its marker, so the parts know where it ends.
    if (existsSync(`${from}.partial`) && !existsSync(join(out, `${name}.partial`))) place(`${from}.partial`, join(out, `${name}.partial`));
    done.files += 1;
    done.bytes += size;
  }
  return done;
}

/** Put the plan's downloads into this machine's cache. @param {string} from the plan's folder @param {string} cache */
export function usePlanDownloads(from, cache) {
  if (!existsSync(from)) return 0;
  mkdirSync(cache, { recursive: true });
  let n = 0;
  for (const name of readdirSync(from)) {
    if (existsSync(join(cache, name))) continue;
    place(join(from, name), join(cache, name));
    n += 1;
  }
  return n;
}
