#!/bin/sh
# Makes src/ui/fonts/commissioner.woff2 from the font file named in lock.json: Latin only, weights 500 to 700, upright; the axes FLAR and VOLM stay.
# Needs fontTools with brotli (`pip install fonttools brotli`, best in a virtual environment).
#   PYTHON=<venv>/bin/python tools/assets/font.sh <empty folder for the download>
set -eu
here=$(cd "$(dirname "$0")" && pwd)
work=${1:?name an empty folder for the download}
python=${PYTHON:-python3}
fonts="$here/../../src/ui/fonts"
node "$here/fetch.mjs" --fonts "$work"
# -I: nothing that lies beside the downloaded file is run.
"$python" -I -m fontTools.varLib.instancer "$work/Commissioner.ttf" wght=500:700 slnt=0 --output "$work/axes.ttf"
"$python" -I -m fontTools.subset "$work/axes.ttf" --output-file="$work/commissioner.woff2" --flavor=woff2 --no-hinting \
  --unicodes='U+0020-007E,U+00A0-017F,U+2013,U+2014,U+2018-201E,U+2022,U+2026,U+2212' \
  --layout-features+=tnum --name-IDs='0,1,2,3,4,5,6,13,14,25'
mkdir -p "$fonts"
cp "$work/commissioner.woff2" "$work/OFL.txt" "$fonts/"
ls -l "$fonts"
