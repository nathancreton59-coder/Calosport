#!/bin/bash
# EARSHOT=<python avec earshot> bash fabriquer.sh NOM <dossier hors du dépôt> ; la voix : son/voix/NOM/r1.wav (48 kHz mono, pas dans le dépôt)
set -e; N=$1; O="$2/$N"; D="$(cd "$(dirname "$0")" && pwd)"; rm -rf "$O"; mkdir -p "$O/img"; node "$D/rendu.js" $N "$O/img" 0-99999 & node "$D/rendu.js" $N "$O/c" couverture; wait; T=$(python3 -c "import json;print(json.load(open('$O/img/reperes.json'))['total'])")
"${EARSHOT:-python3}" "$D/son/son.py" $N "$O/img/reperes.json" "$O/son.wav"; cp "$O/c/couverture.png" "$O/$N-couverture.png"
L=$(ffmpeg -hide_banner -i "$O/son.wav" -af ebur128 -f null - 2>&1 | grep "I:" | tail -1 | awk '{print $2}'); G=$(python3 -c "print(round(-14.5-($L),2))")
ffmpeg -v error -y -framerate 30 -i "$O/img/%04d.jpg" -i "$O/son.wav" -af "volume=${G}dB,alimiter=limit=0.79:attack=4:release=80:level=disabled,aresample=48000" -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p" -c:v libx264 -preset medium -crf 18 -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 256k -shortest -movflags +faststart "$O/$N.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames:format=duration,size -of compact "$O/$N.mp4"
