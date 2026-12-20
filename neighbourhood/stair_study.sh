#!/bin/sh
# Rebuild from a frozen municipal entrance study on the mini.
set -eu
cd "$(dirname "$0")/.."
export PYTHONPATH="$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib:$PWD/runs/layers/packages:$PWD"
python=runs/align-dec19/env/bin/python
"$python" -m neighbourhood.block_railings --pilot
"$python" -m neighbourhood.block_railings
"$python" -m neighbourhood.block_railings --review
"$python" -m neighbourhood.block_railings --compete
node street/entrance-study.mjs --rails
"$python" -m neighbourhood.block_landings
node street/entrance-study.mjs --landings
node street/entrance-study.mjs --pairs
"$python" -m neighbourhood.block_windows
node street/entrance-study.mjs --windows
"$python" -m unittest neighbourhood.block_railings_test neighbourhood.block_landings_test neighbourhood.block_windows_test
node --test street/entrance-study.test.mjs
