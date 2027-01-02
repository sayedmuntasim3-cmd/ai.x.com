#!/usr/bin/env bash
# Our own models on this runner's CPU: no key, no daily quota, one copy for every film (docs/CAPACITY.md).
#
#   bash scripts/own-models.sh start [eyes] [brain] [see] [detail]   fetch (once, checked), start, export the address to later steps
#   bash scripts/own-models.sh stop                   stop what "start" started
#
#   eyes   Qwen3-VL-2B-Instruct (Apache-2.0), ZUPONA_OWN_VISION_URL, about 3.4 GB of memory  (render/asset-rank/own-eyes.mjs)
#   brain  Qwen3-VL-4B-Instruct (Apache-2.0), ZUPONA_OWN_BRAIN_URL,  about 3.5 GB of memory  (local/own-brain.mjs)
#   see    Gemma 4 E4B QAT q4_0 (Apache-2.0), ZUPONA_JUDGE_SEE_URL,   6 GB of files; the last look's picture judge,
#          used with brain as the record judge (render/frame-judge-two.mjs). Not started together with eyes.
#   detail Qwen3-VL-8B-Instruct Q4_K_M (Apache-2.0), ZUPONA_RECAPTION_URL, 6 GB; only the library's second captions
#          (scripts/library-catalog.mjs recaption), alone on its runner.
#
# The server is llama.cpp's own release build. All files are pinned by their SHA-256. It never fails a film: when anything
# goes wrong it warns, exports nothing, and the film uses the outside models it had. ZUPONA_OWN_EYES=off and
# ZUPONA_OWN_BRAIN=off and ZUPONA_OWN_SEE=off turn one off.
set -uo pipefail

DIR="${ZUPONA_OWN_MODELS:-$HOME/.cache/zupona-own}"
LLAMA_TAG=b13608
LLAMA_SHA=91f1e2d449bc003a04ead3b46397f687ee998b3e28fb02378af2edfbcb6ddebd
HF2=https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/resolve/52d6c8ffea26cc873ac5ad116f8631268d7eb503
HF4=https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/1cd86afb9a95c410a6038ab3b40d8b578c892266
EYES=Qwen3VL-2B-Instruct-Q4_K_M.gguf
EYES_SHA=089d75c52f4b7ffc56ba998ffc50aae89fcafc755f9e7208aacca281dca6c2ae
MMPROJ=mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf
MMPROJ_SHA=f9a68fabba69c3b81e153367b2c7521030b0fa8bb0de400c9599c8e6725f9c82
HFG=https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf/resolve/4b4a2c1d584be7264f87aac328a1bc739ce81b6c
SEE=gemma-4-E4B_q4_0-it.gguf
SEE_SHA=676c35070db6dbe52f93e9c864ee0fba4eddea94b9c875d9cb10daff453fbaee
SEE_MMPROJ=gemma-4-E4B-it-mmproj.gguf
SEE_MMPROJ_SHA=7498a37cb619e55f2fcf87eb931f56e99389ed6d432e4c5c66110694c0d65578
HF8=https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct-GGUF/resolve/f982a07559d4a2f6c8744d840bf6fccab30eea96
DETAIL=Qwen3VL-8B-Instruct-Q4_K_M.gguf
DETAIL_SHA=67d1659bfe71b89d50b45a4ad1a9e5b997e5bb16ce5da66a6a6167abd569e9e2
DETAIL_MMPROJ=mmproj-Qwen3VL-8B-Instruct-Q8_0.gguf
DETAIL_MMPROJ_SHA=c6ba85508d82f42590e6eb77d5340369ab6fecf107a7561d809523d8aa5f3bfd
BRAIN=Qwen3VL-4B-Instruct-Q4_K_M.gguf
BRAIN_SHA=66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a

warn() { echo "::warning::Our own $1 not running ($2); the film uses the outside models it has."; }

# fetch <url> <file> <sha256>: a file that is there and right is kept; a wrong one never stays.
fetch() {
  [ -f "$2" ] && echo "$3  $2" | sha256sum -c --status && return 0
  curl -fsSL --retry 4 --retry-all-errors --connect-timeout 20 --max-time 600 -o "$2.part" "$1" || return 1
  echo "$3  $2.part" | sha256sum -c --status || { echo "wrong checksum: $(sha256sum "$2.part")"; rm -f "$2.part"; return 1; }
  mv "$2.part" "$2"
}

