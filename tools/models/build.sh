#!/usr/bin/env bash
# Robots' CAD to small 3D files. See build_models.py.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
exec uv run --python 3.12 --with cadquery-ocp --with numpy --with fast-simplification python build_models.py "$@"
