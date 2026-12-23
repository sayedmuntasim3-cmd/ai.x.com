/**
 * The rest of safe-encode's net (23 Dec 2026): one picture, sound or card never stops a film. A fault of the machine
 * (full disk, no memory, a missing tool) is not the asset's fault and still stops.
 */
import { execFile } from "node:child_process";

/** Did the machine fail, rather than the one asset? @param {unknown} error */
export const machineFault = (error) => /No space left|ENOSPC|ENOMEM|Cannot allocate|EMFILE|EROFS|spawn \S+ ENOENT/i.test(`${/** @type {any} */ (error)?.code ?? ""} ${String(error)}`);

/**
 * The sounds of a `{ id: file }` map that can be decoded. A broken one is left out, and `onBroken` hears which.
 * @param {Record<string, string> | undefined} files @param {string} ffmpeg @param {(id: string, why: string) => void} onBroken
 */
export async function readableSounds(files, ffmpeg, onBroken) {
  /** @type {Record<string, string>} */
  const ok = {};
  for (const [id, file] of Object.entries(files ?? {})) {
    if (!file) continue;
    const why = await soundFault(file, ffmpeg);
    if (why === null) ok[id] = file;
    else onBroken(id, why);
  }
  return ok;
}

/** Null when the file's sound decodes; else what ffmpeg said. A machine fault is thrown. @param {string} file @param {string} ffmpeg @returns {Promise<string | null>} */
export function soundFault(file, ffmpeg) {
  return new Promise((done, fail) => {
    execFile(ffmpeg, ["-v", "error", "-i", file, "-map", "0:a:0", "-f", "null", "-"], { maxBuffer: 1 << 24 }, (error, _out, err) => {
      if (!error) { done(null); return; }
      const why = `${/** @type {any} */ (error).code ?? ""} ${String(err).trim().slice(-200)}`;
      if (/** @type {any} */ (error).code === "ENOENT" || machineFault(why)) fail(error);
      else done(why.trim());
    });
  });
}
