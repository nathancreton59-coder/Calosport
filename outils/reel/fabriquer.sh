#!/bin/bash
# Fabrique la vidéo : bash outils/reel/fabriquer.sh <dossier de travail HORS du dépôt>
# Second Reel, centré sur le sport : REEL=sport bash outils/reel/fabriquer.sh <autre dossier>
# Autres Reels : REEL=courgette, quiz, squats, match, resolution, roulette, docu, sms, beat, oubli, meteo, crime, vol, pixel, bananes, dico, disques, journee, karaoke ou mois
# (serveur local à la racine : python3 -m http.server 8765 ; les plans filmés sont dans <dossier>/cap)
# Durée et ordre des plans : montage.json (coupes faites à l'identique dans les images et la musique)
set -e; case "$REEL" in sport) PLANS="memoire record horsligne corps";; courgette) PLANS="dates premier poelee";; quiz) PLANS="liste";; squats) PLANS="tempo";; match) PLANS="jour record serie";; resolution) PLANS="questions reporter";; oubli) PLANS="creatine jour";; meteo) PLANS="recup";; crime) PLANS="yaourt";; vol) PLANS="jour";; pixel) PLANS="serie";; bananes|journee) PLANS="etapes";; dico) PLANS="memoire";; disques) PLANS="barre";; karaoke) PLANS="record";; mois) PLANS="questions";; roulette) PLANS="semaine";; docu) PLANS="occupee";; sms) PLANS="muscles etirer";; beat) PLANS="omelette";; *) PLANS="frigo mange anneau seance corps";; esac; [ "$REEL" = pixel ] && CRETE=0.6; SON=son.py; case "$REEL" in courgette|quiz|squats|match) SON=son2.py;; resolution|roulette|docu|sms|beat|oubli) SON=son3.py;; meteo|crime|vol|pixel|bananes|dico|disques|journee|karaoke|mois) SON=son4.py;; esac; N=calosport-reel${REEL:+-$REEL}; O="$1"; D="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$O"
if [ ! -f "$O/cap/${PLANS##* }/taps.json" ]; then for p in $PLANS; do node "$D/capture.js" "$O/cap" $p & done; wait; fi
rm -rf "$O/img"; node "$D/render.js" "$O/cap" "$O/img" & { python3 "$D/$SON" "$O/son-long.wav" "$REEL" && python3 "$D/montage.py" "$O/son-long.wav" "$O/son.wav" "$REEL"; } & wait
node "$D/render.js" "$O/cap" "$O" cover; mv "$O/cover.png" "$O/$N-couverture.png"
ffmpeg -v error -y -framerate 30 -i "$O/img/%04d.jpg" -i "$O/son.wav" -af "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000${CRETE:+,alimiter=limit=$CRETE:level=disabled}" \
  -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p" -c:v libx264 -preset medium -crf 16 -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 192k -shortest -movflags +faststart "$O/$N.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,pix_fmt,sample_rate,nb_frames:format=duration,size -of compact "$O/$N.mp4"
