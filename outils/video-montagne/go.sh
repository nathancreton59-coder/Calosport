../ve/bin/python au.py && for f in mix novoix; do
I=$(ffmpeg -hide_banner -i $f.wav -af loudnorm=I=-14:TP=-1.5:LRA=9:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p'); g(){ echo "$I"|grep "\"$1\""|grep -oE '[-0-9.]+'|tail -1; }
ffmpeg -v error -y -i $f.wav -af "loudnorm=I=-14:TP=-1.5:LRA=9:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset)" -ar 48000 ${f}_m.wav
ffmpeg -hide_banner -i ${f}_m.wav -af ebur128=peak=true -f null - 2>&1 | grep -E "^ +(I|Peak|LRA):"; done
