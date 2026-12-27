#!/usr/bin/env python3
"""Free English text-to-voice backend; separate from the film narrator/alignment system.

Pinned Phonon-31m-en q8 and the licensed built-in US Easton and Zoey voices, Apache-2.0 weights and
voice catalog; ptts runtime MIT OR Apache-2.0. No remote inference or cloning.
Model source: https://huggingface.co/gradium/phonon-31m-en
Voice source: https://huggingface.co/gradium/phonon-voices
"""
import argparse
import hashlib
import importlib.metadata
import os
import re
import sys
import time
import urllib.request
import wave
from pathlib import Path

MODEL_REV = "a924866d9e6e2ad91fc3c797d3ef28587f021026"
CATALOG_REV = "6eb682034a8b7ddf8b0cc14664975b93f1bcb403"
MODEL_URL = f"https://huggingface.co/gradium/phonon-31m-en/resolve/{MODEL_REV}/"
CATALOG_URL = f"https://huggingface.co/gradium/phonon-voices/resolve/{CATALOG_REV}/"
PTTS_VERSION = "0.10.1"
DURATION_DELTA = .3
SEED = 4242424242424242
VOICES = {
    "zupona-phonon-easton": ("Easton", "voices/LMDIYE0Oa377Qh6Z.safetensors", "45c582673cb20edb04ddcca2b5a8865ddfb0a82599efadb269021e87d20fbdd4"),
    "zupona-phonon-zoey": ("Zoey", "voices/NbpkqMVS3CJeq2j8.safetensors", "97c7f8c253413574406ab80dd23f49c3ebb2517163b00a9bf86b9c4cf43e7e23"),
}
FILES = {
    "config.json": "b5d0f88353638370d94035b7d73d7d6577c0554d78f8d7ecfd40490aae39ae85",
    "default-voice.safetensors": "dc537478eaadc1a5257fcda2e3501ab81e14c111a5d95a5838f350db2afd0f1a",
    "generation_config.json": "ffb086e8f531b10a43bfd17a56069f90b649171a55aae98b5e9a28c8411cffc0",
    "model.q8.gguf": "a7d9aad2cd6dc66473f24a08bc6d2939030ef4d751ef82349361fbef3272dbae",
    "processor_config.json": "1ba08d75f0aba95fb494e8264e65e6b3e6b0b50981e1d49f183cb70eed58cfee",
    "tokenizer.5.0.0.json": "28161547feed30fa70e9ce6da0b791835db9c9720683d87f17e0327f01687cc5",
    "tokenizer.json": "691a00068fa7b989f2f3e5ae5daa2d1a5bb319f2d5360deafcfb19a8bb6e7936",
    "tokenizer.model": "82e4572006d64d483317074c22c368e87779640b6f3a9dcd07b7caae32b030ce",
    "tokenizer_config.json": "17d12cf8dee2891506648bb1d5657e26fb165263686d0e2ef311513488d6446f",
}

def sha256(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def ensure_file(path, url, digest, offline=False):
    """Accept cache only if bytes match the pin. Never download from text input."""
    if path.is_file() and sha256(path) == digest:
        return
    if offline:
        raise ValueError(f"Missing or unverified cached file: {path.name}")
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".part")
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=90) as response, tmp.open("wb") as out:
                while chunk := response.read(1024 * 1024):
                    out.write(chunk)
            if sha256(tmp) != digest:
                raise ValueError(f"SHA-256 mismatch: {path.name}")
            os.replace(tmp, path)
            return
        except Exception:
            tmp.unlink(missing_ok=True)
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def render(args):
    text = args.input.read_text(encoding="utf-8").strip()
    words = len(text.split())
    if not 1 <= words <= 6000:
        raise ValueError("Text must contain 1 to 6000 words")
    # Match the existing English-only renderer's refusal of Arabic script.
    if re.search(r"[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]", text):
        raise ValueError("This English voice cannot read Arabic or Quran recitation")
    if importlib.metadata.version("ptts") != PTTS_VERSION:
        raise ValueError(f"Requires exactly ptts=={PTTS_VERSION}")
    name, remote, digest = VOICES[args.narrator]
    models = args.models.resolve()
    for filename, expected in FILES.items():
        ensure_file(models / filename, MODEL_URL + filename, expected, args.offline)
    voice_file = models / "voices" / (name + ".safetensors")
    ensure_file(voice_file, CATALOG_URL + remote, digest, args.offline)
    import ptts
    ptts.set_num_threads(4)
    tts = ptts.TTS(str(models), lang="en", device="cpu", quant="q8",
                   seed=SEED, conditions={"duration_delta": DURATION_DELTA})
    tts.add_voice(name, str(voice_file))
    out = args.out.resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_name(out.name + ".part.wav")
    try:
        tts.save(str(tmp), text, voice=name)
        with wave.open(str(tmp), "rb") as f:
            if f.getnchannels() != 1 or f.getframerate() != 24000 or f.getsampwidth() != 2 or not f.getnframes():
                raise ValueError("Phonon did not write a valid 24 kHz mono PCM16 WAV")
            seconds = f.getnframes() / f.getframerate()
        os.replace(tmp, out)
        print(f"Phonon {name}: {words} words, {seconds:.2f}s, duration_delta={DURATION_DELTA}")
    finally:
        tmp.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--narrator", choices=VOICES, required=True)
    parser.add_argument("--in", dest="input", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--models", type=Path, required=True)
    parser.add_argument("--offline", action="store_true", help="require verified cached assets; never download")
    try:
        render(parser.parse_args())
    except Exception as e:
        print(f"BLOCK: Phonon voice failed: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
