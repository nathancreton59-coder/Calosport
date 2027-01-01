#!/bin/bash
# THREE=<dossier de three 0.188> EARSHOT=<python avec earshot> bash outils/reel/escalier/fabriquer.sh <dossier HORS du dépôt> → le Reel « L'escalier » et sa couverture
# Avant, si une voix change : python voix.py (VoxCPM2, voix inventée) puis python montage.py <prises>
set -e; O="$1"; D="$(cd "$(dirname "$0")" && pwd)"; N=calosport-reel-escalier; mkdir -p "$O/img"; PY="${EARSHOT:-python3}"
node "$D/rendu.js" "$O/img" reperes
"$PY" - "$O/img/reperes.json" "$D/temps.json" <<'P'
import json,sys; R=json.load(open(sys.argv[1])); V={k:["film",v] for k,v in R["voix"].items()}; V["c-lents"]=["film",R["cri"]-1]; json.dump({"image_par_temps":20,"plans":[["film",R["total"]/20]],"voix":V,"reperes":R},open(sys.argv[2],"w"))
P
T=$("$PY" -c "import json;print(json.load(open('$D/temps.json'))['reperes']['total'])")
"$PY" "$D/son.py" "$O/son.wav"; [ -n "$SON_SEUL" ] && exit
for i in 0 1 2; do node "$D/rendu.js" "$O/img" $((T*i/3))-$((T*(i+1)/3-1)) & done; wait
[ "$(ls "$O/img" | grep -c '^[0-9]*.jpg$')" = "$T" ] || { echo "il manque des images"; exit 1; }
node "$D/rendu.js" "$O/img" couverture; cp "$O/img/couverture.png" "$O/$N-couverture.png"
L=$(ffmpeg -hide_banner -i "$O/son.wav" -af ebur128 -f null - 2>&1 | grep "I:" | tail -1 | awk '{print $2}'); G=$(python3 -c "print(round(-14.5-($L),2))")
ffmpeg -v error -y -framerate 30 -i "$O/img/%04d.jpg" -i "$O/son.wav" -af "volume=${G}dB,alimiter=limit=0.79:attack=4:release=80:level=disabled,aresample=48000" \
 -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p" -c:v libx264 -preset medium -crf 20 -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 256k -shortest -movflags +faststart "$O/$N.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames:format=duration,size -of compact "$O/$N.mp4"
