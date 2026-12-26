#!/usr/bin/env bash
# The two faces of the brand, cut down to what the site writes (Latin with Spanish), as WOFF2 in src/assets/fonts/.
# Saira Expanded ExtraBold: the brand's own instance, given as the first argument. Source Sans 3: from google/fonts. Both SIL OFL 1.1.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
SAIRA="${1:?path to SairaExpanded-ExtraBold.ttf (public copy: github.com/Project-Olivaw/.github, brand/fonts)}"
OUT=../../src/assets/fonts; TMP="$(mktemp -d)"; trap 'rm -rf "${TMP}"' EXIT
GLYPHS="U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026,U+2190-2193,U+2212,U+00D7,U+00B0,U+00B5"
FT=(uv run --python 3.12 --with fonttools --with brotli)
curl -fsSL -o "${TMP}/ss3.ttf" "https://raw.githubusercontent.com/google/fonts/main/ofl/sourcesans3/SourceSans3%5Bwght%5D.ttf"
curl -fsSL -o "${OUT}/OFL-SourceSans3.txt" "https://raw.githubusercontent.com/google/fonts/main/ofl/sourcesans3/OFL.txt"
"${FT[@]}" fonttools varLib.instancer "${TMP}/ss3.ttf" wght=400:700 -o "${TMP}/ss3-cut.ttf" -q
"${FT[@]}" pyftsubset "${TMP}/ss3-cut.ttf" --unicodes="${GLYPHS}" --layout-features='kern,liga,tnum,lnum,locl,mark' --flavor=woff2 --output-file="${OUT}/source-sans-3.woff2"
"${FT[@]}" pyftsubset "${SAIRA}" --unicodes="${GLYPHS}" --layout-features='kern,liga,lnum' --flavor=woff2 --output-file="${OUT}/saira-expanded-800.woff2"
cp "$(dirname "${SAIRA}")/OFL.txt" "${OUT}/OFL-Saira.txt"
ls -l "${OUT}"
