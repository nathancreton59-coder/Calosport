#!/bin/bash
# Fabrique la vidéo : bash outils/reel/fabriquer.sh <dossier de travail HORS du dépôt>
# Second Reel, centré sur le sport : REEL=sport bash outils/reel/fabriquer.sh <autre dossier>
# Autres Reels : REEL=courgette, quiz, squats, match, resolution, roulette, docu, sms, beat, oubli, meteo, crime, vol, pixel, bananes, dico, disques, journee, karaoke ou mois
# (serveur local à la racine : python3 -m http.server 8765 ; les plans filmés sont dans <dossier>/cap)
# Durée et ordre des plans : montage.json (en temps de musique : chaque changement d'image tombe sur un temps)
set -e; case "$REEL" in sport) PLANS="memoire record horsligne corps";; courgette) PLANS="dates premier poelee";; quiz) PLANS="liste";; squats) PLANS="tempo";; match) PLANS="jour record serie";; resolution) PLANS="questions reporter";; oubli) PLANS="creatine jour";; meteo) PLANS="recup";; crime) PLANS="yaourt";; vol) PLANS="jour";; pixel) PLANS="serie";; bananes|journee) PLANS="etapes";; dico) PLANS="memoire";; disques) PLANS="barre";; karaoke) PLANS="record";; mois) PLANS="questions";; roulette) PLANS="semaine";; docu) PLANS="occupee";; sms) PLANS="muscles etirer";; beat) PLANS="omelette";; *) PLANS="frigo mange anneau seance corps";; esac; SON=son.py; case "$REEL" in courgette|quiz|squats|match) SON=son2.py;; resolution|roulette|docu|sms|beat|oubli) SON=son3.py;; meteo|crime|vol|pixel|bananes|dico|disques|journee|karaoke|mois) SON=son4.py;; esac; N=calosport-reel${REEL:+-$REEL}; O="$1"; D="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$O"
if [ ! -f "$O/cap/${PLANS##* }/taps.json" ]; then for p in $PLANS; do node "$D/capture.js" "$O/cap" $p & done; wait; fi
rm -rf "$O/img"; # Musique : montage court = musique.py (EARSHOT = python où le paquet earshot est installé : pip install "earshot @ git+https://github.com/Leonxlnx/earshot") ; sinon anciens son*.py
if grep -q "\"$REEL\":" "$D/montage.json" && [ -n "$REEL" ]; then MUS="${EARSHOT:-python3} $D/musique.py"; else MUS="python3 $D/$SON"; fi
node "$D/render.js" "$O/cap" "$O/img" & $MUS "$O/son.wav" "$REEL" & wait
node "$D/render.js" "$O/cap" "$O" cover; mv "$O/cover.png" "$O/$N-couverture.png"
# Volume : un seul réglage fixe pour tout le morceau (pas de compression qui « pompe »), crêtes limitées à -1,5 dB
L=$(ffmpeg -hide_banner -i "$O/son.wav" -af ebur128 -f null - 2>&1 | grep "I:" | tail -1 | awk '{print $2}'); G=$(python3 -c "print(round(-15-($L),2))")
ffmpeg -v error -y -framerate 30 -i "$O/img/%04d.jpg" -i "$O/son.wav" -af "volume=${G}dB,alimiter=limit=0.79:attack=4:release=80:level=disabled,aresample=48000" \
  -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p" -c:v libx264 -preset medium -crf 14 -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 256k -shortest -movflags +faststart "$O/$N.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,pix_fmt,sample_rate,nb_frames:format=duration,size -of compact "$O/$N.mp4"