# serve <name> <port> <variable> <server arguments...>
serve() {
  local name=$1 port=$2 var=$3; shift 3
  if ! curl -sf -m 2 "http://127.0.0.1:$port/health" > /dev/null; then
    LD_LIBRARY_PATH="$(dirname "$SERVER")" nohup "$SERVER" --host 127.0.0.1 --port "$port" -np 1 -t "$(nproc)" --cache-ram 0 "$@" > "$DIR/$name.log" 2>&1 &
    local pid=$!
    echo "$pid" > "$DIR/$name.pid"
    for _ in $(seq 120); do
      curl -sf -m 2 "http://127.0.0.1:$port/health" > /dev/null && break
      kill -0 "$pid" 2> /dev/null || break
      sleep 1
    done
    curl -sf -m 2 "http://127.0.0.1:$port/health" > /dev/null || { tail -n 15 "$DIR/$name.log"; warn "$name" "the server did not answer"; return 0; }
  fi
  echo "Our own $name: running on $(nproc) cores ($(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2 | xargs))."
  if [ -n "${GITHUB_ENV:-}" ]; then echo "$var=http://127.0.0.1:$port/v1" >> "$GITHUB_ENV"; fi
}

cmd="${1:-}"; shift || true
case "$cmd" in
  start)
    want=" ${*:-eyes} "
    [ "${ZUPONA_OWN_EYES:-on}" = off ] && want="${want/ eyes / }"
    [ "${ZUPONA_OWN_BRAIN:-on}" = off ] && want="${want/ brain / }"
    [ "${ZUPONA_OWN_SEE:-on}" = off ] && want="${want/ see / }"
    mkdir -p "$DIR"
    fetch "https://github.com/ggml-org/llama.cpp/releases/download/$LLAMA_TAG/llama-$LLAMA_TAG-bin-ubuntu-x64.tar.gz" "$DIR/llama.tar.gz" "$LLAMA_SHA" & s=$!
    e=""; m=""; b=""; g=""; p=""; d=""; q=""
    case "$want" in *" eyes "*) fetch "$HF2/$EYES" "$DIR/$EYES" "$EYES_SHA" & e=$!; fetch "$HF2/$MMPROJ" "$DIR/$MMPROJ" "$MMPROJ_SHA" & m=$! ;; esac
    case "$want" in *" brain "*) fetch "$HF4/$BRAIN" "$DIR/$BRAIN" "$BRAIN_SHA" & b=$! ;; esac
    case "$want" in *" detail "*) fetch "$HF8/$DETAIL" "$DIR/$DETAIL" "$DETAIL_SHA" & d=$!; fetch "$HF8/$DETAIL_MMPROJ" "$DIR/$DETAIL_MMPROJ" "$DETAIL_MMPROJ_SHA" & q=$! ;; esac
    case "$want" in *" see "*) fetch "$HFG/$SEE" "$DIR/$SEE" "$SEE_SHA" & g=$!; fetch "$HFG/$SEE_MMPROJ" "$DIR/$SEE_MMPROJ" "$SEE_MMPROJ_SHA" & p=$! ;; esac
    wait $s || { warn models "the server could not be fetched"; exit 0; }
    BIN=$(mktemp -d)
    tar -xzf "$DIR/llama.tar.gz" -C "$BIN"
    SERVER=$(find "$BIN" -name llama-server -type f | head -1)
    [ -n "$SERVER" ] || { warn models "the release holds no server"; exit 0; }
    # The eyes read a picture at 256 tokens at most (about 512 x 512). Both take one question at a time with every core on it.
    if [ -n "$e" ]; then
      if wait $e && wait $m; then serve eyes 8091 ZUPONA_OWN_VISION_URL -m "$DIR/$EYES" --mmproj "$DIR/$MMPROJ" -c 4096 --image-max-tokens 256
      else warn eyes "the model could not be fetched"; fi
    fi
    if [ -n "$b" ]; then
      if wait $b; then serve brain 8093 ZUPONA_OWN_BRAIN_URL -m "$DIR/$BRAIN" -c 8192 --jinja
      else warn brain "the model could not be fetched"; fi
    fi
    if [ -n "$g" ]; then
      if wait $g && wait $p; then serve see 8095 ZUPONA_JUDGE_SEE_URL -m "$DIR/$SEE" --mmproj "$DIR/$SEE_MMPROJ" -c 4096 --image-max-tokens 256 --jinja --reasoning-budget 0
      else warn see "the model could not be fetched"; fi
    fi
    if [ -n "$d" ]; then
      if wait $d && wait $q; then
        serve detail 8097 ZUPONA_RECAPTION_URL -m "$DIR/$DETAIL" --mmproj "$DIR/$DETAIL_MMPROJ" -c 4096 --image-max-tokens 768 --jinja
        [ -n "${GITHUB_ENV:-}" ] && echo "ZUPONA_RECAPTION_MODEL=Qwen3-VL-8B" >> "$GITHUB_ENV"
      else warn detail "the model could not be fetched"; fi
    fi
    exit 0
    ;;
  stop)
    for f in "$DIR"/*.pid; do [ -f "$f" ] && kill "$(cat "$f")" 2> /dev/null; rm -f "$f"; done
    exit 0
    ;;
  *) echo "usage: own-models.sh start [eyes] [brain] [see] [detail] | stop"; exit 2 ;;
esac
