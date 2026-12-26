#!/bin/sh
# Prepares a fresh clone, on macOS or Linux. Run it again at any time: it does what is left.
#
#   AREA=outremont ./setup.sh                      programs, packages and shared models
#   AREA=outremont ./setup.sh ~/Downloads/x.zip    the same, and puts the archive from Xavier in its place
set -eu
cd "$(dirname "$0")"

for tool in uv node npm git curl; do
  command -v "$tool" >/dev/null || { echo "Install $tool first. On a Mac: brew install uv node git"; exit 1; }
done

[ -x .venv/bin/python ] || uv venv --quiet --python 3.12 .venv
uv pip install --quiet --python .venv/bin/python -r requirements.txt
(cd street && npm ci --no-audit --no-fund && npx playwright install --only-shell chromium)

# These may be shown on the map but not handed out in a repository, so they come from the map itself.
fetch() {
  [ -s "street/public/$1" ] && return
  curl --fail --silent --show-error --create-dirs -o "street/public/$1.part" "https://montreal3d.com/$1"
  mv "street/public/$1.part" "street/public/$1"
}
for name in models models-phone more more-phone; do fetch "cars/$name.bin"; done
for name in 985 995 beat bpm cibl cism cjlo ckac ckoi ckut ckvl cpam k103 kic mike rythme vm; do fetch "radio/$name.webp"; done

[ $# -eq 0 ] || .venv/bin/python -m neighbourhood.handover unpack "$1"

[ -z "${AREA:-}" ] || .venv/bin/python -m neighbourhood.ready || true
