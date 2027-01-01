#!/bin/bash
# THREE=<dossier de three 0.188> EARSHOT=<python avec earshot> bash outils/reel/serie/fabriquer.sh NOM <dossier de travail HORS du dépôt>  → le Reel et sa couverture
# Avant, si une voix change : python voix.py <prises> NOM, puis python preparer.py NOM <prises>. SON=1 : refait seulement le son et l'assemblage.
set -e; N=$1; O="$2/$1"; D="$(cd "$(dirname "$0")" && pwd)"; [ -n "$SON" ] || rm -rf "$O"; mkdir -p "$O/img"; node "$D/rendu.js" $N "$O/img" reperes; T=$(python3 -c "import json;print(json.load(open('$O/img/reperes.json'))['total'])"); M=$((T/2))
"${EARSHOT:-python3}" "$D/son.py" $N "$O/img/reperes.json" "$O/son.wav"
if [ -z "$SON" ]; then node "$D/rendu.js" $N "$O/img" 0-$((M-1)) | grep -v warning & node "$D/rendu.js" $N "$O/img" $M-$((T-1)) | grep -v warning & wait; node "$D/rendu.js" $N "$O/img" couverture | grep -v warning; fi
[ "$(ls "$O/img" | grep -c '^[0-9]*.jpg$')" = "$T" ] || { echo "il manque des images"; exit 1; }
ffmpeg -v error -y -i "$O/img/couverture.png" "$O/$N-couverture.png"; ffmpeg -v error -y -i "$O/$N-couverture.png" -vf scale=540:-1 -q:v 4 "$O/$N.jpg"
L=$(ffmpeg -hide_banner -i "$O/son.wav" -af ebur128 -f null - 2>&1 | grep "I:" | tail -1 | awk '{print $2}'); G=$(python3 -c "print(round(-14.5-($L),2))")
ffmpeg -v error -y -framerate 30 -i "$O/img/%04d.jpg" -i "$O/son.wav" -af "volume=${G}dB,alimiter=limit=0.79:attack=4:release=80:level=disabled,aresample=48000" \
 -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p" -c:v libx264 -preset medium -crf 20 -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 256k -shortest -movflags +faststart "$O/$N.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames:format=duration,size -of compact "$O/$N.mp4"
