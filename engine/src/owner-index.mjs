/**
 * The index of the owner's Drive library (Phase 2.1 of docs/missions/pictures10/PLAN.md): one small CLIP vector per file, made once
 * by scripts/owner-library-index.mjs, so any film can search all of it by a line's meaning in milliseconds and fetch only the
 * pictures it uses. Before it, a film met 48 of the 12,369 files. The vectors come from the model rank.py uses, so a line's own
 * text vector can be laid against them. Pure: runs in the browser, the Worker and Node.
 *
 * A file named by Meta AI is AI-made: it is offered as an illustration, never as a real record. The few others carry no known
 * licence, so a search leaves them out unless it is asked for them.
 */
import { AI_CLIP_KIND, AI_KIND } from "./owner-library.mjs";

export const INDEX_DIM = 512;
const VIDEO_BIT = 1, AI_BIT = 2;

/** The small picture Drive serves for a public file, clip or still. @param {string} id @param {number} [width] */
export const thumbUrl = (id, width = 448) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${width}`;

/** The file itself. The name it ends in tells the renderer it is a clip (split-shots.mjs isVideoUrl). @param {string} id */
export const videoUrl = (id) => `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t&clip=.mp4`;

/**
 * @typedef {{ id: string, folder: string, video: boolean, ai: boolean, name?: string, width: number, height: number, phash: string, vector: ArrayLike<number> }} IndexRow
 * @param {IndexRow[]} rows @param {string} model
 * @returns {{ meta: any, bytes: Int8Array }} meta goes to a JSON file, bytes beside it (512 a file)
 */
export function packIndex(rows, model) {
  const folders = [...new Set(rows.map((r) => r.folder))];
  const bytes = new Int8Array(rows.length * INDEX_DIM);
  rows.forEach((r, i) => {
    if (r.vector.length !== INDEX_DIM) throw new Error(`${r.id}: a vector of ${r.vector.length}, not ${INDEX_DIM}`);
    let max = 0;
    for (let k = 0; k < INDEX_DIM; k += 1) max = Math.max(max, Math.abs(r.vector[k]));
    for (let k = 0; k < INDEX_DIM; k += 1) bytes[i * INDEX_DIM + k] = max ? Math.round((r.vector[k] / max) * 127) : 0;
  });
  const files = rows.map((r) => [r.id, folders.indexOf(r.folder), (r.video ? VIDEO_BIT : 0) | (r.ai ? AI_BIT : 0), r.width, r.height, r.phash, ...(r.ai ? [] : [r.name ?? ""])]);
  return { meta: { model, dim: INDEX_DIM, folders, files }, bytes };
}

/** @param {any} meta @param {Uint8Array | Int8Array} raw @returns {(IndexRow & { vector: Float32Array })[]} each vector of length one */
export function unpackIndex(meta, raw) {
  const bytes = new Int8Array(raw.buffer, raw.byteOffset, raw.byteLength), dim = Number(meta?.dim);
  if (dim !== INDEX_DIM || bytes.length !== meta.files.length * dim) throw new Error(`owner index: ${bytes.length} bytes do not fit ${meta?.files?.length} files`);
  return meta.files.map((/** @type {any[]} */ f, /** @type {number} */ i) => {
    const vector = Float32Array.from(bytes.subarray(i * dim, (i + 1) * dim));
    const len = Math.hypot(...vector) || 1;
    for (let k = 0; k < dim; k += 1) vector[k] /= len;
    return { id: f[0], folder: meta.folders[f[1]], video: Boolean(f[2] & VIDEO_BIT), ai: Boolean(f[2] & AI_BIT), width: f[3], height: f[4], phash: f[5], ...(f[6] ? { name: f[6] } : {}), vector };
  });
}

/**
 * The files nearest to a line. @param {(IndexRow & { vector: Float32Array })[]} rows @param {ArrayLike<number>} text the line's vector, of length one
 * @param {{ top?: number, floor?: number, unlicensed?: boolean, videoOnly?: boolean }} [o]
 * @returns {{ id: string, sim: number, video: boolean, kind: string | null, row: IndexRow }[]} best first
 */
export function searchIndex(rows, text, o = {}) {
  const out = [];
  for (const row of rows) {
    if ((!row.ai && !o.unlicensed) || (o.videoOnly && !row.video)) continue;
    let sim = 0;
    for (let k = 0; k < INDEX_DIM; k += 1) sim += row.vector[k] * text[k];
    if (sim >= (o.floor ?? 0)) out.push({ id: row.id, sim, video: row.video, kind: row.ai ? (row.video ? AI_CLIP_KIND : AI_KIND) : null, row });
  }
  return out.sort((a, b) => b.sim - a.sim).slice(0, o.top ?? 10);
}
