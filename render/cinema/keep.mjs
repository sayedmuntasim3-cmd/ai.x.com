// Cinema 3D, last step: the finished clips of a place into its bank, the manifest last, so a film never reads a half bank.
//   node render/cinema/keep.mjs <place> <clips-dir>      (GitHub Actions on main; signs in with the job's own identity)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_BANK_BASE_URL, bankFileUrl, bankManifestUrl } from "../../engine/src/topic-banks.mjs";
import { cinemaBank } from "./cinema-shots.mjs";

/**
 * @param {string} place @param {string} dir
 * @param {{ token: () => Promise<string>, fetch?: typeof fetch, read?: (f: string) => Uint8Array | Buffer, base?: string }} o
 */
export async function keepClips(place, dir, o) {
  const get = o.fetch ?? fetch, read = o.read ?? readFileSync, base = o.base ?? DEFAULT_BANK_BASE_URL, bank = cinemaBank(place);
  const manifest = JSON.parse(String(read(join(dir, "manifest.json"))));
  if (manifest.place !== place) throw new Error(`These clips are of ${manifest.place}, not ${place}.`);
  const put = async (/** @type {string} */ url, /** @type {any} */ body) => {
    const r = await get(url, { method: "PUT", headers: { authorization: `Bearer ${await o.token()}` }, body });
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  };
  // A render of a few shots joins the others already kept; it never takes them away.
  const old = await get(bankManifestUrl(bank, base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const good = Object.entries(manifest.clips ?? {}).filter(([, c]) => /** @type {any} */ (c).ok);
  if (!good.length) throw new Error("No clip passed its check; nothing is kept.");
  for (const [, c] of good) await put(bankFileUrl(bank, /** @type {any} */ (c).file, base), read(join(dir, /** @type {any} */ (c).file)));
  const all = { ...manifest, builtAt: new Date().toISOString(), assets: [], clips: { ...(old?.clips ?? {}), ...Object.fromEntries(good) } };
  await put(bankManifestUrl(bank, base), JSON.stringify(all));
  return { kept: good.map(([id]) => id), all: Object.keys(all.clips) };
}

/** GitHub's own identity token for this job (short-lived, so asked for each upload). */
async function githubToken() {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: key } = process.env;
  if (!url || !key) throw new Error("GitHub did not offer an identity token; is permissions: id-token: write set?");
  const r = await fetch(`${url}&audience=zupona-bank`, { headers: { authorization: `bearer ${key}` } });
  if (!r.ok) throw new Error(`GitHub identity: HTTP ${r.status}`);
  return String((await r.json()).value);
}

if (process.argv[1]?.endsWith("keep.mjs")) {
  const r = await keepClips(process.argv[2], process.argv[3], { token: githubToken });
  console.log(`Kept: ${r.kept.join(", ")}. In the bank now: ${r.all.join(", ")}.`);
}
