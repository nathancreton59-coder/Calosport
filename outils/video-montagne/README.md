# Vidéo « La montagne » (1080 × 1920, 47 s)

Textes et voix : `script.json`. Images : `film.html` + `tl.js` (tout est calculé d'après la durée de la voix). Son : `au.py` (musique et effets fabriqués par le code, aucun droit à payer).

Refaire la vidéo, dans un dossier hors du dépôt avec ces fichiers et les polices `fraunces-latin-700`, `work-sans-latin-600` et `-700` de `vendor/fonts` :
1. `say.py` : voix de synthèse française (Kokoro, `ff_siwis` ; `kokoro-v1.0.onnx` et `voices-v1.0.bin` dans `../dl`)
2. `node r.js` : images (`node r.js 5,12` = quelques images fixes) → `pic.mp4`, `ev.json`
3. `bash go.sh` : son → `mix_m.wav` (avec voix), `novoix_m.wav` (sans), à assembler avec `ffmpeg`.
