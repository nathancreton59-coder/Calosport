# « Dans ma ville », version 3D : fiche de publication

## À publier : version « Rudy », jeudi 31 décembre 2026 à 12 h (heure de Paris)

- **Autorisé par Nathan le 29 déc. 2026** (« Oui tu peux », à la question qui citait la date, le texte, l'étiquette et l'offre payante pour l'audio de Rudy).
- Compte Instagram calosport.fr (17841409351237382), en Reel visible aussi dans le fil (`share_to_feed: true`), **étiquette « Infos IA » : `is_ai_generated: true`** (impossible à ajouter après coup).
- Fichiers : `calosport-reel-dans-ma-ville-rudy.mp4` (27 715 712 octets, md5 18267f0b36d9bdf3131ebcbabd499269, 40,3 s) et sa couverture ; copies dans la page privée « Reels Calosport » (`dans-ma-ville.mp4`, `dans-ma-ville.jpg`).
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
- Fabrication : `MUSIQUE=morceau MORCEAU=<mp3> THREE=… EARSHOT=… bash fabriquer.sh <dossier>` ; 1 208 images, 40,3 s, -14,5 LUFS ; presque chaque coupe tombe sur un battement du morceau (`battement` de `repliques.json`).
- Autres musiques possibles : `MUSIQUE=valse` (air original, par défaut), `trap` (l'ancienne), `aucune` (voix et bruitages seuls).
- Personnages originaux. Les notifications montrées existent dans l'appli : encouragement d'un ami (« Courage, tu vas y arriver ! ») et rappel de séance.
