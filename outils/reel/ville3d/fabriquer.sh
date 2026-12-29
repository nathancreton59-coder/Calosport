#!/bin/bash
# THREE=<dossier de three 0.188> EARSHOT=<python avec earshot> bash outils/reel/ville3d/fabriquer.sh <dossier de travail HORS du dépôt>   → le Reel et sa couverture
# Avant : python montage.py <prises> et python cris.py <prises> si une voix change.
set -e; O="$1"; D="$(cd "$(dirname "$0")" && pwd)"; N=calosport-reel-dans-ma-ville-3d; [ -n "$REPRENDRE" ] || rm -rf "$O/img"; mkdir -p "$O/img"
node "$D/rendu3d.js" "$O/img" reperes; "${EARSHOT:-python3}" "$D/cris.py" reperes "$O/img/reperes.json" >/dev/null; T=$(python3 -c "import json;print(json.load(open('$D/temps.json'))['reperes']['total'])"); M=$((T/2))
node "$D/rendu3d.js" "$O/img" 0-$((M-1)) & node "$D/rendu3d.js" "$O/img" $M-$((T-1)) & "${EARSHOT:-python3}" "$D/son.py" "$O/son.wav" & wait
[ "$(ls "$O/img" | grep -c '^[0-9]*.jpg$')" = "$T" ] || { echo "il manque des images"; exit 1; }
node "$D/rendu3d.js" "$O/img" couverture; ffmpeg -v error -y -i "$O/img/couverture.png" "$O/$N-couverture.png"
L=$(ffmpeg -hide_banner -i "$O/son.wav" -af ebur128 -f null - 2>&1 | grep "I:" | tail -1 | awk '{print $2}'); G=$(python3 -c "print(round(-14.5-($L),2))")
ffmpeg -v error -y -framerate 30 -i "$O/img/%04d.jpg" -i "$O/son.wav" -af "volume=${G}dB,alimiter=limit=0.79:attack=4:release=80:level=disabled,aresample=48000" \
 -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p" -c:v libx264 -preset medium -crf 18 -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 256k -shortest -movflags +faststart "$O/$N.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames:format=duration,size -of compact "$O/$N.mp4"
