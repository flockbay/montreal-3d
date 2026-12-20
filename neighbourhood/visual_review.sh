#!/bin/sh
# Private replay of the municipal entrance study on the mini.
set -eu
umask 077
cd "$(dirname "$0")/.."
export PYTHONPATH="$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib:$PWD/runs/layers/packages:$PWD"
export NODE_PATH="$(npm root -g)"
export HF_HUB_OFFLINE=1
python=runs/align-dec19/env/bin/python
street=${1:-"avenue De Chateaubriand"}
if [ -z "${CHROMIUM:-}" ]; then
  CHROMIUM=$(node -p 'require("playwright").chromium.executablePath()')
  if [ ! -x "$CHROMIUM" ]; then
    for browser in "$HOME"/Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/"Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"; do
      if [ -x "$browser" ]; then CHROMIUM=$browser; fi
    done
  fi
  test -x "$CHROMIUM" || { echo "Set CHROMIUM to the test browser executable" >&2; exit 1; }
  export CHROMIUM
fi
if [ "$street" = "--inspection" ]; then
  "$python" -um neighbourhood.block_inspection_report
  exec node street/inspection-check.mjs
fi
if [ ! -f runs/assemblies/windows/hashes.json ]; then
  sh neighbourhood/stair_study.sh
fi
"$python" -um neighbourhood.block_visual
"$python" -um neighbourhood.block_feedback pilot
"$python" -um neighbourhood.block_feedback pilot --judge
"$python" -um neighbourhood.block_visual --street "$street"
"$python" -um neighbourhood.block_feedback "$street"
"$python" -m neighbourhood.block_comparison "$HOME/Downloads/Montreal3D-Facade-Review.html" --street "$street"
