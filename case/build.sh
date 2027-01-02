#!/bin/sh
# Generates the STL files of the website: the plates to print and the exploded
# views. They come from the live preview of tcad, because only it gives files
# with the color of each part. The shapes are the same as with "tcad build".
set -e
cd "$(dirname "$0")"
port=${PORT:-8123}

stl() { # source, view, file
  tcad watch -no-stl -D "view=$2" -addr "127.0.0.1:$port" "$1" >/dev/null 2>&1 &
  preview=$!
  trap 'kill $preview 2>/dev/null' EXIT
  curl -sf --retry 30 --retry-delay 1 --retry-all-errors -o "$3.tmp" "http://127.0.0.1:$port/model.stl"
  kill $preview
  wait $preview 2>/dev/null || true
  mv "$3.tmp" "$3"
}

for view in exploded print; do
  stl the-tup-pio.tcad $view ../docs/stl/the-tup-case-$view.stl
  stl the-tup-zero.tcad $view ../docs/stl/the-tup-case-zero-$view.stl
done
