#!/bin/bash
# Renders feature.html at 2x, then writes the 1024x500 24-bit PNG that Play Console needs.
set -e; cd "$(dirname "$0")"; T=$(mktemp -d)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=1024,500 --user-data-dir="$T/p" --screenshot="$T/a.png" "file://$PWD/feature.html" 2>/dev/null
ffmpeg -v error -y -i "$T/a.png" -vf "crop=2048:1000:0:0,scale=1024:500:flags=lanczos,format=rgb24" gymkarta-play-feature-graphic-1024x500.png
