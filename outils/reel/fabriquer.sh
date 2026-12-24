#!/bin/bash
# Fabrique la vidéo : bash outils/reel/fabriquer.sh <dossier de travail HORS du dépôt>
# (serveur local à la racine : python3 -m http.server 8765 ; les plans filmés sont dans <dossier>/cap)
set -e; O="$1"; D="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$O"
if [ ! -f "$O/cap/corps/taps.json" ]; then for p in frigo mange anneau seance corps; do node "$D/capture.js" "$O/cap" $p & done; wait; fi
rm -rf "$O/img"; node "$D/render.js" "$O/cap" "$O/img" & python3 "$D/son.py" "$O/son.wav" & wait
node "$D/render.js" "$O/cap" "$O" cover; mv "$O/cover.png" "$O/calosport-reel-couverture.png"
ffmpeg -v error -y -framerate 30 -i "$O/img/%04d.jpg" -i "$O/son.wav" -af "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000" \
  -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p" -c:v libx264 -preset medium -crf 16 -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 192k -shortest -movflags +faststart "$O/calosport-reel.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,pix_fmt,sample_rate,nb_frames:format=duration,size -of compact "$O/calosport-reel.mp4"
