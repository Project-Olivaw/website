#!/usr/bin/env bash
# The owl's mind and the eyes as WebAssembly. Needs Rust and `rustup target add wasm32-unknown-unknown`.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
TARGET="${CARGO_TARGET_DIR:-$(mktemp -d)}"
# Panic messages carry source paths: keep this computer out of them.
export RUSTFLAGS="--remap-path-prefix=${HOME}=~ --remap-path-prefix=$(pwd)=minds"
CARGO_TARGET_DIR="${TARGET}" cargo build --release --target wasm32-unknown-unknown
mkdir -p ../../src/lib/minds
cp "${TARGET}/wasm32-unknown-unknown/release/minds.wasm" ../../src/lib/minds/minds.wasm
ls -l ../../src/lib/minds/minds.wasm
