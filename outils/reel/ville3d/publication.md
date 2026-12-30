# « Dans ma ville », version 3D : fiche de publication

## PUBLIÉ le 30 décembre 2026 à 18 h 42 (version « Rudy » v2) : ne pas republier

- https://www.instagram.com/reel/DhlNe4DgJaK/ (publication 18102116702667551). Nathan l'a demandé pour ce soir-là ; la publication prévue le 31 décembre à 12 h est annulée.
- `instagram_create_video_post` a dépassé le délai de 60 s, mais la vidéo est arrivée environ 2 minutes plus tard : **après un délai dépassé, attendre au moins 5 minutes et relire `media_count` et les publications (avec une liste de champs différente à chaque fois, sinon la réponse vient d'une copie) avant tout nouvel essai.**

- **Autorisé par Nathan le 29 déc. 2026** (« Oui tu peux », à la question qui citait la date, le texte, l'étiquette et l'offre payante pour l'audio de Rudy).
- Compte Instagram calosport.fr (17841409351237382), en Reel visible aussi dans le fil (`share_to_feed: true`), **étiquette « Infos IA » : `is_ai_generated: true`** (impossible à ajouter après coup).
- Fichiers : **version corrigée** `calosport-reel-dans-ma-ville-rudy-v2.mp4` (28 638 121 octets, md5 c8ae764f5e85d5d8f44b9e0aa60f545a, 41,6 s) et sa couverture ; copies dans la page privée « Reels Calosport » (`dans-ma-ville.mp4`, `dans-ma-ville.jpg`).
- Légende exacte :

  > Et dans ta ville, y'a qui ? 👀
  > Raconte en commentaire.
  >
  > (Mention spéciale au pigeon.)
  >
  > Voix de synthèse.
  >
  > #dansmaville #humour #sport #motivation #animation3d #calosport

- **Ne pas citer d'auteur pour la musique** : Nathan a fait retirer cette ligne (« c'est pas sa musique »).
- Marche à suivre : vérifier l'historique Windsor (pas déjà publié) ; `instagram_upload_video` et `instagram_upload_image`, envoi des fichiers par curl ; puis une seule fois `instagram_create_video_post` avec `video_url`, `cover_url`. Réponse incertaine : regarder l'historique et le compte avant tout nouvel essai. Une demande plus récente de Nathan passe avant.

## Version « Rudy » : fabrication

- Voix du narrateur : « Rudy - Conteur » (ElevenLabs), audio fourni par Nathan, créé avec l'offre payante.
- Musique : fichier fourni par Nathan, qui dit avoir l'autorisation (29 déc.). Le fichier n'est pas dans le dépôt.
- Fabrication : `MUSIQUE=morceau MORCEAU=<mp3> THREE=… EARSHOT=… bash fabriquer.sh <dossier>` ; 1 247 images, 41,6 s, -14,6 LUFS ; presque chaque coupe tombe sur un battement du morceau (`battement` de `repliques.json`).
- Autres musiques possibles : `MUSIQUE=valse` (air original, par défaut), `trap` (l'ancienne), `aucune` (voix et bruitages seuls).
- Personnages originaux. Les notifications montrées existent dans l'appli : encouragement d'un ami (« Courage, tu vas y arriver ! ») et rappel de séance.

## Corrections demandées par Nathan (29 déc., 17 h 45), faites dans la version v2

- La musique coupait au début (elle perdait 9 dB quand la voix arrivait) : elle ne baisse plus que de 4 dB, en douceur, et ne s'arrête plus jamais.
- 1er « Allez ! » de Léa : pris dans la même prise que le 3e. **Les 2e et 3e « Allez ! » lui plaisent : ne pas y toucher.**
- « Lundi ! » (le cri du gars) refait ; « Hein ?! » de la mamie, impossible à bien articuler, remplacé par « Il m'a doublée ! » ; « Allez hop ! » remplacé par « Encore une ! » ; fin du mot « regarde » rétablie.
- Le chat flottait au-dessus de la haie : il est posé dessus, partout.
- Pour vérifier une voix fabriquée : la transcrire en sons (modèle `Cnam-LMSSC/wav2vec2-french-phonemizer`), la reconnaissance de mots corrige trop. Un cri d'un seul mot sort souvent déformé : fabriquer une phrase entière et y couper le mot.
