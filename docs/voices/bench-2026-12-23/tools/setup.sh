#!/usr/bin/env bash
# Rebuilds the bench machine in /tmp/vb (about 5 minutes, about 20 GB with the Qwen model). Run once in a fresh container. QWEN=1 also installs the Qwen engine.
set -e; S=/tmp/vb; H=$(cd "$(dirname "$0")" && pwd); mkdir -p $S/{tools,ref,bench/anchors,models/kokoro}; cp "$H"/* $S/tools/
(python3 -m venv $S/venv && $S/venv/bin/pip install -q torch==2.9.1 torchaudio==2.9.1 torchvision==0.24.1 --index-url https://download.pytorch.org/whl/cpu && $S/venv/bin/pip install -q kokoro-onnx==0.6.1 soundfile faster-whisper "av<16" librosa speechmos "git+https://github.com/sarulab-speech/UTMOSv2.git" && $S/venv/bin/pip install -q torch==2.9.1 torchaudio==2.9.1 torchvision==0.24.1 --index-url https://download.pytorch.org/whl/cpu) &
[ "${QWEN:-0}" = 1 ] && (python3.12 -m venv $S/qv && $S/qv/bin/pip install -q torch torchaudio --index-url https://download.pytorch.org/whl/cpu && $S/qv/bin/pip install -q qwen-tts soundfile) &
(cd $S/models/kokoro && for f in kokoro-v1.0.onnx voices-v1.0.bin; do curl -sSfL -o $f https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f; done) &
wait; python3 $S/tools/passage.py $S/bench/passage.txt
for a in m1 f1 m2 f2; do ffmpeg -nostdin -loglevel error -y -i "$H/../samples/anchor_$a.flac" $S/bench/anchors/anchor_$a.wav; done
