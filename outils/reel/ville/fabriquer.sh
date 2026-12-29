#!/bin/bash
# bash outils/reel/ville/fabriquer.sh <dossier de travail HORS du dépôt>   → le Reel « Dans ma ville » et sa couverture
# EARSHOT = python où le paquet earshot est installé (voir ../fabriquer.sh)
set -e; O="$1"; D="$(cd "$(dirname "$0")" && pwd)"; N=calosport-reel-dans-ma-ville; rm -rf "$O/img"; mkdir -p "$O"; export PAGE=ville/ville.html
node "$D/../histoire/rendu.js" "$D" "$O/img" & "${EARSHOT:-python3}" "$D/son.py" "$O/son.wav" & wait
node "$D/../histoire/rendu.js" "$D" "$O/img" couverture; ffmpeg -v error -y -i "$O/img/couverture.jpg" "$O/$N-couverture.png"
L=$(ffmpeg -hide_banner -i "$O/son.wav" -af ebur128 -f null - 2>&1 | grep "I:" | tail -1 | awk '{print $2}'); G=$(python3 -c "print(round(-15-($L),2))")
ffmpeg -v error -y -framerate 30 -i "$O/img/%04d.jpg" -i "$O/son.wav" -af "volume=${G}dB,alimiter=limit=0.79:attack=4:release=80:level=disabled,aresample=48000" \
 -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p" -c:v libx264 -preset medium -crf 17 -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 256k -shortest -movflags +faststart "$O/$N.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames:format=duration,size -of compact "$O/$N.mp4"
