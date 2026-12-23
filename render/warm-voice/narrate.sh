#!/usr/bin/env bash
# The warm narrator, start to end: script text in, a mastered MP3 out. Usage: narrate.sh script.txt out.mp3 [work folder]
# Needs ffmpeg and Python 3.12 with requirements.txt; downloads the free models once (about 5 GB). CPU only, slow:
# the 21-minute Oroville narration took about 50 minutes on 4 cores.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; script="$1"; out="$2"; work="${3:-${out%.*}-takes}"; py="${PYTHON:-python3}"
export WARM_VOICE_MODELS="${WARM_VOICE_MODELS:-$HOME/.cache/zupona/warm-voice}"
mkdir -p "$WARM_VOICE_MODELS" "$work"
[ -d "$WARM_VOICE_MODELS/base" ] || { "$py" -c "import sys; from huggingface_hub import snapshot_download as d; d('Qwen/Qwen3-TTS-12Hz-1.7B-Base', local_dir=sys.argv[1])" "$WARM_VOICE_MODELS/base.part" && mv "$WARM_VOICE_MODELS/base.part" "$WARM_VOICE_MODELS/base"; }
[ -f "$WARM_VOICE_MODELS/spk.onnx" ] || { curl -sSfL --retry 3 -o "$WARM_VOICE_MODELS/spk.part" https://huggingface.co/Wespeaker/wespeaker-voxceleb-resnet34-LM/resolve/main/voxceleb_resnet34_LM.onnx && mv "$WARM_VOICE_MODELS/spk.part" "$WARM_VOICE_MODELS/spk.onnx"; }
"$py" "$here/takes.py" "$script" "$work" || { echo "Some paragraphs never passed their check (UNRESOLVED above): change their wording, or listen to them, before joining." >&2; exit 1; }
"$py" "$here/join.py" "$script" "$work" "$work/raw.wav"
# One steady gain and a peak limiter: a compressor flattens the voice's own rise and fall (measured: range 2.9 LU).
lufs="$(ffmpeg -hide_banner -nostats -i "$work/raw.wav" -af ebur128 -f null - 2>&1 | awk '/^ +I:/ {v=$2} END {print v}')"
gain="$(awk -v l="$lufs" 'BEGIN {printf "%.2f", -16.5 - l}')"
ffmpeg -hide_banner -loglevel error -y -i "$work/raw.wav" -af "highpass=f=60,volume=${gain}dB,aresample=192000,alimiter=limit=0.82:attack=2:release=60:level=false,aresample=48000" -ac 1 -c:a libmp3lame -b:a 192k "$out"
"$py" "$here/hear.py" "$script" "$out"
