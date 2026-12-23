# Phonon English Text → Voice (optional)

This is a separate Text → Voice backend. The original Kokoro defaults, saved IDs,
synthesis settings and previews remain unchanged. Jisan (Phonon) uses Gradium's
Easton voice and Rim (Phonon) uses Gradium's Zoey voice; these are distinct voices,
not clones or upgrades of the original Jisan/Rim identities.

- Runtime: `ptts==0.10.1`, CPU, q8, seed 4242424242424242, `duration_delta=0.3`.
- Model: [gradium/phonon-31m-en](https://huggingface.co/gradium/phonon-31m-en),
  revision `a924866d9e6e2ad91fc3c797d3ef28587f021026`.
- Voice catalog: [gradium/phonon-voices](https://huggingface.co/gradium/phonon-voices),
  revision `6eb682034a8b7ddf8b0cc14664975b93f1bcb403`.
- Weights and voice catalog are Apache-2.0, runtime MIT OR Apache-2.0. The 40M
  CC BY-NC variants are not used. Keep upstream license notices if redistributing.
- Uses local inference only; no paid provider API or reference recording upload.
- The model's API returns audio, **not** word timings, emotion control or non-verbal
  tags. This is not a direct film narrator option. Users can take the generated
  MP3 into the existing voiceover film path, which performs its own analysis.
- Pinned model assets are verified by SHA-256 before loading, stored in a distinct
  cache. Missing or invalid assets and inference failure stop the job; there is
  no silent fallback to another voice. The existing TTS key and ticket checks
  continue to apply.

## Local evidence, 24 Dec 2026

A 255-word documentary passage at the pinned configuration measured Easton
95.2 s (160.7 WPM, 0 ASR word errors); Zoey 102.56 s (149.2 WPM, 1 ASR substitution).
No clipping observed. The actual new adapter was independently exercised offline
on the first two paragraphs (110 words), yielding the 40.8 s and 44.16 s preview
files with one ASR edit each and no measured clipping. Missing cache and unsupported
legacy voice ID were rejected before synthesis. The measurement is not a human
naturalness score, and accuracy on arbitrary long or technical text is not guaranteed.

Run the adapter with:
```sh
python -m pip install ptts==0.10.1
python render/phonon-text.py --narrator zupona-phonon-easton --in text.txt --out narration.wav --models ~/.cache/zupona/phonon-31m-en-a924866d-6eb68203
```
Use `--offline` with previously verified cached assets. The Text → Voice
workflow applies the studio's usual loudness master and returns an MP3.
