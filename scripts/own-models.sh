#!/usr/bin/env bash
# Our own models on this runner's CPU: no key, no daily quota, one copy for every film (docs/CAPACITY.md).
#
#   bash scripts/own-models.sh start    fetch (once, checked), start the eyes, export ZUPONA_OWN_VISION_URL to later steps
#   bash scripts/own-models.sh stop     stop what "start" started
#
# The server is llama.cpp's own release build; the eyes are Qwen3-VL-2B-Instruct (Apache-2.0). Both are pinned by their
# SHA-256. It never fails a film: when anything goes wrong it warns, exports nothing, and the film uses the eyes it had.
set -uo pipefail

DIR="${ZUPONA_OWN_MODELS:-$HOME/.cache/zupona-own}"
PORT="${ZUPONA_OWN_PORT:-8091}"
LLAMA_TAG=b13608
LLAMA_SHA=91f1e2d449bc003a04ead3b46397f687ee998b3e28fb02378af2edfbcb6ddebd
HF="https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/resolve/52d6c8ffea26cc873ac5ad116f8631268d7eb503"
EYES=Qwen3VL-2B-Instruct-Q4_K_M.gguf
EYES_SHA=089d75c52f4b7ffc56ba998ffc50aae89fcafc755f9e7208aacca281dca6c2ae
MMPROJ=mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf
MMPROJ_SHA=f9a68fabba69c3b81e153367b2c7521030b0fa8bb0de400c9599c8e6725f9c82

warn() { echo "::warning::Our own eyes are not running ($1); the film uses the other eyes."; exit 0; }

# fetch <url> <file> <sha256>: a file that is there and right is kept; a wrong one never stays.
fetch() {
  [ -f "$2" ] && echo "$3  $2" | sha256sum -c --status && return 0
  curl -fsSL --retry 4 --retry-all-errors --connect-timeout 20 --max-time 600 -o "$2.part" "$1" || return 1
  echo "$3  $2.part" | sha256sum -c --status || { echo "wrong checksum: $(sha256sum "$2.part")"; rm -f "$2.part"; return 1; }
  mv "$2.part" "$2"
}

case "${1:-}" in
  start)
    [ "${ZUPONA_OWN_EYES:-on}" = off ] && { echo "Our own eyes are turned off (ZUPONA_OWN_EYES=off)."; exit 0; }
    curl -sf -m 2 "http://127.0.0.1:$PORT/health" > /dev/null && { echo "Our own eyes already run on port $PORT."; exit 0; }
    mkdir -p "$DIR"
    fetch "https://github.com/ggml-org/llama.cpp/releases/download/$LLAMA_TAG/llama-$LLAMA_TAG-bin-ubuntu-x64.tar.gz" "$DIR/llama.tar.gz" "$LLAMA_SHA" & a=$!
    fetch "$HF/$EYES" "$DIR/$EYES" "$EYES_SHA" & b=$!
    fetch "$HF/$MMPROJ" "$DIR/$MMPROJ" "$MMPROJ_SHA" & c=$!
    wait $a || warn "the server could not be fetched"
    wait $b || warn "the model could not be fetched"
    wait $c || warn "the model's picture part could not be fetched"
    BIN=$(mktemp -d)
    tar -xzf "$DIR/llama.tar.gz" -C "$BIN" || warn "the server could not be unpacked"
    server=$(find "$BIN" -name llama-server -type f | head -1)
    [ -n "$server" ] || warn "the release holds no server"
    # One picture at a time with every core on it; a picture is read at 256 tokens at most (about 512 x 512).
    LD_LIBRARY_PATH="$(dirname "$server")" nohup "$server" -m "$DIR/$EYES" --mmproj "$DIR/$MMPROJ" \
      --host 127.0.0.1 --port "$PORT" -c 4096 -np 1 -t "$(nproc)" --cache-ram 0 --image-max-tokens 256 > "$DIR/server.log" 2>&1 &
    echo $! > "$DIR/server.pid"
    for _ in $(seq 120); do
      curl -sf -m 2 "http://127.0.0.1:$PORT/health" > /dev/null && break
      kill -0 "$(cat "$DIR/server.pid")" 2> /dev/null || { tail -n 15 "$DIR/server.log"; warn "the server stopped"; }
      sleep 1
    done
    curl -sf -m 2 "http://127.0.0.1:$PORT/health" > /dev/null || { tail -n 15 "$DIR/server.log"; warn "the server did not answer"; }
    echo "Our own eyes are running: $EYES on $(nproc) cores ($(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2 | xargs))."
    [ -n "${GITHUB_ENV:-}" ] && echo "ZUPONA_OWN_VISION_URL=http://127.0.0.1:$PORT/v1" >> "$GITHUB_ENV"
    exit 0
    ;;
  stop)
    [ -f "$DIR/server.pid" ] && kill "$(cat "$DIR/server.pid")" 2> /dev/null
    rm -f "$DIR/server.pid"
    ;;
  *) echo "usage: own-models.sh start|stop"; exit 2 ;;
esac
