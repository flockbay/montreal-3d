#!/bin/bash
set -eu
umask 077
root=$(cd "$(dirname "$0")/.." && pwd)
lib="$root/runs/pano-full"
work="$root/runs/blocks"
if [[ "${1:-}" == "--older" ]]; then work="$work-older"; shift; fi
if [[ "${1:-}" == "--newer" ]]; then work="$work-newer"; shift; fi
if [[ "${1:-}" == "--check" ]]; then work="$work-check"; shift; fi
if [[ "${1:-}" == "--audit" ]]; then work="$work-audit"; shift; fi
if [[ "${1:-}" == "--dense" ]]; then
    work="$work-dense"
    mkdir -p "$work/images"
    for image in "$root"/runs/blocks/images/*.{jpg,json}; do
        [[ -f "$work/images/${image##*/}" ]] || ln "$image" "$work/images/"
    done
    shift
fi
export PATH="/opt/homebrew/opt/openjdk@21/bin:$PATH"
export CLASSPATH=".:$lib/josm.jar:$lib/Mapillary.jar"
cd "$work"
javac -d . "$root/row/DroletImages.java"
while read -r id; do
    [[ "$id" =~ ^[0-9]+$ ]] || exit 1
    if [[ -s "images/$id.jpg" && -s "images/$id.json" ]]; then continue; fi
    echo "Fetching $id"
    java -Djava.awt.headless=true -Djosm.home="$work/josm" -Xmx1200m DroletImages "$id" >> "$work/download.log" 2>&1 || echo "Failed $id"
done < "${1:-ids.txt}"
