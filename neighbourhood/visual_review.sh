#!/bin/sh
# Private replay of the municipal entrance study on the mini.
set -eu
umask 077
cd "$(dirname "$0")/.."
export PYTHONPATH="$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib:$PWD/runs/layers/packages:$PWD"
export NODE_PATH="$(npm root -g)"
export HF_HUB_OFFLINE=1
python=runs/align-dec19/env/bin/python
street=${1:---inspection}
if [ "$street" = "--shape" ] || [ "$street" = "--shape-pilot" ]; then
  export PYTHONPATH="$PWD/runs/lidar/lib:$PYTHONPATH"
  shift
  if [ "$street" = "--shape-pilot" ]; then
    exec "$python" -um neighbourhood.block_shape_report --pilot "$@"
  fi
  exec "$python" -um neighbourhood.block_shape_report "$@"
fi
if [ "$street" = "--planes" ] || [ "$street" = "--planes-pilot" ]; then
  export PYTHONPATH="$PWD/runs/lidar/lib:$PYTHONPATH"
  if [ "$street" = "--planes-pilot" ]; then
    exec "$python" -um neighbourhood.block_plane_report --pilot
  fi
  exec "$python" -um neighbourhood.block_plane_report
fi
if [ "$street" = "--calibration" ] || [ "$street" = "--calibration-pilot" ]; then
  export PYTHONPATH="$PWD/runs/lidar/lib:$PYTHONPATH"
  if [ "$street" = "--calibration-pilot" ]; then
    exec "$python" -um neighbourhood.block_calibration_report --pilot
  fi
  exec "$python" -um neighbourhood.block_calibration_report
fi
if [ "$street" = "--occlusion" ]; then
  export PYTHONPATH="$PWD/runs/lidar/lib:$PYTHONPATH"
  exec "$python" -um neighbourhood.block_occlusion
fi
if [ "$street" = "--access" ] || [ "$street" = "--access-pilot" ]; then
  export PYTHONPATH="$PWD/runs/lidar/lib:$PYTHONPATH"
  if [ "$street" = "--access" ]; then
    exec "$python" -um neighbourhood.block_access --street
  fi
  exec "$python" -um neighbourhood.block_access
fi
if [ "$street" = "--terrain" ] || [ "$street" = "--terrain-street" ]; then
  export PYTHONPATH="$PWD/runs/lidar/lib:$PYTHONPATH"
  if [ "$street" = "--terrain-street" ]; then
    exec "$python" -um neighbourhood.block_terrain --street
  fi
  exec "$python" -um neighbourhood.block_terrain
fi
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
if [ "$street" = "--pilot" ]; then
  exec "$python" -um neighbourhood.block_visual
fi
exec "$python" -um neighbourhood.block_visual --street "$street"
