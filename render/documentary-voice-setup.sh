#!/usr/bin/env bash
# The studio voices' engine on a CPU runner: Qwen's own package (Apache-2.0) with the 1.7B Base model, every model file checked by
# SHA-256. No key, no paid API. DOC_VOICE_PROOF=1 also builds the C engine Qwen Jisan uses (MIT): documentary-voice-proof.py compares voices with it.
set -euo pipefail
root="${DOC_VOICE_CACHE:-$HOME/.cache/zupona/documentary-voice}"
source_rev=ef339be58a778b062e1c14382347964552eae007
model_rev=fd4b254389122332181a7c3db7f27e918eec64e3
mkdir -p "$root/base/speech_tokenizer"
fetch() {
  local url="$1" path="$2" sum="$3"
  if [[ -f "$path" ]] && echo "$sum  $path" | sha256sum -c --status; then return; fi
  curl --fail --silent --show-error --location --retry 3 --max-time 900 "$url" -o "$path.part"
  echo "$sum  $path.part" | sha256sum -c --status || { echo "BLOCK: $path does not match its checksum" >&2; exit 1; }
  mv "$path.part" "$path"
}
if [[ "${DOC_VOICE_PROOF:-}" == 1 ]]; then
fetch "https://codeload.github.com/gabriele-mastrapasqua/qwen3-tts/tar.gz/$source_rev" "$root/source.tar.gz" 0a413283be0b51b7c055d8fc3d4f4c2306e09142d0fed6425d06a6e3010d4b76
src="$root/qwen3-tts-$source_rev"
if [[ ! -x "$src/qwen_tts" ]]; then
  tar xzf "$root/source.tar.gz" -C "$root"
  make -C "$src" -j4 blas SIMD=portable > "$root/make.log" 2>&1 || { tail -n 20 "$root/make.log" >&2; exit 1; }
fi
printf 'DOC_VOICE_BIN=%s\n' "$src/qwen_tts" >> "${GITHUB_ENV:-/dev/null}"
fi
if [[ "${DOC_VOICE_PIP:-1}" == 1 ]]; then
  python -m pip install -q torch==2.9.1 torchaudio==2.9.1 --index-url https://download.pytorch.org/whl/cpu
  python -m pip install -q qwen-tts==0.1.1 soundfile faster-whisper==1.2.1
fi
while read -r hash name; do
  fetch "https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base/resolve/$model_rev/$name" "$root/base/$name" "$hash"
done <<'SUMS'
b4f01752d15a488abde3e1ab44723ae4f4b9e68a4037257b098b3737893cc1f9 config.json
f1b90b4513f3b34c62851049e2492d7b4c5940daf1276f89c82b8ef04127f3aa generation_config.json
599bab54075088774b1733fde865d5bd747cbcc7a547c5bc12610e874e26f5e3 merges.txt
38fc7fc51c5e776e840414b6fd443962e9411b9654888fd7913e4da643cb857c model.safetensors
efdde1022ea9d76928bf7a9cd53139138f5ba2e466e837f08f6105ab1af1c119 preprocessor_config.json
dc3c31c3bdaedd5016382bb3cbe07323026775ad51f5a4fb564505992ae4a670 tokenizer_config.json
ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910 vocab.json
ee65bb901c876664ab8707c487157aa1a6ee57c65969b28fb5ec9dc211e68167 speech_tokenizer/config.json
6bc26d64eb5024b4d1dab5a52371958b429256d6c9d59787f1f5294a54e0cebd speech_tokenizer/configuration.json
836b7b357f5ea43e889936a3709af68dfe3751881acefe4ecf0dbd30ba571258 speech_tokenizer/model.safetensors
fcb3805e597e786d4067706e602f6688524640f8d3396790e2e09b5942fcbdfb speech_tokenizer/preprocessor_config.json
SUMS
printf 'DOC_VOICE_MODEL=%s\n' "$root/base" >> "${GITHUB_ENV:-/dev/null}"
