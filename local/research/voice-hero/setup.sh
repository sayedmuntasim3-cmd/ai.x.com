#!/usr/bin/env bash
# The voice contest's machine: the pinned Qwen C engine (MIT) and the 1.7B VoiceDesign model (Apache-2.0), checked by SHA-256.
set -euo pipefail
root="${1:?folder}"; rev=ef339be58a778b062e1c14382347964552eae007
model=5ecdb67327fd37bb2e042aab12ff7391903235d3
mkdir -p "$root/vd/speech_tokenizer"
get() { curl --fail -sS -L --retry 4 --retry-delay 5 --max-time 900 "$1" -o "$2"; echo "$3  $2" | sha256sum -c --status || { echo "BLOCK: $2 does not match its checksum" >&2; exit 1; }; }
get "https://codeload.github.com/gabriele-mastrapasqua/qwen3-tts/tar.gz/$rev" "$root/s.tgz" 0a413283be0b51b7c055d8fc3d4f4c2306e09142d0fed6425d06a6e3010d4b76
tar xzf "$root/s.tgz" -C "$root"; make -C "$root/qwen3-tts-$rev" -j4 blas SIMD=portable > "$root/make.log" 2>&1 || { tail -20 "$root/make.log"; exit 1; }
ln -sfn "$root/qwen3-tts-$rev/qwen_tts" "$root/engine"
while read -r sum name; do get "https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign/resolve/$model/$name" "$root/vd/$name" "$sum"; done <<'SUMS'
aecd2cc4c1fe9edef1cb7ca7c401685a43879ad43f3f9e883f1c6760b61731e0 config.json
f1b90b4513f3b34c62851049e2492d7b4c5940daf1276f89c82b8ef04127f3aa generation_config.json
599bab54075088774b1733fde865d5bd747cbcc7a547c5bc12610e874e26f5e3 merges.txt
391e8db219f292c515297cdceeb43e4eae67cdde35fa57e79a6a8a532fca0522 model.safetensors
efdde1022ea9d76928bf7a9cd53139138f5ba2e466e837f08f6105ab1af1c119 preprocessor_config.json
dc3c31c3bdaedd5016382bb3cbe07323026775ad51f5a4fb564505992ae4a670 tokenizer_config.json
ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910 vocab.json
ee65bb901c876664ab8707c487157aa1a6ee57c65969b28fb5ec9dc211e68167 speech_tokenizer/config.json
6bc26d64eb5024b4d1dab5a52371958b429256d6c9d59787f1f5294a54e0cebd speech_tokenizer/configuration.json
836b7b357f5ea43e889936a3709af68dfe3751881acefe4ecf0dbd30ba571258 speech_tokenizer/model.safetensors
fcb3805e597e786d4067706e602f6688524640f8d3396790e2e09b5942fcbdfb speech_tokenizer/preprocessor_config.json
SUMS
