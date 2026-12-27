#!/bin/sh
# The Git build uses the same precomputed map as a contributor checkout.
set -eu
cd "$(dirname "$0")"
REQUIRE_ASSETS=1 sh ../map.sh "$@"
node --input-type=module <<'JS'
import { accessSync } from "node:fs";
import { plots } from "./app/villeray/place.ts";
import version from "./app/villeray/island/version.json" with { type: "json" };
accessSync("public/island/" + version.folder + "/index.json");
for (const { base } of plots) {
  for (const name of ["district", "grounds", "homes", "streetlife", "shops"]) {
    accessSync("public" + base + "/district/" + name + ".bin");
  }
}
JS
./node_modules/.bin/next build
# Only the source notices belong on the site. The map uses the transformed plots.
for area in out/areas/*; do
  [ -d "$area" ] || continue
  find "$area" -mindepth 1 -maxdepth 1 ! -name district-sources.txt -exec rm -rf {} +
done
node columns.mjs out
