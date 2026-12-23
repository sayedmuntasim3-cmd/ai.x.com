#!/usr/bin/env bash
# CPU-only runner setup, no API credentials. Requires gcc, make, OpenBLAS, curl.
set -euo pipefail
root="${QWEN_JISAN_CACHE:-$HOME/.cache/zupona/qwen-jisan}"
source_rev=ef339be58a778b062e1c14382347964552eae007
model_rev=5d83992436eae1d760afd27aff78a71d676296fc
mkdir -p "$root/base/speech_tokenizer"
fetch() {
  local url="$1" path="$2" sum="$3"
  if [[ -f "$path" ]] && echo "$sum  $path" | sha256sum -c --status; then return; fi
  curl --fail --silent --show-error --location --retry 3 --max-time 600 "$url" -o "$path.part"
  echo "$sum  $path.part" | sha256sum -c --status
  mv "$path.part" "$path"
}
fetch "https://codeload.github.com/gabriele-mastrapasqua/qwen3-tts/tar.gz/$source_rev" "$root/source.tar.gz" 0a413283be0b51b7c055d8fc3d4f4c2306e09142d0fed6425d06a6e3010d4b76
src="$root/qwen3-tts-$source_rev"
if [[ ! -x "$src/qwen_tts" ]]; then
  tar xzf "$root/source.tar.gz" -C "$root"
  make -C "$src" -j2 blas SIMD=portable
fi
while read -r hash name; do
  fetch "https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-Base/resolve/$model_rev/$name" "$root/base/$name" "$hash"
done <<'SUMS'
2e714c787c8edb98b05432685cddb634add2de4d4e645f653d68251ef72ba011 config.json
f1b90b4513f3b34c62851049e2492d7b4c5940daf1276f89c82b8ef04127f3aa generation_config.json
dc3c31c3bdaedd5016382bb3cbe07323026775ad51f5a4fb564505992ae4a670 tokenizer_config.json
efdde1022ea9d76928bf7a9cd53139138f5ba2e466e837f08f6105ab1af1c119 preprocessor_config.json
ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910 vocab.json
599bab54075088774b1733fde865d5bd747cbcc7a547c5bc12610e874e26f5e3 merges.txt
180b3b10eb1c9f1b4db7806d5475bae3071c0243c299d49926bab1da3b6946f6 model.safetensors
ee65bb901c876664ab8707c487157aa1a6ee57c65969b28fb5ec9dc211e68167 speech_tokenizer/config.json
6bc26d64eb5024b4d1dab5a52371958b429256d6c9d59787f1f5294a54e0cebd speech_tokenizer/configuration.json
fcb3805e597e786d4067706e602f6688524640f8d3396790e2e09b5942fcbdfb speech_tokenizer/preprocessor_config.json
836b7b357f5ea43e889936a3709af68dfe3751881acefe4ecf0dbd30ba571258 speech_tokenizer/model.safetensors
SUMS
printf 'QWEN_JISAN_BIN=%s\nQWEN_JISAN_MODEL=%s\n' "$src/qwen_tts" "$root/base" >> "${GITHUB_ENV:-/dev/null}"
