/** Optional Text → Voice-only Phonon backend. Not a film narrator or a new version of a Kokoro ID. */
export const PHONON_VOICES = Object.freeze({
  "zupona-phonon-easton": "Easton",
  "zupona-phonon-zoey": "Zoey",
});
/** @param {unknown} id */
export function isPhononVoice(id) {
  return typeof id === "string" && Object.hasOwn(PHONON_VOICES, id);
}
export const PHONON_RUNTIME = "ptts==0.10.1";
export const PHONON_MODEL_REVISION = "a924866d9e6e2ad91fc3c797d3ef28587f021026";
export const PHONON_CATALOG_REVISION = "6eb682034a8b7ddf8b0cc14664975b93f1bcb403";
export const PHONON_DURATION_DELTA = 0.3;
