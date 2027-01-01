#!/bin/bash
# bash assembler.sh <images> <son.wav> <sortie.mp4>
L=$(ffmpeg -hide_banner -i "$2" -af ebur128 -f null - 2>&1 | grep "I:" | tail -1 | awk '{print $2}'); G=$(python3 -c "print(round(-14.5-($L),2))")
ffmpeg -v error -y -framerate 30 -i "$1/%04d.jpg" -i "$2" -af "volume=${G}dB,alimiter=limit=0.79:attack=4:release=80:level=disabled,aresample=48000" -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p" -c:v libx264 -preset medium -crf 20 -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 256k -shortest -movflags +faststart "$3"
