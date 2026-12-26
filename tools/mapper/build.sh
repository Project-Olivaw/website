#!/usr/bin/env bash
# The mapping code as WebAssembly. Needs Rust and `rustup target add wasm32-unknown-unknown`.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
TARGET="${CARGO_TARGET_DIR:-$(mktemp -d)}"
# Panic messages carry source paths: keep this computer out of them.
export RUSTFLAGS="--remap-path-prefix=${HOME}=~ --remap-path-prefix=$(pwd)=mapper -C target-feature=+simd128"
CARGO_TARGET_DIR="${TARGET}" cargo build --release --target wasm32-unknown-unknown
mkdir -p ../../src/lib/mapper
cp "${TARGET}/wasm32-unknown-unknown/release/mapper.wasm" ../../src/lib/mapper/mapper.wasm
ls -l ../../src/lib/mapper/mapper.wasm
