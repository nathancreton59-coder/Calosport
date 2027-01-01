# « La balle dans l'eau » (version 2, réaliste)
Adaptation d'une vidéo repérée par Nathan : même idée, même rythme, même genre d'images. Textes, personnages, musique et images sont à nous ; Calosport n'apparaît qu'à la fin.

**Ordre de fabrication**
1. Voix : ElevenLabs « Jeunot », modèle eleven_v4, avec indications de jeu (calme, murmure, cris). `voix.py <brut.wav> <v.wav>` resserre les silences et donne le moment de chaque mot, `jeu-voix.py` accentue les phrases criées. La voix n'est pas dans le dépôt (fichiers du projet, `balle/voix`).
2. `temps.json` : relie chaque repère du film au moment du mot dans la voix. Changer de voix = changer seulement ce fichier.
3. Images réalistes (Blender en module Python, `pip install bpy`, rendu Cycles sur processeur, 20 à 40 s par image) dans `blender/` : `gerbe_sim.py <dossier> 140` (simulation de liquide), `eau.py <images> <dossier>` (sous l'eau), `tireur.py <images> <dossier>` (homme, tir, balle, gerbe, visage). Variables : `SPP` (qualité), `PC` (taille en %), `SIM` (dossier de la simulation), `MH` (données de MakeHuman, paquet Ubuntu `makehuman-data`, pas dans le dépôt).
4. `film.js` (plans et textes), `neon.js` (bonshommes), `physique.js` (chutes et chocs simulés avec Rapier). `rendu.js <dossier> 0-1244` ; variables `THREE`, `RAPIER`, `IMAGES` (dossier des images de Blender).
5. `son.py <voix.wav> <sortie.wav> <reperes.json> [sans-musique]` : avec `MORCEAU=fichier.wav` (48 kHz, pas dans le dépôt), le morceau choisi par Nathan, sa grosse basse (7,015 s) calée sur « Toi » ; sans, la musique composée ici. Bruitages earshot. Puis `assembler.sh <images> <son.wav> <sortie.mp4>`.

- **Droits du morceau à vérifier avant publication.**
- **Offre ElevenLabs gratuite = pas d'usage commercial : ne pas publier sans abonnement payant.**
- À la publication : étiquette « Infos IA » activée, accord de Nathan nécessaire.
