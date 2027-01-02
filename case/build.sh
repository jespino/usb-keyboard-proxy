#!/bin/sh
# Generates the STL files of the website: the plates to print and the exploded
# views. The exploded views have the color of each triangle, which only the live
# preview of tcad gives.
set -e
cd "$(dirname "$0")"
port=${PORT:-8123}

exploded() {
  tcad watch -no-stl -D view=exploded -addr "127.0.0.1:$port" "$1" >/dev/null 2>&1 &
  preview=$!
  trap 'kill $preview 2>/dev/null' EXIT
  curl -sf --retry 30 --retry-delay 1 --retry-all-errors -o "$2.tmp" "http://127.0.0.1:$port/model.stl"
  kill $preview
  wait $preview 2>/dev/null || true
  mv "$2.tmp" "$2"
}

tcad build -D view=print -o ../docs/stl/the-tup-case-print.stl the-tup-pio.tcad
tcad build -D view=print -o ../docs/stl/the-tup-case-zero-print.stl the-tup-zero.tcad
exploded the-tup-pio.tcad ../docs/stl/the-tup-case-exploded.stl
exploded the-tup-zero.tcad ../docs/stl/the-tup-case-zero-exploded.stl
