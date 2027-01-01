# « La balle dans l'eau »
Adaptation d'une vidéo repérée par Nathan : même idée, même rythme, même genre d'images. Textes, personnages, musique et dessins sont à nous ; Calosport n'apparaît qu'à la fin.

- `film.js` : les plans et les textes, calés sur la voix. `piscine.js` : piscine, balle, pistolet, homme. `neon.js` : bonshommes et décors néon.
- `son.py <voix.wav> <sortie.wav> <reperes.json>` : musique et bruitages. `rendu.js <dossier> 0-1121` (variable `THREE` = dossier de three), puis `assembler.sh <dossier> <son.wav> <sortie.mp4>`.
- Voix : ElevenLabs « Léo – Energetic & Engaging », modèle eleven_v4 (pas dans le dépôt ; copie dans les fichiers du projet, `balle/voix`). **Offre gratuite = pas d'usage commercial : ne pas publier sans abonnement payant.**
- À la publication : étiquette « Infos IA » activée, accord de Nathan nécessaire.
