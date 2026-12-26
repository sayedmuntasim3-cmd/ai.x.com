#!/usr/bin/env bash
# Install into one job-local Python environment. Python -I ignores user site packages.
set -eu
venv="${RUNNER_TEMP:?}/zupona-render-python"
python3 -m venv "$venv"
printf '%s\n' "$venv/bin" >> "${GITHUB_PATH:?}"
py="$venv/bin/python3"
if ! "$py" -m pip install -q numpy pillow onnxruntime || ! "$py" -I -c 'import numpy, PIL, onnxruntime'; then
  echo "::warning::The depth camera is off (Python dependencies unavailable); photos keep the still move."
fi
if ! "$py" -m pip install -q onnx || ! "$py" -I -c 'import onnx'; then
  echo "::warning::The upscaler is off (onnx unavailable); stills keep their own pixels."
fi
