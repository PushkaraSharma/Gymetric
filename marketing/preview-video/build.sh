#!/bin/bash
# Renders and exports one version: ./build.sh appstore|social|play <workdir>
# Needs Google Chrome, node, ffmpeg and a python3 with numpy (set PY=/path/to/python if needed).
set -euo pipefail; cd "$(dirname "$0")"; D=$2/$1; rm -f "$D"/*.jpg; mkdir -p "$D" out
case $1 in
 appstore) export Q=''; SIZE=886:1920 LV=4.0 OUT=gymkarta-app-store-preview-886x1920.mp4;;
 social) export Q='?social' W=1080; SIZE=1080:1920 LV=4.2 OUT=gymkarta-instagram-youtube-1080x1920.mp4;;
 play) export Q='?social&play' W=1080; SIZE=1080:1920 LV=4.2 OUT=gymkarta-play-store-1080x1920.mp4;;
 *) exit 1;; esac
python3 gen.py; "${PY:-python3}" audio.py "$D/raw.wav"
N=4; pids=(); for i in $(seq 0 $((N-1))); do node cap.mjs "$D" 30 $i $N & pids+=($!); done; for p in "${pids[@]}"; do wait "$p"; done
[ "$(ls "$D" | grep -c jpg)" = 750 ] || { echo "missing frames"; exit 1; }
nice ffmpeg -nostdin -v error -y -framerate 30 -i "$D/%05d.jpg" -i "$D/raw.wav" -vf "scale=$SIZE:flags=lanczos:in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,setsar=1" -c:v libx264 -profile:v high -level $LV -preset medium -b:v 11M -maxrate 12M -bufsize 12M -pix_fmt yuv420p -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -r 30 -af "loudnorm=I=-16:TP=-1.5,aresample=48000" -c:a aac -b:a 256k -ac 2 -t 25 -movflags +faststart "out/$OUT"
echo "out/$OUT"
