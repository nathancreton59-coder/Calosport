# Vidéo « La montagne » (1080 × 1920, 55 s)

Textes et voix : `script.json`. Images : `film.html` + `tl.js` (tout est calculé d'après la durée de la voix). Son : `au.py` (musique et effets fabriqués par le code, aucun droit à payer).

Voix actuelle (29 déc.) : enregistrement ElevenLabs fourni par Nathan (`el.wav` ; `el.16.wav` en 16 kHz), puis `mots.py el`, `cut.py el` et les étapes 2 et 3. Le fichier de la voix n'est pas dans le dépôt : le lui redemander.

Refaire la vidéo, dans un dossier hors du dépôt avec ces fichiers et les polices `fraunces-latin-700`, `work-sans-latin-600` et `-700` de `vendor/fonts` :
1. Ancienne voix, à défaut (Qwen3-TTS VoiceDesign, licence Apache 2.0, modèle dans `../dl/qvd`) : `voix.py 1 1 bf` (≈ 7 min) → `take1_1.wav` ; copie en 16 kHz `take1_1.16.wav`, `mots.py take1_1` (heure de chaque mot), `cut.py take1_1` (une phrase par fichier, `dur.json`, `words.json`)
2. `node r.js` : images (`node r.js 5,12` = quelques images fixes) → `pic.mp4`, `ev.json`
3. `bash go.sh` : son → `mix_m.wav` (avec voix), `novoix_m.wav` (sans), à assembler avec `ffmpeg`.
